import type { RefObject } from 'react';
import {
  AlertTriangle,
  Bell,
  BellOff,
  Camera,
  Loader2,
  Play,
  RefreshCw,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  AppSettings,
  BuzzerStatus,
  CameraDeviceInfo,
  CameraStatus,
  ImageQualityMetrics,
  ModelStatus,
  WarningLevel,
} from '../types/safety';
import { WARNING_MESSAGES } from '../types/safety';

interface CameraViewportProps {
  displayCanvasRef: RefObject<HTMLCanvasElement | null>;
  isMonitoring: boolean;
  cameraStatus: CameraStatus;
  cameraError: string | null;
  cameras: CameraDeviceInfo[];
  modelStatus: ModelStatus;
  modelError: string | null;
  warningLevel: WarningLevel;
  activeAlertMessage: string;
  imageQuality: ImageQualityMetrics;
  inferenceFps: number;
  isSpeaking: boolean;
  buzzerStatus: BuzzerStatus;
  buzzerClearRemainingSec: number;
  settings: AppSettings;
  onStartMonitoring: () => void;
  onStopMonitoring: () => void;
  onSwitchCamera: (deviceId: string) => void;
  onToggleMute: () => void;
  onToggleBuzzer: () => void;
  onRetryModel: () => void;
}

const CAMERA_STATUS_LABEL: Record<CameraStatus, string> = {
  connected: 'Connected',
  connecting: 'Connecting',
  disconnected: 'Standby',
  permission_denied: 'Denied',
  error: 'Error',
};

const MODEL_STATUS_LABEL: Record<ModelStatus, string> = {
  idle: 'Idle',
  loading: 'Loading model',
  ready: 'Model ready',
  error: 'Model error',
};

