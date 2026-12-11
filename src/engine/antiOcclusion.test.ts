import assert from 'node:assert/strict';
import test from 'node:test';
import { sanitizeAndValidateSvg, splitSvgIntoDepthLayers } from './svgLayer.js';
import {
  createProtectedDrawContext,
  createVibeHelpers,
  validateAndDryRunDrawCode,
} from './sandbox.js';
import { computeLayoutZones } from './renderer.js';
import { STYLE_THEMES } from './presets.js';
import type { AspectRatio, SceneLayoutMode } from '../types/vibe.js';

function rectsOverlap(
  a: { x: number; y: number; w: number; h: number },
  b: { x: number; y: number; w: number; h: number }
): boolean {
  if (a.w <= 0 || a.h <= 0 || b.w <= 0 || b.h <= 0) return false;
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

test('sanitizeAndValidateSvg strips large opaque backdrop rects regardless of attribute order while preserving subject rects', () => {
  const rawSvg = `<svg viewBox="0 0 800 640" xmlns="http://www.w3.org/2000/svg">
    <rect fill="#05070E" height="640" width="800" x="0" y="0" />
    <rect y="20" x="20" height="580" width="760" fill="#111827" opacity="0.9" />
    <rect x="0" y="0" width="800" height="640" fill="none" stroke="#F5C451" stroke-width="2" />
    <rect x="260" y="210" width="280" height="160" fill="#C2410C" rx="8" />
    <circle cx="320" cy="400" r="24" fill="#F5C451" />
    <path d="M260 210 L540 210 L540 370" stroke="#FAF8F5" stroke-width="4" fill="none" />
  </svg>`;

  const res = sanitizeAndValidateSvg(rawSvg);
  assert.equal(res.valid, true, res.error);
  // Large opaque slabs must be gone
  assert.equal(res.sanitizedSvg.includes('#05070E'), false);
  assert.equal(res.sanitizedSvg.includes('#111827'), false);
  // Transparent frame rect + actual subject container rect must remain intact
  assert.equal(res.sanitizedSvg.includes('fill="none"'), true);
  assert.equal(res.sanitizedSvg.includes('fill="#C2410C"'), true);
});

test('validateAndDryRunDrawCode rejects opaque fillRect, rect+fill, and clearRect slabs while accepting clean overlay code', () => {
  const badFillRect = `
    ctx.fillStyle = '#05070E';
    ctx.fillRect(0, 0, v.w, v.h);
    v.drawGlowDot(v.cx, v.cy, 20);
    v.drawLine(0, 0, 100, 100, v.p);
  `;
  const r1 = validateAndDryRunDrawCode(badFillRect);
  assert.equal(r1.ok, false);
  assert.match(r1.error || '', /fillRect|不透明/);

  const badRectFill = `
    ctx.beginPath();
    ctx.rect(0, 0, v.w * 0.9, v.h * 0.9);
    ctx.fillStyle = 'rgba(10, 14, 24, 0.95)';
    ctx.fill();
    v.drawGlowDot(v.cx, v.cy, 20);
  `;
  const r2 = validateAndDryRunDrawCode(badRectFill);
  assert.equal(r2.ok, false);
  assert.match(r2.error || '', /不透明矩形/);

  const badClearRect = `
    ctx.clearRect(0, 0, v.w, v.h);
    v.drawGlowDot(v.cx, v.cy, 20);
    v.drawLine(0, 0, 100, 100, v.p);
  `;
  const r3 = validateAndDryRunDrawCode(badClearRect);
  assert.equal(r3.ok, false);
  assert.match(r3.error || '', /clearRect/);

  const cleanOverlay = `
    const ringR = v.u * 0.34;
    v.drawCircleArc(v.cx, v.cy, ringR, 0, Math.PI * 1.6, v.p, v.accent, 2.5, 0.72);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + v.t * 0.4;
      v.drawGlowDot(v.cx + Math.cos(a) * ringR, v.cy + Math.sin(a) * ringR, 5, v.secondary, 0.65);
    }
  `;
  const r4 = validateAndDryRunDrawCode(cleanOverlay);
  assert.equal(r4.ok, true, r4.error || undefined);
});

test('createProtectedDrawContext drops runtime large opaque fillRect & clearRect and caps additive lighter alpha over SVG', () => {
  const calls: Array<{ op: string; alpha: number; rw?: number; rh?: number }> = [];
  const fakeState = {
    fillStyle: '#000000',
    strokeStyle: '#ffffff',
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    beginPath() {},
    rect() {},
    fillRect(_x: number, _y: number, rw: number, rh: number) {
      calls.push({ op: 'fillRect', alpha: fakeState.globalAlpha, rw, rh });
    },
    clearRect(_x: number, _y: number, rw: number, rh: number) {
      calls.push({ op: 'clearRect', alpha: fakeState.globalAlpha, rw, rh });
    },
    fill() {
      calls.push({ op: 'fill', alpha: fakeState.globalAlpha });
    },
    stroke() {
      calls.push({ op: 'stroke', alpha: fakeState.globalAlpha });
    },
  };
  const fakeRealCtx = fakeState as unknown as CanvasRenderingContext2D;

  const protectedCtx = createProtectedDrawContext(fakeRealCtx, {
    width: 1000,
    height: 1000,
    hasSvgArt: true,
  });

  // 1) Large opaque fillRect (>= 20% area) should be silently dropped
  protectedCtx.fillStyle = '#05070E';
  protectedCtx.globalAlpha = 0.95;
  protectedCtx.fillRect(0, 0, 800, 800);
  assert.equal(calls.length, 0);

  // 2) Large clearRect (>= 10% area) should be silently dropped
  protectedCtx.clearRect(0, 0, 500, 500);
  assert.equal(calls.length, 0);

  // 3) Small accent fillRect should pass through
  protectedCtx.fillRect(10, 10, 40, 40);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].op, 'fillRect');

  // 4) Additive 'lighter' draw over SVG must cap globalAlpha <= 0.35 and restore previous alpha afterwards
  protectedCtx.globalCompositeOperation = 'lighter';
  protectedCtx.globalAlpha = 0.9;
  protectedCtx.fill();
  assert.equal(calls.length, 2);
  assert.equal(calls[1].op, 'fill');
  assert.ok(calls[1].alpha <= 0.35);
  assert.equal(protectedCtx.globalAlpha, 0.9);
});

