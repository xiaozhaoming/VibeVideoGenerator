import { clamp01, createSeededRandom, easeInOutCubic, easeOutExpo } from './layout';
import type { StyleTheme } from '../types/vibe';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface Point2D {
  x: number;
  y: number;
}

export interface VibeDrawHelpers {
  w: number;
  h: number;
  cx: number;
  cy: number;
  u: number;
  t: number; // localTime in seconds
  p: number; // scene progress 0..1
  beat: number; // 0..1 beat pulse
  isPortrait: boolean;
  theme: StyleTheme;
  accent: string;
  ease: (x: number) => number;
  easeInOut: (x: number) => number;
  clamp: (x: number) => number;
  lerp: (a: number, b: number, t: number) => number;
  rng: (seed: number) => () => number;
  project3D: (
    x: number,
    y: number,
    z: number,
    rotX: number,
    rotY: number,
    scale?: number,
    fov?: number
  ) => Point2D & { depth: number };
  drawWireMesh: (
    vertices: Array<[number, number, number]>,
    edges: Array<[number, number]>,
    rotX: number,
    rotY: number,
    scale: number,
    prog: number,
    color?: string,
    lineWidth?: number,
    alpha?: number,
    offsetX?: number,
    offsetY?: number
  ) => void;
  drawPath: (
    points: Array<[number, number] | Point2D>,
    prog: number,
    color?: string,
    lineWidth?: number,
    close?: boolean,
    fillAlpha?: number
  ) => void;
  drawCircleArc: (
    x: number,
    y: number,
    r: number,
    startAngle: number,
    endAngle: number,
    prog: number,
    color?: string,
    lineWidth?: number,
    alpha?: number
  ) => void;
  drawTicks: (
    x: number,
    y: number,
    r: number,
    count: number,
    tickLen: number,
    angleOffset?: number,
    color?: string,
    alpha?: number
  ) => void;
  drawText: (
    text: string,
    x: number,
    y: number,
    size: number,
    color?: string,
    align?: CanvasTextAlign,
    weight?: number,
    mono?: boolean
  ) => void;
  hexAlpha: (hex: string, alpha: number) => string;
}

export type CompiledSceneFn = (ctx: CanvasRenderingContext2D, v: VibeDrawHelpers) => void;

const compileCache = new Map<string, CompiledSceneFn>();

export function compileSceneScript(code: string): { fn: CompiledSceneFn | null; error: string | null } {
  const trimmed = (code || '').trim();
  if (!trimmed) return { fn: null, error: 'Empty drawCode' };
  const cached = compileCache.get(trimmed);
  if (cached) return { fn: cached, error: null };

  // Basic guard against destructive globals
  const forbidden = /\b(fetch|XMLHttpRequest|WebSocket|localStorage|sessionStorage|document|window|eval|Function)\b/;
  if (forbidden.test(trimmed)) {
    return { fn: null, error: 'drawCode contains restricted identifier' };
  }

  try {
    const fn = new Function('ctx', 'v', `'use strict';\n${trimmed}`) as CompiledSceneFn;
    if (compileCache.size > 120) {
      compileCache.clear();
    }
    compileCache.set(trimmed, fn);
    return { fn, error: null };
  } catch (err) {
    return {
      fn: null,
      error: err instanceof Error ? err.message : 'Compile error',
    };
  }
}

