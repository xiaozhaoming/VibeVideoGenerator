import type {
  MockStyleOption,
  StyleTheme,
  StyleThemeId,
  VibeProject,
} from '../types/vibe';

export const STYLE_THEMES: Record<StyleThemeId, StyleTheme> = {
  'obsidian-gold': {
    id: 'obsidian-gold',
    name: '星夜鎏金 · Obsidian Gold',
    tagline: '深邃曜黑星海 + 暖金光轨，适合宏大哲思、光锥宇宙与文明演化',
    bg: '#05070E',
    surface: '#111420',
    gridColor: 'rgba(245, 196, 81, 0.05)',
    textPrimary: '#FAF8F5',
    textMuted: '#9A9488',
    accent: '#F5C451',
    secondaryAccent: '#7DD3FC',
  },
  'cyan-blueprint': {
    id: 'cyan-blueprint',
    name: '冰霜光学 · Frost Optics',
    tagline: '极夜冷调深蓝 + 晶莹冰青辉光，适合微观物理、雪花结晶与光学模拟',
    bg: '#060B14',
    surface: '#0C1628',
    gridColor: 'rgba(125, 211, 252, 0.06)',
    textPrimary: '#F0F9FF',
    textMuted: '#94A3B8',
    accent: '#93C5FD',
    secondaryAccent: '#F97316',
  },
  'editorial-paper': {
    id: 'editorial-paper',
    name: '暖纸墨韵 · Archival Paper',
    tagline: '美术馆暖白宣纸 + 炭墨手绘与朱砂印记，适合心理学与人文叙事',
    bg: '#F4EFE4',
    surface: '#EAE2D2',
    gridColor: 'rgba(28, 25, 23, 0.05)',
    textPrimary: '#1C1917',
    textMuted: '#57534E',
    accent: '#C2410C',
    secondaryAccent: '#1E3A5F',
    isLight: true,
  },
  'dark-math': {
    id: 'dark-math',
    name: '极夜星图 · Deep Cosmos',
    tagline: '深邃蓝黑 + 冷静星光蓝与琥珀焦点，适合系统涌现与认知网络',
    bg: '#060913',
    surface: '#111827',
    gridColor: 'rgba(148, 163, 184, 0.06)',
    textPrimary: '#F8FAFC',
    textMuted: '#94A3B8',
    accent: '#60A5FA',
    secondaryAccent: '#F59E0B',
  },
  'kinetic-pulse': {
    id: 'kinetic-pulse',
    name: '深海萤光 · Abyssal Glow',
    tagline: '深海幽暗底色 + 化能萤光青与热泉琥珀，适合深海生态与生命机制',
    bg: '#030B12',
    surface: '#0B1722',
    gridColor: 'rgba(45, 212, 191, 0.06)',
    textPrimary: '#F8FAFC',
    textMuted: '#94A3B8',
    accent: '#2DD4BF',
    secondaryAccent: '#F59E0B',
  },
};

/**
 * Showcase 1 — 《0.002克雪花如何压垮高压线》
 * 14 crisp conversational beats (~40s) driven by the Composable Scene Graph:
 * Every single beat triggers a concrete physical event + spoken-language relay line.
 */
