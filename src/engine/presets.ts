import type {
  MockStyleOption,
  StyleTheme,
  StyleThemeId,
  VibeProject,
} from '../types/vibe';

export const STYLE_THEMES: Record<StyleThemeId, StyleTheme> = {
  'obsidian-gold': {
    id: 'obsidian-gold',
    name: '黑金史诗 · Prometheus Gold',
    tagline: '深邃曜黑底色 + 流光金矢量线稿，致敬《西方文明》纪录片级质感',
    bg: '#06070A',
    surface: '#111318',
    gridColor: 'rgba(212, 175, 55, 0.06)',
    textPrimary: '#FAF8F5',
    textMuted: '#9A9488',
    accent: '#EAB308',
    secondaryAccent: '#FDE68A',
  },
  'cyan-blueprint': {
    id: 'cyan-blueprint',
    name: '深空数理蓝图 · Deep Blueprint',
    tagline: '精密制图午夜深蓝 + 激光青矢量线框，适合数理、天体与芯片架构',
    bg: '#040914',
    surface: '#0B162B',
    gridColor: 'rgba(56, 189, 248, 0.08)',
    textPrimary: '#F0F9FF',
    textMuted: '#7DD3FC',
    accent: '#38BDF8',
    secondaryAccent: '#22D3EE',
  },
  'editorial-paper': {
    id: 'editorial-paper',
    name: '达芬奇手稿 · Codex Parchment',
    tagline: '复古羊皮纸底色 + 炭墨蚀刻线 + 朱红印记，人文哲学与历史手稿感',
    bg: '#EFE8D8',
    surface: '#E4DAC3',
    gridColor: 'rgba(28, 25, 23, 0.07)',
    textPrimary: '#1C1917',
    textMuted: '#57534E',
    accent: '#B91C1C',
    secondaryAccent: '#92400E',
    isLight: true,
  },
  'dark-math': {
    id: 'dark-math',
    name: '极夜几何 · DarkMath',
    tagline: '冷冽极夜灰蓝 + 高对比白线与琥珀重点，冷静克制的学术科普风',
    bg: '#080B12',
    surface: '#111827',
    gridColor: 'rgba(148, 163, 184, 0.07)',
    textPrimary: '#F8FAFC',
    textMuted: '#94A3B8',
    accent: '#60A5FA',
    secondaryAccent: '#F59E0B',
  },
  'kinetic-pulse': {
    id: 'kinetic-pulse',
    name: '高能脉冲 · Kinetic Pulse',
    tagline: '纯黑强对比 + 翡翠光电线轨，适合高速演化与强节奏卡点主题',
    bg: '#050708',
    surface: '#101417',
    gridColor: 'rgba(16, 185, 129, 0.07)',
    textPrimary: '#FFFFFF',
    textMuted: '#9CA3AF',
    accent: '#10B981',
    secondaryAccent: '#F97316',
  },
};

