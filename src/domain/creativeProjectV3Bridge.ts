import type { AudioStyleId, SceneRole, StyleThemeId, VibeProject, VibeScene } from '../types/vibe';
import type { SceneVisualIntent } from '../types/creativeSystem';
import type { CreativeProjectSpecV3, Shot } from './creativeProjectV3';
import { synchronizeCreativeProjectShots } from './creativeProjectEditor';

export interface CreativeProjectV3BridgeOptions {
  themeId: StyleThemeId;
  audioStyleId?: AudioStyleId;
  etherealVocal?: boolean;
  customBeatTimesSec?: number[];
}

function mapSceneRole(purpose: string): SceneRole {
  const value = purpose.toLowerCase();
  if (/hook|opening|intro|开场|引入|悬念/.test(value)) return 'hook';
  if (/analogy|metaphor|比喻|类比/.test(value)) return 'analogy';
  if (/outro|ending|conclusion|结尾|收束|总结/.test(value)) return 'outro';
  return 'core';
}

function toLegacyVisualIntent(shot: Shot, project: CreativeProjectSpecV3): SceneVisualIntent {
  const intent = shot.visualIntent;
  const version = intent?.grammarVersion ?? project.visualSpec.masterSystem.grammarVersion;
  return {
    id: intent?.grammarId ?? project.visualSpec.masterSystem.grammarId,
    ...(version ? { version } : {}),
    parameters: intent?.parameters ?? project.visualSpec.masterSystem.parameters,
    requiredCapabilities: intent?.requiredCapabilities ?? project.visualSpec.requiredCapabilities,
    preferredRendererIds: intent?.preferredRendererIds ?? project.visualSpec.preferredRendererIds,
    previewFidelity: intent?.previewFidelity ?? project.visualSpec.previewFidelity,
    scenePurpose: shot.purpose,
  };
}

function intensityAt(project: CreativeProjectSpecV3, timeSec: number): number {
  const point = [...project.audioSpec.emotionalArc]
    .filter(item => item.timeSec <= timeSec)
    .sort((a, b) => b.timeSec - a.timeSec)[0];
  return Math.max(0, Math.min(1, point?.intensity ?? 0.5));
}

/** Project the V3 aggregate into the established V2 editor view without losing the canonical data. */
export function creativeProjectV3ToVibeProject(
  project: CreativeProjectSpecV3,
  options: CreativeProjectV3BridgeOptions,
): VibeProject {
  let cursor = 0;
  const scenes: VibeScene[] = project.storyboard.shots.map(shot => {
    const lines = shot.narrationOrText.split('\n').map(line => line.trim()).filter(Boolean);
    const scene: VibeScene = {
      id: shot.id,
      role: mapSceneRole(shot.purpose),
      creativeShotPurpose: shot.purpose,
      creativeVisualDescription: shot.visualDescription,
      durationSec: shot.durationSec,
      headline: lines[0] ?? shot.purpose ?? project.brief.topic,
      subline: lines.slice(1).join('\n') || shot.visualDescription,
      footnote: typeof shot.annotations.sourceNote === 'string' ? shot.annotations.sourceNote : undefined,
      visualType: 'procedural',
      visualIntent: toLegacyVisualIntent(shot, project),
      // V3-backed projects never copy model-generated JavaScript into the browser renderer.
      beatIntensity: intensityAt(project, cursor),
      visualProps: {},
    };
    cursor += shot.durationSec;
    return scene;
  });

  const updatedAt = Date.parse(project.updatedAt);
  const bpm = Number(project.audioSpec.tempo.bpm);
  return {
    id: project.id,
    title: project.title,
    topic: project.brief.topic,
    aspectRatio: project.brief.aspectRatio,
    themeId: options.themeId,
    audioStyleId: options.audioStyleId,
    bpm: Number.isFinite(bpm) && bpm > 0 ? bpm : 100,
    targetDurationSec: project.brief.targetDurationSec,
    pacingArc: 'auto',
    etherealVocal: options.etherealVocal ?? false,
    customBeatTimesSec: options.customBeatTimesSec,
    factsSummary: project.researchPack.facts.map(fact =>
      fact.confidence === 'unverified' ? fact.statement + '（待核验）' : fact.statement
    ),
    scenes,
    updatedAt: Number.isFinite(updatedAt) ? updatedAt : Date.now(),
    creativeSpec: {
      kind: 'creative-spec',
      schemaVersion: 2,
      brief: {
        topic: project.brief.topic,
        targetDurationSec: project.brief.targetDurationSec,
        audience: project.brief.audience,
        intendedOutcome: project.brief.intendedOutcome,
      },
      direction: {
        editorialThesis: project.direction.editorialThesis,
        audienceOutcome: project.direction.audienceOutcome,
        narrativeApproach: project.direction.narrativeApproach,
        conceptualArchitecture: project.conceptArchitecture.editorialThesis,
        skillIds: [],
      },
      visual: {
        grammarSelections: [{
          id: project.visualSpec.masterSystem.grammarId,
          version: project.visualSpec.masterSystem.grammarVersion,
          parameters: project.visualSpec.masterSystem.parameters,
          requiredCapabilities: project.visualSpec.requiredCapabilities,
          preferredRendererIds: project.visualSpec.preferredRendererIds,
          previewFidelity: project.visualSpec.previewFidelity,
        }],
        preferredRendererIds: project.visualSpec.preferredRendererIds,
      },
      production: { allowPostExportReframe: true },
    },
    creativeProjectV3: project,
  };
}

