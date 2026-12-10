import { clamp01, createSeededRandom, easeInOutCubic, easeOutExpo } from '../layout';
import { hexToRgba } from '../sandbox';
import type { ContinuousWorldState } from './worldState';

/**
 * World 2: Deterministic Physical Matter & Optical Simulation World.
 * Zero drafting grids, zero HUD frames — pure atmospheric lighting, additive bloom,
 * bokeh depth-of-field, and seeded physical simulations (snowflake-fracture,
 * flowing-sand, hydrothermal-plume, entropy-lattice).
 */
export function renderPhysicalMatterWorld(
  ctx: CanvasRenderingContext2D,
  state: ContinuousWorldState,
  w: number,
  h: number
): void {
  const unit = Math.min(w, h);
  ctx.save();

  // Deep atmospheric cinema backdrop (no grid!)
  const bgGrad = ctx.createRadialGradient(
    w * 0.5,
    h * 0.42,
    unit * 0.04,
    w * 0.5,
    h * 0.5,
    Math.max(w, h) * 0.85
  );
  bgGrad.addColorStop(0, lightenHex(state.bgHex, 0.08));
  bgGrad.addColorStop(0.55, state.bgHex);
  bgGrad.addColorStop(1, '#020408');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, w, h);

  // Subtle volumetric light cone from upper frame
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const beam = ctx.createRadialGradient(
    w * 0.5,
    h * 0.12,
    unit * 0.02,
    w * 0.5,
    h * 0.44,
    unit * 0.78
  );
  beam.addColorStop(0, hexToRgba(state.accentHex, 0.14 + state.beatPulse * 0.05));
  beam.addColorStop(0.5, hexToRgba(state.secondaryHex, 0.05));
  beam.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = beam;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();

  if (state.visualMotif === 'flowing-sand') {
    renderFlowingSandSimulation(ctx, state, w, h, unit);
  } else if (state.visualMotif === 'hydrothermal-plume') {
    renderHydrothermalPlume(ctx, state, w, h, unit);
  } else if (state.visualMotif === 'entropy-lattice') {
    renderEntropyLattice(ctx, state, w, h, unit);
  } else {
    renderSnowflakeFractureSimulation(ctx, state, w, h, unit);
  }

  // Subtle depth-of-field bokeh particles + dark film vignette
  drawAtmosphericBokeh(ctx, state, w, h, unit);
  ctx.restore();
}

/**
 * 《0.002克雪花压垮高压线》:
 * Stage 0..0.42 -> Macro recursive 6-fold dendritic ice crystal blooming in crisp frost light
 * Stage 0.34..1.0 -> Zooms smoothly out to catenary high-voltage wire bowing under blizzard snowload until tension fracture!
 */
