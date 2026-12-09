import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AiDirectorPanel } from './components/AiDirectorPanel';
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
  DEMO_MOCK_STYLES,
  DEMO_PROJECT,
  STYLE_THEMES,
} from './engine/presets';
import { getRecommendedAudioStyleForTheme } from './engine/audioStyles';
import type {
  AspectRatio,
  AudioStyleId,
  ChatMessage,
  MockStyleOption,
  PublishPackage,
  StudioStage,
  StyleThemeId,
  VibeProject,
  VibeScene,
} from './types/vibe';

const STORAGE_KEY_PROJECT = 'vibeframe_project_v2';

const INITIAL_MESSAGES: ChatMessage[] = [
  {
    id: 'welcome-1',
    role: 'assistant',
    content:
      '你好，我是 VibeFrame 内置导演。本工作台采用【程序化 3D/矢量蓝图 + 无旁白卡点节奏】引擎。\n\n请在上方输入你的选题需求（或点选示例），我们先对齐切入角度与事实，再输出 3 套不同风格的 Mock 预览图供你确认，随后深加工成片。',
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

export default function App() {
  const [stage, setStage] = useState<StudioStage>('studio');
  const [project, setProject] = useState<VibeProject>(() => loadSavedProject());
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
  const [isBusy, setIsBusy] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const audioEngineRef = useRef<VibeAudioEngine | null>(null);
  const currentTimeRef = useRef<number>(currentTime);
  currentTimeRef.current = currentTime;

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
      setProject(nextProject);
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
      audioEngineRef.current.auditionStyle(styleId, auditionBpm, () => {
        setAuditioningStyleId((curr) => (curr === styleId ? null : curr));
      });
    },
    [auditioningStyleId, isMuted, mocks, selectedMockId, stage, project.bpm]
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
    } catch {
      setErrorMessage('音频文件解码失败，请上传常见 MP3 / WAV / M4A 格式。');
    }
  };

  const handleClearAudio = () => {
    audioEngineRef.current?.clearCustomAudio();
    setCustomAudioName(null);
  };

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
    setErrorMessage(null);
    setIsBusy(true);

    if (stage === 'studio') {
      setStage('discuss');
    }

    try {
      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text,
          history: nextHistory.map((m) => ({ role: m.role, content: m.content })),
          currentTopic: topicInput,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '对话请求失败');

      if (data.extractedTopic) {
        setTopicInput(data.extractedTopic);
      }
      if (Array.isArray(data.verifiedFacts) && data.verifiedFacts.length > 0) {
        setVerifiedFacts(data.verifiedFacts);
      }

      const aiMsg: ChatMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        content: data.reply || '已整理好切入角度与事实要点，可以生成 3 套 Mock 风格供你挑选。',
        timestamp: Date.now(),
        suggestedAction: data.readyForMocks ? 'ready_for_mocks' : undefined,
        facts: data.verifiedFacts,
      };
      setMessages((prev) => [...prev, aiMsg]);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : '与 AI 导演沟通失败');
    } finally {
      setIsBusy(false);
    }
  };

  const handleGenerateMocks = async (refineFeedback = '') => {
    if (!topicInput.trim()) return;
    setErrorMessage(null);
    setIsBusy(true);
    setIsPlaying(false);

    const discussionSummary = messages
      .slice(-6)
      .map((m) => `${m.role}: ${m.content}`)
      .join('\n');

    try {
      const res = await fetch('/api/ai/generate-mocks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic: topicInput,
          discussionSummary,
          feedback: refineFeedback,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Mock 风格生成失败');

      const rawMocks = (data.mocks || []) as Array<Omit<MockStyleOption, 'palettePreview'>>;
      if (!rawMocks.length) {
        throw new Error('模型未返回有效的 Mock 方案，请重试。');
      }

      const enriched: MockStyleOption[] = rawMocks.slice(0, 3).map((m, idx) => {
        const theme = STYLE_THEMES[m.themeId] ?? STYLE_THEMES['obsidian-gold'];
        return {
          ...m,
          id: m.id || `mock-${idx + 1}`,
          themeId: theme.id,
          recommendedAudioStyleId:
            m.recommendedAudioStyleId ?? getRecommendedAudioStyleForTheme(theme.id),
          palettePreview: [theme.bg, theme.accent, theme.secondaryAccent],
        };
      });

      setMocks(enriched);
      setSelectedMockId(enriched[0].id);
      setStage('mock_styles');

      setMessages((prev) => [
        ...prev,
        {
          id: `a-mock-${Date.now()}`,
          role: 'assistant',
          content: refineFeedback
            ? `已根据你的意见「${refineFeedback}」重新绘制了 3 套 Mock 风格预览，请在右侧对比挑选。`
            : `已为「${topicInput}」生成 3 套风格截然不同的 Mock 预览图，请先选择并确认你喜欢的视觉风格。`,
          timestamp: Date.now(),
          suggestedAction: 'mocks_generated',
        },
      ]);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : '生成 Mock 风格图失败');
    } finally {
      setIsBusy(false);
    }
  };

  const handleConfirmMockAndBuild = async (mock: MockStyleOption) => {
    setErrorMessage(null);
    setIsBusy(true);
    setIsPlaying(false);

    const discussionSummary = messages
      .slice(-6)
      .map((m) => `${m.role}: ${m.content}`)
      .join('\n');

    try {
      const res = await fetch('/api/ai/generate-project', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic: topicInput || project.topic,
          selectedMock: mock,
          factsSummary: verifiedFacts,
          aspectRatio: project.aspectRatio,
          discussionSummary,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '深加工成片失败');

      const nextScenes = (data.scenes || []) as VibeScene[];
      if (!nextScenes.length) {
        throw new Error('未能生成完整分镜列表，请重试。');
      }

      const nextProject: VibeProject = {
        id: `proj-${Date.now()}`,
        title: data.title || topicInput,
        topic: topicInput,
        aspectRatio: project.aspectRatio,
        themeId: STYLE_THEMES[mock.themeId] ? mock.themeId : 'obsidian-gold',
        audioStyleId: selectedAudioStyleId,
        bpm: Number(data.bpm) || mock.recommendedBpm || 110,
        factsSummary: Array.isArray(data.factsSummary) ? data.factsSummary : verifiedFacts,
        scenes: nextScenes,
        updatedAt: Date.now(),
      };

      audioEngineRef.current?.stop();
      setAuditioningStyleId(null);
      commitProjectChange(nextProject);
      setSelectedSceneId(nextProject.scenes[0].id);
      setCurrentTime(0.6);
      setPublishPack(null);
      setStage('studio');

      setMessages((prev) => [
        ...prev,
        {
          id: `a-build-${Date.now()}`,
          role: 'assistant',
          content: `已基于「${mock.name}」完成深加工，生成 ${nextProject.scenes.length} 镜无旁白卡点成片。点击时间轴任意镜头即可局部改稿或直接导出 MP4。`,
          timestamp: Date.now(),
          suggestedAction: 'project_generated',
        },
      ]);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : '深加工生成视频失败');
    } finally {
      setIsBusy(false);
    }
  };

  const handlePatchScene = async (feedback: string) => {
    if (!selectedScene) return;
    setErrorMessage(null);
    setIsBusy(true);
    setIsPlaying(false);

    try {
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
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '局部修改分镜失败');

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
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : '局部改稿失败');
    } finally {
      setIsBusy(false);
    }
  };

  const handleGeneratePublishPack = async () => {
    setErrorMessage(null);
    setIsBusy(true);
    try {
      const res = await fetch('/api/ai/publish-pack', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ project }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '生成发布物料失败');
      setPublishPack(data as PublishPackage);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : '生成发布物料失败');
    } finally {
      setIsBusy(false);
    }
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
        onChangeStage={setStage}
        onOpenExport={() => {
          setIsPlaying(false);
          setExportOpen(true);
        }}
        hasMocks={mocks.length > 0}
      />

      {/* Mobile Stage Switcher */}
      <div className="md:hidden flex items-center justify-around border-b border-white/10 bg-[#0F1219] px-3 py-1.5 text-xs">
        <button
          type="button"
          onClick={() => setStage('discuss')}
          className={`px-2.5 py-1 rounded ${stage === 'discuss' ? 'bg-amber-500 text-slate-950 font-semibold' : 'text-slate-400'}`}
        >
          1. 需求讨论
        </button>
        <button
          type="button"
          onClick={() => setStage('mock_styles')}
          className={`px-2.5 py-1 rounded ${stage === 'mock_styles' ? 'bg-amber-500 text-slate-950 font-semibold' : 'text-slate-400'}`}
        >
          2. 风格Mock
        </button>
        <button
          type="button"
          onClick={() => setStage('studio')}
          className={`px-2.5 py-1 rounded ${stage === 'studio' ? 'bg-amber-500 text-slate-950 font-semibold' : 'text-slate-400'}`}
        >
          3. 分镜成片
        </button>
      </div>

      <main className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-y-auto lg:overflow-hidden">
        <AiDirectorPanel
          stage={stage}
          messages={messages}
          topicInput={topicInput}
          onChangeTopicInput={setTopicInput}
          selectedScene={selectedScene}
          selectedSceneIndex={selectedSceneIndex}
          isBusy={isBusy}
          errorMessage={errorMessage}
          onDismissError={() => setErrorMessage(null)}
          onSendChat={handleSendChat}
          onGenerateMocks={() => handleGenerateMocks('')}
          onPatchScene={handlePatchScene}
        />

        {stage === 'mock_styles' ? (
          <MockStyleGallery
            topic={topicInput || project.topic}
            mocks={mocks}
            selectedMockId={selectedMockId}
            selectedAudioStyleId={selectedAudioStyleId}
            auditioningStyleId={auditioningStyleId}
            aspectRatio={project.aspectRatio}
            onChangeAspectRatio={handleChangeAspectRatio}
            onSelectMock={setSelectedMockId}
            onSelectAudioStyle={(styleId) => {
              setSelectedAudioStyleId(styleId);
              setProject((prev) => ({ ...prev, audioStyleId: styleId, updatedAt: Date.now() }));
            }}
            onToggleAudition={handleToggleAudition}
            onConfirmAndBuild={handleConfirmMockAndBuild}
            onRefineMocks={(fb) => handleGenerateMocks(fb)}
            isBusy={isBusy}
          />
        ) : (
          <>
            <div className="flex-1 flex flex-col min-w-0 min-h-0">
              {stage === 'discuss' && (
                <div className="px-4 py-2 bg-amber-500/10 border-b border-amber-400/25 flex items-center justify-between gap-3 text-xs">
                  <span className="text-amber-200">
                    正在策划讨论中：对齐切入钩子与事实后，点击生成 3 套 Mock 风格图供你对比确认。
                  </span>
                  <button
                    type="button"
                    disabled={isBusy || !topicInput.trim()}
                    onClick={() => void handleGenerateMocks('')}
                    className="px-3 py-1 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold whitespace-nowrap shrink-0"
                  >
                    进入 3 套风格 Mock 确认
                  </button>
                </div>
              )}

              <CanvasStage
                project={project}
                currentTime={currentTime}
                totalDuration={totalDuration}
                isPlaying={isPlaying}
                showSafeZones={showSafeZones}
                isMuted={isMuted}
                customAudioName={customAudioName}
                onTogglePlay={() => setIsPlaying((p) => !p)}
                onSeek={handleSeek}
                onChangeAspectRatio={handleChangeAspectRatio}
                onToggleSafeZones={() => setShowSafeZones((s) => !s)}
                onToggleMute={handleToggleMute}
                onUploadAudio={handleUploadAudio}
                onClearAudio={handleClearAudio}
              />

              <SceneTimeline
                scenes={project.scenes}
                selectedSceneId={selectedScene?.id || ''}
                activeSceneId={activeMatch?.scene.id || ''}
                isBusy={isBusy}
                onSelectScene={handleSelectScene}
                onAddScene={handleAddScene}
                onDuplicateScene={handleDuplicateScene}
                onDeleteScene={handleDeleteScene}
                onMoveScene={handleMoveScene}
                onQuickPatch={handlePatchScene}
              />
            </div>

            <SceneInspector
              project={project}
              selectedScene={selectedScene}
              selectedSceneIndex={selectedSceneIndex}
              auditioningStyleId={auditioningStyleId}
              canUndo={undoStack.length > 0}
              canRedo={redoStack.length > 0}
              publishPack={publishPack}
              isBusy={isBusy}
              onUndo={handleUndo}
              onRedo={handleRedo}
              onChangeTheme={handleChangeTheme}
              onChangeAudioStyle={handleChangeAudioStyle}
              onToggleAudition={handleToggleAudition}
              onChangeBpm={handleChangeBpm}
              onUpdateScene={handleUpdateSceneDirect}
              onGeneratePublishPack={handleGeneratePublishPack}
            />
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
