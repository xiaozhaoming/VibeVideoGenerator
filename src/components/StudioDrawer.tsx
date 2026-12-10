import { useState } from 'react';
import {
  X,
  SlidersHorizontal,
  Share2,
  Copy,
  Check,
  Loader2,
  Sparkles,
  Volume2,
  ChevronDown,
  ChevronRight,
  Mic,
  Image as ImageIcon,
  Trash2,
  Wand2,
} from 'lucide-react';
import { AUDIO_STYLE_LIST } from '../engine/audioStyles';
import {
  LEAD_INSTRUMENT_LABELS,
  PAD_INSTRUMENT_LABELS,
  PERCUSSION_LABELS,
} from '../engine/customScore';
import type {
  AudioStyleId,
  PublishPackage,
  VibeProject,
  VibeScene,
  VoiceoverVoiceId,
} from '../types/vibe';

const VOICEOVER_OPTIONS: Array<{ id: VoiceoverVoiceId; label: string; tone: string }> = [
  { id: 'Kore', label: '温润女声', tone: 'Kore' },
  { id: 'Charon', label: '深沉男声', tone: 'Charon' },
  { id: 'Zephyr', label: '知性解说', tone: 'Zephyr' },
  { id: 'Puck', label: '轻快讲述', tone: 'Puck' },
  { id: 'Fenrir', label: '史诗厚重', tone: 'Fenrir' },
];

interface StudioDrawerProps {
  open: boolean;
  activeTab: 'edit' | 'publish';
  project: VibeProject;
  scene: VibeScene | null;
  sceneIndex: number;
  publishPack: PublishPackage | null;
  isGeneratingPublish: boolean;
  isStudioBusy: boolean;
  auditioningAudioId: AudioStyleId | null;
  isAuditioningCustomScore: boolean;
  isComposingScore: boolean;
  isGeneratingVoiceover: boolean;
  onChangeTab: (tab: 'edit' | 'publish') => void;
  onClose: () => void;
  onUpdateScene: (sceneId: string, patch: Partial<VibeScene>) => void;
  onAiRedrawScene: (instruction: string) => void;
  onUploadSceneBackdrop: (sceneId: string, file: File) => void;
  onClearSceneBackdrop: (sceneId: string) => void;
  onChangeAudioStyle: (audioStyleId: AudioStyleId) => void;
  onAuditionAudioStyle: (audioStyleId: AudioStyleId) => void;
  onAuditionCustomScore: () => void;
  onRecomposeScore: () => void;
  onChangeVoiceoverVoice: (voice: VoiceoverVoiceId) => void;
  onToggleVoiceover: (enabled: boolean) => void;
  onGenerateVoiceover: (voice?: VoiceoverVoiceId) => void;
  onChangeBpm: (bpm: number) => void;
  onGeneratePublish: () => void;
}

