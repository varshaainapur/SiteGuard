import { AlertTriangle, Bell, RefreshCw, Volume2 } from 'lucide-react';
import type {
  AlertSoundMode,
  AppSettings,
  BuzzerStatus,
  CameraDeviceInfo,
  VisibilityMode,
} from '../types/safety';

interface SettingsPanelProps {
  settings: AppSettings;
  cameras: CameraDeviceInfo[];
  buzzerStatus: BuzzerStatus;
  buzzerError: string | null;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onSwitchCamera: (deviceId: string) => void;
  onRefreshCameras: () => void;
  onTestVoiceAlert: () => void;
  onTestBuzzer: () => void;
}

const SOUND_MODES: { id: AlertSoundMode; label: string }[] = [
  { id: 'voice_and_chime', label: 'Voice + Chime' },
  { id: 'voice_only', label: 'Voice Only' },
  { id: 'chime_only', label: 'Chime Only' },
  { id: 'muted', label: 'Muted' },
];

const VISIBILITY_OPTIONS: { id: VisibilityMode; label: string }[] = [
  { id: 'normal', label: 'Normal' },
  { id: 'dusty', label: 'Dusty' },
  { id: 'foggy', label: 'Foggy / Smoky' },
];

export function SettingsPanel({
  settings,
  cameras,
  buzzerStatus,
  buzzerError,
  onUpdateSettings,
  onSwitchCamera,
  onRefreshCameras,
  onTestVoiceAlert,
  onTestBuzzer,
}: SettingsPanelProps) {
  const isEmergencyActive = buzzerStatus === 'active' || buzzerStatus === 'clearing';
  const isBuzzerTesting = buzzerStatus === 'testing';

  return (
    <section
      aria-label="System Settings"
      className="grid grid-cols-1 gap-6 lg:grid-cols-2"
    >
      {/* Left Column: Audio & Alert Systems */}
      <div className="overflow-hidden rounded border border-[#242933] bg-[#12151A] divide-y divide-[#20252E]">
        <div className="px-5 py-4">
          <h2 className="text-sm font-semibold text-[#F1F3F5]">
            Emergency Buzzer & Voice Alerts
          </h2>
          <p className="mt-0.5 text-xs text-[#8B94A3]">
            Independent Web Audio hazard buzzer for human detection and browser speech warnings.
          </p>
        </div>

        {/* Emergency Buzzer Toggle + Sliders */}
        <div className="space-y-5 p-5">
          <div className="flex items-center justify-between gap-4">
            <div>
              <div className="text-xs font-semibold text-[#F1F3F5]">Emergency Buzzer</div>
              <p className="mt-0.5 text-xs text-[#8B94A3]">
                Repeating electronic buzzer when a human is detected. Operates independently of
                voice settings.
              </p>
            </div>
            <div className="inline-flex rounded border border-[#282E3A] bg-[#0B0D10] p-0.5 shrink-0">
              <button
                type="button"
                aria-pressed={settings.buzzerEnabled}
                onClick={() => onUpdateSettings({ buzzerEnabled: true })}
                className={`rounded-sm px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                  settings.buzzerEnabled
                    ? 'bg-[#232936] text-[#F1F3F5]'
                    : 'text-[#6B7280] hover:text-[#A3ABB8]'
                }`}
              >
                On
              </button>
              <button
                type="button"
                aria-pressed={!settings.buzzerEnabled}
                onClick={() => onUpdateSettings({ buzzerEnabled: false })}
                className={`rounded-sm px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                  !settings.buzzerEnabled
                    ? 'bg-[#232936] text-[#F1F3F5]'
                    : 'text-[#6B7280] hover:text-[#A3ABB8]'
                }`}
              >
                Off
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="settings-buzzer-volume" className="text-[#D5DAE2]">
                  Buzzer Volume
                </label>
                <span className="font-mono tabular-nums text-[#F1F3F5]">
                  {Math.round(settings.buzzerVolume * 100)}%
                </span>
              </div>
              <input
                id="settings-buzzer-volume"
                type="range"
                min={10}
                max={100}
                step={5}
                value={Math.round(settings.buzzerVolume * 100)}
                onChange={(e) =>
                  onUpdateSettings({ buzzerVolume: Number(e.target.value) / 100 })
                }
                className="industrial-slider mt-2 w-full"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="settings-buzzer-delay" className="text-[#D5DAE2]">
                  Clear Hold Delay
                </label>
                <span className="font-mono tabular-nums text-[#F1F3F5]">
                  {settings.buzzerClearDelaySec.toFixed(1)}s
                </span>
              </div>
              <input
                id="settings-buzzer-delay"
                type="range"
                min={0.5}
                max={5.0}
                step={0.5}
                value={settings.buzzerClearDelaySec}
                onChange={(e) =>
                  onUpdateSettings({ buzzerClearDelaySec: Number(e.target.value) })
                }
                className="industrial-slider mt-2 w-full"
              />
            </div>
          </div>

          {buzzerError && (
            <div role="alert" className="flex items-start gap-2 text-xs text-red-400">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{buzzerError}</span>
            </div>
          )}
        </div>

        {/* Voice Assistance Settings */}
        <div className="space-y-5 p-5">
          <div className="flex items-center justify-between gap-4">
            <div>
              <div className="text-xs font-semibold text-[#F1F3F5]">Voice Assistance</div>
              <p className="mt-0.5 text-xs text-[#8B94A3]">
                Speak warnings using browser text-to-speech when humans or obstacles are detected.
              </p>
            </div>
            <div className="inline-flex rounded border border-[#282E3A] bg-[#0B0D10] p-0.5 shrink-0">
              <button
                type="button"
                aria-pressed={settings.voiceEnabled}
                onClick={() => onUpdateSettings({ voiceEnabled: true })}
                className={`rounded-sm px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                  settings.voiceEnabled
                    ? 'bg-[#232936] text-[#F1F3F5]'
                    : 'text-[#6B7280] hover:text-[#A3ABB8]'
                }`}
              >
                On
              </button>
              <button
                type="button"
                aria-pressed={!settings.voiceEnabled}
                onClick={() => onUpdateSettings({ voiceEnabled: false })}
                className={`rounded-sm px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                  !settings.voiceEnabled
                    ? 'bg-[#232936] text-[#F1F3F5]'
                    : 'text-[#6B7280] hover:text-[#A3ABB8]'
                }`}
              >
                Off
              </button>
            </div>
          </div>

          <div>
            <div className="text-xs text-[#D5DAE2]">Voice & Chime Mode</div>
            <div className="mt-2 grid grid-cols-2 gap-1 rounded border border-[#282E3A] bg-[#0B0D10] p-0.5 sm:grid-cols-4">
              {SOUND_MODES.map((mode) => {
                const active = settings.alertSoundMode === mode.id;
                return (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() =>
                      onUpdateSettings({
                        alertSoundMode: mode.id,
                        voiceEnabled: mode.id !== 'muted',
                      })
                    }
                    className={`h-8 rounded-sm px-2 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-[#232936] text-[#F1F3F5]'
                        : 'text-[#8B94A3] hover:text-[#D5DAE2]'
                    }`}
                  >
                    {mode.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="cooldown-slider" className="text-[#D5DAE2]">
                  Voice Repeat Cooldown
                </label>
                <span className="font-mono tabular-nums text-[#F1F3F5]">
                  {settings.warningCooldownSec}s
                </span>
              </div>
              <input
                id="cooldown-slider"
                type="range"
                min={3}
                max={15}
                step={1}
                value={settings.warningCooldownSec}
                onChange={(e) =>
                  onUpdateSettings({ warningCooldownSec: Number(e.target.value) })
                }
                className="industrial-slider mt-2 w-full"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="speech-rate-slider" className="text-[#D5DAE2]">
                  Speech Speed
                </label>
                <span className="font-mono tabular-nums text-[#F1F3F5]">
                  {settings.speechRate.toFixed(2)}x
                </span>
              </div>
              <input
                id="speech-rate-slider"
                type="range"
                min={0.85}
                max={1.3}
                step={0.05}
                value={settings.speechRate}
                onChange={(e) => onUpdateSettings({ speechRate: Number(e.target.value) })}
                className="industrial-slider mt-2 w-full"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={onTestBuzzer}
              disabled={isEmergencyActive}
              className={`inline-flex h-9 items-center gap-2 rounded border px-3.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                isBuzzerTesting
                  ? 'border-[#EAB308] bg-[#EAB308] text-[#0B0D10]'
                  : 'border-[#2E3542] bg-[#181C24] text-[#E5E7EB] hover:border-[#454F61]'
              }`}
            >
              <Bell className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isBuzzerTesting ? 'Stop Buzzer Test' : 'Test Buzzer'}</span>
            </button>

            <button
              type="button"
              onClick={onTestVoiceAlert}
              className="inline-flex h-9 items-center gap-2 rounded border border-[#2E3542] bg-[#181C24] px-3.5 text-xs font-semibold text-[#E5E7EB] hover:border-[#454F61] transition-colors whitespace-nowrap cursor-pointer"
            >
              <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Test Voice Warning</span>
            </button>
          </div>
        </div>
      </div>

      {/* Right Column: Vision, Camera & Visibility */}
      <div className="overflow-hidden rounded border border-[#242933] bg-[#12151A] divide-y divide-[#20252E]">
        <div className="px-5 py-4">
          <h2 className="text-sm font-semibold text-[#F1F3F5]">
            Detection, Camera & Visibility
          </h2>
          <p className="mt-0.5 text-xs text-[#8B94A3]">
            Configure detection sensitivity, active camera device, and environmental simulation.
          </p>
        </div>

        {/* Confidence Threshold */}
        <div className="p-5">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="confidence-slider" className="font-semibold text-[#F1F3F5]">
              Detection Confidence Threshold
            </label>
            <span className="font-mono font-medium tabular-nums text-[#F1F3F5]">
              {Math.round(settings.confidenceThreshold * 100)}%
            </span>
          </div>
          <p className="mt-1 text-xs text-[#8B94A3]">
            Lower values detect fainter targets in dust or fog; higher values reduce false
            positives.
          </p>
          <input
            id="confidence-slider"
            type="range"
            min={25}
            max={85}
            step={5}
            value={Math.round(settings.confidenceThreshold * 100)}
            onChange={(e) =>
              onUpdateSettings({ confidenceThreshold: Number(e.target.value) / 100 })
            }
            className="industrial-slider mt-3 w-full"
          />
          <div className="mt-1 flex justify-between font-mono text-[11px] tabular-nums text-[#636B78]">
            <span>25% Sensitive</span>
            <span>45% Balanced</span>
            <span>85% Strict</span>
          </div>
        </div>

        {/* Camera Selection */}
        <div className="p-5">
          <label htmlFor="settings-camera-select" className="text-xs font-semibold text-[#F1F3F5]">
            Camera Input Device
          </label>
          <div className="mt-2.5 flex flex-wrap items-center gap-2.5">
            <select
              id="settings-camera-select"
              value={settings.selectedCameraId}
              onChange={(e) => onSwitchCamera(e.target.value)}
              className="h-9 flex-1 min-w-[200px] rounded border border-[#2A303C] bg-[#0B0D10] px-3 text-xs text-[#F1F3F5] hover:border-[#424B5C] cursor-pointer"
            >
              {cameras.length === 0 ? (
                <option value="">Default System Camera</option>
              ) : (
                cameras.map((cam) => (
                  <option key={cam.deviceId} value={cam.deviceId}>
                    {cam.label}
                  </option>
                ))
              )}
            </select>
            <button
              type="button"
              onClick={onRefreshCameras}
              className="inline-flex h-9 items-center gap-1.5 rounded border border-[#2A303C] bg-[#0B0D10] px-3 text-xs font-medium text-[#D5DAE2] hover:border-[#424B5C] transition-colors whitespace-nowrap cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* Environmental Simulation Controls */}
        <div className="p-5">
          <div className="text-xs font-semibold text-[#F1F3F5]">
            Environmental Visibility Mode
          </div>
          <div className="mt-2.5 grid grid-cols-3 rounded border border-[#282E3A] bg-[#0B0D10] p-0.5">
            {VISIBILITY_OPTIONS.map((opt) => {
              const active = settings.visibilityMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onUpdateSettings({ visibilityMode: opt.id })}
                  className={`h-8 rounded-sm px-2 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-[#232936] text-[#F1F3F5]'
                      : 'text-[#8B94A3] hover:text-[#D5DAE2]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {settings.visibilityMode !== 'normal' && (
            <div className="mt-4">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="settings-vis-level" className="text-[#8B94A3]">
                  Simulated Visibility Level
                </label>
                <span className="font-mono tabular-nums text-[#F1F3F5]">
                  {settings.visibilityLevel}%
                </span>
              </div>
              <input
                id="settings-vis-level"
                type="range"
                min={15}
                max={95}
                step={1}
                value={settings.visibilityLevel}
                onChange={(e) =>
                  onUpdateSettings({ visibilityLevel: Number(e.target.value) })
                }
                className="industrial-slider mt-2 w-full"
              />
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
