import { useMemo, useState } from 'react';
import { Undo2, Redo2, Sparkles, Copy, Check, Code2, Loader2 } from 'lucide-react';
import { STYLE_THEMES } from '../engine/presets';
import { compileSceneScript } from '../engine/sandbox';
import { AudioStyleSelector } from './AudioStyleSelector';
import type {
  AudioStyleId,
  PublishPackage,
  SceneRole,
  StyleThemeId,
  VibeProject,
  VibeScene,
  VisualModuleType,
} from '../types/vibe';

interface SceneInspectorProps {
  project: VibeProject;
  selectedScene: VibeScene | null;
  selectedSceneIndex: number;
  auditioningStyleId: AudioStyleId | null;
  canUndo: boolean;
  canRedo: boolean;
  publishPack: PublishPackage | null;
  isBusy: boolean;
  seatDrivenMode?: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onChangeTheme: (themeId: StyleThemeId) => void;
  onChangeAudioStyle: (styleId: AudioStyleId) => void;
  onToggleAudition: (styleId: AudioStyleId) => void;
  onToggleEtherealVocal: () => void;
  onChangeBpm: (bpm: number) => void;
  onUpdateScene: (sceneId: string, updater: (prev: VibeScene) => VibeScene) => void;
  onGeneratePublishPack: () => Promise<void>;
}

const VISUAL_MODULES: Array<{ value: VisualModuleType; label: string }> = [
  { value: 'procedural', label: '程序化矢量绘图 (AI Custom Draw)' },
  { value: 'kinetic-hook', label: '动态钩子大字 (Kinetic Hook)' },
  { value: 'particle-entropy', label: '粒子秩序演化 (Particle Entropy)' },
  { value: 'balance-scale', label: '博弈天平倾斜 (Balance Scale)' },
  { value: 'formula-pulse', label: '发光公式跳涨 (Formula Pulse)' },
  { value: 'split-compare', label: '双栏对照实验 (Split Compare)' },
  { value: 'timeline-flow', label: '因果递进时间轴 (Timeline Flow)' },
  { value: 'quote-outro', label: '金句定格收尾 (Quote Outro)' },
];

const ROLES: Array<{ value: SceneRole; label: string }> = [
  { value: 'hook', label: '钩子 (Hook)' },
  { value: 'analogy', label: '隐喻 (Analogy)' },
  { value: 'core', label: '核心 (Core)' },
  { value: 'outro', label: '收尾 (Outro)' },
];

