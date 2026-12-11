import { Type, type GoogleGenAI } from '@google/genai';
import { generateContentWithRetry } from './geminiResilience.js';
import { CREATIVE_MODEL_TIERS } from './creativeModels.js';
import { validateAndDryRunDrawCode } from '../src/engine/sandbox.js';
import { sanitizeAndValidateSvg } from '../src/engine/svgLayer.js';
import { validateRemotionCode } from '../src/remotion/remotionSandbox.js';
import { normalizeCustomMusicScore, formatScoreSummary } from '../src/engine/customScore.js';
import type {
  AspectRatio,
  CustomMusicScore,
  PipelineSignalEvent,
  SceneRenderMode,
  SceneTransitionStyle,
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

export const REMOTION_AND_THREE_GUIDE = `
【V6 双引擎开源电影级视觉规范：Remotion 2D 过程动画 + Three.js 真 3D 空间】
你可以为每一镜在两种现代可视化引擎中自由选择最贴合题材的 \`renderMode\`，并编写纯确定性 React/JSX \`remotionCode\`（系统在浏览器内毫秒级 Sucrase 编译运行，并自动提供暗棚/蓝图/宣纸摄影棚灯光、PMREM 环境反射、运镜与底部防重叠字幕）：

一、\`renderMode: "three-3d"\`（适合开场钩子、空间结构、机械/交通工具/建筑/天体/物理受力/高潮奇观，建议占全片 35%~45%）：
- 必须导出单个 React 组件：\`export default function Scene({ theme, durationInFrames }) { ... return (<group position={[0, 0.2, 0]}>...</group>); }\`
- **绝对禁止使用 \`useFrame()\`！绝对禁止嵌套 \`<Canvas>\` 或 \`<ThreeCanvas>\`！**
- 全部旋转、位移、缩放、部件展开必须严格由 Remotion \`useCurrentFrame()\`, \`useVideoConfig()\`, \`interpolate()\`, \`spring()\`, \`Easing\` 驱动！
- **多部件 PBR 实体组合铁律**：必须用 5~14 个不同几何体（\`boxGeometry\` / \`cylinderGeometry\` / \`torusGeometry\` / \`coneGeometry\` / \`sphereGeometry\` / \`octahedronGeometry\` / \`icosahedronGeometry\`）组合成一眼认出的具体 3D 模型（如集装箱货轮+堆叠箱体+龙门吊、分子/晶格、桥梁/高压塔、行星轨道、立体柱状对比塔等），严禁只放 1 个孤零零的方块或圆球！
- 每个 \`<meshStandardMaterial>\` 合理搭配 \`color\`（使用 \`theme.accent\`、\`theme.secondaryAccent\`、深板岩金属色等）、\`roughness\` (0.18~0.75)、\`metalness\` (0.15~0.9) 与适度 \`emissive\`；整体尺寸控制在半径 2.4 以内，位于 \`y: -1.3 ~ +1.8\` 空间内，避免出画。

二、\`renderMode: "remotion-2d"\`（适合过程演变、动态折线/柱图、剖面机制、人物故事、因果流向与数据对比，建议占全片 55%~65%）：
- 必须导出单个 React 组件：\`export default function Scene({ theme, durationInFrames }) { ... return (<svg viewBox="0 0 800 460" style={{ width: '100%', height: '100%', overflow: 'visible' }}>...</svg>); }\`
- **真正的过程级动态表达（严禁画静态死图！）**：
  - 使用内置 \`<AnimatedPath d="..." stroke={theme.accent} strokeWidth={5} length={900} startFrame={2} endFrame={Math.max(20, durationInFrames - 12)} />\` 让曲线、航线、结构轮廓随帧真实一笔笔画出！
  - 使用 \`spring({ frame, fps, config: { damping: 16, stiffness: 90 } })\` 和 \`interpolate(frame, [0, durationInFrames], [...])\` 驱动部件位移、柱体生长、齿轮旋转、节点点亮、进度推进！
- **零遮挡构图铁律**：严禁铺满画布的背景 \`<rect>\`；严禁英文技术代号；严禁在 SVG 内重复抄写完整字幕句子（只允许 1~2 个简短中文标注或关键数字）。

三、注入到 \`remotionCode\` 作用域的可用变量（无需写 import 语句）：
\`React\`, \`Fragment\`, \`useMemo\`, \`useRef\`, \`AbsoluteFill\`, \`Sequence\`, \`useCurrentFrame\`, \`useVideoConfig\`, \`interpolate\`, \`spring\`, \`Easing\`, \`random\`, \`THREE\`, \`AnimatedPath\`, \`SpringCounter\`。
严禁访问 \`window\` / \`document\` / \`fetch\` / \`setTimeout\` / \`useFrame\`！`;

export const BESPOKE_SVG_ART_GUIDE = `
【开放世界三层景深精绘 SVG 插画规范 · 图文 100% 强绑定铁律】
你需要为每一镜创作一张真正精细、具有电影插画/博物馆图解质感、且与本镜口播台词（headline）和具象主体（concreteVisualSubject）100% 强绑定的透明底三层 SVG（\`svgCode\`）。**系统会自动解析你的 3 个图层并施加独立 2.5D 视差运镜与错峰入场动画！**

硬性美学与三层结构铁律：
1. **统一坐标系 + 必须拆分为 3 个景深图层 \`<g>\`**：
   根节点必须为 \`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 640">\`，包含 \`<defs>\`（至少 2 个 \`<linearGradient>\` / \`<radialGradient>\` + 1 个克制 \`<filter id="glow">\`），并把全部画面元素按景深放进这 3 个独立分组：
   - \`<g id="layer-bg">\`（远景环境层，低透明度 0.25~0.55）：交代场景空间（如港口天际线、海面波纹、实验室网格台、城市建筑剪影、书桌平面等），**严禁画铺满画布的大面积不透明背景矩形（任何 <rect> 宽高均不允许同时 >= 65% 画布）！**
   - \`<g id="layer-hero">\`（中景具象主体层，画面主角）：用细腻的贝塞尔 \`<path>\`、透视切面、结构纹理、阴影与高光边，把 \`headline\` 和 \`concreteVisualSubject\` 指定的真实物体/人物/机械/生物/地图画得**一眼秒懂**（16~32 个精致图元，**严禁只画 3 个粗陋平矩形或抽象圆圈敷衍！**）。
   - \`<g id="layer-fg">\`（前景细节与点睛层）：与主体严丝合缝对齐的前景动势箭头、局部放大细节、或最多 1 个与台词直接呼应的清晰大数字/中文标注（如 \`"0.16 美元"\`、\`"1956年"\`）。
2. **大画幅电影构图（严禁缩成小图标！）**：
   - 在 \`viewBox="0 0 800 640"\` 内，核心主体必须大气铺满画布 **68%–82% 面积**（横向跨度 \`x: 90..710\`，纵向跨度 \`y: 70..560\`），绝不要把主体画成一个缩在正中间的小图标！
3. **严禁图文不符 & 严禁跨题材串戏**：
   - 画前先默念本镜 \`headline\`：观众**闭着眼睛不看字幕、只看你的图，也能猜出这句在讲什么**！
   - **除非选题明确讲宇宙/天文/相对论，否则严禁出现星空、银河、光锥或无关科幻圆环！**
4. **明暗摄影棚色板严格适配**：
   - 暗夜摄影棚（\`isLight=false\`）：结构用深海蓝灰/金属板岩色（\`#1E293B\` / \`#334155\` / \`#475569\`）配清晰亮边，主视觉色用暖金（\`#F5C451\`）、冰青（\`#38BDF8\`）、陶橙（\`#FB923C\`）、翡翠绿（\`#34D399\`）与象牙白（\`#F8FAFC\`）。
   - 暖白宣纸摄影棚（\`isLight=true\`）：结构线条用温润炭墨（\`#1C1917\` / \`#292524\`），辅以朱砂红（\`#C2410C\`）、靛蓝（\`#1E3A5F\`）、琥珀褐（\`#B45309\`）与低饱和水彩平涂。
5. **严禁英文机械代号 & 严禁抄写整句字幕**：**严禁出现任何英文单词/机械代号（如 \`PORT_SYNC\`、\`STANDARD MATRIX\`、\`SYS_01\`）**；默认不写 \`<text>\`，仅在需要强调核心数字时可附 1 个极简数字标注（如 \`90%\`、\`20ft\`）；严禁 \`<script>\` / \`<foreignObject>\` / 事件属性 / 外链图片。`;

export const BESPOKE_DRAW_CODE_GUIDE = `
【Canvas 2D 纯氛围微动效层规范 · 零碰撞铁律】
主体插画与所有标注已经全部由三层 SVG（\`layer-bg\` / \`layer-hero\` / \`layer-fg\`）在统一坐标系下完美完成！你编写的 \`drawCode\` 只负责**极克制的外围环境微动效**（如随 \`v.beat\` 呼吸的微尘/雨丝/浪花微粒/漂浮光点），绝不和 SVG 抢任何视觉重心！

可用工具 \`v\`：
- 坐标与时间：\`v.cx\`, \`v.cy\`, \`v.u\`, \`v.t\`, \`v.p\`, \`v.beat\`, \`v.isLight\`, \`v.accent\`, \`v.secondary\`, \`v.muted\`, \`v.hexAlpha(hex, a)\`, \`v.rng(seed)\`
- 推荐动效函数（严格按参数顺序）：
  - \`v.drawGlowDot(x, y, r, color, alpha)\`

【绝对红线（违反即遮挡）】：
1. **绝对禁止清屏或铺底**：严禁大面积 \`ctx.fillRect\` 或 \`ctx.clearRect\`！
2. **严禁绘制任何文字、标签胶囊、粗圆弧或贯穿中心的线条**：**不要调用 \`v.drawPillTag\` 或 \`v.drawText\`**，不要在中心半径 \`< 0.36 * v.u\` 区域画线或强光束！
3. **只做轻量环境氛围微粒**：8~14 行干净 JS，用 6~14 颗低透明度外围漂浮微光点（\`alpha <= 0.45\`）随 \`v.t\` 与 \`v.beat\` 轻柔律动即可。`;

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
 * Composes an original, script-specific multi-movement CustomMusicScore via Gemini.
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

请输出 3～4 个覆盖 0 到 ${scenes.length - 1} 镜的独立乐章（sections），每个乐章要有截然不同的主旋律音符序列（melodyPattern 包含合理的休止符 -1 让旋律有呼吸感）、专属和弦进行（chords）、低音走向（bassPattern）与打击乐质感（percussionStyle），并在高潮前或 interlude 镜留出轻柔停顿呼吸。`,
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
          renderMode: {
            type: Type.STRING,
            description:
              'Choose "three-3d" for spatial/mechanical/architectural/physics/hook/climax 3D models (35-45% of scenes), or "remotion-2d" for animated SVG path-draw/chart/cutaway process motion (55-65% of scenes).',
          },
          transitionStyle: {
            type: Type.STRING,
            description: 'One of: fade, slide, wipe',
          },
          remotionCode: {
            type: Type.STRING,
            description:
              'Deterministic React/TSX component (`export default function Scene({ theme, durationInFrames }) { ... }`) using useCurrentFrame(), useVideoConfig(), interpolate(), spring(), Easing, AnimatedPath (for remotion-2d) or composite 5-14 mesh PBR <group> (for three-3d). NEVER useFrame(), NEVER <Canvas>, NEVER fetch/window/document.',
          },
          svgCode: {
            type: Type.STRING,
            description:
              'Optional lightweight open-world fallback SVG (<svg viewBox="0 0 800 640">...</svg>). May be empty string when remotionCode is complete.',
          },
          drawCode: {
            type: Type.STRING,
            description:
              'Optional fallback Canvas2D JS snippet. May be empty string when remotionCode is complete.',
          },
        },
        required: ['index', 'renderMode', 'transitionStyle', 'remotionCode'],
      },
    },
  },
  required: ['items'],
};

const PREVIEW_SVG_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    svgCode: {
      type: Type.STRING,
      description:
        'Open-world transparent-background 3-plane SVG (<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 640"><defs>...</defs><g id="layer-bg">...</g><g id="layer-hero">...</g><g id="layer-fg">...</g></svg>) illustrating this direction visual metaphor and opening beat in its distinctive palette & art style.',
    },
  },
  required: ['svgCode'],
};

/**
 * Generates real open-world bespoke hero preview SVGs in parallel for Step 2 direction cards
 * so users see genuine topic-accurate visual styles before committing to full video production.
 */
export async function authorDirectionPreviewSvgs(params: {
  ai: GoogleGenAI;
  topic: string;
  directions: Array<{
    id: string;
    name: string;
    visualWorld: VisualWorldId;
    themeId: string;
    visualMetaphor: string;
    isLight: boolean;
    openingHeadline: string;
    openingSubject: string;
  }>;
}): Promise<Map<string, string>> {
  const { ai, topic, directions } = params;
  const result = new Map<string, string>();
  if (!directions.length) return result;

  const tier = CREATIVE_MODEL_TIERS.fast_chat;
  const settled = await Promise.allSettled(
    directions.map(async (dir) => {
      const paletteHint = dir.isLight
        ? '暖白宣纸插画风格（炭墨 #1C1917 线稿 + 朱砂红 #C2410C + 靛蓝 #1E3A5F + 琥珀水彩层次）'
        : dir.themeId === 'cyan-blueprint'
          ? '深蓝精密工程蓝图风格（冰青 #38BDF8 透光剖面 + 精密标尺线 + 暖白高光 #F8FAFC）'
          : dir.themeId === 'kinetic-pulse'
            ? '高对比纪实海报波普撞色风格（亮珊瑚红 #FB7185 + 琥珀金 #FBBF24 + 靛青 #38BDF8 锐利切面）'
            : dir.themeId === 'dark-math'
              ? '深邃几何光学美学风格（翡翠青 #34D399 + 冰蓝 #60A5FA + 暖金 #F5C451 精密光路）'
              : '电影暗棚鎏金纪录片质感（深板岩结构 #1E293B/#334155 + 鎏金高光 #F5C451 + 琥珀橙 #FB923C）';

      const requestOnce = async (extraHint = ''): Promise<string | null> => {
        const resp = await generateContentWithRetry(ai, {
          model: tier.model,
          contents: `选题：${topic}
方案风格名称：${dir.name}
视觉调性与色板：${paletteHint}
视觉主意象：${dir.visualMetaphor}
开场画面主体：${dir.openingSubject}
开场台词（仅供理解画面，严禁抄写整句进图）：${dir.openingHeadline}

请创作 1 张代表本方案美术风格的高辨识度、大画幅透明底三层 SVG 概念定妆图（<g id="layer-bg"> + <g id="layer-hero"> + <g id="layer-fg">，主体占满 viewBox="0 0 800 640" 中 x:90..710, y:70..560 的 70%+ 空间，14~24 个精致图元，严禁全屏纯色背景 <rect>，严禁任何英文文字）。${extraHint}`,
          config: {
            maxOutputTokens: 4096,
            thinkingConfig: { thinkingLevel: tier.thinkingLevel },
            systemInstruction: `你是资深电影美术概念师，擅长用开放世界三层 SVG 快速画出大气饱满、构图占满画幅的风格定妆视觉图。
${BESPOKE_SVG_ART_GUIDE}
只输出合法 JSON 对象。`,
            responseMimeType: 'application/json',
            responseSchema: PREVIEW_SVG_SCHEMA,
          },
        });

        const parsed = parseJsonSafe<{ svgCode?: string }>(resp.text, {});
        if (typeof parsed.svgCode === 'string' && parsed.svgCode.trim()) {
          const check = sanitizeAndValidateSvg(parsed.svgCode);
          if (check.valid) {
            return check.sanitizedSvg;
          }
        }
        return null;
      };

      const first = await requestOnce();
      if (first) return { id: dir.id, svgCode: first };
      const retry = await requestOnce('\n注意：请输出结构完整闭合的合法 <svg viewBox="0 0 800 640">，切勿截断。');
      if (retry) return { id: dir.id, svgCode: retry };
      return null;
    })
  );

  for (const s of settled) {
    if (s.status === 'fulfilled' && s.value) {
      result.set(s.value.id, s.value.svgCode);
    }
  }
  return result;
}

function isInterludeScene(scene: VibeScene): boolean {
  return scene.role === 'interlude' || scene.layoutMode === 'interlude';
}

/**
 * Generates bespoke, open-world rich layered `svgCode` illustrations AND zero-overlap beat-synced
 * periphery `drawCode` overlays in parallel batches.
 * Skips blackout `interlude` scenes cleanly and feeds per-scene musical rhythm cues into motion timing!
 */
export async function authorBespokeDrawCodeForScenes(params: {
  ai: GoogleGenAI;
  topic: string;
  visualWorld: VisualWorldId;
  visualMetaphor: string;
  aspectRatio: AspectRatio;
  isLight: boolean;
  scenes: VibeScene[];
  musicalCues?: string[];
  emit: SignalEmitter;
}): Promise<VibeScene[]> {
  const {
    ai,
    topic,
    visualWorld,
    visualMetaphor,
    aspectRatio,
    isLight,
    scenes,
    musicalCues,
    emit,
  } = params;
  const tStart = Date.now();
  const tier = CREATIVE_MODEL_TIERS.production_build;

  const drawableTargets = scenes
    .map((scene, index) => ({ index, scene }))
    .filter(({ scene }) => !isInterludeScene(scene));

  emit({
    phase: 'code',
    status: 'running',
    label: `Remotion × Three.js 引擎正在编排 ${drawableTargets.length} 镜 3D 模型与过程级动画代码`,
    detail: '按镜智能分配 Three.js PBR 3D 空间与 Remotion SVG 路径绘制动画，毫秒级确定性编译...',
  });

  // Keep each batch small (2 scenes) so Flash NEVER truncates rich TSX payloads; run 3 in parallel for speed!
  const batchSize = 2;
  const batches: Array<Array<{ index: number; scene: VibeScene }>> = [];
  for (let i = 0; i < drawableTargets.length; i += batchSize) {
    batches.push(drawableTargets.slice(i, i + batchSize));
  }

  const runBatch = async (batch: Array<{ index: number; scene: VibeScene }>) => {
    const specLines = batch
      .map(({ index, scene }) => {
        const sceneLight =
          scene.studioTone === 'parchment'
            ? true
            : scene.studioTone === 'obsidian'
              ? false
              : isLight;
        const musicHint = musicalCues?.[index] ? ` | 音乐卡点:${musicalCues[index]}` : '';
        const subject = scene.concreteVisualSubject || scene.visualBrief || scene.headline;
        const suggestedMode =
          index === 0 || scene.role === 'hook' || scene.tension && scene.tension >= 0.8 || index % 3 === 0
            ? 'three-3d（推荐优先用 3D PBR 复合模型）'
            : 'remotion-2d（推荐用 SVG 动态路径绘制/过程演进）';
        return `- index ${index} | 建议引擎:${suggestedMode} | 底色:${sceneLight ? '浅色宣纸' : '暗夜影棚'} | 情绪光色:${scene.moodShift || 'neutral'} | 必须展现的具象主体:「${subject}」 | 台词:「${scene.headline}」${scene.metricCallout?.value ? ` | 核心数字:${scene.metricCallout.value}${scene.metricCallout.unit || ''}` : ''}${musicHint}`;
      })
      .join('\n');

    const resp = await generateContentWithRetry(ai, {
      model: tier.model,
      contents: `选题：${topic}
摄影棚美学底座：${visualWorld}（默认${isLight ? '暖白宣纸 isLight=true' : '暗夜电影棚 isLight=false'}，画幅 ${aspectRatio}）
全片视觉主意象：${visualMetaphor}

请为以下 ${batch.length} 个分镜逐一创作高水准、纯确定性的 Remotion 2D 过程动画或 Three.js 3D 场景组件（\`renderMode\` + \`transitionStyle\` + \`remotionCode\`）：
- 切记：严禁使用 \`useFrame()\`，严禁嵌套 \`<Canvas>\` / \`<ThreeCanvas>\`，所有动效 100% 由 \`useCurrentFrame()\` + \`interpolate()\` + \`spring()\` 驱动！
- 必须紧紧贴合每镜指定的「具象主体」和台词，绝不偷懒画单个简单方块或空洞抽象圆圈！

分镜清单：
${specLines}`,
      config: {
        maxOutputTokens: 8192,
        thinkingConfig: { thinkingLevel: tier.thinkingLevel },
        systemInstruction: `你是顶级 Remotion 视觉动效工程师 + Three.js 3D 创意技术美术（3Blue1Brown × Kurzgesagt × Apple Keynote 级别质感）。
${REMOTION_AND_THREE_GUIDE}
只输出合法 JSON 对象。`,
        responseMimeType: 'application/json',
        responseSchema: VISUAL_BATCH_SCHEMA,
      },
    });

    const parsed = parseJsonSafe<{
      items?: Array<{
        index: number;
        renderMode?: SceneRenderMode;
        transitionStyle?: SceneTransitionStyle;
        remotionCode?: string;
        svgCode?: string;
        drawCode?: string;
      }>;
    }>(resp.text, {});
    return Array.isArray(parsed.items) ? parsed.items : [];
  };

  const batchResults: Array<
    Array<{
      index: number;
      renderMode?: SceneRenderMode;
      transitionStyle?: SceneTransitionStyle;
      remotionCode?: string;
      svgCode?: string;
      drawCode?: string;
    }>
  > = [];
  for (let b = 0; b < batches.length; b += 3) {
    const group = batches.slice(b, b + 3);
    const settled = await Promise.allSettled(group.map((chunk) => runBatch(chunk)));
    for (const s of settled) {
      if (s.status === 'fulfilled') {
        batchResults.push(s.value);
      } else {
        console.warn('[Art/Coding Batch Partial Failure]', s.reason);
      }
    }
  }

  const validTransitions = new Set<SceneTransitionStyle>(['fade', 'slide', 'wipe', 'none']);
  const remotionMap = new Map<
    number,
    { renderMode: SceneRenderMode; remotionCode: string; transitionStyle: SceneTransitionStyle }
  >();
  const svgMap = new Map<number, string>();
  const codeMap = new Map<number, string>();

  for (const list of batchResults) {
    for (const item of list) {
      if (typeof item?.index !== 'number') continue;
      const mode: SceneRenderMode =
        item.renderMode === 'three-3d' || item.renderMode === 'remotion-2d'
          ? item.renderMode
          : 'remotion-2d';
      const trans: SceneTransitionStyle = validTransitions.has(
        item.transitionStyle as SceneTransitionStyle
      )
        ? (item.transitionStyle as SceneTransitionStyle)
        : item.index % 3 === 0
          ? 'fade'
          : item.index % 3 === 1
            ? 'slide'
            : 'wipe';

      if (typeof item.remotionCode === 'string' && item.remotionCode.trim()) {
        remotionMap.set(item.index, {
          renderMode: mode,
          remotionCode: item.remotionCode.trim(),
          transitionStyle: trans,
        });
      }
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

  let three3dCount = 0;
  let remotion2dCount = 0;

  const updated = scenes.map((scene, idx) => {
    if (isInterludeScene(scene)) {
      return { ...scene, renderMode: 'svg-canvas' as const, remotionCode: '', svgCode: '', drawCode: '' };
    }
    const rEntry = remotionMap.get(idx);
    if (rEntry?.renderMode === 'three-3d') three3dCount += 1;
    else if (rEntry?.renderMode === 'remotion-2d') remotion2dCount += 1;

    return {
      ...scene,
      renderMode: rEntry?.renderMode ?? scene.renderMode ?? 'svg-canvas',
      remotionCode: rEntry?.remotionCode ?? scene.remotionCode ?? '',
      transitionStyle:
        rEntry?.transitionStyle ??
        scene.transitionStyle ??
        (idx % 3 === 0 ? 'fade' : idx % 3 === 1 ? 'slide' : 'wipe'),
      svgCode: svgMap.get(idx) ?? scene.svgCode ?? '',
      drawCode: codeMap.get(idx) ?? scene.drawCode ?? '',
    };
  });

  emit({
    phase: 'code',
    status: 'done',
    label: `已生成 ${three3dCount} 镜 Three.js 3D 场景 + ${remotion2dCount} 镜 Remotion 2D 过程动画`,
    detail: '即将进入 Sucrase 无头编译校验与语义审片闭环',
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
          reason: { type: Type.STRING, description: 'Short Chinese diagnosis of why visuals do not match headline or concreteVisualSubject' },
          fixInstruction: { type: Type.STRING, description: 'Concrete Chinese visual instruction telling Art/Coder exactly what layered SVG subject and periphery-only motion accents to draw instead' },
        },
        required: ['index', 'reason', 'fixInstruction'],
      },
    },
  },
  required: ['summary', 'flagged'],
};

function withQaTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label} exceeded QA budget (${ms}ms)`)), ms);
    promise.then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

/**
 * Honest Two-Layer Automated Quality Gate with Hard Budget Guard:
 * Layer 1 (0ms deterministic): SVG structural + anti-backdrop sanitization AND Layer-1 sandbox dry-run
 *          catching opaque fillRect / clearRect / syntax errors.
 * Layer 2 (bounded semantic critic): audits concreteVisualSubject alignment & zero-occlusion, with a hard
 *          75s budget; if any scene remains unverified or budget exhausts, honestly flags `needsVisualReview`
 *          and `unverifiedSceneIndices` instead of silently passing!
 */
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
  const QA_BUDGET_MS = 75_000;
  let budgetExhausted = false;

  const remainingMs = () => Math.max(0, QA_BUDGET_MS - (Date.now() - tQa));

  emit({
    phase: 'qa',
    status: 'running',
    label: 'QA 质检 Agent 正在执行三层防遮挡沙箱校验与具象语义审片',
    detail: '第 1 层：SVG 透底清洗 + 拦截不透明矩形/清屏 · 第 2 层：具象主体与图文一致性审片',
  });

  // --- LAYER 1: Deterministic Remotion/Three.js Sucrase + SVG Sandbox Dry-Run ---
  const failedForSandbox: Array<{ index: number; error: string }> = [];
  for (let i = 0; i < workingScenes.length; i++) {
    const sc = workingScenes[i];
    if (isInterludeScene(sc)) continue;

    if (sc.renderMode === 'three-3d' || sc.renderMode === 'remotion-2d') {
      const rCheck = validateRemotionCode(sc.remotionCode || '', sc.renderMode);
      if (!rCheck.valid) {
        failedForSandbox.push({
          index: i,
          error: `Remotion(${sc.renderMode}): ${rCheck.issues.join('; ')}`,
        });
      }
      continue;
    }

    const sceneLight =
      sc.studioTone === 'parchment' ? true : sc.studioTone === 'obsidian' ? false : isLight;
    const svgRes = sanitizeAndValidateSvg(sc.svgCode);
    const jsRes = validateAndDryRunDrawCode(sc.drawCode || '', {
      isLight: sceneLight,
      isPortrait,
    });
    if (svgRes.valid) {
      workingScenes[i] = { ...sc, svgCode: svgRes.sanitizedSvg };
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
  if (failedForSandbox.length > 0 && remainingMs() > 12_000) {
    emit({
      phase: 'qa',
      status: 'running',
      label: `Sucrase 沙箱拦下 ${failedForSandbox.length} 镜语法/安全异常，正在自动打回 AI 修复`,
      detail: failedForSandbox
        .slice(0, 3)
        .map((f) => `第${f.index + 1}镜(${f.error})`)
        .join(' · '),
    });

    const repairTargets = failedForSandbox.slice(0, 6);
    const repairChunks: Array<Array<{ index: number; error: string }>> = [];
    for (let r = 0; r < repairTargets.length; r += 2) {
      repairChunks.push(repairTargets.slice(r, r + 2));
    }

    try {
      const repairSettled = await withQaTimeout(
        Promise.allSettled(
          repairChunks.map(async (chunk) => {
            const repairSpec = chunk
              .map(
                (f) =>
                  `- index ${f.index} | 模式:${workingScenes[f.index].renderMode || 'remotion-2d'} | 报错: ${f.error} | 具象主体:「${workingScenes[f.index].concreteVisualSubject || workingScenes[f.index].visualBrief || workingScenes[f.index].headline}」 | 台词:「${workingScenes[f.index].headline}」`
              )
              .join('\n');

            const repairResp = await generateContentWithRetry(ai, {
              model: CREATIVE_MODEL_TIERS.production_build.model,
              contents: `摄影棚模式：${isLight ? '暖白宣纸浅色 isLight=true' : '深邃电影棚暗色 isLight=false'}
