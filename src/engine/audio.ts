import { createSeededRandom, getSceneAtTime } from './layout';
import {
  AUDIO_STYLE_PRESETS,
  computeAuditionSceneEvents,
  getChordScaleForScene,
  getEffectiveStepDurationSec,
} from './audioStyles';
import type { AudioStyleId, SceneAudioMode, SceneRole, VibeProject } from '../types/vibe';

interface SpatialAudioBus {
  dry: GainNode;
  wet: GainNode;
  delaySend: GainNode;
  cleanup: () => void;
}

/**
 * Generates a deterministic stereo impulse response for lush Monument Valley / temple hall resonance.
 */
function createReverbImpulse(ctx: BaseAudioContext, decaySec: number): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(sampleRate * decaySec));
  const impulse = ctx.createBuffer(2, length, sampleRate);
  const rng = createSeededRandom(4242);

  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < length; i++) {
      const progress = i / length;
      const env = Math.pow(1 - progress, 2.4);
      const white = (rng() * 2 - 1) * env;
      // Gentle warm damping filter on reverb tail
      lp = lp * 0.62 + white * 0.38;
      data[i] = lp * 0.55;
    }
  }
  return impulse;
}

function createNoiseBuffer(ctx: BaseAudioContext, durationSec = 1.0): AudioBuffer {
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

function createSpatialBus(
  ctx: BaseAudioContext,
  dest: AudioNode,
  styleId: AudioStyleId,
  bpm: number
): SpatialAudioBus {
  const preset = AUDIO_STYLE_PRESETS[styleId] ?? AUDIO_STYLE_PRESETS['monument-valley'];

  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.value = -14;
  compressor.knee.value = 18;
  compressor.ratio.value = 3.2;
  compressor.attack.value = 0.008;
  compressor.release.value = 0.22;
  compressor.connect(dest);

  const dry = ctx.createGain();
  dry.gain.value = 1.0 - preset.reverbMix * 0.35;
  dry.connect(compressor);

  const wet = ctx.createGain();
  wet.gain.value = preset.reverbMix;

  let convolver: ConvolverNode | null = null;
  try {
    convolver = ctx.createConvolver();
    convolver.buffer = createReverbImpulse(ctx, preset.reverbDecaySec);
    wet.connect(convolver);
    convolver.connect(compressor);
  } catch {
    wet.connect(compressor);
  }

  // Dotted-8th stereo shimmer delay for Monument Valley / Minimal Glass
  const delaySend = ctx.createGain();
  delaySend.gain.value = styleId === 'monument-valley' || styleId === 'minimal-glass' ? 0.28 : 0.14;
  const delay = ctx.createDelay(1.5);
  const beatDur = 60 / Math.max(50, bpm);
  delay.delayTime.value = Math.min(0.95, beatDur * 0.75);
  const delayFb = ctx.createGain();
  delayFb.gain.value = styleId === 'monument-valley' ? 0.34 : 0.2;
  const delayFilter = ctx.createBiquadFilter();
  delayFilter.type = 'lowpass';
  delayFilter.frequency.value = 1900;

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
    cleanup: () => {
      try {
        dry.disconnect();
        wet.disconnect();
        delaySend.disconnect();
        delay.disconnect();
        delayFb.disconnect();
        delayFilter.disconnect();
        convolver?.disconnect();
        compressor.disconnect();
      } catch {
        // Ignore teardown errors
      }
    },
  };
}

/**
 * Multi-style adaptive Web Audio synthesizer for no-voiceover VIBE videos.
 * Supports Monument Valley harmonic resonance, Prometheus clockwork epic,
 * Minimalist felt piano, and Kinetic electronic pulse — both live and offline export.
 */
export class VibeAudioEngine {
  private ctx: AudioContext | null = null;
  private gainNode: GainNode | null = null;
  private bus: SpatialAudioBus | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private customAudioBuffer: AudioBuffer | null = null;
  private customSource: AudioBufferSourceNode | null = null;

  private isPlaying = false;
  private timerId: number | null = null;
  private auditionTimers: number[] = [];
  private auditionEndCb: (() => void) | null = null;

