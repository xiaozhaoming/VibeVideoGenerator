import { Type, type GoogleGenAI } from '@google/genai';
import { generateContentWithRetry } from './geminiResilience.js';
import { CREATIVE_MODEL_TIERS } from './creativeModels.js';
import { selectCrossDomainSample } from './scriptSampleLibrary.js';
import type {
  CreativeDirection,
  PipelineSignalEvent,
  ResearchBrief,
  ScriptBeat,
  ScriptBeatType,
  ScriptQualityReport,
  VoiceoverScriptDraft,
} from '../src/types/vibe.js';

type SignalEmitter = (signal: PipelineSignalEvent) => void;

const SCRIPTWRITER_STAGE_BUDGET_MS = 45_000;

const ACADEMIC_JARGON_TERMS = [
  '暴政',
  '临界相变',
  '屈曲失稳',
  '级联故障',
  '底层逻辑',
  '维度跃迁',
  '范式转移',
  '熵增定律的具象化',
  '正反馈闭环',
  '非线性突变',
  '认知失调模型',
  '二元对立',
  '系统性重构',
];

const AI_CLICHE_TERMS = [
  '总而言之',
  '综上所述',
  '让我们一起',
  '人生就像一场旅行',
  '学会释怀',
  '勇敢向前',
  '不负韶华',
  '值得我们深思',
  '这就是生活的意义',
  '我们要珍惜当下',
  '其实人生就是这样',
];

const VALID_BEAT_TYPES = new Set<ScriptBeatType>([
  'fact-hook',
  'mechanism',
  'life-slice',
  'turn-beat',
  'emotion-flip',
  'interlude',
  'closing-question',
]);

function parseJsonSafe<T>(rawText: string | undefined, fallback: T): T {
  const raw = (rawText || '').trim();
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenced?.[1]) {
      try {
        return JSON.parse(fenced[1].trim()) as T;
      } catch {
        // continue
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

async function withTimeout<T>(promise: Promise<T>, budgetMs: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`SCRIPTWRITER_TIMEOUT:${label}`)), budgetMs);
  });
  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Counts spoken Chinese characters and compact alphanumeric tokens (excluding punctuation/whitespace).
 */