const SNOWFLAKE_SHOWCASE: VibeProject = {
  id: 'showcase-snowflake-fracture-v4',
  title: '0.002克雪花如何压垮高压线',
  topic: '为什么一片仅重 0.002 克的雪花，能在几小时内压垮数吨重的钢铁高压电塔？',
  aspectRatio: '16:9',
  themeId: 'cyan-blueprint',
  visualWorld: 'physical-matter',
  visualMotif: 'snowflake-fracture',
  audioStyleId: 'minimal-glass',
  bpm: 108,
  factsSummary: [
    '单片普通六角雪晶质量仅约 0.001–0.003 克，落在皮肤上几乎无感。',
    '在 0°C 上下的冻雨与湿雪天气，雪花表面微融并黏附在输电线上迅速结成冰筒。',
    '1 公里覆冰导线可挂起数十吨冰重，叠加横风舞动共振即可拉断导线并引发铁塔倒塌。',
  ],
  updatedAt: Date.now(),
  scenes: [
    {
      id: 'snw-01',
      role: 'hook',
      durationSec: 2.6,
      headline: '一片雪花，只有 0.002 克',
      highlightKeyword: '0.002 克',
      visualType: 'procedural',
      visualStage: 0.04,
      cameraScale: 'micro',
      tension: 0.22,
      visualEvent: 'appear',
      visualLayers: [
        { primitive: 'snowflake-crystal', role: 'hero', intensity: 0.95, colorRole: 'accent' },
        { primitive: 'gravity-particles', role: 'backdrop', count: 28, direction: 'down', intensity: 0.45 },
      ],
      beatIntensity: 0.6,
      audioMode: 'hush',
      visualProps: {},
    },
    {
      id: 'snw-02',
      role: 'hook',
      durationSec: 2.5,
      headline: '落到掌心，你根本感觉不到它的重量',
      highlightKeyword: '感觉不到',
      visualType: 'procedural',
      visualStage: 0.1,
      cameraScale: 'micro',
      tension: 0.25,
      visualEvent: 'zoom-in',
      metricCallout: { value: '0.002', unit: '克', note: '比一根睫毛还要轻' },
      visualLayers: [
        { primitive: 'snowflake-crystal', role: 'backdrop', intensity: 0.35, colorRole: 'accent' },
      ],
      beatIntensity: 0.58,
      audioMode: 'hush',
      visualProps: {},
    },
    {
      id: 'snw-03',
      role: 'analogy',
      durationSec: 2.4,
      headline: '可雪花，从来不会只落下一片',
      highlightKeyword: '不会只落下一片',
      visualType: 'procedural',
      visualStage: 0.18,
      cameraScale: 'meso',
      tension: 0.38,
      visualEvent: 'accumulate',
      visualLayers: [
        { primitive: 'gravity-particles', role: 'hero', count: 95, direction: 'down', intensity: 0.92, colorRole: 'accent' },
        { primitive: 'snowflake-crystal', role: 'backdrop', intensity: 0.25 },
      ],
      beatIntensity: 0.72,
      audioMode: 'normal',
      visualProps: {},
    },
    {
      id: 'snw-04',
      role: 'analogy',
      durationSec: 2.6,
      headline: '当气温卡在零度上下，湿雪像胶水一样抱团',
      highlightKeyword: '像胶水一样',
      visualType: 'procedural',
      visualStage: 0.26,
      cameraScale: 'meso',
      tension: 0.46,
      visualEvent: 'connect',
      visualLayers: [
        { primitive: 'gravity-particles', role: 'hero', count: 85, direction: 'converge', intensity: 0.9, colorRole: 'accent' },
        { primitive: 'ripple-wave', role: 'accent', intensity: 0.55, colorRole: 'accent' },
      ],
      beatIntensity: 0.76,
      audioMode: 'normal',
      visualProps: {},
    },
    {
      id: 'snw-05',
      role: 'core',
      durationSec: 2.8,
      headline: '一百万片湿雪，同时咬住了一根高压线',
      highlightKeyword: '一百万片',
      visualType: 'procedural',
      visualStage: 0.36,
      cameraScale: 'meso',
      tension: 0.54,
      visualEvent: 'accumulate',
      metricCallout: { value: '×100万', note: '每一秒都在往电线上死死叠加' },
      visualLayers: [
        { primitive: 'gravity-particles', role: 'backdrop', count: 90, direction: 'down', intensity: 0.65 },
      ],
      beatIntensity: 0.82,
      audioMode: 'normal',
      visualProps: {},
    },
    {
      id: 'snw-06',
      role: 'core',
      durationSec: 2.8,
      headline: '细细的导线，被裹成手臂粗的冰柱',
      highlightKeyword: '手臂粗的冰柱',
      visualType: 'procedural',
      visualStage: 0.46,
      cameraScale: 'macro',
      tension: 0.62,
      visualEvent: 'zoom-out',
      visualLayers: [
        { primitive: 'catenary-tension', role: 'hero', tension: 0.52, colorRole: 'accent' },
        { primitive: 'gravity-particles', role: 'backdrop', count: 80, direction: 'down', intensity: 0.55 },
      ],
      beatIntensity: 0.82,
      audioMode: 'normal',
      visualProps: {},
    },
    {
      id: 'snw-07',
      role: 'core',
      durationSec: 2.8,
      headline: '短短几小时，一公里电线背起了 30 吨冰',
      highlightKeyword: '30 吨冰',
      visualType: 'procedural',
      visualStage: 0.56,
      cameraScale: 'macro',
      tension: 0.72,
      visualEvent: 'reveal',
      metricCallout: { value: '30', unit: '吨', note: '≈ 挂着 5 头成年大象' },
      visualLayers: [
        { primitive: 'gravity-particles', role: 'backdrop', count: 70, direction: 'down', intensity: 0.45 },
      ],
      beatIntensity: 0.88,
      audioMode: 'accelerando',
      visualProps: {},
    },
    {
      id: 'snw-08',
      role: 'core',
      durationSec: 2.8,
      headline: '0.002 克的轻盈，悄悄换成了钢铁的噩梦',
      highlightKeyword: '钢铁的噩梦',
      visualType: 'procedural',
      visualStage: 0.64,
      cameraScale: 'macro',
      tension: 0.78,
      visualEvent: 'accumulate',
      visualLayers: [
        {
          primitive: 'scale-comparison',
          role: 'hero',
          tension: 0.86,
          colorRole: 'danger',
          label: '1 片雪 · 0.002g',
          secondaryLabel: '1 公里覆冰 · 30 吨',
        },
      ],
      beatIntensity: 0.88,
      audioMode: 'accelerando',
      visualProps: {},
    },
    {
      id: 'snw-09',
      role: 'core',
      durationSec: 2.5,
      headline: '这时，只需要再吹来一阵横风',
      highlightKeyword: '一阵横风',
      visualType: 'procedural',
      visualStage: 0.72,
      cameraScale: 'macro',
      tension: 0.88,
      visualEvent: 'accelerate',
      visualLayers: [
        { primitive: 'catenary-tension', role: 'hero', tension: 0.84, colorRole: 'danger' },
        { primitive: 'gravity-particles', role: 'accent', count: 100, direction: 'left-to-right', intensity: 0.88 },
      ],
      beatIntensity: 0.94,
      audioMode: 'accelerando',
      visualProps: {},
    },
    {
      id: 'snw-10',
      role: 'core',
      durationSec: 2.4,
      headline: '整条导线像琴弦一样剧烈抖动起来',
      highlightKeyword: '剧烈抖动',
      visualType: 'procedural',
      visualStage: 0.8,
      cameraScale: 'macro',
      tension: 0.96,
      visualEvent: 'accelerate',
      visualLayers: [
        { primitive: 'catenary-tension', role: 'hero', tension: 0.97, colorRole: 'danger' },
        { primitive: 'ripple-wave', role: 'accent', intensity: 0.85, colorRole: 'danger' },
      ],
      beatIntensity: 0.98,
      audioMode: 'accelerando',
      visualProps: {},
    },
    {
      id: 'snw-11',
      role: 'core',
      durationSec: 2.8,
      headline: '咔嚓——最脆弱的那个焊点，先撑不住了',
      highlightKeyword: '先撑不住了',
      visualType: 'procedural',
      visualStage: 0.86,
      cameraScale: 'macro',
      tension: 1.0,
      visualEvent: 'snap',
      visualLayers: [
        { primitive: 'catenary-tension', role: 'hero', tension: 1.0, colorRole: 'danger' },
        { primitive: 'fracture-burst', role: 'accent', intensity: 1.0, colorRole: 'danger' },
      ],
      beatIntensity: 1.0,
      audioMode: 'hush',
      visualProps: {},
    },
    {
      id: 'snw-12',
      role: 'core',
      durationSec: 2.8,
      headline: '一根拉断，整排钢塔像多米诺一样接连倒下',
      highlightKeyword: '像多米诺一样',
      visualType: 'procedural',
      visualStage: 0.91,
      cameraScale: 'reveal',
      tension: 0.72,
      visualEvent: 'snap',
      visualLayers: [
        { primitive: 'network-pulse', role: 'hero', count: 22, colorRole: 'danger', intensity: 0.85 },
        { primitive: 'fracture-burst', role: 'accent', intensity: 0.65, colorRole: 'danger' },
      ],
      beatIntensity: 0.84,
      audioMode: 'normal',
      visualProps: {},
    },
    {
      id: 'snw-13',
      role: 'outro',
      durationSec: 3.4,
      headline: '压垮巨物的，从来不是最后那一片雪',
      highlightKeyword: '从来不是',
      visualType: 'procedural',
      visualStage: 0.95,
      cameraScale: 'reveal',
      tension: 0.32,
      visualEvent: 'reveal',
      visualLayers: [
        { primitive: 'snowflake-crystal', role: 'hero', intensity: 0.88, colorRole: 'accent' },
        { primitive: 'gravity-particles', role: 'backdrop', count: 40, direction: 'down', intensity: 0.45 },
      ],
      beatIntensity: 0.62,
      audioMode: 'sunrise-major',
      visualProps: {},
    },
    {
      id: 'snw-14',
      role: 'outro',
      durationSec: 3.8,
      headline: '而是你以为无关紧要的，每一次悄悄叠加',
      subline: '很多崩溃，早在你觉得“没关系”时就开始了',
      highlightKeyword: '悄悄叠加',
      visualType: 'procedural',
      visualStage: 0.98,
      cameraScale: 'reveal',
      tension: 0.24,
      visualEvent: 'reveal',
      visualLayers: [
        { primitive: 'ripple-wave', role: 'hero', intensity: 0.65, colorRole: 'accent' },
        { primitive: 'gravity-particles', role: 'backdrop', count: 32, direction: 'down', intensity: 0.4 },
      ],
      beatIntensity: 0.55,
      audioMode: 'sunrise-major',
      visualProps: {},
    },
  ],
};

