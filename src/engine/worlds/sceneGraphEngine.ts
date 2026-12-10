import { clamp01, createSeededRandom, easeInOutCubic, easeOutExpo } from '../layout';
import { hexToRgba } from '../sandbox';
import { renderCosmic3DWorld } from './threeCosmicWorld';
import { springEase, type ContinuousWorldState } from './worldState';
import type {
  ScenePrimitiveLayer,
  SceneVisualEvent,
  VibeScene,
  VisualPrimitiveId,
} from '../../types/vibe';

export interface VisualPrimitiveMeta {
  id: VisualPrimitiveId;
  name: string;
  category: 'physics' | 'space' | 'humanist' | 'data';
  description: string;
}

export const VISUAL_PRIMITIVE_CATALOG: Record<VisualPrimitiveId, VisualPrimitiveMeta> = {
  'metric-counter': {
    id: 'metric-counter',
    name: '巨幕数字对比',
    category: 'data',
    description: '高冲击力数字/倍数/重量/年份与具象类比锚点（如 0.002克、×100万、30吨≈5头大象）',
  },
  'scale-comparison': {
    id: 'scale-comparison',
    name: '悬殊体量/天平对比',
    category: 'data',
    description: '微尘与巨物的体量对比、堆叠放大或倾斜天平',
  },
  'snowflake-crystal': {
    id: 'snowflake-crystal',
    name: '分形结晶生长',
    category: 'physics',
    description: '六角雪花/冰晶/微观晶体分形生长与缓慢旋浮',
  },
  'gravity-particles': {
    id: 'gravity-particles',
    name: '定向粒子流/群聚',
    category: 'physics',
    description: '降雪、流沙倾泻、水流、资金流、群体汇聚或四散爆发',
  },
  'catenary-tension': {
    id: 'catenary-tension',
    name: '悬链受压形变',
    category: 'physics',
    description: '导线/桥梁/绳索在负载累积下弯曲、结冰、风振与热点发光',
  },
  'fracture-burst': {
    id: 'fracture-burst',
    name: '临界崩裂/冲击波',
    category: 'physics',
    description: '瞬间断裂、结构坍塌、光爆碎片与冲击波扩散',
  },
  'fluid-plume': {
    id: 'fluid-plume',
    name: '热液/烟雾羽流',
    category: 'physics',
    description: '深海热泉、气体扩散、情绪雾气或能量上升翻涌',
  },
  'spline-trajectory': {
    id: 'spline-trajectory',
    name: '发光轨迹曲线',
    category: 'space',
    description: '人生曲线、历史拐点、指数增长曲线与流光节点推进',
  },
  'lightcone-cosmos': {
    id: 'lightcone-cosmos',
    name: '3D 光锥与星海',
    category: 'space',
    description: 'Three.js 真 3D 相对论光锥、旋转银河与拉远宇宙尺度',
  },
  'orbital-gravity': {
    id: 'orbital-gravity',
    name: '轨道引力场',
    category: 'space',
    description: '中心恒星/核心系统与多层行星环、引力捕获运转',
  },
  'network-pulse': {
    id: 'network-pulse',
    name: '节点网络与信号脉冲',
    category: 'space',
    description: '全球贸易航线、神经网络、免疫信号传递、信息级联扩散',
  },
  'ripple-wave': {
    id: 'ripple-wave',
    name: '涟漪共振波',
    category: 'humanist',
    description: '蝴蝶效应、心理共鸣、声波扩散与渐进影响圈',
  },
  'ink-presence': {
    id: 'ink-presence',
    name: '极简人物/主体意象',
    category: 'humanist',
    description: '手绘墨圈代表人与人、阵营对立、防线屏障或彼此靠近',
  },
  'connection-bridge': {
    id: 'connection-bridge',
    name: '连接弧桥与互动传递',
    category: 'humanist',
    description: '跨越隔阂的小小求助弧线、信任桥梁、借书/交换信物瞬间',
  },
};

export const VISUAL_PRIMITIVE_LIST: VisualPrimitiveMeta[] = Object.values(
  VISUAL_PRIMITIVE_CATALOG
);

export const VISUAL_EVENT_LABELS: Record<SceneVisualEvent, string> = {
  appear: '初现聚焦',
  accumulate: '层层累积',
  'zoom-out': '镜头拉远',
  'zoom-in': '微观推进',
  accelerate: '剧烈加速',
  snap: '临界断裂',
  connect: '跨越连接',
  dissolve: '隔阂消融',
  reveal: '全景升华',
};

const VALID_PRIMITIVE_SET = new Set<string>(Object.keys(VISUAL_PRIMITIVE_CATALOG));
const VALID_EVENT_SET = new Set<string>(Object.keys(VISUAL_EVENT_LABELS));

export function normalizeVisualEvent(raw?: string): SceneVisualEvent {
  if (raw && VALID_EVENT_SET.has(raw)) return raw as SceneVisualEvent;
  return 'appear';
}

export function normalizePrimitiveId(raw?: string): VisualPrimitiveId {
  if (raw && VALID_PRIMITIVE_SET.has(raw)) return raw as VisualPrimitiveId;
  const s = (raw || '').toLowerCase();
  if (s.includes('metric') || s.includes('number') || s.includes('count')) return 'metric-counter';
  if (s.includes('snow') || s.includes('crystal') || s.includes('ice')) return 'snowflake-crystal';
  if (s.includes('catenary') || s.includes('cable') || s.includes('wire') || s.includes('bend'))
    return 'catenary-tension';
  if (s.includes('fracture') || s.includes('snap') || s.includes('break') || s.includes('burst'))
    return 'fracture-burst';
  if (s.includes('scale') || s.includes('balance') || s.includes('compare') || s.includes('weight'))
    return 'scale-comparison';
  if (s.includes('lightcone') || s.includes('galaxy') || s.includes('cosmos'))
    return 'lightcone-cosmos';
  if (s.includes('orbit') || s.includes('planet') || s.includes('gravity')) return 'orbital-gravity';
  if (s.includes('network') || s.includes('graph') || s.includes('node') || s.includes('trade'))
    return 'network-pulse';
  if (s.includes('spline') || s.includes('curve') || s.includes('path') || s.includes('line'))
    return 'spline-trajectory';
  if (s.includes('bridge') || s.includes('arc') || s.includes('connect')) return 'connection-bridge';
  if (s.includes('ink') || s.includes('figure') || s.includes('person') || s.includes('human'))
    return 'ink-presence';
  if (s.includes('ripple') || s.includes('wave') || s.includes('echo')) return 'ripple-wave';
  if (s.includes('plume') || s.includes('smoke') || s.includes('fluid') || s.includes('ocean'))
    return 'fluid-plume';
  return 'gravity-particles';
}