test('computeLayoutZones guarantees strictly disjoint artRect and textRect across all ratios and layout modes', () => {
  const ratios: Array<{ ratio: AspectRatio; w: number; h: number }> = [
    { ratio: '9:16', w: 1080, h: 1920 },
    { ratio: '16:9', w: 1920, h: 1080 },
    { ratio: '3:4', w: 1080, h: 1440 },
    { ratio: '1:1', w: 1080, h: 1080 },
  ];
  const modes: SceneLayoutMode[] = ['cinema-bottom', 'hero-stamp', 'split-left', 'interlude'];

  for (const { ratio, w, h } of ratios) {
    for (const mode of modes) {
      const zones = computeLayoutZones(ratio, mode, w, h);
      assert.equal(
        rectsOverlap(zones.artRect, zones.textRect),
        false,
        `artRect and textRect overlapped for ${ratio} / ${mode}`
      );

      if (mode === 'interlude') {
        assert.equal(zones.effectiveLayout, 'interlude');
        assert.equal(zones.artRect.w, 0);
        assert.equal(zones.artRect.h, 0);
      } else if (mode === 'split-left') {
        if (ratio === '9:16' || ratio === '3:4') {
          assert.equal(zones.effectiveLayout, 'cinema-bottom');
          assert.ok(zones.artRect.y + zones.artRect.h < zones.textRect.y);
        } else {
          assert.equal(zones.effectiveLayout, 'split-left');
          assert.ok(zones.textRect.x + zones.textRect.w < zones.artRect.x);
        }
      } else {
        assert.ok(zones.artRect.y + zones.artRect.h < zones.textRect.y);
      }
    }
  }
});

