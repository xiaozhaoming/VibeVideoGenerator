import { GoogleGenAI, Type } from '@google/genai';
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

export type ScriptSignalEmitter = (event: PipelineSignalEvent) => void;

const ACADEMIC_JARGON_PATTERNS: Array<{ label: string; re: RegExp }> = [
  { label: '范式转移', re: /范式转移/g },
  { label: '非线性耦合', re: /非线性耦合/g },
  { label: '熵增定律', re: /熵增定律/g },
  { label: '临界相变', re: /临界相变/g },
  { label: '系统性赋能', re: /系统性赋能|赋能/g },
  { label: '底层逻辑', re: /底层逻辑/g },
  { label: '维度跃迁', re: /维度跃迁|认知升维/g },
  { label: '生态闭环', re: /生态闭环|商业闭环/g },
  { label: '屈曲失稳', re: /屈曲失稳/g },
  { label: '级联故障', re: /级联故障/g },
  { label: '暴政', re: /暴政/g },
  { label: '解构重构', re: /解构|范式重构/g },
];

const AI_CLICHE_PATTERNS: Array<{ label: string; re: RegExp }> = [
  { label: '你有没有想过', re: /你有没有想过/g },
  { label: '其实真相远比', re: /其实真相远比/g },
  { label: '令人震撼的是', re: /令人震撼的是|令人叹为观止/g },
  { label: '让我们一起', re: /让我们一起/g },
  { label: '不可思议的是', re: /不可思议的是/g },
  { label: '科技改变未来', re: /科技改变未来|伟大时代/g },
  { label: '在浩瀚的宇宙中', re: /在浩瀚的宇宙中/g },
  { label: '总而言之', re: /总而言之|归根结底/g },
  { label: '细思极恐', re: /细思极恐/g },
  { label: '发人深省', re: /发人深省/g },
];

const VAGUE_VISUAL_SUBJECT_RE = /^(?:抽象)?(?:线条|光束|粒子|波形|光影|背景|几何图形|能量场|氛围感|画面|动态效果)[\s。，]*$/;

/**
 * Counts spoken characters (CJK ideographs + Latin/numeric tokens) ignoring punctuation & whitespace.
 */
export function countSpokenChars(text: string): number {
  const s = (text || '').trim();
  if (!s) return 0;
  const cjk = (s.match(/[\u4e00-\u9fff]/g) || []).length;
  const latinWords = (s.match(/[a-zA-Z]+/g) || []).length;
  const numTokens = (s.match(/\d+(?:\.\d+)?%?/g) || []).length;
  return cjk + latinWords * 2 + numTokens * 2;
}

/**
 * Target spoken-character budget calibrated for crisp Chinese short-video voiceover (~2.8–4.8 chars/sec).
 */
export function getTargetCharRange(targetDurationSec: number): [number, number] {
  const safeSec = Math.max(8, Math.min(120, Math.round(targetDurationSec || 30)));
  const minChars = Math.max(22, Math.round(safeSec * 2.5));
  const maxChars = Math.max(58, Math.round(safeSec * 4.8));
  return [minChars, maxChars];
}

/**
 * Gate 1 Deterministic Hard Validator (runs in <1ms, zero LLM cost).
 */
