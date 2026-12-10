import type {
  AspectRatio, AudioStyleId, MockStyleOption, PacingArc, SceneAudioMode,
  SceneRole, StyleThemeId, VibeProject, VibeScene, VisualModuleType
} from '../types/vibe';
import type { AspectRatioPolicy, CreativeSpecV2, SceneVisualIntent, VisualGrammarSelection } from '../types/creativeSystem';
import type { AspectRatioToken } from '../types/common';

const THEMES: StyleThemeId[] = ['obsidian-gold', 'cyan-blueprint', 'editorial-paper', 'dark-math', 'kinetic-pulse'];
const AUDIO: AudioStyleId[] = ['monument-valley', 'prometheus-epic', 'minimal-glass', 'kinetic-synth'];
const RATIOS: AspectRatio[] = ['16:9', '9:16', '3:4', '1:1'];
const VISUALS: VisualModuleType[] = ['procedural', 'kinetic-hook', 'particle-entropy', 'balance-scale', 'formula-pulse', 'split-compare', 'timeline-flow', 'quote-outro'];
const ROLES: SceneRole[] = ['hook', 'analogy', 'core', 'outro'];
const AUDIO_MODES: SceneAudioMode[] = ['normal', 'accelerando', 'hush', 'sunrise-major'];
const PACING: PacingArc[] = ['auto', 'classic-arc', 'steady-deep', 'fast-kinetic'];
const FORBIDDEN = /\b(fetch|XMLHttpRequest|WebSocket|localStorage|sessionStorage|document|window|globalThis|navigator|process|require|eval|Function)\b/;

type Obj = Record<string, unknown>;
export interface SeatCreativePreview {
  kind: 'creative-preview';
  topic: string;
  targetDurationSec: number;
  options: MockStyleOption[];
}
export type SeatImportResult =
  | { kind: 'creative-preview'; preview: SeatCreativePreview }
  | { kind: 'project'; project: VibeProject };

function isObj(value: unknown): value is Obj {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
function text(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value.trim() : fallback;
}
function num(value: unknown, fallback: number): number {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? n : fallback;
}
function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function stringList(value: unknown, maxItems = 32): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const items = value
    .filter((item): item is string => typeof item === 'string')
    .map((item) => item.trim())
    .filter(Boolean);
  return [...new Set(items)].slice(0, maxItems);
}

function parseAspectRatioToken(value: unknown, label: string): AspectRatioToken {
  const ratio = text(value);
  const parts = ratio.split(':');
  const valid = parts.length === 2 && parts.every((part) => {
    const number = Number(part);
    return part.trim().length > 0 && Number.isFinite(number) && number > 0;
  });
  if (!valid) {
    throw new Error(label + ' 画幅必须使用有效的宽:高比例，例如 16:9、4:5 或 2.35:1。');
  }
  return ratio;
}

function normalizeAspectRatioPolicy(value: unknown, label: string): AspectRatioPolicy | undefined {
  if (value === undefined || value === null) return undefined;
  if (!isObj(value)) throw new Error(label + ' aspectRatioPolicy 必须是对象。');
  const mode = text(value.mode);
  if (mode === 'fixed') {
    const ratio = parseAspectRatioToken(value.value, label);
    return { mode: 'fixed', value: ratio, reason: text(value.reason) || undefined };
  }
  if (mode === 'adaptive') {
    const preferred = value.preferred === undefined
      ? undefined
      : parseAspectRatioToken(value.preferred, label);
    const rawAllowed = stringList(value.allowed, 16);
    const allowed = rawAllowed?.map((ratio) => parseAspectRatioToken(ratio, label));
    return {
      mode: 'adaptive',
      preferred,
      allowed,
      allowReframe: typeof value.allowReframe === 'boolean' ? value.allowReframe : undefined
    };
  }
  if (mode === 'variants') {
    const rawValues = stringList(value.values, 16);
    const values = rawValues?.map((ratio) => parseAspectRatioToken(ratio, label));
    const preferred = value.preferred === undefined
      ? undefined
      : parseAspectRatioToken(value.preferred, label);
    if (!values?.length) throw new Error(label + ' variants 必须声明至少一个比例。');
    if (preferred && !values.includes(preferred)) throw new Error(label + ' preferred 必须属于 variants。');
    return {
      mode: 'variants',
      values,
      preferred,
      allowReframe: typeof value.allowReframe === 'boolean' ? value.allowReframe : undefined
    };
  }
  throw new Error(label + ' aspectRatioPolicy.mode 只支持 adaptive / fixed / variants。');
}

