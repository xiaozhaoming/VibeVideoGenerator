import test from 'node:test';
import assert from 'node:assert/strict';
import {
  RendererRegistry,
  SkillRegistry,
  VisualGrammarRegistry,
  createDefaultRendererRegistry,
  resolveSceneRenderer,
} from './creativeRegistry';

test('visual grammars are independent of renderer backend identifiers', () => {
  const grammars = new VisualGrammarRegistry();
  grammars.register({
    kind: 'visual-grammar',
    id: 'studio/nocturne',
    version: '1',
    label: '夜曲',
    description: '深色空间与机制演示。',
    recommendedCapabilities: ['canvas-2d'],
  });
  grammars.register({
    kind: 'visual-grammar',
    id: 'studio/fable',
    version: '1',
    label: '寓言',
    description: '角色与分层插画叙事。',
    recommendedCapabilities: ['canvas-2d'],
  });
  grammars.register({
    kind: 'visual-grammar',
    id: 'studio/cinematic-symbolism',
    version: '1',
    label: '电影化象征',
    description: '空间、光线与象征性物体。',
    recommendedCapabilities: ['volumetric-light', 'camera-3d'],
  });

  assert.equal(grammars.list().length, 3);
  assert.equal(grammars.get('studio/nocturne', '1')?.label, '夜曲');
  assert.equal(grammars.get('studio/cinematic-symbolism', '1')?.id, 'studio/cinematic-symbolism');
});

test('renderer resolution selects by capabilities, ratio and explicit preference', () => {
  const registry = new RendererRegistry();
  registry.register({
    kind: 'renderer',
    id: 'canvas',
    version: '1',
    label: 'Canvas',
    description: '2D renderer',
    capabilities: ['canvas-2d', 'frame-seek'],
    supportedAspectRatios: ['16:9', '9:16'],
    priority: 1,
  });
  registry.register({
    kind: 'renderer',
    id: 'webgl',
    version: '1',
    label: 'WebGL',
    description: '3D renderer',
    capabilities: ['camera-3d', 'volumetric-light', 'frame-seek'],
    supportedAspectRatios: ['16:9', '9:16', '1:1'],
    priority: 20,
  });

  const result = registry.resolve({
    requiredCapabilities: ['camera-3d', 'volumetric-light'],
    preferredRendererIds: ['webgl', 'canvas'],
    aspectRatio: '9:16',
  });

  assert.equal(result.status, 'matched');
  if (result.status !== 'matched') throw new Error('Expected renderer match');
  assert.equal(result.renderer.id, 'webgl');
});

test('a fallback renderer is used when the preferred renderer cannot satisfy the request', () => {
  const registry = new RendererRegistry();
  registry.register({
    kind: 'renderer',
    id: 'canvas',
    version: '1',
    label: 'Canvas',
    description: '2D renderer',
    capabilities: ['canvas-2d', 'frame-seek'],
    supportedAspectRatios: ['16:9'],
  });
  registry.register({
    kind: 'renderer',
    id: 'svg',
    version: '1',
    label: 'SVG',
    description: 'Vector renderer',
    capabilities: ['vector-svg', 'frame-seek'],
    supportedAspectRatios: ['16:9', '9:16'],
  });

  const result = registry.resolve({
    requiredCapabilities: ['vector-svg'],
    preferredRendererIds: ['canvas'],
    fallbackRendererIds: ['svg'],
    aspectRatio: '9:16',
  });

  assert.equal(result.status, 'matched');
  if (result.status !== 'matched') throw new Error('Expected fallback match');
  assert.equal(result.renderer.id, 'svg');
});

test('unmatched capabilities are reported instead of silently downgraded', () => {
  const registry = createDefaultRendererRegistry();
  const result = registry.resolve({
    requiredCapabilities: ['camera-3d', 'volumetric-light'],
    preferredRendererIds: ['canvas-2d'],
    aspectRatio: '16:9',
  });

  assert.equal(result.status, 'unmatched');
  if (result.status !== 'unmatched') throw new Error('Expected no match');
  assert.match(result.reason, /No registered renderer/);
  assert.deepEqual(result.candidates[0].missingCapabilities, ['camera-3d', 'volumetric-light']);
});

test('only a Skill that declares a constraint carries that constraint', () => {
  const skills = new SkillRegistry();
  skills.register({
    kind: 'creative-skill',
    id: 'external/vibe-knowledge-film-adapter',
    version: '1',
    label: 'Vibe knowledge film adapter',
    description: 'Optional adapter for a specialized no-voice explainer workflow.',
    stages: ['research', 'storyboard', 'production', 'qa'],
    inputKinds: ['topic', 'reference-video'],
    outputKinds: ['storyboard', 'visual-spec', 'video-project'],
    constraints: {
      aspectRatio: { mode: 'fixed', value: '16:9', reason: 'This particular Skill is authored for 16:9.' },
    },
  });
  skills.register({
    kind: 'creative-skill',
    id: 'studio/open-creative-direction',
    version: '1',
    label: 'Open creative direction',
    description: 'Studio-owned general creative workflow.',
    stages: ['research', 'direction', 'storyboard'],
    inputKinds: ['topic'],
    outputKinds: ['creative-spec'],
  });

  assert.equal(skills.get('external/vibe-knowledge-film-adapter', '1')?.constraints?.aspectRatio?.mode, 'fixed');
  assert.equal(skills.get('studio/open-creative-direction', '1')?.constraints, undefined);
});

test('scene visual intent resolves without coupling grammar id to renderer id', () => {
  const registry = createDefaultRendererRegistry();
  const result = resolveSceneRenderer(
    {
      id: 'third-party/amber-stage',
      requiredCapabilities: ['canvas-2d', 'frame-seek'],
      preferredRendererIds: ['canvas-2d'],
      transitionIntent: 'dissolve',
    },
    '3:4',
    registry
  );

  assert.equal(result.status, 'matched');
  if (result.status !== 'matched') throw new Error('Expected renderer match');
  assert.equal(result.renderer.id, 'canvas-2d');
});

test('rejects a custom output ratio when the active renderer has not declared support', () => {
  const registry = createDefaultRendererRegistry();
  const result = registry.resolve({
    requiredCapabilities: ['canvas-2d'],
    aspectRatio: '4:5',
  });
  assert.equal(result.status, 'unmatched');
});

test('a selected Grammar ratio restriction is local and explicit', () => {
  const registry = createDefaultRendererRegistry();
  const result = resolveSceneRenderer(
    {
      id: 'studio/portrait-fable',
      requiredCapabilities: ['canvas-2d'],
      aspectRatioPolicy: { mode: 'fixed', value: '16:9' },
    },
    '9:16',
    registry
  );
  assert.equal(result.status, 'unmatched');
  if (result.status !== 'unmatched') throw new Error('Expected local ratio policy mismatch');
  assert.match(result.reason, /requires 16:9/);
});
