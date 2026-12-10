import { midiToFreq } from './audioStyles';
import type {
  CustomMusicLeadInstrument,
  CustomMusicPadInstrument,
  CustomMusicPercussionStyle,
  CustomMusicScore,
  CustomMusicSection,
} from '../types/vibe';

export const LEAD_INSTRUMENT_LABELS: Record<CustomMusicLeadInstrument, string> = {
  'felt-piano': '弱音毡槌钢琴',
  handpan: '空灵手碟',
  harp: '立体声竖琴',
  'cello-solo': '独奏大提琴',
  'music-box': '八音盒清铃',
  marimba: '温暖马林巴',
  'warm-synth': '模拟合成主音',
  'flute-pad': '气声竹笛/长笛',
};

export const PAD_INSTRUMENT_LABELS: Record<CustomMusicPadInstrument, string> = {
  strings: '温暖弦乐群',
  'warm-brass': '史诗铜管铺底',
  'glass-choir': '圣殿空灵和声',
  'organ-breath': '管风琴呼吸长音',
};

export const PERCUSSION_LABELS: Record<CustomMusicPercussionStyle, string> = {
  none: '静默留白',
  heartbeat: '低频心跳脉动',
  clockwork: '精密机械滴答',
  'cinematic-tom': '电影定音鼓',
  'soft-brush': '轻柔爵士刷鼓',
  pulse: '电子推进底鼓',
};

const VALID_LEADS = new Set<CustomMusicLeadInstrument>(
  Object.keys(LEAD_INSTRUMENT_LABELS) as CustomMusicLeadInstrument[]
);
const VALID_PADS = new Set<CustomMusicPadInstrument>(
  Object.keys(PAD_INSTRUMENT_LABELS) as CustomMusicPadInstrument[]
);
const VALID_PERC = new Set<CustomMusicPercussionStyle>(
  Object.keys(PERCUSSION_LABELS) as CustomMusicPercussionStyle[]
);

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function sanitizeNumberArray(
  arr: unknown,
  fallback: number[],
  min: number,
  max: number
): number[] {
  if (!Array.isArray(arr) || arr.length === 0) return fallback;
  const cleaned = arr
    .map((v) => Math.round(Number(v)))
    .filter((v) => Number.isFinite(v))
    .map((v) => clamp(v, min, max));
  return cleaned.length > 0 ? cleaned : fallback;
}

/**
 * Deterministically validates & normalizes an AI-composed CustomMusicScore
 * so every project plays an original, harmonically clean multi-movement score
 * without ever crashing WebAudio or falling back to a single fixed preset.
 */
