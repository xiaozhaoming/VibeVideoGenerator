import { GoogleGenAI } from '@google/genai';
import type { VoiceoverVoiceId } from '../src/types/vibe.js';

const VALID_VOICES = new Set<VoiceoverVoiceId>(['Kore', 'Charon', 'Zephyr', 'Puck', 'Fenrir']);
const TTS_MODEL = 'gemini-3.8-flash-lite-tts';

/**
 * Dedicated v1beta client for Gemini 3.8 TTS (`speechMetadata` + `speechConfig` require v1beta).
 * Module-scoped singleton to avoid client churn.
 */
let cachedTtsAi: GoogleGenAI | null = null;
let cachedApiKey = '';

function getTtsClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY || process.env.API_KEY || '';
  if (!apiKey) {
    // Explicit capability gap, never a silent substitution: the Hermes gateway
    // serves text/JSON generation only. Voice synthesis needs an audio-capable
    // provider, so the caller must be told rather than handed fake audio.
    throw new Error(
      'AI 旁白配音需要音频合成能力，当前 Hermes 网关只提供文本/JSON 生成，无法替代。' +
        '如需配音请设置 GEMINI_API_KEY（仅此一路保留 Gemini），或关闭配音轨导出。',
    );
  }
  if (!cachedTtsAi || cachedApiKey !== apiKey) {
    cachedApiKey = apiKey;
    cachedTtsAi = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return cachedTtsAi;
}

export function normalizeVoiceoverVoice(raw?: string): VoiceoverVoiceId {
  if (raw && VALID_VOICES.has(raw as VoiceoverVoiceId)) {
    return raw as VoiceoverVoiceId;
  }
  return 'Kore';
}

export function buildVoiceoverPrompt(headline: string, subline?: string): string {
  const h = (headline || '').trim().replace(/[。！？.!?]+$/g, '');
  const s = (subline || '').trim().replace(/[。！？.!?]+$/g, '');
  if (!h) return s ? `${s}。` : '';
  if (!s || s === h) return `${h}。`;
  return `${h}，${s}。`;
}

export interface ParsedWavPcm {
  pcm: Int16Array;
  sampleRate: number;
  channels: number;
  bitsPerSample: number;
}

/**
 * Pure RIFF WAV parser: extracts PCM16 samples and format metadata.
 */
