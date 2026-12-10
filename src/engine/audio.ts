import { createSeededRandom, getSceneAtTime } from './layout';
import {
  AUDIO_STYLE_PRESETS,
  computeAuditionSceneEvents,
  getChordScaleForScene,
  getEffectiveStepDurationSec,
  getVocalFormants,
  type VocalVowel,
} from './audioStyles';
import { analyzeAudioBuffer } from './bgmAnalyzer';
import { resolveCustomScoreStep } from './customScore';
import type {
  AudioStyleId,
  BgmAnalysis,
  CustomMusicScore,
  SceneAudioMode,
  SceneRole,
  VibeProject,
} from '../types/vibe';

interface SpatialAudioBus {
  dry: GainNode;
  wet: GainNode;
  delaySend: GainNode;
  earlySend: GainNode;
  cleanup: () => void;
}

/**
 * Generates a rich stereo cathedral/hall impulse response with early reflections + smooth warm tail.
 */
function createReverbImpulse(ctx: BaseAudioContext, decaySec: number): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(sampleRate * decaySec));
  const impulse = ctx.createBuffer(2, length, sampleRate);
  const rng = createSeededRandom(4242);

  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch);
    let lp = 0;
    const preDelaySamples = Math.floor(sampleRate * (ch === 0 ? 0.012 : 0.019));
    for (let i = 0; i < length; i++) {
      if (i < preDelaySamples) {
        data[i] = 0;
        continue;
      }
      const progress = (i - preDelaySamples) / Math.max(1, length - preDelaySamples);
      const env = Math.pow(1 - progress, 2.25);
      const white = (rng() * 2 - 1) * env;
      // Gentle warm damping on high tail
      lp = lp * 0.58 + white * 0.42;
      // Inject discrete early reflections in first 60ms for 3D room depth
      const er = i < sampleRate * 0.06 && i % 430 === ch * 170 ? 0.32 * env : 0;
      data[i] = (lp * 0.54 + er);
    }
  }
  return impulse;
}

function createNoiseBuffer(ctx: BaseAudioContext, durationSec = 1.2): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(sampleRate * durationSec));
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);
  const rng = createSeededRandom(8817);
  for (let i = 0; i < length; i++) {
    data[i] = rng() * 2 - 1;
  }
  return buffer;
}

function createWarmSaturationCurve(): Float32Array<ArrayBuffer> {
  const samples = 256;
  const buffer = new ArrayBuffer(samples * Float32Array.BYTES_PER_ELEMENT);
  const curve = new Float32Array(buffer);
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / samples - 1;
    // Gentle analog tape warmth without harsh distortion
    curve[i] = Math.tanh(x * 1.45) / Math.tanh(1.45);
  }
  return curve;
}

function routeWithPan(
  ctx: BaseAudioContext,
  source: AudioNode,
  bus: SpatialAudioBus,
  pan: number,
  targets: { dry?: boolean; wet?: boolean; delay?: boolean; early?: boolean }
): void {
  let out: AudioNode = source;
  if (Math.abs(pan) > 0.02 && typeof ctx.createStereoPanner === 'function') {
    try {
      const panner = ctx.createStereoPanner();
      panner.pan.value = Math.max(-0.88, Math.min(0.88, pan));
      source.connect(panner);
      out = panner;
    } catch {
      out = source;
    }
  }
  if (targets.dry) out.connect(bus.dry);
  if (targets.wet) out.connect(bus.wet);
  if (targets.delay) out.connect(bus.delaySend);
  if (targets.early) out.connect(bus.earlySend);
}

function createSpatialBus(
  ctx: BaseAudioContext,
  dest: AudioNode,
  styleId: AudioStyleId,
  bpm: number
): SpatialAudioBus {
  const preset = AUDIO_STYLE_PRESETS[styleId] ?? AUDIO_STYLE_PRESETS['monument-valley'];

  const saturator = ctx.createWaveShaper();
  saturator.curve = createWarmSaturationCurve();
  saturator.oversample = 'none';

  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.value = -13;
  compressor.knee.value = 18;
  compressor.ratio.value = 3.0;
  compressor.attack.value = 0.01;
  compressor.release.value = 0.24;

  saturator.connect(compressor);
  compressor.connect(dest);

  const dry = ctx.createGain();
  dry.gain.value = 1.0 - preset.reverbMix * 0.32;
  dry.connect(saturator);

  const wet = ctx.createGain();
  wet.gain.value = preset.reverbMix;

  let convolver: ConvolverNode | null = null;
  try {
    convolver = ctx.createConvolver();
    convolver.buffer = createReverbImpulse(ctx, preset.reverbDecaySec);
    wet.connect(convolver);
    convolver.connect(saturator);
  } catch {
    wet.connect(saturator);
  }

  // Subtle stereo early reflections (22ms Haas spatial depth)
  const earlySend = ctx.createGain();
  earlySend.gain.value = 0.24;
  const earlyDelay = ctx.createDelay(0.2);
  earlyDelay.delayTime.value = 0.022;
  const earlyLp = ctx.createBiquadFilter();
  earlyLp.type = 'lowpass';
  earlyLp.frequency.value = 2600;
  earlySend.connect(earlyDelay);
  earlyDelay.connect(earlyLp);
  earlyLp.connect(saturator);

  // Dotted-8th spatial shimmer delay
  const delaySend = ctx.createGain();
  delaySend.gain.value = styleId === 'monument-valley' || styleId === 'minimal-glass' ? 0.3 : 0.16;
  const delay = ctx.createDelay(1.5);
  const beatDur = 60 / Math.max(50, bpm);
  delay.delayTime.value = Math.min(0.95, beatDur * 0.75);
  const delayFb = ctx.createGain();
  delayFb.gain.value = styleId === 'monument-valley' ? 0.34 : 0.22;
  const delayFilter = ctx.createBiquadFilter();
  delayFilter.type = 'lowpass';
  delayFilter.frequency.value = 2050;

  delaySend.connect(delay);
  delay.connect(delayFilter);
  delayFilter.connect(delayFb);
  delayFb.connect(delay);
  delayFilter.connect(wet);
  delayFilter.connect(dry);

  return {
    dry,
    wet,
    delaySend,
    earlySend,
    cleanup: () => {
      try {
        dry.disconnect();
        wet.disconnect();
        delaySend.disconnect();
        earlySend.disconnect();
        earlyDelay.disconnect();
        earlyLp.disconnect();
        delay.disconnect();
        delayFb.disconnect();
        delayFilter.disconnect();
        convolver?.disconnect();
        saturator.disconnect();
        compressor.disconnect();
      } catch {
        // Ignore teardown errors
      }
    },
  };
}

/**
 * Multi-style adaptive Web Audio synthesizer for no-voiceover VIBE videos.
 * Synthesizes 3D stereo acoustic & orchestral textures (Strings, Harp, Brass, Handpan, Felt Piano)
 * plus wordless ethereal vocal choirs (Ooh / Ah / Mm) in both live playback and offline MP4 export.
 */
function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

function voiceoverCacheKey(sceneId: string, base64: string): string {
  return `${sceneId}:${base64.length}:${base64.slice(0, 24)}`;
}

export class VibeAudioEngine {
  private ctx: AudioContext | null = null;
  private gainNode: GainNode | null = null;
  private bgmDuckGain: GainNode | null = null;
  private bus: SpatialAudioBus | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private customAudioBuffer: AudioBuffer | null = null;
  private customSource: AudioBufferSourceNode | null = null;
  private voiceoverCache = new Map<string, AudioBuffer>();
  private activeVoiceoverSource: AudioBufferSourceNode | null = null;

  private isPlaying = false;
  private timerId: number | null = null;
  private auditionTimers: number[] = [];
  private auditionEndCb: (() => void) | null = null;

  private lastStepIndex = -1;
  private lastSceneId = '';
  private lastRiserSceneId = '';
  private volume = 0.74;
  private muted = false;

