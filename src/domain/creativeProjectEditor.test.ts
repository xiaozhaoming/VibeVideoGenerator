import test from 'node:test';
import assert from 'node:assert/strict';
import { addCreativeShot, addCreativeAudioSection, deleteCreativeAudioSection, deleteCreativeShot, duplicateCreativeShot, moveCreativeShot, updateCreativeAudioSection, updateCreativeAudioSpec, setCreativeVoiceStrategy, updateCreativeShot } from './creativeProjectEditor';
import type { CreativeProjectSpecV3 } from './creativeProjectV3';

function fixture(): CreativeProjectSpecV3 {
  const shots = [
    { id: 's1', order: 1, purpose: '开场', narrationOrText: '提出问题', visualDescription: '一束光', durationSec: 4,
      visualIntent: { grammarId: 'editorial', parameters: {}, requiredCapabilities: ['typography','motion-2d','editorial-layout'], preferredRendererIds: ['renderer.editorial-canvas-2d'], previewFidelity: 'native' as const },
      audioCues: [{ id: 'v1', kind: 'voiceover', intent: '问句', offsetSec: 0, durationSec: 2 }], annotations: {} },
    { id: 's2', order: 2, purpose: '解释', narrationOrText: '展开解释', visualDescription: '节点图', durationSec: 6,
      visualIntent: { grammarId: 'editorial', parameters: {}, requiredCapabilities: ['typography','motion-2d','editorial-layout'], preferredRendererIds: ['renderer.editorial-canvas-2d'], previewFidelity: 'native' as const },
      audioCues: [], annotations: {} },
  ];
  return {
    kind: 'creative-project', schemaVersion: 3, id: 'p', title: 'test',
    createdAt: '2026-12-10T00:00:00.000Z', updatedAt: '2026-12-10T00:00:00.000Z',
    brief: { topic: 'T', audience: 'A', intendedOutcome: 'O', targetDurationSec: 10, aspectRatio: '16:9', constraints: [] },
    researchPack: { facts: [], arguments: [], unresolvedQuestions: [], status: 'not-started' },
    conceptArchitecture: { coreQuestion: 'Q', editorialThesis: 'Thesis', audienceTransformation: 'O', conceptMap: [], argumentPath: [], emotionalArc: [], analogyBoundaries: [] },
    direction: { id: 'd', name: 'D', rationale: 'R', editorialThesis: 'T', audienceOutcome: 'O', narrativeApproach: 'N', selectedByUser: true },
    storyboard: { shots, totalDurationSec: 10, pacingNotes: [] },
    visualSpec: { masterSystem: { intent: 'type', grammarId: 'editorial', parameters: {} }, shots: [], requiredCapabilities: ['typography','motion-2d','editorial-layout'], preferredRendererIds: ['renderer.editorial-canvas-2d'], previewFidelity: 'native' },
    audioSpec: { brief: 'music', narrativePurpose: 'support', emotionalArc: [], grammar: { id: 'ambient', parameters: {} }, arrangement: [{ id: 'a', label: 'full', startSec: 0, durationSec: 10, intent: 'bed' }], tempo: { strategy: 'steady', bpm: 90 }, instrumentation: [{ role: 'pad', timbre: 'sine' }], motifs: [], foley: [], voice: { strategy: 'none' }, cues: [], mixTarget: { notes: [] }, requiredCapabilities: ['procedural-synth','basic-harmonic-synthesis','envelope-automation','stereo-mix'], preferredComposerIds: ['composer.procedural-web-audio'] },
    timeline: { durationSec: 10, tracks: [] },
    productionPlan: { status: 'ready', unresolvedCapabilities: [], dependencies: [] },
    qualityReport: { status: 'not-run', checks: [], blockers: [], warnings: [] },
  };
}

test('shot update rebuilds timeline, captions, and duration from the storyboard', () => {
  const result = updateCreativeShot(fixture(), 's1', { durationSec: 5, narrationOrText: '更新问题' });
  assert.equal(result.timeline.durationSec, 11);
  assert.equal(result.storyboard.totalDurationSec, 11);
  assert.equal(result.timeline.tracks.find(track => track.kind === 'video')?.clips[1].startSec, 5);
  assert.equal(result.timeline.tracks.find(track => track.kind === 'captions')?.clips[0].metadata.text, '更新问题');
  assert.equal(result.brief.targetDurationSec, 11);
  assert.equal(result.productionPlan.status, 'needs-resolution');
});