export function extractPcm16FromWav(bytes: Uint8Array): ParsedWavPcm | null {
  if (!bytes || bytes.length < 44) return null;
  if (
    bytes[0] !== 0x52 ||
    bytes[1] !== 0x49 ||
    bytes[2] !== 0x46 ||
    bytes[3] !== 0x46 ||
    bytes[8] !== 0x57 ||
    bytes[9] !== 0x41 ||
    bytes[10] !== 0x56 ||
    bytes[11] !== 0x45
  ) {
    return null;
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let channels = 1;
  let sampleRate = 24000;
  let bitsPerSample = 16;
  let dataOffset = -1;
  let dataSize = 0;

  let offset = 12;
  while (offset + 8 <= bytes.length) {
    const chunkId = String.fromCharCode(
      bytes[offset],
      bytes[offset + 1],
      bytes[offset + 2],
      bytes[offset + 3]
    );
    const chunkSize = view.getUint32(offset + 4, true);
    if (chunkId === 'fmt ' && offset + 8 + 16 <= bytes.length) {
      channels = view.getUint16(offset + 10, true) || 1;
      sampleRate = view.getUint32(offset + 12, true) || 24000;
      bitsPerSample = view.getUint16(offset + 22, true) || 16;
    } else if (chunkId === 'data') {
      dataOffset = offset + 8;
      dataSize = Math.min(chunkSize, bytes.length - dataOffset);
      break;
    }
    offset += 8 + chunkSize + (chunkSize % 2);
  }

  if (dataOffset < 0 || dataSize < 2 || bitsPerSample !== 16) return null;

  const sampleCount = Math.floor(dataSize / 2);
  const pcm = new Int16Array(sampleCount);
  for (let i = 0; i < sampleCount; i++) {
    pcm[i] = view.getInt16(dataOffset + i * 2, true);
  }

  return { pcm, sampleRate, channels, bitsPerSample };
}

/**
 * Pure RIFF WAV header parser to compute exact duration in seconds from Gemini 3.8 TTS WAV bytes.
 */
export function parseWavDurationSec(bytes: Uint8Array): number {
  const parsed = extractPcm16FromWav(bytes);
  if (!parsed) return 0;
  const totalFrames = parsed.pcm.length / Math.max(1, parsed.channels);
  return Number((totalFrames / Math.max(1, parsed.sampleRate)).toFixed(2));
}

/**
 * Encodes a 16-bit mono/multi-channel PCM array into a standards-compliant 44-byte RIFF WAV buffer.
 */
export function encodePcm16ToWav(
  pcm: Int16Array,
  sampleRate = 24000,
  channels = 1
): Uint8Array {
  const dataSize = pcm.length * 2;
  const out = new Uint8Array(44 + dataSize);
  const view = new DataView(out.buffer);

  const writeStr = (pos: number, str: string) => {
    for (let i = 0; i < str.length; i++) out[pos + i] = str.charCodeAt(i);
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // AudioFormat = PCM
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * channels * 2, true); // ByteRate
  view.setUint16(32, channels * 2, true); // BlockAlign
  view.setUint16(34, 16, true); // BitsPerSample
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  for (let i = 0; i < pcm.length; i++) {
    view.setInt16(44 + i * 2, pcm[i], true);
  }
  return out;
}

function trimSilenceEdges(
  pcm: Int16Array,
  sampleRate: number,
  marginSec = 0.045
): { start: number; end: number } {
  const threshold = 240; // ~-42 dBFS for 16-bit signed PCM
  const margin = Math.round(sampleRate * marginSec);
  let first = 0;
  while (first < pcm.length && Math.abs(pcm[first]) < threshold) first++;
  let last = pcm.length - 1;
  while (last > first && Math.abs(pcm[last]) < threshold) last--;

  if (first >= last) {
    return { start: 0, end: pcm.length };
  }
  return {
    start: Math.max(0, first - margin),
    end: Math.min(pcm.length, last + margin),
  };
}

/**
 * Slices one continuous documentary WAV track into N clean per-scene WAV clips by snapping
 * character-weighted split estimates to the quietest RMS silence valleys between sentences.
 * Allows synthesizing an entire 11-scene film in 1 SINGLE TTS API call (zero 3-RPM 429 limits!).
 */
export function sliceWavBySilenceValleys(
  wavBytes: Uint8Array,
  spokenTexts: string[]
): Array<{ wavBytes: Uint8Array; durationSec: number }> {
  const count = spokenTexts.length;
  if (count <= 0) return [];
  if (count === 1) {
    return [{ wavBytes, durationSec: parseWavDurationSec(wavBytes) }];
  }

  const parsed = extractPcm16FromWav(wavBytes);
  if (!parsed || parsed.pcm.length < parsed.sampleRate * 0.4) {
    return spokenTexts.map(() => ({ wavBytes, durationSec: parseWavDurationSec(wavBytes) }));
  }

  const { pcm, sampleRate, channels } = parsed;
  const trimmed = trimSilenceEdges(pcm, sampleRate, 0.06);
  const activeStart = trimmed.start;
  const activeEnd = trimmed.end;
  const activeLen = Math.max(1, activeEnd - activeStart);

  // Build 20ms RMS energy envelope over the active audio region
  const frameStep = Math.max(1, Math.round(sampleRate * 0.02)) * channels;
  const frameCount = Math.max(1, Math.ceil(activeLen / frameStep));
  const frameRms = new Float32Array(frameCount);
  for (let f = 0; f < frameCount; f++) {
    const s0 = activeStart + f * frameStep;
    const s1 = Math.min(activeEnd, s0 + frameStep);
    let sumSq = 0;
    for (let i = s0; i < s1; i++) {
      const v = pcm[i];
      sumSq += v * v;
    }
    frameRms[f] = Math.sqrt(sumSq / Math.max(1, s1 - s0));
  }

  // Smooth over a 5-frame (~100ms) pause window to pinpoint genuine inter-sentence silences
  const valleyScore = new Float32Array(frameCount);
  for (let f = 0; f < frameCount; f++) {
    let acc = 0;
    let n = 0;
    for (let k = -2; k <= 2; k++) {
      const idx = f + k;
      if (idx >= 0 && idx < frameCount) {
        acc += frameRms[idx];
        n++;
      }
    }
    valleyScore[f] = acc / Math.max(1, n);
  }

  // Character weights (Chinese/word characters + punctuation pause weight)
  const weights = spokenTexts.map((t) => {
    const clean = t.replace(/\s+/g, '');
    const punct = (clean.match(/[，、；：。！？,.!?;:]/g) || []).length;
    return Math.max(3, clean.length + punct * 1.4);
  });
  const totalWeight = weights.reduce((a, b) => a + b, 0);

  const boundaries: number[] = [activeStart];
  let cumWeight = 0;

  for (let i = 0; i < count - 1; i++) {
    cumWeight += weights[i];
    const targetFrac = cumWeight / totalWeight;
    const targetFrame = Math.round(targetFrac * frameCount);
    const prevBoundaryFrame = Math.round(((boundaries[i] - activeStart) / activeLen) * frameCount);
    const minFramesRemaining = Math.max(6, (count - 1 - i) * 12);

    const searchRadius = Math.max(12, Math.round((frameCount / count) * 0.42));
    const lo = Math.max(prevBoundaryFrame + 12, targetFrame - searchRadius);
    const hi = Math.min(frameCount - minFramesRemaining, targetFrame + searchRadius);

    let bestFrame = Math.max(prevBoundaryFrame + 1, Math.min(frameCount - 1, targetFrame));
    if (hi > lo) {
      let bestCost = Number.POSITIVE_INFINITY;
      for (let f = lo; f <= hi; f++) {
        // Combine quietness (valleyScore) with gentle proximity prior to expected split
        const distPenalty = Math.abs(f - targetFrame) / Math.max(1, searchRadius);
        const cost = valleyScore[f] + distPenalty * 140;
        if (cost < bestCost) {
          bestCost = cost;
          bestFrame = f;
        }
      }
    }

    const sampleIdx = Math.min(activeEnd, activeStart + bestFrame * frameStep);
    boundaries.push(sampleIdx);
  }
  boundaries.push(activeEnd);

  // Slice and gently fade edges (8ms) to guarantee zero clicks/pops
  const fadeSamples = Math.round(sampleRate * 0.008) * channels;
  const results: Array<{ wavBytes: Uint8Array; durationSec: number }> = [];

  for (let i = 0; i < count; i++) {
    const rawSlice = pcm.subarray(boundaries[i], boundaries[i + 1]);
    const inner = trimSilenceEdges(rawSlice, sampleRate, 0.04);
    const sub = new Int16Array(rawSlice.subarray(inner.start, inner.end));

    // Apply tiny micro-fade in/out
    const fadeLen = Math.min(fadeSamples, Math.floor(sub.length / 4));
    for (let k = 0; k < fadeLen; k++) {
      const g = k / Math.max(1, fadeLen);
      sub[k] = Math.round(sub[k] * g);
      sub[sub.length - 1 - k] = Math.round(sub[sub.length - 1 - k] * g);
    }

    const clipWav = encodePcm16ToWav(sub, sampleRate, channels);
    const durationSec = Number(
      (sub.length / Math.max(1, channels) / Math.max(1, sampleRate)).toFixed(2)
    );
    results.push({ wavBytes: clipWav, durationSec });
  }

  return results;
}

async function sleep(ms: number): Promise<void> {
  await new Promise((r) => setTimeout(r, ms));
}

async function synthesizeUnifiedScriptWav(params: {
  script: string;
  voiceName: VoiceoverVoiceId;
}): Promise<Uint8Array> {
  const ttsAi = getTtsClient();
  const retryDelays = [1200, 3000, 6000];
  let lastErr: unknown;

  for (let attempt = 0; attempt <= retryDelays.length; attempt++) {
    try {
      const response = await ttsAi.models.generateContent({
        model: TTS_MODEL,
        // IMPORTANT: Pass ONLY clean spoken text — never prepend instruction text,
        // because Gemini 3.8 TTS speaks the prompt verbatim! Style is controlled via speechMetadata.
        contents: params.script,
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: params.voiceName },
            },
          },
          speechMetadata: {
            style: 'documentary_narration',
          },
        } as Record<string, unknown>,
      });

      const part = response.candidates?.[0]?.content?.parts?.[0];
      const base64 = part?.inlineData?.data;
      if (!base64 || base64.length < 100) {
        throw new Error('TTS returned empty audio payload');
      }
      return new Uint8Array(Buffer.from(base64, 'base64'));
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      const retryable = /503|429|UNAVAILABLE|RESOURCE_EXHAUSTED|DEADLINE|timeout|ECONNRESET/i.test(msg);
      if (!retryable || attempt >= retryDelays.length) {
        throw err;
      }
      await sleep(retryDelays[attempt]);
    }
  }

  throw lastErr instanceof Error ? lastErr : new Error('AI 旁白生成失败');
}

