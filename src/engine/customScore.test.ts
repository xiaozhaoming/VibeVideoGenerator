import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  formatScoreSummary,
  normalizeCustomMusicScore,
  resolveCustomScoreStep,
  resolveSectionForScene,
} from './customScore';

describe('Custom AI Music Score Engine', () => {
  it('normalizes an AI-composed score and guarantees contiguous scene coverage from 0 to N-1', () => {
    const score = normalizeCustomMusicScore(
      {
        title: '岁月年轮 · D大调室内乐',
        composerNote: '以手碟与大提琴勾勒从学步到坦然的一生起伏',
        keyName: 'D Major',
        rootMidi: 62,
        scaleIntervals: [0, 2, 4, 7, 9, 12, 14, 16],
        bpm: 94,
        leadInstrument: 'cello-solo',
        padInstrument: 'strings',
        vocalVowel: 'ooh',
        reverbDecaySec: 2.6,
        sections: [
          {
            name: '初生学步',
            startSceneIndex: 0,
            endSceneIndex: 4,
            chords: [[0, 7, 12, 14], [-3, 4, 9, 12]],
            melodyPattern: [0, -1, 2, 4, -1, 3, 2, 0],
            bassPattern: [0, -1, -1, -1, 0, -1, 7, -1],
            arpeggioDensity: 0.4,
            percussionStyle: 'soft-brush',
            energy: 0.45,
          },
          {
            name: '奔波与转折',
            startSceneIndex: 5,
            endSceneIndex: 11,
            chords: [[5, 9, 12, 16], [7, 11, 14, 19]],
            melodyPattern: [4, 5, 6, -1, 5, 4, 2, 4],
            bassPattern: [0, -1, 0, -1, 5, -1, 7, -1],
            arpeggioDensity: 0.8,
            percussionStyle: 'heartbeat',
            energy: 0.82,
          },
          {
            name: '坦然回望',
            startSceneIndex: 12,
            endSceneIndex: 17,
            chords: [[0, 7, 12, 16]],
            melodyPattern: [7, -1, 5, 4, -1, 2, 0, -1],
            bassPattern: [0, -1, -1, -1, -1, -1, -1, -1],
            arpeggioDensity: 0.3,
            percussionStyle: 'none',
            energy: 0.55,
          },
        ],
      },
      18,
      100
    );

    assert.ok(score, 'score should normalize');
    assert.equal(score.sections.length, 3);
    assert.equal(score.sections[0].startSceneIndex, 0);
    assert.equal(score.sections[2].endSceneIndex, 17);
    assert.equal(score.leadInstrument, 'cello-solo');
    assert.ok(formatScoreSummary(score).includes('岁月年轮'));
    assert.ok(formatScoreSummary(score).includes('独奏大提琴'));
  });

  it('resolves distinct movement harmonics, melodies, and rests per scene & step', () => {
    const score = normalizeCustomMusicScore(
      {
        title: '钢铁脉动',
        keyName: 'F# Minor',
        rootMidi: 54,
        scaleIntervals: [0, 2, 3, 5, 7, 8, 10, 12],
        bpm: 112,
        leadInstrument: 'marimba',
        padInstrument: 'warm-brass',
        vocalVowel: 'ah',
        reverbDecaySec: 1.9,
        sections: [
          {
            name: '旧时代散装',
            startSceneIndex: 0,
            endSceneIndex: 5,
            chords: [[0, 7, 12]],
            melodyPattern: [0, -1, 2, 3],
            bassPattern: [0, -1, 7, -1],
            arpeggioDensity: 0.2,
            percussionStyle: 'clockwork',
            energy: 0.5,
          },
          {
            name: '全球集装箱网',
            startSceneIndex: 6,
            endSceneIndex: 11,
            chords: [[5, 8, 12, 17]],
            melodyPattern: [4, 5, 7, 5],
            bassPattern: [0, 0, 5, 7],
            arpeggioDensity: 0.9,
            percussionStyle: 'pulse',
            energy: 0.92,
          },
        ],
      },
      12,
      110
    )!;

    assert.equal(resolveSectionForScene(score, 2).name, '旧时代散装');
    assert.equal(resolveSectionForScene(score, 9).name, '全球集装箱网');

    const step0 = resolveCustomScoreStep(score, 2, 0);
    const step1 = resolveCustomScoreStep(score, 2, 1);
    assert.ok(step0.melodyFreq && step0.melodyFreq > 100);
    assert.equal(step1.melodyFreq, null, 'rest (-1) should produce null melodyFreq');

    const climaxStep = resolveCustomScoreStep(score, 9, 0);
    assert.ok(climaxStep.melodyFreq && climaxStep.bassFreq && climaxStep.arpFreq);
    assert.notEqual(Math.round(climaxStep.rootFreq), Math.round(step0.rootFreq));
  });
});
