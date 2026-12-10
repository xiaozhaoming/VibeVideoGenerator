import { buildProjectBeatMap, getBeatPulseFromMap } from './beatMap';
import {
  clamp01,
  createSeededRandom,
  easeInOutCubic,
  easeOutExpo,
  getBeatPulse,
  getSafeZoneInsets,
  getSceneAtTime,
  getTotalDuration,
} from './layout';
import { STYLE_THEMES } from './presets';
import { compileSceneScript, createVibeHelpers, hexToRgba } from './sandbox';
import { renderCreativeProjectFrame } from '../production/renderPreview';
import type {
  AspectRatio,
  BeatMapData,
  MockStyleOption,
  StyleTheme,
  VibeProject,
  VibeScene,
} from '../types/vibe';

export interface RenderOptions {
  showSafeZones?: boolean;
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

export function renderProjectFrame(
  ctx: CanvasRenderingContext2D,
  project: VibeProject,
  timeSec: number,
  width: number,
  height: number,
  options: RenderOptions = {}
): void {
  const theme = STYLE_THEMES[project.themeId] ?? STYLE_THEMES['obsidian-gold'];
  const totalDur = Math.max(1, getTotalDuration(project.scenes));
  const match = getSceneAtTime(project.scenes, timeSec);
  const beatMap = getCachedBeatMap(project);
  const beatPulse = getBeatPulseFromMap(beatMap, timeSec, project.bpm);

  ctx.save();
  if (project.creativeProjectV3) {
    // New projects use the canonical V3 RenderPlan and pinned executable adapter.
    // Legacy drawCode stays available only for projects that do not yet have V3 data.
    renderCreativeProjectFrame(ctx, project.creativeProjectV3, timeSec, width, height);
    if (options.showSafeZones) drawSafeZoneOverlay(ctx, project.aspectRatio, width, height);
    ctx.restore();
    return;
  }
  drawCinematicBackdrop(ctx, theme, width, height, timeSec, project.bpm, beatPulse);

  if (match) {
    renderCinematicScene(
      ctx,
      match.scene,
      theme,
      project.aspectRatio,
      project.bpm,
      match.localTime,
      match.progress,
      match.index,
      project.scenes.length,
      width,
      height,
      timeSec,
      totalDur,
      beatPulse
    );
  }

  // Ultra-thin top progress hairline
  const globalProg = clamp01(timeSec / totalDur);
  ctx.fillStyle = theme.isLight ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.07)';
  ctx.fillRect(0, 0, width, Math.max(2, height * 0.0028));
  ctx.fillStyle = match?.scene.accentOverride || theme.accent;
  ctx.fillRect(0, 0, width * globalProg, Math.max(2, height * 0.0028));

  if (options.showSafeZones) {
    drawSafeZoneOverlay(ctx, project.aspectRatio, width, height);
  }
  ctx.restore();
}

/** Preview thumbnails loop every N seconds; progress must follow that clock. */
export const MOCK_PREVIEW_LOOP_SEC = 6;

/**
 * Maps a preview clock reading to 0..1 progress. Never returns 1 so the loop
 * wraps cleanly, and it tolerates negative or huge inputs.
 */
export function getMockPreviewProgress(timeSec: number, loopSec = MOCK_PREVIEW_LOOP_SEC): number {
  if (!Number.isFinite(timeSec) || !Number.isFinite(loopSec) || loopSec <= 0) return 0;
  const wrapped = ((timeSec % loopSec) + loopSec) % loopSec;
  return wrapped / loopSec;
}

export function renderMockPreview(
  ctx: CanvasRenderingContext2D,
  mock: MockStyleOption,
  aspectRatio: AspectRatio,
  width: number,
  height: number,
  timeSec = 2.6
): void {
  const theme = STYLE_THEMES[mock.themeId] ?? STYLE_THEMES['obsidian-gold'];
  const beatPulse = getBeatPulse(timeSec, mock.recommendedBpm);
  // Preview thumbnails loop: derive progress from the looping clock so drawCode
  // that animates on v.p actually moves. A hardcoded progress froze the artwork
  // at one frame while only the captions kept updating.
  const loopSec = MOCK_PREVIEW_LOOP_SEC;
  const progress = getMockPreviewProgress(timeSec, loopSec);
  ctx.save();
  drawCinematicBackdrop(ctx, theme, width, height, timeSec, mock.recommendedBpm, beatPulse);
  renderCinematicScene(
    ctx,
    mock.sampleScene,
    theme,
    aspectRatio,
    mock.recommendedBpm,
    timeSec,
    progress,
    0,
    6,
    width,
    height,
    timeSec,
    30,
    beatPulse
  );
  ctx.restore();
}

