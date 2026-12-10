import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildProjectBeatMap,
  clampTargetDurationSec,
  detectOnsetBeatsFromSamples,
  getBeatPulseFromMap,
  getDurationToleranceSec,
  quantizeScenesToBeatMap,
  recommendSceneCountForDuration,
} from './beatMap';
import { getTotalDuration } from './layout';
import type { VibeScene } from '../types/vibe';

function makeDummyScene(id: string, durationSec: number, role: VibeScene['role'] = 'core', tempoScale = 1): VibeScene {
  return {
    id,
    role,
    durationSec,
    headline: `Scene ${id}`,
    subline: 'Subline',
    visualType: 'procedural',
    beatIntensity: 0.8,
    tempoScale,
    visualProps: {},
  };
}

test('duration tolerance follows user spec from 30s to 300s max', () => {
  assert.equal(getDurationToleranceSec(30), 5);
  assert.equal(getDurationToleranceSec(60), 10);
  assert.equal(getDurationToleranceSec(120), 15);
  assert.equal(getDurationToleranceSec(180), 20);
  assert.equal(getDurationToleranceSec(300), 30);

  // Clamping boundaries
  assert.equal(clampTargetDurationSec(10), 30);
  assert.equal(clampTargetDurationSec(600), 300);
});

test('recommendSceneCountForDuration scales to fast cinema beat density across 30s..300s', () => {
  assert.ok(recommendSceneCountForDuration(30, 'classic-arc') >= 10);
  assert.ok(recommendSceneCountForDuration(60, 'classic-arc') >= 17);
  assert.ok(recommendSceneCountForDuration(300, 'classic-arc') >= 40);
  assert.ok(
    recommendSceneCountForDuration(120, 'fast-kinetic') >
      recommendSceneCountForDuration(120, 'steady-deep')
  );
});

test('quantizeScenesToBeatMap aligns scenes to musical bars within duration tolerance', () => {
  for (const targetSec of [30, 60, 120, 180, 300]) {
    const tol = getDurationToleranceSec(targetSec);
    const count = Math.max(6, Math.round(targetSec / 8));
    const scenes = Array.from({ length: count }, (_, idx) =>
      makeDummyScene(
        `s-${idx}`,
        5,
        idx === 0 ? 'hook' : idx === count - 1 ? 'outro' : 'core',
        idx === 0 ? 0.9 : 1.0
      )
    );
    const quantized = quantizeScenesToBeatMap(scenes, 108, {
      targetDurationSec: targetSec,
      toleranceSec: tol,
    });
    const total = getTotalDuration(quantized);
    assert.ok(
      total >= targetSec - tol && total <= targetSec + tol,
      `target=${targetSec} tol=${tol} got total=${total}`
    );
  }
});

test('buildProjectBeatMap + getBeatPulseFromMap lock visual pulse onto beat cues and silence hush', () => {
  const scenes: VibeScene[] = [
    makeDummyScene('s1', 4, 'hook', 1),
    { ...makeDummyScene('s2', 4, 'core', 1), audioMode: 'hush' },
  ];
  const beatMap = buildProjectBeatMap({ scenes, bpm: 120 });
  assert.equal(beatMap.source, 'synthesized');
  assert.ok(beatMap.beatTimesSec.length >= 12);

  // At t=0.02 (right after beat 0 downbeat at 120 BPM) pulse should be high
  const downbeatPulse = getBeatPulseFromMap(beatMap, 0.02, 120);
  const midBeatPulse = getBeatPulseFromMap(beatMap, 0.25, 120);
  assert.ok(downbeatPulse > midBeatPulse);

  // Inside hush scene (t=5.0), beat pulse softens drastically
  const hushPulse = getBeatPulseFromMap(beatMap, 5.02, 120);
  assert.ok(hushPulse <= 0.1);
});

test('detectOnsetBeatsFromSamples finds periodic drum/pulse transients accurately', () => {
  const sr = 8000;
  const durationSec = 4;
  const samples = new Float32Array(sr * durationSec);
  // Inject sharp 120 BPM impulses every 0.5s (0.5, 1.0, 1.5, 2.0, 2.5, 3.0, 3.5)
  for (let beatT = 0.5; beatT < 3.8; beatT += 0.5) {
    const startIdx = Math.floor(beatT * sr);
    for (let k = 0; k < 240 && startIdx + k < samples.length; k++) {
      samples[startIdx + k] = 0.9 * Math.sin((k / sr) * 2 * Math.PI * 140) * Math.exp(-k / 90);
    }
  }
  const { beatTimesSec, estimatedBpm } = detectOnsetBeatsFromSamples(samples, sr);
  assert.ok(beatTimesSec.length >= 5, `expected >=5 beats, got ${beatTimesSec.length}`);
  assert.ok(Math.abs(estimatedBpm - 120) <= 10, `expected ~120 BPM, got ${estimatedBpm}`);
});
