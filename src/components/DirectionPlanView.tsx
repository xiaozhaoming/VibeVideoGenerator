import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Loader2,
  RefreshCw,
  Send,
  Sparkles,
} from 'lucide-react';
import { renderDirectionStill } from '../engine/renderer';
import {
  VISUAL_MOTIF_META,
  VISUAL_WORLD_META,
  normalizeVisualWorldAndMotif,
} from '../engine/worlds/worldState';
import { VISUAL_PRIMITIVE_CATALOG } from '../engine/worlds/sceneGraphEngine';
import type {
  AspectRatio,
  CreativeDirection,
  NextActionChip,
  PipelineSignalEvent,
  ResearchBrief,
} from '../types/vibe';

interface DirectionPlanViewProps {
  topic: string;
  aspectRatio: AspectRatio;
  targetDurationSec: number;
  researchBrief: ResearchBrief | null;
  directions: CreativeDirection[];
  selectedDirectionId: string | null;
  nextActions: NextActionChip[];
  signals: PipelineSignalEvent[];
  isPlanning: boolean;
  isBuilding: boolean;
  errorMessage: string | null;
  onBackToIdea: () => void;
  onSelectDirection: (id: string) => void;
  onRefineDirections: (feedback: string) => void;
  onConfirmBuild: () => void;
  onConfirmPilotBuild?: () => void;
}

const PROOF_BEATS: Array<{ label: string; stage: number; timeSec: number }> = [
  { label: '01 开场钩子', stage: 0.14, timeSec: 1.6 },
  { label: '02 核心转折', stage: 0.56, timeSec: 3.4 },
  { label: '03 终局升华', stage: 0.92, timeSec: 5.0 },
];