function renderSnowflakeFractureSimulation(
  ctx: CanvasRenderingContext2D,
  state: ContinuousWorldState,
  w: number,
  h: number,
  unit: number
): void {
  const stage = state.worldStage;
  const t = state.globalTime;
  const cx = w * 0.5;
  const cy = h * 0.42;

  const macroMix = easeInOutCubic(clamp01((stage - 0.28) / 0.26));
  const crystalAlpha = 1 - macroMix * 0.72;
  const crystalScale = 1 - macroMix * 0.58;

  // 1. Macro Dendritic Hexagonal Snowflake (grows deterministically)
  if (crystalAlpha > 0.04) {
    const growth = easeOutExpo(clamp01(0.22 + stage * 2.1));
    ctx.save();
    ctx.translate(cx, cy - macroMix * unit * 0.16);
    ctx.rotate(t * 0.14);
    ctx.scale(crystalScale, crystalScale);
    ctx.globalAlpha = crystalAlpha;
    ctx.globalCompositeOperation = 'lighter';

    const armLen = unit * 0.28 * growth;
    // Soft frosty core bloom
    const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, armLen * 1.25);
    glow.addColorStop(0, 'rgba(224,242,254,0.45)');
    glow.addColorStop(0.4, hexToRgba(state.accentHex, 0.22));
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, armLen * 1.25, 0, Math.PI * 2);
    ctx.fill();

    // 6 symmetrical dendritic crystal arms with recursive sub-branches
    for (let arm = 0; arm < 6; arm++) {
      ctx.save();
      ctx.rotate((arm * Math.PI) / 3);
      drawSnowBranch(ctx, armLen, growth, state.accentHex);
      ctx.restore();
    }

    // Inner crystalline hexagonal plate facets
    ctx.strokeStyle = 'rgba(240,249,255,0.85)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    const hexR = armLen * 0.22;
    for (let i = 0; i <= 6; i++) {
      const a = (i * Math.PI) / 3;
      const hx = Math.cos(a) * hexR;
      const hy = Math.sin(a) * hexR;
      if (i === 0) ctx.moveTo(hx, hy);
      else ctx.lineTo(hx, hy);
    }
    ctx.stroke();
    ctx.restore();
  }

  // 2. Macro High-Voltage Pylons + Catenary Cable Bending & Fracturing Under Snow Weight
  if (macroMix > 0.02) {
    ctx.save();
    ctx.globalAlpha = macroMix;

    const leftX = w * 0.12;
    const rightX = w * 0.88;
    const anchorY = h * 0.31;
    const loadProgress = clamp01((stage - 0.34) / 0.44);
    const snapped = stage > 0.78;
    const snapTime = clamp01((stage - 0.78) / 0.22);

    // Silhouette steel lattice towers on left & right flanks
    drawTowerSilhouette(ctx, leftX, anchorY, h, unit * 0.055);
    drawTowerSilhouette(ctx, rightX, anchorY, h, unit * 0.055);

    const sag = unit * (0.045 + loadProgress * 0.22 + (snapped ? 0.04 : 0));
    const stressGlow = clamp01((loadProgress - 0.45) / 0.55);

    if (!snapped) {
      // Intact catenary cable bowing under heavy wet ice sleeve
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(leftX, anchorY);
      ctx.quadraticCurveTo(cx, anchorY + sag * 2, rightX, anchorY);
      // Ice buildup sleeve
      ctx.strokeStyle = hexToRgba('#E0F2FE', 0.22 + loadProgress * 0.52);
      ctx.lineWidth = 2.5 + loadProgress * 12;
      ctx.lineCap = 'round';
      ctx.stroke();

      // Core steel cable with glowing thermal/mechanical stress at midpoint
      const stressGrad = ctx.createLinearGradient(leftX, anchorY, rightX, anchorY);
      stressGrad.addColorStop(0, '#94A3B8');
      stressGrad.addColorStop(0.42, stressGlow > 0.2 ? '#F59E0B' : '#CBD5E1');
      stressGrad.addColorStop(0.5, stressGlow > 0.2 ? '#EF4444' : '#F8FAFC');
      stressGrad.addColorStop(0.58, stressGlow > 0.2 ? '#F59E0B' : '#CBD5E1');
      stressGrad.addColorStop(1, '#94A3B8');
      ctx.strokeStyle = stressGrad;
      ctx.lineWidth = 2.6;
      ctx.stroke();

      // Stress hotspot halo right before fracture
      if (stressGlow > 0.15) {
        ctx.globalCompositeOperation = 'lighter';
        const midY = anchorY + sag;
        const hot = ctx.createRadialGradient(cx, midY, 2, cx, midY, unit * (0.08 + stressGlow * 0.12));
        hot.addColorStop(0, hexToRgba('#F97316', 0.65 * stressGlow));
        hot.addColorStop(0.5, hexToRgba('#EF4444', 0.25 * stressGlow));
        hot.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = hot;
        ctx.beginPath();
        ctx.arc(cx, midY, unit * 0.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    } else {
      // Fractured snapping cable whipping back + flying ice shards & amber electric sparks!
      const whip = easeOutExpo(snapTime);
      const midY = anchorY + sag;
      const gapX = whip * w * 0.22;
      const dropY = whip * unit * 0.24;

      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 2.5;
      // Left snapped half
      ctx.beginPath();
      ctx.moveTo(leftX, anchorY);
      ctx.quadraticCurveTo(
        leftX + (cx - leftX) * 0.45,
        midY + Math.sin(snapTime * 14) * unit * 0.04 * (1 - whip),
        cx - gapX,
        midY + dropY
      );
      ctx.stroke();
      // Right snapped half
      ctx.beginPath();
      ctx.moveTo(rightX, anchorY);
      ctx.quadraticCurveTo(
        rightX - (rightX - cx) * 0.45,
        midY - Math.sin(snapTime * 14) * unit * 0.04 * (1 - whip),
        cx + gapX,
        midY + dropY
      );
      ctx.stroke();

      // Deterministic ice shard & spark explosion burst
      const shardRng = createSeededRandom(8842);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 64; i++) {
        const angle = shardRng() * Math.PI * 2;
        const speed = unit * (0.14 + shardRng() * 0.42);
        const sx = cx + Math.cos(angle) * speed * snapTime;
        const sy = midY + Math.sin(angle) * speed * snapTime + 0.5 * unit * 0.48 * snapTime * snapTime;
        const fade = clamp01(1 - snapTime * 0.85);
        const isSpark = i % 3 === 0;
        ctx.fillStyle = hexToRgba(isSpark ? '#FDBA74' : '#E0F2FE', fade * 0.9);
        ctx.beginPath();
        ctx.arc(sx, sy, isSpark ? 2.2 : 1.8 + shardRng() * 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    ctx.restore();
  }

  // 3. Deterministic Blizzard Snowflakes Falling Continuously Across Scene Cuts
  const snowRng = createSeededRandom(2002);
  const flakeCount = Math.round(90 + macroMix * 130);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < flakeCount; i++) {
    const bx = snowRng() * w;
    const by = snowRng() * h;
    const depth = 0.35 + snowRng() * 0.65;
    const fallSpeed = (28 + snowRng() * 68) * depth;
    const wind = (16 + macroMix * 34) * depth;
    const px = ((bx + t * wind + Math.sin(t * 1.4 + i) * 14) % w + w) % w;
    const py = ((by + t * fallSpeed) % h + h) % h;
    const r = (0.9 + snowRng() * 2.5) * depth;
    ctx.fillStyle = hexToRgba('#E0F2FE', (0.22 + depth * 0.55) * (0.65 + state.beatPulse * 0.25));
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawSnowBranch(
  ctx: CanvasRenderingContext2D,
  len: number,
  growth: number,
  accentHex: string
): void {
  ctx.strokeStyle = 'rgba(240,249,255,0.92)';
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(len, 0);
  ctx.stroke();

  const twigs = [0.34, 0.58, 0.78];
  twigs.forEach((pos, idx) => {
    const twigProg = clamp01((growth - idx * 0.14) / 0.55);
    if (twigProg <= 0.02) return;
    const x = len * pos;
    const subLen = len * (0.36 - idx * 0.08) * twigProg;
    ctx.strokeStyle = idx === 0 ? 'rgba(224,242,254,0.88)' : hexToRgba(accentHex, 0.78);
    ctx.lineWidth = 1.6 - idx * 0.3;
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      const ex = x + Math.cos(dir * (Math.PI / 3)) * subLen;
      const ey = Math.sin(dir * (Math.PI / 3)) * subLen;
      ctx.lineTo(ex, ey);
      ctx.stroke();
    }
  });
}

function drawTowerSilhouette(
  ctx: CanvasRenderingContext2D,
  x: number,
  anchorY: number,
  h: number,
  baseW: number
): void {
  ctx.save();
  ctx.strokeStyle = 'rgba(148,163,184,0.34)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(x - baseW, h);
  ctx.lineTo(x - baseW * 0.22, anchorY - baseW * 0.7);
  ctx.lineTo(x + baseW * 0.22, anchorY - baseW * 0.7);
  ctx.lineTo(x + baseW, h);
  // Crossarm
  ctx.moveTo(x - baseW * 1.15, anchorY);
  ctx.lineTo(x + baseW * 1.15, anchorY);
  ctx.stroke();
  ctx.restore();
}

/**
 * 《握沙：越用力失去越快》:
 * Deterministic golden sand particle stream pouring from a minimalist luminous
 * aperture; higher tension narrows the grip and accelerates outward escaping streams.
 */
function renderFlowingSandSimulation(
  ctx: CanvasRenderingContext2D,
  state: ContinuousWorldState,
  w: number,
  h: number,
  unit: number
): void {
  const cx = w * 0.5;
  const gripY = h * 0.33;
  const floorY = h * 0.76;
  const t = state.globalTime;
  const squeeze = state.tension; // 0.35 (open palm) -> 0.92 (tight fist)

  // Sculptural warm luminous curved palms / aperture rings
  const gapW = unit * (0.14 - squeeze * 0.085);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const palmGlow = ctx.createRadialGradient(cx, gripY, unit * 0.01, cx, gripY, unit * 0.34);
  palmGlow.addColorStop(0, hexToRgba(state.accentHex, 0.22 + squeeze * 0.14));
  palmGlow.addColorStop(0.5, hexToRgba(state.secondaryHex, 0.08));
  palmGlow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = palmGlow;
  ctx.beginPath();
  ctx.arc(cx, gripY, unit * 0.34, 0, Math.PI * 2);
  ctx.fill();

  // Left & Right minimalist curved hand arcs
  ctx.strokeStyle = hexToRgba(state.accentHex, 0.75);
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(cx - gapW - unit * 0.11, gripY, unit * 0.13, -Math.PI * 0.38, Math.PI * 0.42);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx + gapW + unit * 0.11, gripY, unit * 0.13, Math.PI * 0.58, Math.PI * 1.38);
  ctx.stroke();
  ctx.restore();

  // Glowing accumulated sand mound growing continuously with worldStage
  const moundH = unit * (0.04 + state.worldStage * 0.14);
  const moundW = unit * (0.18 + state.worldStage * 0.24);
  ctx.save();
  const duneGrad = ctx.createLinearGradient(cx, floorY - moundH, cx, floorY + unit * 0.06);
  duneGrad.addColorStop(0, hexToRgba(state.accentHex, 0.55));
  duneGrad.addColorStop(0.65, hexToRgba(state.secondaryHex, 0.22));
  duneGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = duneGrad;
  ctx.beginPath();
  ctx.moveTo(cx - moundW, floorY + unit * 0.04);
  ctx.quadraticCurveTo(cx, floorY - moundH * 1.9, cx + moundW, floorY + unit * 0.04);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // 420 deterministic golden sand grains pouring & spraying under grip pressure
  const rng = createSeededRandom(5519);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const fallDist = floorY - gripY;
  const speedMul = 0.65 + squeeze * 1.35;

  for (let i = 0; i < 420; i++) {
    const phase = rng();
    const cycle = (phase + t * (0.28 + rng() * 0.32) * speedMul) % 1;
    const isSideLeak = i % 4 === 0 && squeeze > 0.5;
    const sideDir = i % 2 === 0 ? 1 : -1;

    let gx = cx;
    let gy = gripY;
    if (isSideLeak) {
      // Escaping violently through tight finger seams
      const burstX = sideDir * (gapW + unit * (0.04 + squeeze * 0.28) * Math.pow(cycle, 0.72));
      gx = cx + burstX + (rng() - 0.5) * unit * 0.03;
      gy = gripY + cycle * cycle * fallDist * 0.95;
    } else {
      const spread = (rng() - 0.5) * (gapW * 1.4 + cycle * unit * 0.07);
      gx = cx + spread;
      gy = gripY + Math.pow(cycle, 1.45) * fallDist;
    }

    const r = 0.9 + rng() * 2.1;
    const alpha = Math.sin(cycle * Math.PI) * (0.35 + rng() * 0.65);
    ctx.fillStyle = hexToRgba(i % 5 === 0 ? '#FEF3C7' : state.accentHex, alpha);
    ctx.beginPath();
    ctx.arc(gx, gy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * 《3000米深海热泉生态》:
 * Buoyant hydrothermal plume particles rising from sculpted abyssal chimney spires
 * with glowing chemosynthetic life nodes drifting along the chemical gradient.
 */
function renderHydrothermalPlume(
  ctx: CanvasRenderingContext2D,
  state: ContinuousWorldState,
  w: number,
  h: number,
  unit: number
): void {
  const cx = w * 0.5;
  const ventY = h * 0.78;
  const t = state.globalTime;

  // Sculpted abyssal chimney silhouette
  ctx.save();
  const rockGrad = ctx.createLinearGradient(cx, ventY - unit * 0.16, cx, h);
  rockGrad.addColorStop(0, '#132030');
  rockGrad.addColorStop(1, '#04080F');
  ctx.fillStyle = rockGrad;
  ctx.beginPath();
  ctx.moveTo(cx - unit * 0.24, h);
  ctx.lineTo(cx - unit * 0.09, ventY - unit * 0.12);
  ctx.lineTo(cx - unit * 0.04, ventY - unit * 0.16);
  ctx.lineTo(cx + unit * 0.04, ventY - unit * 0.15);
  ctx.lineTo(cx + unit * 0.11, ventY - unit * 0.08);
  ctx.lineTo(cx + unit * 0.26, h);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Rising luminous thermal plume eddies + bioluminescent spores
  const rng = createSeededRandom(3009);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 240; i++) {
    const life = (rng() + t * (0.16 + rng() * 0.18)) % 1;
    const rise = life * h * 0.72;
    const coneSpread = (0.04 + life * 0.34) * unit;
    const swirl = Math.sin(t * 1.8 + life * 6 + i) * coneSpread * 0.4;
    const px = cx + (rng() - 0.5) * coneSpread + swirl;
    const py = ventY - unit * 0.14 - rise;
    const isHeatCore = life < 0.28 && i % 2 === 0;
    const rad = isHeatCore ? 2.5 + rng() * 5 : 1.4 + rng() * 3.2;
    const col = isHeatCore ? state.secondaryHex : state.accentHex;
    const alpha = Math.sin(life * Math.PI) * (isHeatCore ? 0.55 : 0.42);
    ctx.fillStyle = hexToRgba(col, alpha);
    ctx.beginPath();
    ctx.arc(px, py, rad, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * 《熵增定律》:
 * Crisp geometric crystalline lattice vibrating with rising thermal energy until
 * bonds fracture and diffuse smoothly into swirling luminous chaos.
 */
function renderEntropyLattice(
  ctx: CanvasRenderingContext2D,
  state: ContinuousWorldState,
  w: number,
  h: number,
  unit: number
): void {
  const cx = w * 0.5;
  const cy = h * 0.43;
  const t = state.globalTime;
  const entropy = easeInOutCubic(clamp01(state.worldStage * 1.05));

  const cols = 11;
  const rows = 8;
  const spacing = unit * 0.058;
  const rng = createSeededRandom(9412);
  const pts: Array<{ x: number; y: number; energy: number }> = [];

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const ox = cx + (c - (cols - 1) / 2) * spacing;
      const oy = cy + (r - (rows - 1) / 2) * spacing;
      const seedA = rng() * Math.PI * 2;
      const driftR = unit * (0.08 + rng() * 0.38) * Math.pow(entropy, 1.35);
      const jitter = Math.sin(t * (3.5 + rng() * 4) + seedA) * unit * 0.015 * (0.2 + entropy);
      const x = ox + Math.cos(seedA + t * 0.45 * entropy) * driftR + jitter;
      const y = oy + Math.sin(seedA + t * 0.38 * entropy) * driftR + jitter;
      pts.push({ x, y, energy: rng() });
    }
  }

  // Dissolving crystal bonds
  const bondAlpha = clamp01(1 - entropy * 1.15) * 0.45;
  if (bondAlpha > 0.02) {
    ctx.save();
    ctx.strokeStyle = hexToRgba(state.accentHex, bondAlpha);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const idx = r * cols + c;
        const p = pts[idx];
        if (c < cols - 1) {
          const right = pts[idx + 1];
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(right.x, right.y);
        }
        if (r < rows - 1) {
          const down = pts[idx + cols];
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(down.x, down.y);
        }
      }
    }
    ctx.stroke();
    ctx.restore();
  }

  // Glowing luminous particles transitioning from cool cyan order to warm amber energy
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  pts.forEach((p, idx) => {
    const hot = entropy > 0.4 && idx % 3 === 0;
    const rad = 2.0 + p.energy * 2.4 + state.beatPulse * 0.8;
    ctx.fillStyle = hexToRgba(hot ? state.secondaryHex : state.accentHex, 0.72);
    ctx.beginPath();
    ctx.arc(p.x, p.y, rad, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.restore();
}

function drawAtmosphericBokeh(
  ctx: CanvasRenderingContext2D,
  state: ContinuousWorldState,
  w: number,
  h: number,
  unit: number
): void {
  const rng = createSeededRandom(6140);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 18; i++) {
    const bx = rng() * w;
    const by = rng() * h;
    const px = ((bx + state.globalTime * (rng() - 0.5) * 12) % w + w) % w;
    const py = ((by - state.globalTime * (4 + rng() * 10)) % h + h) % h;
    const r = unit * (0.012 + rng() * 0.032);
    const g = ctx.createRadialGradient(px, py, 0, px, py, r);
    g.addColorStop(0, hexToRgba(i % 2 === 0 ? state.accentHex : state.secondaryHex, 0.09));
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Gentle cinema edge vignette
  const vig = ctx.createRadialGradient(w * 0.5, h * 0.48, unit * 0.34, w * 0.5, h * 0.5, Math.max(w, h) * 0.78);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(0,0,0,0.52)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);
}

function lightenHex(hex: string, amount: number): string {
  const clean = (hex || '').replace('#', '');
  if (clean.length !== 6) return '#0F172A';
  const r = Math.min(255, parseInt(clean.slice(0, 2), 16) + Math.round(255 * amount));
  const g = Math.min(255, parseInt(clean.slice(2, 4), 16) + Math.round(255 * amount));
  const b = Math.min(255, parseInt(clean.slice(4, 6), 16) + Math.round(255 * amount));
  return `rgb(${r},${g},${b})`;
}