  public setVolume(v: number): void {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.gainNode && this.ctx) {
      this.gainNode.gain.setValueAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime);
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.gainNode && this.ctx) {
      this.gainNode.gain.setValueAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime);
    }
  }

  public async loadCustomAudioFile(file: File): Promise<{
    duration: number;
    name: string;
    beatTimesSec: number[];
    estimatedBpm: number;
    analysis: BgmAnalysis;
  }> {
    this.ensureContext();
    const arrayBuffer = await file.arrayBuffer();
    const decoded = await this.ctx!.decodeAudioData(arrayBuffer);
    this.customAudioBuffer = decoded;
    const analysis = analyzeAudioBuffer(decoded, file.name);
    return {
      duration: decoded.duration,
      name: file.name,
      beatTimesSec: analysis.beatTimesSec,
      estimatedBpm: analysis.estimatedBpm,
      analysis,
    };
  }

  public clearCustomAudio(): void {
    this.stopCustomSource();
    this.customAudioBuffer = null;
  }

  public getCustomAudioBuffer(): AudioBuffer | null {
    return this.customAudioBuffer;
  }

  private ensureContext(): void {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.gainNode = this.ctx.createGain();
      this.gainNode.gain.value = this.muted ? 0 : this.volume;
      this.gainNode.connect(this.ctx.destination);
      this.bgmDuckGain = this.ctx.createGain();
      this.bgmDuckGain.gain.value = 1.0;
      this.bgmDuckGain.connect(this.gainNode);
      this.noiseBuffer = createNoiseBuffer(this.ctx, 1.2);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
  }

  public async preloadVoiceovers(
    scenes: Array<{ id: string; voiceoverAudioBase64?: string }>
  ): Promise<void> {
    if (typeof window === 'undefined') return;
    this.ensureContext();
    if (!this.ctx) return;

    const tasks: Promise<void>[] = [];
    for (const s of scenes) {
      if (!s.voiceoverAudioBase64) continue;
      const key = voiceoverCacheKey(s.id, s.voiceoverAudioBase64);
      if (this.voiceoverCache.has(key)) continue;
      const rawB64 = s.voiceoverAudioBase64;
      tasks.push(
        this.ctx
          .decodeAudioData(base64ToArrayBuffer(rawB64))
          .then((decoded) => {
            this.voiceoverCache.set(key, decoded);
          })
          .catch(() => {
            // Ignore malformed clip gracefully
          })
      );
    }
    if (tasks.length > 0) {
      await Promise.allSettled(tasks);
    }
  }

  private stopActiveVoiceover(): void {
    if (this.activeVoiceoverSource) {
      try {
        this.activeVoiceoverSource.stop();
      } catch {
        // Already stopped
      }
      this.activeVoiceoverSource.disconnect();
      this.activeVoiceoverSource = null;
    }
    if (this.bgmDuckGain && this.ctx) {
      const now = this.ctx.currentTime;
      this.bgmDuckGain.gain.cancelScheduledValues(now);
      this.bgmDuckGain.gain.setTargetAtTime(1.0, now, 0.08);
    }
  }

  private playSceneVoiceover(sceneId: string, base64: string, offsetSec: number): void {
    if (!this.ctx || !this.gainNode || !this.bgmDuckGain) return;
    this.stopActiveVoiceover();

    const key = voiceoverCacheKey(sceneId, base64);
    const cached = this.voiceoverCache.get(key);
    const startBuffer = (buf: AudioBuffer) => {
      if (!this.isPlaying || !this.ctx || !this.gainNode || !this.bgmDuckGain) return;
      if (this.lastSceneId !== sceneId) return;
      if (offsetSec >= buf.duration - 0.12) return;

      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const voGain = this.ctx.createGain();
      voGain.gain.value = 1.08;
      src.connect(voGain);
      voGain.connect(this.gainNode);

      const now = this.ctx.currentTime;
      const remain = Math.max(0.1, buf.duration - Math.max(0, offsetSec));
      // Smooth -7dB BGM ducking while voiceover narrates
      this.bgmDuckGain.gain.cancelScheduledValues(now);
      this.bgmDuckGain.gain.setTargetAtTime(0.42, now, 0.06);
      this.bgmDuckGain.gain.setTargetAtTime(1.0, now + remain, 0.14);

      src.onended = () => {
        if (this.activeVoiceoverSource === src) {
          this.activeVoiceoverSource = null;
        }
      };

      src.start(now + 0.01, Math.max(0, offsetSec));
      this.activeVoiceoverSource = src;
    };

    if (cached) {
      startBuffer(cached);
    } else {
      void this.ctx
        .decodeAudioData(base64ToArrayBuffer(base64))
        .then((decoded) => {
          this.voiceoverCache.set(key, decoded);
          startBuffer(decoded);
        })
        .catch(() => {});
    }
  }

  private stopCustomSource(): void {
    if (this.customSource) {
      try {
        this.customSource.stop();
      } catch {
        // Ignore already stopped
      }
      this.customSource.disconnect();
      this.customSource = null;
    }
  }

  public stopAudition(): void {
    for (const id of this.auditionTimers) {
      window.clearTimeout(id);
    }
    this.auditionTimers = [];
    if (this.auditionEndCb) {
      const cb = this.auditionEndCb;
      this.auditionEndCb = null;
      cb();
    }
  }

  /**
   * Plays an 8-second pre-generation audition showcase for a selected AudioStyleId,
   * showcasing Strings/Harp/Brass/Handpan + optional wordless ethereal vocal choir.
   */
  public auditionStyle(
    styleId: AudioStyleId,
    bpm?: number,
    onEnded?: () => void,
    options?: { etherealVocal?: boolean }
  ): void {
    this.ensureContext();
    this.stop();
    if (!this.ctx || !this.gainNode) return;

    const preset = AUDIO_STYLE_PRESETS[styleId] ?? AUDIO_STYLE_PRESETS['monument-valley'];
    const effectiveBpm = bpm || preset.recommendedBpm;
    const durationSec = 8;
    const plan = computeAuditionSceneEvents(styleId, effectiveBpm, durationSec);
    const etherealVocal = options?.etherealVocal !== false;

    this.bus = createSpatialBus(this.ctx, this.gainNode, styleId, effectiveBpm);
    this.auditionEndCb = onEnded ?? null;

    const baseTime = this.ctx.currentTime + 0.04;
    const noise = this.noiseBuffer ?? createNoiseBuffer(this.ctx, 1.2);

    // Scene 0 Ensemble + Ethereal Choir (0s -> 4s) & Scene 1 Lift (4s -> 8s)
    triggerSceneEnsemble(this.ctx, this.bus, noise, styleId, 0, 'hook', baseTime, 4.1, 'normal', etherealVocal);
    triggerSceneEnsemble(
      this.ctx,
      this.bus,
      noise,
      styleId,
      1,
      'core',
      baseTime + 4.0,
      4.0,
      'sunrise-major',
      etherealVocal
    );

    // Transition foley at start & 4.0s mid-audition cut
    triggerSceneTransitionFoley(this.ctx, this.bus, noise, styleId, 0, 'hook', baseTime);
    triggerPreTransitionRiser(this.ctx, this.bus, noise, styleId, baseTime + 3.65);
    triggerSceneTransitionFoley(this.ctx, this.bus, noise, styleId, 1, 'core', baseTime + 4.0, 'sunrise-major');

    // Scheduled rhythmic steps
    for (let s = 0; s < plan.totalSteps; s++) {
      const tOffset = s * plan.stepDurationSec;
      const sceneIndex = tOffset < 4.0 ? 0 : 1;
      const role: SceneRole = sceneIndex === 0 ? 'hook' : 'core';
      triggerStepVoices(
        this.ctx,
        this.bus,
        noise,
        styleId,
        sceneIndex,
        role,
        s,
        0.84,
        baseTime + tOffset,
        sceneIndex === 1 ? 'sunrise-major' : 'normal'
      );
    }

    const endTimer = window.setTimeout(() => {
      this.bus?.cleanup();
      this.bus = null;
      this.stopAudition();
    }, durationSec * 1000 + 250);
    this.auditionTimers.push(endTimer);
  }

  /**
   * Plays an 8-second audition preview of the project's bespoke AI-composed CustomMusicScore.
   */
  public auditionCustomScore(
    score: CustomMusicScore,
    onEnded?: () => void,
    options?: { etherealVocal?: boolean }
  ): void {
    this.ensureContext();
    this.stop();
    if (!this.ctx || !this.gainNode) return;

    const effectiveBpm = score.bpm || 100;
    const durationSec = 8;
    const stepDur = 60 / effectiveBpm / 2;
    const totalSteps = Math.max(8, Math.floor(durationSec / stepDur));
    const etherealVocal = options?.etherealVocal !== false;

    this.bus = createSpatialBus(this.ctx, this.gainNode, 'monument-valley', effectiveBpm);
    this.auditionEndCb = onEnded ?? null;

    const baseTime = this.ctx.currentTime + 0.04;
    const noise = this.noiseBuffer ?? createNoiseBuffer(this.ctx, 1.2);
    const midScene = Math.max(
      1,
      score.sections[Math.min(1, score.sections.length - 1)]?.startSceneIndex ?? 1
    );

    triggerCustomScoreEnsemble(this.ctx, this.bus, noise, score, 0, baseTime, 4.1, 'normal', etherealVocal);
    triggerCustomScoreEnsemble(
      this.ctx,
      this.bus,
      noise,
      score,
      midScene,
      baseTime + 4.0,
      4.0,
      'sunrise-major',
      etherealVocal
    );

    for (let s = 0; s < totalSteps; s++) {
      const tOffset = s * stepDur;
      const sceneIndex = tOffset < 4.0 ? 0 : midScene;
      triggerCustomScoreStep(
        this.ctx,
        this.bus,
        noise,
        score,
        sceneIndex,
        s,
        0.85,
        baseTime + tOffset,
        tOffset >= 4.0 ? 'sunrise-major' : 'normal'
      );
    }

    const endTimer = window.setTimeout(() => {
      this.bus?.cleanup();
      this.bus = null;
      this.stopAudition();
    }, durationSec * 1000 + 250);
    this.auditionTimers.push(endTimer);
  }

  public start(project: VibeProject, startTimeSec: number, getTimeSec: () => number): void {
    this.ensureContext();
    this.stop();
    if (!this.ctx || !this.gainNode) return;

    const styleId: AudioStyleId = project.audioStyleId ?? 'monument-valley';
    const preset = AUDIO_STYLE_PRESETS[styleId] ?? AUDIO_STYLE_PRESETS['monument-valley'];
    const customScore = project.customScore;
    const effectiveBpm = customScore?.bpm || project.bpm;
    const subDiv = customScore ? 2 : preset.subdivision;
    const etherealVocal = project.etherealVocal !== false;

    this.isPlaying = true;
    const bgmDest = this.bgmDuckGain ?? this.gainNode;
    this.bus = createSpatialBus(this.ctx, bgmDest, styleId, effectiveBpm);
    this.lastStepIndex = -1;
    let nextStepProjectSec = startTimeSec;
    this.lastSceneId = '';
    this.lastRiserSceneId = '';

    if (this.customAudioBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.customAudioBuffer;
      src.loop = true;
      src.connect(bgmDest);
      const offset = startTimeSec % Math.max(0.1, this.customAudioBuffer.duration);
      src.start(0, offset);
      this.customSource = src;
    }

    const noise = this.noiseBuffer ?? createNoiseBuffer(this.ctx, 1.2);

    const tick = () => {
      if (!this.isPlaying || !this.ctx || !this.bus) return;
      const t = getTimeSec();
      const match = getSceneAtTime(project.scenes, t);

      if (match) {
        const nowAudio = this.ctx.currentTime + 0.008;
        const audioMode: SceneAudioMode = match.scene.audioMode ?? 'normal';
        const localProgress = match.localTime / Math.max(0.1, match.scene.durationSec);

        // Trigger orchestral pad + ethereal choir + scene-cut foley when entering a new scene
        if (match.scene.id !== this.lastSceneId) {
          this.lastSceneId = match.scene.id;
          nextStepProjectSec = t;
          if (!this.customAudioBuffer) {
            const remaining = Math.max(1.2, match.scene.durationSec - match.localTime);
            if (customScore) {
              triggerCustomScoreEnsemble(
                this.ctx,
                this.bus,
                noise,
                customScore,
                match.index,
                nowAudio,
                remaining,
                audioMode,
                etherealVocal
              );
            } else {
              triggerSceneEnsemble(
                this.ctx,
                this.bus,
                noise,
                styleId,
                match.index,
                match.scene.role,
                nowAudio,
                remaining,
                audioMode,
                etherealVocal
              );
            }
          }
          if (match.localTime < 0.35 || t > 0.25) {
            triggerSceneTransitionFoley(
              this.ctx,
              this.bus,
              noise,
              styleId,
              match.index,
              match.scene.role,
              nowAudio,
              audioMode
            );
          }
          // Synchronized AI Documentary Voiceover playback with automatic BGM ducking
          if (project.voiceoverEnabled !== false && match.scene.voiceoverAudioBase64) {
            this.playSceneVoiceover(
              match.scene.id,
              match.scene.voiceoverAudioBase64,
              Math.max(0, match.localTime - 0.04)
            );
          } else {
            this.stopActiveVoiceover();
          }
        }

        // Subtle pre-transition tension swell 0.35s before the next cut (skip during hush)
        const timeLeft = match.scene.durationSec - match.localTime;
        if (
          audioMode !== 'hush' &&
          timeLeft <= 0.38 &&
          timeLeft > 0.12 &&
          this.lastRiserSceneId !== match.scene.id &&
          match.index < project.scenes.length - 1
        ) {
          this.lastRiserSceneId = match.scene.id;
          triggerPreTransitionRiser(this.ctx, this.bus, noise, styleId, nowAudio);
        }

        // Adaptive Beat-Map pulse (respects AI CustomMusicScore, tempoScale, accelerando, hush & sunrise-major)
        if (!this.customAudioBuffer && t >= nextStepProjectSec - 0.005) {
          const stepDur = getEffectiveStepDurationSec(
            effectiveBpm,
            subDiv,
            match.scene.tempoScale ?? 1,
            audioMode,
            localProgress
          );
          if (t - nextStepProjectSec > stepDur * 2) {
            nextStepProjectSec = t;
          }
          nextStepProjectSec += Math.max(0.07, stepDur);
          this.lastStepIndex += 1;
          if (audioMode !== 'hush') {
            if (customScore) {
              triggerCustomScoreStep(
                this.ctx,
                this.bus,
                noise,
                customScore,
                match.index,
                this.lastStepIndex,
                match.scene.beatIntensity ?? 0.78,
                nowAudio,
                audioMode
              );
            } else {
              triggerStepVoices(
                this.ctx,
                this.bus,
                noise,
                styleId,
                match.index,
                match.scene.role,
                this.lastStepIndex,
                match.scene.beatIntensity ?? 0.78,
                nowAudio,
                audioMode
              );
            }
          }
        }
      }

      this.timerId = window.setTimeout(tick, 16);
    };

    tick();
  }

  public stop(): void {
    this.isPlaying = false;
    if (this.timerId !== null) {
      window.clearTimeout(this.timerId);
      this.timerId = null;
    }
    this.stopAudition();
    this.stopActiveVoiceover();
    this.stopCustomSource();
    if (this.bus) {
      this.bus.cleanup();
      this.bus = null;
    }
  }
}

