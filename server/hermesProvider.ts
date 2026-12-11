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
  /**
   * Output token ceiling. Matters for large structured payloads: providers
   * default to a low cap (often 2-4k), which truncates a multi-direction
   * CreativeSpec mid-object and surfaces as "missing required field".
   *
   * Measured on this gateway: one compact direction costs ~715 completion
   * tokens of which ~391 are reasoning, so a three-direction CreativeSpec with
   * full visual/audio specs needs far more than the old 8192 default.
   */
  maxOutputTokens?: number;
  /**
   * Thinking budget forwarded to the provider. DeepSeek-class models spend the
   * majority of their output on reasoning by default (measured: 231 of 313
   * tokens on a trivial comparison), which is the difference between a 2s and a
   * 140s call. 'none' disables it, 'low' keeps a little.
   */
  reasoningEffort?: string;
  fetchImpl?: typeof fetch;
}

export function resolveHermesConfig(env: NodeJS.ProcessEnv = process.env): HermesProviderConfig {
  const baseUrl =
    env.HERMES_LLM_BASE_URL ??
    env.AI_BASE_URL ??
    'https://token-plan.cn-beijing.maas.aliyuncs.com/compatible-mode/v1';
  const apiKey = env.HERMES_LLM_API_KEY ?? env.ALIYUN_TOKEN_PLAN_KEY ?? '';
  const model = env.HERMES_LLM_MODEL ?? 'deepseek-v4.1-flash-1017';
  const configuredMax = Number(env.HERMES_LLM_MAX_OUTPUT_TOKENS);

  if (!apiKey) {
    throw new Error(
      'Hermes 驱动模式下未找到模型凭据：请设置 HERMES_LLM_API_KEY，或让进程继承 ALIYUN_TOKEN_PLAN_KEY。'
    );
  }
  return {
    baseUrl: baseUrl.replace(/\/+$/, ''),
    apiKey,
    model,
    maxOutputTokens: Number.isFinite(configuredMax) && configuredMax > 0 ? configuredMax : 32768,
    reasoningEffort: (env.HERMES_LLM_REASONING_EFFORT ?? 'low').trim() || undefined,
    timeoutMs: Number(env.HERMES_LLM_TIMEOUT_MS) || 180_000,
  };
}

type JsonSchema = Record<string, unknown>;

/**
 * Renders a schema as an indented field tree.
 *
 * Depth matters: the V3 CreativeSpec nests required objects five levels deep.
 * A flat one-level listing told the model nothing about `audioSpec`, so it
 * kept emitting non-objects for `emotionalArrangement`/`emotionalArc` items
 * and failed validation on every attempt.
 */
