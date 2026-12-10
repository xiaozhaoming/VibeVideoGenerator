import type { CreativeProjectSpecV3 } from '../../domain/creativeProjectV3';
import { createProductionRegistries } from '../registries';

/** Compose audio through the exact adapter/version pinned by this project's ProductionPlan. */
export async function composeCreativeProjectAudio(
  project: CreativeProjectSpecV3,
  sampleRate?: number,
): Promise<AudioBuffer> {
  const plan = project.productionPlan.composerPlan;
  if (!plan) throw new Error('当前 CreativeProject 没有可执行的 ComposerPlan。');
  const composer = createProductionRegistries().composers.get(plan.adapterId);
  if (!composer || composer.manifest.version !== plan.adapterVersion) {
    throw new Error('项目指定的音频编曲器未安装或版本不匹配。');
  }
  return composer.compose({
    audioSpec: project.audioSpec,
    durationSec: project.timeline.durationSec,
    sampleRate: sampleRate ?? plan.outputSampleRate,
    timeline: project.timeline,
  });
}