export function hexToRgba(hex: string, alpha: number): string {
  const clean = (hex || '').replace('#', '');
  if (clean.length !== 6) return `rgba(245, 196, 81, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function createVibeHelpers(
  ctx: CanvasRenderingContext2D,
  params: {
    w: number;
    h: number;
    cx: number;
    cy: number;
    u: number;
    t: number;
    p: number;
    beat: number;
    isPortrait: boolean;
    theme: StyleTheme;
    accent: string;
  }
): VibeDrawHelpers {
  const { w, h, cx, cy, u, t, p, beat, isPortrait, theme, accent } = params;

  const project3D = (
    x: number,
    y: number,
    z: number,
    rotX: number,
    rotY: number,
    scale = 1,
    fov = 4.2
  ) => {
    const cosY = Math.cos(rotY);
    const sinY = Math.sin(rotY);
    const x1 = x * cosY - z * sinY;
    const z1 = x * sinY + z * cosY;

    const cosX = Math.cos(rotX);
    const sinX = Math.sin(rotX);
    const y2 = y * cosX - z1 * sinX;
    const z2 = y * sinX + z1 * cosX;

    const perspective = fov / Math.max(0.4, fov + z2);
    return {
      x: cx + x1 * scale * perspective,
      y: cy + y2 * scale * perspective,
      depth: z2,
    };
  };

  const drawPath = (
    points: Array<[number, number] | Point2D>,
    prog: number,
    color = accent,
    lineWidth = 1.6,
    close = false,
    fillAlpha = 0
  ) => {
    if (!Array.isArray(points) || points.length < 2 || prog <= 0.001) return;
    const normalized: Array<[number, number]> = [];
    for (const pt of points) {
      if (Array.isArray(pt) && Number.isFinite(pt[0]) && Number.isFinite(pt[1])) {
        normalized.push([pt[0], pt[1]]);
      } else if (pt && typeof pt === 'object' && !Array.isArray(pt)) {
        const obj = pt as Point2D;
        if (Number.isFinite(obj.x) && Number.isFinite(obj.y)) {
          normalized.push([obj.x, obj.y]);
        }
      }
    }
    if (normalized.length < 2) return;
    const pts = close ? [...normalized, normalized[0]] : normalized;
    const lengths: number[] = [];
    let totalLen = 0;
    for (let i = 1; i < pts.length; i++) {
      const dx = pts[i][0] - pts[i - 1][0];
      const dy = pts[i][1] - pts[i - 1][1];
      const len = Math.hypot(dx, dy);
      lengths.push(len);
      totalLen += len;
    }
    if (totalLen <= 0.001) return;

    const targetLen = totalLen * clamp01(prog);
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    let walked = 0;
    for (let i = 1; i < pts.length; i++) {
      const segLen = lengths[i - 1];
      if (walked + segLen <= targetLen) {
        ctx.lineTo(pts[i][0], pts[i][1]);
        walked += segLen;
      } else {
        const rem = Math.max(0, (targetLen - walked) / Math.max(0.0001, segLen));
        const nx = pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * rem;
        const ny = pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * rem;
        ctx.lineTo(nx, ny);
        break;
      }
    }
    if (close && prog >= 0.99 && fillAlpha > 0) {
      ctx.fillStyle = hexToRgba(color, fillAlpha);
      ctx.fill();
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.restore();
  };

  const drawWireMesh = (
    vertices: Array<[number, number, number]>,
    edges: Array<[number, number]>,
    rotX: number,
    rotY: number,
    scale: number,
    prog: number,
    color = accent,
    lineWidth = 1.4,
    alpha = 0.9,
    offsetX = 0,
    offsetY = 0
  ) => {
    if (!vertices.length || !edges.length || prog <= 0.001) return;
    const projected = vertices.map(([vx, vy, vz]) => {
      const pt = project3D(vx, vy, vz, rotX, rotY, scale);
      return { x: pt.x + offsetX, y: pt.y + offsetY };
    });

    const totalEdges = edges.length;
    const exactEdges = clamp01(prog) * totalEdges;
    ctx.save();
    ctx.strokeStyle = hexToRgba(color, alpha);
    ctx.lineWidth = lineWidth;
    ctx.lineCap = 'round';

    for (let i = 0; i < totalEdges; i++) {
      if (i >= exactEdges) break;
      const [aIdx, bIdx] = edges[i];
      const a = projected[aIdx];
      const b = projected[bIdx];
      if (!a || !b) continue;
      const edgeFrac = Math.min(1, exactEdges - i);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(a.x + (b.x - a.x) * edgeFrac, a.y + (b.y - a.y) * edgeFrac);
      ctx.stroke();
    }
    ctx.restore();
  };

  const drawCircleArc = (
    x: number,
    y: number,
    r: number,
    startAngle: number,
    endAngle: number,
    prog: number,
    color = accent,
    lineWidth = 1.4,
    alpha = 0.85
  ) => {
    if (r <= 0 || prog <= 0.001) return;
    const span = (endAngle - startAngle) * clamp01(prog);
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, r, startAngle, startAngle + span);
    ctx.strokeStyle = hexToRgba(color, alpha);
    ctx.lineWidth = lineWidth;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.restore();
  };

  const drawTicks = (
    x: number,
    y: number,
    r: number,
    count: number,
    tickLen: number,
    angleOffset = 0,
    color = theme.textMuted,
    alpha = 0.45
  ) => {
    ctx.save();
    ctx.strokeStyle = hexToRgba(color, alpha);
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i < count; i++) {
      const a = angleOffset + (i / count) * Math.PI * 2;
      const len = i % 5 === 0 ? tickLen * 1.8 : tickLen;
      ctx.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
      ctx.lineTo(x + Math.cos(a) * (r + len), y + Math.sin(a) * (r + len));
    }
    ctx.stroke();
    ctx.restore();
  };

  const drawText = (
    text: string,
    x: number,
    y: number,
    size: number,
    color = theme.textMuted,
    align: CanvasTextAlign = 'center',
    weight = 500,
    mono = true
  ) => {
    ctx.save();
    ctx.font = `${weight} ${Math.round(size)}px ${mono ? '"JetBrains Mono", monospace' : '"DM Sans", "PingFang SC", sans-serif'}`;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y);
    ctx.restore();
  };

  return {
    w,
    h,
    cx,
    cy,
    u,
    t,
    p: clamp01(p),
    beat: clamp01(beat),
    isPortrait,
    theme,
    accent,
    ease: easeOutExpo,
    easeInOut: easeInOutCubic,
    clamp: clamp01,
    lerp: (a, b, f) => a + (b - a) * f,
    rng: createSeededRandom,
    project3D,
    drawWireMesh,
    drawPath,
    drawCircleArc,
    drawTicks,
    drawText,
    hexAlpha: hexToRgba,
  };
}
