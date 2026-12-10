import { useEffect, useRef, useState } from 'react';
import { Check, Sparkles, RefreshCw, ArrowRight, Loader2, Wand2 } from 'lucide-react';

import { renderMockPreview } from '../engine/renderer';
import { renderCreativeProjectFrame } from '../production/renderPreview';
import { createDefaultRendererRegistry, resolveSceneRenderer } from '../engine/creativeRegistry';
import { getResolutionDimensions } from '../engine/layout';
import { AudioStyleSelector } from './AudioStyleSelector';
import { AUDIO_STYLE_PRESETS } from '../engine/audioStyles';
import type { AspectRatio, AudioStyleId, MockStyleOption, PacingArc } from '../types/vibe';

const PREVIEW_RENDERERS = createDefaultRendererRegistry();

interface MockStyleGalleryProps {
  topic: string;
  mocks: MockStyleOption[];
  selectedMockId: string;
  selectedAudioStyleId: AudioStyleId;
  auditioningStyleId: AudioStyleId | null;
  etherealVocal: boolean;
  targetDurationSec: number;
  pacingArc: PacingArc;
  aspectRatio: AspectRatio;
  activeTaskLabel?: string | null;
  onChangeAspectRatio: (ratio: AspectRatio) => void;
  onSelectMock: (mock: MockStyleOption) => void;
  onSelectAudioStyle: (styleId: AudioStyleId) => void;
  onToggleAudition: (styleId: AudioStyleId) => void;
  onToggleEtherealVocal: () => void;
  onApplyStyleToStudio: (mock: MockStyleOption) => void;
  onConfirmAndBuild: (mock: MockStyleOption) => Promise<void>;
  onRefineMocks: (feedback: string) => Promise<void>;
  isBusy: boolean;
  seatDrivenMode?: boolean;
  projectReadyForStudio?: boolean;
  onContinueToStudio?: () => void;
}

const ASPECT_OPTIONS: Array<{ value: AspectRatio; label: string }> = [
  { value: '9:16', label: '9:16 竖屏' },
  { value: '16:9', label: '16:9 横屏' },
  { value: '3:4', label: '3:4 卡片' },
  { value: '1:1', label: '1:1 方形' },
];

