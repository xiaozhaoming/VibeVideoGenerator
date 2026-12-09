import type { AudioStyleId, SceneAudioMode, SceneRole, StyleThemeId } from '../types/vibe';

export type VocalVowel = 'ooh' | 'ah' | 'mm';

export interface AudioStylePreset {
  id: AudioStyleId;
  name: string;
  subtitle: string;
  instruments: string;
  foleyStyle: string;
  vocalVowel: VocalVowel;
  recommendedBpm: number;
  baseRootMidi: number;
  scaleIntervals: number[]; // Semitones above chord root
  chordProgression: number[]; // Semitone offsets per scene index
  reverbMix: number;
  reverbDecaySec: number;
  subdivision: 1 | 2; // 1 = quarter notes, 2 = eighth notes
}

export const AUDIO_STYLE_PRESETS: Record<AudioStyleId, AudioStylePreset> = {
  'monument-valley': {
    id: 'monument-valley',
    name: '纪念碑谷 · 圣殿合奏',
    subtitle: '手碟/竖琴立体拨弦、温暖弦乐铺底与空灵无字人声吟唱 (Ooh)',
    instruments: 'Handpan · Harp · Strings · Vocal Ooh',
    foleyStyle: '石块旋转 · 空灵钟鸣',
    vocalVowel: 'ooh',
    recommendedBpm: 96,
    baseRootMidi: 62, // D4 (classic Monument Valley D Lydian/Pentatonic warmth)
    scaleIntervals: [0, 2, 4, 7, 9, 12, 14, 16], // Major pentatonic across 1.5 octaves
    chordProgression: [0, -3, -5, -7, 2, 0], // I -> vi -> V -> IV -> II -> I
    reverbMix: 0.44,
    reverbDecaySec: 2.5,
    subdivision: 2,
  },
  'prometheus-epic': {
    id: 'prometheus-epic',
    name: '黑金史诗 · 交响星图',
    subtitle: '史诗铜管号角、定音鼓、精密腕表滴答与大教堂人声咏叹 (Ah)',
    instruments: 'Brass · Timpani · Strings · Choir Ah',
    foleyStyle: '机械棘轮 · 史诗铜锣',
    vocalVowel: 'ah',
    recommendedBpm: 112,
    baseRootMidi: 50, // D3 minor/epic anchor
    scaleIntervals: [0, 2, 3, 7, 10, 12, 14, 15], // Dorian/minor heroic palette
    chordProgression: [0, 3, -2, 5, -4, 0],
    reverbMix: 0.38,
    reverbDecaySec: 2.2,
    subdivision: 2,
  },
  'minimal-glass': {
    id: 'minimal-glass',
    name: '数理极简 · 室内乐诗',
    subtitle: '弱音三角钢琴、大提琴弦乐长音、玻璃泛音与轻柔闭口哼鸣 (Mm)',
    instruments: 'Felt Piano · Cello · Harp · Vocal Mm',
    foleyStyle: '晶振泛音 · 轻柔翻页',
    vocalVowel: 'mm',
    recommendedBpm: 104,
    baseRootMidi: 60, // C4 Lydian brightness
    scaleIntervals: [0, 2, 4, 6, 7, 9, 11, 12], // Lydian contemplative mode
    chordProgression: [0, 5, 7, 4, 2, 0],
    reverbMix: 0.36,
    reverbDecaySec: 2.0,
    subdivision: 2,
  },
  'kinetic-synth': {
    id: 'kinetic-synth',
    name: '高能电子 · 空间脉冲',
    subtitle: '深沉合成脉冲低音、竖琴切分拨弦与飘渺雾化人声铺底 (Ooh)',
    instruments: 'FM Pluck · Sub Kick · Pad · Vocal Ooh',
    foleyStyle: '气压扫频 · 卡点冲击',
    vocalVowel: 'ooh',
    recommendedBpm: 122,
    baseRootMidi: 57, // A3 electronic minor pentatonic
    scaleIntervals: [0, 3, 5, 7, 10, 12, 15, 19],
    chordProgression: [0, 5, 3, 7, -2, 0],
    reverbMix: 0.28,
    reverbDecaySec: 1.5,
    subdivision: 2,
  },
};

export const AUDIO_STYLE_LIST: AudioStylePreset[] = [
  AUDIO_STYLE_PRESETS['monument-valley'],
  AUDIO_STYLE_PRESETS['prometheus-epic'],
  AUDIO_STYLE_PRESETS['minimal-glass'],
  AUDIO_STYLE_PRESETS['kinetic-synth'],
];