function drawCinematicBackdrop(
  ctx: CanvasRenderingContext2D,
  theme: StyleTheme,
  w: number,
  h: number,
  t: number,
  bpm: number,
  beatOverride?: number
): void {
  ctx.fillStyle = theme.bg;
  ctx.fillRect(0, 0, w, h);

  const beat = beatOverride ?? getBeatPulse(t, bpm);
  const unit = Math.min(w, h);

  // Subtle architectural radial glow
  const grad = ctx.createRadialGradient(
    w * 0.54,
    h * 0.44,
    unit * 0.05,
    w * 0.52,
    h * 0.46,
    Math.max(w, h) * 0.72
  );
  grad.addColorStop(0, hexToRgba(theme.accent, (theme.isLight ? 0.06 : 0.11) + beat * 0.035));
  grad.addColorStop(0.5, hexToRgba(theme.secondaryAccent, theme.isLight ? 0.02 : 0.035));
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Fine architectural drafting grid
  const step = Math.max(44, Math.round(unit / 12));
  ctx.strokeStyle = theme.gridColor;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = step; x < w; x += step) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
  }
  for (let y = step; y < h; y += step) {
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
  }
  ctx.stroke();

  // Subtle concentric astrolabe compass hairlines in background
  ctx.save();
  ctx.strokeStyle = hexToRgba(theme.accent, theme.isLight ? 0.07 : 0.08);
  ctx.lineWidth = 1;
  const cx = w * 0.56;
  const cy = h * 0.45;
  [0.28, 0.46, 0.68].forEach((rMul, idx) => {
    ctx.beginPath();
    ctx.arc(cx, cy, unit * rMul, 0, Math.PI * 2);
    if (idx === 1) ctx.setLineDash([4, 8]);
    else ctx.setLineDash([]);
    ctx.stroke();
  });
  ctx.restore();

  // Deterministic floating dust motes for spatial depth
  const rng = createSeededRandom(9012);
  ctx.save();
  for (let i = 0; i < 36; i++) {
    const bx = rng() * w;
    const by = rng() * h;
    const speedX = (rng() - 0.5) * 9;
    const speedY = -3 - rng() * 8;
    const px = ((bx + t * speedX) % w + w) % w;
    const py = ((by + t * speedY) % h + h) % h;
    const r = 0.8 + rng() * 1.4;
    const alpha = 0.14 + rng() * 0.28 + beat * 0.08;
    ctx.fillStyle = hexToRgba(theme.accent, alpha);
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Soft edge vignette (dark mode)
  if (!theme.isLight) {
    const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, unit * 0.35, w * 0.5, h * 0.5, Math.max(w, h) * 0.78);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(0,0,0,0.48)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);
  }
}

