import type {
  BeatMapCue,
  BeatMapData,
  PacingArc,
  SceneAudioMode,
  VibeProject,
  VibeScene,
} from '../types/vibe';

export interface DurationPreset {
  sec: number;
  label: string;
  toleranceSec: number;
  recommendedScenes: number;
}

export const MIN_TARGET_DURATION_SEC = 30;
export const MAX_TARGET_DURATION_SEC = 300; // 5 minutes max

export const DURATION_PRESETS: DurationPreset[] = [
  { sec: 30, label: '30秒', toleranceSec: 5, recommendedScenes: 6 },
  { sec: 60, label: '1分钟', toleranceSec: 10, recommendedScenes: 10 },
  { sec: 120, label: '2分钟', toleranceSec: 15, recommendedScenes: 14 },
  { sec: 180, label: '3分钟', toleranceSec: 20, recommendedScenes: 18 },
  { sec: 300, label: '5分钟', toleranceSec: 30, recommendedScenes: 22 },
];

export const PACING_ARC_OPTIONS: Array<{
  id: PacingArc;
  label: string;
  hint: string;
}> = [
  { id: 'auto', label: '自动编排', hint: '导演按主题、信息密度和情绪目标决定节奏' },
  { id: 'classic-arc', label: '起承转合', hint: '可选配方：开篇定锚、中段推进、转折与收束' },
  { id: 'steady-deep', label: '稳态深挖', hint: '可选配方：从容展开复杂概念' },
  { id: 'fast-kinetic', label: '高频卡点', hint: '可选配方：短镜头与高密度节奏' },
];

export function clampTargetDurationSec(rawSec: number): number {
  const n = Number(rawSec);
  if (!Number.isFinite(n)) return 60;
  return Math.max(MIN_TARGET_DURATION_SEC, Math.min(MAX_TARGET_DURATION_SEC, Math.round(n)));
}

/**
 * Computes allowed tolerance around target duration:
 * 30s -> ±5s, 60s -> ±10s, 120s -> ±15s, 180s -> ±20s, 300s -> ±30s.
 */
export function getDurationToleranceSec(targetDurationSec: number): number {
  const sec = clampTargetDurationSec(targetDurationSec);
  if (sec <= 30) return 5;
  if (sec <= 60) return Math.round(5 + ((sec - 30) / 30) * 5);
  if (sec <= 180) return Math.round(10 + ((sec - 60) / 120) * 10);
  return Math.round(20 + ((sec - 180) / 120) * 10);
}

/**
 * Fit a content-authored shot list to the requested delivery duration without
 * imposing a shot-count target or snapping cuts to musical bars. Relative timing
 * is preserved when scaling is necessary; a list already within tolerance is
 * left exactly as authored.
 */
export function fitSceneDurationsToTarget(
  scenes: VibeScene[],
  targetDurationSec: number,
  toleranceSec = getDurationToleranceSec(targetDurationSec)
): VibeScene[] {
  if (scenes.length === 0) return scenes;
  const target = clampTargetDurationSec(targetDurationSec);
  const validDurations = scenes.every(scene => Number.isFinite(scene.durationSec) && scene.durationSec > 0);
  const weights = scenes.map(scene => Number.isFinite(scene.durationSec) && scene.durationSec > 0 ? scene.durationSec : 1);
  const totalWeight = weights.reduce((sum, duration) => sum + duration, 0);
  if (validDurations && totalWeight >= target - toleranceSec && totalWeight <= target + toleranceSec) return scenes;
  const fitted: VibeScene[] = [];
  let remainingDuration = target;
  let remainingWeight = totalWeight;
  const minimumStep = Math.min(0.000001, target / (scenes.length * 2));
  for (let index = 0; index < scenes.length; index++) {
    let durationSec: number;
    if (index === scenes.length - 1) {
      durationSec = remainingDuration;
    } else {
      const raw = remainingDuration * weights[index] / remainingWeight;
      const rounded = Number(raw.toFixed(6));
      const maxForCurrent = remainingDuration - minimumStep * (scenes.length - index - 1);
      durationSec = Math.max(minimumStep, Math.min(maxForCurrent, rounded));
      remainingDuration -= durationSec;
      remainingWeight -= weights[index];
    }
    fitted.push({ ...scenes[index], durationSec: Number(durationSec.toFixed(6)) });
  }
  return fitted;
}

export function recommendSceneCountForDuration(  targetDurationSec: number,
  pacingArc: PacingArc = 'classic-arc'
): number {
  const sec = clampTargetDurationSec(targetDurationSec);
  const avgSceneSec =
    pacingArc === 'fast-kinetic'
      ? Math.max(4.4, sec / 18)
      : pacingArc === 'steady-deep'
        ? Math.max(7.5, sec / 16)
        : sec <= 45
          ? 5.0
          : sec <= 90
            ? 6.4
            : Math.max(8.5, sec / 17);
  const rawCount = Math.round(sec / avgSceneSec);
  const minCount = sec <= 40 ? 5 : 6;
  const maxCount = 18;
  return Math.max(minCount, Math.min(maxCount, rawCount));
}

