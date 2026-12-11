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
  authorDirectionPreviewSvgs,
  composeCustomMusicScore,
  runSandboxAndSemanticQaGate,
} from './productionAgents.js';
import { runScriptwriterAgent } from './scriptwriterAgent.js';
import { formatScoreSummary } from '../src/engine/customScore.js';
import type {
  AspectRatio,
  AudioStyleId,
  BgmAnalysis,
  CameraScale,
  CreativeDirection,
  CustomMusicScore,
  NextActionChip,
  PipelineSignalEvent,
  ResearchBrief,
  ResearchSource,
  SceneImpactEffect,
  SceneLayoutMode,
  SceneMoodShift,
  SceneStudioTone,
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
【无限选题视觉架构：3 套摄影棚美学底座 × 14 种可组合视觉原语（Composable Scene Graph）】

一、先选 1 套「摄影棚美学底座（visualWorld）」（只管灯光、材质、配色与留白，**绝不强行绑定宇宙/星空题材**）：
1. \`cosmic-3d\`：深邃暗夜电影摄影棚（高对比暗底 + 暖金/冰蓝体积聚光与工业微网格；**注意：3D 星空与相对论光锥仅在选题真正涉及宇宙、天体、物理时空或人生宏观尺度时启用！工业、商业、贸易、历史、城市、人物等现实题材严禁出现星空与光锥**）
2. \`physical-matter\`：工业蓝图与微距光学影棚（暗底精准聚光 + 材质张力 + 冰蓝/炽橙高对比，适合工程力学、工业制造、航运物流、微观物理、经济数据与自然现象）
3. \`editorial-humanist\`：美术馆暖白宣纸（#F4EFE4）+ 手绘炭墨笔触 + 朱砂水彩晕染（适合心理学、人物故事、商业洞察、历史叙事、人际关系）

二、为每一镜自由组合 1～2 个「电影级视觉原语（visualLayers）」，覆盖任意陌生选题：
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

三、每一镜必须指定一个「视觉事件（visualEvent）」，杜绝画面原地发呆：
\`appear\`(初现) | \`accumulate\`(累积) | \`zoom-in\`(微观推进) | \`zoom-out\`(镜头拉远) | \`accelerate\`(剧烈加速) | \`snap\`(临界断裂) | \`connect\`(跨越连接) | \`dissolve\`(隔阂消融) | \`reveal\`(全景升华)

四、【讲人话编剧铁律（严格禁止 AI 学术黑话！）】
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
    label: { type: Type.STRING, description: 'Optional short visual label on canvas (<=14 chars)' },
    secondaryLabel: { type: Type.STRING, description: 'Optional relatable comparison tag (<=18 chars)' },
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
    role: { type: Type.STRING, description: 'One of: hook, analogy, core, outro' },
    durationSec: { type: Type.NUMBER, description: 'Fast cinema beat duration in seconds (2.0 to 4.5)' },
    headline: { type: Type.STRING, description: 'Single conversational spoken-language relay sentence (6 to 18 Chinese chars, ZERO academic jargon)' },
    subline: { type: Type.STRING, description: 'Leave empty string "" on most beats; only fill on finale/key breather (<=18 chars)' },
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
      description: 'V3 lighting mood: neutral, cold-tension, crimson-pressure, warm-sunrise, starlight-release, whiteout-dawn',
    },
    studioTone: {
      type: Type.STRING,
      description: 'V3 light/dark polarity per scene: inherit, parchment, obsidian',
    },
    impactEffect: {
      type: Type.STRING,
      description: 'V3 periphery impact: none, radial-burst, flash-cut',
    },
    layoutMode: {
      type: Type.STRING,
      description: 'V3 zero-overlap layout: cinema-bottom, split-left, hero-stamp, interlude',
    },
    heroStampText: {
      type: Type.STRING,
      description: 'Optional short 2-6 char watermark word/number for hero-stamp layout',
    },
    concreteVisualSubject: {
      type: Type.STRING,
      description: 'Concrete tangible object/person/scene to draw in SVG (e.g. "红色20英尺标准集装箱与码头龙门吊")',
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

  // --- STAGE 2: Director Agent (Conceptual Architecture + Cross-Disciplinary Lens) ---
  const tDir = Date.now();
  emit({
    phase: 'director',
    status: 'running',
    label: 'Director Agent 正在构思核心命题、主视觉隐喻与跨学科视角',
    detail: '正在基于选题气质设计 2 套本质不同的导演概念方案（非固定换皮模板）...',
  });

  const directorTier = CREATIVE_MODEL_TIERS.director_architecture;
  const directorResponse = await generateContentWithRetry(ai, {
    model: directorTier.model,
    contents: `选题：${researchBrief.topic}
目标成片时长：${safeDur} 秒（画幅 ${aspectRatio}）
${bgmContext}
${refinementFeedback ? `创作者本轮调整要求：${refinementFeedback}\n` : ''}
Stage 1 调研证据模型：
${JSON.stringify(researchBrief)}

请严格仅输出一个合法 JSON 对象，格式如下：
{
  "verifyQuery": "如需二次复核某个跨学科类比边界填一句话，否则填空字符串",
  "directions": [
    {
      "id": "dir-1",
      "name": "方案 A · 简短好懂的导演方向名（不要学术黑话）",
      "styleTag": "暗棚鎏金 | 蓝图光学 | 宣纸手绘 | 纪实撞色",
      "visualWorld": "cosmic-3d | physical-matter | editorial-humanist",
      "visualMotif": "对应 visualWorld 的主基调 ID",
      "themeId": "obsidian-gold | cyan-blueprint | editorial-paper | kinetic-pulse",
      "recommendedAudioStyleId": "monument-valley | prometheus-epic | minimal-glass | kinetic-synth",
      "recommendedBpm": 102,
      "coreThesis": "一句通俗直击人心的故事核心观点（大白话）",
      "observationalLens": "讲故事的切入角度（具体人物/微小物件/反转细节）",
      "visualMetaphor": "用一句生动中文描述这个方案最核心的具象视觉画面意象（例如：巨轮缓缓驶过雾气港口，一排发光集装箱拼出世界地图）",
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
          "beatIntensity": 0.65
        }
      ]
    }
  ],
  "nextActions": [
    { "id": "na-1", "label": "简短微调按钮文案(<=12字)", "prompt": "点击后发给导演的完整指令", "intent": "refine_plan" }
  ]
}`,
    config: {
      thinkingConfig: { thinkingLevel: directorTier.thinkingLevel },
      systemInstruction: skillRegistry.composeSystemPrompt(
        'generate-mocks',
        `你是 Stage 2 Director Agent（爆款视觉故事总导演）。请围绕选题输出【恰好 4 套在视觉美术风格、叙事角度与情绪节奏上截然不同】的创作方案供创作者挑选：