export function normalizeSceneVisualLayers(
  rawLayers?: Array<Partial<ScenePrimitiveLayer>>
): ScenePrimitiveLayer[] {
  if (!Array.isArray(rawLayers) || rawLayers.length === 0) return [];
  return rawLayers.slice(0, 3).map((layer, idx) => ({
    primitive: normalizePrimitiveId(layer.primitive),
    role:
      layer.role === 'backdrop' || layer.role === 'hero' || layer.role === 'accent'
        ? layer.role
        : idx === 0
          ? 'hero'
          : 'accent',
    intensity:
      typeof layer.intensity === 'number' && Number.isFinite(layer.intensity)
        ? clamp01(layer.intensity)
        : 0.82,
    colorRole:
      layer.colorRole === 'accent' ||
      layer.colorRole === 'secondary' ||
      layer.colorRole === 'neutral' ||
      layer.colorRole === 'danger'
        ? layer.colorRole
        : idx === 0
          ? 'accent'
          : 'secondary',
    label: typeof layer.label === 'string' ? layer.label.trim().slice(0, 18) : undefined,
    secondaryLabel:
      typeof layer.secondaryLabel === 'string'
        ? layer.secondaryLabel.trim().slice(0, 24)
        : undefined,
    count:
      typeof layer.count === 'number' && Number.isFinite(layer.count)
        ? Math.max(1, Math.min(100, layer.count))
        : undefined,
    direction:
      layer.direction === 'down' ||
      layer.direction === 'up' ||
      layer.direction === 'converge' ||
      layer.direction === 'scatter' ||
      layer.direction === 'left-to-right'
        ? layer.direction
        : undefined,
    tension:
      typeof layer.tension === 'number' && Number.isFinite(layer.tension)
        ? clamp01(layer.tension)
        : undefined,
  }));
}

/**
 * Checks whether a scene uses the Composable Scene Graph.
 */
export function hasComposableSceneGraph(scene?: VibeScene): boolean {
  return Boolean(
    scene &&
      ((Array.isArray(scene.visualLayers) && scene.visualLayers.length > 0) ||
        Boolean(scene.metricCallout?.value))
  );
}

/**
 * Renders a complete cinema frame from a Composable Scene Graph (`scene.visualLayers` + `scene.visualEvent` + `scene.metricCallout`),
 * wrapped inside the selected Studio's lighting, depth, and polarity (`cosmic-3d`, `physical-matter`, or `editorial-humanist`).
 */
export function renderSceneGraphFrame(
  ctx: CanvasRenderingContext2D,
  state: ContinuousWorldState,
  scene: VibeScene,
  w: number,
  h: number
): void {
  const layers = normalizeSceneVisualLayers(scene.visualLayers);
  const event = normalizeVisualEvent(scene.visualEvent);
  const unit = Math.min(w, h);
  const has3DPrimitive = layers.some(
    (l) => l.primitive === 'lightcone-cosmos' || l.primitive === 'orbital-gravity'
  );

  // 1. STUDIO LIGHTING & ATMOSPHERE BACKDROP (Zero grids, zero HUD)
  if (has3DPrimitive && !state.isLight) {
    const threeMotif = layers.some((l) => l.primitive === 'lightcone-cosmos')
      ? 'life-lightcone'
      : 'orbital-cosmos';
    renderCosmic3DWorld(
      ctx,
      {
        ...state,
        visualWorld: 'cosmic-3d',
        visualMotif: threeMotif,
      },
      w,
      h
    );
  } else {
    renderStudioBackdrop(ctx, state, event, w, h, unit);
  }

  // 2. SORT LAYERS BY DEPTH (backdrop -> hero -> accent)
  const roleOrder: Record<string, number> = { backdrop: 0, hero: 1, accent: 2 };
  const sortedLayers = [...layers].sort(
    (a, b) => (roleOrder[a.role ?? 'hero'] ?? 1) - (roleOrder[b.role ?? 'hero'] ?? 1)
  );

  // Shift visual hero center slightly upward when single-line cinema subtitle sits in lower third
  const cx = w * 0.5;
  const cy = h * 0.42;

  // 3. COMPOSITE EACH PRIMITIVE LAYER
  for (let i = 0; i < sortedLayers.length; i++) {
    const layer = sortedLayers[i];
    // Skip re-drawing lightcone-cosmos if Three.js 3D already rendered it as the live backdrop
    if (has3DPrimitive && !state.isLight && layer.primitive === 'lightcone-cosmos') {
      continue;
    }
    const layerColor = resolveLayerColor(layer.colorRole, state);
    const layerSeed = (state.sceneIndex + 1) * 131 + i * 37 + layer.primitive.length * 19;

    ctx.save();
    renderSinglePrimitive(
      ctx,
      layer,
      event,
      state,
      { w, h, cx, cy, unit, color: layerColor, seed: layerSeed }
    );
    ctx.restore();
  }

  // 4. OPTIONAL KINETIC HERO METRIC CALLOUT (e.g. "0.002 克" / "×100万" / "30 吨")
  if (scene.metricCallout?.value && !layers.some((l) => l.primitive === 'metric-counter')) {
    const hasBusyCenterHero = layers.some(
      (l) =>
        l.primitive === 'scale-comparison' ||
        l.primitive === 'catenary-tension' ||
        l.primitive === 'ink-presence'
    );
    ctx.save();
    renderMetricCounterPrimitive(
      ctx,
      {
        primitive: 'metric-counter',
        role: 'accent',
        intensity: hasBusyCenterHero ? 0.92 : 0.95,
        label: `${scene.metricCallout.value}${scene.metricCallout.unit ? ` ${scene.metricCallout.unit}` : ''}`,
        secondaryLabel: scene.metricCallout.note,
      },
      event,
      state,
      {
        w,
        h,
        cx,
        cy: hasBusyCenterHero ? h * 0.22 : h * 0.40,
        unit: hasBusyCenterHero ? unit * 0.72 : unit,
        color: state.accentHex,
        seed: 901,
      }
    );
    ctx.restore();
  }
}

function resolveLayerColor(
  colorRole: ScenePrimitiveLayer['colorRole'],
  state: ContinuousWorldState
): string {
  if (colorRole === 'danger') return state.isLight ? '#B91C1C' : '#F97316';
  if (colorRole === 'secondary') return state.secondaryHex;
  if (colorRole === 'neutral') return state.isLight ? '#44403C' : '#CBD5E1';
  return state.accentHex;
}

