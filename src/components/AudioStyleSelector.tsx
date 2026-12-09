import { Volume2, Square, Check } from 'lucide-react';
import { AUDIO_STYLE_LIST, AUDIO_STYLE_PRESETS } from '../engine/audioStyles';
import type { AudioStyleId } from '../types/vibe';

interface AudioStyleSelectorProps {
  selectedAudioStyleId: AudioStyleId;
  auditioningStyleId: AudioStyleId | null;
  onSelect: (styleId: AudioStyleId) => void;
  onToggleAudition: (styleId: AudioStyleId) => void;
  variant?: 'gallery' | 'compact';
}

export function AudioStyleSelector({
  selectedAudioStyleId,
  auditioningStyleId,
  onSelect,
  onToggleAudition,
  variant = 'gallery',
}: AudioStyleSelectorProps) {
  const activePreset =
    AUDIO_STYLE_PRESETS[selectedAudioStyleId] ?? AUDIO_STYLE_PRESETS['monument-valley'];

  if (variant === 'compact') {
    const isAuditioning = auditioningStyleId === activePreset.id;
    return (
      <div className="space-y-1.5">
        <label htmlFor="global-audio-select" className="block text-[11px] text-slate-400">
          配乐与转场拟音风格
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
          {activePreset.instruments} · {activePreset.foleyStyle}
        </div>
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
            步骤 2B · 配乐与拟音风格（生成前可预听 · 自动对齐分镜转场）
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            采用程序化五声音阶与空间混响实时合成，切镜瞬间自动触发对应物理/音乐拟音。
          </p>
        </div>
        <span className="text-xs font-mono-tabular text-slate-400">
          当前已选：{activePreset.name}
        </span>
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
                  {preset.recommendedBpm} BPM · {preset.foleyStyle}
                </div>
                <p className="text-[11px] text-slate-300 leading-relaxed line-clamp-2">
                  {preset.subtitle}
                </p>
              </button>

              <div className="pt-1 border-t border-white/8 flex items-center justify-between gap-2">
                <span className="text-[11px] font-mono-tabular text-slate-500 truncate">
                  {preset.instruments}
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
