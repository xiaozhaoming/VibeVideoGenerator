import { useEffect, useRef, useState } from 'react';
import {
  Send,
  Loader2,
  RotateCcw,
  Target,
  X,
  Sparkles,
  Eye,
} from 'lucide-react';
import type { ChatMessage, NextActionChip, VibeScene, VisionAuditReport } from '../types/vibe';

interface AiDirectorPanelProps {
  messages: ChatMessage[];
  selectedScene: VibeScene | null;
  selectedSceneIndex: number;
  targetSelectedScene: boolean;
  isBusy: boolean;
  busyLabel?: string;
  visionAudit?: VisionAuditReport;
  isRunningVisionAudit?: boolean;
  onRunVisionAudit?: () => void;
  onToggleTargetScene: (enabled: boolean) => void;
  onSendCommand: (text: string, targetScene: boolean) => Promise<void>;
  onClickNextAction: (chip: NextActionChip) => void;
  onRevertPatch: (messageId: string) => void;
}

export function AiDirectorPanel({
  messages,
  selectedScene,
  selectedSceneIndex,
  targetSelectedScene,
  isBusy,
  busyLabel,
  visionAudit,
  isRunningVisionAudit,
  onRunVisionAudit,
  onToggleTargetScene,
  onSendCommand,
  onClickNextAction,
  onRevertPatch,
}: AiDirectorPanelProps) {
  const [input, setInput] = useState('');
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isBusy]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || isBusy) return;
    const text = input.trim();
    setInput('');
    await onSendCommand(text, targetSelectedScene && Boolean(selectedScene));
  };

  const activeTargeting = targetSelectedScene && Boolean(selectedScene);

  return (
    <aside
      aria-label="AI 导演协作栏"
      className="w-full lg:w-[300px] xl:w-[320px] shrink-0 border-b lg:border-b-0 lg:border-r border-white/10 bg-[#0D1017] flex flex-col min-h-0"
    >
      {/* Clean Header */}
      <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <Sparkles className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
          <h2 className="font-display text-sm font-semibold text-slate-100 truncate">
            AI 导演协作
          </h2>
        </div>
        {onRunVisionAudit && (
          <button
            type="button"
            disabled={isRunningVisionAudit || isBusy}
            onClick={onRunVisionAudit}
            title="截取真实渲染成片截图，由多模态视觉总监打分并自动重绘弱项镜头"
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-sky-500/12 hover:bg-sky-500/22 border border-sky-400/35 text-[11px] font-medium text-sky-200 transition-colors disabled:opacity-50 shrink-0"
          >
            {isRunningVisionAudit ? (
              <>
                <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
                <span>看图审片中...</span>
              </>
            ) : (
              <>
                <Eye className="w-3 h-3" aria-hidden="true" />
                <span>
                  {visionAudit ? `看图审片 · ${visionAudit.visionScore}分` : '真·看图审片重绘'}
                </span>
              </>
            )}
          </button>
        )}
      </div>

      {/* Conversation Stream */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto px-3.5 py-3.5 space-y-3.5 min-h-[180px]">
        {messages.map((msg, idx) => {
          const isLatestAssistant =
            msg.role === 'assistant' && idx === messages.length - 1;

          return (
            <div key={msg.id} className="space-y-2">
              <div
                className={`rounded-xl px-3.5 py-2.5 text-xs leading-relaxed ${
                  msg.role === 'user'
                    ? 'bg-amber-500/12 border border-amber-400/25 text-slate-100 ml-5'
                    : 'bg-[#141925] border border-white/[0.08] text-slate-200 mr-2'
                }`}
              >
                {msg.scopeLabel && (
                  <div className="text-[10px] font-mono-tabular text-amber-300/85 mb-1">
                    {msg.scopeLabel}
                  </div>
                )}
                <div className="whitespace-pre-wrap">{msg.content}</div>

                {/* One-click Undo for AI Scene Patches */}
                {msg.undoSnapshot && (
                  <div className="mt-2 pt-2 border-t border-white/[0.08] flex items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-400">
                      {msg.undoSnapshot.reverted
                        ? `已撤回第 ${msg.undoSnapshot.sceneIndex + 1} 镜修改`
                        : `已更新第 ${msg.undoSnapshot.sceneIndex + 1} 镜`}
                    </span>
                    {!msg.undoSnapshot.reverted && (
                      <button
                        type="button"
                        onClick={() => onRevertPatch(msg.id)}
                        className="inline-flex items-center gap-1 text-[11px] text-slate-300 hover:text-amber-300 transition-colors"
                      >
                        <RotateCcw className="w-3 h-3" aria-hidden="true" />
                        <span>撤回此步</span>
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Dynamic Next-Action Chips under latest assistant message */}
              {isLatestAssistant && msg.nextActions && msg.nextActions.length > 0 && !isBusy && (
                <div className="flex flex-wrap gap-1.5 pr-2">
                  {msg.nextActions.map((chip) => (
                    <button
                      key={chip.id}
                      type="button"
                      onClick={() => onClickNextAction(chip)}
                      className="text-[11px] px-2.5 py-1.5 rounded-lg bg-white/[0.04] hover:bg-amber-500/15 border border-white/10 hover:border-amber-400/40 text-slate-300 hover:text-amber-200 transition-colors text-left"
                    >
                      {chip.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}

        {isBusy && (
          <div className="rounded-xl px-3.5 py-2.5 bg-[#141925] border border-amber-400/25 text-xs text-slate-200 flex items-center gap-2 mr-2">
            <Loader2 className="w-3.5 h-3.5 text-amber-400 animate-spin shrink-0" aria-hidden="true" />
            <span>{busyLabel || 'AI 导演正在处理修改...'}</span>
          </div>
        )}
      </div>

      {/* Unified Single Command Input */}
      <div className="p-3 border-t border-white/10 bg-[#0A0D14] space-y-2 shrink-0">
        {/* Context Scope Indicator (Auto-links to Selected Scene, Dismissible) */}
        <div className="flex items-center justify-between gap-2 text-[11px]">
          {activeTargeting && selectedScene ? (
            <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-400/35 text-amber-200 min-w-0">
              <Target className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span className="truncate">
                针对第 {selectedSceneIndex + 1} 镜 · {selectedScene.headline}
              </span>
              <button
                type="button"
                onClick={() => onToggleTargetScene(false)}
                aria-label="切换为针对全片对话"
                className="text-amber-300/70 hover:text-white shrink-0"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-between w-full text-slate-500">
              <span>针对全片讨论或建议</span>
              {selectedScene && (
                <button
                  type="button"
                  onClick={() => onToggleTargetScene(true)}
                  className="text-amber-300/90 hover:text-amber-200 transition-colors shrink-0"
                >
                  改为指定第 {selectedSceneIndex + 1} 镜
                </button>
              )}
            </div>
          )}
        </div>

        <form onSubmit={handleSubmit} className="flex items-end gap-2">
          <textarea
            rows={2}
            value={input}
            disabled={isBusy}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void handleSubmit(e);
              }
            }}
            placeholder={
              activeTargeting
                ? `告诉 AI 怎么改第 ${selectedSceneIndex + 1} 镜（如：画面拉远、标题更犀利）...`
                : '输入对整片节奏、文案或结构的调整想法...'
            }
            aria-label="AI 导演统一指令输入框"
            className="flex-1 min-w-0 resize-none rounded-xl bg-[#131824] border border-white/10 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 leading-relaxed focus:outline-none focus:border-amber-400/70"
          />
          <button
            type="submit"
            disabled={isBusy || !input.trim()}
            aria-label="发送指令"
            className="w-9 h-9 rounded-xl bg-amber-500 hover:bg-amber-400 active:scale-[0.96] text-slate-950 flex items-center justify-center transition-all disabled:opacity-40 shrink-0"
          >
            {isBusy ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <Send className="w-4 h-4" aria-hidden="true" />
            )}
          </button>
        </form>
      </div>
    </aside>
  );
}
