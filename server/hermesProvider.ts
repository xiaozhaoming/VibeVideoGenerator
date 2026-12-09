import type { GenerateContentParameters, GenerateContentResponse } from '@google/genai';

/**
 * Hermes-managed model-provider adapter for the local workbench.
 *
 * IMPORTANT EXECUTION BOUNDARY:
 * This adapter sends requests to the OpenAI-compatible model endpoint configured
 * for Hermes (HERMES_LLM_BASE_URL). It does NOT launch the Hermes CLI/Agent, use
 * its local tools, or enter its multi-agent orchestration runtime. If the product
 * requires Hermes Agent itself to plan/execute each task, replace this transport
 * with a Hermes runtime bridge rather than describing this HTTP adapter as that.
 *
 * The workbench's five AI endpoints were written against the Gemini SDK and
 * rely on `responseSchema` to force structured JSON. Rather than fork every
 * endpoint, this module exposes a drop-in client with the same
 * `models.generateContent(params)` surface, backed by an OpenAI-compatible
 * endpoint (Hermes' configured model provider).
 *
 * The Gemini JSON Schema is translated into an explicit prompt contract and
 * the reply is parsed and shape-checked before it is returned, so a malformed
 * model reply surfaces as a real error instead of leaking into the UI.
 */

export interface HermesProviderConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
  /** Request timeout in ms. Default: 90s (video project generation is slow). */
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

export function resolveHermesConfig(env: NodeJS.ProcessEnv = process.env): HermesProviderConfig {
  const baseUrl =
    env.HERMES_LLM_BASE_URL ??
    env.AI_BASE_URL ??
    'https://token-plan.cn-beijing.maas.aliyuncs.com/compatible-mode/v1';
  const apiKey = env.HERMES_LLM_API_KEY ?? env.ALIYUN_TOKEN_PLAN_KEY ?? '';
  const model = env.HERMES_LLM_MODEL ?? 'deepseek-v4.1-flash-1017';

  if (!apiKey) {
    throw new Error(
      'Hermes 驱动模式下未找到模型凭据：请设置 HERMES_LLM_API_KEY，或让进程继承 ALIYUN_TOKEN_PLAN_KEY。'
    );
  }
  return { baseUrl: baseUrl.replace(/\/+$/, ''), apiKey, model };
}

type JsonSchema = Record<string, unknown>;

/** Renders a Gemini-style schema into a compact, unambiguous prompt contract. */
function describeSchema(schema: JsonSchema): string {
  const type = schema.type as string | undefined;
  const description = schema.description as string | undefined;
  const props = schema.properties as Record<string, JsonSchema> | undefined;
  const items = schema.items as JsonSchema | undefined;
  const required = (schema.required as string[] | undefined) ?? [];
  const enumValues = schema.enum as unknown[] | undefined;

  if (type === 'OBJECT' || props) {
    const fields = Object.entries(props ?? {}).map(([key, child]) => {
      const mark = required.includes(key) ? '必填' : '可选';
      const childEnum = child.enum as unknown[] | undefined;
      const suffix = childEnum?.length ? `，只能取：${childEnum.join(' / ')}` : '';
      const countSuffix =
        child.type === 'ARRAY' && typeof child.minItems === 'number' && child.maxItems === child.minItems
          ? `，恰好 ${child.minItems} 项`
          : child.type === 'ARRAY' && typeof child.minItems === 'number'
            ? `，至少 ${child.minItems} 项`
            : '';
      return `  - "${key}" (${mark}) ${child.type ?? 'ANY'}${child.description ? `：${child.description}` : ''}${suffix}${countSuffix}`;
    });
    return `对象${description ? `（${description}）` : ''}，字段：\n${fields.join('\n')}`;
  }
  if (type === 'ARRAY') {
    const count =
      schema.minItems !== undefined && schema.maxItems !== undefined
        ? schema.minItems === schema.maxItems
          ? `，恰好 ${schema.minItems} 项`
          : `，${schema.minItems}–${schema.maxItems} 项`
        : schema.minItems !== undefined
          ? `，至少 ${schema.minItems} 项`
          : '';
    return `数组${description ? `（${description}）` : ''}${count}，元素为 ${items ? describeSchema(items) : '任意值'}`;
  }
  return `${type ?? 'ANY'}${description ? `（${description}）` : ''}${
    enumValues?.length ? `，只能取：${enumValues.join(' / ')}` : ''
  }`;
}