const PARTHENON_DRAW_CODE = `
const prog = v.ease(Math.min(1, v.p * 1.45));
const cols = 6;
const bw = v.u * 0.56;
const bh = v.u * 0.28;
const baseX = v.cx - bw / 2;
const baseY = v.cy + bh * 0.45;
const topY = v.cy - bh * 0.35;

// Base steps
v.drawPath([[baseX - v.u*0.04, baseY], [baseX + bw + v.u*0.04, baseY]], prog, v.accent, 1.8);
v.drawPath([[baseX - v.u*0.02, baseY - v.u*0.025], [baseX + bw + v.u*0.02, baseY - v.u*0.025]], prog, v.accent, 1.3);

// Pediment triangle
const roofTop = topY - v.u * 0.13;
v.drawPath([
  [baseX - v.u*0.03, topY],
  [v.cx, roofTop],
  [baseX + bw + v.u*0.03, topY],
  [baseX - v.u*0.03, topY]
], prog, v.accent, 1.8, true, 0.08);

// Inner tympanum
v.drawPath([
  [baseX + v.u*0.03, topY - v.u*0.015],
  [v.cx, roofTop + v.u*0.03],
  [baseX + bw - v.u*0.03, topY - v.u*0.015]
], prog, v.theme.secondaryAccent, 1.1);

// Doric columns with staggered reveal
for (let i = 0; i < cols; i++) {
  const cp = v.clamp((prog - i * 0.06) / 0.55);
  const cx = baseX + v.u * 0.04 + (i / (cols - 1)) * (bw - v.u * 0.08);
  const colW = v.u * 0.022;
  v.drawPath([[cx - colW/2, baseY - v.u*0.025], [cx - colW*0.38, topY]], cp, v.accent, 1.4);
  v.drawPath([[cx + colW/2, baseY - v.u*0.025], [cx + colW*0.38, topY]], cp, v.accent, 1.4);
}

// Golden ratio proportion arcs
v.drawCircleArc(v.cx, v.cy - v.u*0.05, v.u * 0.38, -Math.PI*0.85, Math.PI*0.35, prog, v.theme.textMuted, 1.0, 0.42);
v.drawTicks(v.cx, v.cy - v.u*0.05, v.u * 0.40, 36, v.u * 0.012, v.t * 0.08, v.theme.textMuted, 0.35);
v.drawText('φ = 1.618033', v.cx, topY - v.u*0.18, v.u * 0.024, v.theme.textMuted, 'center', 600, true);
`;

const RENAISSANCE_DRAW_CODE = `
const prog = v.ease(Math.min(1, v.p * 1.4));
const R = v.u * 0.29;
// Vitruvian circle & inscribed square
v.drawCircleArc(v.cx, v.cy, R, -Math.PI/2, Math.PI*1.5, prog, v.accent, 1.6, 0.9);
v.drawCircleArc(v.cx, v.cy, R * 0.62, 0, Math.PI*2, prog, v.theme.textMuted, 1.0, 0.45);
const sq = R * 0.82;
v.drawPath([
  [v.cx - sq, v.cy - sq*0.85],
  [v.cx + sq, v.cy - sq*0.85],
  [v.cx + sq, v.cy + sq*0.85],
  [v.cx - sq, v.cy + sq*0.85]
], prog, v.theme.secondaryAccent, 1.3, true, 0.04);

// Rotating 3D octahedron inside
const verts = [[0,1.2,0],[0,-1.2,0],[1.1,0,0],[-1.1,0,0],[0,0,1.1],[0,0,-1.1]];
const edges = [[0,2],[0,3],[0,4],[0,5],[1,2],[1,3],[1,4],[1,5],[2,4],[4,3],[3,5],[5,2]];
v.drawWireMesh(verts, edges, 0.35 + v.t * 0.28, v.t * 0.55, v.u * 0.16, prog, v.accent, 1.7, 0.95);
v.drawTicks(v.cx, v.cy, R * 1.06, 48, v.u * 0.011, -v.t * 0.12, v.theme.textMuted, 0.4);
v.drawText('PROPORTIO DIVINA', v.cx, v.cy + R * 1.18, v.u * 0.022, v.theme.textMuted, 'center', 600, true);
`;

