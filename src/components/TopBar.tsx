import { Download, Sparkles, Check } from 'lucide-react';
import type { StudioStage } from '../types/vibe';

interface TopBarProps {
  stage: StudioStage;
  canOpenPlan: boolean;
  canOpenStudio: boolean;
  onSelectStage: (stage: StudioStage) => void;
  onOpenExport: () => void;
}

const STEPS: Array<{ id: StudioStage; index: number; label: string }> = [
  { id: 'idea', index: 1, label: '输入想法' },
  { id: 'plan', index: 2, label: '确认方案' },
  { id: 'studio', index: 3, label: '预览精修与导出' },
];

export function TopBar({
  stage,
  canOpenPlan,
  canOpenStudio,
  onSelectStage,
  onOpenExport,
}: TopBarProps) {
  const activeIdx = STEPS.findIndex((s) => s.id === stage);

  return (
    <header className="h-14 border-b border-white/10 bg-[#0D1017]/95 backdrop-blur-md px-5 flex items-center justify-between gap-8 shrink-0">
      {/* Zone 1: Brand Wordmark */}
      <button
        type="button"
        onClick={() => onSelectStage('idea')}
        className="flex items-center gap-2.5 text-left shrink-0 whitespace-nowrap group"
      >
        <div className="w-8 h-8 rounded-lg bg-amber-500/15 border border-amber-400/35 flex items-center justify-center group-hover:bg-amber-500/25 transition-colors">
          <Sparkles className="w-4 h-4 text-amber-400" aria-hidden="true" />
        </div>
        <span className="font-display font-bold text-[15px] tracking-tight text-slate-100">
          VibeFrame Studio
        </span>
      </button>

      {/* Zone 2: Progressive 3-Step Flow */}
      <nav aria-label="创作流程步骤" className="hidden md:flex items-center gap-2 min-w-0">
        {STEPS.map((step, idx) => {
          const isActive = step.id === stage;
          const isCompleted = idx < activeIdx;
          const isUnlocked =
            step.id === 'idea' ||
            (step.id === 'plan' && canOpenPlan) ||
            (step.id === 'studio' && canOpenStudio);

          return (
            <div key={step.id} className="flex items-center gap-2 shrink-0">
              {idx > 0 && (
                <div
                  className={`w-6 h-px ${
                    idx <= activeIdx ? 'bg-amber-400/50' : 'bg-white/10'
                  }`}
                  aria-hidden="true"
                />
              )}
              <button
                type="button"
                disabled={!isUnlocked}
                onClick={() => onSelectStage(step.id)}
                aria-current={isActive ? 'step' : undefined}
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'bg-white/[0.08] text-slate-100 border border-white/15'
                    : isUnlocked
                      ? 'text-slate-300 hover:text-white hover:bg-white/[0.04] border border-transparent'
                      : 'text-slate-600 cursor-not-allowed border border-transparent'
                }`}
              >
                <span
                  className={`w-4 h-4 rounded-full flex items-center justify-center text-[10px] font-mono-tabular font-semibold ${
                    isActive
                      ? 'bg-amber-500 text-slate-950'
                      : isCompleted && isUnlocked
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-white/[0.06] text-slate-500'
                  }`}
                >
                  {isCompleted && isUnlocked ? (
                    <Check className="w-2.5 h-2.5" aria-hidden="true" />
                  ) : (
                    step.index
                  )}
                </span>
                <span>{step.label}</span>
              </button>
            </div>
          );
        })}
      </nav>

      {/* Zone 3: Single Primary Action */}
      <div className="flex items-center shrink-0">
        <button
          type="button"
          disabled={!canOpenStudio}
          onClick={onOpenExport}
          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold transition-all whitespace-nowrap shrink-0 active:scale-[0.98] ${
            stage === 'studio' && canOpenStudio
              ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-sm shadow-amber-500/20'
              : canOpenStudio
                ? 'bg-white/[0.08] hover:bg-white/[0.14] text-slate-200 border border-white/10'
                : 'bg-white/[0.04] text-slate-600 border border-white/5 cursor-not-allowed'
          }`}
        >
          <Download className="w-3.5 h-3.5" aria-hidden="true" />
          <span>导出视频</span>
        </button>
      </div>
    </header>
  );
}
