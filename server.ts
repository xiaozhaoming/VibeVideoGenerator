import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { Type } from '@google/genai';
import { SkillRegistry, type SkillTarget } from './server/skillRegistry.js';
import { formatGeminiApiError, generateContentWithRetry } from './server/geminiResilience.js';
import { CREATIVE_MODEL_TIERS, createGeminiClient } from './server/creativeModels.js';
import { CreativeJobStore, JobConcurrencyError } from './server/creativeJobs.js';
import {
  BESPOKE_DRAW_CODE_GUIDE,
  BESPOKE_SVG_ART_GUIDE,
  composeCustomMusicScore,
} from './server/productionAgents.js';
import { validateAndDryRunDrawCode } from './src/engine/sandbox.js';
import { sanitizeAndValidateSvg } from './src/engine/svgLayer.js';
import { runVisionInTheLoopAudit, type VisionAuditFrameInput } from './server/visionAuditAgent.js';
import {
  generateProjectVoiceoverClips,
  type VoiceoverSceneInput,
} from './server/voiceoverAgent.js';
import {
  formatSseEvent,
  NEXT_ACTION_SCHEMA,
  normalizeNextActions,
  parseJsonLenient,
  PROCEDURAL_DRAW_GUIDE,
  runProductionBuildPipeline,
  runResearchAndDirectionPipeline,
  SCENE_SCHEMA,
} from './server/creativeAgents.js';
import type {
  AspectRatio,
  BgmAnalysis,
  CreativeDirection,
  NextActionChip,
  ResearchBrief,
  VibeScene,
  VoiceoverScriptDraft,
} from './src/types/vibe.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const skillRegistry = new SkillRegistry(path.resolve(__dirname, 'skills'));
const jobStore = new CreativeJobStore();

function handleApiError(res: express.Response, err: unknown, fallbackMsg: string) {
  console.error('[AI API Error]', err);
  const formatted = formatGeminiApiError(err, fallbackMsg);
  res.status(formatted.status).json({ error: formatted.message, retryable: formatted.retryable });
}

