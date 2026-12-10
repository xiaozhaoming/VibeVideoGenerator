import type { AudioSpec } from '../../domain/creativeProjectV3';
import type { AudioComposerAdapter, AudioComposerContext } from '../adapterRegistry';

const midiFrequency = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);
function chooseWaveform(timbre: string): OscillatorType {
  const value = timbre.toLowerCase();
  if (value.includes('brass') || value.includes('saw') || value.includes('synth')) return 'sawtooth';
  if (value.includes('bell') || value.includes('glass') || value.includes('pluck')) return 'triangle';
  return 'sine';
}
function scaleFromHarmony(harmony: string): number[] {
  const value = harmony.toLowerCase();
  if (value.includes('minor') || value.includes('dorian') || value.includes('悲')) return [0, 2, 3, 5, 7, 9, 10];
  if (value.includes('lydian') || value.includes('明亮')) return [0, 2, 4, 6, 7, 9, 11];
  return [0, 2, 4, 5, 7, 9, 11];
}
function scheduleTone(ctx: OfflineAudioContext, master: GainNode, when: number, duration: number, midi: number,
  waveform: OscillatorType, amplitude: number, pan: number, filterCutoff: number) {
  const totalDuration = ctx.length / ctx.sampleRate;
  if (when >= totalDuration || duration <= 0 || when < 0) return;
  const osc = ctx.createOscillator();
  const filter = ctx.createBiquadFilter();
  const envelope = ctx.createGain();
  const panner = ctx.createStereoPanner();
  osc.type = waveform;
  osc.frequency.setValueAtTime(midiFrequency(midi), when);
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(filterCutoff, when);
  panner.pan.setValueAtTime(Math.max(-1, Math.min(1, pan)), when);
  const end = Math.min(totalDuration, when + duration);
  const attackEnd = Math.min(end, when + Math.min(0.12, Math.max(0.01, duration * 0.18)));
  envelope.gain.setValueAtTime(0.0001, when);
  envelope.gain.exponentialRampToValueAtTime(Math.max(0.0002, amplitude), attackEnd);
  envelope.gain.setValueAtTime(Math.max(0.0002, amplitude), Math.max(attackEnd, end - 0.12));
  envelope.gain.exponentialRampToValueAtTime(0.0001, end);
  osc.connect(filter); filter.connect(envelope); envelope.connect(panner); panner.connect(master);
  osc.start(when); osc.stop(end + 0.015);
}

export function hasProceduralMusicIntent(audioSpec: AudioSpec): boolean {
  return audioSpec.arrangement.length > 0 && audioSpec.instrumentation.length > 0;
}

export async function composeProceduralAudio(input: AudioComposerContext): Promise<AudioBuffer> {
  const sampleRate = input.sampleRate ?? 48000;
  const durationSec = Math.max(1, Math.min(180, input.durationSec));
  const offline = new OfflineAudioContext(2, Math.ceil(durationSec * sampleRate), sampleRate);
  const master = offline.createGain();
  const compressor = offline.createDynamicsCompressor();
  master.gain.value = 0.72;
  compressor.threshold.value = -18; compressor.knee.value = 14;
  compressor.ratio.value = 2.5; compressor.attack.value = 0.012; compressor.release.value = 0.22;
  master.connect(compressor); compressor.connect(offline.destination);

  const spec = input.audioSpec;
  const bpm = Math.max(45, Math.min(180, spec.tempo.bpm ?? 92));
  const beatSec = 60 / bpm;
  const scale = scaleFromHarmony(String(spec.grammar.parameters.harmonicLanguage ?? 'major'));
  const rootMidi = typeof spec.grammar.parameters.rootMidi === 'number' ? spec.grammar.parameters.rootMidi : 48;
  const texture = String(spec.grammar.parameters.texture ?? 'warm sustained synth');
  const waveform = chooseWaveform(spec.instrumentation.map(item => item.timbre).join(' ') + ' ' + texture);
  const cutoff = /dark|warm|soft|low/i.test(texture) ? 1800 : 6200;
  const sections = hasProceduralMusicIntent(spec) ? spec.arrangement : [];
  let chordIndex = 0;
  for (const section of sections) {
    const start = Math.max(0, section.startSec);
    const end = Math.min(durationSec, section.startSec + section.durationSec);
    if (end <= start) continue;
    const barSec = beatSec * 4;
    for (let barStart = start; barStart < end; barStart += barSec) {
      const chordRoot = rootMidi + [0, 5, 3, 7][chordIndex % 4];
      const intensityPoint = [...spec.emotionalArc].reverse().find(point => point.timeSec <= barStart);
      const intensity = Math.max(0.08, Math.min(1, intensityPoint?.intensity ?? 0.45));
      const barDuration = Math.min(barSec * 0.94, end - barStart);
      [0, 2, 4].map(degree => chordRoot + (scale[degree] ?? 7)).forEach((midi, noteIndex) => {
        scheduleTone(offline, master, barStart, barDuration, midi, waveform,
          (noteIndex === 0 ? 0.085 : 0.045) * intensity, (noteIndex - 1) * 0.28, cutoff);
      });
      if (spec.instrumentation.some(item => /bass|低音/i.test(item.role + item.timbre))) {
        scheduleTone(offline, master, barStart, barDuration, chordRoot - 12, 'sine', 0.09 * intensity, 0, 520);
      }
      chordIndex++;
    }
  }

  const hasPulse = hasProceduralMusicIntent(spec)
    && spec.instrumentation.some(item => /percussion|pulse|drum|打击/i.test(item.role + item.timbre));
  if (hasPulse) for (let time = 0; time < durationSec; time += beatSec) {
    scheduleTone(offline, master, time, Math.min(0.11, beatSec * 0.3), rootMidi - 24, 'sine', 0.12, 0, 900);
  }

  // Synthesized tonal foley follows the V3 foley track. No sample library is implied.
  const foleyTrack = input.timeline?.tracks.find(track => track.kind === 'foley');
  for (const clip of foleyTrack?.clips ?? []) {
    const intent = String(clip.metadata.intent ?? '').toLowerCase();
    const pitchOffset = intent.includes('impact') || intent.includes('撞') ? 0 : 12;
    scheduleTone(offline, master, clip.startSec, Math.min(0.22, clip.durationSec), rootMidi + pitchOffset,
      'triangle', 0.025, 0.18, 3200);
  }
  return offline.startRendering();
}

export const proceduralAudioComposer: AudioComposerAdapter = {
  manifest: {
    id: 'composer.procedural-web-audio', version: '1.0.0', label: 'Procedural Web Audio Composer',
    description: 'Parameter-driven tonal beds, harmony, envelopes, stereo mix and simple synthesized foley. Not a sample library, TTS system or human performance.',
    capabilities: ['procedural-synth', 'basic-harmonic-synthesis', 'envelope-automation', 'stereo-mix', 'synthesized-foley'],
    maxDurationSec: 180,
  },
  compose: composeProceduralAudio,
};
