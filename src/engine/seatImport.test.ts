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

test('keeps a Grammar-local open ratio token and resolves it as an explicit miss', async () => {
  const { createDefaultRendererRegistry, resolveSceneRenderer } = await import('./creativeRegistry');
  const result = parseSeatImport(JSON.stringify({
    title: 'Scope token project', topic: 'Scope token', aspectRatio: '16:9',
    scenes: [{
      id: 's1', role: 'hook', durationSec: 5, headline: 'Opening', subline: '',
      visualType: 'procedural', beatIntensity: 0.7, visualProps: {}
    }],
    creativeSpec: {
      kind: 'creative-spec', schemaVersion: 2,
      brief: { topic: 'Scope token', targetDurationSec: 60 },
      direction: { editorialThesis: 'Thesis', audienceOutcome: 'Outcome' },
      visual: {
        grammarSelections: [{
          id: 'studio/cinematic-symbolism',
          // 2.35:1 is not one of the four UI ratios; it must survive import verbatim.
          aspectRatioPolicy: { mode: 'adaptive', allowed: ['16:9', '2.35:1'] },
          requiredCapabilities: ['canvas-2d']
        }]
      },
      production: { preferredAspectRatio: '2.35:1' }
    }
  }), DEMO_PROJECT);

  assert.equal(result.kind, 'project');
  if (result.kind !== 'project') throw new Error('Expected project');
  const selection = result.project.creativeSpec?.visual.grammarSelections[0];
  assert.equal(selection?.aspectRatioPolicy?.mode, 'adaptive');
  const policy = selection?.aspectRatioPolicy;
  assert.ok(policy && policy.mode === 'adaptive');
  // The local token is preserved, not collapsed to the global four-ratio enum.
  assert.deepEqual(policy.allowed, ['16:9', '2.35:1']);
  assert.deepEqual(result.project.creativeSpec?.production.outputAspectRatios, undefined);

  // Imported metadata must still drive renderer resolution: 2.35:1 exceeds
  // what the local Canvas renderer implements, so it must report a miss
  // instead of quietly rendering a squeezed 16:9 frame.
  const registry = createDefaultRendererRegistry();
  const resolved = resolveSceneRenderer(selection!, '2.35:1', registry);
  assert.equal(resolved.status, 'unmatched');
  if (resolved.status !== 'unmatched') throw new Error('Expected explicit miss for 2.35:1');

  // The same selection on a supported global ratio still resolves.
  const okResolution = resolveSceneRenderer(selection!, '16:9', registry);
  assert.equal(okResolution.status, 'matched');
});

test('projects an imported creativeSpec into a preview card that exposes missing capabilities', async () => {
  const { buildCreativeSpecIntentOption } = await import('./presets');
  const { createDefaultRendererRegistry, resolveSceneRenderer } = await import('./creativeRegistry');
  const result = parseSeatImport(JSON.stringify({
    title: 'Projected intent', topic: 'Projected', aspectRatio: '16:9',
    scenes: [{
      id: 's1', role: 'hook', durationSec: 5, headline: 'Opening', subline: '',
      visualType: 'procedural', beatIntensity: 0.7, visualProps: {}
    }],
    creativeSpec: {
      kind: 'creative-spec', schemaVersion: 2,
      brief: { topic: 'Projected', targetDurationSec: 30 },
      direction: { editorialThesis: 'Thesis', audienceOutcome: 'Outcome' },
      visual: {
        grammarSelections: [{
          id: 'studio/cinematic-symbolism',
          requiredCapabilities: ['camera-3d', 'volumetric-light']
        }]
      },
      production: {}
    }
  }), DEMO_PROJECT);
  if (result.kind !== 'project') throw new Error('Expected project');

  const option = buildCreativeSpecIntentOption(result.project);
  assert.ok(option, 'a creativeSpec-bearing project must yield a preview card');
  assert.deepEqual(option!.visualGrammar?.requiredCapabilities, ['camera-3d', 'volumetric-light']);

  // The card must resolve to an explicit miss, so the UI shows the gap rather
  // than painting a Canvas sketch and calling it a 3D sample.
  const registry = createDefaultRendererRegistry();
  const resolved = resolveSceneRenderer(option!.visualGrammar!, '16:9', registry);
  assert.equal(resolved.status, 'unmatched');
  if (resolved.status !== 'unmatched') throw new Error('Expected miss');
  assert.match(resolved.reason, /camera-3d/);
});

test('a legacy project without creativeSpec yields no synthetic preview card', async () => {
  const { buildCreativeSpecIntentOption } = await import('./presets');
  const result = parseSeatImport(JSON.stringify({
    title: 'V1 project', topic: 'V1', aspectRatio: '9:16',
    scenes: [{
      id: 's1', role: 'hook', durationSec: 5, headline: 'Opening', subline: '',
      visualType: 'procedural', beatIntensity: 0.7, visualProps: {}
    }]
  }), DEMO_PROJECT);
  if (result.kind !== 'project') throw new Error('Expected project');
  assert.equal(result.project.creativeSpec, undefined);
  assert.equal(buildCreativeSpecIntentOption(result.project), undefined);
});