/** Renders a compact JSON skeleton so complex nested schemas are unambiguous. */
function buildSkeleton(schema: JsonSchema, depth = 0): unknown {
  const type = schema.type as string | undefined;
  const props = schema.properties as Record<string, JsonSchema> | undefined;
  const items = schema.items as JsonSchema | undefined;

  if (depth > 4) return null;

  if (type === 'OBJECT' || props) {
    const out: Record<string, unknown> = {};
    for (const [key, child] of Object.entries(props ?? {})) {
      out[key] = buildSkeleton(child, depth + 1);
    }
    return out;
  }
  if (type === 'ARRAY') {
    return items ? [buildSkeleton(items, depth + 1)] : [];
  }
  if (type === 'NUMBER' || type === 'INTEGER') return 0;
  if (type === 'BOOLEAN') return false;
  if (type === 'STRING') {
    const enumValues = schema.enum as unknown[] | undefined;
    if (Array.isArray(enumValues) && enumValues.length) return enumValues[0];
    return schema.description ? `<${String(schema.description).slice(0, 40)}>` : 'string';
  }
  return null;
}

/** Builds the instruction that makes a chat model emit schema-conforming JSON. */
export function buildJsonContract(schema: JsonSchema | undefined, mimeType: string | undefined): string {
  if (!schema) return '';
  const wantsJson = !mimeType || mimeType.includes('json');
  if (!wantsJson) return '';

  const fields = describeSchema(schema);
  const skeleton = JSON.stringify(buildSkeleton(schema), null, 2);

  return [
    '',
    '【输出格式（必须严格遵守）】',
    fields,
    '',
    '必须完整复制下面这个 JSON 结构，逐字段填真实内容，不得省略任何键：',
    '```json',
    skeleton,
    '```',
    '只输出一个合法 JSON 对象，不要 Markdown 围栏、不要前后解释文字。',
    '所有必填字段都要出现；数组长度按内容需要，不要用占位文本。',
  ].join('\n');
}

/** Pulls the first JSON object out of a model reply that may add prose or fences. */
export function extractJsonObject(raw: string): unknown {
  const trimmed = raw.trim();
  const unfenced = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')
    .trim();
  const candidates = [unfenced];
  const first = unfenced.indexOf('{');
  const last = unfenced.lastIndexOf('}');
  if (first >= 0 && last > first) candidates.push(unfenced.slice(first, last + 1));

  let lastError: unknown;
  for (const candidate of candidates) {
    try {
      return JSON.parse(candidate) as unknown;
    } catch (err) {
      lastError = err;
    }
  }
  throw new Error(
    `模型未返回合法 JSON：${lastError instanceof Error ? lastError.message : '解析失败'}`
  );
}

interface SchemaRule {
  required: string[];
  props: Record<string, SchemaRule>;
  isArray: boolean;
  items?: SchemaRule;
  enumValues?: unknown[];
  minItems?: number;
  maxItems?: number;
}

function toRule(schema: JsonSchema | undefined): SchemaRule {
  if (!schema) return { required: [], props: {}, isArray: false };
  const props = (schema.properties as Record<string, JsonSchema> | undefined) ?? {};
  return {
    required: (schema.required as string[] | undefined) ?? [],
    props: Object.fromEntries(Object.entries(props).map(([k, v]) => [k, toRule(v)])),
    isArray: schema.type === 'ARRAY',
    items: schema.type === 'ARRAY' && schema.items ? toRule(schema.items as JsonSchema) : undefined,
    enumValues: schema.enum as unknown[] | undefined,
    minItems: typeof schema.minItems === 'number' ? schema.minItems : undefined,
    maxItems: typeof schema.maxItems === 'number' ? schema.maxItems : undefined,
  };
}

/**
 * Verifies the reply has every required key with a compatible primitive type.
 * Deliberately shallow: it guards the UI contract, it is not a full validator.
 */
export function assertShape(value: unknown, schema: JsonSchema | undefined, path = 'root'): void {
  if (!schema) return;
  const rule = toRule(schema);

  if (rule.isArray) {
    if (!Array.isArray(value)) throw new Error(`模型返回的 ${path} 应为数组。`);
    if (rule.minItems !== undefined && value.length < rule.minItems) {
      throw new Error(`${path} 至少需要 ${rule.minItems} 项，实际返回 ${value.length} 项。`);
    }
    if (rule.maxItems !== undefined && value.length > rule.maxItems) {
      throw new Error(`${path} 最多允许 ${rule.maxItems} 项，实际返回 ${value.length} 项。`);
    }
    if (rule.items) {
      value.forEach((item, i) => checkRule(item, rule.items!, `${path}[${i}]`));
    }
    return;
  }

  checkRule(value, rule, path);
}

