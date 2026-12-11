import { Type, type GoogleGenAI } from '@google/genai';
import { generateContentWithRetry } from './geminiResilience.js';
import { CREATIVE_MODEL_TIERS } from './creativeModels.js';
import { validateAndDryRunDrawCode } from '../src/engine/sandbox.js';
import { sanitizeAndValidateSvg } from '../src/engine/svgLayer.js';
import { normalizeCustomMusicScore, formatScoreSummary } from '../src/engine/customScore.js';
import type {
  AspectRatio,
  CustomMusicScore,
  PipelineSignalEvent,
  VibeScene,
  VisualBuildAuditSummary,
  VisualWorldId,
} from '../src/types/vibe.js';

type SignalEmitter = (signal: PipelineSignalEvent) => void;

function parseJsonSafe<T>(text: string | undefined, fallback: T): T {
  const raw = (text || '').trim();
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenced?.[1]) {
      try {
        return JSON.parse(fenced[1].trim()) as T;
      } catch {
        // fall through
      }
    }
    const start = raw.indexOf('{');
    const end = raw.lastIndexOf('}');
    if (start !== -1 && end > start) {
      try {
        return JSON.parse(raw.slice(start, end + 1)) as T;
      } catch {
        return fallback;
      }
    }
    return fallback;
  }
}

export const BESPOKE_SVG_ART_GUIDE = `
【开放世界分层精绘 SVG 插画规范（博物馆 / Kurzgesagt / Vox 顶级纪录片美术质感）】
你需要为每一镜创作一张真正精细、层次分明、与台词具象强绑定的透明底分层 SVG（\`svgCode\`），它会直接叠加在电影级暗夜聚光影棚 / 工业蓝图光学棚 / 暖白宣纸底座之上，并自动获得 2.5D 缓慢推拉运镜与呼吸浮光！

硬性美学与技术铁律：
1. **画布与透明底**：根节点必须为 \`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 640">\`。**严禁画铺满 800x640 的纯色不透明背景矩形！** 保持外围透明，让底层的电影光影舞台 / 宣纸纹理自然透出！
2. **严禁跨题材串戏（最重要！）**：**除非用户选题明确在讲宇宙、天文、星系、相对论或时空光锥，否则绝对禁止在 SVG 里画星空、银河、相对论双光锥、宇宙圆环或无关科幻几何！** 讲集装箱就画真实的瓦楞钢铁集装箱/岸桥吊机/远洋巨轮/世界航线图/港口码头；讲历史人物就画时代器物与人物剪影；讲经济金融就画货物流/工厂/精准数据图景。
3. **必须包含光学质感 \`<defs>\`**：至少定义 2 个 \`<linearGradient>\` 或 \`<radialGradient>\`，并定义一个柔和辉光滤镜 \`<filter id="glow"><feGaussianBlur stdDeviation="5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>\`，让金属、冰雪、建筑、人物光影、器物拥有高级体积感与边缘高光！
4. **开放世界无限题材精绘（12～32 个精致图层元素）**：
   - 不要敷衍画几个圆圈或简笔画！用贝塞尔曲线（\`<path>\`）、多层阴影面、高光切面、细节结构（如六角分形冰晶枝杈、覆冰弯曲的高压铁塔与瓷瓶绝缘子、满载彩色瓦楞集装箱的巨轮与岸桥、古籍书页与羽毛笔、解剖切面/神经元突触、建筑天际线剪影、精致双人剪影/服饰轮廓等）把这一镜台词里的【真实物体与世界场景】画到电影概念图级别！
   - 善用前/中/后景层次（远景低透明度剪影 + 中景渐变主体 + 前景高光细节与精致标注线）。
5. **克制三色高级感纪律（绝不花哨！）**：
   - 暗夜电影/蓝图光学棚（\`isLight=false\`）：遵守「1 底色 + 2 主色 + 1 低饱和中性辅助色」的克制配色原则（例如 暖金 \`#F5C451\` + 冰青 \`#38BDF8\` + 低饱和灰蓝/暖灰 \`#94A3B8\` 辅助，配合深蓝灰结构面 \`#0F172A\` / \`#1E293B\`），严禁堆砌 5 种以上彩虹杂色，兼顾层次与高级感！
   - 暖白宣纸摄影棚（\`isLight=true\`）：炭墨线条（\`#1C1917\`）为主，配 2 种克制主色（朱砂红 \`#C2410C\` / 靛蓝 \`#1E3A5F\`）+ 1 种低饱和中性辅助色（暖灰/赭石淡染）。
6. **跨镜元素承接与安全区**：如果本镜指定了「承接上一镜元素（carryOverElement）」，必须让该核心图形从上一镜自然变形/放大/拆分演化而来，杜绝像 PPT 翻页一样每镜凭空换图！主体集中在 \`x: 70..730, y: 35..540\`（底部留白保护字幕区）；严禁把底部主字幕 \`headline\` 抄写进 SVG！最多可放 1～2 个极简数据/年代锚点（如 \`"0.002 g"\`、\`"1956"\`、\`"30 吨"\`），字体清晰克制。优先画具象结构图解、剖面图、比例尺对比、人物故事场景，严禁用空洞抽象粒子糊弄！严禁任何 \`<script>\`、事件属性、\`<foreignObject>\` 或外链图片。`;

