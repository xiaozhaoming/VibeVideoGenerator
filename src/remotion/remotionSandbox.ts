import React from 'react';
import {
  AbsoluteFill,
  Easing,
  Sequence,
  interpolate,
  random,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import { transform } from 'sucrase';
import * as THREE from 'three';
import type { StyleTheme, VibeScene } from '../types/vibe';

export interface RemotionSceneRuntimeProps {
  scene: VibeScene;
  theme: StyleTheme;
  width: number;
  height: number;
  durationInFrames: number;
  isSoftwareGl?: boolean;
}

export interface RemotionCodeValidationResult {
  valid: boolean;
  sanitizedCode: string;
  transpiledCode?: string;
  issues: string[];
}

const FORBIDDEN_PATTERNS: Array<{ regex: RegExp; reason: string }> = [
  { regex: /\buseFrame\s*\(/, reason: '禁止使用 R3F useFrame()，必须使用 Remotion useCurrentFrame() 实现逐帧确定性动画' },
  { regex: /\bfetch\s*\(/, reason: '禁止在场景代码中发起网络请求 fetch()' },
  { regex: /\bXMLHttpRequest\b/, reason: '禁止使用 XMLHttpRequest' },
  { regex: /\bWebSocket\b/, reason: '禁止使用 WebSocket' },
  { regex: /\beval\s*\(/, reason: '禁止使用 eval()' },
  { regex: /\bnew\s+Function\b/, reason: '禁止使用 new Function()' },
  { regex: /\b(?:window|document|localStorage|sessionStorage|globalThis)\b/, reason: '禁止直接访问浏览器全局对象' },
  { regex: /\bprocess\s*\./, reason: '禁止访问 process 对象' },
  { regex: /\bimport\s*\(/, reason: '禁止动态 import()' },
  { regex: /\brequire\s*\(/, reason: '禁止 require()' },
  { regex: /dangerouslySetInnerHTML/, reason: '禁止使用 dangerouslySetInnerHTML' },
  { regex: /<\s*script\b/i, reason: '禁止嵌入 script 标签' },
  { regex: /\bsetInterval\s*\(|\bsetTimeout\s*\(|\brequestAnimationFrame\s*\(/, reason: '禁止使用非确定性定时器，请使用 useCurrentFrame()' },
];

/**
 * Built-in SVG path-draw helper injected into AI-authored Remotion 2D components.
 * Deterministically draws a path using strokeDashoffset from startFrame to endFrame.
 */
export const AnimatedPath: React.FC<{
  d: string;
  stroke?: string;
  strokeWidth?: number;
  fill?: string;
  length?: number;
  startFrame?: number;
  endFrame?: number;
  strokeLinecap?: 'butt' | 'round' | 'square';
  strokeLinejoin?: 'miter' | 'round' | 'bevel';
  opacity?: number;
}> = ({
  d,
  stroke = '#F5C451',
  strokeWidth = 3,
  fill = 'none',
  length = 1200,
  startFrame = 0,
  endFrame = 28,
  strokeLinecap = 'round',
  strokeLinejoin = 'round',
  opacity = 1,
}) => {
  const frame = useCurrentFrame();
  const progress = interpolate(frame, [startFrame, Math.max(startFrame + 1, endFrame)], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.out(Easing.cubic),
  });
  return React.createElement('path', {
    d,
    fill,
    stroke,
    strokeWidth,
    strokeLinecap,
    strokeLinejoin,
    strokeDasharray: length,
    strokeDashoffset: length * (1 - progress),
    opacity,
  });
};

/**
 * Built-in spring-animated numeric counter helper injected into Remotion 2D components.
 */
export const SpringCounter: React.FC<{
  from?: number;
  to: number;
  decimals?: number;
  delayFrames?: number;
  suffix?: string;
  prefix?: string;
  style?: React.CSSProperties;
}> = ({ from = 0, to, decimals = 0, delayFrames = 4, suffix = '', prefix = '', style }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const p = spring({
    frame: Math.max(0, frame - delayFrames),
    fps,
    config: { damping: 18, stiffness: 90, mass: 0.9 },
  });
  const val = from + (to - from) * p;
  const formatted = decimals > 0 ? val.toFixed(decimals) : Math.round(val).toLocaleString();
  return React.createElement('span', { style }, `${prefix}${formatted}${suffix}`);
};

/**
 * Strips markdown fences, removes top-level import statements (scope is injected),
 * and normalizes export default / named SceneComponent into a callable factory.
 */
export function normalizeRemotionSource(rawCode: string): string {
  let code = (rawCode || '').trim();
  // Remove markdown code fences if present
  const fenceMatch = code.match(/```(?:tsx|jsx|ts|js|javascript|typescript)?\s*([\s\S]*?)```/i);
  if (fenceMatch && fenceMatch[1]) {
    code = fenceMatch[1].trim();
  }

  // Strip top-level ES import lines (single or multiline)
  code = code.replace(/^\s*import\s+[\s\S]*?from\s+['"][^'"]+['"];?\s*$/gm, '');
  code = code.replace(/^\s*import\s+['"][^'"]+['"];?\s*$/gm, '');
  code = code.trim();

  // Normalize export forms into `const __VibeSceneComponent = ...`
  if (/export\s+default\s+function\s+([A-Za-z_$][\w$]*)/.test(code)) {
    code = code.replace(
      /export\s+default\s+function\s+([A-Za-z_$][\w$]*)/,
      'function $1'
    );
    const fnName = rawCode.match(/export\s+default\s+function\s+([A-Za-z_$][\w$]*)/)?.[1];
    if (fnName) {
      code += `\nreturn ${fnName};`;
    }
  } else if (/export\s+default\s+function\s*\(/.test(code)) {
    code = code.replace(/export\s+default\s+function\s*\(/, 'const __VibeSceneComponent = function(');
    code += '\nreturn __VibeSceneComponent;';
  } else if (/export\s+default\s+/.test(code)) {
    code = code.replace(/export\s+default\s+/, 'const __VibeSceneComponent = ');
    code += '\nreturn __VibeSceneComponent;';
  } else if (/function\s+SceneComponent\b/.test(code)) {
    code += '\nreturn SceneComponent;';
  } else if (/const\s+SceneComponent\b/.test(code)) {
    code += '\nreturn SceneComponent;';
  } else if (/function\s+Scene\b/.test(code)) {
    code += '\nreturn Scene;';
  } else if (/const\s+Scene\b/.test(code)) {
    code += '\nreturn Scene;';
  } else if (code.startsWith('(') || code.startsWith('props =>') || code.startsWith('{')) {
    // Arrow component expression directly
    code = `const __VibeSceneComponent = ${code};\nreturn __VibeSceneComponent;`;
  } else if (code.startsWith('<')) {
    // Bare JSX fragment / element -> wrap in functional component
    code = `const __VibeSceneComponent = ({ scene, theme, width, height, durationInFrames }) => {\n  const frame = useCurrentFrame();\n  const { fps } = useVideoConfig();\n  return (${code});\n};\nreturn __VibeSceneComponent;`;
  } else {
    // Generic function declaration fallback: find first PascalCase component name
    const pascalMatch = code.match(/(?:function|const)\s+([A-Z][A-Za-z0-9_]*)\b/);
    if (pascalMatch && pascalMatch[1]) {
      code += `\nreturn ${pascalMatch[1]};`;
    }
  }

  return code.trim();
}

/**
 * Validates and transpiles AI-authored Remotion TSX/JSX code (both 2D motion & Three.js R3F).
 * Safe to run on both Node.js server (Stage 3B QA) and Browser client (runtime).
 */
export function validateRemotionCode(
  rawCode: string,
  mode: 'remotion-2d' | 'three-3d'
): RemotionCodeValidationResult {
  const issues: string[] = [];
  if (!rawCode || typeof rawCode !== 'string' || rawCode.trim().length < 24) {
    return {
      valid: false,
      sanitizedCode: '',
      issues: ['场景代码为空或过短'],
    };
  }

  const normalized = normalizeRemotionSource(rawCode);

  for (const rule of FORBIDDEN_PATTERNS) {
    if (rule.regex.test(normalized)) {
      issues.push(rule.reason);
    }
  }

  if (mode === 'three-3d') {
    const has3dPrimitives =
      /<\s*(?:group|mesh|points|lineSegments|instancedMesh|primitive)\b/.test(normalized);
    if (!has3dPrimitives) {
      issues.push('Three.js 3D 场景必须包含至少一个 <group> / <mesh> 3D 几何体组件');
    }
    if (/<\s*Canvas\b|<\s*ThreeCanvas\b/.test(normalized)) {
      issues.push('Three.js 3D 场景组件应直接返回 <group>，不要嵌套 <Canvas> 或 <ThreeCanvas>');
    }
  } else {
    const hasVisualTag = /<\s*(?:svg|div|AbsoluteFill|g|path|circle|rect|polygon)\b/.test(
      normalized
    );
    if (!hasVisualTag) {
      issues.push('Remotion 2D 场景必须返回可视 SVG 或 React 元素');
    }
  }

  if (!/\breturn\s+/.test(normalized)) {
    issues.push('未能解析出可导出的 React 场景组件');
  }

  if (issues.length > 0) {
    return { valid: false, sanitizedCode: normalized, issues };
  }

  // Wrap inside a function so top-level `return Component;` is valid TypeScript for Sucrase
  const wrapped = `function __vibeFactory() {\n${normalized}\n}`;

  try {
    const result = transform(wrapped, {
      transforms: ['typescript', 'jsx'],
      production: true,
      jsxRuntime: 'classic',
      jsxPragma: 'React.createElement',
      jsxFragmentPragma: 'React.Fragment',
    });

    // Quick structural parse check via Function constructor (does not execute body!)
    // eslint-disable-next-line no-new-func
    new Function('React', `${result.code}\nreturn __vibeFactory;`);

    return {
      valid: true,
      sanitizedCode: normalized,
      transpiledCode: result.code,
      issues: [],
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      valid: false,
      sanitizedCode: normalized,
      issues: [`TSX 语法编译失败: ${msg.slice(0, 140)}`],
    };
  }
}

const COMPILED_CACHE = new Map<string, React.ComponentType<RemotionSceneRuntimeProps> | null>();
const MAX_CACHE_ENTRIES = 64;

/**
 * Compiles validated Remotion 2D / Three.js 3D JSX into a live React component
 * with strict shadowed-global sandbox isolation and LRU caching.
 */
export function compileRemotionSceneComponent(
  rawCode: string | undefined,
  mode: 'remotion-2d' | 'three-3d'
): React.ComponentType<RemotionSceneRuntimeProps> | null {
  if (!rawCode) return null;
  const cacheKey = `${mode}:${rawCode}`;
  if (COMPILED_CACHE.has(cacheKey)) {
    return COMPILED_CACHE.get(cacheKey) ?? null;
  }

  const validation = validateRemotionCode(rawCode, mode);
  if (!validation.valid || !validation.transpiledCode) {
    COMPILED_CACHE.set(cacheKey, null);
    return null;
  }

  try {
    // Shadow browser/network globals so dynamic scene code stays 100% pure & deterministic
    // (Note: `eval` cannot be a formal parameter name in strict mode and is already blocked statically.)
    // eslint-disable-next-line no-new-func
    const factory = new Function(
      'React',
      'Fragment',
      'useMemo',
      'useRef',
      'AbsoluteFill',
      'Sequence',
      'useCurrentFrame',
      'useVideoConfig',
      'interpolate',
      'spring',
      'Easing',
      'random',
      'THREE',
      'AnimatedPath',
      'SpringCounter',
      // Shadowed globals (passed as undefined)
      'window',
      'document',
      'fetch',
      'XMLHttpRequest',
      'WebSocket',
      'localStorage',
      'sessionStorage',
      'globalThis',
      'Function',
      `"use strict";\n${validation.transpiledCode}\nreturn __vibeFactory();`
    );

    const component = factory(
      React,
      React.Fragment,
      React.useMemo,
      React.useRef,
      AbsoluteFill,
      Sequence,
      useCurrentFrame,
      useVideoConfig,
      interpolate,
      spring,
      Easing,
      random,
      THREE,
      AnimatedPath,
      SpringCounter,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined
    );

    if (typeof component !== 'function') {
      COMPILED_CACHE.set(cacheKey, null);
      return null;
    }

    if (COMPILED_CACHE.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = COMPILED_CACHE.keys().next().value;
      if (oldestKey) COMPILED_CACHE.delete(oldestKey);
    }
    COMPILED_CACHE.set(cacheKey, component as React.ComponentType<RemotionSceneRuntimeProps>);
    return component as React.ComponentType<RemotionSceneRuntimeProps>;
  } catch {
    COMPILED_CACHE.set(cacheKey, null);
    return null;
  }
}
