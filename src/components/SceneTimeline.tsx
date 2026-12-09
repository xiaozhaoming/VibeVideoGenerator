import { useMemo, useState } from 'react';
import { Plus, Copy, Trash2, ArrowLeft, ArrowRight, Wand2, Loader2, Magnet } from 'lucide-react';
import { buildProjectBeatMap, getDurationToleranceSec } from '../engine/beatMap';
import { getTotalDuration } from '../engine/layout';
import type { VibeScene } from '../types/vibe';

interface SceneTimelineProps {
  scenes: VibeScene[];
  bpm: number;
  targetDurationSec: number;
  customBeatTimesSec?: number[];
  selectedSceneId: string;
  activeSceneId: string;
  isBusy: boolean;
  enableAiPatch?: boolean;
  seatDrivenMode?: boolean;
  onSelectScene: (sceneId: string) => void;
  onAddScene: () => void;
  onDuplicateScene: (sceneId: string) => void;
  onDeleteScene: (sceneId: string) => void;
  onMoveScene: (sceneId: string, direction: -1 | 1) => void;
  onSnapScenesToBeat: () => void;
  onQuickPatch: (feedback: string) => Promise<void>;
}

const ROLE_LABELS: Record<string, string> = {
  hook: '钩子',
  analogy: '隐喻',
  core: '核心',
  outro: '金句',
};

