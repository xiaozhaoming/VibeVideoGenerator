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
  Maximize2,
  Minimize2,
} from 'lucide-react';
import { formatTimecode, getResolutionDimensions } from '../engine/layout';
import { renderProjectFrame } from '../engine/renderer';
import type { AspectRatio, VibeProject } from '../types/vibe';

interface CanvasStageProps {
  project: VibeProject;
  currentTime: number;
  totalDuration: number;
  isPlaying: boolean;
  showSafeZones: boolean;
  isExpanded?: boolean;
  isMuted: boolean;
  customAudioName: string | null;
  onTogglePlay: () => void;
  onSeek: (timeSec: number) => void;
  onChangeAspectRatio: (ratio: AspectRatio) => void;
  onToggleSafeZones: () => void;
  onToggleExpand?: () => void;
  onToggleMute: () => void;
  onUploadAudio: (file: File) => void;
  onClearAudio: () => void;
}

const RATIOS: Array<{ value: AspectRatio; label: string }> = [
  { value: '16:9', label: '16:9' },
  { value: '9:16', label: '9:16' },
  { value: '3:4', label: '3:4' },
  { value: '1:1', label: '1:1' },
];

export function CanvasStage({
  project,
  currentTime,
  totalDuration,
  isPlaying,
  showSafeZones,
  isExpanded = false,
  isMuted,
  customAudioName,
  onTogglePlay,
  onSeek,
  onChangeAspectRatio,
  onToggleSafeZones,
  onToggleExpand,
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
      <div className="px-3.5 py-1.5 border-b border-white/10 bg-[#0E1118] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <h1 className="font-display text-sm font-semibold text-slate-100 truncate max-w-[220px]">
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
            className="flex items-center gap-1 p-0.5 rounded-lg bg-[#151A24] border border-white/10"
          >
            {RATIOS.map((r) => (
              <button
                key={r.value}
                type="button"
                onClick={() => onChangeAspectRatio(r.value)}
                className={`px-2.5 py-1 rounded-md text-xs font-mono-tabular font-medium transition-colors whitespace-nowrap shrink-0 ${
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
          {customAudioName ? (
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#151A24] border border-white/10 text-xs text-slate-200 max-w-[160px]">
              <Music className="w-3.5 h-3.5 text-amber-400 shrink-0" aria-hidden="true" />
              <span className="truncate">{customAudioName}</span>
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
          {onToggleExpand && (
            <button
              type="button"
              onClick={onToggleExpand}
              aria-pressed={isExpanded}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                isExpanded
                  ? 'bg-amber-500/15 border-amber-400/50 text-amber-300'
                  : 'bg-[#151A24] border-white/10 text-slate-300 hover:text-white'
              }`}
            >
              {isExpanded ? (
                <Minimize2 className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{isExpanded ? '恢复三栏' : '放大预览'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Centered Responsive Full-Utilization Canvas Viewport */}
      <div className="h-[50vh] min-h-[280px] lg:h-auto lg:flex-1 flex items-center justify-center p-1 lg:p-1.5 overflow-hidden [container-type:size]">
        <canvas
          ref={canvasRef}
          data-testid="studio-preview-canvas"
          data-aspect-ratio={project.aspectRatio}
          className={`${aspectStyle} rounded-lg border border-white/12 shadow-2xl bg-black`}
        />
      </div>

      {/* Transport & Scrubber Bar */}
      <div className="px-3.5 py-1.5 border-t border-white/10 bg-[#0E1118] flex items-center gap-3">
        <button
          type="button"
          onClick={onTogglePlay}
          aria-label={isPlaying ? '暂停预览' : '播放预览'}
          className="w-9 h-9 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 flex items-center justify-center transition-colors shrink-0"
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
          aria-label={isMuted ? '开启节奏音效' : '静音'}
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