export function StudioDrawer({
  open,
  activeTab,
  project,
  scene,
  sceneIndex,
  publishPack,
  isGeneratingPublish,
  isStudioBusy,
  auditioningAudioId,
  isAuditioningCustomScore,
  isComposingScore,
  isGeneratingVoiceover,
  onChangeTab,
  onClose,
  onUpdateScene,
  onAiRedrawScene,
  onUploadSceneBackdrop,
  onClearSceneBackdrop,
  onChangeAudioStyle,
  onAuditionAudioStyle,
  onAuditionCustomScore,
  onRecomposeScore,
  onChangeVoiceoverVoice,
  onToggleVoiceover,
  onGenerateVoiceover,
  onChangeBpm,
  onGeneratePublish,
}: StudioDrawerProps) {
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [showAudioPresets, setShowAudioPresets] = useState(false);
  const [redrawPrompt, setRedrawPrompt] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  if (!open) return null;

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const handleSubmitRedraw = () => {
    if (!scene || isStudioBusy) return;
    const prompt =
      redrawPrompt.trim() ||
      '结合本镜文案与全片叙事，重新构思更具象、精细的画面构图与动态层次，彻底提升视觉表现力';
    onAiRedrawScene(prompt);
    setRedrawPrompt('');
  };

  return (
    <aside
      data-testid="studio-drawer"
      aria-label="镜头微调与发布文案抽屉"
      className="fixed inset-y-14 right-0 z-30 w-[350px] max-w-[92vw] bg-[#10141E] border-l border-white/12 shadow-2xl shadow-black/60 flex flex-col"
    >
      {/* Drawer Header */}
      <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
        <div role="tablist" className="flex items-center gap-1 p-0.5 rounded-lg bg-[#0A0D14] border border-white/10">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'edit'}
            onClick={() => onChangeTab('edit')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
              activeTab === 'edit'
                ? 'bg-white/12 text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
            <span>镜头与配乐</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'publish'}
            onClick={() => onChangeTab('publish')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
              activeTab === 'publish'
                ? 'bg-white/12 text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>发布文案</span>
          </button>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="关闭侧边抽屉"
          className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Drawer Content */}
      <div className="flex-1 overflow-y-auto p-4 space-y-5">
        {activeTab === 'edit' ? (
          <>
            {/* AI-Driven Real-Time Visual Redraw (Zero Hardcoded Templates) */}
            {scene && (
              <div className="rounded-xl bg-[#0B101C] border border-amber-400/25 p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-100 inline-flex items-center gap-1.5">
                    <Wand2 className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                    <span>第 {sceneIndex + 1} 镜 · AI 实时绘制</span>
                  </span>
                  <span className="text-[10px] font-mono-tabular text-emerald-300/90">
                    {scene.svgCode?.trim() ? '分层SVG' : ''}
                    {scene.svgCode?.trim() && scene.drawCode?.trim() ? ' + ' : ''}
                    {scene.drawCode?.trim() ? '实时动态层' : !scene.svgCode?.trim() ? '自动推理绘制' : ''}
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  画面由 AI 依据本镜文案实时推理绘制，不套固定模板。需要调整构图或视觉隐喻时，直接描述即可局部重绘（支持一键撤回）。
                </p>
                <div className="space-y-2">
                  <input
                    id="drawer-redraw-prompt"
                    type="text"
                    value={redrawPrompt}
                    disabled={isStudioBusy}
                    onChange={(e) => setRedrawPrompt(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleSubmitRedraw();
                      }
                    }}
                    placeholder="如：改成港口吊机俯视视角、突出对比数据曲线..."
                    aria-label="描述本镜重绘想法"
                    className="w-full rounded-lg bg-[#080B12] border border-white/10 px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-400/70"
                  />
                  <button
                    type="button"
                    disabled={isStudioBusy}
                    onClick={handleSubmitRedraw}
                    className="w-full py-2 px-3 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 text-xs font-medium text-amber-200 inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
                  >
                    {isStudioBusy ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                        <span>AI 正在实时重绘本镜...</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>
                          {redrawPrompt.trim() ? '按描述实时重绘本镜' : 'AI 重新构图绘制本镜'}
                        </span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}

            <div className="h-px bg-white/[0.08]" />

            {scene ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-200">
                    第 {sceneIndex + 1} 镜文案与节奏
                  </span>
                  <span className="text-xs font-mono-tabular text-amber-300">
                    {scene.durationSec.toFixed(1)}s
                  </span>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="drawer-headline" className="block text-[11px] text-slate-400">
                    画面主标题
                  </label>
                  <input
                    id="drawer-headline"
                    type="text"
                    value={scene.headline}
                    onChange={(e) => onUpdateScene(scene.id, { headline: e.target.value })}
                    className="w-full rounded-lg bg-[#0A0D14] border border-white/10 px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-amber-400/70"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="drawer-subline" className="block text-[11px] text-slate-400">
                    辅助副标题（留空更像电影单句接力）
                  </label>
                  <textarea
                    id="drawer-subline"
                    rows={2}
                    value={scene.subline ?? ''}
                    onChange={(e) =>
                      onUpdateScene(scene.id, { subline: e.target.value || undefined })
                    }
                    placeholder="多数快节拍留空即可，仅在收尾镜补充一句"
                    className="w-full resize-none rounded-lg bg-[#0A0D14] border border-white/10 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-amber-400/70"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="drawer-highlight" className="block text-[11px] text-slate-400">
                    标题高亮词
                  </label>
                  <input
                    id="drawer-highlight"
                    type="text"
                    value={scene.highlightKeyword ?? ''}
                    onChange={(e) =>
                      onUpdateScene(scene.id, { highlightKeyword: e.target.value })
                    }
                    placeholder="主标题中需要突出强调的词"
                    className="w-full rounded-lg bg-[#0A0D14] border border-white/10 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-amber-400/70"
                  />
                </div>


                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span>单镜时长</span>
                    <span className="font-mono-tabular text-slate-200">
                      {scene.durationSec.toFixed(1)} 秒
                    </span>
                  </div>
                  <input
                    type="range"
                    min={1.8}
                    max={10}
                    step={0.2}
                    value={scene.durationSec}
                    onChange={(e) =>
                      onUpdateScene(scene.id, { durationSec: Number(e.target.value) })
                    }
                    className="w-full accent-amber-500 cursor-pointer"
                  />
                </div>

                {/* Per-Scene 2.5D Custom Art Backdrop Uploader (Upgrade #4B) */}
                <div className="space-y-2 pt-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-400">本镜 2.5D 原画 / 摄影底图</span>
                    {scene.backdropImageUrl && (
                      <button
                        type="button"
                        onClick={() => onClearSceneBackdrop(scene.id)}
                        className="inline-flex items-center gap-1 text-[10px] text-rose-300 hover:text-rose-200"
                      >
                        <Trash2 className="w-3 h-3" aria-hidden="true" />
                        <span>移除底图</span>
                      </button>
                    )}
                  </div>
                  {scene.backdropImageUrl ? (
                    <div className="relative rounded-lg overflow-hidden border border-amber-400/35 bg-[#0A0D14]">
                      <img
                        src={scene.backdropImageUrl}
                        alt={`第 ${sceneIndex + 1} 镜自定义原画底图`}
                        className="w-full h-24 object-cover"
                      />
                      <div className="px-2.5 py-1.5 text-[10px] text-amber-200/90 bg-black/55">
                        已启用 2.5D 缓慢推拉运镜 + 边缘暗角融合 + 字幕叠层
                      </div>
                    </div>
                  ) : (
                    <label className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg border border-dashed border-white/15 bg-[#0A0D14] hover:border-amber-400/50 text-xs text-slate-300 cursor-pointer transition-colors">
                      <ImageIcon className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                      <span>上传原画 / 摄影图作为 2.5D 运镜底图</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="sr-only"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) {
                            onUploadSceneBackdrop(scene.id, file);
                            e.target.value = '';
                          }
                        }}
                      />
                    </label>
                  )}
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-500">请先在时间轴选择一个分镜。</p>
            )}

            <div className="h-px bg-white/[0.08]" />

            {/* AI Documentary Voiceover (Free Tier Gemini 3.8 TTS - Upgrade #4A) */}
            <div className="space-y-3">
              {(() => {
                const voReadyCount = project.scenes.filter((s) => Boolean(s.voiceoverAudioBase64)).length;
                const activeVoice = project.voiceoverVoice ?? 'Kore';
                const voEnabled = project.voiceoverEnabled !== false;
                return (
                  <>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5">
                        <Mic className="w-3.5 h-3.5 text-sky-400" aria-hidden="true" />
                        <span>AI 纪录片旁白配音</span>
                      </span>
                      {voReadyCount > 0 && (
                        <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={voEnabled}
                            onChange={(e) => onToggleVoiceover(e.target.checked)}
                            className="w-3.5 h-3.5 accent-sky-400"
                          />
                          <span>{voEnabled ? '旁白已开' : '已静音'}</span>
                        </label>
                      )}
                    </div>

                    <div className="rounded-xl bg-[#0B101C] border border-sky-400/25 p-3 space-y-2.5">
                      <div className="grid grid-cols-3 gap-1.5">
                        {VOICEOVER_OPTIONS.map((v) => {
                          const selected = activeVoice === v.id;
                          return (
                            <button
                              key={v.id}
                              type="button"
                              onClick={() => onChangeVoiceoverVoice(v.id)}
                              className={`px-2 py-1.5 rounded-lg border text-center text-[11px] transition-colors ${
                                selected
                                  ? 'border-sky-400/65 bg-sky-500/15 text-sky-100 font-medium'
                                  : 'border-white/[0.08] bg-[#0A0D14] text-slate-400 hover:text-slate-200'
                              }`}
                            >
                              {v.label}
                            </button>
                          );
                        })}
                      </div>

                      {voReadyCount > 0 && (
                        <div className="text-[11px] text-emerald-300/90 font-mono-tabular">
                          ✓ 已就绪 {voReadyCount}/{project.scenes.length} 镜真人感旁白 · 播放与导出自动闪避 BGM
                        </div>
                      )}

                      <button
                        type="button"
                        disabled={isGeneratingVoiceover}
                        onClick={() => onGenerateVoiceover(activeVoice)}
                        className="w-full py-2 px-3 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/40 text-xs font-medium text-sky-200 inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
                      >
                        {isGeneratingVoiceover ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                            <span>正在合成全片 AI 纪录片旁白...</span>
                          </>
                        ) : (
                          <>
                            <Mic className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>{voReadyCount > 0 ? '用当前音色重新生成全片旁白' : '一键生成全片 AI 旁白'}</span>
                          </>
                        )}
                      </button>
                    </div>
                  </>
                );
              })()}
            </div>

            <div className="h-px bg-white/[0.08]" />

            {/* Sound & Tempo Controls */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-200">AI 原创乐谱与配乐</span>
                <span className="text-xs font-mono-tabular text-slate-400">
                  {project.bpm} BPM
                </span>
              </div>

              {project.bgmAnalysis ? (
                <div className="rounded-lg bg-[#0A0D14] border border-amber-400/25 p-3 text-xs space-y-1">
                  <div className="text-slate-200 font-medium truncate">
                    自定义 BGM：{project.bgmAnalysis.name}
                  </div>
                  <div className="text-[11px] font-mono-tabular text-amber-300/90">
                    {project.bgmAnalysis.estimatedBpm} BPM
                    {project.bgmAnalysis.dropTimeSec !== null
                      ? ` · 高潮爆发点 ${project.bgmAnalysis.dropTimeSec.toFixed(1)}s`
                      : ''}
                  </div>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {/* Bespoke Per-Script AI Composed Score Card */}
                  <div className="rounded-xl bg-[#0B101C] border border-amber-400/35 p-3 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 space-y-0.5">
                        <div className="text-[11px] font-medium text-amber-300">
                          {project.customScore ? '当前使用 · AI 为本片原创乐谱' : '按当前脚本原创编曲'}
                        </div>
                        <div className="text-xs font-semibold text-slate-100 truncate">
                          {project.customScore
                            ? `《${project.customScore.title}》`
                            : '尚未为当前工程生成独立乐谱'}
                        </div>
                      </div>
                      {project.customScore && (
                        <button
                          type="button"
                          onClick={onAuditionCustomScore}
                          aria-label="试听 AI 原创乐谱"
                          className={`p-1.5 rounded-md shrink-0 transition-colors ${
                            isAuditioningCustomScore
                              ? 'bg-amber-500 text-slate-950'
                              : 'bg-white/[0.08] hover:bg-white/[0.15] text-slate-200'
                          }`}
                        >
                          <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>

                    {project.customScore && (
                      <>
                        <div className="text-[11px] text-slate-300 leading-relaxed">
                          {project.customScore.composerNote}
                        </div>
                        <div className="text-[11px] font-mono-tabular text-slate-400">
                          {project.customScore.keyName} ·{' '}
                          {LEAD_INSTRUMENT_LABELS[project.customScore.leadInstrument]} ×{' '}
                          {PAD_INSTRUMENT_LABELS[project.customScore.padInstrument]}
                        </div>
                        <div className="space-y-1 pt-0.5">
                          {project.customScore.sections.map((sec, idx) => (
                            <div
                              key={`${sec.name}-${idx}`}
                              className="flex items-center justify-between text-[10px] px-2 py-1 rounded bg-white/[0.04] text-slate-300"
                            >
                              <span className="truncate">
                                {idx + 1}. {sec.name}（第 {sec.startSceneIndex + 1}-{sec.endSceneIndex + 1} 镜）
                              </span>
                              <span className="text-slate-500 shrink-0 ml-2">
                                {PERCUSSION_LABELS[sec.percussionStyle]}
                              </span>
                            </div>
                          ))}
                        </div>
                      </>
                    )}

                    <button
                      type="button"
                      disabled={isComposingScore}
                      onClick={onRecomposeScore}
                      className="w-full py-2 px-3 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 text-xs font-medium text-amber-200 inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
                    >
                      {isComposingScore ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                          <span>AI 正在按脚本重新谱写新乐谱...</span>
                        </>
                      ) : (
                        <>
                          <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>
                            {project.customScore ? '按当前脚本重新原创作曲' : '为当前脚本现写专属乐谱'}
                          </span>
                        </>
                      )}
                    </button>
                  </div>

                  {/* Optional Quick Preset Fallbacks (Collapsed by default) */}
                  <div className="space-y-1.5">
                    <button
                      type="button"
                      aria-expanded={showAudioPresets}
                      onClick={() => setShowAudioPresets((v) => !v)}
                      className="w-full flex items-center justify-between text-[11px] text-slate-500 hover:text-slate-300 transition-colors"
                    >
                      <span>备用配乐预设风格</span>
                      {showAudioPresets ? (
                        <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                      ) : (
                        <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                    </button>
                    {showAudioPresets && (
                      <div className="space-y-1">
                        {AUDIO_STYLE_LIST.map((preset) => {
                          const active =
                            !project.customScore &&
                            (project.audioStyleId ?? 'monument-valley') === preset.id;
                          const playing = auditioningAudioId === preset.id;
                          return (
                            <div
                              key={preset.id}
                              className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg border text-xs transition-colors ${
                                active
                                  ? 'bg-amber-500/10 border-amber-400/50 text-slate-100'
                                  : 'bg-[#0A0D14] border-white/[0.08] text-slate-300'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => onChangeAudioStyle(preset.id)}
                                className="flex-1 text-left min-w-0"
                              >
                                <div className="font-medium truncate">{preset.name}</div>
                                <div className="text-[11px] text-slate-500 truncate">
                                  {preset.subtitle}
                                </div>
                              </button>
                              <button
                                type="button"
                                onClick={() => onAuditionAudioStyle(preset.id)}
                                aria-label={`试听 ${preset.name}`}
                                className={`p-1.5 rounded-md shrink-0 transition-colors ${
                                  playing
                                    ? 'bg-amber-500 text-slate-950'
                                    : 'bg-white/[0.06] hover:bg-white/[0.12] text-slate-300'
                                }`}
                              >
                                <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div className="pt-1 space-y-1">
                    <div className="flex items-center justify-between text-[11px] text-slate-400">
                      <span>节拍速度 (BPM)</span>
                      <span className="font-mono-tabular text-slate-200">{project.bpm}</span>
                    </div>
                    <input
                      type="range"
                      min={72}
                      max={144}
                      step={2}
                      value={project.bpm}
                      onChange={(e) => onChangeBpm(Number(e.target.value))}
                      className="w-full accent-amber-500 cursor-pointer"
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="h-px bg-white/[0.08]" />

            {/* Collapsed Advanced Code Inspection (SVG & Dynamic Canvas Layer) */}
            <div className="space-y-2.5">
              <button
                type="button"
                aria-expanded={showAdvanced}
                onClick={() => setShowAdvanced((v) => !v)}
                className="w-full flex items-center justify-between text-xs text-slate-400 hover:text-slate-200 transition-colors"
              >
                <span className="font-medium inline-flex items-center gap-2">
                  <span>高级视觉代码检视</span>
                  {(scene?.svgCode?.trim() || scene?.drawCode?.trim()) && (
                    <span className="text-[10px] font-mono-tabular text-emerald-400">
                      ✓ {scene?.svgCode?.trim() ? '分层SVG' : ''}
                      {scene?.svgCode?.trim() && scene?.drawCode?.trim() ? ' + ' : ''}
                      {scene?.drawCode?.trim() ? '动态层' : ''}
                    </span>
                  )}
                </span>
                {showAdvanced ? (
                  <ChevronDown className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <ChevronRight className="w-4 h-4" aria-hidden="true" />
                )}
              </button>

              {showAdvanced && (
                <div className="space-y-3 pt-1">
                  {scene && (
                    <>
                      <div className="space-y-1.5">
                        <label
                          htmlFor="drawer-footnote"
                          className="block text-[11px] text-slate-400"
                        >
                          事实出处脚注
                        </label>
                        <input
                          id="drawer-footnote"
                          type="text"
                          value={scene.footnote ?? ''}
                          onChange={(e) => onUpdateScene(scene.id, { footnote: e.target.value })}
                          className="w-full rounded-lg bg-[#0A0D14] border border-white/10 px-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-amber-400/70"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label
                          htmlFor="drawer-svgcode"
                          className="block text-[11px] text-slate-400"
                        >
                          开放世界分层 SVG 原画代码 (svgCode)
                        </label>
                        <textarea
                          id="drawer-svgcode"
                          rows={6}
                          spellCheck={false}
                          value={scene.svgCode ?? ''}
                          onChange={(e) =>
                            onUpdateScene(scene.id, {
                              svgCode: e.target.value,
                            })
                          }
                          placeholder="<svg xmlns=&quot;http://www.w3.org/2000/svg&quot; viewBox=&quot;0 0 800 640&quot;>...</svg>"
                          className="w-full rounded-lg bg-[#07090E] border border-white/10 p-2.5 text-[11px] font-mono text-sky-200/90 leading-relaxed focus:outline-none focus:border-amber-400/70"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label
                          htmlFor="drawer-drawcode"
                          className="block text-[11px] text-slate-400"
                        >
                          动态叠层 Canvas 代码 (drawCode)
                        </label>
                        <textarea
                          id="drawer-drawcode"
                          rows={7}
                          spellCheck={false}
                          value={scene.drawCode ?? ''}
                          onChange={(e) =>
                            onUpdateScene(scene.id, {
                              visualType: 'procedural',
                              drawCode: e.target.value,
                            })
                          }
                          className="w-full rounded-lg bg-[#07090E] border border-white/10 p-2.5 text-[11px] font-mono text-slate-300 leading-relaxed focus:outline-none focus:border-amber-400/70"
                        />
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          </>
        ) : (
          /* Tab 2: Publish Package */
          <div className="space-y-4">
            <button
              type="button"
              disabled={isGeneratingPublish}
              onClick={onGeneratePublish}
              className="w-full py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 active:scale-[0.98] text-slate-950 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all disabled:opacity-50"
            >
              {isGeneratingPublish ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  <span>正在生成发布物料...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{publishPack ? '重新生成发布文案' : '一键生成抖音 / B站发布文案'}</span>
                </>
              )}
            </button>

            {publishPack ? (
              <div className="space-y-4 text-xs">
                <div className="space-y-2">
                  <div className="text-[11px] font-semibold text-slate-400">备选高点击标题</div>
                  {publishPack.titles.map((title, i) => (
                    <div
                      key={i}
                      className="flex items-start justify-between gap-2 p-2.5 rounded-lg bg-[#0A0D14] border border-white/[0.08]"
                    >
                      <span className="text-slate-200 leading-relaxed">{title}</span>
                      <button
                        type="button"
                        onClick={() => void copyText(`title-${i}`, title)}
                        aria-label="复制标题"
                        className="text-slate-400 hover:text-amber-300 shrink-0 p-1"
                      >
                        {copiedKey === `title-${i}` ? (
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  ))}
                </div>

                <div className="space-y-1.5 p-3 rounded-lg bg-[#0A0D14] border border-white/[0.08]">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-slate-400">封面主副文案</span>
                    <button
                      type="button"
                      onClick={() =>
                        void copyText(
                          'cover',
                          `${publishPack.coverMainText}\n${publishPack.coverSubText}`
                        )
                      }
                      className="text-slate-400 hover:text-amber-300"
                    >
                      {copiedKey === 'cover' ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                  <div className="text-sm font-bold text-slate-100">{publishPack.coverMainText}</div>
                  <div className="text-slate-400">{publishPack.coverSubText}</div>
                </div>

                <div className="space-y-1.5 p-3 rounded-lg bg-[#0A0D14] border border-white/[0.08]">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-slate-400">话题标签</span>
                    <button
                      type="button"
                      onClick={() => void copyText('tags', publishPack.hashtags.join(' '))}
                      className="text-slate-400 hover:text-amber-300"
                    >
                      {copiedKey === 'tags' ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                  <div className="text-sky-300/90 leading-relaxed">
                    {publishPack.hashtags.join(' ')}
                  </div>
                </div>

                <div className="space-y-1.5 p-3 rounded-lg bg-[#0A0D14] border border-white/[0.08]">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-slate-400">置顶引导评论</span>
                    <button
                      type="button"
                      onClick={() => void copyText('pin', publishPack.pinnedComment)}
                      className="text-slate-400 hover:text-amber-300"
                    >
                      {copiedKey === 'pin' ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                  <p className="text-slate-300 leading-relaxed">{publishPack.pinnedComment}</p>
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-500 leading-relaxed">
                基于当前分镜与核心命题，自动提炼克制高级的标题、封面文案、话题标签与置顶互动评论。
              </p>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
