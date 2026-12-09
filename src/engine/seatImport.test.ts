import test from 'node:test';
import assert from 'node:assert/strict';
import { DEMO_PROJECT } from './presets';
import { parseSeatImport } from './seatImport';

test('imports a complete project and supplies defaults', () => {
  const data = {
    title: 'Seat Generated',
    topic: 'Local test',
    bpm: 120,
    aspectRatio: '9:16',
    scenes: [{
      id: 's1', role: 'hook', durationSec: 5, headline: 'Opening',
      subline: 'One shot', visualType: 'procedural', beatIntensity: 0.8,
      visualProps: {},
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
  const scene = {
    durationSec: 4, headline: 'Preview', subline: 'Demo',
    visualType: 'procedural', beatIntensity: 0.6, visualProps: {},
    drawCode: 'v.drawCircleArc(v.cx, v.cy, v.u * 0.2, 0, Math.PI * 2, v.p);'
  };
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
  assert.throws(() => parseSeatImport(JSON.stringify({
    scenes: [{ headline: 'Unsafe', drawCode: 'fetch(\"https://example.com\")' }]
  }), DEMO_PROJECT), /禁止/);
});
