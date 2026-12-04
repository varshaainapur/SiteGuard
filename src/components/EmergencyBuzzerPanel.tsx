import { AlertTriangle, Bell } from 'lucide-react';
import type { BuzzerStatus, WarningLevel } from '../types/safety';
import { WARNING_MESSAGES } from '../types/safety';

interface EmergencyBuzzerPanelProps {
  buzzerEnabled: boolean;
  buzzerVolume: number;
  buzzerStatus: BuzzerStatus;
  buzzerClearRemainingSec: number;
  buzzerError: string | null;
  isMonitoring: boolean;
  warningLevel: WarningLevel;
  onToggleBuzzer: () => void;
  onVolumeChange: (volume: number) => void;
  onTestBuzzer: () => void;
}

export function EmergencyBuzzerPanel({
  buzzerEnabled,
  buzzerVolume,
  buzzerStatus,
  buzzerClearRemainingSec,
  buzzerError,
  isMonitoring,
  warningLevel,
  onToggleBuzzer,
  onVolumeChange,
  onTestBuzzer,
}: EmergencyBuzzerPanelProps) {
  const isEmergencyActive = buzzerStatus === 'active' || buzzerStatus === 'clearing';
  const isTesting = buzzerStatus === 'testing';
  const isHumanCritical = isMonitoring && (warningLevel === 'critical' || isEmergencyActive);

  const indicatorLabel =
    buzzerStatus === 'active'
      ? 'Active — Sounding'
      : buzzerStatus === 'clearing'
        ? `Clearing in ${buzzerClearRemainingSec.toFixed(1)}s`
        : buzzerStatus === 'testing'
          ? 'Test Pattern Active'
          : !buzzerEnabled
            ? 'Disabled'
            : 'Armed';

  const indicatorTone =
    buzzerStatus === 'active'
      ? 'text-red-400 font-semibold'
      : buzzerStatus === 'clearing'
        ? 'text-amber-400 font-semibold'
        : buzzerStatus === 'testing'
          ? 'text-amber-300 font-semibold'
          : !buzzerEnabled
            ? 'text-[#7D8594]'
            : 'text-emerald-400';

  const currentAlertStatusText = isHumanCritical
    ? WARNING_MESSAGES.CRITICAL_BANNER
    : !isMonitoring
      ? 'System standby'
      : warningLevel === 'obstacle'
        ? 'Obstacle alert active'
        : 'Monitoring active — clear view';

  const currentAlertTone = isHumanCritical
    ? 'text-red-400 font-semibold'
    : !isMonitoring
      ? 'text-[#8B94A3]'
      : warningLevel === 'obstacle'
        ? 'text-amber-400 font-medium'
        : 'text-[#D5DAE2]';

  return (
    <section aria-label="Emergency Buzzer Alert System" className="p-4">
      {/* Header Row */}
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-xs font-semibold tracking-wide text-[#A3ABB8]">
          Emergency Buzzer
        </h2>

        <div className="inline-flex rounded border border-[#282E3A] bg-[#0B0D10] p-0.5">
          <button
            type="button"
            aria-pressed={buzzerEnabled}
            onClick={() => {
              if (!buzzerEnabled) onToggleBuzzer();
            }}
            className={`rounded-sm px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
              buzzerEnabled
                ? 'bg-[#232936] text-[#F1F3F5]'
                : 'text-[#6B7280] hover:text-[#A3ABB8]'
            }`}
          >
            On
          </button>
          <button
            type="button"
            aria-pressed={!buzzerEnabled}
            onClick={() => {
              if (buzzerEnabled) onToggleBuzzer();
            }}
            className={`rounded-sm px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
              !buzzerEnabled
                ? 'bg-[#232936] text-[#F1F3F5]'
                : 'text-[#6B7280] hover:text-[#A3ABB8]'
            }`}
          >
            Off
          </button>
        </div>
      </div>

      {/* Live Key-Value Indicator & Current Alert Status (No nested boxes) */}
      <dl
        role="status"
        aria-live="assertive"
        className="mt-3.5 space-y-2.5 border-y border-[#1E232C] py-3 text-xs"
      >
        <div className="flex items-baseline justify-between gap-3">
          <dt className="text-[#8B94A3]">Emergency Indicator</dt>
          <dd className={`font-mono tabular-nums text-right ${indicatorTone}`}>
            {indicatorLabel}
          </dd>
        </div>
        <div className="flex flex-col gap-0.5">
          <dt className="text-[#8B94A3]">Current Alert Status</dt>
          <dd className={`leading-snug ${currentAlertTone}`}>{currentAlertStatusText}</dd>
        </div>
      </dl>

      {/* Volume Slider + Test Button */}
      <div className="mt-3.5 space-y-3">
        <div>
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="dashboard-buzzer-volume" className="text-[#A3ABB8]">
              Buzzer Volume
            </label>
            <span className="font-mono tabular-nums text-[#E5E7EB]">
              {Math.round(buzzerVolume * 100)}%
            </span>
          </div>
          <input
            id="dashboard-buzzer-volume"
            type="range"
            min={10}
            max={100}
            step={5}
            value={Math.round(buzzerVolume * 100)}
            onChange={(e) => onVolumeChange(Number(e.target.value) / 100)}
            className="industrial-slider mt-1.5 w-full"
          />
        </div>

        <button
          type="button"
          onClick={onTestBuzzer}
          disabled={isEmergencyActive}
          className={`inline-flex h-9 w-full items-center justify-center gap-2 rounded border px-3 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
            isTesting
              ? 'border-[#EAB308] bg-[#EAB308] text-[#0B0D10] hover:bg-[#FACC15]'
              : 'border-[#2E3542] bg-[#181C24] text-[#E5E7EB] hover:border-[#454F61] hover:text-white'
          }`}
        >
          <Bell className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{isTesting ? 'Stop Buzzer Test' : 'Test Buzzer'}</span>
        </button>

        {buzzerError && (
          <div
            role="alert"
            className="flex items-start gap-2 text-xs text-red-400"
          >
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{buzzerError}</span>
          </div>
        )}
      </div>
    </section>
  );
}