function normalizeVisualGrammar(
  value: unknown,
  label: string
): SceneVisualIntent | undefined {
  if (value === undefined || value === null) return undefined;
  if (!isObj(value)) throw new Error(label + ' visual grammar 必须是对象。');
  const id = text(value.id);
  if (!id) throw new Error(label + ' visual grammar 缺少开放式 id。');
  const previewFidelity = text(value.previewFidelity);
  if (previewFidelity && !['native', 'approximate', 'concept-only'].includes(previewFidelity)) {
    throw new Error(label + ' previewFidelity 值无效。');
  }
  return {
    id,
    version: text(value.version) || undefined,
    parameters: isObj(value.parameters) ? value.parameters : undefined,
    requiredCapabilities: stringList(value.requiredCapabilities),
    preferredRendererIds: stringList(value.preferredRendererIds),
    fallbackRendererIds: stringList(value.fallbackRendererIds),
    aspectRatioPolicy: normalizeAspectRatioPolicy(value.aspectRatioPolicy, label),
    previewFidelity: previewFidelity
      ? previewFidelity as VisualGrammarSelection['previewFidelity']
      : undefined,
    scenePurpose: text(value.scenePurpose) || undefined,
    transitionIntent: text(value.transitionIntent) || undefined,
    transitionDurationSec: Number.isFinite(Number(value.transitionDurationSec))
      ? clamp(Number(value.transitionDurationSec), 0, 5)
      : undefined
  };
}


function normalizeCreativeSpec(value: unknown): CreativeSpecV2 | undefined {
  if (value === undefined || value === null) return undefined;
  if (!isObj(value) || value.kind !== 'creative-spec' || Number(value.schemaVersion) !== 2) {
    throw new Error('creativeSpec 必须是 schemaVersion 2 的 creative-spec 对象。');
  }
  const brief = isObj(value.brief) ? value.brief : {};
  const direction = isObj(value.direction) ? value.direction : {};
  const visual = isObj(value.visual) ? value.visual : {};
  const production = isObj(value.production) ? value.production : {};

  const topic = text(brief.topic);
  const editorialThesis = text(direction.editorialThesis);
  const audienceOutcome = text(direction.audienceOutcome);
  if (!topic || !editorialThesis || !audienceOutcome) {
    throw new Error('creativeSpec 缺少 brief.topic、direction.editorialThesis 或 direction.audienceOutcome。');
  }

  const rawSelections = Array.isArray(visual.grammarSelections) ? visual.grammarSelections : [];
  if (rawSelections.length > 32) throw new Error('creativeSpec 最多支持 32 个视觉语言选择。');
  const grammarSelections = rawSelections.map((selection, index) => {
    const normalized = normalizeVisualGrammar(selection, 'creativeSpec grammarSelections[' + index + ']');
    if (!normalized) throw new Error('creativeSpec grammarSelections[' + index + '] 无效。');
    return normalized;
  });

  const preferredAspectRatio = production.preferredAspectRatio === undefined
    ? undefined
    : parseAspectRatioToken(production.preferredAspectRatio, 'creativeSpec production');
  const outputAspectRatios = Array.isArray(production.outputAspectRatios)
    ? stringList(production.outputAspectRatios, 16)?.map((ratio) =>
        parseAspectRatioToken(ratio, 'creativeSpec production'))
    : undefined;

  return {
    kind: 'creative-spec',
    schemaVersion: 2,
    brief: {
      topic,
      targetDurationSec: clamp(num(brief.targetDurationSec, 60), 5, 300),
      audience: text(brief.audience) || undefined,
      intendedOutcome: text(brief.intendedOutcome) || undefined,
    },
    direction: {
      editorialThesis,
      audienceOutcome,
      narrativeApproach: text(direction.narrativeApproach) || undefined,
      conceptualArchitecture: text(direction.conceptualArchitecture) || undefined,
      emotionalArc: text(direction.emotionalArc) || undefined,
      skillIds: stringList(direction.skillIds, 16),
    },
    visual: {
      grammarSelections,
      preferredRendererIds: stringList(visual.preferredRendererIds, 16),
    },
    production: {
      preferredAspectRatio,
      outputAspectRatios,
      allowPostExportReframe: typeof production.allowPostExportReframe === 'boolean'
        ? production.allowPostExportReframe
        : undefined,
    },
  };
}

