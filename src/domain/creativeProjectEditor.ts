import type {
  AudioCue, AudioSpec, CreativeProjectSpecV3, Shot, TimelineClip, TimelineTrack,
} from './creativeProjectV3';
import { resolveProductionPlan } from '../production/planner';

export type EditableShotFields = Pick<Shot, 'purpose' | 'narrationOrText' | 'visualDescription' | 'durationSec'>;
export type ShotPatch = Partial<EditableShotFields> & Partial<Pick<Shot, 'visualIntent' | 'audioCues' | 'transitionOut'>>;

function withShots(project: CreativeProjectSpecV3, sourceShots: Shot[]): CreativeProjectSpecV3 {
  if (!sourceShots.length) throw new Error('A V3 project must contain at least one shot.');
  const shots = sourceShots.map((shot, index) => {
    if (!Number.isFinite(shot.durationSec) || shot.durationSec <= 0) {
      throw new Error('Shot duration must be a positive finite number: ' + shot.id);
    }
    return { ...shot, order: index + 1 };
  });
  const durationSec = Number(shots.reduce((sum, shot) => sum + shot.durationSec, 0).toFixed(3));
  const previousDuration = Math.max(0.001, project.timeline.durationSec);
  const scale = durationSec / previousDuration;
  const arrangement = project.audioSpec.arrangement.map(section => ({
    ...section,
    startSec: Number((section.startSec * scale).toFixed(3)),
    durationSec: Number((section.durationSec * scale).toFixed(3)),
  }));
  const audioSpec = {
    ...project.audioSpec,
    arrangement,
    emotionalArc: project.audioSpec.emotionalArc.map(point => ({
      ...point, timeSec: Number((point.timeSec * scale).toFixed(3)),
    })),
    foley: project.audioSpec.foley.map(item => ({
      ...item, shotIds: item.shotIds.filter(id => shots.some(shot => shot.id === id)),
    })).filter(item => item.shotIds.length > 0),
    cues: project.audioSpec.cues.filter(cue => shots.some(shot => shot.id === cue.shotId)).map(cue => ({
      ...cue, offsetSec: Number((cue.offsetSec * scale).toFixed(3)),
    })),
  };

  let cursor = 0;
  const videoClips: TimelineClip[] = shots.map(shot => {
    const clip: TimelineClip = {
      id: 'video-' + shot.id, sourceId: shot.id, startSec: cursor, durationSec: shot.durationSec,
      transitionOut: shot.transitionOut, metadata: { purpose: shot.purpose },
    };
    cursor += shot.durationSec;
    return clip;
  });
  const musicSections = arrangement.length ? arrangement : [{
    id: 'music-bed', label: 'Music bed', startSec: 0, durationSec, intent: audioSpec.brief,
  }];
  const tracks: TimelineTrack[] = [
    { id: 'track-video-main', kind: 'video', name: '画面', clips: videoClips },
    { id: 'track-music-main', kind: 'music', name: '音乐', clips: musicSections.map(section => ({
      id: 'music-' + section.id, sourceId: section.id, startSec: section.startSec,
      durationSec: Math.max(0.001, Math.min(section.durationSec, durationSec - section.startSec)),
      metadata: { label: section.label, intent: section.intent },
    })) },
  ];
  const cueClips = new Map<string, TimelineClip[]>();
  cursor = 0;
  for (const shot of shots) {
    for (const cue of shot.audioCues as AudioCue[]) {
      const kind = cue.kind === 'voiceover' ? 'voiceover'
        : cue.kind === 'foley' || cue.kind === 'ambience' ? 'foley' : undefined;
      if (!kind) continue;
      const startSec = cursor + cue.offsetSec;
      const available = durationSec - startSec;
      if (available <= 0) continue;
      const clips = cueClips.get(kind) ?? [];
      clips.push({
        id: cue.id, sourceId: cue.assetRef ?? cue.id, startSec,
        durationSec: Math.max(0.001, Math.min(cue.durationSec ?? shot.durationSec, available)),
        metadata: { intent: cue.intent, shotId: shot.id, cueKind: cue.kind },
      });
      cueClips.set(kind, clips);
    }
    cursor += shot.durationSec;
  }
  for (const kind of ['voiceover', 'foley']) {
    const clips = cueClips.get(kind);
    if (clips?.length) tracks.push({
      id: 'track-' + kind, kind, name: kind === 'voiceover' ? '旁白' : '拟音与环境声', clips,
    });
  }
  cursor = 0;
  const captions = shots.flatMap(shot => {
    const startSec = cursor;
    cursor += shot.durationSec;
    return shot.narrationOrText.trim() ? [{
      id: 'caption-' + shot.id, sourceId: shot.id, startSec,
      durationSec: shot.durationSec, metadata: { text: shot.narrationOrText },
    }] : [];
  });
  if (captions.length) tracks.push({ id: 'track-captions', kind: 'captions', name: '字幕', clips: captions });

  const next: CreativeProjectSpecV3 = {
    ...project,
    updatedAt: new Date().toISOString(),
    brief: { ...project.brief, targetDurationSec: durationSec },
    storyboard: { ...project.storyboard, shots, totalDurationSec: durationSec },
    visualSpec: {
      ...project.visualSpec,
      shots: shots.flatMap(shot => shot.visualIntent ? [{ shotId: shot.id, intent: shot.visualIntent }] : []),
    },
    audioSpec,
    timeline: { durationSec, tracks },
  };
  const resolution = resolveProductionPlan(next);
  next.productionPlan = resolution.productionPlan;
  next.qualityReport = {
    ...resolution.qualityReport,
    checks: [
      ...project.qualityReport.checks.filter(check =>
        !['renderer-capability-resolution', 'audio-capability-resolution', 'preview-export-parity', 'a-v-sync'].includes(check.id)),
      ...resolution.qualityReport.checks,
    ],
  };
  return next;
}

