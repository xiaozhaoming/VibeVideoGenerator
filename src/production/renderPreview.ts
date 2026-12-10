import type { CreativeProjectSpecV3, Shot } from '../domain/creativeProjectV3';
import { createProductionRegistries } from './registries';

const productionRegistries = createProductionRegistries();

export interface CreativeFrameResult {
  status: 'rendered' | 'blocked';
  shotId?: string;
  rendererId?: string;
  reason?: string;
}

function drawBlockedFrame(ctx: CanvasRenderingContext2D, width: number, height: number, message: string): void {
  ctx.save();
  ctx.fillStyle = '#0B1018'; ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = 'rgba(248,113,113,.45)'; ctx.lineWidth = 2;
  ctx.strokeRect(width * 0.06, height * 0.06, width * 0.88, height * 0.88);
  ctx.fillStyle = '#FCA5A5'; ctx.font = '600 24px system-ui, sans-serif';
  ctx.fillText('PREVIEW BLOCKED', width * 0.1, height * 0.44);
  ctx.fillStyle = '#CBD5E1'; ctx.font = '16px system-ui, sans-serif';
  ctx.fillText(message.slice(0, 120), width * 0.1, height * 0.52, width * 0.8);
  ctx.restore();
}

/** Preview resolves exactly the adapter IDs pinned in ProductionPlan, not a legacy fallback. */
export function renderCreativeProjectFrame(
  ctx: CanvasRenderingContext2D,
  project: CreativeProjectSpecV3,
  timeSec: number,
  width: number,
  height: number,
): CreativeFrameResult {
  const plan = project.productionPlan.renderPlan;
  if (!plan) {
    const reason = project.productionPlan.unresolvedCapabilities.map(gap => gap.capability).join(', ') || 'RenderPlan is not ready.';
    drawBlockedFrame(ctx, width, height, reason);
    return { status: 'blocked', reason };
  }
  const videoTrack = project.timeline.tracks.find(track => track.kind === 'video');
  const clips = [...(videoTrack?.clips ?? [])].sort((a, b) => a.startSec - b.startSec);
  let clip = clips.find(item => timeSec >= item.startSec && timeSec < item.startSec + item.durationSec);
  if (!clip && clips.length && timeSec >= project.timeline.durationSec) clip = clips[clips.length - 1];
  if (!clip && clips.length) clip = clips.find(item => item.startSec >= timeSec) ?? clips[clips.length - 1];
  const shot: Shot | undefined = project.storyboard.shots.find(item => item.id === clip?.sourceId);
  if (!clip || !shot) {
    const reason = 'The V3 timeline has no video clip bound to a storyboard shot at this time.';
    drawBlockedFrame(ctx, width, height, reason);
    return { status: 'blocked', reason };
  }
  const binding = plan.shotBindings.find(item => item.shotId === shot.id);
  if (!binding) {
    const reason = 'The selected shot has no renderer binding in the production plan.';
    drawBlockedFrame(ctx, width, height, reason);
    return { status: 'blocked', shotId: shot.id, reason };
  }
  const adapter = productionRegistries.renderers.get(binding.rendererId);
  if (!adapter || adapter.manifest.version !== binding.rendererVersion) {
    const reason = 'Pinned renderer adapter is not installed at the version required by this project: ' + binding.rendererId + '@' + binding.rendererVersion;
    drawBlockedFrame(ctx, width, height, reason);
    return { status: 'blocked', shotId: shot.id, rendererId: binding.rendererId, reason };
  }
  adapter.renderFrame(ctx, {
    project, shot, timeSec: Math.max(0, timeSec - clip.startSec), width, height,
  });
  return { status: 'rendered', shotId: shot.id, rendererId: binding.rendererId };
}