/**
 * Showcase 2 — 《人生曲线 × 相对论光锥》
 * 12 snappy conversational beats (~36s) combining real Three.js 3D Cosmos + Composable Primitives.
 */
const LIGHTCONE_SHOWCASE: VibeProject = {
  id: 'demo-life-lightcone-v4',
  title: '人生曲线 × 相对论光锥',
  topic: '把眼前的低谷放进时间与星海的尺度里，看看你的轨迹正通向哪里',
  aspectRatio: '16:9',
  themeId: 'obsidian-gold',
  visualWorld: 'cosmic-3d',
  visualMotif: 'life-lightcone',
  audioStyleId: 'monument-valley',
  bpm: 96,
  factsSummary: [
    '闵可夫斯基在 1908 年提出未来光锥：此刻的每个微小选择，都决定着未来所有可达的因果边界。',
    '太阳系正以每秒 220 公里的速度绕银河中心螺旋飞行，我们的一生从未在原地打转。',
  ],
  updatedAt: Date.now(),
  scenes: [
    {
      id: 'lc-01',
      role: 'hook',
      durationSec: 2.8,
      headline: '你是不是也觉得，现在正卡在最低谷？',
      highlightKeyword: '最低谷',
      visualType: 'procedural',
      renderMode: 'three-3d',
      transitionStyle: 'fade',
      remotionCode: `export default function Scene({ theme, durationInFrames }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const rise = spring({ frame, fps, config: { damping: 16, stiffness: 85 } });
  const rotY = interpolate(frame, [0, durationInFrames], [-0.45, 0.85]);
  const valleyDrop = interpolate(frame, [0, durationInFrames], [-0.45, 0.25], { easing: Easing.inOut(Easing.sin) });
  const nodes = useMemo(() => Array.from({ length: 14 }, (_, i) => {
    const t = i / 13;
    const x = (t - 0.5) * 4.4;
    const y = Math.pow((t - 0.42) * 2.1, 2) * 1.1 - 0.65;
    const z = Math.sin(t * Math.PI * 2) * 0.55;
    return { x, y, z, idx: i };
  }), []);

  return (
    <group position={[0, 0.2, 0]} rotation={[0.12, rotY, 0]} scale={0.55 + rise * 0.45}>
      {/* Brass Horizon Astrolabe Rings */}
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, -0.85, 0]} castShadow>
        <torusGeometry args={[2.35, 0.045, 18, 84]} />
        <meshStandardMaterial color={theme.accent} roughness={0.28} metalness={0.88} />
      </mesh>
      <mesh rotation={[Math.PI / 2.6, rotY * 0.4, 0]} castShadow>
        <torusGeometry args={[1.9, 0.028, 16, 72]} />
        <meshStandardMaterial color={theme.secondaryAccent} roughness={0.3} metalness={0.85} />
      </mesh>
      {/* Lowest Valley Core Beacon */}
      <mesh position={[-0.35, -0.62 + valleyDrop * 0.15, 0.2]} castShadow>
        <octahedronGeometry args={[0.34, 0]} />
        <meshStandardMaterial color={theme.accent} emissive={theme.accent} emissiveIntensity={0.65} roughness={0.2} metalness={0.8} />
      </mesh>
      {/* Ascending 3D Trajectory Pillars & Nodes */}
      {nodes.map((n) => (
        <group key={n.idx} position={[n.x, n.y, n.z]}>
          <mesh castShadow>
            <sphereGeometry args={[n.idx === 5 ? 0.14 : 0.085, 16, 16]} />
            <meshStandardMaterial
              color={n.idx < 6 ? theme.secondaryAccent : theme.accent}
              emissive={n.idx < 6 ? theme.secondaryAccent : theme.accent}
              emissiveIntensity={0.45}
              roughness={0.22}
              metalness={0.82}
            />
          </mesh>
          <mesh position={[0, -0.42, 0]}>
            <cylinderGeometry args={[0.014, 0.014, 0.84, 8]} />
            <meshStandardMaterial color="#334155" roughness={0.5} metalness={0.7} />
          </mesh>
        </group>
      ))}
      {/* Grounded Pedestal Disc */}
      <mesh position={[0, -1.55, 0]} receiveShadow>
        <cylinderGeometry args={[1.6, 1.85, 0.14, 36]} />
        <meshStandardMaterial color="#111827" roughness={0.55} metalness={0.65} />
      </mesh>
    </group>
  );
}`,
      visualStage: 0.08,
      cameraScale: 'micro',
      tension: 0.42,
      visualEvent: 'zoom-in',
      visualLayers: [
        { primitive: 'spline-trajectory', role: 'hero', colorRole: 'accent', intensity: 0.95 },
        { primitive: 'gravity-particles', role: 'backdrop', count: 40, direction: 'up', intensity: 0.4 },
      ],
      beatIntensity: 0.65,
      audioMode: 'hush',
      visualProps: {},
    },
    {
      id: 'lc-02',
      role: 'hook',
      durationSec: 2.6,
      headline: '感觉每一步都在往下掉，怎么都爬不出来',
      highlightKeyword: '往下掉',
      visualType: 'procedural',
      renderMode: 'remotion-2d',
      transitionStyle: 'slide',
      remotionCode: `export default function Scene({ theme, durationInFrames }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const markerSpring = spring({ frame: Math.max(0, frame - 12), fps, config: { damping: 14, stiffness: 100 } });
  const pulse = 1 + Math.sin((frame / fps) * 6) * 0.14;
  const dropProgress = interpolate(frame, [6, Math.max(20, durationInFrames - 10)], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.out(Easing.cubic),
  });
  const dotX = interpolate(dropProgress, [0, 0.55, 1], [120, 395, 675]);
  const dotY = interpolate(dropProgress, [0, 0.55, 1], [115, 345, 165]);

  return (
    <svg viewBox="0 0 800 440" style={{ width: '100%', height: '100%', overflow: 'visible' }}>
      <defs>
        <linearGradient id="lc2CurveGrad" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor={theme.secondaryAccent} />
          <stop offset="55%" stopColor="#F97316" />
          <stop offset="100%" stopColor={theme.accent} />
        </linearGradient>
      </defs>
      {/* Subtle Horizontal Scale Lines */}
      {[100, 190, 280, 370].map((y, idx) => (
        <line key={idx} x1="64" y1={y} x2="736" y2={y} stroke={theme.textMuted} strokeOpacity="0.16" strokeDasharray="5 8" />
      ))}
      {/* Live Path-Draw Trajectory */}
      <AnimatedPath
        d="M 90 105 C 210 115, 295 355, 405 350 C 515 345, 575 210, 710 135"
        stroke="url(#lc2CurveGrad)"
        strokeWidth={6}
        length={980}
        startFrame={2}
        endFrame={Math.max(22, durationInFrames - 14)}
      />
      {/* Local Valley Magnifier Ring */}
      <g transform="translate(405, 350)" opacity={markerSpring}>
        <circle r={42 * pulse} fill="none" stroke="#F97316" strokeWidth="2" strokeOpacity="0.45" />
        <circle r="11" fill="#F97316" />
        <line x1="0" y1="-16" x2="0" y2="-66" stroke="#F97316" strokeWidth="2" strokeDasharray="4 4" />
        <text x="0" y="-76" textAnchor="middle" fill={theme.textPrimary} fontSize="18" fontWeight="700">局部低谷 · 视角被锁死</text>
      </g>
      {/* Moving Glowing Point Along Curve */}
      <circle cx={dotX} cy={dotY} r="10" fill={theme.accent} />
      <circle cx={dotX} cy={dotY} r="22" fill={theme.accent} fillOpacity="0.22" />
    </svg>
  );
}`,
      visualStage: 0.16,
      cameraScale: 'micro',
      tension: 0.56,
      visualEvent: 'appear',
      visualLayers: [
        { primitive: 'spline-trajectory', role: 'hero', colorRole: 'secondary', intensity: 0.9 },
        { primitive: 'ripple-wave', role: 'accent', colorRole: 'secondary', intensity: 0.5 },
      ],
      beatIntensity: 0.7,
      audioMode: 'normal',
      visualProps: {},
    },
    {
      id: 'lc-03',
      role: 'analogy',
      durationSec: 2.8,
      headline: '其实，只是因为你离得太近了',
      highlightKeyword: '离得太近',
      visualType: 'procedural',
      transitionStyle: 'wipe',
      visualStage: 0.28,
      cameraScale: 'meso',
      tension: 0.58,
      visualEvent: 'zoom-out',
      visualLayers: [
        { primitive: 'lightcone-cosmos', role: 'backdrop', intensity: 0.95 },
      ],
      beatIntensity: 0.76,
      audioMode: 'normal',
      visualProps: {},
    },
    {
      id: 'lc-04',
      role: 'analogy',
      durationSec: 2.8,
      headline: '退后三年再看，那次崩溃只是个小小的拐点',
      highlightKeyword: '小小的拐点',
      visualType: 'procedural',
      transitionStyle: 'fade',
      visualStage: 0.38,
      cameraScale: 'meso',
      tension: 0.64,
      visualEvent: 'zoom-out',
      visualLayers: [
        { primitive: 'lightcone-cosmos', role: 'backdrop', intensity: 0.95 },
        { primitive: 'ripple-wave', role: 'accent', colorRole: 'accent', intensity: 0.45 },
      ],
      beatIntensity: 0.8,
      audioMode: 'normal',
      visualProps: {},
    },
    {
      id: 'lc-05',
      role: 'core',
      durationSec: 3.0,
      headline: '再把镜头拉远——物理学里有个词叫「未来光锥」',
      highlightKeyword: '未来光锥',
      visualType: 'procedural',
      renderMode: 'three-3d',
      transitionStyle: 'fade',
      remotionCode: `export default function Scene({ theme, durationInFrames }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const open = spring({ frame, fps, config: { damping: 16, stiffness: 78 } });
  const spin = interpolate(frame, [0, durationInFrames], [0, Math.PI * 1.1]);
  const rings = [0.55, 1.05, 1.55];

  return (
    <group position={[0, 0.2, 0]} rotation={[0.14, spin * 0.5, 0]} scale={0.45 + open * 0.55}>
      {/* Upper Future Lightcone */}
      <mesh position={[0, 1.05, 0]} rotation={[Math.PI, 0, 0]}>
        <coneGeometry args={[1.75, 2.05, 36, 1, true]} />
        <meshStandardMaterial color={theme.accent} transparent opacity={0.28} roughness={0.18} metalness={0.75} side={THREE.DoubleSide} />
      </mesh>
      {/* Lower Past Lightcone */}
      <mesh position={[0, -1.05, 0]}>
        <coneGeometry args={[1.45, 1.85, 36, 1, true]} />
        <meshStandardMaterial color={theme.secondaryAccent} transparent opacity={0.22} roughness={0.25} metalness={0.7} side={THREE.DoubleSide} />
      </mesh>
      {/* Present Moment Singularity Core */}
      <mesh castShadow>
        <sphereGeometry args={[0.24, 24, 24]} />
        <meshStandardMaterial color="#FFFFFF" emissive={theme.accent} emissiveIntensity={1.1} roughness={0.1} metalness={0.5} />
      </mesh>
      {/* Concentric Future Horizon Rings */}
      {rings.map((r, i) => (
        <mesh key={i} position={[0, 0.52 + i * 0.55, 0]} rotation={[Math.PI / 2, 0, spin * (i % 2 === 0 ? 1 : -1)]}>
          <torusGeometry args={[r, 0.024, 14, 72]} />
          <meshStandardMaterial color={i === 2 ? theme.accent : theme.secondaryAccent} roughness={0.25} metalness={0.9} />
        </mesh>
      ))}
      {/* Vertical Time Axis Spire */}
      <mesh>
        <cylinderGeometry args={[0.022, 0.022, 4.1, 12]} />
        <meshStandardMaterial color={theme.accent} emissive={theme.accent} emissiveIntensity={0.4} />
      </mesh>
    </group>
  );
}`,
      visualStage: 0.52,
      cameraScale: 'macro',
      tension: 0.82,
      visualEvent: 'zoom-out',
      visualLayers: [
        { primitive: 'lightcone-cosmos', role: 'hero', intensity: 1.0 },
      ],
      beatIntensity: 0.9,
      audioMode: 'accelerando',
      visualProps: {},
    },
    {
      id: 'lc-06',
      role: 'core',
      durationSec: 2.8,
      headline: '你过去所有的遗憾，都已经收拢在脚下这一点',
      highlightKeyword: '脚下这一点',
      visualType: 'procedural',
      visualStage: 0.62,
      cameraScale: 'macro',
      tension: 0.86,
      visualEvent: 'connect',
      visualLayers: [
        { primitive: 'lightcone-cosmos', role: 'hero', intensity: 1.0 },
      ],
      beatIntensity: 0.9,
      audioMode: 'accelerando',
      visualProps: {},
    },
    {
      id: 'lc-07',
      role: 'core',
      durationSec: 3.0,
      headline: '而你面前的未来，正以光速向四面八方敞开',
      highlightKeyword: '向四面八方敞开',
      visualType: 'procedural',
      visualStage: 0.72,
      cameraScale: 'macro',
      tension: 0.8,
      visualEvent: 'reveal',
      visualLayers: [
        { primitive: 'lightcone-cosmos', role: 'hero', intensity: 1.0 },
      ],
      beatIntensity: 0.88,
      audioMode: 'sunrise-major',
      visualProps: {},
    },
    {
      id: 'lc-08',
      role: 'core',
      durationSec: 2.8,
      headline: '哪怕你今天什么都没做，地球也在带着你狂奔',
      highlightKeyword: '带着你狂奔',
      visualType: 'procedural',
      visualStage: 0.78,
      cameraScale: 'macro',
      tension: 0.72,
      visualEvent: 'accelerate',
      metricCallout: { value: '220', unit: 'km/s', note: '太阳系正带着我们绕银河飞行' },
      visualLayers: [
        { primitive: 'orbital-gravity', role: 'backdrop', intensity: 0.6 },
      ],
      beatIntensity: 0.84,
      audioMode: 'normal',
      visualProps: {},
    },
    {
      id: 'lc-09',
      role: 'core',
      durationSec: 2.8,
      headline: '你的人生，在宇宙里是一道永不重复的螺旋光轨',
      highlightKeyword: '螺旋光轨',
      visualType: 'procedural',
      visualStage: 0.85,
      cameraScale: 'reveal',
      tension: 0.58,
      visualEvent: 'zoom-out',
      visualLayers: [
        { primitive: 'lightcone-cosmos', role: 'hero', intensity: 1.0 },
      ],
      beatIntensity: 0.76,
      audioMode: 'sunrise-major',
      visualProps: {},
    },
    {
      id: 'lc-10',
      role: 'outro',
      durationSec: 3.0,
      headline: '真正困住你的，从来不是刚才那段下坡路',
      highlightKeyword: '从来不是',
      visualType: 'procedural',
      visualStage: 0.91,
      cameraScale: 'reveal',
      tension: 0.4,
      visualEvent: 'dissolve',
      visualLayers: [
        { primitive: 'lightcone-cosmos', role: 'hero', intensity: 1.0 },
      ],
      beatIntensity: 0.68,
      audioMode: 'sunrise-major',
      visualProps: {},
    },
    {
      id: 'lc-11',
      role: 'outro',
      durationSec: 3.4,
      headline: '而是你忘了抬头，看看前面还有多少星海',
      highlightKeyword: '还有多少星海',
      visualType: 'procedural',
      visualStage: 0.96,
      cameraScale: 'reveal',
      tension: 0.3,
      visualEvent: 'reveal',
      visualLayers: [
        { primitive: 'lightcone-cosmos', role: 'hero', intensity: 1.0 },
      ],
      beatIntensity: 0.62,
      audioMode: 'sunrise-major',
      visualProps: {},
    },
    {
      id: 'lc-12',
      role: 'outro',
      durationSec: 3.8,
      headline: '把眼光放远一点，你一直都在往前走',
      subline: '此刻，就是未来光锥的起点',
      highlightKeyword: '一直在往前走',
      visualType: 'procedural',
      visualStage: 0.99,
      cameraScale: 'reveal',
      tension: 0.25,
      visualEvent: 'reveal',
      visualLayers: [
        { primitive: 'lightcone-cosmos', role: 'hero', intensity: 1.0 },
      ],
      beatIntensity: 0.56,
      audioMode: 'sunrise-major',
      visualProps: {},
    },
  ],
};

