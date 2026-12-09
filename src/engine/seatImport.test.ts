import test from 'node:test';
import assert from 'node:assert/strict';
import { DEMO_PROJECT } from './presets';
import { parseSeatImport } from './seatImport';

test('imports a complete project and supplies defaults', () => {
  const data = {
    title: 'Seat Generated', topic: 'Local test', bpm: 120, aspectRatio: '9:16',
    scenes: [{
      id: 's1', role: 'hook', durationSec: 5, headline: 'Opening', subline: 'One shot',
      visualType: 'procedural', beatIntensity: 0.8, visualProps: {},
      drawCode: 'v.drawCircleArc(v.cx, v.cy, v.u * 0.2, 0, Math.PI * 2, v.p);'
    }]
  };
  const result = parseSeatImport(JSON.stringify(data), DEMO_PROJECT, 100);
  assert.equal(result.kind, 'project');
  if (result.kind !== 'project') throw new Error('Expected project');
  assert.equal(result.project.title, 'Seat Generated');
  assert.equal(result.project.pacingArc, 'auto');
});

test('imports two creative direction previews', () => {
  const scene = { durationSec: 4, headline: 'Preview', subline: 'Demo', visualType: 'procedural', beatIntensity: 0.6, visualProps: {}, drawCode: 'v.drawCircleArc(v.cx, v.cy, v.u * 0.2, 0, Math.PI * 2, v.p);' };
  const result = parseSeatImport(JSON.stringify({
    kind: 'creative-preview', topic: 'Example', targetDurationSec: 120,
    options: [
      { id: 'a', name: 'A', themeId: 'obsidian-gold', visualDirection: 'Gold', hookConcept: 'Hook', recommendedBpm: 100, sampleScene: scene },
      { id: 'b', name: 'B', themeId: 'cyan-blueprint', visualDirection: 'Blue', hookConcept: 'Hook B', recommendedBpm: 110, sampleScene: scene }
    ]
  }), DEMO_PROJECT);
  assert.equal(result.kind, 'creative-preview');
  if (result.kind !== 'creative-preview') throw new Error('Expected preview');
  assert.equal(result.preview.options.length, 2);
});

test('rejects empty and unsafe project JSON', () => {
  assert.throws(() => parseSeatImport('', DEMO_PROJECT), /为空/);
  assert.throws(() => parseSeatImport(JSON.stringify({ scenes: [] }), DEMO_PROJECT), /scenes/);
  assert.throws(() => parseSeatImport(JSON.stringify({ scenes: [{ headline: 'Unsafe', drawCode: 'fetch(\"https://example.com\")' }] }), DEMO_PROJECT), /禁止/);
});

test('imports open-ended Skill and visual grammar metadata without enum changes', () => {
  const scene = {
    durationSec: 4, headline: 'A visual example', subline: 'A scene',
    visualType: 'procedural', beatIntensity: 0.6, visualProps: {},
    visualIntent: {
      id: 'studio/cinematic-symbolism',
      requiredCapabilities: ['camera-3d', 'volumetric-light'],
      preferredRendererIds: ['webgl-scene'],
      fallbackRendererIds: ['canvas-2d'],
      transitionIntent: 'dissolve'
    }
  };
  const result = parseSeatImport(JSON.stringify({
    kind: 'creative-preview',
    topic: 'Example',
    targetDurationSec: 60,
    options: [
      {
        id: 'cinematic', name: 'Cinematic', themeId: 'obsidian-gold',
        visualDirection: 'Symbolic space', hookConcept: 'A door',
        recommendedBpm: 96, sampleScene: scene,
        skillIds: ['studio/humanistic-storytelling'],
        visualGrammar: {
          id: 'studio/cinematic-symbolism',
          requiredCapabilities: ['camera-3d', 'volumetric-light'],
          preferredRendererIds: ['webgl-scene'],
          aspectRatioPolicy: { mode: 'adaptive', allowed: ['9:16', '16:9'], allowReframe: true }
        }
      },
      {
        id: 'science', name: 'Science', themeId: 'cyan-blueprint',
        visualDirection: 'Simulation', hookConcept: 'A fracture',
        recommendedBpm: 104, sampleScene: {
          ...scene,
          visualIntent: { id: 'third-party/stress-map', requiredCapabilities: ['canvas-2d'] }
        },
        visualGrammar: { id: 'third-party/stress-map' }
      }
    ]
  }), DEMO_PROJECT);

  assert.equal(result.kind, 'creative-preview');
  if (result.kind !== 'creative-preview') throw new Error('Expected preview');
  assert.equal(result.preview.options[0].visualGrammar?.id, 'studio/cinematic-symbolism');
  assert.deepEqual(result.preview.options[0].skillIds, ['studio/humanistic-storytelling']);
  assert.equal(result.preview.options[0].sampleScene.visualIntent?.id, 'studio/cinematic-symbolism');
  assert.equal(result.preview.options[0].sampleScene.visualIntent?.transitionIntent, 'dissolve');
  assert.equal(result.preview.options[0].visualGrammar?.aspectRatioPolicy?.mode, 'adaptive');
});

