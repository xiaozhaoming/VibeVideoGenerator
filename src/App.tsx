import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AiDirectorPanel } from './components/AiDirectorPanel';
import {
  ActivityFeedbackBanner,
  type ActiveTaskState,
  type ToastState,
} from './components/ActivityFeedbackBanner';
import { CanvasStage } from './components/CanvasStage';
import { ExportModal } from './components/ExportModal';
import { MockStyleGallery } from './components/MockStyleGallery';
import { SceneInspector } from './components/SceneInspector';
import { SceneTimeline } from './components/SceneTimeline';
import { TopBar } from './components/TopBar';
import { VibeAudioEngine } from './engine/audio';
import {
  cloneProject,
  getSceneAtTime,
  getSceneStartTime,
  getTotalDuration,
  updateSceneInProject,
} from './engine/layout';
import {
  buildFixedStyleOptions,
  buildCreativeSpecIntentOption,
  DEMO_MOCK_STYLES,
  DEMO_PROJECT,
  STYLE_THEMES,
} from './engine/presets';
import {
  getDurationToleranceSec,
  quantizeScenesToBeatMap,
  recommendSceneCountForDuration,
} from './engine/beatMap';
import { getRecommendedAudioStyleForTheme } from './engine/audioStyles';
import { parseSeatImport } from './engine/seatImport';
import { canNavigateToStage } from './engine/workflow';
import { SeatBriefPanel } from './components/SeatBriefPanel';
import type { CreativeBrief, CreativeDirectionProposal, CreativeProjectSpecV3, ConceptArchitecture, ResearchPack } from './domain/creativeProjectV3';
import { creativeProjectV3ToVibeProject, synchronizeVibeProjectToCreativeProjectV3 } from './domain/creativeProjectV3Bridge';
import type {
  AspectRatio,
  AudioStyleId,
  ChatMessage,
  MockStyleOption,
  PacingArc,
  PublishPackage,
  StudioStage,
  StyleThemeId,
  VibeProject,
  VibeScene,
} from './types/vibe';

const STORAGE_KEY_PROJECT = 'vibeframe_project_v2';
const SEAT_DRIVEN_MODE = import.meta.env.VITE_AI_MODE === 'seat';

const INITIAL_MESSAGES: ChatMessage[] = [
  {
    id: 'welcome-1',
    role: 'assistant',
    content:
      '你好，我是 VibeFrame 创作协作助手。我们先理解选题、整理资料并明确本次作品的核心观点，再由专业 Agent 结合内容探索合适的叙事、视觉和声音表达。你可以参与比较、修改和最终制作。',
    timestamp: Date.now(),
    facts: DEMO_PROJECT.factsSummary,
  },
];

function loadSavedProject(): VibeProject {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_PROJECT);
    if (raw) {
      const parsed = JSON.parse(raw) as VibeProject;
      if (parsed && Array.isArray(parsed.scenes) && parsed.scenes.length > 0) {
        return parsed;
      }
    }
  } catch {
    // Ignore storage read errors
  }
  return DEMO_PROJECT;
}

async function parseApiResponse<T = Record<string, unknown>>(
  res: Response,
  fallbackMsg: string
): Promise<T> {
  const raw = await res.text();
  let data: Record<string, unknown> = {};
  if (raw) {
    try {
      data = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      const compact = raw.replace(/\s+/g, ' ').trim().slice(0, 80);
      if (!res.ok) {
        throw new Error(`${fallbackMsg}（HTTP ${res.status}）`);
      }
      throw new Error(
        `服务器返回了非 JSON 响应（HTTP ${res.status}${compact ? `，片段: ${compact}` : ''}），请稍后重试。`
      );
    }
  }
  if (!res.ok) {
    const errMsg = typeof data.error === 'string' && data.error.trim() ? data.error : fallbackMsg;
    throw new Error(errMsg);
  }
  return data as T;
}

export default function App() {
  // V2 remains the product workbench; new creative capabilities are integrated behind its existing flow.
  return <LegacyApp />;
}