function renderCinematicScene(
  ctx: CanvasRenderingContext2D,
  scene: VibeScene,
  theme: StyleTheme,
  aspectRatio: AspectRatio,
  bpm: number,
  localTime: number,
  progress: number,
  sceneIndex: number,
  totalScenes: number,
  w: number,
  h: number,
  globalTime: number,
  totalDuration: number,
  beatOverride?: number
): void {
  const safe = getSafeZoneInsets(aspectRatio);
  const safeBox = {
    x: w * safe.left,
    y: h * safe.top,
    w: w * (1 - safe.left - safe.right),
    h: h * (1 - safe.top - safe.bottom),
  };

  const accent = scene.accentOverride || theme.accent;
  const enter = easeOutExpo(clamp01(localTime / 0.55));
  const exitFade = progress > 0.91 ? clamp01((1 - progress) / 0.09) : 1;
  const alpha = enter * exitFade;
  const unit = Math.min(w, h);
  const isPortrait = aspectRatio === '9:16' || aspectRatio === '3:4';
  const beat = (beatOverride ?? getBeatPulse(globalTime, bpm)) * scene.beatIntensity;

  ctx.save();
  ctx.globalAlpha = alpha;

  // 1. FULL-BLEED PROCEDURAL ARTWORK LAYER WITH CONTINUOUS CAMERA PAN/ZOOM
  const artCx = aspectRatio === '16:9' ? w * 0.62 : w * 0.50;
  const artCy = aspectRatio === '16:9' ? h * 0.46 : h * 0.39;
  const artUnit = aspectRatio === '16:9' ? unit * 0.90 : unit * 0.88;

  const cam = scene.camera || { startZoom: 0.96, endZoom: 1.07, panX: 0.015, panY: -0.01 };
  const camP = easeInOutCubic(progress);
  const startZoom = Number.isFinite(cam.startZoom) ? Math.max(0.6, Math.min(1.8, cam.startZoom)) : 0.96;
  const endZoom = Number.isFinite(cam.endZoom) ? Math.max(0.6, Math.min(1.8, cam.endZoom)) : 1.07;
  const zoom = startZoom + (endZoom - startZoom) * camP;
  const rawPanX = cam.panX || 0;
  const rawPanY = cam.panY || 0;
  const normPanX = Math.max(-0.25, Math.min(0.25, Math.abs(rawPanX) > 1 ? rawPanX / Math.max(1, w) : rawPanX));
  const normPanY = Math.max(-0.25, Math.min(0.25, Math.abs(rawPanY) > 1 ? rawPanY / Math.max(1, h) : rawPanY));
  const panOffsetX = normPanX * w * (camP - 0.5);
  const panOffsetY = normPanY * h * (camP - 0.5);

  ctx.save();
  ctx.translate(artCx + panOffsetX, artCy + panOffsetY);
  ctx.scale(zoom, zoom);
  ctx.translate(-artCx, -artCy);

  const helpers = createVibeHelpers(ctx, {
    w,
    h,
    cx: artCx,
    cy: artCy,
    u: artUnit,
    t: localTime,
    p: progress,
    beat,
    isPortrait,
    theme,
    accent,
  });

  let drewProcedural = false;
  if (scene.drawCode && scene.drawCode.trim()) {
    const compiled = compileSceneScript(scene.drawCode);
    if (compiled.fn) {
      try {
        compiled.fn(ctx, helpers);
        drewProcedural = true;
      } catch {
        drewProcedural = false;
      }
    }
  }

  if (!drewProcedural) {
    renderBorderlessFallbackArtwork(ctx, scene, helpers);
  }
  ctx.restore();

  // 2. READABILITY GRADIENT SCRIM BEHIND EDITORIAL TYPOGRAPHY (No Boxes!)
  if (aspectRatio === '16:9') {
    const scrim = ctx.createLinearGradient(0, 0, w * 0.55, 0);
    const scrimColor = theme.isLight ? 'rgba(239,233,220,0.86)' : 'rgba(6,7,10,0.82)';
    scrim.addColorStop(0, scrimColor);
    scrim.addColorStop(0.65, hexToRgba(theme.bg, 0.42));
    scrim.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = scrim;
    ctx.fillRect(0, 0, w * 0.62, h);
  } else {
    const scrim = ctx.createLinearGradient(0, h * 0.48, 0, h);
    scrim.addColorStop(0, 'rgba(0,0,0,0)');
    scrim.addColorStop(0.38, hexToRgba(theme.bg, 0.72));
    scrim.addColorStop(1, hexToRgba(theme.bg, 0.94));
    ctx.fillStyle = scrim;
    ctx.fillRect(0, h * 0.45, w, h * 0.55);
  }

  // 3. TOP DOCUMENTARY HEADER STAMP (Era Marker + Index Hairline)
  const metaSize = Math.max(12, Math.round(unit * 0.02));
  ctx.font = `600 ${metaSize}px "JetBrains Mono", monospace`;
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillStyle = accent;
  const eraText = (scene.eraLabel || `CHAPTER ${String(sceneIndex + 1).padStart(2, '0')}`).toUpperCase();
  ctx.fillText(eraText, safeBox.x, safeBox.y);

  ctx.textAlign = 'right';
  ctx.fillStyle = theme.textMuted;
  ctx.fillText(
    `${String(sceneIndex + 1).padStart(2, '0')} / ${String(totalScenes).padStart(2, '0')}`,
    safeBox.x + safeBox.w,
    safeBox.y
  );

  ctx.strokeStyle = hexToRgba(theme.textMuted, 0.22);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(safeBox.x, safeBox.y + metaSize * 1.45);
  ctx.lineTo(safeBox.x + safeBox.w, safeBox.y + metaSize * 1.45);
  ctx.stroke();

  // 4. EDITORIAL TYPOGRAPHY (Lower-left on 16:9, Lower-safe stack on portrait)
  const textX = safeBox.x;
  const textMaxW = aspectRatio === '16:9' ? safeBox.w * 0.47 : safeBox.w;
  const headlineSize = aspectRatio === '16:9' ? Math.round(unit * 0.051) : Math.round(unit * 0.054);
  const subSize = Math.max(14, Math.round(unit * 0.025));

  ctx.font = `800 ${headlineSize}px "Plus Jakarta Sans", "PingFang SC", sans-serif`;
  const headlineLines = wrapText(ctx, scene.headline, textMaxW).slice(0, 3);
  ctx.font = `500 ${subSize}px "DM Sans", "PingFang SC", sans-serif`;
  const subLines = wrapText(ctx, scene.subline, textMaxW).slice(0, 2);

  const hudReserve = Math.max(36, unit * 0.065);
  const totalTextHeight =
    headlineLines.length * headlineSize * 1.24 +
    subSize * 0.5 +
    subLines.length * subSize * 1.38 +
    (scene.footnote ? metaSize * 1.8 : 0);

  let textY =
    aspectRatio === '16:9'
      ? safeBox.y + safeBox.h - hudReserve - totalTextHeight - unit * 0.03
      : safeBox.y + safeBox.h - hudReserve - totalTextHeight - unit * 0.02;

  textY = Math.max(safeBox.y + metaSize * 2.2, textY) + (1 - enter) * 16;

  ctx.font = `800 ${headlineSize}px "Plus Jakarta Sans", "PingFang SC", sans-serif`;
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  for (const line of headlineLines) {
    drawHighlightedLine(ctx, line, scene.highlightKeyword, textX, textY, theme.textPrimary, accent);
    textY += headlineSize * 1.24;
  }

  textY += subSize * 0.42;
  ctx.font = `500 ${subSize}px "DM Sans", "PingFang SC", sans-serif`;
  ctx.fillStyle = theme.textMuted;
  for (const line of subLines) {
    ctx.fillText(line, textX, textY);
    textY += subSize * 1.38;
  }

  if (scene.footnote) {
    textY += subSize * 0.35;
    ctx.font = `500 ${Math.max(11, Math.round(unit * 0.018))}px "JetBrains Mono", "PingFang SC", monospace`;
    ctx.fillStyle = hexToRgba(theme.textMuted, 0.78);
    ctx.fillText(`REF · ${scene.footnote}`, textX, textY);
  }

  // 5. CONTINUOUS BOTTOM EVOLUTION HUD RULER (K-Index / Entropy / Timeline Ticks)
  drawBottomHudRuler(
    ctx,
    scene,
    theme,
    accent,
    safeBox,
    progress,
    globalTime / Math.max(1, totalDuration),
    unit
  );

  ctx.restore();
}

