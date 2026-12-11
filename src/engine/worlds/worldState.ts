import { clamp01, easeInOutCubic, easeOutExpo, getSceneAtTime, getTotalDuration } from '../layout';
import type {
  CameraScale,
  ImpactEffect,
  SceneLayoutMode,
  SceneMoodShift,
  StudioTone,
  StyleThemeId,
  VibeProject,
  VibeScene,
  VisualMotifId,
  VisualWorldId,
} from '../../types/vibe';

export interface VisualMotifMeta {
  id: VisualMotifId;
  worldId: VisualWorldId;
  name: string;
  subtitle: string;
  referenceFeel: string;
  defaultThemeId: StyleThemeId;
  palette: [string, string, string];
}

export interface VisualWorldMeta {
  id: VisualWorldId;
  name: string;
  shortLabel: string;
  tagline: string;
  engineLabel: string;
  isLight: boolean;
  defaultMotif: VisualMotifId;
  defaultThemeId: StyleThemeId;
  palette: [string, string, string];
}

export const VISUAL_WORLD_META: Record<VisualWorldId, VisualWorldMeta> = {
  'cosmic-3d': {
    id: 'cosmic-3d',
    name: '深邃暗夜与 3D 纵深棚',
    shortLabel: '暗夜 3D 影棚',
    tagline: '高对比暗夜电影聚光与空间纵深；仅在宇宙、天体、物理时空或人生宏观尺度选题时自动开启 3D 星海与光锥',
    engineLabel: 'Dark Cinema & 3D Studio',
    isLight: false,
    defaultMotif: 'life-lightcone',
    defaultThemeId: 'obsidian-gold',
    palette: ['#05070E', '#F5C451', '#7DD3FC'],
  },
  'physical-matter': {
    id: 'physical-matter',
    name: '结构蓝图与微距光学棚',
    shortLabel: '蓝图微距光学',
    tagline: '暗底精密工程蓝图、具象分层 SVG 图解与克制光学氛围（仅在微观物理/流体力学题材启用物理粒子）',
    engineLabel: 'Blueprint & Optical Studio',
    isLight: false,
    defaultMotif: 'entropy-lattice',
    defaultThemeId: 'cyan-blueprint',
    palette: ['#060B14', '#93C5FD', '#F59E0B'],
  },
  'editorial-humanist': {
    id: 'editorial-humanist',
    name: '极简人文与手绘留白',
    shortLabel: '极简人文纸墨',
    tagline: '暖色艺术纸肌理、大留白构图、水彩墨迹隐喻与弹性排印，适合心理学、人文与商业洞察',
    engineLabel: 'Editorial Ink & Motion',
    isLight: true,
    defaultMotif: 'reciprocity-bridge',
    defaultThemeId: 'editorial-paper',
    palette: ['#F4EFE4', '#C2410C', '#1E3A5F'],
  },
};

