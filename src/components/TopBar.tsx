import { useRef } from 'react';
import type { ChangeEvent } from 'react';
import type { StudioStage } from '../types/vibe';
import { Download, Upload } from 'lucide-react';
import { canNavigateToStage, getWorkflowStepIndex } from '../engine/workflow';

interface TopBarProps {
  stage: StudioStage;
  onChangeStage: (stage: StudioStage) => void;
  onOpenExport: () => void;
  onImportJson: (file: File) => void;
  hasMocks: boolean;
  hasCompleteProject: boolean;
  appVersion: string;
  gitCommit: string;
  seatDrivenMode?: boolean;
}

const WORKFLOW_STEPS: Array<{
  value: StudioStage;
  title: string;
  compact: string;
  /** One imperative sentence: what the user actually does in this step. */
  action: string;
}> = [
  {
    value: 'discuss',
    title: '选题与内容策划',
    compact: '选题策划',
    action: '输入主题 → 与 AI 导演核对事实 → 生成 3 套方案',
  },
  {
    value: 'mock_styles',
    title: '方案预览与确认',
    compact: '方案确认',
    action: '比较方案 → 选画幅 → 选音乐 → 确认生成',
  },
  {
    value: 'studio',
    title: '工程编辑与成片',
    compact: '编辑成片',
    action: '调分镜与参数 → 预览效果 → 导出视频',
  },
];

function getStageHint(
  stage: StudioStage,
  seatDrivenMode: boolean,
  hasCompleteProject: boolean
): string {
  if (stage === 'discuss') {
    return seatDrivenMode
      ? '输入主题和时长，下载创作需求单交给 Hermes；收到方向预览 JSON 后，从右上角导入。'
      : '先在下方输入主题（或用示例），再与左侧 AI 导演核对事实与角度，最后点「AI 定制 3 套方案」。';
  }
  if (stage === 'mock_styles') {
    if (seatDrivenMode && hasCompleteProject) {
      return '完整工程已导入。先查看视觉能力与画幅提示，再进入第 3 步编辑和导出。';
    }
    return seatDrivenMode
      ? '比较创作方向、画幅和音乐；确认后导出制作单交给 Hermes，生成完整工程后再从右上角导入。'
      : '比较各方案的核心观点与画面 → 选画幅 → 试听音乐 → 点「确认方案并生成成片」。';
  }
  return '调整分镜、画幅与音乐，用左侧播放按钮检查动效，满意后点右上角「导出视频」。';
}

