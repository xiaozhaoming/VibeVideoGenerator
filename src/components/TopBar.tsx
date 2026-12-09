import { Download } from 'lucide-react';
import type { StudioStage } from '../types/vibe';

interface TopBarProps {
  stage: StudioStage;
  onChangeStage: (stage: StudioStage) => void;
  onOpenExport: () => void;
  hasMocks: boolean;
}

export function TopBar({
  stage,
  onChangeStage,
  onOpenExport,
  hasMocks,
}: TopBarProps) {
  return (
    <header className="h-14 shrink-0 border-b border-white/10 bg-[#0F1219] px-5 flex items-center justify-between gap-8">
      <div className="flex items-center shrink-0">
        <span className="font-display text-base font-bold tracking-tight text-slate-100 whitespace-nowrap shrink-0">
          VibeFrame Studio
        </span>
      </div>

      <nav aria-label="工作流阶段" className="hidden md:flex items-center gap-6 text-sm">
        <button
          type="button"
          onClick={() => onChangeStage('discuss')}
          className={`py-1 font-medium transition-colors whitespace-nowrap shrink-0 border-b-2 ${
            stage === 'discuss'
              ? 'border-amber-400 text-slate-100'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          1. 需求讨论
        </button>
        <button
          type="button"
          onClick={() => onChangeStage('mock_styles')}
          className={`py-1 font-medium transition-colors whitespace-nowrap shrink-0 border-b-2 ${
            stage === 'mock_styles'
              ? 'border-amber-400 text-slate-100'
              : hasMocks
                ? 'border-transparent text-slate-400 hover:text-slate-200'
                : 'border-transparent text-slate-500 hover:text-slate-300'
          }`}
        >
          2. 风格 Mock 确认
        </button>
        <button
          type="button"
          onClick={() => onChangeStage('studio')}
          className={`py-1 font-medium transition-colors whitespace-nowrap shrink-0 border-b-2 ${
            stage === 'studio'
              ? 'border-amber-400 text-slate-100'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          3. 分镜精修与成片
        </button>
      </nav>

      <div className="flex items-center shrink-0">
        <button
          type="button"
          onClick={onOpenExport}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400"
        >
          <Download className="w-3.5 h-3.5" aria-hidden="true" />
          <span>导出视频</span>
        </button>
      </div>
    </header>
  );
}
