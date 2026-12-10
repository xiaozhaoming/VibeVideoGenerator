import test from 'node:test';
import assert from 'node:assert/strict';
import { parseSvgViewBoxAspect, sanitizeAndValidateSvg } from './svgLayer';

const SAMPLE_RICH_SVG = `
\`\`\`svg
<svg viewBox="0 0 800 640">
  <defs>
    <linearGradient id="hull" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#38BDF8"/>
      <stop offset="100%" stop-color="#1E3A8A"/>
    </linearGradient>
    <filter id="glow">
      <feGaussianBlur stdDeviation="4"/>
    </filter>
  </defs>
  <rect x="0" y="0" width="800" height="640" fill="#050811"/>
  <path d="M120 420 L680 420 L620 490 L180 490 Z" fill="url(#hull)"/>
  <rect x="220" y="340" width="120" height="80" rx="6" fill="#F59E0B"/>
  <rect x="355" y="340" width="120" height="80" rx="6" fill="#10B981"/>
  <circle cx="560" cy="240" r="36" fill="#FDE68A" filter="url(#glow)"/>
</svg>
\`\`\`
`;

test('sanitizeAndValidateSvg accepts rich SVG, adds xmlns, strips markdown & opaque full-canvas backdrop rect', () => {
  const res = sanitizeAndValidateSvg(SAMPLE_RICH_SVG);
  assert.equal(res.valid, true);
  assert.equal(res.hasDefsOrGradients, true);
  assert.ok(res.shapeCount >= 4);
  assert.match(res.sanitizedSvg, /xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
  assert.doesNotMatch(res.sanitizedSvg, /width="800" height="640" fill="#050811"/);
  assert.doesNotMatch(res.sanitizedSvg, /```/);
});

test('sanitizeAndValidateSvg strips dangerous scripts, event handlers, foreignObject, and external hrefs', () => {
  const malicious = `
    <svg viewBox="0 0 800 640" onload="alert(1)">
      <script>window.hacked = true</script>
      <foreignObject width="100" height="100"><div>bad</div></foreignObject>
      <image href="https://evil.example/tracker.png" width="20" height="20"/>
      <use xlink:href="#ok" onclick="evil()"/>
      <circle cx="200" cy="200" r="50" fill="#38BDF8" onmouseover="bad()"/>
      <path d="M100 300 Q400 100 700 300" stroke="#F59E0B" fill="none"/>
      <rect x="300" y="320" width="200" height="80" fill="#10B981"/>
    </svg>
  `;
  const res = sanitizeAndValidateSvg(malicious);
  assert.equal(res.valid, true);
  assert.doesNotMatch(res.sanitizedSvg, /<script/i);
  assert.doesNotMatch(res.sanitizedSvg, /foreignObject/i);
  assert.doesNotMatch(res.sanitizedSvg, /onload|onclick|onmouseover/i);
  assert.doesNotMatch(res.sanitizedSvg, /https:\/\/evil\.example/i);
  assert.match(res.sanitizedSvg, /xlink:href="#ok"/);
});

test('sanitizeAndValidateSvg rejects empty or overly sparse SVGs', () => {
  assert.equal(sanitizeAndValidateSvg('').valid, false);
  assert.equal(
    sanitizeAndValidateSvg('<svg viewBox="0 0 800 640"><circle cx="400" cy="300" r="40"/></svg>')
      .valid,
    false
  );
});

test('parseSvgViewBoxAspect reads aspect ratio safely', () => {
  assert.equal(parseSvgViewBoxAspect('<svg viewBox="0 0 800 640"></svg>'), 1.25);
  assert.equal(parseSvgViewBoxAspect('<svg viewBox="0 0 1000 500"></svg>'), 2);
  assert.equal(parseSvgViewBoxAspect('<svg></svg>'), 1.25);
});