export function normalizeCustomMusicScore(
  raw: Partial<CustomMusicScore> | null | undefined,
  sceneCount: number,
  fallbackBpm = 100
): CustomMusicScore | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const totalScenes = Math.max(1, sceneCount);

  const rootMidi = Number.isFinite(Number(raw.rootMidi))
    ? clamp(Math.round(Number(raw.rootMidi)), 48, 67)
    : 60;

  const rawScale = sanitizeNumberArray(
    raw.scaleIntervals,
    [0, 2, 4, 7, 9, 12, 14, 16],
    0,
    24
  );
  const scaleIntervals = Array.from(new Set(rawScale)).sort((a, b) => a - b);
  const finalScale = scaleIntervals.length >= 5 ? scaleIntervals : [0, 2, 4, 7, 9, 12, 14, 16];

  const leadInstrument: CustomMusicLeadInstrument = VALID_LEADS.has(
    raw.leadInstrument as CustomMusicLeadInstrument
  )
    ? (raw.leadInstrument as CustomMusicLeadInstrument)
    : 'felt-piano';

  const padInstrument: CustomMusicPadInstrument = VALID_PADS.has(
    raw.padInstrument as CustomMusicPadInstrument
  )
    ? (raw.padInstrument as CustomMusicPadInstrument)
    : 'strings';

  const vocalVowel: 'ooh' | 'ah' | 'mm' =
    raw.vocalVowel === 'ah' || raw.vocalVowel === 'mm' || raw.vocalVowel === 'ooh'
      ? raw.vocalVowel
      : 'ooh';

  const bpm = Number.isFinite(Number(raw.bpm))
    ? clamp(Math.round(Number(raw.bpm)), 72, 140)
    : clamp(Math.round(fallbackBpm), 72, 140);

  const reverbDecaySec = Number.isFinite(Number(raw.reverbDecaySec))
    ? clamp(Number(raw.reverbDecaySec), 1.0, 3.6)
    : 2.2;

  const rawSections = Array.isArray(raw.sections) ? raw.sections : [];
  const normalizedSections: CustomMusicSection[] = rawSections
    .slice(0, 6)
    .map((sec, idx): CustomMusicSection => {
      const start = Number.isFinite(Number(sec?.startSceneIndex))
        ? clamp(Math.round(Number(sec.startSceneIndex)), 0, totalScenes - 1)
        : Math.floor((idx * totalScenes) / Math.max(1, rawSections.length));
      const end = Number.isFinite(Number(sec?.endSceneIndex))
        ? clamp(Math.round(Number(sec.endSceneIndex)), start, totalScenes - 1)
        : Math.min(totalScenes - 1, Math.floor(((idx + 1) * totalScenes) / Math.max(1, rawSections.length)) - 1);

      const chordsRaw = Array.isArray(sec?.chords) ? sec.chords : [];
      const chords: number[][] = chordsRaw
        .filter((c) => Array.isArray(c) && c.length >= 2)
        .map((c) => sanitizeNumberArray(c, [0, 7, 12], -12, 24).slice(0, 5));
      const safeChords =
        chords.length > 0
          ? chords
          : [
              [0, 7, 12, 14],
              [-3, 4, 9, 12],
              [-5, 2, 7, 11],
              [0, 7, 12, 16],
            ];

      const melodyPattern = sanitizeNumberArray(
        sec?.melodyPattern,
        [0, -1, 2, 4, -1, 5, 4, 2],
        -1,
        finalScale.length - 1
      ).slice(0, 16);

      const bassPattern = sanitizeNumberArray(
        sec?.bassPattern,
        [0, -1, -1, -1, 0, -1, 7, -1],
        -12,
        12
      ).slice(0, 16);

      const perc: CustomMusicPercussionStyle = VALID_PERC.has(
        sec?.percussionStyle as CustomMusicPercussionStyle
      )
        ? (sec.percussionStyle as CustomMusicPercussionStyle)
        : 'soft-brush';

      return {
        name: String(sec?.name || `乐章 ${idx + 1}`).trim().slice(0, 20),
        startSceneIndex: start,
        endSceneIndex: Math.max(start, end),
        chords: safeChords,
        melodyPattern,
        bassPattern,
        arpeggioDensity: Number.isFinite(Number(sec?.arpeggioDensity))
          ? clamp(Number(sec.arpeggioDensity), 0, 1)
          : 0.5,
        percussionStyle: perc,
        energy: Number.isFinite(Number(sec?.energy))
          ? clamp(Number(sec.energy), 0.15, 1)
          : 0.65,
        hushDrop: Boolean(sec?.hushDrop),
      };
    });

  if (normalizedSections.length === 0) return undefined;

  // Ensure continuous scene coverage from 0 to totalScenes - 1
  normalizedSections.sort((a, b) => a.startSceneIndex - b.startSceneIndex);
  normalizedSections[0].startSceneIndex = 0;
  for (let i = 0; i < normalizedSections.length - 1; i++) {
    const nextStart = Math.max(
      normalizedSections[i].startSceneIndex + 1,
      Math.min(totalScenes - 1, normalizedSections[i + 1].startSceneIndex)
    );
    normalizedSections[i].endSceneIndex = nextStart - 1;
    normalizedSections[i + 1].startSceneIndex = nextStart;
  }
  normalizedSections[normalizedSections.length - 1].endSceneIndex = totalScenes - 1;

  return {
    title: String(raw.title || 'AI 原创主题配乐').trim().slice(0, 32),
    composerNote: String(raw.composerNote || '根据本片分镜情绪曲线全新编排的多乐章原创乐谱')
      .trim()
      .slice(0, 90),
    keyName: String(raw.keyName || 'C Major').trim().slice(0, 24),
    rootMidi,
    scaleIntervals: finalScale,
    bpm,
    leadInstrument,
    padInstrument,
    vocalVowel,
    reverbDecaySec,
    sections: normalizedSections,
  };
}

