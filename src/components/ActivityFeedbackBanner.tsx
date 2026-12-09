import { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Info, Loader2, X } from 'lucide-react';

export interface ActiveTaskState {
  id: string;
  label: string;
  steps: string[];
  startedAt: number;
}

export interface ToastState {
  id: number;
  type: 'success' | 'info' | 'error';
  message: string;
}

interface ActivityFeedbackBannerProps {
  activeTask: ActiveTaskState | null;
  toast: ToastState | null;
  onDismissToast: () => void;
}

export function ActivityFeedbackBanner({
  activeTask,
  toast,
  onDismissToast,
}: ActivityFeedbackBannerProps) {
  const [elapsedSec, setElapsedSec] = useState(0);

  useEffect(() => {
    if (!activeTask) {
      setElapsedSec(0);
      return;
    }
    const update = () => {
      setElapsedSec(Math.max(0.1, (Date.now() - activeTask.startedAt) / 1000));
    };
    update();
    const timer = window.setInterval(update, 250);
    return () => window.clearInterval(timer);
  }, [activeTask]);

  const stepCount = Math.max(1, activeTask?.steps.length ?? 1);
  // Advance visual heartbeat step cleanly across elapsed seconds (e.g. 0-1.5s, 1.5-4.5s, 4.5s+)
  const stepIndex = activeTask
    ? Math.min(stepCount - 1, elapsedSec < 1.5 ? 0 : elapsedSec < 4.5 ? 1 : 2)
    : 0;
  const currentStepText = activeTask?.steps[stepIndex] ?? activeTask?.label ?? '';
  const progressPct = activeTask
    ? Math.min(92, Math.round(18 + (1 - Math.exp(-elapsedSec / 4.2)) * 74))
    : 0;

  return (
    <>
      {activeTask && (
        <div
          role="status"
          aria-live="polite"
          data-testid="active-task-heartbeat"
          className="fixed top-16 left-1/2 -translate-x-1/2 z-50 w-[min(92vw,440px)] rounded-xl bg-[#131824]/95 backdrop-blur-md border border-amber-400/45 shadow-2xl px-4 py-3 space-y-2"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <Loader2 className="w-4 h-4 text-amber-400 animate-spin shrink-0" aria-hidden="true" />
              <span className="text-xs font-semibold text-slate-100 truncate">
                {activeTask.label}
              </span>
            </div>
            <span className="text-[11px] font-mono-tabular text-amber-300 whitespace-nowrap shrink-0">
              已推进 {elapsedSec.toFixed(1)}s
            </span>
          </div>

          <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full bg-amber-400 transition-all duration-300 rounded-full"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          <div className="flex items-center justify-between gap-2 text-[11px] text-slate-300">
            <span className="truncate">
              步骤 {stepIndex + 1}/{stepCount} · {currentStepText}
            </span>
            <span className="inline-flex items-center gap-1 text-[10px] text-emerald-300 shrink-0">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              处理中
            </span>
          </div>
        </div>
      )}

      {toast && (
        <div
          role="status"
          aria-live="polite"
          data-testid="studio-toast"
          className={`fixed bottom-5 right-5 z-50 max-w-sm rounded-xl border px-3.5 py-2.5 shadow-2xl backdrop-blur-md flex items-center gap-2.5 text-xs ${
            toast.type === 'success'
              ? 'bg-emerald-950/90 border-emerald-500/45 text-emerald-100'
              : toast.type === 'error'
                ? 'bg-red-950/90 border-red-500/45 text-red-100'
                : 'bg-[#151A26]/95 border-amber-400/40 text-slate-100'
          }`}
        >
          {toast.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
          ) : toast.type === 'error' ? (
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0" aria-hidden="true" />
          ) : (
            <Info className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
          )}
          <span className="flex-1 leading-snug">{toast.message}</span>
          <button
            type="button"
            onClick={onDismissToast}
            aria-label="关闭提示"
            className="text-slate-400 hover:text-white shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </>
  );
}