export function updateCreativeShot(project: CreativeProjectSpecV3, shotId: string, patch: ShotPatch): CreativeProjectSpecV3 {
  const exists = project.storyboard.shots.some(shot => shot.id === shotId);
  if (!exists) throw new Error('Shot not found: ' + shotId);
  return withShots(project, project.storyboard.shots.map(shot => shot.id === shotId ? { ...shot, ...patch } : shot));
}

function newId(prefix: string): string {
  return prefix + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
}
function createNewShot(project: CreativeProjectSpecV3, id: string): Shot {
  return {
    id, order: project.storyboard.shots.length + 1, purpose: '新镜头',
    narrationOrText: '在这里补充这一个镜头要让观众理解的内容。',
    visualDescription: '根据内容和当前视觉 Grammar 设计画面。',
    durationSec: 4,
    visualIntent: {
      grammarId: project.visualSpec.masterSystem.grammarId,
      grammarVersion: project.visualSpec.masterSystem.grammarVersion,
      parameters: { ...project.visualSpec.masterSystem.parameters },
      requiredCapabilities: [...project.visualSpec.requiredCapabilities],
      preferredRendererIds: [...project.visualSpec.preferredRendererIds],
      previewFidelity: project.visualSpec.previewFidelity,
    },
    audioCues: [], annotations: {},
  };
}
export function addCreativeShot(project: CreativeProjectSpecV3): CreativeProjectSpecV3 {
  return withShots(project, [...project.storyboard.shots, createNewShot(project, newId('shot'))]);
}
export function duplicateCreativeShot(project: CreativeProjectSpecV3, shotId: string): CreativeProjectSpecV3 {
  const index = project.storyboard.shots.findIndex(shot => shot.id === shotId);
  if (index < 0) throw new Error('Shot not found: ' + shotId);
  const source = project.storyboard.shots[index];
  const id = newId('shot');
  const copy: Shot = {
    ...source, id, order: index + 2,
    audioCues: source.audioCues.map(cue => ({ ...cue, id: newId('cue') })),
    annotations: { ...source.annotations },
    visualIntent: source.visualIntent ? { ...source.visualIntent, parameters: { ...source.visualIntent.parameters } } : undefined,
  };
  const shots = [...project.storyboard.shots];
  shots.splice(index + 1, 0, copy);
  return withShots(project, shots);
}
export function deleteCreativeShot(project: CreativeProjectSpecV3, shotId: string): CreativeProjectSpecV3 {
  if (project.storyboard.shots.length <= 1) throw new Error('A V3 project must retain at least one shot.');
  const shots = project.storyboard.shots.filter(shot => shot.id !== shotId);
  if (shots.length === project.storyboard.shots.length) throw new Error('Shot not found: ' + shotId);
  return withShots(project, shots);
}
export function moveCreativeShot(project: CreativeProjectSpecV3, shotId: string, direction: -1 | 1): CreativeProjectSpecV3 {
  const index = project.storyboard.shots.findIndex(shot => shot.id === shotId);
  const target = index + direction;
  if (index < 0 || target < 0 || target >= project.storyboard.shots.length) return project;
  const shots = [...project.storyboard.shots];
  const [shot] = shots.splice(index, 1);
  shots.splice(target, 0, shot);
  return withShots(project, shots);
}


