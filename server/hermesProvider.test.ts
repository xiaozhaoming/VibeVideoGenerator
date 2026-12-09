import test from 'node:test';
import assert from 'node:assert/strict';
import {
  HermesGeminiCompatClient,
  assertShape,
  buildJsonContract,
  extractJsonObject,
  resolveHermesConfig,
  resolveAiExecutionMode,
  isHermesMode,
} from './hermesProvider.js';

const schema = {
  type: 'OBJECT',
  properties: {
    reply: { type: 'STRING', description: 'concise reply' },
    ready: { type: 'BOOLEAN' },
    facts: { type: 'ARRAY', items: { type: 'STRING' } },
  },
  required: ['reply', 'ready', 'facts'],
};

test('resolveHermesConfig requires a credential and trims the base url', () => {
  assert.throws(() => resolveHermesConfig({} as NodeJS.ProcessEnv), /未找到模型凭据/);

  const cfg = resolveHermesConfig({
    ALIYUN_TOKEN_PLAN_KEY: 'k',
    HERMES_LLM_BASE_URL: 'https://example.test/v1///',
  } as unknown as NodeJS.ProcessEnv);
  assert.equal(cfg.baseUrl, 'https://example.test/v1');
  assert.equal(cfg.apiKey, 'k');
});

test('buildJsonContract renders a copyable skeleton with every required key', () => {
  const contract = buildJsonContract(schema, 'application/json');
  assert.match(contract, /"reply"/);
  assert.match(contract, /"ready"/);
  assert.match(contract, /"facts"/);
  assert.match(contract, /只输出一个合法 JSON 对象/);
});

test('extractJsonObject survives fences and leading prose', () => {
  assert.deepEqual(extractJsonObject('```json\n{"a":1}\n```'), { a: 1 });
  assert.deepEqual(extractJsonObject('好的，结果如下：{"a":1} 以上。'), { a: 1 });
  assert.throws(() => extractJsonObject('没有 JSON'), /未返回合法 JSON/);
});

test('assertShape rejects replies missing required keys or with wrong types', () => {
  assertShape({ reply: 'x', ready: true, facts: ['a'] }, schema);
  assert.throws(() => assertShape({ reply: 'x', ready: true }, schema), /缺少必填字段/);
  assert.throws(() => assertShape({ reply: 'x', ready: true, facts: 'a' }, schema), /应为数组/);
});

test('client retries once with a correction when the first reply breaks the schema', async () => {
  const calls: unknown[] = [];
  const replies = ['抱歉我不能这么做', '{"reply":"好的","ready":true,"facts":["f1"]}'];
  const fakeClient = new HermesGeminiCompatClient({
    baseUrl: 'https://example.test/v1',
    apiKey: 'k',
    model: 'm',
    fetchImpl: (async (_url: string, init: { body: string }) => {
      calls.push(JSON.parse(init.body));
      return {
        ok: true,
        json: async () => ({ choices: [{ message: { content: replies[calls.length - 1] } }] }),
      };
    }) as unknown as typeof fetch,
  });

  const res = await fakeClient.models.generateContent({
    model: 'm',
    contents: '写三套方案',
    config: { responseMimeType: 'application/json', responseSchema: schema },
  } as never);

  assert.equal(calls.length, 2, 'expected one corrective retry');
  const parsed = JSON.parse((res as { text: string }).text);
  assert.equal(parsed.reply, '好的');
  assert.deepEqual(parsed.facts, ['f1']);
});

test('client surfaces a hard error when the retry still violates the schema', async () => {
  const fakeClient = new HermesGeminiCompatClient({
    baseUrl: 'https://example.test/v1',
    apiKey: 'k',
    model: 'm',
    fetchImpl: (async () => ({
      ok: true,
      json: async () => ({ choices: [{ message: { content: '{"reply":"x"}' } }] }),
    })) as unknown as typeof fetch,
  });

  await assert.rejects(
    () =>
      fakeClient.models.generateContent({
        model: 'm',
        contents: 'x',
        config: { responseMimeType: 'application/json', responseSchema: schema },
      } as never),
    /缺少必填字段/
  );
});
test('assertShape rejects values outside a declared enum', () => {
  const enumSchema = {
    type: 'OBJECT',
    properties: { themeId: { type: 'STRING', enum: ['a-theme', 'b-theme'] } },
    required: ['themeId'],
  };
  assertShape({ themeId: 'a-theme' }, enumSchema);
  assert.throws(() => assertShape({ themeId: 'made-up' }, enumSchema), /不在允许范围内/);
});

