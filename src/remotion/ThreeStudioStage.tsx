import React, { useEffect, useLayoutEffect, useMemo } from 'react';
import { ThreeCanvas } from '@remotion/three';
import { useThree } from '@react-three/fiber';
import { Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { StyleTheme, VibeScene } from '../types/vibe';
import type { RemotionSceneRuntimeProps } from './remotionSandbox';

let cachedSoftwareGl: boolean | null = null;

/**
 * One-shot software WebGL probe (SwiftShader / llvmpipe / basic render).
 * Used strictly to tune GPU cost (dpr, shadows, antialias) without altering scene content.
 */
export function detectSoftwareWebGL(): boolean {
  if (cachedSoftwareGl !== null) return cachedSoftwareGl;
  if (typeof document === 'undefined') {
    cachedSoftwareGl = false;
    return false;
  }
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = (probeCanvas.getContext('webgl2') ||
      probeCanvas.getContext('webgl')) as WebGLRenderingContext | null;
    if (!gl) {
      cachedSoftwareGl = true;
      return true;
    }
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererStr = dbg
      ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '')
      : String(gl.getParameter(gl.RENDERER) || '');
    cachedSoftwareGl = /SwiftShader|llvmpipe|Software|Microsoft Basic Render/i.test(rendererStr);
    const lose = gl.getExtension('WEBGL_lose_context');
    lose?.loseContext();
    return cachedSoftwareGl;
  } catch {
    cachedSoftwareGl = false;
    return false;
  }
}

interface StudioEnvironmentRigProps {
  theme: StyleTheme;
  isSoftwareGl: boolean;
}

const StudioEnvironmentRig: React.FC<StudioEnvironmentRigProps> = ({ theme, isSoftwareGl }) => {
  const { gl, scene } = useThree();
  const isLight = Boolean(theme.isLight);

  // Build procedural RoomEnvironment PMREM for physical reflections on metals & glass
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    return () => {
      scene.environment = null;
      envTarget.dispose();
      roomEnv.dispose();
      pmrem.dispose();
    };
  }, [gl, scene]);

  const bgColor = theme.bg || '#05070E';
  const keyColor = isLight ? '#FFF6E8' : '#FFEAD1';
  const hemiSky = isLight ? '#E6EFFA' : '#8EB8FF';
  const hemiGround = isLight ? '#C8B8A2' : '#111624';
  const rimColor = theme.accent || '#F5C451';
  const fillColor = theme.secondaryAccent || '#7DD3FC';

  return (
    <>
      <color attach="background" args={[bgColor]} />
      <fog attach="fog" args={[bgColor, 6.5, 16.5]} />

      {/* Cool/warm hemisphere ambient bounce */}
      <hemisphereLight args={[hemiSky, hemiGround, isLight ? 0.95 : 0.65]} />

      {/* Warm studio key light with tight shadow frustum */}
      <directionalLight
        position={[5.5, 8.2, 6.2]}
        intensity={isLight ? 1.85 : 2.15}
        color={keyColor}
        castShadow={!isSoftwareGl}
        shadow-mapSize-width={isSoftwareGl ? 512 : 1024}
        shadow-mapSize-height={isSoftwareGl ? 512 : 1024}
        shadow-camera-near={1}
        shadow-camera-far={24}
        shadow-camera-left={-6.5}
        shadow-camera-right={6.5}
        shadow-camera-top={6.5}
        shadow-camera-bottom={-6.5}
        shadow-bias={-0.0002}
        shadow-normalBias={0.025}
      />

      {/* Rim accent light carving crisp metallic silhouettes */}
      <directionalLight position={[-6, 4.5, -5.5]} intensity={1.15} color={rimColor} />

      {/* Secondary cool fill light */}
      <pointLight position={[-4.5, -1.2, 4.5]} intensity={0.85} distance={18} color={fillColor} />

      {/* Grounded matte infinity cyclorama floor receiving soft shadows */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -1.9, 0]} receiveShadow={!isSoftwareGl}>
        <circleGeometry args={[36, 48]} />
        <meshStandardMaterial
          color={isLight ? '#E8DFCF' : '#060912'}
          roughness={isLight ? 0.9 : 0.84}
          metalness={isLight ? 0.04 : 0.14}
          polygonOffset
          polygonOffsetFactor={1}
          polygonOffsetUnits={1}
        />
      </mesh>
    </>
  );
};