export function getSceneBarDurationSec(
  baseBpm: number,
  tempoScale = 1,
  beatsPerBar = 4
): number {
  const safeBpm = Math.max(45, Math.min(180, baseBpm || 100));
  const safeScale = Math.max(0.7, Math.min(1.5, tempoScale || 1));
  return (60 / (safeBpm * safeScale)) * Math.max(2, beatsPerBar);
}

/**
 * Step 3 of the Audio-Visual workflow:
 * Quantizes each scene's duration to integer musical bars (taking tempoScale into account)
 * and, when targetDurationSec is specified, distributes bars cleanly so total video duration
 * hits [targetDurationSec - tolerance, targetDurationSec + tolerance].
 * If customBeatTimesSec has downbeats/beats, snaps cumulative cuts near real audio beats.
 */
export function quantizeScenesToBeatMap(
  scenes: VibeScene[],
  baseBpm: number,
  options?: {
    targetDurationSec?: number;
    toleranceSec?: number;
    customBeatTimesSec?: number[];
  }
): VibeScene[] {
  if (!scenes.length) return scenes;

  const targetSec =
    options?.targetDurationSec !== undefined
      ? clampTargetDurationSec(options.targetDurationSec)
      : undefined;
  const toleranceSec =
    options?.toleranceSec ??
    (targetSec !== undefined ? getDurationToleranceSec(targetSec) : 0);

  // If custom BGM beat timestamps are supplied and no fixed target override forces bar grid,
  // or even with target, first compute ideal per-scene bar durations.
  const sceneBars = scenes.map((scene) => {
    const barDur = getSceneBarDurationSec(baseBpm, scene.tempoScale ?? 1, 4);
    const desired = Math.max(2.0, Number(scene.durationSec) || 5.0);
    const bars = Math.max(1, Math.round(desired / barDur));
    return { scene, barDur, bars };
  });

  if (targetSec !== undefined) {
    const minTotal = Math.max(15, targetSec - toleranceSec);
    const maxTotal = targetSec + toleranceSec;

    const currentTotal = () => sceneBars.reduce((sum, item) => sum + item.bars * item.barDur, 0);

    // First proportionally rescale bars if far away from target duration
    const initialTotal = Math.max(1, currentTotal());
    if (initialTotal < minTotal || initialTotal > maxTotal) {
      const ratio = targetSec / initialTotal;
      for (const item of sceneBars) {
        item.bars = Math.max(1, Math.round(item.bars * ratio));
      }
    }

    // Fine-tune by adding or removing 1 bar on longest/interior scenes until within tolerance
    let guard = 0;
    while (currentTotal() < minTotal && guard < 120) {
      guard += 1;
      // Prefer extending core/analogy scenes first, keeping pacing balanced
      let candidate = sceneBars[0];
      let shortestDur = Infinity;
      for (let i = 0; i < sceneBars.length; i++) {
        const it = sceneBars[i];
        const weight = it.scene.role === 'hook' ? 1.25 : it.scene.role === 'outro' ? 1.15 : 1.0;
        const score = it.bars * it.barDur * weight;
        if (score < shortestDur) {
          shortestDur = score;
          candidate = it;
        }
      }
      candidate.bars += 1;
    }

    guard = 0;
    while (currentTotal() > maxTotal && guard < 120) {
      guard += 1;
      let candidate: (typeof sceneBars)[number] | null = null;
      let longestDur = -Infinity;
      for (const it of sceneBars) {
        if (it.bars <= 1) continue;
        const dur = it.bars * it.barDur;
        if (dur > longestDur) {
          longestDur = dur;
          candidate = it;
        }
      }
      if (!candidate) break;
      candidate.bars -= 1;
    }
  }

  const customBeats = options?.customBeatTimesSec;
  if (customBeats && customBeats.length > 4) {
    let cursor = 0;
    return sceneBars.map((item, idx) => {
      const rawDur = item.bars * item.barDur;
      if (idx === sceneBars.length - 1) {
        const dur = Math.max(2, Number(rawDur.toFixed(2)));
        return { ...item.scene, durationSec: dur };
      }
      const idealCut = cursor + rawDur;
      const snappedCut = findNearestTimestamp(customBeats, idealCut, item.barDur * 0.45);
      const snappedDur = Math.max(2, Number((snappedCut - cursor).toFixed(2)));
      cursor += snappedDur;
      return { ...item.scene, durationSec: snappedDur };
    });
  }

  return sceneBars.map((item) => ({
    ...item.scene,
    durationSec: Number(Math.max(2, item.bars * item.barDur).toFixed(2)),
  }));
}

