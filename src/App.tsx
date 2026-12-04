import { useState } from 'react';
import type { ActiveTab, VisibilityMode } from './types/safety';
import { WARNING_MESSAGES } from './types/safety';
import { useSiteGuardEngine } from './hooks/useSiteGuardEngine';
import { Header } from './components/Header';
import { CameraViewport } from './components/CameraViewport';
import { MetricsOverview } from './components/MetricsOverview';
import { EmergencyBuzzerPanel } from './components/EmergencyBuzzerPanel';
import { VisibilitySimPanel } from './components/VisibilitySimPanel';
import { DetectionHistoryPanel } from './components/DetectionHistoryPanel';
import { SettingsPanel } from './components/SettingsPanel';
import { SafetyNotice } from './components/SafetyNotice';

const QUICK_VISIBILITY_MODES: { id: VisibilityMode; label: string }[] = [
  { id: 'normal', label: 'Normal' },
  { id: 'dusty', label: 'Dusty' },
  { id: 'foggy', label: 'Foggy / Smoky' },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('monitor');
  const engine = useSiteGuardEngine();

  const handleToggleMute = () => {
    const isCurrentlyMuted =
      !engine.settings.voiceEnabled || engine.settings.alertSoundMode === 'muted';
    if (isCurrentlyMuted) {
      engine.updateSettings({
        voiceEnabled: true,
        alertSoundMode:
          engine.settings.alertSoundMode === 'muted'
            ? 'voice_and_chime'
            : engine.settings.alertSoundMode,
      });
    } else {
      engine.updateSettings({ voiceEnabled: false });
    }
  };

  const handleToggleBuzzer = () => {
    engine.updateSettings({ buzzerEnabled: !engine.settings.buzzerEnabled });
  };

  const isBuzzerSounding =
    engine.buzzerStatus === 'active' || engine.buzzerStatus === 'clearing';
  const isCriticalPriority =
    engine.isMonitoring && (engine.warningLevel === 'critical' || isBuzzerSounding);

  return (
    <div className="flex min-h-screen flex-col bg-[#0B0D10] text-[#F1F3F5]">
      {/* Persistent hidden video source so webcam stream stays uninterrupted across tabs */}
      <video ref={engine.videoRef} playsInline muted className="hidden" />

      <Header
        activeTab={activeTab}
        onTabChange={setActiveTab}
        isMonitoring={engine.isMonitoring}
        modelStatus={engine.modelStatus}
        onStartMonitoring={engine.startMonitoring}
        onStopMonitoring={engine.stopMonitoring}
      />

      <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-6">
        {/* Background Live Alert Strip when viewing History or Settings */}
        {engine.isMonitoring && (activeTab === 'history' || activeTab === 'settings') && (
          <div
            role="status"
            aria-live="assertive"
            className={`mb-5 flex flex-wrap items-center justify-between gap-3 rounded border px-4 py-2.5 text-xs ${
              isCriticalPriority
                ? 'border-[#B91C1C] bg-[#991B1B] text-white'
                : engine.warningLevel === 'obstacle'
                  ? 'border-[#92400E] bg-[#78350F] text-[#FEF3C7]'
                  : 'border-[#242933] bg-[#12151A] text-[#D5DAE2]'
            }`}
          >
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="font-semibold">
                {isCriticalPriority
                  ? WARNING_MESSAGES.CRITICAL_BANNER
                  : engine.activeAlertMessage}
              </span>
              {isBuzzerSounding && (
                <span className="font-mono text-[11px] opacity-90">· Buzzer active</span>
              )}
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('monitor')}
              className="font-medium underline underline-offset-4 hover:opacity-80 whitespace-nowrap cursor-pointer"
            >
              Return to Camera
            </button>
          </div>
        )}

        {/* TAB 1: LIVE MONITOR DASHBOARD */}
        {activeTab === 'monitor' && (
          <div className="flex flex-col gap-6">
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
              {/* Primary Visual Stage: Camera + Inline Visibility Strip */}
              <div className="flex flex-col gap-4 lg:col-span-8">
                <CameraViewport
                  displayCanvasRef={engine.displayCanvasRef}
                  isMonitoring={engine.isMonitoring}
                  cameraStatus={engine.cameraStatus}
                  cameraError={engine.cameraError}
                  cameras={engine.cameras}
                  modelStatus={engine.modelStatus}
                  modelError={engine.modelError}
                  warningLevel={engine.warningLevel}
                  activeAlertMessage={engine.activeAlertMessage}
                  imageQuality={engine.imageQuality}
                  inferenceFps={engine.inferenceFps}
                  isSpeaking={engine.isSpeaking}
                  buzzerStatus={engine.buzzerStatus}
                  buzzerClearRemainingSec={engine.buzzerClearRemainingSec}
                  settings={engine.settings}
                  onStartMonitoring={engine.startMonitoring}
                  onStopMonitoring={engine.stopMonitoring}
                  onSwitchCamera={engine.switchCamera}
                  onToggleMute={handleToggleMute}
                  onToggleBuzzer={handleToggleBuzzer}
                  onRetryModel={engine.loadDetectionModel}
                />

                {/* Clean Inline Environmental Visibility Toolbar */}
                <div className="flex flex-wrap items-center justify-between gap-4 rounded border border-[#242933] bg-[#12151A] px-4 py-2.5">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="text-xs font-medium text-[#8B94A3]">
                      Visibility Simulation
                    </span>
                    <div className="inline-flex rounded border border-[#282E3A] bg-[#0B0D10] p-0.5">
                      {QUICK_VISIBILITY_MODES.map((mode) => {
                        const active = engine.settings.visibilityMode === mode.id;
                        return (
                          <button
                            key={mode.id}
                            type="button"
                            onClick={() => engine.updateSettings({ visibilityMode: mode.id })}
                            className={`rounded-sm px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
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

                  <div className="flex items-center gap-4">
                    {engine.settings.visibilityMode !== 'normal' && (
                      <div className="flex items-center gap-2.5">
                        <label htmlFor="inline-vis-slider" className="text-xs text-[#8B94A3]">
                          Level
                        </label>
                        <input
                          id="inline-vis-slider"
                          type="range"
                          min={15}
                          max={95}
                          value={engine.settings.visibilityLevel}
                          onChange={(e) =>
                            engine.updateSettings({ visibilityLevel: Number(e.target.value) })
                          }
                          className="industrial-slider w-24"
                        />
                        <span className="w-8 font-mono text-xs tabular-nums text-[#E5E7EB]">
                          {engine.settings.visibilityLevel}%
                        </span>
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => setActiveTab('visibility')}
                      className="text-xs font-medium text-[#A3ABB8] hover:text-[#F1F3F5] underline underline-offset-4 decoration-[#3A4250] transition-colors whitespace-nowrap cursor-pointer"
                    >
                      Optical Diagnostics
                    </button>
                  </div>
                </div>
              </div>

              {/* Unified Right Inspection Rail (Single container, hairline-divided) */}
              <aside className="overflow-hidden rounded border border-[#242933] bg-[#12151A] divide-y divide-[#20252E] lg:col-span-4">
                <EmergencyBuzzerPanel
                  buzzerEnabled={engine.settings.buzzerEnabled}
                  buzzerVolume={engine.settings.buzzerVolume}
                  buzzerStatus={engine.buzzerStatus}
                  buzzerClearRemainingSec={engine.buzzerClearRemainingSec}
                  buzzerError={engine.buzzerError}
                  isMonitoring={engine.isMonitoring}
                  warningLevel={engine.warningLevel}
                  onToggleBuzzer={handleToggleBuzzer}
                  onVolumeChange={(volume) => engine.updateSettings({ buzzerVolume: volume })}
                  onTestBuzzer={engine.triggerTestBuzzer}
                />

                <MetricsOverview
                  isMonitoring={engine.isMonitoring}
                  cameraStatus={engine.cameraStatus}
                  modelStatus={engine.modelStatus}
                  backendName={engine.backendName}
                  inferenceFps={engine.inferenceFps}
                  humanCount={engine.humanCount}
                  obstacleCount={engine.obstacleCount}
                  visibilityMode={engine.settings.visibilityMode}
                  visibilityLevel={engine.settings.visibilityLevel}
                  imageQuality={engine.imageQuality}
                  lastDetectedObject={engine.lastDetectedObject}
                  lastWarningMessage={engine.lastWarningMessage}
                  monitoringSeconds={engine.monitoringSeconds}
                  detections={engine.detections}
                />
              </aside>
            </div>

            {/* Compact Session Detection History Preview */}
            <DetectionHistoryPanel
              history={engine.history}
              onClearHistory={engine.clearHistory}
              compact
              onViewFullLog={() => setActiveTab('history')}
            />
          </div>
        )}

        {/* TAB 2: ENVIRONMENTAL VISIBILITY SIMULATION */}
        {activeTab === 'visibility' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
            <div className="lg:col-span-7">
              <CameraViewport
                displayCanvasRef={engine.displayCanvasRef}
                isMonitoring={engine.isMonitoring}
                cameraStatus={engine.cameraStatus}
                cameraError={engine.cameraError}
                cameras={engine.cameras}
                modelStatus={engine.modelStatus}
                modelError={engine.modelError}
                warningLevel={engine.warningLevel}
                activeAlertMessage={engine.activeAlertMessage}
                imageQuality={engine.imageQuality}
                inferenceFps={engine.inferenceFps}
                isSpeaking={engine.isSpeaking}
                buzzerStatus={engine.buzzerStatus}
                buzzerClearRemainingSec={engine.buzzerClearRemainingSec}
                settings={engine.settings}
                onStartMonitoring={engine.startMonitoring}
                onStopMonitoring={engine.stopMonitoring}
                onSwitchCamera={engine.switchCamera}
                onToggleMute={handleToggleMute}
                onToggleBuzzer={handleToggleBuzzer}
                onRetryModel={engine.loadDetectionModel}
              />
            </div>

            <div className="lg:col-span-5">
              <VisibilitySimPanel
                visibilityMode={engine.settings.visibilityMode}
                visibilityLevel={engine.settings.visibilityLevel}
                imageQuality={engine.imageQuality}
                isMonitoring={engine.isMonitoring}
                onModeChange={(mode) => engine.updateSettings({ visibilityMode: mode })}
                onLevelChange={(level) => engine.updateSettings({ visibilityLevel: level })}
              />
            </div>
          </div>
        )}

        {/* TAB 3: FULL SESSION DETECTION LOG */}
        {activeTab === 'history' && (
          <div className="flex flex-col gap-4">
            <div>
              <h1 className="text-lg font-semibold text-[#F1F3F5]">Detection History</h1>
              <p className="mt-0.5 text-xs text-[#8B94A3]">
                Session audit log of detected humans, vehicles, and site obstacles.
              </p>
            </div>
            <DetectionHistoryPanel
              history={engine.history}
              onClearHistory={engine.clearHistory}
            />
          </div>
        )}

        {/* TAB 4: SETTINGS */}
        {activeTab === 'settings' && (
          <div className="flex flex-col gap-4">
            <div>
              <h1 className="text-lg font-semibold text-[#F1F3F5]">Settings</h1>
              <p className="mt-0.5 text-xs text-[#8B94A3]">
                Configure emergency buzzer, voice announcements, detection threshold, camera
                device, and visibility simulation.
              </p>
            </div>
            <SettingsPanel
              settings={engine.settings}
              cameras={engine.cameras}
              buzzerStatus={engine.buzzerStatus}
              buzzerError={engine.buzzerError}
              onUpdateSettings={engine.updateSettings}
              onSwitchCamera={engine.switchCamera}
              onRefreshCameras={engine.refreshCameras}
              onTestVoiceAlert={engine.testVoiceAlert}
              onTestBuzzer={engine.triggerTestBuzzer}
            />
          </div>
        )}
      </main>

      <SafetyNotice />
    </div>
  );
}