export function CameraViewport({
  displayCanvasRef,
  isMonitoring,
  cameraStatus,
  cameraError,
  cameras,
  modelStatus,
  modelError,
  warningLevel,
  activeAlertMessage,
  imageQuality,
  inferenceFps,
  isSpeaking,
  buzzerStatus,
  buzzerClearRemainingSec,
  settings,
  onStartMonitoring,
  onStopMonitoring,
  onSwitchCamera,
  onToggleMute,
  onToggleBuzzer,
  onRetryModel,
}: CameraViewportProps) {
  const isMuted = !settings.voiceEnabled || settings.alertSoundMode === 'muted';
  const isBuzzerSounding = buzzerStatus === 'active' || buzzerStatus === 'clearing';
  const isCriticalPriority = isMonitoring && (warningLevel === 'critical' || isBuzzerSounding);
  const showPoorVisibilityWarning =
    isMonitoring && (imageQuality.reliability === 'poor' || imageQuality.reliability === 'degraded');

  const outerFrameClass = !isMonitoring
    ? 'border-[#242933]'
    : isCriticalPriority
      ? 'border-[#DC2626]'
      : warningLevel === 'obstacle'
        ? 'border-[#D97706]'
        : 'border-[#242933]';

  const statusHeaderClass = !isMonitoring
    ? 'bg-[#12151A] border-[#222730] text-[#D5DAE2]'
    : isCriticalPriority
      ? 'bg-[#991B1B] border-[#B91C1C] text-white'
      : warningLevel === 'obstacle'
        ? 'bg-[#78350F] border-[#92400E] text-[#FEF3C7]'
        : 'bg-[#12151A] border-[#222730] text-[#F1F3F5]';

  return (
    <section
      aria-label="Forward Vehicle Camera Monitor"
      className={`overflow-hidden rounded border bg-[#12151A] transition-colors duration-150 ${outerFrameClass}`}
    >
      {/* Integrated Status & Alert Header */}
      <div
        role="status"
        aria-live="assertive"
        className={`flex flex-col gap-3 border-b px-4 py-3.5 transition-colors duration-150 sm:flex-row sm:items-center sm:justify-between ${statusHeaderClass}`}
      >
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs font-medium">
            <span
              className={
                !isMonitoring
                  ? 'text-[#8B94A3]'
                  : isCriticalPriority
                    ? 'font-semibold text-red-100'
                    : warningLevel === 'obstacle'
                      ? 'font-semibold text-amber-200'
                      : 'font-semibold text-emerald-400'
              }
            >
              {!isMonitoring
                ? 'Standby'
                : isCriticalPriority
                  ? 'Critical Priority'
                  : warningLevel === 'obstacle'
                    ? 'Obstacle Caution'
                    : 'Monitoring Active'}
            </span>

            {isBuzzerSounding && (
              <>
                <span aria-hidden="true" className="opacity-50">
                  ·
                </span>
                <span className="font-mono tabular-nums text-red-100">
                  {buzzerStatus === 'clearing'
                    ? `Buzzer clearing in ${buzzerClearRemainingSec.toFixed(1)}s`
                    : 'Emergency buzzer active'}
                </span>
              </>
            )}

            {isSpeaking && (
              <>
                <span aria-hidden="true" className="opacity-50">
                  ·
                </span>
                <span
                  className={`font-mono ${
                    isCriticalPriority ? 'text-red-100' : 'text-amber-300'
                  }`}
                >
                  Voice speaking
                </span>
              </>
            )}
          </div>

          {isCriticalPriority ? (
            <div className="mt-1">
              <p className="text-sm font-bold tracking-tight text-white sm:text-base">
                {WARNING_MESSAGES.CRITICAL_BANNER}
              </p>
              <p className="mt-0.5 text-xs text-red-100/90">
                {WARNING_MESSAGES.CRITICAL_HUMAN}
              </p>
            </div>
          ) : (
            <p className="mt-0.5 text-sm font-medium leading-snug">{activeAlertMessage}</p>
          )}
        </div>

        {/* Clean independent audio quick toggles */}
        <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
          <button
            type="button"
            onClick={onToggleBuzzer}
            aria-label={
              settings.buzzerEnabled ? 'Turn emergency buzzer off' : 'Turn emergency buzzer on'
            }
            className={`inline-flex h-8 items-center gap-1.5 rounded border px-3 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              isCriticalPriority
                ? 'border-white/25 bg-black/25 text-white hover:bg-black/40'
                : !settings.buzzerEnabled
                  ? 'border-[#2B313C] bg-[#0B0D10] text-[#7D8594] hover:text-[#D5DAE2]'
                  : 'border-[#2E3542] bg-[#181C24] text-[#E5E7EB] hover:border-[#434C5C]'
            }`}
          >
            {settings.buzzerEnabled ? (
              <Bell className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <BellOff className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{settings.buzzerEnabled ? 'Buzzer On' : 'Buzzer Off'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={isMuted ? 'Unmute voice warnings' : 'Mute voice warnings'}
            className={`inline-flex h-8 items-center gap-1.5 rounded border px-3 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              isCriticalPriority
                ? 'border-white/25 bg-black/25 text-white hover:bg-black/40'
                : isMuted
                  ? 'border-[#2B313C] bg-[#0B0D10] text-[#7D8594] hover:text-[#D5DAE2]'
                  : 'border-[#2E3542] bg-[#181C24] text-[#E5E7EB] hover:border-[#434C5C]'
            }`}
          >
            {isMuted ? (
              <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{isMuted ? 'Voice Off' : 'Voice On'}</span>
          </button>
        </div>
      </div>

      {/* Inline Optical Visibility Warning Strip (only when degraded or poor) */}
      {showPoorVisibilityWarning && imageQuality.warningReason && (
        <div
          role="alert"
          className={`flex items-center justify-between gap-3 border-b px-4 py-2 text-xs ${
            imageQuality.reliability === 'poor'
              ? 'border-[#9A3412] bg-[#431407] text-[#FFEDD5]'
              : 'border-[#453411] bg-[#241B0A] text-[#FDE68A]'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">
              <strong className="font-semibold">
                {imageQuality.reliability === 'poor'
                  ? 'Poor visibility: '
                  : 'Reduced clarity: '}
              </strong>
              {imageQuality.warningReason}
            </span>
          </div>
          <span className="font-mono tabular-nums shrink-0 opacity-90">
            Clarity {imageQuality.overallScore}%
          </span>
        </div>
      )}

      {/* 16:9 Live Camera Optical Stage */}
      <div className="relative aspect-video w-full flex items-center justify-center bg-[#07080A]">
        <canvas
          ref={displayCanvasRef}
          className={`h-full w-full object-contain ${isMonitoring ? 'block' : 'hidden'}`}
        />

        {!isMonitoring && (
          <div className="flex max-w-md flex-col items-center px-6 py-10 text-center">
            {modelStatus === 'error' && modelError ? (
              <>
                <AlertTriangle className="h-7 w-7 text-red-400" aria-hidden="true" />
                <h2 className="mt-3 text-base font-semibold text-[#F1F3F5]">
                  Detection Model Unavailable
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-[#8B94A3]">{modelError}</p>
                <button
                  type="button"
                  onClick={onRetryModel}
                  className="mt-5 inline-flex h-10 items-center gap-2 rounded bg-[#EAB308] px-4 text-xs font-semibold text-[#0B0D10] hover:bg-[#FACC15] transition-colors cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Retry Model Load</span>
                </button>
              </>
            ) : cameraError ? (
              <>
                <AlertTriangle className="h-7 w-7 text-red-400" aria-hidden="true" />
                <h2 className="mt-3 text-base font-semibold text-[#F1F3F5]">
                  {cameraStatus === 'permission_denied'
                    ? 'Camera Permission Required'
                    : 'Camera Feed Unavailable'}
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-[#8B94A3]">{cameraError}</p>
                <button
                  type="button"
                  onClick={onStartMonitoring}
                  className="mt-5 inline-flex h-10 items-center gap-2 rounded bg-[#EAB308] px-4 text-xs font-semibold text-[#0B0D10] hover:bg-[#FACC15] transition-colors cursor-pointer"
                >
                  <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                  <span>Retry Connection</span>
                </button>
              </>
            ) : cameraStatus === 'connecting' || modelStatus === 'loading' ? (
              <>
                <Loader2 className="h-7 w-7 animate-spin text-[#8B94A3]" aria-hidden="true" />
                <h2 className="mt-3 text-base font-semibold text-[#F1F3F5]">
                  {cameraStatus === 'connecting'
                    ? 'Connecting Camera Feed'
                    : 'Initializing Detection Model'}
                </h2>
                <p className="mt-1.5 text-xs text-[#8B94A3]">
                  {cameraStatus === 'connecting'
                    ? 'Approve webcam access in your browser prompt to begin.'
                    : 'Loading TensorFlow.js COCO-SSD locally inside your browser.'}
                </p>
              </>
            ) : (
              <>
                <Camera className="h-7 w-7 text-[#636B78]" aria-hidden="true" />
                <h2 className="mt-3 text-base font-semibold text-[#F1F3F5]">
                  Forward Camera Feed Standby
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-[#8B94A3]">
                  Start monitoring to enable live webcam analysis, human and obstacle detection,
                  spoken warnings, and the emergency hazard buzzer.
                </p>
                <button
                  type="button"
                  onClick={onStartMonitoring}
                  className="mt-5 inline-flex h-10 items-center gap-2 rounded bg-[#EAB308] px-5 text-xs font-semibold text-[#0B0D10] hover:bg-[#FACC15] transition-colors cursor-pointer"
                >
                  <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                  <span>Start Monitoring</span>
                </button>
              </>
            )}
          </div>
        )}
      </div>

      {/* Integrated Bottom Optical Controls & Telemetry Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#222730] bg-[#12151A] px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-2.5">
          {isMonitoring ? (
            <button
              type="button"
              onClick={onStopMonitoring}
              className="inline-flex h-8 items-center gap-1.5 rounded bg-[#DC2626] px-3 text-xs font-semibold text-white hover:bg-[#EF4444] transition-colors whitespace-nowrap cursor-pointer"
            >
              <Square className="h-3 w-3 fill-current" aria-hidden="true" />
              <span>Stop</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onStartMonitoring}
              disabled={modelStatus === 'loading'}
              className="inline-flex h-8 items-center gap-1.5 rounded bg-[#EAB308] px-3 text-xs font-semibold text-[#0B0D10] hover:bg-[#FACC15] disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Play className="h-3 w-3 fill-current" aria-hidden="true" />
              <span>Start</span>
            </button>
          )}

          <label htmlFor="quick-camera-select" className="sr-only">
            Select Camera
          </label>
          <select
            id="quick-camera-select"
            value={settings.selectedCameraId}
            onChange={(e) => onSwitchCamera(e.target.value)}
            className="h-8 max-w-[220px] truncate rounded border border-[#2A303C] bg-[#0B0D10] px-2.5 text-xs text-[#D5DAE2] hover:border-[#3E4756] cursor-pointer"
          >
            {cameras.length === 0 ? (
              <option value="">Default Webcam</option>
            ) : (
              cameras.map((cam) => (
                <option key={cam.deviceId} value={cam.deviceId}>
                  {cam.label}
                </option>
              ))
            )}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] tabular-nums text-[#8B94A3]">
          <span
            className={
              cameraStatus === 'connected'
                ? 'text-emerald-400'
                : cameraStatus === 'error' || cameraStatus === 'permission_denied'
                  ? 'text-red-400'
                  : 'text-[#8B94A3]'
            }
          >
            Camera: {CAMERA_STATUS_LABEL[cameraStatus]}
          </span>
          <span aria-hidden="true" className="text-[#3A4250]">
            /
          </span>
          <span className={modelStatus === 'error' ? 'text-red-400' : 'text-[#A3ABB8]'}>
            {MODEL_STATUS_LABEL[modelStatus]}
          </span>
          {isMonitoring && (
            <>
              <span aria-hidden="true" className="text-[#3A4250]">
                /
              </span>
              <span className="text-[#D5DAE2]">{inferenceFps.toFixed(1)} FPS</span>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
