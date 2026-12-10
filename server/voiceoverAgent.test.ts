import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildVoiceoverPrompt,
  encodePcm16ToWav,
  extractPcm16FromWav,
  normalizeVoiceoverVoice,
  parseWavDurationSec,
  sliceWavBySilenceValleys,
} from './voiceoverAgent';

function buildSyntheticWav(
  sampleRate: number,
  channels: number,
  bitsPerSample: number,
  durationSec: number
): Uint8Array {
  const bytesPerSample = bitsPerSample / 8;
  const dataSize = Math.round(sampleRate * channels * bytesPerSample * durationSec);
  const buf = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buf);
  const bytes = new Uint8Array(buf);
  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) bytes[offset + i] = s.charCodeAt(i);
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * channels * bytesPerSample, true);
  view.setUint16(32, channels * bytesPerSample, true);
  view.setUint16(34, bitsPerSample, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);
  return bytes;
}

test('parseWavDurationSec computes exact duration from 24kHz mono 16-bit WAV header', () => {
  const wav = buildSyntheticWav(24000, 1, 16, 2.5);
  assert.equal(parseWavDurationSec(wav), 2.5);
});

test('parseWavDurationSec safely returns 0 for invalid bytes', () => {
  assert.equal(parseWavDurationSec(new Uint8Array([1, 2, 3])), 0);
});

test('normalizeVoiceoverVoice validates supported prebuilt voices', () => {
  assert.equal(normalizeVoiceoverVoice('Charon'), 'Charon');
  assert.equal(normalizeVoiceoverVoice('Fenrir'), 'Fenrir');
  assert.equal(normalizeVoiceoverVoice('UnknownVoice'), 'Kore');
});

test('buildVoiceoverPrompt formats clean punctuated Chinese narration without instruction text', () => {
  assert.equal(buildVoiceoverPrompt('一片雪花只有 0.002 克', ''), '一片雪花只有 0.002 克。');
  assert.equal(
    buildVoiceoverPrompt('一片雪花只有 0.002 克', '轻到落进掌心毫无察觉'),
    '一片雪花只有 0.002 克，轻到落进掌心毫无察觉。'
  );
});

test('encodePcm16ToWav + extractPcm16FromWav round-trips PCM16 samples accurately', () => {
  const pcm = new Int16Array([0, 12000, -12000, 3000, -3000]);
  const wav = encodePcm16ToWav(pcm, 24000, 1);
  const parsed = extractPcm16FromWav(wav);
  assert.ok(parsed);
  assert.equal(parsed.sampleRate, 24000);
  assert.equal(parsed.channels, 1);
  assert.deepEqual(Array.from(parsed.pcm), Array.from(pcm));
});

test('sliceWavBySilenceValleys splits multi-sentence WAV cleanly at inter-sentence silence gaps', () => {
  const sr = 24000;
  // Build 3 speech bursts (1.0s each) separated by 0.35s silence valleys
  const totalSamples = Math.round(sr * (1.0 + 0.35 + 1.0 + 0.35 + 1.0));
  const pcm = new Int16Array(totalSamples);
  const fillTone = (startSec: number, endSec: number) => {
    const s0 = Math.round(startSec * sr);
    const s1 = Math.round(endSec * sr);
    for (let i = s0; i < s1; i++) {
      pcm[i] = Math.round(Math.sin((2 * Math.PI * 300 * i) / sr) * 9000);
    }
  };
  fillTone(0.0, 1.0);
  fillTone(1.35, 2.35);
  fillTone(2.7, 3.7);

  const masterWav = encodePcm16ToWav(pcm, sr, 1);
  const clips = sliceWavBySilenceValleys(masterWav, [
    '第一句长度十个字。',
    '第二句长度十个字。',
    '第三句长度十个字。',
  ]);
  assert.equal(clips.length, 3);
  for (const c of clips) {
    assert.ok(c.durationSec >= 0.85 && c.durationSec <= 1.25, `unexpected clip dur: ${c.durationSec}`);
    assert.equal(parseWavDurationSec(c.wavBytes), c.durationSec);
  }
});