/**
 * Renders only the clean studio lighting & atmosphere backdrop (zero competing generic primitives)
 * so per-beat AI-authored `drawCode` owns the hero visual stage at 100% clarity.
 */
export function renderStudioAtmosphereBackdrop(
  ctx: CanvasRenderingContext2D,
  state: ContinuousWorldState,
  scene: VibeScene,
  w: number,
  h: number
): void {
  const unit = Math.min(w, h);
  const event = normalizeVisualEvent(scene.visualEvent);
  renderStudioBackdrop(ctx, state, event, w, h, unit);

  if (scene.metricCallout?.value) {
    ctx.save();
    renderMetricCounterPrimitive(
      ctx,
      {
        primitive: 'metric-counter',
        role: 'accent',
        intensity: 0.92,
        label: `${scene.metricCallout.value}${scene.metricCallout.unit ? ` ${scene.metricCallout.unit}` : ''}`,
        secondaryLabel: scene.metricCallout.note,
      },
      event,
      state,
      {
        w,
        h,
        cx: w * 0.5,
        cy: h * 0.19,
        unit: unit * 0.64,
        color: state.accentHex,
        seed: 901,
      }
    );
    ctx.restore();
  }
}

function renderStudioBackdrop(
  ctx: CanvasRenderingContext2D,
  state: ContinuousWorldState,
  event: SceneVisualEvent,
  w: number,
  h: number,
  unit: number
): void {
  if (state.isLight) {
    // Editorial Humanist Studio: Warm Museum Archival Paper + Subtle Fiber Grain
    const grad = ctx.createRadialGradient(w * 0.5, h * 0.36, unit * 0.08, w * 0.5, h * 0.5, Math.max(w, h) * 0.85);
    grad.addColorStop(0, '#F8F4EC');
    grad.addColorStop(0.62, '#F2ECE0');
    grad.addColorStop(1, '#E6DEC9');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Deterministic subtle organic paper texture flecks
    const rng = createSeededRandom(4021);
    ctx.fillStyle = 'rgba(87, 74, 58, 0.045)';
    for (let i = 0; i < 160; i++) {
      const gx = rng() * w;
      const gy = rng() * h;
      const gw = 1 + rng() * 2.2;
      ctx.fillRect(gx, gy, gw, 1);
    }
    return;
  }

  // Dark Volumetric / Physical Optical Studio
  const bgGrad = ctx.createRadialGradient(
    w * 0.5,
    h * 0.40,
    unit * 0.04,
    w * 0.5,
    h * 0.48,
    Math.max(w, h) * 0.84
  );
  if (state.visualWorld === 'cosmic-3d') {
    bgGrad.addColorStop(0, '#10182E');
    bgGrad.addColorStop(0.55, '#070B16');
    bgGrad.addColorStop(1, '#03050A');
  } else {
    bgGrad.addColorStop(0, '#0D1729');
    bgGrad.addColorStop(0.58, '#070C17');
    bgGrad.addColorStop(1, '#03050B');
  }
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, w, h);

  // Event-reactive soft atmospheric bloom (warmer glow on snap / accelerate)
  const glowColor =
    event === 'snap' || event === 'accelerate' ? '#F97316' : state.accentHex;
  const glowAlpha = event === 'snap' ? 0.16 : 0.10 + state.beatPulse * 0.04;
  const bloom = ctx.createRadialGradient(w * 0.5, h * 0.42, 0, w * 0.5, h * 0.42, unit * 0.55);
  bloom.addColorStop(0, hexToRgba(glowColor, glowAlpha));
  bloom.addColorStop(0.55, hexToRgba(state.secondaryHex, 0.045));
  bloom.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = bloom;
  ctx.fillRect(0, 0, w, h);
}

interface PrimitiveDrawEnv {
  w: number;
  h: number;
  cx: number;
  cy: number;
  unit: number;
  color: string;
  seed: number;
}

function renderSinglePrimitive(
  ctx: CanvasRenderingContext2D,
  layer: ScenePrimitiveLayer,
  event: SceneVisualEvent,
  state: ContinuousWorldState,
  env: PrimitiveDrawEnv
): void {
  switch (layer.primitive) {
    case 'metric-counter':
      renderMetricCounterPrimitive(ctx, layer, event, state, env);
      break;
    case 'snowflake-crystal':
      renderSnowflakeCrystalPrimitive(ctx, layer, event, state, env);
      break;
    case 'gravity-particles':
      renderGravityParticlesPrimitive(ctx, layer, event, state, env);
      break;
    case 'catenary-tension':
      renderCatenaryTensionPrimitive(ctx, layer, event, state, env);
      break;
    case 'fracture-burst':
      renderFractureBurstPrimitive(ctx, layer, event, state, env);
      break;
    case 'scale-comparison':
      renderScaleComparisonPrimitive(ctx, layer, event, state, env);
      break;
    case 'spline-trajectory':
      renderSplineTrajectoryPrimitive(ctx, layer, event, state, env);
      break;
    case 'lightcone-cosmos':
      renderLightconeOverlayPrimitive(ctx, layer, event, state, env);
      break;
    case 'network-pulse':
      renderNetworkPulsePrimitive(ctx, layer, event, state, env);
      break;
    case 'orbital-gravity':
      renderOrbitalGravityPrimitive(ctx, layer, event, state, env);
      break;
    case 'ripple-wave':
      renderRippleWavePrimitive(ctx, layer, event, state, env);
      break;
    case 'ink-presence':
      renderInkPresencePrimitive(ctx, layer, event, state, env);
      break;
    case 'connection-bridge':
      renderConnectionBridgePrimitive(ctx, layer, event, state, env);
      break;
    case 'fluid-plume':
      renderFluidPlumePrimitive(ctx, layer, event, state, env);
      break;
  }
}

/* ============================================================================
 * 1. METRIC COUNTER — Giant Cinema Number & Relatable Comparison Anchor
 * ========================================================================== */