test('enum values appear in the generated contract so the model sees the allowed set', () => {
  const contract = buildJsonContract(
    {
      type: 'OBJECT',
      properties: { themeId: { type: 'STRING', enum: ['obsidian-gold', 'cyan-blueprint'] } },
      required: ['themeId'],
    },
    'application/json'
  );
  assert.match(contract, /obsidian-gold \/ cyan-blueprint/);
});

test('enum violations nested inside an array are reported with a precise path', () => {
  const listSchema = {
    type: 'OBJECT',
    properties: {
      mocks: {
        type: 'ARRAY',
        items: {
          type: 'OBJECT',
          properties: {
            name: { type: 'STRING' },
            themeId: { type: 'STRING', enum: ['obsidian-gold', 'cyan-blueprint'] },
          },
          required: ['name', 'themeId'],
        },
      },
    },
    required: ['mocks'],
  };

  assertShape({ mocks: [{ name: 'A', themeId: 'obsidian-gold' }] }, listSchema);
  assert.throws(
    () => assertShape({ mocks: [{ name: 'A', themeId: 'quantum-blue' }] }, listSchema),
    /root\.mocks\[0\]\.themeId/
  );
});

test('client retries when an enum inside an array is invalid', async () => {
  const listSchema = {
    type: 'OBJECT',
    properties: {
      mocks: {
        type: 'ARRAY',
        items: {
          type: 'OBJECT',
          properties: {
            name: { type: 'STRING' },
            themeId: { type: 'STRING', enum: ['obsidian-gold', 'cyan-blueprint'] },
          },
          required: ['name', 'themeId'],
        },
      },
    },
    required: ['mocks'],
  };

  const replies = [
    '{"mocks":[{"name":"A","themeId":"neon-causality"}]}',
    '{"mocks":[{"name":"A","themeId":"obsidian-gold"}]}',
  ];
  let calls = 0;
  const client = new HermesGeminiCompatClient({
    baseUrl: 'https://example.test/v1',
    apiKey: 'k',
    model: 'm',
    fetchImpl: (async () => {
      const content = replies[calls++];
      return { ok: true, json: async () => ({ choices: [{ message: { content } }] }) };
    }) as unknown as typeof fetch,
  });

  const res = await client.models.generateContent({
    model: 'm',
    contents: 'x',
    config: { responseMimeType: 'application/json', responseSchema: listSchema },
  } as never);

  assert.equal(calls, 2, 'expected a corrective retry after the invalid enum');
  const parsed = JSON.parse((res as { text: string }).text);
  assert.equal(parsed.mocks[0].themeId, 'obsidian-gold');
});

test('array length bounds are enforced and mentioned in the contract', () => {
  const bounded = {
    type: 'OBJECT',
    properties: {
      mocks: { type: 'ARRAY', minItems: 3, maxItems: 3, items: { type: 'STRING' } },
    },
    required: ['mocks'],
  };
  assertShape({ mocks: ['a', 'b', 'c'] }, bounded);
  assert.throws(() => assertShape({ mocks: ['a', 'b'] }, bounded), /至少需要 3 项/);
  assert.throws(() => assertShape({ mocks: ['a', 'b', 'c', 'd'] }, bounded), /最多允许 3 项/);
  assert.match(buildJsonContract(bounded, 'application/json'), /恰好 3 项/);
});


test('local workbench defaults to Hermes when no provider mode is configured', () => {
  assert.equal(resolveAiExecutionMode({} as NodeJS.ProcessEnv), 'hermes');
  assert.equal(isHermesMode({} as NodeJS.ProcessEnv), true);
});

test('Hermes is the local default and Gemini requires an explicit opt-in', () => {
  assert.equal(resolveAiExecutionMode({ AI_MODE: 'hermes' } as NodeJS.ProcessEnv), 'hermes');
  assert.equal(resolveAiExecutionMode({ AI_MODE: 'gemini' } as NodeJS.ProcessEnv), 'gemini');
  assert.equal(resolveAiExecutionMode({ VITE_AI_MODE: 'gemini' } as NodeJS.ProcessEnv), 'gemini');
  assert.equal(resolveAiExecutionMode({ AI_MODE: 'hermes', VITE_AI_MODE: 'gemini' } as NodeJS.ProcessEnv), 'hermes');
});

test('manual seat mode is explicit file handoff and does not masquerade as Hermes mode', () => {
  assert.equal(resolveAiExecutionMode({ AI_MODE: 'seat', VITE_AI_MODE: 'seat' } as NodeJS.ProcessEnv), 'seat');
  assert.equal(isHermesMode({ AI_MODE: 'seat' } as NodeJS.ProcessEnv), false);
});

test('unknown provider modes fail closed instead of silently falling back', () => {
  assert.throws(
    () => resolveAiExecutionMode({ AI_MODE: 'auto' } as NodeJS.ProcessEnv),
    /Unsupported AI_MODE/
  );
});
