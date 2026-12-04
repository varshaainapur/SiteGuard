import type { ImageQualityMetrics, VisibilityMode } from '../types/safety';

interface VisibilitySimPanelProps {
  visibilityMode: VisibilityMode;
  visibilityLevel: number;
  imageQuality: ImageQualityMetrics;
  isMonitoring: boolean;
  onModeChange: (mode: VisibilityMode) => void;
  onLevelChange: (level: number) => void;
}

const MODES: { id: VisibilityMode; title: string; summary: string }[] = [
  {
    id: 'normal',
    title: 'Normal',
    summary: 'Unmodified live camera feed under current ambient lighting.',
  },
  {
    id: 'dusty',
    title: 'Dusty',
    summary: 'Suspended earthworks dust veil with reduced scene contrast and softening.',
  },
  {
    id: 'foggy',
    title: 'Foggy / Smoky',
    summary: 'Dense grey-white fog or exhaust smoke with heavy contrast compression.',
  },
];

export function VisibilitySimPanel({
  visibilityMode,
  visibilityLevel,
  imageQuality,
  isMonitoring,
  onModeChange,
  onLevelChange,
}: VisibilitySimPanelProps) {
  const activeModeMeta = MODES.find((m) => m.id === visibilityMode) ?? MODES[0];

  const reliabilityLabel =
    imageQuality.reliability === 'reliable'
      ? 'Reliable'
      : imageQuality.reliability === 'degraded'
        ? 'Degraded'
        : 'Poor — Unreliable';

  const reliabilityColor =
    imageQuality.reliability === 'reliable'
      ? 'text-emerald-400'
      : imageQuality.reliability === 'degraded'
        ? 'text-amber-400'
        : 'text-red-400';

  return (
    <section
      aria-label="Environmental Visibility Simulation"
      className="overflow-hidden rounded border border-[#242933] bg-[#12151A] divide-y divide-[#20252E]"
    >
      {/* Mode Selection & Level Slider */}
      <div className="p-5">
        <h2 className="text-sm font-semibold text-[#F1F3F5]">
          Environmental Visibility Simulation
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-[#8B94A3]">
          Degrades the live camera frame prior to AI inference so you can evaluate real-time
          detection response under low-visibility worksite conditions.
        </p>

        {/* Clean Segmented Mode Control */}
        <div
          role="radiogroup"
          aria-label="Visibility simulation mode"
          className="mt-4 grid grid-cols-3 rounded border border-[#282E3A] bg-[#0B0D10] p-0.5"
        >
          {MODES.map((mode) => {
            const isSelected = visibilityMode === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                role="radio"
                aria-checked={isSelected}
                onClick={() => onModeChange(mode.id)}
                className={`h-9 rounded-sm px-2.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  isSelected
                    ? 'bg-[#232936] text-[#F1F3F5]'
                    : 'text-[#8B94A3] hover:text-[#D5DAE2]'
                }`}
              >
                {mode.title}
              </button>
            );
          })}
        </div>
        <p className="mt-2.5 text-xs text-[#8B94A3]">{activeModeMeta.summary}</p>

        {/* Simulated Visibility Level Slider */}
        <div className="mt-5 border-t border-[#1E232C] pt-4">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="visibility-level-slider" className="font-medium text-[#D5DAE2]">
              Simulated Visibility Level
            </label>
            <span className="font-mono font-medium tabular-nums text-[#F1F3F5]">
              {visibilityMode === 'normal' ? '100% (Clear)' : `${visibilityLevel}%`}
            </span>
          </div>
          <input
            id="visibility-level-slider"
            type="range"
            min={15}
            max={95}
            step={1}
            disabled={visibilityMode === 'normal'}
            value={visibilityLevel}
            onChange={(e) => onLevelChange(Number(e.target.value))}
            className="industrial-slider mt-2 w-full disabled:opacity-40"
          />
          <div className="mt-1 flex justify-between font-mono text-[11px] tabular-nums text-[#636B78]">
            <span>15% Dense</span>
            <span>55% Moderate</span>
            <span>95% Light</span>
          </div>
        </div>
      </div>

      {/* Live Optical Quality Diagnostics */}
      <div className="p-5">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="text-xs font-semibold text-[#A3ABB8]">Live Optical Quality</h3>
          <span
            className={`text-xs font-medium ${
              isMonitoring ? reliabilityColor : 'text-[#636B78]'
            }`}
          >
            {isMonitoring ? reliabilityLabel : 'Standby'}
          </span>
        </div>

        <dl className="mt-3.5 grid grid-cols-4 gap-3 text-xs">
          <div>
            <dt className="text-[#8B94A3]">Clarity</dt>
            <dd className="mt-0.5 font-mono text-base font-semibold tabular-nums text-[#F1F3F5]">
              {isMonitoring ? `${imageQuality.overallScore}%` : '--'}
            </dd>
          </div>
          <div>
            <dt className="text-[#8B94A3]">Sharpness</dt>
            <dd className="mt-0.5 font-mono text-base font-semibold tabular-nums text-[#F1F3F5]">
              {isMonitoring ? `${imageQuality.sharpness}%` : '--'}
            </dd>
          </div>
          <div>
            <dt className="text-[#8B94A3]">Contrast</dt>
            <dd className="mt-0.5 font-mono text-base font-semibold tabular-nums text-[#F1F3F5]">
              {isMonitoring ? `${imageQuality.contrast}%` : '--'}
            </dd>
          </div>
          <div>
            <dt className="text-[#8B94A3]">Brightness</dt>
            <dd className="mt-0.5 font-mono text-base font-semibold tabular-nums text-[#F1F3F5]">
              {isMonitoring ? `${imageQuality.brightness}%` : '--'}
            </dd>
          </div>
        </dl>
      </div>

      {/* Stationary Physical Lens Demonstration Note */}
      <div className="p-5">
        <h3 className="text-xs font-semibold text-[#A3ABB8]">
          Physical Camera Demonstration (Stationary Only)
        </h3>
        <p className="mt-1.5 text-xs leading-relaxed text-[#8B94A3]">
          In Normal mode, placing a thin transparent polythene sheet over the webcam lens
          demonstrates how optical diffusion lowers edge sharpness, contrast, and model
          confidence.
        </p>
        <p className="mt-2 text-xs leading-relaxed text-[#A3ABB8]">
          <strong className="font-semibold text-[#D5DAE2]">Basic visual demonstration only:</strong>{' '}
          A polythene sheet does not accurately reproduce real construction-site dust, smoke, or
          fog. Test strictly under stationary desk conditions.
        </p>
      </div>
    </section>
  );
}
