import { Type, type GoogleGenAI } from '@google/genai';
import { formatGeminiApiError, generateContentWithRetry } from './geminiResilience.js';
import { CREATIVE_MODEL_TIERS } from './creativeModels.js';
import type { SkillRegistry } from './skillRegistry.js';
import {
  clampTargetDurationSec,
  getDurationToleranceSec,
  quantizeScenesToBeatMap,
  recommendSceneCountForDuration,
} from '../src/engine/beatMap.js';
import {
  VISUAL_MOTIF_META,
  VISUAL_WORLD_META,
  inferMotifForWorldAndTopic,
  normalizeVisualWorldAndMotif,
} from '../src/engine/worlds/worldState.js';
import {
  normalizeSceneVisualLayers,
  normalizeVisualEvent,
} from '../src/engine/worlds/sceneGraphEngine.js';
import {
  authorBespokeDrawCodeForScenes,
  composeCustomMusicScore,
  runSandboxAndSemanticQaGate,
} from './productionAgents.js';
import { runScriptwriterStage } from './scriptwriterAgent.js';
import { formatScoreSummary } from '../src/engine/customScore.js';
import type {
  AspectRatio,
  AudioStyleId,
  BgmAnalysis,
  CameraScale,
  CreativeDirection,
  CustomMusicScore,
  NextActionChip,
  ImpactEffect,
  PipelineSignalEvent,
  ResearchBrief,
  ResearchSource,
  SceneLayoutMode,
  SceneMoodShift,
  StudioTone,
  StyleThemeId,
  VibeScene,
  VisualBuildAuditSummary,
  VisualWorldId,
  VoiceoverScriptDraft,
} from '../src/types/vibe.js';

const THEME_PALETTES: Record<StyleThemeId, [string, string, string]> = {
  'obsidian-gold': ['#080A0F', '#D4A853', '#60A5FA'],
  'cyan-blueprint': ['#06101B', '#38BDF8', '#A78BFA'],
  'editorial-paper': ['#F4EFE4', '#B45309', '#1E3A5F'],
  'dark-math': ['#0C0E14', '#F59E0B', '#34D399'],
  'kinetic-pulse': ['#0A0B12', '#F43F5E', '#38BDF8'],
};

const VALID_THEME_IDS: StyleThemeId[] = [
  'obsidian-gold',
  'cyan-blueprint',
  'editorial-paper',
  'dark-math',
  'kinetic-pulse',
];

const VALID_AUDIO_STYLES: AudioStyleId[] = [
  'monument-valley',
  'prometheus-epic',
  'minimal-glass',
  'kinetic-synth',
];

export const VISUAL_WORLDS_GUIDE = `
【无限选题视觉架构：3 套摄影棚美学底座 × 11 个视觉母题 × 14 种可组合视觉原语（Composable Scene Graph）】

一、先选 1 套「摄影棚美学底座（visualWorld）」（只管灯光、材质、配色与留白，**绝不强行绑定宇宙/星空题材**）：
1. \`cosmic-3d\`：深邃暗夜电影摄影棚（高对比暗底 + 暖金/冰蓝体积聚光与工业微网格；**注意：3D 星空与相对论光锥仅在选题真正涉及宇宙、天体、物理时空或人生宏观尺度时启用！工业、商业、贸易、历史、城市、人物等现实题材严禁出现星空与光锥**）
2. \`physical-matter\`：工业蓝图与微距光学影棚（暗底精准聚光 + 材质张力 + 冰蓝/炽橙高对比，适合工程力学、工业制造、航运物流、微观物理、经济数据与自然现象）
3. \`editorial-humanist\`：美术馆暖白宣纸（#F4EFE4）+ 手绘炭墨笔触 + 朱砂水彩晕染（适合心理学、人物故事、商业洞察、历史叙事、人际关系）

二、再选 1 个与所选 visualWorld 严格匹配的「视觉母题（visualMotif）」（**必须从归属世界的候选中选 1 个，禁止跨世界混选、禁止照抄 world 名、禁止自造新 ID**）：
- 归属 \`cosmic-3d\`（3 个）：
  - \`life-lightcone\`：人生曲线 × 相对论光锥（适用：人生曲线→光锥星空）
  - \`orbital-cosmos\`：天体引力与文明星环（适用：Prometheus II / 宏观演化）
  - \`neural-constellation\`：3D 星图与神经脉冲网络（适用：系统涌现 / 认知网络）
- 归属 \`physical-matter\`（4 个）：
  - \`snowflake-fracture\`：微观雪花结晶 × 受力断裂（适用：0.002克雪花压垮高压线；**仅限雪花/冰晶/分形题材**）
  - \`flowing-sand\`：指缝流沙 × 越握越散（适用：握沙哲学）
  - \`hydrothermal-plume\`：深海热泉羽流与化能微光（适用：3000米深海生命机制）
  - \`entropy-lattice\`：晶格秩序 × 熵增耗散（适用：熵增定律 / 热力学）
- 归属 \`editorial-humanist\`（4 个）：
  - \`reciprocity-bridge\`：微光求助 × 信任涟漪桥（适用：富兰克林效应）
  - \`cognitive-balance\`：极简天平与心理重心（适用：心理博弈 / 认知偏差）
  - \`narrative-curve\`：手绘墨迹人生折线（适用：极简人文长卷）
  - \`system-ripple\`：一石激起千层墨韵（适用：商业杠杆 / 蝴蝶效应）

三、为每一镜自由组合 1～2 个「电影级视觉原语（visualLayers）」，覆盖任意陌生选题：
- \`metric-counter\`：巨幕数字对比（label 填“0.002 克”/“×100万”/“30 吨”/“1737 年”，secondaryLabel 填通俗类比如“≈ 5 头成年大象”）
- \`scale-comparison\`：悬殊体量/倾斜天平对比（label 与 secondaryLabel 写对比两端，如“1 片雪” vs “30 吨冰”）
- \`snowflake-crystal\`：分形结晶/微观冰晶生长（**仅限雪花、冰晶、冬日、晶体或分形几何相关选题使用，严禁用于工业、商业、历史、心理等无关题材！**）
- \`gravity-particles\`：定向粒子流/群聚（direction 可选 down 降落倾泻 / up 升腾 / left-to-right 流动传输 / converge 抱团汇聚 / scatter 四散爆发，count 填 20~100）
- \`catenary-tension\`：悬链/桥梁/导线受压下垂、风振抖动与应力发热（tension 0.3~1.0；搭配 visualEvent="snap" 触发瞬间拉断！）
- \`fracture-burst\`：临界崩裂、冲击波与飞溅火花碎片（高潮爆发瞬间）
- \`fluid-plume\`：热液羽流、烟雾扩散、深海涌动或情绪弥散
- \`spline-trajectory\`：发光连续曲线轨迹与移动光点（趋势曲线、历史拐点、指数飙升）
- \`lightcone-cosmos\`：Three.js 真 3D 双光锥与旋转星海长镜头（**仅限宇宙、天文、相对论、时空或人生宏观尺度选题！严禁用于集装箱、工业、贸易、商业、历史、生活等现实题材！**）
- \`orbital-gravity\`：中心恒星/引力轨道系统（**仅限天体、物理引力、原子或星系相关选题，严禁硬套到现实工业/商业题材！**）
- \`network-pulse\`：节点网络与沿线疾驰的信号光脉冲（全球航运、免疫信号、互联网、供应链、传染扩散）
- \`ripple-wave\`：同心共振涟漪（蝴蝶效应、风振、情绪共鸣、影响力扩散）
- \`ink-presence\`：极简手绘墨圈人物/主体 + 隔阂屏障（visualEvent="dissolve" 时防线消融彼此靠近）
- \`connection-bridge\`：跨越隔阂的温暖弧线桥梁与传递光点（求助、借书、交换、合作建立）

四、每一镜必须指定一个「视觉事件（visualEvent）」，杜绝画面原地发呆：
\`appear\`(初现) | \`accumulate\`(累积) | \`zoom-in\`(微观推进) | \`zoom-out\`(镜头拉远) | \`accelerate\`(剧烈加速) | \`snap\`(临界断裂) | \`connect\`(跨越连接) | \`dissolve\`(隔阂消融) | \`reveal\`(全景升华)

五、【讲人话编剧铁律（严格禁止 AI 学术黑话！）】
1. 绝对禁用学术装腔词与翻译腔！严禁出现：“暴政”、“临界相变边界”、“屈曲失稳模型”、“级联故障动力学”、“底层逻辑”、“维度跃迁”、“范式转移”、“熵增定律的具象化”等普通人听不懂的词。
2. 像朋友面对面讲一个让你起鸡皮疙瘩的故事一样写台词：
   - 每一镜只说 **1 句短而狠的大白话（headline，6～18 字）**，上下两镜如接力棒般自然衔接（例：“一片雪花，只有 0.002 克” → “落到掌心，你根本感觉不到” → “可当一百万片湿雪同时咬住电线” → “一根线要背起五头大象的重量”）。
   - **85% 以上的镜头 \`subline\` 留空字符串 \`""\`**，只在极少数收尾或关键呼吸镜放一句 <=16 字短补充，彻底告别 4 层文字堆叠的 PPT 感！
   - 尽量讲**具体的人、具体的动作、肉眼能想象的数字对比**（如“1737年富兰克林向政敌借了一本绝版书”、“比一根睫毛还轻”、“≈ 5 头成年大象”）。`;

export const PROCEDURAL_DRAW_GUIDE = VISUAL_WORLDS_GUIDE;

