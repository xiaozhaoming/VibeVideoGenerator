import type {
  AudioCue, CreativeDirectionProposal, CreativeProjectSpecV3, ResearchPack,
  CreativeBrief, ConceptArchitecture, Storyboard, TimelineTrack, TimelineClip,
} from './creativeProjectV3';
import { resolveProductionPlan } from '../production/planner';

export interface AssembleCreativeProjectInput {
  id?: string;
  title: string;
  brief: CreativeBrief;
  researchPack: ResearchPack;
  conceptArchitecture: ConceptArchitecture;
  proposal: CreativeDirectionProposal;
  storyboard: Storyboard;
  now?: string;
}

export function normalizeStoryboardDuration(storyboard: Storyboard, targetDurationSec: number): Storyboard {
  if (!Number.isFinite(targetDurationSec) || targetDurationSec <= 0) throw new Error('targetDurationSec must be positive.');
  if (!Array.isArray(storyboard.shots) || storyboard.shots.length === 0) throw new Error('Storyboard must contain at least one shot.');
  const durations = storyboard.shots.map(shot => Number.isFinite(shot.durationSec) && shot.durationSec > 0 ? shot.durationSec : 1);
  const total = durations.reduce((sum, value) => sum + value, 0);
  let elapsed = 0;
  const shots = storyboard.shots.map((shot, index) => {
    const durationSec = index === storyboard.shots.length - 1
      ? Number((targetDurationSec - elapsed).toFixed(3))
      : Number((targetDurationSec * durations[index] / total).toFixed(3));
    elapsed += durationSec;
    return { ...shot, order: index + 1, durationSec };
  });
  if (shots.some(shot => shot.durationSec <= 0)) throw new Error('Target duration is too short for the storyboard shot count.');
  return { ...storyboard, shots, totalDurationSec: targetDurationSec };
}

function createTimelineTracks(storyboard: Storyboard, durationSec: number, arrangement: CreativeProjectSpecV3['audioSpec']['arrangement']): TimelineTrack[] {
  let cursor = 0;
  const videoClips: TimelineClip[] = storyboard.shots.map(shot => {
    const clip: TimelineClip = { id: `video-${shot.id}`, sourceId: shot.id, startSec: cursor, durationSec: shot.durationSec,
      transitionOut: shot.transitionOut, metadata: { purpose: shot.purpose } };
    cursor += shot.durationSec;
    return clip;
  });
  const musicSections = arrangement.length ? arrangement : [{ id: 'music-bed', label: 'Full-length music bed', startSec: 0, durationSec, intent: 'Full-length music bed' }];
  const tracks: TimelineTrack[] = [
    { id: 'track-video-main', kind: 'video', name: '画面', clips: videoClips },
    { id: 'track-music-main', kind: 'music', name: '音乐', clips: musicSections.map(section => ({
      id: `music-${section.id}`, sourceId: section.id, startSec: section.startSec,
      durationSec: Math.max(0.001, Math.min(section.durationSec, durationSec - section.startSec)),
      metadata: { label: section.label, intent: section.intent, arrangementSection: true },
    })) },
  ];

  const cueTracks = new Map<string, TimelineClip[]>();
  let shotStart = 0;
  for (const shot of storyboard.shots) {
    for (const cue of shot.audioCues as AudioCue[]) {
      const key = cue.kind === 'voiceover' ? 'voiceover' : cue.kind === 'foley' || cue.kind === 'ambience' ? 'foley' : null;
      if (!key) continue;
      const clips = cueTracks.get(key) ?? [];
      clips.push({ id: cue.id, sourceId: cue.assetRef ?? cue.id, startSec: shotStart + cue.offsetSec,
        durationSec: Math.max(0.001, Math.min(cue.durationSec ?? shot.durationSec, durationSec - shotStart - cue.offsetSec)),
        metadata: { intent: cue.intent, cueKind: cue.kind, shotId: shot.id } });
      cueTracks.set(key, clips);
    }
    shotStart += shot.durationSec;
  }
  for (const kind of ['voiceover', 'foley']) {
    const clips = cueTracks.get(kind);
    if (clips?.length) tracks.push({ id: `track-${kind}`, kind, name: kind === 'voiceover' ? '旁白' : '拟音与环境声', clips });
  }
  let captionStart = 0;
  const captions = storyboard.shots.map(shot => {
    const clip = { id: `caption-${shot.id}`, sourceId: shot.id, startSec: captionStart,
      durationSec: shot.durationSec, metadata: { text: shot.narrationOrText } };
    captionStart += shot.durationSec;
    return clip;
  }).filter(clip => Boolean(clip.metadata.text));
  if (captions.length) tracks.push({ id: 'track-captions', kind: 'captions', name: '字幕', clips: captions });
  return tracks;
}

