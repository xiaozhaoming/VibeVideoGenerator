import { clamp01, createSeededRandom } from './layout';

export type CharacterRole =
  | 'toddler'
  | 'child'
  | 'adult'
  | 'woman'
  | 'mentor'
  | 'elder'
  | 'worker';

export type CharacterPose =
  | 'stand'
  | 'walk'
  | 'run'
  | 'sit'
  | 'wave'
  | 'handover'
  | 'hold-hands'
  | 'think'
  | 'look-up'
  | 'celebrate'
  | 'tired';

export type CharacterMood =
  | 'calm'
  | 'happy'
  | 'anxious'
  | 'surprised'
  | 'warm'
  | 'determined'
  | 'tired';

export type CharacterProp =
  | 'none'
  | 'book'
  | 'coffee'
  | 'briefcase'
  | 'cane'
  | 'umbrella'
  | 'lantern'
  | 'flower'
  | 'phone'
  | 'heart';

export type EnvironmentKind =
  | 'city-skyline'
  | 'cozy-room'
  | 'mountain-valley'
  | 'street-avenue'
  | 'harbor-port'
  | 'park-bench'
  | 'classroom-study'
  | 'starlit-hill';

export interface VectorCharacterOptions {
  role?: CharacterRole | string;
  pose?: CharacterPose | string;
  mood?: CharacterMood | string;
  prop?: CharacterProp | string;
  x: number;
  /** Ground/feet Y coordinate (character stands with feet at y) */
  y: number;
  /** Either relative scale multiplier (0.5..4.5 -> scaled by u*0.24) or explicit pixel height (> 6) */
  scale?: number;
  facing?: 1 | -1;
  coatColor?: string;
  pantsColor?: string;
  hairColor?: string;
  skinColor?: string;
  accentColor?: string;
  alpha?: number;
  phaseOffset?: number;
  label?: string;
}

export interface VectorCrowdOptions {
  count?: number;
  x: number;
  y: number;
  width: number;
  scale?: number;
  pose?: 'walk' | 'stand' | 'celebrate';
  seed?: number;
  alpha?: number;
  highlightIndex?: number;
}

export interface VectorSpeechBubbleOptions {
  text: string;
  x: number;
  y: number;
  tailDir?: 'left' | 'right' | 'bottom';
  thought?: boolean;
  color?: string;
  alpha?: number;
}

export interface VectorEnvironmentOptions {
  kind: EnvironmentKind | string;
  /** 0..1 pan/parallax progress (defaults to scene p) */
  pan?: number;
  /** Optional time-of-day mood override */
  mood?: 'dawn' | 'day' | 'dusk' | 'night';
  /** Opacity multiplier 0..1 */
  alpha?: number;
  /** Optional explicit ground line Y (defaults to h * 0.61) */
  groundY?: number;
}

export interface VectorRenderContext {
  w: number;
  h: number;
  u: number;
  t: number;
  p: number;
  isLight: boolean;
  accent: string;
  secondary: string;
  ink: string;
  muted: string;
  bgHex: string;
}

export interface LimbRigAngles {
  torsoLean: number; // radians
  bobY: number; // normalized fraction of height
  leftUpperArm: number;
  leftForeArm: number;
  rightUpperArm: number;
  rightForeArm: number;
  leftThigh: number;
  leftCalf: number;
  rightThigh: number;
  rightCalf: number;
  headTilt: number;
}

export const CHARACTER_ROLES: CharacterRole[] = [
  'toddler',
  'child',
  'adult',
  'woman',
  'mentor',
  'elder',
  'worker',
];

export const ENVIRONMENT_KINDS: EnvironmentKind[] = [
  'city-skyline',
  'cozy-room',
  'mountain-valley',
  'street-avenue',
  'harbor-port',
  'park-bench',
  'classroom-study',
  'starlit-hill',
];

function hexToRgbaSafe(hex: string, alpha: number): string {
  const clean = (hex || '').replace('#', '');
  if (clean.length !== 6) return `rgba(245, 196, 81, ${clamp01(alpha)})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${clamp01(alpha)})`;
}

function traceRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

export function normalizeCharacterRole(raw?: string): CharacterRole {
  const key = (raw || '').trim().toLowerCase();
  if (key.includes('toddler') || key.includes('baby') || key.includes('幼儿')) return 'toddler';
  if (key.includes('child') || key.includes('kid') || key.includes('boy') || key.includes('girl') || key.includes('孩')) return 'child';
  if (key.includes('elder') || key.includes('old') || key.includes('grand') || key.includes('老')) return 'elder';
  if (key.includes('woman') || key.includes('female') || key.includes('mother') || key.includes('女')) return 'woman';
  if (key.includes('mentor') || key.includes('scholar') || key.includes('teacher') || key.includes('师')) return 'mentor';
  if (key.includes('worker') || key.includes('builder') || key.includes('engineer') || key.includes('工')) return 'worker';
  return 'adult';
}

export function normalizeCharacterPose(raw?: string): CharacterPose {
  const key = (raw || '').trim().toLowerCase();
  if (key === 'walk' || key === 'walking') return 'walk';
  if (key === 'run' || key === 'running') return 'run';
  if (key === 'sit' || key === 'sitting') return 'sit';
  if (key === 'wave' || key === 'waving') return 'wave';
  if (key === 'handover' || key === 'give' || key === 'offer' || key === 'pass') return 'handover';
  if (key === 'hold-hands' || key === 'holdhands' || key === 'handshake') return 'hold-hands';
  if (key === 'think' || key === 'thinking' || key === 'ponder') return 'think';
  if (key === 'look-up' || key === 'lookup' || key === 'gaze') return 'look-up';
  if (key === 'celebrate' || key === 'cheer' || key === 'joy') return 'celebrate';
  if (key === 'tired' || key === 'hunched' || key === 'slump' || key === 'stress') return 'tired';
  return 'stand';
}

export function normalizeEnvironmentKind(raw?: string): EnvironmentKind {
  const key = (raw || '').trim().toLowerCase();
  if (key.includes('city') || key.includes('skyline') || key.includes('urban')) return 'city-skyline';
  if (key.includes('room') || key.includes('home') || key.includes('desk') || key.includes('indoor')) return 'cozy-room';
  if (key.includes('mountain') || key.includes('valley') || key.includes('hill') && !key.includes('star')) return 'mountain-valley';
  if (key.includes('street') || key.includes('avenue') || key.includes('road')) return 'street-avenue';
  if (key.includes('harbor') || key.includes('port') || key.includes('dock') || key.includes('sea')) return 'harbor-port';
  if (key.includes('park') || key.includes('bench') || key.includes('garden')) return 'park-bench';
  if (key.includes('class') || key.includes('study') || key.includes('library') || key.includes('school')) return 'classroom-study';
  if (key.includes('star') || key.includes('night') || key.includes('hill')) return 'starlit-hill';
  return 'mountain-valley';
}

/**
 * Pure kinematic pose solver (deterministic & unit-tested):
 * computes smooth articulated joint angles for arms, legs, torso, and head.
 */