export const VISUAL_LAYER_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    primitive: {
      type: Type.STRING,
      description:
        'One of: metric-counter, scale-comparison, snowflake-crystal, gravity-particles, catenary-tension, fracture-burst, fluid-plume, spline-trajectory, lightcone-cosmos, orbital-gravity, network-pulse, ripple-wave, ink-presence, connection-bridge',
    },
    role: { type: Type.STRING, description: 'One of: backdrop, hero, accent' },
    intensity: { type: Type.NUMBER, description: '0.25 to 1.0' },
    colorRole: { type: Type.STRING, description: 'One of: accent, secondary, neutral, danger' },
    label: { type: Type.STRING, description: 'Optional short visual label string on canvas (<=14 chars, e.g. "0.002 克")' },
    secondaryLabel: { type: Type.STRING, description: 'Optional relatable comparison string (MUST be a JSON string, never a bare number, e.g. "≈ 5 头成年大象" or "1956 年")' },
    count: { type: Type.INTEGER, description: 'Optional particle/node density 10..100' },
    direction: { type: Type.STRING, description: 'Optional: down, up, converge, scatter, left-to-right' },
    tension: { type: Type.NUMBER, description: 'Optional 0..1 physical or emotional stress' },
  },
  required: ['primitive', 'role'],
};

export const SCENE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    id: { type: Type.STRING },
    role: { type: Type.STRING, description: 'One of: hook, analogy, core, interlude, outro' },
    durationSec: { type: Type.NUMBER, description: 'Variable-speed cinema beat duration in seconds (1.4 to 4.5; slow anchor or blackout interlude 3.0-4.2s, rapid montage 1.4-2.0s)' },
    headline: { type: Type.STRING, description: 'Single conversational spoken-language relay sentence (6 to 18 Chinese chars, ZERO academic jargon)' },
    subline: { type: Type.STRING, description: 'Leave empty string "" on most beats; only fill on finale/key breather/interlude (<=18 chars)' },
    highlightKeyword: { type: Type.STRING, description: 'Short 2-6 char substring inside headline to highlight' },
    visualStage: { type: Type.NUMBER, description: 'Continuous 0..1 world evolution stage progressing across scenes' },
    cameraScale: { type: Type.STRING, description: 'One of: micro, meso, macro, reveal' },
    tension: { type: Type.NUMBER, description: 'Continuous 0..1 physical or emotional tension' },
    visualEvent: {
      type: Type.STRING,
      description: 'Concrete event in this beat: appear, accumulate, zoom-in, zoom-out, accelerate, snap, connect, dissolve, reveal',
    },
    visualBrief: {
      type: Type.STRING,
      description: 'Concrete Chinese visual staging direction describing exact objects/people/stages/labels to draw matching this beat headline (e.g. "左画蹒跚学步幼儿与1岁标签，右画持杖长者与年轮时钟，中段用时间轴串联")',
    },
    carryOverElement: {
      type: Type.STRING,
      description: 'Core visual element inherited and evolved from the previous scene so cuts morph continuously instead of jumping like PPT slides (leave empty only on scene 1 or blackout-interlude)',
    },
    visualLayers: {
      type: Type.ARRAY,
      items: VISUAL_LAYER_SCHEMA,
      description: '1 to 2 composable cinema primitives serving as fallback/atmosphere',
    },
    metricCallout: {
      type: Type.OBJECT,
      properties: {
        value: { type: Type.STRING, description: 'Concrete figure like 0.002, ×100万, 30, 1737' },
        unit: { type: Type.STRING, description: 'Unit like 克, 吨, 年, %' },
        note: { type: Type.STRING, description: 'Relatable comparison like ≈ 5 头成年大象' },
      },
      required: ['value'],
    },
    drawCode: {
      type: Type.STRING,
      description: 'Optional bespoke Canvas2D JS drawCode body (used when patching single scene)',
    },
    visualType: { type: Type.STRING, description: 'Use "procedural"' },
    beatIntensity: { type: Type.NUMBER, description: 'Between 0.55 and 1.0' },
    tempoScale: { type: Type.NUMBER, description: 'Optional speed multiplier 0.85 to 1.28' },
    audioMode: {
      type: Type.STRING,
      description: 'Optional acoustic mood: normal, accelerando, hush, sunrise-major',
    },
    moodShift: {
      type: Type.STRING,
      description:
        'Optional scene-level emotional lighting flip: neutral | cold-tension (压抑寒夜冷蓝) | crimson-pressure (暗红紧绷控制压迫) | warm-sunrise (破晓暖金日出大反转治愈) | starlight-release (星河释怀升华) | blackout-interlude (纯黑静默衬线转折插卡) | whiteout-dawn (指数极速白光闪切→行星地平线破晓)',
    },
    studioTone: {
      type: Type.STRING,
      description:
        'Optional per-scene tone override (Prometheus II technique): auto | parchment (暖米色羊皮纸炭墨线稿) | obsidian (深邃暗夜黑金发光，适合高潮转折与太空/电灯时刻)',
    },
    layoutMode: {
      type: Type.STRING,
      description:
        'Optional editorial layout mode: cinema-bottom (居中下字幕) | split-left (横屏左文右图杂志构图) | hero-stamp (巨字盖章叠底，需配合 heroStampText)',
    },
    impactEffect: {
      type: Type.STRING,
      description:
        'Optional heavy-beat impact post-process: none | radial-burst (径向速度线+RGB色差冲击) | flash-cut (120ms闪白重拍硬切)',
    },
    timelineLabel: {
      type: Type.STRING,
      description:
        'Optional ultra-compact bottom timeline anchor (<=14 chars, e.g. "508 BC", "AD 1492", "t = 0.002g")',
    },
    timelineMetric: {
      type: Type.STRING,
      description:
        'Optional ultra-compact bottom-right scale metric (<=14 chars, e.g. "K 0.480", "×1,000,000")',
    },
    heroStampText: {
      type: Type.STRING,
      description:
        'Optional 1-6 char giant watermark stamp when layoutMode="hero-stamp" (e.g. "1492", "SPQR", "0.002g")',
    },
  },
  required: [
    'id',
    'role',
    'durationSec',
    'headline',
    'visualBrief',
    'visualStage',
    'cameraScale',
    'tension',
    'visualEvent',
    'visualLayers',
    'visualType',
    'beatIntensity',
  ],
};

export const NEXT_ACTION_SCHEMA = {
  type: Type.ARRAY,
  items: {
    type: Type.OBJECT,
    properties: {
      id: { type: Type.STRING },
      label: { type: Type.STRING, description: 'Short clickable action label in Chinese (<= 14 chars)' },
      prompt: { type: Type.STRING, description: 'Action instruction sent when user clicks chip' },
      intent: {
        type: Type.STRING,
        description: 'One of: refine_plan, build_video, edit_scene, edit_global, export_publish',
      },
    },
    required: ['id', 'label', 'prompt', 'intent'],
  },
};

/**
 * Extracts real verified web sources from Gemini Google Search grounding metadata.
 */
export function extractGroundingSources(response: unknown): ResearchSource[] {
  const candidates = (response as { candidates?: Array<{ groundingMetadata?: { groundingChunks?: Array<{ web?: { uri?: string; title?: string } }> } }> })
    ?.candidates;
  const chunks = candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
  const seen = new Set<string>();
  const sources: ResearchSource[] = [];

  for (const chunk of chunks) {
    const uri = chunk?.web?.uri?.trim();
    const title = chunk?.web?.title?.trim();
    if (!uri || seen.has(uri)) continue;
    seen.add(uri);
    let domain = '';
    try {
      domain = new URL(uri).hostname.replace(/^www\./, '');
    } catch {
      domain = '';
    }
    sources.push({
      title: title || domain || '参考来源',
      url: uri,
      domain: domain || undefined,
    });
    if (sources.length >= 8) break;
  }

  return sources;
}

/**
 * Safely parses JSON even when wrapped in markdown fences (common when tools/grounding are active).
 */
export function parseJsonLenient<T>(rawText: string | undefined, fallback: T): T {
  if (!rawText || !rawText.trim()) return fallback;
  const trimmed = rawText.trim();
  try {
    return JSON.parse(trimmed) as T;
  } catch {
    // Strip markdown ```json ... ``` blocks
    const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenced?.[1]) {
      try {
        return JSON.parse(fenced[1].trim()) as T;
      } catch {
        // continue
      }
    }
    // Extract outermost {...}
    const firstBrace = trimmed.indexOf('{');
    const lastBrace = trimmed.lastIndexOf('}');
    if (firstBrace >= 0 && lastBrace > firstBrace) {
      try {
        return JSON.parse(trimmed.slice(firstBrace, lastBrace + 1)) as T;
      } catch {
        return fallback;
      }
    }
    return fallback;
  }
}

