import test from 'node:test';
import assert from 'node:assert/strict';
import { hasProceduralMusicIntent } from './audio/proceduralAudioComposer';
import type { AudioSpec } from '../domain/creativeProjectV3';

function audioSpec(overrides: Partial<AudioSpec> = {}): AudioSpec {
  return {
    brief: 'Case-specific sound plan',
    narrativePurpose: 'Support the content',
    emotionalArc: [],
    grammar: { id: 'test/sound', parameters: {} },
    arrangement: [],
    tempo: { strategy: 'case-specific' },
    instrumentation: [],
    motifs: [],
    foley: [],
    voice: { strategy: 'none' },
    cues: [],
    mixTarget: { notes: [] },
    requiredCapabilities: [],
    preferredComposerIds: [],
    ...overrides,
  };
}

test('does not infer a music bed from an empty arrangement', () => {
  assert.equal(hasProceduralMusicIntent(audioSpec()), false);
});

test('does not invent instruments when an arrangement has no instrumentation', () => {
  assert.equal(hasProceduralMusicIntent(audioSpec({
    arrangement: [{ id: 'a', label: 'Section', startSec: 0, durationSec: 10, intent: 'A defined section' }],
  })), false);
});

test('composes music only when both arrangement and instrumentation are explicitly specified', () => {
  assert.equal(hasProceduralMusicIntent(audioSpec({
    arrangement: [{ id: 'a', label: 'Section', startSec: 0, durationSec: 10, intent: 'A defined section' }],
    instrumentation: [{ role: 'texture', timbre: 'granular synthesis' }],
  })), true);
});