const ORBITAL_GRAVITY_CODE = `
const prog = v.ease(Math.min(1, v.p * 1.35));
// 3D gravity funnel wireframe grid
const rings = 5;
const segs = 24;
const verts = [];
const edges = [];
for (let r = 0; r < rings; r++) {
  const rad = 0.35 + r * 0.42;
  const depthY = 0.65 / (rad + 0.35) - 0.55;
  for (let s = 0; s < segs; s++) {
    const a = (s / segs) * Math.PI * 2;
    verts.push([Math.cos(a) * rad, depthY, Math.sin(a) * rad]);
    const idx = r * segs + s;
    const nextS = r * segs + ((s + 1) % segs);
    edges.push([idx, nextS]);
    if (r < rings - 1) edges.push([idx, idx + segs]);
  }
}
v.drawWireMesh(verts, edges, 0.52, v.t * 0.25, v.u * 0.18, prog, v.theme.textMuted, 0.95, 0.48);

// Elliptical planetary orbit & moving planet
const rx = v.u * 0.34;
const ry = v.u * 0.14;
const orbitPts = [];
for (let i = 0; i <= 60; i++) {
  const a = (i / 60) * Math.PI * 2;
  orbitPts.push([v.cx + Math.cos(a) * rx, v.cy - v.u*0.04 + Math.sin(a) * ry]);
}
v.drawPath(orbitPts, prog, v.accent, 1.8);

const orbA = v.t * 1.8;
const px = v.cx + Math.cos(orbA) * rx;
const py = v.cy - v.u*0.04 + Math.sin(orbA) * ry;
ctx.save();
ctx.fillStyle = v.accent;
ctx.beginPath();
ctx.arc(px, py, v.u * 0.016 * (1 + v.beat * 0.35), 0, Math.PI * 2);
ctx.fill();
ctx.beginPath();
ctx.arc(v.cx, v.cy - v.u*0.04, v.u * 0.032, 0, Math.PI * 2);
ctx.fillStyle = v.theme.secondaryAccent;
ctx.fill();
ctx.restore();
v.drawText('F = G · m₁m₂ / r²', v.cx, v.cy + v.u * 0.32, v.u * 0.03, v.accent, 'center', 700, true);
`;

const MAXWELL_WAVE_CODE = `
const prog = v.ease(Math.min(1, v.p * 1.4));
const ptsE = [];
const ptsB = [];
const steps = 64;
for (let i = 0; i <= steps; i++) {
  const frac = i / steps;
  const x = (frac - 0.5) * 3.4;
  const wave = Math.sin(frac * Math.PI * 4 - v.t * 4.2) * 0.65;
  const pE = v.project3D(x, wave, 0, 0.32, -0.35, v.u * 0.18);
  const pB = v.project3D(x, 0, wave, 0.32, -0.35, v.u * 0.18);
  ptsE.push([pE.x, pE.y]);
  ptsB.push([pB.x, pB.y]);
  if (i % 4 === 0 && prog > frac) {
    const ax = v.project3D(x, 0, 0, 0.32, -0.35, v.u * 0.18);
    v.drawPath([[ax.x, ax.y], [pE.x, pE.y]], 1, v.accent, 0.9);
    v.drawPath([[ax.x, ax.y], [pB.x, pB.y]], 1, v.theme.secondaryAccent, 0.9);
  }
}
const axis0 = v.project3D(-1.7, 0, 0, 0.32, -0.35, v.u * 0.18);
const axis1 = v.project3D(1.7, 0, 0, 0.32, -0.35, v.u * 0.18);
v.drawPath([[axis0.x, axis0.y], [axis1.x, axis1.y]], prog, v.theme.textMuted, 1.2);
v.drawPath(ptsE, prog, v.accent, 2.2);
v.drawPath(ptsB, prog, v.theme.secondaryAccent, 1.8);
v.drawText('∇ × E = − ∂B / ∂t', v.cx, v.cy + v.u * 0.30, v.u * 0.032, v.theme.textPrimary, 'center', 700, true);
`;

