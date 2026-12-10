import { clamp01, createSeededRandom, easeInOutCubic } from '../layout';
import { hexToRgba } from '../sandbox';
import { springEase, type ContinuousWorldState } from './worldState';

/**
 * World 3: Minimalist Editorial Humanist & Organic Ink World.
 * Reference feel: 《富兰克林效应》《极简人文长卷》.
 * Warm archival paper surface, subtle organic paper fiber grain, calligraphic
 * hand-drawn ink paths, soft watercolor wash blooms, generous negative space.
 * Zero neon glow, zero drafting grids, zero HUD meters.
 */
export function renderEditorialHumanistWorld(
  ctx: CanvasRenderingContext2D,
  state: ContinuousWorldState,
  w: number,
  h: number
): void {
  const unit = Math.min(w, h);
  ctx.save();

  // 1. Warm Archival Gallery Paper Canvas + Sunlit Top-Left Warmth
  ctx.fillStyle = state.bgHex || '#F4EFE4';
  ctx.fillRect(0, 0, w, h);

  const sun = ctx.createRadialGradient(w * 0.22, h * 0.16, unit * 0.04, w * 0.45, h * 0.42, Math.max(w, h) * 0.85);
  sun.addColorStop(0, 'rgba(255, 250, 240, 0.72)');
  sun.addColorStop(0.55, 'rgba(244, 239, 228, 0.0)');
  sun.addColorStop(1, 'rgba(186, 170, 145, 0.22)');
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, w, h);

  // Subtle deterministic paper fiber grain (tiny warm mineral flecks, no grid!)
  const grainRng = createSeededRandom(1706);
  ctx.fillStyle = 'rgba(87, 74, 58, 0.045)';
  for (let i = 0; i < 160; i++) {
    const gx = grainRng() * w;
    const gy = grainRng() * h;
    const gw = 1 + grainRng() * 2.2;
    const gh = 0.8 + grainRng() * 1.4;
    ctx.fillRect(gx, gy, gw, gh);
  }

  // 2. Render Selected Organic Humanist Metaphor
  if (state.visualMotif === 'cognitive-balance') {
    renderCognitiveBalance(ctx, state, w, h, unit);
  } else if (state.visualMotif === 'narrative-curve') {
    renderNarrativeInkCurve(ctx, state, w, h, unit);
  } else if (state.visualMotif === 'system-ripple') {
    renderSystemInkRipple(ctx, state, w, h, unit);
  } else {
    renderReciprocityBridge(ctx, state, w, h, unit);
  }

  ctx.restore();
}

/**
 * 《富兰克林效应》:
 * Two distinct minimalist ink figures separated by a cold vertical barrier.
 * Early stage: one-way pleasing pushes bounce off the barrier.
 * Mid-to-late stage: a small warm vermilion favor arc crosses gently, dissolving
 * the barrier into blooming watercolor resonance rings that draw both figures together.
 */