interface DeterministicCameraRigProps {
  scene: VibeScene;
  durationInFrames: number;
  aspectRatio: number;
}

/**
 * Deterministic camera controller driven solely by Remotion's useCurrentFrame().
 * Never uses R3F useFrame() so scrubbing and @remotion/web-renderer export are 100% frame-accurate.
 */
const DeterministicCameraRig: React.FC<DeterministicCameraRigProps> = ({
  scene,
  durationInFrames,
  aspectRatio,
}) => {
  const frame = useCurrentFrame();
  const { camera } = useThree();

  const progress = interpolate(frame, [0, Math.max(1, durationInFrames - 1)], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.inOut(Easing.sin),
  });

  // Pull camera slightly further back on portrait aspect ratios so 3D hero never clips horizontally
  const portraitDistanceBoost = aspectRatio < 0.85 ? 2.15 : aspectRatio < 1.15 ? 1.15 : 0;
  const baseDistance =
    scene.cameraScale === 'micro'
      ? 5.2
      : scene.cameraScale === 'macro'
        ? 7.8
        : scene.cameraScale === 'reveal'
          ? 8.4
          : 6.4;

  const startZoom = scene.camera?.startZoom ?? 1;
  const endZoom = scene.camera?.endZoom ?? 1.08;
  const zoomFactor = interpolate(progress, [0, 1], [startZoom, endZoom]);
  const dist = (baseDistance + portraitDistanceBoost) / Math.max(0.7, Math.min(1.4, zoomFactor));

  const azimuth = interpolate(progress, [0, 1], [-0.34, 0.42]) + (scene.camera?.panX ?? 0) * 1.4;
  const elevation =
    interpolate(progress, [0, 1], [0.24, 0.38]) + (scene.camera?.panY ?? 0) * 0.6;

  // Frame hero slightly higher in viewport so lower caption zone stays 100% unobstructed
  const lookAtY = aspectRatio < 0.85 ? -0.35 : -0.22;

  const camX = Math.sin(azimuth) * Math.cos(elevation) * dist;
  const camY = Math.sin(elevation) * dist + 0.55;
  const camZ = Math.cos(azimuth) * Math.cos(elevation) * dist;

  useLayoutEffect(() => {
    camera.position.set(camX, camY, camZ);
    camera.lookAt(0, lookAtY, 0);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }, [camera, camX, camY, camZ, lookAtY]);

  return null;
};

/**
 * Built-in composite multi-part PBR 3D fallback sculpture (never a bare single primitive).
 * Renders an articulated celestial armillary / crystalline core with orbiting telemetry satellites.
 */
