#!/usr/bin/env node
/**
 * VibeFrame Gatekeeper — 本地参考实现
 *
 * 职责：守护 inbound 目录，消费 VibeFrame 写出的请求信封，调用 Hermes Agent
 * 产出结构化结果，再按 protocol 1.0.0 写回 outbound 目录。
 *
 * 协议要点（见 server/hermesFileIpcBridge.ts）：
 *   请求：请求-NNN.md，内含 ```json 包裹的 payload
 *   响应：响应-NNN.md，必须是 JSON 对象，字段：
 *     protocolVersion: "1.0.0"
 *     taskId: 与请求一致
 *     sequence: 正整数（>=1）
 *     timestamp: 可被 Date.parse 解析
 *     state: accepted|running|awaiting_input|succeeded|failed|cancelled
 *     result?: 任意（succeeded 时必需）
 *     message?: string
 *     artifactRefs?: [{ name, mediaType, location }]
 *     error?: { code, message, retryable }
 *
 * 用法：
 *   GATEKEEPER_INBOUND=... GATEKEEPER_OUTBOUND=... \
 *   GATEKEEPER_MODEL_ENDPOINT=... GATEKEEPER_API_KEY=... \
 *   node gatekeeper.mjs
 */

import { readdir, readFile, writeFile, rename, mkdir, unlink } from 'node:fs/promises';
import path from 'node:path';
import { existsSync } from 'node:fs';

const INBOUND = process.env.GATEKEEPER_INBOUND;
const OUTBOUND = process.env.GATEKEEPER_OUTBOUND;
const ENDPOINT =
  process.env.GATEKEEPER_MODEL_ENDPOINT ??
  process.env.HERMES_LLM_BASE_URL ??
  'https://token-plan.cn-beijing.maas.aliyuncs.com/compatible-mode/v1';
const API_KEY = process.env.GATEKEEPER_API_KEY ?? process.env.ALIYUN_TOKEN_PLAN_KEY ?? '';
const MODEL = process.env.GATEKEEPER_MODEL ?? process.env.HERMES_LLM_MODEL ?? 'deepseek-v4.1-flash-1017';
const MAX_TOKENS = Number(process.env.GATEKEEPER_MAX_TOKENS ?? 32768);
const POLL_MS = Number(process.env.GATEKEEPER_POLL_MS ?? 1000);
const CLAIM_DIR = process.env.GATEKEEPER_CLAIM_DIR;

if (!INBOUND || !OUTBOUND) {
  console.error('[gatekeeper] 缺少 GATEKEEPER_INBOUND / GATEKEEPER_OUTBOUND');
  process.exit(1);
}
if (!API_KEY) {
  console.error('[gatekeeper] 缺少 GATEKEEPER_API_KEY 或 ALIYUN_TOKEN_PLAN_KEY');
  process.exit(1);
}

const log = (...args) => console.log(`[gatekeeper ${new Date().toISOString().slice(11, 19)}]`, ...args);

/** 从 markdown 信封中取出 ```json 里的 payload。 */
function extractPayload(markdown) {
  const fenced = markdown.match(/```json\s*([\s\S]*?)```/);
  const candidate = fenced ? fenced[1] : markdown;
  return JSON.parse(candidate.trim());
}