export function countSpokenChars(text: string): number {
  const cleaned = (text || '').replace(/[\s，。！？、；：“”‘’（）()《》【】—\-·…,.!?:;'"]/g, '');
  return Array.from(cleaned).length;
}

export function getTargetCharRange(targetDurationSec: number, pilotMode: boolean): [number, number] {
  if (pilotMode) return [24, 58];
  const minChars = Math.max(60, Math.round(targetDurationSec * 2.8));
  const maxChars = Math.max(minChars + 35, Math.round(targetDurationSec * 4.8));
  return [minChars, maxChars];
}

/**
 * Quality Gate #1: Deterministic Code Hard Gate for Stage 2.5 Scriptwriter.
 * Verifies spoken char budget, beat length, banned jargon/cliché terms, and structural beats.
 */
export function validateScriptDraft(params: {
  beats: ScriptBeat[];
  targetDurationSec: number;
  expectedBeatCount: number;
  archetype: string;
  pilotMode: boolean;
  sampleIdUsed?: string;
}): ScriptQualityReport {
  const { beats, targetDurationSec, expectedBeatCount, archetype, pilotMode, sampleIdUsed } = params;
  const fullText = beats.map((b) => b.text).join('');
  const charCount = countSpokenChars(fullText);
  const targetCharRange = getTargetCharRange(targetDurationSec, pilotMode);

  const jargonHits = ACADEMIC_JARGON_TERMS.filter((term) => fullText.includes(term));
  const clicheHits = AI_CLICHE_TERMS.filter((term) => fullText.includes(term));
  const issues: string[] = [];

  if (beats.length === 0) {
    issues.push('未生成任何有效口播分句');
  } else if (Math.abs(beats.length - expectedBeatCount) > (pilotMode ? 0 : 2)) {
    issues.push(`分句数(${beats.length})与目标镜数(${expectedBeatCount})偏差过大`);
  }

  if (charCount < targetCharRange[0]) {
    issues.push(`总字数偏少(${charCount}字，建议 ${targetCharRange[0]}~${targetCharRange[1]} 字)`);
  } else if (charCount > targetCharRange[1]) {
    issues.push(`总字数超标(${charCount}字，建议 ${targetCharRange[0]}~${targetCharRange[1]} 字)`);
  }

  const longBeats = beats
    .map((b, idx) => ({ idx, len: countSpokenChars(b.text) }))
    .filter((item) => item.len > 24);
  if (longBeats.length > 0) {
    issues.push(
      `第 ${longBeats.map((b) => b.idx + 1).join('、')} 句超过 24 字，念起来容易拗口或压字幕`
    );
  }

  if (jargonHits.length > 0) {
    issues.push(`命中禁用学术黑话：${jargonHits.join('、')}`);
  }
  if (clicheHits.length > 0) {
    issues.push(`命中平庸 AI 套话/鸡汤：${clicheHits.join('、')}`);
  }

  if (!pilotMode && archetype === 'science-to-emotion-flip') {
    const lifeSliceCount = beats.filter((b) => b.beatType === 'life-slice').length;
    if (lifeSliceCount < 2) {
      issues.push(`情感反转结构至少需 2 句具象人生切片(life-slice)，当前仅 ${lifeSliceCount} 句`);
    }
    const lastBeat = beats[beats.length - 1];
    const hasClosingQuestion =
      Boolean(lastBeat) &&
      (lastBeat.beatType === 'closing-question' || /[？?]\s*$/.test(lastBeat.text));
    if (!hasClosingQuestion) {
      issues.push('结尾缺少撬动评论区的轻问句(closing-question)');
    }
  }

  return {
    passed: issues.length === 0,
    charCount,
    targetCharRange,
    jargonHits,
    clicheHits,
    criticRewritten: false,
    sampleIdUsed,
    issues,
  };
}

const SCRIPTWRITER_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    beats: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          text: {
            type: Type.STRING,
            description: 'Single spoken Chinese sentence (6 to 22 chars), natural conversational rhythm, zero jargon.',
          },
          beatType: {
            type: Type.STRING,
            description:
              'One of: fact-hook, mechanism, life-slice, turn-beat, emotion-flip, interlude, closing-question',
          },
          pauseAfterMs: {
            type: Type.INTEGER,
            description: 'Optional breathing pause in milliseconds after this beat (0 to 900)',
          },
          emphasisWord: {
            type: Type.STRING,
            description: 'Optional 2-6 char substring inside text to highlight on screen',
          },
        },
        required: ['text', 'beatType'],
      },
    },
  },
  required: ['beats'],
};

const SCRIPT_CRITIC_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    needsRewrite: { type: Type.BOOLEAN },
    summary: { type: Type.STRING, description: '1-sentence sharp editorial verdict in Chinese' },
    fixNotes: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'Concrete line-by-line revision notes (max 4 items) targeting over-explaining, vague slices, cliché endings, or awkward cadence',
    },
  },
  required: ['needsRewrite', 'summary', 'fixNotes'],
};

function normalizeBeats(rawBeats: unknown, expectedCount: number): ScriptBeat[] {
  if (!Array.isArray(rawBeats)) return [];
  const cleaned: ScriptBeat[] = [];
  for (const item of rawBeats) {
    if (!item || typeof item !== 'object') continue;
    const raw = item as Partial<ScriptBeat>;
    const text = typeof raw.text === 'string' ? raw.text.trim() : '';
    if (!text) continue;
    const beatType: ScriptBeatType = VALID_BEAT_TYPES.has(raw.beatType as ScriptBeatType)
      ? (raw.beatType as ScriptBeatType)
      : cleaned.length === 0
        ? 'fact-hook'
        : 'mechanism';
    const emphasisWord =
      typeof raw.emphasisWord === 'string' &&
      raw.emphasisWord.trim() &&
      text.includes(raw.emphasisWord.trim())
        ? raw.emphasisWord.trim()
        : undefined;
    cleaned.push({
      text,
      beatType,
      pauseAfterMs:
        typeof raw.pauseAfterMs === 'number' && Number.isFinite(raw.pauseAfterMs)
          ? Math.max(0, Math.min(1200, Math.round(raw.pauseAfterMs)))
          : undefined,
      emphasisWord,
    });
  }
  return cleaned.slice(0, Math.max(expectedCount + 2, 3));
}

