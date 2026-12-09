import type { AspectRatio, VibeProject, VibeScene } from '../types/vibe';

export interface CanvasDimensions {
  width: number;
  height: number;
}

export interface SafeZone {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export const ASPECT_RATIO_DIMENSIONS_1080: Record<AspectRatio, CanvasDimensions> = {
  '16:9': { width: 1920, height: 1080 },
  '9:16': { width: 1080, height: 1920 },
  '3:4': { width: 1080, height: 1440 },
  '1:1': { width: 1080, height: 1080 },
};

export function getResolutionDimensions(
  aspectRatio: AspectRatio,
  resolution: '1080p' | '720p' = '1080p'
): CanvasDimensions {
  const base = ASPECT_RATIO_DIMENSIONS_1080[aspectRatio];
  if (resolution === '1080p') {
    return base;
  }
  const scale = 720 / 1080;
  return {
    width: Math.round((base.width * scale) / 2) * 2,
    height: Math.round((base.height * scale) / 2) * 2,
  };
}

/**
 * Computes safe zone insets in normalized [0..1] ratios for platform UI avoidance.
 * 9:16 accounts for Douyin/TikTok right-side action stack and bottom caption stack.
 */
export function getSafeZoneInsets(aspectRatio: AspectRatio): SafeZone {
  switch (aspectRatio) {
    case '9:16':
      return { top: 0.10, right: 0.13, bottom: 0.18, left: 0.08 };
    case '3:4':
      return { top: 0.08, right: 0.08, bottom: 0.13, left: 0.08 };
    case '1:1':
      return { top: 0.08, right: 0.08, bottom: 0.11, left: 0.08 };
    case '16:9':
    default:
      return { top: 0.08, right: 0.07, bottom: 0.12, left: 0.07 };
  }
}

export function getTotalDuration(scenes: VibeScene[]): number {
  return scenes.reduce((acc, s) => acc + Math.max(1, Number(s.durationSec) || 0), 0);
}

export interface ActiveSceneMatch {
  scene: VibeScene;
  index: number;
  localTime: number;
  progress: number; // 0..1 within the scene
  sceneStartTime: number;
}

export function getSceneAtTime(scenes: VibeScene[], timeSec: number): ActiveSceneMatch | null {
  if (!scenes.length) return null;
  const total = getTotalDuration(scenes);
  const clamped = Math.max(0, Math.min(timeSec, Math.max(0, total - 0.0001)));

  let cursor = 0;
  for (let i = 0; i < scenes.length; i++) {
    const scene = scenes[i];
    const dur = Math.max(1, scene.durationSec);
    if (clamped < cursor + dur || i === scenes.length - 1) {
      const localTime = Math.max(0, Math.min(dur, clamped - cursor));
      return {
        scene,
        index: i,
        localTime,
        progress: Math.max(0, Math.min(1, localTime / dur)),
        sceneStartTime: cursor,
      };
    }
    cursor += dur;
  }
  return null;
}

export function getSceneStartTime(scenes: VibeScene[], sceneId: string): number {
  let cursor = 0;
  for (const scene of scenes) {
    if (scene.id === sceneId) return cursor;
    cursor += Math.max(1, scene.durationSec);
  }
  return 0;
}

/**
 * Deterministic PRNG (Mulberry32) so particle positions never jitter across frames or re-renders.
 */
export function createSeededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

export function easeOutExpo(t: number): number {
  const x = clamp01(t);
  return x === 1 ? 1 : 1 - Math.pow(2, -10 * x);
}

export function easeInOutCubic(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

export function getBeatPulse(timeSec: number, bpm: number): number {
  const safeBpm = Math.max(40, Math.min(200, bpm || 110));
  const beatDuration = 60 / safeBpm;
  const phase = (timeSec % beatDuration) / beatDuration;
  // Sharp attack, exponential decay
  return Math.pow(1 - phase, 3);
}

export function formatTimecode(seconds: number): string {
  const safe = Math.max(0, seconds);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const centis = Math.floor((safe - Math.floor(safe)) * 100);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(centis).padStart(2, '0')}`;
}

export function updateSceneInProject(
  project: VibeProject,
  sceneId: string,
  updater: (scene: VibeScene) => VibeScene
): VibeProject {
  return {
    ...project,
    updatedAt: Date.now(),
    scenes: project.scenes.map((scene) => (scene.id === sceneId ? updater(scene) : scene)),
  };
}

export function cloneProject(project: VibeProject): VibeProject {
  return JSON.parse(JSON.stringify(project)) as VibeProject;
}