/** 把 schema 渲染成字段树，和 server/hermesProvider.ts 的契约保持一致。 */
function describeSchema(schema, indent = 0) {
  const pad = '  '.repeat(indent);
  const type = schema?.type;
  const props = schema?.properties;
  const required = schema?.required ?? [];
  const enumValues = schema?.enum;
  const items = schema?.items;

  if (type === 'OBJECT' || props) {
    const entries = Object.entries(props ?? {});
    if (!entries.length) return `${pad}对象（空）`;
    const lines = entries.map(([key, child]) => {
      const mark = required.includes(key) ? '必填' : '可选';
      const childType = child?.type ?? (child?.properties ? 'OBJECT' : 'ANY');
      const enumNote = child?.enum?.length ? `，只能取：${child.enum.join(' / ')}` : '';
      const head = `${pad}  - "${key}" (${mark}) ${childType}${child?.description ? `：${child.description}` : ''}${enumNote}`;
      if ((childType === 'OBJECT' || child?.properties) && indent < 6) {
        return `${head}\n${describeSchema(child, indent + 2)}`;
      }
      if (childType === 'ARRAY' && child?.items && indent < 6) {
        const itemType = child.items.type ?? (child.items.properties ? 'OBJECT' : 'ANY');
        const bounds =
          typeof child.minItems === 'number' && child.maxItems === child.minItems
            ? `，恰好 ${child.minItems} 项`
            : typeof child.minItems === 'number'
              ? `，至少 ${child.minItems} 项`
              : '';
        if (itemType === 'OBJECT' || child.items.properties) {
          return `${head}${bounds}\n${pad}    每项结构：\n${describeSchema(child.items, indent + 3)}`;
        }
        // 标量数组必须写明元素类型：只写 ARRAY 时模型会把 string[] 写成对象数组。
        const itemEnum = child.items.enum?.length ? `，只能取：${child.items.enum.join(' / ')}` : '';
        return `${head}${bounds}，元素为 ${itemType}${itemEnum}`;
      }
      return head;
    });
    return `${pad}对象，字段：\n${lines.join('\n')}`;
  }
  if (type === 'ARRAY') {
    return `数组，元素为 ${items ? describeSchema(items, indent + 1) : '任意值'}`;
  }
  return `${type ?? 'ANY'}${enumValues?.length ? `，只能取：${enumValues.join(' / ')}` : ''}`;
}

function buildContract(schema) {
  if (!schema) return '';
  return [
    '',
    '【输出格式（必须严格遵守）】',
    describeSchema(schema),
    '只输出一个合法 JSON 对象，不要 Markdown 围栏、不要前后解释文字。',
    '所有必填字段都要出现；数组元素必须完整。',
  ].join('\n');
}

/** 校验必填键、枚举、数组长度与元素类型。 */
function assertShape(value, schema, pathStr = 'root') {
  if (!schema || typeof schema !== 'object') return;
  if (schema.type === 'ARRAY' || Array.isArray(value)) {
    if (!Array.isArray(value)) throw new Error(`${pathStr} 应为数组`);
    if (typeof schema.minItems === 'number' && value.length < schema.minItems) {
      throw new Error(`${pathStr} 至少需要 ${schema.minItems} 项，实际 ${value.length} 项`);
    }
    if (typeof schema.maxItems === 'number' && value.length > schema.maxItems) {
      throw new Error(`${pathStr} 最多允许 ${schema.maxItems} 项，实际 ${value.length} 项`);
    }
    if (schema.items) value.forEach((item, i) => assertShape(item, schema.items, `${pathStr}[${i}]`));
    return;
  }
  if (schema.enum?.length && !schema.enum.includes(value)) {
    throw new Error(`${pathStr} 的值 ${JSON.stringify(value)} 不在允许范围：${schema.enum.join(' / ')}`);
  }
  if (schema.type === 'OBJECT' || schema.properties) {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
      throw new Error(`${pathStr} 应为对象`);
    }
    for (const key of schema.required ?? []) {
      if (!(key in value)) throw new Error(`${pathStr} 缺少必填字段 ${key}`);
    }
    for (const [key, child] of Object.entries(schema.properties ?? {})) {
      if (key in value) assertShape(value[key], child, `${pathStr}.${key}`);
    }
    return;
  }
  if (schema.type === 'STRING' && typeof value !== 'string') throw new Error(`${pathStr} 应为字符串`);
  if (schema.type === 'INTEGER' && !Number.isInteger(Number(value))) throw new Error(`${pathStr} 应为整数`);
  if (schema.type === 'NUMBER' && !Number.isFinite(Number(value))) throw new Error(`${pathStr} 应为数字`);
  if (schema.type === 'BOOLEAN' && typeof value !== 'boolean') throw new Error(`${pathStr} 应为布尔值`);
}

function extractJson(raw) {
  const trimmed = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  try {
    return JSON.parse(trimmed);
  } catch {
    const first = trimmed.indexOf('{');
    const last = trimmed.lastIndexOf('}');
    if (first >= 0 && last > first) return JSON.parse(trimmed.slice(first, last + 1));
    throw new Error('模型未返回合法 JSON');
  }
}