export const VISUAL_MOTIF_META: Record<VisualMotifId, VisualMotifMeta> = {
  'life-lightcone': {
    id: 'life-lightcone',
    worldId: 'cosmic-3d',
    name: '人生曲线 × 相对论光锥',
    subtitle: '从单点光轨一路拉远至因果光锥与旋转星海',
    referenceFeel: '人生曲线→光锥星空',
    defaultThemeId: 'obsidian-gold',
    palette: ['#05070E', '#F5C451', '#60A5FA'],
  },
  'orbital-cosmos': {
    id: 'orbital-cosmos',
    worldId: 'cosmic-3d',
    name: '天体引力与文明星环',
    subtitle: '3D 立体引力场、恒星日冕与多层星环连续环绕',
    referenceFeel: 'Prometheus II / 宏观演化',
    defaultThemeId: 'obsidian-gold',
    palette: ['#05070C', '#EAB308', '#38BDF8'],
  },
  'neural-constellation': {
    id: 'neural-constellation',
    worldId: 'cosmic-3d',
    name: '3D 星图与神经脉冲网络',
    subtitle: '深空三维节点拓扑与光脉冲穿越长镜头',
    referenceFeel: '系统涌现 / 认知网络',
    defaultThemeId: 'dark-math',
    palette: ['#050812', '#60A5FA', '#F59E0B'],
  },
  'snowflake-fracture': {
    id: 'snowflake-fracture',
    worldId: 'physical-matter',
    name: '微观雪花结晶 × 受力断裂',
    subtitle: '六角树枝冰晶生长、漫天积雪压弯悬链与张力断裂',
    referenceFeel: '0.002克雪花压垮高压线',
    defaultThemeId: 'cyan-blueprint',
    palette: ['#070D17', '#BAE6FD', '#F97316'],
  },
  'flowing-sand': {
    id: 'flowing-sand',
    worldId: 'physical-matter',
    name: '指缝流沙 × 越握越散',
    subtitle: '数千金沙粒子重力倾泻，收紧压强反令流速剧增',
    referenceFeel: '握沙哲学',
    defaultThemeId: 'obsidian-gold',
    palette: ['#0A0806', '#F5C451', '#FDBA74'],
  },
  'hydrothermal-plume': {
    id: 'hydrothermal-plume',
    worldId: 'physical-matter',
    name: '深海热泉羽流与化能微光',
    subtitle: '无光深海热液翻涌、矿脉烟囱与生物萤光扩散',
    referenceFeel: '3000米深海生命机制',
    defaultThemeId: 'kinetic-pulse',
    palette: ['#030B12', '#2DD4BF', '#F59E0B'],
  },
  'entropy-lattice': {
    id: 'entropy-lattice',
    worldId: 'physical-matter',
    name: '晶格秩序 × 熵增耗散',
    subtitle: '高序对称晶格受热震荡崩解为漫天布朗流场',
    referenceFeel: '熵增定律 / 热力学',
    defaultThemeId: 'dark-math',
    palette: ['#070A12', '#38BDF8', '#FB923C'],
  },
  'reciprocity-bridge': {
    id: 'reciprocity-bridge',
    worldId: 'editorial-humanist',
    name: '微光求助 × 信任涟漪桥',
    subtitle: '暖纸水彩墨迹，一次小小求助消融隔阂并拉近距离',
    referenceFeel: '富兰克林效应',
    defaultThemeId: 'editorial-paper',
    palette: ['#F4EFE4', '#C2410C', '#1E3A5F'],
  },
  'cognitive-balance': {
    id: 'cognitive-balance',
    worldId: 'editorial-humanist',
    name: '极简天平与心理重心',
    subtitle: '大留白手绘支点、沉静砝码与失衡反转瞬间',
    referenceFeel: '心理博弈 / 认知偏差',
    defaultThemeId: 'editorial-paper',
    palette: ['#F3EDE0', '#9A3412', '#2F5D50'],
  },
  'narrative-curve': {
    id: 'narrative-curve',
    worldId: 'editorial-humanist',
    name: '手绘墨迹人生折线',
    subtitle: '宣纸长卷上的一笔墨线，在低谷与跃升处晕开印记',
    referenceFeel: '极简人文长卷',
    defaultThemeId: 'editorial-paper',
    palette: ['#F5F0E6', '#B91C1C', '#1F2937'],
  },
  'system-ripple': {
    id: 'system-ripple',
    worldId: 'editorial-humanist',
    name: '一石激起千层墨韵',
    subtitle: '微小动作在水面化作同心墨纹，改变整个系统格局',
    referenceFeel: '商业杠杆 / 蝴蝶效应',
    defaultThemeId: 'editorial-paper',
    palette: ['#F2ECE1', '#1E3A5F', '#C2410C'],
  },
};

export const VISUAL_WORLD_LIST: VisualWorldMeta[] = Object.values(VISUAL_WORLD_META);

export function getMotifsForWorld(worldId: VisualWorldId): VisualMotifMeta[] {
  return Object.values(VISUAL_MOTIF_META).filter((m) => m.worldId === worldId);
}

export function isValidVisualWorldId(val: unknown): val is VisualWorldId {
  return val === 'cosmic-3d' || val === 'physical-matter' || val === 'editorial-humanist';
}

export function isValidVisualMotifId(val: unknown): val is VisualMotifId {
  return typeof val === 'string' && Object.prototype.hasOwnProperty.call(VISUAL_MOTIF_META, val);
}

/**
 * Ensures motif always belongs to its matching world, or falls back cleanly.
 */
