import { useMemo } from 'react';
import { Copy, Trash2, ArrowLeft, ArrowRight, Magnet, Zap, AlertTriangle } from 'lucide-react';
import { getDurationToleranceSec } from '../engine/beatMap';
import { getTotalDuration } from '../engine/layout';
import type { BgmAnalysis, VibeScene } from '../types/vibe';

interface SceneTimelineProps {
  scenes: VibeScene[];
  targetDurationSec: number;
  bgmAnalysis?: BgmAnalysis | null;
  selectedSceneId: string;
  activeSceneId: string;
  onSelectScene: (sceneId: string) => void;
  onSeekToTime: (sec: number) => void;
  onDuplicateScene: (sceneId: string) => void;
  onDeleteScene: (sceneId: string) => void;
  onMoveScene: (sceneId: string, direction: -1 | 1) => void;
  onSnapScenesToBeat: () => void;
}

export function SceneTimeline({
  scenes,
  targetDurationSec,
  bgmAnalysis,
  selectedSceneId,
  activeSceneId,
  onSelectScene,
  onSeekToTime,
  onDuplicateScene,
  onDeleteScene,
  onMoveScene,
  onSnapScenesToBeat,
}: SceneTimelineProps) {
  const totalDur = Math.max(1, getTotalDuration(scenes));
  const selectedIndex = scenes.findIndex((s) => s.id === selectedSceneId);
  const toleranceSec = getDurationToleranceSec(targetDurationSec);
  const withinTarget =
    totalDur >= targetDurationSec - toleranceSec &&
    totalDur <= targetDurationSec + toleranceSec;

  const sceneRanges = useMemo(() => {
    let cursor = 0;
    return scenes.map((s) => {
      const start = cursor;
      const end = cursor + s.durationSec;
      cursor = end;
      return { id: s.id, start, end };
    });
  }, [scenes]);

  return (
    <section
      aria-label="分镜时间轴"
      className="border-t border-white/10 bg-[#0D1017] px-4 py-2.5 space-y-2 shrink-0"
    >
      {/* Timeline Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 text-xs text-slate-400">
          <span className="font-semibold text-slate-200">分镜时间轴</span>
          <span className="font-mono-tabular">
            共 {scenes.length} 镜 ·{' '}
            <span className={withinTarget ? 'text-emerald-300' : 'text-amber-300'}>
              {totalDur.toFixed(1)}s
            </span>{' '}
            / 目标 {targetDurationSec}s
          </span>
          {bgmAnalysis?.dropTimeSec != null && (
            <button
              type="button"
              onClick={() => onSeekToTime(bgmAnalysis.dropTimeSec!)}
              title="点击跳转到自定义 BGM 的情绪高潮爆发点"
              className="inline-flex items-center gap-1 text-[11px] font-mono-tabular text-amber-300 hover:text-amber-200 transition-colors"
            >
              <Zap className="w-3 h-3" aria-hidden="true" />
              <span>BGM 高潮 {bgmAnalysis.dropTimeSec.toFixed(1)}s</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={onSnapScenesToBeat}
            title="按配乐节拍与目标时长自动对齐切点"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-amber-500/12 hover:bg-amber-500/22 border border-amber-400/35 text-xs font-medium text-amber-200 whitespace-nowrap transition-colors"
          >
            <Magnet className="w-3 h-3" aria-hidden="true" />
            <span>节拍对齐</span>
          </button>
          <button
            type="button"
            onClick={() => selectedSceneId && onMoveScene(selectedSceneId, -1)}
            disabled={selectedIndex <= 0}
            aria-label="前移当前分镜"
            className="p-1.5 rounded-md bg-white/[0.05] hover:bg-white/[0.12] text-slate-300 disabled:opacity-35"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => selectedSceneId && onMoveScene(selectedSceneId, 1)}
            disabled={selectedIndex < 0 || selectedIndex >= scenes.length - 1}
            aria-label="后移当前分镜"
            className="p-1.5 rounded-md bg-white/[0.05] hover:bg-white/[0.12] text-slate-300 disabled:opacity-35"
          >
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => selectedSceneId && onDuplicateScene(selectedSceneId)}
            disabled={!selectedSceneId}
            aria-label="复制当前分镜"
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white/[0.05] hover:bg-white/[0.12] text-xs text-slate-300 whitespace-nowrap"
          >
            <Copy className="w-3 h-3" aria-hidden="true" />
            <span>复制</span>
          </button>
          <button
            type="button"
            onClick={() => selectedSceneId && onDeleteScene(selectedSceneId)}
            disabled={scenes.length <= 1 || !selectedSceneId}
            aria-label="删除当前分镜"
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white/[0.05] hover:bg-red-500/20 text-xs text-slate-300 hover:text-red-300 disabled:opacity-35 whitespace-nowrap"
          >
            <Trash2 className="w-3 h-3" aria-hidden="true" />
            <span>删除</span>
          </button>
        </div>
      </div>

      {/* Horizontal Scene Track */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {scenes.map((scene, idx) => {
          const isSelected = scene.id === selectedSceneId;
          const isPlayingCurrent = scene.id === activeSceneId;
          const flexGrow = Math.max(1, Math.round((scene.durationSec / totalDur) * 100));
          const range = sceneRanges[idx];
          const hasDrop =
            bgmAnalysis?.dropTimeSec != null &&
            bgmAnalysis.dropTimeSec >= range.start &&
            bgmAnalysis.dropTimeSec < range.end;
          const needsReview = Boolean(scene.needsVisualReview);

          return (
            <button
              key={scene.id}
              type="button"
              onClick={() => onSelectScene(scene.id)}
              style={{ flex: `${flexGrow} 0 124px` }}
              title={
                needsReview
                  ? '该镜视觉质检未完全通过，建议点击选中并在左侧让 AI 重绘'
                  : scene.headline
              }
              className={`text-left rounded-lg px-3 py-2 border transition-all min-w-[124px] ${
                isSelected
                  ? 'bg-amber-500/12 border-amber-400 text-slate-100'
                  : needsReview
                    ? 'bg-amber-950/25 border-amber-400/50 text-amber-100'
                    : isPlayingCurrent
                      ? 'bg-[#181E2B] border-sky-400/50 text-slate-200'
                      : 'bg-[#131722] border-white/10 hover:border-white/25 text-slate-300'
              }`}
            >
              <div className="flex items-center justify-between gap-1 text-[11px] font-mono-tabular mb-0.5">
                <span
                  className={`inline-flex items-center gap-1 ${
                    isSelected
                      ? 'text-amber-300 font-semibold'
                      : needsReview
                        ? 'text-amber-300'
                        : 'text-slate-400'
                  }`}
                >
                  <span>{String(idx + 1).padStart(2, '0')}</span>
                  {hasDrop && <span>· Drop</span>}
                  {needsReview && (
                    <AlertTriangle
                      className="w-3 h-3 text-amber-400 shrink-0"
                      aria-label="待复核镜头"
                    />
                  )}
                </span>
                <span className="text-slate-500">{scene.durationSec}s</span>
              </div>
              <div className="text-xs font-medium truncate">{scene.headline}</div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
