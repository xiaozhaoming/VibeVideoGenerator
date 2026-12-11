import { buildProjectBeatMap, getBeatPulseFromMap } from './beatMap';
import {
  clamp01,
  getBeatPulse,
  getSafeZoneInsets,
  getSceneAtTime,
  getTotalDuration,
} from './layout';
import { STYLE_THEMES } from './presets';
import { compileSceneScript, createSafeDrawCodeCtx, createVibeHelpers, hexToRgba } from './sandbox';
import {
  renderBackdropImageLayer,
  renderSvgArtworkLayer,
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
  VibeProject,
  VibeScene,
} from '../types/vibe';

export interface RenderOptions {
  showSafeZones?: boolean;
  hideCaption?: boolean;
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
  spotlight.addColorStop(0, hexToRgba(state.secondaryHex, 0.12 + state.beatPulse * 0.035));
  spotlight.addColorStop(0.45, hexToRgba(state.accentHex, 0.055));
  spotlight.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = spotlight;
  ctx.fillRect(0, 0, w, h);

  // 3. Minimal fine studio dust motes (delicate periphery only — never large competing bokeh circles)
  for (let i = 0; i < 14; i++) {
    const seed = (state.sceneIndex + 3) * 43 + i * 29;
    const rawX = ((seed * 67) % 100) / 100;
    const mx = rawX * w;
    const my = ((((seed * 37) % 85) / 100) * h - state.globalTime * (4 + (i % 4) * 2.5) + h * 10) % h;
    const mr = Math.max(1.1, unit * (0.002 + (i % 3) * 0.001));
    const twinkle = 0.14 + 0.12 * Math.sin(state.globalTime * 1.4 + i * 1.7);
    ctx.fillStyle = hexToRgba(i % 2 === 0 ? state.accentHex : state.secondaryHex, twinkle);
    ctx.beginPath();
    ctx.arc(mx, my, mr, 0, Math.PI * 2);
    ctx.fill();
  }

  // 4. Lower-third cinema subtitle contrast scrim
  ctx.globalCompositeOperation = 'source-over';
  const subScrim = ctx.createLinearGradient(0, h * 0.64, 0, h);
  subScrim.addColorStop(0, 'rgba(4, 7, 16, 0)');
  subScrim.addColorStop(0.5, 'rgba(4, 7, 16, 0.42)');
  subScrim.addColorStop(1, 'rgba(3, 5, 12, 0.76)');
  ctx.fillStyle = subScrim;
  ctx.fillRect(0, h * 0.64, w, h * 0.36);

  ctx.restore();
}

/**
 * Renders the unified high-craft cinema world foundation behind foreground bespoke art:
 * - Uses Three.js 3D Cosmos ONLY for genuinely cosmic/relativity/space/macro-life-curve topics!
 * - Uses Topic-Neutral Dark Cinema Stage for industrial/trade/engineering/history dark topics.
 * - Preserves Volumetric Optics (`physical-matter`) and Archival Paper (`editorial-humanist`).
 * - Supports user-uploaded per-scene 2.5D Ken Burns art backdrops (`scene.backdropImageUrl`).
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
        h * 0.39,
        unit * 0.05,
        w * 0.5,
        h * 0.42,
        Math.max(w, h) * 0.58
      );
      stageVeil.addColorStop(0, 'rgba(4, 7, 16, 0.72)');
      stageVeil.addColorStop(0.52, 'rgba(4, 7, 16, 0.54)');
      stageVeil.addColorStop(0.85, 'rgba(4, 7, 16, 0.28)');
      stageVeil.addColorStop(1, 'rgba(3, 5, 12, 0.14)');
      ctx.fillStyle = stageVeil;
      ctx.fillRect(0, 0, w, h);

      const subScrim = ctx.createLinearGradient(0, h * 0.64, 0, h);
      subScrim.addColorStop(0, 'rgba(4, 7, 16, 0)');
      subScrim.addColorStop(0.45, 'rgba(4, 7, 16, 0.48)');
      subScrim.addColorStop(1, 'rgba(3, 5, 12, 0.78)');
      ctx.fillStyle = subScrim;
      ctx.fillRect(0, h * 0.64, w, h * 0.36);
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
 * Scene-Level Emotional Color-Flip Atmosphere (`scene.moodShift`):
 * Breaks monotonous single-palette films by smoothly flipping the studio atmosphere
 * on climax/turn/outro beats (e.g. cold-tension / crimson-pressure -> warm-sunrise / starlight-release).
 */
