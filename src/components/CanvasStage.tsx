import { useEffect, useRef } from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  Volume2,
  VolumeX,
  ShieldAlert,
  Music,
  X,
  SlidersHorizontal,
} from 'lucide-react';
import { formatTimecode, getResolutionDimensions } from '../engine/layout';
import { renderProjectFrame } from '../engine/renderer';
import type { AspectRatio, BgmAnalysis, VibeProject } from '../types/vibe';

interface CanvasStageProps {
  project: VibeProject;
  currentTime: number;
  totalDuration: number;
  isPlaying: boolean;
  showSafeZones: boolean;
  isMuted: boolean;
  drawerOpen: boolean;
  highlightPulse?: boolean;
  bgmAnalysis: BgmAnalysis | null;
  onTogglePlay: () => void;
  onSeek: (timeSec: number) => void;
  onChangeAspectRatio: (ratio: AspectRatio) => void;
  onToggleSafeZones: () => void;
  onToggleDrawer: () => void;
  onToggleMute: () => void;
  onUploadAudio: (file: File) => void;
  onClearAudio: () => void;
}

const RATIOS: Array<{ value: AspectRatio; label: string }> = [
  { value: '9:16', label: '9:16' },
  { value: '16:9', label: '16:9' },
  { value: '3:4', label: '3:4' },
  { value: '1:1', label: '1:1' },
];

