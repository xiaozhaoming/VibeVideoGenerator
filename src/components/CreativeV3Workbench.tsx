import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, AudioLines, Check, Download, FileUp, Film, LoaderCircle, Music2, RefreshCw, Sparkles, Volume2, WandSparkles } from 'lucide-react';
import type {
  CreativeBrief, CreativeDirectionProposal, CreativeProjectSpecV3, ConceptArchitecture, ResearchPack,
} from '../domain/creativeProjectV3';
import { validateCreativeProjectSpecV3 } from '../domain/creativeProjectV3';
import { migrateVibeProjectToV3 } from '../domain/legacyProjectAdapter';
import type { VibeProject } from '../types/vibe';
import { renderCreativeProjectFrame } from '../production/renderPreview';
import { createProductionRegistries } from '../production/registries';
import { exportCreativeProjectV3, type CreativeExportProgress } from '../production/exporter';
import {
  addCreativeAudioSection, addCreativeShot, deleteCreativeAudioSection, deleteCreativeShot, duplicateCreativeShot, moveCreativeShot, setCreativeVoiceStrategy, updateCreativeAudioSection, updateCreativeAudioSpec, updateCreativeShot,
} from '../domain/creativeProjectEditor';

interface Props {
  onSwitchToLegacy: () => void;
}
interface BriefResult {
  schemaVersion: 3;
  brief: CreativeBrief;
  researchPack: ResearchPack;
  conceptArchitecture: ConceptArchitecture;
}
const STORAGE_KEY = 'vibeframe_creative_project_v3';

async function requestJson<T>(url: string, body: unknown): Promise<T> {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const raw = await response.text();
  let parsed: Record<string, unknown> = {};
  try { parsed = raw ? JSON.parse(raw) as Record<string, unknown> : {}; }
  catch { throw new Error('服务器返回了无法识别的内容，请查看后端日志。'); }
  if (!response.ok) throw new Error(typeof parsed.error === 'string' ? parsed.error : '请求失败（HTTP ' + response.status + '）');
  return parsed as T;
}

function loadSavedProject(): CreativeProjectSpecV3 | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (validateCreativeProjectSpecV3(parsed).valid) return parsed as CreativeProjectSpecV3;
    }
    // Preserve the original V1/V2 storage while presenting the project through the V3 migration boundary.
    const legacyRaw = window.localStorage.getItem('vibeframe_project_v2');
    if (legacyRaw) {
      const legacy = JSON.parse(legacyRaw) as VibeProject;
      if (legacy && typeof legacy.id === 'string' && Array.isArray(legacy.scenes) && legacy.scenes.length > 0) {
        return migrateVibeProjectToV3(legacy);
      }
    }
    return null;
  } catch { return null; }
}