function normalizeScene(value: unknown, index: number, count: number): VibeScene {
  if (!isObj(value)) throw new Error('第 ' + (index + 1) + ' 镜不是有效对象。');
  const drawCode = text(value.drawCode);
  if (drawCode.length > 20000) throw new Error('第 ' + (index + 1) + ' 镜 drawCode 超过 20,000 字符限制。');
  if (FORBIDDEN.test(drawCode)) throw new Error('第 ' + (index + 1) + ' 镜 drawCode 使用了被禁止的浏览器、网络或系统标识符。');
  const rawRole = text(value.role) as SceneRole;
  const role = ROLES.includes(rawRole) ? rawRole : index === 0 ? 'hook' : index === count - 1 ? 'outro' : 'core';
  const rawVisual = text(value.visualType) as VisualModuleType;
  const visualType = VISUALS.includes(rawVisual) ? rawVisual : 'procedural';
  const cameraValue = isObj(value.camera) ? value.camera : undefined;
  const camera = cameraValue ? {
    startZoom: clamp(num(cameraValue.startZoom, 1), 0.6, 1.8),
    endZoom: clamp(num(cameraValue.endZoom, 1), 0.6, 1.8),
    panX: clamp(num(cameraValue.panX, 0), -0.2, 0.2),
    panY: clamp(num(cameraValue.panY, 0), -0.2, 0.2)
  } : undefined;
  const visualProps = isObj(value.visualProps) ? value.visualProps : {};
  const audioMode = text(value.audioMode) as SceneAudioMode;
  return {
    id: text(value.id) || 'scene-' + (index + 1),
    role,
    durationSec: clamp(num(value.durationSec, 5), 0.5, 120),
    eraLabel: text(value.eraLabel) || undefined,
    headline: text(value.headline, '第 ' + (index + 1) + ' 镜'),
    subline: text(value.subline),
    highlightKeyword: text(value.highlightKeyword) || undefined,
    footnote: text(value.footnote) || undefined,
    hudMetricLabel: text(value.hudMetricLabel) || undefined,
    hudMetricStart: Number.isFinite(Number(value.hudMetricStart)) ? Number(value.hudMetricStart) : undefined,
    hudMetricEnd: Number.isFinite(Number(value.hudMetricEnd)) ? Number(value.hudMetricEnd) : undefined,
    hudMetricDecimals: Number.isFinite(Number(value.hudMetricDecimals)) ? clamp(Number(value.hudMetricDecimals), 0, 4) : undefined,
    camera,
    visualType,
    visualIntent: normalizeVisualGrammar(value.visualIntent, '第 ' + (index + 1) + ' 镜'),
    drawCode: drawCode || undefined,
    accentOverride: text(value.accentOverride) || undefined,
    beatIntensity: clamp(num(value.beatIntensity, 0.75), 0, 1),
    tempoScale: Number.isFinite(Number(value.tempoScale)) ? clamp(Number(value.tempoScale), 0.7, 1.5) : undefined,
    audioMode: AUDIO_MODES.includes(audioMode) ? audioMode : undefined,
    visualProps: visualProps as VibeScene['visualProps']
  };
}