/* -------------------------------------------------------------------------- */
/*  Shared Orchestral, Acoustic & Ethereal Vocal Synthesizers (Live & Export) */
/* -------------------------------------------------------------------------- */

/**
 * Triggers per-scene ensemble foundations:
 * 1) Bowed Strings Ensemble (stereo spread with progressive lowpass bow sweep)
 * 2) Optional Wordless Ethereal Vocal Choir (Ooh / Ah / Mm formant-filtered singers)
 */
function triggerSceneEnsemble(
  ctx: BaseAudioContext,
  bus: SpatialAudioBus,
  noiseBuffer: AudioBuffer,
  styleId: AudioStyleId,
  sceneIndex: number,
  role: SceneRole,
  when: number,
  durationSec: number,
  audioMode: SceneAudioMode = 'normal',
  etherealVocal = true
): void {
  const harmony = getChordScaleForScene(styleId, sceneIndex, role, audioMode);
  const preset = AUDIO_STYLE_PRESETS[styleId] ?? AUDIO_STYLE_PRESETS['monument-valley'];
  const dur = Math.max(0.8, durationSec);

  triggerStringsEnsemble(ctx, bus, harmony.padFreqs, styleId, dur, when, audioMode);

  if (etherealVocal) {
    // Choose consonant harmony pitches for wordless singing (root or 5th, soaring octave on sunrise-major/outro)
    const rootVocal = harmony.rootFreq * (styleId === 'prometheus-epic' ? 2 : 1);
    const harmonyFifth = (harmony.scaleFreqs[3] || harmony.rootFreq * 1.5) * (styleId === 'prometheus-epic' ? 2 : 1);
    const vowel: VocalVowel =
      audioMode === 'sunrise-major' ? 'ah' : audioMode === 'hush' ? 'mm' : preset.vocalVowel;
    const vocalLevel =
      audioMode === 'hush'
        ? 0.042
        : audioMode === 'sunrise-major'
          ? 0.088
          : role === 'outro' || role === 'hook'
            ? 0.072
            : 0.056;

    // Lead airy soprano/alto voice slightly left, counter-voice fifth slightly right
    triggerEtherealVocal(
      ctx,
      bus,
      noiseBuffer,
      audioMode === 'sunrise-major' ? rootVocal * 1.5 : rootVocal,
      dur,
      vocalLevel,
      vowel,
      -0.28,
      when + 0.06
    );
    if (audioMode !== 'hush' && dur >= 2.2) {
      triggerEtherealVocal(
        ctx,
        bus,
        noiseBuffer,
        harmonyFifth,
        Math.max(1.2, dur - 0.35),
        vocalLevel * 0.72,
        vowel === 'ah' ? 'ooh' : vowel,
        0.34,
        when + 0.28
      );
    }
  }
}