/**
 * Showcase 3 — 《富兰克林效应》
 * 12 warm conversational beats (~36s) on archival museum paper using Composable Scene Graph.
 */
const FRANKLIN_SHOWCASE: VibeProject = {
  id: 'showcase-reciprocity-bridge-v4',
  title: '富兰克林效应：为什么求助比讨好更有用',
  topic: '为什么拼命讨好一个人反而让他疏远你，但请他帮个小忙，关系就突然变好了？',
  aspectRatio: '16:9',
  themeId: 'editorial-paper',
  visualWorld: 'editorial-humanist',
  visualMotif: 'reciprocity-bridge',
  audioStyleId: 'monument-valley',
  bpm: 94,
  factsSummary: [
    '1737 年，富兰克林在宾州议会遭遇强硬政敌，没有选择送礼讨好，而是写信向对方借阅一本珍稀藏书。',
    '对方欣然出借，富兰克林一周后附信致谢；此后两人化敌为友，结成终身盟友。',
    '心理学将此称为“富兰克林效应”：帮过你一次的人，为了自洽，大脑会自动提升对你的好感。',
  ],
  updatedAt: Date.now(),
  scenes: [
    {
      id: 'frk-01',
      role: 'hook',
      durationSec: 2.8,
      headline: '你有没有发现，越拼命讨好一个人，他越躲着你？',
      highlightKeyword: '越躲着你',
      visualType: 'procedural',
      visualStage: 0.08,
      cameraScale: 'micro',
      tension: 0.55,
      visualEvent: 'appear',
      visualLayers: [
        { primitive: 'ink-presence', role: 'hero', colorRole: 'accent' },
      ],
      beatIntensity: 0.64,
      audioMode: 'hush',
      visualProps: {},
    },
    {
      id: 'frk-02',
      role: 'hook',
      durationSec: 2.8,
      headline: '因为无缘无故的殷勤，会让人本能竖起防线',
      highlightKeyword: '竖起防线',
      visualType: 'procedural',
      visualStage: 0.16,
      cameraScale: 'micro',
      tension: 0.62,
      visualEvent: 'appear',
      visualLayers: [
        { primitive: 'ink-presence', role: 'hero', colorRole: 'neutral' },
        { primitive: 'ripple-wave', role: 'backdrop', colorRole: 'neutral', intensity: 0.4 },
      ],
      beatIntensity: 0.68,
      audioMode: 'normal',
      visualProps: {},
    },
    {
      id: 'frk-03',
      role: 'analogy',
      durationSec: 2.6,
      headline: '1737 年，富兰克林也遇到一个死对头',
      highlightKeyword: '死对头',
      visualType: 'procedural',
      visualStage: 0.25,
      cameraScale: 'meso',
      tension: 0.6,
      visualEvent: 'appear',
      metricCallout: { value: '1737', unit: '年', note: '宾夕法尼亚议会 · 一场著名的心理破冰' },
      visualLayers: [],
      beatIntensity: 0.7,
      audioMode: 'normal',
      visualProps: {},
    },
    {
      id: 'frk-04',
      role: 'analogy',
      durationSec: 2.8,
      headline: '这个政敌有钱有势，公开在议会里处处针对他',
      highlightKeyword: '处处针对他',
      visualType: 'procedural',
      visualStage: 0.34,
      cameraScale: 'meso',
      tension: 0.7,
      visualEvent: 'appear',
      visualLayers: [
        { primitive: 'scale-comparison', role: 'hero', tension: 0.72, colorRole: 'secondary', label: '年轻的富兰克林', secondaryLabel: '手握权势的政敌' },
      ],
      beatIntensity: 0.74,
      audioMode: 'normal',
      visualProps: {},
    },
    {
      id: 'frk-05',
      role: 'core',
      durationSec: 2.8,
      headline: '所有人都劝他低头送礼，富兰克林却反着来',
      highlightKeyword: '却反着来',
      visualType: 'procedural',
      visualStage: 0.44,
      cameraScale: 'meso',
      tension: 0.76,
      visualEvent: 'connect',
      visualLayers: [
        { primitive: 'ink-presence', role: 'hero', colorRole: 'accent' },
        { primitive: 'connection-bridge', role: 'accent', colorRole: 'accent' },
      ],
      beatIntensity: 0.82,
      audioMode: 'accelerando',
      visualProps: {},
    },
    {
      id: 'frk-06',
      role: 'core',
      durationSec: 3.0,
      headline: '他写了封客气的信：想借政敌一本绝版藏书看几天',
      highlightKeyword: '借一本绝版藏书',
      visualType: 'procedural',
      visualStage: 0.54,
      cameraScale: 'meso',
      tension: 0.66,
      visualEvent: 'connect',
      visualLayers: [
        { primitive: 'ink-presence', role: 'hero', colorRole: 'accent' },
        { primitive: 'connection-bridge', role: 'accent', colorRole: 'accent' },
      ],
      beatIntensity: 0.78,
      audioMode: 'normal',
      visualProps: {},
    },
    {
      id: 'frk-07',
      role: 'core',
      durationSec: 2.8,
      headline: '被夸品味独到，政敌居然马上把书寄了过来',
      highlightKeyword: '马上把书寄了过来',
      visualType: 'procedural',
      visualStage: 0.64,
      cameraScale: 'macro',
      tension: 0.52,
      visualEvent: 'dissolve',
      visualLayers: [
        { primitive: 'ink-presence', role: 'hero', colorRole: 'accent' },
        { primitive: 'connection-bridge', role: 'accent', colorRole: 'accent' },
        { primitive: 'ripple-wave', role: 'backdrop', colorRole: 'accent', intensity: 0.65 },
      ],
      beatIntensity: 0.76,
      audioMode: 'normal',
      visualProps: {},
    },
    {
      id: 'frk-08',
      role: 'core',
      durationSec: 2.8,
      headline: '一周后，富兰克林把书完好送回，附上一句真诚的谢意',
      highlightKeyword: '真诚的谢意',
      visualType: 'procedural',
      visualStage: 0.72,
      cameraScale: 'macro',
      tension: 0.44,
      visualEvent: 'dissolve',
      visualLayers: [
        { primitive: 'ink-presence', role: 'hero', colorRole: 'accent' },
        { primitive: 'ripple-wave', role: 'accent', colorRole: 'accent', intensity: 0.8 },
      ],
      beatIntensity: 0.72,
      audioMode: 'sunrise-major',
      visualProps: {},
    },
    {
      id: 'frk-09',
      role: 'core',
      durationSec: 3.0,
      headline: '神奇的是：下次见面，政敌竟然主动走过来跟他握手',
      highlightKeyword: '主动跟他握手',
      visualType: 'procedural',
      visualStage: 0.8,
      cameraScale: 'macro',
      tension: 0.36,
      visualEvent: 'connect',
      visualLayers: [
        { primitive: 'ink-presence', role: 'hero', colorRole: 'accent' },
        { primitive: 'connection-bridge', role: 'accent', colorRole: 'accent' },
      ],
      beatIntensity: 0.74,
      audioMode: 'sunrise-major',
      visualProps: {},
    },
    {
      id: 'frk-10',
      role: 'core',
      durationSec: 3.2,
      headline: '为什么？因为大脑讨厌自相矛盾',
      highlightKeyword: '讨厌自相矛盾',
      visualType: 'procedural',
      visualStage: 0.86,
      cameraScale: 'reveal',
      tension: 0.38,
      visualEvent: 'reveal',
      visualLayers: [
        { primitive: 'spline-trajectory', role: 'hero', colorRole: 'accent', intensity: 0.9 },
        { primitive: 'ripple-wave', role: 'backdrop', colorRole: 'secondary', intensity: 0.5 },
      ],
      beatIntensity: 0.7,
      audioMode: 'sunrise-major',
      visualProps: {},
    },
    {
      id: 'frk-11',
      role: 'outro',
      durationSec: 3.2,
      headline: '大脑为了自洽，悄悄把他划进了自己人',
      highlightKeyword: '划进了自己人',
      visualType: 'procedural',
      visualStage: 0.93,
      cameraScale: 'reveal',
      tension: 0.28,
      visualEvent: 'reveal',
      visualLayers: [
        { primitive: 'ink-presence', role: 'hero', colorRole: 'accent' },
        { primitive: 'ripple-wave', role: 'backdrop', colorRole: 'accent', intensity: 0.75 },
      ],
      beatIntensity: 0.66,
      audioMode: 'sunrise-major',
      visualProps: {},
    },
    {
      id: 'frk-12',
      role: 'outro',
      durationSec: 3.8,
      headline: '想拉近一段关系，不妨先体面地请对方帮一个小忙',
      subline: '帮过你一次的人，比你帮过的人更愿意再帮你',
      highlightKeyword: '请对方帮一个小忙',
      visualType: 'procedural',
      visualStage: 0.98,
      cameraScale: 'reveal',
      tension: 0.22,
      visualEvent: 'reveal',
      visualLayers: [
        { primitive: 'ink-presence', role: 'hero', colorRole: 'accent' },
        { primitive: 'connection-bridge', role: 'accent', colorRole: 'accent' },
      ],
      beatIntensity: 0.6,
      audioMode: 'sunrise-major',
      visualProps: {},
    },
  ],
};

