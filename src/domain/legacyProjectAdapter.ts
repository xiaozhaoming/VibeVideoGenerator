import type { VibeProject, VibeScene } from '../types/vibe';
import type {
  AudioCue, CreativeProjectSpecV3, Shot, TimelineClip, TimelineTrack,
} from './creativeProjectV3';
import { validateCreativeProjectSpecV3 } from './creativeProjectV3';

export interface LegacyMigrationOptions {
  importedAt?: string;
  /** Caller can inject stable IDs for deterministic fixtures or archival imports. */
  createId?: (prefix: string) => string;
}

const sumDuration = (scenes: VibeScene[]) => scenes.reduce((sum, scene) => sum + scene.durationSec, 0);
const idFactory = (prefix: string) => `${prefix}-${Math.random().toString(36).slice(2, 10)}`;

function makeShot(scene: VibeScene, order: number): Shot {
  return {
    id: scene.id,
    order: order + 1,
    purpose: scene.role,
    narrationOrText: [scene.headline, scene.subline].filter(Boolean).join('\n'),
    visualDescription: scene.drawCode ? 'Legacy Canvas drawCode scene (preserved as provenance metadata).' : scene.visualType,
    durationSec: scene.durationSec,
    visualIntent: scene.visualIntent ? {
      grammarId: scene.visualIntent.id,
      grammarVersion: scene.visualIntent.version,
      parameters: scene.visualIntent.parameters ?? {},
      requiredCapabilities: scene.visualIntent.requiredCapabilities ?? [],
      preferredRendererIds: scene.visualIntent.preferredRendererIds ?? [],
      previewFidelity: scene.visualIntent.previewFidelity ?? 'approximate',
    } : {
      grammarId: `legacy.canvas-theme/${scene.visualType}`,
      parameters: { legacyVisualType: scene.visualType, legacyDrawCodePresent: Boolean(scene.drawCode) },
      requiredCapabilities: ['canvas-2d'],
      preferredRendererIds: ['legacy-canvas-2d'],
      previewFidelity: 'approximate',
    },
    audioCues: scene.audioMode ? [{
      id: `legacy-audio-cue-${scene.id}`,
      kind: 'music',
      intent: `Legacy scene audio mode: ${scene.audioMode}`,
      offsetSec: 0,
      durationSec: scene.durationSec,
    }] : [],
    annotations: {
      legacyRole: scene.role,
      legacyVisualType: scene.visualType,
      legacyAudioMode: scene.audioMode,
      legacyBeatIntensity: scene.beatIntensity,
      legacyAccentOverride: scene.accentOverride,
    },
  };
}

function makeClip(sceneId: string, startSec: number, durationSec: number): TimelineClip {
  return { id: `clip-${sceneId}`, sourceId: sceneId, startSec, durationSec, metadata: { migratedFrom: 'VibeScene' } };
}

/**
 * Import-only anti-corruption layer. It never claims the legacy render/audio
 * engine is production-resolved; downstream planning must resolve adapters.
 */
