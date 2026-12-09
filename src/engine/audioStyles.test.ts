import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AUDIO_STYLE_LIST,
  AUDIO_STYLE_PRESETS,
  computeAuditionSceneEvents,
  getChordScaleForScene,
  getEffectiveStepDurationSec,
  getRecommendedAudioStyleForTheme,
  getVocalFormants,
  midiToFreq,
} from './audioStyles';

test('midiToFreq converts A4 (69) to 440Hz and octaves accurately', () => {
  assert.equal(Math.round(midiToFreq(69)), 440);
  assert.equal(Math.round(midiToFreq(81)), 880);
  assert.equal(Math.round(midiToFreq(57)), 220);
});

test('all audio style presets define valid harmonic scales and chord progressions', () => {
  assert.equal(AUDIO_STYLE_LIST.length, 4);
  for (const preset of AUDIO_STYLE_LIST) {
    assert.ok(preset.name.length > 0);
    assert.ok(preset.scaleIntervals.length >= 6);
    assert.ok(preset.chordProgression.length >= 4);
    assert.ok(preset.reverbMix > 0 && preset.reverbMix < 1);
    assert.ok(['ooh', 'ah', 'mm'].includes(preset.vocalVowel));
  }
  assert.equal(AUDIO_STYLE_PRESETS['monument-valley'].id, 'monument-valley');
});

test('getVocalFormants provides distinct acoustic vocal tract bands for ooh, ah, mm', () => {
  const ooh = getVocalFormants('ooh');
  const ah = getVocalFormants('ah');
  const mm = getVocalFormants('mm');
  assert.equal(ooh.length, 3);
  assert.ok(ah[0].freq > ooh[0].freq);
  assert.ok(mm[0].freq < ah[0].freq);
});

test('getChordScaleForScene shifts harmonic roots across scenes while keeping strictly sorted pentatonic/modal pitches', () => {
  const h0 = getChordScaleForScene('monument-valley', 0, 'hook');
  const h1 = getChordScaleForScene('monument-valley', 1, 'analogy');
  const hOutro = getChordScaleForScene('monument-valley', 5, 'outro');

  assert.notEqual(h0.rootMidi, h1.rootMidi);
  assert.equal(h0.scaleFreqs.length, 8);
  for (let i = 1; i < h0.scaleFreqs.length; i++) {
    assert.ok(h0.scaleFreqs[i] > h0.scaleFreqs[i - 1]);
  }
  assert.ok(hOutro.padFreqs[0] > h0.padFreqs[0]);
});

test('getRecommendedAudioStyleForTheme maps visual themes to coherent audio defaults', () => {
  assert.equal(getRecommendedAudioStyleForTheme('editorial-paper'), 'monument-valley');
  assert.equal(getRecommendedAudioStyleForTheme('obsidian-gold'), 'prometheus-epic');
  assert.equal(getRecommendedAudioStyleForTheme('cyan-blueprint'), 'minimal-glass');
  assert.equal(getRecommendedAudioStyleForTheme('kinetic-pulse'), 'kinetic-synth');
});

test('computeAuditionSceneEvents schedules mid-clip scene transition foley inside 8s audition', () => {
  const plan = computeAuditionSceneEvents('monument-valley', 96, 8);
  assert.ok(plan.totalSteps >= 20);
  assert.deepEqual(plan.transitionTimesSec, [0.05, 4]);
});

test('sunrise-major resolves minor epic mode into open major 9th and getEffectiveStepDurationSec accelerates cleanly', () => {
  const minorHook = getChordScaleForScene('prometheus-epic', 0, 'hook', 'normal');
  const sunriseOutro = getChordScaleForScene('prometheus-epic', 0, 'outro', 'sunrise-major');
  assert.ok(sunriseOutro.padFreqs.length >= 5);
  assert.ok(sunriseOutro.padFreqs[0] > minorHook.padFreqs[0]);

  const baseStep = getEffectiveStepDurationSec(100, 2, 1.0, 'normal', 0);
  const fastStep = getEffectiveStepDurationSec(100, 2, 1.25, 'accelerando', 1);
  assert.ok(fastStep < baseStep * 0.65);
});