test('add, duplicate, delete and move shots preserve IDs and recalculate order', () => {
  const base = fixture();
  const added = addCreativeShot(base);
  assert.equal(added.storyboard.shots.length, 3);
  const duplicated = duplicateCreativeShot(added, 's1');
  assert.equal(duplicated.storyboard.shots.length, 4);
  assert.notEqual(duplicated.storyboard.shots[1].id, 's1');
  const duplicateId = duplicated.storyboard.shots[1].id;
  const moved = moveCreativeShot(duplicated, duplicateId, 1);
  assert.equal(moved.storyboard.shots[2].id, duplicateId);
  const deleted = deleteCreativeShot(moved, duplicateId);
  assert.equal(deleted.storyboard.shots.length, 3);
  assert.deepEqual(deleted.storyboard.shots.map(shot => shot.order), [1,2,3]);
});

test('cannot delete the last shot', () => {
  const single = deleteCreativeShot(fixture(), 's2');
  assert.throws(() => deleteCreativeShot(single, 's1'), /at least one shot/);
});


test('shot edits preserve an intentional no-music decision', () => {
  const project = fixture();
  project.audioSpec.arrangement = [];
  const result = updateCreativeShot(project, 's1', { purpose: 'A new purpose', visualDescription: 'A new image', durationSec: 0.4 });
  assert.equal(result.storyboard.shots[0].purpose, 'A new purpose');
  assert.equal(result.storyboard.shots[0].visualDescription, 'A new image');
  assert.ok(!result.timeline.tracks.some(track => track.kind === 'music'));
  assert.equal(result.productionPlan.composerPlan?.stemIds.length ?? 0, 0);
});

test('audio spec and arrangement edits rebuild the separate music timeline track', () => {
  let project = fixture();
  project = updateCreativeAudioSpec(project, {
    tempo: { strategy: 'slow pulse', bpm: 72 },
    grammar: { ...project.audioSpec.grammar, parameters: { ...project.audioSpec.grammar.parameters, texture: 'glass bell' } },
    arrangement: [{ id: 'section-a', label: 'Opening', startSec: 0, durationSec: 5, intent: 'Quiet opening' }],
  });
  assert.equal(project.audioSpec.tempo.bpm, 72);
  assert.equal(project.audioSpec.grammar.parameters.texture, 'glass bell');
  assert.equal(project.timeline.tracks.find(track => track.kind === 'music')?.clips[0].durationSec, 5);

  project = addCreativeAudioSection(project);
  assert.equal(project.audioSpec.arrangement.length, 2);
  assert.equal(project.audioSpec.arrangement[1].startSec, 5);
  project = updateCreativeAudioSection(project, project.audioSpec.arrangement[1].id, { label: 'Reveal', intent: 'Widen the harmony' });
  assert.equal(project.timeline.tracks.find(track => track.kind === 'music')?.clips[1].metadata.label, 'Reveal');
  project = deleteCreativeAudioSection(project, 'section-a');
  assert.equal(project.audioSpec.arrangement.length, 1);
  assert.equal(project.timeline.tracks.find(track => track.kind === 'music')?.clips.length, 1);
});

test('rejects music arrangement sections outside the project duration', () => {
  const project = fixture();
  assert.throws(
    () => updateCreativeAudioSection(project, 'a', { startSec: 9, durationSec: 5 }),
    /fit within the project duration/,
  );
});


test('selecting no voice removes voiceover cues and unlocks supported instrumental composition', () => {
  let project = fixture();
  assert.equal(project.productionPlan.status, 'ready');
  project = setCreativeVoiceStrategy(project, 'none');
  assert.equal(project.audioSpec.voice.strategy, 'none');
  assert.equal(project.storyboard.shots.flatMap(shot => shot.audioCues).some(cue => cue.kind === 'voiceover'), false);
  assert.equal(project.timeline.tracks.some(track => track.kind === 'voiceover'), false);
  assert.equal(project.productionPlan.composerPlan?.adapterId, 'composer.procedural-web-audio');
});
