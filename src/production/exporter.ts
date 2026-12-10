import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import type { CreativeProjectSpecV3 } from '../domain/creativeProjectV3';
import { createProductionRegistries } from './registries';
import { renderCreativeProjectFrame } from './renderPreview';

export interface CreativeExportProgress {
  phase: 'preparing' | 'audio' | 'encoding' | 'muxing' | 'done';
  percent: number;
  message: string;
}
export interface CreativeExportResult {
  blob: Blob;
  filename: string;
  mimeType: string;
  format: 'mp4' | 'webm';
  durationSec: number;
  width: number;
  height: number;
}
export interface CreativeExportOptions {
  fps?: number;
  signal?: AbortSignal;
  onProgress?: (progress: CreativeExportProgress) => void;
}

function safeFilename(title: string, aspectRatio: string, ext: string): string {
  const safe = (title || 'vibeframe-project').replace(/[^\w\u4e00-\u9fa5-]+/g, '_').slice(0, 80);
  return safe + '_' + aspectRatio.replace(':', 'x') + '.' + ext;
}
function report(options: CreativeExportOptions, phase: CreativeExportProgress['phase'], percent: number, message: string) {
  options.onProgress?.({ phase, percent, message });
}
function throwIfAborted(signal?: AbortSignal) {
  if (signal?.aborted) throw new Error('导出已取消。');
}

async function findSupportedAvcCodec(width: number, height: number, bitrate: number, fps: number): Promise<string | null> {
  const candidates = width * height > 1280 * 720
    ? ['avc1.4d002a', 'avc1.64002a', 'avc1.420028']
    : ['avc1.42001f', 'avc1.4d001f', 'avc1.420028'];
  for (const codec of candidates) {
    try {
      const result = await VideoEncoder.isConfigSupported({ codec, width, height, bitrate, framerate: fps });
      if (result.supported) return codec;
    } catch { /* try next profile */ }
  }
  return null;
}

async function composeAudio(project: CreativeProjectSpecV3): Promise<AudioBuffer> {
  const plan = project.productionPlan.composerPlan;
  if (!plan) throw new Error('当前 CreativeProject 没有可执行的 ComposerPlan。');
  const composer = createProductionRegistries().composers.get(plan.adapterId);
  if (!composer || composer.manifest.version !== plan.adapterVersion) {
    throw new Error('项目指定的音频编曲器未安装或版本不匹配。');
  }
  return composer.compose({
    audioSpec: project.audioSpec,
    durationSec: project.timeline.durationSec,
    sampleRate: plan.outputSampleRate,
    timeline: project.timeline,
  });
}

export async function exportCreativeProjectV3(
  project: CreativeProjectSpecV3,
  options: CreativeExportOptions = {},
): Promise<CreativeExportResult> {
  const renderPlan = project.productionPlan.renderPlan;
  const composerPlan = project.productionPlan.composerPlan;
  if (project.productionPlan.status !== 'ready' || !renderPlan || !composerPlan
    || project.productionPlan.unresolvedCapabilities.length > 0) {
    throw new Error('项目尚未准备好导出。请先解决所有 Renderer / Composer 能力缺口。');
  }
  const registries = createProductionRegistries();
  for (const binding of renderPlan.shotBindings) {
    const adapter = registries.renderers.get(binding.rendererId);
    if (!adapter || adapter.manifest.version !== binding.rendererVersion) {
      throw new Error('Renderer 版本不匹配：' + binding.rendererId + '@' + binding.rendererVersion);
    }
  }
  const width = renderPlan.outputSize.width;
  const height = renderPlan.outputSize.height;
  const fps = options.fps ?? renderPlan.fps;
  const durationSec = project.timeline.durationSec;
  if (fps < 1 || fps > 60) throw new Error('导出帧率必须在 1–60 FPS。');
  throwIfAborted(options.signal);
  report(options, 'preparing', 2, '校验 RenderPlan 与 ComposerPlan…');

  report(options, 'audio', 6, '正在根据独立 AudioSpec 生成音频或静默轨…');
  const audioBuffer = await composeAudio(project);
  throwIfAborted(options.signal);

  const canUseWebCodecs = typeof window !== 'undefined' && 'VideoEncoder' in window
    && 'VideoFrame' in window && 'AudioEncoder' in window && 'AudioData' in window;
  if (canUseWebCodecs) {
    const codec = await findSupportedAvcCodec(width, height, 6_000_000, fps);
    if (codec) {
      try {
        const audioSupport = await AudioEncoder.isConfigSupported({
          codec: 'mp4a.40.2', numberOfChannels: audioBuffer.numberOfChannels,
          sampleRate: audioBuffer.sampleRate, bitrate: 160_000,
        });
        if (audioSupport.supported) {
          return await exportMp4(project, audioBuffer, codec, width, height, fps, options);
        }
      } catch (error) {
        report(options, 'preparing', 12, 'MP4 编码器不可用，切换 WebM 兼容导出…');
      }
    }
  }
  return exportWebm(project, audioBuffer, width, height, fps, options);
}

