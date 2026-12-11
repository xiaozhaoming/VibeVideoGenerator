import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import { HermesGeminiCompatClient, resolveHermesConfig } from './hermesProvider.js';

export type CreativeTaskTier =
  | 'fast_chat'
  | 'research_grounded'
  | 'director_architecture'
  | 'scriptwriter'
  | 'production_build'
  | 'scene_patch'
  | 'publish_pack';

export interface ModelTierConfig {
  model: string;
  thinkingLevel: ThinkingLevel;
  description: string;
}

/**
 * Default free-tier responsive model: gemini-3.5-flash-lite (supports ThinkingLevel.LOW | MEDIUM | HIGH
 * with ~2-6s latency on Free Tier, avoiding 50-100s upstream queue stalls).
 * Override via VIBEFRAME_GEMINI_MODEL env (e.g. gemini-4-hydrogen) whenever needed.
 */
export const DEFAULT_GEMINI_MODEL =
  process.env.VIBEFRAME_GEMINI_MODEL?.trim() || 'gemini-3.5-flash-lite';

export const CREATIVE_MODEL_TIERS: Record<CreativeTaskTier, ModelTierConfig> = {
  fast_chat: {
    model: DEFAULT_GEMINI_MODEL,
    thinkingLevel: ThinkingLevel.LOW,
    description: 'Fast conversational guidance & next-action suggestions',
  },
  research_grounded: {
    model: DEFAULT_GEMINI_MODEL,
    thinkingLevel: ThinkingLevel.MEDIUM,
    description: 'Stage 1 Research Agent fact & model-boundary modeling (with Search grounding when enabled)',
  },
  director_architecture: {
    model: DEFAULT_GEMINI_MODEL,
    thinkingLevel: ThinkingLevel.MEDIUM,
    description: 'Stage 2 Director Agent conceptual architecture & cross-disciplinary synthesis',
  },
  scriptwriter: {
    model: DEFAULT_GEMINI_MODEL,
    thinkingLevel: ThinkingLevel.HIGH,
    description: 'Stage 2.5 Pure-Text Scriptwriter Agent crafting high-resonance spoken scripts',
  },
  production_build: {
    model: DEFAULT_GEMINI_MODEL,
    thinkingLevel: ThinkingLevel.MEDIUM,
    description: 'Stage 3 Production Agent unified visual world & procedural shot authoring',
  },
  scene_patch: {
    model: DEFAULT_GEMINI_MODEL,
    thinkingLevel: ThinkingLevel.LOW,
    description: 'Fast single-shot incremental revision',
  },
  publish_pack: {
    model: DEFAULT_GEMINI_MODEL,
    thinkingLevel: ThinkingLevel.LOW,
    description: 'Platform titles, cover copy, and hashtags',
  },
};

export type AiExecutionMode = 'hermes' | 'gemini';

/**
 * Which transport serves text/JSON AI calls.
 *
 * `hermes` (default) — every call goes to the Hermes LLM gateway, which owns the
 * credentials and the model choice. The application stores no Gemini API key.
 * `gemini` — legacy/hosted compatibility only, requires GEMINI_API_KEY.
 */
export function resolveAiExecutionMode(): AiExecutionMode {
  const configured = (process.env.AI_MODE || process.env.VITE_AI_MODE || 'hermes')
    .trim()
    .toLowerCase();
  if (configured === 'hermes' || configured === 'gemini') return configured;
  throw new Error(
    `Unsupported AI_MODE "${configured}". Use "hermes" for the local Hermes gateway, ` +
      `or "gemini" only for explicit legacy hosting.`,
  );
}

export function createGeminiClient(): GoogleGenAI {
  if (resolveAiExecutionMode() === 'hermes') {
    // Interface-compatible stand-in: same models.generateContent(params) surface,
    // transport is the Hermes gateway (HERMES_LLM_BASE_URL). No Gemini key needed.
    return new HermesGeminiCompatClient(resolveHermesConfig()) as unknown as GoogleGenAI;
  }
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('未检测到 GEMINI_API_KEY，请在 Secrets 面板配置后重试。');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}
