import { GoogleGenAI, ThinkingLevel } from '@google/genai';

export type CreativeTaskTier =
  | 'fast_chat'
  | 'research_grounded'
  | 'director_architecture'
  | 'scriptwriter_draft'
  | 'scriptwriter_critic'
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
  scriptwriter_draft: {
    model: DEFAULT_GEMINI_MODEL,
    thinkingLevel: ThinkingLevel.LOW,
    description: 'Stage 2.5 Standalone Plain-Text Scriptwriter (high-resonance spoken voiceover beats)',
  },
  scriptwriter_critic: {
    model: DEFAULT_GEMINI_MODEL,
    thinkingLevel: ThinkingLevel.LOW,
    description: 'Stage 2.5 Sharp Critic Editor (low-temperature quality gate & max 1 revision)',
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

export function createGeminiClient(): GoogleGenAI {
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