/** Synchronise narrative/timing edits in the V2 inspector back into the canonical V3 aggregate. */
export function synchronizeVibeProjectToCreativeProjectV3(
  vibeProject: VibeProject,
): CreativeProjectSpecV3 | undefined {
  const source = vibeProject.creativeProjectV3;
  if (!source) return undefined;
  const existing = new Map(source.storyboard.shots.map(shot => [shot.id, shot]));
  const fallbackIntent = {
    grammarId: source.visualSpec.masterSystem.grammarId,
    grammarVersion: source.visualSpec.masterSystem.grammarVersion,
    parameters: source.visualSpec.masterSystem.parameters,
    requiredCapabilities: source.visualSpec.requiredCapabilities,
    preferredRendererIds: source.visualSpec.preferredRendererIds,
    previewFidelity: source.visualSpec.previewFidelity,
  };
  const shots: Shot[] = vibeProject.scenes.map((scene, index) => {
    const previous = existing.get(scene.id);
    const intent = scene.visualIntent;
    const annotations: Shot['annotations'] = { ...(previous?.annotations ?? {}), legacySceneRole: scene.role };
    if (scene.footnote?.trim()) annotations.sourceNote = scene.footnote;
    else delete annotations.sourceNote;
    return {
      ...(previous ?? {
        id: scene.id,
        order: index + 1,
        purpose: scene.role,
        narrationOrText: '',
        visualDescription: '',
        durationSec: scene.durationSec,
        audioCues: [],
        annotations: {},
      }),
      id: scene.id,
      order: index + 1,
      purpose: scene.creativeShotPurpose ?? previous?.purpose ?? scene.role,
      narrationOrText: [scene.headline, scene.subline].filter(Boolean).join('\n'),
      visualDescription: scene.creativeVisualDescription ?? previous?.visualDescription ?? intent?.scenePurpose ?? '',
      durationSec: scene.durationSec,
      visualIntent: intent ? {
        grammarId: intent.id,
        grammarVersion: intent.version,
        parameters: intent.parameters ?? {},
        requiredCapabilities: intent.requiredCapabilities ?? [],
        preferredRendererIds: intent.preferredRendererIds ?? [],
        previewFidelity: intent.previewFidelity ?? 'approximate',
      } : previous?.visualIntent ?? fallbackIntent,
      annotations,
    };
  });
  return synchronizeCreativeProjectShots(source, shots);
}