function drawBottomHudRuler(
  ctx: CanvasRenderingContext2D,
  scene: VibeScene,
  theme: StyleTheme,
  accent: string,
  safeBox: { x: number; y: number; w: number; h: number },
  sceneProgress: number,
  globalProgress: number,
  unit: number
): void {
  const yBase = safeBox.y + safeBox.h;
  const tickCount = 48;
  const rulerY = yBase - Math.max(18, unit * 0.028);

  // Subtle ruler rail
  ctx.save();
  ctx.strokeStyle = hexToRgba(theme.textMuted, 0.25);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(safeBox.x, rulerY);
  ctx.lineTo(safeBox.x + safeBox.w, rulerY);
  ctx.stroke();

  // Moving measurement ticks across timeline
  const shift = (globalProgress * 12) % 1;
  for (let i = 0; i <= tickCount; i++) {
    const frac = i / tickCount;
    const tx = safeBox.x + safeBox.w * frac;
    const isMajor = (i + Math.round(shift * 4)) % 6 === 0;
    const tLen = isMajor ? Math.max(7, unit * 0.012) : Math.max(3.5, unit * 0.006);
    const active = frac <= globalProgress;
    ctx.strokeStyle = active ? hexToRgba(accent, 0.85) : hexToRgba(theme.textMuted, 0.25);
    ctx.beginPath();
    ctx.moveTo(tx, rulerY - tLen);
    ctx.lineTo(tx, rulerY);
    ctx.stroke();
  }

  // Playhead diamond marker on bottom ruler
  const markerX = safeBox.x + safeBox.w * globalProgress;
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.arc(markerX, rulerY, Math.max(3, unit * 0.0055), 0, Math.PI * 2);
  ctx.fill();

  // Live ticking HUD Metric on right
  const mLabel = scene.hudMetricLabel || 'INDEX';
  const startVal = scene.hudMetricStart ?? 0.1;
  const endVal = scene.hudMetricEnd ?? 1.0;
  const val = startVal + (endVal - startVal) * easeInOutCubic(sceneProgress);
  const decimals = scene.hudMetricDecimals ?? 2;

  const hudSize = Math.max(11, Math.round(unit * 0.019));
  ctx.font = `600 ${hudSize}px "JetBrains Mono", monospace`;
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillStyle = theme.textMuted;
  ctx.fillText(`${mLabel} · ${val.toFixed(decimals)}`, safeBox.x, rulerY + 5);

  ctx.textAlign = 'right';
  ctx.fillStyle = accent;
  ctx.fillText(`${Math.round(globalProgress * 100)}%`, safeBox.x + safeBox.w, rulerY + 5);
  ctx.restore();
}

