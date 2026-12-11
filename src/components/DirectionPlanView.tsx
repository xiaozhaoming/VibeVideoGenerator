import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  FileText,
  Loader2,
  RefreshCw,
  Send,
  Sparkles,
  AlertTriangle,
} from 'lucide-react';
import { renderDirectionStill } from '../engine/renderer';
import { preloadSvgArtwork, subscribeMediaReady } from '../engine/svgLayer';
import type {
  CreativeDirection,
  NextActionChip,
  PipelineSignalEvent,
  ResearchBrief,
  VoiceoverScriptDraft,
} from '../types/vibe';

interface DirectionPlanViewProps {
  topic: string;
  targetDurationSec: number;
  researchBrief: ResearchBrief | null;
  directions: CreativeDirection[];
  selectedDirectionId: string | null;
  nextActions: NextActionChip[];
  signals: PipelineSignalEvent[];
  isPlanning: boolean;
  isBuilding: boolean;
  errorMessage: string | null;
  // V4 Optional Script Review Flow ("默认直通 + 显式开关")
  scriptDraft: VoiceoverScriptDraft | null;
  isGeneratingScript: boolean;
  onGenerateScriptDraft: () => void;
  onUpdateScriptDraft: (draft: VoiceoverScriptDraft) => void;
  onClearScriptDraft: () => void;
  onBackToIdea: () => void;
  onSelectDirection: (id: string) => void;
  onRefineDirections: (feedback: string) => void;
  onConfirmBuild: (lockedScript?: VoiceoverScriptDraft | null) => void;
}

const BEAT_STAGE_LABELS = ['01 开场', '02 转折', '03 终局'];
const BEAT_STAGE_FRACTIONS = [0.16, 0.56, 0.9];

const BEAT_TYPE_LABELS: Record<string, string> = {
  hook: '钩子',
  turn: '转折',
  proof: '实证',
  climax: '高潮',
  interlude: '黑屏呼吸',
  echo: '余韵',
};