function triggerStringsEnsemble(
  ctx: BaseAudioContext,
  bus: SpatialAudioBus,
  padFreqs: number[],
  styleId: AudioStyleId,
  durationSec: number,
  when: number,
  audioMode: SceneAudioMode
): void {
  const dur = Math.max(0.8, durationSec);
  const voices = padFreqs.slice(0, audioMode === 'sunrise-major' ? 4 : 3);
  const pans = [-0.46, 0.46, -0.18, 0.22];

  const baseCutoff =
    audioMode === 'hush'
      ? 260
      : audioMode === 'sunrise-major'
        ? 980
        : styleId === 'prometheus-epic'
          ? 380
          : 580;
  const peakCutoff =
    audioMode === 'hush'
      ? 420
      : audioMode === 'sunrise-major'
        ? 2300
        : styleId === 'prometheus-epic'
          ? 1450
          : 1600;
  const targetLevel =
    audioMode === 'hush'
      ? 0.022
      : audioMode === 'sunrise-major'
        ? 0.052
        : styleId === 'prometheus-epic'
          ? 0.058
          : 0.048;

  for (let i = 0; i < voices.length; i++) {
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 0.7;
    filter.frequency.setValueAtTime(baseCutoff, when);
    filter.frequency.exponentialRampToValueAtTime(peakCutoff, when + Math.min(2.4, dur * 0.55));
    filter.frequency.exponentialRampToValueAtTime(baseCutoff, when + dur);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, when);
    env.gain.linearRampToValueAtTime(targetLevel / voices.length * 1.8, when + Math.min(0.7, dur * 0.28));
    env.gain.setValueAtTime((targetLevel / voices.length) * 1.45, when + Math.max(0.25, dur - 0.55));
    env.gain.exponentialRampToValueAtTime(0.0001, when + dur);

    filter.connect(env);
    routeWithPan(ctx, env, bus, pans[i % pans.length], { dry: true, wet: true });

    const oscA = ctx.createOscillator();
    oscA.type = styleId === 'minimal-glass' ? 'triangle' : 'sawtooth';
    oscA.frequency.setValueAtTime(voices[i], when);
    oscA.detune.setValueAtTime(-5 + i * 2, when);

    const oscB = ctx.createOscillator();
    oscB.type = 'triangle';
    oscB.frequency.setValueAtTime(voices[i], when);
    oscB.detune.setValueAtTime(6 - i * 1.5, when);

    oscA.connect(filter);
    oscB.connect(filter);
    oscA.start(when);
    oscB.start(when);
    oscA.stop(when + dur + 0.06);
    oscB.stop(when + dur + 0.06);
  }
}

/**
 * Wordless Ethereal Vocal Choir synthesizer ("Ooh / Ah / Mm"):
 * Dual detuned harmonic sources + organic LFO vibrato + gentle airy breath noise
 * sculpted through 3 parallel human vocal-tract formant bandpass filters.
 */
function triggerEtherealVocal(
  ctx: BaseAudioContext,
  bus: SpatialAudioBus,
  noiseBuffer: AudioBuffer,
  freq: number,
  durationSec: number,
  level: number,
  vowel: VocalVowel,
  pan: number,
  when: number
): void {
  const dur = Math.max(0.8, durationSec);
  const clampedFreq = Math.max(165, Math.min(740, freq));
  const formants = getVocalFormants(vowel);

  // Master swell envelope (slow breathing attack + cathedral decay)
  const env = ctx.createGain();
  const attack = Math.min(0.85, dur * 0.28);
  const releaseStart = Math.max(attack + 0.1, dur - Math.min(0.95, dur * 0.32));
  env.gain.setValueAtTime(0.0001, when);
  env.gain.exponentialRampToValueAtTime(level, when + attack);
  env.gain.setValueAtTime(level * 0.9, when + releaseStart);
  env.gain.exponentialRampToValueAtTime(0.0001, when + dur);

  routeWithPan(ctx, env, bus, pan, { dry: true, wet: true, delay: true });

  // Formant bank mixer
  const sourceBus = ctx.createGain();
  sourceBus.gain.value = 0.72;

  for (const band of formants) {
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(band.freq, when);
    bp.Q.setValueAtTime(band.q, when);
    const bandGain = ctx.createGain();
    bandGain.gain.value = band.gain;
    sourceBus.connect(bp);
    bp.connect(bandGain);
    bandGain.connect(env);
  }

  // Soft vocal cords (sawtooth for rich odd/even harmonics + triangle warmth)
  const v1 = ctx.createOscillator();
  const v2 = ctx.createOscillator();
  v1.type = 'sawtooth';
  v2.type = 'triangle';
  v1.frequency.setValueAtTime(clampedFreq * 0.985, when);
  v1.frequency.exponentialRampToValueAtTime(clampedFreq, when + Math.min(0.28, dur * 0.14)); // Subtle human scoop-in
  v2.frequency.setValueAtTime(clampedFreq, when);
  v1.detune.setValueAtTime(-7, when);
  v2.detune.setValueAtTime(7, when);

  // Organic 5.2Hz vibrato LFO
  const lfo = ctx.createOscillator();
  const lfoGain = ctx.createGain();
  lfo.type = 'sine';
  lfo.frequency.setValueAtTime(5.1, when);
  lfoGain.gain.setValueAtTime(0.5, when);
  lfoGain.gain.linearRampToValueAtTime(4.2, when + Math.min(1.1, dur * 0.4));
  lfo.connect(lfoGain);
  lfoGain.connect(v1.frequency);
  lfoGain.connect(v2.frequency);

  // Subtle breathy air aspiration for natural human intimacy
  const breath = ctx.createBufferSource();
  breath.buffer = noiseBuffer;
  breath.loop = true;
  const breathHp = ctx.createBiquadFilter();
  breathHp.type = 'highpass';
  breathHp.frequency.setValueAtTime(1400, when);
  const breathGain = ctx.createGain();
  breathGain.gain.value = 0.16;
  breath.connect(breathHp);
  breathHp.connect(breathGain);
  breathGain.connect(sourceBus);

  v1.connect(sourceBus);
  v2.connect(sourceBus);

  v1.start(when);
  v2.start(when);
  lfo.start(when);
  breath.start(when);
  v1.stop(when + dur + 0.05);
  v2.stop(when + dur + 0.05);
  lfo.stop(when + dur + 0.05);
  breath.stop(when + dur + 0.05);
}

