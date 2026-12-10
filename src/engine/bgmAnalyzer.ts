import { extractAudioBeatTimes } from './beatMap';
import type { BgmAnalysis } from '../types/vibe';

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Pure deterministic RMS energy envelope + chorus drop / climax lift detector.
 * Operates directly on raw PCM mono samples so it is 100% unit-testable in Node.
 */
export function analyzeAudioChannelData(
  samples: Float32Array,
  sampleRate: number,
  name = 'custom-bgm',
  precomputed?: { beatTimesSec?: number[]; estimatedBpm?: number }
): BgmAnalysis {
  const safeRate = Math.max(8000, sampleRate || 44100);
  const durationSec = round2(samples.length / safeRate);

  if (samples.length === 0 || durationSec < 0.5) {
    return {
      name,
      durationSec: Math.max(0, durationSec),
      estimatedBpm: precomputed?.estimatedBpm ?? 112,
      beatTimesSec: precomputed?.beatTimesSec ?? [],
      dropTimeSec: null,
      sectionMarkersSec: [],
      energyProfile: new Array(48).fill(0),
    };
  }

  // Compute short-time RMS energy every 100ms using 200ms analysis window
  const hopSamples = Math.max(1, Math.floor(safeRate * 0.1));
  const winSamples = Math.max(hopSamples, Math.floor(safeRate * 0.2));
  const frameCount = Math.max(1, Math.floor((samples.length - winSamples) / hopSamples) + 1);
  const energies = new Float32Array(frameCount);

  let maxEnergy = 1e-6;
  for (let f = 0; f < frameCount; f++) {
    const start = f * hopSamples;
    const end = Math.min(samples.length, start + winSamples);
    let sumSq = 0;
    for (let i = start; i < end; i++) {
      const s = samples[i];
      sumSq += s * s;
    }
    const rms = Math.sqrt(sumSq / Math.max(1, end - start));
    energies[f] = rms;
    if (rms > maxEnergy) maxEnergy = rms;
  }

  // Normalize 0..1
  const norm = new Float32Array(frameCount);
  for (let f = 0; f < frameCount; f++) {
    norm[f] = energies[f] / maxEnergy;
  }

  // Build 48-bucket downsampled energy profile for clean UI rendering
  const buckets = 48;
  const energyProfile: number[] = [];
  for (let b = 0; b < buckets; b++) {
    const fStart = Math.floor((b / buckets) * frameCount);
    const fEnd = Math.max(fStart + 1, Math.floor(((b + 1) / buckets) * frameCount));
    let sum = 0;
    for (let f = fStart; f < Math.min(frameCount, fEnd); f++) {
      sum += norm[f];
    }
    energyProfile.push(round2(sum / Math.max(1, Math.min(frameCount, fEnd) - fStart)));
  }

  // Detect strongest chorus drop / energy lift:
  // Compare 2.0s before vs 2.5s after (20 frames before vs 25 frames after at 10Hz)
  const beforeSpan = Math.min(20, Math.max(4, Math.floor(frameCount * 0.12)));
  const afterSpan = Math.min(25, Math.max(5, Math.floor(frameCount * 0.15)));
  const searchStart = Math.min(frameCount - 1, Math.max(beforeSpan, Math.floor(frameCount * 0.12)));
  const searchEnd = Math.max(searchStart + 1, frameCount - Math.max(afterSpan, Math.floor(frameCount * 0.1)));

  interface CandidateShift {
    frame: number;
    timeSec: number;
    score: number;
    delta: number;
  }
  const candidates: CandidateShift[] = [];

  for (let f = searchStart; f < searchEnd; f++) {
    let beforeSum = 0;
    for (let j = f - beforeSpan; j < f; j++) {
      beforeSum += norm[j];
    }
    const beforeMean = beforeSum / beforeSpan;

    let afterSum = 0;
    const afterEnd = Math.min(frameCount, f + afterSpan);
    for (let j = f; j < afterEnd; j++) {
      afterSum += norm[j];
    }
    const afterMean = afterSum / Math.max(1, afterEnd - f);

    const delta = afterMean - beforeMean;
    if (delta > 0.08) {
      // Score rewards both sharp lift AND high landing energy (true chorus drop)
      const score = delta * (0.55 + afterMean * 0.75);
      candidates.push({
        frame: f,
        timeSec: round2(f * 0.1),
        score,
        delta,
      });
    }
  }

  candidates.sort((a, b) => b.score - a.score);

  let dropTimeSec: number | null = null;
  const sectionMarkersSec: number[] = [];

  if (candidates.length > 0 && candidates[0].delta >= 0.12) {
    dropTimeSec = candidates[0].timeSec;
    sectionMarkersSec.push(dropTimeSec);

    const minSpacingSec = Math.max(5, Math.min(12, durationSec * 0.18));
    for (let i = 1; i < candidates.length && sectionMarkersSec.length < 4; i++) {
      const c = candidates[i];
      if (c.delta < 0.11) break;
      const farEnough = sectionMarkersSec.every((t) => Math.abs(t - c.timeSec) >= minSpacingSec);
      if (farEnough) {
        sectionMarkersSec.push(c.timeSec);
      }
    }
  } else if (durationSec >= 4) {
    // Fallback for steady-energy tracks: mark highest sustained energy peak window
    let peakFrame = Math.floor(frameCount * 0.5);
    let peakScore = -1;
    for (let f = searchStart; f < searchEnd; f++) {
      let sum = 0;
      const end = Math.min(frameCount, f + 10);
      for (let j = f; j < end; j++) sum += norm[j];
      const avg = sum / Math.max(1, end - f);
      if (avg > peakScore) {
        peakScore = avg;
        peakFrame = f;
      }
    }
    dropTimeSec = round2(peakFrame * 0.1);
    sectionMarkersSec.push(dropTimeSec);
  }

  sectionMarkersSec.sort((a, b) => a - b);

  // Estimate fallback beats if not supplied
  const estimatedBpm = precomputed?.estimatedBpm ?? 112;
  let beatTimesSec = precomputed?.beatTimesSec ?? [];
  if (beatTimesSec.length === 0 && durationSec > 1) {
    const step = 60 / Math.max(60, estimatedBpm);
    const out: number[] = [];
    for (let t = 0; t < durationSec; t += step) {
      out.push(round2(t));
    }
    beatTimesSec = out;
  }

  return {
    name,
    durationSec,
    estimatedBpm,
    beatTimesSec,
    dropTimeSec,
    sectionMarkersSec,
    energyProfile,
  };
}

/**
 * Browser helper wrapping AudioBuffer decoding + beat extraction + chorus drop detection.
 */
export function analyzeAudioBuffer(buffer: AudioBuffer, name: string): BgmAnalysis {
  const { beatTimesSec, estimatedBpm } = extractAudioBeatTimes(buffer);
  const channelData = buffer.getChannelData(0);
  return analyzeAudioChannelData(channelData, buffer.sampleRate, name, {
    beatTimesSec,
    estimatedBpm,
  });
}
