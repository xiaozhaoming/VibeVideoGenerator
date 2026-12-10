import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { SkillRegistry, type SkillTarget } from './server/skillRegistry.js';
import { formatGeminiApiError, generateContentWithRetry } from './server/geminiResilience.js';
import { resolveAiExecutionMode } from './server/hermesProvider.js';
import {
  clampTargetDurationSec,
  getDurationToleranceSec,
  quantizeScenesToBeatMap,
  recommendSceneCountForDuration,
} from './src/engine/beatMap.js';
import type { PacingArc, VibeScene } from './src/types/vibe.js';
import { createHermesRuntimeBridge, createHermesRuntimeRouter } from './server/hermesRuntimeRoutes.js';
import { HermesAgentOrchestrator } from './server/hermesAgentOrchestrator.js';
import { HermesAgentGenerateContentClient } from './server/hermesAgentClient.js';
import type { HermesTaskKind } from './server/hermesRuntimeBridge.js';
import { createCreativeV3Router } from './server/creativeV3Routes.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
// Local project APIs are unauthenticated by design; bind to loopback unless LAN exposure is explicitly requested.
const HOST = process.env.HOST || '127.0.0.1';
const MODEL_NAME = 'gemini-4-hydrogen';
const skillRegistry = new SkillRegistry(path.resolve(__dirname, 'skills'));
// The same local IPC bridge powers task inspection and every creative route.
// Missing Gatekeeper paths fail closed; local creative work never reverts to model HTTP.
const hermesRuntimeBridge = createHermesRuntimeBridge();
const hermesAgentOrchestrator = hermesRuntimeBridge
  ? new HermesAgentOrchestrator(hermesRuntimeBridge, undefined, {
      timeoutMs: Number(process.env.HERMES_AGENT_TASK_TIMEOUT_MS) || 10 * 60 * 1000,
      pollIntervalMs: Number(process.env.HERMES_AGENT_TASK_POLL_MS) || 1000,
    })
  : null;

/**
 * SINGLE LLM PROVIDER GATEWAY — LOCAL WORKBENCH POLICY:
 *
 * All five LLM-backed routes (/chat, /generate-mocks, /generate-project,
 * /patch-scene, /publish-pack) MUST obtain their client through this factory.
 * Do not instantiate GoogleGenAI or another provider inside individual routes.
 *
 * Local/default mode resolves to Hermes. Gemini is available only as an
 * explicit legacy/hosted opt-in (AI_MODE=gemini). AI_MODE=seat is a separate
 * manual JSON handoff mode and intentionally disables in-workbench LLM calls.
 */