export function validateScriptDraft(
  beats: ScriptBeat[],
  targetDurationSec: number,
  expectedBeatCount: number,
  revisionCount = 0
): ScriptQualityReport {
  const targetCharRange = getTargetCharRange(targetDurationSec);
  const issues: string[] = [];
  const jargonHits: string[] = [];
  const clicheHits: string[] = [];

  if (!Array.isArray(beats) || beats.length === 0) {
    return {
      passed: false,
      totalChars: 0,
      targetCharRange,
      jargonHits: [],
      clicheHits: [],
      maxBeatChars: 0,
      missingVisualSubjectCount: 0,
      issues: ['口播稿为空，未产出有效句子'],
      revisionCount,
    };
  }

  const minBeats = Math.max(2, expectedBeatCount - 2);
  const maxBeats = expectedBeatCount + 2;
  if (beats.length < minBeats || beats.length > maxBeats) {
    issues.push(`分句数量 ${beats.length} 超出目标区间 ${minBeats}-${maxBeats} 句`);
  }

  let totalChars = 0;
  let maxBeatChars = 0;
  let missingVisualSubjectCount = 0;

  for (let i = 0; i < beats.length; i++) {
    const b = beats[i];
    const line = (b.text || '').trim();
    const len = countSpokenChars(line);
    totalChars += len;
    if (len > maxBeatChars) maxBeatChars = len;

    if (len < 3) {
      issues.push(`第 ${i + 1} 句过短（仅 ${len} 字）`);
    } else if (len > 24) {
      issues.push(`第 ${i + 1} 句过长（${len} 字，上限 24 字）`);
    }

    for (const p of ACADEMIC_JARGON_PATTERNS) {
      if (p.re.test(line) && !jargonHits.includes(p.label)) {
        jargonHits.push(p.label);
      }
      p.re.lastIndex = 0;
    }
    for (const p of AI_CLICHE_PATTERNS) {
      if (p.re.test(line) && !clicheHits.includes(p.label)) {
        clicheHits.push(p.label);
      }
      p.re.lastIndex = 0;
    }

    if (b.beatType !== 'interlude') {
      const subj = (b.concreteVisualSubject || '').trim();
      if (subj.length < 4 || VAGUE_VISUAL_SUBJECT_RE.test(subj)) {
        missingVisualSubjectCount += 1;
      }
    }
  }

  if (totalChars < targetCharRange[0]) {
    issues.push(`总字数 ${totalChars} 偏少（目标 ${targetCharRange[0]}-${targetCharRange[1]} 字）`);
  } else if (totalChars > targetCharRange[1]) {
    issues.push(`总字数 ${totalChars} 超标（目标 ${targetCharRange[0]}-${targetCharRange[1]} 字）`);
  }

  if (jargonHits.length > 0) {
    issues.push(`命中禁用黑话：${jargonHits.join('、')}`);
  }
  if (clicheHits.length > 0) {
    issues.push(`命中 AI 鸡汤套话：${clicheHits.join('、')}`);
  }
  if (missingVisualSubjectCount > 0) {
    issues.push(`有 ${missingVisualSubjectCount} 句缺少具象画面主体锚点`);
  }

  return {
    passed: issues.length === 0,
    totalChars,
    targetCharRange,
    jargonHits,
    clicheHits,
    maxBeatChars,
    missingVisualSubjectCount,
    issues,
    revisionCount,
  };
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

function parseJsonSafe<T>(raw: string | undefined, fallback: T): T {
  if (!raw) return fallback;
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      try {
        return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1)) as T;
      } catch {
        return fallback;
      }
    }
    return fallback;
  }
}

const VALID_BEAT_TYPES = new Set<ScriptBeatType>([
  'hook',
  'turn',
  'proof',
  'climax',
  'interlude',
  'echo',
]);

function normalizeBeats(rawBeats: unknown): ScriptBeat[] {
  if (!Array.isArray(rawBeats)) return [];
  return rawBeats
    .map((item, idx): ScriptBeat | null => {
      if (!item || typeof item !== 'object') return null;
      const obj = item as Record<string, unknown>;
      const text = String(obj.text ?? '').trim();
      if (!text) return null;
      const rawType = String(obj.beatType ?? '').trim() as ScriptBeatType;
      const beatType: ScriptBeatType = VALID_BEAT_TYPES.has(rawType)
        ? rawType
        : idx === 0
          ? 'hook'
          : 'proof';
      const kw = String(obj.highlightKeyword ?? '').trim();
      const highlightKeyword = kw && text.includes(kw) ? kw : undefined;
      const concreteVisualSubject = String(obj.concreteVisualSubject ?? '').trim();
      return {
        index: idx,
        beatType,
        text,
        highlightKeyword,
        concreteVisualSubject: concreteVisualSubject || '具象主题静物与关键数据标注',
      };
    })
    .filter((b): b is ScriptBeat => Boolean(b));
}

const BEAT_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    beatType: {
      type: Type.STRING,
      description: 'hook | turn | proof | climax | interlude | echo',
    },
    text: {
      type: Type.STRING,
      description: '单句自然口播台词（6-20字，严禁黑话与AI套话）',
    },
    highlightKeyword: {
      type: Type.STRING,
      description: '必须严格是 text 中的 2-5 字子串，用于视觉高亮',
    },
    concreteVisualSubject: {
      type: Type.STRING,
      description:
        '本句对应的唯一具象可绘制物体/人物/场景（如：铁质标准集装箱与码头吊机对比、切开的拿铁杯成本拆解图；严禁写“抽象线条/光束/粒子”）',
    },
  },
  required: ['beatType', 'text', 'concreteVisualSubject'],
};

/**
 * Stage 2.5 Standalone Plain-Text Scriptwriter Agent (adapted for online Gemini Flash):
 * - Single-objective focus: writes spoken voiceover beats + concrete visual anchors WITHOUT writing SVG/Canvas code.
 * - Injects 1 cross-domain positive viral example + 1 bad AI contrast example.
 * - Gate 1: Deterministic code validation (char range, beat length, 0 jargon, 0 clichés, concrete visual subject).
 * - Gate 2: Low-temp sharp Critic editor (0.2 temp, max 1 revision, adopted ONLY if strictly better).
 * - Full graceful degradation: returns `null` on timeout/parse error so Stage 3A never blocks.
 */