export const BESPOKE_DRAW_CODE_GUIDE = `
【Canvas 2D 动态叠层代码规范（与分层 SVG 协同演出，专注“活起来的电影动效”！）】
你编写的是叠加在「电影摄影棚底座 + 分层 SVG 主画稿」之上的 JavaScript 动态层（直接接收 \`ctx\` 和 \`v\`，不要写 function 外壳）：
可用工具 \`v\`：
- 画布坐标：\`v.w\`, \`v.h\`, \`v.cx\` (=w*0.5), \`v.cy\` (=h*0.36), \`v.u\` (短边参考尺), \`v.t\` (秒), \`v.p\` (0..1进场进度), \`v.beat\` (0..1节拍脉冲), \`v.isPortrait\`, \`v.isLight\`
- 自适应高对比色：\`v.ink\`, \`v.muted\`, \`v.accent\`, \`v.secondary\`, \`v.hexAlpha(hex, a)\`
- 数学：\`v.ease(x)\`, \`v.easeInOut(x)\`, \`v.clamp(x)\`, \`v.lerp(a,b,f)\`, \`v.rng(seed)\`
- 动效与信息标注工具：
  - \`v.drawPillTag(text, x, y, color, alpha)\`：高可读数据/阶段/年代标注胶囊（如 \`"0.002 克 · 1 片雪花"\`、\`"1956 · 理想X号"\`）
  - \`v.drawGlowDot(x, y, r, color, alpha)\`：随节拍呼吸的电影光点、火花、雪粒、信号脉冲
  - \`v.drawGlowCurve(points, prog, color, lineWidth)\`：沿曲线奔跑的流光轨迹/电流/航线
  - \`v.drawLine(x1, y1, x2, y2, prog, color, lineWidth, alpha)\`：精密引线/测量标尺
  - \`v.drawProgressBar(x, y, width, height, frac, color, label)\`：动态增长对比条
  - \`v.drawCircleArc(x, y, r, startAngle, endAngle, prog, color, lineWidth, alpha)\`：脉冲光环/扫描弧
  - \`v.drawTicks(x, y, r, count, tickLen, angleOffset, color, alpha)\`：精密仪表刻度
  - \`v.drawText(text, x, y, size, color, align, weight, mono)\`：简洁数字/指标文字（注意：\`y\` 严禁超过 \`v.h * 0.60\`）
  - 当镜头核心是「动态行走/递物品/对话互动的人物剧情」且 SVG 负责环境/建筑背景时，也可调用 \`v.drawCharacter({ role, pose, mood, prop, x, y, scale, facing, coatColor, alpha })\`、\`v.drawCrowd(...)\`、\`v.drawSpeechBubble(...)\` 让人物在场景中生动演出！

【协同铁律】
0. **绝对禁止画背景底色、清屏或遮罩黑框（最高红线！）**：底层摄影棚光影和分层 SVG 主画稿已经渲染完毕！\`drawCode\` **严禁**调用 \`ctx.clearRect\`、**严禁**用 \`ctx.fillRect\` 或 \`ctx.rect()+ctx.fill()\` 绘制任何黑色/暗色背景板、半屏底框或大面积不透明色块（哪怕只占上半屏 50% 也会把底下的 SVG 主画整个埋黑！）——只允许在透明画布上叠加轻盈的线条、光点、流光、数据胶囊和局部微动效。
1. **克制协同，不遮挡 SVG 主视觉**：因为这一镜已经有精美的 \`svgCode\` 主画稿居中展示，\`drawCode\` 应该专注做好【流动的轨迹脉冲、边缘精密数据标签 \`drawPillTag\`、动态对比进度条、随 \`v.beat\` 脉动的光学辉光】——绝不要在画布正中央糊上一堆杂乱粒子、不透明色块或粗线把 SVG 盖死！
2. **构图安全区（硬裁剪保护）**：所有绘制严格控制在 \`y: v.h * 0.06\` 到 \`v.h * 0.60\` 之间，\`v.h * 0.64\` 以下已被渲染器硬裁剪并专属留给底部字幕；**严禁用 \`v.drawText\` 重复绘制底部主标题 \`headline\`**。
3. **明暗自适应**：严禁写死 \`#FFFFFF\` 或 \`#000000\`，一律使用 \`v.ink\` / \`v.accent\` / \`v.secondary\` / \`v.muted\`。
4. **轻量丝滑**：控制在 12~26 行干净纯 JS，禁止访问 window/document/fetch/eval。`;