export interface FormantBand {
  freq: number;
  q: number;
  gain: number;
}

export function getVocalFormants(vowel: VocalVowel): FormantBand[] {
  switch (vowel) {
    case 'ah':
      return [
        { freq: 710, q: 5.2, gain: 0.9 },
        { freq: 1120, q: 6.5, gain: 0.62 },
        { freq: 2550, q: 8.0, gain: 0.24 },
      ];
    case 'mm':
      return [
        { freq: 260, q: 4.8, gain: 1.0 },
        { freq: 960, q: 7.0, gain: 0.34 },
        { freq: 2200, q: 8.5, gain: 0.14 },
      ];
    case 'ooh':
    default:
      return [
        { freq: 320, q: 5.0, gain: 1.0 },
        { freq: 790, q: 6.5, gain: 0.45 },
        { freq: 2450, q: 8.5, gain: 0.18 },
      ];
  }
}

export function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export interface SceneHarmony {
  rootMidi: number;
  rootFreq: number;
  subFreq: number;
  scaleFreqs: number[];
  padFreqs: number[];
}

export function getChordScaleForScene(
  styleId: AudioStyleId,
  sceneIndex: number,
  role: SceneRole,
  audioMode: SceneAudioMode = 'normal'
): SceneHarmony {
  const preset = AUDIO_STYLE_PRESETS[styleId] ?? AUDIO_STYLE_PRESETS['monument-valley'];
  const idx = Math.max(0, sceneIndex);
  const progOffset = preset.chordProgression[idx % preset.chordProgression.length] ?? 0;

  const rootMidi = preset.baseRootMidi + progOffset;
  const effectiveIntervals =
    audioMode === 'sunrise-major'
      ? [0, 2, 4, 7, 9, 12, 14, 16]
      : preset.scaleIntervals;
  const scaleFreqs = effectiveIntervals.map((interval) =>
    midiToFreq(rootMidi + interval)
  );

  // Open fifth + ninth / major-9th voicing avoids muddy thirds; sunrise-major lifts cleanly
  const padIntervals =
    audioMode === 'sunrise-major'
      ? [0, 7, 12, 16, 19]
      : audioMode === 'hush'
        ? [0, 7, 12]
        : styleId === 'prometheus-epic'
          ? [0, 7, 12, 14]
          : [0, 7, 11, 14];
  const octaveLift = role === 'outro' || audioMode === 'sunrise-major' ? 12 : 0;
  const padFreqs = padIntervals.map((iv) => midiToFreq(rootMidi - 12 + iv + octaveLift));

  return {
    rootMidi,
    rootFreq: midiToFreq(rootMidi),
    subFreq: midiToFreq(rootMidi - 24),
    scaleFreqs,
    padFreqs,
  };
}

export function getEffectiveStepDurationSec(
  baseBpm: number,
  subdivision: 1 | 2,
  tempoScale = 1,
  audioMode: SceneAudioMode = 'normal',
  localProgress = 0
): number {
  const clampedBpm = Math.max(40, Math.min(180, baseBpm || 100));
  const clampedScale = Math.max(0.7, Math.min(1.5, tempoScale || 1));
  const accelBoost =
    audioMode === 'accelerando' ? 1 + Math.max(0, Math.min(1, localProgress)) * 0.45 : 1;
  return 60 / (clampedBpm * clampedScale * accelBoost) / subdivision;
}

export function getRecommendedAudioStyleForTheme(themeId: StyleThemeId): AudioStyleId {
  switch (themeId) {
    case 'obsidian-gold':
      return 'prometheus-epic';
    case 'cyan-blueprint':
      return 'minimal-glass';
    case 'editorial-paper':
      return 'monument-valley';
    case 'kinetic-pulse':
      return 'kinetic-synth';
    case 'dark-math':
    default:
      return 'monument-valley';
  }
}

export function computeAuditionSceneEvents(
  styleId: AudioStyleId,
  bpm: number,
  durationSec = 8
): {
  totalSteps: number;
  stepDurationSec: number;
  transitionTimesSec: number[];
} {
  const preset = AUDIO_STYLE_PRESETS[styleId] ?? AUDIO_STYLE_PRESETS['monument-valley'];
  const effectiveBpm = Math.max(60, Math.min(160, bpm || preset.recommendedBpm));
  const stepDurationSec = 60 / effectiveBpm / preset.subdivision;
  const totalSteps = Math.max(1, Math.floor(durationSec / stepDurationSec));
  return {
    totalSteps,
    stepDurationSec,
    transitionTimesSec: [0.05, durationSec * 0.5],
  };
}
