import { useState, useRef, useEffect } from 'react';
import { Send, Layers, Wand2, AlertCircle, Loader2, Sparkles } from 'lucide-react';
import { DURATION_PRESETS, getDurationToleranceSec } from '../engine/beatMap';
import { STARTER_TOPICS } from '../engine/presets';
import type { ChatMessage, StudioStage, VibeScene } from '../types/vibe';

interface AiDirectorPanelProps {
  stage: StudioStage;
  messages: ChatMessage[];
  topicInput: string;
  targetDurationSec: number;
  onChangeTopicInput: (val: string) => void;
  onChangeTargetDuration: (sec: number) => void;
  selectedScene: VibeScene | null;
  selectedSceneIndex: number;
  isBusy: boolean;
  activeTaskLabel?: string | null;
  errorMessage: string | null;
  onDismissError: () => void;
  onSendChat: (text: string) => Promise<void>;
  onOpenFixedStyles: () => void;
  onGenerateMocks: () => Promise<void>;
  onPatchScene: (feedback: string) => Promise<void>;
}

const QUICK_PATCH_PRESETS = [
  '改用 3D 旋转线框模型重绘这镜',
  '强化渐进描边与镜头推拉张力',
  '文案再精简 30%，更有史诗感',
  '改用粒子轨道与波动方程演化',
];