const CUSTOM_SCORE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    title: { type: Type.STRING, description: 'Unique Chinese composition title tailored to this video' },
    composerNote: { type: Type.STRING, description: '1-sentence Chinese note explaining how the harmony and instruments match this story' },
    keyName: { type: Type.STRING, description: 'Musical key & mode, e.g. D Major, F# Minor, A Dorian, C Lydian, Eb Major' },
    rootMidi: { type: Type.INTEGER, description: 'Base tonic MIDI note between 48 and 67' },
    scaleIntervals: {
      type: Type.ARRAY,
      items: { type: Type.INTEGER },
      description: '7-8 ascending semitone intervals above rootMidi defining this composition scale',
    },
    bpm: { type: Type.INTEGER, description: 'Tempo between 76 and 132 matching story pacing' },
    leadInstrument: {
      type: Type.STRING,
      description: 'One of: felt-piano, handpan, harp, cello-solo, music-box, marimba, warm-synth, flute-pad',
    },
    padInstrument: {
      type: Type.STRING,
      description: 'One of: strings, warm-brass, glass-choir, organ-breath',
    },
    vocalVowel: { type: Type.STRING, description: 'One of: ooh, ah, mm' },
    reverbDecaySec: { type: Type.NUMBER, description: 'Hall reverb tail 1.2 to 3.4' },
    sections: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING, description: 'Movement title in Chinese (<=14 chars)' },
          startSceneIndex: { type: Type.INTEGER },
          endSceneIndex: { type: Type.INTEGER },
          chords: {
            type: Type.ARRAY,
            items: { type: Type.ARRAY, items: { type: Type.INTEGER } },
            description: '2-4 chord voicings as semitone offsets from rootMidi, e.g. [[0,7,12,14],[-3,4,9,12]]',
          },
          melodyPattern: {
            type: Type.ARRAY,
            items: { type: Type.INTEGER },
            description: '8 or 16 steps of scale degree indices (0..7) or -1 for musical rest',
          },
          bassPattern: {
            type: Type.ARRAY,
            items: { type: Type.INTEGER },
            description: '8 steps of semitone offsets from chord root (0..12) or -1 for rest',
          },
          arpeggioDensity: { type: Type.NUMBER, description: '0.0 to 1.0' },
          percussionStyle: {
            type: Type.STRING,
            description: 'One of: none, heartbeat, clockwork, cinematic-tom, soft-brush, pulse',
          },
          energy: { type: Type.NUMBER, description: '0.2 to 1.0' },
          hushDrop: { type: Type.BOOLEAN, description: 'True only for a brief dramatic breath/silence movement' },
        },
        required: [
          'name',
          'startSceneIndex',
          'endSceneIndex',
          'chords',
          'melodyPattern',
          'bassPattern',
          'arpeggioDensity',
          'percussionStyle',
          'energy',
        ],
      },
    },
  },
  required: [
    'title',
    'composerNote',
    'keyName',
    'rootMidi',
    'scaleIntervals',
    'bpm',
    'leadInstrument',
    'padInstrument',
    'vocalVowel',
    'reverbDecaySec',
    'sections',
  ],
};

/**
 * Composes an original, script-specific multi-movement CustomMusicScore via Gemini (Free Tier).
 */
export async function composeCustomMusicScore(params: {
  ai: GoogleGenAI;
  topic: string;
  title: string;
  audioMood: string;
  targetBpm: number;
  scenes: Array<Pick<VibeScene, 'id' | 'role' | 'headline' | 'audioMode' | 'tension'>>;
  variationHint?: string;
}): Promise<CustomMusicScore | undefined> {
  const { ai, topic, title, audioMood, targetBpm, scenes, variationHint } = params;
  const tier = CREATIVE_MODEL_TIERS.research_grounded;

  const beatList = scenes
    .map((s, idx) => `#${idx} [${s.role}/${s.audioMode || 'normal'}] ${s.headline}`)
    .join('\n');

  const response = await generateContentWithRetry(ai, {
    model: tier.model,
    contents: `请为这部视觉短片全新原创谱写一份专属多乐章乐谱（不要照搬固定模板，要贴合这部片子的情绪转折！）：
片名：${title}
主题：${topic}
配乐情绪意图：${audioMood}
参考速度：${targetBpm} BPM（你可根据题材微调至 76~132 BPM）
${variationHint ? `本次重新作曲特别要求：${variationHint}` : ''}

完整分镜节拍（共 ${scenes.length} 镜，索引 0 到 ${scenes.length - 1}）：
${beatList}

请输出 3～4 个覆盖 0 到 ${scenes.length - 1} 镜的独立乐章（sections），构建「三波递进小高潮（密集鼓点/琴声拉高期待 → 瞬间蓄力停顿 → 高能释放砸出震撼结论）」的上头听感结构：每个乐章要有截然不同的主旋律音符序列（melodyPattern 包含合理的休止符 -1 让旋律有呼吸感）、专属和弦进行（chords）、低音走向（bassPattern）与逐步递增的打击乐质感（percussionStyle），让每次能量释放刚好托起该段最炸裂的结论！`,
    config: {
      thinkingConfig: { thinkingLevel: tier.thinkingLevel },
      systemInstruction:
        '你是电影配乐作曲家，擅长为高赞人文/科普/哲思视觉短片量身谱写原创多轨室内乐与电影原声乐谱。只输出合法 JSON。',
      responseMimeType: 'application/json',
      responseSchema: CUSTOM_SCORE_SCHEMA,
    },
  });

  const parsed = parseJsonSafe<Partial<CustomMusicScore>>(response.text, {});
  return normalizeCustomMusicScore(parsed, scenes.length, targetBpm);
}

export const VISUAL_BATCH_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    items: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          index: { type: Type.INTEGER },
          svgCode: {
            type: Type.STRING,
            description:
              'Rich multi-layer transparent-background SVG (<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 640">...</svg>) with <defs> gradients, glow filter, and 12-30 detailed vector layers strictly illustrating this beat headline & visualBrief.',
          },
          drawCode: {
            type: Type.STRING,
            description:
              'Focused Canvas2D kinetic overlay JS body (12-26 lines using ctx and v helpers) adding live motion, particles, glowing trails, or crisp pill tags harmoniously around the SVG without obscuring it.',
          },
        },
        required: ['index', 'svgCode', 'drawCode'],
      },
    },
  },
  required: ['items'],
};

