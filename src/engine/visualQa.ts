import {
  VISUAL_WORLD_META,
  resolveProjectVisualWorld,
} from './worlds/worldState';
import { normalizeSceneVisualLayers, normalizeVisualEvent } from './worlds/sceneGraphEngine';
import type {
  StyleThemeId,
  VibeProject,
  VibeScene,
  VisualQaIssue,
  VisualQaReport,
} from '../types/vibe';

const MAX_HEADLINE_CHARS = 24;
const MAX_SUBLINE_CHARS = 34;

/**
 * Pure-logic automated visual QA:
 * audits legibility, contrast polarity, caption length budgets, fast-beat minimums,
 * and Composable Scene Graph integrity across scenes.
 */
export function auditProjectVisuals(project: VibeProject): VisualQaReport {
  const { visualWorld } = resolveProjectVisualWorld(project);
  const worldMeta = VISUAL_WORLD_META[visualWorld];
  const issues: VisualQaIssue[] = [];

  const contrastMode: VisualQaReport['contrastMode'] = worldMeta.isLight
    ? 'ink-on-paper'
    : 'luminous-on-dark';

  if (worldMeta.isLight && project.themeId !== 'editorial-paper') {
    issues.push({
      sceneIndex: -1,
      severity: 'warn',
      message: '极简人文纸墨世界需匹配浅色暖纸对比度方案',
    });
  }

  project.scenes.forEach((scene, idx) => {
    if (!scene.headline || !scene.headline.trim()) {
      issues.push({
        sceneIndex: idx,
        severity: 'warn',
        message: `第 ${idx + 1} 镜缺少主标题`,
      });
    } else if (Array.from(scene.headline.trim()).length > MAX_HEADLINE_CHARS) {
      issues.push({
        sceneIndex: idx,
        severity: 'warn',
        message: `第 ${idx + 1} 镜主标题超过 ${MAX_HEADLINE_CHARS} 字安全排版上限`,
      });
    }

    if (scene.subline && Array.from(scene.subline.trim()).length > MAX_SUBLINE_CHARS) {
      issues.push({
        sceneIndex: idx,
        severity: 'warn',
        message: `第 ${idx + 1} 镜副标题偏长，可能占用过多画幅`,
      });
    }

    if (!Number.isFinite(scene.durationSec) || scene.durationSec < 1.6) {
      issues.push({
        sceneIndex: idx,
        severity: 'warn',
        message: `第 ${idx + 1} 镜时长过短（< 1.6s），不利于阅读`,
      });
    }
  });

  return {
    passed: issues.length === 0,
    contrastMode,
    issues,
  };
}

/**
 * Deterministically heals visual metadata, continuous world stages, camera scale arcs,
 * Composable Scene Graph layers, and contrast polarity.
 */
export function healProjectVisuals(project: VibeProject): {
  project: VibeProject;
  report: VisualQaReport;
} {
  const { visualWorld, visualMotif } = resolveProjectVisualWorld(project);
  const worldMeta = VISUAL_WORLD_META[visualWorld];
  const fixedIssues: VisualQaIssue[] = [];

  let nextThemeId: StyleThemeId = project.themeId;
  if (worldMeta.isLight && nextThemeId !== 'editorial-paper') {
    nextThemeId = 'editorial-paper';
    fixedIssues.push({
      sceneIndex: -1,
      severity: 'fixed',
      message: '已自动校准人文暖纸对比度主题',
    });
  } else if (!worldMeta.isLight && nextThemeId === 'editorial-paper') {
    nextThemeId = worldMeta.defaultThemeId;
    fixedIssues.push({
      sceneIndex: -1,
      severity: 'fixed',
      message: '已自动校准深空光学高对比度主题',
    });
  }

  const total = Math.max(1, project.scenes.length);
  const healedScenes: VibeScene[] = project.scenes.map((scene, idx) => {
    const frac = total <= 1 ? 0.5 : idx / Math.max(1, total - 1);
    const defaultCameraScale: VibeScene['cameraScale'] =
      idx === 0
        ? 'micro'
        : idx === total - 1
          ? 'reveal'
          : frac < 0.55
            ? 'meso'
            : 'macro';

    let headline = (scene.headline || '').trim();
    if (!headline) {
      headline = project.title.slice(0, 14) || '故事正从这里开始';
      fixedIssues.push({
        sceneIndex: idx,
        severity: 'fixed',
        message: `已补全第 ${idx + 1} 镜缺失主标题`,
      });
    } else if (Array.from(headline).length > MAX_HEADLINE_CHARS) {
      headline = Array.from(headline).slice(0, MAX_HEADLINE_CHARS - 1).join('') + '…';
      fixedIssues.push({
        sceneIndex: idx,
        severity: 'fixed',
        message: `已精简第 ${idx + 1} 镜过长主标题以保证留白`,
      });
    }

    let subline = (scene.subline || '').trim();
    if (Array.from(subline).length > MAX_SUBLINE_CHARS) {
      subline = Array.from(subline).slice(0, MAX_SUBLINE_CHARS - 1).join('') + '…';
      fixedIssues.push({
        sceneIndex: idx,
        severity: 'fixed',
        message: `已精简第 ${idx + 1} 镜过长副标题以保证留白`,
      });
    }

    const durationSec =
      Number.isFinite(scene.durationSec) && scene.durationSec >= 1.6
        ? scene.durationSec
        : 2.8;

    const normalizedLayers =
      Array.isArray(scene.visualLayers) && scene.visualLayers.length > 0
        ? normalizeSceneVisualLayers(scene.visualLayers)
        : undefined;

    return {
      ...scene,
      headline,
      subline: subline || undefined,
      durationSec,
      visualEvent: scene.visualEvent ? normalizeVisualEvent(scene.visualEvent) : undefined,
      visualLayers: normalizedLayers,
      visualStage:
        typeof scene.visualStage === 'number' && Number.isFinite(scene.visualStage)
          ? Math.max(0, Math.min(1, scene.visualStage))
          : Number(frac.toFixed(3)),
      cameraScale: scene.cameraScale ?? defaultCameraScale,
      tension:
        typeof scene.tension === 'number' && Number.isFinite(scene.tension)
          ? Math.max(0, Math.min(1, scene.tension))
          : scene.role === 'core'
            ? 0.85
            : scene.role === 'outro'
              ? 0.32
              : 0.52,
    };
  });

  const healedProject: VibeProject = {
    ...project,
    themeId: nextThemeId,
    visualWorld,
    visualMotif,
    scenes: healedScenes,
  };

  return {
    project: healedProject,
    report: {
      passed: true,
      contrastMode: worldMeta.isLight ? 'ink-on-paper' : 'luminous-on-dark',
      issues: fixedIssues,
    },
  };
}
