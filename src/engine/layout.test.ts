import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getResolutionDimensions,
  getSafeZoneInsets,
  getTotalDuration,
  getSceneAtTime,
  getSceneStartTime,
  createSeededRandom,
  formatTimecode,
  updateSceneInProject,
} from './layout';
import type { VibeProject, VibeScene } from '../types/vibe';

const sampleScenes: VibeScene[] = [
  {
    id: 's1',
    role: 'hook',
    durationSec: 4,
    headline: '床前明月__',
    subline: '为什么少一个字，你却秒懂？',
    visualType: 'kinetic-hook',
    beatIntensity: 0.9,
    visualProps: { hookQuestion: '床前明月__', hookReveal: '光' },
  },
  {
    id: 's2',
    role: 'analogy',
    durationSec: 6,
    headline: '冗余度就是压缩空间',
    subline: '汉字高频组合携带的可预测信息',
    visualType: 'particle-entropy',
    beatIntensity: 0.7,
    visualProps: { leftOrderLabel: '低熵有序', rightChaosLabel: '高熵随机' },
  },
  {
    id: 's3',
    role: 'outro',
    durationSec: 5,
    headline: '信息，是对不确定性的消除',
    subline: '克劳德·香农 · 1948',
    visualType: 'quote-outro',
    beatIntensity: 0.8,
    visualProps: { quoteText: '信息是对不确定性的消除', quoteAuthor: 'Claude Shannon' },
  },
];

test('resolution dimensions respect aspect ratios and even alignment', () => {
  assert.deepEqual(getResolutionDimensions('16:9', '1080p'), { width: 1920, height: 1080 });
  assert.deepEqual(getResolutionDimensions('9:16', '1080p'), { width: 1080, height: 1920 });
  assert.deepEqual(getResolutionDimensions('3:4', '720p'), { width: 720, height: 960 });
  assert.deepEqual(getResolutionDimensions('1:1', '720p'), { width: 720, height: 720 });
});

test('safe zone insets reserve larger bottom and right margins for 9:16 short video UI', () => {
  const portrait = getSafeZoneInsets('9:16');
  const landscape = getSafeZoneInsets('16:9');
  assert.ok(portrait.bottom > landscape.bottom);
  assert.ok(portrait.right > landscape.right);
});

test('getTotalDuration and getSceneAtTime resolve active scene and progress accurately', () => {
  assert.equal(getTotalDuration(sampleScenes), 15);

  const atZero = getSceneAtTime(sampleScenes, 0);
  assert.equal(atZero?.scene.id, 's1');
  assert.equal(atZero?.index, 0);
  assert.equal(atZero?.localTime, 0);

  const atMidSecond = getSceneAtTime(sampleScenes, 7);
  assert.equal(atMidSecond?.scene.id, 's2');
  assert.equal(atMidSecond?.index, 1);
  assert.equal(atMidSecond?.localTime, 3);
  assert.equal(atMidSecond?.progress, 0.5);

  const atEnd = getSceneAtTime(sampleScenes, 99);
  assert.equal(atEnd?.scene.id, 's3');
  assert.equal(getSceneStartTime(sampleScenes, 's3'), 10);
});

test('createSeededRandom produces deterministic sequences for identical seeds', () => {
  const a = createSeededRandom(12345);
  const b = createSeededRandom(12345);
  const seqA = [a(), a(), a(), a()];
  const seqB = [b(), b(), b(), b()];
  assert.deepEqual(seqA, seqB);
});

test('formatTimecode formats mm:ss.cc cleanly', () => {
  assert.equal(formatTimecode(0), '00:00.00');
  assert.equal(formatTimecode(65.25), '01:05.25');
});

test('updateSceneInProject updates only targeted scene immutably', () => {
  const project: VibeProject = {
    id: 'p1',
    title: 'Test',
    topic: 'Entropy',
    aspectRatio: '9:16',
    themeId: 'dark-math',
    bpm: 112,
    factsSummary: ['Fact 1'],
    scenes: sampleScenes,
    updatedAt: 1000,
  };

  const next = updateSceneInProject(project, 's2', (scene) => ({
    ...scene,
    headline: '修改后的标题',
  }));

  assert.equal(next.scenes[1].headline, '修改后的标题');
  assert.equal(project.scenes[1].headline, '冗余度就是压缩空间');
  assert.equal(next.scenes[0], project.scenes[0]);
  assert.equal(next.scenes[2], project.scenes[2]);
});
