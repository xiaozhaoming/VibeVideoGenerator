import React, { useEffect, useMemo, useRef } from 'react';
import {
  AbsoluteFill,
  Audio,
  Easing,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import { TransitionSeries, linearTiming, springTiming } from '@remotion/transitions';
import { fade } from '@remotion/transitions/fade';
import { slide } from '@remotion/transitions/slide';
import { wipe } from '@remotion/transitions/wipe';
import { STYLE_THEMES } from '../engine/presets';
import { renderProjectFrame } from '../engine/renderer';
import { splitSvgIntoDepthLayers } from '../engine/svgLayer';
import type { SceneTransitionStyle, StyleTheme, VibeProject, VibeScene } from '../types/vibe';
import { compileRemotionSceneComponent } from './remotionSandbox';
import { ThreeStudioStage } from './ThreeStudioStage';

export const REMOTION_FPS = 30;
export const TRANSITION_DURATION_FRAMES = 10;

export interface VibeRemotionCompositionProps extends Record<string, unknown> {
  project: VibeProject;
  showSafeZones?: boolean;
  audioUrl?: string | null;
  audioVolume?: number;
}

export interface ComputedSceneTiming {
  scene: VibeScene;
  sceneIndex: number;
  startFrame: number;
  baseDurationFrames: number;
  sequenceDurationFrames: number;
  transitionFrames: number;
  transitionStyle: SceneTransitionStyle;
}

/**
 * Computes exact frame ranges for TransitionSeries so each scene starts at its
 * exact beat-locked time (startSec * fps) and total duration matches getTotalDuration(scenes).
 * Overlapping transitions are compensated by extending non-final sequences by transitionFrames.
 */
export function computeProjectSceneTimings(
  project: VibeProject,
  fps: number = REMOTION_FPS
): { timings: ComputedSceneTiming[]; totalDurationInFrames: number } {
  const scenes = project.scenes || [];
  if (scenes.length === 0) {
    return { timings: [], totalDurationInFrames: fps };
  }

  let cursor = 0;
  const timings: ComputedSceneTiming[] = [];

  for (let i = 0; i < scenes.length; i++) {
    const scene = scenes[i];
    const isLast = i === scenes.length - 1;
    const baseFrames = Math.max(Math.round(fps * 0.8), Math.round((scene.durationSec || 3) * fps));
    const defaultTransition: SceneTransitionStyle =
      scene.transitionStyle ?? (i % 3 === 0 ? 'fade' : i % 3 === 1 ? 'slide' : 'wipe');
    const transitionFrames =
      !isLast && defaultTransition !== 'none'
        ? Math.min(TRANSITION_DURATION_FRAMES, Math.floor(baseFrames * 0.25))
        : 0;

    timings.push({
      scene,
      sceneIndex: i,
      startFrame: cursor,
      baseDurationFrames: baseFrames,
      sequenceDurationFrames: baseFrames + transitionFrames,
      transitionFrames,
      transitionStyle: defaultTransition,
    });

    cursor += baseFrames;
  }

  return { timings, totalDurationInFrames: Math.max(fps, cursor) };
}

export function calculateProjectDurationInFrames(
  project: VibeProject,
  fps: number = REMOTION_FPS
): number {
  return computeProjectSceneTimings(project, fps).totalDurationInFrames;
}

/**
 * Fallback deterministic canvas renderer for scenes without Remotion 2D / Three.js 3D code
 * (e.g., existing 14-primitive procedural scenes & legacy drafts).
 */
const CanvasSceneFallback: React.FC<{
  project: VibeProject;
  globalStartFrame: number;
  width: number;
  height: number;
}> = ({ project, globalStartFrame, width, height }) => {
  const localFrame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const globalTimeSec = (globalStartFrame + localFrame) / fps;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    renderProjectFrame(ctx, project, globalTimeSec, width, height, { showSafeZones: false });
  }, [project, globalTimeSec, width, height]);

  return (
    <canvas
      ref={canvasRef}
      width={width}
      height={height}
      style={{ width: '100%', height: '100%', display: 'block' }}
    />
  );
};

/**
 * Open-world 3-plane parallax SVG stage rendered natively in Remotion DOM
 * for scenes that have rich layered svgCode without custom JSX remotionCode.
 */