export function SceneTimeline({
  scenes,
  bpm,
  targetDurationSec,
  customBeatTimesSec,
  selectedSceneId,
  activeSceneId,
  isBusy,
  enableAiPatch = true,
  seatDrivenMode = false,
  onSelectScene,
  onAddScene,
  onDuplicateScene,
  onDeleteScene,
  onMoveScene,
  onSnapScenesToBeat,
  onQuickPatch,
}: SceneTimelineProps) {
  const [inlineFeedback, setInlineFeedback] = useState('');
  const totalDur = Math.max(1, getTotalDuration(scenes));
  const selectedIndex = scenes.findIndex((s) => s.id === selectedSceneId);
  const toleranceSec = getDurationToleranceSec(targetDurationSec);
  const beatMap = useMemo(
    () => buildProjectBeatMap({ scenes, bpm, customBeatTimesSec }),
    [scenes, bpm, customBeatTimesSec]
  );
  const withinTarget =
    totalDur >= targetDurationSec - toleranceSec &&
    totalDur <= targetDurationSec + toleranceSec;

  const handleQuickSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inlineFeedback.trim() || isBusy) return;
    const text = inlineFeedback.trim();
    setInlineFeedback('');
    await onQuickPatch(text);
  };

  return (
    <section
      aria-label="分镜时间轴与快捷改稿"
      className="border-t border-white/10 bg-[#0D1017] p-2.5 space-y-2 shrink-0"
    >
      {/* Timeline Header + Quick Action Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 text-xs text-slate-400">
          <span className="font-semibold text-slate-200">分镜时间轴</span>
          <span className="font-mono-tabular">
            共 {scenes.length} 镜 ·{' '}
            <span className={withinTarget ? 'text-emerald-300' : 'text-amber-300'}>
              {totalDur.toFixed(1)}s
            </span>{' '}
            / 目标 {targetDurationSec}s ±{toleranceSec}s{!seatDrivenMode && ` · ${beatMap.totalBars} 小节`}
          </span>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {!seatDrivenMode && (
          <button
            type="button"
            onClick={onSnapScenesToBeat}
            title="按音乐小节与目标时长自动磁吸对齐所有分镜切点"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-amber-500/12 hover:bg-amber-500/22 border border-amber-400/35 text-xs font-medium text-amber-200 whitespace-nowrap transition-colors"
          >
            <Magnet className="w-3 h-3" aria-hidden="true" />
            <span>小节磁吸对齐</span>
          </button>
          )}
          <button
            type="button"
            onClick={() => selectedSceneId && onMoveScene(selectedSceneId, -1)}
            disabled={selectedIndex <= 0}
            aria-label="前移当前分镜"
            className="p-1.5 rounded bg-white/[0.05] hover:bg-white/[0.12] text-slate-300 disabled:opacity-35"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => selectedSceneId && onMoveScene(selectedSceneId, 1)}
            disabled={selectedIndex < 0 || selectedIndex >= scenes.length - 1}
            aria-label="后移当前分镜"
            className="p-1.5 rounded bg-white/[0.05] hover:bg-white/[0.12] text-slate-300 disabled:opacity-35"
          >
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => selectedSceneId && onDuplicateScene(selectedSceneId)}
            disabled={!selectedSceneId}
            aria-label="复制当前分镜"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-white/[0.05] hover:bg-white/[0.12] text-xs text-slate-300 whitespace-nowrap"
          >
            <Copy className="w-3 h-3" aria-hidden="true" />
            <span>复制</span>
          </button>
          <button
            type="button"
            onClick={() => selectedSceneId && onDeleteScene(selectedSceneId)}
            disabled={scenes.length <= 1 || !selectedSceneId}
            aria-label="删除当前分镜"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-white/[0.05] hover:bg-red-500/20 text-xs text-slate-300 hover:text-red-300 disabled:opacity-35 whitespace-nowrap"
          >
            <Trash2 className="w-3 h-3" aria-hidden="true" />
            <span>删除</span>
          </button>
          <button
            type="button"
            onClick={onAddScene}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-white/[0.09] hover:bg-white/[0.16] text-xs font-medium text-slate-100 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>加一镜</span>
          </button>
        </div>
      </div>

      {/* Horizontal Scene Track */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {scenes.map((scene, idx) => {
          const isSelected = scene.id === selectedSceneId;
          const isPlayingCurrent = scene.id === activeSceneId;
          const flexGrow = Math.max(1, Math.round((scene.durationSec / totalDur) * 100));

          return (
            <button
              key={scene.id}
              type="button"
              onClick={() => onSelectScene(scene.id)}
              style={{ flex: `${flexGrow} 0 116px` }}
              className={`text-left rounded-lg p-2.5 border transition-all min-w-[116px] ${
                isSelected
                  ? 'bg-amber-500/12 border-amber-400 text-slate-100'
                  : isPlayingCurrent
                    ? 'bg-[#181E2B] border-sky-400/50 text-slate-200'
                    : 'bg-[#131722] border-white/10 hover:border-white/25 text-slate-300'
              }`}
            >
              <div className="flex items-center justify-between gap-1 text-[11px] font-mono-tabular mb-1">
                <span className={isSelected ? 'text-amber-300 font-semibold' : 'text-slate-400'}>
                  {seatDrivenMode ? String(idx + 1).padStart(2, '0') : `${String(idx + 1).padStart(2, '0')} · ${ROLE_LABELS[scene.role] || scene.role}`}
                </span>
                <span className="text-slate-500">{scene.durationSec}s</span>
              </div>
              <div className="text-xs font-medium truncate">{scene.headline}</div>
            </button>
          );
        })}
      </div>

      {enableAiPatch && (
      <form onSubmit={handleQuickSubmit} className="flex items-center gap-2">
        <span className="text-xs text-slate-400 whitespace-nowrap shrink-0">
          快速改第 {Math.max(1, selectedIndex + 1)} 镜:
        </span>
        <input
          type="text"
          value={inlineFeedback}
          onChange={(e) => setInlineFeedback(e.target.value)}
          placeholder="输入二次修改意见（如：换成左右对比卡片、字数精简一半）..."
          aria-label="分镜快捷修改意见"
          className="flex-1 min-w-0 rounded-lg bg-[#151A24] border border-white/10 px-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
        />
        <button
          type="submit"
          disabled={isBusy || !inlineFeedback.trim()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold whitespace-nowrap shrink-0 disabled:opacity-45"
        >
          {isBusy ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <Wand2 className="w-3.5 h-3.5" aria-hidden="true" />
          )}
          <span>{isBusy ? 'AI 改稿中...' : 'AI 即时改这镜'}</span>
        </button>
      </form>
      )}
    </section>
  );
}