  private lastStepIndex = -1;
  private lastSceneId = '';
  private lastRiserSceneId = '';
  private volume = 0.72;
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

  public async loadCustomAudioFile(file: File): Promise<{ duration: number; name: string }> {
    this.ensureContext();
    const arrayBuffer = await file.arrayBuffer();
    const decoded = await this.ctx!.decodeAudioData(arrayBuffer);
    this.customAudioBuffer = decoded;
    return { duration: decoded.duration, name: file.name };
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
      this.noiseBuffer = createNoiseBuffer(this.ctx, 1.2);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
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
   * including ambient pad, rhythmic melody, and a simulated scene-transition foley at 4s.
   */
  public auditionStyle(
    styleId: AudioStyleId,
    bpm?: number,
    onEnded?: () => void
  ): void {
    this.ensureContext();
    this.stop();
    if (!this.ctx || !this.gainNode) return;

    const preset = AUDIO_STYLE_PRESETS[styleId] ?? AUDIO_STYLE_PRESETS['monument-valley'];
    const effectiveBpm = bpm || preset.recommendedBpm;
    const durationSec = 8;
    const plan = computeAuditionSceneEvents(styleId, effectiveBpm, durationSec);

    this.bus = createSpatialBus(this.ctx, this.gainNode, styleId, effectiveBpm);
    this.auditionEndCb = onEnded ?? null;

    const baseTime = this.ctx.currentTime + 0.04;
    const noise = this.noiseBuffer ?? createNoiseBuffer(this.ctx, 1.2);

    // Scene 0 Pad (0s -> 4s) & Scene 1 Pad (4s -> 8s)
    triggerScenePad(this.ctx, this.bus, styleId, 0, 'hook', baseTime, 4.1);
    triggerScenePad(this.ctx, this.bus, styleId, 1, 'core', baseTime + 4.0, 4.0);

    // Transition foley at start & 4.0s mid-audition cut
    triggerSceneTransitionFoley(this.ctx, this.bus, noise, styleId, 0, 'hook', baseTime);
    triggerPreTransitionRiser(this.ctx, this.bus, noise, styleId, baseTime + 3.65);
    triggerSceneTransitionFoley(this.ctx, this.bus, noise, styleId, 1, 'core', baseTime + 4.0);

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
        0.82,
        baseTime + tOffset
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
    const subDiv = preset.subdivision;

    this.isPlaying = true;
    this.bus = createSpatialBus(this.ctx, this.gainNode, styleId, project.bpm);
    this.lastStepIndex = -1;
    let nextStepProjectSec = startTimeSec;
    this.lastSceneId = '';
    this.lastRiserSceneId = '';

    if (this.customAudioBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.customAudioBuffer;
      src.loop = true;
      src.connect(this.gainNode);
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

        // Trigger harmonic pad + scene-cut foley when entering a new scene
        if (match.scene.id !== this.lastSceneId) {
          this.lastSceneId = match.scene.id;
          nextStepProjectSec = t;
          if (!this.customAudioBuffer) {
            const remaining = Math.max(1.2, match.scene.durationSec - match.localTime);
            triggerScenePad(
              this.ctx,
              this.bus,
              styleId,
              match.index,
              match.scene.role,
              nowAudio,
              remaining,
              audioMode
            );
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
        }

        // Trigger subtle pre-transition tension swell 0.35s before the next cut (skip during hush)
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

        // Adaptive subdivision pulse (respects tempoScale, accelerando, hush & sunrise-major)
        if (!this.customAudioBuffer && t >= nextStepProjectSec - 0.005) {
          const stepDur = getEffectiveStepDurationSec(
            project.bpm,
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
    this.stopCustomSource();
    if (this.bus) {
      this.bus.cleanup();
      this.bus = null;
    }
  }
}

/* -------------------------------------------------------------------------- */
/*  Shared Procedural Instrument & Foley Synthesizers (Live & Offline Synced) */
/* -------------------------------------------------------------------------- */

function triggerScenePad(
  ctx: BaseAudioContext,
  bus: SpatialAudioBus,
  styleId: AudioStyleId,
  sceneIndex: number,
  role: SceneRole,
  when: number,
  durationSec: number,
  audioMode: SceneAudioMode = 'normal'
): void {
  const harmony = getChordScaleForScene(styleId, sceneIndex, role, audioMode);
  const dur = Math.max(0.8, durationSec);

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  const baseCutoff =
    audioMode === 'hush'
      ? 240
      : audioMode === 'sunrise-major'
        ? 900
        : styleId === 'monument-valley'
          ? 540
          : styleId === 'prometheus-epic'
            ? 320
            : 680;
  const peakCutoff =
    audioMode === 'hush'
      ? 360
      : audioMode === 'sunrise-major'
        ? 1850
        : styleId === 'monument-valley'
          ? 1150
          : styleId === 'prometheus-epic'
            ? 880
            : 1250;
  filter.frequency.setValueAtTime(baseCutoff, when);
  filter.frequency.exponentialRampToValueAtTime(peakCutoff, when + Math.min(2.2, dur * 0.55));
  filter.frequency.exponentialRampToValueAtTime(baseCutoff, when + dur);

  const env = ctx.createGain();
  const level =
    audioMode === 'hush'
      ? 0.028
      : audioMode === 'sunrise-major'
        ? 0.072
        : styleId === 'prometheus-epic'
          ? 0.085
          : 0.068;
  env.gain.setValueAtTime(0.0001, when);
  env.gain.linearRampToValueAtTime(level, when + Math.min(0.65, dur * 0.25));
  env.gain.setValueAtTime(level * 0.85, when + Math.max(0.2, dur - 0.5));
  env.gain.exponentialRampToValueAtTime(0.0001, when + dur);

  filter.connect(env);
  env.connect(bus.dry);
  env.connect(bus.wet);

  const voices = harmony.padFreqs.slice(0, audioMode === 'sunrise-major' ? 4 : 3);
  for (let i = 0; i < voices.length; i++) {
    const osc = ctx.createOscillator();
    osc.type =
      styleId === 'prometheus-epic' && i === 0 && audioMode === 'normal'
        ? 'sawtooth'
        : 'triangle';
    osc.frequency.setValueAtTime(voices[i], when);
    osc.detune.setValueAtTime((i - 1) * 5.5, when);
    osc.connect(filter);
    osc.start(when);
    osc.stop(when + dur + 0.05);
  }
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
  // Subtle round-robin detune (+/- 5 cents) keeps consecutive hits organic
  const rrJitter = 1 + (((stepIndex * 1103515245 + 12345) & 0xff) / 255 - 0.5) * 0.006;

  if (styleId === 'monument-valley' || audioMode === 'sunrise-major') {
    const pattern = [0, 2, 4, -1, 5, 3, 2, -1];
    const noteIdx = pattern[stepInBar];
    if (noteIdx >= 0) {
      const freq = harmony.scaleFreqs[noteIdx % harmony.scaleFreqs.length] * rrJitter;
      triggerKalimbaPluck(ctx, bus, freq, 0.13 * intensity, when);
    }
    // In sunrise-major mode, actively withdraw heavy sub-bass pressure (<150Hz)
    if (stepInBar === 0 && audioMode !== 'sunrise-major') {
      triggerSoftSubPulse(ctx, bus, harmony.subFreq * 2, 0.18 * intensity, when);
    }
    if (stepInBar === 4 || (audioMode === 'sunrise-major' && stepInBar === 0)) {
      triggerCrystalHarmonic(ctx, bus, harmony.scaleFreqs[4] * 2, 0.05 * intensity, when);
    }
    return;
  }

  if (styleId === 'prometheus-epic') {
    const isAccent = stepInBar % 2 === 0;
    triggerChronographTick(ctx, bus, noiseBuffer, isAccent ? 0.095 : 0.045, isAccent, when);

    if (stepInBar === 0) {
      triggerSoftSubPulse(ctx, bus, harmony.subFreq * 2, 0.28 * intensity, when);
      triggerHeroicBell(ctx, bus, harmony.rootFreq, 0.1 * intensity, when);
    } else if (stepInBar === 4) {
      triggerHeroicBell(ctx, bus, harmony.scaleFreqs[3] || harmony.rootFreq * 1.5, 0.08 * intensity, when);
    }
    return;
  }

  if (styleId === 'minimal-glass') {
    const pattern = [0, 2, 4, 2, 5, 4, 2, 1];
    const freq = harmony.scaleFreqs[pattern[stepInBar] % harmony.scaleFreqs.length] * rrJitter;
    triggerFeltPianoNote(ctx, bus, freq, (stepInBar === 0 ? 0.15 : 0.1) * intensity, when);

    if (stepInBar === 0 || stepInBar === 3 || stepInBar === 6) {
      triggerCrystalHarmonic(ctx, bus, freq * 2, 0.03 * intensity, when);
    }
    return;
  }

  // kinetic-synth
  if (stepInBar === 0 || stepInBar === 4) {
    triggerPunchKick(ctx, bus, 0.34 * intensity, when);
  }
  if (stepInBar === 2 || stepInBar === 6) {
    triggerCrispHat(ctx, bus, noiseBuffer, 0.07 * intensity, when);
  }
  if (stepInBar === 4) {
    triggerSnareSnap(ctx, bus, noiseBuffer, 0.11 * intensity, when);
  }
  const bassFreq = stepInBar % 2 === 0 ? harmony.subFreq * 2 : harmony.subFreq * 4;
  triggerSynthBass(ctx, bus, bassFreq, 0.12 * intensity, when);
  if (stepInBar % 2 === 1 || stepInBar === 0) {
    const pluckFreq = harmony.scaleFreqs[(stepInBar * 3) % harmony.scaleFreqs.length] * rrJitter;
    triggerFmPluck(ctx, bus, pluckFreq, 0.09 * intensity, when);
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
  filter.frequency.exponentialRampToValueAtTime(styleId === 'kinetic-synth' ? 3200 : 1400, when + dur);

  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, when);
  g.gain.exponentialRampToValueAtTime(styleId === 'monument-valley' ? 0.055 : 0.075, when + dur * 0.92);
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
    triggerCrystalHarmonic(ctx, bus, harmony.scaleFreqs[0] * 2, 0.05, when);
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
    sg.gain.setValueAtTime(0.09, when);
    sg.gain.exponentialRampToValueAtTime(0.0001, when + 0.26);
    stone.connect(lp);
    lp.connect(sg);
    sg.connect(bus.dry);
    sg.connect(bus.wet);
    stone.start(when);
    stone.stop(when + 0.28);

    triggerCrystalHarmonic(ctx, bus, harmony.scaleFreqs[0] * 2, 0.085, when);
    triggerCrystalHarmonic(ctx, bus, harmony.scaleFreqs[2] * 2, 0.07, when + 0.08);
    return;
  }

  if (styleId === 'prometheus-epic') {
    triggerSoftSubPulse(ctx, bus, 48, 0.34, when);
    triggerChronographTick(ctx, bus, noiseBuffer, 0.14, true, when);
    triggerHeroicBell(ctx, bus, harmony.rootFreq * 2, 0.09, when + 0.02);
    return;
  }

  if (styleId === 'minimal-glass') {
    triggerCrystalHarmonic(ctx, bus, harmony.scaleFreqs[4] * 2, 0.07, when);
    triggerFeltPianoNote(ctx, bus, harmony.rootFreq, 0.14, when);
    return;
  }

  triggerPunchKick(ctx, bus, 0.36, when);
  triggerFmPluck(ctx, bus, harmony.scaleFreqs[0] * 2, 0.11, when);
}

/* --- Individual Micro-Synthesized Acoustic Voices --- */

function triggerKalimbaPluck(
  ctx: BaseAudioContext,
  bus: SpatialAudioBus,
  freq: number,
  level: number,
  when: number
): void {
  const osc = ctx.createOscillator();
  const over = ctx.createOscillator();
  const g = ctx.createGain();
  const overG = ctx.createGain();

  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq, when);

  // Woody marimba/kalimba percussive 4x overtone
  over.type = 'triangle';
  over.frequency.setValueAtTime(freq * 3.98, when);
  overG.gain.setValueAtTime(level * 0.35, when);
  overG.gain.exponentialRampToValueAtTime(0.0001, when + 0.032);

  g.gain.setValueAtTime(0.0001, when);
  g.gain.linearRampToValueAtTime(level, when + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, when + 0.42);

  osc.connect(g);
  over.connect(overG);
  overG.connect(g);

  g.connect(bus.dry);
  g.connect(bus.delaySend);
  g.connect(bus.wet);

  osc.start(when);
  over.start(when);
  osc.stop(when + 0.44);
  over.stop(when + 0.05);
}

function triggerCrystalHarmonic(
  ctx: BaseAudioContext,
  bus: SpatialAudioBus,
  freq: number,
  level: number,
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
  g.connect(bus.wet);
  g.connect(bus.delaySend);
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
  g.connect(bus.dry);
  g.connect(bus.wet);
  src.start(when);
  src.stop(when + 0.045);
}

function triggerHeroicBell(
  ctx: BaseAudioContext,
  bus: SpatialAudioBus,
  freq: number,
  level: number,
  when: number
): void {
  const osc = ctx.createOscillator();
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(1400, when);
  lp.frequency.exponentialRampToValueAtTime(420, when + 0.65);

  const g = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(freq, when);
  g.gain.setValueAtTime(0.0001, when);
  g.gain.linearRampToValueAtTime(level, when + 0.014);
  g.gain.exponentialRampToValueAtTime(0.0001, when + 0.72);

  osc.connect(lp);
  lp.connect(g);
  g.connect(bus.dry);
  g.connect(bus.wet);
  osc.start(when);
  osc.stop(when + 0.75);
}

function triggerFeltPianoNote(
  ctx: BaseAudioContext,
  bus: SpatialAudioBus,
  freq: number,
  level: number,
  when: number
): void {
  const osc = ctx.createOscillator();
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(1050, when);
  lp.frequency.exponentialRampToValueAtTime(340, when + 0.52);

  const g = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(freq, when);
  g.gain.setValueAtTime(0.0001, when);
  g.gain.linearRampToValueAtTime(level, when + 0.018); // Soft felt hammer attack
  g.gain.exponentialRampToValueAtTime(0.0001, when + 0.58);

  osc.connect(lp);
  lp.connect(g);
  g.connect(bus.dry);
  g.connect(bus.wet);
  g.connect(bus.delaySend);
  osc.start(when);
  osc.stop(when + 0.6);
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
  g.connect(bus.dry);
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
  g.connect(bus.dry);
  g.connect(bus.delaySend);
  g.connect(bus.wet);
  osc.start(when);
  osc.stop(when + 0.26);
}

/**
 * Renders the full project soundtrack offline into a stereo AudioBuffer
 * with identical convolution reverb, harmonic progression, and transition foley.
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
  master.gain.value = 0.84;
  master.connect(offline.destination);

  const styleId: AudioStyleId = project.audioStyleId ?? 'monument-valley';
  const preset = AUDIO_STYLE_PRESETS[styleId] ?? AUDIO_STYLE_PRESETS['monument-valley'];
  const bus = createSpatialBus(offline, master, styleId, project.bpm);
  const noise = createNoiseBuffer(offline, 1.2);

  if (customBuffer) {
    const src = offline.createBufferSource();
    src.buffer = customBuffer;
    src.loop = true;
    src.connect(master);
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
        project.bpm,
        preset.subdivision,
        match.scene.tempoScale ?? 1,
        audioMode,
        localProgress
      );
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
      stepIndex += 1;
      tCursor += Math.max(0.07, stepDur);
    }
  }

  // Scene pads, pre-cut risers, and scene-transition foley chimes
  let cursor = 0;
  for (let i = 0; i < project.scenes.length; i++) {
    const scene = project.scenes[i];
    const dur = Math.max(1, scene.durationSec);
    const audioMode: SceneAudioMode = scene.audioMode ?? 'normal';
    if (!customBuffer) {
      triggerScenePad(offline, bus, styleId, i, scene.role, cursor, dur, audioMode);
    }
    if (i > 0) {
      if (audioMode !== 'hush') {
        triggerPreTransitionRiser(offline, bus, noise, styleId, Math.max(0.01, cursor - 0.34));
      }
      triggerSceneTransitionFoley(offline, bus, noise, styleId, i, scene.role, cursor, audioMode);
    }
    cursor += dur;
  }

  return offline.startRendering();
}