export function solveCharacterRig(
  pose: CharacterPose,
  role: CharacterRole,
  t: number,
  phaseOffset = 0
): LimbRigAngles {
  const phase = t * 4.2 + phaseOffset;
  const breath = Math.sin(t * 2.1 + phaseOffset);
  const elderBow = role === 'elder' ? 0.14 : 0;
  const toddlerWobble = role === 'toddler' ? Math.sin(phase * 1.1) * 0.08 : 0;

  switch (pose) {
    case 'walk': {
      const stride = Math.sin(phase);
      const liftL = Math.max(0, Math.cos(phase));
      const liftR = Math.max(0, -Math.cos(phase));
      const strideAmp = role === 'toddler' ? 0.44 : role === 'elder' ? 0.34 : 0.56;
      return {
        torsoLean: 0.08 + elderBow + toddlerWobble,
        bobY: -Math.abs(Math.sin(phase)) * 0.028,
        leftUpperArm: role === 'toddler' ? -0.95 + stride * 0.2 : -stride * 0.48,
        leftForeArm: role === 'toddler' ? -0.3 : -0.35 - Math.max(0, stride) * 0.25,
        rightUpperArm: role === 'toddler' ? 0.95 - stride * 0.2 : stride * 0.48,
        rightForeArm: role === 'toddler' ? -0.25 : -0.35 - Math.max(0, -stride) * 0.25,
        leftThigh: stride * strideAmp,
        leftCalf: liftL * 0.45 + 0.08,
        rightThigh: -stride * strideAmp,
        rightCalf: liftR * 0.45 + 0.08,
        headTilt: toddlerWobble * 0.6,
      };
    }
    case 'run': {
      const s = Math.sin(phase * 1.85);
      const c = Math.cos(phase * 1.85);
      return {
        torsoLean: 0.26,
        bobY: -Math.abs(s) * 0.052,
        leftUpperArm: -s * 0.85,
        leftForeArm: -1.15,
        rightUpperArm: s * 0.85,
        rightForeArm: -1.15,
        leftThigh: s * 0.82,
        leftCalf: Math.max(0, c) * 0.95 + 0.25,
        rightThigh: -s * 0.82,
        rightCalf: Math.max(0, -c) * 0.95 + 0.25,
        headTilt: -0.08,
      };
    }
    case 'sit': {
      return {
        torsoLean: 0.05 + elderBow * 0.5,
        bobY: 0.14 + breath * 0.005,
        leftUpperArm: 0.25,
        leftForeArm: 0.85,
        rightUpperArm: 0.35,
        rightForeArm: 0.9,
        leftThigh: 1.35,
        leftCalf: -1.38,
        rightThigh: 1.25,
        rightCalf: -1.28,
        headTilt: breath * 0.03,
      };
    }
    case 'wave': {
      const waveOsc = Math.sin(t * 7.5 + phaseOffset) * 0.32;
      return {
        torsoLean: -0.04 + elderBow * 0.4,
        bobY: breath * 0.008,
        leftUpperArm: -0.18,
        leftForeArm: 0.15,
        rightUpperArm: 2.35,
        rightForeArm: 0.32 + waveOsc,
        leftThigh: -0.08,
        leftCalf: -0.06,
        rightThigh: 0.1,
        rightCalf: -0.05,
        headTilt: 0.06 + waveOsc * 0.15,
      };
    }
    case 'handover': {
      const reach = Math.sin(t * 2.2 + phaseOffset) * 0.06;
      return {
        torsoLean: 0.12 + elderBow * 0.5,
        bobY: breath * 0.006,
        leftUpperArm: -0.2,
        leftForeArm: 0.45,
        rightUpperArm: 1.05 + reach,
        rightForeArm: 0.36 + reach,
        leftThigh: -0.14,
        leftCalf: -0.12,
        rightThigh: 0.18,
        rightCalf: -0.06,
        headTilt: 0.05,
      };
    }
    case 'hold-hands': {
      const sway = Math.sin(t * 2.6 + phaseOffset) * 0.07;
      return {
        torsoLean: 0.03 + elderBow * 0.5,
        bobY: breath * 0.007,
        leftUpperArm: -0.25 - sway,
        leftForeArm: 0.18,
        rightUpperArm: 0.82 + sway,
        rightForeArm: 0.18,
        leftThigh: -0.1,
        leftCalf: -0.06,
        rightThigh: 0.12,
        rightCalf: -0.05,
        headTilt: 0.04,
      };
    }
    case 'think': {
      return {
        torsoLean: 0.06 + elderBow * 0.5,
        bobY: breath * 0.005,
        leftUpperArm: 0.32,
        leftForeArm: 1.15,
        rightUpperArm: 0.55,
        rightForeArm: 1.85,
        leftThigh: -0.06,
        leftCalf: -0.04,
        rightThigh: 0.1,
        rightCalf: -0.08,
        headTilt: -0.1 + breath * 0.025,
      };
    }
    case 'look-up': {
      return {
        torsoLean: -0.08 + elderBow * 0.3,
        bobY: breath * 0.007,
        leftUpperArm: 0.28,
        leftForeArm: -0.25,
        rightUpperArm: -0.35,
        rightForeArm: -0.28,
        leftThigh: -0.08,
        leftCalf: 0.05,
        rightThigh: 0.12,
        rightCalf: 0.05,
        headTilt: -0.32 + breath * 0.02,
      };
    }
    case 'celebrate': {
      const jump = Math.abs(Math.sin(phase * 1.1));
      return {
        torsoLean: -0.05,
        bobY: -jump * 0.05,
        leftUpperArm: -2.45 + Math.sin(phase) * 0.16,
        leftForeArm: -0.25,
        rightUpperArm: -2.55 - Math.sin(phase) * 0.16,
        rightForeArm: 0.25,
        leftThigh: -0.22,
        leftCalf: 0.16,
        rightThigh: 0.22,
        rightCalf: 0.16,
        headTilt: -0.14,
      };
    }
    case 'tired': {
      return {
        torsoLean: 0.28 + elderBow * 0.5,
        bobY: 0.03 + breath * 0.009,
        leftUpperArm: 0.12,
        leftForeArm: -0.1,
        rightUpperArm: -0.06,
        rightForeArm: -0.14,
        leftThigh: -0.08,
        leftCalf: 0.18,
        rightThigh: 0.12,
        rightCalf: 0.14,
        headTilt: 0.26,
      };
    }
    case 'stand':
    default: {
      return {
        torsoLean: elderBow + breath * 0.015,
        bobY: breath * 0.006,
        leftUpperArm: 0.2 + breath * 0.04,
        leftForeArm: -0.18,
        rightUpperArm: -0.2 - breath * 0.04,
        rightForeArm: -0.22,
        leftThigh: -0.08,
        leftCalf: 0.05,
        rightThigh: 0.1,
        rightCalf: 0.05,
        headTilt: breath * 0.025,
      };
    }
  }
}

function drawCapsuleLimb(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  thickness: number,
  color: string,
  outlineColor?: string
) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (outlineColor) {
    ctx.strokeStyle = outlineColor;
    ctx.lineWidth = thickness + 2.2;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }
  ctx.strokeStyle = color;
  ctx.lineWidth = thickness;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.restore();
}

