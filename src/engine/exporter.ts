import { Muxer, ArrayBufferTarget } from 'mp4-muxer';
import { renderOfflineAudioTrack } from './audio';
import { composeCreativeProjectAudio } from '../production/audio/composeCreativeProjectAudio';
import { getResolutionDimensions, getTotalDuration } from './layout';
import { renderProjectFrame } from './renderer';
import type { ExportOptions, VibeProject } from '../types/vibe';

export interface ExportProgress {
  phase: 'preparing' | 'audio' | 'encoding' | 'muxing' | 'done';
  percent: number;
  message: string;
}

export interface ExportResult {
  blob: Blob;
  filename: string;
  mimeType: string;
  format: 'mp4' | 'webm';
  durationSec: number;
  width: number;
  height: number;
}

async function findSupportedAvcCodec(
  width: number,
  height: number,
  bitrate: number,
  framerate: number
): Promise<string | null> {
  const candidates =
    width * height > 1280 * 720
      ? ['avc1.4d002a', 'avc1.64002a', 'avc1.420028']
      : ['avc1.42001f', 'avc1.4d001f', 'avc1.420028'];
  for (const codec of candidates) {
    try {
      const res = await VideoEncoder.isConfigSupported({
        codec,
        width,
        height,
        bitrate,
        framerate,
      });
      if (res.supported) return codec;
    } catch {
      // Try next codec profile
    }
  }
  return null;
}

async function renderCustomAudioLoop(
  buffer: AudioBuffer,
  durationSec: number,
  sampleRate: number,
): Promise<AudioBuffer> {
  const offline = new OfflineAudioContext(2, Math.ceil(durationSec * sampleRate), sampleRate);
  const source = offline.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  source.connect(offline.destination);
  source.start(0);
  return offline.startRendering();
}

async function renderProjectAudio(
  project: VibeProject,
  durationSec: number,
  customAudioBuffer: AudioBuffer | null,
  sampleRate: number,
): Promise<AudioBuffer> {
  if (project.creativeProjectV3) {
    if (customAudioBuffer) return renderCustomAudioLoop(customAudioBuffer, durationSec, sampleRate);
    return composeCreativeProjectAudio(project.creativeProjectV3, sampleRate);
  }
  return renderOfflineAudioTrack(project, durationSec, customAudioBuffer, sampleRate);
}

export async function exportProjectVideo(
  project: VibeProject,
  options: ExportOptions,
  customAudioBuffer: AudioBuffer | null,
  onProgress: (p: ExportProgress) => void,
  signal?: AbortSignal
): Promise<ExportResult> {
  const { width, height } = getResolutionDimensions(options.aspectRatio, options.resolution);
  const filteredScenes =
    options.scope === 'scene' && options.targetSceneId
      ? project.scenes.filter((s) => s.id === options.targetSceneId)
      : project.scenes;
  const effectiveScenes = filteredScenes.length > 0 ? filteredScenes : project.scenes;
  const totalDuration = Math.max(1, getTotalDuration(effectiveScenes));
  const exportProject: VibeProject = {
    ...project,
    aspectRatio: options.aspectRatio,
    scenes: effectiveScenes,
  };
  const bitrate = options.resolution === '1080p' ? 6_000_000 : 3_500_000;

  if (project.creativeProjectV3) {
    const creative = project.creativeProjectV3;
    if (!creative.productionPlan.renderPlan) {
      throw new Error('V3 项目没有可执行的 RenderPlan，不能导出旧版占位画面。');
    }
    if (options.scope === 'scene') {
      throw new Error('V3 工程的音画时间轴是整体编排；请使用完整视频导出。');
    }
    if (options.aspectRatio !== creative.brief.aspectRatio) {
      throw new Error('V3 工程的输出画幅已绑定 Renderer Plan，请回到创作 Brief 调整画幅并重新生成计划。');
    }
    const visualGaps = creative.productionPlan.unresolvedCapabilities.filter(gap => gap.subsystem === 'visual');
    if (visualGaps.length) throw new Error('V3 工程仍有未满足的视觉能力：' + visualGaps.map(gap => gap.capability).join('、'));
    if (options.includeAudio && !customAudioBuffer) {
      const audioGaps = creative.productionPlan.unresolvedCapabilities.filter(gap => gap.subsystem === 'audio');
      if (!creative.productionPlan.composerPlan || audioGaps.length) {
        throw new Error('V3 工程的声音设计尚有未满足能力：' + audioGaps.map(gap => gap.capability).join('、'));
      }
    }
  }

  const canUseWebCodecs =
    typeof window !== 'undefined' &&
    'VideoEncoder' in window &&
    'VideoFrame' in window;

  if (canUseWebCodecs && (!options.includeAudio || ('AudioEncoder' in window && 'AudioData' in window))) {
    const supportedCodec = await findSupportedAvcCodec(width, height, bitrate, options.fps);
    if (supportedCodec) {
      try {
        return await exportViaWebCodecsMp4(
          exportProject,
          options,
          supportedCodec,
          bitrate,
          width,
          height,
          totalDuration,
          customAudioBuffer,
          onProgress,
          signal
        );
      } catch {
        // Fallback gracefully to MediaRecorder WebM
      }
    }
  }

  return await exportViaMediaRecorderWebm(
    exportProject,
    options,
    width,
    height,
    totalDuration,
    customAudioBuffer,
    onProgress,
    signal
  );
}

