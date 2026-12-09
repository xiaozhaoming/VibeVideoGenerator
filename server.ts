import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { SkillRegistry, type SkillTarget } from './server/skillRegistry.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MODEL_NAME = 'gemini-4-hydrogen';
const skillRegistry = new SkillRegistry(path.resolve(__dirname, 'skills'));

function getAiClient(): GoogleGenAI {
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
  const message = err instanceof Error ? err.message : fallbackMsg;
  const status = message.includes('GEMINI_API_KEY') ? 503 : 500;
  res.status(status).json({ error: message });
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
      const { message, history = [], currentTopic = '' } = req.body as {
        message: string;
        history?: Array<{ role: 'user' | 'assistant'; content: string }>;
        currentTopic?: string;
      };

      if (!message || !message.trim()) {
        res.status(400).json({ error: '请输入你的视频创意或修改想法' });
        return;
      }

      const ai = getAiClient();
      const historyContext = history
        .slice(-8)
        .map((m) => `${m.role === 'user' ? '创作者' : 'AI导演'}: ${m.content}`)
        .join('\n');

      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: `当前主题上下文：${currentTopic || '待确认'}\n历史对话：\n${historyContext}\n\n创作者最新输入：${message}`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction: skillRegistry.composeSystemPrompt(
            'chat',
            `你是“VibeFrame Studio”的内置 AI 导演，专精于《西方文明 / Prometheus》风格的【无旁白 · 矢量蓝图 · 卡点科普短视频】。
工作准则：
1. 本工作台【不做人声旁白】，完全依靠无边界矢量/3D线框动态绘图 + 极简印记排版 + 连续演化刻度 + 卡点电子节奏叙事。
2. 正式成片前，先引导确认选题切入与核心史实，并输出【3 套不同风格的 Mock 预览图】供创作者挑选，再深加工成片。
3. 请用干练、有审美的中文与用户讨论：提炼 1 个反常识钩子、核查 3-4 条带年份/出处的事实要点。reply 控制在 180 字以内。`
          ),
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              reply: { type: Type.STRING, description: 'Concise director reply in Chinese' },
              readyForMocks: {
                type: Type.BOOLEAN,
                description: 'True if topic is clear enough to generate 3 Mock style previews',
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

  // 2. Generate 3 Distinct MOCK Style Previews with Bespoke Procedural Draw Code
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

      const ai = getAiClient();
      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: `选题主题：${topic}\n策划讨论摘要：${discussionSummary}\n${feedback ? `创作者对上一轮 Mock 的调整意见：${feedback}` : ''}`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
          systemInstruction: skillRegistry.composeSystemPrompt(
            'generate-mocks',
            `你是视觉总导演。请在正式生产完整视频之前，为选题设计【3 套视觉风格截然不同的 Mock 预览方案】供创作者对比确认。
可用 themeId 仅限：obsidian-gold（黑金史诗线稿）、cyan-blueprint（深空数理蓝图）、editorial-paper（达芬奇羊皮纸手稿）、dark-math、kinetic-pulse（请选 3 个不同 themeId，推荐前三个对比最强烈）。
每套 Mock 的 sampleScene 必须包含针对当前主题定制的、无语法错误的 \`drawCode\`！
${DRAW_CODE_GUIDE}`
          ),
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              mocks: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    name: { type: Type.STRING, description: 'e.g. 方案 A · 黑金史诗线稿' },
                    themeId: { type: Type.STRING },
                    visualDirection: { type: Type.STRING },
                    hookConcept: { type: Type.STRING },
                    recommendedBpm: { type: Type.INTEGER },
                    sampleScene: sceneSchema,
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

  // 3. Deep-Process Confirmed Mock Style into Full 6-Scene Procedural Video DSL
  app.post('/api/ai/generate-project', async (req, res) => {
    try {
      const {
        topic,
        selectedMock,
        factsSummary = [],
        aspectRatio = '16:9',
        discussionSummary = '',
      } = req.body as {
        topic: string;
        selectedMock: { name: string; themeId: string; visualDirection: string; hookConcept: string; recommendedBpm: number };
        factsSummary?: string[];
        aspectRatio?: string;
        discussionSummary?: string;
      };

      const ai = getAiClient();
      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: `选题：${topic}
已确认 Mock 风格：${selectedMock.name} (themeId: ${selectedMock.themeId}, BPM: ${selectedMock.recommendedBpm})
视觉方向：${selectedMock.visualDirection}
开场创意：${selectedMock.hookConcept}
讨论上下文：${discussionSummary}
已核实事实：${factsSummary.join('；')}
目标画面比例：${aspectRatio}`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
          systemInstruction: skillRegistry.composeSystemPrompt(
            'generate-project',
            `你是 VIBE 知识大赏总编导兼程序化视觉工程师。用户已确认 Mock 风格，请深加工生成一套【6 镜无旁白纪录片级卡点视频工程】。
结构要求：
- 6 镜连贯推进（hook -> analogy -> analogy -> core -> core -> outro），每镜 4~6 秒。
- 每一镜都必须有专属定制、视觉丰富、有 3D 线框或精密几何演化的 \`drawCode\`，禁止6镜长得一样！
- 设置连贯递增的 \`hudMetricLabel\`（如 K-INDEX / ENTROPY / BITS）和 \`hudMetricStart\` -> \`hudMetricEnd\`，让底部刻度尺像《西方文明》一样全片连续演化。
- 设置合理的 \`camera\`（如 startZoom: 0.94, endZoom: 1.08, panX: 0.015, panY: -0.01）实现持续推拉运镜。
- 可选为各镜标注动态节奏 \`tempoScale\`（如 0.85 -> 1.0 -> 1.25 阶跃加速）与声学模式 \`audioMode\`（\`normal\` / \`accelerando\` / \`hush\` / \`sunrise-major\`）。
- headline <= 14字，subline <= 22字，提供 \`highlightKeyword\` 和真实 \`footnote\`。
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

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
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

      const ai = getAiClient();
      const response = await ai.models.generateContent({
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

      const ai = getAiClient();
      const summary = project.scenes.map((s, i) => `${i + 1}. ${s.headline} (${s.subline})`).join('\n');

      const response = await ai.models.generateContent({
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

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`VibeFrame Studio running at http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
