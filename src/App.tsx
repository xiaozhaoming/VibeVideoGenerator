import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { TopBar } from './components/TopBar';
import { IdeaBriefView } from './components/IdeaBriefView';
import { DirectionPlanView } from './components/DirectionPlanView';
import { AiDirectorPanel } from './components/AiDirectorPanel';
import { CanvasStage } from './components/CanvasStage';
import { SceneTimeline } from './components/SceneTimeline';
import { StudioDrawer } from './components/StudioDrawer';
import { ExportModal } from './components/ExportModal';
import { VibeAudioEngine } from './engine/audio';
import {
  clampTargetDurationSec,
  getDurationToleranceSec,
  quantizeScenesToBeatMap,
} from './engine/beatMap';
import { getSceneAtTime, getSceneStartTime, getTotalDuration } from './engine/layout';
import { captureProjectKeyframes } from './engine/frameCapture';
import { preloadProjectMedia } from './engine/svgLayer';
import { DEMO_PROJECT, SHOWCASE_WORLD_LIST } from './engine/presets';
import { healProjectVisuals } from './engine/visualQa';
import { VISUAL_WORLD_META } from './engine/worlds/worldState';

function createInitialDemoProject(): VibeProject {
  try {
    const worldParam = new URLSearchParams(window.location.search).get('world');
    if (worldParam) {
      const matched = SHOWCASE_WORLD_LIST.find(
        (s) => s.project.visualWorld === worldParam || s.id === worldParam
      );
      if (matched) {
        return healProjectVisuals(JSON.parse(JSON.stringify(matched.project)) as VibeProject)
          .project;
      }
    }
  } catch {
    // ignore URL parsing errors
  }
  return healProjectVisuals(JSON.parse(JSON.stringify(DEMO_PROJECT)) as VibeProject).project;
}
import type {
  AspectRatio,
  AudioStyleId,
  BgmAnalysis,
  ChatMessage,
  CreativeDirection,
  CustomMusicScore,
  NextActionChip,
  PipelineSignalEvent,
  PublishPackage,
  ResearchBrief,
  StudioStage,
  VibeProject,
  VibeScene,
  VisionAuditReport,
  VisualBuildAuditSummary,
  VoiceoverScriptDraft,
  VoiceoverVoiceId,
} from './types/vibe';

const DRAFT_STORAGE_KEY = 'vibeframe_studio_draft_v6';