function LegacyApp() {
  const [project, setProject] = useState<VibeProject>(() => loadSavedProject());
  const [hasCreativePreviewLoaded, setHasCreativePreviewLoaded] = useState(false);
  const [hasCompleteProjectLoaded, setHasCompleteProjectLoaded] = useState(
    () => project.id !== DEMO_PROJECT.id
  );
  // New projects start at step 1; a previously saved project resumes in the editor.
  const [stage, setStage] = useState<StudioStage>(() =>
    project.id !== DEMO_PROJECT.id ? 'studio' : 'discuss'
  );
  const [undoStack, setUndoStack] = useState<VibeProject[]>([]);
  const [redoStack, setRedoStack] = useState<VibeProject[]>([]);

  const [topicInput, setTopicInput] = useState<string>(project.topic);
  const [verifiedFacts, setVerifiedFacts] = useState<string[]>(project.factsSummary);
  const [messages, setMessages] = useState<ChatMessage[]>(INITIAL_MESSAGES);

  const [mocks, setMocks] = useState<MockStyleOption[]>(DEMO_MOCK_STYLES);
  const [selectedMockId, setSelectedMockId] = useState<string>(DEMO_MOCK_STYLES[0].id);
  const [selectedAudioStyleId, setSelectedAudioStyleId] = useState<AudioStyleId>(
    () => project.audioStyleId ?? 'monument-valley'
  );
  const [auditioningStyleId, setAuditioningStyleId] = useState<AudioStyleId | null>(null);
  const [targetDurationSec, setTargetDurationSec] = useState<number>(
    () => project.targetDurationSec ?? 30
  );
  const [pacingArc, setPacingArc] = useState<PacingArc>(
    () => project.pacingArc ?? 'auto'
  );

  const [selectedSceneId, setSelectedSceneId] = useState<string>(
    () => project.scenes[0]?.id ?? ''
  );
  const [currentTime, setCurrentTime] = useState<number>(1.8);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [showSafeZones, setShowSafeZones] = useState<boolean>(false);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [customAudioName, setCustomAudioName] = useState<string | null>(null);

  const [publishPack, setPublishPack] = useState<PublishPackage | null>(null);
  const [exportOpen, setExportOpen] = useState<boolean>(false);
  const [isCanvasExpanded, setIsCanvasExpanded] = useState<boolean>(false);
  const [isBusy, setIsBusy] = useState<boolean>(false);
  const [activeTask, setActiveTask] = useState<ActiveTaskState | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const audioEngineRef = useRef<VibeAudioEngine | null>(null);
  const currentTimeRef = useRef<number>(currentTime);
  currentTimeRef.current = currentTime;
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((type: ToastState['type'], message: string) => {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast({ id: Date.now(), type, message });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 3600);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const runTrackedTask = useCallback(
    async (
      id: string,
      label: string,
      steps: string[],
      fn: () => Promise<string | void>
    ) => {
      const startedAt = Date.now();
      setErrorMessage(null);
      setIsBusy(true);
      setActiveTask({ id, label, steps, startedAt });
      try {
        const successMsg = await fn();
        const elapsed = ((Date.now() - startedAt) / 1000).toFixed(1);
        if (successMsg) {
          showToast('success', `${successMsg}（${elapsed}s）`);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : '操作失败，请稍后重试';
        setErrorMessage(msg);
        showToast('error', msg);
      } finally {
        setActiveTask(null);
        setIsBusy(false);
      }
    },
    [showToast]
  );

  useEffect(() => {
    if (!audioEngineRef.current) {
      audioEngineRef.current = new VibeAudioEngine();
    }
    return () => {
      audioEngineRef.current?.stop();
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_PROJECT, JSON.stringify(project));
    } catch {
      // Ignore quota errors
    }
  }, [project]);

  const totalDuration = useMemo(() => getTotalDuration(project.scenes), [project.scenes]);

  const activeMatch = useMemo(
    () => getSceneAtTime(project.scenes, currentTime),
    [project.scenes, currentTime]
  );

  const selectedSceneIndex = useMemo(() => {
    const idx = project.scenes.findIndex((s) => s.id === selectedSceneId);
    return idx >= 0 ? idx : 0;
  }, [project.scenes, selectedSceneId]);

  const selectedScene = project.scenes[selectedSceneIndex] ?? null;

  const commitProjectChange = useCallback(
    (nextProject: VibeProject) => {
      setUndoStack((prev) => [...prev.slice(-19), cloneProject(project)]);
      setRedoStack([]);
      const synchronizedProject = nextProject.creativeProjectV3
        ? {
            ...nextProject,
            creativeProjectV3: synchronizeVibeProjectToCreativeProjectV3(nextProject),
            updatedAt: Date.now(),
          }
        : nextProject;
      setProject(synchronizedProject);
    },
    [project]
  );

  const handleUndo = () => {
    if (!undoStack.length) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    setRedoStack((r) => [...r, cloneProject(project)]);
    setProject(prev);
  };

  const handleRedo = () => {
    if (!redoStack.length) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((r) => r.slice(0, -1));
    setUndoStack((u) => [...u, cloneProject(project)]);
    setProject(next);
  };

  // Playback RAF loop
  useEffect(() => {
    if (!isPlaying) {
      return;
    }

    setAuditioningStyleId(null);
    audioEngineRef.current?.setMuted(isMuted);
    audioEngineRef.current?.start(project, currentTimeRef.current, () => currentTimeRef.current);

    let rafId = 0;
    let lastPerf = performance.now();

    const frame = (now: number) => {
      const dt = (now - lastPerf) / 1000;
      lastPerf = now;
      setCurrentTime((prev) => {
        const next = prev + dt;
        if (next >= totalDuration) {
          return 0;
        }
        return next;
      });
      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(rafId);
      audioEngineRef.current?.stop();
    };
  }, [isPlaying, totalDuration, project, isMuted]);

  const handleToggleAudition = useCallback(
    (styleId: AudioStyleId) => {
      if (!audioEngineRef.current) {
        audioEngineRef.current = new VibeAudioEngine();
      }
      if (auditioningStyleId === styleId) {
        audioEngineRef.current.stop();
        setAuditioningStyleId(null);
        return;
      }
      setIsPlaying(false);
      audioEngineRef.current.setMuted(isMuted);
      setAuditioningStyleId(styleId);
      const activeMock = mocks.find((m) => m.id === selectedMockId);
      const auditionBpm =
        stage === 'mock_styles' && activeMock ? activeMock.recommendedBpm : project.bpm;
      audioEngineRef.current.auditionStyle(
        styleId,
        auditionBpm,
        () => {
          setAuditioningStyleId((curr) => (curr === styleId ? null : curr));
        },
        { etherealVocal: project.etherealVocal !== false }
      );
    },
    [auditioningStyleId, isMuted, mocks, selectedMockId, stage, project.bpm, project.etherealVocal]
  );

  const handleToggleMute = () => {
    const next = !isMuted;
    setIsMuted(next);
    audioEngineRef.current?.setMuted(next);
  };

  const handleSeek = (timeSec: number) => {
    const clamped = Math.max(0, Math.min(totalDuration, timeSec));
    setCurrentTime(clamped);
    const match = getSceneAtTime(project.scenes, clamped);
    if (match) {
      setSelectedSceneId(match.scene.id);
    }
  };

  const handleSelectScene = (sceneId: string) => {
    setSelectedSceneId(sceneId);
    const start = getSceneStartTime(project.scenes, sceneId);
    setCurrentTime(start + 0.6);
  };

  const handleUploadAudio = async (file: File) => {
    try {
      if (!audioEngineRef.current) {
        audioEngineRef.current = new VibeAudioEngine();
      }
      const info = await audioEngineRef.current.loadCustomAudioFile(file);
      setCustomAudioName(info.name);
      setProject((prev) => ({
        ...prev,
        bpm: info.estimatedBpm || prev.bpm,
        customBeatTimesSec: info.beatTimesSec,
        updatedAt: Date.now(),
      }));
      showToast(
        'success',
        `已识别 ${info.beatTimesSec.length} 个音频鼓点（约 ${info.estimatedBpm} BPM），可点击「小节磁吸对齐」锁定切镜`
      );
    } catch {
      setErrorMessage('音频文件解码失败，请上传常见 MP3 / WAV / M4A 格式。');
    }
  };

  const handleClearAudio = () => {
    audioEngineRef.current?.clearCustomAudio();
    setCustomAudioName(null);
    setProject((prev) => ({ ...prev, customBeatTimesSec: undefined, updatedAt: Date.now() }));
  };

  const handleOpenFixedStyles = useCallback(() => {
    setIsPlaying(false);
    setIsCanvasExpanded(false);
    const fixed = buildFixedStyleOptions(project, topicInput);
    setHasCreativePreviewLoaded(true);
    setMocks(fixed);
    const matched = fixed.find((m) => m.themeId === project.themeId);
    if (matched) setSelectedMockId(matched.id);
    setStage('mock_styles');
    showToast('info', '已加载 5 套固定风格母版（秒切零等待）');
  }, [project, topicInput, showToast]);

  const handleStageSwitch = useCallback(
    (nextStage: StudioStage) => {
      const allowed = canNavigateToStage(nextStage, {
        manualSeatMode: SEAT_DRIVEN_MODE,
        hasCreativePreview: hasCreativePreviewLoaded,
        hasCompleteProject: hasCompleteProjectLoaded,
        currentStage: stage,
      });
      if (!allowed) {
        // The guidance must match the mode the user is actually in: in seat mode
        // artifacts arrive by importing Hermes JSON; otherwise the app generates
        // them locally and the user just needs to run the previous step.
        const unlockHint =
          nextStage === 'mock_styles'
            ? SEAT_DRIVEN_MODE
              ? '第 2 步还需要方案预览：请先在第 1 步导出创作需求单，交给 Hermes 生成后从右上角导入 JSON。'
              : '第 2 步还需要方案预览：请先点击左侧「AI 定制 3 套方案」，或「秒开对比 5 套固定风格」。'
            : SEAT_DRIVEN_MODE
              ? '第 3 步还需要完整工程：请先在第 2 步确认方向并导出制作单，交给 Hermes 生成后导入 JSON。'
              : '第 3 步还需要完整工程：请先在第 2 步选定一个方案并确认生成成片。';
        showToast('info', unlockHint);
        return;
      }
      if (nextStage === 'mock_styles' && !SEAT_DRIVEN_MODE) {
        handleOpenFixedStyles();
        return;
      }
      setStage(nextStage);
      setIsPlaying(false);
    },
    [handleOpenFixedStyles, hasCreativePreviewLoaded, hasCompleteProjectLoaded, showToast, stage]
  );

  const handleSelectMockCard = useCallback(
    (mock: MockStyleOption) => {
      setSelectedMockId(mock.id);
      if (mock.recommendedAudioStyleId) setSelectedAudioStyleId(mock.recommendedAudioStyleId);
      if (STYLE_THEMES[mock.themeId] && project.themeId !== mock.themeId) {
        setProject((prev) => ({ ...prev, themeId: mock.themeId, updatedAt: Date.now() }));
      }
      showToast('info', `已选中「${mock.name}」`);
    },
    [project.themeId, showToast]
  );

  const handleApplyStyleToStudio = useCallback(
    (mock: MockStyleOption) => {
      const nextThemeId = STYLE_THEMES[mock.themeId] ? mock.themeId : project.themeId;
      commitProjectChange({
        ...project,
        themeId: nextThemeId,
        audioStyleId: selectedAudioStyleId,
        updatedAt: Date.now(),
      });
      setStage('studio');
      showToast('success', `已应用「${mock.name}」返回工作台`);
    },
    [commitProjectChange, project, selectedAudioStyleId, showToast]
  );

  // --- AI API Flows ---
  const handleSendChat = async (text: string) => {
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: text,
      timestamp: Date.now(),
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);

    if (stage === 'studio') {
      setStage('discuss');
    }

    await runTrackedTask(
      'chat',
      'AI 导演正在推敲选题与史实',
      ['解析创作者选题切入点', '提炼反常识钩子与时间线索', '整理协作回复'],
      async () => {
        const res = await fetch('/api/ai/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: text,
            history: nextHistory.map((m) => ({ role: m.role, content: m.content })),
            currentTopic: topicInput,
            targetDurationSec,
            pacingArc,
          }),
        });
        const data = await parseApiResponse<{
          extractedTopic?: string;
          verifiedFacts?: string[];
          reply?: string;
          readyForMocks?: boolean;
        }>(res, '对话请求失败');

        if (data.extractedTopic) {
          setTopicInput(data.extractedTopic);
        }
        if (Array.isArray(data.verifiedFacts) && data.verifiedFacts.length > 0) {
          setVerifiedFacts(data.verifiedFacts);
        }

        const aiMsg: ChatMessage = {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: data.reply || '已整理好切入角度与事实要点，可直接挑选固定风格或 AI 定制文案。',
          timestamp: Date.now(),
          suggestedAction: data.readyForMocks ? 'ready_for_mocks' : undefined,
          facts: data.verifiedFacts,
        };
        setMessages((prev) => [...prev, aiMsg]);
        return 'AI 导演已完成策划推敲';
      }
    );
  };

  const handleGenerateMocks = async (refineFeedback = '') => {
    if (!topicInput.trim()) return;
    setIsPlaying(false);
    const discussionSummary = messages.slice(-6).map((m) => m.role + ': ' + m.content).join('\n');

    await runTrackedTask(
      'generate-mocks',
      refineFeedback ? '正在结合反馈重新研究和比较创作方向' : '正在研究选题并形成创作方向',
      [
        'Hermes 研究资料、事实和待核验问题',
        '形成核心问题、编辑观点和概念关系',
        '探索不同的叙事、视觉与声音表达',
      ],
      async () => {
        const brief: CreativeBrief = {
          topic: topicInput,
          audience: '由 Hermes 根据本次选题和上下文识别',
          intendedOutcome: '由 Hermes 根据本次受众与内容确定',
          targetDurationSec,
          aspectRatio: project.aspectRatio,
          constraints: [discussionSummary, refineFeedback].filter(Boolean),
          platform: 'short-form video',
        };
        const briefRes = await fetch('/api/creative/v3/brief', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ brief }),
        });
        const researched = await parseApiResponse<{
          brief: CreativeBrief;
          researchPack: ResearchPack;
          conceptArchitecture: ConceptArchitecture;
        }>(briefRes, '选题研究与内容架构生成失败');

        const directionsRes = await fetch('/api/creative/v3/directions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            brief: researched.brief,
            researchPack: researched.researchPack,
            conceptArchitecture: researched.conceptArchitecture,
          }),
        });
        const directionData = await parseApiResponse<{ directions: CreativeDirectionProposal[] }>(
          directionsRes,
          '创作方向生成失败',
        );
        if (!Array.isArray(directionData.directions) || directionData.directions.length === 0) {
          throw new Error('Hermes 没有返回可比较的创作方向。');
        }

        const previewResults = await Promise.allSettled(directionData.directions.map(async proposal => {
          const previewRes = await fetch('/api/creative/v3/direction-preview', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              brief: researched.brief,
              researchPack: researched.researchPack,
              conceptArchitecture: researched.conceptArchitecture,
              proposal,
            }),
          });
          const previewData = await parseApiResponse<{ previewProject: CreativeProjectSpecV3 }>(
            previewRes,
            '创作方向样片生成失败',
          );
          return previewData.previewProject;
        }));

        const activeTheme = STYLE_THEMES[project.themeId] ?? STYLE_THEMES['obsidian-gold'];
        const generatedOptions: MockStyleOption[] = directionData.directions.map((proposal, index) => {
          const previewResult = previewResults[index];
          const previewProject = previewResult?.status === 'fulfilled' ? previewResult.value : undefined;
          const previewError = previewResult?.status === 'rejected'
            ? (previewResult.reason instanceof Error ? previewResult.reason.message : '样片生成失败')
            : undefined;
          const direction = proposal.direction;
          const visualSpec = proposal.visualSpec;
          const visualGrammar = {
            id: visualSpec.masterSystem.grammarId,
            version: visualSpec.masterSystem.grammarVersion,
            parameters: visualSpec.masterSystem.parameters,
            requiredCapabilities: visualSpec.requiredCapabilities,
            preferredRendererIds: visualSpec.preferredRendererIds,
            previewFidelity: visualSpec.previewFidelity,
          };
          const sampleShot = previewProject?.storyboard.shots[0];
          const textLines = (sampleShot?.narrationOrText ?? '').split('\n').map(line => line.trim()).filter(Boolean);
          const sampleScene: VibeScene = {
            id: sampleShot?.id ?? ('direction-' + direction.id),
            role: 'core',
            durationSec: sampleShot?.durationSec ?? 6,
            headline: textLines[0] ?? direction.name,
            subline: textLines.slice(1).join('\n') || sampleShot?.visualDescription || direction.rationale,
            visualType: 'procedural',
            visualIntent: {
              ...visualGrammar,
              scenePurpose: sampleShot?.purpose ?? direction.rationale,
            },
            beatIntensity: 0.5,
            visualProps: {},
          };
          const missingCapabilities = previewProject?.productionPlan.unresolvedCapabilities
            .map(item => item.capability).filter(Boolean) ?? [];
          return {
            id: direction.id || ('direction-' + (index + 1)),
            name: direction.name || ('创作方向 ' + (index + 1)),
            // themeId is only a V2 workbench compatibility palette, never the direction's visual language.
            themeId: project.themeId,
            recommendedAudioStyleId: selectedAudioStyleId,
            visualDirection: visualSpec.masterSystem.intent,
            hookConcept: direction.rationale,
            recommendedBpm: Number(proposal.audioSpec.tempo.bpm) || project.bpm,
            sampleScene,
            palettePreview: [activeTheme.bg, activeTheme.accent, activeTheme.secondaryAccent],
            visualGrammar,
            editorialThesis: direction.editorialThesis,
            audienceOutcome: direction.audienceOutcome,
            narrativeApproach: direction.narrativeApproach,
            musicRationale: proposal.audioSpec.narrativePurpose,
            creativeBrief: researched.brief,
            researchPack: researched.researchPack,
            conceptArchitecture: researched.conceptArchitecture,
            creativeProposal: proposal,
            creativePreviewProject: previewProject,
            creativePreviewError: previewError
              ?? (missingCapabilities.length ? '当前渲染环境尚不具备：' + missingCapabilities.join('、') : undefined),
          };
        });

        setMocks(generatedOptions);
        setHasCreativePreviewLoaded(true);
        setSelectedMockId(generatedOptions[0].id);
        setStage('mock_styles');
        setVerifiedFacts(researched.researchPack.facts.map(fact => fact.statement));

        const previewedCount = generatedOptions.filter(option => option.creativePreviewProject?.productionPlan.renderPlan).length;
        setMessages(prev => [
          ...prev,
          {
            id: 'a-directions-' + Date.now(),
            role: 'assistant',
            content: '已完成「' + topicInput + '」的资料研究和概念整理，形成 ' + generatedOptions.length
              + ' 个可比较的创作方向。'
              + (previewedCount ? '其中 ' + previewedCount + ' 个方向已生成可执行的代表性视觉样片。'
                : '当前视觉执行能力暂不能呈现这些方向的真实样片，缺失能力已标注，不会用旧模板代替。')
              + '请选择更符合内容内核的方向，再进入完整剧本与分镜编排。',
            timestamp: Date.now(),
            suggestedAction: 'mocks_generated',
            facts: researched.researchPack.facts.map(fact => fact.statement),
          },
        ]);
        return '已完成研究并形成 ' + generatedOptions.length + ' 个创作方向';
      },
    );
  };

  const handleConfirmMockAndBuild = async (mock: MockStyleOption) => {
    setIsPlaying(false);

    if (mock.creativeProposal && mock.creativeBrief && mock.researchPack && mock.conceptArchitecture) {
      await runTrackedTask(
        'generate-project',
        '正在按「' + mock.name + '」完成剧本与分镜编排',
        [
          'Hermes 根据已确认方向组织内容与叙事',
          '生成由内容结构决定的完整分镜和音画提示',
          '核对项目结构与实际渲染能力',
        ],
        async () => {
          const res = await fetch('/api/creative/v3/storyboard', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              brief: mock.creativeBrief,
              researchPack: mock.researchPack,
              conceptArchitecture: mock.conceptArchitecture,
              proposal: mock.creativeProposal,
            }),
          });
          const data = await parseApiResponse<{
            project?: CreativeProjectSpecV3;
            persistence?: { persisted?: boolean };
          }>(res, '完整剧本与分镜生成失败');
          if (!data.project || data.project.schemaVersion !== 3 || !data.project.storyboard.shots.length) {
            throw new Error('Hermes 返回的 V3 项目不完整，未进入工程编辑。');
          }

          const nextProject = creativeProjectV3ToVibeProject(data.project, {
            themeId: project.themeId,
            audioStyleId: selectedAudioStyleId,
            etherealVocal: project.etherealVocal,
            customBeatTimesSec: project.customBeatTimesSec,
          });
          if (!nextProject.scenes.length) throw new Error('项目转换后没有可编辑镜头。');

          audioEngineRef.current?.stop();
          setAuditioningStyleId(null);
          commitProjectChange(nextProject);
          setVerifiedFacts(nextProject.factsSummary);
          setHasCompleteProjectLoaded(true);
          setSelectedSceneId(nextProject.scenes[0].id);
          setCurrentTime(0);
          setPublishPack(null);
          setStage('studio');

          const actualTotal = getTotalDuration(nextProject.scenes);
          const gaps = data.project.productionPlan.unresolvedCapabilities;
          const message = '已完成「' + mock.name + '」的创作工程，包含 ' + nextProject.scenes.length
            + ' 个镜头（' + actualTotal.toFixed(1) + 's）。'
            + (gaps.length ? '当前执行能力尚有待处理项：' + gaps.map(gap => gap.capability).join('、')
              + '。相关镜头不会被伪装成已渲染。' : '项目已绑定可执行渲染器。')
            + '你可以在原有时间轴和镜头面板继续编辑。';
          setMessages(prev => [
            ...prev,
            {
              id: 'a-build-v3-' + Date.now(),
              role: 'assistant',
              content: message,
              timestamp: Date.now(),
              suggestedAction: 'project_generated',
            },
          ]);
          return '已生成 V3 创作工程（' + nextProject.scenes.length + ' 镜，' + actualTotal.toFixed(1) + 's）';
        },
      );
      return;
    }


    const discussionSummary = messages
      .slice(-6)
      .map((m) => `${m.role}: ${m.content}`)
      .join('\n');
    const plannedScenes = recommendSceneCountForDuration(targetDurationSec, pacingArc);
    const tolSec = getDurationToleranceSec(targetDurationSec);

    await runTrackedTask(
      'generate-project',
      `正在按 Beat Map 生成约 ${targetDurationSec}s 成片（${plannedScenes} 镜）`,
      [
        `Step 1 · 拆解 ${plannedScenes} 镜无旁白叙事骨架`,
        'Step 2 · 生成多乐器+空灵人声 Beat Map 节拍表',
        'Step 3 · 3D 线框与矢量动画磁吸对齐音乐小节',
      ],
      async () => {
        const res = await fetch('/api/ai/generate-project', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            topic: topicInput || project.topic,
            selectedMock: mock,
            factsSummary: verifiedFacts,
            aspectRatio: project.aspectRatio,
            discussionSummary,
            targetDurationSec,
            pacingArc,
          }),
        });
        const data = await parseApiResponse<{
          title?: string;
          bpm?: number;
          factsSummary?: string[];
          scenes?: VibeScene[];
        }>(res, '深加工成片失败');

        const rawScenes = (data.scenes || []) as VibeScene[];
        if (!rawScenes.length) {
          throw new Error('未能生成完整分镜列表，请重试。');
        }

        const effectiveBpm = Number(data.bpm) || mock.recommendedBpm || 110;
        const nextScenes = quantizeScenesToBeatMap(rawScenes, effectiveBpm, {
          targetDurationSec,
          toleranceSec: tolSec,
          customBeatTimesSec: project.customBeatTimesSec,
        });

        const nextProject: VibeProject = {
          id: `proj-${Date.now()}`,
          title: data.title || topicInput,
          topic: topicInput,
          aspectRatio: project.aspectRatio,
          themeId: STYLE_THEMES[mock.themeId] ? mock.themeId : 'obsidian-gold',
          audioStyleId: selectedAudioStyleId,
          bpm: effectiveBpm,
          targetDurationSec,
          pacingArc,
          etherealVocal: project.etherealVocal !== false,
          customBeatTimesSec: project.customBeatTimesSec,
          factsSummary: Array.isArray(data.factsSummary) ? data.factsSummary : verifiedFacts,
          // Persist the chosen editorial kernel output instead of reducing it to a theme color.
          creativeSpec: {
            kind: 'creative-spec',
            schemaVersion: 2,
            brief: { topic: topicInput || project.topic, targetDurationSec },
            direction: {
              editorialThesis: mock.editorialThesis || mock.hookConcept,
              audienceOutcome: mock.audienceOutcome || '理解并记住本片核心观点',
              narrativeApproach: mock.narrativeApproach,
              conceptualArchitecture: discussionSummary,
              skillIds: mock.skillIds,
            },
            visual: {
              grammarSelections: mock.visualGrammar ? [mock.visualGrammar] : [],
              preferredRendererIds: mock.visualGrammar?.preferredRendererIds,
            },
            production: { allowPostExportReframe: true },
          },
          scenes: nextScenes,
          updatedAt: Date.now(),
        };

        audioEngineRef.current?.stop();
        setAuditioningStyleId(null);
        commitProjectChange(nextProject);
        setHasCompleteProjectLoaded(true);
        setSelectedSceneId(nextProject.scenes[0].id);
        setCurrentTime(0.6);
        setPublishPack(null);
        setStage('studio');

        const actualTotal = getTotalDuration(nextProject.scenes);
        setMessages((prev) => [
          ...prev,
          {
            id: `a-build-${Date.now()}`,
            role: 'assistant',
            content: `已基于「${mock.name}」完成三步音画对齐，生成 ${nextProject.scenes.length} 镜成片（实测 ${actualTotal.toFixed(1)}s，符合 ${targetDurationSec}s ±${tolSec}s 规格）。点击时间轴任意镜头即可局部改稿或导出 MP4。`,
            timestamp: Date.now(),
            suggestedAction: 'project_generated',
          },
        ]);
        return `已生成 ${nextProject.scenes.length} 镜音画对齐工程（${actualTotal.toFixed(1)}s）`;
      }
    );
  };

  const handlePatchScene = async (feedback: string) => {
    if (!selectedScene) return;
    setIsPlaying(false);

    await runTrackedTask(
      'patch-scene',
      `正在修改第 ${selectedSceneIndex + 1} 镜`,
      ['分析局部修改意见', '重构该镜文案与绘图脚本', '同步更新实时画布预览'],
      async () => {
        const res = await fetch('/api/ai/patch-scene', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            topic: project.topic,
            themeId: project.themeId,
            scene: selectedScene,
            feedback,
          }),
        });
        const data = await parseApiResponse<{ assistantNote?: string; updatedScene?: VibeScene }>(
          res,
          '局部修改分镜失败'
        );

        const updated = data.updatedScene as VibeScene;
        if (!updated || !updated.headline) {
          throw new Error('返回的分镜格式不完整');
        }

        const preservedIdScene: VibeScene = { ...updated, id: selectedScene.id };
        const nextProj = updateSceneInProject(project, selectedScene.id, () => preservedIdScene);
        commitProjectChange(nextProj);
        setCurrentTime(getSceneStartTime(nextProj.scenes, selectedScene.id) + 0.6);

        setMessages((prev) => [
          ...prev,
          {
            id: `u-patch-${Date.now()}`,
            role: 'user',
            content: `@第${selectedSceneIndex + 1}镜：${feedback}`,
            timestamp: Date.now(),
          },
          {
            id: `a-patch-${Date.now()}`,
            role: 'assistant',
            content: data.assistantNote || `已精准更新第 ${selectedSceneIndex + 1} 镜，其余镜头保持不变。`,
            timestamp: Date.now(),
            suggestedAction: 'scene_patched',
          },
        ]);
        return `第 ${selectedSceneIndex + 1} 镜已按意见重绘完成`;
      }
    );
  };

  const handleGeneratePublishPack = async () => {
    await runTrackedTask(
      'publish-pack',
      '正在生成全平台发布物料包',
      ['提炼全片标题与封面大字', '匹配平台标签与置顶互动文案', '汇总到发布物料面板'],
      async () => {
        const res = await fetch('/api/ai/publish-pack', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ project }),
        });
        const data = await parseApiResponse<PublishPackage>(res, '生成发布物料失败');
        setPublishPack(data);
        return '全平台发布物料包已生成';
      }
    );
  };

  const handleImportJsonFile = async (file: File) => {
    try {
      const result = parseSeatImport(await file.text(), project);
      if (result.kind === 'creative-preview') {
        const preview = result.preview;
        setMocks(preview.options);
        setSelectedMockId(preview.options[0].id);
        setTopicInput(preview.topic);
        setTargetDurationSec(preview.targetDurationSec);
        setHasCreativePreviewLoaded(true);
        setHasCompleteProjectLoaded(false);
        if (preview.options[0].recommendedAudioStyleId) {
          setSelectedAudioStyleId(preview.options[0].recommendedAudioStyleId);
        }
        setStage('mock_styles');
        setIsPlaying(false);
        showToast('success', '已载入 ' + preview.options.length + ' 套创作方向，可试听音乐并比较代表画面');
        return;
      }

      const imported = result.project;
      audioEngineRef.current?.stop();
      setAuditioningStyleId(null);
      commitProjectChange(imported);
      setTopicInput(imported.topic);
      setVerifiedFacts(imported.factsSummary);
      setTargetDurationSec(imported.targetDurationSec ?? Math.round(getTotalDuration(imported.scenes)));
      setPacingArc(imported.pacingArc ?? 'auto');
      setSelectedAudioStyleId(imported.audioStyleId ?? 'monument-valley');
      setSelectedSceneId(imported.scenes[0].id);
      setCurrentTime(0);
      setPublishPack(null);
      const intentOption = buildCreativeSpecIntentOption(imported);
      setHasCompleteProjectLoaded(true);
      if (intentOption) {
        // Surface declared capability needs instead of silently dropping them.
        setMocks([intentOption, ...buildFixedStyleOptions(imported, imported.topic)]);
        setSelectedMockId(intentOption.id);
        setHasCreativePreviewLoaded(true);
        setStage('mock_styles');
      } else {
        setHasCreativePreviewLoaded(false);
        setStage('studio');
      }
      setIsPlaying(false);
      showToast('success', '已导入「' + imported.title + '」· ' + imported.scenes.length + ' 镜，可直接预览和导出');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'JSON 导入失败。';
      setErrorMessage(message);
      showToast('error', message);
    }
  };

  const handleDownloadCreativeBrief = () => {
    const brief = {
      kind: 'creative-brief',
      schemaVersion: 2,
      topic: topicInput.trim(),
      targetDurationSec,
      aspectRatio: null,
      aspectRatioPolicy: {
        mode: 'creator-selects-at-preview',
        availableOutputRatios: ['16:9', '9:16', '3:4', '1:1'],
        allowPostExportReframe: true,
        skillConstraintsAreScoped: true
      },
      requestedPreviewOptions: 3,
      visualSystemPolicy: {
        grammarAndRendererAreIndependent: true,
        grammarIdsAreOpenEnded: true,
        rendererSelectionUsesCapabilities: true,
        unavailableCapabilitiesMustBeReported: true,
        neverSilentlyDowngradeAVisualIntent: true
      },
      previewRequirements: [
        '提供 2–3 个真正不同的内容方向，而不是只更换配色。',
        '每个方向说明核心观点、观众价值、叙事方式、情绪落点和视觉方案。',
        '每个方向提供 visualGrammar：开放式 id、版本、参数、requiredCapabilities、preferredRendererIds、fallbackRendererIds。',
        '每个场景可提供 visualIntent；它描述视觉意图与能力需求，不得把 grammar id 当作 renderer id。',
        '当前工作台可执行的 Canvas 样片仍提供 sampleScene.drawCode；若目标需要未安装的后端，明确标注 previewFidelity 为 concept-only 或 approximate，不得假装已真实渲染。',
        '每个方向声明 skillIds；Skill 自己的限制（例如特定画幅、无旁白）只能对该 Skill 生效，不得成为全局限制。',
        '给出适合的音乐风格建议与 AudioStyle ID；音乐 Demo 由工作台提供约 8 秒试听。',
        '输出 creative-preview JSON，供本地工作台导入。'
      ],
      finalProjectRequirements: [
        '待创作者确认方向和音乐后，再生成完整 VibeProject JSON。',
        '内容内核优先，效果服务于内核；不得为了固定镜头数或叙事模板牺牲内容。',
        '先完成 Research Pack 与 Conceptual Architecture，再制定 Storyboard 和 Master Visual System。',
        '新视觉后端必须声明所需能力；如果运行环境没有适配器，必须指出缺口并提出可选替代方案。'
      ]
    };
    const blob = new Blob([JSON.stringify(brief, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'vibe-creative-brief.json';
    link.click();
    URL.revokeObjectURL(url);
    showToast('success', '创作需求单已下载，可交给外部 AI 席位生成方向预览');
  };

  const handleExportProductionApproval = (mock: MockStyleOption) => {
    const approval = {
      kind: 'production-approval',
      schemaVersion: 2,
      topic: topicInput || project.topic,
      targetDurationSec,
      aspectRatio: project.aspectRatio,
      aspectRatioPolicy: '这是预览时的画幅选择，不是永久锁定；成片后仍应支持其他受支持比例重新输出。',
      approvedDirection: {
        id: mock.id,
        name: mock.name,
        editorialThesis: mock.editorialThesis || mock.hookConcept,
        audienceOutcome: mock.audienceOutcome || '',
        narrativeApproach: mock.narrativeApproach || '',
        visualDirection: mock.visualDirection,
        skillIds: mock.skillIds ?? [],
        visualGrammar: mock.visualGrammar ?? null,
        sampleScene: mock.sampleScene,
        themeId: mock.themeId,
        palettePreview: mock.palettePreview
      },
      approvedAudio: {
        audioStyleId: selectedAudioStyleId,
        recommendedBpm: mock.recommendedBpm,
        rationale: mock.musicRationale || ''
      },
      instructions: [
        '按已确认的内容方向和叙事方式生成完整项目工程 JSON。',
        '不要改变已确认的核心观点；发现事实问题时先标注并修正。',
        '先建立全片 Master Visual System，再生成镜头级 Scene Graph 和 drawCode。',
        '镜头数量、节奏与转场由内容决定，不套用固定起承转合。',
        'Visual Grammar 与 Renderer 必须解耦：按 requiredCapabilities 选择已安装后端，不得把视觉风格名称当成渲染器名称。',
        'Skill 的固定画幅/无旁白/时长等约束只对已选择的该 Skill 生效；不能扩散为全局产品约束。',
        '若当前工作台没有目标 Renderer Adapter，明确标注未实现的能力，不要静默降级或声称已完成。',
        '工程 JSON 使用 VibeProject 结构并包含非空 scenes；可选携带 visualIntent 元数据。'
      ]
    };
    const blob = new Blob([JSON.stringify(approval, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'vibe-production-approval.json';
    link.click();
    URL.revokeObjectURL(url);
    showToast('success', '已导出制作确认单，请交给外部 AI 席位生成完整工程 JSON');
  };

  // --- Instant Zero-LLM Timeline & Scene Operations ---
  const handleChangeAspectRatio = (ratio: AspectRatio) => {
    setProject((prev) => ({ ...prev, aspectRatio: ratio, updatedAt: Date.now() }));
  };

  const handleChangeTheme = (themeId: StyleThemeId) => {
    commitProjectChange({ ...project, themeId, updatedAt: Date.now() });
  };

  const handleChangeAudioStyle = (audioStyleId: AudioStyleId) => {
    setSelectedAudioStyleId(audioStyleId);
    commitProjectChange({ ...project, audioStyleId, updatedAt: Date.now() });
  };

  const handleToggleEtherealVocal = () => {
    const nextVal = project.etherealVocal === false;
    commitProjectChange({ ...project, etherealVocal: nextVal, updatedAt: Date.now() });
    showToast('info', nextVal ? '已开启空灵无字人声合唱（Ooh/Ah/Mm）' : '已切换为纯器乐编制');
  };

  const handleChangeTargetDuration = (sec: number) => {
    setTargetDurationSec(sec);
    setProject((prev) => ({ ...prev, targetDurationSec: sec, updatedAt: Date.now() }));
  };

  const handleSnapScenesToBeat = () => {
    const tolSec = getDurationToleranceSec(targetDurationSec);
    const quantized = quantizeScenesToBeatMap(project.scenes, project.bpm, {
      targetDurationSec,
      toleranceSec: tolSec,
      customBeatTimesSec: project.customBeatTimesSec,
    });
    commitProjectChange({
      ...project,
      targetDurationSec,
      scenes: quantized,
      updatedAt: Date.now(),
    });
    const newTotal = getTotalDuration(quantized);
    showToast('success', `已完成小节磁吸对齐（总长 ${newTotal.toFixed(1)}s，符合 ${targetDurationSec}s ±${tolSec}s）`);
  };

  const handleChangeBpm = (bpm: number) => {
    setProject((prev) => ({ ...prev, bpm, updatedAt: Date.now() }));
  };

  const lastDirectUndoRef = useRef<number>(0);

  const handleUpdateSceneDirect = (sceneId: string, updater: (prev: VibeScene) => VibeScene) => {
    const now = Date.now();
    if (now - lastDirectUndoRef.current > 800) {
      setUndoStack((prev) => [...prev.slice(-19), cloneProject(project)]);
      setRedoStack([]);
      lastDirectUndoRef.current = now;
    }
    setProject((prev) => updateSceneInProject(prev, sceneId, updater));
  };

  const handleAddScene = () => {
    const newId = `scene-${Date.now()}`;
    const newScene: VibeScene = {
      id: newId,
      role: 'core',
      durationSec: 5,
      eraLabel: `CHAPTER 0${project.scenes.length + 1} · MODEL`,
      headline: '秩序与突变的几何临界点',
      subline: '在右侧属性栏修改标题与 drawCode，实时驱动 3D 线框演化',
      highlightKeyword: '临界点',
      footnote: 'CUSTOM PROCEDURAL BLUEPRINT',
      hudMetricLabel: 'K-INDEX',
      hudMetricStart: 0.72,
      hudMetricEnd: 0.86,
      hudMetricDecimals: 2,
      camera: { startZoom: 0.96, endZoom: 1.08, panX: 0, panY: 0 },
      visualType: 'procedural',
      drawCode: `
const p = v.ease(v.clamp(v.p * 1.15));
const r = v.u * 0.24;
v.drawCircleArc(v.cx, v.cy, r * 1.25, -Math.PI/2, Math.PI * 1.5, p, v.theme.textMuted, 1.1, 0.35);
v.drawTicks(v.cx, v.cy, r * 1.25, 36, 5, v.t * 0.15, v.accent, 0.45);
const verts = [[0,-1.2,0],[1,0,0],[0,0,1],[-1,0,0],[0,0,-1],[0,1.2,0]];
const edges = [[0,1],[0,2],[0,3],[0,4],[5,1],[5,2],[5,3],[5,4],[1,2],[2,3],[3,4],[4,1]];
v.drawWireMesh(verts, edges, 0.45, v.t * 0.6, r * 0.92, p, v.accent, 1.8, 0.95);
      `.trim(),
      beatIntensity: 0.8,
      visualProps: {},
    };
    const next = {
      ...project,
      scenes: [...project.scenes, newScene],
      updatedAt: Date.now(),
    };
    commitProjectChange(next);
    setSelectedSceneId(newId);
    setCurrentTime(getSceneStartTime(next.scenes, newId) + 0.5);
  };

  const handleDuplicateScene = (sceneId: string) => {
    const idx = project.scenes.findIndex((s) => s.id === sceneId);
    if (idx < 0) return;
    const copy: VibeScene = {
      ...JSON.parse(JSON.stringify(project.scenes[idx])),
      id: `scene-${Date.now()}`,
      headline: `${project.scenes[idx].headline} (副本)`,
    };
    const nextScenes = [...project.scenes];
    nextScenes.splice(idx + 1, 0, copy);
    commitProjectChange({ ...project, scenes: nextScenes, updatedAt: Date.now() });
    setSelectedSceneId(copy.id);
  };

  const handleDeleteScene = (sceneId: string) => {
    if (project.scenes.length <= 1) return;
    const nextScenes = project.scenes.filter((s) => s.id !== sceneId);
    commitProjectChange({ ...project, scenes: nextScenes, updatedAt: Date.now() });
    setSelectedSceneId(nextScenes[0].id);
    setCurrentTime(0);
  };

  const handleMoveScene = (sceneId: string, direction: -1 | 1) => {
    const idx = project.scenes.findIndex((s) => s.id === sceneId);
    const target = idx + direction;
    if (idx < 0 || target < 0 || target >= project.scenes.length) return;
    const nextScenes = [...project.scenes];
    const [item] = nextScenes.splice(idx, 1);
    nextScenes.splice(target, 0, item);
    commitProjectChange({ ...project, scenes: nextScenes, updatedAt: Date.now() });
  };

  return (
    <div
      data-stage={stage}
      data-playing={isPlaying ? 'true' : 'false'}
      className="min-h-screen lg:h-screen flex flex-col bg-[#0B0D12] text-slate-100 lg:overflow-hidden"
    >
      <TopBar
        stage={stage}
        onChangeStage={handleStageSwitch}
        onOpenExport={() => {
          setIsPlaying(false);
          setExportOpen(true);
        }}
        onImportJson={handleImportJsonFile}
        seatDrivenMode={SEAT_DRIVEN_MODE}
        hasMocks={hasCreativePreviewLoaded}
        hasCompleteProject={hasCompleteProjectLoaded}
        appVersion={__APP_VERSION__}
        gitCommit={__GIT_COMMIT__}
      />

      <ActivityFeedbackBanner
        activeTask={activeTask}
        toast={toast}
        onDismissToast={() => setToast(null)}
      />

      {/* Mobile Stage Switcher */}
      {!SEAT_DRIVEN_MODE && <div className="md:hidden flex items-center justify-around border-b border-white/10 bg-[#0F1219] px-3 py-1.5 text-xs">
        <button
          type="button"
          onClick={() => handleStageSwitch('discuss')}
          className={`px-2.5 py-1 rounded ${stage === 'discuss' ? 'bg-amber-500 text-slate-950 font-semibold' : 'text-slate-400'}`}
        >
          1. 需求讨论
        </button>
        <button
          type="button"
          onClick={() => handleStageSwitch('mock_styles')}
          className={`px-2.5 py-1 rounded ${stage === 'mock_styles' ? 'bg-amber-500 text-slate-950 font-semibold' : 'text-slate-400'}`}
        >
          2. 固定风格与配乐
        </button>
        <button
          type="button"
          onClick={() => handleStageSwitch('studio')}
          className={`px-2.5 py-1 rounded ${stage === 'studio' ? 'bg-amber-500 text-slate-950 font-semibold' : 'text-slate-400'}`}
        >
          3. 分镜成片
        </button>
      </div>}

      <main className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-y-auto lg:overflow-hidden">
        {!SEAT_DRIVEN_MODE && (!isCanvasExpanded || stage !== 'studio') && (
          <AiDirectorPanel
            stage={stage}
            messages={messages}
            topicInput={topicInput}
            targetDurationSec={targetDurationSec}
            onChangeTopicInput={setTopicInput}
            onChangeTargetDuration={handleChangeTargetDuration}
            selectedScene={selectedScene}
            selectedSceneIndex={selectedSceneIndex}
            isBusy={isBusy}
            activeTaskLabel={activeTask?.label}
            errorMessage={errorMessage}
            onDismissError={() => setErrorMessage(null)}
            onSendChat={handleSendChat}
            onOpenFixedStyles={handleOpenFixedStyles}
            onGenerateMocks={() => handleGenerateMocks('')}
            onPatchScene={handlePatchScene}
          />
        )}

        {SEAT_DRIVEN_MODE && stage === 'discuss' ? (
          <SeatBriefPanel
            topic={topicInput}
            targetDurationSec={targetDurationSec}
            onChangeTopic={setTopicInput}
            onChangeDuration={handleChangeTargetDuration}
            onDownloadBrief={handleDownloadCreativeBrief}
          />
        ) : stage === 'mock_styles' ? (
          <MockStyleGallery
            topic={topicInput || project.topic}
            mocks={mocks}
            selectedMockId={selectedMockId}
            selectedAudioStyleId={selectedAudioStyleId}
            auditioningStyleId={auditioningStyleId}
            etherealVocal={project.etherealVocal !== false}
            targetDurationSec={targetDurationSec}
            pacingArc={pacingArc}
            aspectRatio={project.aspectRatio}
            activeTaskLabel={activeTask?.label}
            onChangeAspectRatio={handleChangeAspectRatio}
            onSelectMock={handleSelectMockCard}
            onSelectAudioStyle={(styleId) => {
              setSelectedAudioStyleId(styleId);
              setProject((prev) => ({ ...prev, audioStyleId: styleId, updatedAt: Date.now() }));
            }}
            onToggleAudition={handleToggleAudition}
            onToggleEtherealVocal={handleToggleEtherealVocal}
            onApplyStyleToStudio={handleApplyStyleToStudio}
            onConfirmAndBuild={SEAT_DRIVEN_MODE ? async (mock) => handleExportProductionApproval(mock) : handleConfirmMockAndBuild}
            onRefineMocks={(fb) => handleGenerateMocks(fb)}
            isBusy={isBusy}
            seatDrivenMode={SEAT_DRIVEN_MODE}
            projectReadyForStudio={SEAT_DRIVEN_MODE && hasCompleteProjectLoaded}
            onContinueToStudio={() => {
              setStage('studio');
              showToast('success', '已进入第 3 步：工程编辑与成片');
            }}
          />
        ) : (
          <>
            <div className="flex-1 flex flex-col min-w-0 min-h-0">
              {stage === 'discuss' && (
                <div className="px-4 py-1.5 bg-amber-500/10 border-b border-amber-400/25 flex items-center justify-between gap-3 text-xs">
                  <span className="text-amber-200">
                    第 1 步：先与 AI 导演确认主题、核心观点和事实。准备好后生成 3 套真正不同的创作方向。
                  </span>
                  <button
                    type="button"
                    disabled={isBusy || !topicInput.trim()}
                    onClick={() => void handleGenerateMocks('')}
                    className="px-3 py-1 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold whitespace-nowrap shrink-0 disabled:opacity-45"
                  >
                    下一步：生成 3 套方案
                  </button>
                </div>
              )}

              <CanvasStage
                project={project}
                currentTime={currentTime}
                totalDuration={totalDuration}
                isPlaying={isPlaying}
                showSafeZones={showSafeZones}
                isExpanded={isCanvasExpanded && stage === 'studio'}
                isMuted={isMuted}
                customAudioName={customAudioName}
                onTogglePlay={() => setIsPlaying((p) => !p)}
                onSeek={handleSeek}
                onChangeAspectRatio={handleChangeAspectRatio}
                onToggleSafeZones={() => setShowSafeZones((s) => !s)}
                onToggleExpand={
                  stage === 'studio' ? () => setIsCanvasExpanded((v) => !v) : undefined
                }
                onToggleMute={handleToggleMute}
                onUploadAudio={handleUploadAudio}
                onClearAudio={handleClearAudio}
              />

              <SceneTimeline
                scenes={project.scenes}
                bpm={project.bpm}
                targetDurationSec={targetDurationSec}
                customBeatTimesSec={project.customBeatTimesSec}
                selectedSceneId={selectedScene?.id || ''}
                activeSceneId={activeMatch?.scene.id || ''}
                isBusy={isBusy}
                enableAiPatch={!SEAT_DRIVEN_MODE}
                seatDrivenMode={SEAT_DRIVEN_MODE}
                onSelectScene={handleSelectScene}
                onAddScene={handleAddScene}
                onDuplicateScene={handleDuplicateScene}
                onDeleteScene={handleDeleteScene}
                onMoveScene={handleMoveScene}
                onSnapScenesToBeat={handleSnapScenesToBeat}
                onQuickPatch={handlePatchScene}
              />
            </div>

            {(!isCanvasExpanded || stage !== 'studio') && (
              <SceneInspector
                project={project}
                selectedScene={selectedScene}
                selectedSceneIndex={selectedSceneIndex}
                auditioningStyleId={auditioningStyleId}
                canUndo={undoStack.length > 0}
                canRedo={redoStack.length > 0}
                publishPack={publishPack}
                isBusy={isBusy}
                seatDrivenMode={SEAT_DRIVEN_MODE}
                onUndo={handleUndo}
                onRedo={handleRedo}
                onChangeTheme={handleChangeTheme}
                onChangeAudioStyle={handleChangeAudioStyle}
                onToggleAudition={handleToggleAudition}
                onToggleEtherealVocal={handleToggleEtherealVocal}
                onChangeBpm={handleChangeBpm}
                onUpdateScene={handleUpdateSceneDirect}
                onGeneratePublishPack={handleGeneratePublishPack}
              />
            )}
          </>
        )}
      </main>

      <ExportModal
        open={exportOpen}
        project={project}
        selectedSceneId={selectedScene?.id}
        customAudioBuffer={audioEngineRef.current?.getCustomAudioBuffer() ?? null}
        onClose={() => setExportOpen(false)}
      />
    </div>
  );
}
