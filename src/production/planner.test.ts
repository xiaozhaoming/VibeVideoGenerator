import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveProductionPlan } from './planner';
import type { CreativeProjectSpecV3 } from '../domain/creativeProjectV3';

function makeProject(): CreativeProjectSpecV3 {
  const shot = {
    id: 'shot-1', order: 1, purpose: 'Explain the concept', narrationOrText: 'A useful idea',
    visualDescription: 'An editorial title composition', durationSec: 30,
    visualIntent: {
      grammarId: 'studio.editorial', parameters: {},
      requiredCapabilities: ['typography', 'motion-2d', 'editorial-layout'],
      preferredRendererIds: ['renderer.editorial-canvas-2d'], previewFidelity: 'native' as const,
    },
    audioCues: [], annotations: {},
  };
  return {
    kind: 'creative-project', schemaVersion: 3, id: 'p1', title: 'Test',
    createdAt: '2026-12-10T00:00:00.000Z', updatedAt: '2026-12-10T00:00:00.000Z',
    brief: { topic: 'T', audience: 'A', intendedOutcome: 'O', targetDurationSec: 30, aspectRatio: '16:9', constraints: [] },
    researchPack: { facts: [], arguments: [], unresolvedQuestions: [], status: 'not-started' },
    conceptArchitecture: { coreQuestion: 'Q', editorialThesis: 'Thesis', audienceTransformation: 'Outcome', conceptMap: [], argumentPath: [], emotionalArc: [], analogyBoundaries: [] },
    direction: { id: 'd1', name: 'Direction', rationale: 'R', editorialThesis: 'Thesis', audienceOutcome: 'Outcome', narrativeApproach: 'Narrative', selectedByUser: true },
    storyboard: { shots: [shot], totalDurationSec: 30, pacingNotes: [] },
    visualSpec: {
      masterSystem: { intent: 'Editorial typography', grammarId: 'studio.editorial', parameters: {} },
      shots: [{ shotId: shot.id, intent: shot.visualIntent }],
      requiredCapabilities: ['typography', 'motion-2d', 'editorial-layout'],
      preferredRendererIds: ['renderer.editorial-canvas-2d'], previewFidelity: 'native',
    },
    audioSpec: {
      brief: 'A restrained warm ambient score', narrativePurpose: 'Support the reveal',
      emotionalArc: [{ timeSec: 0, emotion: 'curiosity', intensity: 0.4 }],
      grammar: { id: 'studio.ambient', parameters: { harmonicLanguage: 'major', texture: 'warm' } },
      arrangement: [{ id: 'a1', label: 'Full score', startSec: 0, durationSec: 30, intent: 'Build gently' }],
      tempo: { strategy: 'steady', bpm: 92 }, instrumentation: [{ role: 'pad', timbre: 'sine' }],
      motifs: [], foley: [], voice: { strategy: 'none' }, cues: [],
      mixTarget: { notes: [] },
      requiredCapabilities: ['procedural-synth', 'basic-harmonic-synthesis', 'envelope-automation', 'stereo-mix'],
      preferredComposerIds: ['composer.procedural-web-audio'],
    },
    timeline: { durationSec: 30, tracks: [{ id: 'v', kind: 'video', name: 'Video', clips: [{ id: 'c', sourceId: shot.id, startSec: 0, durationSec: 30, metadata: {} }] }] },
    productionPlan: { status: 'unplanned', unresolvedCapabilities: [], dependencies: [] },
    qualityReport: { status: 'not-run', checks: [], blockers: [], warnings: [] },
  };
}

test('resolves real editorial renderer and procedural composer independently', () => {
  const project = makeProject();
  const result = resolveProductionPlan(project);
  assert.equal(result.productionPlan.status, 'ready');
  assert.equal(result.productionPlan.renderPlan?.shotBindings[0].rendererId, 'renderer.editorial-canvas-2d');
  assert.equal(result.productionPlan.composerPlan?.adapterId, 'composer.procedural-web-audio');
  assert.equal(result.productionPlan.unresolvedCapabilities.length, 0);
});

test('supports intentional silence without inventing a music stem', () => {
  const project = makeProject();
  project.audioSpec.arrangement = [];
  project.audioSpec.instrumentation = [];
  project.audioSpec.emotionalArc = [];
  project.audioSpec.requiredCapabilities = [];
  project.audioSpec.foley = [];
  project.audioSpec.voice = { strategy: 'none' };
  const result = resolveProductionPlan(project);
  assert.equal(result.productionPlan.status, 'ready');
  assert.deepEqual(result.productionPlan.composerPlan?.stemIds, []);
  assert.ok(!result.productionPlan.unresolvedCapabilities.some(gap => gap.subsystem === 'audio'));
});

test('reports missing instrumentation when a music arrangement is requested', () => {
  const project = makeProject();
  project.audioSpec.instrumentation = [];
  const result = resolveProductionPlan(project);
  assert.equal(result.productionPlan.status, 'needs-resolution');
  assert.ok(result.productionPlan.unresolvedCapabilities.some(gap => gap.capability === 'music-instrumentation'));
  assert.ok(!result.productionPlan.composerPlan?.stemIds.includes('music-bed'));
});

test('fails closed when requested visual simulation capability is not installed', () => {
  const project = makeProject();
  project.storyboard.shots[0].visualIntent!.requiredCapabilities.push('particle-simulation');
  const result = resolveProductionPlan(project);
  assert.equal(result.productionPlan.status, 'needs-resolution');
  assert.equal(result.productionPlan.renderPlan, undefined);
  assert.ok(result.productionPlan.unresolvedCapabilities.some(gap => gap.subsystem === 'visual'));
});

test('fails closed for voiceover generation when only instrumental composer is available', () => {
  const project = makeProject();
  project.audioSpec.voice.strategy = 'voiceover';
  const result = resolveProductionPlan(project);
  assert.equal(result.productionPlan.status, 'needs-resolution');
  assert.equal(result.productionPlan.composerPlan, undefined);
  assert.ok(result.productionPlan.unresolvedCapabilities.some(gap => gap.capability.includes('voiceover-generation')));
});

test('fails closed for sampled foley requirement rather than implying oscillator is a sample library', () => {
  const project = makeProject();
  project.audioSpec.requiredCapabilities.push('sample-library');
  const result = resolveProductionPlan(project);
  assert.equal(result.productionPlan.status, 'needs-resolution');
  assert.ok(result.productionPlan.unresolvedCapabilities.some(gap => gap.capability.includes('sample-library')));
});