function loadSavedDraft(): VibeProject | null {
  try {
    const raw = window.localStorage.getItem(DRAFT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as VibeProject;
    if (parsed && Array.isArray(parsed.scenes) && parsed.scenes.length > 0) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

async function runAsyncCreativeJob<TResult>(
  startUrl: string,
  body: Record<string, unknown>,
  onSignals: (signals: PipelineSignalEvent[]) => void
): Promise<TResult> {
  const startResp = await fetch(startUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const startJson = await startResp.json().catch(() => ({ error: '启动生成任务失败' }));
  if (!startResp.ok || !startJson.jobId) {
    throw new Error(startJson.error || '启动生成任务失败，请重试');
  }

  const jobId = String(startJson.jobId);
  const maxPollMs = 5 * 60 * 1000;
  const startedAt = Date.now();
  let consecutiveErrors = 0;

  while (Date.now() - startedAt < maxPollMs) {
    await new Promise((resolve) => window.setTimeout(resolve, 1100));
    try {
      const pollResp = await fetch(`/api/creative/jobs/${encodeURIComponent(jobId)}`);
      if (!pollResp.ok) {
        const errJson = await pollResp.json().catch(() => ({ error: '查询任务状态失败' }));
        if (pollResp.status === 404) {
          throw new Error(errJson.error || '服务端已重启，任务中断，请重试');
        }
        consecutiveErrors += 1;
        if (consecutiveErrors >= 5) {
          throw new Error(errJson.error || '网络连接不稳定，请重试');
        }
        continue;
      }

      consecutiveErrors = 0;
      const data = (await pollResp.json()) as {
        status: 'running' | 'done' | 'error';
        signals?: PipelineSignalEvent[];
        result?: TResult;
        error?: string;
      };

      if (Array.isArray(data.signals)) {
        onSignals(data.signals);
      }

      if (data.status === 'done') {
        if (!data.result) {
          throw new Error('生成结果为空，请重试');
        }
        return data.result;
      }

      if (data.status === 'error') {
        throw new Error(data.error || '生成过程中发生异常，请重试');
      }
    } catch (err) {
      // Re-throw terminal errors immediately; tolerate transient network blips
      if (err instanceof Error && !err.message.includes('Failed to fetch')) {
        throw err;
      }
      consecutiveErrors += 1;
      if (consecutiveErrors >= 6) {
        throw new Error('网络中断，请稍后重试');
      }
    }
  }

  throw new Error('生成耗时过长，请稍后重试');
}

const DEFAULT_STUDIO_NEXT_ACTIONS: NextActionChip[] = [
  {
    id: 'default-hook',
    label: '强化第 1 镜开场钩子',
    prompt: '把这一镜的标题改得更有悬念，图形开场节奏更有冲击力',
    intent: 'edit_scene',
  },
  {
    id: 'default-pace',
    label: '精炼当前镜文案',
    prompt: '把当前镜的主副标题再压缩精炼，让观众一眼抓住重点',
    intent: 'edit_scene',
  },
  {
    id: 'default-pub',
    label: '生成发布标题包',
    prompt: '为这条视频生成抖音/B站高点击标题与封面文案',
    intent: 'export_publish',
  },
];

export default function App() {
  const savedDraft = useMemo(() => loadSavedDraft(), []);
  const autostartStudio = useMemo(() => {
    try {
      return new URLSearchParams(window.location.search).get('autostart') === '1';
    } catch {
      return false;
    }
  }, []);

  // 3-Step Progressive Stage
  const [stage, setStage] = useState<StudioStage>(autostartStudio ? 'studio' : 'idea');

  // Step 1 Brief State (aspect ratio deferred exclusively to Export)
  const [ideaTopic, setIdeaTopic] = useState<string>('');
  const [targetDurationSec, setTargetDurationSec] = useState<number>(60);
  const [bgmAnalysis, setBgmAnalysis] = useState<BgmAnalysis | null>(null);

  // Step 2 Research, Direction Plan & Optional V4 Script Draft State
  const [researchBrief, setResearchBrief] = useState<ResearchBrief | null>(null);
  const [directions, setDirections] = useState<CreativeDirection[]>([]);
  const [selectedDirectionId, setSelectedDirectionId] = useState<string | null>(null);
  const [planNextActions, setPlanNextActions] = useState<NextActionChip[]>([]);
  const [pipelineSignals, setPipelineSignals] = useState<PipelineSignalEvent[]>([]);
  const [isPlanning, setIsPlanning] = useState(false);
  const [isBuilding, setIsBuilding] = useState(false);
  const [scriptDraft, setScriptDraft] = useState<VoiceoverScriptDraft | null>(null);
  const [isGeneratingScript, setIsGeneratingScript] = useState(false);
  const [planError, setPlanError] = useState<string | null>(null);

  // Step 3 Studio Project & Playback State
  const initialProject = useMemo(() => {
    try {
      const worldParam = new URLSearchParams(window.location.search).get('world');
      if (worldParam) return createInitialDemoProject();
    } catch {
      // ignore
    }
    return savedDraft ? healProjectVisuals(savedDraft).project : createInitialDemoProject();
  }, [savedDraft]);
  const [project, setProject] = useState<VibeProject>(() => initialProject);
  const [hasProjectReady, setHasProjectReady] = useState<boolean>(
    autostartStudio || Boolean(savedDraft)
  );
  const [selectedSceneId, setSelectedSceneId] = useState<string>(
    () => initialProject.scenes[0]?.id ?? ''
  );
  const [currentTime, setCurrentTime] = useState<number>(autostartStudio ? 1.8 : 0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [showSafeZones, setShowSafeZones] = useState<boolean>(false);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [audioVolume, setAudioVolume] = useState<number>(0.74);
  const [drawerOpen, setDrawerOpen] = useState<boolean>(false);
  const [drawerTab, setDrawerTab] = useState<'edit' | 'publish'>('edit');
  const [exportOpen, setExportOpen] = useState<boolean>(false);
  const [highlightPulse, setHighlightPulse] = useState<boolean>(false);
  const [toast, setToast] = useState<{ message: string; tone?: 'info' | 'success' | 'error' } | null>(
    null
  );

  // Step 3 AI Chat, Undo Stack, Publish Pack
  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    {
      id: 'welcome-studio',
      role: 'assistant',
      content:
        '工程已就绪。点击下方时间轴选中任意分镜，即可在左下角直接指挥我实时重绘或调整台词（支持一键撤回）。',
      timestamp: Date.now(),
      nextActions: DEFAULT_STUDIO_NEXT_ACTIONS,
    },
  ]);
  const [isStudioBusy, setIsStudioBusy] = useState(false);
  const [studioBusyLabel, setStudioBusyLabel] = useState('');
  const [publishPack, setPublishPack] = useState<PublishPackage | null>(null);
  const [isGeneratingPublish, setIsGeneratingPublish] = useState(false);
  const [auditioningStyleId, setAuditioningStyleId] = useState<AudioStyleId | null>(null);
  const [isAuditioningCustomScore, setIsAuditioningCustomScore] = useState(false);
  const [isComposingScore, setIsComposingScore] = useState(false);
  const [isRunningVisionAudit, setIsRunningVisionAudit] = useState(false);
  const [isGeneratingVoiceover, setIsGeneratingVoiceover] = useState(false);

  const audioEngineRef = useRef<VibeAudioEngine | null>(null);
  const projectRef = useRef<VibeProject>(project);
  const currentTimeRef = useRef<number>(currentTime);
  const toastTimerRef = useRef<number | null>(null);
  const pulseTimerRef = useRef<number | null>(null);

  useEffect(() => {
    projectRef.current = project;
  }, [project]);

  useEffect(() => {
    currentTimeRef.current = currentTime;
  }, [currentTime]);

  useEffect(() => {
    audioEngineRef.current = new VibeAudioEngine();
    return () => {
      audioEngineRef.current?.stop();
      audioEngineRef.current?.stopAudition();
    };
  }, []);

  // Auto-save lightweight project draft to localStorage (strip heavy WAV/image base64 to avoid quota overflow)
  useEffect(() => {
    if (!hasProjectReady) return;
    try {
      const compactScenes = project.scenes.map((s) => ({
        ...s,
        voiceoverAudioBase64: undefined,
        backdropImageUrl:
          s.backdropImageUrl && s.backdropImageUrl.length > 48_000
            ? undefined
            : s.backdropImageUrl,
      }));
      const toSave: VibeProject = {
        ...project,
        scenes: compactScenes,
        updatedAt: Date.now(),
      };
      window.localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(toSave));
    } catch {
      // Ignore quota errors
    }
  }, [project, hasProjectReady]);

  // Preload SVG artworks & custom 2.5D backdrops whenever project scenes update
  useEffect(() => {
    void preloadProjectMedia(project);
  }, [project]);

  const showToast = useCallback(
    (message: string, tone: 'info' | 'success' | 'error' = 'info') => {
      setToast({ message, tone });
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
    },
    []
  );

  const triggerCanvasPulse = useCallback(() => {
    setHighlightPulse(true);
    if (pulseTimerRef.current) window.clearTimeout(pulseTimerRef.current);
    pulseTimerRef.current = window.setTimeout(() => setHighlightPulse(false), 900);
  }, []);

  const totalDuration = useMemo(() => getTotalDuration(project.scenes), [project.scenes]);
  const activeMatch = useMemo(
    () => getSceneAtTime(project.scenes, currentTime),
    [project.scenes, currentTime]
  );
  const selectedSceneIndex = useMemo(
    () => project.scenes.findIndex((s) => s.id === selectedSceneId),
    [project.scenes, selectedSceneId]
  );
  const selectedScene =
    selectedSceneIndex >= 0 ? project.scenes[selectedSceneIndex] : project.scenes[0] ?? null;

  // Playback loop
  useEffect(() => {
    if (!isPlaying) return;
    let rafId = 0;
    let lastTs = performance.now();

    audioEngineRef.current?.start(
      projectRef.current,
      currentTimeRef.current,
      () => currentTimeRef.current
    );

    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - lastTs) / 1000);
      lastTs = now;
      setCurrentTime((prev) => {
        const next = prev + dt;
        const dur = getTotalDuration(projectRef.current.scenes);
        if (next >= dur) {
          audioEngineRef.current?.stop();
          setIsPlaying(false);
          return 0;
        }
        return next;
      });
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      audioEngineRef.current?.stop();
    };
  }, [isPlaying]);

  const stopPlayback = useCallback(() => {
    setIsPlaying(false);
    audioEngineRef.current?.stop();
  }, []);

  const handleTogglePlay = useCallback(() => {
    if (isAuditioningCustomScore || auditioningStyleId !== null) {
      audioEngineRef.current?.stopAudition();
      setIsAuditioningCustomScore(false);
      setAuditioningStyleId(null);
    }
    setIsPlaying((prev) => !prev);
  }, [isAuditioningCustomScore, auditioningStyleId]);

  const handleSeek = useCallback(
    (sec: number) => {
      const clamped = Math.max(0, Math.min(totalDuration, sec));
      setCurrentTime(clamped);
      currentTimeRef.current = clamped;
      const match = getSceneAtTime(projectRef.current.scenes, clamped);
      if (match) {
        setSelectedSceneId(match.scene.id);
      }
    },
    [totalDuration]
  );

  const handleSelectScene = useCallback((sceneId: string) => {
    setSelectedSceneId(sceneId);
    const scene = projectRef.current.scenes.find((s) => s.id === sceneId);
    const startSec = getSceneStartTime(projectRef.current.scenes, sceneId);
    const seekSec = startSec + Math.min(1.6, (scene?.durationSec ?? 5) * 0.35);
    setCurrentTime(seekSec);
    currentTimeRef.current = seekSec;
  }, []);

  // Keyboard shortcuts in Step 3 Studio (Space play/pause, Left/Right prev/next scene, Cmd+Z undo)
  const handleRevertLatestPatch = useCallback(() => {
    const latestPatchMsg = [...messages]
      .reverse()
      .find((m) => m.undoSnapshot && !m.undoSnapshot.reverted);
    if (!latestPatchMsg?.undoSnapshot) return;
    const snap = latestPatchMsg.undoSnapshot;
    setProject((prev) => ({
      ...prev,
      scenes: prev.scenes.map((s) => (s.id === snap.sceneId ? snap.previousScene : s)),
      updatedAt: Date.now(),
    }));
    setMessages((prev) =>
      prev.map((m) =>
        m.id === latestPatchMsg.id && m.undoSnapshot
          ? { ...m, undoSnapshot: { ...m.undoSnapshot, reverted: true } }
          : m
      )
    );
    showToast(`已撤回第 ${snap.sceneIndex + 1} 镜的修改`, 'info');
  }, [messages, showToast]);

  useEffect(() => {
    if (stage !== 'studio' || exportOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      const isEditingText = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
      if (isEditingText) return;

      if (e.code === 'Space') {
        e.preventDefault();
        handleTogglePlay();
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        const prevIdx = Math.max(0, selectedSceneIndex - 1);
        const target = project.scenes[prevIdx];
        if (target) handleSelectScene(target.id);
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        const nextIdx = Math.min(project.scenes.length - 1, selectedSceneIndex + 1);
        const target = project.scenes[nextIdx];
        if (target) handleSelectScene(target.id);
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        handleRevertLatestPatch();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    stage,
    exportOpen,
    handleTogglePlay,
    handleSelectScene,
    handleRevertLatestPatch,
    selectedSceneIndex,
    project.scenes,
  ]);

  // Upload Custom BGM + Instant Climax Drop Detection
  const handleUploadBgm = useCallback(
    async (file: File) => {
      if (!audioEngineRef.current) return;
      try {
        stopPlayback();
        const loaded = await audioEngineRef.current.loadCustomAudioFile(file);
        setBgmAnalysis(loaded.analysis);
        setProject((prev) => ({
          ...prev,
          bpm: loaded.estimatedBpm || prev.bpm,
          customBeatTimesSec: loaded.beatTimesSec,
          bgmAnalysis: loaded.analysis,
          updatedAt: Date.now(),
        }));
        const dropNote =
          loaded.analysis.dropTimeSec !== null
            ? `，识别高潮点 ${loaded.analysis.dropTimeSec.toFixed(1)}s`
            : '';
        showToast(`已加载配乐「${loaded.name}」(${loaded.estimatedBpm} BPM${dropNote})`, 'success');
      } catch {
        showToast('音频解码失败，请上传常见 MP3 / WAV / M4A 格式', 'error');
      }
    },
    [stopPlayback, showToast]
  );

  const handleClearBgm = useCallback(() => {
    audioEngineRef.current?.clearCustomAudio();
    setBgmAnalysis(null);
    setProject((prev) => ({
      ...prev,
      customBeatTimesSec: undefined,
      bgmAnalysis: undefined,
      updatedAt: Date.now(),
    }));
    showToast('已恢复系统自适应配乐', 'info');
  }, [showToast]);

  // --- STAGE 1 -> STAGE 2: Research + Director Pipeline ---
  const runPlanPipeline = useCallback(
    async (refinementFeedback = '') => {
      const cleanTopic = ideaTopic.trim() || researchBrief?.topic || project.topic;
      if (!cleanTopic) return;

      stopPlayback();
      setStage('plan');
      setPlanError(null);
      setScriptDraft(null);
      setIsPlanning(true);
      setPipelineSignals([]);

      try {
        const result = await runAsyncCreativeJob<{
          researchBrief: ResearchBrief;
          directions: CreativeDirection[];
          nextActions: NextActionChip[];
        }>(
          '/api/creative/jobs/plan',
          {
            topic: cleanTopic,
            targetDurationSec,
            aspectRatio: '16:9',
            bgmAnalysis,
            refinementFeedback,
            previousResearch: refinementFeedback ? researchBrief : null,
          },
          (signals) => setPipelineSignals(signals)
        );

        setResearchBrief(result.researchBrief);
        setDirections(result.directions);
        setSelectedDirectionId(result.directions[0]?.id ?? null);
        setPlanNextActions(result.nextActions ?? []);
      } catch (err) {
        const msg = err instanceof Error ? err.message : '调研与方案构思失败，请稍后重试';
        setPlanError(msg);
        showToast(msg, 'error');
      } finally {
        setIsPlanning(false);
      }
    },
    [ideaTopic, targetDurationSec, bgmAnalysis, researchBrief, project.topic, stopPlayback, showToast]
  );

  // --- V4 Optional Stage 2.5 On-Demand Script Review ("先审口播稿再生成画面") ---
  const handleGenerateScriptDraft = useCallback(async () => {
    const chosen =
      directions.find((d) => d.id === selectedDirectionId) ?? directions[0] ?? null;
    if (!chosen || isGeneratingScript) return;

    setPlanError(null);
    setIsGeneratingScript(true);
    try {
      const resp = await fetch('/api/ai/generate-script', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic: researchBrief?.topic || ideaTopic.trim(),
          researchBrief,
          selectedDirection: chosen,
          targetDurationSec,
        }),
      });
      const data = (await resp.json()) as { draft?: VoiceoverScriptDraft; error?: string };
      if (!resp.ok || !data.draft) {
        throw new Error(data.error || '生成口播稿失败，请重试或直接制作视频');
      }
      setScriptDraft(data.draft);
      showToast(`V4 口播稿已生成（${data.draft.beats.length} 句 · ${data.draft.quality.totalChars} 字）`, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : '生成口播稿失败，请稍后重试';
      setPlanError(msg);
      showToast(msg, 'error');
    } finally {
      setIsGeneratingScript(false);
    }
  }, [directions, selectedDirectionId, isGeneratingScript, researchBrief, ideaTopic, targetDurationSec, showToast]);

  // --- UPGRADE #1: Real Multimodal Vision-in-the-Loop Screenshot Audit & Auto-Rewrite ---
  const runVisionAuditForProject = useCallback(
    async (targetProj: VibeProject, isAutoPass = false) => {
      if (isRunningVisionAudit) return;
      setIsRunningVisionAudit(true);
      try {
        const frames = await captureProjectKeyframes(targetProj, { maxFrames: 4 });
        if (frames.length === 0) {
          if (!isAutoPass) showToast('未能截取有效渲染帧', 'error');
          return;
        }

        const worldMeta = targetProj.visualWorld
          ? VISUAL_WORLD_META[targetProj.visualWorld]
          : VISUAL_WORLD_META['physical-matter'];

        const resp = await fetch('/api/ai/vision-audit', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            topic: targetProj.topic,
            visualWorld: targetProj.visualWorld ?? 'physical-matter',
            aspectRatio: targetProj.aspectRatio,
            isLight: worldMeta.isLight || targetProj.themeId === 'editorial-paper',
            frames,
          }),
        });
        const data = (await resp.json()) as {
          report?: VisionAuditReport;
          patchedScenes?: Array<{
            sceneIndex: number;
            sceneId: string;
            svgCode?: string;
            drawCode?: string;
          }>;
          error?: string;
        };
        if (!resp.ok || !data.report) {
          throw new Error(data.error || '多模态看图审片失败');
        }

        const patchesById = new Map(
          (data.patchedScenes ?? []).map((p) => [p.sceneId, p])
        );

        let updatedProjSnapshot: VibeProject | null = null;
        setProject((prev) => {
          // Only apply if user is still on the same project
          if (prev.id !== targetProj.id) return prev;
          const nextScenes = prev.scenes.map((scene) => {
            const patch = patchesById.get(scene.id);
            if (!patch) return scene;
            return {
              ...scene,
              svgCode: patch.svgCode || scene.svgCode,
              drawCode: patch.drawCode || scene.drawCode,
            };
          });
          updatedProjSnapshot = {
            ...prev,
            scenes: nextScenes,
            visionAudit: data.report,
            updatedAt: Date.now(),
          };
          return updatedProjSnapshot;
        });

        if (updatedProjSnapshot) {
          await preloadProjectMedia(updatedProjSnapshot);
        }

        const rewrittenLabels = (data.patchedScenes ?? [])
          .map((p) => `第${p.sceneIndex + 1}镜`)
          .join('、');

        setMessages((prev) => [
          ...prev,
          {
            id: `vision-${Date.now()}`,
            role: 'assistant',
            content:
              `【真·看图审片完成】视觉评分 ${data.report!.visionScore}/100（实拍抽检 ${data.report!.inspectedCount} 帧）。\n` +
              `${data.report!.verdict}` +
              (rewrittenLabels
                ? `\n已自动精修重绘：${rewrittenLabels}（已实时热更新到画布）。`
                : ''),
            timestamp: Date.now(),
            nextActions: DEFAULT_STUDIO_NEXT_ACTIONS,
          },
        ]);

        if ((data.patchedScenes ?? []).length > 0) {
          triggerCanvasPulse();
        }
        showToast(
          `看图审片完成（${data.report.visionScore}分${
            data.report.rewrittenCount > 0 ? ` · 重绘 ${data.report.rewrittenCount} 镜` : ''
          }）`,
          'success'
        );
      } catch (err) {
        if (!isAutoPass) {
          showToast(err instanceof Error ? err.message : '看图审片失败，请重试', 'error');
        }
      } finally {
        setIsRunningVisionAudit(false);
      }
    },
    [isRunningVisionAudit, showToast, triggerCanvasPulse]
  );

  // --- STAGE 2 -> STAGE 3: Production Build Pipeline (with optional V4 lockedScriptDraft) ---
  const handleConfirmBuild = useCallback(
    async (lockedScriptOverride?: VoiceoverScriptDraft | null) => {
      const chosen =
        directions.find((d) => d.id === selectedDirectionId) ?? directions[0] ?? null;
      if (!chosen) return;

      const lockedDraft =
        lockedScriptOverride !== undefined ? lockedScriptOverride : scriptDraft;

      stopPlayback();
      setPlanError(null);
      setIsBuilding(true);
      setPipelineSignals([]);

      try {
        const result = await runAsyncCreativeJob<{
          title: string;
          bpm: number;
          factsSummary: string[];
          scenes: VibeScene[];
          customScore?: CustomMusicScore;
          scriptDraft?: VoiceoverScriptDraft;
          buildAudit?: VisualBuildAuditSummary;
          nextActions: NextActionChip[];
        }>(
          '/api/creative/jobs/build',
          {
            topic: researchBrief?.topic || ideaTopic.trim(),
            researchBrief,
            selectedDirection: chosen,
            aspectRatio: '16:9',
            targetDurationSec,
            bgmAnalysis,
            lockedScriptDraft: lockedDraft,
          },
          (signals) => setPipelineSignals(signals)
        );

        const rawProject: VibeProject = {
          id: `proj-${Date.now()}`,
          title: result.title || researchBrief?.topic || ideaTopic.trim(),
          topic: researchBrief?.topic || ideaTopic.trim(),
          aspectRatio: '16:9',
          themeId: chosen.themeId,
          visualWorld: chosen.visualWorld,
          visualMotif: chosen.visualMotif,
          audioStyleId: chosen.recommendedAudioStyleId,
          customScore: result.customScore,
          scriptDraft: result.scriptDraft ?? lockedDraft ?? undefined,
          buildAudit: result.buildAudit,
          bpm: result.customScore?.bpm || result.bpm || chosen.recommendedBpm,
          targetDurationSec,
          etherealVocal: true,
          customBeatTimesSec: bgmAnalysis?.beatTimesSec,
          bgmAnalysis: bgmAnalysis ?? undefined,
          researchBrief: researchBrief ?? undefined,
          selectedDirection: chosen,
          factsSummary: result.factsSummary ?? [],
          scenes: result.scenes.length > 0 ? result.scenes : [chosen.sampleScene],
          updatedAt: Date.now(),
        };
        const { project: newProject } = healProjectVisuals(rawProject);

        setProject(newProject);
        setHasProjectReady(true);
        setSelectedSceneId(newProject.scenes[0]?.id ?? '');
        setCurrentTime(Math.min(1.8, (newProject.scenes[0]?.durationSec ?? 5) * 0.35));
        setPublishPack(null);
        setDrawerOpen(false);
        setStage('studio');
        const unverifiedCount = result.buildAudit?.unverifiedSceneIndices?.length ?? 0;
        const auditLine = result.buildAudit
          ? result.buildAudit.three3dCount || result.buildAudit.remotion2dCount
            ? `\n• Remotion × Three.js 引擎：${result.buildAudit.three3dCount ?? 0} 镜 Three.js 3D 空间 · ${result.buildAudit.remotion2dCount ?? 0} 镜 Remotion 2D 过程动画通过编译质检${
                unverifiedCount > 0 ? `（${unverifiedCount} 镜已标黄待复核）` : ''
              }`
            : `\n• 零遮挡画稿：${result.buildAudit.svgVerifiedCount ?? 0}/${result.buildAudit.totalScenes} 镜具象 SVG · ${result.buildAudit.codeVerifiedCount}/${result.buildAudit.totalScenes} 镜外围卡点动效通过质检${
                unverifiedCount > 0 ? `（${unverifiedCount} 镜已标黄待复核）` : ''
              }`
          : '';
        const scoreLine = result.customScore
          ? `\n• AI 原创配乐：《${result.customScore.title}》（${result.customScore.keyName} · ${result.customScore.bpm} BPM）`
          : bgmAnalysis
            ? `\n• 以乐定镜：已同步你的自定义 BGM（${bgmAnalysis.estimatedBpm} BPM）`
            : '';
        setMessages([
          {
            id: `built-${Date.now()}`,
            role: 'assistant',
            content: `已制作完成 ${newProject.scenes.length} 镜工程（约 ${getTotalDuration(newProject.scenes).toFixed(1)} 秒）。${auditLine}${scoreLine}\n\n正在自动启动「真·看图审片」对真实渲染成片截图进行多模态质检精修...`,
            timestamp: Date.now(),
            nextActions:
              result.nextActions && result.nextActions.length > 0
                ? result.nextActions
                : DEFAULT_STUDIO_NEXT_ACTIONS,
          },
        ]);
        triggerCanvasPulse();
        showToast('完整分镜画稿、音画卡点与防遮挡质检已完成', 'success');

        window.setTimeout(() => {
          void runVisionAuditForProject(newProject, true);
        }, 1200);
      } catch (err) {
        const msg = err instanceof Error ? err.message : '制作视频工程失败，请稍后重试';
        setPlanError(msg);
        showToast(msg, 'error');
      } finally {
        setIsBuilding(false);
      }
    },
    [
      directions,
      selectedDirectionId,
      scriptDraft,
      researchBrief,
      ideaTopic,
      targetDurationSec,
      bgmAnalysis,
      stopPlayback,
      triggerCanvasPulse,
      showToast,
      runVisionAuditForProject,
    ]
  );

  // --- UPGRADE #4A: Real AI Documentary TTS Voiceover Synthesis ---
  const handleGenerateVoiceover = useCallback(
    async (voiceOverride?: VoiceoverVoiceId) => {
      if (isGeneratingVoiceover) return;
      stopPlayback();
      const targetVoice = voiceOverride ?? project.voiceoverVoice ?? 'Kore';
      setIsGeneratingVoiceover(true);
      try {
        const resp = await fetch('/api/ai/generate-voiceover', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            voiceName: targetVoice,
            scenes: project.scenes.map((s) => ({
              id: s.id,
              headline: s.headline,
              subline: s.subline,
            })),
          }),
        });
        const data = (await resp.json()) as {
          voiceName?: VoiceoverVoiceId;
          clips?: Array<{
            sceneId: string;
            audioBase64: string;
            durationSec: number;
            spokenText: string;
          }>;
          failedCount?: number;
          error?: string;
        };
        if (!resp.ok || !Array.isArray(data.clips) || data.clips.length === 0) {
          throw new Error(data.error || 'AI 旁白生成失败');
        }

        const clipMap = new Map(data.clips.map((c) => [c.sceneId, c]));
        const nextScenes = project.scenes.map((s) => {
          const clip = clipMap.get(s.id);
          if (!clip) return s;
          // Gently extend scene duration if narration runs slightly longer so speech never clips
          const minNeededDur = Number((clip.durationSec + 0.25).toFixed(1));
          return {
            ...s,
            durationSec: Math.max(s.durationSec, Math.min(6.5, minNeededDur)),
            voiceoverAudioBase64: clip.audioBase64,
            voiceoverDurationSec: clip.durationSec,
            voiceoverText: clip.spokenText,
          };
        });

        setProject((prev) => ({
          ...prev,
          voiceoverVoice: data.voiceName ?? targetVoice,
          voiceoverEnabled: true,
          scenes: nextScenes,
          updatedAt: Date.now(),
        }));

        await audioEngineRef.current?.preloadVoiceovers(nextScenes);
        showToast(`已生成 ${data.clips.length}/${project.scenes.length} 镜 AI 纪录片旁白（播放时 BGM 自动闪避）`, 'success');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'AI 旁白配音生成失败', 'error');
      } finally {
        setIsGeneratingVoiceover(false);
      }
    },
    [isGeneratingVoiceover, project.scenes, project.voiceoverVoice, showToast, stopPlayback]
  );

  // --- UPGRADE #4B: Per-Scene Custom 2.5D Art Backdrop Upload ---
  const handleUploadSceneBackdrop = useCallback(
    async (sceneId: string, file: File) => {
      try {
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => {
            const img = new Image();
            img.onload = () => {
              // Scale cleanly to max 1440px to keep 1080p crisp without bloating memory
              const maxSide = 1440;
              const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
              const w = Math.max(1, Math.round(img.width * scale));
              const h = Math.max(1, Math.round(img.height * scale));
              const canvas = document.createElement('canvas');
              canvas.width = w;
              canvas.height = h;
              const ctx = canvas.getContext('2d');
              if (!ctx) {
                resolve(String(reader.result));
                return;
              }
              ctx.drawImage(img, 0, 0, w, h);
              resolve(canvas.toDataURL('image/jpeg', 0.88));
            };
            img.onerror = () => reject(new Error('图片解码失败'));
            img.src = String(reader.result);
          };
          reader.onerror = () => reject(new Error('读取图片失败'));
          reader.readAsDataURL(file);
        });

        setProject((prev) => ({
          ...prev,
          scenes: prev.scenes.map((s) =>
            s.id === sceneId ? { ...s, backdropImageUrl: dataUrl } : s
          ),
          updatedAt: Date.now(),
        }));
        triggerCanvasPulse();
        showToast('已载入本镜 2.5D 运镜原画底图', 'success');
      } catch {
        showToast('图片加载失败，请上传 PNG / JPG / WebP 图片', 'error');
      }
    },
    [showToast, triggerCanvasPulse]
  );

  // --- STAGE 3: Focused Real-Time Single-Scene AI Edit & Redraw ---
  const handleSendStudioCommand = useCallback(
    async (text: string) => {
      if (!selectedScene) return;
      const userMsg: ChatMessage = {
        id: `u-${Date.now()}`,
        role: 'user',
        content: text,
        timestamp: Date.now(),
        scopeLabel: `针对第 ${Math.max(1, selectedSceneIndex + 1)} 镜`,
      };
      setMessages((prev) => [...prev, userMsg]);
      setIsStudioBusy(true);

      try {
        setStudioBusyLabel(`正在实时重绘第 ${selectedSceneIndex + 1} 镜...`);
        const previousSnapshot: VibeScene = JSON.parse(JSON.stringify(selectedScene));
        const resp = await fetch('/api/ai/patch-scene', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            topic: project.topic,
            themeId: project.themeId,
            visualMetaphor: project.selectedDirection?.visualMetaphor ?? '',
            scene: selectedScene,
            feedback: text,
          }),
        });
        const data = await resp.json();
        if (!resp.ok) throw new Error(data.error || '单镜修改失败');

        const updatedScene: VibeScene = {
          ...selectedScene,
          ...data.updatedScene,
          id: selectedScene.id,
          needsVisualReview: false,
        };

        setProject((prev) => ({
          ...prev,
          scenes: prev.scenes.map((s) => (s.id === selectedScene.id ? updatedScene : s)),
          updatedAt: Date.now(),
        }));

        const sceneStart = getSceneStartTime(projectRef.current.scenes, selectedScene.id);
        setCurrentTime(sceneStart + Math.min(1.2, updatedScene.durationSec * 0.35));
        triggerCanvasPulse();

        setMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: 'assistant',
            content: data.assistantNote || `已更新第 ${selectedSceneIndex + 1} 镜。`,
            timestamp: Date.now(),
            nextActions: data.nextActions ?? DEFAULT_STUDIO_NEXT_ACTIONS,
            undoSnapshot: {
              sceneId: selectedScene.id,
              sceneIndex: selectedSceneIndex,
              previousScene: previousSnapshot,
            },
          },
        ]);
        showToast(`第 ${selectedSceneIndex + 1} 镜已更新`, 'success');
      } catch (err) {
        const msg = err instanceof Error ? err.message : '执行失败，请重试';
        setMessages((prev) => [
          ...prev,
          {
            id: `err-${Date.now()}`,
            role: 'assistant',
            content: `操作未完成：${msg}`,
            timestamp: Date.now(),
          },
        ]);
        showToast(msg, 'error');
      } finally {
        setIsStudioBusy(false);
        setStudioBusyLabel('');
      }
    },
    [project, selectedScene, selectedSceneIndex, triggerCanvasPulse, showToast]
  );

  // Publish Package Generation
  const handleGeneratePublish = useCallback(async () => {
    setIsGeneratingPublish(true);
    try {
      const resp = await fetch('/api/ai/publish-pack', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          project: {
            title: project.title,
            topic: project.topic,
            scenes: project.scenes.map((s) => ({ headline: s.headline, subline: s.subline })),
          },
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || '生成发布文案失败');
      setPublishPack(data as PublishPackage);
      showToast('发布标题与封面文案已生成', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : '生成发布文案失败', 'error');
    } finally {
      setIsGeneratingPublish(false);
    }
  }, [project, showToast]);

  const handleClickNextAction = useCallback(
    (chip: NextActionChip) => {
      if (chip.intent === 'export_publish') {
        setDrawerTab('publish');
        setDrawerOpen(true);
        if (!publishPack && !isGeneratingPublish) {
          void handleGeneratePublish();
        }
        return;
      }
      void handleSendStudioCommand(chip.prompt);
    },
    [publishPack, isGeneratingPublish, handleGeneratePublish, handleSendStudioCommand]
  );

  const handleRevertPatchById = useCallback(
    (messageId: string) => {
      const msg = messages.find((m) => m.id === messageId);
      if (!msg?.undoSnapshot || msg.undoSnapshot.reverted) return;
      const snap = msg.undoSnapshot;
      setProject((prev) => ({
        ...prev,
        scenes: prev.scenes.map((s) => (s.id === snap.sceneId ? snap.previousScene : s)),
        updatedAt: Date.now(),
      }));
      setMessages((prev) =>
        prev.map((m) =>
          m.id === messageId && m.undoSnapshot
            ? { ...m, undoSnapshot: { ...m.undoSnapshot, reverted: true } }
            : m
        )
      );
      triggerCanvasPulse();
      showToast(`已撤回第 ${snap.sceneIndex + 1} 镜修改`, 'info');
    },
    [messages, triggerCanvasPulse, showToast]
  );

  // Scene CRUD & Beat Quantization
  const handleUpdateScene = useCallback((sceneId: string, patch: Partial<VibeScene>) => {
    setProject((prev) => ({
      ...prev,
      scenes: prev.scenes.map((s) => (s.id === sceneId ? { ...s, ...patch } : s)),
      updatedAt: Date.now(),
    }));
  }, []);

  const handleDuplicateScene = useCallback(
    (sceneId: string) => {
      const idx = project.scenes.findIndex((s) => s.id === sceneId);
      if (idx < 0) return;
      const copy: VibeScene = {
        ...JSON.parse(JSON.stringify(project.scenes[idx])),
        id: `scene-${Date.now()}`,
      };
      setProject((prev) => {
        const next = [...prev.scenes];
        next.splice(idx + 1, 0, copy);
        return { ...prev, scenes: next, updatedAt: Date.now() };
      });
      setSelectedSceneId(copy.id);
      showToast('已复制当前分镜', 'info');
    },
    [project.scenes, showToast]
  );

  const handleDeleteScene = useCallback(
    (sceneId: string) => {
      if (project.scenes.length <= 1) return;
      const idx = project.scenes.findIndex((s) => s.id === sceneId);
      const nextScenes = project.scenes.filter((s) => s.id !== sceneId);
      setProject((prev) => ({ ...prev, scenes: nextScenes, updatedAt: Date.now() }));
      const fallback = nextScenes[Math.max(0, idx - 1)] ?? nextScenes[0];
      if (fallback) setSelectedSceneId(fallback.id);
      showToast('已删除该分镜', 'info');
    },
    [project.scenes, showToast]
  );

  const handleMoveScene = useCallback((sceneId: string, dir: -1 | 1) => {
    setProject((prev) => {
      const idx = prev.scenes.findIndex((s) => s.id === sceneId);
      const target = idx + dir;
      if (idx < 0 || target < 0 || target >= prev.scenes.length) return prev;
      const next = [...prev.scenes];
      const [item] = next.splice(idx, 1);
      next.splice(target, 0, item);
      return { ...prev, scenes: next, updatedAt: Date.now() };
    });
  }, []);

  const handleSnapScenesToBeat = useCallback(() => {
    const safeDur = clampTargetDurationSec(project.targetDurationSec ?? targetDurationSec);
    const tol = getDurationToleranceSec(safeDur);
    const quantized = quantizeScenesToBeatMap(project.scenes, project.bpm, {
      targetDurationSec: safeDur,
      toleranceSec: tol,
    });
    setProject((prev) => ({ ...prev, scenes: quantized, updatedAt: Date.now() }));
    showToast(`已按 ${project.bpm} BPM 自动对齐所有镜头切点`, 'success');
  }, [project.scenes, project.bpm, project.targetDurationSec, targetDurationSec, showToast]);

  const handleChangeAspectRatio = useCallback(
    (ratio: AspectRatio) => {
      setProject((prev) => ({
        ...prev,
        aspectRatio: ratio,
        updatedAt: Date.now(),
      }));
      triggerCanvasPulse();
    },
    [triggerCanvasPulse]
  );

  const handleChangeAudioVolume = useCallback((volume: number) => {
    const clamped = Math.max(0, Math.min(1, volume));
    setAudioVolume(clamped);
    if (clamped > 0) {
      setIsMuted(false);
      audioEngineRef.current?.setMuted(false);
    } else {
      setIsMuted(true);
      audioEngineRef.current?.setMuted(true);
    }
    audioEngineRef.current?.setVolume(clamped);
  }, []);

  const handleChangeBpm = useCallback((bpm: number) => {
    const clamped = Math.max(72, Math.min(144, Math.round(bpm)));
    setProject((prev) => ({
      ...prev,
      bpm: clamped,
      customScore: prev.customScore ? { ...prev.customScore, bpm: clamped } : undefined,
      updatedAt: Date.now(),
    }));
  }, []);

  const handleChangeAudioStyle = useCallback(
    (styleId: AudioStyleId) => {
      audioEngineRef.current?.stopAudition();
      setIsAuditioningCustomScore(false);
      setAuditioningStyleId(null);
      setProject((prev) => ({
        ...prev,
        audioStyleId: styleId,
        customScore: undefined,
        updatedAt: Date.now(),
      }));
      showToast('已切换背景配乐风格', 'info');
    },
    [showToast]
  );

  const handleAuditionAudioStyle = useCallback(
    (styleId: AudioStyleId) => {
      if (!audioEngineRef.current) return;
      if (auditioningStyleId === styleId) {
        audioEngineRef.current.stopAudition();
        setAuditioningStyleId(null);
        return;
      }
      stopPlayback();
      setIsAuditioningCustomScore(false);
      setAuditioningStyleId(styleId);
      audioEngineRef.current.auditionStyle(
        styleId,
        project.bpm,
        () => setAuditioningStyleId(null),
        { etherealVocal: project.etherealVocal !== false }
      );
    },
    [auditioningStyleId, project.bpm, project.etherealVocal, stopPlayback]
  );

  const handleAuditionCustomScore = useCallback(() => {
    if (!audioEngineRef.current || !project.customScore) return;
    if (isAuditioningCustomScore) {
      audioEngineRef.current.stopAudition();
      setIsAuditioningCustomScore(false);
      return;
    }
    stopPlayback();
    setAuditioningStyleId(null);
    setIsAuditioningCustomScore(true);
    audioEngineRef.current.auditionCustomScore(
      project.customScore,
      () => setIsAuditioningCustomScore(false),
      { etherealVocal: project.etherealVocal !== false }
    );
  }, [isAuditioningCustomScore, project.customScore, project.etherealVocal, stopPlayback]);

  const handleRecomposeScore = useCallback(async () => {
    if (isComposingScore) return;
    stopPlayback();
    setIsComposingScore(true);
    try {
      const resp = await fetch('/api/ai/compose-score', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic: project.topic,
          title: project.title,
          audioMood: project.selectedDirection?.audioMood || '',
          bpm: project.bpm,
          scenes: project.scenes,
          variationHint: project.customScore
            ? `避免重复上一版「${project.customScore.keyName} / ${project.customScore.leadInstrument}」，换一套全新调式与主奏乐器重新原创谱曲`
            : '根据当前分镜情绪起伏量身创作多乐章原创乐谱',
        }),
      });
      const data = (await resp.json()) as { score?: CustomMusicScore; error?: string };
      if (!resp.ok || !data.score) {
        throw new Error(data.error || '原创谱曲失败');
      }
      setProject((prev) => ({
        ...prev,
        customScore: data.score,
        bpm: data.score?.bpm || prev.bpm,
        updatedAt: Date.now(),
      }));
      showToast(`已全新谱写原创乐谱：《${data.score.title}》`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : '原创谱曲失败，请稍后重试', 'error');
    } finally {
      setIsComposingScore(false);
    }
  }, [isComposingScore, project, showToast, stopPlayback]);

  const handleOpenExistingStudio = useCallback(() => {
    setHasProjectReady(true);
    setStage('studio');
    setCurrentTime(1.8);
  }, []);

  return (
    <div className="h-screen flex flex-col bg-[#0B0D12] text-slate-100 overflow-hidden">
      <TopBar
        stage={stage}
        canOpenPlan={Boolean(researchBrief) || directions.length > 0 || isPlanning}
        canOpenStudio={hasProjectReady}
        onSelectStage={(nextStage) => {
          stopPlayback();
          setStage(nextStage);
        }}
        onOpenExport={() => {
          stopPlayback();
          setExportOpen(true);
        }}
      />

      {stage === 'idea' && (
        <IdeaBriefView
          topic={ideaTopic}
          targetDurationSec={targetDurationSec}
          bgmAnalysis={bgmAnalysis}
          isBusy={isPlanning}
          hasSavedDraft={Boolean(savedDraft)}
          savedDraftTitle={savedDraft?.title}
          onChangeTopic={setIdeaTopic}
          onChangeDuration={setTargetDurationSec}
          onUploadBgm={(file) => void handleUploadBgm(file)}
          onClearBgm={handleClearBgm}
          onStartPlan={() => void runPlanPipeline('')}
          onOpenExistingStudio={handleOpenExistingStudio}
        />
      )}

      {stage === 'plan' && (
        <DirectionPlanView
          topic={ideaTopic}
          targetDurationSec={targetDurationSec}
          researchBrief={researchBrief}
          directions={directions}
          selectedDirectionId={selectedDirectionId}
          nextActions={planNextActions}
          signals={pipelineSignals}
          isPlanning={isPlanning}
          isBuilding={isBuilding}
          errorMessage={planError}
          scriptDraft={scriptDraft}
          isGeneratingScript={isGeneratingScript}
          onGenerateScriptDraft={() => void handleGenerateScriptDraft()}
          onUpdateScriptDraft={setScriptDraft}
          onClearScriptDraft={() => setScriptDraft(null)}
          onBackToIdea={() => setStage('idea')}
          onSelectDirection={setSelectedDirectionId}
          onRefineDirections={(feedback) => void runPlanPipeline(feedback)}
          onConfirmBuild={(locked) => void handleConfirmBuild(locked)}
        />
      )}

      {stage === 'studio' && (
        <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-y-auto lg:overflow-hidden relative">
          {/* Left Column: Clean Unified AI Director Rail */}
          <AiDirectorPanel
            messages={messages}
            selectedScene={selectedScene}
            selectedSceneIndex={Math.max(0, selectedSceneIndex)}
            isBusy={isStudioBusy}
            busyLabel={studioBusyLabel}
            visionAudit={project.visionAudit}
            isRunningVisionAudit={isRunningVisionAudit}
            onRunVisionAudit={() => void runVisionAuditForProject(projectRef.current, false)}
            onSendCommand={handleSendStudioCommand}
            onClickNextAction={handleClickNextAction}
            onRevertPatch={handleRevertPatchById}
          />

          {/* Right Main Stage: Maximized Canvas + Compact Scene Timeline */}
          <main className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
            <CanvasStage
              project={project}
              currentTime={currentTime}
              totalDuration={totalDuration}
              isPlaying={isPlaying}
              showSafeZones={showSafeZones}
              isMuted={isMuted}
              audioVolume={audioVolume}
              auditioningStyleId={auditioningStyleId}
              isAuditioningCustomScore={isAuditioningCustomScore}
              isComposingScore={isComposingScore}
              drawerOpen={drawerOpen}
              highlightPulse={highlightPulse}
              onTogglePlay={handleTogglePlay}
              onSeek={handleSeek}
              onChangeAspectRatio={handleChangeAspectRatio}
              onToggleSafeZones={() => setShowSafeZones((v) => !v)}
              onToggleDrawer={() => setDrawerOpen((v) => !v)}
              onToggleMute={() => {
                const next = !isMuted;
                setIsMuted(next);
                audioEngineRef.current?.setMuted(next);
              }}
              onChangeAudioVolume={handleChangeAudioVolume}
              onChangeBpm={handleChangeBpm}
              onChangeAudioStyle={handleChangeAudioStyle}
              onAuditionAudioStyle={handleAuditionAudioStyle}
              onAuditionCustomScore={handleAuditionCustomScore}
              onRecomposeScore={() => void handleRecomposeScore()}
              onUploadBgm={(file) => void handleUploadBgm(file)}
              onClearBgm={handleClearBgm}
            />

            <SceneTimeline
              scenes={project.scenes}
              targetDurationSec={project.targetDurationSec ?? Math.round(totalDuration)}
              bgmAnalysis={bgmAnalysis ?? project.bgmAnalysis ?? null}
              selectedSceneId={selectedScene?.id ?? ''}
              activeSceneId={activeMatch?.scene.id ?? ''}
              onSelectScene={handleSelectScene}
              onSeekToTime={handleSeek}
              onDuplicateScene={handleDuplicateScene}
              onDeleteScene={handleDeleteScene}
              onMoveScene={handleMoveScene}
              onSnapScenesToBeat={handleSnapScenesToBeat}
            />
          </main>

          {/* On-Demand Right Drawer (Default Closed) */}
          <StudioDrawer
            open={drawerOpen}
            activeTab={drawerTab}
            project={project}
            scene={selectedScene}
            sceneIndex={Math.max(0, selectedSceneIndex)}
            publishPack={publishPack}
            isGeneratingPublish={isGeneratingPublish}
            audioVolume={audioVolume}
            isMuted={isMuted}
            auditioningStyleId={auditioningStyleId}
            isAuditioningCustomScore={isAuditioningCustomScore}
            isComposingScore={isComposingScore}
            isGeneratingVoiceover={isGeneratingVoiceover}
            onChangeTab={setDrawerTab}
            onClose={() => setDrawerOpen(false)}
            onUpdateScene={handleUpdateScene}
            onUploadSceneBackdrop={(sceneId, file) => void handleUploadSceneBackdrop(sceneId, file)}
            onClearSceneBackdrop={(sceneId) => handleUpdateScene(sceneId, { backdropImageUrl: undefined })}
            onChangeAudioVolume={handleChangeAudioVolume}
            onChangeBpm={handleChangeBpm}
            onChangeAudioStyle={handleChangeAudioStyle}
            onAuditionAudioStyle={handleAuditionAudioStyle}
            onUploadBgm={(file) => void handleUploadBgm(file)}
            onClearBgm={handleClearBgm}
            onAuditionCustomScore={handleAuditionCustomScore}
            onRecomposeScore={() => void handleRecomposeScore()}
            onChangeVoiceoverVoice={(voice) =>
              setProject((prev) => ({ ...prev, voiceoverVoice: voice, updatedAt: Date.now() }))
            }
            onToggleVoiceover={(enabled) =>
              setProject((prev) => ({ ...prev, voiceoverEnabled: enabled, updatedAt: Date.now() }))
            }
            onGenerateVoiceover={(voice) => void handleGenerateVoiceover(voice)}
            onGeneratePublish={() => void handleGeneratePublish()}
          />
        </div>
      )}

      <ExportModal
        open={exportOpen}
        project={project}
        selectedSceneId={selectedScene?.id}
        customAudioBuffer={audioEngineRef.current?.getCustomAudioBuffer() ?? null}
        onClose={() => setExportOpen(false)}
      />

      {/* Non-blocking Toast Feedback */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-xl border text-xs font-medium shadow-xl backdrop-blur-md transition-all ${
            toast.tone === 'error'
              ? 'bg-red-950/90 border-red-500/45 text-red-100'
              : toast.tone === 'success'
                ? 'bg-emerald-950/90 border-emerald-500/40 text-emerald-100'
                : 'bg-[#151A26]/95 border-white/15 text-slate-100'
          }`}
        >
          {toast.message}
        </div>
      )}
    </div>
  );
}