/**
 * Stage 2.5: Independent Pure-Text Scriptwriter Agent + 4 Quality Gates.
 * Runs BEFORE Stage 3A so spoken copy is crafted with zero visual-JSON distraction,
 * then locked as the authoritative anchor for Stage 3A storyboarding.
 */
export async function runScriptwriterStage(params: {
  ai: GoogleGenAI;
  topic: string;
  researchBrief?: ResearchBrief | null;
  selectedDirection: CreativeDirection;
  targetDurationSec: number;
  sceneCount: number;
  pilotMode: boolean;
  emit: SignalEmitter;
}): Promise<VoiceoverScriptDraft | null> {
  const {
    ai,
    topic,
    researchBrief,
    selectedDirection,
    targetDurationSec,
    sceneCount,
    pilotMode,
    emit,
  } = params;

  const t0 = Date.now();
  const archetype = researchBrief?.narrativeBridge?.narrativeStructure || 'science-to-emotion-flip';
  const sample = selectCrossDomainSample(topic, archetype);
  const [minChars, maxChars] = getTargetCharRange(targetDurationSec, pilotMode);

  emit({
    phase: 'scriptwriter',
    status: 'running',
    label: 'Scriptwriter 正在脱离画面约束，纯文本打磨高共鸣口播稿',
    detail: `注入跨领域样本「${sample.title}」作为语感标尺 · 目标 ${sceneCount} 句（${minChars}~${maxChars} 字）...`,
  });

  const factsBlock = (researchBrief?.keyFacts ?? [])
    .slice(0, 5)
    .map((f) => `- ${f.claim}（${f.detail}）`)
    .join('\n');

  const bridge = researchBrief?.narrativeBridge;
  const writerPrompt = `请你完全忘记 JSON 动画、镜头参数和 SVG 代码，现在你只做一件事：写出一段让人听完沉默两秒、忍不住在评论区讲出自己故事的短视频口播稿。

【选题与方向】
- 选题：${topic}
- 核心观点：${selectedDirection.coreThesis}
- 切入视角：${selectedDirection.observationalLens}
- 开场钩子参考：${selectedDirection.reversalHook}
- 叙事类型：${archetype}
${bridge ? `- 共情切口：${bridge.humanHook}\n- 通俗核心类比：${bridge.coreMetaphor}\n- 情绪弧线：${bridge.emotionalArc}${bridge.closingQuestion ? `\n- 结尾提问灵感：${bridge.closingQuestion}` : ''}` : ''}

【已核实事实（用大白话化进故事，严禁照抄论文腔）】
${factsBlock || '无补充'}

【跨领域语感标尺（仅学节奏、具体感和情绪转折，严禁照搬该样本的题材词汇！）】
样本结构：${sample.title}
技法要点：
${sample.craftRules.map((r, i) => `${i + 1}. ${r}`).join('\n')}

✅ 爆款语感正例：
${sample.goodScript}

❌ 严禁写成的平庸 AI 反例：
${sample.badAiContrast}

【硬性输出规格】
1. 精确输出 **${sceneCount} 句** 口播节拍（\`beats\` 数组长度 = ${sceneCount}），每句 **6~20 字**（绝不超过 24 字），总字数控制在 **${minChars}~${maxChars} 字**（对应约 ${targetDurationSec} 秒成片）。
2. ${pilotMode ? '当前为 10 秒开场样片（3 句）：第 1 句反常识/生活钩子（fact-hook）→ 第 2 句具象机制推进（mechanism）→ 第 3 句首波高潮结论（turn-beat / emotion-flip）。' : '四拍结构：先用无痛事实/具体数字建立理性认同（fact-hook + mechanism）→ 若涉及人生/情绪映射，必须写出 2~3 句带具体动作与时间点的生活切片（life-slice）→ 往前多推一步做视角反转或双向和解（emotion-flip / turn-beat）→ 最后 1 句用极轻的第二人称提问把话筒递给观众（closing-question，必须以问号结尾）。'}
3. 严禁任何学术黑话（暴政、底层逻辑、维度跃迁、范式转移、临界相变等）与 AI 鸡汤套话（总而言之、让我们一起、学会释怀、勇敢向前、不负韶华等）。`;

  const writerSystem =
    '你是顶级人文科普与情感共鸣短视频编剧（擅长把硬核冷知识写进普通人的记忆褶皱里）。你只输出干净、克制、有呼吸感、像朋友面对面轻声说话一样的口播短句。只输出合法 JSON。';

  try {
    const draftResp = await withTimeout(
      generateContentWithRetry(
        ai,
        {
          model: CREATIVE_MODEL_TIERS.scriptwriter.model,
          contents: writerPrompt,
          config: {
            thinkingConfig: { thinkingLevel: CREATIVE_MODEL_TIERS.scriptwriter.thinkingLevel },
            systemInstruction: writerSystem,
            responseMimeType: 'application/json',
            responseSchema: SCRIPTWRITER_SCHEMA,
          },
        },
        { retryDelaysMs: [1500] }
      ),
      SCRIPTWRITER_STAGE_BUDGET_MS,
      'draft'
    );

    const parsedDraft = parseJsonSafe<{ beats?: unknown }>(draftResp.text, {});
    let beats = normalizeBeats(parsedDraft.beats, sceneCount);
    if (beats.length === 0) {
      return null;
    }

    // Quality Gate #1: Code Hard Gate
    let report = validateScriptDraft({
      beats,
      targetDurationSec,
      expectedBeatCount: sceneCount,
      archetype,
      pilotMode,
      sampleIdUsed: sample.id,
    });

    // Quality Gate #2: Sharp Script Critic (毒舌主编, max 1 round)
    let criticFixNotes: string[] = [];
    let criticSummary = '';
    let criticWantsRewrite = false;
    try {
      const criticResp = await withTimeout(
        generateContentWithRetry(
          ai,
          {
            model: CREATIVE_MODEL_TIERS.research_grounded.model,
            contents: `选题：${topic}（${pilotMode ? '10秒3句样片' : `${targetDurationSec}秒${sceneCount}句完整片`}）
以下是编剧刚写完的口播初稿：
${beats.map((b, i) => `${i + 1}. [${b.beatType}] ${b.text}`).join('\n')}

代码门禁预检结果：${report.passed ? '通过' : report.issues.join('；')}

请以毒舌爆款主编的身份，严格检查以下 4 类硬伤（只挑真问题，如果整体已经克制犀利、有画面感且有后劲，直接 needsRewrite=false 放行）：
1. 有没有“讲太满”、像老师说教或下结论？
2. 人生切片/生活场景是不是太空洞抽象（没有具体动作或时间点）？
3. 结尾是不是滑成了“学会释怀/勇敢向前/珍惜当下”这类廉价鸡汤？
4. 朗读起来是不是拗口、重复或单句过长？`,
            config: {
              thinkingConfig: { thinkingLevel: CREATIVE_MODEL_TIERS.research_grounded.thinkingLevel },
              systemInstruction:
                '你是毒舌但精准的千万播放短视频主编。绝不空泛夸奖，也绝不为改而改；只在存在真实说教、空洞、鸡汤或拗口问题时要求重写并给出逐句修改意见。只输出合法 JSON。',
              responseMimeType: 'application/json',
              responseSchema: SCRIPT_CRITIC_SCHEMA,
            },
          },
          { retryDelaysMs: [] }
        ),
        SCRIPTWRITER_STAGE_BUDGET_MS,
        'critic'
      );
      const parsedCritic = parseJsonSafe<{
        needsRewrite?: boolean;
        summary?: string;
        fixNotes?: string[];
      }>(criticResp.text, {});
      criticSummary = (parsedCritic.summary || '').trim();
      criticWantsRewrite = Boolean(parsedCritic.needsRewrite);
      criticFixNotes = Array.isArray(parsedCritic.fixNotes)
        ? parsedCritic.fixNotes.map((n) => String(n || '').trim()).filter(Boolean).slice(0, 4)
        : [];
    } catch {
      // Critic timeout is non-fatal; rely on Code Hard Gate
    }

    // Rewrite at most 1 round if Code Hard Gate failed OR Critic flagged issues
    if (!report.passed || (criticWantsRewrite && criticFixNotes.length > 0)) {
      emit({
        phase: 'scriptwriter',
        status: 'running',
        label: '毒舌主编与硬门禁提出修改意见，编剧正在进行 1 轮精修',
        detail: [...report.issues, ...criticFixNotes].slice(0, 2).join(' · ') || '优化语感与情绪反转力度',
      });

      try {
        const rewriteResp = await withTimeout(
          generateContentWithRetry(
            ai,
            {
              model: CREATIVE_MODEL_TIERS.scriptwriter.model,
              contents: `请根据以下审稿意见，对你的口播初稿做一次精准精修（保持精确 ${sceneCount} 句，总字数 ${minChars}~${maxChars} 字，单句 <= 22 字）：

【原初稿】
${beats.map((b, i) => `${i + 1}. [${b.beatType}] ${b.text}`).join('\n')}

【代码硬门禁问题】
${report.issues.length > 0 ? report.issues.map((x) => `- ${x}`).join('\n') : '- 无'}

【主编逐句修改意见】
${criticFixNotes.length > 0 ? criticFixNotes.map((x) => `- ${x}`).join('\n') : '- 整体再收紧去水，让转折更克制有力'}`,
              config: {
                thinkingConfig: { thinkingLevel: CREATIVE_MODEL_TIERS.scriptwriter.thinkingLevel },
                systemInstruction: writerSystem,
                responseMimeType: 'application/json',
                responseSchema: SCRIPTWRITER_SCHEMA,
              },
            },
            { retryDelaysMs: [] }
          ),
          SCRIPTWRITER_STAGE_BUDGET_MS,
          'rewrite'
        );

        const parsedRewrite = parseJsonSafe<{ beats?: unknown }>(rewriteResp.text, {});
        const rewrittenBeats = normalizeBeats(parsedRewrite.beats, sceneCount);
        if (rewrittenBeats.length > 0) {
          const rewrittenReport = validateScriptDraft({
            beats: rewrittenBeats,
            targetDurationSec,
            expectedBeatCount: sceneCount,
            archetype,
            pilotMode,
            sampleIdUsed: sample.id,
          });
          // Adopt rewrite if it passes or has <= issues than original
          if (rewrittenReport.passed || rewrittenReport.issues.length <= report.issues.length) {
            beats = rewrittenBeats;
            report = {
              ...rewrittenReport,
              criticRewritten: true,
              criticSummary: criticSummary || '已完成 1 轮主编意见精修',
            };
          }
        }
      } catch {
        // Keep initial draft if rewrite times out
      }
    }

    if (!report.criticSummary && criticSummary) {
      report = { ...report, criticSummary };
    }

    const fullScript = beats.map((b) => b.text).join('\n');
    emit({
      phase: 'scriptwriter',
      status: 'done',
      label: report.criticRewritten
        ? `纯文本口播稿精修定稿（${beats.length} 句 · ${report.charCount} 字）`
        : `纯文本口播稿定稿（${beats.length} 句 · ${report.charCount} 字）`,
      detail: report.criticSummary || `已锁定逐句台词，下游分镜将严格按此配画`,
      elapsedMs: Date.now() - t0,
    });

    return {
      fullScript,
      beats,
      archetype,
      qualityReport: report,
    };
  } catch (err) {
    console.warn('[ScriptwriterStage] Fallback to Stage 3A direct authoring:', err);
    emit({
      phase: 'scriptwriter',
      status: 'done',
      label: '编剧步已降级交由分镜步直出',
      detail: '本轮跳过独立编剧步，保障整体生产不中断',
      elapsedMs: Date.now() - t0,
    });
    return null;
  }
}