const OpenWorldSvgParallaxStage: React.FC<{
  scene: VibeScene;
  theme: StyleTheme;
  durationInFrames: number;
}> = ({ scene, theme, durationInFrames }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const layers = useMemo(() => {
    if (!scene.svgCode) return null;
    return splitSvgIntoDepthLayers(scene.svgCode);
  }, [scene.svgCode]);

  const progress = interpolate(frame, [0, Math.max(1, durationInFrames - 1)], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.inOut(Easing.sin),
  });
  const enter = spring({
    frame,
    fps,
    config: { damping: 18, stiffness: 85, mass: 0.9 },
  });

  if (!layers) return null;

  const toDataUri = (svg: string) =>
    `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

  const bgShiftX = interpolate(progress, [0, 1], [-10, 10]);
  const heroScale = interpolate(progress, [0, 1], [0.97, 1.04]) * (0.94 + enter * 0.06);
  const fgShiftX = interpolate(progress, [0, 1], [16, -16]);

  return (
    <AbsoluteFill
      style={{
        background: theme.bg,
        overflow: 'hidden',
      }}
    >
      {/* Subtle studio atmosphere glow */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background: theme.isLight
            ? `radial-gradient(circle at 50% 38%, rgba(255,255,255,0.65), transparent 68%)`
            : `radial-gradient(circle at 50% 38%, ${theme.accent}18, transparent 65%)`,
        }}
      />

      {/* Disjoint Upper Open-World Art Stage (0% .. 74%) */}
      <div
        style={{
          position: 'absolute',
          left: '4%',
          right: '4%',
          top: '4%',
          bottom: '26%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          overflow: 'hidden',
        }}
      >
        {layers.bgSvg && (
          <img
            src={toDataUri(layers.bgSvg)}
            alt=""
            style={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              objectFit: 'contain',
              transform: `translate3d(${bgShiftX}px, 0, 0) scale(1.03)`,
              opacity: 0.92,
            }}
          />
        )}
        {layers.heroSvg && (
          <img
            src={toDataUri(layers.heroSvg)}
            alt=""
            style={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              objectFit: 'contain',
              transform: `scale(${heroScale})`,
              opacity: enter,
            }}
          />
        )}
        {layers.fgSvg && (
          <img
            src={toDataUri(layers.fgSvg)}
            alt=""
            style={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              objectFit: 'contain',
              transform: `translate3d(${fgShiftX}px, 0, 0)`,
            }}
          />
        )}
      </div>
    </AbsoluteFill>
  );
};

/**
 * Clean non-overlapping cinema bottom caption + optional metric callout HUD.
 * Strictly occupies the bottom 25% band with a soft gradient scrim so it never collides
 * with the upper art stage and avoids backdrop-filter over WebGL canvases.
 */
const CinemaCaptionOverlay: React.FC<{
  scene: VibeScene;
  theme: StyleTheme;
  width: number;
  height: number;
}> = ({ scene, theme, width, height }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const isPortrait = height > width;
  const isLight = Boolean(theme.isLight);

  const rise = spring({
    frame,
    fps,
    config: { damping: 20, stiffness: 120, mass: 0.8 },
  });
  const translateY = interpolate(rise, [0, 1], [18, 0]);

  const headline = (scene.headline || '').trim();
  const keyword = (scene.highlightKeyword || '').trim();
  const accentColor = scene.accentOverride || theme.accent;

  const fontSize = Math.round(
    Math.max(22, Math.min(isPortrait ? width * 0.056 : height * 0.052, 54))
  );
  const subFontSize = Math.round(fontSize * 0.56);

  const renderHighlightedHeadline = () => {
    if (!keyword || !headline.includes(keyword)) {
      return headline;
    }
    const idx = headline.indexOf(keyword);
    const before = headline.slice(0, idx);
    const after = headline.slice(idx + keyword.length);
    return (
      <>
        {before}
        <span
          style={{
            color: accentColor,
            textShadow: isLight ? 'none' : `0 0 24px ${accentColor}55`,
          }}
        >
          {keyword}
        </span>
        {after}
      </>
    );
  };

  return (
    <AbsoluteFill style={{ pointerEvents: 'none' }}>
      {/* Optional Top-Right Metric Callout Badge (disjoint from center art) */}
      {scene.metricCallout?.value && (
        <div
          style={{
            position: 'absolute',
            top: isPortrait ? '5%' : '5.5%',
            right: '4.5%',
            padding: `${Math.round(fontSize * 0.22)}px ${Math.round(fontSize * 0.42)}px`,
            borderRadius: 12,
            background: isLight ? 'rgba(244,239,228,0.92)' : 'rgba(10,14,24,0.84)',
            border: `1.5px solid ${accentColor}66`,
            opacity: rise,
            transform: `translateY(${Math.round((1 - rise) * -10)}px)`,
            textAlign: 'right',
          }}
        >
          <div
            style={{
              fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
              fontSize: Math.round(fontSize * 0.88),
              fontWeight: 800,
              color: accentColor,
              lineHeight: 1.08,
            }}
          >
            {scene.metricCallout.value}
            {scene.metricCallout.unit && (
              <span style={{ fontSize: Math.round(fontSize * 0.45), marginLeft: 4 }}>
                {scene.metricCallout.unit}
              </span>
            )}
          </div>
          {scene.metricCallout.note && (
            <div
              style={{
                fontSize: Math.round(fontSize * 0.36),
                color: theme.textMuted,
                marginTop: 3,
              }}
            >
              {scene.metricCallout.note}
            </div>
          )}
        </div>
      )}

      {/* Bottom Gradient Scrim + Disjoint Caption Zone */}
      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          height: isPortrait ? '28%' : '26%',
          background: isLight
            ? `linear-gradient(to top, ${theme.bg}F5 45%, ${theme.bg}99 75%, transparent 100%)`
            : `linear-gradient(to top, ${theme.bg}F5 45%, ${theme.bg}99 75%, transparent 100%)`,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'flex-end',
          paddingBottom: isPortrait ? '8%' : '4.5%',
          paddingLeft: '7%',
          paddingRight: '7%',
          textAlign: 'center',
        }}
      >
        <div
          style={{
            opacity: rise,
            transform: `translateY(${translateY}px)`,
            maxWidth: isPortrait ? '94%' : '82%',
          }}
        >
          <div
            style={{
              fontSize,
              fontWeight: 800,
              lineHeight: 1.28,
              letterSpacing: '0.015em',
              color: theme.textPrimary,
              textShadow: isLight ? 'none' : '0 4px 20px rgba(0,0,0,0.65)',
              fontFamily:
                '"PingFang SC", "Hiragino Sans GB", "Noto Sans SC", "Microsoft YaHei", system-ui, sans-serif',
            }}
          >
            {renderHighlightedHeadline()}
          </div>
          {scene.subline && (
            <div
              style={{
                marginTop: Math.round(fontSize * 0.24),
                fontSize: subFontSize,
                fontWeight: 500,
                lineHeight: 1.4,
                color: theme.textMuted,
                fontFamily:
                  '"PingFang SC", "Hiragino Sans GB", "Noto Sans SC", "Microsoft YaHei", system-ui, sans-serif',
              }}
            >
              {scene.subline}
            </div>
          )}
        </div>
      </div>
    </AbsoluteFill>
  );
};

class SceneRenderErrorBoundary extends React.Component<
  { resetKey: string; fallback: React.ReactNode; children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { resetKey: string; fallback: React.ReactNode; children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  componentDidUpdate(prevProps: { resetKey: string }) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.hasError) {
      this.setState({ hasError: false });
    }
  }

  render() {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}

const VibeRemotionSceneItem: React.FC<{
  project: VibeProject;
  timing: ComputedSceneTiming;
  theme: StyleTheme;
  width: number;
  height: number;
}> = ({ project, timing, theme, width, height }) => {
  const { scene, startFrame, sequenceDurationFrames } = timing;
  const effectiveMode =
    scene.renderMode === 'three-3d'
      ? 'three-3d'
      : scene.renderMode === 'remotion-2d' && scene.remotionCode
        ? 'remotion-2d'
        : 'svg-canvas';

  const Compiled2D = useMemo(
    () =>
      effectiveMode === 'remotion-2d'
        ? compileRemotionSceneComponent(scene.remotionCode, 'remotion-2d')
        : null,
    [effectiveMode, scene.remotionCode]
  );

  const Compiled3D = useMemo(
    () =>
      effectiveMode === 'three-3d'
        ? compileRemotionSceneComponent(scene.remotionCode, 'three-3d')
        : null,
    [effectiveMode, scene.remotionCode]
  );

  const fallbackNode = scene.svgCode ? (
    <AbsoluteFill>
      <OpenWorldSvgParallaxStage
        scene={scene}
        theme={theme}
        durationInFrames={sequenceDurationFrames}
      />
      <CinemaCaptionOverlay scene={scene} theme={theme} width={width} height={height} />
    </AbsoluteFill>
  ) : (
    <CanvasSceneFallback
      project={project}
      globalStartFrame={startFrame}
      width={width}
      height={height}
    />
  );

  // Mode 1: Real Three.js / React Three Fiber 3D Studio Scene
  if (effectiveMode === 'three-3d') {
    return (
      <SceneRenderErrorBoundary
        resetKey={`${scene.id}:3d:${scene.remotionCode?.length ?? 0}`}
        fallback={fallbackNode}
      >
        <AbsoluteFill style={{ background: theme.bg }}>
          <ThreeStudioStage
            scene={scene}
            theme={theme}
            width={width}
            height={height}
            durationInFrames={sequenceDurationFrames}
            CompiledThreeScene={Compiled3D}
          />
          <CinemaCaptionOverlay scene={scene} theme={theme} width={width} height={height} />
        </AbsoluteFill>
      </SceneRenderErrorBoundary>
    );
  }

  // Mode 2: Compiled Deterministic Remotion 2D Process-Motion Component
  if (effectiveMode === 'remotion-2d' && Compiled2D) {
    return (
      <SceneRenderErrorBoundary
        resetKey={`${scene.id}:2d:${scene.remotionCode?.length ?? 0}`}
        fallback={fallbackNode}
      >
        <AbsoluteFill style={{ background: theme.bg, overflow: 'hidden' }}>
          {/* Subtle cinema studio lighting gradient */}
          <div
            style={{
              position: 'absolute',
              inset: 0,
              background: theme.isLight
                ? 'radial-gradient(circle at 50% 36%, rgba(255,255,255,0.7), transparent 72%)'
                : `radial-gradient(circle at 50% 36%, ${theme.accent}1A, transparent 68%)`,
            }}
          />
          {/* Disjoint Upper Motion Stage (0% .. 74%) */}
          <div
            style={{
              position: 'absolute',
              left: '3%',
              right: '3%',
              top: '3%',
              bottom: '26%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              overflow: 'hidden',
            }}
          >
            <Compiled2D
              scene={scene}
              theme={theme}
              width={Math.round(width * 0.94)}
              height={Math.round(height * 0.71)}
              durationInFrames={sequenceDurationFrames}
            />
          </div>
          <CinemaCaptionOverlay scene={scene} theme={theme} width={width} height={height} />
        </AbsoluteFill>
      </SceneRenderErrorBoundary>
    );
  }

  // Mode 3: Open-World 3-Plane SVG Parallax OR Procedural Canvas Showcase Fallback
  return fallbackNode;
};

const SafeZoneGuideOverlay: React.FC<{ isPortrait: boolean }> = ({ isPortrait }) => (
  <AbsoluteFill style={{ pointerEvents: 'none' }}>
    <div
      style={{
        position: 'absolute',
        left: '5%',
        right: isPortrait ? '15%' : '5%',
        top: isPortrait ? '11%' : '6%',
        bottom: isPortrait ? '20%' : '10%',
        border: '1.5px dashed rgba(251, 191, 36, 0.72)',
        borderRadius: 10,
      }}
    >
      <span
        style={{
          position: 'absolute',
          top: 8,
          left: 10,
          fontSize: 12,
          fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
          color: 'rgba(251, 191, 36, 0.9)',
          background: 'rgba(0,0,0,0.65)',
          padding: '2px 6px',
          borderRadius: 4,
        }}
      >
        SAFE AREA {isPortrait ? '9:16 竖屏防遮挡安全区' : '安全构图区'}
      </span>
    </div>
  </AbsoluteFill>
);

export const VibeRemotionComposition: React.FC<VibeRemotionCompositionProps> = ({
  project,
  showSafeZones = false,
  audioUrl = null,
  audioVolume = 1,
}) => {
  const { width, height, fps } = useVideoConfig();
  const theme = STYLE_THEMES[project.themeId] ?? STYLE_THEMES['obsidian-gold'];

  const { timings } = useMemo(
    () => computeProjectSceneTimings(project, fps),
    [project, fps]
  );

  return (
    <AbsoluteFill style={{ backgroundColor: theme.bg }}>
      <TransitionSeries>
        {timings.map((timing, idx) => {
          const isLast = idx === timings.length - 1;
          const presentation =
            timing.transitionStyle === 'slide'
              ? slide({ direction: 'from-right' })
              : timing.transitionStyle === 'wipe'
                ? wipe({ direction: 'from-left' })
                : fade();

          const timingObj =
            timing.transitionStyle === 'slide'
              ? springTiming({
                  durationInFrames: timing.transitionFrames,
                  config: { damping: 200 },
                })
              : linearTiming({ durationInFrames: timing.transitionFrames });

          return (
            <React.Fragment key={timing.scene.id}>
              <TransitionSeries.Sequence durationInFrames={timing.sequenceDurationFrames}>
                <VibeRemotionSceneItem
                  project={project}
                  timing={timing}
                  theme={theme}
                  width={width}
                  height={height}
                />
              </TransitionSeries.Sequence>
              {!isLast && timing.transitionFrames > 0 && (
                <TransitionSeries.Transition
                  presentation={presentation as never}
                  timing={timingObj}
                />
              )}
            </React.Fragment>
          );
        })}
      </TransitionSeries>

      {showSafeZones && <SafeZoneGuideOverlay isPortrait={height > width} />}
      {audioUrl && <Audio src={audioUrl} volume={audioVolume} />}
    </AbsoluteFill>
  );
};
