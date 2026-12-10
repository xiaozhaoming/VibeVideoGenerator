import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { CreativeV3ProjectRepository } from './creativeV3Repository';
import type { CreativeProjectSpecV3 } from '../src/domain/creativeProjectV3';

function fixture(): CreativeProjectSpecV3 {
  const shot = {
    id: 's1', order: 1, purpose: 'Explain', narrationOrText: 'Text', visualDescription: 'Editorial type',
    durationSec: 10, visualIntent: { grammarId: 'editorial', parameters: {},
      requiredCapabilities: ['typography', 'motion-2d', 'editorial-layout'],
      preferredRendererIds: ['renderer.editorial-canvas-2d'], previewFidelity: 'native' as const },
    audioCues: [], annotations: {},
  };
  return {
    kind: 'creative-project', schemaVersion: 3, id: 'persist-test', title: 'Persistence test',
    createdAt: '2026-12-10T00:00:00.000Z', updatedAt: '2026-12-10T00:00:00.000Z',
    brief: { topic: 'Topic', audience: 'Audience', intendedOutcome: 'Outcome', targetDurationSec: 10, aspectRatio: '16:9', constraints: [] },
    researchPack: { facts: [], arguments: [], unresolvedQuestions: [], status: 'not-started' },
    conceptArchitecture: { coreQuestion: 'Question', editorialThesis: 'Thesis', audienceTransformation: 'Outcome', conceptMap: [], argumentPath: [], emotionalArc: [], analogyBoundaries: [] },
    direction: { id: 'd1', name: 'Direction', rationale: 'Why', editorialThesis: 'Thesis', audienceOutcome: 'Outcome', narrativeApproach: 'Narrative', selectedByUser: true },
    storyboard: { shots: [shot], totalDurationSec: 10, pacingNotes: [] },
    visualSpec: { masterSystem: { intent: 'Editorial', grammarId: 'editorial', parameters: {} }, shots: [{ shotId: 's1', intent: shot.visualIntent }],
      requiredCapabilities: ['typography', 'motion-2d', 'editorial-layout'], preferredRendererIds: ['renderer.editorial-canvas-2d'], previewFidelity: 'native' },
    audioSpec: { brief: 'Music', narrativePurpose: 'Support', emotionalArc: [], grammar: { id: 'ambient', parameters: {} },
      arrangement: [{ id: 'a1', label: 'Bed', startSec: 0, durationSec: 10, intent: 'Bed' }],
      tempo: { strategy: 'steady', bpm: 90 }, instrumentation: [{ role: 'pad', timbre: 'sine' }],
      motifs: [], foley: [], voice: { strategy: 'none' }, cues: [], mixTarget: { notes: [] },
      requiredCapabilities: ['procedural-synth', 'basic-harmonic-synthesis', 'envelope-automation', 'stereo-mix'], preferredComposerIds: ['composer.procedural-web-audio'] },
    timeline: { durationSec: 10, tracks: [] },
    productionPlan: { status: 'ready', unresolvedCapabilities: [], dependencies: [] },
    qualityReport: { status: 'not-run', checks: [], blockers: [], warnings: [] },
  };
}

test('persists atomically, reads, lists and deletes V3 project aggregates', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'vibeframe-v3-'));
  try {
    const repository = new CreativeV3ProjectRepository(dir);
    const project = fixture();
    await repository.save(project);
    assert.equal((await repository.get(project.id))?.title, project.title);
    assert.deepEqual((await repository.list()).map(item => item.id), [project.id]);
    assert.equal(await repository.delete(project.id), true);
    assert.equal(await repository.get(project.id), null);
    assert.equal(await repository.delete(project.id), false);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test('rejects invalid contracts and path traversal IDs', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'vibeframe-v3-'));
  try {
    const repository = new CreativeV3ProjectRepository(dir);
    const invalid = fixture();
    invalid.id = '../outside';
    await assert.rejects(() => repository.save(invalid), /unsupported characters/);
    const malformed = { ...fixture(), schemaVersion: 2 };
    await assert.rejects(() => repository.save(malformed), /invalid V3 project/);
  } finally { await rm(dir, { recursive: true, force: true }); }
});
