import { buildProjectBeatMap, getBeatPulseFromMap } from './beatMap';
import {
  clamp01,
  getBeatPulse,
  getSafeZoneInsets,
  getSceneAtTime,
  getTotalDuration,
} from './layout';
import { STYLE_THEMES } from './presets';
import {
  compileSceneScript,
  createProtectedDrawContext,
  createVibeHelpers,
  hexToRgba,
} from './sandbox';
import {
  renderBackdropImageLayer,
  renderSvgArtworkLayer,
  type StageRect,
} from './svgLayer';
import { renderCosmic3DWorld } from './worlds/threeCosmicWorld';
import { renderPhysicalMatterWorld } from './worlds/physicalMatterWorld';
import { renderEditorialHumanistWorld } from './worlds/editorialHumanistWorld';
import {
  hasComposableSceneGraph,
  renderSceneGraphFrame,
  renderStudioAtmosphereBackdrop,
} from './worlds/sceneGraphEngine';
import {
  VISUAL_WORLD_META,
  normalizeVisualWorldAndMotif,
  sampleContinuousWorldState,
  shouldUseCosmic3DBackdrop,
  staggeredReveal,
  type ContinuousWorldState,
} from './worlds/worldState';
import type {
  AspectRatio,
  BeatMapData,
  CreativeDirection,
  MockStyleOption,
  SceneLayoutMode,
  VibeProject,
  VibeScene,
} from '../types/vibe';

export interface RenderOptions {
  showSafeZones?: boolean;
  hideCaption?: boolean;
}

export interface LayoutZones {
  effectiveLayout: SceneLayoutMode;
  artRect: StageRect;
  textRect: StageRect;
}

/**
 * Pure deterministic zero-overlap layout partitioner:
 * Guarantees mathematically disjoint `artRect` (SVG + drawCode) and `textRect` (headline + subline)
 * across every aspect ratio and V3 layout mode so copy and artwork NEVER collide.
 */
export function computeLayoutZones(
  aspectRatio: AspectRatio,
  layoutMode: SceneLayoutMode | undefined,
  w: number,
  h: number
): LayoutZones {
  const safe = getSafeZoneInsets(aspectRatio);
  const safeX = w * safe.left;
  const safeY = h * safe.top;
  const safeW = w * (1 - safe.left - safe.right);
  const safeH = h * (1 - safe.top - safe.bottom);
  const isPortrait = aspectRatio === '9:16' || aspectRatio === '3:4' || h > w * 1.05;

  const requested: SceneLayoutMode = layoutMode ?? 'cinema-bottom';

  if (requested === 'interlude') {
    return {
      effectiveLayout: 'interlude',
      artRect: { x: 0, y: 0, w: 0, h: 0 },
      textRect: {
        x: safeX + safeW * 0.08,
        y: safeY + safeH * 0.25,
        w: safeW * 0.84,
        h: safeH * 0.50,
      },
    };
  }

  // `split-left` uses side-by-side non-overlapping columns on landscape/square,
  // and cleanly falls back to `cinema-bottom` on portrait canvases so neither column gets crushed.
  if (requested === 'split-left' && !isPortrait) {
    return {
      effectiveLayout: 'split-left',
      textRect: {
        x: safeX + safeW * 0.02,
        y: safeY + safeH * 0.14,
        w: safeW * 0.39,
        h: safeH * 0.72,
      },
      artRect: {
        x: safeX + safeW * 0.45,
        y: safeY + safeH * 0.06,
        w: safeW * 0.53,
        h: safeH * 0.84,
      },
    };
  }

  const effectiveLayout: SceneLayoutMode =
    requested === 'hero-stamp' ? 'hero-stamp' : 'cinema-bottom';

  // Guaranteed vertical breathing gap between artRect bottom (61% of safe/canvas) and textRect top (68%)
  const artTop = Math.max(safeY * 0.65, h * 0.06);
  const artBottom = h * (isPortrait ? 0.60 : 0.61);
  const textTop = h * (isPortrait ? 0.67 : 0.68);
  const textBottom = Math.min(h * 0.94, safeY + safeH);

  return {
    effectiveLayout,
    artRect: {
      x: isPortrait ? w * 0.06 : w * 0.08,
      y: artTop,
      w: isPortrait ? w * 0.88 : w * 0.84,
      h: Math.max(40, artBottom - artTop),
    },
    textRect: {
      x: safeX + safeW * 0.04,
      y: textTop,
      w: safeW * 0.92,
      h: Math.max(40, textBottom - textTop),
    },
  };
}

const beatMapCache = new WeakMap<
  VibeScene[],
  { bpm: number; customRef: number[] | undefined; map: BeatMapData }
>();