test('accepts open-ended aspect-ratio tokens as local Skill/Grammar metadata', () => {
  const scene = {
    durationSec: 4, headline: 'Preview', subline: 'Demo',
    visualType: 'procedural', beatIntensity: 0.6, visualProps: {}
  };
  const result = parseSeatImport(JSON.stringify({
    kind: 'creative-preview', topic: 'Example',
    options: [
      { id: 'a', sampleScene: scene, visualGrammar: { id: 'x', aspectRatioPolicy: { mode: 'fixed', value: '2.35:1' } } },
      { id: 'b', sampleScene: scene }
    ]
  }), DEMO_PROJECT);
  assert.equal(result.kind, 'creative-preview');
  if (result.kind !== 'creative-preview') throw new Error('Expected preview');
  assert.deepEqual(result.preview.options[0].visualGrammar?.aspectRatioPolicy, {
    mode: 'fixed', value: '2.35:1', reason: undefined
  });
});

test('rejects malformed aspect-ratio tokens', () => {
  const scene = {
    durationSec: 4, headline: 'Preview', subline: 'Demo',
    visualType: 'procedural', beatIntensity: 0.6, visualProps: {}
  };
  assert.throws(() => parseSeatImport(JSON.stringify({
    kind: 'creative-preview', topic: 'Example',
    options: [
      { id: 'a', sampleScene: scene, visualGrammar: { id: 'x', aspectRatioPolicy: { mode: 'fixed', value: 'portrait' } } },
      { id: 'b', sampleScene: scene }
    ]
  }), DEMO_PROJECT), /有效的宽:高比例/);
});

test('preserves CreativeSpec V2 metadata when importing a complete project', () => {
  const result = parseSeatImport(JSON.stringify({
    title: 'Creative Spec project',
    topic: 'A humanistic short film',
    aspectRatio: '16:9',
    scenes: [{
      id: 's1', role: 'hook', durationSec: 5, headline: 'Opening', subline: '',
      visualType: 'procedural', beatIntensity: 0.7, visualProps: {}
    }],
    creativeSpec: {
      kind: 'creative-spec',
      schemaVersion: 2,
      brief: { topic: 'A humanistic short film', targetDurationSec: 60 },
      direction: {
        editorialThesis: 'Small actions accumulate into distance.',
        audienceOutcome: 'Understand how trust changes.',
        skillIds: ['studio/humanistic-storytelling']
      },
      visual: {
        grammarSelections: [{
          id: 'studio/cinematic-symbolism',
          requiredCapabilities: ['camera-3d', 'volumetric-light'],
          aspectRatioPolicy: { mode: 'adaptive', allowed: ['9:16', '16:9', '2.35:1'] }
        }]
      },
      production: {
        preferredAspectRatio: '2.35:1',
        outputAspectRatios: ['16:9', '9:16', '2.35:1'],
        allowPostExportReframe: true
      }
    }
  }), DEMO_PROJECT);

  assert.equal(result.kind, 'project');
  if (result.kind !== 'project') throw new Error('Expected project');
  assert.equal(result.project.creativeSpec?.kind, 'creative-spec');
  assert.deepEqual(result.project.creativeSpec?.direction.skillIds, ['studio/humanistic-storytelling']);
  assert.equal(result.project.creativeSpec?.visual.grammarSelections[0].id, 'studio/cinematic-symbolism');
  assert.equal(result.project.creativeSpec?.production.preferredAspectRatio, '2.35:1');
});

test('rejects malformed CreativeSpec V2 metadata rather than silently dropping it', () => {
  const source = {
    title: 'Bad Creative Spec', topic: 'Example',
    scenes: [{
      id: 's1', role: 'hook', durationSec: 5, headline: 'Opening', subline: '',
      visualType: 'procedural', beatIntensity: 0.7, visualProps: {}
    }],
    creativeSpec: {
      kind: 'creative-spec', schemaVersion: 2,
      brief: { topic: 'Example', targetDurationSec: 60 },
      direction: { editorialThesis: 'Thesis', audienceOutcome: 'Outcome' },
      visual: { grammarSelections: [] },
      production: { preferredAspectRatio: 'portrait' }
    }
  };
  assert.throws(() => parseSeatImport(JSON.stringify(source), DEMO_PROJECT), /有效的宽:高比例/);
});