function DirectionVisualPreview({
  direction,
  activeBeatIdx,
}: {
  direction: CreativeDirection;
  activeBeatIdx: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [mediaTick, setMediaTick] = useState(0);

  useEffect(() => {
    return subscribeMediaReady(() => setMediaTick((n) => n + 1));
  }, []);

  useEffect(() => {
    const svg =
      direction.sampleBeats?.[activeBeatIdx]?.svgCode ||
      direction.previewSvg ||
      direction.sampleScene.svgCode;
    if (svg) {
      void preloadSvgArtwork(svg).then(() => setMediaTick((n) => n + 1));
    }
  }, [direction, activeBeatIdx]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const w = 640;
    const h = 360;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    renderDirectionStill(ctx, direction, '16:9', w, h, {
      stageFraction: BEAT_STAGE_FRACTIONS[activeBeatIdx] ?? 0.56,
      beatIndex: activeBeatIdx,
      timeSec: 1.4,
    });
  }, [direction, activeBeatIdx, mediaTick]);

  return (
    <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-white/10 bg-[#080A0F]">
      <canvas
        ref={canvasRef}
        data-testid={`direction-preview-canvas-${direction.id}`}
        className="w-full h-full object-cover block"
      />
    </div>
  );
}

export function DirectionPlanView({
  topic,
  targetDurationSec,
  researchBrief,
  directions,
  selectedDirectionId,
  nextActions,
  signals,
  isPlanning,
  isBuilding,
  errorMessage,
  scriptDraft,
  isGeneratingScript,
  onGenerateScriptDraft,
  onUpdateScriptDraft,
  onClearScriptDraft,
  onBackToIdea,
  onSelectDirection,
  onRefineDirections,
  onConfirmBuild,
}: DirectionPlanViewProps) {
  const [showResearch, setShowResearch] = useState(false);
  const [refineText, setRefineText] = useState('');
  const [reviewScriptFirst, setReviewScriptFirst] = useState(false);
  const [activeBeatByDir, setActiveBeatByDir] = useState<Record<string, number>>({});

  const handleRefineSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!refineText.trim() || isPlanning || isBuilding || isGeneratingScript) return;
    const text = refineText.trim();
    setRefineText('');
    onClearScriptDraft();
    onRefineDirections(text);
  };

  const isStreaming = isPlanning || isBuilding || isGeneratingScript;
  const selectedDirection =
    directions.find((d) => d.id === selectedDirectionId) ?? directions[0] ?? null;

  const handlePrimaryCta = () => {
    if (!selectedDirection || isStreaming) return;
    if (reviewScriptFirst && !scriptDraft) {
      onGenerateScriptDraft();
      return;
    }
    if (scriptDraft) {
      onConfirmBuild({ ...scriptDraft, lockedByUser: true });
      return;
    }
    onConfirmBuild(null);
  };

  const handleEditBeat = (
    beatIdx: number,
    patch: { text?: string; concreteVisualSubject?: string }
  ) => {
    if (!scriptDraft) return;
    const nextBeats = scriptDraft.beats.map((b, idx) =>
      idx === beatIdx ? { ...b, ...patch } : b
    );
    onUpdateScriptDraft({
      ...scriptDraft,
      beats: nextBeats,
      lockedByUser: true,
    });
  };

  return (
    <main className="flex-1 flex flex-col min-h-0 overflow-hidden">
      <div className="flex-1 overflow-y-auto px-5 py-6 md:py-8">
        <div className="max-w-5xl mx-auto space-y-6">
          {/* Context Header (no aspect ratio lock here) */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <button
                  type="button"
                  onClick={onBackToIdea}
                  disabled={isStreaming}
                  className="inline-flex items-center gap-1 hover:text-slate-200 transition-colors disabled:opacity-40"
                >
                  <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>修改想法</span>
                </button>
                <span aria-hidden="true">·</span>
                <span className="font-mono-tabular">目标 {targetDurationSec} 秒</span>
              </div>
              <h1 className="font-display text-xl md:text-2xl font-bold text-slate-100 truncate">
                {researchBrief?.topic || topic}
              </h1>
            </div>
          </div>

          {/* Live Agent Signal Monitor */}
          {(isStreaming || signals.length > 0) && (isStreaming || directions.length === 0) && (
            <section
              aria-label="多阶段 Agent 推进信号"
              className="rounded-2xl bg-[#11151F] border border-white/10 p-5 space-y-3"
            >
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
                {isStreaming ? (
                  <Loader2 className="w-4 h-4 text-amber-400 animate-spin" aria-hidden="true" />
                ) : (
                  <Sparkles className="w-4 h-4 text-amber-400" aria-hidden="true" />
                )}
                <span>
                  {isBuilding
                    ? '正在按选定方案执行编剧、谱曲与零遮挡画面制作'
                    : isGeneratingScript
                      ? 'V4 独立编剧正在脱离代码打磨逐句口播稿'
                      : 'Research Agent 与 Director Agent 正在协同构思方案'}
                </span>
              </div>

              {signals.length > 0 && (
                <div className="space-y-2.5 pt-1">
                  {signals.map((sig, idx) => (
                    <div
                      key={`${sig.phase}-${idx}`}
                      className="flex items-start gap-3 text-xs py-1.5 border-t border-white/[0.06] first:border-t-0"
                    >
                      <div className="mt-0.5 shrink-0">
                        {sig.status === 'running' && isStreaming ? (
                          <Loader2 className="w-3.5 h-3.5 text-amber-400 animate-spin" aria-hidden="true" />
                        ) : sig.status === 'done' ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                        ) : (
                          <span className="inline-block w-3.5 h-3.5 rounded-full border border-red-400/70 bg-red-500/20" />
                        )}
                      </div>
                      <div className="flex-1 min-w-0 space-y-0.5">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={
                              sig.status === 'running' && isStreaming
                                ? 'text-slate-100 font-medium'
                                : sig.status === 'done'
                                  ? 'text-slate-300'
                                  : 'text-red-300'
                            }
                          >
                            {sig.label}
                          </span>
                          {typeof sig.elapsedMs === 'number' && sig.elapsedMs > 0 && (
                            <span className="font-mono-tabular text-[11px] text-slate-500 shrink-0">
                              {(sig.elapsedMs / 1000).toFixed(1)}s
                            </span>
                          )}
                        </div>
                        {sig.detail && (
                          <p className="text-[11px] text-slate-400 leading-relaxed">{sig.detail}</p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Error Notice */}
          {errorMessage && (
            <div
              role="alert"
              className="rounded-xl bg-red-950/50 border border-red-500/35 px-4 py-3.5 text-xs text-red-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="space-y-1 leading-relaxed">
                <div>{errorMessage}</div>
                {errorMessage.includes('402') && (
                  <a
                    href="https://ai.studio/projects"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-amber-300 hover:text-amber-200 underline underline-offset-2"
                  >
                    <span>前往 AI Studio 管理项目额度与账单</span>
                    <ExternalLink className="w-3 h-3" aria-hidden="true" />
                  </a>
                )}
              </div>
              <button
                type="button"
                onClick={() => (directions.length > 0 ? handlePrimaryCta() : onRefineDirections(''))}
                className="inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg bg-red-500/20 hover:bg-red-500/30 text-red-100 shrink-0"
              >
                <RefreshCw className="w-3 h-3" aria-hidden="true" />
                <span>重试</span>
              </button>
            </div>
          )}

          {/* Collapsible Verified Research Evidence Brief */}
          {researchBrief && !isPlanning && (
            <section className="rounded-xl bg-[#11151F] border border-white/10 overflow-hidden">
              <button
                type="button"
                onClick={() => setShowResearch((prev) => !prev)}
                aria-expanded={showResearch}
                className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-white/[0.02] transition-colors"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                    <span className="font-semibold text-slate-200">调研证据与模型边界</span>
                    <span className="text-slate-500">·</span>
                    <span className="text-slate-400 font-mono-tabular">
                      {researchBrief.keyFacts.length} 条关键事实
                      {researchBrief.sources.length > 0
                        ? ` · ${researchBrief.sources.length} 个联网来源`
                        : ''}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 truncate">{researchBrief.summary}</p>
                </div>
                <span className="text-slate-400 shrink-0 inline-flex items-center gap-1 text-xs">
                  <span>{showResearch ? '收起' : '查看详情'}</span>
                  {showResearch ? (
                    <ChevronUp className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="w-4 h-4" aria-hidden="true" />
                  )}
                </span>
              </button>

              {showResearch && (
                <div className="px-4 pb-4 pt-2 border-t border-white/[0.08] grid grid-cols-1 md:grid-cols-2 gap-5 text-xs">
                  <div className="space-y-2.5">
                    <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                      已核查事实与可视化锚点
                    </div>
                    <ul className="space-y-2">
                      {researchBrief.keyFacts.map((fact, idx) => (
                        <li key={idx} className="space-y-0.5 text-slate-300 leading-relaxed">
                          <div className="font-medium text-slate-100">
                            {fact.timeframe ? `${fact.timeframe} · ` : ''}
                            {fact.claim}
                          </div>
                          <div className="text-slate-400">{fact.detail}</div>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="space-y-4">
                    {researchBrief.scientificModels.length > 0 && (
                      <div className="space-y-1.5">
                        <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                          模型适用边界
                        </div>
                        {researchBrief.scientificModels.map((m, idx) => (
                          <p key={idx} className="text-slate-300 leading-relaxed">
                            <span className="text-amber-300/90 font-medium">{m.name}：</span>
                            {m.boundary}
                          </p>
                        ))}
                      </div>
                    )}

                    {researchBrief.counterEvidence.length > 0 && (
                      <div className="space-y-1">
                        <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                          反直觉例外 / 反面证据
                        </div>
                        {researchBrief.counterEvidence.map((item, idx) => (
                          <p key={idx} className="text-slate-400 leading-relaxed">
                            {item}
                          </p>
                        ))}
                      </div>
                    )}

                    {researchBrief.sources.length > 0 && (
                      <div className="space-y-1.5">
                        <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                          联网核查来源
                        </div>
                        <div className="flex flex-wrap gap-x-4 gap-y-1.5">
                          {researchBrief.sources.map((src, idx) => (
                            <a
                              key={idx}
                              href={src.url}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-sky-300 hover:text-sky-200 underline-offset-2 hover:underline max-w-[240px]"
                            >
                              <span className="truncate">{src.title}</span>
                              <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                            </a>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </section>
          )}

          {/* 4 Contrasting Visual & Narrative Style Directions with Real Open-World SVG Previews */}
          {directions.length > 0 && !isPlanning && (
            <section aria-label="概念导演方案选择" className="space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <h2 className="text-sm font-semibold text-slate-200">
                    选择一套你认同的视觉画风与叙事方向（共 {directions.length} 套）
                  </h2>
                </div>
                <button
                  type="button"
                  disabled={isStreaming}
                  onClick={() => {
                    onClearScriptDraft();
                    onRefineDirections(
                      '请换 4 套与当前截然不同的美术风格与叙事切入角度（例如胶片纪录片、复古报刊版画、精密工程剖面、东方水彩绘本）'
                    );
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.11] border border-white/10 text-xs text-slate-300 hover:text-white transition-colors disabled:opacity-40"
                >
                  <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>换一批更多风格</span>
                </button>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                {directions.map((dir) => {
                  const isSelected = selectedDirection?.id === dir.id;
                  const previewBeats = (
                    dir.sampleBeats && dir.sampleBeats.length > 0
                      ? dir.sampleBeats
                      : [dir.sampleScene]
                  ).slice(0, 3);
                  const activeBeatIdx = Math.min(
                    activeBeatByDir[dir.id] ?? 0,
                    Math.max(0, previewBeats.length - 1)
                  );

                  return (
                    <div
                      key={dir.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => {
                        if (selectedDirection?.id !== dir.id) {
                          onClearScriptDraft();
                        }
                        onSelectDirection(dir.id);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          if (selectedDirection?.id !== dir.id) {
                            onClearScriptDraft();
                          }
                          onSelectDirection(dir.id);
                        }
                      }}
                      className={`rounded-2xl p-4 border text-left transition-all cursor-pointer flex flex-col gap-3.5 ${
                        isSelected
                          ? 'bg-[#141926] border-amber-400/80 shadow-lg shadow-amber-500/10'
                          : 'bg-[#11151F] border-white/10 hover:border-white/25'
                      }`}
                    >
                      {/* Direction Header */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1 min-w-0">
                          <h3 className="font-display text-base font-bold text-slate-100 leading-snug truncate">
                            {dir.name}
                          </h3>
                          <div className="flex items-center gap-2 text-[11px] text-slate-400">
                            <span className="inline-flex items-center gap-1 shrink-0">
                              {dir.palettePreview.map((hex, i) => (
                                <span
                                  key={i}
                                  className="w-2.5 h-2.5 rounded-full border border-white/20"
                                  style={{ backgroundColor: hex }}
                                />
                              ))}
                            </span>
                            {dir.styleTag && (
                              <>
                                <span className="text-amber-300/90 font-medium shrink-0">
                                  {dir.styleTag}
                                </span>
                                <span className="text-slate-600" aria-hidden="true">
                                  ·
                                </span>
                              </>
                            )}
                            <span className="truncate">{dir.audioMood}</span>
                          </div>
                        </div>
                        <span
                          className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 border transition-colors ${
                            isSelected
                              ? 'bg-amber-500 border-amber-400 text-slate-950'
                              : 'border-white/20 text-transparent'
                          }`}
                        >
                          <Check className="w-3 h-3" aria-hidden="true" />
                        </span>
                      </div>

                      {/* Real Open-World SVG Visual Preview Frame */}
                      <DirectionVisualPreview direction={dir} activeBeatIdx={activeBeatIdx} />

                      {/* Interactive 3-Act Beat Switcher */}
                      <div className="grid grid-cols-3 gap-1.5">
                        {previewBeats.map((beat, bIdx) => {
                          const isBeatActive = activeBeatIdx === bIdx;
                          return (
                            <button
                              key={`${dir.id}-beat-${bIdx}`}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setActiveBeatByDir((prev) => ({ ...prev, [dir.id]: bIdx }));
                                if (selectedDirection?.id !== dir.id) {
                                  onClearScriptDraft();
                                  onSelectDirection(dir.id);
                                }
                              }}
                              className={`rounded-lg border p-2 text-left transition-colors space-y-0.5 ${
                                isBeatActive
                                  ? 'bg-amber-500/12 border-amber-400/45'
                                  : 'bg-[#0B0E16] border-white/[0.07] hover:border-white/20'
                              }`}
                            >
                              <div
                                className={`text-[10px] font-mono-tabular ${
                                  isBeatActive ? 'text-amber-300' : 'text-slate-500'
                                }`}
                              >
                                {BEAT_STAGE_LABELS[bIdx] ?? `0${bIdx + 1}`}
                              </div>
                              <div className="text-[11px] text-slate-200 leading-snug line-clamp-2">
                                {beat.headline}
                              </div>
                            </button>
                          );
                        })}
                      </div>

                      {/* Concise Conceptual Anatomy */}
                      <dl className="space-y-2 text-xs border-t border-white/[0.08] pt-3">
                        <div className="space-y-0.5">
                          <dt className="text-[11px] text-slate-500">核心命题</dt>
                          <dd className="text-slate-100 font-medium leading-relaxed">
                            {dir.coreThesis}
                          </dd>
                        </div>
                        <div className="space-y-0.5">
                          <dt className="text-[11px] text-slate-500">核心视觉画面</dt>
                          <dd className="text-slate-300 leading-relaxed">{dir.visualMetaphor}</dd>
                        </div>
                        {dir.crossDisciplinaryLens && (
                          <div className="space-y-0.5">
                            <dt className="text-[11px] text-amber-400/90">跨学科视角</dt>
                            <dd className="text-amber-100/90 leading-relaxed">
                              {dir.crossDisciplinaryLens}
                            </dd>
                          </div>
                        )}
                      </dl>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* V4 Optional Inline Editable Script Review Panel */}
          {scriptDraft && !isPlanning && (
            <section
              aria-label="V4 逐句口播稿审阅与锁定"
              className="rounded-2xl bg-[#121724] border border-amber-400/45 p-5 space-y-4 shadow-xl shadow-black/30"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <FileText className="w-4 h-4 text-amber-400" aria-hidden="true" />
                  <h3 className="text-sm font-semibold text-slate-100">
                    V4 口播逐句稿审阅（可微调任意台词与具象主体，确认后将逐字锁定进入制片）
                  </h3>
                </div>
                <div className="flex items-center gap-2 text-[11px] font-mono-tabular">
                  {scriptDraft.quality.passed ? (
                    <span className="inline-flex items-center gap-1 text-emerald-300">
                      <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        {scriptDraft.beats.length} 句 · {scriptDraft.quality.totalChars} 字 · 0 黑话 · 0 鸡汤
                      </span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-amber-300">
                      <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        {scriptDraft.beats.length} 句 · {scriptDraft.quality.totalChars} 字（可手动微调）
                      </span>
                    </span>
                  )}
                  <button
                    type="button"
                    disabled={isStreaming}
                    onClick={onGenerateScriptDraft}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white/[0.06] hover:bg-white/[0.12] text-slate-200 transition-colors disabled:opacity-40"
                  >
                    <RefreshCw className="w-3 h-3" aria-hidden="true" />
                    <span>重写口播稿</span>
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                {scriptDraft.beats.map((beat, idx) => (
                  <div
                    key={`script-beat-${idx}`}
                    className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center rounded-xl bg-[#0B0E16] border border-white/[0.08] p-2.5"
                  >
                    <div className="md:col-span-1 flex items-center gap-1.5 text-[11px] font-mono-tabular text-slate-400">
                      <span className="text-amber-300 font-semibold">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span className="md:hidden text-slate-500">
                        {BEAT_TYPE_LABELS[beat.beatType] ?? beat.beatType}
                      </span>
                    </div>
                    <div className="md:col-span-7">
                      <input
                        type="text"
                        value={beat.text}
                        onChange={(e) => handleEditBeat(idx, { text: e.target.value })}
                        aria-label={`第 ${idx + 1} 句口播台词`}
                        className="w-full rounded-lg bg-[#121724] border border-white/10 px-3 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-amber-400/70"
                      />
                    </div>
                    <div className="md:col-span-4">
                      <input
                        type="text"
                        value={beat.concreteVisualSubject}
                        onChange={(e) =>
                          handleEditBeat(idx, { concreteVisualSubject: e.target.value })
                        }
                        placeholder="本镜具象画面主体..."
                        aria-label={`第 ${idx + 1} 镜具象画面主体`}
                        className="w-full rounded-lg bg-[#121724] border border-white/[0.08] px-2.5 py-1.5 text-[11px] text-slate-300 placeholder:text-slate-500 focus:outline-none focus:border-sky-400/60"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>

      {/* Sticky Action Bar: Quick Refinement + V4 "默认直通 + 显式开关" CTA */}
      {directions.length > 0 && !isPlanning && (
        <div className="border-t border-white/10 bg-[#0D1017]/95 backdrop-blur-md px-5 py-3.5 shrink-0">
          <div className="max-w-5xl mx-auto space-y-2.5">
            {nextActions.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] text-slate-500">一键微调方向：</span>
                {nextActions.map((chip) => (
                  <button
                    key={chip.id}
                    type="button"
                    disabled={isStreaming}
                    onClick={() => {
                      onClearScriptDraft();
                      onRefineDirections(chip.prompt);
                    }}
                    className="text-xs px-2.5 py-1 rounded-md bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 text-slate-300 hover:text-white transition-colors disabled:opacity-40"
                  >
                    {chip.label}
                  </button>
                ))}
              </div>
            )}

            <div className="flex flex-col md:flex-row items-stretch md:items-center gap-3">
              <form onSubmit={handleRefineSubmit} className="flex-1 flex items-center gap-2">
                <input
                  type="text"
                  value={refineText}
                  disabled={isStreaming}
                  onChange={(e) => setRefineText(e.target.value)}
                  placeholder="方向不够理想？输入调整想法，让导演重新构思..."
                  className="flex-1 min-w-0 rounded-xl bg-[#141824] border border-white/10 px-3.5 py-2.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-400/70"
                />
                <button
                  type="submit"
                  disabled={!refineText.trim() || isStreaming}
                  className="px-3.5 py-2.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] text-slate-200 text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-40 shrink-0 transition-colors"
                >
                  <Send className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>重调方案</span>
                </button>
              </form>

              <div className="flex flex-wrap items-center justify-end gap-3 shrink-0">
                {!scriptDraft && (
                  <label className="inline-flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={reviewScriptFirst}
                      disabled={isStreaming}
                      onChange={(e) => setReviewScriptFirst(e.target.checked)}
                      className="w-3.5 h-3.5 accent-amber-500"
                    />
                    <span>先审口播稿再生成画面</span>
                  </label>
                )}

                <button
                  type="button"
                  disabled={!selectedDirection || isStreaming}
                  onClick={handlePrimaryCta}
                  className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 active:scale-[0.98] text-slate-950 text-sm font-bold transition-all disabled:opacity-45 shadow-lg shadow-amber-500/15 shrink-0"
                >
                  {isBuilding ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      <span>正在制作视频...</span>
                    </>
                  ) : isGeneratingScript ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      <span>正在撰写口播稿...</span>
                    </>
                  ) : scriptDraft ? (
                    <>
                      <span>锁定口播稿，开始制作视频</span>
                      <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </>
                  ) : reviewScriptFirst ? (
                    <>
                      <FileText className="w-4 h-4" aria-hidden="true" />
                      <span>先生成口播稿审阅</span>
                    </>
                  ) : (
                    <>
                      <span>就用这个方案，开始制作视频</span>
                      <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
