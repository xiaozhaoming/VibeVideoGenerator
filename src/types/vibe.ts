export type AspectRatio = '16:9' | '9:16' | '3:4' | '1:1';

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

export type SceneRole = 'hook' | 'analogy' | 'core' | 'interlude' | 'outro';

export type SceneMoodShift =
  | 'neutral'
  | 'cold-tension'
  | 'crimson-pressure'
  | 'warm-sunrise'
  | 'starlight-release'
  | 'blackout-interlude'
  | 'whiteout-dawn';

export type SceneStudioTone = 'auto' | 'inherit' | 'obsidian' | 'parchment';

export type SceneImpactEffect = 'none' | 'radial-burst' | 'flash-cut';

export type SceneLayoutMode = 'cinema-bottom' | 'split-left' | 'hero-stamp' | 'interlude';

export type ScriptBeatType =
  | 'hook'
  | 'turn'
  | 'proof'
  | 'climax'
  | 'interlude'
  | 'echo';

export interface ScriptBeat {
  index: number;
  beatType: ScriptBeatType;
  text: string;
  highlightKeyword?: string;
  concreteVisualSubject: string;
  pauseAfterSec?: number;
}

export interface ScriptQualityReport {
  passed: boolean;
  totalChars: number;
  targetCharRange: [number, number];
  jargonHits: string[];
  clicheHits: string[];
  maxBeatChars: number;
  missingVisualSubjectCount: number;
  issues: string[];
  revisionCount: number;
  criticNotes?: string[];
}

export interface VoiceoverScriptDraft {
  topic: string;
  targetDurationSec: number;
  overallHook?: string;
  beats: ScriptBeat[];
  sampleDomainUsed?: string;
  quality: ScriptQualityReport;
  lockedByUser?: boolean;
}

export type StudioStage = 'idea' | 'plan' | 'studio';

export type VisualWorldId =
  | 'cosmic-3d'
  | 'physical-matter'
  | 'editorial-humanist';

export type VisualMotifId =
  // cosmic-3d
  | 'life-lightcone'
  | 'orbital-cosmos'
  | 'neural-constellation'
  // physical-matter
  | 'snowflake-fracture'
  | 'flowing-sand'
  | 'hydrothermal-plume'
  | 'entropy-lattice'
  // editorial-humanist
  | 'reciprocity-bridge'
  | 'cognitive-balance'
  | 'narrative-curve'
  | 'system-ripple';

export type CameraScale = 'micro' | 'meso' | 'macro' | 'reveal';

/**
 * 14 Composable Cinema Visual Primitives that the AI Scene Graph Composer
 * can freely layer and parameterize for ANY unseen topic across all 3 studios.
 */
export type VisualPrimitiveId =
  | 'metric-counter'
  | 'snowflake-crystal'
  | 'gravity-particles'
  | 'catenary-tension'
  | 'fracture-burst'
  | 'scale-comparison'
  | 'spline-trajectory'
  | 'lightcone-cosmos'
  | 'network-pulse'
  | 'orbital-gravity'
  | 'ripple-wave'
  | 'ink-presence'
  | 'connection-bridge'
  | 'fluid-plume';

export type SceneVisualEvent =
  | 'appear'
  | 'accumulate'
  | 'zoom-out'
  | 'zoom-in'
  | 'accelerate'
  | 'snap'
  | 'connect'
  | 'dissolve'
  | 'reveal';

export interface ScenePrimitiveLayer {
  primitive: VisualPrimitiveId;
  role?: 'backdrop' | 'hero' | 'accent';
  intensity?: number; // 0..1
  colorRole?: 'accent' | 'secondary' | 'neutral' | 'danger';
  label?: string; // concise on-canvas anchor label (e.g. "0.002 g", "30 吨", "1737")
  secondaryLabel?: string; // concise relatable comparison (e.g. "≈ 5 头大象")
  count?: number; // density/count hint (1..100 or normalized 0..1)
  direction?: 'down' | 'up' | 'converge' | 'scatter' | 'left-to-right';
  tension?: number; // 0..1 physical or emotional stress
}

export interface MetricCallout {
  value: string; // e.g. "0.002", "×100万", "30"
  unit?: string; // e.g. "克", "吨", "年"
  note?: string; // short relatable comparison, e.g. "≈ 5 头成年大象"
}