function drawHeldProp(
  ctx: CanvasRenderingContext2D,
  prop: CharacterProp,
  hx: number,
  hy: number,
  hPx: number,
  accent: string,
  secondary: string,
  ink: string,
  isLight: boolean
) {
  if (prop === 'none') return;
  const s = hPx * 0.16;
  ctx.save();
  ctx.translate(hx, hy);
  switch (prop) {
    case 'book': {
      ctx.fillStyle = accent;
      traceRoundedRect(ctx, -s * 0.55, -s * 0.45, s * 1.15, s * 0.85, s * 0.14);
      ctx.fill();
      ctx.fillStyle = isLight ? '#FFFDF8' : '#F8FAFC';
      ctx.fillRect(-s * 0.42, -s * 0.34, s * 0.88, s * 0.18);
      break;
    }
    case 'briefcase': {
      ctx.strokeStyle = isLight ? '#57534E' : '#CBD5E1';
      ctx.lineWidth = Math.max(1.5, s * 0.1);
      ctx.beginPath();
      ctx.arc(0, s * 0.1, s * 0.25, Math.PI, 0);
      ctx.stroke();
      ctx.fillStyle = isLight ? '#44403C' : '#334155';
      traceRoundedRect(ctx, -s * 0.72, s * 0.1, s * 1.44, s * 0.96, s * 0.16);
      ctx.fill();
      ctx.fillStyle = accent;
      ctx.fillRect(-s * 0.14, s * 0.44, s * 0.28, s * 0.16);
      break;
    }
    case 'coffee': {
      ctx.fillStyle = isLight ? '#FFFDF8' : '#F1F5F9';
      traceRoundedRect(ctx, -s * 0.3, -s * 0.52, s * 0.6, s * 0.72, s * 0.1);
      ctx.fill();
      ctx.fillStyle = accent;
      ctx.fillRect(-s * 0.32, -s * 0.26, s * 0.64, s * 0.24);
      break;
    }
    case 'cane': {
      ctx.strokeStyle = isLight ? '#78350F' : '#D97706';
      ctx.lineWidth = Math.max(2.2, s * 0.16);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(-s * 0.12, 0, s * 0.2, Math.PI, 0);
      ctx.lineTo(s * 0.08, hPx * 0.46);
      ctx.stroke();
      break;
    }
    case 'lantern': {
      const glow = ctx.createRadialGradient(0, s * 0.55, 1, 0, s * 0.55, s * 1.5);
      glow.addColorStop(0, hexToRgbaSafe(accent, 0.55));
      glow.addColorStop(1, hexToRgbaSafe(accent, 0));
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, s * 0.55, s * 1.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = Math.max(1.5, s * 0.08);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, s * 0.28);
      ctx.stroke();
      ctx.fillStyle = accent;
      traceRoundedRect(ctx, -s * 0.32, s * 0.28, s * 0.64, s * 0.66, s * 0.16);
      ctx.fill();
      break;
    }
    case 'flower': {
      ctx.strokeStyle = '#4ADE80';
      ctx.lineWidth = Math.max(1.6, s * 0.1);
      ctx.beginPath();
      ctx.moveTo(0, s * 0.2);
      ctx.lineTo(s * 0.18, -s * 0.55);
      ctx.stroke();
      ctx.fillStyle = accent;
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(s * 0.18 + Math.cos(a) * s * 0.2, -s * 0.58 + Math.sin(a) * s * 0.2, s * 0.15, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#FEF08A';
      ctx.beginPath();
      ctx.arc(s * 0.18, -s * 0.58, s * 0.12, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'heart': {
      const r = s * 0.36;
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.moveTo(0, r * 0.8);
      ctx.bezierCurveTo(-r * 1.5, -r * 0.2, -r * 0.8, -r * 1.4, 0, -r * 0.5);
      ctx.bezierCurveTo(r * 0.8, -r * 1.4, r * 1.5, -r * 0.2, 0, r * 0.8);
      ctx.fill();
      break;
    }
    case 'umbrella': {
      ctx.strokeStyle = ink;
      ctx.lineWidth = Math.max(1.8, s * 0.1);
      ctx.beginPath();
      ctx.moveTo(0, s * 0.2);
      ctx.lineTo(0, -s * 1.85);
      ctx.stroke();
      ctx.fillStyle = secondary;
      ctx.beginPath();
      ctx.arc(0, -s * 1.35, s * 1.45, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'phone': {
      ctx.fillStyle = isLight ? '#1E293B' : '#0F172A';
      traceRoundedRect(ctx, -s * 0.22, -s * 0.45, s * 0.44, s * 0.68, s * 0.08);
      ctx.fill();
      ctx.fillStyle = secondary;
      ctx.fillRect(-s * 0.16, -s * 0.36, s * 0.32, s * 0.48);
      break;
    }
  }
  ctx.restore();
}

/**
 * Renders a layered, articulated flat-vector character (Kurzgesagt / Editorial MG style)
 * with smooth joint kinematics, hair/clothing details, minimalist expressive face,
 * optional held prop, and ground contact shadow.
 */
export function drawVectorCharacter(
  ctx: CanvasRenderingContext2D,
  rc: VectorRenderContext,
  opts: VectorCharacterOptions
): void {
  const role = normalizeCharacterRole(opts.role);
  const pose = normalizeCharacterPose(opts.pose);
  const mood: CharacterMood = (opts.mood as CharacterMood) || 'calm';
  const prop: CharacterProp =
    (opts.prop as CharacterProp) || (role === 'elder' ? 'cane' : 'none');

  const rawScale = Number.isFinite(opts.scale) && (opts.scale ?? 0) > 0 ? (opts.scale as number) : 1;
  const baseHeight = rawScale <= 6 ? Math.max(52, rawScale * rc.u * 0.26) : Math.max(48, rawScale);

  // Authentic age proportions
  const roleHeightScale =
    role === 'toddler' ? 0.56 : role === 'child' ? 0.74 : role === 'elder' ? 0.92 : 1.0;
  const H = baseHeight * roleHeightScale;

  const facing = opts.facing === -1 ? -1 : 1;
  const alpha = clamp01(opts.alpha ?? 1);
  if (alpha <= 0.01) return;

  const rig = solveCharacterRig(pose, role, rc.t, opts.phaseOffset ?? 0);

  // Palette defaults harmonized with dark studio vs warm archival paper
  const outline = rc.isLight ? hexToRgbaSafe(rc.ink, 0.22) : undefined;
  const skin = opts.skinColor || (rc.isLight ? '#EBB995' : '#F3C7A6');
  const defaultCoat =
    role === 'toddler'
      ? rc.accent
      : role === 'elder'
        ? rc.isLight
          ? '#6B705C'
          : '#94A3B8'
        : role === 'woman'
          ? rc.accent
          : role === 'mentor'
            ? rc.secondary
            : role === 'worker'
              ? '#D97706'
              : rc.secondary;
  const coat = opts.coatColor || defaultCoat;
  const pants =
    opts.pantsColor || (rc.isLight ? '#292524' : '#1E293B');
  const hair =
    opts.hairColor ||
    (role === 'elder'
      ? rc.isLight
        ? '#A8A29E'
        : '#E2E8F0'
      : rc.isLight
        ? '#292524'
        : '#1E293B');
  const scarfAccent = opts.accentColor || rc.accent;

  // Proportions relative to character height H
  const headR = role === 'toddler' ? H * 0.19 : role === 'child' ? H * 0.15 : H * 0.125;
  const legLen = role === 'toddler' ? H * 0.30 : H * 0.43;
  const thighLen = legLen * 0.52;
  const calfLen = legLen * 0.48;
  const torsoLen = role === 'toddler' ? H * 0.34 : H * 0.32;
  const torsoW = role === 'toddler' ? H * 0.27 : role === 'woman' ? H * 0.21 : H * 0.23;
  const armLen = role === 'toddler' ? H * 0.26 : H * 0.33;
  const upperArmLen = armLen * 0.52;
  const foreArmLen = armLen * 0.48;
  const limbThick = Math.max(3.2, H * (role === 'toddler' ? 0.088 : 0.068));

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(opts.x, opts.y);

  // Ground contact shadow (grounded right under feet)
  ctx.fillStyle = rc.isLight ? 'rgba(28, 25, 23, 0.14)' : 'rgba(0, 0, 0, 0.42)';
  ctx.beginPath();
  ctx.ellipse(0, 2, H * 0.21, Math.max(3, H * 0.036), 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.scale(facing, 1);

  const hipY = -legLen + rig.bobY * H;
  const hipX = 0;

  // Helper to compute 2-joint chain
  const solveLimb = (ox: number, oy: number, a1: number, l1: number, a2: number, l2: number) => {
    const jx = ox + Math.sin(a1) * l1;
    const jy = oy + Math.cos(a1) * l1;
    const ex = jx + Math.sin(a1 + a2) * l2;
    const ey = jy + Math.cos(a1 + a2) * l2;
    return { jx, jy, ex, ey };
  };

  // Back leg (left)
  const backLeg = solveLimb(hipX - torsoW * 0.14, hipY, rig.leftThigh, thighLen, rig.leftCalf, calfLen);
  drawCapsuleLimb(ctx, hipX - torsoW * 0.14, hipY, backLeg.jx, backLeg.jy, limbThick * 1.08, pants, outline);
  drawCapsuleLimb(ctx, backLeg.jx, backLeg.jy, backLeg.ex, backLeg.ey, limbThick * 0.95, pants, outline);
  // Back shoe
  ctx.fillStyle = rc.isLight ? '#1C1917' : '#0F172A';
  ctx.beginPath();
  ctx.ellipse(backLeg.ex + limbThick * 0.38, backLeg.ey + limbThick * 0.1, limbThick * 0.72, limbThick * 0.38, 0, 0, Math.PI * 2);
  ctx.fill();

  // Torso anchor (shoulders rotated by torsoLean)
  const shoulderX = hipX + Math.sin(rig.torsoLean) * torsoLen;
  const shoulderY = hipY - Math.cos(rig.torsoLean) * torsoLen;

  // Back arm (left)
  const backArm = solveLimb(
    shoulderX - torsoW * 0.16,
    shoulderY + H * 0.04,
    rig.leftUpperArm,
    upperArmLen,
    rig.leftForeArm,
    foreArmLen
  );
  drawCapsuleLimb(ctx, shoulderX - torsoW * 0.16, shoulderY + H * 0.04, backArm.jx, backArm.jy, limbThick * 0.88, coat, outline);
  drawCapsuleLimb(ctx, backArm.jx, backArm.jy, backArm.ex, backArm.ey, limbThick * 0.78, coat, outline);
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.arc(backArm.ex, backArm.ey, limbThick * 0.44, 0, Math.PI * 2);
  ctx.fill();

  // Front leg (right)
  const frontLeg = solveLimb(hipX + torsoW * 0.12, hipY, rig.rightThigh, thighLen, rig.rightCalf, calfLen);
  drawCapsuleLimb(ctx, hipX + torsoW * 0.12, hipY, frontLeg.jx, frontLeg.jy, limbThick * 1.12, pants, outline);
  drawCapsuleLimb(ctx, frontLeg.jx, frontLeg.jy, frontLeg.ex, frontLeg.ey, limbThick * 0.98, pants, outline);
  // Front shoe
  ctx.fillStyle = rc.isLight ? '#292524' : '#334155';
  ctx.beginPath();
  ctx.ellipse(frontLeg.ex + limbThick * 0.42, frontLeg.ey + limbThick * 0.1, limbThick * 0.76, limbThick * 0.4, 0, 0, Math.PI * 2);
  ctx.fill();

  // Torso (layered flat-vector coat / dress / overalls)
  ctx.save();
  ctx.translate(hipX, hipY);
  ctx.rotate(rig.torsoLean);
  ctx.fillStyle = coat;
  if (role === 'woman') {
    // Graceful A-line coat / dress silhouette
    ctx.beginPath();
    ctx.moveTo(-torsoW * 0.48, -torsoLen);
    ctx.lineTo(torsoW * 0.48, -torsoLen);
    ctx.quadraticCurveTo(torsoW * 0.72, -torsoLen * 0.18, torsoW * 0.78, torsoLen * 0.24);
    ctx.lineTo(-torsoW * 0.78, torsoLen * 0.24);
    ctx.quadraticCurveTo(-torsoW * 0.72, -torsoLen * 0.18, -torsoW * 0.48, -torsoLen);
    ctx.closePath();
    ctx.fill();
  } else {
    traceRoundedRect(ctx, -torsoW * 0.54, -torsoLen, torsoW * 1.08, torsoLen * 1.08, torsoW * 0.42);
    ctx.fill();
  }
  if (outline) {
    ctx.strokeStyle = outline;
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }

  // Collar / scarf / lapel editorial detail
  ctx.fillStyle = scarfAccent;
  traceRoundedRect(ctx, -torsoW * 0.44, -torsoLen - H * 0.01, torsoW * 0.88, H * 0.055, H * 0.025);
  ctx.fill();
  if (role === 'mentor' || role === 'adult') {
    // Crisp coat lapel line
    ctx.strokeStyle = hexToRgbaSafe(rc.isLight ? '#FFFFFF' : '#F8FAFC', 0.35);
    ctx.lineWidth = Math.max(1.2, H * 0.012);
    ctx.beginPath();
    ctx.moveTo(torsoW * 0.08, -torsoLen * 0.85);
    ctx.lineTo(torsoW * 0.08, -torsoLen * 0.08);
    ctx.stroke();
  } else if (role === 'worker') {
    // Safety reflective stripe
    ctx.fillStyle = '#FEF08A';
    ctx.fillRect(-torsoW * 0.5, -torsoLen * 0.48, torsoW, H * 0.036);
  }
  ctx.restore();

  // Head + Hair + Expressive Face
  const headX = shoulderX + Math.sin(rig.torsoLean) * (headR * 1.08);
  const headY = shoulderY - Math.cos(rig.torsoLean) * (headR * 1.12);
  ctx.save();
  ctx.translate(headX, headY);
  ctx.rotate(rig.headTilt);

  // Back hair for woman
  if (role === 'woman') {
    ctx.fillStyle = hair;
    traceRoundedRect(ctx, -headR * 1.06, -headR * 0.45, headR * 1.35, headR * 1.65, headR * 0.55);
    ctx.fill();
  }

  // Neck
  ctx.fillStyle = skin;
  ctx.fillRect(-headR * 0.25, headR * 0.72, headR * 0.5, headR * 0.48);

  // Face circle
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.arc(0, 0, headR, 0, Math.PI * 2);
  ctx.fill();
  if (outline) {
    ctx.strokeStyle = outline;
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }

  // Hair / Hat silhouette
  ctx.fillStyle = hair;
  if (role === 'toddler') {
    // Playful curl tuft on top
    ctx.beginPath();
    ctx.arc(-headR * 0.15, -headR * 0.88, headR * 0.34, 0, Math.PI * 2);
    ctx.arc(headR * 0.18, -headR * 0.82, headR * 0.26, 0, Math.PI * 2);
    ctx.fill();
  } else if (role === 'worker') {
    // Hard hat
    ctx.fillStyle = '#F59E0B';
    ctx.beginPath();
    ctx.arc(0, -headR * 0.16, headR * 1.06, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(-headR * 1.18, -headR * 0.22, headR * 2.36, headR * 0.22);
  } else if (role === 'elder') {
    // Soft silver hair + back bun
    ctx.beginPath();
    ctx.arc(0, -headR * 0.12, headR * 1.03, Math.PI * 0.92, Math.PI * 2.02);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(-headR * 0.96, -headR * 0.15, headR * 0.36, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Modern layered flat-vector hair cap
    ctx.beginPath();
    ctx.arc(0, -headR * 0.14, headR * 1.04, Math.PI * 0.86, Math.PI * 2.06);
    ctx.quadraticCurveTo(headR * 0.25, -headR * 0.32, -headR * 0.92, -headR * 0.05);
    ctx.fill();
  }

  // Minimalist expressive face (facing right in local space)
  const eyeColor = '#1C1917';
  const eyeX1 = headR * 0.18;
  const eyeX2 = headR * 0.58;
  const eyeY = -headR * 0.04;
  const eyeR = Math.max(1.3, headR * 0.11);

  ctx.strokeStyle = eyeColor;
  ctx.fillStyle = eyeColor;
  ctx.lineWidth = Math.max(1.3, headR * 0.1);
  ctx.lineCap = 'round';

  if (mood === 'happy' || mood === 'warm') {
    // Warm smiling crescent eyes + rosy cheek
    ctx.fillStyle = 'rgba(244, 114, 102, 0.34)';
    ctx.beginPath();
    ctx.arc(headR * 0.12, headR * 0.24, headR * 0.18, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(eyeX1, eyeY + eyeR * 0.4, eyeR * 1.3, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(eyeX2, eyeY + eyeR * 0.4, eyeR * 1.3, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
  } else if (mood === 'tired') {
    ctx.beginPath();
    ctx.moveTo(eyeX1 - eyeR, eyeY);
    ctx.lineTo(eyeX1 + eyeR, eyeY + eyeR * 0.3);
    ctx.moveTo(eyeX2 - eyeR, eyeY + eyeR * 0.3);
    ctx.lineTo(eyeX2 + eyeR, eyeY);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(eyeX1, eyeY, eyeR, 0, Math.PI * 2);
    ctx.arc(eyeX2, eyeY, eyeR, 0, Math.PI * 2);
    ctx.fill();
  }

  // Eyebrows for anxious / determined / surprised
  if (mood === 'anxious') {
    ctx.beginPath();
    ctx.moveTo(eyeX1 - eyeR * 1.2, eyeY - headR * 0.22);
    ctx.lineTo(eyeX1 + eyeR * 1.2, eyeY - headR * 0.34);
    ctx.moveTo(eyeX2 - eyeR * 1.2, eyeY - headR * 0.34);
    ctx.lineTo(eyeX2 + eyeR * 1.2, eyeY - headR * 0.22);
    ctx.stroke();
  } else if (mood === 'determined') {
    ctx.beginPath();
    ctx.moveTo(eyeX1 - eyeR * 1.2, eyeY - headR * 0.3);
    ctx.lineTo(eyeX1 + eyeR * 1.2, eyeY - headR * 0.2);
    ctx.moveTo(eyeX2 - eyeR * 1.2, eyeY - headR * 0.2);
    ctx.lineTo(eyeX2 + eyeR * 1.2, eyeY - headR * 0.3);
    ctx.stroke();
  }

  // Glasses for mentor/elder
  if (role === 'mentor') {
    ctx.strokeStyle = rc.isLight ? '#1C1917' : '#F8FAFC';
    ctx.lineWidth = Math.max(1.2, headR * 0.08);
    ctx.beginPath();
    ctx.arc(eyeX1, eyeY, headR * 0.22, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(eyeX2, eyeY, headR * 0.22, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Mouth
  const mouthX = headR * 0.38;
  const mouthY = headR * 0.34;
  ctx.strokeStyle = eyeColor;
  ctx.beginPath();
  if (mood === 'happy' || mood === 'warm' || mood === 'calm') {
    ctx.arc(mouthX, mouthY - headR * 0.08, headR * 0.2, 0.18 * Math.PI, 0.82 * Math.PI);
  } else if (mood === 'anxious' || mood === 'tired') {
    ctx.arc(mouthX, mouthY + headR * 0.18, headR * 0.18, 1.18 * Math.PI, 1.82 * Math.PI);
  } else if (mood === 'surprised') {
    ctx.arc(mouthX, mouthY, headR * 0.12, 0, Math.PI * 2);
  } else {
    ctx.moveTo(mouthX - headR * 0.16, mouthY);
    ctx.lineTo(mouthX + headR * 0.16, mouthY);
  }
  ctx.stroke();
  ctx.restore();

  // Front arm (right) + held prop
  const frontArm = solveLimb(
    shoulderX + torsoW * 0.14,
    shoulderY + H * 0.04,
    rig.rightUpperArm,
    upperArmLen,
    rig.rightForeArm,
    foreArmLen
  );
  drawCapsuleLimb(ctx, shoulderX + torsoW * 0.14, shoulderY + H * 0.04, frontArm.jx, frontArm.jy, limbThick * 0.92, coat, outline);
  drawCapsuleLimb(ctx, frontArm.jx, frontArm.jy, frontArm.ex, frontArm.ey, limbThick * 0.82, coat, outline);
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.arc(frontArm.ex, frontArm.ey, limbThick * 0.46, 0, Math.PI * 2);
  ctx.fill();

  drawHeldProp(ctx, prop, frontArm.ex, frontArm.ey, H, scarfAccent, rc.secondary, rc.ink, rc.isLight);

  ctx.restore();

  // Optional clean tag under character's feet (always unflipped!)
  if (opts.label && opts.label.trim()) {
    ctx.save();
    ctx.globalAlpha = alpha * 0.92;
    const sz = Math.max(11, Math.round(rc.u * 0.024));
    ctx.font = `600 ${sz}px "DM Sans", "PingFang SC", sans-serif`;
    ctx.fillStyle = rc.isLight ? rc.ink : '#E2E8F0';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(opts.label.trim(), opts.x, opts.y + Math.max(8, H * 0.06));
    ctx.restore();
  }
}

/**
 * Renders a depth-sorted multi-character crowd with organic variation in height,
 * clothing hues, walking phase, and optional highlighted protagonist.
 */
export function drawVectorCrowd(
  ctx: CanvasRenderingContext2D,
  rc: VectorRenderContext,
  opts: VectorCrowdOptions
): void {
  const count = Math.max(2, Math.min(18, Math.round(opts.count ?? 7)));
  const rand = createSeededRandom(opts.seed ?? 42);
  const paletteDark = ['#334155', '#475569', '#3B82F6', '#6366F1', '#0D9488', '#64748B'];
  const paletteLight = ['#57534E', '#334155', '#1E3A5F', '#78716C', '#4B5563', '#6B705C'];
  const roles: CharacterRole[] = ['adult', 'woman', 'mentor', 'child', 'elder', 'adult', 'woman'];

  const members = Array.from({ length: count }, (_, idx) => {
    const frac = count === 1 ? 0.5 : idx / (count - 1);
    const depth = rand(); // 0 = back row, 1 = front row
    const isHero = opts.highlightIndex === idx;
    const x = opts.x - opts.width * 0.5 + frac * opts.width + (rand() - 0.5) * (opts.width / count) * 0.45;
    const y = opts.y - (1 - depth) * rc.u * 0.045;
    const scaleBase = opts.scale ?? 0.72;
    const scale = isHero ? scaleBase * 1.12 : scaleBase * (0.78 + depth * 0.26);
    const coat = isHero
      ? rc.accent
      : (rc.isLight ? paletteLight : paletteDark)[Math.floor(rand() * paletteDark.length)];
    return {
      idx,
      depth: isHero ? 1.2 : depth,
      x,
      y,
      scale,
      coat,
      role: isHero ? 'adult' : roles[Math.floor(rand() * roles.length)],
      facing: (rand() > 0.45 ? 1 : -1) as 1 | -1,
      phaseOffset: rand() * Math.PI * 2,
      alpha: isHero ? (opts.alpha ?? 1) : (opts.alpha ?? 1) * (0.55 + depth * 0.42),
    };
  });

  members.sort((a, b) => a.depth - b.depth);

  for (const m of members) {
    drawVectorCharacter(ctx, rc, {
      role: m.role,
      pose: opts.pose ?? 'walk',
      mood: m.idx === opts.highlightIndex ? 'warm' : 'calm',
      x: m.x,
      y: m.y,
      scale: m.scale,
      facing: m.facing,
      coatColor: m.coat,
      alpha: m.alpha,
      phaseOffset: m.phaseOffset,
    });
  }
}

/**
 * Draws a crisp editorial speech or thought bubble anchored above a character.
 */
export function drawVectorSpeechBubble(
  ctx: CanvasRenderingContext2D,
  rc: VectorRenderContext,
  opts: VectorSpeechBubbleOptions
): void {
  const text = (opts.text || '').trim();
  if (!text) return;
  const alpha = clamp01(opts.alpha ?? 1);
  if (alpha <= 0.02) return;

  ctx.save();
  ctx.globalAlpha = alpha;
  const fontSize = Math.max(12, Math.round(rc.u * 0.028));
  ctx.font = `600 ${fontSize}px "DM Sans", "PingFang SC", sans-serif`;
  const textW = ctx.measureText(text).width;
  const padX = fontSize * 0.95;
  const padY = fontSize * 0.56;
  const bw = Math.min(rc.w * 0.56, textW + padX * 2);
  const bh = fontSize + padY * 2;
  const bx = opts.x - bw / 2;
  const by = opts.y - bh / 2;
  const accentCol = opts.color || rc.accent;

  ctx.fillStyle = rc.isLight ? '#FFFDF8' : 'rgba(15, 23, 42, 0.92)';
  ctx.strokeStyle = hexToRgbaSafe(accentCol, rc.isLight ? 0.65 : 0.72);
  ctx.lineWidth = 1.6;
  traceRoundedRect(ctx, bx, by, bw, bh, bh * 0.46);
  ctx.fill();
  ctx.stroke();

  if (opts.thought) {
    const dir = opts.tailDir === 'right' ? 1 : opts.tailDir === 'left' ? -1 : 0;
    ctx.fillStyle = rc.isLight ? '#FFFDF8' : 'rgba(15, 23, 42, 0.92)';
    ctx.beginPath();
    ctx.arc(opts.x + dir * bw * 0.18, by + bh + 7, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(opts.x + dir * bw * 0.24, by + bh + 16, 2.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    const tailX =
      opts.tailDir === 'left'
        ? bx + bw * 0.25
        : opts.tailDir === 'right'
          ? bx + bw * 0.75
          : opts.x;
    ctx.fillStyle = rc.isLight ? '#FFFDF8' : 'rgba(15, 23, 42, 0.92)';
    ctx.beginPath();
    ctx.moveTo(tailX - 7, by + bh - 1);
    ctx.lineTo(tailX, by + bh + 11);
    ctx.lineTo(tailX + 7, by + bh - 1);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(tailX - 7, by + bh);
    ctx.lineTo(tailX, by + bh + 11);
    ctx.lineTo(tailX + 7, by + bh);
    ctx.stroke();
  }

  ctx.fillStyle = rc.isLight ? rc.ink : '#F8FAFC';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, opts.x, opts.y + 0.5, bw - padX);
  ctx.restore();
}

/**
 * Renders a multi-layer parallax flat-vector cinema environment that adapts
 * seamlessly to dark optical studios and warm archival paper themes, fading cleanly
 * above the bottom subtitle safe zone.
 */
export function drawVectorEnvironment(
  ctx: CanvasRenderingContext2D,
  rc: VectorRenderContext,
  opts: VectorEnvironmentOptions
): void {
  const kind = normalizeEnvironmentKind(opts.kind);
  const alpha = clamp01(opts.alpha ?? 1);
  if (alpha <= 0.01) return;

  const pan = (opts.pan ?? rc.p) * 2 - 1; // -1..1 gentle parallax drift
  const groundY = opts.groundY ?? rc.h * 0.61;
  const topY = rc.h * 0.07;
  const stageH = Math.max(120, groundY - topY);

  ctx.save();
  ctx.globalAlpha = alpha;

  // Soft stage sky/atmosphere band inside upper 68% of viewport
  const skyGrad = ctx.createLinearGradient(0, topY, 0, groundY + rc.h * 0.08);
  if (rc.isLight) {
    skyGrad.addColorStop(0, hexToRgbaSafe(rc.secondary, 0.08));
    skyGrad.addColorStop(0.65, hexToRgbaSafe(rc.accent, 0.07));
    skyGrad.addColorStop(1, 'rgba(244, 239, 228, 0)');
  } else {
    skyGrad.addColorStop(0, hexToRgbaSafe(rc.secondary, 0.14));
    skyGrad.addColorStop(0.65, hexToRgbaSafe(rc.accent, 0.09));
    skyGrad.addColorStop(1, 'rgba(5, 7, 14, 0)');
  }
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, topY, rc.w, stageH + rc.h * 0.08);

  switch (kind) {
    case 'city-skyline': {
      const rand = createSeededRandom(101);
      // Warm horizon sun/moon glow
      const glow = ctx.createRadialGradient(rc.w * 0.52 - pan * 14, groundY - stageH * 0.22, 8, rc.w * 0.52, groundY - stageH * 0.18, rc.u * 0.55);
      glow.addColorStop(0, hexToRgbaSafe(rc.accent, rc.isLight ? 0.28 : 0.24));
      glow.addColorStop(1, hexToRgbaSafe(rc.accent, 0));
      ctx.fillStyle = glow;
      ctx.fillRect(0, topY, rc.w, stageH);

      // 3 parallax building layers
      const layers = [
        { count: 11, maxH: stageH * 0.62, speed: 12, color: rc.isLight ? 'rgba(30,58,95,0.14)' : 'rgba(30,41,59,0.52)', windows: false },
        { count: 9, maxH: stageH * 0.48, speed: 24, color: rc.isLight ? 'rgba(41,37,36,0.22)' : 'rgba(15,23,42,0.78)', windows: true },
        { count: 7, maxH: stageH * 0.30, speed: 38, color: rc.isLight ? 'rgba(28,25,23,0.34)' : 'rgba(9,13,26,0.92)', windows: true },
      ];
      for (const layer of layers) {
        const bwBase = (rc.w * 1.24) / layer.count;
        for (let i = 0; i < layer.count; i++) {
          const bh = layer.maxH * (0.42 + rand() * 0.58);
          const bx = -rc.w * 0.12 + i * bwBase - pan * layer.speed;
          const bw = bwBase * (0.72 + rand() * 0.24);
          ctx.fillStyle = layer.color;
          ctx.fillRect(bx, groundY - bh, bw, bh);
          if (rand() > 0.62) {
            // Architectural rooftop spire
            ctx.fillRect(bx + bw * 0.46, groundY - bh - 18, 2, 18);
          }
          if (layer.windows) {
            ctx.fillStyle = hexToRgbaSafe(rc.accent, rc.isLight ? 0.38 : 0.45);
            const cols = Math.max(2, Math.floor(bw / 18));
            const rows = Math.max(2, Math.floor(bh / 22));
            for (let r = 0; r < rows; r++) {
              for (let c = 0; c < cols; c++) {
                if (rand() > 0.52) {
                  ctx.fillRect(bx + 7 + c * 15, groundY - bh + 10 + r * 18, 6, 9);
                }
              }
            }
          }
        }
      }
      break;
    }

    case 'cozy-room': {
      // Architectural sunlit/lamp-lit window frame
      const winW = Math.min(rc.w * 0.54, rc.u * 0.58);
      const winH = stageH * 0.62;
      const winX = rc.w * 0.5 - winW * 0.5 - pan * 10;
      const winY = topY + stageH * 0.1;

      // Sky outside window
      const outGrad = ctx.createLinearGradient(winX, winY, winX, winY + winH);
      outGrad.addColorStop(0, rc.isLight ? 'rgba(125,211,252,0.28)' : 'rgba(30,58,138,0.45)');
      outGrad.addColorStop(1, hexToRgbaSafe(rc.accent, rc.isLight ? 0.24 : 0.28));
      ctx.fillStyle = outGrad;
      traceRoundedRect(ctx, winX, winY, winW, winH, 10);
      ctx.fill();

      // Sun/Moon outside window
      ctx.fillStyle = hexToRgbaSafe(rc.accent, 0.72);
      ctx.beginPath();
      ctx.arc(winX + winW * 0.72, winY + winH * 0.32, Math.max(12, winW * 0.08), 0, Math.PI * 2);
      ctx.fill();

      // Diagonal warm window light beam onto room floor
      const beamGrad = ctx.createLinearGradient(winX, winY, winX + winW * 0.4, groundY);
      beamGrad.addColorStop(0, hexToRgbaSafe(rc.accent, rc.isLight ? 0.16 : 0.14));
      beamGrad.addColorStop(1, hexToRgbaSafe(rc.accent, 0));
      ctx.fillStyle = beamGrad;
      ctx.beginPath();
      ctx.moveTo(winX, winY + winH);
      ctx.lineTo(winX + winW, winY + winH);
      ctx.lineTo(winX + winW * 1.24, groundY);
      ctx.lineTo(winX - winW * 0.16, groundY);
      ctx.closePath();
      ctx.fill();

      // Window mullions & frame
      ctx.strokeStyle = rc.isLight ? 'rgba(68,64,60,0.42)' : 'rgba(148,163,184,0.38)';
      ctx.lineWidth = 3;
      traceRoundedRect(ctx, winX, winY, winW, winH, 10);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(winX + winW * 0.5, winY);
      ctx.lineTo(winX + winW * 0.5, winY + winH);
      ctx.moveTo(winX, winY + winH * 0.55);
      ctx.lineTo(winX + winW, winY + winH * 0.55);
      ctx.stroke();

      // Gently swaying curtain on left side of window
      const sway = Math.sin(rc.t * 1.4) * 6;
      ctx.fillStyle = hexToRgbaSafe(rc.secondary, rc.isLight ? 0.22 : 0.26);
      ctx.beginPath();
      ctx.moveTo(winX - 4, winY);
      ctx.lineTo(winX + winW * 0.22, winY);
      ctx.quadraticCurveTo(winX + winW * 0.16 + sway, winY + winH * 0.55, winX + winW * 0.24 + sway * 1.3, winY + winH + 14);
      ctx.lineTo(winX - 6, winY + winH + 14);
      ctx.closePath();
      ctx.fill();

      // Desk + warm lamp on right side
      const deskW = rc.w * 0.24;
      const deskX = rc.w * 0.68 - pan * 18;
      const deskY = groundY - stageH * 0.2;
      ctx.fillStyle = rc.isLight ? 'rgba(120,53,15,0.28)' : 'rgba(51,65,85,0.65)';
      ctx.fillRect(deskX, deskY, deskW, 8);
      ctx.fillRect(deskX + 10, deskY + 8, 6, groundY - deskY - 8);
      ctx.fillRect(deskX + deskW - 16, deskY + 8, 6, groundY - deskY - 8);

      // Potted plant on left side
      const potX = rc.w * 0.18 - pan * 18;
      ctx.fillStyle = hexToRgbaSafe(rc.accent, 0.58);
      ctx.fillRect(potX - 16, groundY - 26, 32, 26);
      ctx.fillStyle = rc.isLight ? 'rgba(21,128,61,0.45)' : 'rgba(52,211,153,0.42)';
      for (const ang of [-0.6, -0.15, 0.35]) {
        ctx.save();
        ctx.translate(potX, groundY - 26);
        ctx.rotate(ang + Math.sin(rc.t * 1.2 + ang) * 0.04);
        ctx.beginPath();
        ctx.ellipse(0, -24, 9, 24, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      break;
    }

    case 'street-avenue': {
      const vpX = rc.w * 0.5 - pan * 18;
      const vpY = groundY - stageH * 0.28;
      // Receding perspective road & sidewalks
      ctx.fillStyle = rc.isLight ? 'rgba(41,37,36,0.12)' : 'rgba(15,23,42,0.62)';
      ctx.beginPath();
      ctx.moveTo(vpX - rc.w * 0.06, vpY);
      ctx.lineTo(vpX + rc.w * 0.06, vpY);
      ctx.lineTo(rc.w * 0.92, groundY + 12);
      ctx.lineTo(rc.w * 0.08, groundY + 12);
      ctx.closePath();
      ctx.fill();

      // Center road dashes
      ctx.strokeStyle = hexToRgbaSafe(rc.accent, 0.45);
      ctx.lineWidth = 2;
      ctx.setLineDash([10, 12]);
      ctx.beginPath();
      ctx.moveTo(vpX, vpY + 8);
      ctx.lineTo(rc.w * 0.5, groundY + 8);
      ctx.stroke();
      ctx.setLineDash([]);

      // Warm perspective streetlamps along both sides
      for (let i = 0; i < 4; i++) {
        const depth = (i + 1) / 4.2;
        const yBase = vpY + (groundY - vpY) * depth;
        const spread = rc.w * (0.09 + depth * 0.36);
        const poleH = stageH * (0.14 + depth * 0.34);
        for (const side of [-1, 1]) {
          const lx = vpX + side * spread;
          ctx.strokeStyle = rc.isLight ? 'rgba(41,37,36,0.45)' : 'rgba(148,163,184,0.45)';
          ctx.lineWidth = Math.max(1.5, 3 * depth);
          ctx.beginPath();
          ctx.moveTo(lx, yBase);
          ctx.lineTo(lx, yBase - poleH);
          ctx.lineTo(lx - side * 14 * depth, yBase - poleH);
          ctx.stroke();

          const lampX = lx - side * 14 * depth;
          const lampY = yBase - poleH + 3;
          const halo = ctx.createRadialGradient(lampX, lampY, 1, lampX, lampY, 38 * depth);
          halo.addColorStop(0, hexToRgbaSafe(rc.accent, 0.6));
          halo.addColorStop(1, hexToRgbaSafe(rc.accent, 0));
          ctx.fillStyle = halo;
          ctx.beginPath();
          ctx.arc(lampX, lampY, 38 * depth, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      break;
    }

    case 'harbor-port': {
      const seaY = groundY - stageH * 0.14;
      // Horizon water band + animated glints
      ctx.fillStyle = rc.isLight ? 'rgba(30,58,95,0.16)' : 'rgba(14,116,144,0.22)';
      ctx.fillRect(0, seaY, rc.w, groundY - seaY);
      ctx.strokeStyle = hexToRgbaSafe(rc.secondary, 0.35);
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 8; i++) {
        const wx = ((i * 137 + rc.t * 18) % (rc.w + 80)) - 40;
        const wy = seaY + 8 + (i % 3) * ((groundY - seaY) * 0.26);
        ctx.beginPath();
        ctx.moveTo(wx, wy);
        ctx.lineTo(wx + 28, wy);
        ctx.stroke();
      }
      // 2 distant gantry cranes
      for (const cxPos of [rc.w * 0.24 - pan * 16, rc.w * 0.72 - pan * 22]) {
        const ch = stageH * 0.56;
        ctx.strokeStyle = hexToRgbaSafe(rc.accent, rc.isLight ? 0.55 : 0.48);
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(cxPos - 18, seaY);
        ctx.lineTo(cxPos - 8, seaY - ch);
        ctx.lineTo(cxPos + 72, seaY - ch);
        ctx.moveTo(cxPos - 8, seaY - ch);
        ctx.lineTo(cxPos + 6, seaY);
        ctx.moveTo(cxPos + 46, seaY - ch);
        ctx.lineTo(cxPos + 46, seaY - ch * 0.45);
        ctx.stroke();
        ctx.fillStyle = hexToRgbaSafe(rc.secondary, 0.55);
        ctx.fillRect(cxPos + 30, seaY - ch * 0.45, 32, 16);
      }
      // Stacked colorful containers on dock
      const boxes = [
        { x: rc.w * 0.08, w: 46, h: 20, col: rc.accent },
        { x: rc.w * 0.08 + 50, w: 46, h: 20, col: rc.secondary },
        { x: rc.w * 0.08 + 22, w: 46, h: 20, col: rc.isLight ? '#57534E' : '#475569' },
      ];
      for (let i = 0; i < boxes.length; i++) {
        const b = boxes[i];
        const yOff = i === 2 ? 22 : 0;
        ctx.fillStyle = hexToRgbaSafe(b.col, 0.42);
        ctx.fillRect(b.x - pan * 28, groundY - b.h - yOff, b.w, b.h);
      }
      break;
    }

    case 'park-bench': {
      // Canopy trees in background
      for (const tree of [
        { x: rc.w * 0.18 - pan * 18, r: rc.u * 0.14, col: rc.isLight ? 'rgba(63,98,18,0.22)' : 'rgba(16,185,129,0.20)' },
        { x: rc.w * 0.82 - pan * 22, r: rc.u * 0.16, col: rc.isLight ? 'rgba(180,83,9,0.18)' : 'rgba(245,158,11,0.16)' },
      ]) {
        ctx.strokeStyle = rc.isLight ? 'rgba(68,64,60,0.42)' : 'rgba(100,116,139,0.45)';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(tree.x, groundY);
        ctx.lineTo(tree.x, groundY - tree.r * 1.9);
        ctx.stroke();
        ctx.fillStyle = tree.col;
        ctx.beginPath();
        ctx.arc(tree.x, groundY - tree.r * 2.1, tree.r, 0, Math.PI * 2);
        ctx.arc(tree.x - tree.r * 0.6, groundY - tree.r * 1.75, tree.r * 0.72, 0, Math.PI * 2);
        ctx.arc(tree.x + tree.r * 0.62, groundY - tree.r * 1.8, tree.r * 0.74, 0, Math.PI * 2);
        ctx.fill();
      }

      // Park bench centered behind characters
      const bw = Math.min(rc.w * 0.34, rc.u * 0.34);
      const bx = rc.w * 0.5 - bw * 0.5 - pan * 12;
      const by = groundY - 34;
      ctx.fillStyle = rc.isLight ? 'rgba(120,53,15,0.46)' : 'rgba(180,83,9,0.48)';
      traceRoundedRect(ctx, bx, by - 16, bw, 9, 3);
      ctx.fill();
      traceRoundedRect(ctx, bx, by - 3, bw, 9, 3);
      ctx.fill();
      traceRoundedRect(ctx, bx - 4, by + 11, bw + 8, 8, 3);
      ctx.fill();
      ctx.strokeStyle = rc.isLight ? 'rgba(28,25,23,0.5)' : 'rgba(148,163,184,0.5)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(bx + 12, by + 18);
      ctx.lineTo(bx + 12, groundY);
      ctx.moveTo(bx + bw - 12, by + 18);
      ctx.lineTo(bx + bw - 12, groundY);
      ctx.stroke();

      // Gently falling leaves
      ctx.fillStyle = hexToRgbaSafe(rc.accent, 0.55);
      for (let i = 0; i < 6; i++) {
        const lx = ((i * 127 + rc.t * 22) % rc.w);
        const ly = topY + ((i * 83 + rc.t * 34) % stageH);
        ctx.beginPath();
        ctx.ellipse(lx, ly, 5, 2.5, rc.t + i, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'classroom-study': {
      // Wide presentation chalkboard / library pinboard
      const boardW = Math.min(rc.w * 0.62, rc.u * 0.66);
      const boardH = stageH * 0.5;
      const bx = rc.w * 0.5 - boardW * 0.5 - pan * 10;
      const by = topY + stageH * 0.14;
      ctx.fillStyle = rc.isLight ? 'rgba(30,58,95,0.12)' : 'rgba(15,23,42,0.75)';
      ctx.strokeStyle = hexToRgbaSafe(rc.accent, 0.45);
      ctx.lineWidth = 2.5;
      traceRoundedRect(ctx, bx, by, boardW, boardH, 8);
      ctx.fill();
      ctx.stroke();
      // Pendant lamps hanging from top
      for (const px of [rc.w * 0.34, rc.w * 0.66]) {
        const sway = Math.sin(rc.t * 1.3 + px) * 3;
        ctx.strokeStyle = hexToRgbaSafe(rc.muted, 0.5);
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(px, topY);
        ctx.lineTo(px + sway, topY + stageH * 0.12);
        ctx.stroke();
        const halo = ctx.createRadialGradient(px + sway, topY + stageH * 0.15, 2, px + sway, topY + stageH * 0.22, 65);
        halo.addColorStop(0, hexToRgbaSafe(rc.accent, 0.36));
        halo.addColorStop(1, hexToRgbaSafe(rc.accent, 0));
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(px + sway, topY + stageH * 0.18, 65, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'starlit-hill': {
      const rand = createSeededRandom(77);
      // Twinkling starfield
      for (let i = 0; i < 36; i++) {
        const sx = rand() * rc.w;
        const sy = topY + rand() * stageH * 0.72;
        const twinkle = 0.35 + 0.65 * Math.abs(Math.sin(rc.t * (1.2 + rand() * 2) + i));
        ctx.fillStyle = hexToRgbaSafe(rc.isLight ? rc.secondary : '#F8FAFC', twinkle * 0.7);
        ctx.beginPath();
        ctx.arc(sx, sy, 1.2 + rand() * 1.6, 0, Math.PI * 2);
        ctx.fill();
      }
      // Glowing crescent / full moon
      const mx = rc.w * 0.72 - pan * 12;
      const my = topY + stageH * 0.24;
      const mGlow = ctx.createRadialGradient(mx, my, 4, mx, my, rc.u * 0.2);
      mGlow.addColorStop(0, hexToRgbaSafe(rc.accent, 0.45));
      mGlow.addColorStop(1, hexToRgbaSafe(rc.accent, 0));
      ctx.fillStyle = mGlow;
      ctx.beginPath();
      ctx.arc(mx, my, rc.u * 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = hexToRgbaSafe(rc.accent, 0.88);
      ctx.beginPath();
      ctx.arc(mx, my, Math.max(14, rc.u * 0.042), 0, Math.PI * 2);
      ctx.fill();

      // Rolling hill horizon
      ctx.fillStyle = rc.isLight ? 'rgba(30,58,95,0.16)' : 'rgba(15,23,42,0.85)';
      ctx.beginPath();
      ctx.moveTo(0, groundY + 6);
      ctx.quadraticCurveTo(rc.w * 0.35 - pan * 22, groundY - stageH * 0.26, rc.w * 0.7 - pan * 18, groundY - stageH * 0.08);
      ctx.quadraticCurveTo(rc.w * 0.88, groundY - stageH * 0.16, rc.w, groundY - stageH * 0.04);
      ctx.lineTo(rc.w, groundY + 10);
      ctx.closePath();
      ctx.fill();
      break;
    }

    case 'mountain-valley':
    default: {
      // Sun / Moon disc with soft atmospheric halo
      const sunX = rc.w * 0.56 - pan * 14;
      const sunY = topY + stageH * 0.28;
      const halo = ctx.createRadialGradient(sunX, sunY, 6, sunX, sunY, rc.u * 0.28);
      halo.addColorStop(0, hexToRgbaSafe(rc.accent, rc.isLight ? 0.36 : 0.34));
      halo.addColorStop(1, hexToRgbaSafe(rc.accent, 0));
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(sunX, sunY, rc.u * 0.28, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = hexToRgbaSafe(rc.accent, 0.78);
      ctx.beginPath();
      ctx.arc(sunX, sunY, Math.max(16, rc.u * 0.048), 0, Math.PI * 2);
      ctx.fill();

      // 3 parallax layered mountain ranges
      const ranges = [
        { amp: stageH * 0.44, speed: 10, seed: 1.2, col: rc.isLight ? 'rgba(30,58,95,0.12)' : 'rgba(51,65,85,0.34)' },
        { amp: stageH * 0.32, speed: 20, seed: 2.7, col: rc.isLight ? 'rgba(41,37,36,0.18)' : 'rgba(30,41,59,0.56)' },
        { amp: stageH * 0.20, speed: 32, seed: 4.1, col: rc.isLight ? 'rgba(28,25,23,0.24)' : 'rgba(15,23,42,0.82)' },
      ];
      for (const r of ranges) {
        ctx.fillStyle = r.col;
        ctx.beginPath();
        ctx.moveTo(-40, groundY + 6);
        const steps = 10;
        for (let i = 0; i <= steps; i++) {
          const fx = i / steps;
          const x = -40 + fx * (rc.w + 80) - pan * r.speed;
          const ridge = Math.sin(fx * Math.PI * 2.4 + r.seed) * 0.5 + 0.5;
          const peak = Math.sin(fx * Math.PI * 5.2 + r.seed * 1.9) * 0.22;
          const y = groundY - r.amp * clamp01(ridge + peak);
          ctx.lineTo(x, y);
        }
        ctx.lineTo(rc.w + 40, groundY + 6);
        ctx.closePath();
        ctx.fill();
      }
      break;
    }
  }

  // Clean architectural horizon ground plane that fades gently into the bottom caption safe zone
  const groundFade = ctx.createLinearGradient(0, groundY - 2, 0, groundY + rc.h * 0.11);
  groundFade.addColorStop(0, hexToRgbaSafe(rc.ink, rc.isLight ? 0.16 : 0.18));
  groundFade.addColorStop(0.28, hexToRgbaSafe(rc.ink, rc.isLight ? 0.05 : 0.06));
  groundFade.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = groundFade;
  ctx.fillRect(0, groundY - 2, rc.w, rc.h * 0.11);

  ctx.strokeStyle = hexToRgbaSafe(rc.ink, rc.isLight ? 0.24 : 0.22);
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(rc.w * 0.08, groundY);
  ctx.lineTo(rc.w * 0.92, groundY);
  ctx.stroke();

  ctx.restore();
}
