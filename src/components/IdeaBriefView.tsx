import { useRef } from 'react';
import {
  ArrowRight,
  Music,
  X,
  Clock,
  Loader2,
  FolderOpen,
  Play,
} from 'lucide-react';
import type { BgmAnalysis } from '../types/vibe';
import { STARTER_TOPICS } from '../engine/presets';

interface IdeaBriefViewProps {
  topic: string;
  targetDurationSec: number;
  bgmAnalysis: BgmAnalysis | null;
  isBusy: boolean;
  hasSavedDraft: boolean;
  savedDraftTitle?: string;
  onChangeTopic: (value: string) => void;
  onChangeDuration: (sec: number) => void;
  onUploadBgm: (file: File) => void;
  onClearBgm: () => void;
  onStartPlan: () => void;
  onOpenExistingStudio: () => void;
}

const DURATION_PRESETS: Array<{ sec: number; label: string }> = [
  { sec: 30, label: '30秒' },
  { sec: 60, label: '1分钟' },
  { sec: 120, label: '2分钟' },
  { sec: 180, label: '3分钟' },
  { sec: 300, label: '5分钟' },
];

export function IdeaBriefView({
  topic,
  targetDurationSec,
  bgmAnalysis,
  isBusy,
  hasSavedDraft,
  savedDraftTitle,
  onChangeTopic,
  onChangeDuration,
  onUploadBgm,
  onClearBgm,
  onStartPlan,
  onOpenExistingStudio,
}: IdeaBriefViewProps) {
  const bgmInputRef = useRef<HTMLInputElement | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!topic.trim() || isBusy) return;
    onStartPlan();
  };

  return (
    <main className="flex-1 overflow-y-auto px-5 py-8 md:py-14 flex flex-col items-center">
      <div className="w-full max-w-2xl space-y-7 my-auto">
        {/* Clean Editorial Heading */}
        <div className="space-y-2.5 text-center">
          <h1 className="font-display text-3xl md:text-[34px] font-bold tracking-tight text-slate-50 leading-tight">
            把一个好想法，变成一条有穿透力的视频
          </h1>
          <p className="text-sm text-slate-400">
            输入主题或核心观点，AI 自动查证事实、先写好口播与音乐节拍，再零遮挡绘制画面（输出比例在导出时自由选择）。
          </p>
        </div>

        {/* Focused Creation Brief Card */}
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl bg-[#11151F] border border-white/10 p-5 md:p-6 shadow-2xl shadow-black/40 space-y-6"
        >
          {/* Topic Input */}
          <div className="space-y-3">
            <label htmlFor="idea-topic-input" className="block text-xs font-medium text-slate-300">
              你想讲什么主题？
            </label>
            <textarea
              id="idea-topic-input"
              rows={3}
              value={topic}
              onChange={(e) => onChangeTopic(e.target.value)}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && topic.trim() && !isBusy) {
                  e.preventDefault();
                  onStartPlan();
                }
              }}
              placeholder="例如：为什么 0.002 克的雪花能压垮高压线？或者贴入一段你想视觉化的观点..."
              className="w-full resize-none rounded-xl bg-[#0B0E16] border border-white/10 px-4 py-3 text-[15px] text-slate-100 placeholder:text-slate-500 leading-relaxed focus:outline-none focus:border-amber-400/70 transition-colors"
            />

            {/* Cross-Domain Starter Inspirations */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] text-slate-500 mr-0.5">试试灵感：</span>
              {STARTER_TOPICS.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => onChangeTopic(item.prompt)}
                  className="text-xs px-2.5 py-1 rounded-md bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.08] text-slate-300 hover:text-slate-100 transition-colors"
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div className="h-px bg-white/[0.08]" />

          {/* Focused 2-Column Spec Row: Duration + Music-First Custom BGM */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
            {/* Target Duration */}
            <div className="md:col-span-7 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-medium text-slate-400">
                <Clock className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                <span>目标时长</span>
              </div>
              <div
                role="group"
                aria-label="目标成片时长"
                className="grid grid-cols-5 gap-1 p-1 rounded-lg bg-[#0B0E16] border border-white/[0.08]"
              >
                {DURATION_PRESETS.map((preset) => {
                  const active = targetDurationSec === preset.sec;
                  return (
                    <button
                      key={preset.sec}
                      type="button"
                      onClick={() => onChangeDuration(preset.sec)}
                      className={`py-1.5 rounded-md text-xs font-mono-tabular transition-colors ${
                        active
                          ? 'bg-amber-500 text-slate-950 font-semibold'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Optional Custom BGM (Music-First upstream constraint) */}
            <div className="md:col-span-5 space-y-2">
              <div className="flex items-center justify-between text-xs font-medium text-slate-400">
                <span>自带配乐（以乐定镜，可选）</span>
              </div>
              <input
                ref={bgmInputRef}
                type="file"
                accept="audio/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) onUploadBgm(file);
                  e.target.value = '';
                }}
              />
              {bgmAnalysis ? (
                <div className="rounded-lg bg-[#0B0E16] border border-amber-400/35 px-3 py-1.5 space-y-1">
                  <div className="flex items-center justify-between gap-1.5">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Music className="w-3.5 h-3.5 text-amber-400 shrink-0" aria-hidden="true" />
                      <span className="text-xs text-slate-200 truncate">{bgmAnalysis.name}</span>
                    </div>
                    <button
                      type="button"
                      onClick={onClearBgm}
                      aria-label="移除配乐"
                      className="text-slate-500 hover:text-slate-200 shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="text-[11px] font-mono-tabular text-amber-300/90 truncate">
                    {bgmAnalysis.estimatedBpm} BPM
                    {bgmAnalysis.dropTimeSec !== null
                      ? ` · 分镜自动踩高潮点 ${bgmAnalysis.dropTimeSec.toFixed(1)}s`
                      : ' · 分镜自动对齐节拍'}
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => bgmInputRef.current?.click()}
                  className="w-full py-2 px-3 rounded-lg bg-[#0B0E16] hover:bg-white/[0.05] border border-dashed border-white/15 text-xs text-slate-300 inline-flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Music className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                  <span>上传 BGM，分镜按韵律卡点</span>
                </button>
              )}
            </div>
          </div>

          {/* Single Primary CTA */}
          <div className="pt-1 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <span className="text-xs text-slate-500">
              {bgmAnalysis
                ? '已启用「以乐定镜」：分镜节奏与高潮转折将自动贴合你的 BGM'
                : '未上传 BGM 时，AI 将先定剧本再原创谱曲，最后卡点绘制画面'}
            </span>
            <button
              type="submit"
              disabled={!topic.trim() || isBusy}
              className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 active:scale-[0.98] text-slate-950 text-sm font-bold transition-all disabled:opacity-45 disabled:cursor-not-allowed shadow-lg shadow-amber-500/15 shrink-0"
            >
              {isBusy ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>正在启动调研...</span>
                </>
              ) : (
                <>
                  <span>开始调研并构思方案</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </>
              )}
            </button>
          </div>
        </form>

        {/* Quiet Escape Hatch: Resume Draft or Explore Demo Studio */}
        <div className="flex items-center justify-center gap-5 text-xs text-slate-500">
          <button
            type="button"
            onClick={onOpenExistingStudio}
            className="inline-flex items-center gap-1.5 text-slate-400 hover:text-slate-200 transition-colors"
          >
            {hasSavedDraft ? (
              <>
                <FolderOpen className="w-3.5 h-3.5" aria-hidden="true" />
                <span>继续编辑上次草稿{savedDraftTitle ? `（${savedDraftTitle}）` : ''}</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5" aria-hidden="true" />
                <span>跳过策划，直接体验示例工程工作台</span>
              </>
            )}
          </button>
        </div>
      </div>
    </main>
  );
}