function triggerStepVoices(
  ctx: BaseAudioContext,
  bus: SpatialAudioBus,
  noiseBuffer: AudioBuffer,
  styleId: AudioStyleId,
  sceneIndex: number,
  role: SceneRole,
  stepIndex: number,
  intensity: number,
  when: number,
  audioMode: SceneAudioMode = 'normal'
): void {
  if (audioMode === 'hush') return;

  const harmony = getChordScaleForScene(styleId, sceneIndex, role, audioMode);
  const stepInBar = ((stepIndex % 8) + 8) % 8;
  const rrJitter = 1 + (((stepIndex * 1103515245 + 12345) & 0xff) / 255 - 0.5) * 0.0055;
  const stereoSweep = stepInBar % 2 === 0 ? -0.34 : 0.34;

  if (styleId === 'monument-valley' || audioMode === 'sunrise-major') {
    const pattern = [0, 2, 4, -1, 5, 3, 2, 4];
    const noteIdx = pattern[stepInBar];
    if (noteIdx >= 0) {
      const freq = harmony.scaleFreqs[noteIdx % harmony.scaleFreqs.length] * rrJitter;
      if (stepInBar % 4 === 1 || stepInBar === 7) {
        triggerHarpPluck(ctx, bus, freq * 2, 0.078 * intensity, stereoSweep * 1.1, when);
      } else {
        triggerHandpanNote(ctx, bus, freq, 0.12 * intensity, stereoSweep * 0.7, when);
      }
    }
    if (stepInBar === 0 && audioMode !== 'sunrise-major') {
      triggerSoftSubPulse(ctx, bus, harmony.subFreq * 2, 0.17 * intensity, when);
    }
    if (stepInBar === 4 || (audioMode === 'sunrise-major' && stepInBar === 0)) {
      triggerCrystalHarmonic(ctx, bus, harmony.scaleFreqs[4] * 2, 0.052 * intensity, -stereoSweep, when);
    }
    return;
  }

  if (styleId === 'prometheus-epic') {
    const isAccent = stepInBar % 2 === 0;
    triggerChronographTick(
      ctx,
      bus,
      noiseBuffer,
      isAccent ? 0.095 : 0.045,
      isAccent,
      isAccent ? -0.22 : 0.22,
      when
    );

    if (stepInBar === 0) {
      triggerTimpaniBoom(ctx, bus, harmony.subFreq * 2, 0.26 * intensity, when);
      triggerBrassHorn(ctx, bus, harmony.rootFreq, 0.85, 0.09 * intensity, -0.25, when);
    } else if (stepInBar === 4) {
      triggerHeroicBell(
        ctx,
        bus,
        harmony.scaleFreqs[3] || harmony.rootFreq * 1.5,
        0.08 * intensity,
        0.32,
        when
      );
    } else if (stepInBar === 6) {
      triggerHarpPluck(ctx, bus, harmony.scaleFreqs[4] * 2, 0.05 * intensity, 0.4, when);
    }
    return;
  }

  if (styleId === 'minimal-glass') {
    const pattern = [0, 2, 4, 2, 5, 4, 2, 1];
    const freq = harmony.scaleFreqs[pattern[stepInBar] % harmony.scaleFreqs.length] * rrJitter;
    const keyPan = ((pattern[stepInBar] - 3) / 6) * 0.55;
    triggerFeltPianoNote(ctx, bus, freq, (stepInBar === 0 ? 0.145 : 0.1) * intensity, keyPan, when);

    if (stepInBar === 0 || stepInBar === 3 || stepInBar === 6) {
      triggerHarpPluck(ctx, bus, freq * 2, 0.042 * intensity, -keyPan, when + 0.012);
    }
    return;
  }

  // kinetic-synth
  if (stepInBar === 0 || stepInBar === 4) {
    triggerPunchKick(ctx, bus, 0.34 * intensity, when);
  }
  if (stepInBar === 2 || stepInBar === 6) {
    triggerCrispHat(ctx, bus, noiseBuffer, 0.072 * intensity, stepInBar === 2 ? -0.28 : 0.28, when);
  }
  if (stepInBar === 4) {
    triggerSnareSnap(ctx, bus, noiseBuffer, 0.11 * intensity, when);
  }
  const bassFreq = stepInBar % 2 === 0 ? harmony.subFreq * 2 : harmony.subFreq * 4;
  triggerSynthBass(ctx, bus, bassFreq, 0.115 * intensity, when);
  if (stepInBar % 2 === 1 || stepInBar === 0) {
    const pluckFreq = harmony.scaleFreqs[(stepInBar * 3) % harmony.scaleFreqs.length] * rrJitter;
    if (stepInBar === 5) {
      triggerHarpPluck(ctx, bus, pluckFreq * 2, 0.068 * intensity, 0.42, when);
    } else {
      triggerFmPluck(ctx, bus, pluckFreq, 0.088 * intensity, stereoSweep, when);
    }
  }
}

function triggerPreTransitionRiser(
  ctx: BaseAudioContext,
  bus: SpatialAudioBus,
  noiseBuffer: AudioBuffer,
  styleId: AudioStyleId,
  when: number
): void {
  const dur = 0.34;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.Q.value = styleId === 'monument-valley' ? 2.5 : 3.5;
  filter.frequency.setValueAtTime(280, when);
  filter.frequency.exponentialRampToValueAtTime(styleId === 'kinetic-synth' ? 3200 : 1450, when + dur);

  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, when);
  g.gain.exponentialRampToValueAtTime(styleId === 'monument-valley' ? 0.055 : 0.072, when + dur * 0.92);
  g.gain.exponentialRampToValueAtTime(0.0001, when + dur);

  src.connect(filter);
  filter.connect(g);
  g.connect(bus.wet);
  g.connect(bus.dry);
  src.start(when);
  src.stop(when + dur + 0.02);
}

function triggerSceneTransitionFoley(
  ctx: BaseAudioContext,
  bus: SpatialAudioBus,
  noiseBuffer: AudioBuffer,
  styleId: AudioStyleId,
  sceneIndex: number,
  role: SceneRole,
  when: number,
  audioMode: SceneAudioMode = 'normal'
): void {
  const harmony = getChordScaleForScene(styleId, sceneIndex, role, audioMode);

  if (audioMode === 'hush') {
    triggerCrystalHarmonic(ctx, bus, harmony.scaleFreqs[0] * 2, 0.05, 0, when);
    return;
  }

  if (styleId === 'monument-valley' || audioMode === 'sunrise-major') {
    const stone = ctx.createBufferSource();
    stone.buffer = noiseBuffer;
    const lp = ctx.createBiquadFilter();
    lp.type = 'bandpass';
    lp.Q.value = 1.8;
    lp.frequency.setValueAtTime(620, when);
    lp.frequency.exponentialRampToValueAtTime(190, when + 0.24);
    const sg = ctx.createGain();
    sg.gain.setValueAtTime(0.085, when);
    sg.gain.exponentialRampToValueAtTime(0.0001, when + 0.26);
    stone.connect(lp);
    lp.connect(sg);
    sg.connect(bus.dry);
    sg.connect(bus.wet);
    stone.start(when);
    stone.stop(when + 0.28);

    triggerHarpPluck(ctx, bus, harmony.scaleFreqs[0] * 2, 0.09, -0.35, when);
    triggerHarpPluck(ctx, bus, harmony.scaleFreqs[2] * 2, 0.08, 0.35, when + 0.065);
    triggerCrystalHarmonic(ctx, bus, harmony.scaleFreqs[4] * 2, 0.065, 0, when + 0.13);
    return;
  }

  if (styleId === 'prometheus-epic') {
    triggerTimpaniBoom(ctx, bus, 52, 0.34, when);
    triggerChronographTick(ctx, bus, noiseBuffer, 0.13, true, 0, when);
    triggerBrassHorn(ctx, bus, harmony.rootFreq, 1.1, 0.11, 0, when + 0.02);
    return;
  }

  if (styleId === 'minimal-glass') {
    triggerCrystalHarmonic(ctx, bus, harmony.scaleFreqs[4] * 2, 0.065, 0.3, when);
    triggerFeltPianoNote(ctx, bus, harmony.rootFreq, 0.14, -0.15, when);
    return;
  }

  triggerPunchKick(ctx, bus, 0.36, when);
  triggerFmPluck(ctx, bus, harmony.scaleFreqs[0] * 2, 0.105, 0.28, when);
}

/* --- Multi-Instrument Acoustic & Orchestral Micro-Voices --- */

function triggerHandpanNote(
  ctx: BaseAudioContext,
  bus: SpatialAudioBus,
  freq: number,
  level: number,
  pan: number,
  when: number
): void {
  const osc = ctx.createOscillator();
  const over2 = ctx.createOscillator();
  const over3 = ctx.createOscillator();
  const g = ctx.createGain();
  const o2g = ctx.createGain();
  const o3g = ctx.createGain();

  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq, when);

  // Tuned steel handpan harmonic overtones (octave + 12th)
  over2.type = 'sine';
  over2.frequency.setValueAtTime(freq * 2.0, when);
  o2g.gain.setValueAtTime(level * 0.28, when);
  o2g.gain.exponentialRampToValueAtTime(0.0001, when + 0.26);

  over3.type = 'triangle';
  over3.frequency.setValueAtTime(freq * 2.99, when);
  o3g.gain.setValueAtTime(level * 0.16, when);
  o3g.gain.exponentialRampToValueAtTime(0.0001, when + 0.055);

  g.gain.setValueAtTime(0.0001, when);
  g.gain.linearRampToValueAtTime(level, when + 0.009);
  g.gain.exponentialRampToValueAtTime(0.0001, when + 0.52);

  osc.connect(g);
  over2.connect(o2g);
  o2g.connect(g);
  over3.connect(o3g);
  o3g.connect(g);

  routeWithPan(ctx, g, bus, pan, { dry: true, wet: true, delay: true, early: true });

  osc.start(when);
  over2.start(when);
  over3.start(when);
  osc.stop(when + 0.55);
  over2.stop(when + 0.28);
  over3.stop(when + 0.07);
}