function DirectionStillsProofing({
  direction,
  onActivateDirection,
}: {
  direction: CreativeDirection;
  onActivateDirection?: () => void;
}) {
  const heroRef = useRef<HTMLCanvasElement | null>(null);
  const stillRefs = useRef<Array<HTMLCanvasElement | null>>([]);
  const [activeBeatIdx, setActiveBeatIdx] = useState(1);

  // Render 3 deterministic beat stills once per direction (Stills Proofing)
  useEffect(() => {
    PROOF_BEATS.forEach((beat, idx) => {
      const c = stillRefs.current[idx];
      if (!c) return;
      const sw = 240;
      const sh = 135;
      c.width = sw;
      c.height = sh;
      const ctx = c.getContext('2d');
      if (!ctx) return;
      renderDirectionStill(ctx, direction, '16:9', sw, sh, {
        stageFraction: beat.stage,
        beatIndex: idx,
        timeSec: beat.timeSec,
        hideCaption: true,
      });
    });
  }, [direction]);

  // Render hero cinema frame (on-demand so software WebGL stays silky)
  useEffect(() => {
    const canvas = heroRef.current;
    if (!canvas) return;
    const width = 640;
    const height = 360;
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const beat = PROOF_BEATS[activeBeatIdx] ?? PROOF_BEATS[1];
    renderDirectionStill(ctx, direction, '16:9', width, height, {
      stageFraction: beat.stage,
      beatIndex: activeBeatIdx,
      timeSec: beat.timeSec,
      hideCaption: false,
    });
  }, [direction, activeBeatIdx]);

  return (
    <div className="space-y-2">
      <canvas
        ref={heroRef}
        data-testid={`direction-hero-${direction.id}`}
        className="w-full aspect-video rounded-xl border border-white/10 bg-black block"
      />
      {/* 3-Beat Stills Proofing Strip */}
      <div className="grid grid-cols-3 gap-2">
        {PROOF_BEATS.map((beat, idx) => {
          const active = idx === activeBeatIdx;
          return (
            <button
              key={beat.label}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onActivateDirection?.();
                setActiveBeatIdx(idx);
              }}
              className={`group rounded-lg overflow-hidden border transition-all text-left ${
                active
                  ? 'border-amber-400/75 ring-1 ring-amber-400/30'
                  : 'border-white/10 hover:border-white/25 opacity-80 hover:opacity-100'
              }`}
            >
              <canvas
                ref={(el) => {
                  stillRefs.current[idx] = el;
                }}
                className="w-full aspect-video block bg-black"
              />
              <div className="px-2 py-1 bg-[#0C0F17] text-[10px] font-mono-tabular text-slate-300 truncate">
                {beat.label}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function DirectionPlanView({
  topic,
  aspectRatio,
  targetDurationSec,
  researchBrief,
  directions,
  selectedDirectionId,
  nextActions,
  signals,
  isPlanning,
  isBuilding,
  errorMessage,
  onBackToIdea,
  onSelectDirection,
  onRefineDirections,
  onConfirmBuild,
  onConfirmPilotBuild,
}: DirectionPlanViewProps) {
  const [showResearch, setShowResearch] = useState(false);
  const [refineText, setRefineText] = useState('');

  const handleRefineSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!refineText.trim() || isPlanning || isBuilding) return;
    const text = refineText.trim();
    setRefineText('');
    onRefineDirections(text);
  };

  const isStreaming = isPlanning || isBuilding;
  const selectedDirection =
    directions.find((d) => d.id === selectedDirectionId) ?? directions[0] ?? null;

  return (
    <main className="flex-1 flex flex-col min-h-0 overflow-hidden">
      <div className="flex-1 overflow-y-auto px-5 py-6 md:py-8">
        <div className="max-w-5xl mx-auto space-y-6">
          {/* Context Header */}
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
                <span className="font-mono-tabular">
                  目标 {targetDurationSec} 秒
                </span>
              </div>
              <h1 className="font-display text-xl md:text-2xl font-bold text-slate-100 truncate">
                {isPlanning ? (topic || researchBrief?.topic) : (researchBrief?.topic || topic)}
              </h1>
            </div>
          </div>

          {/* Live Agent Signal Monitor (Genuine SSE heartbeats during Research / Director / Build) */}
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
                    ? '正在按选定方案制作完整分镜工程'
                    : 'Research Agent 与 Director Agent 正在协同构思方案'}
                </span>
              </div>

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
                onClick={() => (directions.length > 0 ? onConfirmBuild() : onRefineDirections(''))}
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
                    <span className="font-semibold text-slate-200">
                      调研证据与模型边界
                    </span>
                    <span className="text-slate-500">·</span>
                    <span className="text-slate-400 font-mono-tabular">
                      {researchBrief.keyFacts.length} 条关键事实
                      {researchBrief.sources.length > 0
                        ? ` · ${researchBrief.sources.length} 个联网来源`
                        : ''}
                      {researchBrief.scientificModels.length > 0
                        ? ` · ${researchBrief.scientificModels.length} 项适用边界`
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
                  {researchBrief.narrativeBridge && (
                    <div className="md:col-span-2 rounded-lg bg-amber-500/[0.06] border border-amber-400/20 p-3 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="text-[11px] font-semibold text-amber-300 uppercase tracking-wider">
                          人文科普叙事桥（Storyteller 转译）
                        </div>
                        {researchBrief.narrativeBridge.narrativeStructure && (
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-400/15 border border-amber-400/30 text-amber-200 font-medium">
                            {researchBrief.narrativeBridge.narrativeStructure === 'dilemma-question'
                              ? '提问两难型结构'
                              : researchBrief.narrativeBridge.narrativeStructure === 'quantified-calculation'
                                ? '量化计算型结构'
                                : researchBrief.narrativeBridge.narrativeStructure === 'science-to-emotion-flip'
                                  ? '硬核×情感反转结构'
                                  : '反常识叙事结构'}
                          </span>
                        )}
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-slate-200 leading-relaxed">
                        <div>
                          <span className="text-slate-400">共情切口：</span>
                          {researchBrief.narrativeBridge.humanHook}
                        </div>
                        <div>
                          <span className="text-slate-400">通俗核心类比：</span>
                          {researchBrief.narrativeBridge.coreMetaphor}
                        </div>
                        <div className="md:col-span-2">
                          <span className="text-slate-400">情感与故事弧线：</span>
                          {researchBrief.narrativeBridge.emotionalArc}
                        </div>
                        {researchBrief.narrativeBridge.closingQuestion && (
                          <div className="md:col-span-2">
                            <span className="text-amber-300/90">结尾评论区互动提问：</span>
                            {researchBrief.narrativeBridge.closingQuestion}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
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

          {/* 1-2 Distinct Director Concept Proposals */}
          {directions.length > 0 && !isPlanning && (
            <section aria-label="概念导演方案选择" className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-slate-200">
                  选择一套你认同的视觉与叙事方向
                </h2>
                <span className="text-xs text-slate-500">
                  确认后将围绕该主视觉隐喻生成全片连续分镜
                </span>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                {directions.map((dir) => {
                  const isSelected = selectedDirection?.id === dir.id;
                  const { visualWorld, visualMotif } = normalizeVisualWorldAndMotif(
                    dir.visualWorld,
                    dir.visualMotif
                  );
                  const worldMeta = VISUAL_WORLD_META[visualWorld];
                  const motifMeta = VISUAL_MOTIF_META[visualMotif];
                  const primitiveLabels = Array.from(
                    new Set(
                      (dir.sampleBeats && dir.sampleBeats.length > 0
                        ? dir.sampleBeats
                        : [dir.sampleScene]
                      )
                        .flatMap((b) => b?.visualLayers ?? [])
                        .map((l) => VISUAL_PRIMITIVE_CATALOG[l.primitive]?.name)
                        .filter(Boolean)
                    )
                  ).slice(0, 3);
                  const visualSubtitle =
                    primitiveLabels.length > 0 ? primitiveLabels.join(' × ') : motifMeta.name;
                  return (
                    <div
                      key={dir.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => onSelectDirection(dir.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onSelectDirection(dir.id);
                        }
                      }}
                      className={`rounded-2xl p-4 border text-left transition-all cursor-pointer flex flex-col gap-4 ${
                        isSelected
                          ? 'bg-[#141926] border-amber-400/80 shadow-lg shadow-amber-500/10'
                          : 'bg-[#11151F] border-white/10 hover:border-white/25'
                      }`}
                    >
                      {/* 3-Beat Cinema Stills Proofing */}
                      <DirectionStillsProofing
                        direction={dir}
                        onActivateDirection={() => onSelectDirection(dir.id)}
                      />

                      {/* Direction Header */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1.5 min-w-0">
                          <div className="text-[11px] font-mono-tabular text-amber-300/90 tracking-wide truncate">
                            {worldMeta.engineLabel} · {visualSubtitle}
                          </div>
                          <h3 className="font-display text-base font-bold text-slate-100 leading-snug">
                            {dir.name}
                          </h3>
                          <div className="flex items-center gap-2 text-[11px] text-slate-400 font-mono-tabular">
                            <span className="inline-flex items-center gap-1">
                              {dir.palettePreview.map((hex, i) => (
                                <span
                                  key={i}
                                  className="w-2.5 h-2.5 rounded-full border border-white/20"
                                  style={{ backgroundColor: hex }}
                                />
                              ))}
                            </span>
                            <span>{dir.recommendedBpm} BPM</span>
                            <span>·</span>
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

                      {/* Structured Conceptual Anatomy (No Nested Boxes) */}
                      <dl className="space-y-2.5 text-xs border-t border-white/[0.08] pt-3">
                        <div className="space-y-0.5">
                          <dt className="text-[11px] text-slate-500">核心命题</dt>
                          <dd className="text-slate-100 font-medium leading-relaxed">
                            {dir.coreThesis}
                          </dd>
                        </div>
                        <div className="space-y-0.5">
                          <dt className="text-[11px] text-slate-500">全片主视觉隐喻</dt>
                          <dd className="text-slate-300 leading-relaxed">{dir.visualMetaphor}</dd>
                        </div>
                        {dir.crossDisciplinaryLens && (
                          <div className="space-y-0.5">
                            <dt className="text-[11px] text-amber-400/90">跨学科升维视角</dt>
                            <dd className="text-amber-100/90 leading-relaxed">
                              {dir.crossDisciplinaryLens}
                            </dd>
                          </div>
                        )}
                        <div className="space-y-0.5">
                          <dt className="text-[11px] text-slate-500">开场钩子</dt>
                          <dd className="text-slate-300 leading-relaxed">{dir.reversalHook}</dd>
                        </div>
                      </dl>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      </div>

      {/* Sticky Action Bar: Quick Refinement + Single Primary Confirm CTA */}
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
                    onClick={() => onRefineDirections(chip.prompt)}
                    className="text-xs px-2.5 py-1 rounded-md bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 text-slate-300 hover:text-white transition-colors disabled:opacity-40"
                  >
                    {chip.label}
                  </button>
                ))}
              </div>
            )}

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <form onSubmit={handleRefineSubmit} className="flex-1 flex items-center gap-2">
                <input
                  type="text"
                  value={refineText}
                  disabled={isStreaming}
                  onChange={(e) => setRefineText(e.target.value)}
                  placeholder="方向不够理想？输入你的调整想法，让导演重新构思..."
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

              <div className="flex items-center gap-2 shrink-0">
                {onConfirmPilotBuild && (
                  <button
                    type="button"
                    disabled={!selectedDirection || isStreaming}
                    onClick={onConfirmPilotBuild}
                    title="只生成前 3 镜约 10 秒开场样片，快速实机验证动效、配色与音乐卡点，省时省 Token"
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-white/[0.07] hover:bg-white/[0.13] border border-amber-400/30 text-amber-200 text-xs font-semibold transition-all disabled:opacity-45 shrink-0"
                  >
                    <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>先试做 10 秒样片</span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={!selectedDirection || isStreaming}
                  onClick={onConfirmBuild}
                  className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 active:scale-[0.98] text-slate-950 text-sm font-bold transition-all disabled:opacity-45 shadow-lg shadow-amber-500/15 shrink-0"
                >
                  {isBuilding ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      <span>正在制作视频...</span>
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
