import test from 'node:test';
import assert from 'node:assert/strict';
import { migrateVibeProjectToV3 } from './legacyProjectAdapter';
import {
  creativeProjectV3ToVibeProject,
  synchronizeVibeProjectToCreativeProjectV3,
} from './creativeProjectV3Bridge';
import type { VibeProject, VibeScene } from '../types/vibe';

const legacyFixture: VibeProject = {
  id: 'legacy-bridge',
  title: 'Bridge test',
  topic: 'A topic that needs its own visual language',
  aspectRatio: '16:9',
  themeId: 'dark-math',
  audioStyleId: 'minimal-glass',
  bpm: 96,
  targetDurationSec: 8,
  factsSummary: ['One imported fact'],
  scenes: [
    { id: 'shot-a', role: 'hook', durationSec: 3, headline: 'A question', subline: 'First passage',
      visualType: 'procedural', beatIntensity: 0.6, visualProps: {} },
    { id: 'shot-b', role: 'core', durationSec: 5, headline: 'The reveal', subline: 'Second passage',
      visualType: 'procedural', beatIntensity: 0.7, visualProps: {} },
  ],
  updatedAt: Date.parse('2026-12-10T00:00:00.000Z'),
};

test('V3 projects into the V2 editor without copying arbitrary model code', () => {
  const canonical = migrateVibeProjectToV3(legacyFixture, {
    importedAt: '2026-12-10T00:00:00.000Z',
  });
  const projected = creativeProjectV3ToVibeProject(canonical, {
    themeId: 'editorial-paper',
    audioStyleId: 'minimal-glass',
    etherealVocal: false,
  });
  assert.equal(projected.id, canonical.id);
  assert.equal(projected.creativeProjectV3?.schemaVersion, 3);
  assert.equal(projected.themeId, 'editorial-paper');
  assert.equal(projected.audioStyleId, 'minimal-glass');
  assert.equal(projected.scenes.length, canonical.storyboard.shots.length);
  assert.ok(projected.scenes.every(scene => scene.drawCode === undefined));
  assert.equal(projected.scenes[0].visualIntent?.id,
    canonical.storyboard.shots[0].visualIntent?.grammarId ?? canonical.visualSpec.masterSystem.grammarId);
});

test('V2 scene edits synchronise narrative and timing into the canonical V3 timeline', () => {
  const canonical = migrateVibeProjectToV3(legacyFixture, {
    importedAt: '2026-12-10T00:00:00.000Z',
  });
  const projected = creativeProjectV3ToVibeProject(canonical, { themeId: 'dark-math' });
  const added: VibeScene = {
    id: 'shot-c', role: 'outro', durationSec: 2, headline: 'A new ending',
    subline: 'Closing thought', visualType: 'procedural', beatIntensity: 0.4,
    visualIntent: projected.scenes[0].visualIntent, visualProps: {},
  };
  const edited: VibeProject = {
    ...projected,
    scenes: [
      { ...projected.scenes[0], durationSec: 4, headline: 'Reframed opening', subline: 'New context' },
      projected.scenes[1],
      added,
    ],
  };
  const synchronized = synchronizeVibeProjectToCreativeProjectV3(edited);
  assert.ok(synchronized);
  assert.equal(synchronized.storyboard.shots.length, 3);
  assert.equal(synchronized.storyboard.shots[0].narrationOrText, 'Reframed opening\nNew context');
  assert.equal(synchronized.storyboard.shots[0].durationSec, 4);
  assert.equal(synchronized.storyboard.totalDurationSec, 11);
  assert.equal(synchronized.timeline.durationSec, 11);
  assert.equal(synchronized.timeline.tracks.find(track => track.kind === 'video')?.clips.length, 3);
});