export function normalizeVisualWorldAndMotif(
  worldRaw: unknown,
  motifRaw: unknown,
  topicHint = '',
  themeId?: StyleThemeId
): { visualWorld: VisualWorldId; visualMotif: VisualMotifId } {
  if (isValidVisualMotifId(motifRaw)) {
    const motifMeta = VISUAL_MOTIF_META[motifRaw];
    if (isValidVisualWorldId(worldRaw) && motifMeta.worldId === worldRaw) {
      return { visualWorld: worldRaw, visualMotif: motifRaw };
    }
    if (!isValidVisualWorldId(worldRaw)) {
      return { visualWorld: motifMeta.worldId, visualMotif: motifRaw };
    }
  }

  if (isValidVisualWorldId(worldRaw)) {
    const inferred = inferMotifForWorldAndTopic(worldRaw, topicHint);
    return { visualWorld: worldRaw, visualMotif: inferred };
  }

  return inferWorldAndMotifFromTopic(topicHint, themeId);
}

const COSMIC_SPACE_TOPIC_RE =
  /宇宙|星空|星海|光锥|相对论|银河|行星|恒星|黑洞|戴森|太阳系|星系|天体|引力|牛顿|人生曲线|生命曲线|时空|维度|量子|脑神经|突触|星图|cosmos|galaxy|lightcone|relativity|orbital|universe|starfield/i;

const INDUSTRIAL_REALWORLD_TOPIC_RE =
  /集装箱|航运|港口|码头|货轮|贸易|供应链|物流|工厂|制造|工业|芯片|半导体|互联网|光纤|金融|经济|货币|银行|城市|建筑|交通|火车|高铁|汽车|飞机|能源|石油|电力|农业|咖啡|食物|历史|战争|帝国|公司|商业/i;

/**
 * Pure predicate deciding whether a topic genuinely belongs to cosmic / astronomical /
 * relativistic / macro-life-curve imagery (where Three.js starry cosmos & lightcones belong).
 * Prevents shipping containers, trade, engineering, cities, and history from getting unrelated stars/lightcones!
 */
export function isCosmicSpaceTopic(topicText: string): boolean {
  const t = (topicText || '').trim();
  if (!t) return false;
  return COSMIC_SPACE_TOPIC_RE.test(t);
}

/**
 * Decides whether a given project + scene should render the Three.js starry cosmos / lightcone
 * backdrop (`renderCosmic3DWorld`) vs. a topic-neutral dark cinema studio stage.
 */
export function shouldUseCosmic3DBackdrop(
  project: Pick<VibeProject, 'topic' | 'title' | 'visualWorld' | 'visualMotif' | 'selectedDirection'>,
  scene?: Pick<VibeScene, 'headline' | 'visualLayers'>
): boolean {
  if (project.visualWorld && project.visualWorld !== 'cosmic-3d') {
    return false;
  }
  const combinedTopic = `${project.topic || ''} ${project.title || ''}`;
  // Explicit cosmic/space/relativity/life-curve topic always gets full Three.js 3D cosmos
  if (isCosmicSpaceTopic(combinedTopic)) {
    return true;
  }
  // If the topic is clearly real-world industrial/trade/history/economics, NEVER leak stars/lightcones!
  if (INDUSTRIAL_REALWORLD_TOPIC_RE.test(combinedTopic)) {
    return false;
  }
  // If this beat explicitly requested a 3D cosmic primitive (e.g. showcase presets), allow it
  if (
    scene?.visualLayers?.some(
      (l) => l.primitive === 'lightcone-cosmos' || l.primitive === 'orbital-gravity'
    )
  ) {
    return true;
  }
  return false;
}

export function inferMotifForWorldAndTopic(
  worldId: VisualWorldId,
  topicHint: string
): VisualMotifId {
  const t = (topicHint || '').toLowerCase();
  if (worldId === 'cosmic-3d') {
    if (/神经|脑|网络|ai|算法|连接|突触|信息|芯片|航运|集装箱|贸易|供应链|全球/.test(t))
      return 'neural-constellation';
    if (/引力|牛顿|太阳|地球|文明|帕特农|宇宙|恒星|戴森|电磁/.test(t)) return 'orbital-cosmos';
    return 'life-lightcone';
  }
  if (worldId === 'physical-matter') {
    if (/沙|握|抓|失去|流逝|时间|松手/.test(t)) return 'flowing-sand';
    if (/深海|热泉|海洋|火山|生态|化学|羽流/.test(t)) return 'hydrothermal-plume';
    if (/熵|热力学|秩序|混沌|分子|粒子|能量|集装箱|航运|工业|芯片|制造|物流|经济/.test(t))
      return 'entropy-lattice';
    return 'snowflake-fracture';
  }
  // editorial-humanist
  if (/富兰克林|帮忙|信任|关系|社交|讨好|合作|共情/.test(t)) return 'reciprocity-bridge';
  if (/天平|权衡|博弈|代价|偏见|决策|选择|心理学/.test(t)) return 'cognitive-balance';
  if (/涟漪|杠杆|商业|复利|微小|蝴蝶|系统|传播/.test(t)) return 'system-ripple';
  return 'narrative-curve';
}

