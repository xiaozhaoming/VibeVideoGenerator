import { Type, type GoogleGenAI, type Part } from '@google/genai';
import { generateContentWithRetry } from './geminiResilience.js';
import { CREATIVE_MODEL_TIERS } from './creativeModels.js';
import {
  BESPOKE_DRAW_CODE_GUIDE,
  BESPOKE_SVG_ART_GUIDE,
  VISUAL_BATCH_SCHEMA,
} from './productionAgents.js';
import { sanitizeAndValidateSvg } from '../src/engine/svgLayer.js';
import { validateAndDryRunDrawCode } from '../src/engine/sandbox.js';
import type {
  AspectRatio,
  VisionAuditFinding,
  VisionAuditReport,
  VisualWorldId,
} from '../src/types/vibe.js';

export interface VisionAuditFrameInput {
  sceneIndex: number;
  sceneId: string;
  headline: string;
  visualBrief?: string;
  imageBase64: string;
  mimeType?: string;
}

export interface VisionAuditPatch {
  sceneIndex: number;
  sceneId: string;
  svgCode?: string;
  drawCode?: string;
}

const VISION_CRITIC_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    visionScore: {
      type: Type.INTEGER,
      description: 'Overall visual cinema craft score from 0 to 100 based on the actual rendered screenshots',
    },
    verdict: {
      type: Type.STRING,
      description: '1-2 concise Chinese sentences summarizing what looks strong vs weak in the real screenshots',
    },
    findings: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          sceneIndex: { type: Type.INTEGER },
          score: { type: Type.INTEGER, description: '0 to 100 visual quality score for this frame' },
          issue: {
            type: Type.STRING,
            description: 'Short concrete Chinese visual critique of what is visible in the screenshot',
          },
          needsRewrite: {
            type: Type.BOOLEAN,
            description: 'True if the frame looks crude, empty, colliding with bottom subtitle, semantically mismatched with the headline, or fails the hide-subtitle comprehension test (upper artwork alone does not explain the beat)',
          },
          fixInstruction: {
            type: Type.STRING,
            description: 'Concrete Art Director instruction specifying the exact layered SVG composition, lighting, and kinetic details to redraw',
          },
        },
        required: ['sceneIndex', 'score', 'issue', 'needsRewrite', 'fixInstruction'],
      },
    },
  },
  required: ['visionScore', 'verdict', 'findings'],
};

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

/**
 * Upgrade #1: Real Multimodal Vision-in-the-Loop Screenshot Critique & Auto-Rewrite.
 * Sends ACTUAL rendered JPEG frames to Gemini Free-Tier Vision (`gemini-3.5-flash-lite`),
 * inspects visual craft / semantic alignment / subtitle safe zone, and auto-rewrites weak scenes!
 */
