import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { analyzeAudioChannelData } from './bgmAnalyzer.js';

function synthesizeTrackWithDrop(
  durationSec: number,
  dropAtSec: number,
  sampleRate = 16000
): Float32Array {
  const total = Math.floor(durationSec * sampleRate);
  const samples = new Float32Array(total);
  for (let i = 0; i < total; i++) {
    const t = i / sampleRate;
    // Quiet ambient verse before dropAtSec, loud chorus energy after dropAtSec
    const amp = t < dropAtSec ? 0.14 : 0.88;
    samples[i] = amp * Math.sin(2 * Math.PI * 220 * t);
  }
  return samples;
}

describe('bgmAnalyzer', () => {
  it('detects the primary chorus drop timestamp within +-1.0s', () => {
    const samples = synthesizeTrackWithDrop(36, 18.0, 16000);
    const result = analyzeAudioChannelData(samples, 16000, 'epic-demo.mp3', {
      estimatedBpm: 118,
      beatTimesSec: [0, 0.5, 1.0],
    });

    assert.equal(result.name, 'epic-demo.mp3');
    assert.equal(result.durationSec, 36);
    assert.equal(result.estimatedBpm, 118);
    assert.equal(result.energyProfile.length, 48);
    assert.ok(result.dropTimeSec !== null, 'Expected a detected drop timestamp');
    assert.ok(
      Math.abs((result.dropTimeSec ?? 0) - 18.0) <= 1.0,
      `Expected drop near 18.0s, got ${result.dropTimeSec}`
    );
    assert.ok(result.sectionMarkersSec.includes(result.dropTimeSec!));
  });

  it('handles steady-energy tracks without throwing and returns a valid fallback climax', () => {
    const sampleRate = 16000;
    const samples = new Float32Array(20 * sampleRate);
    for (let i = 0; i < samples.length; i++) {
      samples[i] = 0.5 * Math.sin((2 * Math.PI * 330 * i) / sampleRate);
    }
    const result = analyzeAudioChannelData(samples, sampleRate, 'steady.wav');
    assert.equal(result.energyProfile.length, 48);
    assert.ok(result.dropTimeSec !== null && result.dropTimeSec > 0 && result.dropTimeSec < 20);
    assert.ok(result.beatTimesSec.length > 10);
  });

  it('handles empty buffers gracefully', () => {
    const result = analyzeAudioChannelData(new Float32Array(0), 44100, 'empty.mp3');
    assert.equal(result.dropTimeSec, null);
    assert.equal(result.sectionMarkersSec.length, 0);
    assert.equal(result.energyProfile.length, 48);
  });
});