function renderMoodShiftAtmosphere(
  ctx: CanvasRenderingContext2D,
  state: ContinuousWorldState,
  w: number,
  h: number
): void {
  const blend = clamp01(state.moodBlend);
  if (state.moodShift === 'neutral' || blend <= 0.01) return;
  const unit = Math.min(w, h);

  ctx.save();

  if (state.moodShift === 'warm-sunrise') {
    // 1. Warm amber-to-gold horizon dawn veil (works on both dark and light studios)
    const horizonY = h * 0.56;
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    if (state.isLight) {
      sky.addColorStop(0, `rgba(251, 191, 36, ${0.06 * blend})`);
      sky.addColorStop(0.55, `rgba(245, 158, 11, ${0.14 * blend})`);
      sky.addColorStop(1, `rgba(217, 119, 6, ${0.18 * blend})`);
    } else {
      sky.addColorStop(0, `rgba(45, 24, 18, ${0.42 * blend})`);
      sky.addColorStop(0.42, `rgba(146, 64, 14, ${0.52 * blend})`);
      sky.addColorStop(0.62, `rgba(245, 158, 11, ${0.44 * blend})`);
      sky.addColorStop(1, `rgba(18, 12, 10, ${0.58 * blend})`);
    }
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // 2. Soft horizon sun disc & Tyndall God Rays
    ctx.globalCompositeOperation = 'lighter';
    const sunRadius = unit * (0.14 + state.beatPulse * 0.015);
    const sunGlow = ctx.createRadialGradient(
      w * 0.5,
      horizonY,
      sunRadius * 0.12,
      w * 0.5,
      horizonY,
      unit * 0.68
    );
    sunGlow.addColorStop(0, `rgba(255, 248, 220, ${(state.isLight ? 0.35 : 0.62) * blend})`);
    sunGlow.addColorStop(0.28, `rgba(251, 191, 36, ${(state.isLight ? 0.2 : 0.36) * blend})`);
    sunGlow.addColorStop(0.65, `rgba(249, 115, 22, ${0.14 * blend})`);
    sunGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = sunGlow;
    ctx.fillRect(0, 0, w, h);

    // Subtle Tyndall rays fanning upward from horizon
    ctx.save();
    ctx.translate(w * 0.5, horizonY);
    const rayCount = 12;
    for (let i = 0; i < rayCount; i++) {
      const baseAngle = -Math.PI + ((i + 0.5) / rayCount) * Math.PI;
      const sway = Math.sin(state.globalTime * 0.45 + i * 1.1) * 0.025;
      const a = baseAngle + sway;
      const spread = 0.045 + (i % 3) * 0.012;
      const len = Math.max(w, h) * 0.9;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a - spread) * len, Math.sin(a - spread) * len);
      ctx.lineTo(Math.cos(a + spread) * len, Math.sin(a + spread) * len);
      ctx.closePath();
      ctx.fillStyle = `rgba(254, 215, 130, ${(state.isLight ? 0.05 : 0.085) * blend})`;
      ctx.fill();
    }
    ctx.restore();

    // Rising golden motes
    for (let i = 0; i < 18; i++) {
      const seed = i * 53 + 17;
      const mx = (((seed * 31) % 100) / 100) * w;
      const my =
        ((((seed * 47) % 100) / 100) * h - state.globalTime * (12 + (i % 4) * 5) + h * 10) %
        (h * 0.72);
      const mr = Math.max(1.2, unit * (0.0022 + (i % 3) * 0.001));
      ctx.fillStyle = `rgba(254, 240, 138, ${0.38 * blend})`;
      ctx.beginPath();
      ctx.arc(mx, my, mr, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (state.moodShift === 'crimson-pressure') {
    // Tense crimson vignette + subtle breathing confinement frames (control / squeeze pressure)
    const vig = ctx.createRadialGradient(
      w * 0.5,
      h * 0.42,
      unit * 0.18,
      w * 0.5,
      h * 0.46,
      Math.max(w, h) * 0.72
    );
    vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vig.addColorStop(0.68, `rgba(159, 18, 57, ${0.18 * blend})`);
    vig.addColorStop(1, `rgba(136, 19, 55, ${(0.38 + state.beatPulse * 0.12) * blend})`);
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);

    // Dual subtle breathing pressure frames around upper stage
    const squeeze = (0.012 + state.beatPulse * 0.008) * unit;
    for (let k = 0; k < 2; k++) {
      const inset = unit * (0.055 + k * 0.032) + squeeze * (k + 1) * 0.4;
      const boxW = Math.max(40, w - inset * 2);
      const boxH = Math.max(40, h * 0.62 - inset);
      ctx.strokeStyle = `rgba(244, 63, 94, ${(0.24 - k * 0.08) * blend})`;
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.roundRect(inset, inset * 0.7, boxW, boxH, 16);
      ctx.stroke();
    }
  } else if (state.moodShift === 'cold-tension') {
    // Cold midnight blue atmosphere + subtle horizon ice-line divider
    const cold = ctx.createLinearGradient(0, 0, 0, h);
    cold.addColorStop(0, `rgba(15, 23, 42, ${0.22 * blend})`);
    cold.addColorStop(0.46, `rgba(30, 58, 138, ${0.26 * blend})`);
    cold.addColorStop(1, `rgba(7, 15, 32, ${0.34 * blend})`);
    ctx.fillStyle = cold;
    ctx.fillRect(0, 0, w, h);

    const moonGlow = ctx.createRadialGradient(
      w * 0.76,
      h * 0.14,
      unit * 0.01,
      w * 0.76,
      h * 0.14,
      unit * 0.28
    );
    moonGlow.addColorStop(0, `rgba(186, 230, 253, ${0.22 * blend})`);
    moonGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = moonGlow;
    ctx.fillRect(0, 0, w, h * 0.5);
  } else if (state.moodShift === 'starlight-release') {
    // Deep serene starlight release canopy
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 36; i++) {
      const seed = (i + 7) * 71;
      const sx = (((seed * 37) % 94) + 3) * 0.01 * w;
      const sy = (((seed * 53) % 62) + 4) * 0.01 * h;
      const twinkle = 0.28 + 0.45 * (0.5 + 0.5 * Math.sin(state.globalTime * (1.8 + (i % 5) * 0.4) + i));
      const sr = Math.max(1.0, unit * (0.0018 + (i % 4) * 0.0008));
      const color =
        i % 3 === 0 ? '254, 240, 138' : i % 3 === 1 ? '186, 230, 253' : '244, 180, 224';
      ctx.fillStyle = `rgba(${color}, ${twinkle * blend})`;
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (state.moodShift === 'blackout-interlude') {
    // Pure cinema blackout void (inspired by The Second Day's silent serif chapter cards)
    ctx.fillStyle = `rgba(3, 4, 8, ${0.96 * blend})`;
    ctx.fillRect(0, 0, w, h);
    const softCenter = ctx.createRadialGradient(
      w * 0.5,
      h * 0.5,
      unit * 0.04,
      w * 0.5,
      h * 0.5,
      Math.max(w, h) * 0.55
    );
    softCenter.addColorStop(0, `rgba(255, 255, 255, ${0.035 * blend})`);
    softCenter.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = softCenter;
    ctx.fillRect(0, 0, w, h);
  } else if (state.moodShift === 'whiteout-dawn') {
    // Exponential whiteout flash decaying into a curved planetary dawn horizon
    const flash = Math.max(0, 1 - state.sceneProgress * 2.4) * blend;
    const dawnReveal = clamp01((state.sceneProgress - 0.14) / 0.65) * blend;

    // Deep twilight zenith into curved horizon glow
    const zenith = ctx.createLinearGradient(0, 0, 0, h);
    zenith.addColorStop(0, `rgba(4, 9, 24, ${0.72 * dawnReveal})`);
    zenith.addColorStop(0.54, `rgba(30, 64, 135, ${0.42 * dawnReveal})`);
    zenith.addColorStop(0.76, `rgba(251, 191, 36, ${0.32 * dawnReveal})`);
    zenith.addColorStop(1, `rgba(3, 6, 14, ${0.86 * dawnReveal})`);
    ctx.fillStyle = zenith;
    ctx.fillRect(0, 0, w, h);

    // Curved planetary limb rim-light
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const planetR = Math.max(w, h) * 1.45;
    const planetCy = h * 0.64 + planetR;
    const limbGlow = ctx.createRadialGradient(
      w * 0.5,
      h * 0.64,
      unit * 0.02,
      w * 0.5,
      h * 0.64,
      unit * 0.62
    );
    limbGlow.addColorStop(0, `rgba(255, 252, 235, ${0.75 * dawnReveal})`);
    limbGlow.addColorStop(0.26, `rgba(186, 230, 253, ${0.38 * dawnReveal})`);
    limbGlow.addColorStop(0.58, `rgba(251, 191, 36, ${0.18 * dawnReveal})`);
    limbGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = limbGlow;
    ctx.fillRect(0, 0, w, h);

    ctx.beginPath();
    ctx.arc(w * 0.5, planetCy, planetR, Math.PI * 1.32, Math.PI * 1.68);
    ctx.strokeStyle = `rgba(255, 250, 235, ${0.82 * dawnReveal})`;
    ctx.lineWidth = Math.max(2, unit * 0.0045);
    ctx.shadowColor = 'rgba(186, 230, 253, 0.9)';
    ctx.shadowBlur = 24;
    ctx.stroke();
    ctx.restore();

    // Initial singularity whiteout flash
    if (flash > 0.01) {
      ctx.fillStyle = `rgba(255, 253, 246, ${0.88 * flash})`;
      ctx.fillRect(0, 0, w, h);
    }
  }

  ctx.restore();
}

/**
 * Unified Layered Cinema Frame Renderer:
 * - Layer 0: High-Craft Cinema World Foundation (Three.js 3D Cosmos, Volumetric Optics,
 *            Archival Paper, or per-scene 2.5D Ken Burns Custom Art Backdrop) + Emotional Mood Flip.
 * - Layer 1: Open-World Rich Layered SVG Artwork (`scene.svgCode`) with 2.5D motion.
 * - Layer 2: Bespoke Kinetic Code Overlay (`scene.drawCode`) for live animation/data motion.
 * - Fallback: Full Composable Scene Graph or Procedural World when a beat has no bespoke art.
 * - Layer 3: Clean Conversational Relay Cinema Typography.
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

  ctx.save();

  const compiledCustom =
    scene?.drawCode && scene.drawCode.trim().length > 0
      ? compileSceneScript(scene.drawCode)
      : { fn: null, error: null };
  const hasSvgArt = Boolean(scene?.svgCode && scene.svgCode.trim().length > 0);
  const hasBackdrop = Boolean(scene?.backdropImageUrl && scene.backdropImageUrl.trim().length > 0);
  const hasBespokeForeground = Boolean(compiledCustom.fn || hasSvgArt);

  if (state.moodShift === 'blackout-interlude') {
    // Silent cinema blackout interlude card: pure dark void so centered serif typography breathes
    ctx.fillStyle = '#030408';
    ctx.fillRect(0, 0, width, height);
    renderMoodShiftAtmosphere(ctx, state, width, height);
  } else if (scene && (hasBespokeForeground || hasBackdrop)) {
    // Layer 0: High-Craft Cinema World Foundation (or 2.5D Custom Art Backdrop) + Mood Shift
    renderCinemaWorldFoundation(ctx, project, state, scene, width, height, hasBespokeForeground);
    renderMoodShiftAtmosphere(ctx, state, width, height);

    // Optional Hero Stamp watermark behind foreground wireframe artwork (PROMETHEUS II style)
    if (state.layoutMode === 'hero-stamp' && scene.heroStampText) {
      renderHeroStampBackdrop(ctx, scene.heroStampText, state, width, height);
    }

    // Layer 1: Open-World Rich Layered SVG Artwork (strictly clipped above subtitle zone)
    let renderedSvg = false;
    if (hasSvgArt && scene.svgCode) {
      renderedSvg = renderSvgArtworkLayer(
        ctx,
        scene.svgCode,
        state,
        width,
        height,
        scene.visualEvent,
        state.layoutMode
      );
    }

    // Layer 2: Bespoke Kinetic Canvas 2D Code Overlay (live motion, beams, counters, rigs)
    if (compiledCustom.fn) {
      renderBespokeSceneCode(ctx, project, scene, compiledCustom.fn, state, width, height);
    } else if (!renderedSvg && !hasBackdrop && hasComposableSceneGraph(scene)) {
      // While SVG is still decoding on very first millisecond, gracefully show Scene Graph
      renderSceneGraphFrame(ctx, state, scene, width, height);
    }
  } else if (scene && hasComposableSceneGraph(scene)) {
    renderSceneGraphFrame(ctx, state, scene, width, height);
    renderMoodShiftAtmosphere(ctx, state, width, height);
    if (state.layoutMode === 'hero-stamp' && scene.heroStampText) {
      renderHeroStampBackdrop(ctx, scene.heroStampText, state, width, height);
    }
  } else if (state.visualWorld === 'cosmic-3d') {
    if (!scene || shouldUseCosmic3DBackdrop(project, scene)) {
      renderCosmic3DWorld(ctx, state, width, height);
    } else {
      renderNeutralDarkCinemaStage(ctx, state, scene, width, height);
    }
    renderMoodShiftAtmosphere(ctx, state, width, height);
  } else if (state.visualWorld === 'physical-matter') {
    renderPhysicalMatterWorld(ctx, state, width, height);
    renderMoodShiftAtmosphere(ctx, state, width, height);
  } else {
    renderEditorialHumanistWorld(ctx, state, width, height);
    renderMoodShiftAtmosphere(ctx, state, width, height);
  }

  // 3. BEAT-SYNCED IMPACT POST-PROCESS (below typography so flash/speed lines never obscure captions)
  if (scene && state.impactEffect !== 'none') {
    renderImpactPostProcess(ctx, state, width, height);
  }

  // 4. CLEAN CONVERSATIONAL RELAY CINEMA TYPOGRAPHY
  if (scene && !options.hideCaption) {
    renderCinemaTypography(
      ctx,
      scene,
      state,
      project.aspectRatio,
      width,
      height
    );
  }

  // 5. ULTRA-LOW-FOOTPRINT CINEMA TIMELINE TRACK + 2PX PROGRESS HAIRLINE
  renderCinemaTimelineTrack(ctx, scene, state, timeSec, totalDur, width, height);

  if (options.showSafeZones) {
    drawSafeZoneOverlay(ctx, project.aspectRatio, width, height);
  }

  ctx.restore();
}

/**
 * Deterministic Stills Proofing renderer for Step 2 Direction Plan cards.
 * Uses `direction.sampleBeats[beatIndex]` when available so each of the 3 stills
 * showcases a genuinely distinct visual event and conversational beat!
 */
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

function renderHeroStampBackdrop(
  ctx: CanvasRenderingContext2D,
  stampText: string,
  state: ContinuousWorldState,
  w: number,
  h: number
): void {
  const clean = stampText.trim();
  if (!clean) return;
  const unit = Math.min(w, h);
  const reveal = staggeredReveal(state.localTime, 0.04, 0.34);
  const stampSize = Math.round(unit * (clean.length <= 5 ? 0.28 : 0.19));

  ctx.save();
  ctx.globalAlpha = reveal * (state.isLight ? 0.085 : 0.075) * state.sceneAlpha;
  ctx.font = `800 ${stampSize}px "Plus Jakarta Sans", "PingFang SC", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = state.isLight ? '#1C1917' : state.accentHex;
  ctx.fillText(clean, w * 0.5, h * 0.36, w * 0.9);
  ctx.restore();
}

function renderImpactPostProcess(
  ctx: CanvasRenderingContext2D,
  state: ContinuousWorldState,
  w: number,
  h: number
): void {
  const t = state.localTime;
  if (t < 0 || t > 0.36) return;
  const unit = Math.min(w, h);
  const cx = w * 0.5;
  const cy = h * 0.44;

  ctx.save();
  if (state.impactEffect === 'flash-cut' && t < 0.14) {
    const flashAlpha = (1 - t / 0.14) * 0.45;
    ctx.fillStyle = state.isLight
      ? `rgba(255, 250, 240, ${flashAlpha})`
      : `rgba(255, 248, 225, ${flashAlpha})`;
    ctx.fillRect(0, 0, w, h);
  }

  const decay = Math.pow(1 - clamp01(t / 0.34), 1.7);
  if (decay > 0.01) {
    // 1. Radial speed lines around frame periphery
    ctx.globalCompositeOperation = state.isLight ? 'source-over' : 'lighter';
    const lineCount = 26;
    const innerR = unit * (0.28 + t * 0.55);
    const outerR = Math.max(w, h) * 0.85;
    ctx.lineWidth = Math.max(1.2, unit * 0.0028);
    for (let i = 0; i < lineCount; i++) {
      const angle = (i / lineCount) * Math.PI * 2 + (state.sceneIndex % 5) * 0.21;
      const lenFactor = 0.72 + ((i * 37) % 28) * 0.01;
      const r0 = innerR * lenFactor;
      ctx.strokeStyle = hexToRgba(state.accentHex, (0.28 + (i % 3) * 0.08) * decay);
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(angle) * r0, cy + Math.sin(angle) * r0);
      ctx.lineTo(cx + Math.cos(angle) * outerR, cy + Math.sin(angle) * outerR);
      ctx.stroke();
    }

    // 2. Subtle RGB chromatic aberration shockwave rings
    const ringR = unit * (0.12 + t * 1.45);
    const offset = unit * 0.009 * decay;
    ctx.lineWidth = Math.max(1.5, unit * 0.004 * decay);
    const rgbOffsets: Array<[number, number, string]> = [
      [-offset, 0, `rgba(244, 63, 94, ${0.42 * decay})`],
      [offset, 0, `rgba(56, 189, 248, ${0.42 * decay})`],
      [0, 0, hexToRgba(state.accentHex, 0.5 * decay)],
    ];
    for (const [ox, oy, color] of rgbOffsets) {
      ctx.strokeStyle = color;
      ctx.beginPath();
      ctx.arc(cx + ox, cy + oy, ringR, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function renderCinemaTimelineTrack(
  ctx: CanvasRenderingContext2D,
  scene: VibeScene | undefined,
  state: ContinuousWorldState,
  timeSec: number,
  totalDur: number,
  w: number,
  h: number
): void {
  const globalProg = clamp01(timeSec / totalDur);
  const barH = Math.max(2, Math.round(h * 0.0026));
  const isInterludeCard = state.moodShift === 'blackout-interlude' || scene?.role === 'interlude';
  const label = (scene?.timelineLabel || '').trim();
  const metric = (scene?.timelineMetric || '').trim();

  if ((label || metric) && !isInterludeCard) {
    const trackY = h - Math.max(20, Math.round(h * 0.032));
    const padX = Math.max(20, Math.round(w * 0.04));
    const fontSize = Math.max(10, Math.round(Math.min(w, h) * 0.0155));
    const trackColor = state.isLight ? 'rgba(28, 25, 23, 0.22)' : 'rgba(255, 255, 255, 0.16)';
    const textColor = state.isLight ? 'rgba(28, 25, 23, 0.68)' : 'rgba(226, 232, 240, 0.72)';

    ctx.save();
    ctx.fillStyle = trackColor;
    ctx.fillRect(padX, trackY, w - padX * 2, 1);
    ctx.fillStyle = hexToRgba(state.accentHex, 0.85);
    ctx.fillRect(padX, trackY, (w - padX * 2) * globalProg, 1.5);

    ctx.font = `600 ${fontSize}px "JetBrains Mono", "SF Mono", monospace`;
    ctx.textBaseline = 'top';
    if (label) {
      ctx.textAlign = 'left';
      ctx.fillStyle = textColor;
      ctx.fillText(label, padX, trackY + 5);
    }
    if (metric) {
      ctx.textAlign = 'right';
      ctx.fillStyle = hexToRgba(state.accentHex, 0.9);
      ctx.fillText(metric, w - padX, trackY + 5);
    }
    ctx.restore();
  }

  // Ultra-subtle 2px bottom progress hairline
  ctx.fillStyle = state.isLight ? 'rgba(28, 25, 23, 0.08)' : 'rgba(255, 255, 255, 0.08)';
  ctx.fillRect(0, h - barH, w, barH);
  ctx.fillStyle = hexToRgba(state.accentHex, 0.85);
  ctx.fillRect(0, h - barH, w * globalProg, barH);
}

function renderBespokeSceneCode(
  ctx: CanvasRenderingContext2D,
  project: VibeProject,
  scene: VibeScene,
  compiledFn: NonNullable<ReturnType<typeof compileSceneScript>['fn']>,
  state: ContinuousWorldState,
  w: number,
  h: number
): void {
  const baseTheme = STYLE_THEMES[project.themeId] ?? STYLE_THEMES['obsidian-gold'];
  const theme = state.isLight
    ? STYLE_THEMES['editorial-paper']
    : baseTheme.isLight
      ? STYLE_THEMES['obsidian-gold']
      : baseTheme;
  const unit = Math.min(w, h);
  const isPortrait = project.aspectRatio === '9:16' || project.aspectRatio === '3:4';
  const isSplitLeft = state.layoutMode === 'split-left' && !isPortrait;
  const safeCtx = createSafeDrawCodeCtx(ctx, w, h);
  const helpers = createVibeHelpers(safeCtx, {
    w,
    h,
    cx: isSplitLeft ? w * 0.69 : w * 0.5,
    cy: isSplitLeft ? h * 0.45 : h * 0.38,
    u: isSplitLeft ? Math.min(w * 0.56, h * 0.78) : unit * 0.84,
    t: state.localTime,
    p: state.sceneProgress,
    beat: state.beatPulse * (scene.beatIntensity ?? 0.8),
    isPortrait,
    theme,
    accent: state.accentHex,
  });

  ctx.save();
  // Hard-clip drawCode strictly to the visual stage so it never invades the subtitle zone
  ctx.beginPath();
  if (isSplitLeft) {
    ctx.rect(w * 0.41, 0, w * 0.59, h * 0.88);
  } else {
    ctx.rect(0, 0, w, h * 0.64);
  }
  ctx.clip();
  ctx.globalAlpha = state.sceneAlpha;
  try {
    compiledFn(safeCtx, helpers);
  } catch {
    // Graceful fallback if custom code throws at an unexpected frame
    if (hasComposableSceneGraph(scene)) {
      renderSceneGraphFrame(ctx, state, scene, w, h);
    }
  }
  ctx.restore();
}

/**
 * Clean Conversational Relay Cinema Typography:
 * - Centered lower-third single-sentence storytelling (like top visual essays & Douyin/Bilibili hits).
 * - Zero top-left HUD counter clutter, zero stacked 4-layer academic footnote noise.
 * - Optional short `subline` only appears when explicitly written for a breather beat.
 */
function renderCinemaTypography(
  ctx: CanvasRenderingContext2D,
  scene: VibeScene,
  state: ContinuousWorldState,
  aspectRatio: AspectRatio,
  w: number,
  h: number
): void {
  const safe = getSafeZoneInsets(aspectRatio);
  const safeBox = {
    x: w * safe.left,
    y: h * safe.top,
    w: w * (1 - safe.left - safe.right),
    h: h * (1 - safe.top - safe.bottom),
  };
  const unit = Math.min(w, h);
  const isInterludeCard = state.moodShift === 'blackout-interlude' || scene.role === 'interlude';
  const isLight = state.isLight && !isInterludeCard;

  const textPrimary = isLight ? '#1C1917' : '#F8FAFC';
  const textSecondary = isLight ? '#57534E' : 'rgba(226, 232, 240, 0.76)';

  // Asymmetric Anti-PPT typography easing + Staggered Staging ("同一时刻只看一样东西"):
  // Let the upper SVG/canvas subject land and settle first (~0.22s), then bring in the caption.
  const exitRaw = state.sceneProgress > 0.87 ? clamp01((state.sceneProgress - 0.87) / 0.13) : 0;
  const exitWhip = exitRaw * exitRaw * exitRaw;
  const exitFade = 1 - exitWhip;
  const sceneDur = Math.max(0.8, scene.durationSec || 3.2);
  const titleDelay = isInterludeCard
    ? 0.14
    : sceneDur >= 2.2
      ? 0.22
      : Math.min(0.22, Math.max(0.1, sceneDur * 0.09));
  const subDelay = titleDelay + 0.18;
  const titleReveal = staggeredReveal(state.localTime, titleDelay, isInterludeCard ? 0.42 : 0.30) * exitFade;
  const subReveal = staggeredReveal(state.localTime, subDelay, 0.36) * exitFade;

  const isPortrait = h > w * 1.1;
  const isSplitLeft = state.layoutMode === 'split-left' && !isPortrait && !isInterludeCard;

  // Soft legibility scrim (bottom scrim for cinema-bottom; left-column scrim for split-left on dark studios)
  if (!isLight && !isInterludeCard) {
    ctx.save();
    if (isSplitLeft) {
      const scrim = ctx.createLinearGradient(0, 0, w * 0.48, 0);
      scrim.addColorStop(0, 'rgba(4, 6, 13, 0.78)');
      scrim.addColorStop(0.75, 'rgba(4, 6, 13, 0.36)');
      scrim.addColorStop(1, 'rgba(4, 6, 13, 0)');
      ctx.fillStyle = scrim;
      ctx.fillRect(0, 0, w * 0.48, h);
    } else {
      const scrim = ctx.createLinearGradient(0, h * 0.62, 0, h);
      scrim.addColorStop(0, 'rgba(4, 6, 13, 0)');
      scrim.addColorStop(0.52, 'rgba(4, 6, 13, 0.52)');
      scrim.addColorStop(1, 'rgba(4, 6, 13, 0.86)');
      ctx.fillStyle = scrim;
      ctx.fillRect(0, h * 0.60, w, h * 0.40);
    }
    ctx.restore();
  }

  const align: CanvasTextAlign = isSplitLeft ? 'left' : 'center';
  const textX = isSplitLeft ? safeBox.x : w * 0.5;
  const textMaxW = isSplitLeft
    ? Math.min(w * 0.36, safeBox.w * 0.42)
    : safeBox.w * (isInterludeCard ? 0.82 : 0.9);
  const subtitleCeilingY = h * (isPortrait ? 0.665 : 0.675);
  const bottomMargin = unit * 0.048;
  const maxSubtitleBlockH = Math.max(48, safeBox.y + safeBox.h - bottomMargin - subtitleCeilingY);

  let headlineSize = Math.round(
    unit *
      (isInterludeCard
        ? isPortrait
          ? 0.056
          : 0.054
        : isSplitLeft
          ? 0.044
          : isPortrait
            ? 0.048
            : 0.046)
  );
  let subSize = Math.max(13, Math.round(unit * (isInterludeCard ? 0.026 : 0.023)));
  const makeHeadlineFont = (sz: number) =>
    isLight || isInterludeCard
      ? `${isInterludeCard ? '500' : '700'} ${sz}px "Noto Serif SC", "Songti SC", "Georgia", serif`
      : `700 ${sz}px "Plus Jakarta Sans", "PingFang SC", sans-serif`;
  let headlineFont = makeHeadlineFont(headlineSize);
  let subFont = isInterludeCard
    ? `400 ${subSize}px "Noto Serif SC", "Songti SC", "Georgia", serif`
    : `400 ${subSize}px "DM Sans", "PingFang SC", sans-serif`;

  ctx.font = headlineFont;
  let headlineLines = wrapText(ctx, scene.headline, textMaxW).slice(
    0,
    isInterludeCard || isSplitLeft ? 3 : 2
  );
  const cleanSub = (scene.subline || '').trim();
  ctx.font = subFont;
  let subLines = cleanSub
    ? wrapText(ctx, cleanSub, textMaxW * (isSplitLeft ? 0.98 : 0.92)).slice(0, isSplitLeft ? 2 : 1)
    : [];

  let totalBlockH =
    headlineLines.length * headlineSize * 1.26 +
    (subLines.length > 0 ? subSize * 0.5 + subLines.length * subSize * 1.35 : 0);

  // Dynamically scale down slightly if 2-line headline + subline would push above subtitleCeilingY
  if (!isInterludeCard && !isSplitLeft && totalBlockH > maxSubtitleBlockH && headlineSize > 18) {
    const shrink = Math.max(0.76, maxSubtitleBlockH / totalBlockH);
    headlineSize = Math.max(18, Math.round(headlineSize * shrink));
    subSize = Math.max(12, Math.round(subSize * shrink));
    headlineFont = makeHeadlineFont(headlineSize);
    subFont = `400 ${subSize}px "DM Sans", "PingFang SC", sans-serif`;
    ctx.font = headlineFont;
    headlineLines = wrapText(ctx, scene.headline, textMaxW).slice(0, 2);
    ctx.font = subFont;
    subLines = cleanSub ? wrapText(ctx, cleanSub, textMaxW * 0.92).slice(0, 1) : [];
    totalBlockH =
      headlineLines.length * headlineSize * 1.22 +
      (subLines.length > 0 ? subSize * 0.45 + subLines.length * subSize * 1.35 : 0);
  }

  let y = isInterludeCard
    ? Math.max(safeBox.y + unit * 0.08, (h - totalBlockH) * 0.48)
    : isSplitLeft
      ? Math.max(safeBox.y + unit * 0.08, (h - totalBlockH) * 0.46)
      : Math.max(subtitleCeilingY, safeBox.y + safeBox.h - bottomMargin - totalBlockH);

  // Main Conversational Relay Line
  ctx.save();
  ctx.globalAlpha = titleReveal;
  ctx.font = headlineFont;
  ctx.textBaseline = 'top';
  ctx.textAlign = align;
  if (!isLight) {
    ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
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
    y += headlineSize * 1.24;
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
    // Prefer splitting cleanly right after natural Chinese punctuation near the middle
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