async function exportMp4(
  project: CreativeProjectSpecV3,
  audioBuffer: AudioBuffer,
  codec: string,
  width: number,
  height: number,
  fps: number,
  options: CreativeExportOptions,
): Promise<CreativeExportResult> {
  report(options, 'preparing', 14, '初始化 MP4 视频与 AAC 音频编码器…');
  const sampleRate = audioBuffer.sampleRate;
  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    video: { codec: 'avc', width, height },
    audio: { codec: 'aac', numberOfChannels: audioBuffer.numberOfChannels, sampleRate },
    fastStart: 'in-memory',
  });
  const videoEncoder = new VideoEncoder({
    output: (chunk, metadata) => muxer.addVideoChunk(chunk, metadata),
    error: error => { throw error; },
  });
  const audioEncoder = new AudioEncoder({
    output: (chunk, metadata) => muxer.addAudioChunk(chunk, metadata),
    error: error => { throw error; },
  });
  const videoBitrate = width * height > 1280 * 720 ? 6_000_000 : 3_800_000;
  videoEncoder.configure({ codec, width, height, bitrate: videoBitrate, framerate: fps, latencyMode: 'realtime' });
  audioEncoder.configure({ codec: 'mp4a.40.2', numberOfChannels: audioBuffer.numberOfChannels, sampleRate, bitrate: 160_000 });

  const channelCount = audioBuffer.numberOfChannels;
  const channelData = Array.from({ length: channelCount }, (_, channel) => audioBuffer.getChannelData(channel));
  const chunkSamples = 2048;
  for (let offset = 0; offset < audioBuffer.length; offset += chunkSamples) {
    throwIfAborted(options.signal);
    const length = Math.min(chunkSamples, audioBuffer.length - offset);
    const planar = new Float32Array(length * channelCount);
    channelData.forEach((channel, index) => planar.set(channel.subarray(offset, offset + length), index * length));
    const frame = new AudioData({
      format: 'f32-planar', sampleRate, numberOfFrames: length, numberOfChannels: channelCount,
      timestamp: Math.round(offset / sampleRate * 1_000_000), data: planar,
    });
    audioEncoder.encode(frame);
    frame.close();
    while (audioEncoder.encodeQueueSize > 12) await new Promise(resolve => setTimeout(resolve, 2));
  }

  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('无法初始化 V3 导出画布。');
  const totalFrames = Math.ceil(project.timeline.durationSec * fps);
  const frameDurationUs = Math.round(1_000_000 / fps);
  report(options, 'encoding', 16, '开始按 V3 RenderPlan 逐帧编码…');
  for (let index = 0; index < totalFrames; index++) {
    throwIfAborted(options.signal);
    const timeSec = index / fps;
    const result = renderCreativeProjectFrame(context, project, timeSec, width, height);
    if (result.status !== 'rendered') throw new Error('镜头 ' + (result.shotId ?? '') + ' 渲染失败：' + (result.reason ?? 'unknown'));
    const frame = new VideoFrame(canvas, { timestamp: index * frameDurationUs, duration: frameDurationUs });
    videoEncoder.encode(frame, { keyFrame: index % (fps * 2) === 0 });
    frame.close();
    while (videoEncoder.encodeQueueSize > 8) {
      throwIfAborted(options.signal);
      await new Promise(resolve => setTimeout(resolve, 3));
    }
    if (index % 10 === 0 || index === totalFrames - 1) {
      const percent = 16 + Math.round(index / totalFrames * 77);
      report(options, 'encoding', percent, 'V3 逐帧编码 ' + (index + 1) + ' / ' + totalFrames);
      await new Promise(resolve => setTimeout(resolve, 0));
    }
  }
  report(options, 'muxing', 95, '正在封装 MP4…');
  await Promise.all([videoEncoder.flush(), audioEncoder.flush()]);
  videoEncoder.close(); audioEncoder.close(); muxer.finalize();
  const blob = new Blob([target.buffer], { type: 'video/mp4' });
  report(options, 'done', 100, 'MP4 导出完成');
  return {
    blob, filename: safeFilename(project.title, project.brief.aspectRatio, 'mp4'),
    mimeType: 'video/mp4', format: 'mp4', durationSec: project.timeline.durationSec, width, height,
  };
}