export function CanvasStage({
  project,
  currentTime,
  totalDuration,
  isPlaying,
  showSafeZones,
  isMuted,
  drawerOpen,
  highlightPulse = false,
  bgmAnalysis,
  onTogglePlay,
  onSeek,
  onChangeAspectRatio,
  onToggleSafeZones,
  onToggleDrawer,
  onToggleMute,
  onUploadAudio,
  onClearAudio,
}: CanvasStageProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dims = getResolutionDimensions(project.aspectRatio, '720p');
    if (canvas.width !== dims.width || canvas.height !== dims.height) {
      canvas.width = dims.width;
      canvas.height = dims.height;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    renderProjectFrame(ctx, project, currentTime, canvas.width, canvas.height, {
      showSafeZones,
    });
  }, [project, currentTime, showSafeZones]);

  const aspectStyle =
    project.aspectRatio === '16:9'
      ? 'aspect-video w-[min(100cqw,calc(100cqh*16/9))]'
      : project.aspectRatio === '9:16'
        ? 'aspect-[9/16] w-[min(100cqw,calc(100cqh*9/16))]'
        : project.aspectRatio === '3:4'
          ? 'aspect-[3/4] w-[min(100cqw,calc(100cqh*3/4))]'
          : 'aspect-square w-[min(100cqw,100cqh)]';

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-[#080A0F]">
      {/* Stage Toolbar */}
      <div className="px-4 py-2 border-b border-white/10 bg-[#0E1118] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <h1 className="font-display text-sm font-semibold text-slate-100 truncate max-w-[260px]">
            {project.title}
          </h1>
          <span className="text-xs text-slate-500 font-mono-tabular whitespace-nowrap">
            {project.bpm} BPM
          </span>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div
            role="group"
            aria-label="画面比例切换"
            className="flex items-center gap-0.5 p-0.5 rounded-lg bg-[#151A24] border border-white/10"
          >
            {RATIOS.map((r) => (
              <button
                key={r.value}
                type="button"
                onClick={() => onChangeAspectRatio(r.value)}
                className={`px-2 py-1 rounded-md text-xs font-mono-tabular font-medium transition-colors whitespace-nowrap shrink-0 ${
                  project.aspectRatio === r.value
                    ? 'bg-amber-500 text-slate-950 font-semibold'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onToggleSafeZones}
            aria-pressed={showSafeZones}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              showSafeZones
                ? 'bg-amber-500/15 border-amber-400/50 text-amber-300'
                : 'bg-[#151A24] border-white/10 text-slate-400 hover:text-slate-200'
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
            <span>安全区</span>
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept="audio/*"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onUploadAudio(file);
              e.target.value = '';
            }}
          />
          {bgmAnalysis ? (
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#151A24] border border-amber-400/30 text-xs text-slate-200 max-w-[200px]">
              <Music className="w-3.5 h-3.5 text-amber-400 shrink-0" aria-hidden="true" />
              <span className="truncate">{bgmAnalysis.name}</span>
              {bgmAnalysis.dropTimeSec !== null && (
                <span className="text-[11px] font-mono-tabular text-amber-300 shrink-0">
                  {bgmAnalysis.dropTimeSec.toFixed(1)}s
                </span>
              )}
              <button
                type="button"
                onClick={onClearAudio}
                aria-label="移除自定义背景音乐"
                className="text-slate-400 hover:text-white shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#151A24] border border-white/10 text-xs text-slate-300 hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              <Music className="w-3.5 h-3.5" aria-hidden="true" />
              <span>自定义 BGM</span>
            </button>
          )}

          <button
            type="button"
            onClick={onToggleDrawer}
            aria-pressed={drawerOpen}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              drawerOpen
                ? 'bg-amber-500/15 border-amber-400/50 text-amber-300'
                : 'bg-[#151A24] border-white/10 text-slate-200 hover:text-white hover:border-white/25'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
            <span>精修 / 发布</span>
          </button>
        </div>
      </div>

      {/* Maximized Responsive Canvas Viewport */}
      <div className="h-[48vh] min-h-[280px] lg:h-auto lg:flex-1 flex items-center justify-center p-2 lg:p-3 overflow-hidden [container-type:size]">
        <canvas
          ref={canvasRef}
          data-testid="studio-preview-canvas"
          data-aspect-ratio={project.aspectRatio}
          className={`${aspectStyle} rounded-xl border shadow-2xl bg-black transition-all duration-300 ${
            highlightPulse
              ? 'border-amber-400 ring-2 ring-amber-400/40'
              : 'border-white/12'
          }`}
        />
      </div>

      {/* Transport & Scrubber Bar */}
      <div className="px-4 py-2 border-t border-white/10 bg-[#0E1118] flex items-center gap-3">
        <button
          type="button"
          onClick={onTogglePlay}
          aria-label={isPlaying ? '暂停预览' : '播放预览'}
          className="w-9 h-9 rounded-lg bg-amber-500 hover:bg-amber-400 active:scale-[0.96] text-slate-950 flex items-center justify-center transition-all shrink-0"
        >
          {isPlaying ? (
            <Pause className="w-4 h-4 fill-current" aria-hidden="true" />
          ) : (
            <Play className="w-4 h-4 fill-current ml-0.5" aria-hidden="true" />
          )}
        </button>

        <button
          type="button"
          onClick={() => onSeek(0)}
          aria-label="回到开头"
          className="w-8 h-8 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-slate-300 flex items-center justify-center transition-colors shrink-0"
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
        </button>

        <span className="text-xs font-mono-tabular text-slate-300 whitespace-nowrap shrink-0">
          {formatTimecode(currentTime)} / {formatTimecode(totalDuration)}
        </span>

        <input
          type="range"
          min={0}
          max={Math.max(1, totalDuration)}
          step={0.05}
          value={Math.min(currentTime, totalDuration)}
          onChange={(e) => onSeek(Number(e.target.value))}
          aria-label="视频播放进度条"
          className="flex-1 accent-amber-500 cursor-pointer h-1.5 bg-white/10 rounded-lg"
        />

        <button
          type="button"
          onClick={onToggleMute}
          aria-label={isMuted ? '开启配乐声音' : '静音'}
          className="w-8 h-8 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-slate-300 flex items-center justify-center transition-colors shrink-0"
        >
          {isMuted ? (
            <VolumeX className="w-4 h-4 text-slate-500" aria-hidden="true" />
          ) : (
            <Volume2 className="w-4 h-4 text-amber-400" aria-hidden="true" />
          )}
        </button>
      </div>
    </div>
  );
}