async function callModel(payload) {
  // 真实信封结构：input.assignment.{ objective, outputContract, context }
  // （早期版本我曾假设 input.context，导致模型只收到空对象。）
  const assignment = payload.input?.assignment ?? {};
  const context = assignment.context ?? payload.input?.context ?? {};
  const schema = assignment.outputContract ?? context.responseSchema ?? null;
  const system =
    typeof context.systemInstructions === 'string' ? context.systemInstructions : '';
  const userInput =
    typeof context.userInput === 'string' ? context.userInput : JSON.stringify(context.userInput ?? {});
  const objective = assignment.objective ?? payload.input?.orchestration?.objective ?? '';

  const messages = [
    ...(system ? [{ role: 'system', content: system }] : []),
    {
      role: 'user',
      content: [
        objective ? `【任务】${objective}` : '',
        userInput,
        buildContract(schema),
      ].filter(Boolean).join('\n\n'),
    },
  ];

  const started = Date.now();
  const resp = await fetch(`${ENDPOINT.replace(/\/+$/, '')}/chat/completions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: MODEL, messages, temperature: 0.7, max_tokens: MAX_TOKENS }),
  });
  if (!resp.ok) {
    const body = await resp.text().catch(() => '');
    throw new Error(`模型网关 ${resp.status}: ${body.slice(0, 300)}`);
  }
  const data = await resp.json();
  const choice = data.choices?.[0];
  if (choice?.finish_reason === 'length') {
    throw new Error('模型输出被长度上限截断；请提高 GATEKEEPER_MAX_TOKENS');
  }
  let text = choice?.message?.content ?? '';
  if (!text.trim()) throw new Error('模型返回空内容');

  if (schema) {
    let parsed;
    let lastReason = '';
    let conversation = messages;
    let current = text;
    // 大 schema（V3 directions 有 73 个必填字段、5 层嵌套）常需多轮修补；
    // 单次重试不够，改成最多 3 轮，每轮把具体出错路径回传给模型。
    const MAX_ATTEMPTS = 3;
    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
      try {
        parsed = extractJson(current);
        assertShape(parsed, schema);
        if (attempt > 0) log(`  ✓ 第 ${attempt + 1} 轮修补后通过契约`);
        break;
      } catch (err) {
        lastReason = err instanceof Error ? err.message : String(err);
        if (attempt === MAX_ATTEMPTS - 1) {
          throw new Error(lastReason);
        }
        log(`  第 ${attempt + 1} 轮未过契约：${lastReason}`);

        // 把出错路径对应的 schema 片段也附上，避免模型反复猜同一处。
        const pathHint = describePathForError(lastReason, schema);
        const retry = await fetch(`${ENDPOINT.replace(/\/+$/, '')}/chat/completions`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${API_KEY}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model: MODEL,
            temperature: 0.5,
            max_tokens: MAX_TOKENS,
            messages: [
              ...conversation,
              { role: 'assistant', content: current },
              {
                role: 'user',
                content: [
                  `上一次输出不符合要求：${lastReason}`,
                  pathHint ? `该字段在 schema 中的定义：\n${pathHint}` : '',
                  '请重新输出完整 JSON：保留已正确的内容，只修正上面指出的问题。',
                  '注意数组元素类型：schema 写 ARRAY 元素为 NUMBER 就必须是数字，不能是对象或字符串。',
                  '只输出 JSON 本体。',
                ].filter(Boolean).join('\n'),
              },
            ],
          }),
        });
        const retryData = await retry.json();
        const retryChoice = retryData.choices?.[0];
        if (retryChoice?.finish_reason === 'length') {
          throw new Error('重试仍被长度上限截断；请提高 GATEKEEPER_MAX_TOKENS');
        }
        current = retryChoice?.message?.content ?? '';
        if (!current.trim()) throw new Error('模型重试返回空内容');
        conversation = messages;
      }
    }
    return { result: parsed, ms: Date.now() - started };
  }

  return { result: text, ms: Date.now() - started };
}

/**
 * 从 "root.directions[0].audioSpec.motifs[0].appearances[0] 应为数字" 这类错误里
 * 还原出对应 schema 片段，帮助模型精确修正而不是整体重写。
 */
function describePathForError(reason, schema) {
  const match = /root((?:\.[A-Za-z_$][\w$]*|\[\d+\])+)/.exec(reason);
  if (!match) return '';
  const tokens = match[1].match(/\.[A-Za-z_$][\w$]*|\[\d+\]/g) ?? [];
  let node = schema;
  for (const token of tokens) {
    if (!node) return '';
    if (token.startsWith('[')) {
      node = node.items;
    } else {
      const key = token.slice(1);
      node = node.properties?.[key];
    }
  }
  return node ? describeSchema(node) : '';
}

function responseEnvelope({ taskId, state, result, message, error }) {
  const envelope = {
    protocolVersion: '1.0.0',
    taskId,
    sequence: 2,
    timestamp: new Date().toISOString(),
    state,
  };
  if (message) envelope.message = message;
  if (result !== undefined) envelope.result = result;
  if (error) envelope.error = error;
  return envelope;
}

async function writeResponse(n, envelope) {
  const target = path.join(OUTBOUND, `响应-${String(n).padStart(3, '0')}.md`);
  const tmp = `${target}.tmp-${process.pid}`;
  // 原子写：先写临时文件再 rename，避免工作台读到半个 JSON。
  await writeFile(tmp, JSON.stringify(envelope, null, 2), 'utf8');
  await rename(tmp, target);
  return target;
}

async function processOne(file) {
  const match = /^请求-(\d+)\.md$/.exec(file);
  if (!match) return;
  const n = match[1];

  // 不要移动原请求文件：工作台会用「请求文件是否存在」判断任务是否仍在排队。
  // 移走它会让工作台误判为 IPC_REQUEST_NOT_FOUND。改用 claim 目录里的标记文件去重。
  const marker = path.join(CLAIM_DIR, `${file}.processing`);
  try {
    await writeFile(marker, String(process.pid), { flag: 'wx' });
  } catch {
    return; // 已由本进程或上次运行认领
  }

  let payload;
  try {
    payload = extractPayload(await readFile(path.join(INBOUND, file), 'utf8'));
  } catch (err) {
    log(`✗ ${file} 解析失败：${err.message}`);
    await writeResponse(n, responseEnvelope({
      taskId: `hermes-ipc-${String(Number(n)).padStart(3, '0')}`,
      state: 'failed',
      error: { code: 'BAD_REQUEST_ENVELOPE', message: String(err.message), retryable: false },
    }));
    return;
  }

  log(`→ ${file}  kind=${payload.kind}  taskId=${payload.taskId}`);
  try {
    const { result, ms } = await callModel(payload);
    await writeResponse(n, responseEnvelope({
      taskId: payload.taskId, state: 'succeeded', result,
      message: `Hermes gatekeeper 完成于 ${ms}ms`,
    }));
    log(`✓ ${file}  succeeded in ${ms}ms`);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    log(`✗ ${file}  失败：${msg}`);
    await writeResponse(n, responseEnvelope({
      taskId: payload.taskId, state: 'failed',
      error: { code: 'GATEKEEPER_EXECUTION_FAILED', message: msg, retryable: true },
    }));
  }
}

async function main() {
  await mkdir(INBOUND, { recursive: true });
  await mkdir(OUTBOUND, { recursive: true });
  await mkdir(CLAIM_DIR, { recursive: true });
  log(`inbound=${INBOUND}`);
  log(`outbound=${OUTBOUND}`);
  log(`model=${MODEL} @ ${ENDPOINT}`);
  log('守护中…');

  const busy = new Set();
  for (;;) {
    let files = [];
    try {
      files = (await readdir(INBOUND)).filter((f) => /^请求-\d+\.md$/.test(f)).sort();
    } catch (err) {
      log(`读取 inbound 失败：${err.message}`);
    }
    for (const file of files) {
      if (busy.has(file)) continue;
      busy.add(file);
      processOne(file)
        .catch((err) => log(`未捕获错误 ${file}: ${err.message}`))
        .finally(() => busy.delete(file));
    }
    await new Promise((r) => setTimeout(r, POLL_MS));
  }
}

main().catch((err) => {
  console.error('[gatekeeper] 致命错误:', err);
  process.exit(1);
});