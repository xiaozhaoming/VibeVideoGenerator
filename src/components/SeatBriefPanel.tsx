interface SeatBriefPanelProps {
  topic: string;
  targetDurationSec: number;
  onChangeTopic: (topic: string) => void;
  onChangeDuration: (durationSec: number) => void;
  onDownloadBrief: () => void;
}
const DURATION_CHOICES = [
  { value: 30, label: '30 秒' },
  { value: 60, label: '1 分钟' },
  { value: 120, label: '2 分钟' },
  { value: 180, label: '3 分钟' },
  { value: 300, label: '5 分钟' }
];

export function SeatBriefPanel({
  topic, targetDurationSec, onChangeTopic, onChangeDuration, onDownloadBrief
}: SeatBriefPanelProps) {
  return (
    <section className="flex-1 min-w-0 p-6 lg:p-10 flex items-start justify-center bg-[#0B0D12]">
      <div className="w-full max-w-2xl rounded-2xl border border-white/10 bg-[#121722] p-6 lg:p-8 space-y-6">
        <div className="space-y-2">
          <div className="text-xs uppercase tracking-[0.18em] text-amber-300">VIBE VIDEO WORKBENCH</div>
          <h1 className="text-2xl lg:text-3xl font-semibold text-slate-100">先确定主题，其余交给创作团队</h1>
          <p className="text-sm leading-6 text-slate-400">
            你只需告诉我们想讲什么、希望多长。接下来系统会准备多个内容与叙事方向，再提供代表性画面和短音乐 Demo 供你比较。
          </p>
        </div>
        <div className="space-y-2">
          <label htmlFor="seat-topic" className="block text-xs font-medium text-slate-300">今天想制作什么主题？</label>
          <textarea
            id="seat-topic"
            rows={3}
            value={topic}
            onChange={(event) => onChangeTopic(event.target.value)}
            placeholder="例如：油痘肌冬季如何护肤；把人类历史压缩进 24 小时……"
            className="w-full rounded-xl bg-[#090D14] border border-white/12 px-4 py-3 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-400 resize-y"
          />
        </div>
        <div className="space-y-2">
          <label className="block text-xs font-medium text-slate-300">希望成片多长？</label>
          <div className="grid grid-cols-5 gap-2">
            {DURATION_CHOICES.map((choice) => (
              <button
                key={choice.value}
                type="button"
                onClick={() => onChangeDuration(choice.value)}
                aria-pressed={targetDurationSec === choice.value}
                className={
                  'rounded-lg px-2 py-2 text-xs font-medium border transition-colors ' +
                  (targetDurationSec === choice.value
                    ? 'bg-amber-500 text-slate-950 border-amber-400'
                    : 'bg-white/[0.04] text-slate-300 border-white/10 hover:bg-white/[0.09]')
                }
              >{choice.label}</button>
            ))}
          </div>
        </div>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-white/10">
          <p className="text-xs text-slate-500 leading-5">
            画幅暂不锁定。拿到方向预览后再选择竖屏、横屏或其他比例，成片后仍可调整。
          </p>
          <button
            type="button"
            onClick={onDownloadBrief}
            disabled={!topic.trim()}
            className="shrink-0 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-40 px-4 py-2.5 text-sm font-semibold text-slate-950"
          >导出创作需求单</button>
        </div>
      </div>
    </section>
  );
}
