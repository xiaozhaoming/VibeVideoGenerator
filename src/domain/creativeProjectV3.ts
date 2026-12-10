import type { AspectRatio } from '../types/common';

/** V3 is the canonical creative/production aggregate. IDs remain open for extensions. */
export interface CreativeProjectSpecV3 {
  kind: 'creative-project';
  schemaVersion: 3;
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  brief: CreativeBrief;
  researchPack: ResearchPack;
  conceptArchitecture: ConceptArchitecture;
  direction: CreativeDirection;
  storyboard: Storyboard;
  visualSpec: VisualSpec;
  audioSpec: AudioSpec;
  timeline: Timeline;
  productionPlan: ProductionPlan;
  qualityReport: QualityReport;
  legacy?: LegacyProvenance;
}

export interface CreativeBrief {
  topic: string;
  audience: string;
  intendedOutcome: string;
  targetDurationSec: number;
  platform?: string;
  aspectRatio: AspectRatio;
  constraints: string[];
}

export interface ResearchFact {
  id: string;
  statement: string;
  sources: Array<{ title: string; url?: string; publisher?: string; retrievedAt?: string }>;
  confidence: 'high' | 'medium' | 'low' | 'unverified';
  verificationNotes?: string;
}
export interface ResearchPack {
  facts: ResearchFact[];
  arguments: string[];
  unresolvedQuestions: string[];
  researchedAt?: string;
  status: 'not-started' | 'partial' | 'verified';
}

export interface ConceptArchitecture {
  coreQuestion: string;
  editorialThesis: string;
  audienceTransformation: string;
  conceptMap: Array<{ concept: string; explanation: string; relation?: string }>;
  argumentPath: Array<{ step: string; purpose: string }>;
  emotionalArc: Array<{ phase: string; emotion: string; intensity: number; rationale?: string }>;
  analogyBoundaries: string[];
}

export interface CreativeDirection {
  id: string;
  name: string;
  rationale: string;
  editorialThesis: string;
  audienceOutcome: string;
  narrativeApproach: string;
  selectedByUser: boolean;
}

export interface CreativeDirectionProposal {
  direction: CreativeDirection;
  visualSpec: VisualSpec;
  audioSpec: AudioSpec;
}

export interface Storyboard {
  shots: Shot[];
  totalDurationSec: number;
  pacingNotes: string[];
}
export interface Shot {
  id: string;
  order: number;
  purpose: string;
  narrationOrText: string;
  visualDescription: string;
  durationSec: number;
  transitionOut?: TransitionSpec;
  visualIntent?: ShotVisualIntent;
  audioCues: AudioCue[];
  annotations: Record<string, unknown>;
}
export interface TransitionSpec {
  kind: string;
  durationSec: number;
  intent?: string;
}
export interface ShotVisualIntent {
  grammarId: string;
  grammarVersion?: string;
  parameters: Record<string, unknown>;
  requiredCapabilities: string[];
  preferredRendererIds: string[];
  previewFidelity: 'native' | 'approximate' | 'concept-only';
}
export interface AudioCue {
  id: string;
  kind: 'music' | 'voiceover' | 'foley' | 'ambience' | 'silence' | string;
  intent: string;
  offsetSec: number;
  durationSec?: number;
  assetRef?: string;
}

export interface VisualSpec {
  masterSystem: {
    intent: string;
    grammarId: string;
    grammarVersion?: string;
    parameters: Record<string, unknown>;
  };
  shots: Array<{ shotId: string; intent: ShotVisualIntent }>;
  requiredCapabilities: string[];
  preferredRendererIds: string[];
  previewFidelity: 'native' | 'approximate' | 'concept-only';
}
export interface AudioSpec {
  brief: string;
  narrativePurpose: string;
  emotionalArc: Array<{ timeSec: number; emotion: string; intensity: number }>;
  grammar: { id: string; version?: string; parameters: Record<string, unknown> };
  arrangement: Array<{ id: string; label: string; startSec: number; durationSec: number; intent: string }>;
  tempo: { strategy: string; bpm?: number; rangeBpm?: [number, number]; meter?: string };
  instrumentation: Array<{ role: string; timbre: string; notes?: string }>;
  motifs: Array<{ id: string; description: string; appearances: number[] }>;
  foley: Array<{ id: string; intent: string; shotIds: string[] }>;
  voice: { strategy: 'none' | 'voiceover' | 'spoken-word' | 'vocal-texture' | 'mixed' | string; brief?: string };
  cues: Array<{ shotId: string; cue: string; offsetSec: number }>;
  mixTarget: { loudnessLufs?: number; truePeakDbfs?: number; notes: string[] };
  requiredCapabilities: string[];
  preferredComposerIds: string[];
}

export type TimelineTrackKind = 'video' | 'music' | 'voiceover' | 'foley' | 'captions' | 'graphics' | string;
export interface Timeline {
  durationSec: number;
  tracks: TimelineTrack[];
}
export interface TimelineTrack {
  id: string;
  kind: TimelineTrackKind;
  name: string;
  clips: TimelineClip[];
}
export interface TimelineClip {
  id: string;
  sourceId: string;
  startSec: number;
  durationSec: number;
  inPointSec?: number;
  outPointSec?: number;
  transitionIn?: TransitionSpec;
  transitionOut?: TransitionSpec;
  metadata: Record<string, unknown>;
}