export interface VisualQaIssue {
  sceneIndex: number;
  severity: 'warn' | 'fixed';
  message: string;
}

export interface VisualQaReport {
  passed: boolean;
  contrastMode: 'luminous-on-dark' | 'ink-on-paper';
  issues: VisualQaIssue[];
}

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

export type PacingArc = 'classic-arc' | 'steady-deep' | 'fast-kinetic';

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

export interface BgmAnalysis {
  name: string;
  durationSec: number;
  estimatedBpm: number;
  beatTimesSec: number[];
  dropTimeSec: number | null;
  sectionMarkersSec: number[];
  energyProfile: number[];
}

export interface ResearchSource {
  title: string;
  url: string;
  domain?: string;
}

export interface ResearchFact {
  claim: string;
  detail: string;
  timeframe?: string;
  visualizableAnchor?: string;
}

export interface ResearchModelBoundary {
  name: string;
  boundary: string;
}

export interface ResearchBrief {
  topic: string;
  summary: string;
  keyFacts: ResearchFact[];
  scientificModels: ResearchModelBoundary[];
  counterEvidence: string[];
  visualAnchors: string[];
  sources: ResearchSource[];
  grounded: boolean;
}

export interface CreativeDirection {
  id: string;
  name: string;
  styleTag?: string;
  themeId: StyleThemeId;
  visualWorld?: VisualWorldId;
  visualMotif?: VisualMotifId;
  recommendedAudioStyleId: AudioStyleId;
  recommendedBpm: number;
  coreThesis: string;
  observationalLens: string;
  visualMetaphor: string;
  crossDisciplinaryLens?: string;
  reversalHook: string;
  audioMood: string;
  previewSvg?: string;
  sampleScene: VibeScene;
  sampleBeats?: VibeScene[]; // Optional 3-beat stills proofing progression (Hook / Turn / Finale)
  palettePreview: [string, string, string];
}

export interface NextActionChip {
  id: string;
  label: string;
  prompt: string;
  intent: 'refine_plan' | 'build_video' | 'edit_scene' | 'edit_global' | 'export_publish';
}

export interface PipelineSignalEvent {
  phase:
    | 'research'
    | 'director'
    | 'scriptwriter'
    | 'cross_check'
    | 'world'
    | 'storyboard'
    | 'code'
    | 'score'
    | 'qa'
    | 'complete'
    | 'error';
  status: 'running' | 'done' | 'error';
  label: string;
  detail?: string;
  elapsedMs?: number;
}

export type CustomMusicLeadInstrument =
  | 'felt-piano'
  | 'handpan'
  | 'harp'
  | 'cello-solo'
  | 'music-box'
  | 'marimba'
  | 'warm-synth'
  | 'flute-pad';

export type CustomMusicPadInstrument =
  | 'strings'
  | 'warm-brass'
  | 'glass-choir'
  | 'organ-breath';

export type CustomMusicPercussionStyle =
  | 'none'
  | 'heartbeat'
  | 'clockwork'
  | 'cinematic-tom'
  | 'soft-brush'
  | 'pulse';

export interface CustomMusicSection {
  name: string;
  startSceneIndex: number;
  endSceneIndex: number;
  chords: number[][];
  melodyPattern: number[];
  bassPattern: number[];
  arpeggioDensity: number;
  percussionStyle: CustomMusicPercussionStyle;
  energy: number;
  hushDrop?: boolean;
}

export interface CustomMusicScore {
  title: string;
  composerNote: string;
  keyName: string;
  rootMidi: number;
  scaleIntervals: number[];
  bpm: number;
  leadInstrument: CustomMusicLeadInstrument;
  padInstrument: CustomMusicPadInstrument;
  vocalVowel: 'ooh' | 'ah' | 'mm';
  reverbDecaySec: number;
  sections: CustomMusicSection[];
}

export type VoiceoverVoiceId = 'Kore' | 'Charon' | 'Zephyr' | 'Puck' | 'Fenrir';

export interface VisionAuditFinding {
  sceneIndex: number;
  sceneId: string;
  score: number;
  issue: string;
  fixApplied: boolean;
}

export interface VisionAuditReport {
  visionScore: number;
  verdict: string;
  auditedAt: number;
  inspectedCount: number;
  rewrittenCount: number;
  findings: VisionAuditFinding[];
}

