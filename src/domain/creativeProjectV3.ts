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

export type ShotDensity = 'adaptive' | 'balanced' | 'dense' | 'very-dense';

export interface CreativeBrief {
  topic: string;
  audience: string;
  intendedOutcome: string;
  targetDurationSec: number;
  /** Pacing guidance only; this does not impose a maximum shot count. */
  shotDensity?: ShotDensity;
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

const isRecord = (value: unknown): value is Record<string, any> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isNonEmpty = (value: unknown): value is string =>
  typeof value === 'string' && value.trim().length > 0;
const isFinitePositive = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value > 0;
const isFiniteNonNegative = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0;
const isStringArray = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every(item => typeof item === 'string');
const isIsoDate = (value: unknown): boolean =>
  typeof value === 'string' && Number.isFinite(Date.parse(value));

/**
 * Full structural guard for disk/API/import boundaries.
 * It deliberately validates the timeline as executable data, not just a bag of metadata.
 */
export function validateCreativeProjectSpecV3(value: unknown): ContractValidationResult {
  const issues: ContractValidationIssue[] = [];
  const issue = (path: string, message: string) => issues.push({ path, message });
  const objectAt = (input: unknown, path: string): Record<string, any> | undefined => {
    if (!isRecord(input)) { issue(path, 'Expected an object.'); return undefined; }
    return input;
  };
  const stringAt = (input: unknown, path: string, required = true) => {
    if (required && !isNonEmpty(input)) issue(path, 'Must be a non-empty string.');
    else if (!required && input !== undefined && typeof input !== 'string') issue(path, 'Must be a string when supplied.');
  };
  const positiveAt = (input: unknown, path: string) => {
    if (!isFinitePositive(input)) issue(path, 'Must be a positive finite number.');
  };
  const nonNegativeAt = (input: unknown, path: string) => {
    if (!isFiniteNonNegative(input)) issue(path, 'Must be a non-negative finite number.');
  };
  const stringArrayAt = (input: unknown, path: string) => {
    if (!isStringArray(input)) issue(path, 'Must be an array of strings.');
  };

  const project = objectAt(value, '$');
  if (!project) return { valid: false, issues };
  if (project.kind !== 'creative-project') issue('kind', 'Must be creative-project.');
  if (project.schemaVersion !== 3) issue('schemaVersion', 'Only schema version 3 is accepted.');
  stringAt(project.id, 'id');
  stringAt(project.title, 'title');
  if (!isIsoDate(project.createdAt)) issue('createdAt', 'Must be a valid ISO date string.');
  if (!isIsoDate(project.updatedAt)) issue('updatedAt', 'Must be a valid ISO date string.');

  const brief = objectAt(project.brief, 'brief');
  if (brief) {
    stringAt(brief.topic, 'brief.topic');
    stringAt(brief.audience, 'brief.audience');
    stringAt(brief.intendedOutcome, 'brief.intendedOutcome');
    positiveAt(brief.targetDurationSec, 'brief.targetDurationSec');
    if (brief.shotDensity !== undefined && !['adaptive', 'balanced', 'dense', 'very-dense'].includes(brief.shotDensity)) {
      issue('brief.shotDensity', 'Unsupported shot density preference.');
    }
    if (!['16:9', '9:16', '3:4', '1:1'].includes(brief.aspectRatio)) issue('brief.aspectRatio', 'Unsupported local output aspect ratio.');
    if (!Array.isArray(brief.constraints) || !brief.constraints.every((item: unknown) => typeof item === 'string')) issue('brief.constraints', 'Must be an array of strings.');
  }

  const research = objectAt(project.researchPack, 'researchPack');
  if (research) {
    if (!Array.isArray(research.facts)) issue('researchPack.facts', 'Must be an array.');
    else research.facts.forEach((fact: unknown, index: number) => {
      const path = 'researchPack.facts[' + index + ']';
      const item = objectAt(fact, path);
      if (!item) return;
      stringAt(item.id, path + '.id');
      stringAt(item.statement, path + '.statement');
      if (!Array.isArray(item.sources)) issue(path + '.sources', 'Must be an array.');
      else item.sources.forEach((source: unknown, sourceIndex: number) => {
        const sourcePath = path + '.sources[' + sourceIndex + ']';
        const sourceItem = objectAt(source, sourcePath);
        if (!sourceItem) return;
        stringAt(sourceItem.title, sourcePath + '.title');
        stringAt(sourceItem.url, sourcePath + '.url', false);
        stringAt(sourceItem.publisher, sourcePath + '.publisher', false);
      });
      if (!['high', 'medium', 'low', 'unverified'].includes(item.confidence)) issue(path + '.confidence', 'Unsupported confidence value.');
    });
    stringArrayAt(research.arguments, 'researchPack.arguments');
    stringArrayAt(research.unresolvedQuestions, 'researchPack.unresolvedQuestions');
    if (!['not-started', 'partial', 'verified'].includes(research.status)) issue('researchPack.status', 'Unsupported research status.');
  }

  const concept = objectAt(project.conceptArchitecture, 'conceptArchitecture');
  if (concept) {
    stringAt(concept.coreQuestion, 'conceptArchitecture.coreQuestion');
    stringAt(concept.editorialThesis, 'conceptArchitecture.editorialThesis');
    stringAt(concept.audienceTransformation, 'conceptArchitecture.audienceTransformation');
    if (!Array.isArray(concept.conceptMap)) issue('conceptArchitecture.conceptMap', 'Must be an array.');
    if (!Array.isArray(concept.argumentPath)) issue('conceptArchitecture.argumentPath', 'Must be an array.');
    if (!Array.isArray(concept.emotionalArc)) issue('conceptArchitecture.emotionalArc', 'Must be an array.');
    stringArrayAt(concept.analogyBoundaries, 'conceptArchitecture.analogyBoundaries');
  }

  const direction = objectAt(project.direction, 'direction');
  if (direction) {
    for (const key of ['id', 'name', 'rationale', 'editorialThesis', 'audienceOutcome', 'narrativeApproach']) {
      stringAt(direction[key], 'direction.' + key);
    }
    if (typeof direction.selectedByUser !== 'boolean') issue('direction.selectedByUser', 'Must be a boolean.');
  }

  const storyboard = objectAt(project.storyboard, 'storyboard');
  const shotIds = new Set<string>();
  if (storyboard) {
    positiveAt(storyboard.totalDurationSec, 'storyboard.totalDurationSec');
    stringArrayAt(storyboard.pacingNotes, 'storyboard.pacingNotes');
    if (!Array.isArray(storyboard.shots) || storyboard.shots.length === 0) {
      issue('storyboard.shots', 'Must contain at least one shot.');
    } else {
      let totalShotDuration = 0;
      storyboard.shots.forEach((shot: unknown, index: number) => {
        const path = 'storyboard.shots[' + index + ']';
        const item = objectAt(shot, path);
        if (!item) return;
        stringAt(item.id, path + '.id');
        if (isNonEmpty(item.id)) {
          if (shotIds.has(item.id)) issue(path + '.id', 'Shot IDs must be unique.');
          shotIds.add(item.id);
        }
        if (item.order !== index + 1) issue(path + '.order', 'Shot order must be a contiguous 1-based sequence.');
        stringAt(item.purpose, path + '.purpose');
        stringAt(item.narrationOrText, path + '.narrationOrText');
        stringAt(item.visualDescription, path + '.visualDescription');
        positiveAt(item.durationSec, path + '.durationSec');
        if (isFinitePositive(item.durationSec)) totalShotDuration += item.durationSec;
        if (!Array.isArray(item.audioCues)) issue(path + '.audioCues', 'Must be an array.');
        else item.audioCues.forEach((cue: unknown, cueIndex: number) => {
          const cuePath = path + '.audioCues[' + cueIndex + ']';
          const cueItem = objectAt(cue, cuePath);
          if (!cueItem) return;
          stringAt(cueItem.id, cuePath + '.id');
          stringAt(cueItem.kind, cuePath + '.kind');
          stringAt(cueItem.intent, cuePath + '.intent');
          nonNegativeAt(cueItem.offsetSec, cuePath + '.offsetSec');
          if (cueItem.durationSec !== undefined) positiveAt(cueItem.durationSec, cuePath + '.durationSec');
          stringAt(cueItem.assetRef, cuePath + '.assetRef', false);
        });
        if (!isRecord(item.annotations)) issue(path + '.annotations', 'Must be an object.');
        if (item.visualIntent !== undefined) {
          const intent = objectAt(item.visualIntent, path + '.visualIntent');
          if (intent) {
            stringAt(intent.grammarId, path + '.visualIntent.grammarId');
            if (!isRecord(intent.parameters)) issue(path + '.visualIntent.parameters', 'Must be an object.');
            stringArrayAt(intent.requiredCapabilities, path + '.visualIntent.requiredCapabilities');
            stringArrayAt(intent.preferredRendererIds, path + '.visualIntent.preferredRendererIds');
            if (!['native', 'approximate', 'concept-only'].includes(intent.previewFidelity)) issue(path + '.visualIntent.previewFidelity', 'Unsupported preview fidelity.');
          }
        }
      });
      if (isFinitePositive(storyboard.totalDurationSec) && Math.abs(totalShotDuration - storyboard.totalDurationSec) > 0.02) {
        issue('storyboard.totalDurationSec', 'Must equal the sum of shot durations (tolerance 0.02s).');
      }
    }
  }

  const visual = objectAt(project.visualSpec, 'visualSpec');
  if (visual) {
    const master = objectAt(visual.masterSystem, 'visualSpec.masterSystem');
    if (master) {
      stringAt(master.intent, 'visualSpec.masterSystem.intent');
      stringAt(master.grammarId, 'visualSpec.masterSystem.grammarId');
      if (!isRecord(master.parameters)) issue('visualSpec.masterSystem.parameters', 'Must be an object.');
    }
    if (!Array.isArray(visual.shots)) issue('visualSpec.shots', 'Must be an array.');
    else visual.shots.forEach((entry: unknown, index: number) => {
      const path = 'visualSpec.shots[' + index + ']';
      const item = objectAt(entry, path);
      if (!item) return;
      stringAt(item.shotId, path + '.shotId');
      if (!isRecord(item.intent)) issue(path + '.intent', 'Must be an object.');
      else if (!shotIds.has(item.shotId)) issue(path + '.shotId', 'Must reference an existing storyboard shot.');
    });
    stringArrayAt(visual.requiredCapabilities, 'visualSpec.requiredCapabilities');
    stringArrayAt(visual.preferredRendererIds, 'visualSpec.preferredRendererIds');
    if (!['native', 'approximate', 'concept-only'].includes(visual.previewFidelity)) issue('visualSpec.previewFidelity', 'Unsupported preview fidelity.');
  }

  const audio = objectAt(project.audioSpec, 'audioSpec');
  if (audio) {
    stringAt(audio.brief, 'audioSpec.brief');
    stringAt(audio.narrativePurpose, 'audioSpec.narrativePurpose');
    const grammar = objectAt(audio.grammar, 'audioSpec.grammar');
    if (grammar) {
      stringAt(grammar.id, 'audioSpec.grammar.id');
      if (!isRecord(grammar.parameters)) issue('audioSpec.grammar.parameters', 'Must be an object.');
    }
    if (!Array.isArray(audio.emotionalArc)) issue('audioSpec.emotionalArc', 'Must be an array.');
    else audio.emotionalArc.forEach((point: unknown, index: number) => {
      const path = 'audioSpec.emotionalArc[' + index + ']';
      const item = objectAt(point, path);
      if (!item) return;
      nonNegativeAt(item.timeSec, path + '.timeSec');
      stringAt(item.emotion, path + '.emotion');
      if (typeof item.intensity !== 'number' || !Number.isFinite(item.intensity) || item.intensity < 0 || item.intensity > 1) issue(path + '.intensity', 'Must be between 0 and 1.');
    });
    if (!Array.isArray(audio.arrangement)) issue('audioSpec.arrangement', 'Must be an array.');
    else audio.arrangement.forEach((section: unknown, index: number) => {
      const path = 'audioSpec.arrangement[' + index + ']';
      const item = objectAt(section, path);
      if (!item) return;
      stringAt(item.id, path + '.id'); stringAt(item.label, path + '.label'); stringAt(item.intent, path + '.intent');
      nonNegativeAt(item.startSec, path + '.startSec'); positiveAt(item.durationSec, path + '.durationSec');
    });
    const tempo = objectAt(audio.tempo, 'audioSpec.tempo');
    if (tempo) {
      stringAt(tempo.strategy, 'audioSpec.tempo.strategy');
      if (tempo.bpm !== undefined && (!Number.isFinite(tempo.bpm) || tempo.bpm <= 0)) issue('audioSpec.tempo.bpm', 'Must be positive when supplied.');
    }
    if (!Array.isArray(audio.instrumentation)) issue('audioSpec.instrumentation', 'Must be an array.');
    if (!Array.isArray(audio.motifs)) issue('audioSpec.motifs', 'Must be an array.');
    if (!Array.isArray(audio.foley)) issue('audioSpec.foley', 'Must be an array.');
    else audio.foley.forEach((item: unknown, index: number) => {
      const path = 'audioSpec.foley[' + index + ']';
      const entry = objectAt(item, path);
      if (!entry) return;
      stringAt(entry.id, path + '.id'); stringAt(entry.intent, path + '.intent');
      stringArrayAt(entry.shotIds, path + '.shotIds');
      if (Array.isArray(entry.shotIds)) entry.shotIds.forEach((id: string) => { if (!shotIds.has(id)) issue(path + '.shotIds', 'References an unknown shot: ' + id); });
    });
    const voice = objectAt(audio.voice, 'audioSpec.voice');
    if (voice) stringAt(voice.strategy, 'audioSpec.voice.strategy');
    if (!Array.isArray(audio.cues)) issue('audioSpec.cues', 'Must be an array.');
    stringArrayAt(audio.requiredCapabilities, 'audioSpec.requiredCapabilities');
    stringArrayAt(audio.preferredComposerIds, 'audioSpec.preferredComposerIds');
    const mix = objectAt(audio.mixTarget, 'audioSpec.mixTarget');
    if (mix) stringArrayAt(mix.notes, 'audioSpec.mixTarget.notes');
  }

  const timeline = objectAt(project.timeline, 'timeline');
  const trackIds = new Set<string>();
  if (timeline) {
    positiveAt(timeline.durationSec, 'timeline.durationSec');
    if (!Array.isArray(timeline.tracks)) issue('timeline.tracks', 'Must be an array.');
    else timeline.tracks.forEach((track: unknown, trackIndex: number) => {
      const path = 'timeline.tracks[' + trackIndex + ']';
      const item = objectAt(track, path);
      if (!item) return;
      stringAt(item.id, path + '.id');
      if (isNonEmpty(item.id)) {
        if (trackIds.has(item.id)) issue(path + '.id', 'Track IDs must be unique.');
        trackIds.add(item.id);
      }
      stringAt(item.kind, path + '.kind');
      stringAt(item.name, path + '.name');
      if (!Array.isArray(item.clips)) issue(path + '.clips', 'Must be an array.');
      else {
        const clipIds = new Set<string>();
        item.clips.forEach((clip: unknown, clipIndex: number) => {
          const clipPath = path + '.clips[' + clipIndex + ']';
          const clipItem = objectAt(clip, clipPath);
          if (!clipItem) return;
          stringAt(clipItem.id, clipPath + '.id');
          if (isNonEmpty(clipItem.id)) {
            if (clipIds.has(clipItem.id)) issue(clipPath + '.id', 'Clip IDs must be unique within a track.');
            clipIds.add(clipItem.id);
          }
          stringAt(clipItem.sourceId, clipPath + '.sourceId');
          nonNegativeAt(clipItem.startSec, clipPath + '.startSec');
          positiveAt(clipItem.durationSec, clipPath + '.durationSec');
          if (isFiniteNonNegative(clipItem.startSec) && isFinitePositive(clipItem.durationSec)
            && isFinitePositive(timeline.durationSec) && clipItem.startSec + clipItem.durationSec > timeline.durationSec + 0.02) {
            issue(clipPath, 'Clip must fit within the timeline duration.');
          }
          if (!isRecord(clipItem.metadata)) issue(clipPath + '.metadata', 'Must be an object.');
        });
      }
    });
    if (isFinitePositive(timeline.durationSec) && isFinitePositive(storyboard?.totalDurationSec)
      && Math.abs(timeline.durationSec - storyboard.totalDurationSec) > 0.02) {
      issue('timeline.durationSec', 'Must match storyboard duration (tolerance 0.02s).');
    }
  }

  const production = objectAt(project.productionPlan, 'productionPlan');
  if (production) {
    if (!['unplanned', 'needs-resolution', 'ready', 'running', 'failed', 'complete'].includes(production.status)) issue('productionPlan.status', 'Unsupported production status.');
    if (!Array.isArray(production.unresolvedCapabilities)) issue('productionPlan.unresolvedCapabilities', 'Must be an array.');
    if (!Array.isArray(production.dependencies)) issue('productionPlan.dependencies', 'Must be an array.');
    if (production.renderPlan !== undefined) {
      const render = objectAt(production.renderPlan, 'productionPlan.renderPlan');
      if (render) {
        stringAt(render.adapterId, 'productionPlan.renderPlan.adapterId');
        stringAt(render.adapterVersion, 'productionPlan.renderPlan.adapterVersion');
        positiveAt(render.fps, 'productionPlan.renderPlan.fps');
        if (!Array.isArray(render.shotBindings)) issue('productionPlan.renderPlan.shotBindings', 'Must be an array.');
        else render.shotBindings.forEach((binding: unknown, index: number) => {
          const path = 'productionPlan.renderPlan.shotBindings[' + index + ']';
          const item = objectAt(binding, path);
          if (!item) return;
          if (!shotIds.has(item.shotId)) issue(path + '.shotId', 'References an unknown shot.');
          stringAt(item.rendererId, path + '.rendererId');
          stringAt(item.rendererVersion, path + '.rendererVersion');
        });
      }
    }
    if (production.composerPlan !== undefined) {
      const composer = objectAt(production.composerPlan, 'productionPlan.composerPlan');
      if (composer) {
        stringAt(composer.adapterId, 'productionPlan.composerPlan.adapterId');
        stringAt(composer.adapterVersion, 'productionPlan.composerPlan.adapterVersion');
        positiveAt(composer.outputSampleRate, 'productionPlan.composerPlan.outputSampleRate');
        positiveAt(composer.channels, 'productionPlan.composerPlan.channels');
        stringArrayAt(composer.stemIds, 'productionPlan.composerPlan.stemIds');
      }
    }
  }

  const quality = objectAt(project.qualityReport, 'qualityReport');
  if (quality) {
    if (!['not-run', 'passed', 'passed-with-warnings', 'failed'].includes(quality.status)) issue('qualityReport.status', 'Unsupported quality status.');
    if (!Array.isArray(quality.checks)) issue('qualityReport.checks', 'Must be an array.');
    if (!Array.isArray(quality.blockers) || !quality.blockers.every((item: unknown) => typeof item === 'string')) issue('qualityReport.blockers', 'Must be an array of strings.');
    if (!Array.isArray(quality.warnings) || !quality.warnings.every((item: unknown) => typeof item === 'string')) issue('qualityReport.warnings', 'Must be an array of strings.');
  }

  return { valid: issues.length === 0, issues };
}
