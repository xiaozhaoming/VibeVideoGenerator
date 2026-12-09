import { Volume2, Square, Check, Sparkles } from 'lucide-react';
import { AUDIO_STYLE_LIST, AUDIO_STYLE_PRESETS } from '../engine/audioStyles';
import type { AudioStyleId } from '../types/vibe';

interface AudioStyleSelectorProps {
  selectedAudioStyleId: AudioStyleId;
  auditioningStyleId: AudioStyleId | null;
  etherealVocal: boolean;
  onSelect: (styleId: AudioStyleId) => void;
  onToggleAudition: (styleId: AudioStyleId) => void;
  onToggleEtherealVocal: () => void;
  variant?: 'gallery' | 'compact';
  seatDrivenMode?: boolean;
}

export function AudioStyleSelector({
  selectedAudioStyleId,
  auditioningStyleId,
  etherealVocal,
  onSelect,
  onToggleAudition,
  onToggleEtherealVocal,
  variant = 'gallery',
  seatDrivenMode = false,
}: AudioStyleSelectorProps) {
  const activePreset =
    AUDIO_STYLE_PRESETS[selectedAudioStyleId] ?? AUDIO_STYLE_PRESETS['monument-valley'];

  if (variant === 'compact') {
    const isAuditioning = auditioningStyleId === activePreset.id;
    return (
      <div className="space-y-2">
        <label htmlFor="global-audio-select" className="block text-[11px] text-slate-400">
          {seatDrivenMode ? '配乐风格' : '配乐器乐编制与拟音'}
        </label>
        <div className="flex items-center gap-2">
          <select
            id="global-audio-select"
            value={activePreset.id}
            onChange={(e) => onSelect(e.target.value as AudioStyleId)}
            className="flex-1 min-w-0 rounded-lg bg-[#151A24] border border-white/10 px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-amber-400"
          >
            {AUDIO_STYLE_LIST.map((preset) => (
              <option key={preset.id} value={preset.id}>
                {preset.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => onToggleAudition(activePreset.id)}
            aria-label={isAuditioning ? '停止试听当前配乐风格' : '试听当前配乐风格'}
            aria-pressed={isAuditioning}
            className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
              isAuditioning
                ? 'bg-amber-500 border-amber-400 text-slate-950 font-semibold'
                : 'bg-white/[0.06] hover:bg-white/[0.12] border-white/10 text-slate-200'
            }`}
          >
            {isAuditioning ? (
              <>
                <Square className="w-3 h-3 fill-current" aria-hidden="true" />
                <span>停止</span>
              </>
            ) : (
              <>
                <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>试听</span>
              </>
            )}
          </button>
        </div>
        <div className="text-[11px] text-slate-400 truncate">
          {seatDrivenMode ? activePreset.subtitle : activePreset.instruments}
        </div>
        {!seatDrivenMode && <button
          type="button"
          onClick={onToggleEtherealVocal}
          aria-pressed={etherealVocal}
          className={`w-full px-2.5 py-1.5 rounded-lg border text-xs flex items-center justify-between gap-2 transition-colors ${
            etherealVocal
              ? 'bg-amber-500/12 border-amber-400/40 text-amber-200'
              : 'bg-[#151A24] border-white/10 text-slate-400 hover:text-slate-200'
          }`}
        >
          <span className="inline-flex items-center gap-1.5 truncate">
            <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>空灵人声合唱（无字吟唱）</span>
          </span>
          <span className="text-[11px] font-mono-tabular font-semibold shrink-0">
            {etherealVocal ? '已开启' : '已关闭'}
          </span>
        </button>}
      </div>
    );
  }

  return (
    <section
      aria-label="生成前配乐与拟音风格预听"
      className="rounded-xl border border-white/10 bg-[#10141D] p-4 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xs font-semibold text-amber-300">
            {seatDrivenMode ? '试听音乐方案' : '步骤 2B · 多乐器合奏 &amp; 空灵无字人声（生成前可试听 · 自动同步 Beat Map）'}
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            {seatDrivenMode ? '每种风格都提供一段短 Demo。先听感受，再选择最适合这条内容的音乐。' : '融合弦乐、竖琴、手碟、铜管、定音鼓与共振峰合成空灵人声合唱（Ooh / Ah / Mm，无任何说话声），并反锁分镜切点。'}
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          {!seatDrivenMode && <button
            type="button"
            onClick={onToggleEtherealVocal}
            aria-pressed={etherealVocal}
            className={`px-3 py-1.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
              etherealVocal
                ? 'bg-amber-500/15 border-amber-400/50 text-amber-200'
                : 'bg-[#151A24] border-white/10 text-slate-400 hover:text-slate-200'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            <span>空灵人声吟唱：{etherealVocal ? '开启' : '关闭'}</span>
          </button>}
          <span className="text-xs font-mono-tabular text-slate-400 hidden sm:inline">
            已选：{activePreset.name}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        {AUDIO_STYLE_LIST.map((preset) => {
          const isSelected = preset.id === activePreset.id;
          const isAuditioning = auditioningStyleId === preset.id;

          return (
            <div
              key={preset.id}
              data-testid={`audio-style-card-${preset.id}`}
              className={`rounded-lg border p-3 flex flex-col justify-between gap-2.5 transition-colors ${
                isSelected
                  ? 'bg-[#171C28] border-amber-400 ring-1 ring-amber-400/40'
                  : 'bg-[#131722] border-white/10 hover:border-white/25'
              }`}
            >
              <button
                type="button"
                onClick={() => onSelect(preset.id)}
                aria-pressed={isSelected}
                className="text-left space-y-1.5 focus-visible:outline-2 focus-visible:outline-amber-400"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-100 truncate">
                    {preset.name}
                  </span>
                  {isSelected && (
                    <Check className="w-3.5 h-3.5 text-amber-400 shrink-0" aria-hidden="true" />
                  )}
                </div>
                <div className="text-[11px] font-mono-tabular text-slate-400 truncate">
                  {seatDrivenMode ? preset.foleyStyle : `${preset.recommendedBpm} BPM · ${preset.foleyStyle}`}
                </div>
                <p className="text-[11px] text-slate-300 leading-relaxed line-clamp-2">
                  {preset.subtitle}
                </p>
              </button>

              <div className="pt-1 border-t border-white/8 flex items-center justify-between gap-2">
                <span className="text-[11px] font-mono-tabular text-slate-500 truncate">
                  {seatDrivenMode ? preset.subtitle : preset.instruments}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onSelect(preset.id);
                    onToggleAudition(preset.id);
                  }}
                  aria-label={isAuditioning ? `停止试听 ${preset.name}` : `试听 ${preset.name}`}
                  aria-pressed={isAuditioning}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors ${
                    isAuditioning
                      ? 'bg-amber-500 text-slate-950'
                      : 'bg-white/[0.08] hover:bg-white/[0.16] text-slate-100'
                  }`}
                >
                  {isAuditioning ? (
                    <>
                      <Square className="w-2.5 h-2.5 fill-current" aria-hidden="true" />
                      <span>停止试听</span>
                    </>
                  ) : (
                    <>
                      <Volume2 className="w-3 h-3" aria-hidden="true" />
                      <span>试听 8s</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