async function exportWebm(
  project: CreativeProjectSpecV3,
  audioBuffer: AudioBuffer,
  width: number,
  height: number,
  fps: number,
  options: CreativeExportOptions,
): Promise<CreativeExportResult> {
  report(options, 'preparing', 14, '浏览器不支持当前 MP4 编码配置，启动 WebM 兼容导出…');
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('无法初始化 V3 导出画布。');
  const stream = canvas.captureStream(fps);
  const audioContext = new AudioContext({ sampleRate: audioBuffer.sampleRate });
  const destination = audioContext.createMediaStreamDestination();
  const source = audioContext.createBufferSource();
  source.buffer = audioBuffer; source.connect(destination);
  destination.stream.getAudioTracks().forEach(track => stream.addTrack(track));
  const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
    ? 'video/webm;codecs=vp9,opus'
    : 'video/webm';
  const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: width * height > 1280 * 720 ? 5_000_000 : 3_000_000 });
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
  const done = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
    recorder.onerror = () => reject(new Error('WebM 录制编码失败。'));
  });
  await audioContext.resume();
  recorder.start(100);
  source.start();
  const start = performance.now();
  await new Promise<void>((resolve, reject) => {
    let animationFrame = 0;
    const tick = () => {
      try {
        throwIfAborted(options.signal);
        const elapsed = (performance.now() - start) / 1000;
        const timeSec = Math.min(elapsed, project.timeline.durationSec - 0.0001);
        const result = renderCreativeProjectFrame(context, project, timeSec, width, height);
        if (result.status !== 'rendered') throw new Error('V3 渲染失败：' + (result.reason ?? 'unknown'));
        const percent = Math.min(94, 16 + Math.round(elapsed / project.timeline.durationSec * 78));
        report(options, 'encoding', percent, '实时渲染 ' + timeSec.toFixed(1) + ' / ' + project.timeline.durationSec.toFixed(1) + ' 秒');
        if (elapsed >= project.timeline.durationSec) {
          recorder.stop(); resolve(); return;
        }
        animationFrame = requestAnimationFrame(tick);
      } catch (error) {
        cancelAnimationFrame(animationFrame);
        if (recorder.state !== 'inactive') recorder.stop();
        reject(error);
      }
    };
    animationFrame = requestAnimationFrame(tick);
  });
  const blob = await done;
  source.stop(); stream.getTracks().forEach(track => track.stop());
  await audioContext.close();
  report(options, 'done', 100, 'WebM 导出完成');
  return {
    blob, filename: safeFilename(project.title, project.brief.aspectRatio, 'webm'),
    mimeType, format: 'webm', durationSec: project.timeline.durationSec, width, height,
  };
}
