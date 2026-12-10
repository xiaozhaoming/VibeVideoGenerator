import test from 'node:test';
import assert from 'node:assert/strict';
import { assembleCreativeProjectV3, normalizeStoryboardDuration } from './creativePipeline';
import { validateCreativeProjectSpecV3 } from './creativeProjectV3';
import type { CreativeBrief, CreativeDirectionProposal, ResearchPack, ConceptArchitecture, Storyboard } from './creativeProjectV3';

const brief: CreativeBrief = {
  topic: '时间与熵', audience: '对科学感兴趣的普通观众', intendedOutcome: '理解时间箭头与熵增之间的关系',
  targetDurationSec: 30, aspectRatio: '16:9', constraints: [],
};
const researchPack: ResearchPack = {
  facts: [{ id: 'f1', statement: '熵是状态函数', sources: [{ title: 'Imported source candidate', url: 'https://example.org' }], confidence: 'high' }],
  arguments: ['宏观不可逆性'], unresolvedQuestions: [], status: 'verified',
};
const conceptArchitecture: ConceptArchitecture = {
  coreQuestion: '为何时间有方向？', editorialThesis: '时间的方向藏在宏观世界的统计规律里',
  audienceTransformation: '从直觉困惑转向统计理解', conceptMap: [], argumentPath: [],
  emotionalArc: [], analogyBoundaries: [],
};
const proposal: CreativeDirectionProposal = {
  direction: { id: 'direction-1', name: '统计宇宙', rationale: '从宏观不可逆观察概率', editorialThesis: '宏观时间方向来自统计不对称',
    audienceOutcome: '理解熵增不是简单的混乱', narrativeApproach: '从一杯热咖啡展开', selectedByUser: false },
  visualSpec: { masterSystem: { intent: '以热量扩散和粒子空间表达时间方向', grammarId: 'studio.thermal-field',
    parameters: { composition: 'deep-space', material: 'volumetric-light' } }, shots: [], requiredCapabilities: ['particle-simulation'],
    preferredRendererIds: ['renderer.particles'], previewFidelity: 'concept-only' },
  audioSpec: { brief: '逐渐扩展的微观脉冲声景', narrativePurpose: '表现不可逆扩散的累积',
    emotionalArc: [{ timeSec: 0, emotion: 'curiosity', intensity: 0.3 }],
    grammar: { id: 'studio.organic-ambient', parameters: { genre: 'ambient', timbre: 'granular' } },
    arrangement: [{ id: 'a1', label: '扩散', startSec: 0, durationSec: 30, intent: '从稀疏到密集' }],
    tempo: { strategy: 'gradual acceleration', bpm: 88 }, instrumentation: [{ role: 'texture', timbre: 'granular synthesis' }],
    motifs: [], foley: [], voice: { strategy: 'voiceover' }, cues: [],
    mixTarget: { notes: ['Keep narration intelligible'] }, requiredCapabilities: ['granular-synthesis'], preferredComposerIds: ['composer.experimental'],
  },
};
const storyboard: Storyboard = {
  totalDurationSec: 10, pacingNotes: ['先观察，再解释'],
  shots: [
    { id: 'shot-1', order: 1, purpose: '提出问题', narrationOrText: '热咖啡为什么会变凉？', visualDescription: '热雾向冷空气扩散',
      durationSec: 4, visualIntent: { grammarId: 'studio.thermal-field', parameters: {}, requiredCapabilities: ['particle-simulation'],
        preferredRendererIds: ['renderer.particles'], previewFidelity: 'concept-only' },
      audioCues: [{ id: 'cue-1', kind: 'voiceover', intent: '提出问题', offsetSec: 0, durationSec: 3 }], annotations: {} },
    { id: 'shot-2', order: 2, purpose: '建立概念', narrationOrText: '微观状态的可能性并不对称', visualDescription: '粒子分布扩散',
      durationSec: 6, visualIntent: { grammarId: 'studio.thermal-field', parameters: {}, requiredCapabilities: ['particle-simulation'],
        preferredRendererIds: ['renderer.particles'], previewFidelity: 'concept-only' },
      audioCues: [{ id: 'cue-2', kind: 'foley', intent: '细微粒子声', offsetSec: 0.5, durationSec: 2 }], annotations: {} },
  ],
};

test('normalizes arbitrary storyboard length to target duration without imposing a scene count', () => {
  const normalized = normalizeStoryboardDuration(storyboard, 30);
  assert.equal(normalized.shots.length, 2);
  assert.equal(normalized.shots.reduce((sum, shot) => sum + shot.durationSec, 0), 30);
});

test('preserves intentional silence instead of inserting a default music track', () => {
  const silentProposal: CreativeDirectionProposal = {
    ...proposal,
    audioSpec: {
      ...proposal.audioSpec,
      arrangement: [], instrumentation: [], motifs: [], foley: [], cues: [],
      emotionalArc: [], requiredCapabilities: [], voice: { strategy: 'none' },
    },
  };
  const silentStoryboard: Storyboard = {
    ...storyboard,
    shots: storyboard.shots.map(shot => ({ ...shot, audioCues: [] })),
  };
  const project = assembleCreativeProjectV3({
    title: '时间的方向（静默版）', brief, researchPack, conceptArchitecture,
    proposal: silentProposal, storyboard: silentStoryboard, now: '2026-12-10T00:00:00.000Z',
  });
  const trackKinds = project.timeline.tracks.map(track => track.kind);
  assert.ok(trackKinds.includes('video'));
  assert.ok(!trackKinds.includes('music'));
  assert.ok(!trackKinds.includes('voiceover'));
  assert.ok(!trackKinds.includes('foley'));
  assert.deepEqual(project.productionPlan.composerPlan?.stemIds, []);
  assert.deepEqual(project.productionPlan.composerPlan?.stemIds, []);
  assert.ok(!project.productionPlan.unresolvedCapabilities.some(gap => gap.subsystem === 'audio'));
  assert.equal(validateCreativeProjectSpecV3(project).valid, true);
});

test('assembles V3 aggregate server-side with independent visual/audio specs and separate tracks', () => {
  const project = assembleCreativeProjectV3({ title: '时间的方向', brief, researchPack, conceptArchitecture, proposal, storyboard, now: '2026-12-10T00:00:00.000Z' });
  assert.equal(project.schemaVersion, 3);
  assert.equal(project.visualSpec.masterSystem.grammarId, 'studio.thermal-field');
  assert.equal(project.audioSpec.grammar.id, 'studio.organic-ambient');
  assert.notEqual(project.visualSpec.masterSystem.grammarId, project.audioSpec.grammar.id);
  assert.ok(project.timeline.tracks.some(track => track.kind === 'video'));
  assert.ok(project.timeline.tracks.some(track => track.kind === 'music'));
  assert.ok(project.timeline.tracks.some(track => track.kind === 'voiceover'));
  assert.ok(project.timeline.tracks.some(track => track.kind === 'foley'));
  assert.equal(project.productionPlan.status, 'needs-resolution');
  assert.equal(project.researchPack.facts[0].confidence, 'unverified');
  assert.equal(validateCreativeProjectSpecV3(project).valid, true);
});