function initSseResponse(req: express.Request, res: express.Response) {
  req.setTimeout(0);
  res.setTimeout(0);
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();
  const timer = setInterval(() => {
    if (!res.writableEnded) {
      res.write(': keepalive\n\n');
    }
  }, 4000);
  res.on('close', () => clearInterval(timer));
  return () => clearInterval(timer);
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '16mb' }));
  skillRegistry.startWatching();

  // 0. Hot-Pluggable Backend Skills Registry API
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

  // 1A. Async Job-Based Stage 1 <-> Stage 2 Pipeline (100% immune to proxy/Cloud Run HTTP stream timeouts)
  app.post('/api/creative/jobs/plan', (req, res) => {
    const {
      topic,
      targetDurationSec = 60,
      aspectRatio = '9:16',
      bgmAnalysis = null,
      refinementFeedback = '',
      previousResearch = null,
    } = req.body as {
      topic: string;
      targetDurationSec?: number;
      aspectRatio?: AspectRatio;
      bgmAnalysis?: BgmAnalysis | null;
      refinementFeedback?: string;
      previousResearch?: ResearchBrief | null;
    };

    if (!topic || !topic.trim()) {
      res.status(400).json({ error: '请先输入你想创作的主题或灵感' });
      return;
    }

    let job;
    try {
      job = jobStore.createJob('plan');
    } catch (err) {
      if (err instanceof JobConcurrencyError) {
        res.status(409).json({ error: err.message, activeJobId: err.activeJobId });
        return;
      }
      throw err;
    }
    res.json({ jobId: job.id });

    void (async () => {
      try {
        const ai = createGeminiClient();
        const result = await runResearchAndDirectionPipeline({
          ai,
          skillRegistry,
          topic: topic.trim(),
          targetDurationSec,
          aspectRatio,
          bgmAnalysis,
          refinementFeedback: refinementFeedback.trim() || undefined,
          previousResearch,
          emit: (signal) => jobStore.pushSignal(job.id, signal),
        });
        jobStore.completeJob(job.id, result);
      } catch (err) {
        console.error('[Plan Job Error]', err);
        const formatted = formatGeminiApiError(err, '调研与构思方案失败，请稍后重试');
        jobStore.failJob(job.id, formatted.message, formatted.retryable);
      }
    })();
  });

  // 1B. Async Job-Based Stage 3 Production Build Pipeline (supports fast 10s 3-scene pilotMode)
  app.post('/api/creative/jobs/build', (req, res) => {
    const {
      topic,
      researchBrief = null,
      selectedDirection,
      aspectRatio = '9:16',
      targetDurationSec = 60,
      bgmAnalysis = null,
      pilotMode = false,
      lockedScriptDraft = null,
    } = req.body as {
      topic: string;
      researchBrief?: ResearchBrief | null;
      selectedDirection: CreativeDirection;
      aspectRatio?: AspectRatio;
      targetDurationSec?: number;
      bgmAnalysis?: BgmAnalysis | null;
      pilotMode?: boolean;
      lockedScriptDraft?: VoiceoverScriptDraft | null;
    };

    if (!topic || !selectedDirection) {
      res.status(400).json({ error: '缺少主题或已确认的导演方案' });
      return;
    }

    let job;
    try {
      job = jobStore.createJob('build');
    } catch (err) {
      if (err instanceof JobConcurrencyError) {
        res.status(409).json({ error: err.message, activeJobId: err.activeJobId });
        return;
      }
      throw err;
    }
    res.json({ jobId: job.id });

    void (async () => {
      try {
        const ai = createGeminiClient();
        const result = await runProductionBuildPipeline({
          ai,
          skillRegistry,
          topic: topic.trim(),
          researchBrief,
          selectedDirection,
          aspectRatio,
          targetDurationSec,
          bgmAnalysis,
          pilotMode: Boolean(pilotMode),
          lockedScriptDraft,
          emit: (signal) => jobStore.pushSignal(job.id, signal),
        });
        jobStore.completeJob(job.id, result);
      } catch (err) {
        console.error('[Build Job Error]', err);
        const formatted = formatGeminiApiError(err, '制作视频工程失败，请稍后重试');
        jobStore.failJob(job.id, formatted.message, formatted.retryable);
      }
    })();
  });

  // 1C. Poll Async Job Status & Live Agent Signals (<10ms response)
  app.get('/api/creative/jobs/:jobId', (req, res) => {
    const job = jobStore.getJob(req.params.jobId);
    if (!job) {
      res.status(404).json({ error: '任务已过期或不存在，请重新发起' });
      return;
    }
    res.json({
      id: job.id,
      kind: job.kind,
      status: job.status,
      elapsedMs: Date.now() - job.createdAt,
      signals: job.signals,
      result: job.status === 'done' ? job.result : undefined,
      error: job.status === 'error' || job.status === 'stale' ? job.error : undefined,
      retryable: job.retryable,
    });
  });

  // 1. Stage 1 (Research) <-> Stage 2 (Director) Live SSE Planning Stream
  app.post('/api/creative/plan-stream', async (req, res) => {
    const {
      topic,
      targetDurationSec = 60,
      aspectRatio = '9:16',
      bgmAnalysis = null,
      refinementFeedback = '',
      previousResearch = null,
    } = req.body as {
      topic: string;
      targetDurationSec?: number;
      aspectRatio?: AspectRatio;
      bgmAnalysis?: BgmAnalysis | null;
      refinementFeedback?: string;
      previousResearch?: ResearchBrief | null;
    };

    if (!topic || !topic.trim()) {
      res.status(400).json({ error: '请先输入你想创作的主题或灵感' });
      return;
    }

    const stopKeepAlive = initSseResponse(req, res);

    try {
      const ai = createGeminiClient();
      const result = await runResearchAndDirectionPipeline({
        ai,
        skillRegistry,
        topic: topic.trim(),
        targetDurationSec,
        aspectRatio,
        bgmAnalysis,
        refinementFeedback: refinementFeedback.trim() || undefined,
        previousResearch,
        emit: (signal) => {
          if (!res.writableEnded) res.write(formatSseEvent('signal', signal));
        },
      });
      if (!res.writableEnded) {
        res.write(formatSseEvent('result', result));
        res.write(formatSseEvent('done', { ok: true }));
        res.end();
      }
    } catch (err) {
      console.error('[Plan Stream Error]', err);
      const formatted = formatGeminiApiError(err, '调研与构思方案失败，请稍后重试');
      if (!res.writableEnded) {
        res.write(
          formatSseEvent('error', {
            error: formatted.message,
            retryable: formatted.retryable,
          })
        );
        res.end();
      }
    } finally {
      stopKeepAlive();
    }
  });

  // 2. Stage 3 (Production) Live SSE Build Stream
  app.post('/api/creative/build-stream', async (req, res) => {
    const {
      topic,
      researchBrief = null,
      selectedDirection,
      aspectRatio = '9:16',
      targetDurationSec = 60,
      bgmAnalysis = null,
      lockedScriptDraft = null,
    } = req.body as {
      topic: string;
      researchBrief?: ResearchBrief | null;
      selectedDirection: CreativeDirection;
      aspectRatio?: AspectRatio;
      targetDurationSec?: number;
      bgmAnalysis?: BgmAnalysis | null;
      lockedScriptDraft?: VoiceoverScriptDraft | null;
    };

    if (!topic || !selectedDirection) {
      res.status(400).json({ error: '缺少主题或已确认的导演方案' });
      return;
    }

    const stopKeepAlive = initSseResponse(req, res);

    try {
      const ai = createGeminiClient();
      const result = await runProductionBuildPipeline({
        ai,
        skillRegistry,
        topic: topic.trim(),
        researchBrief,
        selectedDirection,
        aspectRatio,
        targetDurationSec,
        bgmAnalysis,
        lockedScriptDraft,
        emit: (signal) => {
          if (!res.writableEnded) res.write(formatSseEvent('signal', signal));
        },
      });
      if (!res.writableEnded) {
        res.write(formatSseEvent('result', result));
        res.write(formatSseEvent('done', { ok: true }));
        res.end();
      }
    } catch (err) {
      console.error('[Build Stream Error]', err);
      const formatted = formatGeminiApiError(err, '制作视频工程失败，请稍后重试');
      if (!res.writableEnded) {
        res.write(
          formatSseEvent('error', {
            error: formatted.message,
            retryable: formatted.retryable,
          })
        );
        res.end();
      }
    } finally {
      stopKeepAlive();
    }
  });

  // 3. Studio Global AI Director Chat (with dynamic Next-Action Chips)
  app.post('/api/ai/chat', async (req, res) => {
    try {
      const {
        message,
        history = [],
        currentTopic = '',
        projectSummary = '',
      } = req.body as {
        message: string;
        history?: Array<{ role: 'user' | 'assistant'; content: string }>;
        currentTopic?: string;
        projectSummary?: string;
      };

      if (!message || !message.trim()) {
        res.status(400).json({ error: '请输入你想调整或探讨的内容' });
        return;
      }

      const ai = createGeminiClient();
      const tier = CREATIVE_MODEL_TIERS.fast_chat;
      const historyContext = history
        .slice(-8)
        .map((m) => `${m.role === 'user' ? '创作者' : 'AI导演'}: ${m.content}`)
        .join('\n');

      const response = await generateContentWithRetry(ai, {
        model: tier.model,
        contents: `当前项目主题：${currentTopic || '未命名'}
当前分镜概览：
${projectSummary || '暂无'}
历史对话：
${historyContext}

创作者最新消息：${message}`,
        config: {
          thinkingConfig: { thinkingLevel: tier.thinkingLevel },
          systemInstruction: skillRegistry.composeSystemPrompt(
            'chat',
            `你是 VibeFrame Studio 的视觉导演搭档。请站在创作者效率视角，用克制、精准、有审美的中文直接回应需求（控制在 160 字以内，不堆术语，不重复提问）。
同时基于当前项目状态，猜测创作者下一步最可能想做的 2~3 个可执行动作，填入 \`nextActions\` 数组中（每项 label <= 14 字，点击即可直接执行）。`
          ),
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              reply: { type: Type.STRING },
              nextActions: NEXT_ACTION_SCHEMA,
            },
            required: ['reply', 'nextActions'],
          },
        },
      });

      const parsed = parseJsonLenient<{ reply?: string; nextActions?: NextActionChip[] }>(
        response.text,
        {}
      );
      res.json({
        reply: parsed.reply?.trim() || '收到，你可以点击下方快捷建议继续精修任意分镜。',
        nextActions: normalizeNextActions(parsed.nextActions, [
          {
            id: 'chat-hook',
            label: '打磨开场第 1 镜',
            prompt: '让当前镜头的视觉隐喻更有张力，标题再凝练一些',
            intent: 'edit_scene',
          },
          {
            id: 'chat-pub',
            label: '生成发布标题包',
            prompt: '生成发布标题与封面文案',
            intent: 'export_publish',
          },
        ]),
      });
    } catch (err) {
      handleApiError(res, err, 'AI 导演沟通失败，请稍后重试');
    }
  });

  // 4. Fast Incremental Single-Scene Patch (with dynamic Next-Action Chips)
  app.post('/api/ai/patch-scene', async (req, res) => {
    try {
      const { topic, themeId, scene, feedback, visualMetaphor = '' } = req.body as {
        topic: string;
        themeId: string;
        scene: VibeScene;
        feedback: string;
        visualMetaphor?: string;
      };

      if (!feedback || !scene) {
        res.status(400).json({ error: '缺少选中分镜或修改意见' });
        return;
      }

      const ai = createGeminiClient();
      const tier = CREATIVE_MODEL_TIERS.scene_patch;
      const response = await generateContentWithRetry(ai, {
        model: tier.model,
        contents: `项目主题：${topic}（主题色板：${themeId}）
${visualMetaphor ? `全片统一主视觉隐喻：${visualMetaphor}\n` : ''}当前选中分镜 JSON：
${JSON.stringify(scene)}

创作者修改指令：${feedback}`,
        config: {
          thinkingConfig: { thinkingLevel: tier.thinkingLevel },
          systemInstruction: skillRegistry.composeSystemPrompt(
            'patch-scene',
            `你是精准的单镜精修引擎。请【仅修改这一个分镜】，严格保留其 id，根据创作者意见升级其文案、节奏，并重写精美的开放世界分层 SVG（\`svgCode\`）与和谐的动态叠层代码（\`drawCode\`），确保画面精致度与文案具象强匹配。
回复 \`assistantNote\` 用 1~2 句清晰说明你改了什么，并给出 2~3 个顺理成章的下一步精修建议 \`nextActions\`。
${BESPOKE_SVG_ART_GUIDE}
${BESPOKE_DRAW_CODE_GUIDE}
${PROCEDURAL_DRAW_GUIDE}`
          ),
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              assistantNote: { type: Type.STRING, description: 'Short Chinese summary of changes made' },
              updatedScene: {
                ...SCENE_SCHEMA,
                properties: {
                  ...SCENE_SCHEMA.properties,
                  svgCode: {
                    type: Type.STRING,
                    description:
                      'Rich layered transparent-background SVG artwork (<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 640">...</svg>)',
                  },
                },
              },
              nextActions: NEXT_ACTION_SCHEMA,
            },
            required: ['assistantNote', 'updatedScene', 'nextActions'],
          },
        },
      });

      const parsed = parseJsonLenient<{
        assistantNote?: string;
        updatedScene?: VibeScene;
        nextActions?: NextActionChip[];
      }>(response.text, {});

      if (!parsed.updatedScene) {
        res.status(502).json({ error: 'AI 未返回有效分镜修改结果，请重试' });
        return;
      }

      const candidateCode = parsed.updatedScene.drawCode?.trim() || '';
      const dryRun = candidateCode
        ? validateAndDryRunDrawCode(candidateCode, { isLight: themeId === 'editorial-paper' })
        : { ok: false, error: null, drawCalls: 0 };

      const candidateSvg = parsed.updatedScene.svgCode?.trim() || '';
      const svgCheck = candidateSvg ? sanitizeAndValidateSvg(candidateSvg) : { valid: false, sanitizedSvg: '' };

      res.json({
        assistantNote: parsed.assistantNote?.trim() || '已完成当前分镜的视觉与文案更新。',
        updatedScene: {
          ...scene,
          ...parsed.updatedScene,
          id: scene.id,
          svgCode: svgCheck.valid ? svgCheck.sanitizedSvg : scene.svgCode || '',
          drawCode: dryRun.ok ? candidateCode : scene.drawCode || '',
          backdropImageUrl: scene.backdropImageUrl,
          voiceoverAudioBase64: scene.voiceoverAudioBase64,
          voiceoverDurationSec: scene.voiceoverDurationSec,
          voiceoverText: scene.voiceoverText,
          visualProps: parsed.updatedScene.visualProps ?? scene.visualProps ?? {},
        },
        nextActions: normalizeNextActions(parsed.nextActions, [
          {
            id: 'patch-more',
            label: '再强化图形动感',
            prompt: '让这一镜的动态轨迹层次更丰富、镜头推拉感更明显',
            intent: 'edit_scene',
          },
          {
            id: 'patch-pub',
            label: '生成发布标题包',
            prompt: '生成发布标题与封面文案',
            intent: 'export_publish',
          },
        ]),
      });
    } catch (err) {
      handleApiError(res, err, '局部修改分镜失败');
    }
  });

  // 4B. On-Demand Bespoke AI Multi-Track Music Score Composition (Free Tier)
  app.post('/api/ai/compose-score', async (req, res) => {
    try {
      const { topic, title, audioMood = '', bpm = 100, scenes = [], variationHint = '' } = req.body as {
        topic: string;
        title?: string;
        audioMood?: string;
        bpm?: number;
        scenes: VibeScene[];
        variationHint?: string;
      };

      if (!topic || !Array.isArray(scenes) || scenes.length === 0) {
        res.status(400).json({ error: '缺少脚本分镜信息，无法谱曲' });
        return;
      }

      const ai = createGeminiClient();
      const score = await composeCustomMusicScore({
        ai,
        topic,
        title: title || topic,
        audioMood: audioMood || '跟随分镜情绪起伏原创编曲',
        targetBpm: Number(bpm) || 100,
        scenes,
        variationHint: variationHint.trim() || '换一种截然不同的调式、主奏乐器与旋律动机重新创作',
      });

      if (!score) {
        res.status(502).json({ error: '原创乐谱生成未返回有效内容，请重试' });
        return;
      }

      res.json({ score });
    } catch (err) {
      handleApiError(res, err, '原创配乐生成失败，请稍后重试');
    }
  });

  // 4C. Upgrade #1: Real Multimodal Vision-in-the-Loop Screenshot Critique & Auto-Rewrite (Free Tier)
  app.post('/api/ai/vision-audit', async (req, res) => {
    try {
      const {
        topic,
        visualWorld = 'physical-matter',
        aspectRatio = '9:16',
        isLight = false,
        frames = [],
      } = req.body as {
        topic: string;
        visualWorld?: 'cosmic-3d' | 'physical-matter' | 'editorial-humanist';
        aspectRatio?: AspectRatio;
        isLight?: boolean;
        frames: VisionAuditFrameInput[];
      };

      if (!topic || !Array.isArray(frames) || frames.length === 0) {
        res.status(400).json({ error: '缺少渲染截图帧，无法进行看图审片' });
        return;
      }

      const ai = createGeminiClient();
      const result = await runVisionInTheLoopAudit({
        ai,
        topic,
        visualWorld,
        aspectRatio,
        isLight: Boolean(isLight),
        frames,
      });

      res.json(result);
    } catch (err) {
      handleApiError(res, err, '多模态看图审片失败，请稍后重试');
    }
  });

  // 4D. Upgrade #4: Real AI Documentary Voiceover Synthesis (Free Tier Gemini 3.8 TTS)
  app.post('/api/ai/generate-voiceover', async (req, res) => {
    try {
      const { scenes = [], voiceName = 'Kore', toneStyle = '' } = req.body as {
        scenes: VoiceoverSceneInput[];
        voiceName?: string;
        toneStyle?: string;
      };

      if (!Array.isArray(scenes) || scenes.length === 0) {
        res.status(400).json({ error: '缺少分镜台词，无法生成 AI 旁白' });
        return;
      }

      const result = await generateProjectVoiceoverClips({
        scenes,
        voiceName,
      });

      if (result.clips.length === 0) {
        res.status(502).json({ error: 'AI 旁白配音生成未返回有效音频，请稍后重试' });
        return;
      }

      res.json(result);
    } catch (err) {
      handleApiError(res, err, 'AI 旁白配音生成失败，请稍后重试');
    }
  });

  // 4E. LLM Dynamic Random Topic Inspiration Generator (Step 1)
  app.post('/api/ai/inspire-topics', async (req, res) => {
    try {
      const { excludeLabels = [] } = (req.body ?? {}) as { excludeLabels?: string[] };
      const ai = createGeminiClient();
      const tier = CREATIVE_MODEL_TIERS.fast_chat;
      const avoidLine =
        Array.isArray(excludeLabels) && excludeLabels.length > 0
          ? `\n请避免重复以下刚展示过的选题：${excludeLabels.slice(0, 12).join('、')}`
          : '';

      const response = await generateContentWithRetry(ai, {
        model: tier.model,
        contents: `请随机生成 4 个冷门但极易爆款的视觉科普/人文短片选题（聚焦冷门科普、历史典故、寓言故事、小众心理学与物理/材料学隐喻，严禁泛泛的大众通识），并严格按以下三种千万播放爆款结构分布：
- 1 个【提问两难型】：开头直接抛出让人停下手指的灵魂提问或反常识两难选择（类似电车难题、富兰克林效应）；
- 1 个【量化计算型】：把习以为常的事算成令人震惊的具体数字/概率/时间（类似遇到另一半的概率、和父母相处的有效天数）；
- 2 个【硬核原理 × 情感反转治愈型】：先抛出一个冷门物理/材料学/心理学反常识现象，中段映射到普通人的亲密关系/成年人情绪痛点，结尾温暖反转治愈（类似“亚临界裂纹扩展→别再逼自己冻成冰”“颗粒受压外逃→越想握紧越留不住”）。${avoidLine}
要求：
1. label 控制在 6~11 个汉字，像高赞抖音短视频标题标签；
2. prompt 是一句完整的引导提问（16~40 个汉字），具体有画面感、通俗易懂，不含学术黑话；
3. 严禁重复老套选题（不要照抄雪花、握沙或富兰克林效应）。`,
        config: {
          thinkingConfig: { thinkingLevel: tier.thinkingLevel },
          systemInstruction:
            '你是高赞人文科普视觉短视频选题策划编辑，擅长用日常小切口引出让人拍案叫绝的跨学科洞察。只输出合法 JSON。',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              topics: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    label: { type: Type.STRING },
                    prompt: { type: Type.STRING },
                  },
                  required: ['label', 'prompt'],
                },
              },
            },
            required: ['topics'],
          },
        },
      });

      const parsed = parseJsonLenient<{
        topics?: Array<{ label?: string; prompt?: string }>;
      }>(response.text, {});
      const topics = (parsed.topics ?? [])
        .filter((t) => typeof t?.label === 'string' && typeof t?.prompt === 'string')
        .map((t) => ({
          label: t.label!.trim().slice(0, 16),
          prompt: t.prompt!.trim().slice(0, 80),
        }))
        .filter((t) => t.label && t.prompt)
        .slice(0, 4);

      if (topics.length === 0) {
        res.status(502).json({ error: '未能生成有效灵感，请重试' });
        return;
      }

      res.json({ topics });
    } catch (err) {
      handleApiError(res, err, '随机生成灵感失败，请稍后重试');
    }
  });

  // 5. Generate Platform Publish Package
  app.post('/api/ai/publish-pack', async (req, res) => {
    try {
      const { project } = req.body as {
        project: { title: string; topic: string; scenes: Array<{ headline: string; subline: string }> };
      };

      const ai = createGeminiClient();
      const tier = CREATIVE_MODEL_TIERS.publish_pack;
      const summary = project.scenes.map((s, i) => `${i + 1}. ${s.headline} (${s.subline})`).join('\n');

      const response = await generateContentWithRetry(ai, {
        model: tier.model,
        contents: `视频标题：${project.title}\n主题：${project.topic}\n分镜梗概：\n${summary}`,
        config: {
          thinkingConfig: { thinkingLevel: tier.thinkingLevel },
          systemInstruction: skillRegistry.composeSystemPrompt(
            'publish-pack',
            '为抖音、B站、小红书生成克制高级、高点击率的视频发布物料包（3个差异化标题、封面主副文案、话题标签与置顶引导评论）。不要用夸张低质震惊体。'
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

      const parsed = parseJsonLenient(response.text, {});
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
