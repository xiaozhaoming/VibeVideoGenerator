import type { CapabilityGap, CreativeProjectSpecV3, ProductionPlan, QualityReport } from '../domain/creativeProjectV3';
import { createProductionRegistries } from './registries';

const OUTPUT_SIZE: Record<CreativeProjectSpecV3['brief']['aspectRatio'], { width: number; height: number }> = {
  '16:9': { width: 1920, height: 1080 }, '9:16': { width: 1080, height: 1920 },
  '3:4': { width: 1080, height: 1440 }, '1:1': { width: 1080, height: 1080 },
};
export interface ProductionResolution { productionPlan: ProductionPlan; qualityReport: QualityReport; }

/** Resolve grammars to actual executable adapters; never substitute an incompatible engine. */
export function resolveProductionPlan(project: CreativeProjectSpecV3): ProductionResolution {
  const registries = createProductionRegistries();
  const gaps: CapabilityGap[] = [];
  const dependencies: ProductionPlan['dependencies'] = [];
  const shotBindings: NonNullable<ProductionPlan['renderPlan']>['shotBindings'] = [];

  for (const shot of project.storyboard.shots) {
    const resolution = registries.renderers.resolveForShot(shot, project);
    if (resolution.status === 'matched' && resolution.adapter) {
      shotBindings.push({
        shotId: shot.id, rendererId: resolution.adapter.manifest.id,
        rendererVersion: resolution.adapter.manifest.version, fidelity: resolution.adapter.manifest.previewFidelity,
      });
      dependencies.push({ id: resolution.adapter.manifest.id, kind: 'renderer-adapter', required: true, resolved: true });
    } else {
      gaps.push({
        capability: resolution.requiredCapabilities.join(', ') || 'visual-renderer', subsystem: 'visual',
        reason: resolution.reason ?? 'No registered renderer provides the requested capability set.',
        alternatives: resolution.candidates.map(candidate => candidate.id),
      });
      dependencies.push({ id: 'unresolved-renderer:' + shot.id, kind: 'renderer-adapter', required: true, resolved: false });
    }
  }

  const voiceRequiresGeneration = !['none', ''].includes(project.audioSpec.voice.strategy)
    || project.timeline.tracks.some(track => track.kind === 'voiceover' && track.clips.length > 0);
  const foleyRequiresSynthesis = project.audioSpec.foley.length > 0
    || project.timeline.tracks.some(track => track.kind === 'foley' && track.clips.length > 0);
  const musicRequested = project.audioSpec.arrangement.length > 0;
  const musicHasInstrumentation = project.audioSpec.instrumentation.length > 0;
  if (musicRequested && !musicHasInstrumentation) {
    gaps.push({
      capability: 'music-instrumentation', subsystem: 'audio',
      reason: 'A music arrangement was requested, but no instrumentation or timbral source was specified. Ask the Audio Director to define it or explicitly choose silence.',
    });
  }
  const audioRequirements = Array.from(new Set([...project.audioSpec.requiredCapabilities,
    ...(voiceRequiresGeneration ? ['voiceover-generation'] : []),
    ...(foleyRequiresSynthesis ? ['synthesized-foley'] : [])]));
  const audioResolution = registries.composers.resolve(audioRequirements, project.audioSpec.preferredComposerIds);
  let composerPlan: ProductionPlan['composerPlan'];
  if (audioResolution.status === 'matched' && audioResolution.adapter) {
    const adapter = audioResolution.adapter;
    if (project.timeline.durationSec > adapter.manifest.maxDurationSec) {
      gaps.push({ capability: 'audio-duration-limit', subsystem: 'audio',
        reason: adapter.manifest.id + ' supports at most ' + adapter.manifest.maxDurationSec + ' seconds; project requires ' + project.timeline.durationSec + '.' });
      dependencies.push({ id: adapter.manifest.id, kind: 'audio-composer-adapter', required: true, resolved: false });
    } else {
      composerPlan = {
        adapterId: adapter.manifest.id, adapterVersion: adapter.manifest.version, outputSampleRate: 48000, channels: 2,
        stemIds: [
          ...(musicRequested && musicHasInstrumentation ? ['music-bed'] : []),
          ...(foleyRequiresSynthesis ? ['synthesized-foley'] : []),
        ],
      };
      dependencies.push({ id: adapter.manifest.id, kind: 'audio-composer-adapter', required: true, resolved: true });
    }
  } else {
    gaps.push({ capability: audioRequirements.join(', ') || 'audio-composer', subsystem: 'audio',
      reason: audioResolution.reason ?? 'No registered audio composer provides the requested capability set.',
      alternatives: audioResolution.candidates.map(candidate => candidate.id) });
    dependencies.push({ id: 'unresolved-audio-composer', kind: 'audio-composer-adapter', required: true, resolved: false });
  }

  const allShotsResolved = shotBindings.length === project.storyboard.shots.length;
  const uniqueRendererIds = Array.from(new Set(shotBindings.map(binding => binding.rendererId)));
  const renderPlan = allShotsResolved && project.storyboard.shots.length > 0 ? {
    adapterId: uniqueRendererIds.length === 1 ? uniqueRendererIds[0] : 'multi-adapter',
    adapterVersion: uniqueRendererIds.length === 1 ? shotBindings[0].rendererVersion : 'per-shot',
    outputAspectRatio: project.brief.aspectRatio, outputSize: OUTPUT_SIZE[project.brief.aspectRatio], fps: 30, shotBindings,
  } : undefined;
  const blocked = gaps.length > 0 || !renderPlan || !composerPlan;
  const productionPlan: ProductionPlan = {
    status: blocked ? 'needs-resolution' : 'ready', renderPlan, composerPlan, unresolvedCapabilities: gaps, dependencies,
  };
  const qualityReport: QualityReport = {
    // Capability resolution is not media QA. Never mark the whole output as passed here.
    status: 'passed-with-warnings',
    checks: [
      { id: 'renderer-capability-resolution', status: renderPlan ? 'passed' : 'warning',
        message: renderPlan ? 'Every storyboard shot is bound to a real executable renderer adapter.' : 'At least one shot has no executable renderer adapter.' },
      { id: 'audio-capability-resolution', status: composerPlan ? 'passed' : 'warning',
        message: composerPlan
          ? (composerPlan.stemIds.length === 0 ? 'AudioSpec intentionally requests silence; the composer will emit a silent audio buffer.' : 'AudioSpec is bound to a real procedural composer adapter.')
          : 'AudioSpec needs unsupported capabilities or exceeds the adapter duration limit.' },
      { id: 'preview-export-parity', status: 'pending', message: 'Preview and final export must consume this same resolved RenderPlan.' },
      { id: 'a-v-sync', status: 'pending', message: 'Check video shot boundaries against music, voiceover and foley cues after media composition.' },
    ],
    blockers: gaps.map(gap => gap.subsystem + ': ' + gap.capability),
    warnings: [
      ...(blocked ? ['The local adapter set cannot execute every requested capability.'] : []),
      'Capability resolution is not a completed render, music mix, or delivery QA.',
    ],
  };
  return { productionPlan, qualityReport };
}
