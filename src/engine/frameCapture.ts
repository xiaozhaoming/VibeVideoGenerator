import { renderProjectFrame } from './renderer';
import { preloadProjectMedia } from './svgLayer';
import type { AspectRatio, VibeProject } from '../types/vibe';

export interface CapturedKeyframe {
  sceneIndex: number;
  sceneId: string;
  headline: string;
  visualBrief: string;
  imageBase64: string; // raw JPEG base64 without data: prefix
  mimeType: 'image/jpeg';
}

/**
 * Pure helper selecting up to `maxFrames` representative beat indices across a film:
 * always covers Opening Hook (0), Finale (total - 1), and evenly spaced middle/climax beats.
 */
export function pickRepresentativeSceneIndices(
  totalScenes: number,
  maxFrames = 6,
  focusSceneIndex?: number
): number[] {
  if (totalScenes <= 0) return [];
  if (
    typeof focusSceneIndex === 'number' &&
    Number.isInteger(focusSceneIndex) &&
    focusSceneIndex >= 0 &&
    focusSceneIndex < totalScenes
  ) {
    return [focusSceneIndex];
  }
  const limit = Math.max(1, Math.min(maxFrames, totalScenes));
  if (totalScenes <= limit) {
    return Array.from({ length: totalScenes }, (_, i) => i);
  }
  const picked = new Set<number>([0, totalScenes - 1]);
  const slots = limit - 2;
  for (let i = 1; i <= slots; i++) {
    const idx = Math.round((i / (slots + 1)) * (totalScenes - 1));
    picked.add(Math.max(0, Math.min(totalScenes - 1, idx)));
  }
  return Array.from(picked).sort((a, b) => a - b);
}

export function getCaptureDimensions(aspectRatio: AspectRatio): { width: number; height: number } {
  switch (aspectRatio) {
    case '16:9':
      return { width: 640, height: 360 };
    case '3:4':
      return { width: 480, height: 640 };
    case '1:1':
      return { width: 512, height: 512 };
    case '9:16':
    default:
      return { width: 432, height: 768 };
  }
}

export function stripDataUrlPrefix(dataUrl: string): string {
  const commaIdx = dataUrl.indexOf(',');
  return commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
}

/**
 * Renders ACTUAL keyframes of the running cinema engine (Three.js 3D + Physical Optics +
 * Rich Layered SVG + Kinetic drawCode + Typography) into JPEG frames for real multimodal
 * Vision-in-the-Loop Art Director inspection.
 */
export async function captureProjectKeyframes(
  project: VibeProject,
  options: { maxFrames?: number; focusSceneIndex?: number; quality?: number } = {}
): Promise<CapturedKeyframe[]> {
  if (typeof document === 'undefined' || !project.scenes.length) {
    return [];
  }

  await preloadProjectMedia(project);

  const indices = pickRepresentativeSceneIndices(
    project.scenes.length,
    options.maxFrames ?? 6,
    options.focusSceneIndex
  );
  const { width, height } = getCaptureDimensions(project.aspectRatio);
  const quality = options.quality ?? 0.78;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return [];

  // Compute cumulative scene start timestamps
  const startTimes: number[] = [];
  let acc = 0;
  for (const s of project.scenes) {
    startTimes.push(acc);
    acc += Math.max(0.5, s.durationSec || 2.5);
  }

  const captured: CapturedKeyframe[] = [];
  for (const idx of indices) {
    const scene = project.scenes[idx];
    if (!scene) continue;
    const tSample = startTimes[idx] + Math.max(0.3, (scene.durationSec || 2.5) * 0.6);
    ctx.clearRect(0, 0, width, height);
    renderProjectFrame(ctx, project, tSample, width, height, {
      showSafeZones: false,
      hideCaption: false,
    });
    const dataUrl = canvas.toDataURL('image/jpeg', quality);
    const imageBase64 = stripDataUrlPrefix(dataUrl);
    if (imageBase64.length > 200) {
      captured.push({
        sceneIndex: idx,
        sceneId: scene.id,
        headline: scene.headline,
        visualBrief: scene.visualBrief || scene.headline,
        imageBase64,
        mimeType: 'image/jpeg',
      });
    }
  }

  return captured;
}