const DNA_HELIX_CODE = `
const prog = v.ease(Math.min(1, v.p * 1.35));
const pairs = 20;
const strandA = [];
const strandB = [];
for (let i = 0; i < pairs; i++) {
  const frac = i / (pairs - 1);
  if (frac > prog) break;
  const y = (frac - 0.5) * 2.5;
  const angle = frac * Math.PI * 3.5 + v.t * 1.4;
  const r = 0.58;
  const aPt = v.project3D(Math.cos(angle) * r, y, Math.sin(angle) * r, 0.15, 0.2, v.u * 0.20);
  const bPt = v.project3D(Math.cos(angle + Math.PI) * r, y, Math.sin(angle + Math.PI) * r, 0.15, 0.2, v.u * 0.20);
  strandA.push([aPt.x, aPt.y]);
  strandB.push([bPt.x, bPt.y]);
  v.drawPath([[aPt.x, aPt.y], [bPt.x, bPt.y]], 1, v.theme.textMuted, 1.1);
  ctx.save();
  ctx.fillStyle = i % 2 === 0 ? v.accent : v.theme.secondaryAccent;
  ctx.beginPath();
  ctx.arc(aPt.x, aPt.y, v.u * 0.009, 0, Math.PI * 2);
  ctx.arc(bPt.x, bPt.y, v.u * 0.009, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
v.drawPath(strandA, 1, v.accent, 2.1);
v.drawPath(strandB, 1, v.theme.secondaryAccent, 2.1);
v.drawText('A — T   ·   G ≡ C', v.cx, v.cy + v.u * 0.34, v.u * 0.024, v.theme.textMuted, 'center', 600, true);
`;

const ACCELERATE_DYSON_CODE = `
const prog = v.ease(Math.min(1, v.p * 1.45));
// Multi-axis 3D Kardashev Dyson swarm rings
for (let k = 0; k < 4; k++) {
  const verts = [];
  const edges = [];
  const segs = 32;
  const rad = 0.72 + k * 0.28;
  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    verts.push([Math.cos(a) * rad, 0, Math.sin(a) * rad]);
    edges.push([i, (i + 1) % segs]);
  }
  const rx = 0.35 + k * 0.48 + v.t * (0.22 + k * 0.08);
  const ry = k * 0.7 + v.t * (0.35 - k * 0.06);
  v.drawWireMesh(verts, edges, rx, ry, v.u * 0.21, prog, k % 2 === 0 ? v.accent : v.theme.secondaryAccent, 1.5, 0.85);
}
// Central energy singularity pulse
ctx.save();
const coreR = v.u * (0.042 + v.beat * 0.014);
const g = ctx.createRadialGradient(v.cx, v.cy, 2, v.cx, v.cy, coreR * 3.2);
g.addColorStop(0, v.accent);
g.addColorStop(0.4, v.hexAlpha(v.accent, 0.35));
g.addColorStop(1, 'rgba(0,0,0,0)');
ctx.fillStyle = g;
ctx.beginPath();
ctx.arc(v.cx, v.cy, coreR * 3.2, 0, Math.PI * 2);
ctx.fill();
ctx.restore();
v.drawTicks(v.cx, v.cy, v.u * 0.39, 60, v.u * 0.011, v.t * 0.2, v.theme.textMuted, 0.45);
v.drawText('ACCELERATE', v.cx, v.cy + v.u * 0.45, v.u * 0.036, v.accent, 'center', 800, true);
`;

