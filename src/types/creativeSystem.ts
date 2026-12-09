import type { AspectRatio, AspectRatioToken } from './common';

/**
 * Open identifiers are intentional. Skills and visual grammars are contributed
 * by packages and must not be constrained to a product-wide enum.
 */
export type CreativeExtensionId = string;

export type AspectRatioPolicy =
  | {
      mode: 'adaptive';
      preferred?: AspectRatioToken;
      allowed?: AspectRatioToken[];
      allowReframe?: boolean;
    }
  | {
      mode: 'fixed';
      value: AspectRatioToken;
      reason?: string;
    }
  | {
      mode: 'variants';
      values: AspectRatioToken[];
      preferred?: AspectRatioToken;
      allowReframe?: boolean;
    };

export interface VisualGrammarSelection {
  /** Open-ended visual grammar ID, e.g. a studio-owned or third-party grammar. */
  id: CreativeExtensionId;
  version?: string;
  parameters?: Record<string, unknown>;
  /** Renderer capabilities, not renderer names or visual-style names. */
  requiredCapabilities?: string[];
  preferredRendererIds?: string[];
  fallbackRendererIds?: string[];
  /** A local preference/constraint for this selection, never a global app rule. */
  aspectRatioPolicy?: AspectRatioPolicy;
  previewFidelity?: 'native' | 'approximate' | 'concept-only';
}

export interface CreativeSkillManifest {
  kind: 'creative-skill';
  id: CreativeExtensionId;
  version: string;
  label: string;
  description: string;
  /** Free-form stages keep the registry extensible as workflows evolve. */
  stages: string[];
  inputKinds: string[];
  outputKinds: string[];
  requiredCapabilities?: string[];
  recommendedVisualGrammarIds?: string[];
  qualityGates?: string[];
  /** Constraints belong to this Skill instance only; they are not global defaults. */
  constraints?: {
    aspectRatio?: AspectRatioPolicy;
    maxDurationSec?: number;
    audioModes?: string[];
  };
}

export interface VisualGrammarManifest {
  kind: 'visual-grammar';
  id: CreativeExtensionId;
  version: string;
  label: string;
  description: string;
  tags?: string[];
  recommendedAspectRatios?: AspectRatioToken[];
  defaultParameters?: Record<string, unknown>;
  /** A grammar describes appearance and motion, not the renderer that implements it. */
  recommendedCapabilities?: string[];
}

export interface RendererManifest {
  kind: 'renderer';
  id: CreativeExtensionId;
  version: string;
  label: string;
  description: string;
  capabilities: string[];
  /** Omitted means the renderer has not declared a ratio restriction. */
  supportedAspectRatios?: AspectRatio[];
  priority?: number;
  executionKind?: 'in-process' | 'external-process' | 'media-composition';
}

export interface SceneVisualIntent extends VisualGrammarSelection {
  scenePurpose?: string;
  transitionIntent?: 'cut' | 'dissolve' | 'morph' | 'none' | string;
  transitionDurationSec?: number;
}

export interface CreativeSpecV2 {
  kind: 'creative-spec';
  schemaVersion: 2;
  brief: {
    topic: string;
    targetDurationSec: number;
    audience?: string;
    intendedOutcome?: string;
  };
  direction: {
    editorialThesis: string;
    audienceOutcome: string;
    narrativeApproach?: string;
    conceptualArchitecture?: string;
    emotionalArc?: string;
    skillIds?: string[];
  };
  visual: {
    grammarSelections: VisualGrammarSelection[];
    preferredRendererIds?: string[];
  };
  production: {
    preferredAspectRatio?: AspectRatioToken;
    outputAspectRatios?: AspectRatioToken[];
    allowPostExportReframe?: boolean;
  };
}