function findNearestTimestamp(sortedTimes: number[], target: number, maxDelta: number): number {
  let best = target;
  let bestDist = maxDelta;
  for (const t of sortedTimes) {
    const d = Math.abs(t - target);
    if (d <= bestDist) {
      bestDist = d;
      best = t;
    }
    if (t > target + maxDelta) break;
  }
  return best;
}

/**
 * Step 2 of the Audio-Visual workflow:
 * Builds a single deterministic Beat & Cue Map shared by Web Audio playback,
 * offline MP4 export, and Canvas frame rendering (`getBeatPulseFromMap`).
 */
export function buildProjectBeatMap(
  project: Pick<VibeProject, 'scenes' | 'bpm' | 'customBeatTimesSec'>
): BeatMapData {
  const scenes = project.scenes;
  const totalDurationSec = scenes.reduce((s, sc) => s + Math.max(1, Number(sc.durationSec) || 0), 0);
  const customBeats = project.customBeatTimesSec;

  if (customBeats && customBeats.length > 2) {
    const beatTimesSec = customBeats.filter((t) => t >= 0 && t <= totalDurationSec + 0.1);
    const barBoundariesSec: number[] = [];
    const cues: BeatMapCue[] = [];

    let sceneCursor = 0;
    let sceneIdx = 0;
    const sceneStarts = scenes.map((sc) => {
      const st = sceneCursor;
      sceneCursor += Math.max(1, sc.durationSec);
      return st;
    });

    beatTimesSec.forEach((timeSec, idx) => {
      while (sceneIdx + 1 < sceneStarts.length && timeSec >= sceneStarts[sceneIdx + 1] - 0.05) {
        sceneIdx += 1;
      }
      const isDownbeat = idx % 4 === 0;
      if (isDownbeat) barBoundariesSec.push(timeSec);
      const isSceneCut = Math.abs(timeSec - (sceneStarts[sceneIdx] ?? 0)) < 0.08;
      cues.push({
        timeSec,
        barIndex: Math.floor(idx / 4),
        beatInBar: idx % 4,
        sceneIndex: sceneIdx,
        isDownbeat,
        isSceneCut,
        audioMode: scenes[sceneIdx]?.audioMode ?? 'normal',
      });
    });

    return {
      totalDurationSec,
      beatTimesSec,
      barBoundariesSec,
      cues,
      totalBars: Math.max(1, barBoundariesSec.length),
      source: 'custom-audio',
    };
  }

  const baseBpm = Math.max(45, Math.min(180, project.bpm || 100));
  const beatTimesSec: number[] = [];
  const barBoundariesSec: number[] = [];
  const cues: BeatMapCue[] = [];

  let globalTime = 0;
  let globalBarIndex = 0;

  for (let sIdx = 0; sIdx < scenes.length; sIdx++) {
    const sc = scenes[sIdx];
    const dur = Math.max(1, Number(sc.durationSec) || 4);
    const sceneEnd = globalTime + dur;
    const audioMode: SceneAudioMode = sc.audioMode ?? 'normal';
    const tempoScale = Math.max(0.7, Math.min(1.5, sc.tempoScale ?? 1));

    let localCursor = 0;
    let beatCount = 0;
    while (localCursor < dur - 0.08) {
      const localProgress = localCursor / dur;
      const accelBoost = audioMode === 'accelerando' ? 1 + localProgress * 0.45 : 1;
      const beatDur = 60 / (baseBpm * tempoScale * accelBoost);
      const tSec = Number((globalTime + localCursor).toFixed(4));
      const beatInBar = beatCount % 4;
      const isDownbeat = beatInBar === 0;
      if (isDownbeat) {
        barBoundariesSec.push(tSec);
      }
      beatTimesSec.push(tSec);
      cues.push({
        timeSec: tSec,
        barIndex: globalBarIndex,
        beatInBar,
        sceneIndex: sIdx,
        isDownbeat,
        isSceneCut: beatCount === 0,
        audioMode,
      });

      if (beatInBar === 3) {
        globalBarIndex += 1;
      }
      beatCount += 1;
      localCursor += Math.max(0.18, beatDur);
    }

    if (beatCount % 4 !== 0) {
      globalBarIndex += 1;
    }
    globalTime = sceneEnd;
  }

  return {
    totalDurationSec,
    beatTimesSec,
    barBoundariesSec,
    cues,
    totalBars: Math.max(1, barBoundariesSec.length),
    source: 'synthesized',
  };
}

/**
 * Frame-accurate visual beat pulse [0..1] derived from the shared Beat & Cue Map.
 * Reacts to tempoScale, accelerando, hush (muted pulse), and custom BGM onsets!
 */