/** Server-side aggregate assembly: the browser never manufactures CreativeSpec. */
export function assembleCreativeProjectV3(input: AssembleCreativeProjectInput): CreativeProjectSpecV3 {
  const now = input.now ?? new Date().toISOString();
  const storyboard = normalizeStoryboardDuration(input.storyboard, input.brief.targetDurationSec);
  const proposal = input.proposal;
  const visualSpec = {
    ...proposal.visualSpec,
    shots: storyboard.shots.flatMap(shot => shot.visualIntent ? [{ shotId: shot.id, intent: shot.visualIntent }] : []),
  };
  const project: CreativeProjectSpecV3 = {
    kind: 'creative-project', schemaVersion: 3,
    id: input.id ?? `creative-${Date.now().toString(36)}`,
    title: input.title, createdAt: now, updatedAt: now, brief: input.brief,
    researchPack: {
      ...input.researchPack,
      status: input.researchPack.facts.length ? 'partial' : 'not-started',
      facts: input.researchPack.facts.map(fact => ({
        ...fact, confidence: 'unverified',
        verificationNotes: [fact.verificationNotes, 'AI-generated research; independently verify claims and source URLs before publication.'].filter(Boolean).join(' '),
      })),
    },
    conceptArchitecture: input.conceptArchitecture,
    direction: { ...proposal.direction, selectedByUser: true },
    storyboard, visualSpec, audioSpec: proposal.audioSpec,
    timeline: { durationSec: storyboard.totalDurationSec, tracks: createTimelineTracks(storyboard, storyboard.totalDurationSec, proposal.audioSpec.arrangement) },
    productionPlan: {
      status: 'needs-resolution',
      unresolvedCapabilities: [
        { capability: 'visual-renderer-adapter', subsystem: 'visual', reason: 'A V3 execution adapter has not yet been resolved for this project.' },
        { capability: 'audio-composer-adapter', subsystem: 'audio', reason: 'A V3 audio composer adapter has not yet been resolved for this project.' },
      ],
      dependencies: [
        { id: 'visual-renderer-adapter', kind: 'renderer-adapter', required: true, resolved: false },
        { id: 'audio-composer-adapter', kind: 'audio-composer-adapter', required: true, resolved: false },
      ],
    },
    qualityReport: {
      status: 'not-run',
      checks: [
        { id: 'storyboard-duration', status: 'passed', message: 'Shot durations normalized to requested project duration.' },
        { id: 'research-source-verification', status: 'pending', message: 'Research claims and source URLs require independent verification.' },
        { id: 'visual-adapter-resolution', status: 'pending', message: 'Resolve and execute a renderer adapter before rendering.' },
        { id: 'audio-adapter-resolution', status: 'pending', message: 'Resolve and execute an audio composer adapter before audio delivery.' },
        { id: 'a-v-sync', status: 'pending', message: 'Run audio/video cue alignment checks after media generation.' },
      ],
      blockers: ['No V3 renderer/composer adapter has been executed for this project.'],
      warnings: ['A CreativeSpec and timeline are planning outputs, not a rendered video or generated soundtrack.'],
    },
  };
  const resolved = resolveProductionPlan(project);
  project.productionPlan = resolved.productionPlan;
  project.qualityReport = {
    ...resolved.qualityReport,
    checks: [...project.qualityReport.checks.slice(0, 2), ...resolved.qualityReport.checks],
  };
  return project;
}
