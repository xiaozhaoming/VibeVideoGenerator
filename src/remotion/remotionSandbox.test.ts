import assert from 'node:assert/strict';
import test from 'node:test';
import {
  compileRemotionSceneComponent,
  validateRemotionCode,
} from './remotionSandbox';
import {
  REMOTION_FPS,
  calculateProjectDurationInFrames,
  computeProjectSceneTimings,
} from './VibeRemotionComposition';
import { DEMO_PROJECT } from '../engine/presets';

test('validateRemotionCode accepts deterministic Three.js R3F JSX scene', () => {
  const code = `
    export default function Scene({ theme, durationInFrames }) {
      const frame = useCurrentFrame();
      const rot = interpolate(frame, [0, durationInFrames], [0, Math.PI]);
      return (
        <group rotation={[0, rot, 0]}>
          <mesh>
            <boxGeometry args={[1, 1, 1]} />
            <meshStandardMaterial color={theme.accent} roughness={0.3} metalness={0.8} />
          </mesh>
        </group>
      );
    }
  `;
  const res = validateRemotionCode(code, 'three-3d');
  assert.equal(res.valid, true, res.issues.join(', '));
  const comp = compileRemotionSceneComponent(code, 'three-3d');
  assert.equal(typeof comp, 'function');
});

test('validateRemotionCode accepts deterministic Remotion 2D SVG path-draw scene', () => {
  const code = `
    export default function Scene({ theme, durationInFrames }) {
      const frame = useCurrentFrame();
      const { fps } = useVideoConfig();
      const s = spring({ frame, fps });
      return (
        <svg viewBox="0 0 800 440">
          <AnimatedPath d="M 50 200 L 750 200" stroke={theme.accent} strokeWidth={4} length={700} startFrame={0} endFrame={25} />
          <circle cx={400} cy={200} r={12 * s} fill={theme.secondaryAccent} />
        </svg>
      );
    }
  `;
  const res = validateRemotionCode(code, 'remotion-2d');
  assert.equal(res.valid, true, res.issues.join(', '));
  const comp = compileRemotionSceneComponent(code, 'remotion-2d');
  assert.equal(typeof comp, 'function');
});

test('validateRemotionCode rejects non-deterministic useFrame() and unsafe globals', () => {
  const badUseFrame = `
    export default function Scene() {
      useFrame(() => {});
      return <group><mesh><boxGeometry /></mesh></group>;
    }
  `;
  const res1 = validateRemotionCode(badUseFrame, 'three-3d');
  assert.equal(res1.valid, false);
  assert.ok(res1.issues.some((i) => i.includes('useFrame')));

  const badFetch = `
    export default function Scene() {
      fetch('https://example.com');
      return <svg viewBox="0 0 800 440"><circle cx={10} cy={10} r={5} /></svg>;
    }
  `;
  const res2 = validateRemotionCode(badFetch, 'remotion-2d');
  assert.equal(res2.valid, false);
  assert.ok(res2.issues.some((i) => i.includes('fetch')));

  const badNestedCanvas = `
    export default function Scene() {
      return <Canvas><mesh><boxGeometry /></mesh></Canvas>;
    }
  `;
  const res3 = validateRemotionCode(badNestedCanvas, 'three-3d');
  assert.equal(res3.valid, false);
});

test('DEMO_PROJECT flagship Three.js 3D & Remotion 2D scenes pass sandbox validation', () => {
  const flaggedScenes = DEMO_PROJECT.scenes.filter(
    (s) => s.renderMode === 'three-3d' || s.renderMode === 'remotion-2d'
  );
  assert.ok(flaggedScenes.length >= 3, 'Expected at least 3 flagship Remotion/Three.js scenes');
  for (const scene of flaggedScenes) {
    const mode = scene.renderMode as 'three-3d' | 'remotion-2d';
    const check = validateRemotionCode(scene.remotionCode || '', mode);
    assert.equal(check.valid, true, `Scene ${scene.id} failed: ${check.issues.join(', ')}`);
  }
});

test('computeProjectSceneTimings keeps TransitionSeries aligned 1:1 with scene start times', () => {
  const { timings, totalDurationInFrames } = computeProjectSceneTimings(DEMO_PROJECT, REMOTION_FPS);
  assert.equal(timings.length, DEMO_PROJECT.scenes.length);
  assert.equal(totalDurationInFrames, calculateProjectDurationInFrames(DEMO_PROJECT, REMOTION_FPS));

  let expectedStart = 0;
  for (let i = 0; i < timings.length; i++) {
    assert.equal(timings[i].startFrame, expectedStart);
    if (i < timings.length - 1) {
      assert.equal(
        timings[i].sequenceDurationFrames - timings[i].transitionFrames,
        timings[i].baseDurationFrames
      );
    } else {
      assert.equal(timings[i].transitionFrames, 0);
      assert.equal(timings[i].sequenceDurationFrames, timings[i].baseDurationFrames);
    }
    expectedStart += timings[i].baseDurationFrames;
  }
  assert.equal(totalDurationInFrames, expectedStart);
});