export function getBeatPulseFromMap(
  beatMap: BeatMapData,
  timeSec: number,
  fallbackBpm = 100
): number {
  const beats = beatMap.beatTimesSec;
  if (!beats.length) {
    const beatDur = 60 / Math.max(40, fallbackBpm);
    const phase = (timeSec % beatDur) / beatDur;
    return Math.pow(1 - phase, 3);
  }

  // Binary search for latest beat <= timeSec
  let lo = 0;
  let hi = beats.length - 1;
  let idx = 0;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (beats[mid] <= timeSec) {
      idx = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }

  const currentBeat = beats[idx] ?? 0;
  if (timeSec < currentBeat) return 0;

  const cue = beatMap.cues[idx];
  if (cue?.audioMode === 'hush') {
    return 0.08;
  }

  const nextBeat = beats[idx + 1] ?? currentBeat + 60 / Math.max(45, fallbackBpm);
  const span = Math.max(0.15, Math.min(1.5, nextBeat - currentBeat));
  const phase = Math.max(0, Math.min(1, (timeSec - currentBeat) / span));
  const accentBoost = cue?.isDownbeat ? 1.0 : 0.78;
  return Math.pow(1 - phase, 2.8) * accentBoost;
}

/**
 * Pure PCM energy-onset beat detector for custom uploaded BGM audio.
 * Computes windowed RMS energy + adaptive moving-average flux threshold with refractory guard.
 */
export function detectOnsetBeatsFromSamples(
  samples: Float32Array | number[],
  sampleRate: number,
  options?: { minGapSec?: number; windowMs?: number; sensitivity?: number }
): { beatTimesSec: number[]; estimatedBpm: number } {
  const minGapSec = options?.minGapSec ?? 0.34;
  const windowSize = Math.max(128, Math.floor((sampleRate * (options?.windowMs ?? 25)) / 1000));
  const sensitivity = options?.sensitivity ?? 1.42;

  const hopSize = Math.max(64, Math.floor(windowSize / 2));
  const energies: number[] = [];
  const times: number[] = [];

  for (let i = 0; i + windowSize <= samples.length; i += hopSize) {
    let sumSq = 0;
    for (let j = 0; j < windowSize; j++) {
      const s = samples[i + j];
      sumSq += s * s;
    }
    energies.push(Math.sqrt(sumSq / windowSize));
    times.push((i + windowSize * 0.5) / sampleRate);
  }

  if (energies.length < 4) {
    return { beatTimesSec: [], estimatedBpm: 110 };
  }

  const beatTimesSec: number[] = [];
  const avgWindow = 16;
  let lastBeatTime = -999;

  for (let i = 1; i < energies.length - 1; i++) {
    const start = Math.max(0, i - avgWindow);
    const end = Math.min(energies.length, i + avgWindow);
    let localSum = 0;
    for (let k = start; k < end; k++) localSum += energies[k];
    const localAvg = localSum / Math.max(1, end - start);

    const e = energies[i];
    const isPeak = e >= energies[i - 1] && e > energies[i + 1];
    if (isPeak && e > Math.max(0.02, localAvg * sensitivity)) {
      const t = times[i];
      if (t - lastBeatTime >= minGapSec) {
        beatTimesSec.push(Number(t.toFixed(3)));
        lastBeatTime = t;
      }
    }
  }

  // Estimate dominant BPM from median inter-onset interval
  let estimatedBpm = 110;
  if (beatTimesSec.length >= 4) {
    const intervals: number[] = [];
    for (let i = 1; i < beatTimesSec.length; i++) {
      const dt = beatTimesSec[i] - beatTimesSec[i - 1];
      if (dt >= 0.3 && dt <= 1.2) {
        intervals.push(dt);
      }
    }
    if (intervals.length > 0) {
      intervals.sort((a, b) => a - b);
      const medianDt = intervals[Math.floor(intervals.length / 2)];
      let bpm = Math.round(60 / medianDt);
      while (bpm < 72) bpm *= 2;
      while (bpm > 152) bpm = Math.round(bpm / 2);
      estimatedBpm = bpm;
    }
  }

  return { beatTimesSec, estimatedBpm };
}

export function extractAudioBeatTimes(audioBuffer: AudioBuffer): {
  beatTimesSec: number[];
  estimatedBpm: number;
} {
  const ch0 = audioBuffer.getChannelData(0);
  if (audioBuffer.numberOfChannels <= 1) {
    return detectOnsetBeatsFromSamples(ch0, audioBuffer.sampleRate);
  }
  const ch1 = audioBuffer.getChannelData(1);
  const mono = new Float32Array(ch0.length);
  for (let i = 0; i < ch0.length; i++) {
    mono[i] = (ch0[i] + ch1[i]) * 0.5;
  }
  return detectOnsetBeatsFromSamples(mono, audioBuffer.sampleRate);
}