export const DEMO_PROJECT: VibeProject = {
  id: 'demo-prometheus-v2',
  title: '文明的火种：从雅典到硅基跃迁',
  topic: '人类文明与技术指数演化史',
  aspectRatio: '16:9',
  themeId: 'obsidian-gold',
  audioStyleId: 'monument-valley',
  bpm: 112,
  factsSummary: [
    '公元前 432 年雅典帕特农神庙落成，确立西方古典几何与比例秩序（黄金比 φ ≈ 1.618）。',
    '1687 年牛顿出版《自然哲学的数学原理》，用万有引力统一天体与地面力学。',
    '1865 年麦克斯韦方程组揭示电磁统一与光速常数，开启电气化与通信时代。',
    '1953 年沃森与克里克解析 DNA 双螺旋，人类首次读懂生命编码语言；1964 年卡尔达肖夫提出文明能量标度。',
  ],
  updatedAt: Date.now(),
  scenes: [
    {
      id: 'scene-1',
      role: 'hook',
      durationSec: 5,
      eraLabel: '432 BC · PARTHENON · ATHENS',
      headline: '两千五百年前的石柱',
      subline: '藏着人类第一次用几何驯服混沌',
      highlightKeyword: '几何',
      footnote: '古希腊古典建筑比例与欧几里得公理体系',
      hudMetricLabel: 'K-INDEX',
      hudMetricStart: 0.08,
      hudMetricEnd: 0.14,
      hudMetricDecimals: 2,
      camera: { startZoom: 0.94, endZoom: 1.06, panX: 0.01, panY: -0.01 },
      visualType: 'procedural',
      drawCode: PARTHENON_DRAW_CODE,
      beatIntensity: 0.85,
      visualProps: {},
    },
    {
      id: 'scene-2',
      role: 'analogy',
      durationSec: 5,
      eraLabel: '1490 AD · FLORENCE · RENAISSANCE',
      headline: '当尺度与视角被重新校准',
      subline: '理性穿过中世纪长夜，重构人与宇宙的度量',
      highlightKeyword: '重构',
      footnote: '列奥纳多·达·芬奇《维特鲁威人》几何手稿 (1490)',
      hudMetricLabel: 'K-INDEX',
      hudMetricStart: 0.14,
      hudMetricEnd: 0.24,
      hudMetricDecimals: 2,
      camera: { startZoom: 0.96, endZoom: 1.08, panX: -0.01, panY: 0.01 },
      visualType: 'procedural',
      drawCode: RENAISSANCE_DRAW_CODE,
      beatIntensity: 0.8,
      visualProps: {},
    },
    {
      id: 'scene-3',
      role: 'analogy',
      durationSec: 5,
      eraLabel: '1687 AD · CAMBRIDGE · PRINCIPIA',
      headline: '苹果与行星遵从同一条公式',
      subline: '自然第一次被写进可计算的微分方程',
      highlightKeyword: '同一条公式',
      footnote: '艾萨克·牛顿《自然哲学的数学原理》(1687)',
      hudMetricLabel: 'K-INDEX',
      hudMetricStart: 0.24,
      hudMetricEnd: 0.41,
      hudMetricDecimals: 2,
      camera: { startZoom: 0.95, endZoom: 1.07, panX: 0.02, panY: 0 },
      visualType: 'procedural',
      drawCode: ORBITAL_GRAVITY_CODE,
      beatIntensity: 0.88,
      visualProps: {},
    },
    {
      id: 'scene-4',
      role: 'core',
      durationSec: 5,
      eraLabel: '1865 AD · ELECTROMAGNETISM',
      headline: '看不见的电磁波织成世界',
      subline: '电、磁、光在四条偏微分方程里瞬间合流',
      highlightKeyword: '电磁波',
      footnote: '詹姆斯·克拉克·麦克斯韦《电磁场的动力学理论》(1865)',
      hudMetricLabel: 'K-INDEX',
      hudMetricStart: 0.41,
      hudMetricEnd: 0.62,
      hudMetricDecimals: 2,
      camera: { startZoom: 0.94, endZoom: 1.08, panX: -0.015, panY: 0 },
      visualType: 'procedural',
      drawCode: MAXWELL_WAVE_CODE,
      beatIntensity: 0.9,
      visualProps: {},
    },
    {
      id: 'scene-5',
      role: 'core',
      durationSec: 5,
      eraLabel: '1953 AD · MOLECULAR CODE',
      headline: '连生命本身也是双螺旋代码',
      subline: '四进制碱基配对，写就三十八亿年演化史',
      highlightKeyword: '双螺旋代码',
      footnote: '沃森 & 克里克 · 卡文迪许实验室 (1953)',
      hudMetricLabel: 'K-INDEX',
      hudMetricStart: 0.62,
      hudMetricEnd: 0.73,
      hudMetricDecimals: 2,
      camera: { startZoom: 0.96, endZoom: 1.06, panX: 0, panY: -0.015 },
      visualType: 'procedural',
      drawCode: DNA_HELIX_CODE,
      beatIntensity: 0.85,
      visualProps: {},
    },
    {
      id: 'scene-6',
      role: 'outro',
      durationSec: 5,
      eraLabel: '2026+ · KARDASHEV TRANSITION',
      headline: '算力与恒星能量的下一级阶梯',
      subline: '从火种到智能跃迁，文明从未停止加速',
      highlightKeyword: '加速',
      footnote: '尼古拉·卡尔达肖夫文明能量标度 (1964)',
      hudMetricLabel: 'K-INDEX',
      hudMetricStart: 0.73,
      hudMetricEnd: 1.0,
      hudMetricDecimals: 2,
      camera: { startZoom: 0.92, endZoom: 1.10, panX: 0, panY: 0 },
      visualType: 'procedural',
      drawCode: ACCELERATE_DYSON_CODE,
      beatIntensity: 0.95,
      visualProps: {},
    },
  ],
};