function checkRule(value: unknown, rule: SchemaRule, path: string): void {
  if (rule.enumValues?.length && !rule.enumValues.includes(value)) {
    throw new Error(
      `${path} 的值 ${JSON.stringify(value)} 不在允许范围内，只能取：${rule.enumValues.join(' / ')}`
    );
  }
  // Array nodes carry no properties; without this branch their items were
  // never validated, so enum/type violations nested in lists slipped through.
  if (rule.isArray) {
    if (!Array.isArray(value)) throw new Error(`模型返回的 ${path} 应为数组。`);
    if (rule.minItems !== undefined && value.length < rule.minItems) {
      throw new Error(`${path} 至少需要 ${rule.minItems} 项，实际返回 ${value.length} 项。`);
    }
    if (rule.maxItems !== undefined && value.length > rule.maxItems) {
      throw new Error(`${path} 最多允许 ${rule.maxItems} 项，实际返回 ${value.length} 项。`);
    }
    if (rule.items) {
      value.forEach((item, i) => checkRule(item, rule.items!, `${path}[${i}]`));
    }
    return;
  }
  if (Object.keys(rule.props).length === 0) return;
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error(`模型返回的 ${path} 应为对象。`);
  }
  const record = value as Record<string, unknown>;
  for (const key of rule.required) {
    if (!(key in record)) throw new Error(`模型返回的 JSON 缺少必填字段 ${path}.${key}。`);
  }
  for (const [key, child] of Object.entries(rule.props)) {
    if (!(key in record)) continue;
    if (child.isArray && !Array.isArray(record[key])) {
      throw new Error(`模型返回的 ${path}.${key} 应为数组。`);
    }
    // Always delegate: leaf fields (enum / primitive) need checking too.
    checkRule(record[key], child, `${path}.${key}`);
  }
}

/** Minimal stand-in for the Gemini client used by every AI endpoint. */
export class HermesGeminiCompatClient {
  constructor(private readonly config: HermesProviderConfig) {}

  readonly models = {
    generateContent: async (
      params: GenerateContentParameters
    ): Promise<GenerateContentResponse> => {
      const { systemInstruction, contents, config } = params as {
        systemInstruction?: string;
        contents: string;
        config?: { responseMimeType?: string; responseSchema?: JsonSchema };
      };

      const contract = buildJsonContract(config?.responseSchema, config?.responseMimeType);
      const messages = [
        ...(systemInstruction ? [{ role: 'system' as const, content: systemInstruction }] : []),
        { role: 'user' as const, content: `${contents}${contract}` },
      ];

      const fetchImpl = this.config.fetchImpl ?? fetch;

      const callModel = async (msgs: Array<{ role: string; content: string }>): Promise<string> => {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), this.config.timeoutMs ?? 90_000);
        try {
          const resp = await fetchImpl(`${this.config.baseUrl}/chat/completions`, {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${this.config.apiKey}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ model: this.config.model, messages: msgs, temperature: 0.7 }),
            signal: controller.signal,
          });
          if (!resp.ok) {
            const body = await resp.text().catch(() => '');
            throw new Error(`模型网关返回 ${resp.status}：${body.slice(0, 300)}`);
          }
          const payload = (await resp.json()) as {
            choices?: Array<{ message?: { content?: string } }>;
            error?: { message?: string };
          };
          if (payload.error?.message) throw new Error(payload.error.message);
          const text = payload.choices?.[0]?.message?.content ?? '';
          if (!text.trim()) throw new Error('模型返回了空内容。');
          return text;
        } finally {
          clearTimeout(timeout);
        }
      };

      const raw = await callModel(messages);

      if (config?.responseSchema) {
        // One corrective retry: tell the model exactly what was wrong instead of
        // failing the user's action on a single malformed reply.
        let parsed: unknown;
        try {
          parsed = extractJsonObject(raw);
          assertShape(parsed, config.responseSchema);
        } catch (firstErr) {
          const reason = firstErr instanceof Error ? firstErr.message : '格式不符';
          const corrected = await callModel([
            ...messages,
            { role: 'assistant', content: raw.slice(0, 1500) },
            {
              role: 'user',
              content: `你上一次的输出不符合要求：${reason}\n请重新输出完整 JSON，必须包含所有必填键，只输出 JSON 本体。`,
            },
          ]);
          parsed = extractJsonObject(corrected);
          assertShape(parsed, config.responseSchema);
        }
        return { text: JSON.stringify(parsed) } as GenerateContentResponse;
      }
      return { text: raw } as GenerateContentResponse;
    },
  };
}

export type AiExecutionMode = 'hermes' | 'gemini' | 'seat';

/**
 * Resolve the single application-wide LLM execution mode.
 *
 * Local/default mode is Hermes. Gemini is a legacy/hosted compatibility
 * option and must be selected explicitly with AI_MODE=gemini. "seat" is
 * manual JSON handoff only and intentionally performs no in-workbench LLM call.
 * AI_MODE takes precedence over VITE_AI_MODE so the server has one authority.
 */
export function resolveAiExecutionMode(env: NodeJS.ProcessEnv = process.env): AiExecutionMode {
  const configured = (env.AI_MODE || env.VITE_AI_MODE || 'hermes').trim().toLowerCase();
  if (configured === 'hermes' || configured === 'gemini' || configured === 'seat') {
    return configured;
  }
  throw new Error(
    `Unsupported AI_MODE "${configured}". Use "hermes" for local workbench, "gemini" only for explicit legacy hosting, or "seat" for manual JSON handoff.`
  );
}

/** True when the server should route every LLM request through Hermes' configured model provider. */
export function isHermesMode(env: NodeJS.ProcessEnv = process.env): boolean {
  return resolveAiExecutionMode(env) === 'hermes';
}