import test from 'node:test';
import assert from 'node:assert/strict';
import { migrateVibeProjectToV3 } from './legacyProjectAdapter';
import { validateCreativeProjectSpecV3 } from './creativeProjectV3';
import type { VibeProject } from '../types/vibe';

const legacyFixture: VibeProject = {
  id: 'legacy-1', title: 'Legacy test', topic: 'Entropy and order', aspectRatio: '16:9',
  themeId: 'obsidian-gold', audioStyleId: 'minimal-glass', bpm: 92, targetDurationSec: 8,
  factsSummary: ['A source-less imported fact'], scenes: [
    { id: 'scene-a', role: 'hook', durationSec: 3, headline: 'Question', subline: 'A hook',
      visualType: 'kinetic-hook', beatIntensity: 0.8, visualProps: {} },
    { id: 'scene-b', role: 'core', durationSec: 5, headline: 'Insight', subline: 'A reveal',
      visualType: 'procedural', beatIntensity: 0.5, audioMode: 'hush', visualProps: {} },
  ], updatedAt: 1760000000000,
};

test('migrates legacy scenes to open-ended V3 shots and timeline without fixed shot count', () => {
  const migrated = migrateVibeProjectToV3(legacyFixture, { importedAt: '2026-12-10T00:00:00.000Z', createId: prefix => `${prefix}-fixture` });
  assert.equal(migrated.schemaVersion, 3);
  assert.equal(migrated.storyboard.shots.length, 2);
  assert.equal(migrated.storyboard.totalDurationSec, 8);
  assert.equal(migrated.timeline.tracks[0].clips.length, 2);
  assert.equal(migrated.audioSpec.grammar.id, 'legacy.procedural-audio/minimal-glass');
  assert.equal(migrated.productionPlan.status, 'needs-resolution');
  assert.equal(migrated.researchPack.facts[0].confidence, 'unverified');
  assert.equal(validateCreativeProjectSpecV3(migrated).valid, true);
});

test('preserves existing CreativeSpec direction and grammar IDs when present', () => {
  const project: VibeProject = {
    ...legacyFixture,
    creativeSpec: {
      kind: 'creative-spec', schemaVersion: 2,
      brief: { topic: 'Entropy', targetDurationSec: 8, audience: 'Curious adults', intendedOutcome: 'Understand irreversibility' },
      direction: { editorialThesis: 'Time is a one-way street', audienceOutcome: 'See time differently', narrativeApproach: 'Metaphor-led' },
      visual: { grammarSelections: [{ id: 'studio.kinetic-poetry', version: '1.2.0', parameters: { density: 0.7 } }] },
      production: { preferredAspectRatio: '16:9' },
    },
  };
  const migrated = migrateVibeProjectToV3(project, { createId: prefix => prefix });
  assert.equal(migrated.visualSpec.masterSystem.grammarId, 'studio.kinetic-poetry');
  assert.equal(migrated.direction.editorialThesis, 'Time is a one-way street');
  assert.equal(migrated.brief.audience, 'Curious adults');
});

test('validator rejects wrong version, missing independent audio grammar and invalid shot duration', () => {
  const migrated = migrateVibeProjectToV3(legacyFixture);
  const invalid = structuredClone(migrated) as Record<string, any>;
  invalid.schemaVersion = 2;
  invalid.audioSpec.grammar.id = '';
  invalid.storyboard.shots[0].durationSec = 0;
  const result = validateCreativeProjectSpecV3(invalid);
  assert.equal(result.valid, false);
  assert.ok(result.issues.some(issue => issue.path === 'schemaVersion'));
  assert.ok(result.issues.some(issue => issue.path === 'audioSpec.grammar.id'));
  assert.ok(result.issues.some(issue => issue.path === 'storyboard.shots[0].durationSec'));
});

test('rejects empty storyboard rather than inventing a default six-shot sequence', () => {
  const migrated = migrateVibeProjectToV3(legacyFixture);
  const invalid = structuredClone(migrated) as Record<string, any>;
  invalid.storyboard.shots = [];
  assert.equal(validateCreativeProjectSpecV3(invalid).valid, false);
});


test('validates timeline boundaries, unique shot IDs and ISO timestamps', () => {
  const migrated = migrateVibeProjectToV3(legacyFixture);
  const invalid = structuredClone(migrated) as Record<string, any>;
  invalid.storyboard.shots[1].id = invalid.storyboard.shots[0].id;
  invalid.timeline.tracks[0].clips[0].durationSec = 99;
  invalid.createdAt = 'not-a-date';
  const result = validateCreativeProjectSpecV3(invalid);
  assert.equal(result.valid, false);
  assert.ok(result.issues.some(issue => issue.path === 'storyboard.shots[1].id'));
  assert.ok(result.issues.some(issue => issue.path.includes('timeline.tracks[0].clips[0]')));
  assert.ok(result.issues.some(issue => issue.path === 'createdAt'));
});

test('rejects timeline duration drift from storyboard duration', () => {
  const migrated = migrateVibeProjectToV3(legacyFixture);
  const invalid = structuredClone(migrated) as Record<string, any>;
  invalid.timeline.durationSec = 9;
  const result = validateCreativeProjectSpecV3(invalid);
  assert.equal(result.valid, false);
  assert.ok(result.issues.some(issue => issue.path === 'timeline.durationSec'));
});


test('shot density is optional, accepts supported preferences and rejects unknown values', () => {
  const project = migrateVibeProjectToV3(legacyFixture);
  assert.equal(validateCreativeProjectSpecV3(project).valid, true);

  project.brief.shotDensity = 'very-dense';
  assert.equal(validateCreativeProjectSpecV3(project).valid, true);

  const invalid = structuredClone(project) as Record<string, any>;
  invalid.brief.shotDensity = 'unlimited';
  const result = validateCreativeProjectSpecV3(invalid);
  assert.equal(result.valid, false);
  assert.ok(result.issues.some(issue => issue.path === 'brief.shotDensity'));
});