export interface VoiceoverSceneInput {
  id: string;
  headline: string;
  subline?: string;
}

export interface GeneratedVoiceoverClip {
  sceneId: string;
  audioBase64: string;
  durationSec: number;
  spokenText: string;
}

/**
 * Generates real 24kHz WAV documentary voiceover clips for ALL project scenes
 * in 1 SINGLE Free-Tier `gemini-3.8-flash-lite-tts` call (avoiding the 3-RPM rate limit!)
 * and slices the seamless master narration into per-scene WAV clips at natural silence valleys.
 */
export async function generateProjectVoiceoverClips(params: {
  scenes: VoiceoverSceneInput[];
  voiceName?: string;
}): Promise<{
  voiceName: VoiceoverVoiceId;
  clips: GeneratedVoiceoverClip[];
  failedCount: number;
}> {
  const voiceName = normalizeVoiceoverVoice(params.voiceName);

  const queue = params.scenes
    .slice(0, 24)
    .map((s) => ({
      sceneId: s.id,
      spokenText: buildVoiceoverPrompt(s.headline, s.subline),
    }))
    .filter((item) => item.spokenText.length > 0);

  if (queue.length === 0) {
    return { voiceName, clips: [], failedCount: 0 };
  }

  // Join all scenes cleanly with paragraph breaks so Gemini inserts clear natural pauses between beats
  const unifiedScript = queue.map((item) => item.spokenText).join('\n\n');
  const fullWavBytes = await synthesizeUnifiedScriptWav({
    script: unifiedScript,
    voiceName,
  });

  const slices = sliceWavBySilenceValleys(
    fullWavBytes,
    queue.map((q) => q.spokenText)
  );

  const clips: GeneratedVoiceoverClip[] = queue.map((item, idx) => {
    const slice = slices[idx];
    return {
      sceneId: item.sceneId,
      audioBase64: Buffer.from(slice.wavBytes).toString('base64'),
      durationSec: slice.durationSec || Math.max(1.2, item.spokenText.length * 0.2),
      spokenText: item.spokenText,
    };
  });

  return { voiceName, clips, failedCount: 0 };
}