export const DEMO_PROJECT: VibeProject = LIGHTCONE_SHOWCASE;

export const SHOWCASE_WORLD_PROJECTS: Record<string, VibeProject> = {
  'life-lightcone': LIGHTCONE_SHOWCASE,
  'snowflake-fracture': SNOWFLAKE_SHOWCASE,
  'reciprocity-bridge': FRANKLIN_SHOWCASE,
};

export const SHOWCASE_WORLD_LIST: Array<{
  id: string;
  shortLabel: string;
  project: VibeProject;
}> = [
  {
    id: 'life-lightcone',
    shortLabel: '人生曲线×光锥',
    project: LIGHTCONE_SHOWCASE,
  },
  {
    id: 'snowflake-fracture',
    shortLabel: '0.002克雪花',
    project: SNOWFLAKE_SHOWCASE,
  },
  {
    id: 'reciprocity-bridge',
    shortLabel: '富兰克林效应',
    project: FRANKLIN_SHOWCASE,
  },
];

export const DEMO_MOCK_STYLES: MockStyleOption[] = [
  {
    id: 'mock-1',
    name: '方案 A · 3D 连续光锥星海',
    themeId: 'obsidian-gold',
    recommendedAudioStyleId: 'monument-valley',
    visualDirection: 'Three.js 真 3D 连续拉远长镜头 + 旋转星海与暖金光轨',
    hookConcept: '从微观点光轨平滑拉远至相对论光锥与旋转星河',
    recommendedBpm: 96,
    palettePreview: ['#05070E', '#F5C451', '#7DD3FC'],
    sampleScene: LIGHTCONE_SHOWCASE.scenes[4],
  },
  {
    id: 'mock-2',
    name: '方案 B · 物理光学模拟世界',
    themeId: 'cyan-blueprint',
    recommendedAudioStyleId: 'minimal-glass',
    visualDirection: '14 种可组合粒子物理、悬链受力与巨幕数字对比',
    hookConcept: '微观结晶过渡到 30 吨悬链受力与瞬间断裂',
    recommendedBpm: 108,
    palettePreview: ['#060B14', '#93C5FD', '#F97316'],
    sampleScene: SNOWFLAKE_SHOWCASE.scenes[0],
  },
  {
    id: 'mock-3',
    name: '方案 C · 极简人文暖纸墨韵',
    themeId: 'editorial-paper',
    recommendedAudioStyleId: 'monument-valley',
    visualDirection: '美术馆暖纸大留白 + 手绘有机墨迹与故事节拍',
    hookConcept: '用口语接力故事与手绘隐喻讲透人性',
    recommendedBpm: 94,
    palettePreview: ['#F4EFE4', '#C2410C', '#1E3A5F'],
    sampleScene: FRANKLIN_SHOWCASE.scenes[5],
  },
];

