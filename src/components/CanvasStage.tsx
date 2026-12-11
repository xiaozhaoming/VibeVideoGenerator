import { useEffect, useMemo, useRef, useState } from 'react';
import { Player, type PlayerRef } from '@remotion/player';
import {
  Play,
  Pause,
  RotateCcw,
  Volume2,
  VolumeX,
  ShieldAlert,
  SlidersHorizontal,
  Music,
  Sparkles,
  Loader2,
  Upload,
  Trash2,
  X,
} from 'lucide-react';
import { AUDIO_STYLE_LIST, AUDIO_STYLE_PRESETS } from '../engine/audioStyles';
import { formatTimecode, getResolutionDimensions } from '../engine/layout';
import { preloadProjectMedia } from '../engine/svgLayer';
import {
  REMOTION_FPS,
  VibeRemotionComposition,
  calculateProjectDurationInFrames,
} from '../remotion/VibeRemotionComposition';
import type { AspectRatio, AudioStyleId, VibeProject } from '../types/vibe';

const ASPECT_RATIOS: Array<{ value: AspectRatio; label: string }> = [
  { value: '9:16', label: '9:16' },
  { value: '16:9', label: '16:9' },
  { value: '3:4', label: '3:4' },
  { value: '1:1', label: '1:1' },
];

interface CanvasStageProps {
  project: VibeProject;
  currentTime: number;
  totalDuration: number;
  isPlaying: boolean;
  showSafeZones: boolean;
  isMuted: boolean;
  audioVolume: number;
  auditioningStyleId: AudioStyleId | null;
  isAuditioningCustomScore: boolean;
  isComposingScore: boolean;
  drawerOpen: boolean;
  highlightPulse?: boolean;
  onTogglePlay: () => void;
  onSeek: (timeSec: number) => void;
  onChangeAspectRatio: (ratio: AspectRatio) => void;
  onToggleSafeZones: () => void;
  onToggleDrawer: () => void;
  onToggleMute: () => void;
  onChangeAudioVolume: (volume: number) => void;
  onChangeBpm: (bpm: number) => void;
  onChangeAudioStyle: (styleId: AudioStyleId) => void;
  onAuditionAudioStyle: (styleId: AudioStyleId) => void;
  onAuditionCustomScore: () => void;
  onRecomposeScore: () => void;
  onUploadBgm: (file: File) => void;
  onClearBgm: () => void;
}