function describeSchema(schema: JsonSchema, indent = 0): string {
  const pad = '  '.repeat(indent);
  const type = schema.type as string | undefined;
  const description = schema.description as string | undefined;
  const props = schema.properties as Record<string, JsonSchema> | undefined;
  const items = schema.items as JsonSchema | undefined;
  const required = (schema.required as string[] | undefined) ?? [];
  const enumValues = schema.enum as unknown[] | undefined;

  if (type === 'OBJECT' || props) {
    const entries = Object.entries(props ?? {});
    if (entries.length === 0) return `${pad}对象${description ? `（${description}）` : ''}（空）`;
    const fields = entries.map(([key, child]) => {
      const mark = required.includes(key) ? '必填' : '可选';
      const childType = (child.type as string | undefined) ?? (child.properties ? 'OBJECT' : 'ANY');
      const childEnum = child.enum as unknown[] | undefined;
      const extras = childEnum?.length ? `，只能取：${childEnum.join(' / ')}` : '';
      const head = `${pad}  - "${key}" (${mark}) ${childType}${child.description ? `：${child.description}` : ''}${extras}`;
      // Object and array-of-object children must be expanded, or the model
      // never learns the shape of the payload it is asked to produce.
      if ((childType === 'OBJECT' || child.properties) && indent < 6) {
        return `${head}\n${describeSchema(child, indent + 2)}`;
      }
      if (childType === 'ARRAY' && child.items && indent < 6) {
        const itemSchema = child.items as JsonSchema;
        const itemType = (itemSchema.type as string | undefined) ?? (itemSchema.properties ? 'OBJECT' : 'ANY');
        const bounds =
          typeof child.minItems === 'number' && child.maxItems === child.minItems
            ? `，恰好 ${child.minItems} 项`
            : typeof child.minItems === 'number'
              ? `，至少 ${child.minItems} 项`
              : '';
        if (itemType === 'OBJECT' || itemSchema.properties) {
          return `${head}${bounds}\n${pad}    每项结构：\n${describeSchema(itemSchema, indent + 3)}`;
        }
        return `${head}${bounds}`;
      }
      return head;
    });
    return `${pad}对象${description ? `（${description}）` : ''}，字段：\n${fields.join('\n')}`;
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
    return `数组${description ? `（${description}）` : ''}${count}，元素为 ${items ? describeSchema(items, indent + 1) : '任意值'}`;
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
  /** Declared JSON type, used to reject e.g. a string where an object belongs. */
  type?: string;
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
    type: typeof schema.type === 'string' ? schema.type : undefined,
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
  // Enforce the declared type. Without this a model that returns
  // `sources: ["…"]` instead of `sources: [{…}]` passed validation and only
  // failed much later inside the UI.
  if (rule.type === 'OBJECT' || Object.keys(rule.props).length > 0) {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
      throw new Error(`模型返回的 ${path} 应为对象。`);
    }
  } else if (rule.type === 'STRING' && typeof value !== 'string') {
    if (typeof value === 'number' || typeof value === 'boolean') {
      // Tolerated here; parent container coerces primitive to string before calling checkRule
    } else {
      throw new Error(`模型返回的 ${path} 应为字符串。`);
    }
  } else if (rule.type === 'NUMBER' && !Number.isFinite(Number(value))) {
    throw new Error(`模型返回的 ${path} 应为数字。`);
  } else if (rule.type === 'INTEGER' && !Number.isInteger(Number(value))) {
    throw new Error(`模型返回的 ${path} 应为整数。`);
  } else if (rule.type === 'BOOLEAN' && typeof value !== 'boolean') {
    throw new Error(`模型返回的 ${path} 应为布尔值。`);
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
      value.forEach((item, i) => {
        if (
          rule.items!.type === 'STRING' &&
          (typeof item === 'number' || typeof item === 'boolean')
        ) {
          value[i] = String(item);
        }
        checkRule(value[i], rule.items!, `${path}[${i}]`);
      });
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
    // P2-2: Coerce bare number/boolean to string for STRING fields (e.g. secondaryLabel: 58 -> "58")
    if (
      child.type === 'STRING' &&
      (typeof record[key] === 'number' || typeof record[key] === 'boolean')
    ) {
      record[key] = String(record[key]);
    }
    if (child.isArray && !Array.isArray(record[key])) {
      throw new Error(`模型返回的 ${path}.${key} 应为数组。`);
    }
    // Always delegate: leaf fields (enum / primitive) need checking too.
    checkRule(record[key], child, `${path}.${key}`);
  }
}

type ChatMessage = { role: string; content: string | Array<Record<string, unknown>> };

/**
 * Normalizes Gemini-shaped `contents` into an OpenAI-compatible user message body.
 *
 * `contents` is either a plain string (every text endpoint) or a
 * `[{ role, parts: [{ text }, { inlineData: { mimeType, data } }] }]` array
 * (the multimodal vision audit). Interpolating the array into a template string
 * sent the literal text "[object Object]" to the model, so the audit scored
 * frames it never received and still returned a verdict.
 */