function triggerHarpPluck(
  ctx: BaseAudioContext,
  bus: SpatialAudioBus,
  freq: number,
  level: number,
  pan: number,
  when: number
): void {
  const fundamental = ctx.createOscillator();
  const over = ctx.createOscillator();
  const lp = ctx.createBiquadFilter();
  const g = ctx.createGain();

  fundamental.type = 'triangle';
  fundamental.frequency.setValueAtTime(freq, when);

  over.type = 'sine';
  over.frequency.setValueAtTime(freq * 2.004, when);
  const og = ctx.createGain();
  og.gain.value = 0.35;

  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(Math.min(5400, freq * 6.5), when);
  lp.frequency.exponentialRampToValueAtTime(Math.max(420, freq * 1.4), when + 0.45);

  g.gain.setValueAtTime(0.0001, when);
  g.gain.linearRampToValueAtTime(level, when + 0.005);
  g.gain.exponentialRampToValueAtTime(0.0001, when + 0.85);

  fundamental.connect(lp);
  over.connect(og);
  og.connect(lp);
  lp.connect(g);

  routeWithPan(ctx, g, bus, pan, { dry: true, wet: true, delay: true, early: true });

  fundamental.start(when);
  over.start(when);
  fundamental.stop(when + 0.88);
  over.stop(when + 0.88);
}

function triggerBrassHorn(
  ctx: BaseAudioContext,
  bus: SpatialAudioBus,
  freq: number,
  durationSec: number,
  level: number,
  pan: number,
  when: number
): void {
  const dur = Math.max(0.4, durationSec);
  const osc1 = ctx.createOscillator();
  const osc2 = ctx.createOscillator();
  osc1.type = 'sawtooth';
  osc2.type = 'sawtooth';
  osc1.frequency.setValueAtTime(freq * 0.5, when);
  osc2.frequency.setValueAtTime(freq * 0.5, when);
  osc2.detune.setValueAtTime(6, when);

  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.Q.value = 1.6;
  lp.frequency.setValueAtTime(220, when);
  lp.frequency.exponentialRampToValueAtTime(1320, when + Math.min(0.24, dur * 0.3));
  lp.frequency.exponentialRampToValueAtTime(340, when + dur);

  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, when);
  g.gain.linearRampToValueAtTime(level, when + Math.min(0.14, dur * 0.22));
  g.gain.setValueAtTime(level * 0.8, when + dur * 0.5);
  g.gain.exponentialRampToValueAtTime(0.0001, when + dur);

  osc1.connect(lp);
  osc2.connect(lp);
  lp.connect(g);
  routeWithPan(ctx, g, bus, pan, { dry: true, wet: true, early: true });

  osc1.start(when);
  osc2.start(when);
  osc1.stop(when + dur + 0.04);
  osc2.stop(when + dur + 0.04);
}

function triggerTimpaniBoom(
  ctx: BaseAudioContext,
  bus: SpatialAudioBus,
  freq: number,
  level: number,
  when: number
): void {
  const body = ctx.createOscillator();
  const over = ctx.createOscillator();
  const g = ctx.createGain();
  const baseFreq = Math.max(42, Math.min(110, freq));

  body.type = 'sine';
  body.frequency.setValueAtTime(baseFreq * 1.55, when);
  body.frequency.exponentialRampToValueAtTime(baseFreq, when + 0.14);

  over.type = 'triangle';
  over.frequency.setValueAtTime(baseFreq * 1.5, when);
  const og = ctx.createGain();
  og.gain.setValueAtTime(0.28, when);
  og.gain.exponentialRampToValueAtTime(0.0001, when + 0.22);

  g.gain.setValueAtTime(0.0001, when);
  g.gain.linearRampToValueAtTime(level, when + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, when + 0.65);

  body.connect(g);
  over.connect(og);
  og.connect(g);
  g.connect(bus.dry);
  g.connect(bus.wet);

  body.start(when);
  over.start(when);
  body.stop(when + 0.68);
  over.stop(when + 0.25);
}

function triggerCrystalHarmonic(
  ctx: BaseAudioContext,
  bus: SpatialAudioBus,
  freq: number,
  level: number,
  pan: number,
  when: number
): void {
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq, when);
  g.gain.setValueAtTime(0.0001, when);
  g.gain.linearRampToValueAtTime(level, when + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, when + 0.95);
  osc.connect(g);
  routeWithPan(ctx, g, bus, pan, { wet: true, delay: true });
  osc.start(when);
  osc.stop(when + 0.98);
}

function triggerSoftSubPulse(
  ctx: BaseAudioContext,
  bus: SpatialAudioBus,
  freq: number,
  level: number,
  when: number
): void {
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(Math.max(45, freq * 1.4), when);
  osc.frequency.exponentialRampToValueAtTime(Math.max(36, freq), when + 0.12);
  g.gain.setValueAtTime(0.0001, when);
  g.gain.linearRampToValueAtTime(level, when + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, when + 0.28);
  osc.connect(g);
  g.connect(bus.dry);
  osc.start(when);
  osc.stop(when + 0.3);
}

function triggerChronographTick(
  ctx: BaseAudioContext,
  bus: SpatialAudioBus,
  noiseBuffer: AudioBuffer,
  level: number,
  accent: boolean,
  pan: number,
  when: number
): void {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.Q.value = accent ? 6.0 : 8.5;
  bp.frequency.setValueAtTime(accent ? 3600 : 5200, when);

  const g = ctx.createGain();
  g.gain.setValueAtTime(level, when);
  g.gain.exponentialRampToValueAtTime(0.0001, when + (accent ? 0.038 : 0.022));

  src.connect(bp);
  bp.connect(g);
  routeWithPan(ctx, g, bus, pan, { dry: true, wet: true, early: true });
  src.start(when);
  src.stop(when + 0.045);
}

function triggerHeroicBell(
  ctx: BaseAudioContext,
  bus: SpatialAudioBus,
  freq: number,
  level: number,
  pan: number,
  when: number
): void {
  const osc = ctx.createOscillator();
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(1600, when);
  lp.frequency.exponentialRampToValueAtTime(420, when + 0.65);

  const g = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(freq, when);
  g.gain.setValueAtTime(0.0001, when);
  g.gain.linearRampToValueAtTime(level, when + 0.014);
  g.gain.exponentialRampToValueAtTime(0.0001, when + 0.72);

  osc.connect(lp);
  lp.connect(g);
  routeWithPan(ctx, g, bus, pan, { dry: true, wet: true });
  osc.start(when);
  osc.stop(when + 0.75);
}

function triggerFeltPianoNote(
  ctx: BaseAudioContext,
  bus: SpatialAudioBus,
  freq: number,
  level: number,
  pan: number,
  when: number
): void {
  const osc = ctx.createOscillator();
  const harmonic = ctx.createOscillator();
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(1250, when);
  lp.frequency.exponentialRampToValueAtTime(340, when + 0.55);

  const g = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(freq, when);
  harmonic.type = 'sine';
  harmonic.frequency.setValueAtTime(freq * 2.002, when);
  const hg = ctx.createGain();
  hg.gain.value = 0.25;

  g.gain.setValueAtTime(0.0001, when);
  g.gain.linearRampToValueAtTime(level, when + 0.016);
  g.gain.exponentialRampToValueAtTime(0.0001, when + 0.65);

  osc.connect(lp);
  harmonic.connect(hg);
  hg.connect(lp);
  lp.connect(g);
  routeWithPan(ctx, g, bus, pan, { dry: true, wet: true, delay: true, early: true });
  osc.start(when);
  harmonic.start(when);
  osc.stop(when + 0.68);
  harmonic.stop(when + 0.68);
}

function triggerPunchKick(
  ctx: BaseAudioContext,
  bus: SpatialAudioBus,
  level: number,
  when: number
): void {
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(132, when);
  osc.frequency.exponentialRampToValueAtTime(42, when + 0.11);
  g.gain.setValueAtTime(level, when);
  g.gain.exponentialRampToValueAtTime(0.0001, when + 0.18);
  osc.connect(g);
  g.connect(bus.dry);
  osc.start(when);
  osc.stop(when + 0.2);
}

function triggerCrispHat(
  ctx: BaseAudioContext,
  bus: SpatialAudioBus,
  noiseBuffer: AudioBuffer,
  level: number,
  pan: number,
  when: number
): void {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.setValueAtTime(7500, when);
  const g = ctx.createGain();
  g.gain.setValueAtTime(level, when);
  g.gain.exponentialRampToValueAtTime(0.0001, when + 0.04);
  src.connect(hp);
  hp.connect(g);
  routeWithPan(ctx, g, bus, pan, { dry: true });
  src.start(when);
  src.stop(when + 0.05);
}