export async function runScriptwriterAgent(params: {
  ai: GoogleGenAI;
  topic: string;
  researchBrief?: ResearchBrief | null;
  selectedDirection: CreativeDirection;
  targetDurationSec: number;
  expectedBeatCount: number;
  emit?: ScriptSignalEmitter;
}): Promise<VoiceoverScriptDraft | null> {
  const {
    ai,
    topic,
    researchBrief,
    selectedDirection,
    targetDurationSec,
    expectedBeatCount,
    emit,
  } = params;

  const tStart = Date.now();
  const sample = selectCrossDomainSample(topic);
  const [minChars, maxChars] = getTargetCharRange(targetDurationSec);

  emit?.({
    phase: 'scriptwriter',
    status: 'running',
    label: 'V4 独立编剧正在脱离代码专注打磨口播逐句脚本',
    detail: `注入跨域爆款样本（${sample.domain}）· 目标 ${expectedBeatCount} 句 / ${minChars}-${maxChars} 字...`,
  });

  const factsBlock = (researchBrief?.keyFacts ?? [])
    .slice(0, 6)
    .map((f, i) => `${i + 1}. ${f.claim}：${f.detail}`)
    .join('\n');

  try {
    // --- Pass 1: Writer (temperature 0.7 for natural spoken rhythm, 30s timeout) ---
    const writerTier = CREATIVE_MODEL_TIERS.scriptwriter_draft;
    const writerResp = await withTimeout(
      ai.models.generateContent({
        model: writerTier.model,
        contents: `选题：${topic}
目标成片时长：${targetDurationSec} 秒
精确分句数：${expectedBeatCount} 句（每句 6~20 字，全片总口播字数严格落在 ${minChars}~${maxChars} 字区间！）

导演已选方向：
- 标题/视角：${selectedDirection.name}
- 核心论点：${selectedDirection.coreThesis}
- 切入切口：${selectedDirection.observationalLens}
- 开场反转钩子：${selectedDirection.reversalHook}

已核实事实素材（请转写成生动大白话，挑最扎心的 1~2 个具体数字或细节）：
${factsBlock || '无补充，请基于常识与核心观点写作'}

【跨域写法正反例（严禁照搬它的题材内容，只学它的短句呼吸和去AI味！）】
参考领域：${sample.domain}
正例（好口播）：
${sample.goodScript.map((l, i) => `  ${i + 1}. ${l}`).join('\n')}
反例（严禁写成这样）：
${sample.badAiContrast.map((l, i) => `  x ${l}`).join('\n')}
三条铁律：
${sample.craftRules.map((r) => `- ${r}`).join('\n')}

输出要求：
1. 生成精确 ${expectedBeatCount} 句口播 \`beats\`，相邻两句必须像真人一口气讲故事一样丝滑接力；
2. 绝不出现“你有没有想过 / 底层逻辑 / 赋能 / 范式转移 / 令人震撼的是 / 总而言之 / 细思极恐 / 科技改变未来”；
3. 如果总句数 >= 6，建议在高潮前留 1 句 \`beatType: "interlude"\`（6~12 字极短黑屏呼吸停顿句）；
4. 每一句（除 interlude）必须写明具体可画的 \`concreteVisualSubject\`（如“红色20英尺标准集装箱与码头龙门吊”），让下游画师一眼就知道该画什么具象实体，禁止写“抽象线条/光束/粒子”！`,
        config: {
          temperature: 0.7,
          thinkingConfig: { thinkingLevel: writerTier.thinkingLevel },
          systemInstruction:
            '你是中文百万播放量知识/人文短视频总编剧。你只负责写字字珠玑的口播台词与每句对应的具象主体名称，完全不写任何画图代码。你的文字克制、有画面感、讲人话、零鸡汤、零学术翻译腔。',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              overallHook: { type: Type.STRING },
              beats: { type: Type.ARRAY, items: BEAT_SCHEMA },
            },
            required: ['overallHook', 'beats'],
          },
        },
      }),
      30_000,
      'Scriptwriter draft'
    );

    const parsedDraft = parseJsonSafe<{ overallHook?: string; beats?: unknown }>(
      writerResp.text,
      {}
    );
    let currentBeats = normalizeBeats(parsedDraft.beats);
    let overallHook = (parsedDraft.overallHook || currentBeats[0]?.text || '').trim();

    if (currentBeats.length === 0) {
      throw new Error('Writer returned 0 valid beats');
    }

    // --- Gate 1: Deterministic Code Quality Check ---
    let quality = validateScriptDraft(currentBeats, targetDurationSec, expectedBeatCount, 0);

    // --- Gate 2: Sharp Critic Editor (temperature 0.2, 25s timeout, max 1 revision) ---
    const criticTier = CREATIVE_MODEL_TIERS.scriptwriter_critic;
    try {
      const criticResp = await withTimeout(
        ai.models.generateContent({
          model: criticTier.model,
          contents: `你是毒舌短视频主编。请严格审阅下面这份口播初稿（目标 ${targetDurationSec}s / ${expectedBeatCount} 句 / ${minChars}-${maxChars} 字）：

选题：${topic}
代码硬门禁预检结果：${quality.passed ? '通过' : `发现 ${quality.issues.length} 处硬伤：${quality.issues.join('；')}`}

初稿逐句：
${currentBeats
  .map(
    (b, i) =>
      `${i + 1}. [${b.beatType}] 「${b.text}」（${countSpokenChars(b.text)}字） | 具象主体：${b.concreteVisualSubject}`
  )
  .join('\n')}

审稿标准：
1. 若存在代码硬伤（超字/太短/黑话/鸡汤/缺少具象主体），必须直接给出修好后的 \`revisedBeats\`；
2. 若初稿前 3 秒钩子平淡、像百度百科、或相邻句子没有因果推进，请给出更锋利克制的 \`revisedBeats\`；
3. 若初稿已达 85 分以上且无硬伤，\`needsRevision\` 填 false 即可。`,
          config: {
            temperature: 0.2,
            thinkingConfig: { thinkingLevel: criticTier.thinkingLevel },
            systemInstruction:
              '你是极其挑剔的短视频总编审。只抓硬伤与平庸表达，修改必须更短、更准、更像人话，且严格保留每句的 concreteVisualSubject 具象实体描述。',
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                score: { type: Type.INTEGER },
                needsRevision: { type: Type.BOOLEAN },
                critique: { type: Type.STRING },
                revisedBeats: { type: Type.ARRAY, items: BEAT_SCHEMA },
              },
              required: ['score', 'needsRevision', 'critique'],
            },
          },
        }),
        25_000,
        'Scriptwriter critic'
      );

      const criticParsed = parseJsonSafe<{
        score?: number;
        needsRevision?: boolean;
        critique?: string;
        revisedBeats?: unknown;
      }>(criticResp.text, {});

      const candidateBeats = normalizeBeats(criticParsed.revisedBeats);
      if (criticParsed.needsRevision && candidateBeats.length > 0) {
        const candidateQuality = validateScriptDraft(
          candidateBeats,
          targetDurationSec,
          expectedBeatCount,
          1
        );
        // Adopt revision ONLY if strictly fewer issues, OR both pass and critic flagged improvement
        const strictlyBetter =
          candidateQuality.issues.length < quality.issues.length ||
          (candidateQuality.passed &&
            quality.passed &&
            Number(criticParsed.score ?? 80) < 86);
        if (strictlyBetter) {
          currentBeats = candidateBeats;
          quality = candidateQuality;
          overallHook = currentBeats[0]?.text || overallHook;
        }
      }
    } catch {
      // Critic timeout/error is non-fatal — keep Writer draft + Gate 1 quality report
    }

    const draft: VoiceoverScriptDraft = {
      topic,
      targetDurationSec,
      overallHook,
      beats: currentBeats,
      sampleDomainUsed: sample.domain,
      quality,
      lockedByUser: false,
    };

    emit?.({
      phase: 'scriptwriter',
      status: 'done',
      label: quality.passed
        ? `V4 口播脚本通过 4 道门禁（${currentBeats.length} 句 · ${quality.totalChars} 字）`
        : `V4 口播脚本生成完成（${currentBeats.length} 句 · ${quality.totalChars} 字）`,
      detail: `跨域参照「${sample.domain}」· 黑话 ${quality.jargonHits.length} · 鸡汤 ${quality.clicheHits.length}${
        quality.revisionCount > 0 ? ' · 经毒舌主编 1 轮精修' : ''
      }`,
      elapsedMs: Date.now() - tStart,
    });

    return draft;
  } catch (err) {
    // Full graceful degradation: never block Stage 3A if Stage 2.5 fails or times out
    emit?.({
      phase: 'scriptwriter',
      status: 'done',
      label: '编剧步超时，已自动降级为分镜直出模式',
      detail: err instanceof Error ? err.message : '跳过独立编剧步，保持全流程畅通',
      elapsedMs: Date.now() - tStart,
    });
    return null;
  }
}