export function AiDirectorPanel({
  stage,
  messages,
  topicInput,
  targetDurationSec,
  onChangeTopicInput,
  onChangeTargetDuration,
  selectedScene,
  selectedSceneIndex,
  isBusy,
  activeTaskLabel,
  errorMessage,
  onDismissError,
  onSendChat,
  onOpenFixedStyles,
  onGenerateMocks,
  onPatchScene,
}: AiDirectorPanelProps) {
  const toleranceSec = getDurationToleranceSec(targetDurationSec);
  const [chatInput, setChatInput] = useState('');
  const [patchInput, setPatchInput] = useState('');
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isBusy]);

  const handleChatSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = chatInput.trim();
    if (!trimmed || isBusy) return;
    setChatInput('');
    await onSendChat(trimmed);
  };

  const handlePatchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = patchInput.trim();
    if (!trimmed || isBusy || !selectedScene) return;
    setPatchInput('');
    await onPatchScene(trimmed);
  };

  return (
    <aside
      aria-label="AI 导演协作区"
      className="w-full lg:w-[295px] xl:w-[320px] shrink-0 border-b lg:border-b-0 lg:border-r border-white/10 bg-[#0E1118] flex flex-col min-h-0"
    >
      {/* Topic Input Header */}
      <div className="p-4 border-b border-white/10 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor="project-topic-input" className="text-xs font-semibold text-slate-300">
            视频选题需求
          </label>
          <span className="text-[11px] text-slate-500">内容优先 · 导演自主编排</span>
        </div>
        <div className="rounded-xl border border-amber-400/25 bg-amber-500/[0.06] p-3 space-y-2.5" aria-label="三步创作向导">
          <div className="text-[11px] font-bold tracking-wide text-amber-200">创作向导 · 按顺序完成</div>
          {[
            { n: 1, title: '定选题与观点', detail: '输入主题 → 讨论观众价值、核心观点和事实', active: stage === 'discuss' },
            { n: 2, title: '选创作方向', detail: '生成 3 个差异化方向 → 比较叙事、视觉与音乐 → 确认', active: stage === 'mock_styles' },
            { n: 3, title: '编辑并导出', detail: '检查时间轴和每镜画面 → 修改不满意镜头 → 导出 MP4', active: stage === 'studio' },
          ].map((step) => (
            <div key={step.n} className={`flex items-start gap-2.5 rounded-lg px-2 py-2 ${step.active ? 'bg-amber-400/10 ring-1 ring-amber-300/20' : 'bg-black/10'}`}>
              <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${step.active ? 'bg-amber-400 text-slate-950' : 'bg-white/10 text-slate-400'}`}>{step.n}</span>
              <div className="min-w-0"><div className={`text-xs font-semibold ${step.active ? 'text-amber-100' : 'text-slate-300'}`}>{step.title}{step.active ? ' · 当前' : ''}</div><p className="mt-0.5 text-[10px] leading-4 text-slate-500">{step.detail}</p></div>
            </div>
          ))}
          <p className="text-[10px] leading-4 text-slate-400">{stage === 'discuss' ? '现在只需填写主题并发送；讨论完成后点击下方「第 2 步：生成 3 个创作方向」。' : stage === 'mock_styles' ? '在中间区域选定方向，再点击「确认方向并生成完整工程」。' : '拖动时间轴逐镜检查；点击镜头后输入修改意见，满意后导出。'}</p>
        </div>
        <input
          id="project-topic-input"
          type="text"
          value={topicInput}
          onChange={(e) => onChangeTopicInput(e.target.value)}
          placeholder="例如：熵增定律、损失厌恶、信息论与古诗..."
          className="w-full rounded-lg bg-[#151A24] border border-white/10 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-400/70"
        />

        {/* Starter topic quick buttons */}
        <div className="flex flex-wrap gap-1.5">
          {STARTER_TOPICS.map((item) => (
            <button
              key={item.label}
              type="button"
              disabled={isBusy}
              onClick={() => {
                onChangeTopicInput(item.label);
                void onSendChat(item.prompt);
              }}
              className="px-2.5 py-1 rounded-md bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 text-xs text-slate-300 transition-colors whitespace-nowrap disabled:opacity-50"
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Concise Spec Confirmation (Target Duration + Pacing Arc) */}
        <div className="rounded-lg bg-[#121621] border border-white/8 p-2.5 space-y-2">
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="font-semibold text-slate-300">成片时长规格</span>
            <span className="font-mono-tabular text-amber-300">
              {targetDurationSec}s ±{toleranceSec}s
            </span>
          </div>
          <div role="group" aria-label="目标视频时长" className="grid grid-cols-5 gap-1">
            {DURATION_PRESETS.map((preset) => {
              const active = targetDurationSec === preset.sec;
              return (
                <button
                  key={preset.sec}
                  type="button"
                  disabled={isBusy}
                  onClick={() => onChangeTargetDuration(preset.sec)}
                  aria-pressed={active}
                  title={`目标 ${preset.label}（误差 ±${preset.toleranceSec}s，约 ${preset.recommendedScenes} 镜）`}
                  className={`py-1 rounded text-[11px] font-medium transition-colors whitespace-nowrap disabled:opacity-50 ${
                    active
                      ? 'bg-amber-500 text-slate-950 font-semibold'
                      : 'bg-white/[0.04] hover:bg-white/[0.1] text-slate-300'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
          <p className="text-[11px] text-slate-500">叙事节奏由导演根据主题和内容自动设计，无需手动选择。</p>
        </div>

        {/* Instant fixed style switcher + optional AI hook adaptation */}
        <div className="space-y-1.5">
          <button
            type="button"
            onClick={onOpenFixedStyles}
            className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] border border-amber-400/35 text-amber-200 text-xs font-semibold transition-colors whitespace-nowrap"
          >
            <Layers className="w-3.5 h-3.5" aria-hidden="true" />
            <span>快速查看现有视觉参考（非最终创作方案）</span>
          </button>
          <button
            type="button"
            disabled={isBusy || !topicInput.trim()}
            onClick={() => void onGenerateMocks()}
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 border border-amber-400 text-slate-950 text-[11px] font-semibold transition-colors whitespace-nowrap disabled:opacity-45"
          >
            {isBusy ? (
              <Loader2 className="w-3 h-3 animate-spin text-amber-400" aria-hidden="true" />
            ) : (
              <Sparkles className="w-3 h-3 text-amber-400" aria-hidden="true" />
            )}
            <span>
              {isBusy
                ? activeTaskLabel || '正在处理中...'
                : stage === 'mock_styles'
                  ? '用 AI 刷新风格卡片钩子文案'
                  : '第 2 步：生成 3 个创作方向'}
            </span>
          </button>
        </div>
      </div>

      {/* Error banner if API fails */}
      {errorMessage && (
        <div
          role="alert"
          className="mx-4 mt-3 p-3 rounded-lg bg-red-950/60 border border-red-500/40 text-xs text-red-200 flex items-start gap-2"
        >
          <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="flex-1 leading-relaxed">{errorMessage}</div>
          <button
            type="button"
            onClick={onDismissError}
            className="text-red-300 hover:text-white text-xs underline shrink-0"
          >
            关闭
          </button>
        </div>
      )}

      {/* Conversation History */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-3 min-h-[200px]">
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`rounded-lg p-3 text-[13px] leading-relaxed ${
              msg.role === 'user'
                ? 'bg-amber-500/10 border border-amber-400/25 text-slate-100 ml-4'
                : 'bg-[#151A24] border border-white/8 text-slate-200 mr-2'
            }`}
          >
            <div className="text-[11px] font-medium text-slate-400 mb-1">
              {msg.role === 'user' ? '创作者' : 'AI 导演'}
            </div>
            <p className="whitespace-pre-wrap">{msg.content}</p>
            {msg.facts && msg.facts.length > 0 && (
              <ul className="mt-2 pt-2 border-t border-white/10 space-y-1 text-xs text-slate-300">
                {msg.facts.map((fact, idx) => (
                  <li key={idx} className="leading-snug">
                    {idx + 1}. {fact}
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
        {isBusy && (
          <div className="rounded-lg p-3 bg-[#151A24] border border-white/8 text-xs text-slate-400 mr-2">
            AI 导演正在推敲分镜与视觉方案...
          </div>
        )}
      </div>

      {/* Quick Secondary Scene Patch Section when in studio stage */}
      {stage === 'studio' && selectedScene && (
        <div className="p-3.5 border-t border-white/10 bg-[#121620] space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-amber-300">
              快捷局部改稿 · 第 {selectedSceneIndex + 1} 镜
            </span>
            <span className="text-[11px] text-slate-400 truncate max-w-[140px]">
              {selectedScene.headline}
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {QUICK_PATCH_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                disabled={isBusy}
                onClick={() => void onPatchScene(preset)}
                className="px-2 py-1 rounded bg-white/[0.04] hover:bg-amber-500/15 border border-white/10 hover:border-amber-400/40 text-[11px] text-slate-300 transition-colors disabled:opacity-45"
              >
                {preset}
              </button>
            ))}
          </div>
          <form onSubmit={handlePatchSubmit} className="flex gap-2">
            <input
              type="text"
              value={patchInput}
              onChange={(e) => setPatchInput(e.target.value)}
              placeholder={`对第 ${selectedSceneIndex + 1} 镜提修改意见...`}
              aria-label="对选中分镜提二次修改意见"
              className="flex-1 min-w-0 rounded-lg bg-[#0B0D12] border border-white/12 px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
            />
            <button
              type="submit"
              disabled={isBusy || !patchInput.trim()}
              aria-label="应用局部修改"
              className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold whitespace-nowrap disabled:opacity-45 inline-flex items-center gap-1"
            >
              {isBusy ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Wand2 className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{isBusy ? '修改中' : '改这镜'}</span>
            </button>
          </form>
        </div>
      )}

      {/* General Director Chat Input */}
      <form onSubmit={handleChatSubmit} className="p-3.5 border-t border-white/10 bg-[#0F1219] flex gap-2">
        <input
          type="text"
          value={chatInput}
          onChange={(e) => setChatInput(e.target.value)}
          placeholder="告诉导演你的观点、受众、叙事/视觉/声音偏好..."
          aria-label="和 AI 导演对话"
          className="flex-1 min-w-0 rounded-lg bg-[#151A24] border border-white/10 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-400/70"
        />
        <button
          type="submit"
          disabled={isBusy || !chatInput.trim()}
          aria-label="发送消息"
          className="px-3 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-slate-100 text-xs font-medium transition-colors disabled:opacity-40 shrink-0"
        >
          {isBusy ? (
            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
          ) : (
            <Send className="w-4 h-4" aria-hidden="true" />
          )}
        </button>
      </form>
    </aside>
  );
}