function renderBorderlessFallbackArtwork(
  ctx: CanvasRenderingContext2D,
  scene: VibeScene,
  v: ReturnType<typeof createVibeHelpers>
): void {
  const { cx, cy, u, p, t, beat, accent, theme } = v;
  const prog = v.ease(Math.min(1, p * 1.4));

  // Borderless 3D rotating polyhedron + astrolabe ring fallback
  const phi = (1 + Math.sqrt(5)) / 2;
  const verts: Array<[number, number, number]> = [
    [-1, phi, 0], [1, phi, 0], [-1, -phi, 0], [1, -phi, 0],
    [0, -1, phi], [0, 1, phi], [0, -1, -phi], [0, 1, -phi],
    [phi, 0, -1], [phi, 0, 1], [-phi, 0, -1], [-phi, 0, 1],
  ];
  const edges: Array<[number, number]> = [
    [0, 11], [0, 5], [0, 1], [0, 7], [0, 10],
    [1, 5], [5, 11], [11, 10], [10, 7], [7, 1],
    [3, 9], [3, 4], [3, 2], [3, 6], [3, 8],
    [4, 9], [9, 8], [8, 6], [6, 2], [2, 4],
    [1, 9], [5, 4], [11, 2], [10, 6], [7, 8],
    [5, 9], [4, 11], [2, 10], [6, 7], [8, 1],
  ];

  v.drawCircleArc(cx, cy, u * 0.34, -Math.PI / 2, Math.PI * 1.5, prog, accent, 1.2, 0.35 + beat * 0.2);
  v.drawTicks(cx, cy, u * 0.36, 48, u * 0.012, t * 0.15, theme.textMuted, 0.45);
  v.drawWireMesh(verts, edges, 0.4 + t * 0.25, t * 0.45, u * 0.145, prog, accent, 1.6, 0.9);

  if (scene.visualProps?.formula) {
    v.drawText(scene.visualProps.formula, cx, cy + u * 0.40, u * 0.045, theme.textPrimary, 'center', 700, true);
  }
}

function drawHighlightedLine(
  ctx: CanvasRenderingContext2D,
  line: string,
  keyword: string | undefined,
  x: number,
  y: number,
  baseColor: string,
  accentColor: string
): void {
  if (!keyword || !line.includes(keyword)) {
    ctx.fillStyle = baseColor;
    ctx.fillText(line, x, y);
    return;
  }
  const idx = line.indexOf(keyword);
  const before = line.slice(0, idx);
  const after = line.slice(idx + keyword.length);

  let cx = x;
  if (before) {
    ctx.fillStyle = baseColor;
    ctx.fillText(before, cx, y);
    cx += ctx.measureText(before).width;
  }
  ctx.fillStyle = accentColor;
  ctx.fillText(keyword, cx, y);
  cx += ctx.measureText(keyword).width;
  if (after) {
    ctx.fillStyle = baseColor;
    ctx.fillText(after, cx, y);
  }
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
  return lines;
}