/**
 * Generates bespoke, open-world rich layered `svgCode` illustrations AND harmonious kinetic `drawCode`
 * overlays in parallel batches (3-5 scenes per batch) so every single beat achieves museum-grade craft
 * on top of the restored Three.js 3D / Optical / Paper cinema foundation.
 */
export async function authorBespokeDrawCodeForScenes(params: {
  ai: GoogleGenAI;
  topic: string;
  visualWorld: VisualWorldId;
  visualMotif?: string;
  visualMetaphor: string;
  storyboardContract?: string;
  aspectRatio: AspectRatio;
  isLight: boolean;
  scenes: VibeScene[];
  emit: SignalEmitter;
}): Promise<VibeScene[]> {
  const {
    ai,
    topic,
    visualWorld,
    visualMotif,
    visualMetaphor,
    storyboardContract,
    aspectRatio,
    isLight,
    scenes,
    emit,
  } = params;
  const tStart = Date.now();
  const tier = CREATIVE_MODEL_TIERS.production_build;

  emit({
    phase: 'code',
    status: 'running',
    label: `Art & Coding Agent 正在为全部 ${scenes.length} 镜并行精绘开放世界分层 SVG 与动态层`,
    detail: '结合摄影棚美学与分镜契约，逐镜构建高精细度渐变光影 SVG 原画与安全区动态层...',
  });

  // Split into clean 4-5 scene batches and execute with bounded concurrency (2) to avoid Free Tier 503 spikes
  const batchSize = scenes.length <= 8 ? Math.ceil(scenes.length / 2) : 4;
  const batches: Array<Array<{ index: number; scene: VibeScene }>> = [];
  for (let i = 0; i < scenes.length; i += batchSize) {
    batches.push(
      scenes.slice(i, i + batchSize).map((scene, offset) => ({ index: i + offset, scene }))
    );
  }

  const MOOD_LABELS: Record<string, string> = {
    'cold-tension': '寒夜冷蓝蓄力(冷色调+隐形压抑)',
    'crimson-pressure': '暗红紧绷压迫(警示红+挤压张力)',
    'warm-sunrise': '破晓暖金日出大反转(暖金琥珀+柔光融化释怀)',
    'starlight-release': '深空星河释怀(星芒汇聚+宏大升华)',
    'blackout-interlude': '全黑静默转折卡(极简留白屏息，图形极度克制)',
    'whiteout-dawn': '白屏闪爆→星球弧线破晓日出(终章升华)',
  };

  const runBatch = async (batch: Array<{ index: number; scene: VibeScene }>) => {
    const specLines = batch
      .map(({ index, scene }) => {
        const toneNote =
          scene.studioTone === 'parchment'
            ? ' | 质感覆写:parchment(暖白宣纸炭墨朱砂)'
            : scene.studioTone === 'obsidian'
              ? ' | 质感覆写:obsidian(深邃暗夜黑金发光)'
              : '';
        const layoutNote =
          scene.layoutMode && scene.layoutMode !== 'cinema-bottom'
            ? ` | 版式:${scene.layoutMode}${scene.layoutMode === 'split-left' ? '(图形重心靠右留出左侧文字区)' : ''}`
            : '';
        const moodNote =
          scene.moodShift && scene.moodShift !== 'neutral'
            ? ` | 情绪光色:${scene.moodShift}(${MOOD_LABELS[scene.moodShift] || scene.moodShift})`
            : '';
        const carryNote = scene.carryOverElement ? ` | 承接上一镜演化元素:${scene.carryOverElement}` : '';
        const metricNote = scene.metricCallout?.value
          ? ` | 核心数字:${scene.metricCallout.value}${scene.metricCallout.unit || ''}${scene.metricCallout.note ? `(${scene.metricCallout.note})` : ''}`
          : '';
        return `- index ${index} | 角色:${scene.role} | 事件:${scene.visualEvent || 'appear'}${toneNote}${layoutNote}${moodNote} | 台词:「${scene.headline}」 | 画面意图: ${scene.visualBrief || scene.headline}${carryNote}${metricNote}`;
      })
      .join('\n');

    const resp = await generateContentWithRetry(ai, {
      model: tier.model,
      contents: `选题：${topic}
摄影棚美学底座：${visualWorld}${visualMotif ? ` · 主母题：${visualMotif}` : ''}（${isLight ? '暖白宣纸浅色背景 isLight=true，请用炭墨/朱砂/靛蓝水彩风' : '深邃暗夜/蓝图光学摄影棚 isLight=false，请用透光玻璃蓝/暖金/冰青辉光风'}，画幅 ${aspectRatio}）
全片视觉主意象：${visualMetaphor}${storyboardContract ? `\n全局视觉与分镜契约（务必全片一致遵守）：${storyboardContract}` : ''}

请为以下 ${batch.length} 个分镜逐一创作：
1. \`svgCode\`：开放世界高精细度透明底分层 SVG 主画稿（带 <defs> 渐变与 glow 滤镜、12~26 个结构图层，把这一镜台词里的具体世界、物体、建筑、自然现象或人物瞬间精细画出来！）
2. \`drawCode\`：叠加在 SVG 上的克制动态层 JS（负责飘雪/流光/信号脉冲/精致数据胶囊标签 \`v.drawPillTag\` 或必要时的角色互动，绝不糊满中央遮挡 SVG！）

分镜清单：
${specLines}

要求：确保相邻镜头的构图景别（微观特写 / 中景对峙 / 宏观全景）和主体造型有明显电影剪辑层次！`,
      config: {
        thinkingConfig: { thinkingLevel: tier.thinkingLevel },
        systemInstruction: `你是顶级概念美术插画师 + 视觉动画工程师（兼具 Kurzgesagt、3Blue1Brown 与博物馆精密图解审美）。
${BESPOKE_SVG_ART_GUIDE}
${BESPOKE_DRAW_CODE_GUIDE}
只输出合法 JSON 对象。`,
        responseMimeType: 'application/json',
        responseSchema: VISUAL_BATCH_SCHEMA,
      },
    });

    const parsed = parseJsonSafe<{
      items?: Array<{ index: number; svgCode?: string; drawCode?: string }>;
    }>(resp.text, {});
    return Array.isArray(parsed.items) ? parsed.items : [];
  };

  const batchResults: Array<Array<{ index: number; svgCode?: string; drawCode?: string }>> = [];
  for (let b = 0; b < batches.length; b += 2) {
    const pair = batches.slice(b, b + 2);
    const settled = await Promise.allSettled(pair.map((chunk) => runBatch(chunk)));
    for (const s of settled) {
      if (s.status === 'fulfilled') {
        batchResults.push(s.value);
      } else {
        console.warn('[Art/Coding Batch Partial Failure]', s.reason);
      }
    }
  }
  const svgMap = new Map<number, string>();
  const codeMap = new Map<number, string>();

  for (const list of batchResults) {
    for (const item of list) {
      if (typeof item?.index !== 'number') continue;
      if (typeof item.svgCode === 'string' && item.svgCode.trim()) {
        const checked = sanitizeAndValidateSvg(item.svgCode);
        if (checked.valid) {
          svgMap.set(item.index, checked.sanitizedSvg);
        }
      }
      if (typeof item.drawCode === 'string' && item.drawCode.trim()) {
        codeMap.set(item.index, item.drawCode.trim());
      }
    }
  }

  const updated = scenes.map((scene, idx) => ({
    ...scene,
    svgCode: svgMap.get(idx) ?? scene.svgCode ?? '',
    drawCode: codeMap.get(idx) ?? scene.drawCode ?? '',
  }));

  emit({
    phase: 'code',
    status: 'done',
    label: `已精绘 ${svgMap.size}/${scenes.length} 镜开放世界分层 SVG + ${codeMap.size}/${scenes.length} 镜动态叠层`,
    detail: '即将送入无头沙箱试跑、SVG 结构清洗与语义审片质检',
    elapsedMs: Date.now() - tStart,
  });

  return updated;
}

