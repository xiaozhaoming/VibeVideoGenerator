import { clamp01, createSeededRandom, easeInOutCubic, easeOutExpo } from './layout';
import {
  drawVectorCharacter,
  drawVectorCrowd,
  drawVectorEnvironment,
  drawVectorSpeechBubble,
  type VectorCharacterOptions,
  type VectorCrowdOptions,
  type VectorEnvironmentOptions,
  type VectorSpeechBubbleOptions,
} from './vectorCinema';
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

export type SilhouetteKind =
  | 'toddler'
  | 'walker'
  | 'elder'
  | 'person'
  | 'clock'
  | 'container'
  | 'ship'
  | 'crane'
  | 'globe'
  | 'tower'
  | 'book'
  | 'leaf';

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
  isLight: boolean;
  theme: StyleTheme;
  accent: string;
  secondary: string;
  ink: string;
  muted: string;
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
  drawGlowCurve: (
    points: Array<[number, number] | Point2D>,
    prog: number,
    color?: string,
    lineWidth?: number
  ) => void;
  drawLine: (
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    prog?: number,
    color?: string,
    lineWidth?: number,
    alpha?: number
  ) => void;
  drawGlowDot: (
    x: number,
    y: number,
    r: number,
    color?: string,
    alpha?: number
  ) => void;
  drawPillTag: (
    text: string,
    x: number,
    y: number,
    color?: string,
    alpha?: number
  ) => void;
  drawProgressBar: (
    x: number,
    y: number,
    width: number,
    height: number,
    frac: number,
    color?: string,
    label?: string
  ) => void;
  drawSilhouette: (
    kind: SilhouetteKind | string,
    x: number,
    y: number,
    scale: number,
    color?: string,
    alpha?: number
  ) => void;
  drawCharacter: (opts: VectorCharacterOptions) => void;
  drawCrowd: (opts: VectorCrowdOptions) => void;
  drawSpeechBubble: (opts: VectorSpeechBubbleOptions) => void;
  drawEnvironment: (opts: VectorEnvironmentOptions) => void;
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
  const forbidden = /\b(fetch|XMLHttpRequest|WebSocket|localStorage|sessionStorage|document|window|eval|Function|globalThis|process|require|import)\b/;
  if (forbidden.test(trimmed)) {
    return { fn: null, error: 'drawCode contains restricted identifier' };
  }

  try {
    const fn = new Function('ctx', 'v', `'use strict';\n${trimmed}`) as CompiledSceneFn;
    if (compileCache.size > 240) {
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
  const isLight = Boolean(theme.isLight);
  const ink = isLight ? '#1C1917' : '#F8FAFC';
  const muted = isLight ? '#57534E' : '#94A3B8';
  const secondary = theme.secondaryAccent || (isLight ? '#1E3A5F' : '#7DD3FC');
  const vectorCtx = {
    w,
    h,
    u,
    t,
    p: clamp01(p),
    isLight,
    accent,
    secondary,
    ink,
    muted,
    bgHex: theme.bg,
  };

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

  const normalizePoints = (points: Array<[number, number] | Point2D>): Array<[number, number]> => {
    const normalized: Array<[number, number]> = [];
    if (!Array.isArray(points)) return normalized;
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
    return normalized;
  };

  const drawPath = (
    points: Array<[number, number] | Point2D>,
    prog: number,
    color = accent,
    lineWidth = 1.8,
    close = false,
    fillAlpha = 0
  ) => {
    if (prog <= 0.001) return;
    const normalized = normalizePoints(points);
    if (normalized.length < 2) return;
    const pts = close ? [...normalized, normalized[0]] : normalized;
    const lengths: number[] = [];
    let totalLen = 0;
    for (let i = 1; i < pts.length; i++) {
      const len = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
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

  const drawGlowDot = (
    x: number,
    y: number,
    r: number,
    color = accent,
    alpha = 0.95
  ) => {
    if (!Number.isFinite(x) || !Number.isFinite(y) || r <= 0) return;
    ctx.save();
    ctx.globalAlpha = clamp01(alpha);
    const haloR = Math.max(r * 3.2, 10);
    const grad = ctx.createRadialGradient(x, y, 0, x, y, haloR);
    grad.addColorStop(0, hexToRgba(color, isLight ? 0.36 : 0.72));
    grad.addColorStop(0.45, hexToRgba(color, isLight ? 0.14 : 0.24));
    grad.addColorStop(1, hexToRgba(color, 0));
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, haloR, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = isLight ? color : '#FFFFFF';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  const drawGlowCurve = (
    points: Array<[number, number] | Point2D>,
    prog: number,
    color = accent,
    lineWidth = 2.6
  ) => {
    const normalized = normalizePoints(points);
    if (normalized.length < 2 || prog <= 0.001) return;
    if (!isLight) {
      drawPath(normalized, prog, hexToRgba(color, 0.28), lineWidth * 3.2, false, 0);
    }
    drawPath(normalized, prog, color, lineWidth, false, 0);
    const tipIdx = Math.min(
      normalized.length - 1,
      Math.max(0, Math.floor((normalized.length - 1) * clamp01(prog)))
    );
    const tip = normalized[tipIdx];
    if (tip) {
      drawGlowDot(tip[0], tip[1], Math.max(3, lineWidth * 1.4), color, 0.95);
    }
  };

  const drawLine = (
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    prog = 1,
    color = accent,
    lineWidth = 1.8,
    alpha = 0.9
  ) => {
    const f = clamp01(prog);
    if (f <= 0.001) return;
    ctx.save();
    ctx.globalAlpha = clamp01(alpha);
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x1 + (x2 - x1) * f, y1 + (y2 - y1) * f);
    ctx.stroke();
    ctx.restore();
  };

  const drawPillTag = (
    text: string,
    x: number,
    y: number,
    color = accent,
    alpha = 0.95
  ) => {
    const clean = String(text || '').trim();
    if (!clean) return;
    ctx.save();
    ctx.globalAlpha = clamp01(alpha);
    const fontSize = Math.max(12, Math.min(20, Math.round(u * 0.029)));
    ctx.font = `600 ${fontSize}px "DM Sans", "PingFang SC", sans-serif`;
    const metrics = ctx.measureText(clean);
    const padX = fontSize * 0.65;
    const padY = fontSize * 0.36;
    const bw = Math.min(w * 0.44, metrics.width + padX * 2);
    const bh = fontSize + padY * 2;
    const rx = x - bw / 2;
    const ry = y - bh / 2;
    const radius = Math.min(8, bh / 2);

    ctx.fillStyle = isLight ? 'rgba(244, 239, 228, 0.92)' : 'rgba(10, 14, 24, 0.78)';
    ctx.strokeStyle = hexToRgba(color, isLight ? 0.55 : 0.65);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(rx + radius, ry);
    ctx.lineTo(rx + bw - radius, ry);
    ctx.quadraticCurveTo(rx + bw, ry, rx + bw, ry + radius);
    ctx.lineTo(rx + bw, ry + bh - radius);
    ctx.quadraticCurveTo(rx + bw, ry + bh, rx + bw - radius, ry + bh);
    ctx.lineTo(rx + radius, ry + bh);
    ctx.quadraticCurveTo(rx, ry + bh, rx, ry + bh - radius);
    ctx.lineTo(rx, ry + radius);
    ctx.quadraticCurveTo(rx, ry, rx + radius, ry);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = isLight ? ink : color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(clean, x, y + 0.5, bw - padX);
    ctx.restore();
  };

  const drawProgressBar = (
    x: number,
    y: number,
    width: number,
    height: number,
    frac: number,
    color = accent,
    label?: string
  ) => {
    const f = clamp01(frac);
    ctx.save();
    ctx.fillStyle = isLight ? 'rgba(28, 25, 23, 0.10)' : 'rgba(255, 255, 255, 0.10)';
    ctx.fillRect(x, y, width, height);
    ctx.fillStyle = color;
    ctx.fillRect(x, y, width * f, height);
    if (label) {
      const sz = Math.max(11, Math.round(u * 0.025));
      ctx.font = `600 ${sz}px "DM Sans", "PingFang SC", sans-serif`;
      ctx.fillStyle = ink;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'bottom';
      ctx.fillText(label, x, y - 6, width);
    }
    ctx.restore();
  };

  const drawSilhouette = (
    kind: SilhouetteKind | string,
    x: number,
    y: number,
    scale: number,
    color = ink,
    alpha = 0.9
  ) => {
    // Support both relative scale multipliers (e.g. 0.7..2.5 -> relative to canvas unit u)
    // and explicit pixel sizes (e.g. 48..220) so AI-authored code always renders proportionally.
    const rawScale = Number.isFinite(scale) && scale > 0 ? scale : 1;
    const s = rawScale <= 6 ? Math.max(24, rawScale * u * 0.16) : Math.max(20, rawScale);
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = clamp01(alpha);
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = Math.max(1.8, s * 0.07);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    switch (kind) {
      case 'toddler': {
        ctx.restore();
        drawVectorCharacter(ctx, vectorCtx, {
          role: 'toddler',
          pose: 'walk',
          mood: 'happy',
          x,
          y: y + s * 0.56,
          scale: s * 1.45,
          coatColor: color,
          alpha,
        });
        return;
      }
      case 'walker':
      case 'person': {
        ctx.restore();
        drawVectorCharacter(ctx, vectorCtx, {
          role: 'adult',
          pose: kind === 'walker' ? 'walk' : 'stand',
          mood: 'calm',
          x,
          y: y + s * 0.58,
          scale: s * 1.38,
          coatColor: color,
          alpha,
        });
        return;
      }
      case 'elder': {
        ctx.restore();
        drawVectorCharacter(ctx, vectorCtx, {
          role: 'elder',
          pose: 'stand',
          mood: 'warm',
          prop: 'cane',
          x,
          y: y + s * 0.58,
          scale: s * 1.38,
          coatColor: color,
          alpha,
        });
        return;
      }
      case 'clock': {
        ctx.beginPath();
        ctx.arc(0, 0, s * 0.52, 0, Math.PI * 2);
        ctx.stroke();
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * s * 0.42, Math.sin(a) * s * 0.42);
          ctx.lineTo(Math.cos(a) * s * 0.50, Math.sin(a) * s * 0.50);
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(t * 0.6 - Math.PI / 2) * s * 0.36, Math.sin(t * 0.6 - Math.PI / 2) * s * 0.36);
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(t * 0.12 - Math.PI / 2) * s * 0.24, Math.sin(t * 0.12 - Math.PI / 2) * s * 0.24);
        ctx.stroke();
        break;
      }
      case 'container': {
        // Corrugated steel shipping container box
        const bw = s * 1.15;
        const bh = s * 0.58;
        ctx.strokeRect(-bw / 2, -bh / 2, bw, bh);
        ctx.fillStyle = hexToRgba(color, 0.16);
        ctx.fillRect(-bw / 2, -bh / 2, bw, bh);
        for (let i = -3; i <= 3; i++) {
          const rx = (i / 4) * bw * 0.45;
          ctx.beginPath();
          ctx.moveTo(rx, -bh * 0.42);
          ctx.lineTo(rx, bh * 0.42);
          ctx.stroke();
        }
        break;
      }
      case 'ship': {
        ctx.beginPath();
        ctx.moveTo(-s * 0.72, s * 0.08);
        ctx.lineTo(s * 0.72, s * 0.08);
        ctx.lineTo(s * 0.52, s * 0.34);
        ctx.lineTo(-s * 0.58, s * 0.34);
        ctx.closePath();
        ctx.stroke();
        // Stacked container blocks on deck
        ctx.fillStyle = hexToRgba(color, 0.3);
        ctx.fillRect(-s * 0.46, -s * 0.14, s * 0.28, s * 0.20);
        ctx.fillRect(-s * 0.14, -s * 0.14, s * 0.28, s * 0.20);
        ctx.fillRect(-s * 0.30, -s * 0.34, s * 0.28, s * 0.18);
        ctx.strokeRect(s * 0.22, -s * 0.34, s * 0.24, s * 0.40);
        break;
      }
      case 'crane': {
        ctx.beginPath();
        ctx.moveTo(-s * 0.38, s * 0.5);
        ctx.lineTo(-s * 0.22, -s * 0.45);
        ctx.lineTo(s * 0.55, -s * 0.45);
        ctx.moveTo(-s * 0.22, -s * 0.45);
        ctx.lineTo(-s * 0.06, s * 0.5);
        ctx.moveTo(s * 0.32, -s * 0.45);
        ctx.lineTo(s * 0.32, s * 0.05);
        ctx.stroke();
        ctx.strokeRect(s * 0.14, s * 0.05, s * 0.36, s * 0.22);
        break;
      }
      case 'globe': {
        ctx.beginPath();
        ctx.arc(0, 0, s * 0.52, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(0, 0, s * 0.24, s * 0.52, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-s * 0.52, 0);
        ctx.lineTo(s * 0.52, 0);
        ctx.stroke();
        break;
      }
      case 'tower': {
        ctx.beginPath();
        ctx.moveTo(-s * 0.32, s * 0.56);
        ctx.lineTo(0, -s * 0.58);
        ctx.lineTo(s * 0.32, s * 0.56);
        ctx.moveTo(-s * 0.44, -s * 0.22);
        ctx.lineTo(s * 0.44, -s * 0.22);
        ctx.moveTo(-s * 0.22, s * 0.16);
        ctx.lineTo(s * 0.22, s * 0.16);
        ctx.stroke();
        break;
      }
      case 'book': {
        ctx.beginPath();
        ctx.moveTo(0, -s * 0.26);
        ctx.quadraticCurveTo(-s * 0.28, -s * 0.36, -s * 0.52, -s * 0.22);
        ctx.lineTo(-s * 0.52, s * 0.30);
        ctx.quadraticCurveTo(-s * 0.26, s * 0.18, 0, s * 0.32);
        ctx.quadraticCurveTo(s * 0.26, s * 0.18, s * 0.52, s * 0.30);
        ctx.lineTo(s * 0.52, -s * 0.22);
        ctx.quadraticCurveTo(s * 0.28, -s * 0.36, 0, -s * 0.26);
        ctx.moveTo(0, -s * 0.26);
        ctx.lineTo(0, s * 0.32);
        ctx.stroke();
        break;
      }
      case 'leaf':
      default: {
        ctx.beginPath();
        ctx.moveTo(0, s * 0.45);
        ctx.quadraticCurveTo(-s * 0.44, 0, 0, -s * 0.48);
        ctx.quadraticCurveTo(s * 0.44, 0, 0, s * 0.45);
        ctx.moveTo(0, s * 0.45);
        ctx.lineTo(0, -s * 0.36);
        ctx.stroke();
        break;
      }
    }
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
    color = muted,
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
    color = muted,
    align: CanvasTextAlign = 'center',
    weight = 500,
    mono = false
  ) => {
    // Protect the engine's bottom subtitle safe zone from duplicate drawCode captions
    if (y > h * 0.69) return;
    ctx.save();
    ctx.font = `${weight} ${Math.round(size)}px ${mono ? '"JetBrains Mono", monospace' : '"DM Sans", "PingFang SC", sans-serif'}`;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillText(String(text ?? ''), x, y);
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
    isLight,
    theme,
    accent,
    secondary,
    ink,
    muted,
    ease: easeOutExpo,
    easeInOut: easeInOutCubic,
    clamp: clamp01,
    lerp: (a, b, f) => a + (b - a) * f,
    rng: createSeededRandom,
    project3D,
    drawWireMesh,
    drawPath,
    drawGlowCurve,
    drawLine,
    drawGlowDot,
    drawPillTag,
    drawProgressBar,
    drawSilhouette,
    drawCharacter: (opts) => drawVectorCharacter(ctx, vectorCtx, opts),
    drawCrowd: (opts) => drawVectorCrowd(ctx, vectorCtx, opts),
    drawSpeechBubble: (opts) => drawVectorSpeechBubble(ctx, vectorCtx, opts),
    drawEnvironment: (opts) => drawVectorEnvironment(ctx, vectorCtx, opts),
    drawCircleArc,
    drawTicks,
    drawText,
    hexAlpha: hexToRgba,
  };
}

export interface DrawCodeDryRunResult {
  ok: boolean;
  error: string | null;
  drawCalls: number;
}

/**
 * Headless server/test sandbox dry-run:
 * compiles `drawCode` and executes it at both early (p=0.25) and late (p=0.75) frames
 * against a lightweight Canvas2D mock to catch runtime crashes, NaN geometry, and empty stubs.
 */
function parseColorAlpha(style: unknown): number {
  if (typeof style !== 'string') return 1;
  const s = style.trim().toLowerCase();
  if (!s || s === 'transparent' || s === 'none') return 0;
  const rgbaMatch = s.match(/rgba\(\s*[^,]+,\s*[^,]+,\s*[^,]+,\s*([0-9.]+)\s*\)/);
  if (rgbaMatch) {
    const a = Number(rgbaMatch[1]);
    return Number.isFinite(a) ? clamp01(a) : 1;
  }
  const hslaMatch = s.match(/hsla\(\s*[^,]+,\s*[^,]+,\s*[^,]+,\s*([0-9.]+)\s*\)/);
  if (hslaMatch) {
    const a = Number(hslaMatch[1]);
    return Number.isFinite(a) ? clamp01(a) : 1;
  }
  if (/^#[0-9a-f]{8}$/.test(s)) {
    return parseInt(s.slice(7, 9), 16) / 255;
  }
  if (/^#[0-9a-f]{4}$/.test(s)) {
    return parseInt(s[4] + s[4], 16) / 255;
  }
  return 1;
}

/**
 * Runtime Canvas2D safety wrapper for bespoke `drawCode`:
 * prevents AI-authored scripts from painting opaque full/half-screen backdrop rectangles,
 * opaque gradients, or `clearRect` wipes that bury the underlying Studio & SVG artwork.
 */
export function createSafeDrawCodeCtx(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number
): CanvasRenderingContext2D {
  const canvasArea = Math.max(1, w * h);
  const maxAllowedOpaqueArea = canvasArea * 0.15;
  const gradientMaxAlpha = new WeakMap<object, number>();
  let pendingLargeRect = false;

  const isOpaqueFill = (style: unknown): boolean => {
    if (typeof style === 'string') {
      return parseColorAlpha(style) >= 0.35;
    }
    if (style && typeof style === 'object') {
      return (gradientMaxAlpha.get(style) ?? 0) >= 0.40;
    }
    return false;
  };

  const trackGradient = <T extends CanvasGradient>(grad: T): T => {
    if (!grad || typeof grad !== 'object' || typeof grad.addColorStop !== 'function') {
      return grad;
    }
    const origAdd = grad.addColorStop.bind(grad);
    gradientMaxAlpha.set(grad, 0);
    grad.addColorStop = (offset: number, color: string) => {
      const a = parseColorAlpha(color);
      const prev = gradientMaxAlpha.get(grad) ?? 0;
      if (a > prev) gradientMaxAlpha.set(grad, a);
      return origAdd(offset, color);
    };
    return grad;
  };

  return new Proxy(ctx, {
    get(target, prop) {
      if (prop === 'fillRect') {
        return (x: number, y: number, rw: number, rh: number) => {
          const area = Math.abs((Number(rw) || 0) * (Number(rh) || 0));
          const isAdditive = target.globalCompositeOperation === 'lighter';
          if (
            area >= maxAllowedOpaqueArea &&
            !isAdditive &&
            Number(target.globalAlpha) >= 0.30 &&
            isOpaqueFill(target.fillStyle)
          ) {
            return;
          }
          return target.fillRect(x, y, rw, rh);
        };
      }
      if (prop === 'clearRect') {
        return (x: number, y: number, rw: number, rh: number) => {
          const area = Math.abs((Number(rw) || 0) * (Number(rh) || 0));
          if (area >= canvasArea * 0.10) return;
          return target.clearRect(x, y, rw, rh);
        };
      }
      if (prop === 'beginPath') {
        return () => {
          pendingLargeRect = false;
          return target.beginPath();
        };
      }
      if (prop === 'rect') {
        return (x: number, y: number, rw: number, rh: number) => {
          const area = Math.abs((Number(rw) || 0) * (Number(rh) || 0));
          if (area >= maxAllowedOpaqueArea) {
            pendingLargeRect = true;
          }
          return target.rect(x, y, rw, rh);
        };
      }
      if (prop === 'fill') {
        return (...args: unknown[]) => {
          const block =
            pendingLargeRect &&
            target.globalCompositeOperation !== 'lighter' &&
            Number(target.globalAlpha) >= 0.30 &&
            isOpaqueFill(target.fillStyle);
          pendingLargeRect = false;
          if (block) return;
          return (target.fill as (...a: unknown[]) => void)(...args);
        };
      }
      if (prop === 'createLinearGradient') {
        return (...args: Parameters<CanvasRenderingContext2D['createLinearGradient']>) =>
          trackGradient(target.createLinearGradient(...args));
      }
      if (prop === 'createRadialGradient') {
        return (...args: Parameters<CanvasRenderingContext2D['createRadialGradient']>) =>
          trackGradient(target.createRadialGradient(...args));
      }
      const value = Reflect.get(target, prop, target);
      return typeof value === 'function' ? value.bind(target) : value;
    },
    set(target, prop, value) {
      return Reflect.set(target, prop, value, target);
    },
  });
}

export function validateAndDryRunDrawCode(
  code: string,
  options?: { isLight?: boolean; isPortrait?: boolean }
): DrawCodeDryRunResult {
  const compiled = compileSceneScript(code);
  if (!compiled.fn) {
    return { ok: false, error: compiled.error || 'Compilation failed', drawCalls: 0 };
  }

  const isPortrait = options?.isPortrait ?? true;
  const w = isPortrait ? 720 : 1280;
  const h = isPortrait ? 1280 : 720;
  const canvasArea = w * h;
  const maxAllowedOpaqueArea = canvasArea * 0.15;
  let opaqueBackdropError: string | null = null;
  let pendingLargeRect = false;
  const gradientMaxAlpha = new WeakMap<object, number>();

  const makeMockGrad = () => {
    const grad = {
      addColorStop: (_offset: number, color: string) => {
        const a = parseColorAlpha(color);
        const prev = gradientMaxAlpha.get(grad) ?? 0;
        if (a > prev) gradientMaxAlpha.set(grad, a);
      },
    };
    gradientMaxAlpha.set(grad, 0);
    return grad;
  };

  const isOpaqueMockFill = (style: unknown): boolean => {
    if (typeof style === 'string') return parseColorAlpha(style) >= 0.35;
    if (style && typeof style === 'object') return (gradientMaxAlpha.get(style) ?? 0) >= 0.40;
    return false;
  };

  let drawCalls = 0;
  const mockCtx = {
    fillStyle: '#000' as unknown,
    strokeStyle: '#fff',
    lineWidth: 1,
    lineCap: 'round',
    lineJoin: 'round',
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    font: '14px sans-serif',
    textAlign: 'center',
    textBaseline: 'middle',
    shadowColor: 'transparent',
    shadowBlur: 0,
    shadowOffsetX: 0,
    shadowOffsetY: 0,
    save: () => {},
    restore: () => {},
    translate: () => {},
    rotate: () => {},
    scale: () => {},
    clip: () => {},
    setLineDash: () => {},
    beginPath: () => { pendingLargeRect = false; },
    closePath: () => {},
    moveTo: () => {},
    lineTo: () => { drawCalls += 1; },
    quadraticCurveTo: () => { drawCalls += 1; },
    bezierCurveTo: () => { drawCalls += 1; },
    arc: () => { drawCalls += 1; },
    ellipse: () => { drawCalls += 1; },
    rect: (_x: number, _y: number, rw: number, rh: number) => {
      drawCalls += 1;
      const area = Math.abs((Number(rw) || 0) * (Number(rh) || 0));
      if (area >= maxAllowedOpaqueArea) {
        pendingLargeRect = true;
      }
    },
    stroke: () => { drawCalls += 1; },
    fill: () => {
      drawCalls += 1;
      if (
        pendingLargeRect &&
        mockCtx.globalCompositeOperation !== 'lighter' &&
        Number(mockCtx.globalAlpha) >= 0.30 &&
        isOpaqueMockFill(mockCtx.fillStyle)
      ) {
        opaqueBackdropError =
          'drawCode 禁止绘制大面积不透明矩形（会遮盖底层 SVG 原画与摄影棚光影）';
      }
      pendingLargeRect = false;
    },
    fillRect: (_x: number, _y: number, rw: number, rh: number) => {
      drawCalls += 1;
      const area = Math.abs((Number(rw) || 0) * (Number(rh) || 0));
      const alpha = Number(mockCtx.globalAlpha);
      if (
        area >= maxAllowedOpaqueArea &&
        mockCtx.globalCompositeOperation !== 'lighter' &&
        alpha >= 0.30 &&
        isOpaqueMockFill(mockCtx.fillStyle)
      ) {
        opaqueBackdropError =
          'drawCode 禁止绘制大面积不透明 fillRect（会遮盖底层 SVG 原画与摄影棚光影）';
      }
    },
    strokeRect: () => { drawCalls += 1; },
    clearRect: (_x: number, _y: number, rw: number, rh: number) => {
      const area = Math.abs((Number(rw) || 0) * (Number(rh) || 0));
      if (area >= canvasArea * 0.10) {
        opaqueBackdropError =
          'drawCode 禁止调用大面积 clearRect（会擦除底层 SVG 原画与摄影棚光影）';
      }
    },
    fillText: () => { drawCalls += 2; },
    strokeText: () => { drawCalls += 2; },
    measureText: (txt: string) => ({ width: String(txt || '').length * 10 }),
    createLinearGradient: () => makeMockGrad(),
    createRadialGradient: () => makeMockGrad(),
  } as unknown as CanvasRenderingContext2D;

  const mockTheme: StyleTheme = {
    id: options?.isLight ? 'editorial-paper' : 'obsidian-gold',
    name: 'Mock',
    tagline: '',
    bg: options?.isLight ? '#F4EFE4' : '#05070E',
    surface: '#111420',
    gridColor: 'rgba(255,255,255,0.05)',
    textPrimary: options?.isLight ? '#1C1917' : '#FAF8F5',
    textMuted: '#94A3B8',
    accent: options?.isLight ? '#C2410C' : '#F5C451',
    secondaryAccent: options?.isLight ? '#1E3A5F' : '#7DD3FC',
    isLight: options?.isLight,
  };

  for (const p of [0.25, 0.75]) {
    const helpers = createVibeHelpers(mockCtx, {
      w,
      h,
      cx: w * 0.5,
      cy: h * 0.42,
      u: Math.min(w, h) * 0.86,
      t: p * 3.0,
      p,
      beat: 0.6,
      isPortrait,
      theme: mockTheme,
      accent: mockTheme.accent,
    });
    try {
      compiled.fn(mockCtx, helpers);
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Runtime error in drawCode',
        drawCalls,
      };
    }
    if (opaqueBackdropError) {
      return {
        ok: false,
        error: opaqueBackdropError,
        drawCalls,
      };
    }
  }

  if (drawCalls < 4) {
    return {
      ok: false,
      error: `drawCode issued too few draw calls (${drawCalls})`,
      drawCalls,
    };
  }

  return { ok: true, error: null, drawCalls };
}