test('splitSvgIntoDepthLayers extracts layer-bg, layer-hero, layer-fg preserving shared defs and viewBox', () => {
  const threePlaneSvg = `<svg viewBox="0 0 800 640" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="goldGrad" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#F5C451"/>
        <stop offset="100%" stop-color="#C2410C"/>
      </linearGradient>
    </defs>
    <g id="layer-bg">
      <circle cx="400" cy="320" r="240" fill="none" stroke="#F5C451" stroke-opacity="0.2"/>
    </g>
    <g id="layer-hero">
      <g class="nested-hull">
        <path d="M180 340 L620 340 L570 430 L230 430 Z" fill="url(#goldGrad)"/>
      </g>
      <rect x="260" y="250" width="120" height="80" fill="#7DD3FC"/>
    </g>
    <g id="layer-fg">
      <circle cx="640" cy="210" r="14" fill="#FAF8F5"/>
    </g>
  </svg>`;

  const sanitized = sanitizeAndValidateSvg(threePlaneSvg);
  assert.equal(sanitized.valid, true, sanitized.error);

  const split = splitSvgIntoDepthLayers(sanitized.sanitizedSvg);
  assert.equal(split.hasMultiLayer, true);
  assert.ok(split.bgSvg && split.bgSvg.includes('id="layer-bg"') && split.bgSvg.includes('id="goldGrad"'));
  assert.ok(
    split.heroSvg &&
      split.heroSvg.includes('id="layer-hero"') &&
      split.heroSvg.includes('nested-hull') &&
      split.heroSvg.includes('id="goldGrad"')
  );
  assert.ok(split.fgSvg && split.fgSvg.includes('id="layer-fg"') && !split.fgSvg.includes('nested-hull'));

  // Flat single-layer SVG should stay single-layer
  const flatSvg = `<svg viewBox="0 0 800 640" xmlns="http://www.w3.org/2000/svg">
    <circle cx="400" cy="320" r="100" fill="#F5C451"/>
    <path d="M200 400 L600 400" stroke="#7DD3FC" stroke-width="4"/>
    <rect x="340" y="260" width="120" height="80" fill="#FAF8F5"/>
  </svg>`;
  const flatSplit = splitSvgIntoDepthLayers(flatSvg);
  assert.equal(flatSplit.hasMultiLayer, false);
});

test('sanitizeAndValidateSvg escapes bare ampersands in text without double-escaping valid entities', () => {
  const raw = `<svg viewBox="0 0 800 640" xmlns="http://www.w3.org/2000/svg">
    <circle cx="400" cy="300" r="120" fill="#F5C451"/>
    <path d="M250 420 L550 420" stroke="#7DD3FC" stroke-width="5"/>
    <text x="400" y="310" fill="#FAF8F5">R&D &amp; AI</text>
  </svg>`;
  const res = sanitizeAndValidateSvg(raw);
  assert.equal(res.valid, true, res.error);
  assert.equal(res.sanitizedSvg.includes('R&amp;D &amp; AI'), true);
});

test('createVibeHelpers suppresses drawPillTag when suppressOverlayLabels is enabled', () => {
  let fillTextCalls = 0;
  let arcCalls = 0;
  const mockCtx = {
    save() {},
    restore() {},
    beginPath() {},
    closePath() {},
    moveTo() {},
    lineTo() {},
    quadraticCurveTo() {},
    arc() {
      arcCalls += 1;
    },
    fill() {},
    stroke() {},
    fillText() {
      fillTextCalls += 1;
    },
    measureText() {
      return { width: 80 };
    },
    createRadialGradient() {
      return { addColorStop() {} };
    },
    font: '',
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    textAlign: 'center',
    textBaseline: 'middle',
    globalAlpha: 1,
  } as unknown as CanvasRenderingContext2D;

  const helpers = createVibeHelpers(mockCtx, {
    w: 1280,
    h: 720,
    cx: 640,
    cy: 360,
    u: 720,
    t: 1,
    p: 0.5,
    beat: 0.4,
    isPortrait: false,
    theme: STYLE_THEMES['obsidian-gold'],
    accent: '#F5C451',
    suppressOverlayLabels: true,
  });

  helpers.drawPillTag('PORT_SYNC // 0.16', 300, 200, '#F5C451');
  assert.equal(fillTextCalls, 0);

  helpers.drawGlowDot(300, 200, 8, '#F5C451', 0.4);
  assert.ok(arcCalls > 0);
});

