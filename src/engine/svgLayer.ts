import { clamp01, easeInOutCubic, easeOutExpo } from './layout';
import { hexToRgba } from './sandbox';
import type { ContinuousWorldState } from './worlds/worldState';
import type { VibeProject } from '../types/vibe';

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

  // Ensure root <svg> has xmlns, xmlns:xlink (if referenced), and valid viewBox
  const usesXlink = /\bxlink:/i.test(s);
  s = s.replace(/<svg\b([^>]*)>/i, (_full, rawAttrs: string) => {
    let attrs = rawAttrs || '';
    if (!/\bxmlns\s*=/i.test(attrs)) {
      attrs += ' xmlns="http://www.w3.org/2000/svg"';
    }
    if (usesXlink && !/\bxmlns:xlink\s*=/i.test(attrs)) {
      attrs += ' xmlns:xlink="http://www.w3.org/1999/xlink"';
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

  // Escape bare unescaped '&' (e.g. "R&D", "A & B") so browser XML parser never triggers img.onerror!
  s = s.replace(/&(?!amp;|lt;|gt;|quot;|apos;|#\d+;|#x[\da-fA-F]+;)/g, '&amp;');

  // Remove accidental full-canvas / large opaque backdrop <rect> regardless of attribute order
  // so the 3D/Optical/Paper cinema foundation shines through cleanly with zero black-box occlusion
  const vbMatch = s.match(/\bviewBox\s*=\s*["']\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)\s*["']/i);
  const vbW = vbMatch ? Number(vbMatch[1]) || 800 : 800;
  const vbH = vbMatch ? Number(vbMatch[2]) || 640 : 640;

  s = s.replace(/<rect\b([^>]*?)(?:\/>|>\s*<\/rect>)/gi, (tag, attrs: string) => {
    const fillMatch = attrs.match(/\bfill\s*=\s*["']([^"']+)["']/i);
    const fillVal = (fillMatch?.[1] || '').trim().toLowerCase();
    if (fillVal === 'none' || fillVal === 'transparent') return tag;

    const opMatch = attrs.match(/\b(?:fill-)?opacity\s*=\s*["']([\d.]+)["']/i);
    if (opMatch && Number(opMatch[1]) < 0.45) return tag;

    const wMatch = attrs.match(/\bwidth\s*=\s*["']([\d.]+)(%?)["']/i);
    const hMatch = attrs.match(/\bheight\s*=\s*["']([\d.]+)(%?)["']/i);
    if (!wMatch || !hMatch) return tag;

    const rw = wMatch[2] === '%' ? (Number(wMatch[1]) / 100) * vbW : Number(wMatch[1]);
    const rh = hMatch[2] === '%' ? (Number(hMatch[1]) / 100) * vbH : Number(hMatch[1]);
    if (rw >= vbW * 0.68 && rh >= vbH * 0.68) {
      return '';
    }
    return tag;
  });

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

export interface SplitSvgDepthLayers {
  hasMultiLayer: boolean;
  bgSvg: string | null;
  heroSvg: string | null;
  fgSvg: string | null;
}

/**
 * Pure, Node-safe balanced `<g>` extractor for a specific depth layer id
 * (`layer-bg`, `layer-hero`, `layer-fg`) inside an open-world SVG.
 */
function extractGroupById(svg: string, layerId: string): string | null {
  const openRe = new RegExp(
    `<g\\b[^>]*(?:id\\s*=\\s*["']${layerId}["']|data-layer\\s*=\\s*["']${layerId.replace('layer-', '')}["'])[^>]*>`,
    'i'
  );
  const match = openRe.exec(svg);
  if (!match) return null;

  const startIdx = match.index;
  const tagScanner = /<\/?g\b[^>]*>/gi;
  tagScanner.lastIndex = startIdx;
  let depth = 0;
  let endIdx = -1;

  let m: RegExpExecArray | null;
  while ((m = tagScanner.exec(svg)) !== null) {
    const token = m[0];
    if (/^<\s*\/\s*g\b/i.test(token)) {
      depth -= 1;
      if (depth === 0) {
        endIdx = m.index + token.length;
        break;
      }
    } else if (!/\/>\s*$/.test(token)) {
      depth += 1;
    } else if (depth === 0) {
      // Self-closing empty <g ... />
      return null;
    }
  }

  if (endIdx <= startIdx) return null;
  return svg.slice(startIdx, endIdx);
}

/**
 * Splits a sanitized open-world SVG into 3 coordinated depth planes (`layer-bg`, `layer-hero`, `layer-fg`)
 * sharing the exact same `<svg>` viewBox & `<defs>` gradients/filters so every plane animates with
 * independent 2.5D parallax & staggered reveal while guaranteeing ZERO inter-layer collision.
 */
export function splitSvgIntoDepthLayers(sanitizedSvg: string): SplitSvgDepthLayers {
  const openSvgMatch = sanitizedSvg.match(/<svg\b[^>]*>/i);
  if (!openSvgMatch) {
    return { hasMultiLayer: false, bgSvg: null, heroSvg: null, fgSvg: null };
  }
  const openSvgTag = openSvgMatch[0];
  const defsMatches = sanitizedSvg.match(/<defs\b[^>]*>[\s\S]*?<\/defs>/gi);
  const defsBlock = defsMatches ? defsMatches.join('') : '';

  const bgGroup = extractGroupById(sanitizedSvg, 'layer-bg');
  const heroGroup = extractGroupById(sanitizedSvg, 'layer-hero');
  const fgGroup = extractGroupById(sanitizedSvg, 'layer-fg');

  const count = [bgGroup, heroGroup, fgGroup].filter(Boolean).length;
  if (count < 2) {
    return { hasMultiLayer: false, bgSvg: null, heroSvg: null, fgSvg: null };
  }

  const wrap = (group: string | null) =>
    group ? `${openSvgTag}${defsBlock}${group}</svg>` : null;

  return {
    hasMultiLayer: true,
    bgSvg: wrap(bgGroup),
    heroSvg: wrap(heroGroup),
    fgSvg: wrap(fgGroup),
  };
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
const mediaReadyListeners = new Set<() => void>();

function notifyMediaReady(): void {
  for (const listener of mediaReadyListeners) {
    try {
      listener();
    } catch {
      // ignore listener errors
    }
  }
}

/**
 * Subscribe to async SVG / backdrop image decode completions so paused canvases
 * immediately repaint the millisecond bespoke artwork finishes decoding.
 */
export function subscribeMediaReady(listener: () => void): () => void {
  mediaReadyListeners.add(listener);
  return () => {
    mediaReadyListeners.delete(listener);
  };
}

function pruneCache(cache: Map<string, CachedImageEntry>): void {
  while (cache.size > MAX_CACHE_ENTRIES) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey === undefined) break;
    cache.delete(oldestKey);
  }
}

function repairSvgXmlForBrowser(sanitizedSvg: string): string {
  if (typeof DOMParser === 'undefined' || typeof XMLSerializer === 'undefined') {
    return sanitizedSvg;
  }
  try {
    const parser = new DOMParser();
    const xmlDoc = parser.parseFromString(sanitizedSvg, 'image/svg+xml');
    if (!xmlDoc.querySelector('parsererror')) {
      return sanitizedSvg;
    }
    // Strict XML failed (e.g. duplicate attribute, unclosed tag, orphan closing tag).
    // Parse with HTML5 forgiving SVG parser and re-serialize into guaranteed valid XML!
    const htmlDoc = parser.parseFromString(sanitizedSvg, 'text/html');
    const svgEl = htmlDoc.querySelector('svg');
    if (!svgEl) return sanitizedSvg;
    if (!svgEl.getAttribute('xmlns')) {
      svgEl.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    }
    if (!svgEl.getAttribute('viewBox')) {
      svgEl.setAttribute('viewBox', '0 0 800 640');
    }
    return new XMLSerializer().serializeToString(svgEl);
  } catch {
    return sanitizedSvg;
  }
}

function svgToDataUri(sanitizedSvg: string): string {
  const safeXml = repairSvgXmlForBrowser(sanitizedSvg);
  // Encode safely as UTF-8 URI component (works cleanly with Chinese labels inside SVG!)
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(safeXml)}`;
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
      notifyMediaReady();
      resolve(img);
    };
    img.onerror = () => {
      entry.status = 'error';
      notifyMediaReady();
      resolve(null);
    };
    img.src = svgToDataUri(check.sanitizedSvg);
  });

  svgImageCache.set(key, entry);
  return entry;
}

/**
 * Caches an already-sanitized depth sub-layer (`layer-bg` / `layer-hero` / `layer-fg`)
 * without re-enforcing the composite `shapeCount >= 3` gate, since a foreground highlight
 * or background horizon plane may legitimately contain 1–2 shapes.
 */
function getCachedSanitizedLayerImage(sanitizedSvg: string): CachedImageEntry | null {
  if (typeof Image === 'undefined') return null;
  const key = sanitizedSvg.trim();
  if (!key) return null;

  const existing = svgImageCache.get(key);
  if (existing) return existing;

  pruneCache(svgImageCache);
  const img = new Image();
  img.decoding = 'async';
  const aspect = parseSvgViewBoxAspect(key);

  const entry: CachedImageEntry = {
    img,
    status: 'loading',
    aspect,
    promise: Promise.resolve(null),
  };

  entry.promise = new Promise<HTMLImageElement | null>((resolve) => {
    img.onload = () => {
      entry.status = 'ready';
      notifyMediaReady();
      resolve(img);
    };
    img.onerror = () => {
      entry.status = 'error';
      notifyMediaReady();
      resolve(null);
    };
    img.src = svgToDataUri(key);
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
      notifyMediaReady();
      resolve(img);
    };
    img.onerror = () => {
      entry.status = 'error';
      notifyMediaReady();
      resolve(null);
    };
    img.src = key;
  });

  backdropImageCache.set(key, entry);
  return entry;
}

const svgDepthLayersCache = new Map<
  string,
  {
    hasMultiLayer: boolean;
    bg: CachedImageEntry | null;
    hero: CachedImageEntry | null;
    fg: CachedImageEntry | null;
    single: CachedImageEntry | null;
  }
>();

function getCachedSvgLayerSet(rawSvg: string) {
  if (typeof Image === 'undefined') return null;
  const key = rawSvg.trim();
  if (!key) return null;

  const existing = svgDepthLayersCache.get(key);
  if (existing) return existing;

  const check = sanitizeAndValidateSvg(key);
  if (!check.valid) return null;

  const split = splitSvgIntoDepthLayers(check.sanitizedSvg);
  if (svgDepthLayersCache.size > MAX_CACHE_ENTRIES) {
    const oldest = svgDepthLayersCache.keys().next().value;
    if (oldest !== undefined) svgDepthLayersCache.delete(oldest);
  }

  if (split.hasMultiLayer) {
    const set = {
      hasMultiLayer: true,
      bg: split.bgSvg ? getCachedSanitizedLayerImage(split.bgSvg) : null,
      hero: split.heroSvg ? getCachedSanitizedLayerImage(split.heroSvg) : null,
      fg: split.fgSvg ? getCachedSanitizedLayerImage(split.fgSvg) : null,
      single: getCachedSanitizedLayerImage(check.sanitizedSvg),
    };
    svgDepthLayersCache.set(key, set);
    return set;
  }

  const set = {
    hasMultiLayer: false,
    bg: null,
    hero: null,
    fg: null,
    single: getCachedSvgImage(check.sanitizedSvg),
  };
  svgDepthLayersCache.set(key, set);
  return set;
}

export async function preloadSvgArtwork(rawSvg: string): Promise<void> {
  if (typeof Image === 'undefined') return;
  if (!rawSvg || !rawSvg.trim()) return;
  const layerSet = getCachedSvgLayerSet(rawSvg);
  if (!layerSet) return;
  const tasks: Promise<unknown>[] = [];
  for (const entry of [layerSet.bg, layerSet.hero, layerSet.fg, layerSet.single]) {
    if (entry && entry.status === 'loading') {
      tasks.push(entry.promise);
    }
  }
  if (tasks.length > 0) {
    await Promise.allSettled(tasks);
  }
}

/**
 * Pre-decodes all scene `svgCode` illustrations (including 3-plane depth layers)
 * and custom `backdropImageUrl` assets before preview, Vision Audit, or MP4 export.
 */
export async function preloadProjectMedia(project: VibeProject): Promise<void> {
  if (typeof Image === 'undefined') return;
  const tasks: Promise<unknown>[] = [];

  for (const scene of project.scenes) {
    if (scene.svgCode && scene.svgCode.trim().length > 0) {
      const layerSet = getCachedSvgLayerSet(scene.svgCode);
      if (layerSet) {
        for (const entry of [layerSet.bg, layerSet.hero, layerSet.fg, layerSet.single]) {
          if (entry && entry.status === 'loading') {
            tasks.push(entry.promise);
          }
        }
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

export interface StageRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Renders rich layered open-world SVG artwork strictly inside the non-overlapping `stageRect`.
 * When the SVG defines `<g id="layer-bg">`, `<g id="layer-hero">`, `<g id="layer-fg">`,
 * composites each plane with independent 2.5D parallax & staggered beat-synced entrance
 * inside the unified coordinate space (zero collision, true cinematic depth!).
 */
export function renderSvgArtworkLayer(
  ctx: CanvasRenderingContext2D,
  svgCode: string,
  state: ContinuousWorldState,
  w: number,
  h: number,
  stageRect?: StageRect
): boolean {
  const layerSet = getCachedSvgLayerSet(svgCode);
  if (!layerSet) return false;

  const isPortrait = h > w * 1.1;
  const rect: StageRect = stageRect ?? {
    x: w * (isPortrait ? 0.06 : 0.10),
    y: h * (isPortrait ? 0.08 : 0.06),
    w: w * (isPortrait ? 0.88 : 0.80),
    h: h * (isPortrait ? 0.54 : 0.56),
  };

  const p = clamp01(state.sceneProgress);
  const exit = p > 0.90 ? clamp01((1 - p) / 0.10) : 1;
  const dirSign = state.sceneIndex % 2 === 0 ? 1 : -1;
  const eased = easeInOutCubic(p);
  const minDim = Math.min(rect.w, rect.h);

  const drawPlane = (
    entry: CachedImageEntry,
    opts: {
      parallax: number;
      delaySec: number;
      zoomGain: number;
      beatScale: number;
      liftMul: number;
      shadow: boolean;
    }
  ): boolean => {
    if (entry.status !== 'ready' || !entry.img.naturalWidth) return false;
    const localT = Math.max(0, state.localTime - opts.delaySec);
    // Keep opening frame (t=0) clearly visible on paused preview while still animating smoothly during playback
    const baseVis = opts.delaySec === 0 ? 0.52 : 0.36;
    const enter = baseVis + (1 - baseVis) * easeOutExpo(clamp01(localT / 0.36));
    const alpha = clamp01(enter * exit * Math.max(0.5, state.sceneAlpha));
    if (alpha <= 0.01) return false;

    const aspect = entry.aspect || 800 / 640;
    let drawW = rect.w * 0.98;
    let drawH = drawW / aspect;
    if (drawH > rect.h * 0.98) {
      drawH = rect.h * 0.98;
      drawW = drawH * aspect;
    }

    const scale =
      (0.97 + enter * 0.03) * (1.0 + eased * opts.zoomGain + state.beatPulse * opts.beatScale);
    const driftX = (eased - 0.5) * minDim * 0.026 * opts.parallax * dirSign;
    const floatY =
      Math.sin(state.globalTime * 1.3 + state.sceneIndex + opts.parallax) *
      minDim *
      0.005 *
      opts.parallax;
    const enterLiftY = (1 - enter) * minDim * 0.022 * opts.liftMul;

    const centerX = rect.x + rect.w * 0.5 + driftX;
    const centerY = rect.y + rect.h * 0.5 + floatY + enterLiftY;

    ctx.save();
    ctx.beginPath();
    ctx.rect(rect.x, rect.y, rect.w, rect.h);
    ctx.clip();

    ctx.globalAlpha = alpha;
    ctx.translate(centerX, centerY);
    ctx.scale(scale, scale);

    if (opts.shadow && !state.isLight) {
      ctx.shadowColor = hexToRgba(state.accentHex, 0.14);
      ctx.shadowBlur = Math.max(6, Math.min(w, h) * 0.016);
    }

    ctx.drawImage(entry.img, -drawW * 0.5, -drawH * 0.5, drawW, drawH);
    ctx.restore();
    return true;
  };

  if (layerSet.hasMultiLayer) {
    const activePlanes = [layerSet.bg, layerSet.hero, layerSet.fg].filter(
      (e): e is CachedImageEntry => Boolean(e)
    );
    const anyPlaneErrored = activePlanes.some((e) => e.status === 'error');
    const planesReady =
      activePlanes.length > 0 && !anyPlaneErrored && activePlanes.every((e) => e.status === 'ready');

    if (planesReady) {
      let drewAny = false;
      if (layerSet.bg) {
        drewAny =
          drawPlane(layerSet.bg, {
            parallax: 0.35,
            delaySec: 0,
            zoomGain: 0.022,
            beatScale: 0.003,
            liftMul: 0.4,
            shadow: false,
          }) || drewAny;
      }
      if (layerSet.hero) {
        drewAny =
          drawPlane(layerSet.hero, {
            parallax: 1.0,
            delaySec: 0.05,
            zoomGain: 0.042,
            beatScale: 0.012,
            liftMul: 1.0,
            shadow: true,
          }) || drewAny;
      }
      if (layerSet.fg) {
        drewAny =
          drawPlane(layerSet.fg, {
            parallax: 1.48,
            delaySec: 0.12,
            zoomGain: 0.055,
            beatScale: 0.016,
            liftMul: 1.25,
            shadow: false,
          }) || drewAny;
      }
      if (drewAny) return true;
    }
  }

  if (layerSet.single) {
    return drawPlane(layerSet.single, {
      parallax: 1.0,
      delaySec: 0,
      zoomGain: 0.038,
      beatScale: 0.008,
      liftMul: 1.0,
      shadow: true,
    });
  }

  return false;
}