const PHYSICAL_INDUSTRIAL_HARDWARE_RE =
  /雪花|高压线|输电|冰晶|冻结|沙|握沙|热泉|深海|熵增|流体|力学|热力学|物理|集装箱|航运|港口|码头|货轮|工厂|制造|工业|芯片|半导体|光纤|火车|高铁|汽车|飞机|火箭|电力|石油|机械|材料/;

export function inferWorldAndMotifFromTopic(
  topicHint: string,
  themeId?: StyleThemeId
): { visualWorld: VisualWorldId; visualMotif: VisualMotifId } {
  const t = (topicHint || '').toLowerCase();
  if (PHYSICAL_INDUSTRIAL_HARDWARE_RE.test(t) && !isCosmicSpaceTopic(t)) {
    return {
      visualWorld: 'physical-matter',
      visualMotif: inferMotifForWorldAndTopic('physical-matter', t),
    };
  }
  if (
    /富兰克林|心理|人际|信任|情绪|哲学|商业|经济|历史|公司|城市|贸易|习惯|沟通|讨好|认知|文化|社会/.test(t) ||
    themeId === 'editorial-paper'
  ) {
    return {
      visualWorld: 'editorial-humanist',
      visualMotif: inferMotifForWorldAndTopic('editorial-humanist', t),
    };
  }
  if (INDUSTRIAL_REALWORLD_TOPIC_RE.test(t) && !isCosmicSpaceTopic(t)) {
    return {
      visualWorld: 'physical-matter',
      visualMotif: inferMotifForWorldAndTopic('physical-matter', t),
    };
  }
  return {
    visualWorld: 'cosmic-3d',
    visualMotif: inferMotifForWorldAndTopic('cosmic-3d', t),
  };
}

export function resolveProjectVisualWorld(project: VibeProject): {
  visualWorld: VisualWorldId;
  visualMotif: VisualMotifId;
} {
  return normalizeVisualWorldAndMotif(
    project.visualWorld ?? project.selectedDirection?.visualWorld,
    project.visualMotif ?? project.selectedDirection?.visualMotif,
    `${project.topic || ''} ${project.title || ''} ${project.selectedDirection?.visualMetaphor || ''}`,
    project.themeId
  );
}

/**
 * Spring physics easing (critically/slightly underdamped) for crisp, non-linear motion.
 */
export function springEase(t: number, stiffness = 12, damping = 0.78): number {
  const x = clamp01(t);
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const decay = Math.exp(-damping * stiffness * x);
  const osc = Math.cos(Math.sqrt(Math.max(0.01, 1 - damping * damping)) * stiffness * x);
  const raw = 1 - decay * osc;
  // Normalize end value smoothly to 1
  const endNorm = 1 - Math.exp(-damping * stiffness) * Math.cos(Math.sqrt(Math.max(0.01, 1 - damping * damping)) * stiffness);
  return clamp01(raw / Math.max(0.001, endNorm));
}

/**
 * Staggered element reveal (inspired by Remotion/Remocn 3-6 frame choreography).
 */
export function staggeredReveal(
  localTimeSec: number,
  delaySec: number,
  durationSec = 0.55
): number {
  if (localTimeSec <= delaySec) return 0;
  return easeOutExpo(clamp01((localTimeSec - delaySec) / Math.max(0.05, durationSec)));
}

const CAMERA_SCALE_ALTITUDE: Record<CameraScale, number> = {
  micro: 0.15,
  meso: 0.45,
  macro: 0.78,
  reveal: 1.0,
};

