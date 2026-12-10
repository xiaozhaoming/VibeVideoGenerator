import { useEffect, useRef, useState } from 'react';
import { X, Download, Film, CheckCircle2, AlertCircle } from 'lucide-react';
import { exportProjectVideo, type ExportProgress, type ExportResult } from '../engine/exporter';
import { getResolutionDimensions, getTotalDuration } from '../engine/layout';
import { AUDIO_STYLE_PRESETS } from '../engine/audioStyles';
import type { AspectRatio, ExportOptions, VibeProject } from '../types/vibe';

interface ExportModalProps {
  open: boolean;
  project: VibeProject;
  selectedSceneId?: string;
  customAudioBuffer: AudioBuffer | null;
  onClose: () => void;
}

const ASPECTS: AspectRatio[] = ['9:16', '16:9', '3:4', '1:1'];

export function ExportModal({
  open,
  project,
  selectedSceneId,
  customAudioBuffer,
  onClose,
}: ExportModalProps) {
  const [options, setOptions] = useState<ExportOptions>({
    aspectRatio: project.aspectRatio,
    resolution: '1080p',
    fps: 60,
    includeAudio: true,
    scope: 'full',
  });
  const [isExporting, setIsExporting] = useState(false);
  const [progress, setProgress] = useState<ExportProgress | null>(null);
  const [result, setResult] = useState<ExportResult | null>(null);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    // Re-sync on open as well: the dialog used to keep whatever ratio was picked last time,
    // so reopening it after switching the canvas ratio silently exported the stale one.
    if (!open) return;
    setOptions((prev) => ({
      ...prev,
      aspectRatio: project.aspectRatio,
      ...(project.creativeProjectV3 ? { scope: 'full' as const } : {}),
    }));
  }, [open, project.aspectRatio, project.creativeProjectV3?.id]);

  useEffect(() => {
    // Changing any option invalidates the previous render: without this the result panel kept
    // showing the old file, and 下载文件 handed out a clip exported with the previous settings.
    setResult(null);
    setError(null);
    setProgress(null);
    setDownloadUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
  }, [options.aspectRatio, options.resolution, options.fps, options.scope]);

  useEffect(() => {
    return () => {
      if (downloadUrl) URL.revokeObjectURL(downloadUrl);
    };
  }, [downloadUrl]);

  if (!open) return null;

  const isV3Project = Boolean(project.creativeProjectV3);
  const v3Audio = project.creativeProjectV3?.audioSpec;
  const audioDescription = isV3Project
    ? customAudioBuffer
      ? '使用上传的自定义音频覆盖项目声音设计'
      : v3Audio?.arrangement.length
        ? v3Audio.narrativePurpose || v3Audio.brief
        : v3Audio?.foley.length
          ? '本项目无配乐段落，仅包含明确指定的拟音'
          : 'Audio Director 已选择静默表达'
    : customAudioBuffer
      ? '使用你上传的自定义背景音乐 + 切镜拟音'
      : `${(AUDIO_STYLE_PRESETS[project.audioStyleId ?? 'monument-valley'] ?? AUDIO_STYLE_PRESETS['monument-valley']).name} · ${project.bpm} BPM`;
  const dims = getResolutionDimensions(options.aspectRatio, options.resolution);
  const selectedScene = project.scenes.find((s) => s.id === selectedSceneId);
  const totalDur =
    options.scope === 'scene' && selectedScene
      ? selectedScene.durationSec
      : getTotalDuration(project.scenes);

  const handleStartExport = async () => {
    setError(null);
    setResult(null);
    if (downloadUrl) {
      URL.revokeObjectURL(downloadUrl);
      setDownloadUrl(null);
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setIsExporting(true);
    setProgress({ phase: 'preparing', percent: 2, message: '准备导出管线...' });

    try {
      const exported = await exportProjectVideo(
        project,
        { ...options, targetSceneId: selectedSceneId },
        customAudioBuffer,
        (p) => setProgress(p),
        controller.signal
      );
      const url = URL.createObjectURL(exported.blob);
      setDownloadUrl(url);
      setResult(exported);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '视频导出失败';
      setError(msg);
    } finally {
      setIsExporting(false);
      abortRef.current = null;
    }
  };

  const handleClose = () => {
    if (isExporting) {
      abortRef.current?.abort();
    }
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-dialog-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
    >
      <div className="w-full max-w-lg rounded-2xl bg-[#111520] border border-white/15 shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Film className="w-4 h-4 text-amber-400" aria-hidden="true" />
            <h2 id="export-dialog-title" className="font-display text-base font-bold text-slate-100">
              导出成片视频
            </h2>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="关闭导出窗口"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Aspect Ratio */}
          <div>
            <div className="text-xs font-medium text-slate-300 mb-2">输出画面比例</div>
            <div className="grid grid-cols-4 gap-2">
              {ASPECTS.map((ratio) => (
                <button
                  key={ratio}
                  type="button"
                  disabled={isExporting || (isV3Project && ratio !== project.creativeProjectV3?.brief.aspectRatio)}
                  onClick={() => setOptions((o) => ({ ...o, aspectRatio: ratio }))}
                  className={`py-2 rounded-lg border text-xs font-mono-tabular font-semibold transition-colors ${
                    options.aspectRatio === ratio
                      ? 'bg-amber-500 border-amber-400 text-slate-950'
                      : 'bg-[#171C2A] border-white/10 text-slate-300 hover:border-white/25'
                  }`}
                >
                  {ratio}
                </button>
              ))}
            </div>
            {isV3Project && (
              <p className="mt-2 text-[11px] text-slate-500">V3 项目的画幅已绑定 Renderer Plan；如需换画幅，请回到创作 Brief 修改后重新生成计划。</p>
            )}
          </div>

          {/* Resolution & FPS */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="text-xs font-medium text-slate-300 mb-2">分辨率</div>
              <div className="grid grid-cols-2 gap-2">
                {(['1080p', '720p'] as const).map((res) => (
                  <button
                    key={res}
                    type="button"
                    disabled={isExporting}
                    onClick={() => setOptions((o) => ({ ...o, resolution: res }))}
                    className={`py-2 rounded-lg border text-xs font-mono-tabular font-medium ${
                      options.resolution === res
                        ? 'bg-white/15 border-amber-400/70 text-white'
                        : 'bg-[#171C2A] border-white/10 text-slate-400'
                    }`}
                  >
                    {res}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="text-xs font-medium text-slate-300 mb-2">帧率</div>
              <div className="grid grid-cols-2 gap-2">
                {([60, 30] as const).map((fps) => (
                  <button
                    key={fps}
                    type="button"
                    disabled={isExporting}
                    onClick={() => setOptions((o) => ({ ...o, fps }))}
                    className={`py-2 rounded-lg border text-xs font-mono-tabular font-medium ${
                      options.fps === fps
                        ? 'bg-white/15 border-amber-400/70 text-white'
                        : 'bg-[#171C2A] border-white/10 text-slate-400'
                    }`}
                  >
                    {fps} fps
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Scope Toggle (Full Video vs Selected Scene) */}
          {selectedScene && !isV3Project && (
            <div>
              <div className="text-xs font-medium text-slate-300 mb-2">导出范围</div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={isExporting}
                  onClick={() => setOptions((o) => ({ ...o, scope: 'full' }))}
                  className={`py-2 px-3 rounded-lg border text-xs font-medium ${
                    options.scope !== 'scene'
                      ? 'bg-white/15 border-amber-400/70 text-white'
                      : 'bg-[#171C2A] border-white/10 text-slate-400'
                  }`}
                >
                  完整视频 ({getTotalDuration(project.scenes).toFixed(1)}s)
                </button>
                <button
                  type="button"
                  disabled={isExporting}
                  onClick={() => setOptions((o) => ({ ...o, scope: 'scene' }))}
                  className={`py-2 px-3 rounded-lg border text-xs font-medium truncate ${
                    options.scope === 'scene'
                      ? 'bg-white/15 border-amber-400/70 text-white'
                      : 'bg-[#171C2A] border-white/10 text-slate-400'
                  }`}
                >
                  仅当前选中镜 ({selectedScene.durationSec}s)
                </button>
              </div>
            </div>
          )}

          {/* Audio Toggle */}
          <label className="flex items-center justify-between p-3 rounded-lg bg-[#171C2A] border border-white/10 cursor-pointer">
            <div>
              <div className="text-xs font-medium text-slate-200">包含本项目声音设计</div>
              <div className="text-[11px] text-slate-400">{audioDescription}</div>
            </div>
            <input
              type="checkbox"
              checked={options.includeAudio}
              disabled={isExporting}
              onChange={(e) => setOptions((o) => ({ ...o, includeAudio: e.target.checked }))}
              className="w-4 h-4 accent-amber-500"
            />
          </label>

          {/* Spec summary */}
          <div className="text-xs text-slate-400 font-mono-tabular flex items-center justify-between px-1">
            <span>
              画幅: {dims.width}×{dims.height}
            </span>
            <span>时长: {totalDur.toFixed(1)}s</span>
            <span>共 {Math.ceil(totalDur * options.fps)} 帧</span>
          </div>

          {/* Progress or Result */}
          {progress && (
            <div className="space-y-2 p-3 rounded-lg bg-[#0B0D12] border border-white/10">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-300">{progress.message}</span>
                <span className="font-mono-tabular text-amber-400">{progress.percent}%</span>
              </div>
              <div className="w-full h-2 rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-amber-500 transition-all duration-150"
                  style={{ width: `${progress.percent}%` }}
                />
              </div>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-red-950/60 border border-red-500/40 text-xs text-red-200 flex items-center gap-2"
            >
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {result && downloadUrl && (
            <div className="p-3.5 rounded-lg bg-emerald-950/40 border border-emerald-500/35 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-emerald-200 truncate">
                    {result.filename}
                  </div>
                  <div className="text-[11px] font-mono-tabular text-emerald-300/80">
                    {result.format.toUpperCase()} · {(result.blob.size / (1024 * 1024)).toFixed(2)} MB
                  </div>
                </div>
              </div>
              <a
                href={downloadUrl}
                download={result.filename}
                className="px-3.5 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                <span>下载文件</span>
              </a>
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-white/10 bg-[#0D1017] flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={handleClose}
            className="px-4 py-2 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-xs font-medium text-slate-300"
          >
            {isExporting ? '取消导出' : '关闭'}
          </button>
          <button
            type="button"
            disabled={isExporting}
            onClick={() => void handleStartExport()}
            className="px-5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <Film className="w-3.5 h-3.5" />
            <span>{isExporting ? '渲染编码中...' : result ? '重新导出' : '开始合成导出'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