export function TopBar({
  stage,
  onChangeStage,
  onOpenExport,
  onImportJson,
  hasMocks,
  hasCompleteProject,
  appVersion,
  gitCommit,
  seatDrivenMode = false,
}: TopBarProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files && event.target.files[0];
    if (file) onImportJson(file);
    event.target.value = '';
  };

  const safeIndex = getWorkflowStepIndex(stage);
  const hint = getStageHint(stage, seatDrivenMode, hasCompleteProject);
  const shortCommit = gitCommit === 'local' ? 'local' : gitCommit.slice(0, 7);

  const canVisit = (target: StudioStage) =>
    canNavigateToStage(target, {
      hasCreativePreview: hasMocks,
      hasCompleteProject,
      currentStage: stage,
    });

  return (
    <>
      <header className="min-h-[62px] shrink-0 border-b border-white/10 bg-[#0F1219] px-3 sm:px-5 flex items-center justify-between gap-2 sm:gap-4">
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <span className="font-display text-sm sm:text-base font-bold tracking-tight text-slate-100 whitespace-nowrap">VibeFrame Studio</span>
          {seatDrivenMode && <span className="hidden 2xl:inline text-[11px] text-slate-500">Hermes 外部模型驱动</span>}
        </div>

        <nav aria-label="创作流程" className="flex items-center justify-center gap-1 sm:gap-1.5 min-w-0">
          {WORKFLOW_STEPS.map((step, index) => {
            const active = stage === step.value;
            const complete = index < safeIndex;
            const available = canVisit(step.value);
            const status = complete ? '已完成' : active ? '当前步骤' : available ? '可进入' : '待完成上一步';
            return (
              <div key={step.value} className="flex items-center gap-1 sm:gap-1.5">
                <button
                  type="button"
                  onClick={() => onChangeStage(step.value)}
                  aria-disabled={!available}
                  aria-current={active ? 'step' : undefined}
                  title={`${step.title} — ${step.action}（${status}）`}
                  aria-label={`Step ${index + 1}：${step.title}，${step.action}，${status}`}
                  className={`inline-flex items-center gap-1.5 sm:gap-2 rounded-lg px-1.5 sm:px-2.5 py-1.5 text-[10px] sm:text-xs font-semibold transition-colors whitespace-nowrap ${
                    !available ? 'opacity-40 cursor-help' : ''
                  } ${
                    active
                      ? 'bg-amber-500/15 text-amber-200 border border-amber-400/45'
                      : complete
                        ? 'text-emerald-300 hover:bg-white/[0.06] border border-emerald-500/25'
                        : 'text-slate-400 hover:text-slate-100 hover:bg-white/[0.05] border border-transparent'
                  }`}
                >
                  <span
                    className={`inline-flex items-center justify-center w-5 h-5 rounded-full text-[10px] font-bold shrink-0 ${
                      active
                        ? 'bg-amber-400 text-slate-950'
                        : complete
                          ? 'bg-emerald-500/25 text-emerald-300'
                          : 'bg-white/[0.08] text-slate-400'
                    }`}
                  >
                    {complete ? '✓' : index + 1}
                  </span>
                  <span className="hidden md:inline font-mono-tabular text-[9px] opacity-60">STEP {index + 1}</span>
                  <span className="hidden lg:inline">{step.compact}</span>
                </button>
                {index < WORKFLOW_STEPS.length - 1 && (
                  <span
                    aria-hidden="true"
                    className={`hidden sm:inline text-[10px] ${complete ? 'text-emerald-500/60' : 'text-slate-700'}`}
                  >
                    →
                  </span>
                )}
              </div>
            );
          })}
        </nav>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <div
            className="flex items-center gap-1 rounded-md border border-white/10 bg-white/[0.035] px-1.5 sm:px-2 py-1.5 text-[9px] sm:text-[10px] text-slate-400 font-mono-tabular"
            title={`VibeFrame ${appVersion} · Git commit ${gitCommit}`}
            aria-label={`版本 ${appVersion}，构建提交 ${gitCommit}`}
          >
            <span className="text-emerald-300">v{appVersion}</span>
            <span className="hidden sm:inline text-slate-600">· {shortCommit}</span>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={handleFileChange}
            aria-label="导入 AI 席位返回的方案或视频工程"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current && fileInputRef.current.click()}
            className="inline-flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-2 rounded-lg bg-white/[0.07] hover:bg-white/[0.12] border border-white/10 text-slate-200 text-[10px] sm:text-xs font-medium whitespace-nowrap"
            title="导入创作方向预览 JSON 或完整视频工程 JSON"
          >
            <Upload className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{seatDrivenMode ? '导入方案 / 工程' : '导入工程'}</span>
          </button>
          {(!seatDrivenMode || stage === 'studio') && (
            <button
              type="button"
              onClick={onOpenExport}
              className="inline-flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-[10px] sm:text-xs font-semibold whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>导出视频</span>
            </button>
          )}
        </div>
      </header>

      <div className="shrink-0 border-b border-white/[0.07] bg-[#0C1018] px-4 sm:px-5 py-2">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0 flex items-center gap-2 text-[11px] sm:text-xs">
            <span className="font-bold text-amber-300 whitespace-nowrap">第 {safeIndex + 1} / 3 步</span>
            <span className="text-slate-600">·</span>
            <span className="font-semibold text-slate-200 whitespace-nowrap">{WORKFLOW_STEPS[safeIndex].title}</span>
            <span className="hidden md:inline text-slate-500 truncate">{hint}</span>
          </div>
          <span className="text-[10px] text-slate-500 whitespace-nowrap">{Math.round(((safeIndex + 1) / 3) * 100)}%</span>
        </div>
        <div className="mt-1.5 h-1 rounded-full bg-white/[0.07] overflow-hidden">
          <div
            className="h-full rounded-full bg-amber-400 transition-all duration-300"
            style={{ width: `${((safeIndex + 1) / 3) * 100}%` }}
          />
        </div>
        <p className="md:hidden mt-1 text-[10px] leading-4 text-slate-500">{hint}</p>
      </div>
    </>
  );
}