export function formatSseEvent(event: string, payload: unknown): string {
  return `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
}

export function buildBgmPromptContext(bgmAnalysis?: BgmAnalysis | null): string {
  if (!bgmAnalysis) return '配乐：使用系统自适应程序化配乐（无需受外部音轨时间约束）。';
  const dropStr =
    bgmAnalysis.dropTimeSec !== null
      ? `核心情绪爆发点 / 副歌 Drop 在第 ${bgmAnalysis.dropTimeSec.toFixed(1)} 秒`
      : '整体能量相对平缓';
  const markersStr =
    bgmAnalysis.sectionMarkersSec.length > 0
      ? bgmAnalysis.sectionMarkersSec.map((s) => `${s.toFixed(1)}s`).join('、')
      : '无明显段落跃升';
  return `创作者已上传自定义 BGM「${bgmAnalysis.name}」（时长 ${bgmAnalysis.durationSec.toFixed(1)}s，估算 ${bgmAnalysis.estimatedBpm} BPM）。
- ${dropStr}，请让叙事核心转折 / 视觉高潮镜头精准落在 ${bgmAnalysis.dropTimeSec !== null ? `${bgmAnalysis.dropTimeSec.toFixed(1)}s` : '中后段'} 附近！
- 识别到的音乐能量跃升点：${markersStr}。`;
}

export function normalizeThemeId(raw: string | undefined, fallback: StyleThemeId): StyleThemeId {
  if (raw && VALID_THEME_IDS.includes(raw as StyleThemeId)) {
    return raw as StyleThemeId;
  }
  return fallback;
}

export function normalizeAudioStyleId(raw: string | undefined, fallback: AudioStyleId): AudioStyleId {
  if (raw && VALID_AUDIO_STYLES.includes(raw as AudioStyleId)) {
    return raw as AudioStyleId;
  }
  return fallback;
}

export function normalizeNextActions(
  raw: unknown,
  fallback: NextActionChip[]
): NextActionChip[] {
  if (!Array.isArray(raw) || raw.length === 0) return fallback;
  const validIntents = new Set([
    'refine_plan',
    'build_video',
    'edit_scene',
    'edit_global',
    'export_publish',
  ]);
  const cleaned: NextActionChip[] = [];
  for (let i = 0; i < raw.length && cleaned.length < 4; i++) {
    const item = raw[i] as Partial<NextActionChip>;
    if (!item || typeof item.label !== 'string' || !item.label.trim()) continue;
    cleaned.push({
      id: item.id || `act-${i + 1}`,
      label: item.label.trim().slice(0, 20),
      prompt: (item.prompt || item.label).trim(),
      intent: validIntents.has(item.intent || '')
        ? (item.intent as NextActionChip['intent'])
        : 'edit_global',
    });
  }
  return cleaned.length > 0 ? cleaned : fallback;
}

export type SignalEmitter = (signal: PipelineSignalEvent) => void;

/**
 * Stage 1 (Research Agent) <-> Stage 2 (Director Agent) collaborative planning flow.
 * Uses live Google Search Grounding in Stage 1, then crafts 2 genuinely distinct directions
 * with optional Cross-Disciplinary Lens and runs a targeted verification pass when needed.
 */
export async function runResearchAndDirectionPipeline(params: {
  ai: GoogleGenAI;
  skillRegistry: SkillRegistry;
  topic: string;
  targetDurationSec: number;
  aspectRatio: AspectRatio;
  bgmAnalysis?: BgmAnalysis | null;
  refinementFeedback?: string;
  previousResearch?: ResearchBrief | null;
  emit: SignalEmitter;
}): Promise<{
  researchBrief: ResearchBrief;
  directions: CreativeDirection[];
  nextActions: NextActionChip[];
}> {
  const {
    ai,
    skillRegistry,
    topic,
    targetDurationSec,
    aspectRatio,
    bgmAnalysis,
    refinementFeedback,
    previousResearch,
    emit,
  } = params;

  const safeDur = clampTargetDurationSec(targetDurationSec);
  const bgmContext = buildBgmPromptContext(bgmAnalysis);

  // --- STAGE 1: Research Agent (reuse verified brief on pure style refinement unless missing) ---
  let researchBrief: ResearchBrief;
  if (previousResearch && refinementFeedback) {
    researchBrief = previousResearch;
    emit({
      phase: 'research',
      status: 'done',
      label: '已复用已核实的调研证据模型',
      detail: `${researchBrief.keyFacts.length} 条关键事实 · ${researchBrief.sources.length} 条核查来源`,
      elapsedMs: 0,
    });
  } else {
    const t0 = Date.now();
    emit({
      phase: 'research',
      status: 'running',
      label: 'Research Agent 正在联网核查事实、模型边界与反面证据',
      detail: `检索主题「${topic}」的可靠数据与可视化锚点...`,
    });

    const researchTier = CREATIVE_MODEL_TIERS.research_grounded;
    const researchPrompt = `请对以下视频选题执行【深度事实与知识模型调研】，并严格仅输出一个 JSON 对象（不要加解释文字）：
选题：${topic}
目标成片时长：约 ${safeDur} 秒（画面比例 ${aspectRatio}）

请通过联网搜索核查后输出以下 JSON 结构：
{
  "topic": "凝练后的选题标题",
  "summary": "2句话概括这个选题真正有穿透力的机制或洞察",
  "keyFacts": [
    { "claim": "核心事实/数据（带具体年份、数字或人名）", "detail": "事实间的因果或机理关系", "timeframe": "时间点或尺度", "visualizableAnchor": "最适合被画成动态图形的元素" }
  ],
  "scientificModels": [
    { "name": "相关科学/经济/心理/人文模型名", "boundary": "该模型的适用边界或常见误解" }
  ],
  "counterEvidence": ["反直觉例外或反面证据（1-2条）"],
  "visualAnchors": ["3-4个可以直接转化为连续动画的可视化锚点"]
}
要求：keyFacts 给出 4-5 条真实可核查条目；不要杜撰数据。`;

    let researchResponse: Awaited<ReturnType<typeof generateContentWithRetry>>;
    let grounded = true;
    try {
      // Single-shot attempt with Google Search Grounding (avoid 3x retries if free-tier search quota is 0)
      researchResponse = await generateContentWithRetry(
        ai,
        {
          model: researchTier.model,
          contents: researchPrompt,
          config: {
            thinkingConfig: { thinkingLevel: researchTier.thinkingLevel },
            tools: [{ googleSearch: {} }],
            systemInstruction: skillRegistry.composeSystemPrompt(
              'chat',
              '你是 Stage 1 Research Agent（证据与知识建模研究员）。你的职责不仅是收集资料，而是提炼关键事件与数据、事实之间的机制关系、科学模型及其适用边界、反面证据，以及哪些信息真正适合被可视化。严禁编造数据，严格返回合法 JSON。'
            ),
          },
        },
        { retryDelaysMs: [], fallbackModel: null }
      );
    } catch (researchErr) {
      const classified = formatGeminiApiError(researchErr, '调研失败');
      if (
        classified.status === 402 ||
        classified.status === 401 ||
        classified.status === 403
      ) {
        throw researchErr;
      }
      // Graceful fallback when Google Search Grounding quota is unavailable on Free Tier (429) or tool unsupported
      grounded = false;
      emit({
        phase: 'research',
        status: 'running',
        label: 'Research Agent 正在构建知识模型与适用边界',
        detail: '当前免费层未开放联网搜索额度，已自动切换为严谨知识建模模式（不杜撰外链）...',
      });
      researchResponse = await generateContentWithRetry(ai, {
        model: researchTier.model,
        contents: researchPrompt,
        config: {
          thinkingConfig: { thinkingLevel: researchTier.thinkingLevel },
          responseMimeType: 'application/json',
          systemInstruction:
            '你是 Stage 1 Research Agent（证据与知识建模研究员）。请基于可靠通识知识构建事实、模型边界、反面证据与可视化锚点，严格返回合法 JSON。',
        },
      });
    }

    const sources = extractGroundingSources(researchResponse);
    const parsedResearch = parseJsonLenient<Partial<ResearchBrief>>(researchResponse.text, {});
    researchBrief = {
      topic: parsedResearch.topic?.trim() || topic,
      summary:
        parsedResearch.summary?.trim() ||
        `围绕「${topic}」梳理了核心机制、模型边界与可视化锚点，可用于构建高密度的视觉叙事。`,
      keyFacts:
        Array.isArray(parsedResearch.keyFacts) && parsedResearch.keyFacts.length > 0
          ? parsedResearch.keyFacts.slice(0, 5)
          : [
              {
                claim: `围绕「${topic}」的核心因果机制`,
                detail: '建议以核心变量随时间或尺度的演化作为视觉主轴。',
                visualizableAnchor: '连续演化的核心变量曲线',
              },
            ],
      scientificModels: Array.isArray(parsedResearch.scientificModels)
        ? parsedResearch.scientificModels.slice(0, 3)
        : [],
      counterEvidence: Array.isArray(parsedResearch.counterEvidence)
        ? parsedResearch.counterEvidence.slice(0, 3)
        : [],
      visualAnchors: Array.isArray(parsedResearch.visualAnchors)
        ? parsedResearch.visualAnchors.slice(0, 4)
        : [],
      sources,
      grounded: grounded && sources.length > 0,
    };

    emit({
      phase: 'research',
      status: 'done',
      label: researchBrief.grounded
        ? `联网调研完成 · 提取 ${researchBrief.keyFacts.length} 条事实与 ${researchBrief.sources.length} 个权威来源`
        : `知识建模完成 · 提取 ${researchBrief.keyFacts.length} 条事实与模型边界`,
      detail: researchBrief.summary,
      elapsedMs: Date.now() - t0,
    });
  }

  // --- STAGE 1.5: Storyteller Agent (Humanist + Popular Science Narrative Bridge & Storyboard Contract) ---
  if (!researchBrief.narrativeBridge) {
    const tStory = Date.now();
    emit({
      phase: 'storyteller',
      status: 'running',
      label: 'Storyteller 正在把硬核调研转译为人文科普故事与视觉契约',
      detail: '提炼生活共情切口、12岁也能听懂的核心类比与全局 STORYBOARD 风格约束...',
    });
    try {
      const storyResp = await generateContentWithRetry(ai, {
        model: CREATIVE_MODEL_TIERS.fast_chat.model,
        contents: `选题：${researchBrief.topic}
Stage 1 调研证据模型：
${JSON.stringify(researchBrief)}

请把上面偏学术/理性的调研证据，转译成一座“人文 + 科普深入浅出”的叙事桥梁，严格输出合法 JSON：`,
        config: {
          thinkingConfig: { thinkingLevel: CREATIVE_MODEL_TIERS.fast_chat.thinkingLevel },
          systemInstruction:
            '你是顶级人文科普纪录片总撰稿（兼具通俗穿透力、Vox 的清晰结构与 Kurzgesagt 的故事感）。你的任务不是复述学术论文，而是把硬核机理翻译成普通人有共情、有画面、一听就懂的故事骨架与视觉契约。严禁学术黑话。只输出合法 JSON。',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              narrativeStructure: {
                type: Type.STRING,
                description: 'Must choose one viral structure: dilemma-question (提问两难型，开场抛出直击灵魂的选择或反常识发问) | quantified-calculation (量化计算型，把日常现象算成震撼人心的数字/概率/时间) | science-to-emotion-flip (硬核原理×情感反转治愈型：物理/心理冷知识→扎心生活映射→冷暖色调大反转治愈→互动提问) | reversal-story (反常识故事型)',
              },
              humanHook: {
                type: Type.STRING,
                description: '1句从普通人日常体验切入的共情发问或反常识钩子（<=35字）',
              },
              coreMetaphor: {
                type: Type.STRING,
                description: '1句把核心机理讲给12岁孩子也能秒懂的生活化类比（<=40字）',
              },
              emotionalArc: {
                type: Type.STRING,
                description: '五拍爆款情绪弧线：扎心现象 → 硬核机理具象化 → 生活痛点映射 → 视觉与情绪大反转 → 温暖余韵',
              },
              closingQuestion: {
                type: Type.STRING,
                description: '结尾最后5秒专门撬动评论区互动的第二人称灵魂短提问（<=26字，例如“上一次让你差点没绷住的那片雪花是什么？”）',
              },
              plainLanguageNotes: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: '2-3条把调研里的专业术语翻译成大白话的对照说明',
              },
              storyboardContract: {
                type: Type.STRING,
                description: '全局视觉契约（类似 STORYBOARD.md）：固定克制三色方案（1 底色 + 2 主色 + 1 低饱和中性辅助色）、必须画出的具象物体、高潮镜的冷暖情绪光色大反转计划、严禁出现的无关元素与跨镜元素承接演化原则',
              },
            },
            required: [
              'narrativeStructure',
              'humanHook',
              'coreMetaphor',
              'emotionalArc',
              'closingQuestion',
              'plainLanguageNotes',
              'storyboardContract',
            ],
          },
        },
      });
      const parsedStory = parseJsonLenient<ResearchBrief['narrativeBridge']>(storyResp.text, undefined);
      if (parsedStory?.humanHook && parsedStory?.coreMetaphor) {
        const validStruct =
          parsedStory.narrativeStructure === 'dilemma-question' ||
          parsedStory.narrativeStructure === 'quantified-calculation' ||
          parsedStory.narrativeStructure === 'science-to-emotion-flip' ||
          parsedStory.narrativeStructure === 'reversal-story'
            ? parsedStory.narrativeStructure
            : 'science-to-emotion-flip';
        researchBrief = {
          ...researchBrief,
          narrativeBridge: {
            narrativeStructure: validStruct,
            humanHook: parsedStory.humanHook.trim(),
            coreMetaphor: parsedStory.coreMetaphor.trim(),
            emotionalArc: (parsedStory.emotionalArc || '').trim(),
            closingQuestion: (parsedStory.closingQuestion || '').trim() || undefined,
            plainLanguageNotes: Array.isArray(parsedStory.plainLanguageNotes)
              ? parsedStory.plainLanguageNotes.slice(0, 4)
              : [],
            storyboardContract: (parsedStory.storyboardContract || '').trim(),
          },
        };
      }
      emit({
        phase: 'storyteller',
        status: 'done',
        label: '人文科普叙事桥与视觉契约构建完成',
        detail: researchBrief.narrativeBridge?.coreMetaphor || '已将调研证据转化为通俗故事骨架',
        elapsedMs: Date.now() - tStory,
      });
    } catch {
      emit({
        phase: 'storyteller',
        status: 'done',
        label: '叙事桥已就绪',
        detail: '将直接基于调研要点构思通俗导演方案',
        elapsedMs: Date.now() - tStory,
      });
    }
  }

  // --- STAGE 2: Director Agent (Conceptual Architecture + Cross-Disciplinary Lens) ---
  const tDir = Date.now();
  emit({
    phase: 'director',
    status: 'running',
    label: 'Director Agent 正在构思核心命题、主视觉隐喻与跨学科视角',
    detail: '正在基于人文科普叙事桥设计 3 套差异化导演方案（含第 3 套跳出舒适区方向）...',
  });

  const narrativeBridgeBlock = researchBrief.narrativeBridge
    ? `
Stage 1.5 人文科普叙事桥（请严格吸收，确保脚本深入浅出、有人情味）：
- 共情切口：${researchBrief.narrativeBridge.humanHook}
- 通俗核心类比：${researchBrief.narrativeBridge.coreMetaphor}
- 情绪弧线：${researchBrief.narrativeBridge.emotionalArc}
- 术语大白话转译：${researchBrief.narrativeBridge.plainLanguageNotes.join('；')}
- 全局视觉契约：${researchBrief.narrativeBridge.storyboardContract}
`
    : '';

  const EXPECTED_DIRECTION_COUNT = 3;
  const directorTier = CREATIVE_MODEL_TIERS.director_architecture;
  const directorContents = `选题：${researchBrief.topic}
目标成片时长：${safeDur} 秒（画幅 ${aspectRatio}）
${bgmContext}
${refinementFeedback ? `创作者本轮调整要求：${refinementFeedback}\n` : ''}${narrativeBridgeBlock}
Stage 1 调研证据模型：
${JSON.stringify(researchBrief)}

请严格仅输出一个合法 JSON 对象，格式如下：
{
  "verifyQuery": "如需二次复核某个跨学科类比边界填一句话，否则填空字符串",
  "directions": [
    {
      "id": "dir-1",
      "name": "方案 A · 简短好懂的导演方向名（不要学术黑话）",
      "visualWorld": "cosmic-3d | physical-matter | editorial-humanist",
      "visualMotif": "必须从所选 visualWorld 对应的母题中选 1 个（严禁照抄 world 名或自造 ID）：cosmic-3d → life-lightcone | orbital-cosmos | neural-constellation；physical-matter → snowflake-fracture | flowing-sand | hydrothermal-plume | entropy-lattice；editorial-humanist → reciprocity-bridge | cognitive-balance | narrative-curve | system-ripple",
      "themeId": "obsidian-gold | cyan-blueprint | editorial-paper | dark-math | kinetic-pulse",
      "recommendedAudioStyleId": "monument-valley | prometheus-epic | minimal-glass | kinetic-synth",
      "recommendedBpm": 102,
      "coreThesis": "一句通俗直击人心的故事核心观点（大白话）",
      "observationalLens": "讲故事的切入角度（具体人物/微小物件/反转细节）",
      "visualMetaphor": "用哪些视觉原语积木组合出这个故事的画面演变",
      "crossDisciplinaryLens": "恰如其分的跨学科类比（没有则留空字符串）",
      "reversalHook": "前 3 秒让人停下手指的大白话反转钩子",
      "audioMood": "配乐情绪起伏简述",
      "sampleBeats": [
        {
          "id": "b1",
          "role": "hook",
          "durationSec": 2.6,
          "headline": "开场钩子大白话（6~16字，像聊天一样好懂）",
          "highlightKeyword": "关键词",
          "visualStage": 0.12,
          "cameraScale": "micro",
          "tension": 0.35,
          "visualEvent": "appear",
          "visualLayers": [
            { "primitive": "从14种原语选最贴合开场的", "role": "hero", "colorRole": "accent" }
          ],
          "beatIntensity": 0.72
        },
        {
          "id": "b2",
          "role": "core",
          "durationSec": 2.8,
          "headline": "核心转折/冲突大白话（6~16字，带具体画面事件或数字）",
          "highlightKeyword": "关键词",
          "visualStage": 0.58,
          "cameraScale": "macro",
          "tension": 0.88,
          "visualEvent": "accumulate",
          "visualLayers": [
            { "primitive": "与开场不同的视觉原语，体现事件推进", "role": "hero", "colorRole": "danger", "label": "可选具象数字", "secondaryLabel": "可选通俗类比" }
          ],
          "beatIntensity": 0.9
        },
        {
          "id": "b3",
          "role": "outro",
          "durationSec": 3.4,
          "headline": "终局点题大白话（6~16字，有余韵不装腔）",
          "highlightKeyword": "关键词",
          "visualStage": 0.94,
          "cameraScale": "reveal",
          "tension": 0.3,
          "visualEvent": "reveal",
          "visualLayers": [
            { "primitive": "收束升华原语", "role": "hero", "colorRole": "accent" }
          ],
          "beatIntensity": 0.65
        }
      ]
    },
    {
      "id": "dir-2",
      "name": "方案 B · 与方案 A 截然不同的另一个导演方向名（不要学术黑话）",
      "visualWorld": "必须与 dir-1 不同",
      "visualMotif": "必须从 dir-2 所选 visualWorld 的母题中选 1 个，且与 dir-1 的母题不同",
      "themeId": "必须与 dir-2 的 visualWorld 匹配，且与 dir-1 不同",
      "recommendedAudioStyleId": "与 dir-1 不同",
      "recommendedBpm": 108,
      "coreThesis": "另一个切入同一选题的核心观点（必须换一个故事，不是换说法）",
      "observationalLens": "另一个完全不同的切入角度（换人物、换场景、换反转）",
      "visualMetaphor": "另一个视觉意象演变，严禁写英文原语 ID",
      "crossDisciplinaryLens": "另一个跨学科类比（没有则留空字符串）",
      "reversalHook": "另一个前 3 秒反转钩子（不要与 dir-1 同款句式）",
      "audioMood": "与 dir-1 不同的配乐情绪",
      "sampleBeats": "结构与 dir-1 完全相同（3 帧 hook/core/outro），但 headline 与 visualLayers 必须全部换新"
    },
    {
      "id": "dir-3",
      "name": "方案 C · 跳出舒适区的大胆实验方向名",
      "visualWorld": "必须与 dir-1、dir-2 均不同（三套覆盖三个视觉世界）",
      "visualMotif": "归属所选 visualWorld 且与前两套不同的母题",
      "themeId": "与所选 visualWorld 匹配的高反差配色",
      "recommendedAudioStyleId": "契合实验张力的配乐风格",
      "recommendedBpm": 114,
      "coreThesis": "跳出常规科普框架的意料之外视角或极简概念反转",
      "observationalLens": "出人意料的生活物理隐喻或极简概念变形切口",
      "visualMetaphor": "高辨识度的概念隐喻演变，严禁写英文原语 ID",
      "crossDisciplinaryLens": "大胆跨学科类比（没有则留空字符串）",
      "reversalHook": "更有记忆点的反直觉开场钩子",
      "audioMood": "更有张力或极简反差的配乐情绪",
      "sampleBeats": "结构与 dir-1 相同（3 帧 hook/core/outro），headline 与 visualLayers 全部换新"
    }
  ],
  "nextActions": [
    { "id": "na-1", "label": "简短微调按钮文案(<=12字)", "prompt": "点击后发给导演的完整指令", "intent": "refine_plan" }
  ]
}`;
  const directorSystemInstruction = skillRegistry.composeSystemPrompt(
    'generate-mocks',
    `你是 Stage 2 Director Agent（爆款视觉故事总导演）。请围绕选题输出【恰好 3 套在视觉世界、叙事角度与原语组合上截然不同】的创作方案供创作者做 3 帧审片对比：
核心铁律：
1. 【ABC 三套强制跨摄影棚对比 + 第 3 套必须跳出舒适区】：3 套方案必须覆盖 3 个不同的 \`visualWorld\`（\`cosmic-3d\`、\`physical-matter\`、\`editorial-humanist\` 各占 1 套，严禁重复），且各自 \`visualMotif\` 必须不同并严格归属所选 \`visualWorld\`（严禁把 world 名填进 \`visualMotif\`）。前 2 套提供高完成度主流方向，**第 3 套（dir-3）必须跳出舒适区**——用更大色调反差、意料之外的生活物理隐喻或极简概念变形给创作者惊喜，三套绝不得只是换配色！
2. 【每套方案必须给出 3 帧各不相同的 sampleBeats（开场 / 转折 / 终局）】：3 帧必须用不同的 \`visualLayers\` 组合和 \`visualEvent\`，让创作者一眼看懂这个故事的画面是怎么演变的，绝不要 3 帧长得一样！
3. 【讲人话，严禁学术黑话】：headline 必须像高赞短视频口播一样通俗有画面感，严禁出现“暴政”“临界相变边界”“失稳模型”“范式转移”等生硬学术词！
4. 色彩主题与摄影棚匹配：\`editorial-humanist\` 必须配 \`editorial-paper\`；\`cosmic-3d\` 配 \`obsidian-gold\` 或 \`dark-math\`；\`physical-matter\` 配 \`cyan-blueprint\` / \`obsidian-gold\` / \`kinetic-pulse\`。
5. \`visualMetaphor\` 字段必须用自然生动的一句中文描述视觉意象（例如“从散装码头的混乱天平，演化为覆盖全球的钢铁脉冲网络”），**严禁把英文原语 ID（如 scale-comparison）写进 visualMetaphor**。
6. nextActions 给出 3 个适合创作者在确认方案前点击的快捷微调建议。
${VISUAL_WORLDS_GUIDE}`
  );

  const directorResponse = await generateContentWithRetry(ai, {
    model: directorTier.model,
    contents: directorContents,
    config: {
      thinkingConfig: { thinkingLevel: directorTier.thinkingLevel },
      systemInstruction: directorSystemInstruction,
      responseMimeType: 'application/json',
    },
  });

  type ParsedDirectorPayload = {
    verifyQuery?: string;
    directions?: Array<Partial<CreativeDirection>>;
    nextActions?: NextActionChip[];
  };

  let parsedDir = parseJsonLenient<ParsedDirectorPayload>(directorResponse.text, {});

  // P1-3: Explicit post-generation count & required-field validation (retry once if under-count)
  const validateDirectionCandidates = (dirs: Array<Partial<CreativeDirection>> | undefined) => {
    const list = Array.isArray(dirs) ? dirs : [];
    const requiredKeys: Array<keyof CreativeDirection> = [
      'visualWorld',
      'visualMotif',
      'themeId',
      'coreThesis',
      'observationalLens',
      'reversalHook',
    ];
    const missingFieldIssues: string[] = [];
    const validList = list.filter((d, i) => {
      if (!d || typeof d !== 'object') return false;
      const missing = requiredKeys.filter((k) => {
        const val = d[k];
        return typeof val !== 'string' || !val.trim();
      });
      if (missing.length > 0) {
        missingFieldIssues.push(`dir[${i}] 缺少字段: ${missing.join(',')}`);
        return false;
      }
      return true;
    });
    return { validList, missingFieldIssues };
  };

  let validation = validateDirectionCandidates(parsedDir.directions);
  if (validation.validList.length < EXPECTED_DIRECTION_COUNT) {
    console.warn(
      `[DirectorAudit][WARN] 首次产出仅 ${validation.validList.length}/${EXPECTED_DIRECTION_COUNT} 套有效方案（${validation.missingFieldIssues.join('；') || '数量不足'}），正在触发补齐重试...`
    );
    emit({
      phase: 'director',
      status: 'running',
      label: `Director 仅产出 ${validation.validList.length} 套方案，正在自动补齐至 ${EXPECTED_DIRECTION_COUNT} 套`,
      detail: '触发方向数与必填字段校验重试...',
    });
    const retryResp = await generateContentWithRetry(ai, {
      model: directorTier.model,
      contents: `${directorContents}

【严格校验失败重跑】你上一轮只返回了 ${validation.validList.length} 套有效方案（问题：${validation.missingFieldIssues.join('；') || 'directions 数组长度不足'}）。
本次必须补齐精确 ${EXPECTED_DIRECTION_COUNT} 套完整方案，且每套都必须非空填写 visualWorld、visualMotif、themeId、coreThesis、observationalLens、reversalHook 与 3 帧 sampleBeats。`,
      config: {
        thinkingConfig: { thinkingLevel: directorTier.thinkingLevel },
        systemInstruction: directorSystemInstruction,
        responseMimeType: 'application/json',
      },
    });
    const retryParsed = parseJsonLenient<ParsedDirectorPayload>(retryResp.text, {});
    const retryVal = validateDirectionCandidates(retryParsed.directions);
    if (retryVal.validList.length >= validation.validList.length) {
      parsedDir = retryParsed;
      validation = retryVal;
    }
  }

  if (validation.validList.length < EXPECTED_DIRECTION_COUNT) {
    console.error(
      `[DirectorAudit][ERROR] 重试后仍仅产出 ${validation.validList.length}/${EXPECTED_DIRECTION_COUNT} 套有效方案：${validation.missingFieldIssues.join('；') || '数量不足'}`
    );
    throw new Error(
      `导演方案数校验失败：期望 ${EXPECTED_DIRECTION_COUNT} 套完整方案，实际仅产出 ${validation.validList.length} 套（${validation.missingFieldIssues.join('；') || '模型未按要求补齐'}），请重试。`
    );
  }
  parsedDir.directions = validation.validList;

  emit({
    phase: 'director',
    status: 'done',
    label: `Director 已产出 ${Math.min(EXPECTED_DIRECTION_COUNT, parsedDir.directions.length)} 套差异化概念方案`,
    detail: parsedDir.directions?.[0]?.visualMetaphor || '已完成核心命题与主视觉隐喻设计',
    elapsedMs: Date.now() - tDir,
  });

  // --- STAGE 1 <-> STAGE 2 Targeted Back-and-Forth Verification ---
  const verifyQuery = parsedDir.verifyQuery?.trim();
  if (verifyQuery && verifyQuery.length >= 4 && !refinementFeedback) {
    const tCheck = Date.now();
    emit({
      phase: 'cross_check',
      status: 'running',
      label: 'Director ↔ Research 正在往返复核跨学科概念边界',
      detail: `复核问题：${verifyQuery}`,
    });
    try {
      const checkResp = await generateContentWithRetry(ai, {
        model: CREATIVE_MODEL_TIERS.fast_chat.model,
        contents: `原选题：${researchBrief.topic}\nDirector 提出的跨学科隐喻/事实复核问题：${verifyQuery}\n请用 1~2 句精准中文确认该类比的科学边界，避免误导观众。`,
        config: {
          thinkingConfig: { thinkingLevel: CREATIVE_MODEL_TIERS.fast_chat.thinkingLevel },
          systemInstruction: '你是严谨的科学顾问，只输出 1-2 句关于该跨学科类比适用边界的核验结论，不输出废话。',
        },
      });
      const note = checkResp.text?.trim();
      if (note) {
        researchBrief.scientificModels = [
          ...researchBrief.scientificModels,
          { name: '跨学科隐喻边界复核', boundary: note.slice(0, 140) },
        ].slice(0, 4);
      }
      emit({
        phase: 'cross_check',
        status: 'done',
        label: '概念边界往返核验通过',
        detail: note ? note.slice(0, 90) : '已确认跨学科隐喻表达严谨无误导',
        elapsedMs: Date.now() - tCheck,
      });
    } catch {
      emit({
        phase: 'cross_check',
        status: 'done',
        label: '概念边界复核完成',
        detail: '已保留原始已核实边界说明',
        elapsedMs: Date.now() - tCheck,
      });
    }
  }

  const rawDirs = Array.isArray(parsedDir.directions) ? parsedDir.directions.slice(0, EXPECTED_DIRECTION_COUNT) : [];
  const usedWorlds = new Set<VisualWorldId>();

  const directions: CreativeDirection[] = rawDirs.map((d, idx) => {
    const topicHint = `${researchBrief.topic} ${d.visualMetaphor || ''} ${d.coreThesis || ''}`;
    let { visualWorld, visualMotif } = normalizeVisualWorldAndMotif(
      d.visualWorld,
      d.visualMotif,
      topicHint,
      d.themeId
    );

    // Guarantee all 3 directions genuinely use distinct contrasting visual worlds!
    if (idx >= 1 && usedWorlds.has(visualWorld)) {
      const contrastingOrder: VisualWorldId[] =
        visualWorld === 'editorial-humanist'
          ? ['physical-matter', 'cosmic-3d']
          : ['editorial-humanist', 'physical-matter', 'cosmic-3d'];
      const nextWorld = contrastingOrder.find((w) => !usedWorlds.has(w)) ?? 'editorial-humanist';
      visualWorld = nextWorld;
      visualMotif = inferMotifForWorldAndTopic(nextWorld, topicHint);
    }
    usedWorlds.add(visualWorld);

    const worldMeta = VISUAL_WORLD_META[visualWorld];
    const motifMeta = VISUAL_MOTIF_META[visualMotif];
    const themeId: StyleThemeId = worldMeta.isLight
      ? 'editorial-paper'
      : normalizeThemeId(d.themeId, motifMeta.defaultThemeId);
    const audioId = normalizeAudioStyleId(
      d.recommendedAudioStyleId,
      visualWorld === 'editorial-humanist'
        ? 'monument-valley'
        : visualWorld === 'physical-matter'
          ? 'minimal-glass'
          : 'prometheus-epic'
    );
    const rawBeats = Array.isArray((d as { sampleBeats?: Partial<VibeScene>[] }).sampleBeats)
      ? ((d as { sampleBeats?: Partial<VibeScene>[] }).sampleBeats ?? []).slice(0, 3)
      : [];
    const sampleFallback = d.sampleScene as Partial<VibeScene> | undefined;
    const buildBeat = (b: Partial<VibeScene> | undefined, bIdx: number): VibeScene => {
      const stages = [0.14, 0.56, 0.92];
      const scales: CameraScale[] = ['micro', 'macro', 'reveal'];
      const roles: VibeScene['role'][] = ['hook', 'core', 'outro'];
      const rawNormalizedLayers = normalizeSceneVisualLayers(b?.visualLayers);
      const normalizedLayers = sanitizeVisualLayersForTopic(
        rawNormalizedLayers,
        `${researchBrief.topic} ${d.name || ''} ${b?.headline || ''}`
      );
      return {
        id: b?.id || `sample-${idx + 1}-${bIdx + 1}`,
        role: (b?.role as VibeScene['role']) || roles[bIdx] || 'core',
        durationSec: Number(b?.durationSec) || 2.8,
        headline: b?.headline || sampleFallback?.headline || researchBrief.topic.slice(0, 16),
        subline: b?.subline?.trim() || undefined,
        highlightKeyword: b?.highlightKeyword,
        visualStage: typeof b?.visualStage === 'number' ? b.visualStage : stages[bIdx] ?? 0.5,
        cameraScale: (b?.cameraScale as CameraScale) || scales[bIdx] || 'meso',
        tension: typeof b?.tension === 'number' ? b.tension : bIdx === 1 ? 0.86 : 0.38,
        visualEvent: normalizeVisualEvent(b?.visualEvent),
        visualLayers: normalizedLayers.length > 0 ? normalizedLayers : undefined,
        metricCallout: b?.metricCallout,
        visualType: 'procedural',
        drawCode: '',
        beatIntensity: Number(b?.beatIntensity) || 0.78,
        tempoScale: b?.tempoScale,
        audioMode: b?.audioMode,
        visualProps: {},
      };
    };

    const sampleBeats =
      rawBeats.length >= 2
        ? [0, 1, 2].map((bIdx) => buildBeat(rawBeats[bIdx] ?? rawBeats[rawBeats.length - 1], bIdx))
        : undefined;
    const primarySample = sampleBeats ? sampleBeats[1] : buildBeat(sampleFallback, 1);

    const planLetter = ['A', 'B', 'C'][idx] || String(idx + 1);
    return {
      id: d.id || `dir-${idx + 1}`,
      name: d.name || `方案 ${planLetter} · ${worldMeta.shortLabel}`,
      themeId,
      visualWorld,
      visualMotif,
      recommendedAudioStyleId: audioId,
      recommendedBpm: Number(d.recommendedBpm) || bgmAnalysis?.estimatedBpm || (idx === 0 ? 102 : idx === 1 ? 108 : 114),
      coreThesis: d.coreThesis || researchBrief.summary,
      observationalLens: d.observationalLens || '从一个具体又反常识的小切口带入整个故事',
      visualMetaphor: d.visualMetaphor || motifMeta.subtitle,
      crossDisciplinaryLens: d.crossDisciplinaryLens?.trim() || undefined,
      reversalHook: d.reversalHook || '用一句话的反常识画面打破惯性认知',
      audioMood: d.audioMood || '轻快引入 → 层层加速 → 高潮骤停 → 温暖收尾',
      palettePreview: motifMeta.palette ?? THEME_PALETTES[themeId],
      sampleScene: primarySample,
      sampleBeats,
    };
  });

  const nextActions = normalizeNextActions(parsedDir.nextActions, [
    {
      id: 'na-deep',
      label: '加强跨学科隐喻',
      prompt: '请把方案的跨学科视角和哲学余韵再推深一层，不要停留在表面科普',
      intent: 'refine_plan',
    },
    {
      id: 'na-restraint',
      label: '视觉更克制留白',
      prompt: '整体视觉克制一些，减少复杂线条，突出单一主隐喻的连贯变形',
      intent: 'refine_plan',
    },
    {
      id: 'na-hook',
      label: '前 3 秒钩子更狠',
      prompt: '把开场前 3 秒的反常识反转钩子改得更有冲击力和悬念',
      intent: 'refine_plan',
    },
  ]);

  return { researchBrief, directions, nextActions };
}