export interface ResolvedScoreStep {
  section: CustomMusicSection;
  chordFreqs: number[];
  rootFreq: number;
  subFreq: number;
  melodyFreq: number | null;
  arpFreq: number | null;
  bassFreq: number | null;
}

export function resolveSectionForScene(
  score: CustomMusicScore,
  sceneIndex: number
): CustomMusicSection {
  const found = score.sections.find(
    (s) => sceneIndex >= s.startSceneIndex && sceneIndex <= s.endSceneIndex
  );
  return found ?? score.sections[score.sections.length - 1];
}

/**
 * Resolves exact harmonic pitches for a given scene and eighth-note step
 * from an AI-composed CustomMusicScore.
 */
export function resolveCustomScoreStep(
  score: CustomMusicScore,
  sceneIndex: number,
  stepIndex: number
): ResolvedScoreStep {
  const section = resolveSectionForScene(score, sceneIndex);
  const localSceneOffset = Math.max(0, sceneIndex - section.startSceneIndex);
  const chordIdx = (localSceneOffset + Math.floor(stepIndex / 8)) % section.chords.length;
  const chordOffsets = section.chords[chordIdx] ?? [0, 7, 12];
  const chordRootMidi = score.rootMidi + (chordOffsets[0] ?? 0);

  const chordFreqs = chordOffsets.map((semi) => midiToFreq(score.rootMidi + semi));
  const rootFreq = midiToFreq(chordRootMidi);
  const subFreq = midiToFreq(Math.max(32, chordRootMidi - 24));

  const melStep = section.melodyPattern[stepIndex % section.melodyPattern.length];
  let melodyFreq: number | null = null;
  if (typeof melStep === 'number' && melStep >= 0) {
    const interval = score.scaleIntervals[melStep % score.scaleIntervals.length] ?? 0;
    // Gently shift melody into the bright register above the chord pad
    melodyFreq = midiToFreq(score.rootMidi + interval + (score.rootMidi < 56 ? 12 : 0));
  }

  let arpFreq: number | null = null;
  if (section.arpeggioDensity > 0.15) {
    const stride = section.arpeggioDensity > 0.72 ? 1 : section.arpeggioDensity > 0.4 ? 2 : 4;
    if (stepIndex % stride === 0) {
      const deg = (stepIndex + localSceneOffset * 2) % score.scaleIntervals.length;
      arpFreq = midiToFreq(score.rootMidi + score.scaleIntervals[deg] + 12);
    }
  }

  const bassStep = section.bassPattern[stepIndex % section.bassPattern.length];
  const bassFreq =
    typeof bassStep === 'number' && bassStep >= 0
      ? midiToFreq(Math.max(36, chordRootMidi - 12 + bassStep))
      : null;

  return {
    section,
    chordFreqs,
    rootFreq,
    subFreq,
    melodyFreq,
    arpFreq,
    bassFreq,
  };
}

export function formatScoreSummary(score: CustomMusicScore): string {
  const lead = LEAD_INSTRUMENT_LABELS[score.leadInstrument] || score.leadInstrument;
  const pad = PAD_INSTRUMENT_LABELS[score.padInstrument] || score.padInstrument;
  return `${score.title} · ${score.keyName} · ${score.bpm} BPM · ${lead} × ${pad}（${score.sections.length} 个独立乐章）`;
}