export function migrateVibeProjectToV3(project: VibeProject, options: LegacyMigrationOptions = {}): CreativeProjectSpecV3 {
  const importedAt = options.importedAt ?? new Date().toISOString();
  const createId = options.createId ?? idFactory;
  const duration = project.targetDurationSec ?? sumDuration(project.scenes);
  const shots = project.scenes.map(makeShot);
  const visualGrammarId = project.creativeSpec?.visual.grammarSelections[0]?.id ?? `legacy.canvas-theme/${project.themeId}`;
  const visualGrammarVersion = project.creativeSpec?.visual.grammarSelections[0]?.version;
  const visualParameters = project.creativeSpec?.visual.grammarSelections[0]?.parameters ?? { themeId: project.themeId };
  const audioGrammarId = project.audioStyleId ? `legacy.procedural-audio/${project.audioStyleId}` : 'legacy.procedural-audio/default';
  const facts = (project.factsSummary ?? []).map((statement, index) => ({
    id: `legacy-fact-${index + 1}`, statement, sources: [], confidence: 'unverified' as const,
    verificationNotes: 'Imported from legacy factsSummary; source evidence was not present in the source project.',
  }));
  const videoTrack: TimelineTrack = {
    id: 'track-video-main', kind: 'video', name: 'Legacy scene sequence',
    clips: project.scenes.map((scene, index) => makeClip(scene.id, project.scenes.slice(0, index).reduce((sum, prior) => sum + prior.durationSec, 0), scene.durationSec)),
  };
  const musicTrack: TimelineTrack = {
    id: 'track-music-legacy', kind: 'music', name: 'Legacy procedural soundtrack',
    clips: [{ id: 'clip-legacy-music', sourceId: audioGrammarId, startSec: 0, durationSec: duration, metadata: { legacyAudioStyleId: project.audioStyleId ?? null, bpm: project.bpm } }],
  };
  const cues: AudioCue[] = project.scenes.flatMap(scene => scene.audioMode ? [{
    id: `legacy-cue-${scene.id}`, kind: 'music', intent: scene.audioMode, offsetSec: 0, durationSec: scene.durationSec,
  }] : []);
  const migrated: CreativeProjectSpecV3 = {
    kind: 'creative-project', schemaVersion: 3, id: 'migrated-' + project.id.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 96), title: project.title,
    createdAt: importedAt, updatedAt: new Date(project.updatedAt).toISOString(),
    brief: {
      topic: project.topic, audience: project.creativeSpec?.brief.audience ?? 'Not specified in legacy project',
      intendedOutcome: project.creativeSpec?.brief.intendedOutcome ?? 'Legacy project imported; audience outcome requires review.',
      targetDurationSec: duration, platform: 'legacy-import', aspectRatio: project.aspectRatio, constraints: [],
    },
    researchPack: { facts, arguments: [], unresolvedQuestions: facts.length ? ['Verify source and accuracy of imported legacy facts.'] : [], status: facts.length ? 'partial' : 'not-started' },
    conceptArchitecture: {
      coreQuestion: project.topic, editorialThesis: project.creativeSpec?.direction.editorialThesis ?? project.topic,
      audienceTransformation: project.creativeSpec?.direction.audienceOutcome ?? 'Not captured in legacy project.',
      conceptMap: [], argumentPath: [], emotionalArc: [], analogyBoundaries: [],
    },
    direction: {
      id: createId('direction'), name: project.creativeSpec?.direction.editorialThesis ?? 'Legacy direction',
      rationale: 'Imported from VibeProject; original direction metadata may be incomplete.',
      editorialThesis: project.creativeSpec?.direction.editorialThesis ?? project.topic,
      audienceOutcome: project.creativeSpec?.direction.audienceOutcome ?? 'Requires editorial review.',
      narrativeApproach: project.creativeSpec?.direction.narrativeApproach ?? 'Legacy scene sequence',
      selectedByUser: true,
    },
    storyboard: { shots, totalDurationSec: shots.reduce((sum, shot) => sum + shot.durationSec, 0), pacingNotes: ['Imported pacing; inspect beat map and transitions after migration.'] },
    visualSpec: {
      masterSystem: { intent: 'Preserve legacy look as a migration hint; do not imply a new grammar execution.', grammarId: visualGrammarId, grammarVersion: visualGrammarVersion, parameters: visualParameters },
      shots: shots.map(shot => ({ shotId: shot.id, intent: shot.visualIntent! })),
      requiredCapabilities: ['canvas-2d'], preferredRendererIds: ['legacy-canvas-2d'], previewFidelity: 'approximate',
    },
    audioSpec: {
      brief: 'Imported legacy procedural soundtrack; review and replace with an independently designed AudioSpec.',
      narrativePurpose: 'Preserve existing soundtrack intent during migration without coupling it to visual theme.',
      emotionalArc: [], grammar: { id: audioGrammarId, parameters: { legacyAudioStyleId: project.audioStyleId ?? null, bpm: project.bpm, etherealVocal: project.etherealVocal ?? false } },
      arrangement: [{ id: 'legacy-arrangement-full', label: 'Legacy full-length arrangement', startSec: 0, durationSec: duration, intent: 'Preserve legacy soundtrack structure pending re-orchestration.' }],
      tempo: { strategy: project.pacingArc ?? 'legacy-fixed-bpm', bpm: project.bpm },
      instrumentation: [], motifs: [], foley: [], voice: { strategy: project.etherealVocal ? 'vocal-texture' : 'none', brief: 'Legacy etherealVocal flag only; no detailed voice design was stored.' },
      cues: cues.map(cue => ({ shotId: cue.id.replace('legacy-cue-', ''), cue: cue.intent, offsetSec: cue.offsetSec })),
      mixTarget: { notes: ['Legacy mix parameters are not normalized; revalidate loudness and true peak.'] },
      requiredCapabilities: ['procedural-audio'], preferredComposerIds: ['legacy-procedural-audio'],
    },
    timeline: { durationSec: duration, tracks: [videoTrack, musicTrack] },
    productionPlan: {
      status: 'needs-resolution', unresolvedCapabilities: [
        { capability: 'legacy-canvas-2d', subsystem: 'visual', reason: 'Legacy theme/drawCode must be bound to a concrete V3 renderer adapter.' },
        { capability: 'legacy-procedural-audio', subsystem: 'audio', reason: 'Legacy audio preset must be bound to a V3 composer adapter and checked for export parity.' },
      ],
      dependencies: [{ id: project.id, kind: 'legacy-project', required: true, resolved: true }],
    },
    qualityReport: {
      status: 'not-run', checks: [
        { id: 'migration-integrity', status: 'passed', message: 'Legacy scene data mapped into V3 shots and timeline clips.' },
        { id: 'source-fact-verification', status: 'pending', message: 'Imported facts have no attached citations; verify them.' },
        { id: 'render-adapter-resolution', status: 'pending', message: 'Resolve concrete renderer and composer adapters before production.' },
      ],
      blockers: [], warnings: ['Legacy project import does not imply render/export readiness.'],
    },
    legacy: { sourceSchema: 'vibe-project-v1/v2', sourceProjectId: project.id, importedAt, sourceThemeId: project.themeId, sourceAudioStyleId: project.audioStyleId },
  };
  const validation = validateCreativeProjectSpecV3(migrated);
  if (!validation.valid) throw new Error(`Legacy migration produced invalid V3 project: ${validation.issues.map(item => `${item.path}: ${item.message}`).join('; ')}`);
  return migrated;
}
