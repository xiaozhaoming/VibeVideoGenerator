import { useRef, useState } from 'react';
import {
  ArrowRight,
  Music,
  X,
  Clock,
  Loader2,
  FolderOpen,
  Play,
  Sparkles,
  RefreshCw,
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

interface TopicIdea {
  label: string;
  prompt: string;
}

const FALLBACK_INSPIRATION_POOL: TopicIdea[] = [
  {
    label: '为什么电梯里都有镜子',
    prompt: '为什么高楼电梯里几乎都装了镜子？背后藏着一个比速度更管用的心理学开关',
  },
  {
    label: '一个铁箱子重塑世界',
    prompt: '1956 年一个普通铁皮集装箱，如何让全球贸易成本暴跌 97%、彻底改写现代世界？',
  },
  {
    label: '为什么时间越老过越快',
    prompt: '为什么童年一个暑假像一辈子，长大后一年一眨眼就过去了？用记忆密度讲清大脑的时钟',
  },
  {
    label: '咖啡馆的白噪音魔力',
    prompt: '为什么完全安静的图书馆反而学不进去，70 分贝的咖啡馆却最容易爆发灵感？',
  },
  {
    label: '为什么超市牛奶总放最里面',
    prompt: '为什么几乎所有超市都把牛奶和鸡蛋藏在最深处？拆解动线设计背后的行为经济学',
  },
  {
    label: '一只蝴蝶与天气极限',
    prompt: '为什么超级计算机能算出百年后的日食，却算不准两周后会不会下雨？',
  },
  {
    label: '为什么越想睡越失眠',
    prompt: '为什么你越强迫自己“快点睡着”，大脑反而越清醒？揭秘越用力越失控的心理反弹',
  },
  {
    label: '铅笔里的诺贝尔奖',
    prompt: '用一卷透明胶带从铅笔芯上撕下来的单层碳原子，如何变成改变人类材料的石墨烯？',
  },
];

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
  const [inspirations, setInspirations] = useState<TopicIdea[]>(() => STARTER_TOPICS.slice(0, 4));
  const [isRefreshingIdeas, setIsRefreshingIdeas] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!topic.trim() || isBusy) return;
    onStartPlan();
  };

  const handleRefreshInspirations = async () => {
    if (isRefreshingIdeas) return;
    setIsRefreshingIdeas(true);
    const currentLabels = inspirations.map((i) => i.label);
    try {
      const resp = await fetch('/api/ai/inspire-topics', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ excludeLabels: currentLabels }),
      });
      const data = (await resp.json()) as { topics?: TopicIdea[] };
      if (resp.ok && Array.isArray(data.topics) && data.topics.length > 0) {
        setInspirations(data.topics.slice(0, 4));
        return;
      }
      throw new Error('empty');
    } catch {
      // Graceful local shuffle fallback if network/LLM is busy
      const combinedPool = [...STARTER_TOPICS, ...FALLBACK_INSPIRATION_POOL];
      const candidates = combinedPool.filter(
        (item) => !currentLabels.includes(item.label)
      );
      const pool = candidates.length >= 4 ? candidates : combinedPool;
      const shuffled = [...pool].sort(() => Math.random() - 0.5).slice(0, 4);
      setInspirations(shuffled);
    } finally {
      setIsRefreshingIdeas(false);
    }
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
            输入主题或核心观点，AI 将自动联网核查、转译成深入浅出的人文科普故事，并生成专属视觉分镜。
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
              placeholder="例如：为什么飞机窗户都是圆角？或者贴入一段你想视觉化的观点..."
              className="w-full resize-none rounded-xl bg-[#0B0E16] border border-white/10 px-4 py-3 text-[15px] text-slate-100 placeholder:text-slate-500 leading-relaxed focus:outline-none focus:border-amber-400/70 transition-colors"
            />

            {/* Dynamic LLM-Powered Starter Inspirations */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] text-slate-500 mr-0.5 inline-flex items-center gap-1">
                <Sparkles className="w-3 h-3 text-amber-400/80" aria-hidden="true" />
                <span>试试灵感：</span>
              </span>
              {inspirations.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => onChangeTopic(item.prompt)}
                  className="text-xs px-2.5 py-1 rounded-md bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.08] text-slate-300 hover:text-slate-100 transition-colors"
                >
                  {item.label}
                </button>
              ))}
              <button
                type="button"
                disabled={isRefreshingIdeas}
                onClick={() => void handleRefreshInspirations()}
                className="text-xs px-2.5 py-1 rounded-md bg-amber-500/10 hover:bg-amber-500/20 border border-amber-400/25 text-amber-300 hover:text-amber-200 inline-flex items-center gap-1 transition-colors disabled:opacity-50"
              >
                <RefreshCw
                  className={`w-3 h-3 ${isRefreshingIdeas ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>{isRefreshingIdeas ? '生成中...' : 'AI 随机换一批'}</span>
              </button>
            </div>
          </div>

          <div className="h-px bg-white/[0.08]" />

          {/* Clean 2-Item Spec Row (Duration + Optional BGM; Aspect Ratio lives in Step 3 Studio/Export) */}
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

            {/* Optional Custom BGM with Instant Drop Detection */}
            <div className="md:col-span-5 space-y-2">
              <div className="text-xs font-medium text-slate-400">自带配乐（可选）</div>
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
                <div className="rounded-lg bg-[#0B0E16] border border-amber-400/35 px-2.5 py-1.5 space-y-1">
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
                      ? ` · 高潮点 ${bgmAnalysis.dropTimeSec.toFixed(1)}s`
                      : ''}
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => bgmInputRef.current?.click()}
                  className="w-full py-2 px-3 rounded-lg bg-[#0B0E16] hover:bg-white/[0.05] border border-dashed border-white/15 text-xs text-slate-300 inline-flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Music className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                  <span>上传 BGM 自动踩高潮点</span>
                </button>
              )}
            </div>
          </div>

          {/* Single Primary CTA */}
          <div className="pt-1 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <span className="text-xs text-slate-500">
              画幅比例（9:16 / 16:9 等）可在第 3 步预览与导出时随时切换 · ⌘/Ctrl + Enter 快速开始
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