export type SceneRenderMode = 'remotion-2d' | 'three-3d' | 'svg-canvas';

export type SceneTransitionStyle = 'fade' | 'slide' | 'wipe' | 'none';

export interface VisualBuildAuditSummary {
  totalScenes: number;
  codeVerifiedCount: number;
  sandboxRepairedCount: number;
  criticRewrittenCount: number;
  criticSummary: string;
  scoreTitle?: string;
  svgVerifiedCount?: number;
  svgRepairedCount?: number;
  three3dCount?: number;
  remotion2dCount?: number;
  budgetExhausted?: boolean;
  unverifiedSceneIndices?: number[];
  scriptQuality?: ScriptQualityReport;
}

export interface VibeScene {
  id: string;
  role: SceneRole;
  durationSec: number;
  eraLabel?: string;
  headline: string;
  subline?: string;
  highlightKeyword?: string;
  footnote?: string;
  hudMetricLabel?: string;
  hudMetricStart?: number;
  hudMetricEnd?: number;
  hudMetricDecimals?: number;
  camera?: CameraMotion;
  visualType: VisualModuleType;
  renderMode?: SceneRenderMode;
  remotionCode?: string; // Deterministic Remotion 2D JSX or R3F 3D JSX compiled in-browser via Sucrase
  transitionStyle?: SceneTransitionStyle;
  visualStage?: number; // 0..1 continuous macro progression across the film
  cameraScale?: CameraScale;
  tension?: number; // 0..1 emotional or physical tension intensity
  metaphorFocus?: string;
  concreteVisualSubject?: string; // Mandatory concrete visual anchor bound from Stage 2.5 Scriptwriter
  moodShift?: SceneMoodShift;
  studioTone?: SceneStudioTone;
  impactEffect?: SceneImpactEffect;
  layoutMode?: SceneLayoutMode;
  heroStampText?: string;
  needsVisualReview?: boolean;
  visualEvent?: SceneVisualEvent; // Concrete visual event happening in this beat
  visualBrief?: string; // Concrete beat-specific imagery & label plan driving bespoke drawCode
  visualLayers?: ScenePrimitiveLayer[]; // Composable Scene Graph layers (backdrop/fallback)
  metricCallout?: MetricCallout; // Optional kinetic hero number callout
  svgCode?: string; // Rich layered open-world SVG artwork composited over the cinema world
  backdropImageUrl?: string; // Optional user-uploaded/custom 2.5D art backdrop (data URL or HTTPS)
  voiceoverAudioBase64?: string; // Real AI TTS 24kHz WAV (base64) for this scene
  voiceoverDurationSec?: number; // Exact parsed WAV duration in seconds
  voiceoverText?: string; // Spoken narration text used for this scene
  drawCode?: string;
  accentOverride?: string;
  beatIntensity: number;
  tempoScale?: number;
  audioMode?: SceneAudioMode;
  visualProps: SceneVisualProps;
}

export interface VibeProject {
  id: string;
  title: string;
  topic: string;
  aspectRatio: AspectRatio;
  themeId: StyleThemeId;
  visualWorld?: VisualWorldId;
  visualMotif?: VisualMotifId;
  audioStyleId?: AudioStyleId;
  customScore?: CustomMusicScore;
  buildAudit?: VisualBuildAuditSummary;
  visionAudit?: VisionAuditReport;
  voiceoverVoice?: VoiceoverVoiceId;
  voiceoverEnabled?: boolean;
  bpm: number;
  targetDurationSec?: number;
  pacingArc?: PacingArc;
  etherealVocal?: boolean;
  customBeatTimesSec?: number[];
  bgmAnalysis?: BgmAnalysis;
  researchBrief?: ResearchBrief;
  selectedDirection?: CreativeDirection;
  scriptDraft?: VoiceoverScriptDraft;
  factsSummary: string[];
  scenes: VibeScene[];
  updatedAt: number;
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
}

export interface SceneUndoSnapshot {
  sceneId: string;
  sceneIndex: number;
  previousScene: VibeScene;
  reverted?: boolean;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
  scopeLabel?: string;
  suggestedAction?: 'ready_for_mocks' | 'mocks_generated' | 'project_generated' | 'scene_patched';
  nextActions?: NextActionChip[];
  facts?: string[];
  undoSnapshot?: SceneUndoSnapshot;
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