function renderReciprocityBridge(
  ctx: CanvasRenderingContext2D,
  state: ContinuousWorldState,
  w: number,
  h: number,
  unit: number
): void {
  const cx = w * 0.5;
  const cy = h * 0.39;
  const stage = state.worldStage;
  const t = state.globalTime;

  // Approach distance closes gracefully after the small favor arc (stage > 0.42)
  const bondMix = easeInOutCubic(clamp01((stage - 0.38) / 0.46));
  const sep = unit * (0.25 - bondMix * 0.13);
  const leftX = cx - sep;
  const rightX = cx + sep;

  // Soft watercolor resonance washes behind both presences
  drawWatercolorWash(ctx, leftX, cy, unit * (0.11 + bondMix * 0.08), state.secondaryHex, 0.11 + bondMix * 0.08);
  drawWatercolorWash(ctx, rightX, cy, unit * (0.11 + bondMix * 0.09), state.accentHex, 0.10 + bondMix * 0.12);

  if (bondMix > 0.25) {
    // Warm overlapping trust bloom in the shared space between them
    drawWatercolorWash(
      ctx,
      cx,
      cy,
      unit * (0.08 + bondMix * 0.13),
      state.accentHex,
      (bondMix - 0.25) * 0.24
    );
  }

  // Dissolving psychological barrier line
  const wallAlpha = clamp01(1 - bondMix * 1.45);
  if (wallAlpha > 0.03) {
    drawOrganicStroke(
      ctx,
      [
        [cx, cy - unit * 0.17 * wallAlpha],
        [cx, cy + unit * 0.17 * wallAlpha],
      ],
      hexToRgba('#292524', 0.42 * wallAlpha),
      2.2,
      101
    );
  }

  // Early deflected one-way flattery pulse (stage < 0.45)
  if (stage < 0.48) {
    const pushPhase = (t * 0.65) % 1;
    const bounceX =
      pushPhase < 0.65
        ? leftX + (cx - leftX - unit * 0.025) * (pushPhase / 0.65)
        : cx - unit * 0.025 - unit * 0.05 * ((pushPhase - 0.65) / 0.35);
    ctx.fillStyle = hexToRgba('#57534E', (1 - stage * 1.8) * 0.55);
    ctx.beginPath();
    ctx.arc(bounceX, cy, unit * 0.011, 0, Math.PI * 2);
    ctx.fill();
  }

  // Warm small favor arc gracefully curving across from right -> left (stage >= 0.28)
  const favorProg = springEase(clamp01((stage - 0.24) / 0.35));
  if (favorProg > 0.02) {
    const arcPts: Array<[number, number]> = [];
    const steps = 36;
    const maxStep = Math.max(2, Math.round(steps * favorProg));
    for (let i = 0; i <= maxStep; i++) {
      const f = i / steps;
      const ax = leftX + (rightX - leftX) * f;
      const ay = cy - Math.sin(f * Math.PI) * unit * (0.14 - bondMix * 0.04);
      arcPts.push([ax, ay]);
    }
    drawOrganicStroke(ctx, arcPts, state.accentHex, 2.6, 202);

    // Traveling warm golden-vermilion token along the arc
    const tokenF = (t * 0.38) % 1;
    if (favorProg > 0.7) {
      const tx = leftX + (rightX - leftX) * tokenF;
      const ty = cy - Math.sin(tokenF * Math.PI) * unit * (0.14 - bondMix * 0.04);
      ctx.fillStyle = state.accentHex;
      ctx.beginPath();
      ctx.arc(tx, ty, unit * 0.013, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Minimalist expressive ink presence circles (Humanist Node A & Node B)
  drawInkPresenceFigure(ctx, leftX, cy, unit * 0.048, '#1C1917', state.secondaryHex, 301);
  drawInkPresenceFigure(ctx, rightX, cy, unit * 0.048, '#1C1917', state.accentHex, 302);

  // Subtle expanding harmony ripple rings in finale
  if (bondMix > 0.4) {
    for (let r = 0; r < 3; r++) {
      const rp = ((t * 0.25 + r * 0.33) % 1);
      const rad = unit * (0.09 + rp * 0.26);
      ctx.strokeStyle = hexToRgba(state.accentHex, (1 - rp) * 0.22 * bondMix);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}

/**
 * Minimalist poetic ink balance beam with spring-damped tipping and ground shadow.
 */
function renderCognitiveBalance(
  ctx: CanvasRenderingContext2D,
  state: ContinuousWorldState,
  w: number,
  h: number,
  unit: number
): void {
  const cx = w * 0.5;
  const pivotY = h * 0.45;
  const beamHalf = unit * 0.26;
  const stage = state.worldStage;
  const tilt =
    Math.sin(stage * Math.PI * 1.4 - 0.6) * 0.26 +
    Math.sin(state.globalTime * 1.1) * 0.025;

  // Soft watercolor ground shadow
  drawWatercolorWash(ctx, cx, pivotY + unit * 0.14, unit * 0.22, '#78716C', 0.08);

  // Fulcrum triangle
  drawOrganicStroke(
    ctx,
    [
      [cx, pivotY],
      [cx - unit * 0.045, pivotY + unit * 0.11],
      [cx + unit * 0.045, pivotY + unit * 0.11],
      [cx, pivotY],
    ],
    '#292524',
    2.4,
    401
  );

  const lx = cx - Math.cos(tilt) * beamHalf;
  const ly = pivotY - Math.sin(tilt) * beamHalf;
  const rx = cx + Math.cos(tilt) * beamHalf;
  const ry = pivotY + Math.sin(tilt) * beamHalf;

  // Balance beam
  drawOrganicStroke(ctx, [[lx, ly], [rx, ry]], '#1C1917', 2.8, 402);

  // Left and Right organic ink stones
  const leftR = unit * 0.042;
  const rightR = unit * (0.032 + easeInOutCubic(stage) * 0.028);
  drawWatercolorWash(ctx, lx, ly - leftR * 1.1, leftR * 1.9, state.secondaryHex, 0.14);
  drawInkPresenceFigure(ctx, lx, ly - leftR * 1.05, leftR, '#1C1917', state.secondaryHex, 403);

  drawWatercolorWash(ctx, rx, ry - rightR * 1.1, rightR * 2.0, state.accentHex, 0.18);
  drawInkPresenceFigure(ctx, rx, ry - rightR * 1.05, rightR, '#1C1917', state.accentHex, 404);
}

/**
 * Hand-brushed ink narrative curve across gallery paper with vermilion turning-point seals.
 */
function renderNarrativeInkCurve(
  ctx: CanvasRenderingContext2D,
  state: ContinuousWorldState,
  w: number,
  h: number,
  unit: number
): void {
  const startX = w * 0.14;
  const endX = w * 0.86;
  const baseY = h * 0.44;
  const prog = clamp01(0.18 + state.worldStage * 0.82);

  // Quiet horizontal ink horizon hairline
  ctx.strokeStyle = 'rgba(41, 37, 36, 0.14)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(startX, baseY + unit * 0.06);
  ctx.lineTo(endX, baseY + unit * 0.06);
  ctx.stroke();

  const pts: Array<[number, number]> = [];
  const totalSteps = 72;
  const drawnSteps = Math.max(4, Math.round(totalSteps * prog));
  for (let i = 0; i <= drawnSteps; i++) {
    const f = i / totalSteps;
    const x = startX + (endX - startX) * f;
    // Dip in early-middle, then a luminous sweeping rise
    const dip = Math.sin(f * Math.PI * 2.2) * unit * 0.075;
    const rise = -Math.pow(f, 2.2) * unit * 0.18;
    const y = baseY + dip + rise;
    pts.push([x, y]);
  }

  // Soft ink shadow beneath curve
  drawOrganicStroke(
    ctx,
    pts.map(([x, y]) => [x, y + 4]),
    'rgba(28, 25, 23, 0.08)',
    5.0,
    501
  );
  drawOrganicStroke(ctx, pts, '#1C1917', 2.8, 502);

  // Vermilion turning-point seal at current tip + key milestone
  const tip = pts[pts.length - 1];
  if (tip) {
    drawWatercolorWash(ctx, tip[0], tip[1], unit * 0.085, state.accentHex, 0.18);
    ctx.fillStyle = state.accentHex;
    ctx.beginPath();
    ctx.arc(tip[0], tip[1], unit * 0.014 * (1 + state.beatPulse * 0.25), 0, Math.PI * 2);
    ctx.fill();
  }
}

/**
 * Concentric hand-brushed ink ripples expanding from a single vermilion drop.
 */
function renderSystemInkRipple(
  ctx: CanvasRenderingContext2D,
  state: ContinuousWorldState,
  w: number,
  h: number,
  unit: number
): void {
  const cx = w * 0.5;
  const cy = h * 0.40;
  const t = state.globalTime;

  drawWatercolorWash(ctx, cx, cy, unit * 0.26, state.secondaryHex, 0.09);

  const ringCount = 6;
  for (let i = 0; i < ringCount; i++) {
    const p = ((t * 0.22 + i / ringCount) % 1);
    const r = unit * (0.03 + p * 0.34);
    const alpha = Math.sin(p * Math.PI) * 0.45;
    ctx.strokeStyle = hexToRgba(i % 2 === 0 ? state.secondaryHex : state.accentHex, alpha);
    ctx.lineWidth = 2.2 - p * 1.1;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Floating ink nodes gently lifted by the ripples
  const rng = createSeededRandom(6610);
  for (let i = 0; i < 16; i++) {
    const a = rng() * Math.PI * 2;
    const d = unit * (0.11 + rng() * 0.22);
    const lift = Math.sin(t * 2.2 - d * 0.04) * unit * 0.012;
    const nx = cx + Math.cos(a) * d;
    const ny = cy + Math.sin(a) * d + lift;
    ctx.fillStyle = hexToRgba('#1C1917', 0.45 + rng() * 0.35);
    ctx.beginPath();
    ctx.arc(nx, ny, 2.2 + rng() * 2.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Central vermilion seed drop
  ctx.fillStyle = state.accentHex;
  ctx.beginPath();
  ctx.arc(cx, cy, unit * 0.018 * (1 + state.beatPulse * 0.2), 0, Math.PI * 2);
  ctx.fill();
}

function drawWatercolorWash(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  hex: string,
  alpha: number
): void {
  const g = ctx.createRadialGradient(x, y, r * 0.08, x, y, r);
  g.addColorStop(0, hexToRgba(hex, alpha));
  g.addColorStop(0.65, hexToRgba(hex, alpha * 0.42));
  g.addColorStop(1, hexToRgba(hex, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function drawOrganicStroke(
  ctx: CanvasRenderingContext2D,
  pts: Array<[number, number]>,
  color: string,
  width: number,
  seed: number
): void {
  if (pts.length < 2) return;
  const rng = createSeededRandom(seed);
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  for (let i = 0; i < pts.length; i++) {
    const jx = (rng() - 0.5) * 1.1;
    const jy = (rng() - 0.5) * 1.1;
    if (i === 0) ctx.moveTo(pts[i][0] + jx, pts[i][1] + jy);
    else ctx.lineTo(pts[i][0] + jx, pts[i][1] + jy);
  }
  ctx.stroke();
  ctx.restore();
}

function drawInkPresenceFigure(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  inkHex: string,
  accentHex: string,
  seed: number
): void {
  const rng = createSeededRandom(seed);
  ctx.save();
  // Soft tinted fill inside hand-drawn circle
  ctx.fillStyle = hexToRgba(accentHex, 0.14);
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();

  // Smooth organic calligraphic double-pass ink outline
  const phase = rng() * Math.PI * 2;
  ctx.strokeStyle = inkHex;
  ctx.lineWidth = 2.1;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  const steps = 64;
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const wobble =
      r +
      Math.sin(a * 2 + phase) * (r * 0.032) +
      Math.cos(a * 3 - phase * 1.4) * (r * 0.018);
    const px = x + Math.cos(a) * wobble;
    const py = y + Math.sin(a) * wobble;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.stroke();

  // Subtle secondary brush whisper ring
  ctx.strokeStyle = hexToRgba(inkHex, 0.24);
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const wobble =
      r * 1.03 +
      Math.cos(a * 2 - phase) * (r * 0.025);
    const px = x + Math.cos(a) * wobble;
    const py = y + Math.sin(a) * wobble;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.stroke();

  // Warm inner core point
  ctx.fillStyle = accentHex;
  ctx.beginPath();
  ctx.arc(x, y, r * 0.22, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
