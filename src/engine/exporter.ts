import { Muxer, ArrayBufferTarget } from 'mp4-muxer';
import { canRenderMediaOnWeb, renderMediaOnWeb } from '@remotion/web-renderer';
import { renderOfflineAudioTrack } from './audio';
import { getResolutionDimensions, getTotalDuration } from './layout';
import { renderProjectFrame } from './renderer';
import { preloadProjectMedia } from './svgLayer';
import {
  VibeRemotionComposition,
  calculateProjectDurationInFrames,
} from '../remotion/VibeRemotionComposition';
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
  engine?: 'remotion-web-renderer' | 'webcodecs-canvas' | 'mediarecorder-webm';
}

/**
 * Encodes an AudioBuffer into a standard 16-bit PCM WAV Blob so @remotion/web-renderer
 * can mux our offline-synthesized cinema score, BGM, and AI voiceover cleanly via <Audio>.
 */
function audioBufferToWavBlob(buffer: AudioBuffer): Blob {
  const numChannels = Math.min(2, buffer.numberOfChannels);
  const sampleRate = buffer.sampleRate;
  const numFrames = buffer.length;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = numFrames * blockAlign;
  const arrayBuffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(arrayBuffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  const channels: Float32Array[] = [];
  for (let c = 0; c < numChannels; c++) {
    channels.push(buffer.getChannelData(c));
  }

  let offset = 44;
  for (let i = 0; i < numFrames; i++) {
    for (let c = 0; c < numChannels; c++) {
      const sample = Math.max(-1, Math.min(1, channels[c][i]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }

  return new Blob([arrayBuffer], { type: 'audio/wav' });
}

async function exportViaRemotionWebRenderer(
  project: VibeProject,
  options: ExportOptions,
  bitrate: number,
  width: number,
  height: number,
  totalDuration: number,
  customAudioBuffer: AudioBuffer | null,
  onProgress: (p: ExportProgress) => void,
  signal?: AbortSignal
): Promise<ExportResult> {
  onProgress({
    phase: 'preparing',
    percent: 4,
    message: '等待字体加载并初始化 Remotion WebCodecs 直出引擎...',
  });

  if (typeof document !== 'undefined' && 'fonts' in document) {
    try {
      await document.fonts.ready;
    } catch {
      // continue
    }
  }

  await preloadProjectMedia(project);

  const support = await canRenderMediaOnWeb({
    width,
    height,
    container: 'mp4',
    muted: !options.includeAudio,
  });

  if (!support.canRender) {
    const issueMsg = support.issues.map((i) => i.message).join('; ');
    throw new Error(`Remotion Web Renderer 不可用: ${issueMsg}`);
  }

  let audioUrl: string | null = null;
  if (options.includeAudio) {
    onProgress({ phase: 'audio', percent: 10, message: '正在离线合成配乐与旁白 WAV 音轨...' });
    const renderedAudio = await renderOfflineAudioTrack(project, totalDuration, customAudioBuffer, 48000);
    const wavBlob = audioBufferToWavBlob(renderedAudio);
    audioUrl = URL.createObjectURL(wavBlob);
  }

  const durationInFrames = calculateProjectDurationInFrames(project, options.fps);
  const inputProps = {
    project,
    showSafeZones: false,
    audioUrl,
    audioVolume: 1,
  };

  try {
    onProgress({
      phase: 'encoding',
      percent: 16,
      message: `Remotion Web Renderer 正在逐帧渲染 3D/2D 合成 (${durationInFrames} 帧)...`,
    });

    const renderResult = await renderMediaOnWeb({
      composition: {
        id: 'vibeframe-video',
        component: VibeRemotionComposition,
        durationInFrames,
        fps: options.fps,
        width,
        height,
        defaultProps: inputProps,
      },
      inputProps,
      container: 'mp4',
      muted: !options.includeAudio,
      videoBitrate: bitrate,
      signal: signal ?? null,
      onProgress: (prog) => {
        const pct = Math.min(96, 16 + Math.round(prog.progress * 80));
        onProgress({
          phase: prog.progress > 0.96 ? 'muxing' : 'encoding',
          percent: pct,
          message: `Remotion 浏览器直出编码 (${prog.encodedFrames} / ${durationInFrames} 帧)...`,
        });
      },
    });

    onProgress({ phase: 'muxing', percent: 97, message: '正在封装 MP4 视频文件...' });
    const blob = await renderResult.getBlob();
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
      engine: 'remotion-web-renderer',
    };
  } finally {
    if (audioUrl) {
      URL.revokeObjectURL(audioUrl);
    }
  }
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

  // Primary Path: @remotion/web-renderer (native zero-server MP4 export capturing Three.js 3D + Remotion 2D + Transitions!)
  try {
    return await exportViaRemotionWebRenderer(
      exportProject,
      options,
      bitrate,
      width,
      height,
      totalDuration,
      customAudioBuffer,
      onProgress,
      signal
    );
  } catch (err) {
    if (signal?.aborted) {
      throw new Error('导出已取消');
    }
    console.warn('[Remotion Web Renderer fallback to WebCodecs Canvas]', err);
  }

  const canUseWebCodecs =
    typeof window !== 'undefined' &&
    'VideoEncoder' in window &&
    'VideoFrame' in window;

  if (canUseWebCodecs) {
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
  onProgress({ phase: 'preparing', percent: 4, message: '预加载高清矢量画稿与 MP4 编码管线...' });
  await preloadProjectMedia(project);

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
        audioBuffer = await renderOfflineAudioTrack(project, totalDuration, customAudioBuffer, sampleRate);
        hasAudioEncoder = true;
      }
    } catch {
      hasAudioEncoder = false;
    }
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
  onProgress({ phase: 'preparing', percent: 5, message: '预加载画面资产并启动 WebM 录制导出...' });
  await preloadProjectMedia(project);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('无法初始化导出画布上下文');

  const stream = canvas.captureStream(options.fps);

  let audioCtx: AudioContext | null = null;
  if (options.includeAudio) {
    try {
      const rendered = await renderOfflineAudioTrack(project, totalDuration, customAudioBuffer, 48000);
      audioCtx = new AudioContext({ sampleRate: 48000 });
      const dest = audioCtx.createMediaStreamDestination();
      const src = audioCtx.createBufferSource();
      src.buffer = rendered;
      src.connect(dest);
      src.start();
      dest.stream.getAudioTracks().forEach((track) => stream.addTrack(track));
    } catch {
      // Proceed video-only if audio stream capture is unavailable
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