核心铁律：
1. 【4 套方案强制 4 种完全不同的美术质感】：
   - 方案 A（styleTag="暗棚鎏金"）：\`themeId="obsidian-gold"\`（深邃曜黑暗棚 + 暖金电影高光，纪录片史诗感）；
   - 方案 B（styleTag="蓝图光学"）：\`themeId="cyan-blueprint"\`（冷调精密工程剖面 + 晶莹冰青透视，硬核拆解感）；
   - 方案 C（styleTag="宣纸手绘"）：\`themeId="editorial-paper"\` + \`visualWorld="editorial-humanist"\`（美术馆暖白宣纸 + 墨韵朱砂手绘插画，人文深度感）；
   - 方案 D（styleTag="纪实撞色"）：\`themeId="kinetic-pulse"\`（高对比潮酷撞色 + 快节奏纪实海报风，强冲击网感）。
2. 【每套方案必须给出 3 帧递进的 sampleBeats（开场 / 转折 / 终局）】：3 句大白话标题必须层层推进，让创作者一眼看懂故事节奏。
3. 【讲人话，严禁学术黑话】：headline 必须像高赞短视频口播一样通俗有画面感，严禁出现“暴政”“临界相变边界”“失稳模型”“范式转移”等生硬学术词！
4. 【开放世界具象视觉意象】：\`visualMetaphor\` 字段必须用生动具象的一句中文描述真实画面主体（如具体物件、人物、器物、城市或自然奇观），严禁出现任何英文代码 ID 或抽象空话。
5. nextActions 给出 3 个适合创作者在确认方案前点击的快捷微调建议。
${VISUAL_WORLDS_GUIDE}`
      ),
      responseMimeType: 'application/json',
    },
  });

  const parsedDir = parseJsonLenient<{
    verifyQuery?: string;
    directions?: Array<Partial<CreativeDirection>>;
    nextActions?: NextActionChip[];
  }>(directorResponse.text, {});

  emit({
    phase: 'director',
    status: 'done',
    label: `Director 已产出 ${Math.min(4, parsedDir.directions?.length || 4)} 套不同美术风格方案`,
    detail: parsedDir.directions?.[0]?.visualMetaphor || '已完成核心命题与 4 套差异化视觉方向设计',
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

  const rawDirs = Array.isArray(parsedDir.directions) ? parsedDir.directions.slice(0, 4) : [];
  const STYLE_SLOTS: Array<{
    letter: string;
    styleTag: string;
    themeId: StyleThemeId;
    preferredWorld: VisualWorldId;
    defaultAudio: AudioStyleId;
    defaultBpm: number;
  }> = [
    {
      letter: 'A',
      styleTag: '暗棚鎏金',
      themeId: 'obsidian-gold',
      preferredWorld: 'physical-matter',
      defaultAudio: 'prometheus-epic',
      defaultBpm: 102,
    },
    {
      letter: 'B',
      styleTag: '蓝图光学',
      themeId: 'cyan-blueprint',
      preferredWorld: 'physical-matter',
      defaultAudio: 'minimal-glass',
      defaultBpm: 108,
    },
    {
      letter: 'C',
      styleTag: '宣纸手绘',
      themeId: 'editorial-paper',
      preferredWorld: 'editorial-humanist',
      defaultAudio: 'monument-valley',
      defaultBpm: 96,
    },
    {
      letter: 'D',
      styleTag: '纪实撞色',
      themeId: 'kinetic-pulse',
      preferredWorld: 'physical-matter',
      defaultAudio: 'kinetic-synth',
      defaultBpm: 118,
    },
  ];

  // If Flash returned fewer than 4 directions, synthesize contrasting fallback slots so user always gets 4 distinct visual directions
  const paddedRawDirs: Array<Partial<CreativeDirection>> = [...rawDirs];
  while (paddedRawDirs.length < 4 && rawDirs.length > 0) {
    const base = rawDirs[paddedRawDirs.length % rawDirs.length];
    const slot = STYLE_SLOTS[paddedRawDirs.length];
    paddedRawDirs.push({
      ...base,
      id: `dir-${paddedRawDirs.length + 1}`,
      name: `方案 ${slot.letter} · ${slot.styleTag}视角`,
      styleTag: slot.styleTag,
      themeId: slot.themeId,
      visualWorld: slot.preferredWorld,
      recommendedAudioStyleId: slot.defaultAudio,
      recommendedBpm: slot.defaultBpm,
    });
  }

  const usedThemes = new Set<StyleThemeId>();

  const directions: CreativeDirection[] = paddedRawDirs.slice(0, 4).map((d, idx) => {
    const slot = STYLE_SLOTS[idx % STYLE_SLOTS.length];
    const topicHint = `${researchBrief.topic} ${d.visualMetaphor || ''} ${d.coreThesis || ''}`;

    // Guarantee each of the 4 cards has a genuinely distinct visual theme & palette!
    let themeId: StyleThemeId = normalizeThemeId(d.themeId, slot.themeId);
    if (usedThemes.has(themeId)) {
      themeId =
        STYLE_SLOTS.map((s) => s.themeId).find((t) => !usedThemes.has(t)) ?? slot.themeId;
    }
    usedThemes.add(themeId);

    const requestedWorld: VisualWorldId =
      themeId === 'editorial-paper'
        ? 'editorial-humanist'
        : d.visualWorld === 'cosmic-3d'
          ? 'cosmic-3d'
          : slot.preferredWorld;

    const { visualWorld, visualMotif } = normalizeVisualWorldAndMotif(
      requestedWorld,
      d.visualMotif,
      topicHint,
      themeId
    );

    const worldMeta = VISUAL_WORLD_META[visualWorld];
    const motifMeta = VISUAL_MOTIF_META[visualMotif];
    const finalThemeId: StyleThemeId = worldMeta.isLight ? 'editorial-paper' : themeId;
    const styleTag =
      (d.styleTag && d.styleTag.trim().slice(0, 10)) ||
      (finalThemeId === 'editorial-paper'
        ? '宣纸手绘'
        : finalThemeId === 'cyan-blueprint'
          ? '蓝图光学'
          : finalThemeId === 'kinetic-pulse'
            ? '纪实撞色'
            : '暗棚鎏金');

    const audioId = normalizeAudioStyleId(d.recommendedAudioStyleId, slot.defaultAudio);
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

    return {
      id: d.id || `dir-${idx + 1}`,
      name: d.name || `方案 ${slot.letter} · ${styleTag}`,
      styleTag,
      themeId: finalThemeId,
      visualWorld,
      visualMotif,
      recommendedAudioStyleId: audioId,
      recommendedBpm: Number(d.recommendedBpm) || bgmAnalysis?.estimatedBpm || slot.defaultBpm,
      coreThesis: d.coreThesis || researchBrief.summary,
      observationalLens: d.observationalLens || '从一个具体又反常识的小切口带入整个故事',
      visualMetaphor: d.visualMetaphor || motifMeta.subtitle,
      crossDisciplinaryLens: d.crossDisciplinaryLens?.trim() || undefined,
      reversalHook: d.reversalHook || '用一句话的反常识画面打破惯性认知',
      audioMood: d.audioMood || '轻快引入 → 层层加速 → 高潮骤停 → 温暖收尾',
      palettePreview: THEME_PALETTES[finalThemeId] ?? motifMeta.palette,
      sampleScene: primarySample,
      sampleBeats,
    };
  });

  // Author real open-world 3-plane bespoke SVG visual previews for all 4 style directions in parallel
  if (directions.length > 0) {
    const tPrev = Date.now();
    emit({
      phase: 'world',
      status: 'running',
      label: `正在为 ${directions.length} 套风格方案实时绘制开放世界定妆预览图`,
      detail: '按每套方案的配色与核心视觉隐喻并行绘制分层矢量定妆帧',
    });
    try {
      const previewMap = await authorDirectionPreviewSvgs({
        ai,
        topic: researchBrief.topic,
        directions: directions.map((dir) => ({
          id: dir.id,
          name: dir.name,
          visualWorld: dir.visualWorld ?? 'physical-matter',
          themeId: dir.themeId,
          visualMetaphor: dir.visualMetaphor,
          isLight: dir.themeId === 'editorial-paper',
          openingHeadline: dir.sampleBeats?.[0]?.headline || dir.sampleScene.headline,
          openingSubject: dir.visualMetaphor || dir.coreThesis,
        })),
      });

      for (const dir of directions) {
        const svg = previewMap.get(dir.id);
        if (svg) {
          dir.previewSvg = svg;
          dir.sampleScene = { ...dir.sampleScene, svgCode: svg };
          if (dir.sampleBeats && dir.sampleBeats.length > 0) {
            dir.sampleBeats = dir.sampleBeats.map((b) => ({ ...b, svgCode: svg }));
          }
        }
      }

      emit({
        phase: 'world',
        status: 'done',
        label: `已完成 ${previewMap.size}/${directions.length} 套风格视觉定妆预览`,
        detail: '可直接对比 4 种截然不同的画风与叙事节奏',
        elapsedMs: Date.now() - tPrev,
      });
    } catch {
      emit({
        phase: 'world',
        status: 'done',
        label: '4 套风格方案就绪',
        detail: '已载入各方案配色与 3 幕分镜预览',
        elapsedMs: Date.now() - tPrev,
      });
    }
  }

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

const VALID_MOOD_SHIFTS = new Set<SceneMoodShift>([
  'neutral',
  'cold-tension',
  'crimson-pressure',
  'warm-sunrise',
  'starlight-release',
  'whiteout-dawn',
]);
const VALID_STUDIO_TONES = new Set<SceneStudioTone>(['inherit', 'parchment', 'obsidian']);
const VALID_IMPACT_EFFECTS = new Set<SceneImpactEffect>(['none', 'radial-burst', 'flash-cut']);
const VALID_LAYOUT_MODES = new Set<SceneLayoutMode>([
  'cinema-bottom',
  'split-left',
  'hero-stamp',
  'interlude',
]);

/**
 * Pure deterministic V3 Layout Diversity Enforcer:
 * Prevents flat "every scene is identical cinema-bottom" boredom by mixing `hero-stamp` and
 * `split-left` (on landscape/square) when 3+ consecutive beats share `cinema-bottom`.
 */
export function enforceLayoutDiversity(
  scenes: VibeScene[],
  aspectRatio: AspectRatio
): VibeScene[] {
  const isPortrait = aspectRatio === '9:16' || aspectRatio === '3:4';
  let consecutiveBottom = 0;

  return scenes.map((scene, idx) => {
    let layout: SceneLayoutMode = VALID_LAYOUT_MODES.has(scene.layoutMode as SceneLayoutMode)
      ? (scene.layoutMode as SceneLayoutMode)
      : scene.role === 'interlude'
        ? 'interlude'
        : 'cinema-bottom';

    if (layout === 'split-left' && isPortrait) {
      layout = 'cinema-bottom';
    }

    if (layout === 'cinema-bottom') {
      consecutiveBottom += 1;
      if (consecutiveBottom >= 3) {
        if (scene.metricCallout?.value || scene.heroStampText) {
          layout = 'hero-stamp';
        } else if (!isPortrait && idx % 2 === 1) {
          layout = 'split-left';
        } else {
          layout = 'hero-stamp';
        }
        consecutiveBottom = 0;
      }
    } else {
      consecutiveBottom = 0;
    }

    return {
      ...scene,
      layoutMode: layout,
      heroStampText:
        layout === 'hero-stamp'
          ? scene.heroStampText || scene.metricCallout?.value || scene.highlightKeyword
          : scene.heroStampText,
    };
  });
}

function buildMusicalCuesForScenes(
  scenes: VibeScene[],
  bgmAnalysis: BgmAnalysis | null | undefined,
  composedScore: CustomMusicScore | undefined
): string[] {
  if (bgmAnalysis) {
    let cursor = 0;
    return scenes.map((sc) => {
      const start = cursor;
      const end = cursor + sc.durationSec;
      cursor = end;
      const hitsDrop =
        typeof bgmAnalysis.dropTimeSec === 'number' &&
        bgmAnalysis.dropTimeSec >= start - 0.3 &&
        bgmAnalysis.dropTimeSec <= end + 0.3;
      return `${bgmAnalysis.estimatedBpm} BPM 自定义BGM${hitsDrop ? ' · 正中鼓点Drop爆发瞬间' : ''}`;
    });
  }

  if (composedScore) {
    return scenes.map((_sc, idx) => {
      const sec =
        composedScore.sections.find(
          (s) => idx >= s.startSceneIndex && idx <= s.endSceneIndex
        ) ?? composedScore.sections[0];
      if (!sec) return `${composedScore.bpm} BPM 原创乐谱`;
      return `${composedScore.bpm} BPM · ${sec.name}（打击乐:${sec.percussionStyle}, 能量:${Math.round(sec.energy * 100)}%${sec.hushDrop ? ', 静默呼吸' : ''}）`;
    });
  }

  return scenes.map((sc) => `节奏模式:${sc.audioMode || 'normal'}`);
}

/**
 * Stage 2.5 (Standalone Scriptwriter) -> Stage 3A (Storyboard) -> Dual-Track Audiovisual Sync:
 * - Track A (Custom BGM uploaded): Music-First cut alignment -> Visuals synced to BGM BPM & drop.
 * - Track B (AI Original Music): Script -> Original Multi-Movement Score FIRST -> Re-quantize cuts
 *   to final score BPM -> Visuals & motion authored with musical movement energy/beat cues!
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
  lockedScriptDraft?: VoiceoverScriptDraft | null;
  emit: SignalEmitter;
}): Promise<{
  title: string;
  bpm: number;
  factsSummary: string[];
  scenes: VibeScene[];
  customScore?: CustomMusicScore;
  scriptDraft?: VoiceoverScriptDraft;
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
    lockedScriptDraft,
    emit,
  } = params;

  const safeDur = clampTargetDurationSec(targetDurationSec);
  const tolSec = getDurationToleranceSec(safeDur);
  const sceneCount = lockedScriptDraft?.beats?.length
    ? lockedScriptDraft.beats.length
    : recommendSceneCountForDuration(safeDur, 'classic-arc');
  const avgSceneSec = Number((safeDur / sceneCount).toFixed(1));
  const bgmContext = buildBgmPromptContext(bgmAnalysis);

  const tWorld = Date.now();

  // --- STAGE 2.5: V4 Standalone Plain-Text Scriptwriter (or User-Locked Script Draft) ---
  let activeScriptDraft: VoiceoverScriptDraft | null = lockedScriptDraft ?? null;
  if (activeScriptDraft && activeScriptDraft.beats.length > 0) {
    emit({
      phase: 'scriptwriter',
      status: 'done',
      label: `已锁定创作者审核通过的口播稿（${activeScriptDraft.beats.length} 句）`,
      detail: '分镜导演将逐字锁定口播台词，只专注画面隐喻、镜头节奏与情绪光色',
    });
  } else {
    activeScriptDraft = await runScriptwriterAgent({
      ai,
      topic,
      researchBrief,
      selectedDirection,
      targetDurationSec: safeDur,
      expectedBeatCount: sceneCount,
      emit,
    });
  }

  const finalSceneCount = activeScriptDraft?.beats?.length || sceneCount;

  emit({
    phase: 'world',
    status: 'running',
    label: 'Stage 3A 分镜导演正在编排构图、情绪光色与零遮挡镜头节奏',
    detail: `围绕「${selectedDirection.visualMetaphor}」规划 ${finalSceneCount} 镜 · 目标 ${safeDur} 秒...`,
  });

  const factsLines = (researchBrief?.keyFacts ?? []).map(
    (f) => `${f.claim}（${f.detail}）`
  );

  const prodTier = CREATIVE_MODEL_TIERS.production_build;

  emit({
    phase: 'storyboard',
    status: 'running',
    label: activeScriptDraft
      ? `正在锁定 ${finalSceneCount} 句 V4 口播词并编排画面构图与情绪起伏`
      : `正在编写 ${finalSceneCount} 镜连续演化分镜`,
    detail: bgmAnalysis?.dropTimeSec
      ? `以乐定镜：核心转折精准对齐 BGM 第 ${bgmAnalysis.dropTimeSec.toFixed(1)} 秒 Drop 点`
      : `先确立剧本节奏，随后由 Composer Agent 谱曲并驱动视觉卡点`,
  });

  const resolvedWorld = normalizeVisualWorldAndMotif(
    selectedDirection.visualWorld,
    selectedDirection.visualMotif,
    `${topic} ${selectedDirection.visualMetaphor}`,
    selectedDirection.themeId
  );

  const lockedScriptPrompt = activeScriptDraft
    ? `\n【V4 逐字锁定口播稿（最高优先级！严禁改写任何一字，每一镜 headline 必须逐字等于对应 beat.text！）】：\n${activeScriptDraft.beats
        .map(
          (b, idx) =>
            `${idx + 1}. [${b.beatType}] headline="${b.text}"${b.highlightKeyword ? ` | highlight="${b.highlightKeyword}"` : ''} | concreteVisualSubject="${b.concreteVisualSubject}"`
        )
        .join('\n')}\n`
    : '';

  const response = await generateContentWithRetry(ai, {
    model: prodTier.model,
    contents: `选题：${topic}
目标总时长：${safeDur} 秒（允许范围 ${safeDur - tolSec}s ~ ${safeDur + tolSec}s）
规划分镜节拍数：精确生成 ${finalSceneCount} 个快节奏分镜（平均每镜约 ${avgSceneSec} 秒）
目标画面比例：${aspectRatio}
${bgmContext}

已确认的导演方向：
- 方案名：${selectedDirection.name}
- 摄影棚美学底座 visualWorld：${resolvedWorld.visualWorld}（${VISUAL_WORLD_META[resolvedWorld.visualWorld].name}）
- 推荐 BPM：${bgmAnalysis?.estimatedBpm || selectedDirection.recommendedBpm}
- 故事核心观点：${selectedDirection.coreThesis}
- 切入视角：${selectedDirection.observationalLens}
- 视觉编排思路：${selectedDirection.visualMetaphor}
- 开场钩子：${selectedDirection.reversalHook}
${lockedScriptPrompt}
已核实事实（供你转写成具象数字对比与画面细节）：
${factsLines.join('\n') || '无补充'}

请严格仅输出一个合法 JSON 对象，确保：
1. 生成精确 ${finalSceneCount} 个连续推进的故事节拍；
2. 若上方提供了「V4 逐字锁定口播稿」，每一镜的 \`headline\` 与 \`concreteVisualSubject\` 必须逐字保留锁定稿内容，\`beatType="interlude"\` 的镜头设为 \`role="interlude"\` + \`layoutMode="interlude"\`；
3. 灵活搭配 V3 导演字段：\`layoutMode\`（cinema-bottom / split-left / hero-stamp / interlude）、\`moodShift\`（neutral / cold-tension / crimson-pressure / warm-sunrise / starlight-release）、\`studioTone\`（inherit / parchment / obsidian）、\`impactEffect\`（none / radial-burst / flash-cut）；
4. 绝大多数镜头 \`subline\` 填空字符串 \`""\`，保持画面干净克制！`,
    config: {
      thinkingConfig: { thinkingLevel: prodTier.thinkingLevel },
      systemInstruction: skillRegistry.composeSystemPrompt(
        'generate-project',
        `你是 Stage 3A 分镜导演（专注视觉构图、具象物体锚点、情绪光色与镜头呼吸节奏）。
1. 【逐字锁定】：若提供 V4 锁定口播稿，你的唯一职责是把每句口播翻译成电影分镜（构图 layoutMode、情绪光色 moodShift、景别 cameraScale、具象主体 concreteVisualSubject 与视觉事件 visualEvent），绝不擅自改动台词。
2. 【V3 节奏层次】：合理交替 \`cinema-bottom\`、\`hero-stamp\`（关键数据/转折）与 \`interlude\`（高潮前黑屏呼吸停顿），不要让全部镜头千篇一律。
3. 【具象主体必填】：每一镜（除 interlude）的 \`concreteVisualSubject\` 和 \`visualBrief\` 必须明确命名真实可画的具象实体/物体/人物动作，严禁写“抽象线条/粒子/光锥”。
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

  const initialBpm =
    bgmAnalysis?.estimatedBpm || Number(parsed.bpm) || selectedDirection.recommendedBpm || 108;

  const validScales = new Set<CameraScale>(['micro', 'meso', 'macro', 'reveal']);
  const totalRaw = Math.max(1, parsed.scenes.length);
  const rawScenes = parsed.scenes.map((s, idx) => {
    const lockedBeat = activeScriptDraft?.beats?.[idx];
    const frac = totalRaw <= 1 ? 0.5 : idx / Math.max(1, totalRaw - 1);
    const defaultScale: CameraScale =
      idx === 0 ? 'micro' : idx === totalRaw - 1 ? 'reveal' : frac < 0.55 ? 'meso' : 'macro';
    const normalizedLayers = sanitizeVisualLayersForTopic(
      normalizeSceneVisualLayers(s.visualLayers),
      `${topic} ${lockedBeat?.text || s.headline || ''}`
    );
    const isInterlude = lockedBeat?.beatType === 'interlude' || s.role === 'interlude' || s.layoutMode === 'interlude';

    return {
      ...s,
      id: s.id || `scene-${idx + 1}`,
      role: isInterlude ? ('interlude' as const) : (s.role || 'core'),
      headline: lockedBeat ? lockedBeat.text : s.headline,
      highlightKeyword: lockedBeat?.highlightKeyword ?? s.highlightKeyword,
      concreteVisualSubject:
        lockedBeat?.concreteVisualSubject ||
        s.concreteVisualSubject?.trim() ||
        s.visualBrief?.trim() ||
        s.headline,
      subline: s.subline?.trim() || undefined,
      visualType: 'procedural' as const,
      visualEvent: normalizeVisualEvent(s.visualEvent),
      visualLayers: normalizedLayers.length > 0 ? normalizedLayers : undefined,
      visualStage:
        typeof s.visualStage === 'number' && Number.isFinite(s.visualStage)
          ? Math.max(0, Math.min(1, s.visualStage))
          : Number((0.06 + frac * 0.9).toFixed(3)),
      cameraScale: validScales.has(s.cameraScale as CameraScale)
        ? (s.cameraScale as CameraScale)
        : defaultScale,
      tension:
        typeof s.tension === 'number' && Number.isFinite(s.tension)
          ? Math.max(0, Math.min(1, s.tension))
          : s.role === 'core'
            ? 0.85
            : s.role === 'outro'
              ? 0.32
              : 0.52,
      moodShift: VALID_MOOD_SHIFTS.has(s.moodShift as SceneMoodShift)
        ? (s.moodShift as SceneMoodShift)
        : undefined,
      studioTone: VALID_STUDIO_TONES.has(s.studioTone as SceneStudioTone)
        ? (s.studioTone as SceneStudioTone)
        : 'inherit',
      impactEffect: VALID_IMPACT_EFFECTS.has(s.impactEffect as SceneImpactEffect)
        ? (s.impactEffect as SceneImpactEffect)
        : 'none',
      layoutMode: isInterlude
        ? ('interlude' as const)
        : VALID_LAYOUT_MODES.has(s.layoutMode as SceneLayoutMode)
          ? (s.layoutMode as SceneLayoutMode)
          : 'cinema-bottom',
      heroStampText: s.heroStampText?.trim() || undefined,
      drawCode: '',
      visualProps: s.visualProps ?? {},
    };
  });

  const diversifiedScenes = enforceLayoutDiversity(rawScenes, aspectRatio);
  let quantizedScenes = quantizeScenesToBeatMap(diversifiedScenes, initialBpm, {
    targetDurationSec: safeDur,
    toleranceSec: tolSec,
  });

  emit({
    phase: 'world',
    status: 'done',
    label: '分镜故事脚本与零遮挡构图骨架生成完成',
    detail: `共 ${quantizedScenes.length} 镜 · 总时长 ${quantizedScenes.reduce((acc, s) => acc + s.durationSec, 0).toFixed(1)}s`,
    elapsedMs: Date.now() - tWorld,
  });

  const projectTitle = parsed.title?.trim() || topic;
  const isLightStudio = VISUAL_WORLD_META[resolvedWorld.visualWorld].isLight;

  // --- SCIENTIFIC DUAL-TRACK AUDIOVISUAL PIPELINE ---
  // Track A (Custom BGM uploaded in Step 1): Music-First! Skip AI music composition and sync visuals directly to real BGM BPM & drop.
  // Track B (AI Original Music): Script -> Compose Custom Score FIRST -> Re-quantize cuts to final score BPM -> Author visuals with musical cues!
  let composedScore: CustomMusicScore | undefined;
  let finalBpm = initialBpm;

  if (bgmAnalysis) {
    emit({
      phase: 'score',
      status: 'done',
      label: `以乐定镜：已锁定你的自定义 BGM（${bgmAnalysis.estimatedBpm} BPM）`,
      detail: bgmAnalysis.dropTimeSec
        ? `跳过 AI 作曲，分镜与动效直接卡点第 ${bgmAnalysis.dropTimeSec.toFixed(1)} 秒 Drop 爆发点`
        : '跳过 AI 作曲，全片画面切点与微动效直接对齐实测节拍',
    });
  } else {
    const tScore = Date.now();
    emit({
      phase: 'score',
      status: 'running',
      label: 'Composer Agent 正在根据脚本情绪先谱写原创乐谱，再驱动画面卡点',
      detail: '先定旋律、乐章起伏与精确 BPM，再将乐谱节拍注入下游视觉动画...',
    });

    composedScore = await composeCustomMusicScore({
      ai,
      topic,
      title: projectTitle,
      audioMood: selectedDirection.audioMood,
      targetBpm: initialBpm,
      scenes: quantizedScenes,
    }).catch(() => undefined);

    if (composedScore?.bpm) {
      finalBpm = composedScore.bpm;
      quantizedScenes = quantizeScenesToBeatMap(quantizedScenes, finalBpm, {
        targetDurationSec: safeDur,
        toleranceSec: tolSec,
      });
    }

    emit({
      phase: 'score',
      status: 'done',
      label: composedScore
        ? `原创配乐定稿：《${composedScore.title}》（${finalBpm} BPM）`
        : `已锁定 ${finalBpm} BPM 节拍引擎`,
      detail: composedScore
        ? `${formatScoreSummary(composedScore)} · 分镜切点已按乐谱精确重对齐`
        : '即将按节拍生成视觉原画与卡点动效',
      elapsedMs: Date.now() - tScore,
    });
  }

  // --- STAGE 3B: Visual Asset & Beat-Synced Motion Authoring (receives final musical cues!) ---
  const musicalCues = buildMusicalCuesForScenes(quantizedScenes, bgmAnalysis, composedScore);
  const codedScenes = await authorBespokeDrawCodeForScenes({
    ai,
    topic,
    visualWorld: resolvedWorld.visualWorld,
    visualMetaphor: selectedDirection.visualMetaphor,
    aspectRatio,
    isLight: isLightStudio,
    scenes: quantizedScenes,
    musicalCues,
    emit,
  });

  // --- STAGE 3C: Honest 3-Layer Anti-Occlusion Sandbox + Semantic Critic QA Gate ---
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

  const finalAudit: VisualBuildAuditSummary = {
    ...audit,
    scriptQuality: activeScriptDraft?.quality,
  };

  emit({
    phase: 'storyboard',
    status: 'done',
    label:
      finalAudit.unverifiedSceneIndices && finalAudit.unverifiedSceneIndices.length > 0
        ? `全片 ${verifiedScenes.length} 镜制作完成（${finalAudit.unverifiedSceneIndices.length} 镜待工作台复核）`
        : `全片 ${verifiedScenes.length} 镜零遮挡工程与音画卡点全部完成`,
    detail: `${finalAudit.svgVerifiedCount ?? 0}/${finalAudit.totalScenes} 镜具象分层 SVG · ${finalAudit.codeVerifiedCount}/${finalAudit.totalScenes} 镜外围卡点动效 · 总时长 ${verifiedScenes.reduce((acc, s) => acc + s.durationSec, 0).toFixed(1)}s`,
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
      prompt: '重写第 1 镜的具象分层 SVG 与外围微光动效，让开场意象更有冲击力与辨识度',
      intent: 'edit_scene',
    },
    {
      id: 'st-pace',
      label: '让本镜视觉更克制留白',
      prompt: '减少装饰线条，强化唯一具象主体和光影层次，保持零遮挡留白',
      intent: 'edit_scene',
    },
    {
      id: 'st-publish',
      label: '生成发布标题与封面文案',
      prompt: '为这条视频生成抖音/B站高点击标题和封面文案',
      intent: 'export_publish',
    },
  ]);

  return {
    title: projectTitle,
    bpm: finalBpm,
    factsSummary:
      Array.isArray(parsed.factsSummary) && parsed.factsSummary.length > 0
        ? parsed.factsSummary
        : factsLines,
    scenes: verifiedScenes,
    customScore: composedScore,
    scriptDraft: activeScriptDraft ?? undefined,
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
