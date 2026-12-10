import type { RendererAdapter, RendererFrameContext } from '../adapterRegistry';

type Palette = { background: string; foreground: string; accent: string; muted: string };
const FALLBACK_PALETTE: Palette = {
  background: '#0A101B', foreground: '#F4F1E9', accent: '#D9A441', muted: '#7F91A8',
};

function readPalette(input: unknown): Palette {
  if (typeof input === 'string') {
    const colors = input.match(/#[0-9a-fA-F]{6}/g) ?? [];
    if (colors.length >= 2) return { background: colors[0] ?? FALLBACK_PALETTE.background, foreground: '#F4F1E9', accent: colors[1] ?? FALLBACK_PALETTE.accent, muted: '#8998A8' };
  }
  if (input && typeof input === 'object') {
    const value = input as Record<string, unknown>;
    return {
      background: typeof value.background === 'string' ? value.background : FALLBACK_PALETTE.background,
      foreground: typeof value.foreground === 'string' ? value.foreground : FALLBACK_PALETTE.foreground,
      accent: typeof value.accent === 'string' ? value.accent : FALLBACK_PALETTE.accent,
      muted: typeof value.muted === 'string' ? value.muted : FALLBACK_PALETTE.muted,
    };
  }
  return FALLBACK_PALETTE;
}
function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const lines: string[] = [];
  const paragraphs = text.split(/\n+/);
  for (const paragraph of paragraphs) {
    let line = '';
    for (const char of Array.from(paragraph)) {
      const candidate = line + char;
      if (line && ctx.measureText(candidate).width > maxWidth) {
        lines.push(line); line = char;
      } else line = candidate;
    }
    if (line) lines.push(line);
  }
  return lines;
}
function roundedBackground(ctx: CanvasRenderingContext2D, width: number, height: number, palette: Palette) {
  ctx.fillStyle = palette.background;
  ctx.fillRect(0, 0, width, height);
  const glow = ctx.createRadialGradient(width * 0.76, height * 0.28, 0, width * 0.76, height * 0.28, Math.max(width, height) * 0.85);
  glow.addColorStop(0, palette.accent + '32');
  glow.addColorStop(1, palette.background + '00');
  ctx.fillStyle = glow; ctx.fillRect(0, 0, width, height);
}
function drawEditorial(ctx: CanvasRenderingContext2D, input: RendererFrameContext) {
  const { project, shot, timeSec, width, height } = input;
  const palette = readPalette(project.visualSpec.masterSystem.parameters.palette);
  roundedBackground(ctx, width, height, palette);
  const localProgress = Math.max(0, Math.min(1, timeSec / Math.max(0.1, shot.durationSec)));
  const safeX = width * 0.1, safeY = height * 0.15, maxWidth = width * 0.76;
  ctx.save();
  ctx.globalAlpha = Math.min(1, localProgress * 5 + 0.15);
  ctx.fillStyle = palette.accent;
  ctx.fillRect(safeX, safeY, Math.max(36, width * 0.075), Math.max(4, height * 0.008));
  ctx.font = '600 ' + Math.round(height * 0.025) + 'px ui-monospace, monospace';
  ctx.fillStyle = palette.muted;
  ctx.fillText(String(shot.order).padStart(2, '0') + ' / ' + shot.purpose.toUpperCase(), safeX, safeY + height * 0.055);
  const lines = wrapText(ctx, shot.narrationOrText || shot.visualDescription, maxWidth);
  const headlineSize = Math.min(height * 0.14, width * 0.105);
  ctx.font = '700 ' + Math.round(headlineSize) + 'px system-ui, sans-serif';
  ctx.fillStyle = palette.foreground;
  const lineHeight = headlineSize * 1.24;
  const blockHeight = lines.length * lineHeight;
  const startY = Math.min(height * 0.73, Math.max(height * 0.38, height * 0.52 - blockHeight * 0.28));
  lines.slice(0, 5).forEach((line, index) => {
    const offset = Math.min(width * 0.035, (1 - localProgress) * width * 0.02);
    ctx.fillText(line, safeX + offset, startY + index * lineHeight, maxWidth);
  });
  ctx.font = '400 ' + Math.round(height * 0.027) + 'px system-ui, sans-serif';
  ctx.fillStyle = palette.muted;
  const subline = shot.visualDescription || project.direction.audienceOutcome;
  ctx.fillText(subline.slice(0, 68), safeX, height * 0.86, maxWidth);
  ctx.globalAlpha = 0.75;
  ctx.fillStyle = palette.accent;
  ctx.fillRect(safeX, height * 0.93, maxWidth * localProgress, Math.max(2, height * 0.003));
  ctx.restore();
}
function drawDiagram(ctx: CanvasRenderingContext2D, input: RendererFrameContext) {
  const { project, shot, timeSec, width, height } = input;
  const palette = readPalette(project.visualSpec.masterSystem.parameters.palette);
  roundedBackground(ctx, width, height, palette);
  const progress = Math.max(0, Math.min(1, timeSec / Math.max(0.1, shot.durationSec)));
  const nodes = project.conceptArchitecture.conceptMap.slice(0, 5);
  const labels = nodes.length ? nodes.map(node => node.concept) : [shot.purpose, shot.visualDescription, project.brief.topic];
  const cx = width * 0.5, cy = height * 0.5, radiusX = width * 0.32, radiusY = height * 0.27;
  ctx.save();
  ctx.strokeStyle = palette.muted + '90';
  ctx.lineWidth = Math.max(1, width * 0.0012);
  ctx.beginPath();
  const visibleCount = Math.max(1, Math.ceil(labels.length * progress));
  for (let index = 0; index < visibleCount; index++) {
    const angle = -Math.PI / 2 + (Math.PI * 2 * index / labels.length);
    const x = cx + Math.cos(angle) * radiusX;
    const y = cy + Math.sin(angle) * radiusY;
    ctx.moveTo(cx, cy); ctx.lineTo(x, y);
  }
  ctx.stroke();
  for (let index = 0; index < visibleCount; index++) {
    const angle = -Math.PI / 2 + (Math.PI * 2 * index / labels.length);
    const x = cx + Math.cos(angle) * radiusX;
    const y = cy + Math.sin(angle) * radiusY;
    ctx.beginPath(); ctx.arc(x, y, Math.max(18, Math.min(width, height) * 0.055), 0, Math.PI * 2);
    ctx.fillStyle = palette.background; ctx.fill();
    ctx.strokeStyle = palette.accent; ctx.lineWidth = 2; ctx.stroke();
    ctx.font = '600 ' + Math.round(height * 0.025) + 'px system-ui, sans-serif';
    ctx.fillStyle = palette.foreground; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(labels[index].slice(0, 12), x, y, width * 0.22);
  }
  ctx.beginPath(); ctx.arc(cx, cy, Math.max(32, Math.min(width, height) * 0.1), 0, Math.PI * 2);
  ctx.fillStyle = palette.accent + '25'; ctx.fill(); ctx.strokeStyle = palette.accent; ctx.stroke();
  ctx.font = '700 ' + Math.round(height * 0.03) + 'px system-ui, sans-serif';
  ctx.fillStyle = palette.foreground; ctx.textAlign = 'center';
  ctx.fillText(shot.purpose.slice(0, 20), cx, cy, width * 0.25);
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = palette.muted; ctx.font = '500 ' + Math.round(height * 0.024) + 'px ui-monospace, monospace';
  ctx.fillText(project.direction.editorialThesis.slice(0, 90), width * 0.08, height * 0.12, width * 0.84);
  ctx.restore();
}

export const editorialCanvasRenderer: RendererAdapter = {
  manifest: {
    id: 'renderer.editorial-canvas-2d', version: '1.0.0', label: 'Editorial Motion Canvas',
    description: 'Typography-led editorial composition, text animation and 2D motion.',
    capabilities: ['canvas-2d', 'typography', 'motion-2d', 'editorial-layout'],
    supportedAspectRatios: ['16:9', '9:16', '3:4', '1:1'], previewFidelity: 'native',
  },
  renderFrame: drawEditorial,
};
export const diagramCanvasRenderer: RendererAdapter = {
  manifest: {
    id: 'renderer.knowledge-diagram-2d', version: '1.0.0', label: 'Knowledge Diagram Canvas',
    description: 'Node-and-relation diagrams, vector geometry and explanatory data composition.',
    capabilities: ['canvas-2d', 'vector-geometry', 'data-diagram', 'motion-2d'],
    supportedAspectRatios: ['16:9', '9:16', '3:4', '1:1'], previewFidelity: 'native',
  },
  renderFrame: drawDiagram,
};
