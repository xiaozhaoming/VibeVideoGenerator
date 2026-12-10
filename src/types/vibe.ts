import type { CreativeSpecV2, SceneVisualIntent, VisualGrammarSelection } from './creativeSystem';
import type { AspectRatio } from './common';
import type {
  CreativeBrief,
  CreativeDirectionProposal,
  CreativeProjectSpecV3,
  ConceptArchitecture,
  ResearchPack,
} from '../domain/creativeProjectV3';
export type { AspectRatio } from './common';

export type StyleThemeId =
  | 'obsidian-gold'
  | 'cyan-blueprint'
  | 'editorial-paper'
  | 'dark-math'
  | 'kinetic-pulse';

export type AudioStyleId =
  | 'monument-valley'
  | 'prometheus-epic'
  | 'minimal-glass'
  | 'kinetic-synth';

export type VisualModuleType =
  | 'procedural'
  | 'kinetic-hook'
  | 'particle-entropy'
  | 'balance-scale'
  | 'formula-pulse'
  | 'split-compare'
  | 'timeline-flow'
  | 'quote-outro';

export type SceneRole = 'hook' | 'analogy' | 'core' | 'outro';

export type StudioStage = 'discuss' | 'mock_styles' | 'studio';

export interface StyleTheme {
  id: StyleThemeId;
  name: string;
  tagline: string;
  bg: string;
  surface: string;
  gridColor: string;
  textPrimary: string;
  textMuted: string;
  accent: string;
  secondaryAccent: string;
  isLight?: boolean;
}

export interface CameraMotion {
  startZoom: number;
  endZoom: number;
  panX: number; // normalized shift -0.15..0.15
  panY: number; // normalized shift -0.15..0.15
}

export interface SceneVisualProps {
  hookQuestion?: string;
  hookReveal?: string;
  leftOrderLabel?: string;
  rightChaosLabel?: string;
  particleCount?: number;
  leftWeightLabel?: string;
  rightWeightLabel?: string;
  tiltDirection?: 'left' | 'right' | 'level';
  leftWeightValue?: string;
  rightWeightValue?: string;
  formula?: string;
  counterLabel?: string;
  counterStart?: number;
  counterEnd?: number;
  counterUnit?: string;
  compareALabel?: string;
  compareADetail?: string;
  compareBLabel?: string;
  compareBDetail?: string;
  steps?: string[];
  quoteText?: string;
  quoteAuthor?: string;
}

export type SceneAudioMode = 'normal' | 'accelerando' | 'hush' | 'sunrise-major';

export type PacingArc = 'auto' | 'classic-arc' | 'steady-deep' | 'fast-kinetic';

export interface BeatMapCue {
  timeSec: number;
  barIndex: number;
  beatInBar: number;
  sceneIndex: number;
  isDownbeat: boolean;
  isSceneCut: boolean;
  audioMode: SceneAudioMode;
}

export interface BeatMapData {
  totalDurationSec: number;
  beatTimesSec: number[];
  barBoundariesSec: number[];
  cues: BeatMapCue[];
  totalBars: number;
  source: 'synthesized' | 'custom-audio';
}

export interface VibeScene {
  id: string;
  role: SceneRole;
  durationSec: number;
  eraLabel?: string; // e.g. "432 BC · ATHENS" or "1865 · CLAUSIUS"
  /** Canonical V3 shot purpose, projected for editing in the V2 inspector. */
  creativeShotPurpose?: string;
  /** Canonical V3 visual description, projected for editing in the V2 inspector. */
  creativeVisualDescription?: string;
  headline: string;
  subline: string;
  highlightKeyword?: string;
  footnote?: string;
  hudMetricLabel?: string; // e.g. "K-INDEX"
  hudMetricStart?: number;
  hudMetricEnd?: number;
  hudMetricDecimals?: number;
  camera?: CameraMotion;
  visualType: VisualModuleType;
  /** Optional open-ended visual intent; legacy Canvas fields remain supported. */
  visualIntent?: SceneVisualIntent;
  drawCode?: string; // Procedural JS Canvas 2D/3D drawing body: (ctx, v) => { ... }
  accentOverride?: string;
  beatIntensity: number; // 0 to 1
  tempoScale?: number; // Optional scene speed multiplier (0.7 .. 1.5) for accelerando pacing
  audioMode?: SceneAudioMode; // Optional scene acoustic mood (normal, accelerando, hush, sunrise-major)
  visualProps: SceneVisualProps;
}

export interface VibeProject {
  id: string;
  title: string;
  topic: string;
  aspectRatio: AspectRatio;
  themeId: StyleThemeId;
  audioStyleId?: AudioStyleId;
  bpm: number;
  targetDurationSec?: number;
  pacingArc?: PacingArc;
  etherealVocal?: boolean;
  customBeatTimesSec?: number[];
  factsSummary: string[];
  scenes: VibeScene[];
  updatedAt: number;
  /** Durable creative intent metadata; absent in legacy VibeProject JSON. */
  creativeSpec?: CreativeSpecV2;
  /** Canonical V3 creative/production project for projects created by the new pipeline. */
  creativeProjectV3?: CreativeProjectSpecV3;
}

export interface MockStyleOption {
  id: string;
  name: string;
  themeId: StyleThemeId;
  recommendedAudioStyleId?: AudioStyleId;
  visualDirection: string;
  hookConcept: string;
  recommendedBpm: number;
  sampleScene: VibeScene;
  palettePreview: [string, string, string];
  /** Optional Skill/Grammar metadata; IDs are open-ended, not product enums. */
  skillIds?: string[];
  visualGrammar?: VisualGrammarSelection;
  editorialThesis?: string;
  audienceOutcome?: string;
  narrativeApproach?: string;
  musicRationale?: string;
  /** V3 planning context. Kept intact while the V2 workbench renders and edits the project. */
  creativeBrief?: CreativeBrief;
  researchPack?: ResearchPack;
  conceptArchitecture?: ConceptArchitecture;
  creativeProposal?: CreativeDirectionProposal;
  creativePreviewProject?: CreativeProjectSpecV3;
  creativePreviewError?: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
  suggestedAction?: 'ready_for_mocks' | 'mocks_generated' | 'project_generated' | 'scene_patched';
  facts?: string[];
}

export interface PublishPackage {
  titles: string[];
  coverMainText: string;
  coverSubText: string;
  hashtags: string[];
  pinnedComment: string;
}

export interface ExportOptions {
  aspectRatio: AspectRatio;
  resolution: '1080p' | '720p';
  fps: 60 | 30;
  includeAudio: boolean;
  scope?: 'full' | 'scene';
  targetSceneId?: string;
}