export const DEMO_MOCK_STYLES: MockStyleOption[] = [
  {
    id: 'mock-1',
    name: '方案 A · 黑金史诗线稿',
    themeId: 'obsidian-gold',
    recommendedAudioStyleId: 'prometheus-epic',
    visualDirection: '曜黑景深空间 + 黄金建筑线框渐进描边，致敬《西方文明》纪录片美学',
    hookConcept: '帕特农神庙 3D 线框一笔笔生长 + 底部 K-INDEX 能量标尺',
    recommendedBpm: 112,
    palettePreview: ['#06070A', '#EAB308', '#FDE68A'],
    sampleScene: DEMO_PROJECT.scenes[0],
  },
  {
    id: 'mock-2',
    name: '方案 B · 深空数理蓝图',
    themeId: 'cyan-blueprint',
    recommendedAudioStyleId: 'minimal-glass',
    visualDirection: '精密制图深蓝网格 + 激光青 3D 引力势阱与轨道线框投影',
    hookConcept: '从天体椭圆轨道与立体引力漏斗网格切入，理性科技感极强',
    recommendedBpm: 116,
    palettePreview: ['#040914', '#38BDF8', '#22D3EE'],
    sampleScene: DEMO_PROJECT.scenes[2],
  },
  {
    id: 'mock-3',
    name: '方案 C · 达芬奇手稿蚀刻',
    themeId: 'editorial-paper',
    recommendedAudioStyleId: 'monument-valley',
    visualDirection: '羊皮纸质感 + 炭墨双螺旋/比例几何线 + 朱红印记高亮',
    hookConcept: '像翻开一本会自己推演生长的科学手稿，截图收藏率极高',
    recommendedBpm: 104,
    palettePreview: ['#EFE8D8', '#B91C1C', '#1C1917'],
    sampleScene: DEMO_PROJECT.scenes[1],
  },
  {
    id: 'mock-4',
    name: '方案 D · 极夜几何学派',
    themeId: 'dark-math',
    recommendedAudioStyleId: 'minimal-glass',
    visualDirection: '冷冽极夜灰蓝 + 高对比正交电磁波线框 + 琥珀核心标识',
    hookConcept: '克制冷静的学术科普气场，适合硬核物理、信息论与经济学',
    recommendedBpm: 110,
    palettePreview: ['#080B12', '#60A5FA', '#F59E0B'],
    sampleScene: DEMO_PROJECT.scenes[3],
  },
  {
    id: 'mock-5',
    name: '方案 E · 高能光电脉冲',
    themeId: 'kinetic-pulse',
    recommendedAudioStyleId: 'kinetic-synth',
    visualDirection: '纯黑强对比 + 翡翠光电戴森球轨线 + 强节奏加速卡点',
    hookConcept: '多轴旋转能量环随鼓点呼吸脉冲，适合快节奏跃迁叙事',
    recommendedBpm: 126,
    palettePreview: ['#050708', '#10B981', '#F97316'],
    sampleScene: DEMO_PROJECT.scenes[5],
  },
];

/**
 * Instantly materializes all 5 fixed visual styles using either the active project's
 * current scene (for zero-latency theme previewing) or topic-adapted sample scenes.
 */