/**
 * Stage 3 (Production Agent): Unified visual world -> quantized multi-scene procedural authoring.
 */
export async function runProductionBuildPipeline(params: {
  ai: GoogleGenAI;
  skillRegistry: SkillRegistry;
  topic: string;
  researchBrief?: ResearchBrief | null;
  selectedDirection: CreativeDirection;
  aspectRatio: AspectRatio;
  targetDurationSec: number;
  bgmAnalysis?: BgmAnalysis | null;
  pilotMode?: boolean;
  lockedScriptDraft?: VoiceoverScriptDraft | null;
  emit: SignalEmitter;
}): Promise<{
  title: string;
  bpm: number;
  factsSummary: string[];
  scenes: VibeScene[];
  scriptDraft?: VoiceoverScriptDraft;
  customScore?: CustomMusicScore;
  buildAudit: VisualBuildAuditSummary;
  nextActions: NextActionChip[];
}> {
  const {
    ai,
    skillRegistry,
    topic,
    researchBrief,
    selectedDirection,
    aspectRatio,
    targetDurationSec,
    bgmAnalysis,
    pilotMode = false,
    lockedScriptDraft,
    emit,
  } = params;

  const safeDur = pilotMode ? 10 : clampTargetDurationSec(targetDurationSec);
  const tolSec = pilotMode ? 2 : getDurationToleranceSec(safeDur);
  const sceneCount = pilotMode ? 3 : recommendSceneCountForDuration(safeDur, 'classic-arc');
  const avgSceneSec = Number((safeDur / sceneCount).toFixed(1));
  const bgmContext = buildBgmPromptContext(bgmAnalysis);

  const tWorld = Date.now();
  emit({
    phase: 'world',
    status: 'running',
    label: pilotMode
      ? 'Production Agent 正在快速生成 10 秒开场样片（3 镜实机验证）'
      : 'Production Agent 正在建立全片统一的视觉世界与节奏骨架',
    detail: `围绕「${selectedDirection.visualMetaphor}」规划 ${sceneCount} 镜 · 目标 ${safeDur} 秒...`,
  });

  const factsLines = (researchBrief?.keyFacts ?? []).map(
    (f) => `${f.claim}（${f.detail}）`
  );
  const boundaryLines = (researchBrief?.scientificModels ?? []).map(
    (m) => `${m.name} 边界：${m.boundary}`
  );

  const prodTier = CREATIVE_MODEL_TIERS.production_build;

  // --- STAGE 2.5 (V4): Independent Pure-Text Scriptwriter + 4 Quality Gates ---
  const scriptDraft =
    lockedScriptDraft ??
    (await runScriptwriterStage({
      ai,
      topic,
      researchBrief,
      selectedDirection,
      targetDurationSec: safeDur,
      sceneCount,
      pilotMode,
      emit,
    }));

  const effectiveSceneCount =
    scriptDraft && scriptDraft.beats.length >= 3 ? scriptDraft.beats.length : sceneCount;

  const lockedScriptBlock =
    scriptDraft && scriptDraft.beats.length > 0
      ? `【Stage 2.5 独立编剧已锁定口播台词（最高优先级，严禁篡改！）】
你必须精确生成 ${effectiveSceneCount} 镜，第 i 镜的 \`headline\` 必须**一字不差地照搬**以下锁定台词第 i 句（严禁改成学术腔、严禁增删核心词！）。你只需专注为每一句锁定台词匹配精准的 \`visualBrief\`、\`carryOverElement\`、\`visualEvent\`、\`visualLayers\`、\`moodShift\`、\`impactEffect\` 与时长分配：
${scriptDraft.beats
  .map(
    (b, i) =>
      `${i + 1}. [${b.beatType}] 「${b.text}」${b.emphasisWord ? `（高亮词：${b.emphasisWord}）` : ''}${b.pauseAfterMs ? `（句尾停顿约 ${b.pauseAfterMs}ms）` : ''}`
  )
  .join('\n')}

`
      : '';

  // Give the user a clear signal before the main synthesis call
  emit({
    phase: 'storyboard',
    status: 'running',
    label: scriptDraft
      ? `正在以锁定口播稿为锚点，编排 ${effectiveSceneCount} 镜连续演化分镜`
      : `正在编写 ${effectiveSceneCount} 镜连续演化分镜与专属程序化绘图代码`,
    detail: bgmAnalysis?.dropTimeSec
      ? `核心转折将自动对齐 BGM 第 ${bgmAnalysis.dropTimeSec.toFixed(1)} 秒情绪爆发点`
      : `自动匹配 ${selectedDirection.recommendedBpm} BPM 节拍与声学起伏`,
  });

  const resolvedWorld = normalizeVisualWorldAndMotif(
    selectedDirection.visualWorld,
    selectedDirection.visualMotif,
    `${topic} ${selectedDirection.visualMetaphor}`,
    selectedDirection.themeId
  );

  const response = await generateContentWithRetry(ai, {
    model: prodTier.model,
    contents: `选题：${topic}
目标总时长：${safeDur} 秒（允许范围 ${safeDur - tolSec}s ~ ${safeDur + tolSec}s）
规划分镜节拍数：精确生成 ${effectiveSceneCount} 个快节奏分镜（平均每镜约 ${avgSceneSec} 秒，绝不拖沓！）
目标画面比例：${aspectRatio}
${bgmContext}

已确认的导演方向：
- 方案名：${selectedDirection.name}
- 摄影棚美学底座 visualWorld：${resolvedWorld.visualWorld}（${VISUAL_WORLD_META[resolvedWorld.visualWorld].name}）
- 视觉母题 visualMotif：${resolvedWorld.visualMotif}（${VISUAL_MOTIF_META[resolvedWorld.visualMotif].name}）
- 推荐 BPM：${bgmAnalysis?.estimatedBpm || selectedDirection.recommendedBpm}
- 故事核心观点：${selectedDirection.coreThesis}
- 切入视角：${selectedDirection.observationalLens}
- 视觉编排思路：${selectedDirection.visualMetaphor}
- 开场钩子：${selectedDirection.reversalHook}

${lockedScriptBlock}${researchBrief?.narrativeBridge ? `人文科普叙事桥与视觉契约（请贯穿全片）：
- 共情切口：${researchBrief.narrativeBridge.humanHook}
- 通俗核心类比：${researchBrief.narrativeBridge.coreMetaphor}
- 情绪弧线：${researchBrief.narrativeBridge.emotionalArc}${researchBrief.narrativeBridge.closingQuestion ? `\n- 结尾评论区互动提问（请自然落到最后一镜）：${researchBrief.narrativeBridge.closingQuestion}` : ''}
- 大白话转译：${researchBrief.narrativeBridge.plainLanguageNotes.join('；')}
- 全局视觉契约：${researchBrief.narrativeBridge.storyboardContract}

` : ''}已核实事实（供你转写成生动好懂的故事和具象数字对比，严禁照抄学术句式）：
${factsLines.join('\n') || '无补充'}

请严格仅输出一个合法 JSON 对象，确保：
1. 生成精确 ${sceneCount} 个连续推进的故事节拍（支持变速叙事节奏：开场沉淀或转折黑幕插卡可留足 3.2~4.2 秒，冲刺蒙太奇或结尾前「1.5 秒前序核心意象极速闪回闭环（Callback Recap）」可压缩至 1.4~1.8 秒，拒绝所有镜头等长像 PPT！）；${pilotMode ? '\n   （当前为【10 秒开场样片试跑模式】：3 镜分别为 第 1 镜灵魂提问/反常识钩子 → 第 2 镜具象递进/量化冲击 → 第 3 镜首波高潮结论，可搭配 impactEffect="radial-burst" 验证电影感重拍撞击！）' : '\n   （全片请构建【三波“蓄力→释放”小高潮】：在全片约 28%、60%、86% 位置各砸出一个震撼数字或反转结论，并在重鼓点/反转镜启用 impactEffect="radial-burst" 或 "flash-cut" 增强撞击力；历史/演化/量化题材可在底部附带极简 timelineLabel 与 timelineMetric 微标尺；横屏 16:9 可穿插 1~2 镜 layoutMode="split-left" 或 "hero-stamp"（配 heroStampText）打破单一字幕条；若涉及大转折可插 1 镜 role="interlude" + moodShift="blackout-interlude" + audioMode="hush"；并在后半段 70% 左右用 studioTone="parchment"↔"obsidian" 或 moodShift 完成光色大反转，最后一镜用走心的第二人称互动提问收尾！）'}
2. 从第 2 镜开始，每一镜都必须填写 \`carryOverElement\`，明确说明本镜画面是如何从上一镜已有核心图形自然变形/放大/演化而来的，杜绝 PPT 式凭空换图；
3. 每一镜都有明确的 \`visualEvent\` 和量身组合的 1~2 个 \`visualLayers\`（充分利用 14 种原语，相邻镜头必须有画面事件变化，绝不连续几镜原地不动！）；
4. 全程讲人话！每镜 \`headline\` 是一句 6~18 字的口语接力故事台词，绝大多数镜头 \`subline\` 填空字符串 \`""\`，严禁学术黑话与翻译腔！`,
    config: {
      thinkingConfig: { thinkingLevel: prodTier.thinkingLevel },
      systemInstruction: skillRegistry.composeSystemPrompt(
        'generate-project',
        `你是 Stage 3 Production Agent（千万播放量视觉短片编剧 + 场景图导演）。
你的任务是写出一部节奏紧凑、普通人一眼就看懂、画面每一拍都在推进的【精确 ${sceneCount} 镜、总时长约 ${safeDur} 秒（±${tolSec}s）】视觉短片：
1. 【高频视觉事件密度】：不要用 8～9 张静态图撑 1 分钟！平均每 **2.2～3.4 秒** 必须推进一个新节拍，让故事像电影剪辑一样有起承转合（钩子引入 → 具体事件/人物/数字递增 → 冲突加速 → 高潮瞬间断裂或反转 → 留白点题）。
2. 【无限场景图编排（Composable Scene Graph）】：你不是在套固定模板！每一镜都要根据这一句台词正在发生的事，从 14 种原语（\`metric-counter\` / \`scale-comparison\` / \`snowflake-crystal\` / \`gravity-particles\` / \`catenary-tension\` / \`fracture-burst\` / \`fluid-plume\` / \`spline-trajectory\` / \`lightcone-cosmos\` / \`orbital-gravity\` / \`network-pulse\` / \`ripple-wave\` / \`ink-presence\` / \`connection-bridge\`）中自由组合 1～2 个 \`visualLayers\`，并配好 \`visualEvent\`、\`label\`、\`secondaryLabel\`、\`direction\` 或 \`tension\`。关键数字/年份/倍数镜务必使用 \`metricCallout\` 或 \`metric-counter\` 给出肉眼可想象的对比！
3. 【单句接力大白话】：每镜 \`headline\` 为 6～18 字自然口语（上下句连起来能一口气流畅念完），绝大多数镜头 \`subline\` 留空 \`""\`（仅最后一镜或关键转折可留一句 <=18 字的温柔余韵）。**严禁学术论文腔、严禁出现“暴政”“临界相变边界”“屈曲失稳模型”“级联故障”等词！**
4. 【声音与节奏呼吸】：合理交替使用 \`audioMode\`（\`hush\` 静默蓄力 / \`normal\` 叙事 / \`accelerando\` 加速叠加 / \`sunrise-major\` 豁然开朗）。
5. 【具象人物与场景导演意图（visualBrief）】：每一镜的 \`visualBrief\` 必须明确写清画面里的【具体场景环境】（如城市天际线、暖光房间窗前、山谷远山、林荫街道、港口码头、公园长椅、书房、星空山丘）以及【人物角色、姿态、情绪与多人互动】（如“幼儿蹒跚学步、父母在一旁伸手守护”“两名角色面对面递出一本书并带对话气泡”“焦虑的青年独自站在奔走人群中”），供下游 Coding Agent 直接编写扁平精绘矢量角色与多层视差场景代码！
${VISUAL_WORLDS_GUIDE}`
      ),
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          bpm: { type: Type.INTEGER },
          factsSummary: { type: Type.ARRAY, items: { type: Type.STRING } },
          scenes: { type: Type.ARRAY, items: SCENE_SCHEMA },
          nextActions: NEXT_ACTION_SCHEMA,
        },
        required: ['title', 'bpm', 'factsSummary', 'scenes', 'nextActions'],
      },
    },
  });

  const parsed = parseJsonLenient<{
    title?: string;
    bpm?: number;
    factsSummary?: string[];
    scenes?: VibeScene[];
    nextActions?: NextActionChip[];
  }>(response.text, {});

  if (!Array.isArray(parsed.scenes) || parsed.scenes.length === 0) {
    throw new Error('分镜脚本解析异常（未生成有效镜头），请点击重试。');
  }

  const effectiveBpm =
    bgmAnalysis?.estimatedBpm || Number(parsed.bpm) || selectedDirection.recommendedBpm || 108;

  const validScales = new Set<CameraScale>(['micro', 'meso', 'macro', 'reveal']);
  const validMoodShifts = new Set<SceneMoodShift>([
    'neutral',
    'cold-tension',
    'crimson-pressure',
    'warm-sunrise',
    'starlight-release',
    'blackout-interlude',
    'whiteout-dawn',
  ]);
  const validRoles = new Set<VibeScene['role']>(['hook', 'analogy', 'core', 'interlude', 'outro']);
  const validStudioTones = new Set<StudioTone>(['auto', 'parchment', 'obsidian']);
  const validLayoutModes = new Set<SceneLayoutMode>(['cinema-bottom', 'split-left', 'hero-stamp']);
  const validImpacts = new Set<ImpactEffect>(['none', 'radial-burst', 'flash-cut']);
  const totalRaw = Math.max(1, parsed.scenes.length);
  const rawScenes = Array.isArray(parsed.scenes)
    ? parsed.scenes.map((s, idx) => {
        const frac = totalRaw <= 1 ? 0.5 : idx / Math.max(1, totalRaw - 1);
        const defaultScale: CameraScale =
          idx === 0 ? 'micro' : idx === totalRaw - 1 ? 'reveal' : frac < 0.55 ? 'meso' : 'macro';
        const normalizedLayers = sanitizeVisualLayersForTopic(
          normalizeSceneVisualLayers(s.visualLayers),
          `${topic} ${s.headline || ''}`
        );
        const normalizedRole: VibeScene['role'] = validRoles.has(s.role)
          ? s.role
          : idx === 0
            ? 'hook'
            : idx === totalRaw - 1
              ? 'outro'
              : 'core';
        const normalizedMood: SceneMoodShift | undefined = validMoodShifts.has(
          s.moodShift as SceneMoodShift
        )
          ? (s.moodShift as SceneMoodShift)
          : normalizedRole === 'interlude'
            ? 'blackout-interlude'
            : undefined;
        const normalizedTone: StudioTone | undefined = validStudioTones.has(s.studioTone as StudioTone)
          ? (s.studioTone as StudioTone)
          : undefined;
        const normalizedLayout: SceneLayoutMode | undefined = validLayoutModes.has(
          s.layoutMode as SceneLayoutMode
        )
          ? (s.layoutMode as SceneLayoutMode)
          : undefined;
        const normalizedImpact: ImpactEffect | undefined = validImpacts.has(
          s.impactEffect as ImpactEffect
        )
          ? (s.impactEffect as ImpactEffect)
          : undefined;
        const lockedBeat =
          scriptDraft && scriptDraft.beats.length === totalRaw
            ? scriptDraft.beats[idx]
            : undefined;
        return {
          ...s,
          id: s.id || `scene-${idx + 1}`,
          headline: lockedBeat ? lockedBeat.text : s.headline,
          highlightKeyword: lockedBeat?.emphasisWord || s.highlightKeyword,
          role: normalizedRole,
          moodShift: normalizedMood,
          studioTone: normalizedTone,
          layoutMode: normalizedLayout,
          impactEffect: normalizedImpact,
          timelineLabel: s.timelineLabel?.trim().slice(0, 18) || undefined,
          timelineMetric: s.timelineMetric?.trim().slice(0, 18) || undefined,
          heroStampText: s.heroStampText?.trim().slice(0, 10) || undefined,
          subline: s.subline?.trim() || undefined,
          visualType: 'procedural' as const,
          visualEvent: normalizeVisualEvent(s.visualEvent),
          visualLayers: normalizedLayers.length > 0 ? normalizedLayers : undefined,
          visualStage:
            typeof s.visualStage === 'number' && Number.isFinite(s.visualStage)
              ? Math.max(0, Math.min(1, s.visualStage))
              : Number((0.06 + frac * 0.90).toFixed(3)),
          cameraScale: validScales.has(s.cameraScale as CameraScale)
            ? (s.cameraScale as CameraScale)
            : defaultScale,
          tension:
            typeof s.tension === 'number' && Number.isFinite(s.tension)
              ? Math.max(0, Math.min(1, s.tension))
              : normalizedRole === 'core'
                ? 0.85
                : normalizedRole === 'interlude'
                  ? 0.18
                  : normalizedRole === 'outro'
                    ? 0.32
                    : 0.52,
          drawCode: '',
          visualProps: s.visualProps ?? {},
        };
      })
    : [];

  const quantizedRaw = quantizeScenesToBeatMap(rawScenes, effectiveBpm, {
    targetDurationSec: safeDur,
    toleranceSec: tolSec,
  });

  // P0-2: Post-generation total duration enforcement with proportional redistribution
  const minAllowedSec = Math.max(4, safeDur - tolSec);
  const maxAllowedSec = safeDur + tolSec;
  let quantizedScenes = quantizedRaw;
  const sumDur = (list: VibeScene[]) => list.reduce((acc, s) => acc + (Number(s.durationSec) || 0), 0);
  const initialTotalSec = sumDur(quantizedScenes);

  if (initialTotalSec < minAllowedSec || initialTotalSec > maxAllowedSec) {
    const scale = safeDur / Math.max(0.1, initialTotalSec);
    quantizedScenes = quantizedScenes.map((s) => ({
      ...s,
      durationSec: Number(Math.max(1.8, (Number(s.durationSec) || 2.5) * scale).toFixed(2)),
    }));
    const redistributedTotalSec = sumDur(quantizedScenes);
    if (redistributedTotalSec < minAllowedSec || redistributedTotalSec > maxAllowedSec) {
      throw new Error(
        `分镜总时长校验失败：产出 ${redistributedTotalSec.toFixed(1)}s，超出目标范围 ${minAllowedSec}s~${maxAllowedSec}s（目标 ${safeDur}s ± ${tolSec}s）。`
      );
    }
  }

  emit({
    phase: 'world',
    status: 'done',
    label: '分镜故事脚本与节拍骨架生成完成',
    detail: `共 ${quantizedScenes.length} 镜 · 总时长 ${quantizedScenes.reduce((acc, s) => acc + s.durationSec, 0).toFixed(1)}s`,
    elapsedMs: Date.now() - tWorld,
  });

  const projectTitle = parsed.title?.trim() || topic;
  const isLightStudio = VISUAL_WORLD_META[resolvedWorld.visualWorld].isLight;

  // --- STAGE 3B (PARALLEL): Real Bespoke Per-Beat `drawCode` Authoring + Original AI Custom Music Score ---
  const tScore = Date.now();
  emit({
    phase: 'score',
    status: 'running',
    label: 'Composer Agent 正在根据本片分镜情绪全新谱写原创多轨乐谱',
    detail: `量身定制调式、主旋律音符、和弦走向与乐器编配（告别固定模板）...`,
  });

  const [codedScenes, composedScore] = await Promise.all([
    authorBespokeDrawCodeForScenes({
      ai,
      topic,
      visualWorld: resolvedWorld.visualWorld,
      visualMotif: resolvedWorld.visualMotif,
      visualMetaphor: selectedDirection.visualMetaphor,
      storyboardContract: researchBrief?.narrativeBridge?.storyboardContract,
      aspectRatio,
      isLight: isLightStudio,
      scenes: quantizedScenes,
      emit,
    }),
    composeCustomMusicScore({
      ai,
      topic,
      title: projectTitle,
      audioMood: selectedDirection.audioMood,
      targetBpm: effectiveBpm,
      scenes: quantizedScenes,
    }).catch(() => undefined),
  ]);

  emit({
    phase: 'score',
    status: 'done',
    label: composedScore
      ? `原创配乐谱写完成：《${composedScore.title}》`
      : '已完成节奏配乐配置',
    detail: composedScore
      ? formatScoreSummary(composedScore)
      : `使用 ${effectiveBpm} BPM 节拍引擎`,
    elapsedMs: Date.now() - tScore,
  });

  // --- STAGE 3C: Real Headless Sandbox Dry-Run Repair + Semantic Visual-Copy Critic QA Gate ---
  const { scenes: verifiedScenes, audit } = await runSandboxAndSemanticQaGate({
    ai,
    topic,
    visualWorld: resolvedWorld.visualWorld,
    aspectRatio,
    isLight: isLightStudio,
    scenes: codedScenes,
    score: composedScore,
    emit,
  });

  emit({
    phase: 'storyboard',
    status: 'done',
    label: `全片 ${verifiedScenes.length} 镜工程与原创配乐全部通过质检`,
    detail: `${audit.svgVerifiedCount ?? 0}/${audit.totalScenes} 镜开放世界分层 SVG · ${audit.codeVerifiedCount}/${audit.totalScenes} 镜动态叠层验证通过 · 总时长 ${verifiedScenes.reduce((acc, s) => acc + s.durationSec, 0).toFixed(1)}s`,
    elapsedMs: Date.now() - tWorld,
  });

  const filteredActions = Array.isArray(parsed.nextActions)
    ? parsed.nextActions.filter(
        (a) =>
          a &&
          a.intent !== 'build_video' &&
          !/开始生成视频|确认方案/.test(a.label || '')
      )
    : undefined;

  const nextActions = normalizeNextActions(filteredActions, [
    {
      id: 'st-hook',
      label: '把第 1 镜画面改得更抓人',
      prompt: '重写第 1 镜的专属绘图代码，让开场意象更有冲击力与辨识度',
      intent: 'edit_scene',
    },
    {
      id: 'st-pace',
      label: '压缩全片节奏更紧凑',
      prompt: '把各镜文案再精炼一些，高潮前留出 1 处呼吸感停顿',
      intent: 'edit_global',
    },
    {
      id: 'st-publish',
      label: '生成发布标题与封面文案',
      prompt: '为这条视频生成抖音/B站高点击标题和封面文案',
      intent: 'export_publish',
    },
  ]);

  const finalAudit: VisualBuildAuditSummary = {
    ...audit,
    scriptAudit: scriptDraft?.qualityReport,
  };

  return {
    title: projectTitle,
    bpm: composedScore?.bpm || effectiveBpm,
    factsSummary:
      Array.isArray(parsed.factsSummary) && parsed.factsSummary.length > 0
        ? parsed.factsSummary
        : factsLines,
    scenes: verifiedScenes,
    scriptDraft: scriptDraft ?? undefined,
    customScore: composedScore,
    buildAudit: finalAudit,
    nextActions,
  };
}

const CRYSTAL_TOPIC_RE = /雪|冰|霜|晶|冬|寒|分形|snow|ice|frost|crystal|fractal/i;

function sanitizeVisualLayersForTopic(
  layers: ReturnType<typeof normalizeSceneVisualLayers>,
  topicText: string
): ReturnType<typeof normalizeSceneVisualLayers> {
  if (CRYSTAL_TOPIC_RE.test(topicText)) return layers;
  return layers.map((layer) =>
    layer.primitive === 'snowflake-crystal'
      ? {
          ...layer,
          primitive: 'network-pulse',
        }
      : layer
  );
}
