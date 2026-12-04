import type {
  CameraStatus,
  ImageQualityMetrics,
  ModelStatus,
  TrackedDetection,
  VisibilityMode,
} from '../types/safety';

interface MetricsOverviewProps {
  isMonitoring: boolean;
  cameraStatus: CameraStatus;
  modelStatus: ModelStatus;
  backendName: string;
  inferenceFps: number;
  humanCount: number;
  obstacleCount: number;
  visibilityMode: VisibilityMode;
  visibilityLevel: number;
  imageQuality: ImageQualityMetrics;
  lastDetectedObject: { label: string; confidence: number; time: string } | null;
  lastWarningMessage: string;
  monitoringSeconds: number;
  detections: TrackedDetection[];
}

function formatDuration(totalSeconds: number): string {
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  return [hrs, mins, secs].map((n) => String(n).padStart(2, '0')).join(':');
}

const VISIBILITY_LABELS: Record<VisibilityMode, string> = {
  normal: 'Normal',
  dusty: 'Dusty',
  foggy: 'Foggy / Smoky',
};

const CAMERA_LABELS: Record<CameraStatus, string> = {
  connected: 'Connected',
  connecting: 'Connecting',
  disconnected: 'Disconnected',
  permission_denied: 'Permission denied',
  error: 'Error',
};

export function MetricsOverview({
  isMonitoring,
  cameraStatus,
  modelStatus,
  backendName,
  inferenceFps,
  humanCount,
  obstacleCount,
  visibilityMode,
  visibilityLevel,
  imageQuality,
  lastDetectedObject,
  lastWarningMessage,
  monitoringSeconds,
  detections,
}: MetricsOverviewProps) {
  const aiStatusText = !isMonitoring
    ? modelStatus === 'ready'
      ? 'Standby'
      : modelStatus === 'loading'
        ? 'Loading'
        : modelStatus === 'error'
          ? 'Error'
          : 'Idle'
    : 'Active';

  return (
    <div aria-label="Safety Monitoring Telemetry" className="divide-y divide-[#20252E]">
      {/* Primary Detection Counters */}
      <div className="grid grid-cols-2 divide-x divide-[#20252E]">
        <div className="p-4">
          <div className="text-xs text-[#8B94A3]">Humans in View</div>
          <div
            className={`mt-1 font-mono text-2xl font-semibold tabular-nums ${
              humanCount > 0 ? 'text-red-400' : 'text-[#F1F3F5]'
            }`}
          >
            {humanCount}
          </div>
        </div>

        <div className="p-4">
          <div className="text-xs text-[#8B94A3]">Other Obstacles</div>
          <div
            className={`mt-1 font-mono text-2xl font-semibold tabular-nums ${
              obstacleCount > 0 ? 'text-amber-400' : 'text-[#F1F3F5]'
            }`}
          >
            {obstacleCount}
          </div>
        </div>
      </div>

      {/* Operational Diagnostics Grid */}
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3.5 p-4 text-xs">
        <div>
          <dt className="text-[#8B94A3]">AI Detection</dt>
          <dd
            className={`mt-0.5 font-medium ${
              isMonitoring
                ? 'text-emerald-400'
                : modelStatus === 'error'
                  ? 'text-red-400'
                  : 'text-[#E5E7EB]'
            }`}
          >
            {aiStatusText}
            {isMonitoring && (
              <span className="ml-1.5 font-mono text-[11px] text-[#7D8594] tabular-nums">
                {inferenceFps.toFixed(1)} fps · {(backendName || 'webgl').toUpperCase()}
              </span>
            )}
          </dd>
        </div>

        <div>
          <dt className="text-[#8B94A3]">Duration</dt>
          <dd className="mt-0.5 font-mono font-medium tabular-nums text-[#E5E7EB]">
            {formatDuration(monitoringSeconds)}
          </dd>
        </div>

        <div>
          <dt className="text-[#8B94A3]">Visibility Mode</dt>
          <dd
            className={`mt-0.5 font-medium ${
              visibilityMode === 'normal' ? 'text-[#E5E7EB]' : 'text-amber-400'
            }`}
          >
            {VISIBILITY_LABELS[visibilityMode]}
            <span className="ml-1.5 font-mono text-[11px] text-[#7D8594] tabular-nums">
              {visibilityMode === 'normal'
                ? isMonitoring
                  ? `${imageQuality.overallScore}%`
                  : ''
                : `${visibilityLevel}%`}
            </span>
          </dd>
        </div>

        <div>
          <dt className="text-[#8B94A3]">Camera</dt>
          <dd
            className={`mt-0.5 font-medium ${
              cameraStatus === 'connected'
                ? 'text-emerald-400'
                : cameraStatus === 'error' || cameraStatus === 'permission_denied'
                  ? 'text-red-400'
                  : 'text-[#E5E7EB]'
            }`}
          >
            {CAMERA_LABELS[cameraStatus]}
          </dd>
        </div>
      </dl>

      {/* Last Detected Object & Last Warning */}
      <dl className="space-y-3 p-4 text-xs">
        <div>
          <div className="flex items-center justify-between text-[#8B94A3]">
            <dt>Last Detected Object</dt>
            {lastDetectedObject && (
              <span className="font-mono tabular-nums text-[#636B78]">
                {lastDetectedObject.time}
              </span>
            )}
          </div>
          <dd className="mt-0.5 flex items-baseline justify-between gap-2 text-[#E5E7EB]">
            {lastDetectedObject ? (
              <>
                <span className="font-medium truncate">{lastDetectedObject.label}</span>
                <span className="font-mono tabular-nums text-[#A3ABB8] shrink-0">
                  {lastDetectedObject.confidence}%
                </span>
              </>
            ) : (
              <span className="text-[#636B78]">None recorded</span>
            )}
          </dd>
        </div>

        <div>
          <dt className="text-[#8B94A3]">Last Warning</dt>
          <dd className="mt-0.5 leading-snug text-[#D5DAE2]">{lastWarningMessage}</dd>
        </div>
      </dl>

      {/* Active Objects in Current Frame */}
      <div className="p-4">
        <div className="flex items-center justify-between text-xs">
          <h3 className="font-semibold text-[#A3ABB8]">Objects in Frame</h3>
          <span className="font-mono tabular-nums text-[#7D8594]">{detections.length}</span>
        </div>

        {detections.length === 0 ? (
          <p className="mt-2.5 text-xs text-[#636B78]">
            {isMonitoring
              ? 'No objects above threshold in view.'
              : 'Start monitoring to track live detections.'}
          </p>
        ) : (
          <ul className="mt-2.5 space-y-2">
            {detections.map((item) => {
              const pct = Math.round(item.score * 100);
              const isHuman = item.category === 'human';
              return (
                <li
                  key={item.trackId}
                  className="flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0 truncate">
                    <span className={isHuman ? 'font-semibold text-red-400' : 'text-[#E5E7EB]'}>
                      {item.displayLabel}
                    </span>
                    <span className="ml-1.5 font-mono text-[11px] text-[#636B78]">
                      #{item.trackId}
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5 shrink-0">
                    <div className="h-1 w-14 overflow-hidden bg-[#222730]">
                      <div
                        className={`h-full transition-all duration-150 ${
                          isHuman ? 'bg-red-500' : 'bg-[#D97706]'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="w-8 text-right font-mono tabular-nums text-[#D5DAE2]">
                      {pct}%
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