export function buildFixedStyleOptions(
  project?: VibeProject,
  topicOverride?: string
): MockStyleOption[] {
  const activeScene = project?.scenes?.[0];
  const cleanTopic = (topicOverride || project?.topic || '').trim();
  const isCustomTopic = cleanTopic.length > 0 && cleanTopic !== DEMO_PROJECT.topic;

  return DEMO_MOCK_STYLES.map((preset) => {
    const theme = STYLE_THEMES[preset.themeId];
    const baseScene = activeScene
      ? {
          ...preset.sampleScene,
          headline: activeScene.headline || preset.sampleScene.headline,
          subline: activeScene.subline,
          highlightKeyword: activeScene.highlightKeyword,
        }
      : isCustomTopic
        ? {
            ...preset.sampleScene,
            headline: cleanTopic.slice(0, 16),
            subline: undefined,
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
  { label: '0.002 克雪花压垮高压线', prompt: '为什么一片仅重 0.002 克的雪花，能在几小时内压垮数吨重的钢铁高压电塔？' },
  { label: '富兰克林效应', prompt: '富兰克林效应：为什么让别人帮你一个小忙，反而比你讨好他更能赢得信任？' },
  { label: '人生曲线 × 光锥视角', prompt: '人生曲线与相对论光锥：把眼前的低谷放进时间与星海尺度，看看你的轨迹正通向哪里' },
  { label: '集装箱如何改变世界', prompt: '一个看似普通的铁皮集装箱，为什么比互联网更早把整个地球连成了一张网？' },
];
