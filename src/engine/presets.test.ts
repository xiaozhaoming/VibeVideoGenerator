import test from 'node:test';
import assert from 'node:assert/strict';
import { buildFixedStyleOptions, DEMO_PROJECT, STYLE_THEMES } from './presets';

test('buildFixedStyleOptions returns all 5 fixed visual themes instantaneously with valid drawCode', () => {
  const options = buildFixedStyleOptions(DEMO_PROJECT, '测试选题：费马大定理');
  assert.equal(options.length, Object.keys(STYLE_THEMES).length);

  const themeIds = new Set(options.map((o) => o.themeId));
  assert.equal(themeIds.size, 5);
  for (const opt of options) {
    assert.ok(opt.sampleScene.drawCode && opt.sampleScene.drawCode.trim().length > 20);
    assert.equal(opt.palettePreview.length, 3);
  }
});

test('buildFixedStyleOptions adapts headline cleanly when topic changes', () => {
  const emptySceneProject = {
    ...DEMO_PROJECT,
    topic: '新的自定选题',
    scenes: [],
  };
  const options = buildFixedStyleOptions(emptySceneProject, '黑洞蒸发与霍金辐射');
  assert.equal(options[0].sampleScene.headline, '黑洞蒸发与霍金辐射');
});