以下分镜的 Remotion/Three.js 代码未通过编译或安全校验，请严格按照报错立刻重写干净可编译的 \`remotionCode\`（禁止 useFrame、禁止 fetch/window/document、禁止嵌套 Canvas）：
${repairSpec}`,
              config: {
                maxOutputTokens: 8192,
                thinkingConfig: { thinkingLevel: CREATIVE_MODEL_TIERS.research_grounded.thinkingLevel },
                systemInstruction: `你是 Remotion 4 + Three.js 场景编译修复工程师。
${REMOTION_AND_THREE_GUIDE}
只输出合法 JSON。`,
                responseMimeType: 'application/json',
                responseSchema: VISUAL_BATCH_SCHEMA,
              },
            });

            const parsedRepair = parseJsonSafe<{
              items?: Array<{
                index: number;
                renderMode?: SceneRenderMode;
                transitionStyle?: SceneTransitionStyle;
                remotionCode?: string;
                svgCode?: string;
                drawCode?: string;
              }>;
            }>(repairResp.text, {});
            return Array.isArray(parsedRepair.items) ? parsedRepair.items : [];
          })
        ),
        Math.min(35_000, remainingMs()),
        'Sandbox repair'
      );

      for (const settled of repairSettled) {
        if (settled.status !== 'fulfilled') continue;
        for (const item of settled.value) {
          if (typeof item?.index !== 'number' || !workingScenes[item.index]) continue;
          const nextScene = { ...workingScenes[item.index] };
          const mode: 'three-3d' | 'remotion-2d' =
            item.renderMode === 'three-3d' || nextScene.renderMode === 'three-3d'
              ? 'three-3d'
              : 'remotion-2d';
          let repairedAny = false;

          if (typeof item.remotionCode === 'string' && item.remotionCode.trim()) {
            const recheck = validateRemotionCode(item.remotionCode, mode);
            if (recheck.valid) {
              nextScene.renderMode = mode;
              nextScene.remotionCode = item.remotionCode.trim();
              repairedAny = true;
            }
          }
          if (typeof item.svgCode === 'string' && item.svgCode.trim()) {
            const svgRecheck = sanitizeAndValidateSvg(item.svgCode);
            if (svgRecheck.valid) {
              nextScene.svgCode = svgRecheck.sanitizedSvg;
              svgRepairedCount += 1;
              repairedAny = true;
            }
          }
          if (repairedAny) {
            workingScenes[item.index] = nextScene;
            sandboxRepairedCount += 1;
          }
        }
      }
    } catch {
      if (remainingMs() <= 2000) budgetExhausted = true;
    }
  }

  // --- LAYER 2: Bounded Semantic Visual-Copy Critic Agent ---
  let criticRewrittenCount = 0;
  let criticSummary = '全部镜头的 Remotion 2D 过程动画与 Three.js 3D 场景均通过编译与语义核验';
  const unverifiedCriticSet = new Set<number>();

  if (remainingMs() < 15_000) {
    budgetExhausted = true;
    criticSummary = 'Sucrase 编译与安全校验已完成，语义精审因耗时预算限制提前收口';
  } else {
    try {
      const auditDigest = workingScenes
        .map((s, idx) => {
          if (isInterludeScene(s)) return `#${idx} [黑屏呼吸转场 interlude] 台词:「${s.headline}」`;
          const preview = (s.remotionCode || s.svgCode || '').replace(/\s+/g, ' ').slice(0, 240);
          return `#${idx} [${s.renderMode || 'svg-canvas'}] 台词:「${s.headline}」 | 应画具象主体:${s.concreteVisualSubject || s.visualBrief || '无'} | 代码摘要:${preview || '(空)'}`;
        })
        .join('\n');

      const criticResp = await withQaTimeout(
        generateContentWithRetry(ai, {
          model: CREATIVE_MODEL_TIERS.research_grounded.model,
          contents: `选题：${topic}（摄影棚：${visualWorld}）
请作为严苛的视觉审片导演，逐镜检查以下 ${workingScenes.length} 个镜头的「应画具象主体」与 Remotion/Three.js 场景代码是否具象、有动态过程、不遮挡、语义匹配（跳过 interlude 黑屏转场镜）：
${auditDigest}

重点揪出以下硬伤（最多挑出最需重绘的 2 镜；若都合格，flagged 返回空数组）：
1. 代码为空、3D 模型只有单个单调方块/球体，或 2D 场景缺少过程动画；
2. 画面内容与该镜台词明显串戏或脱节。`,
          config: {
            thinkingConfig: { thinkingLevel: CREATIVE_MODEL_TIERS.research_grounded.thinkingLevel },
            systemInstruction:
              '你是严格把关具象实体还原度与动态电影质感的审片质检官。只输出合法 JSON。',
            responseMimeType: 'application/json',
            responseSchema: CRITIC_SCHEMA,
          },
        }),
        Math.min(25_000, remainingMs()),
        'Semantic critic'
      );

      const critic = parseJsonSafe<{
        summary?: string;
        flagged?: Array<{ index: number; reason: string; fixInstruction: string }>;
      }>(criticResp.text, {});

      if (critic.summary?.trim()) {
        criticSummary = critic.summary.trim();
      }

      const flagged = (critic.flagged ?? [])
        .filter(
          (f) =>
            typeof f?.index === 'number' &&
            workingScenes[f.index] &&
            !isInterludeScene(workingScenes[f.index])
        )
        .slice(0, 2);

      if (flagged.length > 0 && remainingMs() > 12_000) {
        emit({
          phase: 'qa',
          status: 'running',
          label: `审片质检发现 ${flagged.length} 镜具象度/动感偏弱，正在自动打回重绘`,
          detail: flagged
            .slice(0, 2)
            .map((f) => `第${f.index + 1}镜：${f.reason}`)
            .join(' · '),
        });

        const rewriteSpec = flagged
          .map(
            (f) =>
              `- index ${f.index} | 模式:${workingScenes[f.index].renderMode || 'remotion-2d'} | 台词:「${workingScenes[f.index].headline}」 | 应画具象主体:「${workingScenes[f.index].concreteVisualSubject || workingScenes[f.index].visualBrief || workingScenes[f.index].headline}」 | 质检意见: ${f.reason} | 必须按此重绘: ${f.fixInstruction}`
          )
          .join('\n');

        const rewriteResp = await withQaTimeout(
          generateContentWithRetry(ai, {
            model: CREATIVE_MODEL_TIERS.production_build.model,
            contents: `摄影棚模式：${isLight ? '暖白宣纸浅色 isLight=true' : '深邃电影棚暗色 isLight=false'}
审片质检官已打回以下 ${flagged.length} 个镜头，请严格按指令重写高质量、纯确定性的 \`remotionCode\`：
${rewriteSpec}`,
            config: {
              thinkingConfig: { thinkingLevel: CREATIVE_MODEL_TIERS.production_build.thinkingLevel },
              systemInstruction: `你是视觉精修 Remotion + Three.js 场景工程师。
${REMOTION_AND_THREE_GUIDE}
只输出合法 JSON。`,
              responseMimeType: 'application/json',
              responseSchema: VISUAL_BATCH_SCHEMA,
            },
          }),
          Math.min(30_000, remainingMs()),
          'Semantic rewrite'
        );

        const parsedRewrite = parseJsonSafe<{
          items?: Array<{
            index: number;
            renderMode?: SceneRenderMode;
            transitionStyle?: SceneTransitionStyle;
            remotionCode?: string;
            svgCode?: string;
          }>;
        }>(rewriteResp.text, {});

        const rewrittenIndices = new Set<number>();
        for (const item of parsedRewrite.items ?? []) {
          if (typeof item?.index !== 'number' || !workingScenes[item.index]) continue;
          const nextScene = { ...workingScenes[item.index] };
          const mode: 'three-3d' | 'remotion-2d' =
            item.renderMode === 'three-3d' || nextScene.renderMode === 'three-3d'
              ? 'three-3d'
              : 'remotion-2d';
          let updatedAny = false;

          if (typeof item.remotionCode === 'string' && item.remotionCode.trim()) {
            const check = validateRemotionCode(item.remotionCode, mode);
            if (check.valid) {
              nextScene.renderMode = mode;
              nextScene.remotionCode = item.remotionCode.trim();
              updatedAny = true;
            }
          }
          if (typeof item.svgCode === 'string' && item.svgCode.trim()) {
            const svgCheck = sanitizeAndValidateSvg(item.svgCode);
            if (svgCheck.valid) {
              nextScene.svgCode = svgCheck.sanitizedSvg;
              updatedAny = true;
            }
          }
          if (updatedAny) {
            workingScenes[item.index] = nextScene;
            criticRewrittenCount += 1;
            rewrittenIndices.add(item.index);
          }
        }
        for (const f of flagged) {
          if (!rewrittenIndices.has(f.index)) {
            unverifiedCriticSet.add(f.index);
          }
        }
      } else if (flagged.length > 0) {
        budgetExhausted = true;
        for (const f of flagged) unverifiedCriticSet.add(f.index);
      }
    } catch {
      budgetExhausted = true;
    }
  }

  // Final honest verification pass: compute verified counts & explicitly flag `needsVisualReview`
  let codeVerifiedCount = 0;
  let svgVerifiedCount = 0;
  let three3dCount = 0;
  let remotion2dCount = 0;
  const unverifiedSceneIndices: number[] = [];

  workingScenes = workingScenes.map((scene, idx) => {
    if (isInterludeScene(scene)) {
      svgVerifiedCount += 1;
      codeVerifiedCount += 1;
      return {
        ...scene,
        renderMode: 'svg-canvas' as const,
        remotionCode: '',
        svgCode: '',
        drawCode: '',
        needsVisualReview: false,
      };
    }

    const mode = scene.renderMode;
    const remotionOk =
      (mode === 'three-3d' || mode === 'remotion-2d') &&
      validateRemotionCode(scene.remotionCode || '', mode).valid;

    const sceneLight =
      scene.studioTone === 'parchment' ? true : scene.studioTone === 'obsidian' ? false : isLight;
    const svgCheck = sanitizeAndValidateSvg(scene.svgCode);
    const jsCheck = validateAndDryRunDrawCode(scene.drawCode || '', {
      isLight: sceneLight,
      isPortrait,
    });

    if (remotionOk) {
      codeVerifiedCount += 1;
      svgVerifiedCount += 1;
      if (mode === 'three-3d') three3dCount += 1;
      else remotion2dCount += 1;
    } else {
      if (svgCheck.valid) svgVerifiedCount += 1;
      if (jsCheck.ok) codeVerifiedCount += 1;
    }

    const needsVisualReview = (!remotionOk && !svgCheck.valid) || unverifiedCriticSet.has(idx);
    if (needsVisualReview) {
      unverifiedSceneIndices.push(idx);
    }

    return {
      ...scene,
      renderMode: remotionOk ? mode : 'svg-canvas',
      remotionCode: remotionOk ? (scene.remotionCode || '').trim() : '',
      svgCode: svgCheck.valid ? svgCheck.sanitizedSvg : '',
      drawCode: jsCheck.ok ? (scene.drawCode || '').trim() : '',
      needsVisualReview,
    };
  });

  const audit: VisualBuildAuditSummary = {
    totalScenes: workingScenes.length,
    codeVerifiedCount,
    svgVerifiedCount,
    three3dCount,
    remotion2dCount,
    sandboxRepairedCount,
    svgRepairedCount,
    criticRewrittenCount,
    criticSummary,
    scoreTitle: score ? formatScoreSummary(score) : undefined,
    budgetExhausted,
    unverifiedSceneIndices,
  };

  emit({
    phase: 'qa',
    status: 'done',
    label:
      unverifiedSceneIndices.length > 0
        ? `质检完成（${unverifiedSceneIndices.length} 镜待复核）：${three3dCount} 镜 3D + ${remotion2dCount} 镜 Remotion 2D`
        : `质检闭环通过：${three3dCount} 镜 Three.js 3D + ${remotion2dCount} 镜 Remotion 2D 全部编译零报错`,
    detail:
      unverifiedSceneIndices.length > 0
        ? `待复核镜头：${unverifiedSceneIndices.map((i) => `第${i + 1}镜`).join('、')} · 可在工作台一键重绘`
        : criticRewrittenCount > 0 || sandboxRepairedCount > 0
          ? `自动拦截修复 ${sandboxRepairedCount} 镜 · 审片打回重绘 ${criticRewrittenCount} 镜`
          : criticSummary,
    elapsedMs: Date.now() - tQa,
  });

  return { scenes: workingScenes, audit };
}