function getAiClient(roleId: string, taskKind: HermesTaskKind): GoogleGenAI {
  const executionMode = resolveAiExecutionMode();
  if (executionMode === 'hermes') {
    if (!hermesAgentOrchestrator) {
      throw new Error(
        'Hermes Agent Runtime 未配置：请设置已验证的 HERMES_IPC_INBOUND_DIR 与 HERMES_IPC_OUTBOUND_DIR。' +
        '本地创意任务不会回退到 HERMES_LLM_BASE_URL 或其他模型 HTTP 接口。'
      );
    }
    return new HermesAgentGenerateContentClient({
      orchestrator: hermesAgentOrchestrator, roleId, taskKind,
    }) as unknown as GoogleGenAI;
  }
  if (executionMode === 'seat') {
    throw new Error('当前为手动外部 AI 席位交接模式：工作台不执行任何 LLM 请求，请导入 Hermes 返回的 JSON。');
  }
  // Gemini compatibility path. Never reached unless AI_MODE=gemini is explicit.
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('未检测到 GEMINI_API_KEY，请在 Secrets 面板配置后重试。');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function handleApiError(res: express.Response, err: unknown, fallbackMsg: string) {
  console.error('[AI API Error]', err);
  const formatted = formatGeminiApiError(err, fallbackMsg);
  res.status(formatted.status).json({ error: formatted.message, retryable: formatted.retryable });
}

const sceneVisualPropsSchema = {
  type: Type.OBJECT,
  properties: {
    hookQuestion: { type: Type.STRING },
    hookReveal: { type: Type.STRING },
    leftOrderLabel: { type: Type.STRING },
    rightChaosLabel: { type: Type.STRING },
    particleCount: { type: Type.INTEGER },
    leftWeightLabel: { type: Type.STRING },
    rightWeightLabel: { type: Type.STRING },
    tiltDirection: { type: Type.STRING },
    leftWeightValue: { type: Type.STRING },
    rightWeightValue: { type: Type.STRING },
    formula: { type: Type.STRING },
    counterLabel: { type: Type.STRING },
    counterStart: { type: Type.NUMBER },
    counterEnd: { type: Type.NUMBER },
    counterUnit: { type: Type.STRING },
    compareALabel: { type: Type.STRING },
    compareADetail: { type: Type.STRING },
    compareBLabel: { type: Type.STRING },
    compareBDetail: { type: Type.STRING },
    steps: { type: Type.ARRAY, items: { type: Type.STRING } },
    quoteText: { type: Type.STRING },
    quoteAuthor: { type: Type.STRING },
  },
};

const sceneSchema = {
  type: Type.OBJECT,
  properties: {
    id: { type: Type.STRING },
    role: { type: Type.STRING, description: 'One of: hook, analogy, core, outro' },
    durationSec: { type: Type.NUMBER, description: 'Duration in seconds (4 to 7)' },
    eraLabel: { type: Type.STRING, description: 'Short uppercase era/chapter stamp e.g. 432 BC · ATHENS' },
    headline: { type: Type.STRING, description: 'Punchy main caption, max 14 Chinese characters' },
    subline: { type: Type.STRING, description: 'Supporting sub-caption, max 22 Chinese characters' },
    highlightKeyword: { type: Type.STRING, description: 'Short substring inside headline to highlight' },
    footnote: { type: Type.STRING, description: 'Factual source or year citation' },
    hudMetricLabel: { type: Type.STRING, description: 'Short uppercase HUD index e.g. K-INDEX or ENTROPY' },
    hudMetricStart: { type: Type.NUMBER },
    hudMetricEnd: { type: Type.NUMBER },
    camera: {
      type: Type.OBJECT,
      properties: {
        startZoom: { type: Type.NUMBER },
        endZoom: { type: Type.NUMBER },
        panX: { type: Type.NUMBER },
        panY: { type: Type.NUMBER },
      },
    },
    visualType: {
      type: Type.STRING,
      description: 'Prefer "procedural" whenever writing custom drawCode',
    },
    drawCode: {
      type: Type.STRING,
      description:
        'Clean ES6 Canvas 2D/3D procedural drawing body using (ctx, v) helpers: v.cx, v.cy, v.u, v.t, v.p, v.beat, v.theme, v.accent, v.ease, v.rng, v.project3D, v.drawWireMesh, v.drawPath, v.drawCircleArc, v.drawTicks, v.drawText, v.hexAlpha. NEVER use document/window/fetch.',
    },
    beatIntensity: { type: Type.NUMBER, description: 'Between 0.6 and 1.0' },
    tempoScale: { type: Type.NUMBER, description: 'Optional speed multiplier 0.75 to 1.35 for accelerando' },
    audioMode: {
      type: Type.STRING,
      description: 'Optional acoustic mode: normal, accelerando, hush, sunrise-major',
    },
    visualProps: sceneVisualPropsSchema,
  },
  required: ['id', 'role', 'durationSec', 'eraLabel', 'headline', 'subline', 'visualType', 'drawCode', 'beatIntensity'],
};

const DRAW_CODE_GUIDE = `
【核心美学要求（对标 Claude 爆款《西方文明 / Prometheus》纪录片感）】
- 画面是无边框全画幅空间，禁止画方框或圆角矩形盒子把图关起来！
- 必须为每个镜头编写专属的 \`drawCode\` 函数体（可直接执行，传入 \`ctx\` 和 \`v\` 工具集）：
  可用属性：\`v.cx, v.cy\`（中心点）, \`v.u\`（基准尺）, \`v.t\`（局部秒数）, \`v.p\`（0~1进度）, \`v.beat\`（0~1鼓点脉冲）, \`v.accent\`, \`v.theme.secondaryAccent\`, \`v.theme.textMuted\`, \`v.theme.textPrimary\`
  可用方法：
  - \`v.ease(x)\` / \`v.clamp(x)\` / \`v.lerp(a,b,f)\` / \`v.rng(seed)\`
  - \`v.project3D(x, y, z, rotX, rotY, scale)\` -> 返回 \`{x, y, depth}\`
  - \`v.drawWireMesh(vertices, edges, rotX, rotY, scale, prog, color, lineWidth, alpha)\` -> 3D 线框建筑/几何/DNA/星环渐进描边
  - \`v.drawPath(points, prog, color, lineWidth, close, fillAlpha)\` -> 2D 矢量路径一笔笔生长
  - \`v.drawCircleArc(x, y, r, startA, endA, prog, color, lineWidth, alpha)\` -> 圆弧/星轨
  - \`v.drawTicks(x, y, r, count, tickLen, angleOffset, color, alpha)\` -> 精密刻度盘
  - \`v.drawText(text, x, y, size, color, align, weight, mono)\` -> 空间内标尺注释文字
  - \`v.hexAlpha(hex, alpha)\`
- 严禁在 \`drawCode\` 中出现 \`document\`, \`window\`, \`fetch\`, \`eval\`, \`Function\`。
- \`drawCode\` 示例风格：根据具体知识点画出独一无二的 3D 线框柱廊、旋转多面体、引力漏斗、正交电磁波、双螺旋、粒子聚散或黄金螺旋，并让线条随 \`prog = v.ease(Math.min(1, v.p * 1.4))\` 渐进生长！`;

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));
  app.use(createHermesRuntimeRouter(process.env, hermesRuntimeBridge));
  // V3 Creative Intelligence tasks use the same Hermes Agent Runtime path as V2.
  app.use(createCreativeV3Router({
    getAiClient: (roleId, taskKind) => getAiClient(roleId, taskKind) as unknown as import('./server/geminiResilience.js').GenerateContentClient,
    modelName: MODEL_NAME,
  }));
  skillRegistry.startWatching();

  // 0. Hot-Pluggable Backend Skills Registry API (updates never disrupt frontend)
  app.get('/api/skills', (_req, res) => {
    res.json(skillRegistry.listSkills());
  });

  app.post('/api/skills/reload', (_req, res) => {
    const result = skillRegistry.reload();
    res.json({ ...result, ...skillRegistry.listSkills() });
  });

  app.patch('/api/skills/:id/toggle', (req, res) => {
    const { id } = req.params;
    const { enabled } = req.body as { enabled?: boolean };
    if (typeof enabled !== 'boolean') {
      res.status(400).json({ error: '缺少布尔值 enabled 参数' });
      return;
    }
    const updated = skillRegistry.toggleSkill(id, enabled);
    if (!updated) {
      res.status(404).json({ error: `未找到 Skill: ${id}` });
      return;
    }
    res.json({ skill: updated });
  });

  app.post('/api/skills/custom', (req, res) => {
    try {
      const payload = req.body as {
        id: string;
        name: string;
        version?: string;
        description?: string;
        targets?: SkillTarget[];
        priority?: number;
        enabled?: boolean;
        body: string;
      };
      const saved = skillRegistry.upsertCustomSkill(payload);
      res.json({ skill: saved });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : '保存自定义 Skill 失败' });
    }
  });

  app.delete('/api/skills/custom/:id', (req, res) => {
    const deleted = skillRegistry.deleteCustomSkill(req.params.id);
    if (!deleted) {
      res.status(404).json({ error: '仅支持删除 custom 目录下的自定义 Skill' });
      return;
    }
    res.json({ deleted: true, id: req.params.id });
  });

  // 1. AI Director Conversational Planning Endpoint
  app.post('/api/ai/chat', async (req, res) => {
    try {
      const {
        message,
        history = [],
        currentTopic = '',
        targetDurationSec = 60,
        pacingArc = 'auto',
      } = req.body as {
        message: string;
        history?: Array<{ role: 'user' | 'assistant'; content: string }>;
        currentTopic?: string;
        targetDurationSec?: number;
        pacingArc?: PacingArc;
      };

      if (!message || !message.trim()) {
        res.status(400).json({ error: '请输入你的视频创意或修改想法' });
        return;
      }

      const safeDur = clampTargetDurationSec(targetDurationSec);
      const tolSec = getDurationToleranceSec(safeDur);
      const recScenes = recommendSceneCountForDuration(safeDur, pacingArc);

      const ai = getAiClient('creative-director', 'creative_plan');
      const historyContext = history
        .slice(-8)
        .map((m) => `${m.role === 'user' ? '创作者' : 'AI导演'}: ${m.content}`)
        .join('\n');

      const response = await generateContentWithRetry(ai, {
        model: MODEL_NAME,
        contents: `当前主题上下文：${currentTopic || '待确认'}\n当前目标成片规格：约 ${safeDur} 秒（允许 ±${tolSec}s 误差，建议 ${recScenes} 镜，节奏弧线 ${pacingArc}）\n历史对话：\n${historyContext}\n\n创作者最新输入：${message}`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction: skillRegistry.composeSystemPrompt(
            'chat',
            `你是 VibeFrame Studio 的 Creative Director Kernel，不绑定单一题材、视觉风格、旁白策略或镜头模板。
工作准则：
1. 先识别目标观众、观看后应理解/感受/行动什么，再提出鲜明编辑观点（editorial thesis）与核心问题。
2. 将抽象概念映射为可感知的对象/场景/冲突，再设计变化、证据、反转或推演；类比必须说明边界，事实区分已核实与待核实。
3. 视觉、声音、旁白/字幕、节奏都是可选表达手段，依据题材与受众选择；不得默认无旁白、黑金、史诗、线框或卡点。
4. 先确认选题价值与目标时长；信息足够时主动给出判断并推进，不机械追问。中文简洁回复，控制在 190 字以内。`
          ),
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              reply: { type: Type.STRING, description: 'Concise director reply in Chinese' },
              readyForMocks: {
                type: Type.BOOLEAN,
                description: 'True if topic is clear enough to proceed to styles & generation',
              },
              extractedTopic: { type: Type.STRING, description: 'Refined short topic title' },
              verifiedFacts: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: '3 to 4 verifiable facts with years/sources',
              },
            },
            required: ['reply', 'readyForMocks', 'extractedTopic', 'verifiedFacts'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err) {
      handleApiError(res, err, 'AI 导演沟通失败，请稍后重试');
    }
  });

  // 2. Generate 3 Distinct MOCK Style Previews (Fast Mode: ThinkingLevel.LOW, optional drawCode so theme blueprints render instantaneously)
  const mockSampleSceneSchema = {
    type: Type.OBJECT,
    properties: {
      id: { type: Type.STRING },
      role: { type: Type.STRING },
      durationSec: { type: Type.NUMBER },
      eraLabel: { type: Type.STRING, description: 'Short uppercase era/chapter stamp e.g. 1865 AD · BOLTZMANN' },
      headline: { type: Type.STRING, description: 'Punchy hook headline, max 14 Chinese characters' },
      subline: { type: Type.STRING, description: 'Supporting subline, max 22 Chinese characters' },
      highlightKeyword: { type: Type.STRING },
      footnote: { type: Type.STRING },
      hudMetricLabel: { type: Type.STRING },
      hudMetricStart: { type: Type.NUMBER },
      hudMetricEnd: { type: Type.NUMBER },
      visualType: { type: Type.STRING, description: 'Use "procedural"' },
      beatIntensity: { type: Type.NUMBER },
      drawCode: {
        type: Type.STRING,
        description:
          'Optional concise 3-6 line Canvas snippet using v.cx, v.cy, v.u, v.p, v.t, v.accent, v.drawCircleArc, v.drawTicks, v.drawPath. Leave empty to use built-in theme 3D wireframe blueprint.',
      },
    },
    required: ['id', 'role', 'durationSec', 'eraLabel', 'headline', 'subline', 'visualType', 'beatIntensity'],
  };

  app.post('/api/ai/generate-mocks', async (req, res) => {
    try {
      const { topic, discussionSummary = '', feedback = '' } = req.body as {
        topic: string;
        discussionSummary?: string;
        feedback?: string;
      };

      if (!topic || !topic.trim()) {
        res.status(400).json({ error: '缺少选题主题' });
        return;
      }

      const ai = getAiClient('visual-director', 'preview_directions');
      const response = await generateContentWithRetry(ai, {
        model: MODEL_NAME,
        contents: `选题主题：${topic}\n策划讨论摘要：${discussionSummary}\n${feedback ? `创作者对上一轮 Mock 的调整意见：${feedback}` : ''}`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction: skillRegistry.composeSystemPrompt(
            'generate-mocks',
            `你是视觉总导演。请输出 3 套真正不同的创作方向供比较，不是只换配色；镜头数量留待完整编导阶段依据内容确定。
要求：
1. themeId 从现有枚举中选择且三套互不相同，但不将枚举名当题材模板；每套需有独立叙事与视觉逻辑。
2. 返回 editorialThesis（编辑观点）、audienceOutcome（观众收益）、narrativeApproach（叙事方法）、musicRationale（音乐理由）、visualDirection、hookConcept、headline（<=14字）、subline（<=22字）、eraLabel 与推荐 BPM。
3. sampleScene 是概念样片，不代表全片镜头数量；drawCode 可留空，不能把 Canvas 母版描述成已实现的真实 3D/物理渲染。`
          ),
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              mocks: {
                type: Type.ARRAY,
                minItems: 3,
                maxItems: 3,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    name: { type: Type.STRING, description: 'e.g. 方案 A · 黑金史诗线稿' },
                    themeId: { type: Type.STRING, enum: ['obsidian-gold', 'cyan-blueprint', 'editorial-paper', 'dark-math', 'kinetic-pulse'] },
                    visualDirection: { type: Type.STRING },
                    hookConcept: { type: Type.STRING },
                    recommendedBpm: { type: Type.INTEGER },
                    editorialThesis: { type: Type.STRING },
                    audienceOutcome: { type: Type.STRING },
                    narrativeApproach: { type: Type.STRING },
                    musicRationale: { type: Type.STRING },
                    sampleScene: mockSampleSceneSchema,
                  },
                  required: [
                    'id',
                    'name',
                    'themeId',
                    'visualDirection',
                    'hookConcept',
                    'recommendedBpm',
                    'sampleScene',
                  ],
                },
              },
            },
            required: ['mocks'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{"mocks":[]}').trim());
      res.json(parsed);
    } catch (err) {
      handleApiError(res, err, '生成 3 套 Mock 风格失败');
    }
  });

  // 3. Deep-Process Confirmed Style & Target Duration into Quantized Multi-Scene Procedural Video DSL
  app.post('/api/ai/generate-project', async (req, res) => {
    try {
      const {
        topic,
        selectedMock,
        factsSummary = [],
        aspectRatio = '16:9',
        discussionSummary = '',
        targetDurationSec = 30,
        pacingArc = 'auto',
      } = req.body as {
        topic: string;
        selectedMock: { name: string; themeId: string; visualDirection: string; hookConcept: string; recommendedBpm: number };
        factsSummary?: string[];
        aspectRatio?: string;
        discussionSummary?: string;
        targetDurationSec?: number;
        pacingArc?: PacingArc;
      };

      const safeDur = clampTargetDurationSec(targetDurationSec);
      const tolSec = getDurationToleranceSec(safeDur);
      const sceneCount = recommendSceneCountForDuration(safeDur, pacingArc);
      const avgSceneSec = Number((safeDur / sceneCount).toFixed(1));
      const arcInstruction =
        pacingArc === 'auto'
          ? '自动节奏：按内容模型、信息密度、情绪目标和主视觉系统规划，不得机械套用固定六镜或统一高潮模板。'
          : pacingArc === 'steady-deep'
            ? '稳态深挖配方：从容展开复杂概念，允许较长镜头和必要停顿。'
            : pacingArc === 'fast-kinetic'
              ? '高频卡点配方：仅在题材需要高信息密度时使用短镜头和较强节奏。'
              : '起承转合配方：可选参考，不是所有题材的硬性结构。';

      const ai = getAiClient('scriptwriter', 'project_generation');
      const response = await generateContentWithRetry(ai, {
        model: MODEL_NAME,
        contents: `选题：${topic}
目标总时长：${safeDur} 秒（允许范围 ${safeDur - tolSec}s ~ ${safeDur + tolSec}s）
初步镜头估算：${sceneCount} 镜（仅供时长规划，镜头数量由内容结构决定，可自行调整）
叙事节奏弧线：${pacingArc}（${arcInstruction}）
已确认创作方向：${selectedMock.name} (themeId: ${selectedMock.themeId}, BPM: ${selectedMock.recommendedBpm})
编辑观点：${(selectedMock as any).editorialThesis ?? ''}
观众收益：${(selectedMock as any).audienceOutcome ?? ''}
叙事方法：${(selectedMock as any).narrativeApproach ?? ''}
音乐理由：${(selectedMock as any).musicRationale ?? ''}
视觉方向：${selectedMock.visualDirection}
开场创意：${selectedMock.hookConcept}
讨论上下文：${discussionSummary}
已核实事实：${factsSummary.join('；')}
目标画面比例：${aspectRatio}`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
          systemInstruction: skillRegistry.composeSystemPrompt(
            'generate-project',
            `你是 VIBE 知识大赏总编导兼程序化视觉工程师。请以内容内核为第一优先生成总时长约 ${safeDur} 秒（±${tolSec}s）的完整工程。你是 Creative Director Kernel，不是套模板的分镜填表器。
编导先建立：目标观众与观看收益 → 编辑观点/核心问题 → 概念结构与论证顺序 → 具象映射及类比边界 → 叙事转折/证据/情绪落点 → Master Visual System 与声音策略。根据内容复杂度、信息密度、情绪变化和时长自主决定镜头数量、时长、角色与顺序；${sceneCount} 镜仅是节奏估算，不是目标/上下限/模板。严禁默认六镜或固定 hook/analogy/core/outro 顺序；允许增减、拆合镜头、长镜头与留白。总时长贴近 ${safeDur}s。
Step 2（音乐与视觉协同）：${arcInstruction} 为各镜设置 \`tempoScale\`（0.82~1.32）与声学模式 \`audioMode\`（\`normal\` / \`accelerando\` / \`hush\` / \`sunrise-major\`），后端音乐引擎将依据这些标点生成多乐器弦乐+空灵无字人声配乐与节拍表。
Step 3（视觉蓝图落地）：先建立全片共享的 Master Visual System，再为每一镜设计专属表达；仅在适合时使用 \`drawCode\`（3D 线框/天体轨/粒子/波函数/双螺旋/柱廊随 v.p 渐进生长）；设置连贯递增的 \`hudMetricLabel\` 与 \`hudMetricStart\` -> \`hudMetricEnd\`；配置 \`camera\` 持续推拉运镜。
文案规范：headline <= 14字，subline <= 22字，提供 \`highlightKeyword\` 和真实 \`footnote\`。
${DRAW_CODE_GUIDE}`
          ),
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              bpm: { type: Type.INTEGER },
              factsSummary: { type: Type.ARRAY, items: { type: Type.STRING } },
              scenes: { type: Type.ARRAY, items: sceneSchema },
            },
            required: ['title', 'bpm', 'factsSummary', 'scenes'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim()) as {
        title?: string;
        bpm?: number;
        factsSummary?: string[];
        scenes?: VibeScene[];
      };
      const effectiveBpm = Number(parsed.bpm) || selectedMock.recommendedBpm || 110;
      const quantizedScenes = Array.isArray(parsed.scenes)
        ? quantizeScenesToBeatMap(parsed.scenes, effectiveBpm, {
            targetDurationSec: safeDur,
            toleranceSec: tolSec,
          })
        : [];
      res.json({
        ...parsed,
        bpm: effectiveBpm,
        targetDurationSec: safeDur,
        pacingArc,
        scenes: quantizedScenes,
      });
    } catch (err) {
      handleApiError(res, err, '深加工生成完整视频工程失败');
    }
  });

  // 4. Fast Incremental Single-Scene Patch (@Scene Feedback)
  app.post('/api/ai/patch-scene', async (req, res) => {
    try {
      const { topic, themeId, scene, feedback } = req.body as {
        topic: string;
        themeId: string;
        scene: Record<string, unknown>;
        feedback: string;
      };

      if (!feedback || !scene) {
        res.status(400).json({ error: '缺少选中分镜或修改意见' });
        return;
      }

      const ai = getAiClient('technical-artist', 'scene_patch');
      const response = await generateContentWithRetry(ai, {
        model: MODEL_NAME,
        contents: `项目主题：${topic}（风格：${themeId}）
当前选中分镜 JSON：
${JSON.stringify(scene)}

创作者二次修改意见：${feedback}`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction: skillRegistry.composeSystemPrompt(
            'patch-scene',
            `你是高效率局部改稿助手。请【仅修改这一个分镜】，严格保留其 id，根据创作者意见精准升级文案、eraLabel、camera、tempoScale/audioMode 或重写其 \`drawCode\` 绘图逻辑。
${DRAW_CODE_GUIDE}`
          ),
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              assistantNote: { type: Type.STRING, description: 'Short confirmation of what changed' },
              updatedScene: sceneSchema,
            },
            required: ['assistantNote', 'updatedScene'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err) {
      handleApiError(res, err, '局部修改分镜失败');
    }
  });

  // 5. Generate Platform Publish Package
  app.post('/api/ai/publish-pack', async (req, res) => {
    try {
      const { project } = req.body as {
        project: { title: string; topic: string; scenes: Array<{ headline: string; subline: string }> };
      };

      const ai = getAiClient('distribution-editor', 'publish_pack');
      const summary = project.scenes.map((s, i) => `${i + 1}. ${s.headline} (${s.subline})`).join('\n');

      const response = await generateContentWithRetry(ai, {
        model: MODEL_NAME,
        contents: `视频标题：${project.title}\n主题：${project.topic}\n分镜梗概：\n${summary}`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction: skillRegistry.composeSystemPrompt(
            'publish-pack',
            '为抖音、B站、小红书生成高点击率的“VIBE知识大赏”发布文案物料包。'
          ),
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              titles: { type: Type.ARRAY, items: { type: Type.STRING } },
              coverMainText: { type: Type.STRING },
              coverSubText: { type: Type.STRING },
              hashtags: { type: Type.ARRAY, items: { type: Type.STRING } },
              pinnedComment: { type: Type.STRING },
            },
            required: ['titles', 'coverMainText', 'coverSubText', 'hashtags', 'pinnedComment'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err) {
      handleApiError(res, err, '生成发布物料包失败');
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, HOST, () => {
    console.log(`VibeFrame Studio running at http://${HOST}:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
