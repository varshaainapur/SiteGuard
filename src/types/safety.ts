export type DetectionCategory = 'human' | 'vehicle' | 'obstacle';

export type WarningLevel = 'critical' | 'obstacle' | 'clear';

export type VisibilityMode = 'normal' | 'dusty' | 'foggy';

export type AlertSoundMode = 'voice_and_chime' | 'voice_only' | 'chime_only' | 'muted';

export type CameraStatus =
  | 'disconnected'
  | 'connecting'
  | 'connected'
  | 'permission_denied'
  | 'error';

export type ModelStatus = 'idle' | 'loading' | 'ready' | 'error';

export type ImageReliability = 'reliable' | 'degraded' | 'poor';

export interface RawDetection {
  class: string;
  score: number;
  bbox: [number, number, number, number]; // [x, y, width, height]
}

export interface TrackedDetection {
  trackId: number;
  className: string;
  displayLabel: string;
  category: DetectionCategory;
  score: number;
  bbox: [number, number, number, number];
  framesVisible: number;
  lastSeenAt: number;
}

export interface ImageQualityMetrics {
  brightness: number; // 0 - 100
  contrast: number; // 0 - 100
  sharpness: number; // 0 - 100
  overallScore: number; // 0 - 100
  reliability: ImageReliability;
  warningReason: string | null;
}

export interface DetectionHistoryEntry {
  id: string;
  timestamp: number;
  timeFormatted: string;
  objectLabel: string;
  rawClass: string;
  trackId: number;
  confidence: number; // 0 - 100
  warningLevel: 'critical' | 'obstacle';
  alertMessage: string;
  visibilityMode: VisibilityMode;
}

export interface CameraDeviceInfo {
  deviceId: string;
  label: string;
}

export type BuzzerStatus = 'disabled' | 'standby' | 'active' | 'clearing' | 'testing';

export interface AppSettings {
  voiceEnabled: boolean;
  alertSoundMode: AlertSoundMode;
  confidenceThreshold: number; // 0.25 - 0.85
  speechRate: number; // 0.85 - 1.3
  warningCooldownSec: number; // 3 - 15
  buzzerEnabled: boolean;
  buzzerVolume: number; // 0.1 - 1.0
  buzzerClearDelaySec: number; // 0.5 - 5.0
  visibilityMode: VisibilityMode;
  visibilityLevel: number; // 15 - 100 (100 = clearest, 15 = densest haze/dust)
  selectedCameraId: string;
}

export type ActiveTab = 'monitor' | 'visibility' | 'history' | 'settings';

export const WARNING_MESSAGES = {
  CRITICAL_BANNER: 'CRITICAL ALERT: HUMAN DETECTED – STOP AND CHECK.',
  CRITICAL_HUMAN: 'Warning! Human detected ahead. Stop and check the surroundings.',
  OBSTACLE_AHEAD: 'Caution! Obstacle detected ahead.',
  CLEAR_VIEW: 'Monitoring active. No obstacles detected in the current camera view.',
  STANDBY: 'Monitoring inactive. Start monitoring to begin live camera analysis.',
  POOR_VISIBILITY:
    'Low visibility detected. Image quality may be insufficient for reliable detection.',
} as const;

export const DEFAULT_SETTINGS: AppSettings = {
  voiceEnabled: true,
  alertSoundMode: 'voice_and_chime',
  confidenceThreshold: 0.45,
  speechRate: 1.05,
  warningCooldownSec: 6,
  buzzerEnabled: true,
  buzzerVolume: 0.85,
  buzzerClearDelaySec: 2.0,
  visibilityMode: 'normal',
  visibilityLevel: 55,
  selectedCameraId: '',
};