export interface ProductionPlan {
  status: 'unplanned' | 'needs-resolution' | 'ready' | 'running' | 'failed' | 'complete';
  renderPlan?: RenderPlan;
  composerPlan?: ComposerPlan;
  unresolvedCapabilities: CapabilityGap[];
  dependencies: Array<{ id: string; kind: string; required: boolean; resolved: boolean; uri?: string }>;
}
export interface RenderPlan {
  adapterId: string;
  adapterVersion: string;
  outputAspectRatio: AspectRatio;
  outputSize: { width: number; height: number };
  fps: number;
  shotBindings: Array<{ shotId: string; rendererId: string; rendererVersion: string; fidelity: string }>;
}
export interface ComposerPlan {
  adapterId: string;
  adapterVersion: string;
  outputSampleRate: number;
  channels: number;
  stemIds: string[];
}
export interface CapabilityGap {
  capability: string;
  subsystem: 'visual' | 'audio' | 'timeline' | 'delivery';
  reason: string;
  alternatives?: string[];
}
export interface QualityReport {
  status: 'not-run' | 'passed' | 'passed-with-warnings' | 'failed';
  checks: Array<{ id: string; status: 'pending' | 'passed' | 'warning' | 'failed'; message: string; evidence?: string[] }>;
  blockers: string[];
  warnings: string[];
  generatedAt?: string;
}
export interface LegacyProvenance {
  sourceSchema: 'vibe-project-v1/v2';
  sourceProjectId: string;
  importedAt: string;
  sourceThemeId: string;
  sourceAudioStyleId?: string;
}

export interface ContractValidationIssue {
  path: string;
  message: string;
}
export interface ContractValidationResult {
  valid: boolean;
  issues: ContractValidationIssue[];
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isNonEmpty = (value: unknown): value is string =>
  typeof value === 'string' && value.trim().length > 0;
const isFinitePositive = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value > 0;

/** Lightweight runtime guard at API/import boundaries; no silent coercion. */
export function validateCreativeProjectSpecV3(value: unknown): ContractValidationResult {
  const issues: ContractValidationIssue[] = [];
  const issue = (path: string, message: string) => issues.push({ path, message });
  if (!isRecord(value)) return { valid: false, issues: [{ path: '$', message: 'Expected an object.' }] };
  if (value.kind !== 'creative-project') issue('kind', 'Must be creative-project.');
  if (value.schemaVersion !== 3) issue('schemaVersion', 'Only schema version 3 is accepted.');
  for (const key of ['id', 'title'] as const) if (!isNonEmpty(value[key])) issue(key, 'Must be a non-empty string.');
  if (!isRecord(value.brief)) issue('brief', 'Expected an object.');
  else {
    if (!isNonEmpty(value.brief.topic)) issue('brief.topic', 'Must be a non-empty string.');
    if (!isFinitePositive(value.brief.targetDurationSec)) issue('brief.targetDurationSec', 'Must be a positive finite number.');
    if (!isNonEmpty(value.brief.audience)) issue('brief.audience', 'Must be a non-empty string.');
    if (!isNonEmpty(value.brief.intendedOutcome)) issue('brief.intendedOutcome', 'Must be a non-empty string.');
  }
  if (!isRecord(value.researchPack) || !Array.isArray(value.researchPack.facts)) issue('researchPack', 'Expected a research pack with facts array.');
  if (!isRecord(value.conceptArchitecture) || !isNonEmpty(value.conceptArchitecture.editorialThesis)) issue('conceptArchitecture.editorialThesis', 'Must contain an editorial thesis.');
  if (!isRecord(value.direction) || !isNonEmpty(value.direction.id)) issue('direction.id', 'Must contain a direction ID.');
  if (!isRecord(value.storyboard) || !Array.isArray(value.storyboard.shots) || value.storyboard.shots.length === 0) {
    issue('storyboard.shots', 'Must contain at least one shot.');
  } else {
    value.storyboard.shots.forEach((shot: unknown, index: number) => {
      if (!isRecord(shot)) { issue(`storyboard.shots[${index}]`, 'Expected an object.'); return; }
      if (!isNonEmpty(shot.id)) issue(`storyboard.shots[${index}].id`, 'Must have an ID.');
      if (!isFinitePositive(shot.durationSec)) issue(`storyboard.shots[${index}].durationSec`, 'Must be a positive finite number.');
    });
  }
  if (!isRecord(value.visualSpec) || !isRecord(value.visualSpec.masterSystem) || !isNonEmpty(value.visualSpec.masterSystem.grammarId)) issue('visualSpec.masterSystem.grammarId', 'Must identify an open visual grammar.');
  if (!isRecord(value.audioSpec) || !isRecord(value.audioSpec.grammar) || !isNonEmpty(value.audioSpec.grammar.id)) issue('audioSpec.grammar.id', 'Must identify an open audio grammar.');
  if (!isRecord(value.timeline) || !Array.isArray(value.timeline.tracks)) issue('timeline.tracks', 'Expected timeline tracks array.');
  if (!isRecord(value.productionPlan) || !Array.isArray(value.productionPlan.unresolvedCapabilities)) issue('productionPlan', 'Expected production plan and unresolvedCapabilities.');
  if (!isRecord(value.qualityReport) || !Array.isArray(value.qualityReport.checks)) issue('qualityReport.checks', 'Expected quality checks array.');
  return { valid: issues.length === 0, issues };
}