export async function runVisionInTheLoopAudit(params: {
  ai: GoogleGenAI;
  topic: string;
  visualWorld: VisualWorldId;
  aspectRatio: AspectRatio;
  isLight: boolean;
  frames: VisionAuditFrameInput[];
}): Promise<{
  report: VisionAuditReport;
  patchedScenes: VisionAuditPatch[];
}> {
  const { ai, topic, visualWorld, aspectRatio, isLight, frames } = params;
  const isPortrait = aspectRatio === '9:16' || aspectRatio === '3:4';
  const safeFrames = frames.slice(0, 4).filter((f) => f && f.imageBase64 && f.imageBase64.length > 200);

  if (safeFrames.length === 0) {
    return {
      report: {
        visionScore: 80,
        verdict: '未收到有效渲染画面截图，跳过视觉审片。',
        auditedAt: Date.now(),
        inspectedCount: 0,
        rewrittenCount: 0,
        findings: [],
      },
      patchedScenes: [],
    };
  }

  // Build multimodal parts interleaving each frame's metadata + actual JPEG screenshot
  const parts: Part[] = [
    {
      text: `选题：${topic}
摄影棚美学底座：${visualWorld}（${isLight ? '暖白宣纸浅色背景' : '深空 3D / 光学暗夜背景'}，画幅 ${aspectRatio}）
以下是本片真实渲染输出的 ${safeFrames.length} 张关键帧成片截图。请你作为顶级纪录片艺术总监（Kurzgesagt / Vox / Apple Keynote 审美标准），【用肉眼逐帧审片】：
1. 画面精致度：主体造型、渐变光影、层次感是否像精绘插画/概念图？还是像空洞简笔画/单调线条？
2. 图文强匹配：肉眼看到的画面物体，是否一眼就能和该帧底部的台词产生具象共鸣？
3. 排版与安全区：画面的图形或标签是否与底部字幕重叠？明暗对比是否清晰？
4. 严禁题材串戏：如果选题是现实/工业/贸易/商业/历史题材，画面里却出现了无关的星空、银河、相对论双光锥或科幻圆环，必须判低分并标记 \`needsRewrite: true\`，在 \`fixInstruction\` 里指令重绘为紧扣题材的真实具象物！
5. 【遮住底部字幕盲测（Hide-Subtitle Test）】：想象用手遮住画面底部 30% 的字幕区，只看上半区 70% 的主视觉图形——观众能否在 2 秒内看懂这一幕正在发生什么变化、对比、比例或因果机制？如果上半区只是空泛装饰、纯抽象光环，离了字幕根本看不懂在演什么，必须判低分（<75）并标记 \`needsRewrite: true\`，在 \`fixInstruction\` 里指令重绘为“不看字也能秒懂的具象视觉隐喻或对比结构”！

重要：findings 数组中每一项的 sceneIndex 必须严格使用下面标注的整数 sceneIndex（例如 sceneIndex=0, 3, 6），绝不要自行加 1。
请客观打分（0~100），并对所有明显偏糙、空洞、重叠或图文脱节的镜头标记 \`needsRewrite: true\`（最多标记最需要立刻重绘的 3 个镜头），同时给出极其具体的重绘美术指令 \`fixInstruction\`。`,
    },
  ];

  for (const frame of safeFrames) {
    parts.push({
      text: `\n--- [sceneIndex=${frame.sceneIndex}] | 台词:「${frame.headline}」 | 画面意图: ${frame.visualBrief || frame.headline} ---`,
    });
    parts.push({
      inlineData: {
        mimeType: frame.mimeType || 'image/jpeg',
        data: frame.imageBase64,
      },
    });
  }

  // Step A: Multimodal Vision Inspection (Free Tier gemini-3.5-flash-lite!)
  const visionResp = await generateContentWithRetry(ai, {
    model: CREATIVE_MODEL_TIERS.research_grounded.model,
    contents: [{ role: 'user', parts }],
    config: {
      thinkingConfig: { thinkingLevel: CREATIVE_MODEL_TIERS.research_grounded.thinkingLevel },
      systemInstruction:
        '你是严格但建设性的多模态视觉审片艺术总监。你必须基于真实看到的图片内容做判断，绝不编造画面里不存在的东西。每个输入帧都必须在 findings 中返回对应 sceneIndex。只输出合法 JSON。',
      responseMimeType: 'application/json',
      responseSchema: VISION_CRITIC_SCHEMA,
    },
  });

  const parsed = parseJsonSafe<{
    visionScore?: number;
    verdict?: string;
    findings?: Array<{
      sceneIndex: number;
      score: number;
      issue: string;
      needsRewrite: boolean;
      fixInstruction: string;
    }>;
  }>(visionResp.text, {});

  const frameBySceneIdx = new Map(safeFrames.map((f) => [f.sceneIndex, f]));
  const rawFindings: Array<{
    sceneIndex: number;
    score: number;
    issue: string;
    needsRewrite: boolean;
    fixInstruction: string;
  }> = [];
  const seenFindingIdx = new Set<number>();

  for (const f of parsed.findings ?? []) {
    const resolvedIdx = frameBySceneIdx.has(f.sceneIndex)
      ? f.sceneIndex
      : frameBySceneIdx.has(f.sceneIndex - 1)
        ? f.sceneIndex - 1
        : -1;
    if (resolvedIdx >= 0 && !seenFindingIdx.has(resolvedIdx)) {
      seenFindingIdx.add(resolvedIdx);
      rawFindings.push({ ...f, sceneIndex: resolvedIdx });
    }
  }

  const toRewrite = rawFindings
    .filter((f) => f.needsRewrite || f.score < 78)
    .sort((a, b) => a.score - b.score)
    .slice(0, 3);

  const patchedScenes: VisionAuditPatch[] = [];
  const fixedIndexSet = new Set<number>();

  // Step B: Auto-Rewrite Flagged Weak Frames (fail-safe: Vision verdict still returns if rewrite hits transient 503)
  if (toRewrite.length > 0) {
    try {
      const rewriteSpec = toRewrite
        .map((f) => {
          const frame = frameBySceneIdx.get(f.sceneIndex)!;
          return `- index ${f.sceneIndex} | 台词:「${frame.headline}」 | 视觉审片评分:${f.score}/100 | 肉眼发现的问题: ${f.issue} | 必须按此重绘升级: ${f.fixInstruction}`;
        })
        .join('\n');

      const rewriteResp = await generateContentWithRetry(ai, {
        model: CREATIVE_MODEL_TIERS.production_build.model,
        contents: `选题：${topic}
摄影棚美学：${visualWorld}（${isLight ? '暖白宣纸浅色 isLight=true' : '深邃 3D/光学暗色 isLight=false'}，画幅 ${aspectRatio}）
视觉艺术总监刚才查看了真实渲染截图，对以下 ${toRewrite.length} 镜给出返工精修指令。请你大幅拔高美术精细度（用 16~32 层带渐变和 glow 滤镜的开放世界透明底 SVG + 克制灵动的动态叠层 JS），彻底解决截图里暴露的问题：
${rewriteSpec}`,
        config: {
          thinkingConfig: { thinkingLevel: CREATIVE_MODEL_TIERS.production_build.thinkingLevel },
          systemInstruction: `你是顶级概念美术插画师与视觉精修工程师。
${BESPOKE_SVG_ART_GUIDE}
${BESPOKE_DRAW_CODE_GUIDE}
只输出合法 JSON。`,
          responseMimeType: 'application/json',
          responseSchema: VISUAL_BATCH_SCHEMA,
        },
      });

      const parsedRewrite = parseJsonSafe<{
        items?: Array<{ index: number; svgCode?: string; drawCode?: string }>;
      }>(rewriteResp.text, {});

      for (const item of parsedRewrite.items ?? []) {
        const frame =
          frameBySceneIdx.get(item.index) ?? frameBySceneIdx.get(item.index - 1);
        if (!frame) continue;

        const patch: VisionAuditPatch = {
          sceneIndex: frame.sceneIndex,
          sceneId: frame.sceneId,
        };
        let validPatch = false;

        if (typeof item.svgCode === 'string' && item.svgCode.trim()) {
          const svgCheck = sanitizeAndValidateSvg(item.svgCode);
          if (svgCheck.valid) {
            patch.svgCode = svgCheck.sanitizedSvg;
            validPatch = true;
          }
        }
        if (typeof item.drawCode === 'string' && item.drawCode.trim()) {
          const jsCheck = validateAndDryRunDrawCode(item.drawCode, { isLight, isPortrait });
          if (jsCheck.ok) {
            patch.drawCode = item.drawCode.trim();
            validPatch = true;
          }
        }

        if (validPatch) {
          patchedScenes.push(patch);
          fixedIndexSet.add(frame.sceneIndex);
        }
      }
    } catch (rewriteErr) {
      console.warn('[Vision Audit Rewrite Soft Fallback]', rewriteErr);
    }
  }

  const findings: VisionAuditFinding[] = rawFindings.map((f) => ({
    sceneIndex: f.sceneIndex,
    sceneId: frameBySceneIdx.get(f.sceneIndex)?.sceneId || `scene-${f.sceneIndex + 1}`,
    score: Math.max(0, Math.min(100, Math.round(Number(f.score) || 75))),
    issue: (f.issue || '画面结构已核查').trim(),
    fixApplied: fixedIndexSet.has(f.sceneIndex),
  }));

  const rawScore = Number(parsed.visionScore);
  const visionScore = Number.isFinite(rawScore)
    ? Math.max(0, Math.min(100, Math.round(rawScore)))
    : findings.length > 0
      ? Math.round(findings.reduce((a, b) => a + b.score, 0) / findings.length)
      : 84;

  const report: VisionAuditReport = {
    visionScore,
    verdict:
      parsed.verdict?.trim() ||
      (patchedScenes.length > 0
        ? `已完成 ${safeFrames.length} 帧真实成片审片，并自动精修重绘了 ${patchedScenes.length} 个弱项镜头。`
        : `已完成 ${safeFrames.length} 帧真实成片审片，整体光影构图与图文一致性良好。`),
    auditedAt: Date.now(),
    inspectedCount: safeFrames.length,
    rewrittenCount: patchedScenes.length,
    findings,
  };

  return { report, patchedScenes };
}