export function buildFixedStyleOptions(
  project?: VibeProject,
  topicOverride?: string
): MockStyleOption[] {
  const activeScene = project?.scenes?.[0];
  const cleanTopic = (topicOverride || project?.topic || '').trim();
  const isCustomTopic = cleanTopic.length > 0 && cleanTopic !== DEMO_PROJECT.topic;

  return DEMO_MOCK_STYLES.map((preset) => {
    const theme = STYLE_THEMES[preset.themeId];
    const baseScene =
      activeScene && activeScene.drawCode?.trim()
        ? {
            ...preset.sampleScene,
            eraLabel: activeScene.eraLabel || preset.sampleScene.eraLabel,
            headline: activeScene.headline || preset.sampleScene.headline,
            subline: activeScene.subline || preset.sampleScene.subline,
            highlightKeyword: activeScene.highlightKeyword,
            footnote: activeScene.footnote || preset.sampleScene.footnote,
          }
        : isCustomTopic
          ? {
              ...preset.sampleScene,
              headline: cleanTopic.slice(0, 14),
              subline: '切换固定视觉风格与配乐，随时零等待预览与一键成片',
              highlightKeyword: cleanTopic.slice(0, 4),
            }
          : preset.sampleScene;

    return {
      ...preset,
      palettePreview: [theme.bg, theme.accent, theme.secondaryAccent],
      sampleScene: baseScene,
    };
  });
}

export const STARTER_TOPICS = [
  { label: '西方文明演进', prompt: '做一条致敬 Claude《西方文明》黑金线稿风格的文明演进短片：从古希腊到硅基跃迁' },
  { label: '熵增定律', prompt: '讲透“熵增定律”，用有序晶格崩散、玻尔兹曼 3D 微观态与负熵生命做无旁白卡点科普' },
  { label: '信息论与古诗', prompt: '用“床前明月__”引出香农信息论与冗余编码，配合波浪编码图与比特熵公式' },
  { label: '麦克斯韦方程组', prompt: '讲清楚为什么麦克斯韦四条方程统一了电、磁与光，要用 3D 电磁波动态正交线框展示' },
];

/**
 * Projects an imported CreativeSpec V2 into a preview card so its declared
 * capability needs are actually visible in the UI. Without this, a project that
 * requires camera-3d / volumetric-light would land straight in the studio step
 * and the user would never learn those capabilities are missing.
 *
 * The card is presentation-only: it never claims a renderer exists.
 */
export function buildCreativeSpecIntentOption(project: VibeProject): MockStyleOption | undefined {
  const spec = project.creativeSpec;
  if (!spec) return undefined;

  const selections = spec.visual.grammarSelections ?? [];
  if (selections.length === 0 && !spec.production.preferredAspectRatio) return undefined;

  const requiredCapabilities = [
    ...new Set([
      ...selections.flatMap((selection) => selection.requiredCapabilities ?? []),
      ...(spec.production.preferredAspectRatio ? [] : []),
    ]),
  ];

  const primary = selections[0];
  const grammarIds = selections.map((selection) => selection.id);

  return {
    id: 'creative-spec-intent',
    name: '导入的视觉意图（CreativeSpec V2）',
    themeId: project.themeId,
    recommendedAudioStyleId: project.audioStyleId,
    visualDirection: grammarIds.length
      ? '视觉语言：' + grammarIds.join('、')
      : '未声明视觉语言，仅声明输出画幅。',
    hookConcept: spec.brief.topic,
    recommendedBpm: project.bpm,
    sampleScene: project.scenes[0],
    palettePreview: [
      STYLE_THEMES[project.themeId].bg,
      STYLE_THEMES[project.themeId].accent,
      STYLE_THEMES[project.themeId].secondaryAccent,
    ],
    skillIds: spec.direction.skillIds,
    visualGrammar: primary
      ? { ...primary, requiredCapabilities }
      : requiredCapabilities.length
        ? { id: 'creative-spec/intent', requiredCapabilities }
        : undefined,
    editorialThesis: spec.direction.editorialThesis,
    audienceOutcome: spec.direction.audienceOutcome,
    narrativeApproach: spec.direction.narrativeApproach,
  };
}