function triggerSnareSnap(
  ctx: BaseAudioContext,
  bus: SpatialAudioBus,
  noiseBuffer: AudioBuffer,
  level: number,
  when: number
): void {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(2100, when);
  const g = ctx.createGain();
  g.gain.setValueAtTime(level, when);
  g.gain.exponentialRampToValueAtTime(0.0001, when + 0.12);
  src.connect(bp);
  bp.connect(g);
  g.connect(bus.dry);
  g.connect(bus.wet);
  src.start(when);
  src.stop(when + 0.14);
}

function triggerSynthBass(
  ctx: BaseAudioContext,
  bus: SpatialAudioBus,
  freq: number,
  level: number,
  when: number
): void {
  const osc = ctx.createOscillator();
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(620, when);
  lp.frequency.exponentialRampToValueAtTime(180, when + 0.16);
  const g = ctx.createGain();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(freq, when);
  g.gain.setValueAtTime(level, when);
  g.gain.exponentialRampToValueAtTime(0.0001, when + 0.18);
  osc.connect(lp);
  lp.connect(g);
  g.connect(bus.dry);
  osc.start(when);
  osc.stop(when + 0.2);
}

function triggerFmPluck(
  ctx: BaseAudioContext,
  bus: SpatialAudioBus,
  freq: number,
  level: number,
  pan: number,
  when: number
): void {
  const osc = ctx.createOscillator();
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(3200, when);
  lp.frequency.exponentialRampToValueAtTime(480, when + 0.22);
  const g = ctx.createGain();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(freq, when);
  g.gain.setValueAtTime(level, when);
  g.gain.exponentialRampToValueAtTime(0.0001, when + 0.24);
  osc.connect(lp);
  lp.connect(g);
  routeWithPan(ctx, g, bus, pan, { dry: true, delay: true, wet: true });
  osc.start(when);
  osc.stop(when + 0.26);
}

function triggerMusicBoxNote(
  ctx: BaseAudioContext,
  bus: SpatialAudioBus,
  freq: number,
  level: number,
  pan: number,
  when: number
): void {
  const f = Math.min(3400, freq * 2);
  const osc = ctx.createOscillator();
  const chime = ctx.createOscillator();
  const g = ctx.createGain();
  const cg = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(f, when);
  chime.type = 'triangle';
  chime.frequency.setValueAtTime(f * 2.756, when); // Metallic tine partial
  g.gain.setValueAtTime(0.0001, when);
  g.gain.linearRampToValueAtTime(level, when + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, when + 1.45);
  cg.gain.setValueAtTime(level * 0.22, when);
  cg.gain.exponentialRampToValueAtTime(0.0001, when + 0.28);
  osc.connect(g);
  chime.connect(cg);
  cg.connect(g);
  routeWithPan(ctx, g, bus, pan, { dry: true, wet: true, delay: true });
  osc.start(when);
  chime.start(when);
  osc.stop(when + 1.5);
  chime.stop(when + 0.35);
}

function triggerMarimbaNote(
  ctx: BaseAudioContext,
  bus: SpatialAudioBus,
  freq: number,
  level: number,
  pan: number,
  when: number
): void {
  const osc = ctx.createOscillator();
  const harm = ctx.createOscillator();
  const g = ctx.createGain();
  const hg = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq, when);
  harm.type = 'sine';
  harm.frequency.setValueAtTime(freq * 4, when);
  g.gain.setValueAtTime(0.0001, when);
  g.gain.linearRampToValueAtTime(level, when + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, when + 0.58);
  hg.gain.setValueAtTime(level * 0.28, when);
  hg.gain.exponentialRampToValueAtTime(0.0001, when + 0.08);
  osc.connect(g);
  harm.connect(hg);
  hg.connect(g);
  routeWithPan(ctx, g, bus, pan, { dry: true, wet: true, early: true });
  osc.start(when);
  harm.start(when);
  osc.stop(when + 0.62);
  harm.stop(when + 0.12);
}

function triggerCelloSoloNote(
  ctx: BaseAudioContext,
  bus: SpatialAudioBus,
  freq: number,
  level: number,
  pan: number,
  when: number
): void {
  const f = Math.max(82, freq * 0.5);
  const osc = ctx.createOscillator();
  const lp = ctx.createBiquadFilter();
  const g = ctx.createGain();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(f, when);
  lp.type = 'lowpass';
  lp.Q.value = 1.6;
  lp.frequency.setValueAtTime(360, when);
  lp.frequency.exponentialRampToValueAtTime(1150, when + 0.26);
  lp.frequency.exponentialRampToValueAtTime(420, when + 1.05);
  g.gain.setValueAtTime(0.0001, when);
  g.gain.linearRampToValueAtTime(level, when + 0.14);
  g.gain.exponentialRampToValueAtTime(0.0001, when + 1.15);
  osc.connect(lp);
  lp.connect(g);
  routeWithPan(ctx, g, bus, pan, { dry: true, wet: true });
  osc.start(when);
  osc.stop(when + 1.2);
}

function triggerFlutePadNote(
  ctx: BaseAudioContext,
  bus: SpatialAudioBus,
  freq: number,
  level: number,
  pan: number,
  when: number
): void {
  const osc = ctx.createOscillator();
  const lfo = ctx.createOscillator();
  const lfoGain = ctx.createGain();
  const g = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(freq, when);
  lfo.frequency.value = 5.2;
  lfoGain.gain.value = freq * 0.008;
  lfo.connect(lfoGain);
  lfoGain.connect(osc.frequency);
  g.gain.setValueAtTime(0.0001, when);
  g.gain.linearRampToValueAtTime(level, when + 0.16);
  g.gain.exponentialRampToValueAtTime(0.0001, when + 1.05);
  osc.connect(g);
  routeWithPan(ctx, g, bus, pan, { dry: true, wet: true, delay: true });
  osc.start(when);
  lfo.start(when);
  osc.stop(when + 1.1);
  lfo.stop(when + 1.1);
}

function triggerCustomScoreEnsemble(
  ctx: BaseAudioContext,
  bus: SpatialAudioBus,
  noiseBuffer: AudioBuffer,
  score: CustomMusicScore,
  sceneIndex: number,
  when: number,
  durationSec: number,
  audioMode: SceneAudioMode,
  etherealVocal: boolean
): void {
  const resolved = resolveCustomScoreStep(score, sceneIndex, 0);
  const { section, chordFreqs, rootFreq } = resolved;
  const effectiveMode: SceneAudioMode = section.hushDrop ? 'hush' : audioMode;

  const padStyleProxy: AudioStyleId =
    score.padInstrument === 'warm-brass'
      ? 'prometheus-epic'
      : score.padInstrument === 'glass-choir'
        ? 'minimal-glass'
        : 'monument-valley';

  triggerStringsEnsemble(ctx, bus, chordFreqs, padStyleProxy, durationSec, when, effectiveMode);

  if (score.padInstrument === 'warm-brass' && effectiveMode !== 'hush') {
    triggerBrassHorn(ctx, bus, rootFreq * 0.5, Math.min(2.2, durationSec * 0.7), 0.08 * section.energy, -0.2, when);
  }
  if (etherealVocal && effectiveMode !== 'hush' && (section.energy >= 0.48 || score.padInstrument === 'glass-choir')) {
    const vocalFreq = chordFreqs[chordFreqs.length - 1] ?? rootFreq * 1.5;
    triggerEtherealVocal(
      ctx,
      bus,
      noiseBuffer,
      vocalFreq,
      Math.min(3.6, durationSec),
      0.042 * section.energy,
      score.vocalVowel,
      0.16,
      when + 0.12
    );
  }
}