export function SceneInspector({
  project,
  selectedScene,
  selectedSceneIndex,
  auditioningStyleId,
  canUndo,
  canRedo,
  publishPack,
  isBusy,
  seatDrivenMode = false,
  onUndo,
  onRedo,
  onChangeTheme,
  onChangeAudioStyle,
  onToggleAudition,
  onToggleEtherealVocal,
  onChangeBpm,
  onUpdateScene,
  onGeneratePublishPack,
}: SceneInspectorProps) {
  const [tab, setTab] = useState<'edit' | 'publish'>('edit');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const copyText = (key: string, text: string) => {
    void navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1600);
  };

  return (
    <aside
      aria-label="分镜微调与发布物料"
      className="w-full lg:w-[288px] xl:w-[305px] shrink-0 border-t lg:border-t-0 lg:border-l border-white/10 bg-[#0E1118] flex flex-col min-h-0"
    >
      {/* Top Tabs + Undo/Redo */}
      <div className="px-4 py-2.5 border-b border-white/10 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1 p-0.5 rounded-lg bg-[#151A24] border border-white/10">
          <button
            type="button"
            onClick={() => setTab('edit')}
            className={`px-3 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              tab === 'edit' ? 'bg-white/12 text-white' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            参数微调
          </button>
          {!seatDrivenMode && (
          <button
            type="button"
            onClick={() => setTab('publish')}
            className={`px-3 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              tab === 'publish' ? 'bg-white/12 text-white' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            发布物料
          </button>
          )}
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            aria-label="撤销上一步修改"
            className="p-1.5 rounded-md bg-white/[0.05] hover:bg-white/[0.12] text-slate-300 disabled:opacity-30"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onRedo}
            disabled={!canRedo}
            aria-label="重做修改"
            className="p-1.5 rounded-md bg-white/[0.05] hover:bg-white/[0.12] text-slate-300 disabled:opacity-30"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {tab === 'edit' ? (
        <div className="flex-1 overflow-y-auto p-4 space-y-5">
          {project.creativeProjectV3 ? (
            <div className="space-y-3 pb-4 border-b border-white/10">
              <div className="text-xs font-semibold text-slate-300">本次创作规格</div>
              <div className="rounded-lg bg-[#151A24] border border-white/10 p-3 space-y-1.5">
                <div className="text-[11px] font-medium text-slate-300">视觉表达</div>
                <div className="text-xs text-slate-100">
                  {project.creativeProjectV3.visualSpec.masterSystem.intent || '按本次内容形成的视觉表达'}
                </div>
                <div className="text-[10px] text-slate-500 break-all">
                  Grammar · {project.creativeProjectV3.visualSpec.masterSystem.grammarId}
                </div>
                <div className="text-[10px] text-slate-500">
                  预览保真度 · {project.creativeProjectV3.visualSpec.previewFidelity}
                </div>
                {project.creativeProjectV3.visualSpec.requiredCapabilities.length > 0 && (
                  <div className="text-[10px] text-slate-500">
                    所需能力 · {project.creativeProjectV3.visualSpec.requiredCapabilities.join('、')}
                  </div>
                )}
              </div>
              <div className="rounded-lg bg-[#151A24] border border-white/10 p-3 space-y-1.5">
                <div className="text-[11px] font-medium text-slate-300">声音设计</div>
                <div className="text-xs text-slate-100">{project.creativeProjectV3.audioSpec.brief}</div>
                <div className="text-[10px] text-slate-400">{project.creativeProjectV3.audioSpec.narrativePurpose}</div>
                <div className="text-[10px] text-slate-500">
                  {project.creativeProjectV3.audioSpec.arrangement.length > 0
                    ? `音乐段落 ${project.creativeProjectV3.audioSpec.arrangement.length} 段`
                    : project.creativeProjectV3.audioSpec.foley.length > 0 || project.creativeProjectV3.audioSpec.cues.length > 0
                      ? '无配乐 · 有声音 Cue'
                      : project.creativeProjectV3.audioSpec.voice.strategy !== 'none'
                        ? '无配乐 · 有人声策略'
                        : '静默表达'}
                  {' · '}人声策略：{project.creativeProjectV3.audioSpec.voice.strategy}
                </div>
                {project.creativeProjectV3.audioSpec.instrumentation.length > 0 && (
                  <div className="text-[10px] text-slate-500">
                    音色/配器 · {project.creativeProjectV3.audioSpec.instrumentation.map(item => `${item.role}: ${item.timbre}`).join('、')}
                  </div>
                )}
              </div>
              <p className="text-[10px] leading-4 text-slate-500">
                当前项目使用已确认方向的 VisualSpec / AudioSpec。旧版固定主题、BPM 和配乐预设不会改写这份创作规格。
              </p>
            </div>
          ) : (
            <div className="space-y-3 pb-4 border-b border-white/10">
              <div className="text-xs font-semibold text-slate-300">{seatDrivenMode ? '配乐' : '全局视觉主题与节奏'}</div>
              {!seatDrivenMode && (
                <div>
                  <label htmlFor="global-theme-select" className="block text-[11px] text-slate-400 mb-1">视觉风格预设</label>
                  <select
                    id="global-theme-select"
                    value={project.themeId}
                    onChange={(e) => onChangeTheme(e.target.value as StyleThemeId)}
                    className="w-full rounded-lg bg-[#151A24] border border-white/10 px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-amber-400"
                  >
                    {Object.values(STYLE_THEMES).map((t) => (
                      <option key={t.id} value={t.id}>{t.name}</option>
                    ))}
                  </select>
                </div>
              )}
              {!seatDrivenMode && (
                <div>
                  <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1">
                    <label htmlFor="global-bpm-range">卡点节奏速度</label>
                    <span className="font-mono-tabular text-slate-200">{project.bpm} BPM</span>
                  </div>
                  <input
                    id="global-bpm-range"
                    type="range"
                    min={70}
                    max={145}
                    step={2}
                    value={project.bpm}
                    onChange={(e) => onChangeBpm(Number(e.target.value))}
                    className="w-full accent-amber-500 h-1.5 bg-white/10 rounded-lg cursor-pointer"
                  />
                </div>
              )}
              <AudioStyleSelector
                selectedAudioStyleId={project.audioStyleId ?? 'monument-valley'}
                auditioningStyleId={auditioningStyleId}
                etherealVocal={project.etherealVocal !== false}
                onSelect={onChangeAudioStyle}
                onToggleAudition={onToggleAudition}
                onToggleEtherealVocal={onToggleEtherealVocal}
                variant="compact"
                seatDrivenMode={seatDrivenMode}
              />
            </div>
          )}

          {/* Selected Scene Controls */}
          {selectedScene ? (
            <div className="space-y-3.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-amber-300">
                  第 {selectedSceneIndex + 1} 镜属性
                </span>
                {!seatDrivenMode && <span className="text-[11px] font-mono-tabular text-slate-500">{selectedScene.id}</span>}
              </div>

              <div className={seatDrivenMode ? 'grid grid-cols-1 gap-2.5' : 'grid grid-cols-2 gap-2.5'}>
                {!seatDrivenMode && !project.creativeProjectV3 && <div>
                  <label htmlFor="scene-role" className="block text-[11px] text-slate-400 mb-1">
                    叙事角色
                  </label>
                  <select
                    id="scene-role"
                    value={selectedScene.role}
                    onChange={(e) =>
                      onUpdateScene(selectedScene.id, (s) => ({
                        ...s,
                        role: e.target.value as SceneRole,
                      }))
                    }
                    className="w-full rounded-lg bg-[#151A24] border border-white/10 px-2 py-1.5 text-xs text-slate-100"
                  >
                    {ROLES.map((r) => (
                      <option key={r.value} value={r.value}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                </div>}

                <div>
                  <label htmlFor="scene-duration" className="block text-[11px] text-slate-400 mb-1">
                    时长 (秒)
                  </label>
                  <input
                    id="scene-duration"
                    type="number"
                    min={project.creativeProjectV3 ? 0.01 : 2}
                    max={project.creativeProjectV3 ? undefined : 15}
                    step={project.creativeProjectV3 ? 0.01 : 0.5}
                    value={selectedScene.durationSec}
                    onChange={(e) =>
                      onUpdateScene(selectedScene.id, (s) => ({
                        ...s,
                        durationSec: project.creativeProjectV3
                          ? Math.max(0.01, Number(e.target.value) || s.durationSec)
                          : Math.max(2, Math.min(15, Number(e.target.value) || 4)),
                      }))
                    }
                    className="w-full rounded-lg bg-[#151A24] border border-white/10 px-2.5 py-1.5 text-xs font-mono-tabular text-slate-100"
                  />
                </div>
              </div>

              {!project.creativeProjectV3 && <div>
                <label htmlFor="scene-era" className="block text-[11px] text-slate-400 mb-1">
                  时代 / 章节印记 (Era Stamp)
                </label>
                <input
                  id="scene-era"
                  type="text"
                  value={selectedScene.eraLabel || ''}
                  onChange={(e) =>
                    onUpdateScene(selectedScene.id, (s) => ({ ...s, eraLabel: e.target.value }))
                  }
                  placeholder="例如：432 BC · ATHENS"
                  className="w-full rounded-lg bg-[#151A24] border border-white/10 px-2.5 py-1.5 text-xs font-mono-tabular text-slate-100 focus:outline-none focus:border-amber-400"
                />
              </div>}

              {project.creativeProjectV3 && (
                <div>
                  <label htmlFor="creative-shot-purpose" className="block text-[11px] text-slate-400 mb-1">镜头目的</label>
                  <input
                    id="creative-shot-purpose"
                    type="text"
                    value={selectedScene.creativeShotPurpose ?? ''}
                    onChange={(e) => onUpdateScene(selectedScene.id, (s) => ({ ...s, creativeShotPurpose: e.target.value }))}
                    placeholder="这个镜头在本次叙事中承担什么作用？"
                    className="w-full rounded-lg bg-[#151A24] border border-white/10 px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-amber-400"
                  />
                </div>
              )}

              <div>
                <label htmlFor="scene-headline" className="block text-[11px] text-slate-400 mb-1">
                  主标题字幕
                </label>
                <input
                  id="scene-headline"
                  type="text"
                  value={selectedScene.headline}
                  onChange={(e) =>
                    onUpdateScene(selectedScene.id, (s) => ({ ...s, headline: e.target.value }))
                  }
                  className="w-full rounded-lg bg-[#151A24] border border-white/10 px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-amber-400"
                />
              </div>

              {!project.creativeProjectV3 && <div>
                <label htmlFor="scene-keyword" className="block text-[11px] text-slate-400 mb-1">
                  高亮关键词（须为主标题中的词）
                </label>
                <input
                  id="scene-keyword"
                  type="text"
                  value={selectedScene.highlightKeyword || ''}
                  onChange={(e) =>
                    onUpdateScene(selectedScene.id, (s) => ({
                      ...s,
                      highlightKeyword: e.target.value,
                    }))
                  }
                  className="w-full rounded-lg bg-[#151A24] border border-white/10 px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-amber-400"
                />
              </div>}

              <div>
                <label htmlFor="scene-subline" className="block text-[11px] text-slate-400 mb-1">
                  副标题 / 补充说明
                </label>
                <textarea
                  id="scene-subline"
                  rows={2}
                  value={selectedScene.subline}
                  onChange={(e) =>
                    onUpdateScene(selectedScene.id, (s) => ({ ...s, subline: e.target.value }))
                  }
                  className="w-full rounded-lg bg-[#151A24] border border-white/10 px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-amber-400 resize-none"
                />
              </div>

              {project.creativeProjectV3 && (
                <div>
                  <label htmlFor="creative-visual-description" className="block text-[11px] text-slate-400 mb-1">画面表达意图</label>
                  <textarea
                    id="creative-visual-description"
                    rows={3}
                    value={selectedScene.creativeVisualDescription ?? ''}
                    onChange={(e) => onUpdateScene(selectedScene.id, (s) => ({ ...s, creativeVisualDescription: e.target.value }))}
                    placeholder="描述这个镜头要让观众看到什么，以及它与内容的关系。"
                    className="w-full rounded-lg bg-[#151A24] border border-white/10 px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-amber-400 resize-y"
                  />
                </div>
              )}

              <div>
                <label htmlFor="scene-footnote" className="block text-[11px] text-slate-400 mb-1">
                  底部出处脚注
                </label>
                <input
                  id="scene-footnote"
                  type="text"
                  value={selectedScene.footnote || ''}
                  onChange={(e) =>
                    onUpdateScene(selectedScene.id, (s) => ({ ...s, footnote: e.target.value }))
                  }
                  className="w-full rounded-lg bg-[#151A24] border border-white/10 px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-amber-400"
                />
              </div>

              {!project.creativeProjectV3 && <details open={false} className="space-y-2.5 pt-2 border-t border-white/10">
                <summary className="cursor-pointer text-[11px] font-semibold text-slate-300">高级视觉参数（通常无需修改）</summary>
              {/* Continuous Camera Zoom & HUD Metric */}
              <div className="space-y-2.5 pt-2 border-t border-white/10">
                <div className="text-[11px] font-semibold text-slate-300">镜头推拉 &amp; 演化指数 HUD</div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label htmlFor="cam-start-zoom" className="block text-[11px] text-slate-400 mb-1">
                      起始缩放
                    </label>
                    <input
                      id="cam-start-zoom"
                      type="number"
                      min={0.75}
                      max={1.35}
                      step={0.02}
                      value={selectedScene.camera?.startZoom ?? 0.96}
                      onChange={(e) => {
                        const val = Math.max(0.7, Math.min(1.4, Number(e.target.value) || 0.96));
                        onUpdateScene(selectedScene.id, (s) => ({
                          ...s,
                          camera: {
                            startZoom: val,
                            endZoom: s.camera?.endZoom ?? 1.08,
                            panX: s.camera?.panX ?? 0,
                            panY: s.camera?.panY ?? 0,
                          },
                        }));
                      }}
                      className="w-full rounded-lg bg-[#151A24] border border-white/10 px-2 py-1.5 text-xs font-mono-tabular text-slate-100"
                    />
                  </div>
                  <div>
                    <label htmlFor="cam-end-zoom" className="block text-[11px] text-slate-400 mb-1">
                      结束缩放
                    </label>
                    <input
                      id="cam-end-zoom"
                      type="number"
                      min={0.75}
                      max={1.35}
                      step={0.02}
                      value={selectedScene.camera?.endZoom ?? 1.08}
                      onChange={(e) => {
                        const val = Math.max(0.7, Math.min(1.4, Number(e.target.value) || 1.08));
                        onUpdateScene(selectedScene.id, (s) => ({
                          ...s,
                          camera: {
                            startZoom: s.camera?.startZoom ?? 0.96,
                            endZoom: val,
                            panX: s.camera?.panX ?? 0,
                            panY: s.camera?.panY ?? 0,
                          },
                        }));
                      }}
                      className="w-full rounded-lg bg-[#151A24] border border-white/10 px-2 py-1.5 text-xs font-mono-tabular text-slate-100"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label htmlFor="hud-label" className="block text-[11px] text-slate-400 mb-1">
                      指数名
                    </label>
                    <input
                      id="hud-label"
                      type="text"
                      value={selectedScene.hudMetricLabel || ''}
                      onChange={(e) =>
                        onUpdateScene(selectedScene.id, (s) => ({
                          ...s,
                          hudMetricLabel: e.target.value,
                        }))
                      }
                      placeholder="K-INDEX"
                      className="w-full rounded-lg bg-[#151A24] border border-white/10 px-2 py-1.5 text-xs font-mono-tabular text-slate-100"
                    />
                  </div>
                  <div>
                    <label htmlFor="hud-start" className="block text-[11px] text-slate-400 mb-1">
                      起点值
                    </label>
                    <input
                      id="hud-start"
                      type="number"
                      step={0.01}
                      value={selectedScene.hudMetricStart ?? ''}
                      onChange={(e) =>
                        onUpdateScene(selectedScene.id, (s) => ({
                          ...s,
                          hudMetricStart: e.target.value === '' ? undefined : Number(e.target.value),
                        }))
                      }
                      className="w-full rounded-lg bg-[#151A24] border border-white/10 px-2 py-1.5 text-xs font-mono-tabular text-slate-100"
                    />
                  </div>
                  <div>
                    <label htmlFor="hud-end" className="block text-[11px] text-slate-400 mb-1">
                      终点值
                    </label>
                    <input
                      id="hud-end"
                      type="number"
                      step={0.01}
                      value={selectedScene.hudMetricEnd ?? ''}
                      onChange={(e) =>
                        onUpdateScene(selectedScene.id, (s) => ({
                          ...s,
                          hudMetricEnd: e.target.value === '' ? undefined : Number(e.target.value),
                        }))
                      }
                      className="w-full rounded-lg bg-[#151A24] border border-white/10 px-2 py-1.5 text-xs font-mono-tabular text-slate-100"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label htmlFor="scene-visual-type" className="block text-[11px] text-slate-400 mb-1">
                  动效视觉模块
                </label>
                <select
                  id="scene-visual-type"
                  value={selectedScene.visualType}
                  onChange={(e) =>
                    onUpdateScene(selectedScene.id, (s) => ({
                      ...s,
                      visualType: e.target.value as VisualModuleType,
                    }))
                  }
                  className="w-full rounded-lg bg-[#151A24] border border-white/10 px-2.5 py-1.5 text-xs text-slate-100"
                >
                  {VISUAL_MODULES.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Procedural DrawCode Editor */}
              {selectedScene.visualType === 'procedural' && (
                <ProceduralScriptField
                  drawCode={selectedScene.drawCode || ''}
                  onChange={(nextCode) =>
                    onUpdateScene(selectedScene.id, (s) => ({ ...s, drawCode: nextCode }))
                  }
                />
              )}

              {/* Contextual Visual Module Parameters */}
              <ContextualModuleFields
                scene={selectedScene}
                onUpdateProps={(patch) =>
                  onUpdateScene(selectedScene.id, (s) => ({
                    ...s,
                    visualProps: { ...s.visualProps, ...patch },
                  }))
                }
              />
              </details>}
            </div>
          ) : (
            <div className="text-xs text-slate-500">请在时间轴中选择一个分镜进行编辑。</div>
          )}
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          <div className="space-y-2">
            <p className="text-xs text-slate-400 leading-relaxed">
              一键生成适配抖音、B站、小红书的爆款标题、封面大字与话题标签。
            </p>
            <button
              type="button"
              disabled={isBusy}
              onClick={() => void onGeneratePublishPack()}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold transition-colors disabled:opacity-50"
            >
              {isBusy ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{isBusy ? '正在生成发布物料...' : '生成全平台发布物料包'}</span>
            </button>
          </div>

          {publishPack && (
            <div className="space-y-4 pt-2 border-t border-white/10">
              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-slate-300">推荐爆款标题</div>
                {publishPack.titles.map((t, idx) => (
                  <div
                    key={idx}
                    className="p-2.5 rounded-lg bg-[#151A24] border border-white/8 text-xs text-slate-200 flex items-start justify-between gap-2"
                  >
                    <span>{t}</span>
                    <button
                      type="button"
                      onClick={() => copyText(`title-${idx}`, t)}
                      aria-label={`复制标题 ${idx + 1}`}
                      className="text-slate-400 hover:text-white shrink-0"
                    >
                      {copiedKey === `title-${idx}` ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                ))}
              </div>

              <div className="space-y-1">
                <div className="text-xs font-semibold text-slate-300">封面文案</div>
                <div className="p-3 rounded-lg bg-[#151A24] border border-white/8 space-y-1">
                  <div className="text-sm font-bold text-amber-300">{publishPack.coverMainText}</div>
                  <div className="text-xs text-slate-400">{publishPack.coverSubText}</div>
                </div>
              </div>

              <div className="space-y-1">
                <div className="text-xs font-semibold text-slate-300">话题标签</div>
                <div className="p-2.5 rounded-lg bg-[#151A24] border border-white/8 text-xs text-sky-300 flex items-center justify-between gap-2">
                  <span>{publishPack.hashtags.join(' ')}</span>
                  <button
                    type="button"
                    onClick={() => copyText('tags', publishPack.hashtags.join(' '))}
                    aria-label="复制话题标签"
                    className="text-slate-400 hover:text-white shrink-0"
                  >
                    {copiedKey === 'tags' ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </div>

              <div className="space-y-1">
                <div className="text-xs font-semibold text-slate-300">评论区置顶互动</div>
                <div className="p-2.5 rounded-lg bg-[#151A24] border border-white/8 text-xs text-slate-300 leading-relaxed">
                  {publishPack.pinnedComment}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </aside>
  );
}

function ContextualModuleFields({
  scene,
  onUpdateProps,
}: {
  scene: VibeScene;
  onUpdateProps: (patch: Partial<VibeScene['visualProps']>) => void;
}) {
  const p = scene.visualProps || {};
  const inputCls =
    'w-full rounded-lg bg-[#151A24] border border-white/10 px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-amber-400';

  switch (scene.visualType) {
    case 'kinetic-hook':
      return (
        <div className="space-y-2.5 pt-2 border-t border-white/10">
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">中心提问 / 填空</label>
            <input
              type="text"
              value={p.hookQuestion || ''}
              onChange={(e) => onUpdateProps({ hookQuestion: e.target.value })}
              className={inputCls}
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">反转揭晓词</label>
            <input
              type="text"
              value={p.hookReveal || ''}
              onChange={(e) => onUpdateProps({ hookReveal: e.target.value })}
              className={inputCls}
            />
          </div>
        </div>
      );
    case 'formula-pulse':
      return (
        <div className="space-y-2.5 pt-2 border-t border-white/10">
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">核心公式</label>
            <input
              type="text"
              value={p.formula || ''}
              onChange={(e) => onUpdateProps({ formula: e.target.value })}
              className={`${inputCls} font-mono-tabular`}
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">跳涨目标值</label>
              <input
                type="number"
                value={p.counterEnd ?? 1000}
                onChange={(e) => onUpdateProps({ counterEnd: Number(e.target.value) || 0 })}
                className={`${inputCls} font-mono-tabular`}
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">数值单位</label>
              <input
                type="text"
                value={p.counterUnit || ''}
                onChange={(e) => onUpdateProps({ counterUnit: e.target.value })}
                className={inputCls}
              />
            </div>
          </div>
        </div>
      );
    case 'balance-scale':
      return (
        <div className="space-y-2.5 pt-2 border-t border-white/10">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">左盘名称</label>
              <input
                type="text"
                value={p.leftWeightLabel || ''}
                onChange={(e) => onUpdateProps({ leftWeightLabel: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">右盘名称</label>
              <input
                type="text"
                value={p.rightWeightLabel || ''}
                onChange={(e) => onUpdateProps({ rightWeightLabel: e.target.value })}
                className={inputCls}
              />
            </div>
          </div>
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">倾斜方向</label>
            <select
              value={p.tiltDirection || 'right'}
              onChange={(e) =>
                onUpdateProps({ tiltDirection: e.target.value as 'left' | 'right' | 'level' })
              }
              className={inputCls}
            >
              <option value="left">向左倾斜</option>
              <option value="right">向右倾斜</option>
              <option value="level">保持平衡</option>
            </select>
          </div>
        </div>
      );
    case 'split-compare':
      return (
        <div className="space-y-2.5 pt-2 border-t border-white/10">
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">左侧对照卡片</label>
            <input
              type="text"
              value={p.compareALabel || ''}
              onChange={(e) => onUpdateProps({ compareALabel: e.target.value })}
              className={inputCls}
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">右侧高亮卡片</label>
            <input
              type="text"
              value={p.compareBLabel || ''}
              onChange={(e) => onUpdateProps({ compareBLabel: e.target.value })}
              className={inputCls}
            />
          </div>
        </div>
      );
    case 'quote-outro':
      return (
        <div className="space-y-2.5 pt-2 border-t border-white/10">
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">定格金句</label>
            <input
              type="text"
              value={p.quoteText || ''}
              onChange={(e) => onUpdateProps({ quoteText: e.target.value })}
              className={inputCls}
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">署名 / 年份</label>
            <input
              type="text"
              value={p.quoteAuthor || ''}
              onChange={(e) => onUpdateProps({ quoteAuthor: e.target.value })}
              className={inputCls}
            />
          </div>
        </div>
      );
    default:
      return null;
  }
}

function ProceduralScriptField({
  drawCode,
  onChange,
}: {
  drawCode: string;
  onChange: (nextCode: string) => void;
}) {
  const status = useMemo(() => {
    if (!drawCode.trim()) return { ok: false, message: '未填写脚本（将使用 3D 几何兜底）' };
    const compiled = compileSceneScript(drawCode);
    return compiled.fn
      ? { ok: true, message: '脚本校验通过' }
      : { ok: false, message: compiled.error || '语法错误' };
  }, [drawCode]);

  return (
    <details className="pt-2 border-t border-white/10 group">
      <summary className="cursor-pointer list-none flex items-center justify-between text-[11px] text-slate-300 hover:text-amber-300 select-none">
        <span className="inline-flex items-center gap-1.5 font-semibold">
          <Code2 className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
          程序化绘图脚本 (drawCode)
        </span>
        <span className={`font-mono-tabular text-[10px] ${status.ok ? 'text-emerald-400' : 'text-amber-400'}`}>
          {status.ok ? 'OK' : '注意'}
        </span>
      </summary>
      <div className="mt-2 space-y-1.5">
        <textarea
          aria-label="程序化绘图脚本 drawCode"
          rows={7}
          spellCheck={false}
          value={drawCode}
          onChange={(e) => onChange(e.target.value)}
          className="w-full rounded-lg bg-[#090B10] border border-white/12 p-2 text-[11px] leading-relaxed font-mono-tabular text-amber-100/90 focus:outline-none focus:border-amber-400 resize-y"
        />
        <div
          className={`text-[11px] font-mono-tabular ${status.ok ? 'text-emerald-400/90' : 'text-red-300'}`}
        >
          {status.message}
        </div>
      </div>
    </details>
  );
}