function parseProject(parsed: Obj, fallback: VibeProject, now: number): VibeProject {
  const p = isObj(parsed.project) ? parsed.project : isObj(parsed.data) && isObj(parsed.data.project) ? parsed.data.project : parsed;
  const rawScenes = p.scenes;
  if (!Array.isArray(rawScenes) || rawScenes.length === 0) throw new Error('工程缺少非空 scenes 数组。');
  if (rawScenes.length > 80) throw new Error('单个工程最多支持 80 个镜头。');
  const scenes = rawScenes.map((scene, i) => normalizeScene(scene, i, rawScenes.length));
  const duration = scenes.reduce((sum, scene) => sum + scene.durationSec, 0);
  const ratio = text(p.aspectRatio) as AspectRatio;
  const theme = text(p.themeId) as StyleThemeId;
  const audio = text(p.audioStyleId) as AudioStyleId;
  const pacing = text(p.pacingArc) as PacingArc;
  const facts = Array.isArray(p.factsSummary) ? p.factsSummary : [];
  const beats = Array.isArray(p.customBeatTimesSec)
    ? p.customBeatTimesSec.map(Number).filter((v) => Number.isFinite(v) && v >= 0 && v <= duration).sort((a, b) => a - b)
    : fallback.customBeatTimesSec;
  return {
    ...fallback,
    id: text(p.id) || 'imported-' + now,
    title: text(p.title) || text(p.topic) || '导入的视频工程',
    topic: text(p.topic) || text(p.title) || fallback.topic,
    aspectRatio: RATIOS.includes(ratio) ? ratio : fallback.aspectRatio,
    themeId: THEMES.includes(theme) ? theme : fallback.themeId,
    audioStyleId: AUDIO.includes(audio) ? audio : fallback.audioStyleId,
    bpm: clamp(num(p.bpm, fallback.bpm), 45, 180),
    targetDurationSec: clamp(num(p.targetDurationSec, duration), 30, 300),
    pacingArc: PACING.includes(pacing) ? pacing : 'auto',
    etherealVocal: typeof p.etherealVocal === 'boolean' ? p.etherealVocal : fallback.etherealVocal,
    customBeatTimesSec: beats,
    factsSummary: facts.filter((x): x is string => typeof x === 'string').slice(0, 100),
    creativeSpec: normalizeCreativeSpec(p.creativeSpec),
    scenes,
    updatedAt: now
  };
}

function parsePreview(parsed: Obj): SeatCreativePreview {
  const topic = text(parsed.topic);
  if (!topic) throw new Error('创作方案缺少 topic。');
  const rawOptions = parsed.options;
  if (!Array.isArray(rawOptions) || rawOptions.length < 2 || rawOptions.length > 4) {
    throw new Error('创作方案必须包含 2–4 个可比较的方向。');
  }
  const options: MockStyleOption[] = rawOptions.map((entry, i) => {
    if (!isObj(entry)) throw new Error('第 ' + (i + 1) + ' 个方向不是有效对象。');
    const rawTheme = text(entry.themeId) as StyleThemeId;
    const rawAudio = text(entry.recommendedAudioStyleId) as AudioStyleId;
    const palette = Array.isArray(entry.palettePreview) ? entry.palettePreview.filter((x): x is string => typeof x === 'string').slice(0, 3) : [];
    const fallbackPalette: [string, string, string] = ['#10141D', '#D5B16D', '#8A9BB7'];
    const palettePreview: [string, string, string] = palette.length === 3 ? [palette[0], palette[1], palette[2]] : fallbackPalette;
    return {
      id: text(entry.id) || 'direction-' + (i + 1),
      name: text(entry.name, '创作方向 ' + (i + 1)),
      themeId: THEMES.includes(rawTheme) ? rawTheme : THEMES[i % THEMES.length],
      recommendedAudioStyleId: AUDIO.includes(rawAudio) ? rawAudio : undefined,
      visualDirection: text(entry.visualDirection),
      hookConcept: text(entry.hookConcept),
      recommendedBpm: clamp(num(entry.recommendedBpm, 100), 45, 180),
      sampleScene: normalizeScene(entry.sampleScene, 0, 1),
      palettePreview,
      skillIds: stringList(entry.skillIds, 12),
      visualGrammar: normalizeVisualGrammar(entry.visualGrammar, '第 ' + (i + 1) + ' 个方向'),
      editorialThesis: text(entry.editorialThesis),
      audienceOutcome: text(entry.audienceOutcome),
      narrativeApproach: text(entry.narrativeApproach),
      musicRationale: text(entry.musicRationale)
    };
  });
  return { kind: 'creative-preview', topic, targetDurationSec: clamp(num(parsed.targetDurationSec, 60), 30, 300), options };
}

export function parseSeatImport(raw: string, fallback: VibeProject, now = Date.now()): SeatImportResult {
  if (!raw.trim()) throw new Error('JSON 文件为空。');
  if (raw.length > 5_000_000) throw new Error('JSON 文件超过 5 MB 限制。');
  let parsed: unknown;
  try { parsed = JSON.parse(raw) as unknown; }
  catch { throw new Error('JSON 格式错误。请让 AI 席位只输出 JSON，不要附加 Markdown 代码围栏。'); }
  if (!isObj(parsed)) throw new Error('JSON 顶层必须是对象。');
  if (parsed.kind === 'creative-preview') return { kind: 'creative-preview', preview: parsePreview(parsed) };
  return { kind: 'project', project: parseProject(parsed, fallback, now) };
}
