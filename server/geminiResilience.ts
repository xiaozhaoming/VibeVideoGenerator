import { ThinkingLevel, type GenerateContentParameters, type GenerateContentResponse } from '@google/genai';

export interface ParsedGeminiError {
  code?: number;
  statusText?: string;
  rawMessage: string;
}

export interface FormattedApiError {
  status: number;
  message: string;
  retryable: boolean;
}

export interface RetryOptions {
  /** Delays before each retry on the primary model (ms). Default: [700, 1600]. */
  retryDelaysMs?: number[];
  /** Optional free-tier fallback model if primary fails with persistent 503 UNAVAILABLE. */
  fallbackModel?: string | null;
  /** Injectable sleep function for deterministic testing. */
  sleep?: (ms: number) => Promise<void>;
  /** Optional random jitter multiplier (0..1), defaults to Math.random. */
  jitterRandom?: () => number;
}

export interface GenerateContentClient {
  models: {
    generateContent: (params: GenerateContentParameters) => Promise<GenerateContentResponse>;
  };
}

const DEFAULT_RETRY_DELAYS_MS = [800, 1500, 2500, 4000, 5500];
export const DEFAULT_FALLBACK_MODEL = 'gemini-3.5-flash-lite';

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Extracts structured HTTP code, status string, and human-readable message
 * from raw @google/genai errors (including JSON-encoded err.message payloads).
 */
export function parseGeminiError(err: unknown): ParsedGeminiError {
  if (!err) {
    return { rawMessage: '' };
  }

  const anyErr = err as Record<string, unknown>;
  let code =
    typeof anyErr.status === 'number'
      ? anyErr.status
      : typeof anyErr.code === 'number'
        ? anyErr.code
        : undefined;
  let statusText = typeof anyErr.statusText === 'string' ? anyErr.statusText : undefined;
  let rawMessage = err instanceof Error ? err.message : String(err);

  // Some SDK errors wrap the payload inside err.error
  if (anyErr.error && typeof anyErr.error === 'object') {
    const nested = anyErr.error as Record<string, unknown>;
    if (typeof nested.code === 'number') code = nested.code;
    if (typeof nested.status === 'string') statusText = nested.status;
    if (typeof nested.message === 'string') rawMessage = nested.message;
  }

  // @google/genai often passes JSON text as err.message: {"error":{"code":503,"message":"...","status":"UNAVAILABLE"}}
  const trimmed = rawMessage.trim();
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const parsed = JSON.parse(trimmed) as {
        error?: { code?: unknown; message?: unknown; status?: unknown };
        code?: unknown;
        message?: unknown;
        status?: unknown;
      };
      const inner = parsed.error ?? parsed;
      if (typeof inner.code === 'number') code = inner.code;
      if (typeof inner.status === 'string') statusText = inner.status;
      if (typeof inner.message === 'string' && inner.message.trim()) {
        rawMessage = inner.message.trim();
      }
    } catch {
      // Keep original string if JSON parse fails
    }
  }

  return { code, statusText, rawMessage };
}

/**
 * Classifies an error and converts raw SDK/JSON payloads into clean, actionable Chinese feedback.
 */