export function updateCreativeAudioSpec(project: CreativeProjectSpecV3, patch: Partial<AudioSpec>): CreativeProjectSpecV3 {
  const audioSpec: AudioSpec = {
    ...project.audioSpec,
    ...patch,
    grammar: patch.grammar ? {
      ...project.audioSpec.grammar, ...patch.grammar,
      parameters: { ...project.audioSpec.grammar.parameters, ...patch.grammar.parameters },
    } : project.audioSpec.grammar,
    tempo: patch.tempo ? { ...project.audioSpec.tempo, ...patch.tempo } : project.audioSpec.tempo,
    voice: patch.voice ? { ...project.audioSpec.voice, ...patch.voice } : project.audioSpec.voice,
  };
  if (audioSpec.tempo.bpm !== undefined
    && (!Number.isFinite(audioSpec.tempo.bpm) || audioSpec.tempo.bpm < 45 || audioSpec.tempo.bpm > 180)) {
    throw new Error('BPM must be between 45 and 180.');
  }
  return withShots({ ...project, audioSpec }, project.storyboard.shots);
}

export function setCreativeVoiceStrategy(
  project: CreativeProjectSpecV3,
  strategy: AudioSpec['voice']['strategy'],
): CreativeProjectSpecV3 {
  const shots = strategy === 'none'
    ? project.storyboard.shots.map(shot => ({
      ...shot,
      audioCues: shot.audioCues.filter(cue => cue.kind !== 'voiceover'),
    }))
    : project.storyboard.shots;
  const audioSpec = { ...project.audioSpec, voice: { ...project.audioSpec.voice, strategy } };
  return withShots({ ...project, audioSpec }, shots);
}

export type AudioArrangementPatch = Partial<Pick<AudioSpec['arrangement'][number], 'label' | 'startSec' | 'durationSec' | 'intent'>>;

export function updateCreativeAudioSection(
  project: CreativeProjectSpecV3,
  sectionId: string,
  patch: AudioArrangementPatch,
): CreativeProjectSpecV3 {
  const exists = project.audioSpec.arrangement.some(section => section.id === sectionId);
  if (!exists) throw new Error('Audio arrangement section not found: ' + sectionId);
  const arrangement = project.audioSpec.arrangement.map(section => {
    if (section.id !== sectionId) return section;
    const next = { ...section, ...patch };
    if (!Number.isFinite(next.startSec) || next.startSec < 0) throw new Error('Music section start must be non-negative.');
    if (!Number.isFinite(next.durationSec) || next.durationSec <= 0) throw new Error('Music section duration must be positive.');
    if (next.startSec + next.durationSec > project.timeline.durationSec + 0.02) {
      throw new Error('Music section must fit within the project duration.');
    }
    return next;
  });
  return updateCreativeAudioSpec(project, { arrangement });
}

export function addCreativeAudioSection(project: CreativeProjectSpecV3): CreativeProjectSpecV3 {
  const startSec = project.audioSpec.arrangement.length
    ? Math.max(...project.audioSpec.arrangement.map(section => section.startSec + section.durationSec))
    : 0;
  if (startSec >= project.timeline.durationSec) throw new Error('No timeline space remains for another music section.');
  const arrangement = [...project.audioSpec.arrangement, {
    id: newId('music'), label: '新音乐段落', startSec,
    durationSec: Number((project.timeline.durationSec - startSec).toFixed(3)),
    intent: '根据这一段的叙事目的设计音乐变化。',
  }];
  return updateCreativeAudioSpec(project, { arrangement });
}

export function deleteCreativeAudioSection(project: CreativeProjectSpecV3, sectionId: string): CreativeProjectSpecV3 {
  const arrangement = project.audioSpec.arrangement.filter(section => section.id !== sectionId);
  if (arrangement.length === project.audioSpec.arrangement.length) throw new Error('Audio arrangement section not found: ' + sectionId);
  return updateCreativeAudioSpec(project, { arrangement });
}


/** Rebuild the canonical V3 timeline and production plan after V2 scene edits. */
export function synchronizeCreativeProjectShots(project: CreativeProjectSpecV3, shots: Shot[]): CreativeProjectSpecV3 {
  return withShots(project, shots);
}