export function CanvasStage({
  project,
  currentTime,
  totalDuration,
  isPlaying,
  showSafeZones,
  isMuted,
  audioVolume,
  auditioningStyleId,
  isAuditioningCustomScore,
  isComposingScore,
  drawerOpen,
  highlightPulse = false,
  onTogglePlay,
  onSeek,
  onChangeAspectRatio,
  onToggleSafeZones,
  onToggleDrawer,
  onToggleMute,
  onChangeAudioVolume,
  onChangeBpm,
  onChangeAudioStyle,
  onAuditionAudioStyle,
  onAuditionCustomScore,
  onRecomposeScore,
  onUploadBgm,
  onClearBgm,
}: CanvasStageProps) {
  const playerRef = useRef<PlayerRef | null>(null);
  const lastSyncedFrameRef = useRef<number>(-1);
  const bgmInputRef = useRef<HTMLInputElement | null>(null);
  const musicPopoverRef = useRef<HTMLDivElement | null>(null);
  const [musicOpen, setMusicOpen] = useState(false);

  // Close music popover when clicking outside
  useEffect(() => {
    if (!musicOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (musicPopoverRef.current && !musicPopoverRef.current.contains(e.target as Node)) {
        setMusicOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [musicOpen]);

  // Eagerly pre-decode any fallback scene SVGs and custom backdrops when project updates
  useEffect(() => {
    void preloadProjectMedia(project);
  }, [project]);

  const dims = useMemo(
    () => getResolutionDimensions(project.aspectRatio, '720p'),
    [project.aspectRatio]
  );

  const durationInFrames = useMemo(
    () => calculateProjectDurationInFrames(project, REMOTION_FPS),
    [project]
  );

  const targetFrame = Math.min(
    Math.max(0, durationInFrames - 1),
    Math.max(0, Math.round(currentTime * REMOTION_FPS))
  );

  const playerInputProps = useMemo(
    () => ({
      project,
      showSafeZones,
      audioUrl: null,
      audioVolume: isMuted ? 0 : audioVolume,
    }),
    [project, showSafeZones, isMuted, audioVolume]
  );

  // Keep Remotion Player deterministically frame-locked to App's beat-synced playhead & VibeAudioEngine
  useEffect(() => {
    const player = playerRef.current;
    if (!player) return;
    if (lastSyncedFrameRef.current !== targetFrame) {
      lastSyncedFrameRef.current = targetFrame;
      player.seekTo(targetFrame);
    }
  }, [targetFrame, project.aspectRatio, durationInFrames]);

  const aspectStyle =
    project.aspectRatio === '16:9'
      ? 'aspect-video w-[min(100cqw,calc(100cqh*16/9))]'
      : project.aspectRatio === '9:16'
        ? 'aspect-[9/16] w-[min(100cqw,calc(100cqh*9/16))]'
        : project.aspectRatio === '3:4'
          ? 'aspect-[3/4] w-[min(100cqw,calc(100cqh*3/4))]'
          : 'aspect-square w-[min(100cqw,100cqh)]';

  const activeAudioStyleId: AudioStyleId = project.audioStyleId ?? 'monument-valley';
  const activePreset =
    AUDIO_STYLE_PRESETS[activeAudioStyleId] ?? AUDIO_STYLE_PRESETS['monument-valley'];
  const activeMusicLabel = project.bgmAnalysis
    ? project.bgmAnalysis.name
    : project.customScore
      ? `原创《${project.customScore.title}》`
      : activePreset.name.split('·')[0].trim();
  const isAuditioningAny = isAuditioningCustomScore || auditioningStyleId !== null;

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-[#080A0F]">
      {/* Stage Toolbar: Title + Live Aspect Ratio Switcher + Safe Zone + Drawer */}
      <div className="px-4 py-2 border-b border-white/10 bg-[#0E1118] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <h1 className="font-display text-sm font-semibold text-slate-100 truncate max-w-[260px] xl:max-w-[340px]">
            {project.title}
          </h1>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Restored Live Aspect Ratio Switcher (Step 3 Preview & Layout Sync) */}
          <div
            role="group"
            aria-label="预览画幅比例切换"
            data-testid="stage-aspect-ratio-switcher"
            className="inline-flex items-center p-0.5 rounded-lg bg-[#151A24] border border-white/10 shrink-0"
          >
            {ASPECT_RATIOS.map((r) => {
              const active = project.aspectRatio === r.value;
              return (
                <button
                  key={r.value}
                  type="button"
                  onClick={() => onChangeAspectRatio(r.value)}
                  aria-pressed={active}
                  data-testid={`ratio-btn-${r.value}`}
                  className={`px-2 py-1 rounded-md text-[11px] font-mono-tabular transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-amber-500 text-slate-950 font-semibold'
                      : 'text-slate-400 hover:text-slate-100'
                  }`}
                >
                  {r.label}
                </button>
              );
            })}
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

      {/* Maximized Responsive Remotion Player Viewport */}
      <div className="h-[48vh] min-h-[280px] lg:h-auto lg:flex-1 flex items-center justify-center p-2 lg:p-3 overflow-hidden [container-type:size]">
        <div
          data-testid="studio-preview-canvas"
          data-aspect-ratio={project.aspectRatio}
          className={`${aspectStyle} rounded-xl border shadow-2xl bg-black overflow-hidden transition-all duration-300 ${
            highlightPulse
              ? 'border-amber-400 ring-2 ring-amber-400/40'
              : 'border-white/12'
          }`}
        >
          <Player
            key={`${project.id}-${project.aspectRatio}`}
            ref={playerRef}
            component={VibeRemotionComposition}
            inputProps={playerInputProps}
            durationInFrames={durationInFrames}
            fps={REMOTION_FPS}
            compositionWidth={dims.width}
            compositionHeight={dims.height}
            initialFrame={targetFrame}
            controls={false}
            clickToPlay={false}
            loop={false}
            acknowledgeRemotionLicense
            style={{ width: '100%', height: '100%' }}
          />
        </div>
      </div>

      {/* Transport, Scrubber & Always-Accessible Music Controller Bar */}
      <div className="px-4 py-2 border-t border-white/10 bg-[#0E1118] flex items-center gap-2.5">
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
          className="flex-1 min-w-[60px] accent-amber-500 cursor-pointer h-1.5 bg-white/10 rounded-lg"
        />

        {/* Quick Inline Volume Control */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={isMuted ? '开启配乐声音' : '静音'}
            className="w-8 h-8 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-slate-300 flex items-center justify-center transition-colors shrink-0"
          >
            {isMuted || audioVolume === 0 ? (
              <VolumeX className="w-4 h-4 text-slate-500" aria-hidden="true" />
            ) : (
              <Volume2 className="w-4 h-4 text-amber-400" aria-hidden="true" />
            )}
          </button>
          <input
            type="range"
            min={0}
            max={1}
            step={0.02}
            value={isMuted ? 0 : audioVolume}
            onChange={(e) => onChangeAudioVolume(Number(e.target.value))}
            aria-label="配乐音量"
            className="hidden md:block w-16 accent-amber-500 cursor-pointer h-1 bg-white/15 rounded-lg"
          />
        </div>

        {/* Dedicated Music Controller Trigger & Popover */}
        <div ref={musicPopoverRef} className="relative shrink-0">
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

          <button
            type="button"
            data-testid="music-controller-btn"
            onClick={() => setMusicOpen((prev) => !prev)}
            aria-expanded={musicOpen}
            className={`h-8 px-2.5 rounded-lg border text-xs inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              musicOpen || isAuditioningAny
                ? 'bg-amber-500/15 border-amber-400/55 text-amber-200'
                : 'bg-[#151A24] border-white/10 text-slate-200 hover:border-white/25'
            }`}
          >
            <Music className="w-3.5 h-3.5 text-amber-400 shrink-0" aria-hidden="true" />
            <span className="max-w-[110px] truncate">{activeMusicLabel}</span>
            <span className="text-[10px] font-mono-tabular text-slate-400 hidden sm:inline">
              {project.bpm} BPM
            </span>
          </button>

          {musicOpen && (
            <div
              data-testid="music-controller-popover"
              role="dialog"
              aria-label="配乐与节奏控制器"
              className="absolute bottom-full right-0 mb-2.5 w-[332px] max-w-[92vw] rounded-2xl bg-[#111520] border border-white/15 shadow-2xl shadow-black/75 p-4 space-y-3.5 z-40"
            >
              {/* Header */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-100">
                  <Music className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                  <span>配乐与节奏控制器</span>
                </div>
                <button
                  type="button"
                  onClick={() => setMusicOpen(false)}
                  aria-label="关闭配乐控制器"
                  className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-white/10"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Active Track + Audition */}
              <div className="rounded-xl bg-[#0A0D14] border border-white/[0.08] p-2.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[10px] text-slate-500">
                      {project.bgmAnalysis
                        ? '已锁定自定义 BGM'
                        : project.customScore
                          ? 'AI 原创多乐章配乐'
                          : '电影合成器预设配乐'}
                    </div>
                    <div className="text-xs font-medium text-slate-100 truncate">
                      {activeMusicLabel}
                    </div>
                  </div>
                  {project.bgmAnalysis ? (
                    <button
                      type="button"
                      onClick={onClearBgm}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-rose-500/15 hover:bg-rose-500/25 text-[11px] text-rose-200 shrink-0"
                    >
                      <Trash2 className="w-3 h-3" aria-hidden="true" />
                      <span>移除</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        project.customScore
                          ? onAuditionCustomScore()
                          : onAuditionAudioStyle(activeAudioStyleId)
                      }
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium shrink-0 transition-colors ${
                        isAuditioningAny
                          ? 'bg-amber-500 text-slate-950'
                          : 'bg-white/[0.08] hover:bg-white/[0.15] text-slate-100'
                      }`}
                    >
                      {isAuditioningAny ? (
                        <>
                          <Pause className="w-3 h-3 fill-current" aria-hidden="true" />
                          <span>停止试听</span>
                        </>
                      ) : (
                        <>
                          <Play className="w-3 h-3 fill-current" aria-hidden="true" />
                          <span>试听</span>
                        </>
                      )}
                    </button>
                  )}
                </div>

                {/* Volume Slider */}
                <div className="space-y-1 pt-1 border-t border-white/[0.06]">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-400">配乐音量</span>
                    <span className="font-mono-tabular text-slate-200">
                      {isMuted ? '静音' : `${Math.round(audioVolume * 100)}%`}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.02}
                    value={isMuted ? 0 : audioVolume}
                    onChange={(e) => onChangeAudioVolume(Number(e.target.value))}
                    className="w-full accent-amber-500 cursor-pointer h-1.5"
                  />
                </div>

                {/* BPM Slider */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-400">
                      节拍速度{project.bgmAnalysis ? '（由 BGM 锁定）' : ''}
                    </span>
                    <span className="font-mono-tabular text-amber-300">{project.bpm} BPM</span>
                  </div>
                  <input
                    type="range"
                    min={72}
                    max={144}
                    step={2}
                    disabled={Boolean(project.bgmAnalysis)}
                    value={project.bpm}
                    onChange={(e) => onChangeBpm(Number(e.target.value))}
                    className="w-full accent-amber-500 cursor-pointer h-1.5 disabled:opacity-40"
                  />
                </div>
              </div>

              {/* 4 Cinema Style Presets */}
              {!project.bgmAnalysis && (
                <div className="space-y-1.5">
                  <div className="text-[11px] text-slate-400">快速切换配乐风格</div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {AUDIO_STYLE_LIST.map((preset) => {
                      const isActive = !project.customScore && activeAudioStyleId === preset.id;
                      const isAud = auditioningStyleId === preset.id;
                      return (
                        <div
                          key={preset.id}
                          className={`flex items-center justify-between gap-1 rounded-lg border px-2 py-1.5 transition-colors ${
                            isActive
                              ? 'bg-amber-500/12 border-amber-400/50 text-amber-100'
                              : 'bg-[#0A0D14] border-white/[0.08] text-slate-300 hover:border-white/20'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => onChangeAudioStyle(preset.id)}
                            className="text-left text-[11px] font-medium truncate flex-1"
                          >
                            {preset.name.split('·')[0].trim()}
                          </button>
                          <button
                            type="button"
                            onClick={() => onAuditionAudioStyle(preset.id)}
                            aria-label={`试听${preset.name}`}
                            className={`p-1 rounded shrink-0 transition-colors ${
                              isAud
                                ? 'bg-amber-500 text-slate-950'
                                : 'text-slate-400 hover:text-white hover:bg-white/10'
                            }`}
                          >
                            {isAud ? (
                              <Pause className="w-2.5 h-2.5 fill-current" />
                            ) : (
                              <Play className="w-2.5 h-2.5 fill-current" />
                            )}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Bottom Actions: AI Recompose + Upload Custom BGM */}
              <div className="grid grid-cols-2 gap-2 pt-0.5">
                <button
                  type="button"
                  disabled={isComposingScore || Boolean(project.bgmAnalysis)}
                  onClick={onRecomposeScore}
                  className="py-2 px-2.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 text-[11px] font-medium text-amber-200 inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-40"
                >
                  {isComposingScore ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>{isComposingScore ? '谱曲中...' : 'AI 重新作曲'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => bgmInputRef.current?.click()}
                  className="py-2 px-2.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-[11px] font-medium text-slate-200 inline-flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{project.bgmAnalysis ? '更换 BGM' : '上传 BGM'}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