function downloadJson(filename: string, value: unknown) {
  const blob = new Blob([JSON.stringify(value, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

function StepPill({ active, complete, label, number }: { active: boolean; complete: boolean; label: string; number: number }) {
  return (
    <div className={`flex items-center gap-2 rounded-full border px-3 py-2 text-xs ${active ? 'border-amber-400/60 bg-amber-400/10 text-amber-100' : complete ? 'border-emerald-500/30 bg-emerald-500/5 text-emerald-200' : 'border-white/10 text-slate-500'}`}>
      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-white/10 text-[10px]">{complete ? <Check size={12} /> : number}</span>
      {label}
    </div>
  );
}

export function CreativeV3Workbench({ onSwitchToLegacy }: Props) {
  const [topic, setTopic] = useState('');
  const [audience, setAudience] = useState('对主题感兴趣、但没有专业背景的普通观众');
  const [outcome, setOutcome] = useState('让观众获得一个清晰、准确、能复述的理解');
  const [duration, setDuration] = useState(60);
  const [shotDensity, setShotDensity] = useState<NonNullable<CreativeBrief['shotDensity']>>('adaptive');
  const [aspectRatio, setAspectRatio] = useState<CreativeBrief['aspectRatio']>('16:9');
  const [briefData, setBriefData] = useState<BriefResult | null>(null);
  const [directions, setDirections] = useState<CreativeDirectionProposal[]>([]);
  const [selectedDirectionId, setSelectedDirectionId] = useState('');
  const [project, setProject] = useState<CreativeProjectSpecV3 | null>(() => loadSavedProject());
  const [directionPreviewProject, setDirectionPreviewProject] = useState<CreativeProjectSpecV3 | null>(null);
  const [step, setStep] = useState<1 | 2 | 3>(() => loadSavedProject() ? 3 : 1);
  const [busy, setBusy] = useState(false);
  const [busyLabel, setBusyLabel] = useState('');
  const [error, setError] = useState('');
  const [previewTime, setPreviewTime] = useState(0);
  const [isPreviewPlaying, setIsPreviewPlaying] = useState(false);
  const [audioState, setAudioState] = useState<'idle' | 'generating' | 'playing' | 'stopped'>('idle');
  const [previewingDirectionId, setPreviewingDirectionId] = useState('');
  const [selectedShotId, setSelectedShotId] = useState('');
  const [exporting, setExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState<CreativeExportProgress | null>(null);
  const [persistenceState, setPersistenceState] = useState<'saving' | 'saved' | 'browser-only'>('saved');
  const [savedProjects, setSavedProjects] = useState<Array<{ id: string; title: string; updatedAt: string; status: string }>>([]);
  const saveQueueRef = useRef<Promise<void>>(Promise.resolve());
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const directionPreviewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const previewTimeRef = useRef(0);
  const audioContextRef = useRef<AudioContext | null>(null);
  const audioSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const selectedShot = useMemo(() => project?.storyboard.shots.find(shot => shot.id === selectedShotId) ?? project?.storyboard.shots[0] ?? null, [project, selectedShotId]);
  const selectedProposal = useMemo(
    () => directions.find(item => item.direction.id === selectedDirectionId) ?? directions[0] ?? null,
    [directions, selectedDirectionId],
  );

  useEffect(() => {
    let active = true;
    fetch('/api/creative/v3/projects')
      .then(response => response.ok ? response.json() as Promise<{ projects: Array<{ id: string; title: string; updatedAt: string; status: string }> }> : Promise.reject(new Error('local repository unavailable')))
      .then(async result => {
        if (!active) return;
        setSavedProjects(result.projects);
        if (!project && result.projects.length) {
          const latest = await fetch('/api/creative/v3/projects/' + encodeURIComponent(result.projects[0].id));
          if (!latest.ok) return;
          const payload = await latest.json() as { project: CreativeProjectSpecV3 };
          if (active && validateCreativeProjectSpecV3(payload.project).valid) {
            setProject(payload.project);
            setSelectedShotId(payload.project.storyboard.shots[0]?.id ?? '');
            setStep(3);
          }
        }
      })
      .catch(() => undefined);
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!project) return;
    const serialized = JSON.stringify(project);
    window.localStorage.setItem(STORAGE_KEY, serialized);
    setPersistenceState('saving');
    const timer = window.setTimeout(() => {
      saveQueueRef.current = saveQueueRef.current.catch(() => undefined).then(async () => {
        try {
          const response = await fetch('/api/creative/v3/projects', {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: serialized,
          });
          if (!response.ok) throw new Error('local project persistence unavailable');
          setPersistenceState('saved');
          setSavedProjects(items => {
            const summary = { id: project.id, title: project.title, updatedAt: project.updatedAt, status: project.productionPlan.status };
            return [summary, ...items.filter(item => item.id !== project.id)].sort((a,b) => b.updatedAt.localeCompare(a.updatedAt));
          });
        } catch {
          setPersistenceState('browser-only');
        }
      });
    }, 450);
    return () => window.clearTimeout(timer);
  }, [project]);

  useEffect(() => {
    if (project && !project.storyboard.shots.some(shot => shot.id === selectedShotId)) {
      setSelectedShotId(project.storyboard.shots[0]?.id ?? '');
    }
  }, [project, selectedShotId]);

  useEffect(() => {
    previewTimeRef.current = previewTime;
  }, [previewTime]);

  useEffect(() => {
    const canvas = directionPreviewCanvasRef.current;
    if (!canvas || step !== 2 || !directionPreviewProject || directionPreviewProject.direction.id !== selectedDirectionId) return;
    const dimensions: Record<CreativeBrief['aspectRatio'], [number, number]> = {
      '16:9': [1280, 720], '9:16': [720, 1280], '3:4': [900, 1200], '1:1': [900, 900],
    };
    const [width, height] = dimensions[directionPreviewProject.brief.aspectRatio];
    canvas.width = width; canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) return;
    renderCreativeProjectFrame(context, directionPreviewProject, Math.min(2.5, directionPreviewProject.storyboard.shots[0]?.durationSec ?? 0), width, height);
  }, [directionPreviewProject, step, selectedDirectionId]);

  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas || !project) return;
    const dimensions: Record<CreativeBrief['aspectRatio'], [number, number]> = {
      '16:9': [1280, 720], '9:16': [720, 1280], '3:4': [900, 1200], '1:1': [900, 900],
    };
    const [width, height] = dimensions[project.brief.aspectRatio];
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    const context = canvas.getContext('2d');
    if (!context) return;
    renderCreativeProjectFrame(context, project, previewTime, width, height);
  }, [project, previewTime]);

  useEffect(() => {
    if (!isPreviewPlaying || !project) return;
    let animationFrame = 0;
    let previousTime = performance.now();
    const durationSec = project.timeline.durationSec;
    const tick = (now: number) => {
      const delta = Math.max(0, (now - previousTime) / 1000);
      previousTime = now;
      const next = previewTimeRef.current + delta;
      if (next >= durationSec) {
        previewTimeRef.current = 0;
        setPreviewTime(0);
        setIsPreviewPlaying(false);
        return;
      }
      previewTimeRef.current = next;
      setPreviewTime(next);
      animationFrame = requestAnimationFrame(tick);
    };
    animationFrame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(animationFrame);
  }, [isPreviewPlaying, project]);

  useEffect(() => () => {
    audioSourceRef.current?.stop();
    void audioContextRef.current?.close();
  }, []);

  const stopAudioPreview = () => {
    try { audioSourceRef.current?.stop(); } catch { /* source may have ended */ }
    audioSourceRef.current = null;
    setAudioState('stopped');
  };

  const previewDirectionMusic = async (proposal: CreativeDirectionProposal) => {
    setAudioState('generating');
    setPreviewingDirectionId(proposal.direction.id);
    setError('');
    try {
      const registries = createProductionRegistries();
      const resolution = registries.composers.resolve(
        proposal.audioSpec.requiredCapabilities,
        proposal.audioSpec.preferredComposerIds,
      );
      if (resolution.status !== 'matched' || !resolution.adapter) {
        throw new Error('这套音乐方案需要当前机器没有的能力：' + resolution.requiredCapabilities.join('、'));
      }
      const buffer = await resolution.adapter.compose({
        audioSpec: proposal.audioSpec,
        durationSec: briefData?.brief.targetDurationSec ?? duration,
      });
      const context = audioContextRef.current ?? new AudioContext();
      audioContextRef.current = context;
      if (context.state === 'suspended') await context.resume();
      try { audioSourceRef.current?.stop(); } catch { /* previous source may have ended */ }
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.connect(context.destination);
      source.onended = () => {
        if (audioSourceRef.current === source) {
          audioSourceRef.current = null;
          setAudioState('stopped');
        }
      };
      source.start();
      audioSourceRef.current = source;
      setAudioState('playing');
    } catch (cause) {
      setAudioState('idle');
      setError(cause instanceof Error ? cause.message : '方向音乐试听失败。');
    }
  };

  const generateAndPlayAudio = async () => {
    if (!project?.productionPlan.composerPlan) {
      setError('当前项目的 AudioSpec 尚未匹配到可执行编曲器，不能试听或冒充已生成音乐。');
      return;
    }
    setAudioState('generating');
    setError('');
    try {
      const registries = createProductionRegistries();
      const composer = registries.composers.get(project.productionPlan.composerPlan.adapterId);
      if (!composer || composer.manifest.version !== project.productionPlan.composerPlan.adapterVersion) {
        throw new Error('项目指定的音频编曲器未安装或版本不匹配。');
      }
      const buffer = await composer.compose({
        audioSpec: project.audioSpec,
        durationSec: project.timeline.durationSec,
        sampleRate: project.productionPlan.composerPlan.outputSampleRate,
        timeline: project.timeline,
      });
      const context = audioContextRef.current ?? new AudioContext();
      audioContextRef.current = context;
      if (context.state === 'suspended') await context.resume();
      audioSourceRef.current?.stop();
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.connect(context.destination);
      source.onended = () => {
        if (audioSourceRef.current === source) {
          audioSourceRef.current = null;
          setAudioState('stopped');
        }
      };
      source.start();
      audioSourceRef.current = source;
      setAudioState('playing');
    } catch (cause) {
      setAudioState('idle');
      setError(cause instanceof Error ? cause.message : '音乐生成或试听失败。');
    }
  };

  const buildBrief = async () => {
    if (!topic.trim()) { setError('先写下你真正想讲的主题。'); return; }
    setBusy(true); setBusyLabel('研究事实与搭建内容内核'); setError('');
    try {
      const input = { topic: topic.trim(), audience, intendedOutcome: outcome, targetDurationSec: duration, shotDensity, aspectRatio };
      const result = await requestJson<BriefResult>('/api/creative/v3/brief', { brief: input });
      setBriefData(result);
      const directionResult = await requestJson<{ directions: CreativeDirectionProposal[] }>('/api/creative/v3/directions', result);
      if (!Array.isArray(directionResult.directions) || directionResult.directions.length < 2) throw new Error('没有得到足够的差异化创作方向。');
      setDirections(directionResult.directions);
      setSelectedDirectionId(directionResult.directions[0].direction.id);
      setStep(2);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '创作策划失败。');
    } finally { setBusy(false); setBusyLabel(''); }
  };

  const buildDirectionVisualPreview = async (proposal: CreativeDirectionProposal) => {
    if (!briefData) return;
    setBusy(true); setBusyLabel('生成代表性视觉镜头并解析真实 Renderer'); setError('');
    setDirectionPreviewProject(null);
    try {
      const result = await requestJson<{ previewProject: CreativeProjectSpecV3; persisted: false }>(
        '/api/creative/v3/direction-preview', { ...briefData, proposal },
      );
      const validation = validateCreativeProjectSpecV3(result.previewProject);
      if (!validation.valid) throw new Error('方向样片未通过 V3 契约校验：' + validation.issues.map(issue => issue.path).join('、'));
      if (result.previewProject.direction.selectedByUser) throw new Error('方向样片不应被标记为已确认工程。');
      setDirectionPreviewProject(result.previewProject);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '方向视觉样片生成失败。');
    } finally { setBusy(false); setBusyLabel(''); }
  };

  const buildProject = async () => {
    if (!briefData || !selectedProposal) return;
    setBusy(true); setBusyLabel('根据已确认方向生成动态分镜与多轨时间线'); setError('');
    try {
      const result = await requestJson<{ project: CreativeProjectSpecV3 }>('/api/creative/v3/storyboard', {
        ...briefData, proposal: selectedProposal,
      });
      const validation = validateCreativeProjectSpecV3(result.project);
      if (!validation.valid) throw new Error('V3 工程校验失败：' + validation.issues.map(issue => issue.path).join('、'));
      setProject(result.project);
      setSelectedShotId(result.project.storyboard.shots[0]?.id ?? '');
      setPreviewTime(0); previewTimeRef.current = 0; setIsPreviewPlaying(false); setStep(3);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '生成分镜失败。');
    } finally { setBusy(false); setBusyLabel(''); }
  };

  const exportVideo = async () => {
    if (!project) return;
    if (project.productionPlan.status !== 'ready') {
      setError('当前项目仍有未解决的生产能力，不能导出视频。');
      return;
    }
    setExporting(true); setError('');
    try {
      const result = await exportCreativeProjectV3(project, { onProgress: setExportProgress });
      const url = URL.createObjectURL(result.blob);
      const anchor = document.createElement('a');
      anchor.href = url; anchor.download = result.filename; anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1200);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'V3 视频导出失败。');
    } finally { setExporting(false); }
  };

  const importProject = async (file?: File) => {
    if (!file) return;
    setError('');
    try {
      const parsed: unknown = JSON.parse(await file.text());
      let imported: CreativeProjectSpecV3;
      const validation = validateCreativeProjectSpecV3(parsed);
      if (validation.valid) {
        imported = parsed as CreativeProjectSpecV3;
      } else if (parsed && typeof parsed === 'object'
        && typeof (parsed as Record<string, unknown>).id === 'string'
        && typeof (parsed as Record<string, unknown>).topic === 'string'
        && typeof (parsed as Record<string, unknown>).themeId === 'string'
        && Array.isArray((parsed as Record<string, unknown>).scenes)) {
        imported = migrateVibeProjectToV3(parsed as VibeProject);
      } else {
        throw new Error('文件既不是有效的 CreativeProjectSpec V3，也不是可迁移的 V1/V2 VibeProject：' + validation.issues.map(issue => issue.path).join('、'));
      }
      setProject(imported);
      setSelectedShotId(imported.storyboard.shots[0]?.id ?? '');
      setPreviewTime(0); previewTimeRef.current = 0; setIsPreviewPlaying(false);
      setTopic(imported.brief.topic);
      setStep(3);
    } catch (cause) { setError(cause instanceof Error ? cause.message : '导入失败。'); }
  };

  const updateProjectShot = (shotId: string, patch: Parameters<typeof updateCreativeShot>[2]) => {
    if (!project) return;
    try {
      setProject(updateCreativeShot(project, shotId, patch));
      setError('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '镜头更新失败。');
    }
  };

  const updateProjectAudio = (patch: Parameters<typeof updateCreativeAudioSpec>[1]) => {
    if (!project) return;
    try {
      setProject(updateCreativeAudioSpec(project, patch));
      setError('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '音乐规格更新失败。');
    }
  };

  const updateSelectedVisualIntent = (patch: Partial<NonNullable<Parameters<typeof updateCreativeShot>[2]['visualIntent']>>) => {
    if (!selectedShot) return;
    const current = selectedShot.visualIntent ?? {
      grammarId: project?.visualSpec.masterSystem.grammarId ?? 'studio.editorial',
      grammarVersion: project?.visualSpec.masterSystem.grammarVersion,
      parameters: { ...(project?.visualSpec.masterSystem.parameters ?? {}) },
      requiredCapabilities: [...(project?.visualSpec.requiredCapabilities ?? [])],
      preferredRendererIds: [...(project?.visualSpec.preferredRendererIds ?? [])],
      previewFidelity: project?.visualSpec.previewFidelity ?? 'approximate',
    };
    updateProjectShot(selectedShot.id, { visualIntent: { ...current, ...patch } });
  };

  const reset = () => {
    setProject(null); setBriefData(null); setDirections([]); setSelectedDirectionId(''); setSelectedShotId('');
    setTopic(''); setStep(1); setError('');
    window.localStorage.removeItem(STORAGE_KEY);
  };

  return (
    <div className="min-h-screen bg-[#090C12] text-slate-100">
      <header className="sticky top-0 z-20 border-b border-white/10 bg-[#0C1018]/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-400/30 bg-amber-400/10 text-amber-300"><WandSparkles size={20} /></div>
            <div>
              <div className="text-sm font-semibold tracking-wide">VibeFrame Studio <span className="ml-2 rounded bg-emerald-400/10 px-2 py-0.5 text-[10px] text-emerald-300">CREATIVE V3</span></div>
              <div className="mt-0.5 text-[11px] text-slate-500">内容内核 · 创意方向 · 生产规格</div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {project && <button type="button" onClick={reset} className="hidden rounded-lg border border-white/10 px-3 py-2 text-xs text-slate-400 hover:text-white sm:block"><RefreshCw size={13} className="mr-1 inline" />新建项目</button>}
            <label className="cursor-pointer rounded-lg border border-white/10 px-3 py-2 text-xs text-slate-300 hover:border-white/25">
              <FileUp size={13} className="mr-1 inline" />导入 V3
              <input type="file" accept="application/json,.json" className="hidden" onChange={event => void importProject(event.currentTarget.files?.[0])} />
            </label>
            <button type="button" onClick={onSwitchToLegacy} className="rounded-lg border border-white/10 px-3 py-2 text-xs text-slate-400 hover:border-amber-400/40 hover:text-amber-200">旧版编辑器</button>
          </div>
        </div>
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-2 px-5 pb-3">
          <StepPill number={1} label="内容研究与架构" active={step === 1} complete={step > 1} />
          <ArrowRight size={13} className="text-slate-700" />
          <StepPill number={2} label="视觉 / 音乐方向" active={step === 2} complete={step > 2} />
          <ArrowRight size={13} className="text-slate-700" />
          <StepPill number={3} label="分镜与工程规格" active={step === 3} complete={false} />
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-5 py-8">
        {error && <div className="mb-6 rounded-xl border border-rose-400/25 bg-rose-400/5 px-4 py-3 text-sm text-rose-200">{error}</div>}
        {busy && <div className="mb-6 flex items-center gap-3 rounded-xl border border-amber-400/20 bg-amber-400/5 px-4 py-3 text-sm text-amber-100"><LoaderCircle size={17} className="animate-spin" />{busyLabel}…</div>}

        {step === 1 && (
          <section className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
            <div className="rounded-2xl border border-white/10 bg-[#111722] p-6 md:p-8">
              <div className="mb-6">
                <div className="mb-2 text-xs uppercase tracking-[0.2em] text-amber-300">01 / CREATIVE BRIEF</div>
                <h1 className="text-2xl font-semibold md:text-3xl">先决定这支视频究竟要表达什么。</h1>
                <p className="mt-3 max-w-2xl text-sm leading-7 text-slate-400">我们先研究事实、搭建概念关系和论证路径。内容内核确认后，才分别设计视觉与声音，不让模板替内容做决定。</p>
              </div>
              <div className="space-y-5">
                <label className="block">
                  <span className="mb-2 block text-xs text-slate-400">你想讨论的主题</span>
                  <textarea value={topic} onChange={event => setTopic(event.target.value)} rows={3} placeholder="例如：为什么人越害怕失去，越容易把关系推远？" className="w-full resize-y rounded-xl border border-white/10 bg-[#0A0E15] px-4 py-3 text-sm text-white outline-none transition focus:border-amber-400/50" />
                </label>
                <div className="grid gap-4 md:grid-cols-2">
                  <label className="block">
                    <span className="mb-2 block text-xs text-slate-400">目标观众</span>
                    <input value={audience} onChange={event => setAudience(event.target.value)} className="w-full rounded-xl border border-white/10 bg-[#0A0E15] px-4 py-3 text-sm outline-none focus:border-amber-400/50" />
                  </label>
                  <label className="block">
                    <span className="mb-2 block text-xs text-slate-400">观众看完后应获得什么</span>
                    <input value={outcome} onChange={event => setOutcome(event.target.value)} className="w-full rounded-xl border border-white/10 bg-[#0A0E15] px-4 py-3 text-sm outline-none focus:border-amber-400/50" />
                  </label>
                </div>
                <div className="grid gap-4 md:grid-cols-3">
                  <label className="block">
                    <span className="mb-2 block text-xs text-slate-400">目标时长</span>
                    <select value={duration} onChange={event => setDuration(Number(event.target.value))} className="w-full rounded-xl border border-white/10 bg-[#0A0E15] px-4 py-3 text-sm outline-none focus:border-amber-400/50">
                      {[15,30,45,60,75,90,120,180].map(value => <option key={value} value={value}>{value} 秒</option>)}
                    </select>
                  </label>
                  <label className="block">
                    <span className="mb-2 block text-xs text-slate-400">画面比例</span>
                    <select value={aspectRatio} onChange={event => setAspectRatio(event.target.value as CreativeBrief['aspectRatio'])} className="w-full rounded-xl border border-white/10 bg-[#0A0E15] px-4 py-3 text-sm outline-none focus:border-amber-400/50">
                      <option value="16:9">16:9 横屏</option><option value="9:16">9:16 竖屏</option><option value="3:4">3:4</option><option value="1:1">1:1 方形</option>
                    </select>
                  </label>
                  <label className="block">
                    <span className="mb-2 block text-xs text-slate-400">镜头节奏 / 密度</span>
                    <select value={shotDensity} onChange={event => setShotDensity(event.target.value as NonNullable<CreativeBrief['shotDensity']>)} className="w-full rounded-xl border border-white/10 bg-[#0A0E15] px-4 py-3 text-sm outline-none focus:border-amber-400/50">
                      <option value="adaptive">内容自适应</option>
                      <option value="balanced">舒展常规 · 约 2.5–5 秒/镜</option>
                      <option value="dense">密集剪辑 · 约 1.2–2.5 秒/镜</option>
                      <option value="very-dense">极密集短切 · 约 0.7–1.5 秒/镜</option>
                    </select>
                    <span className="mt-2 block text-[10px] leading-5 text-slate-500">这是节奏建议，不是镜头数上限。60 秒密集模式可参考约 24–50 镜，实际数量按内容决定。</span>
                  </label>
                </div>
                <button disabled={busy || !topic.trim()} onClick={() => void buildBrief()} className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-5 py-3 text-sm font-semibold text-slate-950 transition hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-40">
                  <Sparkles size={16} />研究内容并生成创作方向 <ArrowRight size={15} />
                </button>
              </div>
            </div>
            <aside className="space-y-4">
              <div className="rounded-2xl border border-white/10 bg-[#111722] p-5">
                <h2 className="text-sm font-semibold text-slate-200">创作原则</h2>
                <div className="mt-4 space-y-4 text-xs leading-6 text-slate-400">
                  <p><b className="text-slate-200">先内容。</b> 明确观点、受众收益、概念结构和情绪落点。</p>
                  <p><b className="text-slate-200">再表达。</b> 视觉语言和音乐语法分别设计，彼此不绑定。</p>
                  <p><b className="text-slate-200">最后制作。</b> 创意规格不等于真实渲染能力，缺失能力必须明示。</p>
                </div>
              </div>
              <div className="rounded-2xl border border-white/10 bg-[#111722] p-5">
                <div className="flex items-center gap-2 text-xs text-slate-300"><AudioLines size={15} /> Hermes 统一执行</div>
                <p className="mt-2 text-xs leading-6 text-slate-500">新接口通过现有服务端 Provider Gateway 调用模型。本地默认 Hermes；不在浏览器里直接调用模型，也不由前端拼装 CreativeSpec。</p>
              </div>
            </aside>
          </section>
        )}

        {step === 2 && briefData && (
          <section className="space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <div className="mb-2 text-xs uppercase tracking-[0.2em] text-amber-300">02 / CREATIVE DIRECTIONS</div>
                <h1 className="text-2xl font-semibold">选择一个真正不同的创作观点。</h1>
                <p className="mt-2 text-sm text-slate-400">三个方案分别提出视觉语言与声音语言；不再按固定主题或四套音乐预设合并。</p>
              </div>
              <button type="button" onClick={() => setStep(1)} className="rounded-lg border border-white/10 px-3 py-2 text-xs text-slate-400">返回修改 Brief</button>
            </div>
            <div className="grid gap-4 lg:grid-cols-3">
              {directions.map((item,index) => {
                const selected = item.direction.id === selectedDirectionId;
                return (
                  <div key={item.direction.id} className="space-y-2">
                    <button type="button" onClick={() => { setSelectedDirectionId(item.direction.id); setDirectionPreviewProject(null); }} className={`w-full rounded-2xl border p-5 text-left transition ${selected ? 'border-amber-400/70 bg-amber-400/[0.07] shadow-lg shadow-amber-950/20' : 'border-white/10 bg-[#111722] hover:border-white/25'}`}>
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] uppercase tracking-[0.18em] text-slate-500">DIRECTION 0{index+1}</span>
                      <span className={`flex h-5 w-5 items-center justify-center rounded-full border ${selected ? 'border-amber-300 bg-amber-300 text-slate-950' : 'border-white/20 text-transparent'}`}><Check size={12}/></span>
                    </div>
                    <h2 className="mt-4 text-lg font-semibold text-white">{item.direction.name}</h2>
                    <p className="mt-3 text-sm leading-6 text-slate-300">{item.direction.editorialThesis}</p>
                    <div className="mt-4 border-t border-white/10 pt-4">
                      <div className="text-[10px] uppercase tracking-wide text-slate-500">AUDIENCE OUTCOME</div>
                      <p className="mt-1 text-xs leading-5 text-slate-400">{item.direction.audienceOutcome}</p>
                      <div className="mt-3 text-[10px] uppercase tracking-wide text-slate-500">NARRATIVE APPROACH</div>
                      <p className="mt-1 text-xs leading-5 text-slate-400">{item.direction.narrativeApproach}</p>
                    </div>
                    </button>
                    <div className="flex items-center justify-between gap-2 px-1">
                      <span className="text-[10px] text-slate-500">{item.audioSpec.grammar.id}</span>
                      <button type="button" disabled={audioState === 'generating'} onClick={() => void previewDirectionMusic(item)} className="rounded-lg border border-violet-300/20 px-3 py-2 text-[11px] text-violet-200 hover:bg-violet-300/5 disabled:opacity-40">
                        {audioState === 'generating' && previewingDirectionId === item.direction.id ? '正在生成…' : audioState === 'playing' && previewingDirectionId === item.direction.id ? '重新试听这套音乐' : '试听音乐草稿'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
            {selectedProposal && (
              <div className="grid gap-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(280px,.8fr)]">
                <div className="rounded-2xl border border-sky-400/20 bg-[#101923] p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div><div className="text-[10px] uppercase tracking-[0.18em] text-sky-300">VISUAL DIRECTION PREVIEW</div><h3 className="mt-1 text-sm font-semibold">候选方案视觉样片</h3></div>
                    <button type="button" disabled={busy} onClick={() => void buildDirectionVisualPreview(selectedProposal)} className="rounded-lg bg-sky-300 px-3 py-2 text-xs font-semibold text-slate-950 disabled:opacity-40">生成此方向样片</button>
                  </div>
                  {directionPreviewProject?.direction.id === selectedProposal.direction.id ? (
                    <>
                      <canvas ref={directionPreviewCanvasRef} className="mt-3 block w-full rounded-xl border border-white/10 bg-black"/>
                      <div className="mt-2 flex flex-wrap justify-between gap-2 text-[10px] text-slate-500">
                        <span>{directionPreviewProject.productionPlan.renderPlan?.shotBindings[0]?.rendererId ?? '视觉能力尚未匹配'}</span>
                        <span>{directionPreviewProject.visualSpec.previewFidelity}</span>
                      </div>
                      {!directionPreviewProject.productionPlan.renderPlan && <p className="mt-2 text-xs text-rose-200">该方向需要当前机器未实现的视觉能力；不会用其他画面替代。</p>}
                    </>
                  ) : (
                    <div className="mt-3 flex min-h-48 items-center justify-center rounded-xl border border-dashed border-white/10 bg-black/20 px-6 text-center text-xs leading-6 text-slate-500">生成代表性镜头，真实调用已注册 Renderer。它是方向比较样片，不是最终分镜。</div>
                  )}
                </div>
                <div className="rounded-2xl border border-violet-400/20 bg-[#171421] p-5">
                  <div className="flex items-center gap-2 text-sm font-semibold text-violet-200"><Music2 size={16}/>独立音乐方案</div>
                  <p className="mt-3 text-sm leading-6 text-slate-300">{selectedProposal.audioSpec.narrativePurpose}</p>
                  <div className="mt-3 grid gap-2 text-xs text-slate-400">
                    <div>Grammar：{selectedProposal.audioSpec.grammar.id}</div>
                    <div>和声：{String(selectedProposal.audioSpec.grammar.parameters.harmonicLanguage ?? '开放定义')}</div>
                    <div>音色：{String(selectedProposal.audioSpec.grammar.parameters.texture ?? '开放定义')}</div>
                    <div>速度：{selectedProposal.audioSpec.tempo.strategy}{selectedProposal.audioSpec.tempo.bpm ? ' · ' + selectedProposal.audioSpec.tempo.bpm + ' BPM' : ''}</div>
                    <div>人声策略：{selectedProposal.audioSpec.voice.strategy}</div>
                  </div>
                </div>
              </div>
            )}
            {selectedProposal && (
              <div className="grid gap-4 lg:grid-cols-2">
                <div className="rounded-2xl border border-sky-400/20 bg-[#101923] p-5">
                  <div className="flex items-center gap-2 text-sm font-semibold text-sky-200"><Film size={16}/>视觉方案 · {selectedProposal.visualSpec.masterSystem.grammarId}</div>
                  <p className="mt-3 text-sm leading-6 text-slate-300">{selectedProposal.visualSpec.masterSystem.intent}</p>
                  <div className="mt-3 grid gap-2 text-xs text-slate-400">
                    <div>构图：{String(selectedProposal.visualSpec.masterSystem.parameters.composition ?? '待细化')}</div>
                    <div>材质：{String(selectedProposal.visualSpec.masterSystem.parameters.material ?? '待细化')}</div>
                    <div>运动：{String(selectedProposal.visualSpec.masterSystem.parameters.motion ?? '待细化')}</div>
                    <div>能力需求：{selectedProposal.visualSpec.requiredCapabilities.join('、') || '未声明'}</div>
                    <div>预览保真度：{selectedProposal.visualSpec.previewFidelity}</div>
                  </div>
                </div>
                <div className="rounded-2xl border border-violet-400/20 bg-[#171421] p-5">
                  <div className="flex items-center gap-2 text-sm font-semibold text-violet-200"><Music2 size={16}/>音乐方案 · {selectedProposal.audioSpec.grammar.id}</div>
                  <p className="mt-3 text-sm leading-6 text-slate-300">{selectedProposal.audioSpec.narrativePurpose}</p>
                  <div className="mt-3 grid gap-2 text-xs text-slate-400">
                    <div>流派：{String(selectedProposal.audioSpec.grammar.parameters.genre ?? '开放定义')}</div>
                    <div>和声：{String(selectedProposal.audioSpec.grammar.parameters.harmonicLanguage ?? '开放定义')}</div>
                    <div>音色：{String(selectedProposal.audioSpec.grammar.parameters.texture ?? '开放定义')}</div>
                    <div>速度策略：{selectedProposal.audioSpec.tempo.strategy}{selectedProposal.audioSpec.tempo.bpm ? ' · ' + selectedProposal.audioSpec.tempo.bpm + ' BPM' : ''}</div>
                    <div>人声策略：{selectedProposal.audioSpec.voice.strategy}</div>
                    <div>能力需求：{selectedProposal.audioSpec.requiredCapabilities.join('、') || '未声明'}</div>
                  </div>
                </div>
              </div>
            )}
            <div className="rounded-2xl border border-white/10 bg-[#111722] p-5">
              <div className="flex items-center gap-2 text-sm font-semibold"><Sparkles size={15} className="text-amber-300"/>内容架构</div>
              <h3 className="mt-3 text-base font-medium text-slate-200">{briefData.conceptArchitecture.coreQuestion}</h3>
              <p className="mt-2 text-sm leading-6 text-slate-400">{briefData.conceptArchitecture.editorialThesis}</p>
              <div className="mt-4 flex flex-wrap gap-2">{briefData.conceptArchitecture.conceptMap.map((item,index)=><span key={item.concept+index} className="rounded-lg bg-white/5 px-3 py-2 text-xs text-slate-400">{item.concept}</span>)}</div>
              <p className="mt-3 text-[11px] text-amber-200/70">研究事实均标记为待核验；进入正式发布前应补充可靠来源并核实。</p>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-slate-500">目标时长 {briefData.brief.targetDurationSec}s · {briefData.brief.aspectRatio} · 镜头节奏 {({ adaptive: '内容自适应', balanced: '常规', dense: '密集', 'very-dense': '极密集' } as const)[briefData.brief.shotDensity ?? 'adaptive']}</span>
              <button disabled={busy || !selectedProposal} type="button" onClick={() => void buildProject()} className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-5 py-3 text-sm font-semibold text-slate-950 hover:bg-amber-300 disabled:opacity-40">
                确认方向并生成动态分镜 <ArrowRight size={15}/>
              </button>
            </div>
          </section>
        )}

        {step === 3 && project && (
          <section className="space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <div className="mb-2 text-xs uppercase tracking-[0.2em] text-amber-300">03 / PRODUCTION SPEC</div>
                <h1 className="text-2xl font-semibold md:text-3xl">{project.title}</h1>
                <p className="mt-2 text-sm text-slate-400">{project.brief.topic} · {project.storyboard.shots.length} 镜 · {project.timeline.durationSec.toFixed(1)} 秒</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className={`rounded-lg border px-3 py-2 text-[11px] ${persistenceState === 'saved' ? 'border-emerald-400/20 text-emerald-200' : persistenceState === 'saving' ? 'border-amber-400/20 text-amber-200' : 'border-white/10 text-slate-500'}`}>{persistenceState === 'saved' ? '本地工程库已保存' : persistenceState === 'saving' ? '正在保存…' : '浏览器缓存（服务端不可用）'}</span>
                <select aria-label="打开历史工程" value={project.id} onChange={async event => {
                  const id = event.target.value;
                  if (!id || id === project.id) return;
                  try {
                    const response = await fetch('/api/creative/v3/projects/' + encodeURIComponent(id));
                    if (!response.ok) throw new Error('无法读取本地历史工程。');
                    const payload = await response.json() as { project: CreativeProjectSpecV3 };
                    if (!validateCreativeProjectSpecV3(payload.project).valid) throw new Error('历史工程契约无效。');
                    setProject(payload.project); setSelectedShotId(payload.project.storyboard.shots[0]?.id ?? '');
                    setPreviewTime(0); previewTimeRef.current = 0; setStep(3);
                  } catch (cause) { setError(cause instanceof Error ? cause.message : '打开历史工程失败。'); }
                }} className="max-w-48 rounded-lg border border-white/10 bg-[#0A0E15] px-3 py-2 text-xs text-slate-300">
                  <option value={project.id}>当前工程</option>
                  {savedProjects.filter(item => item.id !== project.id).map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
                </select>
                <button type="button" onClick={() => downloadJson('creative-project-v3.json', project)} className="inline-flex items-center gap-2 rounded-xl border border-white/10 px-4 py-3 text-sm font-medium text-slate-200 hover:border-white/25"><Download size={15}/>导出工程 JSON</button>
                <button type="button" disabled={exporting || project.productionPlan.status !== 'ready'} title={project.productionPlan.status !== 'ready' ? '先解决 Renderer / Composer 能力缺口' : '按已确认 RenderPlan / ComposerPlan 导出'} onClick={() => void exportVideo()} className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-4 py-3 text-sm font-semibold text-slate-950 hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-40"><Film size={15}/>{exporting ? '正在导出…' : '导出视频'}</button>
              </div>
            </div>
            {exportProgress && (
              <div className="rounded-xl border border-white/10 bg-[#111722] px-4 py-3">
                <div className="flex items-center justify-between gap-3 text-xs"><span className="text-slate-300">{exportProgress.message}</span><span className="tabular-nums text-amber-200">{exportProgress.percent}%</span></div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-amber-400 transition-all" style={{ width: exportProgress.percent + '%' }}/></div>
              </div>
            )}
            <div className="grid gap-4 md:grid-cols-3">
              <div className="rounded-xl border border-white/10 bg-[#111722] p-4"><div className="text-xs text-slate-500">内容观点</div><p className="mt-2 text-sm leading-6 text-slate-200">{project.direction.editorialThesis}</p></div>
              <div className="rounded-xl border border-white/10 bg-[#111722] p-4"><div className="text-xs text-slate-500">视觉 Grammar</div><p className="mt-2 break-all text-sm text-sky-200">{project.visualSpec.masterSystem.grammarId}</p><p className="mt-2 text-xs text-slate-500">{project.visualSpec.masterSystem.intent}</p></div>
              <div className="rounded-xl border border-white/10 bg-[#111722] p-4"><div className="text-xs text-slate-500">音频 Grammar</div><p className="mt-2 break-all text-sm text-violet-200">{project.audioSpec.grammar.id}</p><p className="mt-2 text-xs text-slate-500">{project.audioSpec.narrativePurpose}</p></div>
            </div>
            <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(280px,.6fr)]">
              <div className="rounded-2xl border border-white/10 bg-[#111722] p-4">
                <div className="mb-3 flex items-center justify-between gap-3">
                  <h2 className="text-sm font-semibold">实时画面预览</h2>
                  <span className="text-xs text-slate-500 tabular-nums">{previewTime.toFixed(1)} / {project.timeline.durationSec.toFixed(1)}s</span>
                </div>
                <canvas ref={previewCanvasRef} className="block w-full rounded-xl border border-white/10 bg-black" />
                <div className="mt-3 flex items-center gap-3">
                  <button type="button" onClick={() => setIsPreviewPlaying(value => !value)} disabled={!project.productionPlan.renderPlan} className="rounded-lg bg-amber-400 px-3 py-2 text-xs font-semibold text-slate-950 disabled:opacity-40">
                    {isPreviewPlaying ? '暂停画面' : '播放画面'}
                  </button>
                  <input aria-label="预览时间" type="range" min={0} max={project.timeline.durationSec} step={0.05} value={Math.min(previewTime, project.timeline.durationSec)} onChange={event => { const value = Number(event.target.value); previewTimeRef.current = value; setPreviewTime(value); }} className="min-w-0 flex-1 accent-amber-400" />
                </div>
                {!project.productionPlan.renderPlan && <p className="mt-3 text-xs leading-5 text-rose-200">当前项目有未匹配的视觉能力，预览会显示阻塞原因；不会回退成旧版 Canvas 样式。</p>}
              </div>
              <div className="rounded-2xl border border-white/10 bg-[#111722] p-5">
                <h2 className="flex items-center gap-2 text-sm font-semibold"><Music2 size={15}/>独立音乐编曲预览</h2>
                <p className="mt-3 text-xs leading-6 text-slate-400">按 AudioSpec 的节奏、和声、音色和情绪弧线在浏览器本地合成试听。当前编曲器是程序化合成，不代表采样库、真实演奏或 TTS。</p>
                {project.productionPlan.composerPlan ? (
                  <div className="mt-4 space-y-3">
                    <div className="break-all text-xs text-violet-200">{project.productionPlan.composerPlan.adapterId} · {project.productionPlan.composerPlan.outputSampleRate} Hz stereo</div>
                    <button type="button" disabled={audioState === 'generating'} onClick={() => void generateAndPlayAudio()} className="w-full rounded-lg bg-violet-400 px-3 py-2.5 text-xs font-semibold text-slate-950 disabled:opacity-40">
                      {audioState === 'generating' ? '正在本地编曲…' : audioState === 'playing' ? '重新生成并试听' : '生成并试听配乐'}
                    </button>
                    {audioState === 'playing' && <button type="button" onClick={stopAudioPreview} className="w-full rounded-lg border border-white/10 px-3 py-2 text-xs text-slate-300">停止音乐</button>}
                    <span className="text-[11px] text-slate-500">{audioState === 'playing' ? '正在播放独立音乐轨' : audioState === 'generating' ? '使用 OfflineAudioContext 生成完整音轨' : '尚未生成试听音轨'}</span>
                  </div>
                ) : (
                  <div className="mt-4 rounded-lg border border-amber-400/20 bg-amber-400/5 p-3 text-xs leading-5 text-amber-100">音乐能力尚未匹配。{project.productionPlan.unresolvedCapabilities.filter(gap => gap.subsystem === 'audio').map(gap => gap.capability).join('、') || '请检查 AudioSpec 的能力要求。'}</div>
                )}
              </div>
            </div>
            <div className="rounded-2xl border border-white/10 bg-[#111722] p-5">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-sm font-semibold">Storyboard · 内容驱动分镜</h2>
                <span className="text-xs text-slate-500">{project.storyboard.shots.length} shots</span>
              </div>
              <div className="mt-4 space-y-3">
                {project.storyboard.shots.map(shot => (
                  <button key={shot.id} type="button" onClick={() => { setSelectedShotId(shot.id); const clip = project.timeline.tracks.find(track => track.kind === 'video')?.clips.find(item => item.sourceId === shot.id); if (clip) { previewTimeRef.current = clip.startSec; setPreviewTime(clip.startSec); } }} className={`grid w-full gap-3 rounded-xl border p-4 text-left transition md:grid-cols-[60px_minmax(0,1fr)_120px] ${selectedShot?.id === shot.id ? 'border-amber-400/50 bg-amber-400/[0.06]' : 'border-white/5 bg-[#0B1018] hover:border-white/20'}`}>
                    <div className="text-xs text-amber-300">#{String(shot.order).padStart(2,'0')}<div className="mt-1 text-slate-500">{shot.durationSec.toFixed(1)}s</div></div>
                    <div><h3 className="text-sm font-medium text-white">{shot.purpose}</h3><p className="mt-1 text-xs leading-6 text-slate-400">{shot.narrationOrText}</p><p className="mt-2 text-xs leading-5 text-slate-500">{shot.visualDescription}</p><div className="mt-2 text-[10px] text-sky-300/70">{shot.visualIntent?.grammarId ?? '未声明视觉 Grammar'}</div></div>
                    <div className="text-[11px] leading-5 text-slate-500">{shot.audioCues.length} audio cues</div>
                  </button>
                ))}
              </div>
            </div>
            <div className="grid gap-4 lg:grid-cols-2">
              <div className="rounded-2xl border border-white/10 bg-[#111722] p-5">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="flex items-center gap-2 text-sm font-semibold"><Volume2 size={15}/>多轨时间线</h2>
                  <span className="text-[10px] tabular-nums text-slate-500">{project.timeline.durationSec.toFixed(1)}s</span>
                </div>
                <div className="mt-4 space-y-4">
                  {project.timeline.tracks.map(track => (
                    <div key={track.id}>
                      <div className="mb-1.5 flex items-center justify-between gap-3">
                        <span className="text-xs text-slate-300">{track.name}</span>
                        <span className="text-[10px] text-slate-500">{track.clips.length} clips</span>
                      </div>
                      <div className="relative h-8 overflow-hidden rounded-md border border-white/5 bg-black/30">
                        {track.clips.map(clip => {
                          const left = Math.max(0, Math.min(100, clip.startSec / project.timeline.durationSec * 100));
                          const width = Math.max(0.8, Math.min(100 - left, clip.durationSec / project.timeline.durationSec * 100));
                          const shot = project.storyboard.shots.find(item => item.id === clip.sourceId);
                          const label = String(clip.metadata.label ?? shot?.purpose ?? clip.metadata.text ?? clip.metadata.intent ?? clip.sourceId);
                          const color = track.kind === 'video' ? 'bg-sky-500/45 border-sky-300/30' : track.kind === 'music' ? 'bg-violet-500/45 border-violet-300/30' : track.kind === 'voiceover' ? 'bg-amber-500/45 border-amber-300/30' : track.kind === 'foley' ? 'bg-emerald-500/40 border-emerald-300/30' : 'bg-slate-500/40 border-slate-300/30';
                          return (
                            <button key={clip.id} type="button" title={label} onClick={() => {
                              if (track.kind === 'video') {
                                const target = project.storyboard.shots.find(item => item.id === clip.sourceId);
                                if (target) setSelectedShotId(target.id);
                              }
                              previewTimeRef.current = clip.startSec; setPreviewTime(clip.startSec);
                            }} style={{ left: left + '%', width: width + '%' }} className={`absolute inset-y-0 truncate border-x px-1 text-left text-[9px] text-white/90 ${color}`}>
                              {label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
              <div className="rounded-2xl border border-amber-400/20 bg-amber-400/[0.04] p-5">
                <h2 className="text-sm font-semibold text-amber-100">生产能力尚待解析</h2>
                <p className="mt-2 text-xs leading-6 text-slate-400">当前生成的是结构化创作工程，不是已渲染视频或已生成音乐。具体执行适配器就绪后，才可进入真正的预览与导出。</p>
                <div className="mt-3 space-y-2">{project.productionPlan.unresolvedCapabilities.map((gap,index)=><div key={gap.capability+index} className="text-xs text-amber-200/80">· {gap.subsystem}：{gap.capability} — {gap.reason}</div>)}</div>
              </div>
            </div>
            {selectedShot && (
              <div className="rounded-2xl border border-amber-400/20 bg-[#111722] p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div><div className="text-[10px] uppercase tracking-[0.18em] text-amber-300">SHOT INSPECTOR</div><h2 className="mt-1 text-sm font-semibold">编辑第 {selectedShot.order} 镜</h2></div>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" onClick={() => { if (project) setProject(addCreativeShot(project)); }} className="rounded-lg border border-white/10 px-3 py-2 text-xs text-slate-300">加一镜</button>
                    <button type="button" onClick={() => { if (project) { const next = duplicateCreativeShot(project, selectedShot.id); setProject(next); setSelectedShotId(next.storyboard.shots.find((shot,index) => index > selectedShot.order - 1 && shot.id !== selectedShot.id)?.id ?? selectedShot.id); } }} className="rounded-lg border border-white/10 px-3 py-2 text-xs text-slate-300">复制</button>
                    <button type="button" disabled={selectedShot.order <= 1} onClick={() => { if (project) setProject(moveCreativeShot(project, selectedShot.id, -1)); }} className="rounded-lg border border-white/10 px-3 py-2 text-xs text-slate-300 disabled:opacity-30">前移</button>
                    <button type="button" disabled={selectedShot.order >= project.storyboard.shots.length} onClick={() => { if (project) setProject(moveCreativeShot(project, selectedShot.id, 1)); }} className="rounded-lg border border-white/10 px-3 py-2 text-xs text-slate-300 disabled:opacity-30">后移</button>
                    <button type="button" disabled={project.storyboard.shots.length <= 1} onClick={() => { if (project) { const next = deleteCreativeShot(project, selectedShot.id); setProject(next); setSelectedShotId(next.storyboard.shots[Math.max(0, selectedShot.order - 2)]?.id ?? next.storyboard.shots[0].id); } }} className="rounded-lg border border-rose-400/20 px-3 py-2 text-xs text-rose-200 disabled:opacity-30">删除</button>
                  </div>
                </div>
                <div className="mt-4 grid gap-4 md:grid-cols-2">
                  <label className="block"><span className="mb-1.5 block text-xs text-slate-500">镜头目的</span><input value={selectedShot.purpose} onChange={event => updateProjectShot(selectedShot.id, { purpose: event.target.value })} className="w-full rounded-lg border border-white/10 bg-[#0A0E15] px-3 py-2 text-sm outline-none focus:border-amber-400/40"/></label>
                  <label className="block"><span className="mb-1.5 block text-xs text-slate-500">镜头时长（秒）</span><input type="number" min="0.5" max="180" step="0.5" value={selectedShot.durationSec} onChange={event => updateProjectShot(selectedShot.id, { durationSec: Number(event.target.value) })} className="w-full rounded-lg border border-white/10 bg-[#0A0E15] px-3 py-2 text-sm outline-none focus:border-amber-400/40"/></label>
                  <label className="block md:col-span-2"><span className="mb-1.5 block text-xs text-slate-500">屏幕文字 / 旁白</span><textarea rows={2} value={selectedShot.narrationOrText} onChange={event => updateProjectShot(selectedShot.id, { narrationOrText: event.target.value })} className="w-full rounded-lg border border-white/10 bg-[#0A0E15] px-3 py-2 text-sm leading-6 outline-none focus:border-amber-400/40"/></label>
                  <label className="block md:col-span-2"><span className="mb-1.5 block text-xs text-slate-500">画面描述</span><textarea rows={2} value={selectedShot.visualDescription} onChange={event => updateProjectShot(selectedShot.id, { visualDescription: event.target.value })} className="w-full rounded-lg border border-white/10 bg-[#0A0E15] px-3 py-2 text-sm leading-6 outline-none focus:border-amber-400/40"/></label>
                </div>
                <div className="mt-5 border-t border-white/10 pt-4">
                  <div className="mb-3 text-[10px] uppercase tracking-[0.18em] text-sky-300">VISUAL INTENT</div>
                  <div className="grid gap-3 md:grid-cols-2">
                    <label className="block"><span className="mb-1 block text-xs text-slate-500">Visual Grammar ID（开放式）</span><input value={selectedShot.visualIntent?.grammarId ?? ''} onChange={event => updateSelectedVisualIntent({ grammarId: event.target.value })} placeholder="studio.editorial / studio.cinematic..." className="w-full rounded-lg border border-white/10 bg-[#0A0E15] px-3 py-2 text-xs outline-none focus:border-sky-400/40"/></label>
                    <label className="block"><span className="mb-1 block text-xs text-slate-500">预览保真度</span><select value={selectedShot.visualIntent?.previewFidelity ?? 'approximate'} onChange={event => updateSelectedVisualIntent({ previewFidelity: event.target.value as 'native' | 'approximate' | 'concept-only' })} className="w-full rounded-lg border border-white/10 bg-[#0A0E15] px-3 py-2 text-xs outline-none"><option value="native">native · 原生执行</option><option value="approximate">approximate · 近似表达</option><option value="concept-only">concept-only · 仅概念，不可渲染</option></select></label>
                    <label className="block"><span className="mb-1 block text-xs text-slate-500">所需能力（逗号分隔）</span><input value={(selectedShot.visualIntent?.requiredCapabilities ?? []).join(', ')} onChange={event => updateSelectedVisualIntent({ requiredCapabilities: event.target.value.split(',').map(value => value.trim()).filter(Boolean) })} placeholder="typography, motion-2d" className="w-full rounded-lg border border-white/10 bg-[#0A0E15] px-3 py-2 text-xs outline-none focus:border-sky-400/40"/></label>
                    <label className="block"><span className="mb-1 block text-xs text-slate-500">优先 Renderer IDs（逗号分隔）</span><input value={(selectedShot.visualIntent?.preferredRendererIds ?? []).join(', ')} onChange={event => updateSelectedVisualIntent({ preferredRendererIds: event.target.value.split(',').map(value => value.trim()).filter(Boolean) })} placeholder="renderer.editorial-canvas-2d" className="w-full rounded-lg border border-white/10 bg-[#0A0E15] px-3 py-2 text-xs outline-none focus:border-sky-400/40"/></label>
                  </div>
                  <p className="mt-2 text-[10px] leading-5 text-slate-500">能力或 Renderer 不存在时，本镜头会在预览和导出中明确阻塞，不会降级伪装。</p>
                </div>
                <p className="mt-3 text-[11px] text-slate-500">修改后会同步重算分镜顺序、镜头起止时间、视频/字幕/声音 Cue 轨道，并重新解析 Renderer / Composer 能力。</p>
              </div>
            )}
            <div className="rounded-2xl border border-violet-400/20 bg-[#14121D] p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div><div className="text-[10px] uppercase tracking-[0.18em] text-violet-300">AUDIO SPEC INSPECTOR</div><h2 className="mt-1 text-sm font-semibold">独立音乐编曲与时间线段落</h2></div>
                <button type="button" onClick={() => { if (project) { try { setProject(addCreativeAudioSection(project)); setError(''); } catch (cause) { setError(cause instanceof Error ? cause.message : '新增音乐段落失败'); } } }} className="rounded-lg border border-violet-300/20 px-3 py-2 text-xs text-violet-200">新增音乐段落</button>
              </div>
              <div className="mt-4 grid gap-3 md:grid-cols-3">
                <label className="block"><span className="mb-1 block text-xs text-slate-500">BPM</span><input type="number" min="45" max="180" value={project.audioSpec.tempo.bpm ?? 92} onChange={event => updateProjectAudio({ tempo: { ...project.audioSpec.tempo, bpm: Number(event.target.value) } })} className="w-full rounded-lg border border-white/10 bg-[#0A0E15] px-3 py-2 text-xs outline-none"/></label>
                <label className="block"><span className="mb-1 block text-xs text-slate-500">和声语言</span><input value={String(project.audioSpec.grammar.parameters.harmonicLanguage ?? '')} onChange={event => updateProjectAudio({ grammar: { ...project.audioSpec.grammar, parameters: { ...project.audioSpec.grammar.parameters, harmonicLanguage: event.target.value } } })} placeholder="major / minor / dorian" className="w-full rounded-lg border border-white/10 bg-[#0A0E15] px-3 py-2 text-xs outline-none"/></label>
                <label className="block"><span className="mb-1 block text-xs text-slate-500">音色质感</span><input value={String(project.audioSpec.grammar.parameters.texture ?? '')} onChange={event => updateProjectAudio({ grammar: { ...project.audioSpec.grammar, parameters: { ...project.audioSpec.grammar.parameters, texture: event.target.value } } })} placeholder="warm pad / glass pluck" className="w-full rounded-lg border border-white/10 bg-[#0A0E15] px-3 py-2 text-xs outline-none"/></label>
                <label className="block"><span className="mb-1 block text-xs text-slate-500">旁白 / 人声策略</span><select value={project.audioSpec.voice.strategy} onChange={event => { try { setProject(setCreativeVoiceStrategy(project, event.target.value)); setError(''); } catch (cause) { setError(cause instanceof Error ? cause.message : '人声策略更新失败'); } }} className="w-full rounded-lg border border-white/10 bg-[#0A0E15] px-3 py-2 text-xs outline-none"><option value="none">none · 纯音乐 + 屏幕字幕</option><option value="voiceover">voiceover · 需要旁白生成（当前未支持）</option><option value="spoken-word">spoken-word · 需要人声生成（当前未支持）</option><option value="vocal-texture">vocal-texture · 需要人声采样（当前未支持）</option><option value="mixed">mixed · 音乐 + 人声（当前未支持）</option></select></label>
                <label className="block md:col-span-2"><span className="mb-1 block text-xs text-slate-500">音乐叙事目的</span><textarea rows={2} value={project.audioSpec.narrativePurpose} onChange={event => updateProjectAudio({ narrativePurpose: event.target.value })} className="w-full rounded-lg border border-white/10 bg-[#0A0E15] px-3 py-2 text-xs leading-5 outline-none"/></label>
              </div>
              <div className="mt-4 space-y-3">
                {project.audioSpec.arrangement.map(section => (
                  <div key={section.id} className="grid gap-2 rounded-xl border border-white/5 bg-black/20 p-3 md:grid-cols-[1fr_100px_100px_1.5fr_auto]">
                    <label className="block"><span className="mb-1 block text-[10px] text-slate-500">段落</span><input value={section.label} onChange={event => { try { setProject(updateCreativeAudioSection(project, section.id, { label: event.target.value })); } catch (cause) { setError(cause instanceof Error ? cause.message : '段落更新失败'); } }} className="w-full rounded border border-white/10 bg-[#0A0E15] px-2 py-1.5 text-xs"/></label>
                    <label className="block"><span className="mb-1 block text-[10px] text-slate-500">开始秒数</span><input type="number" min="0" max={project.timeline.durationSec} step="0.5" value={section.startSec} onChange={event => { try { setProject(updateCreativeAudioSection(project, section.id, { startSec: Number(event.target.value) })); } catch (cause) { setError(cause instanceof Error ? cause.message : '段落更新失败'); } }} className="w-full rounded border border-white/10 bg-[#0A0E15] px-2 py-1.5 text-xs"/></label>
                    <label className="block"><span className="mb-1 block text-[10px] text-slate-500">时长</span><input type="number" min="0.5" max={project.timeline.durationSec} step="0.5" value={section.durationSec} onChange={event => { try { setProject(updateCreativeAudioSection(project, section.id, { durationSec: Number(event.target.value) })); } catch (cause) { setError(cause instanceof Error ? cause.message : '段落更新失败'); } }} className="w-full rounded border border-white/10 bg-[#0A0E15] px-2 py-1.5 text-xs"/></label>
                    <label className="block"><span className="mb-1 block text-[10px] text-slate-500">段落意图</span><input value={section.intent} onChange={event => { try { setProject(updateCreativeAudioSection(project, section.id, { intent: event.target.value })); } catch (cause) { setError(cause instanceof Error ? cause.message : '段落更新失败'); } }} className="w-full rounded border border-white/10 bg-[#0A0E15] px-2 py-1.5 text-xs"/></label>
                    <button type="button" onClick={() => { try { setProject(deleteCreativeAudioSection(project, section.id)); } catch (cause) { setError(cause instanceof Error ? cause.message : '删除段落失败'); } }} className="self-end rounded border border-rose-400/20 px-2 py-1.5 text-[10px] text-rose-200">删除</button>
                  </div>
                ))}
              </div>
              <p className="mt-3 text-[10px] leading-5 text-slate-500">音乐段落独立于视觉镜头编辑。每次调整都会重建 Music Track 并重新解析 ComposerPlan；旁白/真实采样能力未安装时仍会阻塞对应输出。</p>
            </div>
            <div className="flex flex-wrap gap-3">
              {directions.length > 0 && <button type="button" onClick={() => setStep(2)} className="rounded-lg border border-white/10 px-4 py-2 text-xs text-slate-300 hover:border-white/25">返回创作方向</button>}
              <button type="button" onClick={reset} className="rounded-lg border border-white/10 px-4 py-2 text-xs text-slate-300 hover:border-white/25">创建新项目</button>
            </div>
          </section>
        )}
      </main>
      <footer className="border-t border-white/5 px-5 py-4 text-center text-[10px] text-slate-600">VibeFrame Creative V3 · UI Shell 与服务端 Creative Pipeline 分离 · 项目数据本地保存</footer>
    </div>
  );
}