function getCachedBeatMap(project: VibeProject): BeatMapData {
  const existing = beatMapCache.get(project.scenes);
  if (
    existing &&
    existing.bpm === project.bpm &&
    existing.customRef === project.customBeatTimesSec
  ) {
    return existing.map;
  }
  const map = buildProjectBeatMap(project);
  beatMapCache.set(project.scenes, {
    bpm: project.bpm,
    customRef: project.customBeatTimesSec,
    map,
  });
  return map;
}

/**
 * Topic-neutral dark cinema studio stage (Apple Keynote / Vox / Kurzgesagt documentary look):
 * Deep studio radial spotlight, delicate architectural blueprint grid, gentle atmospheric haze,
 * and subtle floating dust motes — ZERO unrelated stars, galaxies, or relativity lightcones!
 */
function renderNeutralDarkCinemaStage(
  ctx: CanvasRenderingContext2D,
  state: ContinuousWorldState,
  scene: VibeScene,
  w: number,
  h: number
): void {
  renderStudioAtmosphereBackdrop(ctx, state, scene, w, h);
  const unit = Math.min(w, h);

  ctx.save();

  // 1. Subtle architectural cinema backdrop grid (ultra-low opacity, adds tactile precision)
  const gridStep = Math.max(36, Math.round(unit * 0.08));
  ctx.strokeStyle = hexToRgba(state.secondaryHex, 0.045);
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = (w % gridStep) * 0.5; x < w; x += gridStep) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
  }
  for (let y = (h % gridStep) * 0.5; y < h * 0.78; y += gridStep) {
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
  }
  ctx.stroke();

  // 2. Soft cinema top-down volumetric spotlight cone behind the upper art stage
  ctx.globalCompositeOperation = 'lighter';
  const spotlight = ctx.createRadialGradient(
    w * 0.5,
    h * 0.22,
    unit * 0.03,
    w * 0.5,
    h * 0.4,
    unit * 0.76
  );
  spotlight.addColorStop(0, hexToRgba(state.secondaryHex, 0.11 + state.beatPulse * 0.03));
  spotlight.addColorStop(0.45, hexToRgba(state.accentHex, 0.05));
  spotlight.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = spotlight;
  ctx.fillRect(0, 0, w, h);

  // 3. Minimal fine studio dust motes (delicate periphery only)
  for (let i = 0; i < 12; i++) {
    const seed = (state.sceneIndex + 3) * 43 + i * 29;
    const rawX = ((seed * 67) % 100) / 100;
    const mx = rawX * w;
    const my =
      ((((seed * 37) % 85) / 100) * h - state.globalTime * (4 + (i % 4) * 2.5) + h * 10) % h;
    const mr = Math.max(1.1, unit * (0.002 + (i % 3) * 0.001));
    const twinkle = 0.13 + 0.11 * Math.sin(state.globalTime * 1.4 + i * 1.7);
    ctx.fillStyle = hexToRgba(i % 2 === 0 ? state.accentHex : state.secondaryHex, twinkle);
    ctx.beginPath();
    ctx.arc(mx, my, mr, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

/**
 * V3 Mood Shift atmospheric lighting wash (pure subtle edge/zenith color grading,
 * NEVER washes out or occludes the SVG art subject).
 */
function renderMoodShiftAtmosphere(
  ctx: CanvasRenderingContext2D,
  state: ContinuousWorldState,
  w: number,
  h: number
): void {
  if (!state.moodShift || state.moodShift === 'neutral') return;
  const unit = Math.min(w, h);
  ctx.save();

  if (state.moodShift === 'crimson-pressure') {
    const grad = ctx.createRadialGradient(w * 0.5, h * 0.45, unit * 0.25, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, state.isLight ? 'rgba(185, 28, 28, 0.11)' : 'rgba(220, 38, 38, 0.16)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  } else if (state.moodShift === 'cold-tension') {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, state.isLight ? 'rgba(30, 58, 138, 0.08)' : 'rgba(56, 189, 248, 0.10)');
    grad.addColorStop(0.55, 'rgba(0,0,0,0)');
    grad.addColorStop(1, 'rgba(15, 23, 42, 0.14)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  } else if (state.moodShift === 'warm-sunrise') {
    const grad = ctx.createRadialGradient(w * 0.5, h * 0.15, unit * 0.05, w * 0.5, h * 0.28, Math.max(w, h) * 0.7);
    grad.addColorStop(0, state.isLight ? 'rgba(245, 158, 11, 0.12)' : 'rgba(245, 196, 81, 0.14)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  } else if (state.moodShift === 'starlight-release') {
    const grad = ctx.createRadialGradient(w * 0.5, h * 0.25, unit * 0.04, w * 0.5, h * 0.4, Math.max(w, h) * 0.68);
    grad.addColorStop(0, state.isLight ? 'rgba(14, 165, 233, 0.09)' : 'rgba(125, 211, 252, 0.13)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  } else if (state.moodShift === 'whiteout-dawn') {
    const pulse = clamp01(1 - state.localTime / 0.55) * 0.22;
    if (pulse > 0.01) {
      ctx.fillStyle = `rgba(255, 251, 235, ${pulse.toFixed(3)})`;
      ctx.fillRect(0, 0, w, h);
    }
  }

  ctx.restore();
}

/**
 * V3 Editorial Hero Stamp Watermark: renders ultra-low-opacity big display typography
 * strictly BEHIND the upper SVG art stage so it frames the subject with zero clutter.
 */
function renderHeroStampBackdrop(
  ctx: CanvasRenderingContext2D,
  scene: VibeScene,
  state: ContinuousWorldState,
  artRect: StageRect
): void {
  const stampText = (scene.heroStampText || scene.metricCallout?.value || scene.highlightKeyword || '').trim();
  if (!stampText) return;

  ctx.save();
  ctx.beginPath();
  ctx.rect(artRect.x, artRect.y, artRect.w, artRect.h);
  ctx.clip();

  const fontSize = Math.round(Math.min(artRect.w * 0.34, artRect.h * 0.46));
  ctx.font = `800 ${fontSize}px "Plus Jakarta Sans", "PingFang SC", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = state.isLight
    ? 'rgba(28, 25, 23, 0.055)'
    : hexToRgba(state.accentHex, 0.065);
  ctx.fillText(stampText.slice(0, 8), artRect.x + artRect.w * 0.5, artRect.y + artRect.h * 0.48);
  ctx.restore();
}

/**
 * V3 Periphery-Only Impact Post-Process:
 * - `radial-burst`: crisp editorial speedlines strictly OUTSIDE `innerR >= 0.38 * unit`
 *   so central SVG subjects and callout numbers are NEVER obscured.
 * - `flash-cut`: brief 130ms entrance flash at beat start.
 */
function renderImpactPostProcess(
  ctx: CanvasRenderingContext2D,
  state: ContinuousWorldState,
  w: number,
  h: number
): void {
  if (!state.impactEffect || state.impactEffect === 'none') return;
  const unit = Math.min(w, h);

  if (state.impactEffect === 'flash-cut') {
    const flash = clamp01(1 - state.localTime / 0.14);
    if (flash > 0.01) {
      ctx.save();
      ctx.fillStyle = state.isLight
        ? `rgba(255, 255, 255, ${(flash * 0.42).toFixed(3)})`
        : `rgba(248, 250, 252, ${(flash * 0.28).toFixed(3)})`;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }
    return;
  }

  if (state.impactEffect === 'radial-burst') {
    const burstFade = clamp01(1 - state.localTime / 0.65);
    const alpha = (0.12 + state.beatPulse * 0.14) * (0.45 + burstFade * 0.55);
    const cx = w * 0.5;
    const cy = h * 0.36;
    const innerR = unit * 0.40;
    const outerR = Math.max(w, h) * 0.74;

    ctx.save();
    ctx.strokeStyle = hexToRgba(state.accentHex, state.isLight ? alpha * 0.65 : alpha);
    ctx.lineWidth = Math.max(1, unit * 0.0022);
    const rayCount = 24;
    for (let i = 0; i < rayCount; i++) {
      const ang = (i / rayCount) * Math.PI * 2 + state.sceneIndex * 0.17;
      const r0 = innerR + ((i % 3) * unit * 0.04);
      const r1 = outerR;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0);
      ctx.lineTo(cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1);
      ctx.stroke();
    }
    ctx.restore();
  }
}

/**
 * V3 Blackout Poetic Interlude Card:
 * Pure obsidian breath frame with delicate hairline accent and centered serif whisper.
 * Zero SVG / Zero drawCode = maximum emotional pause & zero visual clutter.
 */
function renderInterludeBlackout(
  ctx: CanvasRenderingContext2D,
  scene: VibeScene,
  state: ContinuousWorldState,
  zones: LayoutZones,
  w: number,
  h: number,
  hideCaption?: boolean
): void {
  ctx.save();
  const bg = ctx.createRadialGradient(w * 0.5, h * 0.48, 20, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
  bg.addColorStop(0, '#0D111A');
  bg.addColorStop(1, '#04060B');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  const unit = Math.min(w, h);
  const exitFade = state.sceneProgress > 0.86 ? clamp01((1 - state.sceneProgress) / 0.14) : 1;
  const reveal = staggeredReveal(state.localTime, 0.06, 0.42) * exitFade;

  // Delicate center breathing hairline above the poetic line
  ctx.globalAlpha = reveal * 0.55;
  ctx.strokeStyle = hexToRgba(state.accentHex, 0.85);
  ctx.lineWidth = 1.5;
  const lineHalf = unit * 0.045 * reveal;
  ctx.beginPath();
  ctx.moveTo(w * 0.5 - lineHalf, zones.textRect.y + zones.textRect.h * 0.32);
  ctx.lineTo(w * 0.5 + lineHalf, zones.textRect.y + zones.textRect.h * 0.32);
  ctx.stroke();
  ctx.restore();

  if (!hideCaption) {
    renderCinemaTypography(ctx, scene, state, zones, w, h);
  }
}

/**
 * Renders the unified high-craft cinema world foundation behind foreground bespoke art.
 */
function renderCinemaWorldFoundation(
  ctx: CanvasRenderingContext2D,
  project: VibeProject,
  state: ContinuousWorldState,
  scene: VibeScene,
  w: number,
  h: number,
  hasForegroundArt: boolean
): void {
  // 0. Per-scene user-uploaded 2.5D Ken Burns art backdrop takes priority when present & decoded
  if (scene.backdropImageUrl && scene.backdropImageUrl.trim().length > 0) {
    const drewBackdrop = renderBackdropImageLayer(ctx, scene.backdropImageUrl, state, w, h);
    if (drewBackdrop) return;
  }

  const unit = Math.min(w, h);

  // 1. Dark Cinema World: Three.js 3D Cosmos ONLY for space/cosmic/relativity topics;
  //    Topic-Neutral Dark Cinema Stage for real-world/industrial/trade/history topics!
  if (state.visualWorld === 'cosmic-3d' && !state.isLight) {
    if (!shouldUseCosmic3DBackdrop(project, scene)) {
      renderNeutralDarkCinemaStage(ctx, state, scene, w, h);
      return;
    }

    renderCosmic3DWorld(ctx, state, w, h);
    if (hasForegroundArt) {
      ctx.save();
      const stageVeil = ctx.createRadialGradient(
        w * 0.5,
        h * 0.36,
        unit * 0.05,
        w * 0.5,
        h * 0.39,
        Math.max(w, h) * 0.58
      );
      stageVeil.addColorStop(0, 'rgba(4, 7, 16, 0.72)');
      stageVeil.addColorStop(0.52, 'rgba(4, 7, 16, 0.54)');
      stageVeil.addColorStop(0.85, 'rgba(4, 7, 16, 0.28)');
      stageVeil.addColorStop(1, 'rgba(3, 5, 12, 0.14)');
      ctx.fillStyle = stageVeil;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }
    return;
  }

  // 2. Physical Optical Studio / Editorial Archival Paper Foundation
  if (state.visualWorld === 'physical-matter' && !state.isLight) {
    renderNeutralDarkCinemaStage(ctx, state, scene, w, h);
    return;
  }

  renderStudioAtmosphereBackdrop(ctx, state, scene, w, h);
}

/**
 * Unified Zero-Overlap Layered Cinema Frame Renderer:
 * - Partitioned strictly into disjoint `zones.artRect` (SVG + drawCode) and `zones.textRect` (Typography).
 * - Layer 0: Cinema World Foundation + Mood Shift Atmosphere (+ optional Hero Stamp watermark).
 * - Layer 1: Open-World Rich Layered SVG Artwork hard-clipped inside `zones.artRect`.
 * - Layer 2: Bespoke Kinetic Canvas 2D Code Overlay hard-clipped inside `zones.artRect` AND wrapped
 *            in Layer 2 Runtime Anti-Occlusion Guard Proxy (`createProtectedDrawContext`).
 * - Layer 3: Periphery-Only Impact Post-Process + Clean Conversational Cinema Typography inside `zones.textRect`.
 */
export function renderProjectFrame(
  ctx: CanvasRenderingContext2D,
  project: VibeProject,
  timeSec: number,
  width: number,
  height: number,
  options: RenderOptions = {}
): void {
  const totalDur = Math.max(1, getTotalDuration(project.scenes));
  const match = getSceneAtTime(project.scenes, timeSec);
  const beatMap = getCachedBeatMap(project);
  const beatPulse = getBeatPulseFromMap(beatMap, timeSec, project.bpm);
  const state = sampleContinuousWorldState(project, timeSec, beatPulse);
  const scene = match?.scene;

  const zones = computeLayoutZones(project.aspectRatio, state.layoutMode, width, height);

  ctx.save();

  // V3 Blackout Poetic Breath Card — clean standalone typography without overlapping artwork
  if (scene && zones.effectiveLayout === 'interlude') {
    renderInterludeBlackout(ctx, scene, state, zones, width, height, options.hideCaption);
  } else {
    const compiledCustom =
      scene?.drawCode && scene.drawCode.trim().length > 0
        ? compileSceneScript(scene.drawCode)
        : { fn: null, error: null };
    const hasSvgArt = Boolean(scene?.svgCode && scene.svgCode.trim().length > 0);
    const hasBackdrop = Boolean(scene?.backdropImageUrl && scene.backdropImageUrl.trim().length > 0);
    const hasBespokeForeground = Boolean(compiledCustom.fn || hasSvgArt);

    if (scene && (hasBespokeForeground || hasBackdrop)) {
      // Layer 0: High-Craft Cinema World Foundation + Mood Shift Atmosphere
      renderCinemaWorldFoundation(ctx, project, state, scene, width, height, hasBespokeForeground);
      renderMoodShiftAtmosphere(ctx, state, width, height);

      if (zones.effectiveLayout === 'hero-stamp' && !hasSvgArt) {
        renderHeroStampBackdrop(ctx, scene, state, zones.artRect);
      }

      // Layer 1: Open-World Rich Layered SVG Artwork strictly inside `zones.artRect`
      let renderedSvg = false;
      if (hasSvgArt && scene.svgCode) {
        renderedSvg = renderSvgArtworkLayer(
          ctx,
          scene.svgCode,
          state,
          width,
          height,
          zones.artRect
        );
      }

      // If SVG is still decoding or failed XML decode, keep rich scene-graph fallback visible so center is NEVER blank
      if (!renderedSvg && !hasBackdrop && hasComposableSceneGraph(scene)) {
        renderSceneGraphFrame(ctx, state, scene, width, height);
      }

      // Layer 2: Bespoke Kinetic Canvas 2D Code Overlay (hard-clipped + anti-occlusion proxy!)
      if (compiledCustom.fn) {
        renderBespokeSceneCode(
          ctx,
          project,
          scene,
          compiledCustom.fn,
          state,
          width,
          height,
          zones.artRect,
          renderedSvg
        );
      }
    } else if (scene && hasComposableSceneGraph(scene)) {
      renderSceneGraphFrame(ctx, state, scene, width, height);
      renderMoodShiftAtmosphere(ctx, state, width, height);
    } else if (state.visualWorld === 'cosmic-3d' && !state.isLight) {
      if (!scene || shouldUseCosmic3DBackdrop(project, scene)) {
        renderCosmic3DWorld(ctx, state, width, height);
      } else {
        renderNeutralDarkCinemaStage(ctx, state, scene, width, height);
      }
      renderMoodShiftAtmosphere(ctx, state, width, height);
    } else if (state.visualWorld === 'physical-matter' && !state.isLight) {
      renderPhysicalMatterWorld(ctx, state, width, height);
      renderMoodShiftAtmosphere(ctx, state, width, height);
    } else {
      renderEditorialHumanistWorld(ctx, state, width, height);
      renderMoodShiftAtmosphere(ctx, state, width, height);
    }

    // Periphery-only radial burst / brief flash-cut
    renderImpactPostProcess(ctx, state, width, height);

    // Layer 3: Zero-Overlap Cinema Typography strictly inside `zones.textRect`
    if (scene && !options.hideCaption) {
      renderCinemaTypography(ctx, scene, state, zones, width, height);
    }
  }

  // Layer 4: ULTRA-SUBTLE PROGRESS HAIRLINE (2px)
  const globalProg = clamp01(timeSec / totalDur);
  const barH = Math.max(2, Math.round(height * 0.0026));
  ctx.fillStyle =
    zones.effectiveLayout === 'interlude' || !state.isLight
      ? 'rgba(255, 255, 255, 0.08)'
      : 'rgba(28, 25, 23, 0.08)';
  ctx.fillRect(0, height - barH, width, barH);
  ctx.fillStyle = hexToRgba(state.accentHex, 0.85);
  ctx.fillRect(0, height - barH, width * globalProg, barH);

  if (options.showSafeZones) {
    drawSafeZoneOverlay(ctx, project.aspectRatio, width, height);
  }

  ctx.restore();
}

export function renderDirectionStill(
  ctx: CanvasRenderingContext2D,
  direction: CreativeDirection,
  aspectRatio: AspectRatio,
  width: number,
  height: number,
  options: {
    stageFraction: number;
    beatIndex?: number;
    timeSec?: number;
    hideCaption?: boolean;
    captionOverride?: { headline: string; subline?: string };
  }
): void {
  const { visualWorld, visualMotif } = normalizeVisualWorldAndMotif(
    direction.visualWorld,
    direction.visualMotif,
    `${direction.name} ${direction.visualMetaphor} ${direction.coreThesis}`,
    direction.themeId
  );
  const worldMeta = VISUAL_WORLD_META[visualWorld];
  const stage = clamp01(options.stageFraction);
  const cameraScale =
    stage < 0.3 ? 'micro' : stage < 0.65 ? 'meso' : stage < 0.85 ? 'macro' : 'reveal';
  const tension = stage < 0.35 ? 0.45 : stage < 0.78 ? 0.88 : 0.36;

  const beatIdx = options.beatIndex ?? (stage < 0.33 ? 0 : stage < 0.75 ? 1 : 2);
  const baseBeat = direction.sampleBeats?.[beatIdx] ?? direction.sampleScene;

  const sampleScene: VibeScene = {
    ...baseBeat,
    svgCode: baseBeat.svgCode || direction.previewSvg || undefined,
    headline: options.captionOverride?.headline ?? baseBeat.headline,
    subline: options.captionOverride?.subline ?? baseBeat.subline,
    visualStage: baseBeat.visualStage ?? stage,
    cameraScale: baseBeat.cameraScale ?? cameraScale,
    tension: baseBeat.tension ?? tension,
    durationSec: baseBeat.durationSec || 3.2,
    drawCode: '',
  };

  const stillProject: VibeProject = {
    id: `still-${direction.id}-${beatIdx}`,
    title: direction.name,
    topic: direction.coreThesis,
    aspectRatio,
    themeId: worldMeta.isLight ? 'editorial-paper' : direction.themeId,
    visualWorld,
    visualMotif,
    audioStyleId: direction.recommendedAudioStyleId,
    bpm: direction.recommendedBpm,
    factsSummary: [],
    scenes: [sampleScene],
    updatedAt: 0,
  };

  const tSec = options.timeSec ?? Math.min(sampleScene.durationSec * 0.58, 1.8);
  renderProjectFrame(ctx, stillProject, tSec, width, height, {
    hideCaption: options.hideCaption,
  });
}

export function renderMockPreview(
  ctx: CanvasRenderingContext2D,
  mock: MockStyleOption,
  aspectRatio: AspectRatio,
  width: number,
  height: number,
  timeSec = 1.6
): void {
  const { visualWorld, visualMotif } = normalizeVisualWorldAndMotif(
    undefined,
    undefined,
    `${mock.name} ${mock.visualDirection}`,
    mock.themeId
  );
  const previewProject: VibeProject = {
    id: mock.id,
    title: mock.name,
    topic: mock.visualDirection,
    aspectRatio,
    themeId: mock.themeId,
    visualWorld,
    visualMotif,
    bpm: mock.recommendedBpm,
    factsSummary: [],
    scenes: [mock.sampleScene],
    updatedAt: 0,
  };
  renderProjectFrame(ctx, previewProject, timeSec, width, height);
}

function renderBespokeSceneCode(
  ctx: CanvasRenderingContext2D,
  project: VibeProject,
  scene: VibeScene,
  compiledFn: NonNullable<ReturnType<typeof compileSceneScript>['fn']>,
  state: ContinuousWorldState,
  w: number,
  h: number,
  artRect: StageRect,
  hasSvgArt: boolean
): void {
  if (artRect.w <= 4 || artRect.h <= 4) return;

  const theme = STYLE_THEMES[project.themeId] ?? STYLE_THEMES['obsidian-gold'];
  const effectiveTheme = { ...theme, isLight: state.isLight };
  const isPortrait = project.aspectRatio === '9:16' || project.aspectRatio === '3:4';

  const stageCx = artRect.x + artRect.w * 0.5;
  const stageCy = artRect.y + artRect.h * 0.5;
  const stageU = Math.min(artRect.w, artRect.h) * 0.92;

  ctx.save();
  // Hard-clip bespoke drawCode strictly to `artRect` so it can NEVER bleed into subtitles or split-left copy!
  ctx.beginPath();
  ctx.rect(artRect.x, artRect.y, artRect.w, artRect.h);
  ctx.clip();
  ctx.globalAlpha = state.sceneAlpha;

  const protectedCtx = createProtectedDrawContext(ctx, {
    width: w,
    height: h,
    hasSvgArt,
  });

  const helpers = createVibeHelpers(protectedCtx, {
    w,
    h,
    cx: stageCx,
    cy: stageCy,
    u: stageU,
    t: state.localTime,
    p: state.sceneProgress,
    beat: state.beatPulse * (scene.beatIntensity ?? 0.8),
    isPortrait,
    theme: effectiveTheme,
    accent: state.accentHex,
    stageRect: artRect,
    suppressOverlayLabels: hasSvgArt,
  });

  try {
    compiledFn(protectedCtx, helpers);
  } catch {
    if (!hasSvgArt && hasComposableSceneGraph(scene)) {
      renderSceneGraphFrame(ctx, state, scene, w, h);
    }
  }
  ctx.restore();
}

/**
 * Clean Conversational Relay Cinema Typography strictly anchored inside `zones.textRect`:
 * - `cinema-bottom` / `hero-stamp`: centered in lower safe zone with guaranteed gap below `artRect`.
 * - `split-left`: left-aligned vertically centered in left column (never touches right `artRect`).
 * - `interlude`: centered editorial serif whisper in the middle of blackout screen.
 */
function renderCinemaTypography(
  ctx: CanvasRenderingContext2D,
  scene: VibeScene,
  state: ContinuousWorldState,
  zones: LayoutZones,
  w: number,
  h: number
): void {
  const unit = Math.min(w, h);
  const isInterlude = zones.effectiveLayout === 'interlude';
  const isSplitLeft = zones.effectiveLayout === 'split-left';
  const isLight = isInterlude ? false : state.isLight;

  const textPrimary = isLight ? '#1C1917' : '#F8FAFC';
  const textSecondary = isLight ? '#57534E' : 'rgba(226, 232, 240, 0.78)';

  const exitFade = state.sceneProgress > 0.88 ? clamp01((1 - state.sceneProgress) / 0.12) : 1;
  const titleReveal = staggeredReveal(state.localTime, 0.04, 0.36) * exitFade;
  const subReveal = staggeredReveal(state.localTime, 0.14, 0.38) * exitFade;

  // Soft legibility scrim ONLY inside the typography zone on dark studios
  if (!isLight && !isInterlude) {
    ctx.save();
    if (isSplitLeft) {
      const leftScrim = ctx.createLinearGradient(0, 0, zones.textRect.x + zones.textRect.w * 1.15, 0);
      leftScrim.addColorStop(0, 'rgba(4, 6, 13, 0.72)');
      leftScrim.addColorStop(0.75, 'rgba(4, 6, 13, 0.35)');
      leftScrim.addColorStop(1, 'rgba(4, 6, 13, 0)');
      ctx.fillStyle = leftScrim;
      ctx.fillRect(0, 0, zones.textRect.x + zones.textRect.w * 1.15, h);
    } else {
      const scrimTop = Math.max(h * 0.62, zones.textRect.y - h * 0.05);
      const scrim = ctx.createLinearGradient(0, scrimTop, 0, h);
      scrim.addColorStop(0, 'rgba(4, 6, 13, 0)');
      scrim.addColorStop(0.45, 'rgba(4, 6, 13, 0.56)');
      scrim.addColorStop(1, 'rgba(4, 6, 13, 0.88)');
      ctx.fillStyle = scrim;
      ctx.fillRect(0, scrimTop, w, h - scrimTop);
    }
    ctx.restore();
  }

  const align: CanvasTextAlign = isSplitLeft ? 'left' : 'center';
  const textX = isSplitLeft
    ? zones.textRect.x
    : zones.textRect.x + zones.textRect.w * 0.5;
  const textMaxW = zones.textRect.w * (isSplitLeft ? 0.96 : 0.92);

  const headlineSize = Math.round(
    unit * (isInterlude ? 0.058 : isSplitLeft ? 0.050 : 0.051)
  );
  const subSize = Math.max(13, Math.round(unit * 0.025));

  const headlineFont =
    isLight || isInterlude
      ? `700 ${headlineSize}px "Noto Serif SC", "Songti SC", "Georgia", serif`
      : `700 ${headlineSize}px "Plus Jakarta Sans", "PingFang SC", sans-serif`;
  const subFont = `400 ${subSize}px "DM Sans", "PingFang SC", sans-serif`;

  ctx.font = headlineFont;
  const maxLines = isSplitLeft ? 3 : 2;
  const headlineLines = wrapText(ctx, scene.headline, textMaxW).slice(0, maxLines);
  const cleanSub = (scene.subline || '').trim();
  ctx.font = subFont;
  const subLines = cleanSub ? wrapText(ctx, cleanSub, textMaxW * 0.94).slice(0, isSplitLeft ? 2 : 1) : [];

  const totalBlockH =
    headlineLines.length * headlineSize * 1.26 +
    (subLines.length > 0 ? subSize * 0.52 + subLines.length * subSize * 1.38 : 0);

  let y: number;
  if (isInterlude || isSplitLeft) {
    y = zones.textRect.y + (zones.textRect.h - totalBlockH) * 0.5;
  } else {
    // Center vertically within lower `zones.textRect` so it never crowds artRect above or edge below
    y = zones.textRect.y + Math.max(0, (zones.textRect.h - totalBlockH) * 0.52);
  }

  // Main Conversational Relay Line
  ctx.save();
  ctx.globalAlpha = titleReveal;
  ctx.font = headlineFont;
  ctx.textBaseline = 'top';
  ctx.textAlign = align;
  if (!isLight) {
    ctx.shadowColor = 'rgba(0, 0, 0, 0.68)';
    ctx.shadowBlur = 18;
  }
  const titleOffsetY = (1 - titleReveal) * 10;
  for (const line of headlineLines) {
    drawHighlightedAlignedLine(
      ctx,
      line,
      scene.highlightKeyword,
      textX,
      y + titleOffsetY,
      align,
      textPrimary,
      state.accentHex
    );
    y += headlineSize * 1.26;
  }
  ctx.restore();

  // Optional crisp single-line whisper (only when explicitly authored)
  if (subLines.length > 0) {
    y += subSize * 0.44;
    ctx.save();
    ctx.globalAlpha = subReveal;
    ctx.font = subFont;
    ctx.textBaseline = 'top';
    ctx.textAlign = align;
    ctx.fillStyle = textSecondary;
    const subOffsetY = (1 - subReveal) * 8;
    for (const line of subLines) {
      ctx.fillText(line, textX, y + subOffsetY);
      y += subSize * 1.38;
    }
    ctx.restore();
  }
}

function drawHighlightedAlignedLine(
  ctx: CanvasRenderingContext2D,
  line: string,
  keyword: string | undefined,
  x: number,
  y: number,
  align: CanvasTextAlign,
  baseColor: string,
  accentColor: string
): void {
  if (!keyword || !line.includes(keyword)) {
    ctx.fillStyle = baseColor;
    ctx.fillText(line, x, y);
    return;
  }

  const totalW = ctx.measureText(line).width;
  let drawX = align === 'center' ? x - totalW / 2 : x;

  const idx = line.indexOf(keyword);
  const before = line.slice(0, idx);
  const after = line.slice(idx + keyword.length);

  ctx.save();
  ctx.textAlign = 'left';
  if (before) {
    ctx.fillStyle = baseColor;
    ctx.fillText(before, drawX, y);
    drawX += ctx.measureText(before).width;
  }
  ctx.fillStyle = accentColor;
  ctx.fillText(keyword, drawX, y);
  drawX += ctx.measureText(keyword).width;
  if (after) {
    ctx.fillStyle = baseColor;
    ctx.fillText(after, drawX, y);
  }
  ctx.restore();
}

function drawSafeZoneOverlay(
  ctx: CanvasRenderingContext2D,
  aspectRatio: AspectRatio,
  w: number,
  h: number
): void {
  const safe = getSafeZoneInsets(aspectRatio);
  const sx = w * safe.left;
  const sy = h * safe.top;
  const sw = w * (1 - safe.left - safe.right);
  const sh = h * (1 - safe.top - safe.bottom);

  ctx.save();
  ctx.strokeStyle = 'rgba(245, 196, 81, 0.72)';
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 6]);
  ctx.strokeRect(sx, sy, sw, sh);

  ctx.fillStyle = 'rgba(245, 196, 81, 0.9)';
  ctx.font = '600 13px "JetBrains Mono", monospace';
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillText(`SAFE ZONE · ${aspectRatio}`, sx + 8, sy + 8);
  ctx.restore();
}

const NO_LINE_START_CHARS = new Set([
  '？', '！', '。', '，', '、', '：', '；', '”', '）', '】', '》',
  '?', '!', '.', ',', ':', ';', ')',
]);

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const chars = Array.from(text || '');
  const lines: string[] = [];
  let current = '';
  for (const ch of chars) {
    if (ch === '\n') {
      lines.push(current);
      current = '';
      continue;
    }
    const test = current + ch;
    if (ctx.measureText(test).width > maxWidth && current.length > 1) {
      if (NO_LINE_START_CHARS.has(ch) && current.length > 1) {
        const carry = current.slice(-1);
        lines.push(current.slice(0, -1));
        current = carry + ch;
      } else {
        lines.push(current);
        current = ch;
      }
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);

  // Prevent awkward 1-2 character widows on 2-line cinema subtitles
  if (lines.length === 2 && Array.from(lines[1]).length <= 2) {
    const joined = lines[0] + lines[1];
    const joinedChars = Array.from(joined);
    const mid = Math.ceil(joinedChars.length / 2);
    const breakPunct = new Set(['，', '、', '：', '；', '—', ' ']);
    let splitAt = -1;
    for (let offset = 0; offset <= 3; offset++) {
      for (const candidate of [mid - offset, mid + offset]) {
        if (
          candidate >= 3 &&
          candidate <= joinedChars.length - 3 &&
          breakPunct.has(joinedChars[candidate - 1])
        ) {
          splitAt = candidate;
          break;
        }
      }
      if (splitAt !== -1) break;
    }
    if (splitAt === -1) {
      splitAt = mid;
    }
    const left = joinedChars.slice(0, splitAt).join('').trim();
    const right = joinedChars.slice(splitAt).join('').trim();
    if (
      left.length > 0 &&
      right.length > 0 &&
      ctx.measureText(left).width <= maxWidth &&
      ctx.measureText(right).width <= maxWidth
    ) {
      return [left, right];
    }
  }

  return lines;
}

export { getBeatPulse };