const CRITIC_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    summary: { type: Type.STRING, description: '1-sentence Chinese audit verdict summarizing visual-copy alignment' },
    flagged: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          index: { type: Type.INTEGER },
          reason: { type: Type.STRING, description: 'Short Chinese diagnosis of why visuals do not match headline' },
          fixInstruction: { type: Type.STRING, description: 'Concrete Chinese visual instruction telling Art/Coder exactly what layered SVG subject and motion accents to draw instead' },
        },
        required: ['index', 'reason', 'fixInstruction'],
      },
    },
  },
  required: ['summary', 'flagged'],
};

/**
 * Real Two-Layer Automated Quality Gate (Pre-Render Code & SVG Gate):
 * Layer 1: Server-Side SVG Structural Sanitization + Headless Sandbox Dry-Run with Auto-Repair.
 * Layer 2: Semantic Visual-Copy Critic Agent auditing whether every beat's svgCode + drawCode
 *          concretely matches its headline, automatically rewriting weak/generic beats!
 * (Followed in Studio by Upgrade #1: Real Multimodal Vision-in-the-Loop Screenshot Audit!)
 */
const QA_STAGE_BUDGET_MS = 120_000; // P1-1: Max 1 round & 120s hard time budget per QA layer

async function withStageBudget<T>(promise: Promise<T>, budgetMs: number, stageLabel: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`QA_BUDGET_TIMEOUT:${stageLabel}(${Math.round(budgetMs / 1000)}s)`));
    }, Math.max(1000, budgetMs));
  });
  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function runSandboxAndSemanticQaGate(params: {
  ai: GoogleGenAI;
  topic: string;
  visualWorld: VisualWorldId;
  aspectRatio: AspectRatio;
  isLight: boolean;
  scenes: VibeScene[];
  score?: CustomMusicScore;
  emit: SignalEmitter;
}): Promise<{
  scenes: VibeScene[];
  audit: VisualBuildAuditSummary;
}> {
  const { ai, topic, visualWorld, aspectRatio, isLight, score, emit } = params;
  const isPortrait = aspectRatio === '9:16' || aspectRatio === '3:4';
  let workingScenes = [...params.scenes];
  const tQa = Date.now();
  let budgetExhausted = false;
  const flaggedUnresolvedScenes: NonNullable<VisualBuildAuditSummary['flaggedUnresolvedScenes']> = [];

  emit({
    phase: 'qa',
    status: 'running',
    label: 'QA 质检 Agent 正在校验分层 SVG、沙箱试跑动态代码并审核图文语义匹配',
    detail: '第 1 层：SVG/JS 沙箱校验（最多 1 轮 / 120s 预算） · 第 2 层：逐镜语义审片（最多 1 轮 / 120s 预算）',
  });

  // --- LAYER 1: SVG Structural Validation + Headless Sandbox Dry-Run Verification ---
  const failedForSandbox: Array<{ index: number; error: string }> = [];
  for (let i = 0; i < workingScenes.length; i++) {
    const svgRes = sanitizeAndValidateSvg(workingScenes[i].svgCode);
    const jsRes = validateAndDryRunDrawCode(workingScenes[i].drawCode || '', {
      isLight,
      isPortrait,
    });
    if (svgRes.valid) {
      workingScenes[i] = { ...workingScenes[i], svgCode: svgRes.sanitizedSvg };
    }
    if (!svgRes.valid || !jsRes.ok) {
      const reasons = [
        !svgRes.valid ? `SVG:${svgRes.error || 'invalid'}` : '',
        !jsRes.ok ? `JS:${jsRes.error || 'invalid'}` : '',
      ].filter(Boolean);
      failedForSandbox.push({ index: i, error: reasons.join(' & ') });
    }
  }

  let sandboxRepairedCount = 0;
  let svgRepairedCount = 0;
  if (failedForSandbox.length > 0) {
    emit({
      phase: 'qa',
      status: 'running',
      label: `沙箱与 SVG 校验拦下 ${failedForSandbox.length} 镜异常，正在自动打回 AI 修复`,
      detail: failedForSandbox
        .slice(0, 3)
        .map((f) => `第${f.index + 1}镜(${f.error})`)
        .join(' · '),
    });

    const repairSpec = failedForSandbox
      .slice(0, 8)
      .map(
        (f) =>
          `- index ${f.index} | 报错: ${f.error} | 台词:「${workingScenes[f.index].headline}」 | 画面意图: ${workingScenes[f.index].visualBrief || workingScenes[f.index].headline}`
      )
      .join('\n');

    const repairedIndices = new Set<number>();
    try {
      const repairResp = await withStageBudget(
        generateContentWithRetry(
          ai,
          {
            model: CREATIVE_MODEL_TIERS.production_build.model,
            contents: `摄影棚模式：${isLight ? '暖白宣纸浅色 isLight=true' : '深邃3D/光学暗色 isLight=false'}
以下分镜的 svgCode 或 drawCode 校验失败/缺失，请立刻重写干净、精良、无报错、图文强匹配的 svgCode 和 drawCode：
${repairSpec}`,
            config: {
              thinkingConfig: { thinkingLevel: CREATIVE_MODEL_TIERS.research_grounded.thinkingLevel },
              systemInstruction: `你是 SVG 矢量美术与 Canvas 2D 修复工程师。
${BESPOKE_SVG_ART_GUIDE}
${BESPOKE_DRAW_CODE_GUIDE}
只输出合法 JSON。`,
              responseMimeType: 'application/json',
              responseSchema: VISUAL_BATCH_SCHEMA,
            },
          },
          { retryDelaysMs: [1500] }
        ),
        QA_STAGE_BUDGET_MS,
        'sandbox_repair'
      );
      const parsedRepair = parseJsonSafe<{
        items?: Array<{ index: number; svgCode?: string; drawCode?: string }>;
      }>(repairResp.text, {});

      for (const item of parsedRepair.items ?? []) {
        if (typeof item?.index !== 'number' || !workingScenes[item.index]) continue;
        const nextScene = { ...workingScenes[item.index] };
        let repairedAny = false;

        if (typeof item.svgCode === 'string' && item.svgCode.trim()) {
          const svgRecheck = sanitizeAndValidateSvg(item.svgCode);
          if (svgRecheck.valid) {
            nextScene.svgCode = svgRecheck.sanitizedSvg;
            svgRepairedCount += 1;
            repairedAny = true;
          }
        }
        if (typeof item.drawCode === 'string' && item.drawCode.trim()) {
          const jsRecheck = validateAndDryRunDrawCode(item.drawCode, { isLight, isPortrait });
          if (jsRecheck.ok) {
            nextScene.drawCode = item.drawCode.trim();
            repairedAny = true;
          }
        }
        if (repairedAny) {
          workingScenes[item.index] = nextScene;
          sandboxRepairedCount += 1;
          repairedIndices.add(item.index);
        }
      }
    } catch (repairErr) {
      const msg = repairErr instanceof Error ? repairErr.message : String(repairErr);
      if (msg.startsWith('QA_BUDGET_TIMEOUT')) {
        budgetExhausted = true;
      }
    }

    for (const f of failedForSandbox) {
      if (!repairedIndices.has(f.index)) {
        flaggedUnresolvedScenes.push({
          sceneIndex: f.index,
          sceneId: workingScenes[f.index]?.id || `scene-${f.index + 1}`,
          stage: 'sandbox',
          reason: budgetExhausted ? `沙箱修复超出 120s 预算，带兜底交付（原报错：${f.error}）` : `1 轮修复后仍未通过校验（${f.error}）`,
        });
      }
    }
  }

  // --- LAYER 2: Real Semantic Visual-Copy Critic Agent ---
  let criticRewrittenCount = 0;
  let criticSummary = '全部镜头的分层 SVG 原画与动态层均与台词语义强匹配';

  const summarizeSvgBodyForCritic = (rawSvg: string | undefined): string => {
    if (!rawSvg) return '(空)';
    const withoutDefs = rawSvg.replace(/<defs\b[^>]*>[\s\S]*?<\/defs>/gi, ' ');
    const texts = Array.from(withoutDefs.matchAll(/<text\b[^>]*>([^<]+)<\/text>/gi))
      .map((m) => m[1].trim())
      .filter(Boolean)
      .slice(0, 6);
    const ids = Array.from(
      withoutDefs.matchAll(/(?:id|aria-label)=["']([^"']+)["']/gi)
    )
      .map((m) => m[1].trim())
      .filter((id) => !/^(glow|grad|bg|clip)/i.test(id))
      .slice(0, 8);
    const bodyPreview = withoutDefs
      .replace(/<svg\b[^>]*>/i, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 260);
    const parts = [
      texts.length > 0 ? `标注文字:[${texts.join('/')}]` : '',
      ids.length > 0 ? `图层ID:[${ids.join(',')}]` : '',
      `主体结构:${bodyPreview}`,
    ].filter(Boolean);
    return parts.join(' | ');
  };

  const tCriticStart = Date.now();
  let flaggedForCritic: Array<{ index: number; reason: string; fixInstruction: string }> = [];
  const criticRewrittenIndices = new Set<number>();
  try {
    const auditDigest = workingScenes
      .map((s, idx) => {
        const svgCheck = sanitizeAndValidateSvg(s.svgCode);
        const svgSummary = summarizeSvgBodyForCritic(s.svgCode);
        const codeSnippet = (s.drawCode || '').replace(/\s+/g, ' ').slice(0, 160);
        return `#${idx} 台词:「${s.headline}」 | 意图:${s.visualBrief || '无'} | SVG图元数:${svgCheck.shapeCount}(渐变:${svgCheck.hasDefsOrGradients}) | ${svgSummary} | 动态层:${codeSnippet || '(空)'}`;
      })
      .join('\n');

    const criticResp = await withStageBudget(
      generateContentWithRetry(
        ai,
        {
          model: CREATIVE_MODEL_TIERS.research_grounded.model,
          contents: `选题：${topic}（摄影棚：${visualWorld}）
请作为严苛的视觉审片导演，逐镜检查以下 ${workingScenes.length} 个镜头的「台词」与「SVG 原画 + 动态叠层」是否精细、具象、语义匹配：
${auditDigest}

重点揪出以下问题（只挑出真正存在问题的镜头，最多列出最需要重画的 4 镜；若整体都已具象丰富，flagged 可为空数组）：
1. SVG 缺失、图元过少（<8个）或缺少渐变层次，看起来像简笔画；
2. 画面内容与该镜台词脱节，没有画出文案提到的具体场景/物体/对比关系；
3. 缺少关键数据/阶段锚点标注导致观众看不懂。`,
          config: {
            thinkingConfig: { thinkingLevel: CREATIVE_MODEL_TIERS.research_grounded.thinkingLevel },
            systemInstruction:
              '你是严格把关图文一致性与视觉美术精致度的审片质检官。绝不糊弄放行图文脱节或敷衍简笔画的镜头。只输出合法 JSON。',
            responseMimeType: 'application/json',
            responseSchema: CRITIC_SCHEMA,
          },
        },
        { retryDelaysMs: [1500] }
      ),
      QA_STAGE_BUDGET_MS,
      'semantic_critic'
    );

    const critic = parseJsonSafe<{
      summary?: string;
      flagged?: Array<{ index: number; reason: string; fixInstruction: string }>;
    }>(criticResp.text, {});

    if (critic.summary?.trim()) {
      criticSummary = critic.summary.trim();
    }

    flaggedForCritic = (critic.flagged ?? [])
      .filter((f) => typeof f?.index === 'number' && workingScenes[f.index])
      .slice(0, 4);

    if (flaggedForCritic.length > 0) {
      const remainingCriticBudgetMs = QA_STAGE_BUDGET_MS - (Date.now() - tCriticStart);
      if (remainingCriticBudgetMs < 10_000) {
        budgetExhausted = true;
        criticSummary = `${criticSummary}（审片重绘预算已耗尽，${flaggedForCritic.length} 镜带标注交付）`;
      } else {
        emit({
          phase: 'qa',
          status: 'running',
          label: `审片质检发现 ${flaggedForCritic.length} 镜画面精致度/匹配度偏弱，正在自动打回重绘（1 轮上限）`,
          detail: flaggedForCritic
            .slice(0, 3)
            .map((f) => `第${f.index + 1}镜：${f.reason}`)
            .join(' · '),
        });

        const rewriteSpec = flaggedForCritic
          .map(
            (f) =>
              `- index ${f.index} | 台词:「${workingScenes[f.index].headline}」 | 质检意见: ${f.reason} | 必须按此重绘: ${f.fixInstruction}`
          )
          .join('\n');

        const rewriteResp = await withStageBudget(
          generateContentWithRetry(
            ai,
            {
              model: CREATIVE_MODEL_TIERS.production_build.model,
              contents: `摄影棚模式：${isLight ? '暖白宣纸浅色 isLight=true' : '深邃3D/光学暗色 isLight=false'}
审片质检官已打回以下 ${flaggedForCritic.length} 个镜头，请严格按照「必须按此重绘」指令重写博物馆级分层 SVG (\`svgCode\`) 与和谐动态叠层 (\`drawCode\`)：
${rewriteSpec}`,
              config: {
                thinkingConfig: { thinkingLevel: CREATIVE_MODEL_TIERS.production_build.thinkingLevel },
                systemInstruction: `你是视觉精修插画师与动画工程师。
${BESPOKE_SVG_ART_GUIDE}
${BESPOKE_DRAW_CODE_GUIDE}
只输出合法 JSON。`,
                responseMimeType: 'application/json',
                responseSchema: VISUAL_BATCH_SCHEMA,
              },
            },
            { retryDelaysMs: [1500] }
          ),
          remainingCriticBudgetMs,
          'critic_rewrite'
        );

        const parsedRewrite = parseJsonSafe<{
          items?: Array<{ index: number; svgCode?: string; drawCode?: string }>;
        }>(rewriteResp.text, {});

        for (const item of parsedRewrite.items ?? []) {
          if (typeof item?.index !== 'number' || !workingScenes[item.index]) continue;
          const nextScene = { ...workingScenes[item.index] };
          let updatedAny = false;

          if (typeof item.svgCode === 'string' && item.svgCode.trim()) {
            const svgCheck = sanitizeAndValidateSvg(item.svgCode);
            if (svgCheck.valid) {
              nextScene.svgCode = svgCheck.sanitizedSvg;
              updatedAny = true;
            }
          }
          if (typeof item.drawCode === 'string' && item.drawCode.trim()) {
            const jsCheck = validateAndDryRunDrawCode(item.drawCode, { isLight, isPortrait });
            if (jsCheck.ok) {
              nextScene.drawCode = item.drawCode.trim();
              updatedAny = true;
            }
          }
          if (updatedAny) {
            workingScenes[item.index] = nextScene;
            criticRewrittenCount += 1;
            criticRewrittenIndices.add(item.index);
          }
        }
      }
    }
  } catch (criticErr) {
    const msg = criticErr instanceof Error ? criticErr.message : String(criticErr);
    if (msg.startsWith('QA_BUDGET_TIMEOUT')) {
      budgetExhausted = true;
      criticSummary = `${criticSummary}（审片阶段超出 120s 预算，带标注交付）`;
    }
  }

  for (const f of flaggedForCritic) {
    if (!criticRewrittenIndices.has(f.index)) {
      flaggedUnresolvedScenes.push({
        sceneIndex: f.index,
        sceneId: workingScenes[f.index]?.id || `scene-${f.index + 1}`,
        stage: 'critic',
        reason: budgetExhausted ? `审片重绘超出 120s 预算，带标注交付（${f.reason}）` : `1 轮重绘后未更新（${f.reason}）`,
      });
    }
  }

  // Final strict pass: ensure every scene's svgCode & drawCode are clean and verified
  let codeVerifiedCount = 0;
  let svgVerifiedCount = 0;
  workingScenes = workingScenes.map((scene) => {
    const svgCheck = sanitizeAndValidateSvg(scene.svgCode);
    const jsCheck = validateAndDryRunDrawCode(scene.drawCode || '', { isLight, isPortrait });
    if (svgCheck.valid) svgVerifiedCount += 1;
    if (jsCheck.ok) codeVerifiedCount += 1;
    return {
      ...scene,
      svgCode: svgCheck.valid ? svgCheck.sanitizedSvg : '',
      drawCode: jsCheck.ok ? (scene.drawCode || '').trim() : '',
    };
  });

  const audit: VisualBuildAuditSummary = {
    totalScenes: workingScenes.length,
    codeVerifiedCount,
    svgVerifiedCount,
    sandboxRepairedCount,
    svgRepairedCount,
    criticRewrittenCount,
    criticSummary,
    scoreTitle: score ? formatScoreSummary(score) : undefined,
    budgetExhausted: budgetExhausted || undefined,
    flaggedUnresolvedScenes: flaggedUnresolvedScenes.length > 0 ? flaggedUnresolvedScenes : undefined,
  };

  emit({
    phase: 'qa',
    status: 'done',
    label: budgetExhausted
      ? `质检预算触顶带标注交付：${svgVerifiedCount}/${workingScenes.length} 镜 SVG + ${codeVerifiedCount}/${workingScenes.length} 镜动态层`
      : `质检闭环完成：${svgVerifiedCount}/${workingScenes.length} 镜分层 SVG + ${codeVerifiedCount}/${workingScenes.length} 镜动态层验证通过`,
    detail:
      flaggedUnresolvedScenes.length > 0
        ? `修复 ${sandboxRepairedCount} 镜 · 重绘 ${criticRewrittenCount} 镜 · 带标注未解 ${flaggedUnresolvedScenes.length} 镜`
        : criticRewrittenCount > 0 || sandboxRepairedCount > 0
          ? `自动修复 ${sandboxRepairedCount} 镜异常 · 审片打回重绘 ${criticRewrittenCount} 镜`
          : criticSummary,
    elapsedMs: Date.now() - tQa,
  });

  return { scenes: workingScenes, audit };
}
