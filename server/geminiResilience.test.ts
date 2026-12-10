import test from 'node:test';
import assert from 'node:assert/strict';
import { ThinkingLevel } from '@google/genai';
import {
  formatGeminiApiError,
  generateContentWithRetry,
  parseGeminiError,
  type GenerateContentClient,
} from './geminiResilience.js';

test('parseGeminiError and formatGeminiApiError extract JSON-wrapped 503 UNAVAILABLE cleanly', () => {
  const raw503 = new Error(
    '{"error":{"code":503,"message":"This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again later.","status":"UNAVAILABLE"}}'
  );

  const parsed = parseGeminiError(raw503);
  assert.equal(parsed.code, 503);
  assert.equal(parsed.statusText, 'UNAVAILABLE');
  assert.match(parsed.rawMessage, /high demand/);

  const formatted = formatGeminiApiError(raw503, '生成失败');
  assert.equal(formatted.status, 503);
  assert.equal(formatted.retryable, true);
  assert.doesNotMatch(formatted.message, /\{.*"error"/);
  assert.match(formatted.message, /503/);
});

test('formatGeminiApiError handles 429 and 403 without swallowing auth errors', () => {
  const err429 = new Error('{"error":{"code":429,"message":"Quota exceeded","status":"RESOURCE_EXHAUSTED"}}');
  const f429 = formatGeminiApiError(err429, '失败');
  assert.equal(f429.status, 429);
  assert.equal(f429.retryable, true);
  assert.match(f429.message, /429/);

  const err403 = new Error('{"error":{"code":403,"message":"API key invalid","status":"PERMISSION_DENIED"}}');
  const f403 = formatGeminiApiError(err403, '失败');
  assert.equal(f403.status, 403);
  assert.equal(f403.retryable, false);
  assert.match(f403.message, /Secrets/);
});

test('generateContentWithRetry recovers after transient 503 failures using backoff', async () => {
  let calls = 0;
  const sleeps: number[] = [];

  const mockClient: GenerateContentClient = {
    models: {
      generateContent: async (params) => {
        calls += 1;
        assert.equal(params.model, 'gemini-4-hydrogen');
        if (calls < 3) {
          throw new Error(
            '{"error":{"code":503,"message":"This model is currently experiencing high demand.","status":"UNAVAILABLE"}}'
          );
        }
        return { text: '{"ok":true}' } as never;
      },
    },
  };

  const res = await generateContentWithRetry(
    mockClient,
    { model: 'gemini-4-hydrogen', contents: 'hi' },
    {
      retryDelaysMs: [100, 200],
      sleep: async (ms) => {
        sleeps.push(ms);
      },
      jitterRandom: () => 0,
    }
  );

  assert.equal(res.text, '{"ok":true}');
  assert.equal(calls, 3);
  assert.deepEqual(sleeps, [100, 200]);
});

test('generateContentWithRetry falls back once to gemini-3.5-flash-lite on persistent 503 and downgrades XHIGH', async () => {
  const calledModels: string[] = [];
  const calledLevels: unknown[] = [];

  const mockClient: GenerateContentClient = {
    models: {
      generateContent: async (params) => {
        calledModels.push(params.model);
        calledLevels.push(params.config?.thinkingConfig?.thinkingLevel);
        if (params.model === 'gemini-4-hydrogen') {
          throw new Error(
            '{"error":{"code":503,"message":"This model is currently experiencing high demand.","status":"UNAVAILABLE"}}'
          );
        }
        return { text: '{"fallback":true}' } as never;
      },
    },
  };

  const res = await generateContentWithRetry(
    mockClient,
    {
      model: 'gemini-4-hydrogen',
      contents: 'hi',
      config: { thinkingConfig: { thinkingLevel: ThinkingLevel.XHIGH } },
    },
    {
      retryDelaysMs: [50],
      sleep: async () => {},
      jitterRandom: () => 0,
    }
  );

  assert.equal(res.text, '{"fallback":true}');
  assert.deepEqual(calledModels, ['gemini-4-hydrogen', 'gemini-4-hydrogen', 'gemini-3.5-flash-lite']);
  assert.deepEqual(calledLevels, [ThinkingLevel.XHIGH, ThinkingLevel.XHIGH, ThinkingLevel.HIGH]);
});

test('generateContentWithRetry does not retry or fall back on 403/invalid key errors', async () => {
  let calls = 0;

  const mockClient: GenerateContentClient = {
    models: {
      generateContent: async () => {
        calls += 1;
        throw new Error('{"error":{"code":403,"message":"API_KEY_INVALID","status":"PERMISSION_DENIED"}}');
      },
    },
  };

  await assert.rejects(
    () =>
      generateContentWithRetry(
        mockClient,
        { model: 'gemini-4-hydrogen', contents: 'hi' },
        { retryDelaysMs: [50, 100], sleep: async () => {} }
      ),
    /API_KEY_INVALID/
  );
  assert.equal(calls, 1);
});

test('formatGeminiApiError and generateContentWithRetry stop immediately on 402 prepayment credits depleted', async () => {
  const err402 = new Error(
    '{"error":{"code":402,"message":"Your prepayment credits are depleted. Please go to AI Studio at https://ai.studio/projects to manage your project and billing.","status":"RESOURCE_EXHAUSTED"}}'
  );
  const formatted = formatGeminiApiError(err402, '失败');
  assert.equal(formatted.status, 402);
  assert.equal(formatted.retryable, false);
  assert.match(formatted.message, /402/);
  assert.match(formatted.message, /ai\.studio\/projects/);

  let calls = 0;
  const mockClient: GenerateContentClient = {
    models: {
      generateContent: async () => {
        calls += 1;
        throw err402;
      },
    },
  };

  await assert.rejects(
    () =>
      generateContentWithRetry(
        mockClient,
        { model: 'gemini-4-hydrogen', contents: 'hi' },
        { retryDelaysMs: [50, 100], sleep: async () => {} }
      ),
    /prepayment credits are depleted/
  );
  assert.equal(calls, 1);
});