function triggerCustomScoreStep(
  ctx: BaseAudioContext,
  bus: SpatialAudioBus,
  noiseBuffer: AudioBuffer,
  score: CustomMusicScore,
  sceneIndex: number,
  stepIndex: number,
  beatIntensity: number,
  when: number,
  audioMode: SceneAudioMode
): void {
  const resolved = resolveCustomScoreStep(score, sceneIndex, stepIndex);
  const { section, melodyFreq, arpFreq, bassFreq, subFreq } = resolved;
  if (section.hushDrop || audioMode === 'hush') return;

  const stepInBar = stepIndex % 8;
  const energy = Math.max(0.25, section.energy * beatIntensity);
  const pan = ((stepInBar % 4) - 1.5) * 0.24;

  // 1. AI-composed melody voice using chosen lead instrument
  if (melodyFreq) {
    const melLevel = (stepInBar === 0 ? 0.135 : 0.105) * energy;
    switch (score.leadInstrument) {
      case 'handpan':
        triggerHandpanNote(ctx, bus, melodyFreq, melLevel, pan, when);
        break;
      case 'harp':
        triggerHarpPluck(ctx, bus, melodyFreq, melLevel * 0.9, pan, when);
        break;
      case 'cello-solo':
        triggerCelloSoloNote(ctx, bus, melodyFreq, melLevel * 0.88, pan * 0.6, when);
        break;
      case 'music-box':
        triggerMusicBoxNote(ctx, bus, melodyFreq, melLevel * 0.78, pan, when);
        break;
      case 'marimba':
        triggerMarimbaNote(ctx, bus, melodyFreq, melLevel * 1.05, pan, when);
        break;
      case 'warm-synth':
        triggerFmPluck(ctx, bus, melodyFreq, melLevel * 0.85, pan, when);
        break;
      case 'flute-pad':
        triggerFlutePadNote(ctx, bus, melodyFreq, melLevel * 0.76, pan, when);
        break;
      case 'felt-piano':
      default:
        triggerFeltPianoNote(ctx, bus, melodyFreq, melLevel, pan, when);
        break;
    }
  }

  // 2. Subtle sparkling arpeggio counter-voice
  if (arpFreq && section.arpeggioDensity > 0.2) {
    triggerHarpPluck(ctx, bus, arpFreq, 0.044 * energy * section.arpeggioDensity, -pan, when + 0.01);
  }

  // 3. AI-composed bass pattern
  if (bassFreq) {
    if (score.leadInstrument === 'warm-synth' || section.percussionStyle === 'pulse') {
      triggerSynthBass(ctx, bus, bassFreq, 0.105 * energy, when);
    } else {
      triggerSoftSubPulse(ctx, bus, bassFreq, 0.15 * energy, when);
    }
  }

  // 4. Movement-specific percussion texture
  switch (section.percussionStyle) {
    case 'heartbeat':
      if (stepInBar === 0 || stepInBar === 3) {
        triggerSoftSubPulse(ctx, bus, subFreq * 2, (stepInBar === 0 ? 0.22 : 0.13) * energy, when);
      }
      break;
    case 'clockwork':
      triggerChronographTick(
        ctx,
        bus,
        noiseBuffer,
        (stepInBar % 2 === 0 ? 0.085 : 0.04) * energy,
        stepInBar % 2 === 0,
        stepInBar % 2 === 0 ? -0.22 : 0.22,
        when
      );
      break;
    case 'cinematic-tom':
      if (stepInBar === 0) triggerTimpaniBoom(ctx, bus, subFreq * 2, 0.24 * energy, when);
      if (stepInBar === 4) triggerHeroicBell(ctx, bus, (melodyFreq || subFreq * 8) * 0.5, 0.06 * energy, 0.28, when);
      break;
    case 'soft-brush':
      if (stepInBar === 2 || stepInBar === 6) {
        triggerCrispHat(ctx, bus, noiseBuffer, 0.048 * energy, stepInBar === 2 ? -0.25 : 0.25, when);
      }
      break;
    case 'pulse':
      if (stepInBar === 0 || stepInBar === 4) triggerPunchKick(ctx, bus, 0.28 * energy, when);
      if (stepInBar === 2 || stepInBar === 6) triggerCrispHat(ctx, bus, noiseBuffer, 0.058 * energy, 0.24, when);
      if (stepInBar === 4) triggerSnareSnap(ctx, bus, noiseBuffer, 0.085 * energy, when);
      break;
    case 'none':
    default:
      break;
  }
}

/**
 * Renders the full project soundtrack offline into a stereo AudioBuffer
 * supporting per-script AI-composed CustomMusicScore as well as fallback presets & custom uploaded BGM.
 */
export async function renderOfflineAudioTrack(
  project: VibeProject,
  totalDurationSec: number,
  customBuffer: AudioBuffer | null,
  sampleRate = 48000
): Promise<AudioBuffer> {
  const length = Math.max(1, Math.ceil(totalDurationSec * sampleRate));
  const offline = new OfflineAudioContext(2, length, sampleRate);
  const master = offline.createGain();
  master.gain.value = 0.86;
  master.connect(offline.destination);

  const bgmDuckBus = offline.createGain();
  bgmDuckBus.gain.value = 1.0;
  bgmDuckBus.connect(master);

  const styleId: AudioStyleId = project.audioStyleId ?? 'monument-valley';
  const preset = AUDIO_STYLE_PRESETS[styleId] ?? AUDIO_STYLE_PRESETS['monument-valley'];
  const customScore = project.customScore;
  const effectiveBpm = customScore?.bpm || project.bpm;
  const subDiv = customScore ? 2 : preset.subdivision;
  const etherealVocal = project.etherealVocal !== false;
  const bus = createSpatialBus(offline, bgmDuckBus, styleId, effectiveBpm);
  const noise = createNoiseBuffer(offline, 1.2);

  if (customBuffer) {
    const src = offline.createBufferSource();
    src.buffer = customBuffer;
    src.loop = true;
    src.connect(bgmDuckBus);
    src.start(0);
  } else {
    let tCursor = 0;
    let stepIndex = 0;
    while (tCursor < totalDurationSec) {
      const match = getSceneAtTime(project.scenes, tCursor);
      if (!match) break;
      const audioMode: SceneAudioMode = match.scene.audioMode ?? 'normal';
      const localProgress = match.localTime / Math.max(0.1, match.scene.durationSec);
      const stepDur = getEffectiveStepDurationSec(
        effectiveBpm,
        subDiv,
        match.scene.tempoScale ?? 1,
        audioMode,
        localProgress
      );
      if (customScore) {
        triggerCustomScoreStep(
          offline,
          bus,
          noise,
          customScore,
          match.index,
          stepIndex,
          match.scene.beatIntensity ?? 0.78,
          tCursor,
          audioMode
        );
      } else {
        triggerStepVoices(
          offline,
          bus,
          noise,
          styleId,
          match.index,
          match.scene.role,
          stepIndex,
          match.scene.beatIntensity ?? 0.78,
          tCursor,
          audioMode
        );
      }
      stepIndex += 1;
      tCursor += Math.max(0.07, stepDur);
    }
  }

  // Scene orchestral ensemble, ethereal choir, pre-cut risers, and transition foley
  let cursor = 0;
  for (let i = 0; i < project.scenes.length; i++) {
    const scene = project.scenes[i];
    const dur = Math.max(1, scene.durationSec);
    const audioMode: SceneAudioMode = scene.audioMode ?? 'normal';
    if (!customBuffer) {
      if (customScore) {
        triggerCustomScoreEnsemble(
          offline,
          bus,
          noise,
          customScore,
          i,
          cursor,
          dur,
          audioMode,
          etherealVocal
        );
      } else {
        triggerSceneEnsemble(
          offline,
          bus,
          noise,
          styleId,
          i,
          scene.role,
          cursor,
          dur,
          audioMode,
          etherealVocal
        );
      }
    }
    if (i > 0) {
      if (audioMode !== 'hush') {
        triggerPreTransitionRiser(offline, bus, noise, styleId, Math.max(0.01, cursor - 0.34));
      }
      triggerSceneTransitionFoley(offline, bus, noise, styleId, i, scene.role, cursor, audioMode);
    }

    // Mix per-scene AI TTS voiceover directly into the exported audio track with smooth BGM ducking
    if (project.voiceoverEnabled !== false && scene.voiceoverAudioBase64) {
      try {
        const voBuf = await offline.decodeAudioData(base64ToArrayBuffer(scene.voiceoverAudioBase64));
        const voSrc = offline.createBufferSource();
        voSrc.buffer = voBuf;
        const voGain = offline.createGain();
        voGain.gain.value = 1.1;
        voSrc.connect(voGain);
        voGain.connect(master);
        const voStart = cursor + 0.06;
        const voEnd = Math.min(totalDurationSec, voStart + voBuf.duration);
        voSrc.start(voStart);

        bgmDuckBus.gain.setValueAtTime(1.0, Math.max(0, voStart - 0.08));
        bgmDuckBus.gain.linearRampToValueAtTime(0.4, voStart + 0.05);
        bgmDuckBus.gain.setValueAtTime(0.4, Math.max(voStart + 0.06, voEnd - 0.06));
        bgmDuckBus.gain.linearRampToValueAtTime(1.0, Math.min(totalDurationSec, voEnd + 0.16));
      } catch {
        // Skip invalid clip gracefully
      }
    }

    cursor += dur;
  }

  return offline.startRendering();
}