export interface ContinuousWorldState {
  visualWorld: VisualWorldId;
  visualMotif: VisualMotifId;
  globalTime: number;
  totalDuration: number;
  globalProgress: number; // 0..1 continuously across entire film
  worldStage: number; // 0..1 smooth narrative evolution stage
  cameraAltitude: number; // 0..1 continuous micro -> macro zoom
  tension: number; // 0..1 continuous physical/emotional tension
  sceneIndex: number;
  totalScenes: number;
  localTime: number;
  sceneProgress: number;
  sceneAlpha: number;
  beatPulse: number;
  accentHex: string;
  secondaryHex: string;
  bgHex: string;
  isLight: boolean;
  moodShift: SceneMoodShift;
  moodBlend: number;
  studioTone: StudioTone;
  layoutMode: SceneLayoutMode;
  impactEffect: ImpactEffect;
}

/**
 * Computes a smooth, continuous world state across scene boundaries so the 3D camera,
 * starfield, snow accumulation, sand stream, or watercolor bridge never snaps/resets on cuts.
 */
export function sampleContinuousWorldState(
  project: VibeProject,
  timeSec: number,
  beatPulse: number
): ContinuousWorldState {
  const { visualWorld, visualMotif } = resolveProjectVisualWorld(project);
  const worldMeta = VISUAL_WORLD_META[visualWorld];
  const motifMeta = VISUAL_MOTIF_META[visualMotif];
  const scenes = project.scenes;
  const totalDuration = Math.max(1, getTotalDuration(scenes));
  const clampedTime = Math.max(0, Math.min(totalDuration, timeSec));
  const globalProgress = clamp01(clampedTime / totalDuration);

  const match = getSceneAtTime(scenes, clampedTime);
  const sceneIndex = match?.index ?? 0;
  const totalScenes = Math.max(1, scenes.length);
  const localTime = match?.localTime ?? 0;
  const sceneProgress = match?.progress ?? 0;
  const currentScene = match?.scene ?? scenes[0];
  const nextScene = scenes[Math.min(scenes.length - 1, sceneIndex + 1)] ?? currentScene;
  const prevScene = scenes[Math.max(0, sceneIndex - 1)] ?? currentScene;

  // Continuous stage across scenes (interpolated smoothly from prev -> current -> next)
  const sceneDefaultStage = (idx: number) =>
    totalScenes <= 1 ? 0.55 : clamp01(idx / Math.max(1, totalScenes - 1));
  const curStageStart =
    typeof currentScene?.visualStage === 'number'
      ? clamp01(currentScene.visualStage)
      : sceneDefaultStage(sceneIndex);
  const curStageEnd =
    sceneIndex < totalScenes - 1
      ? typeof nextScene?.visualStage === 'number'
        ? clamp01(nextScene.visualStage)
        : sceneDefaultStage(sceneIndex + 1)
      : 1;
  const worldStage =
    totalScenes <= 1
      ? clamp01(0.18 + sceneProgress * 0.72)
      : curStageStart + (curStageEnd - curStageStart) * easeInOutCubic(sceneProgress);

  // Continuous camera altitude (micro -> meso -> macro -> reveal)
  const getAlt = (sc: typeof currentScene, fallbackStage: number) => {
    if (sc?.cameraScale && sc.cameraScale in CAMERA_SCALE_ALTITUDE) {
      return CAMERA_SCALE_ALTITUDE[sc.cameraScale];
    }
    return clamp01(0.18 + fallbackStage * 0.82);
  };
  const altStart = getAlt(currentScene, curStageStart);
  const altEnd =
    sceneIndex < totalScenes - 1
      ? getAlt(nextScene, curStageEnd)
      : Math.min(1, altStart + 0.18);
  const cameraAltitude = altStart + (altEnd - altStart) * easeInOutCubic(sceneProgress);

  // Continuous emotional/physical tension arc
  const getTension = (sc: typeof currentScene, idx: number) => {
    if (typeof sc?.tension === 'number') return clamp01(sc.tension);
    const role = sc?.role ?? 'core';
    if (role === 'hook') return 0.45;
    if (role === 'analogy') return 0.62;
    if (role === 'core') return 0.88;
    if (role === 'interlude') return 0.18;
    if (role === 'outro') return 0.35;
    return clamp01(0.35 + (idx / Math.max(1, totalScenes)) * 0.5);
  };
  const prevT = getTension(prevScene, Math.max(0, sceneIndex - 1));
  const curT = getTension(currentScene, sceneIndex);
  const nextT = getTension(nextScene, Math.min(totalScenes - 1, sceneIndex + 1));
  const tension =
    sceneProgress < 0.2
      ? prevT + (curT - prevT) * (0.5 + (sceneProgress / 0.2) * 0.5)
      : sceneProgress > 0.8
        ? curT + (nextT - curT) * (((sceneProgress - 0.8) / 0.2) * 0.5)
        : curT;

  // Smooth cross-dissolve alpha for typography only (world itself stays continuous!)
  const enterAlpha = easeOutExpo(clamp01(localTime / 0.48));
  const exitAlpha = sceneProgress > 0.90 ? clamp01((1 - sceneProgress) / 0.10) : 1;
  const sceneAlpha = enterAlpha * exitAlpha;

  // Scene-level emotional lighting flip (V3): supports cold-tension, crimson-pressure,
  // warm-sunrise, starlight-release, blackout-interlude, and whiteout-dawn.
  const resolvedMoodShift: SceneMoodShift =
    currentScene?.moodShift && currentScene.moodShift !== 'neutral'
      ? currentScene.moodShift
      : currentScene?.role === 'interlude'
        ? 'blackout-interlude'
        : currentScene?.audioMode === 'sunrise-major'
          ? 'warm-sunrise'
          : 'neutral';

  const prevMoodShift: SceneMoodShift =
    prevScene?.moodShift && prevScene.moodShift !== 'neutral'
      ? prevScene.moodShift
      : prevScene?.role === 'interlude'
        ? 'blackout-interlude'
        : prevScene?.audioMode === 'sunrise-major'
          ? 'warm-sunrise'
          : 'neutral';

  const moodBlend =
    resolvedMoodShift === 'neutral'
      ? 0
      : resolvedMoodShift === prevMoodShift && sceneIndex > 0
        ? 1
        : resolvedMoodShift === 'blackout-interlude'
          ? easeOutExpo(clamp01(localTime / 0.28))
          : easeInOutCubic(clamp01(localTime / 0.65));

  const studioTone: StudioTone =
    currentScene?.studioTone === 'parchment' || currentScene?.studioTone === 'obsidian'
      ? currentScene.studioTone
      : 'auto';
  const effectiveIsLight =
    resolvedMoodShift === 'blackout-interlude'
      ? false
      : studioTone === 'parchment'
        ? true
        : studioTone === 'obsidian'
          ? false
          : worldMeta.isLight;

  const layoutMode: SceneLayoutMode =
    currentScene?.layoutMode === 'split-left' || currentScene?.layoutMode === 'hero-stamp'
      ? currentScene.layoutMode
      : 'cinema-bottom';
  const impactEffect: ImpactEffect =
    currentScene?.impactEffect === 'radial-burst' || currentScene?.impactEffect === 'flash-cut'
      ? currentScene.impactEffect
      : 'none';

  const basePalette = motifMeta.palette ?? worldMeta.palette;
  // Harmonize palette when a single beat flips studio tone (parchment <-> obsidian)
  const palette: [string, string, string] =
    studioTone === 'parchment' && !worldMeta.isLight
      ? ['#F4EFE4', '#C2410C', '#1E3A5F']
      : studioTone === 'obsidian' && worldMeta.isLight
        ? ['#05070E', '#F5C451', '#7DD3FC']
        : basePalette;

  let accentHex = currentScene?.accentOverride || palette[1];
  if (!currentScene?.accentOverride && !effectiveIsLight) {
    if (resolvedMoodShift === 'warm-sunrise' || resolvedMoodShift === 'whiteout-dawn') {
      accentHex = '#F5C451';
    } else if (resolvedMoodShift === 'crimson-pressure') {
      accentHex = '#FB7185';
    } else if (resolvedMoodShift === 'blackout-interlude') {
      accentHex = '#F8FAFC';
    }
  }
  const secondaryHex = palette[2];
  const bgHex = palette[0];

  return {
    visualWorld,
    visualMotif,
    globalTime: clampedTime,
    totalDuration,
    globalProgress,
    worldStage,
    cameraAltitude,
    tension,
    sceneIndex,
    totalScenes,
    localTime,
    sceneProgress,
    sceneAlpha,
    beatPulse: clamp01(beatPulse),
    accentHex,
    secondaryHex,
    bgHex,
    isLight: effectiveIsLight,
    moodShift: resolvedMoodShift,
    moodBlend,
    studioTone,
    layoutMode,
    impactEffect,
  };
}