export function formatGeminiApiError(err: unknown, fallbackMsg: string): FormattedApiError {
  const { code, statusText, rawMessage } = parseGeminiError(err);
  const lower = `${statusText ?? ''} ${rawMessage}`.toLowerCase();

  if (rawMessage.includes('GEMINI_API_KEY') && !lower.includes('invalid')) {
    return {
      status: 503,
      message: '未检测到 GEMINI_API_KEY，请在左侧 Settings > Secrets 面板配置后重试。',
      retryable: false,
    };
  }

  const isAuthError =
    code === 401 ||
    code === 403 ||
    lower.includes('permission_denied') ||
    lower.includes('api_key_invalid') ||
    lower.includes('api key not valid');

  if (isAuthError) {
    return {
      status: code === 400 ? 400 : 403,
      message: 'API Key 无效或无权访问该模型，请检查左侧 Settings > Secrets 面板配置。',
      retryable: false,
    };
  }

  const isUnavailable =
    code === 503 ||
    code === 502 ||
    code === 504 ||
    lower.includes('unavailable') ||
    lower.includes('high demand') ||
    lower.includes('overloaded') ||
    lower.includes('temporarily') ||
    lower.includes('econnreset') ||
    lower.includes('etimedout') ||
    lower.includes('fetch failed');

  if (isUnavailable) {
    return {
      status: 503,
      message:
        'AI 模型当前处于请求高峰（503 临时拥堵），后端已自动重试并尝试备用通道但仍繁忙，请等待 5~10 秒后再试。',
      retryable: true,
    };
  }

  const isCreditsDepleted =
    code === 402 ||
    lower.includes('prepayment credits') ||
    lower.includes('credits are depleted') ||
    lower.includes('billing#prepay');

  if (isCreditsDepleted) {
    return {
      status: 402,
      message:
        '当前 AI Studio 项目的预付额度已用尽（402）。请前往 AI Studio (https://ai.studio/projects) 检查账单与额度，或在 Settings > Secrets 面板切换可用 API Key 后重试。',
      retryable: false,
    };
  }

  const isRateLimit =
    code === 429 ||
    lower.includes('resource_exhausted') ||
    lower.includes('rate limit') ||
    lower.includes('quota');

  if (isRateLimit) {
    return {
      status: 429,
      message:
        '已触发免费配额或每分钟速率限制（429），请等待约 1 分钟后重试，或在 Settings > Secrets 面板配置付费 API Key。',
      retryable: true,
    };
  }

  if (code === 404 || lower.includes('not_found')) {
    return {
      status: 404,
      message: '请求的 AI 模型暂不可用（404），请稍后重试。',
      retryable: false,
    };
  }

  const httpStatus = code && code >= 400 && code < 600 ? code : 500;
  return {
    status: httpStatus,
    message: rawMessage || fallbackMsg,
    retryable: httpStatus >= 500,
  };
}

function adaptParamsForFallback(
  params: GenerateContentParameters,
  fallbackModel: string
): GenerateContentParameters {
  const nextConfig = params.config ? { ...params.config } : undefined;
  if (nextConfig?.thinkingConfig?.thinkingLevel === ThinkingLevel.XHIGH) {
    nextConfig.thinkingConfig = {
      ...nextConfig.thinkingConfig,
      thinkingLevel: ThinkingLevel.HIGH,
    };
  }
  return {
    ...params,
    model: fallbackModel,
    config: nextConfig,
  };
}

/**
 * Executes ai.models.generateContent with exponential backoff + jitter on transient 503/429 spikes,
 * and falls back once to gemini-3.1-flash-lite if the primary free-tier model remains overloaded (503).
 */
export async function generateContentWithRetry(
  client: GenerateContentClient,
  params: GenerateContentParameters,
  options: RetryOptions = {}
): Promise<GenerateContentResponse> {
  const retryDelays = options.retryDelaysMs ?? DEFAULT_RETRY_DELAYS_MS;
  const fallbackModel =
    options.fallbackModel === undefined
      ? params.model === DEFAULT_FALLBACK_MODEL
        ? 'gemini-4-hydrogen'
        : DEFAULT_FALLBACK_MODEL
      : options.fallbackModel;
  const sleep = options.sleep ?? defaultSleep;
  const jitterRandom = options.jitterRandom ?? Math.random;

  let lastError: unknown;

  for (let attempt = 0; attempt <= retryDelays.length; attempt++) {
    try {
      return await client.models.generateContent(params);
    } catch (err) {
      lastError = err;
      const classified = formatGeminiApiError(err, 'AI 请求失败');

      if (!classified.retryable) {
        throw err;
      }

      if (attempt < retryDelays.length) {
        const baseDelay = retryDelays[attempt];
        const jitter = Math.round(baseDelay * 0.25 * jitterRandom());
        await sleep(baseDelay + jitter);
      }
    }
  }

  // Only attempt free-tier fallback on persistent 503/overload when model differs
  const finalClassification = formatGeminiApiError(lastError, 'AI 请求失败');
  if (
    finalClassification.status === 503 &&
    fallbackModel &&
    params.model !== fallbackModel
  ) {
    try {
      console.warn(
        `[Gemini Resilience] Primary model ${params.model} overloaded (503); retrying once on ${fallbackModel}`
      );
      return await client.models.generateContent(adaptParamsForFallback(params, fallbackModel));
    } catch (fallbackErr) {
      lastError = fallbackErr;
    }
  }

  throw lastError;
}
