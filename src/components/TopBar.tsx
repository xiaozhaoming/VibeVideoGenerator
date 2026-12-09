import { useRef } from 'react';
import type { ChangeEvent } from 'react';
import type { StudioStage } from '../types/vibe';
import { Download, Upload } from 'lucide-react';

interface TopBarProps {
  stage: StudioStage;
  onChangeStage: (stage: StudioStage) => void;
  onOpenExport: () => void;
  onImportJson: (file: File) => void;
  hasMocks: boolean;
  seatDrivenMode?: boolean;
}

export function TopBar({ stage, onChangeStage, onOpenExport, onImportJson, hasMocks, seatDrivenMode = false }: TopBarProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files && event.target.files[0];
    if (file) onImportJson(file);
    event.target.value = '';
  };
  return (
    <header className="h-14 shrink-0 border-b border-white/10 bg-[#0F1219] px-5 flex items-center justify-between gap-4">
      <div className="flex items-center gap-3 shrink-0">
        <span className="font-display text-base font-bold tracking-tight text-slate-100 whitespace-nowrap">VibeFrame Studio</span>
        {seatDrivenMode && <span className="hidden sm:inline text-[11px] text-slate-500">本地制作 · 外部 AI 席位驱动</span>}
      </div>
      {!seatDrivenMode && (
        <nav aria-label="工作流阶段" className="hidden md:flex items-center gap-6 text-sm">
          <button type="button" onClick={() => onChangeStage('discuss')} className={stage === 'discuss' ? 'py-1 font-medium border-b-2 border-amber-400 text-slate-100' : 'py-1 font-medium border-b-2 border-transparent text-slate-400'}>1. 需求讨论</button>
          <button type="button" onClick={() => onChangeStage('mock_styles')} className={stage === 'mock_styles' ? 'py-1 font-medium border-b-2 border-amber-400 text-slate-100' : 'py-1 font-medium border-b-2 border-transparent text-slate-400'}>{hasMocks ? '2. 方案预览' : '2. 方案预览'}</button>
          <button type="button" onClick={() => onChangeStage('studio')} className={stage === 'studio' ? 'py-1 font-medium border-b-2 border-amber-400 text-slate-100' : 'py-1 font-medium border-b-2 border-transparent text-slate-400'}>3. 分镜与成片</button>
        </nav>
      )}
      <div className="flex items-center gap-2 shrink-0">
        {seatDrivenMode && stage !== 'discuss' && (
          <button type="button" onClick={() => onChangeStage('discuss')} className="px-2.5 py-2 rounded-lg text-xs text-slate-400 hover:text-slate-100 hover:bg-white/[0.06]">更改主题</button>
        )}
        <input ref={fileInputRef} type="file" accept=".json,application/json" className="hidden" onChange={handleFileChange} aria-label="导入 AI 席位返回的方案或视频工程" />
        <button type="button" onClick={() => fileInputRef.current && fileInputRef.current.click()} className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-white/[0.07] hover:bg-white/[0.12] border border-white/10 text-slate-200 text-xs font-medium whitespace-nowrap" title="导入创作方向预览 JSON 或完整视频工程 JSON">
          <Upload className="w-3.5 h-3.5" aria-hidden="true" /><span>{seatDrivenMode ? '导入 AI 方案 / 成片' : '导入工程 JSON'}</span>
        </button>
        {(!seatDrivenMode || stage === 'studio') && (
          <button type="button" onClick={onOpenExport} className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold whitespace-nowrap">
            <Download className="w-3.5 h-3.5" aria-hidden="true" /><span>导出视频</span>
          </button>
        )}
      </div>
    </header>
  );
}