const FallbackThreeSculpture: React.FC<RemotionSceneRuntimeProps> = ({
  theme,
  durationInFrames,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const entrance = spring({
    frame,
    fps,
    config: { damping: 16, stiffness: 80, mass: 1 },
  });
  const orbitAngle = interpolate(frame, [0, Math.max(1, durationInFrames)], [0, Math.PI * 1.25]);
  const counterAngle = -orbitAngle * 0.65;
  const pulse = 1 + Math.sin((frame / fps) * 2.4) * 0.04;

  const satellites = useMemo(
    () =>
      [0, 1, 2, 3, 4, 5].map((idx) => ({
        idx,
        angle: (idx / 6) * Math.PI * 2,
        radius: 2.05 + (idx % 2) * 0.45,
        yOffset: ((idx % 3) - 1) * 0.42,
      })),
    []
  );

  return (
    <group position={[0, 0.35, 0]} scale={0.4 + entrance * 0.6}>
      {/* Central faceted crystal core */}
      <mesh rotation={[orbitAngle * 0.5, orbitAngle * 0.9, 0]} scale={pulse} castShadow receiveShadow>
        <icosahedronGeometry args={[0.82, 1]} />
        <meshStandardMaterial
          color={theme.accent}
          roughness={0.22}
          metalness={0.85}
          emissive={theme.accent}
          emissiveIntensity={0.22}
        />
      </mesh>

      {/* Inner brushed titanium gimbal ring */}
      <mesh rotation={[Math.PI / 3 + orbitAngle * 0.4, counterAngle, 0]} castShadow>
        <torusGeometry args={[1.38, 0.055, 18, 72]} />
        <meshStandardMaterial color={theme.secondaryAccent} roughness={0.28} metalness={0.9} />
      </mesh>

      {/* Outer brass meridian ring */}
      <mesh rotation={[-Math.PI / 5, orbitAngle * 0.6, Math.PI / 6]} castShadow>
        <torusGeometry args={[1.88, 0.04, 16, 84]} />
        <meshStandardMaterial color={theme.accent} roughness={0.32} metalness={0.86} />
      </mesh>

      {/* Vertical calibration spire & pedestal */}
      <mesh position={[0, -1.6, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.06, 0.52, 0.65, 24]} />
        <meshStandardMaterial
          color={theme.isLight ? '#44403C' : '#1E293B'}
          roughness={0.45}
          metalness={0.75}
        />
      </mesh>

      {/* 6 Orbiting telemetry nodes */}
      {satellites.map((sat) => {
        const a = sat.angle + orbitAngle;
        return (
          <group
            key={sat.idx}
            position={[Math.cos(a) * sat.radius, sat.yOffset, Math.sin(a) * sat.radius]}
          >
            <mesh castShadow>
              <octahedronGeometry args={[0.14, 0]} />
              <meshStandardMaterial
                color={sat.idx % 2 === 0 ? theme.accent : theme.secondaryAccent}
                roughness={0.2}
                metalness={0.8}
                emissive={sat.idx % 2 === 0 ? theme.accent : theme.secondaryAccent}
                emissiveIntensity={0.35}
              />
            </mesh>
          </group>
        );
      })}
    </group>
  );
};

interface ThreeSceneErrorBoundaryProps {
  resetKey: string;
  fallback: React.ReactNode;
  children: React.ReactNode;
}

class ThreeSceneErrorBoundary extends React.Component<
  ThreeSceneErrorBoundaryProps,
  { hasError: boolean }
> {
  constructor(props: ThreeSceneErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  componentDidUpdate(prevProps: ThreeSceneErrorBoundaryProps) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.hasError) {
      this.setState({ hasError: false });
    }
  }

  render() {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}

export interface ThreeStudioStageProps {
  scene: VibeScene;
  theme: StyleTheme;
  width: number;
  height: number;
  durationInFrames: number;
  CompiledThreeScene: React.ComponentType<RemotionSceneRuntimeProps> | null;
}

export const ThreeStudioStage: React.FC<ThreeStudioStageProps> = ({
  scene,
  theme,
  width,
  height,
  durationInFrames,
  CompiledThreeScene,
}) => {
  const isSoftwareGl = useMemo(() => detectSoftwareWebGL(), []);
  const aspectRatio = width / Math.max(1, height);

  const fallbackEl = (
    <FallbackThreeSculpture
      scene={scene}
      theme={theme}
      width={width}
      height={height}
      durationInFrames={durationInFrames}
      isSoftwareGl={isSoftwareGl}
    />
  );

  return (
    <ThreeCanvas
      width={width}
      height={height}
      shadows={!isSoftwareGl}
      dpr={isSoftwareGl ? 1 : [1, 2]}
      camera={{ fov: aspectRatio < 0.85 ? 48 : 40, near: 0.1, far: 100, position: [0, 1.5, 6.5] }}
      gl={{
        preserveDrawingBuffer: true,
        antialias: !isSoftwareGl,
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: 1.12,
        powerPreference: 'high-performance',
      }}
      style={{ width: '100%', height: '100%', display: 'block' }}
    >
      <StudioEnvironmentRig theme={theme} isSoftwareGl={isSoftwareGl} />
      <DeterministicCameraRig
        scene={scene}
        durationInFrames={durationInFrames}
        aspectRatio={aspectRatio}
      />
      <ThreeSceneErrorBoundary
        resetKey={`${scene.id}:${scene.remotionCode?.length ?? 0}`}
        fallback={fallbackEl}
      >
        {CompiledThreeScene ? (
          <CompiledThreeScene
            scene={scene}
            theme={theme}
            width={width}
            height={height}
            durationInFrames={durationInFrames}
            isSoftwareGl={isSoftwareGl}
          />
        ) : (
          fallbackEl
        )}
      </ThreeSceneErrorBoundary>
    </ThreeCanvas>
  );
};
