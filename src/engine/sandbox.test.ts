import test from 'node:test';
import assert from 'node:assert/strict';
import {
  compileSceneScript,
  createVibeHelpers,
  hexToRgba,
  validateAndDryRunDrawCode,
} from './sandbox';
import { STYLE_THEMES } from './presets';

test('compileSceneScript compiles valid procedural drawing script and caches cleanly', () => {
  const res1 = compileSceneScript('v.drawCircleArc(v.cx, v.cy, v.u * 0.2, 0, Math.PI * 2, v.p);');
  const res2 = compileSceneScript('v.drawCircleArc(v.cx, v.cy, v.u * 0.2, 0, Math.PI * 2, v.p);');
  assert.equal(res1.error, null);
  assert.ok(typeof res1.fn === 'function');
  assert.equal(res1.fn, res2.fn);
});

test('compileSceneScript blocks restricted browser/network globals', () => {
  const bad = compileSceneScript('fetch("https://example.com");');
  assert.equal(bad.fn, null);
  assert.ok(bad.error && bad.error.includes('restricted'));
});

test('compileSceneScript reports syntax errors safely without throwing', () => {
  const broken = compileSceneScript('const x = (;');
  assert.equal(broken.fn, null);
  assert.ok(broken.error);
});

test('hexToRgba converts 6-digit hex cleanly', () => {
  assert.equal(hexToRgba('#D4AF37', 0.5), 'rgba(212, 175, 55, 0.5)');
});

test('drawPath accepts both [x, y] tuples and {x, y} point objects without throwing', () => {
  const strokes: Array<[number, number]> = [];
  const mockCtx = {
    save() {},
    restore() {},
    beginPath() {},
    moveTo(x: number, y: number) {
      strokes.push([x, y]);
    },
    lineTo(x: number, y: number) {
      strokes.push([x, y]);
    },
    stroke() {},
    fill() {},
  } as unknown as CanvasRenderingContext2D;

  const helpers = createVibeHelpers(mockCtx, {
    w: 1280,
    h: 720,
    cx: 640,
    cy: 360,
    u: 720,
    t: 1,
    p: 1,
    beat: 0.5,
    isPortrait: false,
    theme: STYLE_THEMES['obsidian-gold'],
    accent: '#EAB308',
  });

  helpers.drawPath(
    [
      { x: 10, y: 20 },
      [110, 20],
      { x: 110, y: 120 },
    ],
    1
  );
  assert.equal(strokes.length, 3);
  assert.deepEqual(strokes[0], [10, 20]);
});

test('validateAndDryRunDrawCode passes concrete story drawCode and rejects crashes/stubs', () => {
  const storyCode = `
    const e = v.ease(v.p);
    v.drawGlowCurve([[v.w*0.15, v.cy+40], [v.cx, v.cy-40], [v.w*0.85, v.cy-10]], e, v.accent, 2.5);
    v.drawSilhouette('toddler', v.w*0.2, v.cy+10, v.u*0.09, v.ink, e);
    v.drawPillTag('1岁 · 蹒跚学步', v.w*0.2, v.cy-55, v.secondary, e);
    v.drawSilhouette('elder', v.w*0.8, v.cy-25, v.u*0.09, v.accent, e);
    v.drawPillTag('坦然面对岁月', v.w*0.8, v.cy-85, v.accent, e);
  `;
  const okRes = validateAndDryRunDrawCode(storyCode, { isLight: true, isPortrait: true });
  assert.equal(okRes.ok, true);
  assert.ok(okRes.drawCalls >= 10);

  const crashRes = validateAndDryRunDrawCode('unknownVar.foo();');
  assert.equal(crashRes.ok, false);
  assert.ok(crashRes.error);

  const stubRes = validateAndDryRunDrawCode('const a = 1 + 1;');
  assert.equal(stubRes.ok, false);
  assert.ok(stubRes.error && stubRes.error.includes('too few draw calls'));
});


