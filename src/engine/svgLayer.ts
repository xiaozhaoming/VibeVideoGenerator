import { clamp01, easeInOutCubic, easeOutExpo } from './layout';
import { hexToRgba } from './sandbox';
import type { ContinuousWorldState } from './worlds/worldState';
import type { SceneLayoutMode, VibeProject } from '../types/vibe';

export interface SvgValidationResult {
  valid: boolean;
  sanitizedSvg: string;
  shapeCount: number;
  hasDefsOrGradients: boolean;
  error?: string;
}

const MAX_SVG_LENGTH = 26_000;
const MAX_CACHE_ENTRIES = 96;

/**
 * Pure, Node-safe SVG sanitizer & structural validator used on BOTH server (production/vision QA)
 * and client (live cinema rendering & 1080p MP4 export).
 *
 * Security & Cinema Guarantees:
 * - Strips <script>, <foreignObject>, <iframe>, <object>, <embed>, <audio>, <video>, <style> imports,
 *   inline on* event handlers, and external http(s)/javascript URLs.
 * - Normalizes xmlns + clean viewBox="0 0 800 640" when absent.
 * - Strips accidental full-bleed opaque background <rect> elements so the rich 3D/Optical cinema world
 *   shines through cleanly behind the vector artwork.
 */
export function sanitizeAndValidateSvg(rawInput: string | undefined | null): SvgValidationResult {
  if (!rawInput || typeof rawInput !== 'string') {
    return {
      valid: false,
      sanitizedSvg: '',
      shapeCount: 0,
      hasDefsOrGradients: false,
      error: 'Empty SVG string',
    };
  }

  let s = rawInput.trim();
  // Unwrap accidental markdown fences
  s = s.replace(/^```(?:svg|xml|html)?\s*/i, '').replace(/\s*```$/i, '').trim();

  const openIdx = s.search(/<svg[\s>]/i);
  const closeIdx = s.toLowerCase().lastIndexOf('</svg>');
  if (openIdx === -1 || closeIdx === -1 || closeIdx <= openIdx) {
    return {
      valid: false,
      sanitizedSvg: '',
      shapeCount: 0,
      hasDefsOrGradients: false,
      error: 'Missing <svg>...</svg> root tags',
    };
  }
  s = s.slice(openIdx, closeIdx + 6).trim();

  if (s.length > MAX_SVG_LENGTH) {
    return {
      valid: false,
      sanitizedSvg: '',
      shapeCount: 0,
      hasDefsOrGradients: false,
      error: `SVG exceeds max size (${MAX_SVG_LENGTH} chars)`,
    };
  }

  // Strip dangerous tags completely
  s = s.replace(
    /<\s*(script|foreignObject|iframe|object|embed|audio|video|link|meta)\b[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi,
    ''
  );
  s = s.replace(/<\s*(script|foreignObject|iframe|object|embed|link|meta)\b[^>]*\/?>/gi, '');

  // Strip @import / url(http...) inside style tags or attributes
  s = s.replace(/@import[^;]*;?/gi, '');
  s = s.replace(/url\(\s*['"]?\s*(?:https?:|javascript:|data:text\/html)[^)]*\)/gi, 'none');

  // Strip inline event handlers (onclick=, onload=, etc.)
  s = s.replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');

  // Strip external href / xlink:href (allow only internal #id fragment references)
  s = s.replace(
    /\s+(?:xlink:)?href\s*=\s*(?:"(?!#)[^"]*"|'(?!#)[^']*')/gi,
    ''
  );

  // Strip javascript: or vbscript: anywhere
  s = s.replace(/javascript\s*:/gi, '');
  s = s.replace(/vbscript\s*:/gi, '');

  // Ensure root <svg> has xmlns and valid viewBox
  s = s.replace(/<svg\b([^>]*)>/i, (_full, rawAttrs: string) => {
    let attrs = rawAttrs || '';
    if (!/\bxmlns\s*=/i.test(attrs)) {
      attrs += ' xmlns="http://www.w3.org/2000/svg"';
    }
    if (!/\bviewBox\s*=/i.test(attrs)) {
      attrs += ' viewBox="0 0 800 640"';
    }
    if (!/\bwidth\s*=/i.test(attrs)) {
      attrs += ' width="800"';
    }
    if (!/\bheight\s*=/i.test(attrs)) {
      attrs += ' height="640"';
    }
    if (!/\bpreserveAspectRatio\s*=/i.test(attrs)) {
      attrs += ' preserveAspectRatio="xMidYMid meet"';
    }
    return `<svg${attrs}>`;
  });

  // Remove accidental full-canvas opaque backdrop <rect> right inside <svg> so 3D/Optical worlds show through
  s = s.replace(
    /<rect\b(?![^>]*opacity\s*=\s*["']0?\.[0-4])[^>]*\bwidth\s*=\s*["'](?:100%|800|79\d|8\d\d)["'][^>]*\bheight\s*=\s*["'](?:100%|640|63\d|6\d\d)["'][^>]*\/?>/i,
    ''
  );

  // Count visual vector primitives to guarantee rich artwork (not an empty shell)
  const shapeMatches = s.match(
    /<(?:path|circle|ellipse|rect|polygon|polyline|line|text)\b/gi
  );
  const shapeCount = shapeMatches ? shapeMatches.length : 0;
  const hasDefsOrGradients = /<(?:linearGradient|radialGradient|filter|clipPath|defs)\b/i.test(s);

  if (shapeCount < 3) {
    return {
      valid: false,
      sanitizedSvg: '',
      shapeCount,
      hasDefsOrGradients,
      error: `SVG too sparse (${shapeCount} shapes, minimum 3 required)`,
    };
  }

  return {
    valid: true,
    sanitizedSvg: s,
    shapeCount,
    hasDefsOrGradients,
  };
}

/**
 * Extracts normalized aspect ratio (width / height) from an SVG's viewBox attribute.
 */
export function parseSvgViewBoxAspect(svg: string): number {
  const m = svg.match(/\bviewBox\s*=\s*["']\s*([-\d.]+)[\s,]+([-\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)\s*["']/i);
  if (!m) return 800 / 640;
  const vw = Number(m[3]);
  const vh = Number(m[4]);
  if (!Number.isFinite(vw) || !Number.isFinite(vh) || vw <= 0 || vh <= 0) {
    return 800 / 640;
  }
  return Math.max(0.4, Math.min(2.6, vw / vh));
}

// ============================================================================
// Browser Image Cache (SVG Data URI + Custom Backdrop Image URL)
// ============================================================================

interface CachedImageEntry {
  img: HTMLImageElement;
  status: 'loading' | 'ready' | 'error';
  promise: Promise<HTMLImageElement | null>;
  aspect: number;
}

const svgImageCache = new Map<string, CachedImageEntry>();
const backdropImageCache = new Map<string, CachedImageEntry>();

function pruneCache(cache: Map<string, CachedImageEntry>): void {
  while (cache.size > MAX_CACHE_ENTRIES) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey === undefined) break;
    cache.delete(oldestKey);
  }
}

function svgToDataUri(sanitizedSvg: string): string {
  // Encode safely as UTF-8 URI component (works cleanly with Chinese labels inside SVG!)
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(sanitizedSvg)}`;
}

export function getCachedSvgImage(rawSvg: string): CachedImageEntry | null {
  if (typeof Image === 'undefined') return null;
  const key = rawSvg.trim();
  if (!key) return null;

  const existing = svgImageCache.get(key);
  if (existing) return existing;

  const check = sanitizeAndValidateSvg(key);
  if (!check.valid) return null;

  pruneCache(svgImageCache);
  const img = new Image();
  img.decoding = 'async';
  const aspect = parseSvgViewBoxAspect(check.sanitizedSvg);

  const entry: CachedImageEntry = {
    img,
    status: 'loading',
    aspect,
    promise: Promise.resolve(null),
  };

  entry.promise = new Promise<HTMLImageElement | null>((resolve) => {
    img.onload = () => {
      entry.status = 'ready';
      resolve(img);
    };
    img.onerror = () => {
      entry.status = 'error';
      resolve(null);
    };
    img.src = svgToDataUri(check.sanitizedSvg);
  });

  svgImageCache.set(key, entry);
  return entry;
}

export function getCachedBackdropImage(url: string): CachedImageEntry | null {
  if (typeof Image === 'undefined') return null;
  const key = url.trim();
  if (!key) return null;

  const existing = backdropImageCache.get(key);
  if (existing) return existing;

  // Reject unsafe protocols
  if (!/^(?:data:image\/|blob:|https?:\/\/|\/)/i.test(key)) {
    return null;
  }

  pruneCache(backdropImageCache);
  const img = new Image();
  if (/^https?:\/\//i.test(key)) {
    img.crossOrigin = 'anonymous';
  }
  img.decoding = 'async';

  const entry: CachedImageEntry = {
    img,
    status: 'loading',
    aspect: 16 / 9,
    promise: Promise.resolve(null),
  };

  entry.promise = new Promise<HTMLImageElement | null>((resolve) => {
    img.onload = () => {
      entry.status = 'ready';
      if (img.naturalWidth > 0 && img.naturalHeight > 0) {
        entry.aspect = img.naturalWidth / img.naturalHeight;
      }
      resolve(img);
    };
    img.onerror = () => {
      entry.status = 'error';
      resolve(null);
    };
    img.src = key;
  });

  backdropImageCache.set(key, entry);
  return entry;
}

/**
 * Pre-decodes all scene `svgCode` illustrations and custom `backdropImageUrl` assets
 * before offscreen frame capture (Vision Audit) or deterministic 1080p MP4 export.
 */
export async function preloadProjectMedia(project: VibeProject): Promise<void> {
  if (typeof Image === 'undefined') return;
  const tasks: Promise<unknown>[] = [];

  for (const scene of project.scenes) {
    if (scene.svgCode && scene.svgCode.trim().length > 0) {
      const entry = getCachedSvgImage(scene.svgCode);
      if (entry && entry.status === 'loading') {
        tasks.push(entry.promise);
      }
    }
    if (scene.backdropImageUrl && scene.backdropImageUrl.trim().length > 0) {
      const entry = getCachedBackdropImage(scene.backdropImageUrl);
      if (entry && entry.status === 'loading') {
        tasks.push(entry.promise);
      }
    }
  }

  if (tasks.length > 0) {
    await Promise.allSettled(tasks);
  }
}

/**
 * Renders a per-scene custom uploaded art/photo backdrop with smooth 2.5D Ken Burns push/pull,
 * studio color harmony veil, and soft vignette framing above the subtitle safe zone.
 */
export function renderBackdropImageLayer(
  ctx: CanvasRenderingContext2D,
  imageUrl: string,
  state: ContinuousWorldState,
  w: number,
  h: number
): boolean {
  const entry = getCachedBackdropImage(imageUrl);
  if (!entry || entry.status !== 'ready' || !entry.img.naturalWidth) {
    return false;
  }

  const img = entry.img;
  const p = clamp01(state.sceneProgress);
  const eased = easeInOutCubic(p);
  const dirSign = state.sceneIndex % 2 === 0 ? 1 : -1;

  // Smooth 2.5D Ken Burns zoom (1.04 -> 1.13) + gentle pan
  const zoom = 1.04 + eased * 0.09 + state.beatPulse * 0.012;
  const panX = (eased - 0.5) * w * 0.032 * dirSign;
  const panY = (eased - 0.5) * h * 0.022 * -dirSign;

  const imgAspect = img.naturalWidth / Math.max(1, img.naturalHeight);
  const canvasAspect = w / Math.max(1, h);

  let drawW = w;
  let drawH = h;
  if (imgAspect > canvasAspect) {
    drawH = h;
    drawW = h * imgAspect;
  } else {
    drawW = w;
    drawH = w / imgAspect;
  }

  ctx.save();
  ctx.translate(w * 0.5 + panX, h * 0.5 + panY);
  ctx.scale(zoom, zoom);
  ctx.globalAlpha = clamp01(state.sceneAlpha);
  ctx.drawImage(img, -drawW * 0.5, -drawH * 0.5, drawW, drawH);
  ctx.restore();

  // Studio atmosphere color veil + cinematic edge vignette
  ctx.save();
  const vig = ctx.createRadialGradient(
    w * 0.5,
    h * 0.42,
    Math.min(w, h) * 0.24,
    w * 0.5,
    h * 0.5,
    Math.max(w, h) * 0.78
  );
  if (state.isLight) {
    vig.addColorStop(0, 'rgba(247, 243, 235, 0.06)');
    vig.addColorStop(1, 'rgba(244, 239, 229, 0.48)');
  } else {
    vig.addColorStop(0, 'rgba(4, 7, 15, 0.14)');
    vig.addColorStop(0.62, 'rgba(4, 7, 15, 0.34)');
    vig.addColorStop(1, 'rgba(2, 4, 10, 0.72)');
  }
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);

  // Delicate accent rim glow reacting subtly to beat pulse
  ctx.globalCompositeOperation = state.isLight ? 'multiply' : 'lighter';
  const rim = ctx.createRadialGradient(
    w * 0.5,
    h * 0.2,
    10,
    w * 0.5,
    h * 0.4,
    Math.min(w, h) * 0.65
  );
  rim.addColorStop(0, hexToRgba(state.accentHex, state.isLight ? 0.06 : 0.11 + state.beatPulse * 0.04));
  rim.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = rim;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();

  return true;
}

/**
 * Renders rich layered open-world SVG artwork onto the strictly isolated upper visual stage
 * (`y: 5%..60%`, hard-clipped above `y: 63%`) so artwork NEVER collides with lower-third subtitles.
 * Supports action-driven entrance choreography based on `visualEvent` (zoom-in, zoom-out, snap, reveal).
 */
export function renderSvgArtworkLayer(
  ctx: CanvasRenderingContext2D,
  svgCode: string,
  state: ContinuousWorldState,
  w: number,
  h: number,
  visualEvent?: string,
  layoutMode?: SceneLayoutMode
): boolean {
  const entry = getCachedSvgImage(svgCode);
  if (!entry || entry.status !== 'ready' || !entry.img.naturalWidth) {
    return false;
  }

  const p = clamp01(state.sceneProgress);
  // Asymmetric Anti-PPT Easing:
  // - Entrance: fast-start, slow-settle (easeOutExpo)
  // - Exit: slow-start, rapid whip-out acceleration (easeInCubic)
  const isHardCut = visualEvent === 'snap' || visualEvent === 'accelerate';
  const enterDur = isHardCut ? 0.16 : 0.34;
  const enter = easeOutExpo(clamp01(state.localTime / enterDur));
  const exitRaw = p > 0.87 ? clamp01((p - 0.87) / 0.13) : 0;
  const exitWhip = exitRaw * exitRaw * exitRaw; // easeInCubic: slow start -> rapid accelerate out
  const exitAlpha = 1 - exitWhip;
  const alpha = isHardCut ? clamp01(enter * exitAlpha) : clamp01(enter * exitAlpha * state.sceneAlpha);
  if (alpha <= 0.01) return false;

  const isPortrait = h > w * 1.1;
  const isSplitLeft = layoutMode === 'split-left' && !isPortrait;
  // Strictly isolated visual stage: right half on split-left landscape, upper stage otherwise
  const stageTop = isSplitLeft ? h * 0.08 : h * (isPortrait ? 0.075 : 0.05);
  const stageBottom = isSplitLeft ? h * 0.84 : h * (isPortrait ? 0.59 : 0.61);
  const clipLimitY = isSplitLeft ? h * 0.88 : h * (isPortrait ? 0.625 : 0.64);
  const stageH = stageBottom - stageTop;
  const stageW = isSplitLeft ? w * 0.5 : w * (isPortrait ? 0.88 : 0.78);

  const aspect = entry.aspect || 800 / 640;
  let drawW = stageW;
  let drawH = drawW / aspect;
  if (drawH > stageH) {
    drawH = stageH;
    drawW = drawH * aspect;
  }

  const dirSign = state.sceneIndex % 2 === 0 ? 1 : -1;
  const eased = easeInOutCubic(p);

  // Event-driven continuous 2.5D camera motion (camera is NEVER frozen)
  let eventScale = 1.0 + eased * 0.036;
  if (visualEvent === 'zoom-in') {
    eventScale = 0.955 + eased * 0.08;
  } else if (visualEvent === 'zoom-out' || visualEvent === 'reveal') {
    eventScale = 1.05 - eased * 0.055;
  } else if (visualEvent === 'snap') {
    eventScale = 1.045 - enter * 0.038 + state.beatPulse * 0.015;
  }

  // Asymmetric scale & directional whip on exit (accelerates cleanly out of frame)
  const exitScaleBoost = 1 + exitWhip * 0.045;
  const scale = (0.965 + enter * 0.035) * (eventScale + state.beatPulse * 0.008) * exitScaleBoost;
  const exitWhipX = exitWhip * Math.min(w, h) * 0.055 * dirSign;
  const driftX = (eased - 0.5) * Math.min(w, h) * 0.022 * dirSign + exitWhipX;
  const floatY = Math.sin(state.globalTime * 1.3 + state.sceneIndex) * Math.min(w, h) * 0.004;
  const enterLiftY = isHardCut ? 0 : (1 - enter) * Math.min(w, h) * 0.022;
  const exitLiftY = -exitWhip * Math.min(w, h) * 0.02;

  const centerX = (isSplitLeft ? w * 0.69 : w * 0.5) + driftX;
  const centerY = stageTop + stageH * 0.5 + floatY + enterLiftY + exitLiftY;

  ctx.save();
  // Hard clip above subtitle safe zone (or right stage in split-left) so SVG never overlaps text
  ctx.beginPath();
  ctx.rect(isSplitLeft ? w * 0.41 : 0, 0, isSplitLeft ? w * 0.59 : w, clipLimitY);
  ctx.clip();

  ctx.globalAlpha = alpha;
  ctx.translate(centerX, centerY);
  ctx.scale(scale, scale);

  if (!state.isLight) {
    ctx.shadowColor = hexToRgba(state.accentHex, 0.16);
    ctx.shadowBlur = Math.max(8, Math.min(w, h) * 0.02);
  }

  ctx.drawImage(entry.img, -drawW * 0.5, -drawH * 0.5, drawW, drawH);
  ctx.restore();
  return true;
}