function renderMetricCounterPrimitive(
  ctx: CanvasRenderingContext2D,
  layer: ScenePrimitiveLayer,
  event: SceneVisualEvent,
  state: ContinuousWorldState,
  env: PrimitiveDrawEnv
): void {
  const { cx, cy, unit, color } = env;
  const label = layer.label || '100%';
  const enter = springEase(clamp01(state.localTime / 0.55));
  const pulse = 1 + state.beatPulse * 0.03;
  const scale = (event === 'zoom-in' ? 0.85 + state.sceneProgress * 0.28 : 0.88 + enter * 0.12) * pulse;

  ctx.save();
  ctx.translate(cx, cy - unit * 0.02);
  ctx.scale(scale, scale);
  ctx.globalAlpha = clamp01(enter * 1.15) * (layer.intensity ?? 0.95);

  // Luminous radial halo behind big number
  const halo = ctx.createRadialGradient(0, 0, unit * 0.02, 0, 0, unit * 0.34);
  halo.addColorStop(0, hexToRgba(color, state.isLight ? 0.14 : 0.24));
  halo.addColorStop(1, hexToRgba(color, 0));
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, 0, unit * 0.34, 0, Math.PI * 2);
  ctx.fill();

  const fontSize = Math.round(unit * (label.length > 7 ? 0.125 : 0.165));
  ctx.font = state.isLight
    ? `700 ${fontSize}px "Noto Serif SC", "Plus Jakarta Sans", serif`
    : `800 ${fontSize}px "Plus Jakarta Sans", "JetBrains Mono", "PingFang SC", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (!state.isLight) {
    ctx.shadowColor = hexToRgba(color, 0.55);
    ctx.shadowBlur = 28;
  }
  ctx.fillStyle = state.isLight ? '#1C1917' : '#F8FAFC';
  ctx.fillText(label, 0, 0);

  // Subtle accent hairline underline
  const textW = Math.min(unit * 0.65, ctx.measureText(label).width);
  ctx.shadowBlur = 0;
  ctx.strokeStyle = hexToRgba(color, 0.82);
  ctx.lineWidth = Math.max(2, unit * 0.0045);
  ctx.beginPath();
  ctx.moveTo(-textW * 0.42 * enter, fontSize * 0.56);
  ctx.lineTo(textW * 0.42 * enter, fontSize * 0.56);
  ctx.stroke();

  if (layer.secondaryLabel) {
    const noteSize = Math.max(15, Math.round(unit * 0.032));
    ctx.font = `500 ${noteSize}px "DM Sans", "PingFang SC", sans-serif`;
    ctx.fillStyle = state.isLight ? color : hexToRgba(color, 0.95);
    ctx.fillText(layer.secondaryLabel, 0, fontSize * 0.56 + noteSize * 1.15);
  }
  ctx.restore();
}

/* ============================================================================
 * 2. SNOWFLAKE CRYSTAL — Recursive 6-Fold Dendritic Ice / Crystal Growth
 * ========================================================================== */
function renderSnowflakeCrystalPrimitive(
  ctx: CanvasRenderingContext2D,
  layer: ScenePrimitiveLayer,
  event: SceneVisualEvent,
  state: ContinuousWorldState,
  env: PrimitiveDrawEnv
): void {
  const { cx, cy, unit, color } = env;
  const grow = easeOutExpo(clamp01(state.sceneProgress * 1.45 + 0.25));
  const zoomScale =
    event === 'zoom-out'
      ? 1.15 - state.sceneProgress * 0.62
      : event === 'zoom-in'
        ? 0.72 + state.sceneProgress * 0.55
        : 1.0;
  const radius = unit * 0.24 * grow * zoomScale * (layer.role === 'backdrop' ? 0.85 : 1);
  const alpha = (layer.intensity ?? 0.9) * (layer.role === 'backdrop' ? 0.32 : 0.95);

  ctx.save();
  ctx.translate(cx, cy - unit * 0.02);
  ctx.rotate(state.globalTime * 0.14 + state.sceneIndex * 0.35);
  ctx.globalAlpha = alpha;

  const halo = ctx.createRadialGradient(0, 0, 0, 0, 0, radius * 1.45);
  halo.addColorStop(0, hexToRgba(color, state.isLight ? 0.16 : 0.28));
  halo.addColorStop(1, hexToRgba(color, 0));
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 1.45, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = state.isLight ? hexToRgba('#1E3A5F', 0.85) : hexToRgba('#E0F2FE', 0.92);
  ctx.lineCap = 'round';

  for (let arm = 0; arm < 6; arm++) {
    ctx.save();
    ctx.rotate((arm * Math.PI) / 3);
    ctx.lineWidth = Math.max(1.4, unit * 0.0036);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -radius);
    ctx.stroke();

    const branches = [0.34, 0.58, 0.8];
    for (let b = 0; b < branches.length; b++) {
      const by = -radius * branches[b];
      const blen = radius * (0.34 - b * 0.075);
      ctx.lineWidth = Math.max(1.0, unit * 0.0023);
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(0, by);
        ctx.lineTo(side * Math.sin(Math.PI / 3) * blen, by - Math.cos(Math.PI / 3) * blen);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // Hexagonal ice core
  ctx.beginPath();
  for (let i = 0; i <= 6; i++) {
    const a = (i * Math.PI) / 3;
    const rCore = radius * 0.22;
    if (i === 0) ctx.moveTo(Math.cos(a) * rCore, Math.sin(a) * rCore);
    else ctx.lineTo(Math.cos(a) * rCore, Math.sin(a) * rCore);
  }
  ctx.strokeStyle = hexToRgba(color, 0.85);
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.restore();
}

/* ============================================================================
 * 3. GRAVITY PARTICLES — Snowfall, Pouring Sand, Flow, Swarm Convergence
 * ========================================================================== */
function renderGravityParticlesPrimitive(
  ctx: CanvasRenderingContext2D,
  layer: ScenePrimitiveLayer,
  event: SceneVisualEvent,
  state: ContinuousWorldState,
  env: PrimitiveDrawEnv
): void {
  const { w, h, cx, cy, unit, color, seed } = env;
  const rng = createSeededRandom(seed);
  const density = layer.count ? Math.round(60 + layer.count * 2.2) : 140;
  const count = Math.min(260, Math.max(45, density));
  const dir = layer.direction ?? (event === 'snap' ? 'scatter' : event === 'connect' ? 'converge' : 'down');
  const speedBoost = event === 'accelerate' ? 2.1 : event === 'accumulate' ? 1.45 : 1.0;
  const t = state.globalTime * speedBoost;
  const alphaBase = (layer.intensity ?? 0.8) * (layer.role === 'backdrop' ? 0.55 : 0.9);

  ctx.save();
  if (!state.isLight) ctx.globalCompositeOperation = 'lighter';

  for (let i = 0; i < count; i++) {
    const u0 = rng();
    const v0 = rng();
    const depth = 0.3 + rng() * 0.7;
    const size = unit * (0.0022 + depth * 0.0052);
    let px = 0;
    let py = 0;

    if (dir === 'down') {
      const drift = Math.sin(t * (0.6 + depth) + i) * unit * 0.025;
      px = ((u0 * w + drift + t * 18 * depth) % w + w) % w;
      py = ((v0 * h + t * (55 + depth * 115)) % h + h) % h;
    } else if (dir === 'up') {
      const drift = Math.sin(t * 0.9 + i * 1.3) * unit * 0.022;
      px = ((u0 * w + drift) % w + w) % w;
      py = ((v0 * h - t * (48 + depth * 95)) % h + h) % h;
    } else if (dir === 'left-to-right') {
      px = ((u0 * w + t * (85 + depth * 130)) % w + w) % w;
      py = h * (0.18 + v0 * 0.52) + Math.sin(px * 0.012 + i) * unit * 0.025;
    } else if (dir === 'converge') {
      const angle = u0 * Math.PI * 2 + t * 0.22 * depth;
      const dist = unit * (0.48 - easeInOutCubic(state.sceneProgress) * 0.34) * (0.35 + v0 * 0.85);
      px = cx + Math.cos(angle) * dist;
      py = cy + Math.sin(angle) * dist * 0.72;
    } else {
      // scatter
      const angle = u0 * Math.PI * 2;
      const dist = unit * (0.04 + easeOutExpo(state.sceneProgress) * 0.55) * (0.3 + v0 * 0.9);
      px = cx + Math.cos(angle) * dist;
      py = cy + Math.sin(angle) * dist;
    }

    const pAlpha = alphaBase * (0.28 + depth * 0.58);
    ctx.fillStyle = hexToRgba(i % 5 === 0 ? state.secondaryHex : color, pAlpha);
    ctx.beginPath();
    ctx.arc(px, py, size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/* ============================================================================
 * 4. CATENARY TENSION — Bowed Cable / Beam Under Load + Towers + Snap
 * ========================================================================== */
function renderCatenaryTensionPrimitive(
  ctx: CanvasRenderingContext2D,
  layer: ScenePrimitiveLayer,
  event: SceneVisualEvent,
  state: ContinuousWorldState,
  env: PrimitiveDrawEnv
): void {
  const { w, h, cx, unit, color } = env;
  const tension = clamp01(layer.tension ?? state.tension ?? 0.65);
  const isSnapped = event === 'snap' && state.sceneProgress > 0.35;
  const snapProg = isSnapped ? clamp01((state.sceneProgress - 0.35) / 0.65) : 0;

  const spanW = w * 0.78;
  const leftX = cx - spanW * 0.5;
  const rightX = cx + spanW * 0.5;
  const anchorY = h * 0.28;
  const sag = unit * (0.08 + tension * 0.22 + (event === 'accumulate' ? state.sceneProgress * 0.08 : 0));
  const vib =
    event === 'accelerate' || tension > 0.75
      ? Math.sin(state.globalTime * 28) * unit * 0.008 * tension
      : 0;

  ctx.save();
  // Clean silhouette transmission pylons / structural anchors
  const towerColor = state.isLight ? 'rgba(28, 25, 23, 0.25)' : 'rgba(148, 163, 184, 0.30)';
  ctx.strokeStyle = towerColor;
  ctx.lineWidth = Math.max(1.5, unit * 0.0028);
  for (const tx of [leftX, rightX]) {
    ctx.beginPath();
    ctx.moveTo(tx - unit * 0.032, h * 0.84);
    ctx.lineTo(tx - unit * 0.006, anchorY - unit * 0.03);
    ctx.lineTo(tx + unit * 0.006, anchorY - unit * 0.03);
    ctx.lineTo(tx + unit * 0.032, h * 0.84);
    ctx.moveTo(tx - unit * 0.034, anchorY);
    ctx.lineTo(tx + unit * 0.034, anchorY);
    ctx.stroke();
  }

  const cableWidth = Math.max(3, unit * (0.006 + tension * 0.011));
  if (!isSnapped) {
    // Ice / load sheath
    ctx.strokeStyle = state.isLight ? 'rgba(30, 58, 95, 0.65)' : 'rgba(224, 242, 254, 0.75)';
    ctx.lineWidth = cableWidth;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(leftX, anchorY);
    ctx.quadraticCurveTo(cx, anchorY + sag * 2 + vib, rightX, anchorY);
    ctx.stroke();

    // Glowing stress core along tension apex
    const apexY = anchorY + sag + vib * 0.5;
    if (tension > 0.45) {
      const stressColor = tension > 0.72 ? '#F97316' : color;
      const glow = ctx.createRadialGradient(cx, apexY, 0, cx, apexY, unit * 0.16);
      glow.addColorStop(0, hexToRgba(stressColor, 0.52 * tension));
      glow.addColorStop(1, hexToRgba(stressColor, 0));
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, apexY, unit * 0.16, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = hexToRgba(stressColor, 0.92);
      ctx.lineWidth = Math.max(1.8, cableWidth * 0.34);
      ctx.beginPath();
      ctx.moveTo(leftX + spanW * 0.18, anchorY + sag * 0.55);
      ctx.quadraticCurveTo(cx, anchorY + sag * 2 + vib, rightX - spanW * 0.18, anchorY + sag * 0.55);
      ctx.stroke();
    }
  } else {
    // Recoiling snapped halves whipping outward & downward!
    const whip = easeOutExpo(snapProg);
    ctx.strokeStyle = state.isLight ? '#1C1917' : '#E0F2FE';
    ctx.lineWidth = cableWidth * 0.75;
    ctx.lineCap = 'round';

    ctx.beginPath();
    ctx.moveTo(leftX, anchorY);
    ctx.quadraticCurveTo(
      leftX + spanW * 0.18,
      anchorY + sag * (1.2 + whip * 0.7),
      leftX + spanW * (0.42 - whip * 0.24),
      anchorY + sag * (1.0 + whip * 1.15)
    );
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(rightX, anchorY);
    ctx.quadraticCurveTo(
      rightX - spanW * 0.18,
      anchorY + sag * (1.2 + whip * 0.7),
      rightX - spanW * (0.42 - whip * 0.24),
      anchorY + sag * (1.0 + whip * 1.15)
    );
    ctx.stroke();
  }
  ctx.restore();
}

/* ============================================================================
 * 5. FRACTURE BURST — Structural Snap Shockwave & Flying Shards
 * ========================================================================== */
function renderFractureBurstPrimitive(
  ctx: CanvasRenderingContext2D,
  layer: ScenePrimitiveLayer,
  _event: SceneVisualEvent,
  state: ContinuousWorldState,
  env: PrimitiveDrawEnv
): void {
  const { cx, cy, unit, color, seed } = env;
  const rng = createSeededRandom(seed + 77);
  const prog = easeOutExpo(clamp01(state.sceneProgress * 1.15));
  const fade = clamp01(1 - state.sceneProgress * 0.55);

  ctx.save();
  // Shockwave rings
  for (let r = 0; r < 2; r++) {
    const rad = unit * (0.04 + prog * (0.34 + r * 0.14));
    ctx.strokeStyle = hexToRgba(r === 0 ? '#F97316' : color, 0.55 * fade * (1 - r * 0.35));
    ctx.lineWidth = Math.max(1.2, (3.2 - r * 1.2) * fade);
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Radiant spark core
  const core = ctx.createRadialGradient(cx, cy, 0, cx, cy, unit * 0.24 * (1 - prog * 0.35));
  core.addColorStop(0, hexToRgba('#FFF7ED', 0.82 * fade));
  core.addColorStop(0.35, hexToRgba('#F97316', 0.45 * fade));
  core.addColorStop(1, 'rgba(249, 115, 22, 0)');
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(cx, cy, unit * 0.24, 0, Math.PI * 2);
  ctx.fill();

  // Flying kinetic shards
  const shardCount = 46;
  for (let i = 0; i < shardCount; i++) {
    const a = rng() * Math.PI * 2;
    const speed = 0.12 + rng() * 0.38;
    const dist = unit * speed * prog;
    const sx = cx + Math.cos(a) * dist;
    const sy = cy + Math.sin(a) * dist + prog * prog * unit * 0.09;
    const len = unit * (0.008 + rng() * 0.024) * (1 - prog * 0.35);

    ctx.strokeStyle = hexToRgba(i % 3 === 0 ? '#F97316' : color, (0.4 + rng() * 0.55) * fade);
    ctx.lineWidth = Math.max(1.2, unit * 0.003);
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx - Math.cos(a) * len, sy - Math.sin(a) * len);
    ctx.stroke();
  }
  ctx.restore();
}

/* ============================================================================
 * 6. SCALE COMPARISON — Tiny Dot vs Monolithic Weight / Tilting Fulcrum
 * ========================================================================== */
function renderScaleComparisonPrimitive(
  ctx: CanvasRenderingContext2D,
  layer: ScenePrimitiveLayer,
  event: SceneVisualEvent,
  state: ContinuousWorldState,
  env: PrimitiveDrawEnv
): void {
  const { cx, cy, unit, color } = env;
  const prog = springEase(clamp01(state.sceneProgress * 1.3));
  const tension = clamp01(layer.tension ?? state.tension ?? 0.72);
  const tilt = (event === 'snap' ? 0.34 : 0.22 * tension) * prog;
  const beamW = unit * 0.56;

  ctx.save();
  ctx.translate(cx, cy + unit * 0.03);

  // Fulcrum triangle
  ctx.fillStyle = state.isLight ? 'rgba(28, 25, 23, 0.24)' : 'rgba(148, 163, 184, 0.32)';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-unit * 0.03, unit * 0.06);
  ctx.lineTo(unit * 0.03, unit * 0.06);
  ctx.closePath();
  ctx.fill();

  // Tilting balance beam
  ctx.rotate(tilt);
  ctx.strokeStyle = state.isLight ? '#1C1917' : 'rgba(241, 245, 249, 0.82)';
  ctx.lineWidth = Math.max(2.2, unit * 0.0045);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-beamW * 0.5, 0);
  ctx.lineTo(beamW * 0.5, 0);
  ctx.stroke();

  // Left: Tiny glowing micro unit
  const lx = -beamW * 0.38;
  ctx.fillStyle = state.secondaryHex;
  ctx.beginPath();
  ctx.arc(lx, -unit * 0.025, unit * 0.015, 0, Math.PI * 2);
  ctx.fill();

  // Right: Stacked massive glowing weight blocks
  const rx = beamW * 0.36;
  const blockCount = Math.max(3, Math.min(7, Math.round(3 + tension * 4)));
  const bw = unit * 0.11;
  const bh = unit * 0.024;
  for (let b = 0; b < blockCount; b++) {
    const bReveal = clamp01(prog * blockCount - b);
    if (bReveal <= 0) continue;
    const by = -unit * 0.012 - b * (bh + 4) - (1 - bReveal) * unit * 0.05;
    ctx.fillStyle = hexToRgba(color, (0.35 + (b / blockCount) * 0.55) * bReveal);
    ctx.fillRect(rx - bw * 0.5, by - bh, bw, bh);
  }

  ctx.restore();

  if (layer.label || layer.secondaryLabel) {
    ctx.save();
    ctx.textAlign = 'center';
    const fontSize = Math.max(12, Math.min(20, Math.round(unit * 0.024)));
    ctx.font = `600 ${fontSize}px "DM Sans", "PingFang SC", sans-serif`;
    const maxLabelW = beamW * 0.44;
    const labelY = cy - unit * 0.17;
    if (layer.label) {
      const leftText = layer.label.length > 10 ? `${layer.label.slice(0, 9)}…` : layer.label;
      ctx.fillStyle = state.isLight ? '#57534E' : 'rgba(203, 213, 225, 0.88)';
      ctx.fillText(leftText, cx - beamW * 0.36, labelY, maxLabelW);
    }
    if (layer.secondaryLabel) {
      const rightText =
        layer.secondaryLabel.length > 10
          ? `${layer.secondaryLabel.slice(0, 9)}…`
          : layer.secondaryLabel;
      ctx.fillStyle = color;
      ctx.fillText(rightText, cx + beamW * 0.36, labelY, maxLabelW);
    }
    ctx.restore();
  }
}

/* ============================================================================
 * 7. SPLINE TRAJECTORY — Glowing Life / Growth / History Curve + Moving Spark
 * ========================================================================== */
function renderSplineTrajectoryPrimitive(
  ctx: CanvasRenderingContext2D,
  layer: ScenePrimitiveLayer,
  event: SceneVisualEvent,
  state: ContinuousWorldState,
  env: PrimitiveDrawEnv
): void {
  const { w, cy, unit, color } = env;
  const spanW = w * 0.74;
  const startX = (w - spanW) * 0.5;
  const amp = unit * (event === 'zoom-out' ? 0.14 - state.sceneProgress * 0.06 : 0.13);
  const drawFrac = event === 'appear' ? clamp01(0.25 + state.sceneProgress * 0.75) : 1.0;

  const pts: Array<[number, number]> = [];
  const samples = 64;
  for (let i = 0; i <= samples; i++) {
    const f = (i / samples) * drawFrac;
    const px = startX + f * spanW;
    const py =
      cy +
      Math.sin(f * Math.PI * 2.6 + state.worldStage * 2.2) * amp * (1 - f * 0.25) -
      (f - 0.5) * unit * 0.12;
    pts.push([px, py]);
  }

  ctx.save();
  // Soft glow pass
  if (!state.isLight) {
    ctx.strokeStyle = hexToRgba(color, 0.26);
    ctx.lineWidth = Math.max(8, unit * 0.018);
    ctx.lineCap = 'round';
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.stroke();
  }

  // Crisp core curve
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(2.4, unit * 0.005);
  ctx.lineCap = 'round';
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.stroke();

  // Leading luminous spark
  const head = pts[pts.length - 1];
  if (head) {
    const glow = ctx.createRadialGradient(head[0], head[1], 0, head[0], head[1], unit * 0.06);
    glow.addColorStop(0, state.isLight ? hexToRgba(color, 0.65) : '#FFFBEB');
    glow.addColorStop(0.4, hexToRgba(color, 0.45));
    glow.addColorStop(1, hexToRgba(color, 0));
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(head[0], head[1], unit * 0.06, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = state.isLight ? color : '#FFFFFF';
    ctx.beginPath();
    ctx.arc(head[0], head[1], unit * 0.009, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/* ============================================================================
 * 8. LIGHTCONE OVERLAY (for light paper / accent fallback)
 * ========================================================================== */
function renderLightconeOverlayPrimitive(
  ctx: CanvasRenderingContext2D,
  _layer: ScenePrimitiveLayer,
  _event: SceneVisualEvent,
  state: ContinuousWorldState,
  env: PrimitiveDrawEnv
): void {
  const { cx, cy, unit, color } = env;
  const coneH = unit * 0.25;
  const coneR = unit * 0.18;

  ctx.save();
  ctx.strokeStyle = hexToRgba(color, state.isLight ? 0.55 : 0.7);
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(cx - coneR, cy - coneH);
  ctx.lineTo(cx + coneR, cy + coneH);
  ctx.moveTo(cx + coneR, cy - coneH);
  ctx.lineTo(cx - coneR, cy + coneH);
  ctx.stroke();

  for (const dir of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(cx, cy + dir * coneH, coneR, coneR * 0.26, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

/* ============================================================================
 * 9. NETWORK PULSE — Supply Chain / Neural / Trade / Contagion Node Graph
 * ========================================================================== */
function renderNetworkPulsePrimitive(
  ctx: CanvasRenderingContext2D,
  layer: ScenePrimitiveLayer,
  event: SceneVisualEvent,
  state: ContinuousWorldState,
  env: PrimitiveDrawEnv
): void {
  const { cx, cy, unit, color, seed } = env;
  const rng = createSeededRandom(seed + 19);
  const nodeCount = Math.min(24, Math.max(10, Math.round((layer.count ?? 16) * 0.4 + 10)));
  const spread = unit * (event === 'zoom-out' ? 0.32 : 0.27);

  const nodes: Array<{ x: number; y: number; r: number }> = [];
  for (let i = 0; i < nodeCount; i++) {
    const a = (i / nodeCount) * Math.PI * 2 + rng() * 0.5;
    const rad = spread * (0.28 + rng() * 0.72);
    nodes.push({
      x: cx + Math.cos(a) * rad * 1.28 + Math.sin(state.globalTime * 0.7 + i) * 4,
      y: cy + Math.sin(a) * rad * 0.72 + Math.cos(state.globalTime * 0.6 + i) * 4,
      r: unit * (0.0055 + rng() * 0.006),
    });
  }

  ctx.save();
  // Connect nearby nodes & animate signal pulses along edges
  const speed = event === 'accelerate' ? 1.6 : 0.75;
  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      const dx = nodes[j].x - nodes[i].x;
      const dy = nodes[j].y - nodes[i].y;
      const d = Math.hypot(dx, dy);
      if (d < spread * 0.78) {
        ctx.strokeStyle = hexToRgba(
          state.isLight ? '#1E3A5F' : color,
          (1 - d / (spread * 0.78)) * (state.isLight ? 0.28 : 0.36)
        );
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(nodes[i].x, nodes[i].y);
        ctx.lineTo(nodes[j].x, nodes[j].y);
        ctx.stroke();

        // Moving signal packet on select edges
        if ((i + j) % 3 === 0) {
          const p = (state.globalTime * speed + (i * 0.19 + j * 0.11)) % 1;
          const sx = nodes[i].x + dx * p;
          const sy = nodes[i].y + dy * p;
          ctx.fillStyle = hexToRgba(state.accentHex, 0.92);
          ctx.beginPath();
          ctx.arc(sx, sy, unit * 0.0045, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }

  // Draw glowing nodes
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];
    ctx.fillStyle = i % 4 === 0 ? state.accentHex : color;
    ctx.beginPath();
    ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/* ============================================================================
 * 10. ORBITAL GRAVITY — Central Star / Core & Orbiting Satellites
 * ========================================================================== */
function renderOrbitalGravityPrimitive(
  ctx: CanvasRenderingContext2D,
  _layer: ScenePrimitiveLayer,
  _event: SceneVisualEvent,
  state: ContinuousWorldState,
  env: PrimitiveDrawEnv
): void {
  const { cx, cy, unit, color } = env;
  ctx.save();
  // Central glowing body
  const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, unit * 0.14);
  glow.addColorStop(0, hexToRgba(color, 0.85));
  glow.addColorStop(0.5, hexToRgba(color, 0.22));
  glow.addColorStop(1, hexToRgba(color, 0));
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(cx, cy, unit * 0.14, 0, Math.PI * 2);
  ctx.fill();

  for (let ring = 1; ring <= 3; ring++) {
    const rx = unit * (0.11 + ring * 0.085);
    const ry = rx * 0.42;
    ctx.strokeStyle = hexToRgba(state.secondaryHex, 0.34 - ring * 0.06);
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, -0.18, 0, Math.PI * 2);
    ctx.stroke();

    const a = state.globalTime * (0.95 / ring) + ring * 2.1;
    const ox = cx + Math.cos(a) * rx * Math.cos(-0.18) - Math.sin(a) * ry * Math.sin(-0.18);
    const oy = cy + Math.cos(a) * rx * Math.sin(-0.18) + Math.sin(a) * ry * Math.cos(-0.18);
    ctx.fillStyle = ring === 1 ? state.accentHex : state.secondaryHex;
    ctx.beginPath();
    ctx.arc(ox, oy, unit * 0.0085, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/* ============================================================================
 * 11. RIPPLE WAVE — Concentric Resonance / Butterfly Effect Propagation
 * ========================================================================== */
function renderRippleWavePrimitive(
  ctx: CanvasRenderingContext2D,
  layer: ScenePrimitiveLayer,
  _event: SceneVisualEvent,
  state: ContinuousWorldState,
  env: PrimitiveDrawEnv
): void {
  const { cx, cy, unit, color } = env;
  const ringCount = 5;
  ctx.save();
  for (let i = 0; i < ringCount; i++) {
    const phase = (state.globalTime * 0.38 + i / ringCount) % 1;
    const r = unit * (0.04 + phase * 0.38);
    const alpha = (1 - phase) * (layer.intensity ?? 0.85) * (state.isLight ? 0.38 : 0.52);
    ctx.strokeStyle = hexToRgba(color, alpha);
    ctx.lineWidth = Math.max(1.2, (2.6 - phase * 1.5));
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

/* ============================================================================
 * 12. INK PRESENCE — Calligraphic Entities + Optional Dissolving Barrier
 * ========================================================================== */
function renderInkPresencePrimitive(
  ctx: CanvasRenderingContext2D,
  layer: ScenePrimitiveLayer,
  event: SceneVisualEvent,
  state: ContinuousWorldState,
  env: PrimitiveDrawEnv
): void {
  const { cx, cy, unit, color, seed } = env;
  const prog = easeInOutCubic(state.sceneProgress);
  const closing = event === 'connect' || event === 'dissolve' || event === 'reveal';
  const sep = unit * (closing ? 0.23 - prog * 0.08 : 0.23);
  const r = unit * 0.056;

  ctx.save();
  // Soft watercolor / luminous halos
  for (const [px, col] of [
    [cx - sep, state.secondaryHex],
    [cx + sep, color],
  ] as Array<[number, string]>) {
    const g = ctx.createRadialGradient(px, cy, 0, px, cy, r * 2.4);
    g.addColorStop(0, hexToRgba(col, state.isLight ? 0.16 : 0.24));
    g.addColorStop(1, hexToRgba(col, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(px, cy, r * 2.4, 0, Math.PI * 2);
    ctx.fill();

    drawSmoothCalligraphicRing(
      ctx,
      px,
      cy,
      r,
      state.isLight ? '#1C1917' : '#F8FAFC',
      col,
      seed + (px < cx ? 1 : 2)
    );
  }

  // Barrier line between them (dissolves cleanly on dissolve/connect)
  const barrierAlpha =
    event === 'dissolve'
      ? clamp01(1 - prog * 1.3)
      : event === 'connect' || event === 'reveal'
        ? 0
        : 0.45;
  if (barrierAlpha > 0.02) {
    ctx.strokeStyle = state.isLight
      ? hexToRgba('#292524', barrierAlpha)
      : hexToRgba('#94A3B8', barrierAlpha);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy - unit * 0.14 * barrierAlpha);
    ctx.lineTo(cx, cy + unit * 0.14 * barrierAlpha);
    ctx.stroke();
  }
  ctx.restore();
}

function drawSmoothCalligraphicRing(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  inkHex: string,
  accentHex: string,
  seed: number
): void {
  const rng = createSeededRandom(seed);
  const phase = rng() * Math.PI * 2;
  ctx.fillStyle = hexToRgba(accentHex, 0.14);
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = inkHex;
  ctx.lineWidth = 2.1;
  ctx.beginPath();
  const steps = 64;
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const wobble = r + Math.sin(a * 2 + phase) * (r * 0.03) + Math.cos(a * 3 - phase) * (r * 0.016);
    const px = x + Math.cos(a) * wobble;
    const py = y + Math.sin(a) * wobble;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.stroke();

  ctx.fillStyle = accentHex;
  ctx.beginPath();
  ctx.arc(x, y, r * 0.22, 0, Math.PI * 2);
  ctx.fill();
}

/* ============================================================================
 * 13. CONNECTION BRIDGE — Warm Favor / Trust / Exchange Arc Between Entities
 * ========================================================================== */
function renderConnectionBridgePrimitive(
  ctx: CanvasRenderingContext2D,
  _layer: ScenePrimitiveLayer,
  _event: SceneVisualEvent,
  state: ContinuousWorldState,
  env: PrimitiveDrawEnv
): void {
  const { cx, cy, unit, color } = env;
  const sep = unit * 0.21;
  const x0 = cx - sep;
  const x1 = cx + sep;
  const ctrlY = cy - unit * 0.22;
  const drawProg = easeOutExpo(clamp01(state.sceneProgress * 1.4 + 0.15));

  ctx.save();
  ctx.strokeStyle = hexToRgba(color, 0.88);
  ctx.lineWidth = Math.max(2.2, unit * 0.0048);
  ctx.lineCap = 'round';
  ctx.beginPath();
  const steps = 40;
  for (let i = 0; i <= steps; i++) {
    const f = (i / steps) * drawProg;
    const px = (1 - f) * (1 - f) * x0 + 2 * (1 - f) * f * cx + f * f * x1;
    const py = (1 - f) * (1 - f) * cy + 2 * (1 - f) * f * ctrlY + f * f * cy;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.stroke();

  // Traveling glowing token along bridge
  const tokenT = (state.globalTime * 0.55) % 1;
  const tx = (1 - tokenT) * (1 - tokenT) * x0 + 2 * (1 - tokenT) * tokenT * cx + tokenT * tokenT * x1;
  const ty = (1 - tokenT) * (1 - tokenT) * cy + 2 * (1 - tokenT) * tokenT * ctrlY + tokenT * tokenT * cy;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(tx, ty, unit * 0.011, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/* ============================================================================
 * 14. FLUID PLUME — Hydrothermal / Heat / Diffusion Rising Volumetric Cloud
 * ========================================================================== */
function renderFluidPlumePrimitive(
  ctx: CanvasRenderingContext2D,
  layer: ScenePrimitiveLayer,
  _event: SceneVisualEvent,
  state: ContinuousWorldState,
  env: PrimitiveDrawEnv
): void {
  const { cx, h, unit, color, seed } = env;
  const rng = createSeededRandom(seed + 55);
  const puffs = 26;
  const baseY = h * 0.78;
  const t = state.globalTime * 0.55;

  ctx.save();
  for (let i = 0; i < puffs; i++) {
    const phase = (t + i / puffs + rng() * 0.2) % 1;
    const py = baseY - phase * h * 0.64;
    const sway = Math.sin(phase * 5 + i) * unit * 0.08 * phase;
    const px = cx + sway;
    const r = unit * (0.03 + phase * 0.14);
    const alpha = Math.sin(phase * Math.PI) * (layer.intensity ?? 0.8) * (state.isLight ? 0.14 : 0.22);

    const g = ctx.createRadialGradient(px, py, 0, px, py, r);
    g.addColorStop(0, hexToRgba(i % 3 === 0 ? state.secondaryHex : color, alpha));
    g.addColorStop(1, hexToRgba(color, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