export function toOpenAiUserContent(
  contents: unknown,
  contract: string
): string | Array<Record<string, unknown>> {
  if (typeof contents === 'string') return `${contents}${contract}`;
  if (!Array.isArray(contents)) return `${contents == null ? '' : String(contents)}${contract}`;

  const parts: Array<Record<string, unknown>> = [];
  for (const entry of contents) {
    const entryParts = (entry as { parts?: unknown })?.parts;
    if (!Array.isArray(entryParts)) continue;
    for (const rawPart of entryParts) {
      const part = rawPart as { text?: unknown; inlineData?: { mimeType?: string; data?: string } };
      if (typeof part?.text === 'string' && part.text) {
        parts.push({ type: 'text', text: part.text });
      }
      const inline = part?.inlineData;
      if (inline?.data) {
        parts.push({
          type: 'image_url',
          image_url: { url: `data:${inline.mimeType || 'image/jpeg'};base64,${inline.data}` },
        });
      }
    }
  }

  // Nothing recognizable: keep the payload visible instead of silently degrading
  // to "[object Object]" again.
  if (parts.length === 0) return `${JSON.stringify(contents)}${contract}`;

  if (contract) {
    const lastText = [...parts].reverse().find((p) => p.type === 'text');
    if (lastText) {
      lastText.text = `${lastText.text as string}${contract}`;
    } else {
      parts.push({ type: 'text', text: contract });
    }
  }
  return parts;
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
        contents: unknown;
        config?: {
          responseMimeType?: string;
          responseSchema?: JsonSchema;
          tools?: Array<{ googleSearch?: unknown }>;
        };
      };

      // Google Search grounding has no equivalent on this gateway. Failing fast —
      // before any HTTP request — lets the research pipeline take its existing
      // "not grounded" branch and label itself honestly, instead of silently
      // returning zero sources while still presenting the run as grounded.
      if (config?.tools?.some((tool) => tool && 'googleSearch' in tool)) {
        throw new Error(
          '当前模型网关不支持联网搜索（googleSearch grounding），请走无联网的知识建模分支。'
        );
      }

      const contract = buildJsonContract(config?.responseSchema, config?.responseMimeType);
      const messages: ChatMessage[] = [
        ...(systemInstruction ? [{ role: 'system', content: systemInstruction }] : []),
        { role: 'user', content: toOpenAiUserContent(contents, contract) },
      ];

      const fetchImpl = this.config.fetchImpl ?? fetch;

      const callModel = async (msgs: ChatMessage[]): Promise<string> => {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), this.config.timeoutMs ?? 90_000);
        try {
          const resp = await fetchImpl(`${this.config.baseUrl}/chat/completions`, {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${this.config.apiKey}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              model: this.config.model,
              messages: msgs,
              temperature: 0.7,
              // Without an explicit ceiling the provider truncates large
              // CreativeSpec payloads mid-object, which then reads as
              // "missing required field" instead of "output too long".
              ...(this.config.maxOutputTokens ? { max_tokens: this.config.maxOutputTokens } : {}),
              // Thinking budget: omitted = provider default, which burns most of
              // the output on reasoning and turns a 2s call into 90s+.
              ...(this.config.reasoningEffort
                ? { reasoning_effort: this.config.reasoningEffort }
                : {}),
            }),
            signal: controller.signal,
          });
          if (!resp.ok) {
            const body = await resp.text().catch(() => '');
            throw new Error(`模型网关返回 ${resp.status}：${body.slice(0, 300)}`);
          }
          const payload = (await resp.json()) as {
            choices?: Array<{ message?: { content?: string }; finish_reason?: string }>;
            error?: { message?: string };
          };
          if (payload.error?.message) throw new Error(payload.error.message);
          const choice = payload.choices?.[0];
          const text = choice?.message?.content ?? '';
          // A length-capped reply looks like a schema violation downstream.
          // Surface the real cause so callers stop blaming the model's shape.
          if (choice?.finish_reason === 'length') {
            throw new Error(
              '模型输出因长度上限被截断（finish_reason=length）。该结构化响应过大，请提高 HERMES_LLM_MAX_OUTPUT_TOKENS 或把 schema 拆分为多次请求。'
            );
          }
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
          console.warn(
            `[HermesProvider] Schema violation on first attempt, retrying once: ${reason}`
          );
          // Feed the whole previous reply back. Truncating it hid the structural
          // context the model needed to repair large nested payloads: with a
          // 1500-char slice it could not see the arrays it had left incomplete.
          const corrected = await callModel([
            ...messages,
            { role: 'assistant', content: raw },
            {
              role: 'user',
              content: [
                `你上一次的输出不符合要求：${reason}`,
                '请重新输出完整 JSON，保留你已经写对的内容，补齐上面提示里缺失或类型错误的字段。',
                '每个对象必须包含其 required 列出的全部键，数组元素同样要完整；只输出 JSON 本体。',
              ].join('\n'),
            },
          ]);
          try {
            parsed = extractJsonObject(corrected);
            assertShape(parsed, config.responseSchema);
          } catch (retryErr) {
            const retryReason = retryErr instanceof Error ? retryErr.message : '格式仍不符';
            console.error(`[HermesProvider] Schema violation persisted after retry: ${retryReason}`);
            throw new Error(
              `模型两次输出均不符合结构要求：${retryReason}。这通常表示该 schema 对该模型过于复杂，可考虑拆分为多次请求。`
            );
          }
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