export function MockStyleGallery({
  topic,
  mocks,
  selectedMockId,
  selectedAudioStyleId,
  auditioningStyleId,
  etherealVocal,
  targetDurationSec,
  pacingArc,
  aspectRatio,
  activeTaskLabel,
  onChangeAspectRatio,
  onSelectMock,
  onSelectAudioStyle,
  onToggleAudition,
  onToggleEtherealVocal,
  onApplyStyleToStudio,
  onConfirmAndBuild,
  onRefineMocks,
  isBusy,
  seatDrivenMode = false,
  projectReadyForStudio = false,
  onContinueToStudio,
}: MockStyleGalleryProps) {
  const [refineText, setRefineText] = useState('');
  const selectedMock = mocks.find((m) => m.id === selectedMockId) ?? mocks[0];

  const handleRefine = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!refineText.trim() || isBusy) return;
    const text = refineText.trim();
    setRefineText('');
    await onRefineMocks(text);
  };

  return (
    <section
      aria-label="固定视觉风格与配乐库"
      className="flex-1 flex flex-col min-w-0 min-h-0 bg-[#0B0D12] overflow-y-auto p-4 lg:p-6 gap-5"
    >
      {/* Header row */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-3.5">
        <div className="space-y-1">
          <div className="text-xs font-medium text-amber-400">
            {seatDrivenMode ? '创作方案预览 · 先选内容方向，再试听音乐' : '步骤 2 · 视觉方向与配乐预览'}
          </div>
          <h1 className="font-display text-xl lg:text-2xl font-bold text-slate-100">
            {seatDrivenMode ? `为「${topic || '当前选题'}」比较创作方向` : `为「${topic || '当前选题'}」选择视觉风格与配乐`}
          </h1>
          <p className="text-xs text-slate-400">
            {seatDrivenMode ? '比较不同核心观点、叙事方式和短动态样片；音乐可试听短 Demo。画幅可在此选择，也可成片后调整。' : '比较视觉方向和配乐 Demo（目标 ' + targetDurationSec + 's）。'}
          </p>
          {seatDrivenMode && (
            <p className="text-[11px] text-amber-200/90 leading-5">
              {projectReadyForStudio
                ? '完整工程已经导入。这里主要检查画幅和视觉能力提示，确认后进入第 3 步。'
                : '选中最合适的创作方向并试听音乐，点击下方按钮导出制作确认单；交给 Hermes 生成完整工程后，再从右上角导入。'}
            </p>
          )}
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg bg-[#141822] border border-white/10">
          {ASPECT_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => onChangeAspectRatio(opt.value)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                aspectRatio === opt.value
                  ? 'bg-amber-500 text-slate-950 font-semibold'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Case-specific creative direction cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {mocks.map((mock, idx) => {
          const isSelected = selectedMock?.id === mock.id;
          const visualSelection = mock.visualGrammar ?? mock.sampleScene.visualIntent;
          const requiredVisualCapabilities = [...new Set([
            ...(mock.visualGrammar?.requiredCapabilities ?? []),
            ...(mock.sampleScene.visualIntent?.requiredCapabilities ?? []),
          ])];
          const effectiveVisualSelection = visualSelection
            ? { ...visualSelection, requiredCapabilities: requiredVisualCapabilities }
            : undefined;
          const previewFidelity = mock.visualGrammar?.previewFidelity
            ?? mock.sampleScene.visualIntent?.previewFidelity;
          const previewResolution = effectiveVisualSelection
            ? resolveSceneRenderer(effectiveVisualSelection, aspectRatio, PREVIEW_RENDERERS)
            : PREVIEW_RENDERERS.resolve({ requiredCapabilities: ['canvas-2d'], aspectRatio });
          const isV3Direction = Boolean(mock.creativeProposal);
          const previewUnavailable = isV3Direction
            ? !mock.creativePreviewProject?.productionPlan.renderPlan
            : effectiveVisualSelection
              ? previewResolution.status === 'unmatched' || previewFidelity === 'concept-only'
              : previewResolution.status === 'unmatched';
          // Separate the real cause so the card does not blame the renderer when
          // the blocking issue is actually an aspect-ratio scope mismatch.
          const previewBlockReason = (() => {
            if (isV3Direction) {
              const gaps = mock.creativePreviewProject?.productionPlan.unresolvedCapabilities
                .map(item => item.capability).filter(Boolean) ?? [];
              return {
                title: mock.creativePreviewError ? '方向样片暂未生成' : '当前执行环境无法渲染此方向',
                detail: mock.creativePreviewError
                  ?? (gaps.length ? '缺少执行能力：' + gaps.join('、') : '该方向尚未返回可执行的 RendererPlan。'),
                showRawReason: false,
              };
            }
            const policyMismatch =
              previewResolution.status === 'unmatched' &&
              /constraint:/.test(previewResolution.reason);
            if (policyMismatch) {
              return {
                title: '当前画幅不满足该视觉语言的构图约束',
                detail: requiredVisualCapabilities.length
                  ? `该方案还额外需要当前环境没有的能力：${requiredVisualCapabilities.join('、')}；改变画幅也无法渲染。`
                  : '该方案声明了局部画幅约束；请切换画幅，或换一个不限定画幅的方向。',
                showRawReason: true,
              };
            }
            if (previewFidelity === 'concept-only') {
              return {
                title: '该方案为概念预览，尚无对应渲染后端',
                detail: requiredVisualCapabilities.length
                  ? `需要能力：${requiredVisualCapabilities.join('、')}`
                  : '该方案标记为概念预览，尚不能进行真实画面渲染。',
                showRawReason: previewResolution.status === 'unmatched',
              };
            }
            return {
              title: '当前环境没有匹配的渲染后端',
              detail: requiredVisualCapabilities.length
                ? `需要能力：${requiredVisualCapabilities.join('、')}`
                : '该方案标记为概念预览，尚不能进行真实画面渲染。',
              showRawReason: true,
            };
          })();
          return (
            <div
              key={mock.id}
              data-testid={`mock-card-${idx}`}
              className={`flex flex-col rounded-xl border transition-all bg-[#121620] overflow-hidden ${
                isSelected
                  ? 'border-amber-400 ring-1 ring-amber-400/50'
                  : 'border-white/10 hover:border-white/25'
              }`}
            >
              <button
                type="button"
                onClick={() => onSelectMock(mock)}
                className="text-left focus-visible:outline-2 focus-visible:outline-amber-400"
              >
                <div className="relative p-2 bg-[#090B10] flex items-center justify-center border-b border-white/8 min-h-[220px]">
                  {previewUnavailable ? (
                    <div className="w-full min-h-[220px] flex flex-col items-center justify-center gap-2 px-5 text-center">
                      <span className="text-xs font-semibold text-amber-300">{previewBlockReason.title}</span>
                      {previewBlockReason.detail && (
                        <span className="text-[11px] text-slate-400">{previewBlockReason.detail}</span>
                      )}
                      {!isV3Direction && previewResolution.status === 'unmatched' && previewBlockReason.showRawReason && (
                        <span className="text-[10px] text-slate-500">{previewResolution.reason}</span>
                      )}
                      <span className="text-[10px] text-slate-500">不会用 Canvas 草图冒充该视觉方案的真实样片</span>
                    </div>
                  ) : (
                    <>
                      <MockCanvasThumb mock={mock} aspectRatio={aspectRatio} />
                      {visualSelection && (
                        <span className="absolute top-3 right-3 rounded bg-black/75 border border-white/15 px-2 py-1 text-[10px] text-amber-200">
                          Canvas 代表性样片 · 非完整风格渲染
                        </span>
                      )}
                    </>
                  )}
                </div>
                <div className="p-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-display text-sm font-bold text-slate-100 truncate">
                      {mock.name}
                    </h2>
                    {isSelected && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-400 shrink-0">
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        当前选中
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2 text-xs text-slate-400 font-mono-tabular truncate">
                    <span>{mock.recommendedBpm} BPM</span>
                    <span aria-hidden="true">·</span>
                    <span className="truncate">
                      {mock.sampleScene.eraLabel || '3D/VECTOR'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 shrink-0">
                      {mock.palettePreview.map((hex, cIdx) => (
                        <span
                          key={cIdx}
                          className="w-3 h-3 rounded-sm border border-white/20 inline-block"
                          style={{ backgroundColor: hex }}
                          title={hex}
                        />
                      ))}
                    </span>
                  </div>

                  {mock.editorialThesis && <p className="text-xs text-slate-200 leading-relaxed line-clamp-2">核心观点：{mock.editorialThesis}</p>}
                  {mock.audienceOutcome && <p className="text-xs text-slate-400 leading-relaxed line-clamp-2">观众收获：{mock.audienceOutcome}</p>}
                  {mock.narrativeApproach && <p className="text-xs text-slate-400 leading-relaxed line-clamp-2">叙事方式：{mock.narrativeApproach}</p>}
                  {seatDrivenMode && mock.recommendedAudioStyleId && <p className="text-xs text-slate-400 leading-relaxed line-clamp-2">音乐建议：{AUDIO_STYLE_PRESETS[mock.recommendedAudioStyleId].name}{mock.musicRationale ? ` · ${mock.musicRationale}` : ''}</p>}
                  <p className="text-xs text-slate-300 leading-relaxed line-clamp-2">{mock.visualDirection}</p>
                </div>
              </button>
            </div>
          );
        })}
      </div>

      {/* Pre-generation Audio & Foley Style Selector with 8s Audition */}
      <AudioStyleSelector
        selectedAudioStyleId={selectedAudioStyleId}
        auditioningStyleId={auditioningStyleId}
        etherealVocal={etherealVocal}
        onSelect={onSelectAudioStyle}
        onToggleAudition={onToggleAudition}
        onToggleEtherealVocal={onToggleEtherealVocal}
        variant="gallery"
        seatDrivenMode={seatDrivenMode}
      />

      {/* Bottom Action Bar */}
      <div className="mt-auto pt-4 border-t border-white/10 flex flex-col xl:flex-row items-stretch xl:items-center justify-between gap-3">
        {!seatDrivenMode && (
        <form onSubmit={handleRefine} className="flex-1 flex flex-wrap sm:flex-nowrap gap-2 max-w-2xl">
          <input
            type="text"
            value={refineText}
            onChange={(e) => setRefineText(e.target.value)}
            placeholder="可选：补充观点、叙事、视觉或声音方面的修改意见..."
            aria-label="对创作方向提出调整意见"
            className="flex-1 min-w-[200px] rounded-lg bg-[#141822] border border-white/10 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
          />
          <button
            type="submit"
            disabled={isBusy || !refineText.trim()}
            className="px-3.5 py-2 rounded-lg bg-white/[0.08] hover:bg-white/[0.15] text-xs font-medium text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-45"
          >
            {isBusy ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>{isBusy ? '更新中...' : '按意见更新文案'}</span>
          </button>
          <button
            type="button"
            disabled={isBusy || !topic.trim()}
            onClick={() => void onRefineMocks('')}
            className="px-3 py-2 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs font-medium text-slate-300 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-45"
          >
            <Wand2 className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
            <span>按意见重新探索方向</span>
          </button>
        </form>

        )}

        {selectedMock && (
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {!seatDrivenMode && (
            <button
              type="button"
              onClick={() => onApplyStyleToStudio(selectedMock)}
              className="px-4 py-2.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.15] border border-white/15 text-slate-100 text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
            >
              <span>采用该方向返回工程精修</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            )}
            {seatDrivenMode && projectReadyForStudio ? (
              <button
                type="button"
                onClick={onContinueToStudio}
                className="px-5 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-sm font-bold inline-flex items-center justify-center gap-2 whitespace-nowrap"
              >
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
                <span>进入第 3 步：工程编辑与成片</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void onConfirmAndBuild(selectedMock)}
                className="px-5 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-sm font-bold inline-flex items-center justify-center gap-2 whitespace-nowrap transition-colors disabled:opacity-50"
              >
                {isBusy ? (
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Sparkles className="w-4 h-4" aria-hidden="true" />
                )}
                <span>
                  {isBusy ? activeTaskLabel || '正在处理中...' : seatDrivenMode ? '确认方向并导出制作单' : selectedMock?.creativeProposal ? '确认方向并生成完整分镜工程' : `生成约 ${targetDurationSec}s 成片`}
                </span>
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

function MockCanvasThumb({
  mock,
  aspectRatio,
}: {
  mock: MockStyleOption;
  aspectRatio: AspectRatio;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dims = getResolutionDimensions(aspectRatio, '720p');
    const scale = 0.65;
    canvas.width = Math.round(dims.width * scale);
    canvas.height = Math.round(dims.height * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Render a lightweight looping motion sample for each creative direction.
    // 20fps keeps multiple previews responsive without asking an AI model for a clip.
    const frameIntervalMs = 50;
    let animationFrameId = 0;
    let lastPaintAt = 0;
    const startedAt = performance.now();

    const paint = (now: number) => {
      if (now - lastPaintAt >= frameIntervalMs) {
        const localTimeSec = ((now - startedAt) / 1000) % 6;
        if (mock.creativePreviewProject) {
          const duration = Math.max(1, mock.creativePreviewProject.timeline.durationSec);
          renderCreativeProjectFrame(ctx, mock.creativePreviewProject, localTimeSec % duration, canvas.width, canvas.height);
        } else {
          renderMockPreview(ctx, mock, aspectRatio, canvas.width, canvas.height, localTimeSec);
        }
        lastPaintAt = now;
      }
      animationFrameId = requestAnimationFrame(paint);
    };

    if (mock.creativePreviewProject) {
      renderCreativeProjectFrame(ctx, mock.creativePreviewProject, 0.02, canvas.width, canvas.height);
    } else {
      renderMockPreview(ctx, mock, aspectRatio, canvas.width, canvas.height, 0.02);
    }
    animationFrameId = requestAnimationFrame(paint);
    return () => cancelAnimationFrame(animationFrameId);
  }, [mock, aspectRatio]);

  const ratioClass =
    aspectRatio === '16:9'
      ? 'aspect-video w-full'
      : aspectRatio === '9:16'
        ? 'aspect-[9/16] h-[250px]'
        : aspectRatio === '3:4'
          ? 'aspect-[3/4] h-[240px]'
          : 'aspect-square h-[230px]';

  return (
    <canvas
      ref={canvasRef}
      className={`${ratioClass} rounded-lg shadow-sm border border-white/10 object-contain`}
    />
  );
}