async function exportViaWebCodecsMp4(
  project: VibeProject,
  options: ExportOptions,
  codec: string,
  bitrate: number,
  width: number,
  height: number,
  totalDuration: number,
  customAudioBuffer: AudioBuffer | null,
  onProgress: (p: ExportProgress) => void,
  signal?: AbortSignal
): Promise<ExportResult> {
  onProgress({ phase: 'preparing', percent: 4, message: '初始化 MP4 编码管线...' });

  const sampleRate = 48000;
  let audioBuffer: AudioBuffer | null = null;
  let hasAudioEncoder = false;

  if (options.includeAudio && 'AudioEncoder' in window && 'AudioData' in window) {
    try {
      const audioSupport = await AudioEncoder.isConfigSupported({
        codec: 'mp4a.40.2',
        numberOfChannels: 2,
        sampleRate,
        bitrate: 128_000,
      });
      if (audioSupport.supported) {
        onProgress({ phase: 'audio', percent: 10, message: '正在合成卡点节奏音轨...' });
        audioBuffer = await renderProjectAudio(project, totalDuration, customAudioBuffer, sampleRate);
        hasAudioEncoder = true;
      }
    } catch (error) {
      // Audio was explicitly requested: do not produce a success-shaped silent MP4.
      if (options.includeAudio) throw error;
      hasAudioEncoder = false;
    }
  }
  if (options.includeAudio && !hasAudioEncoder) {
    throw new Error('当前设备无法为 MP4 编码音频；请改用兼容模式导出，不能静默丢弃音轨。');
  }

  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    video: {
      codec: 'avc',
      width,
      height,
    },
    ...(hasAudioEncoder
      ? {
          audio: {
            codec: 'aac',
            numberOfChannels: 2,
            sampleRate,
          },
        }
      : {}),
    fastStart: 'in-memory',
  });

  const videoEncoder = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: (err) => {
      throw err;
    },
  });

  videoEncoder.configure({
    codec,
    width,
    height,
    bitrate,
    framerate: options.fps,
    latencyMode: 'realtime',
  });

  let audioEncoder: AudioEncoder | null = null;
  if (hasAudioEncoder && audioBuffer) {
    audioEncoder = new AudioEncoder({
      output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
      error: (err) => {
        throw err;
      },
    });
    audioEncoder.configure({
      codec: 'mp4a.40.2',
      numberOfChannels: 2,
      sampleRate,
      bitrate: 128_000,
    });

    // Feed audio in 1024-sample chunks (planar float32)
    const ch0 = audioBuffer.getChannelData(0);
    const ch1 = audioBuffer.numberOfChannels > 1 ? audioBuffer.getChannelData(1) : ch0;
    const chunkSamples = 2048;
    for (let offset = 0; offset < audioBuffer.length; offset += chunkSamples) {
      const len = Math.min(chunkSamples, audioBuffer.length - offset);
      const planar = new Float32Array(len * 2);
      planar.set(ch0.subarray(offset, offset + len), 0);
      planar.set(ch1.subarray(offset, offset + len), len);

      const audioData = new AudioData({
        format: 'f32-planar',
        sampleRate,
        numberOfFrames: len,
        numberOfChannels: 2,
        timestamp: Math.round((offset / sampleRate) * 1_000_000),
        data: planar,
      });
      audioEncoder.encode(audioData);
      audioData.close();
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('无法初始化导出画布上下文');

  const totalFrames = Math.ceil(totalDuration * options.fps);
  const frameDurationUs = Math.round(1_000_000 / options.fps);

  for (let frameIdx = 0; frameIdx < totalFrames; frameIdx++) {
    if (signal?.aborted) {
      videoEncoder.close();
      audioEncoder?.close();
      throw new Error('导出已取消');
    }

    const tSec = frameIdx / options.fps;
    renderProjectFrame(ctx, project, tSec, width, height, { showSafeZones: false });

    const frame = new VideoFrame(canvas, {
      timestamp: frameIdx * frameDurationUs,
      duration: frameDurationUs,
    });
    videoEncoder.encode(frame, { keyFrame: frameIdx % (options.fps * 2) === 0 });
    frame.close();

    while (videoEncoder.encodeQueueSize > 8) {
      if (signal?.aborted) break;
      await new Promise((r) => setTimeout(r, 4));
    }

    if (frameIdx % 10 === 0 || frameIdx === totalFrames - 1) {
      const pct = 15 + Math.round((frameIdx / totalFrames) * 78);
      onProgress({
        phase: 'encoding',
        percent: pct,
        message: `逐帧编码中 (${frameIdx + 1} / ${totalFrames} 帧)...`,
      });
      await new Promise((r) => setTimeout(r, 0));
    }
  }

  onProgress({ phase: 'muxing', percent: 95, message: '正在封装 MP4 文件...' });
  await videoEncoder.flush();
  videoEncoder.close();
  if (audioEncoder) {
    await audioEncoder.flush();
    audioEncoder.close();
  }
  muxer.finalize();

  const blob = new Blob([target.buffer], { type: 'video/mp4' });
  const safeName = (project.title || 'vibe-knowledge').replace(/[^\w\u4e00-\u9fa5-]+/g, '_');

  onProgress({ phase: 'done', percent: 100, message: '导出完成' });
  return {
    blob,
    filename: `${safeName}_${options.aspectRatio.replace(':', 'x')}.mp4`,
    mimeType: 'video/mp4',
    format: 'mp4',
    durationSec: totalDuration,
    width,
    height,
  };
}

async function exportViaMediaRecorderWebm(
  project: VibeProject,
  options: ExportOptions,
  width: number,
  height: number,
  totalDuration: number,
  customAudioBuffer: AudioBuffer | null,
  onProgress: (p: ExportProgress) => void,
  signal?: AbortSignal
): Promise<ExportResult> {
  onProgress({ phase: 'preparing', percent: 5, message: '启动兼容模式 (WebM) 录制导出...' });

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('无法初始化导出画布上下文');

  const stream = canvas.captureStream(options.fps);

  let audioCtx: AudioContext | null = null;
  if (options.includeAudio) {
    try {
      const rendered = await renderProjectAudio(project, totalDuration, customAudioBuffer, 48000);
      audioCtx = new AudioContext({ sampleRate: 48000 });
      const dest = audioCtx.createMediaStreamDestination();
      const src = audioCtx.createBufferSource();
      src.buffer = rendered;
      src.connect(dest);
      src.start();
      dest.stream.getAudioTracks().forEach((track) => stream.addTrack(track));
    } catch (error) {
      // The caller explicitly requested audio; surface the failure instead of silently exporting video-only.
      throw error instanceof Error ? error : new Error('音频流创建失败，未能完成带声音的 WebM 导出。');
    }
  }

  const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
    ? 'video/webm;codecs=vp9'
    : 'video/webm';

  const recorder = new MediaRecorder(stream, {
    mimeType,
    videoBitsPerSecond: options.resolution === '1080p' ? 5_000_000 : 2_800_000,
  });
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  const donePromise = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
    recorder.onerror = () => reject(new Error('视频录制编码失败'));
  });

  recorder.start(100);
  const startPerf = performance.now();

  await new Promise<void>((resolve, reject) => {
    const step = () => {
      if (signal?.aborted) {
        recorder.stop();
        reject(new Error('导出已取消'));
        return;
      }
      const elapsed = (performance.now() - startPerf) / 1000;
      const tSec = Math.min(elapsed, totalDuration);
      renderProjectFrame(ctx, project, tSec, width, height, { showSafeZones: false });

      const pct = Math.min(95, 10 + Math.round((tSec / totalDuration) * 85));
      onProgress({
        phase: 'encoding',
        percent: pct,
        message: `正在实时渲染导出 (${tSec.toFixed(1)}s / ${totalDuration.toFixed(1)}s)...`,
      });

      if (elapsed >= totalDuration) {
        recorder.stop();
        resolve();
      } else {
        requestAnimationFrame(step);
      }
    };
    requestAnimationFrame(step);
  });

  const blob = await donePromise;
  if (audioCtx) {
    await audioCtx.close();
  }
  const safeName = (project.title || 'vibe-knowledge').replace(/[^\w\u4e00-\u9fa5-]+/g, '_');

  onProgress({ phase: 'done', percent: 100, message: '导出完成' });
  return {
    blob,
    filename: `${safeName}_${options.aspectRatio.replace(':', 'x')}.webm`,
    mimeType,
    format: 'webm',
    durationSec: totalDuration,
    width,
    height,
  };
}
