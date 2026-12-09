import test from 'node:test';
import assert from 'node:assert/strict';
import { MOCK_PREVIEW_LOOP_SEC, getMockPreviewProgress } from './renderer';

test('preview progress advances across the loop instead of freezing at one value', () => {
  // The old implementation passed a constant 0.66, so drawCode that animates
  // on v.p produced a still image while captions kept changing.
  const samples = [0, 0.5, 1.5, 3, 4.5, 5.9].map((t) => getMockPreviewProgress(t));
  const distinct = new Set(samples);
  assert.equal(distinct.size, samples.length, 'every sample time must map to a distinct progress');
  assert.ok(!samples.every((v) => v === 0.66), 'progress must not be the old constant');
});

test('preview progress stays within 0..1 and wraps at the loop boundary', () => {
  for (const t of [0, 1, 2.99, 5.999, 1234.5]) {
    const p = getMockPreviewProgress(t);
    assert.ok(p >= 0 && p < 1, `progress for ${t} out of range: ${p}`);
  }
  // One full loop later the phase repeats.
  assert.equal(
    getMockPreviewProgress(1.25).toFixed(6),
    getMockPreviewProgress(1.25 + MOCK_PREVIEW_LOOP_SEC).toFixed(6)
  );
  // Halfway through the loop is halfway in progress.
  assert.ok(Math.abs(getMockPreviewProgress(MOCK_PREVIEW_LOOP_SEC / 2) - 0.5) < 1e-9);
});

test('preview progress degrades safely on bad input', () => {
  assert.equal(getMockPreviewProgress(Number.NaN), 0);
  assert.equal(getMockPreviewProgress(1, 0), 0);
  // Negative input wraps to the end of the loop rather than going out of range.
  assert.ok(Math.abs(getMockPreviewProgress(-0.5) - (MOCK_PREVIEW_LOOP_SEC - 0.5) / MOCK_PREVIEW_LOOP_SEC) < 1e-9);
});
