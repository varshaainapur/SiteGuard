import { useCallback, useEffect, useRef, useState } from 'react';
import type * as cocoSsdTypes from '@tensorflow-models/coco-ssd';
import type {
  AppSettings,
  BuzzerStatus,
  CameraDeviceInfo,
  CameraStatus,
  DetectionHistoryEntry,
  ImageQualityMetrics,
  ModelStatus,
  RawDetection,
  TrackedDetection,
  WarningLevel,
} from '../types/safety';
import { DEFAULT_SETTINGS, WARNING_MESSAGES } from '../types/safety';
import { ObjectTracker } from '../utils/objectTracker';
import { analyzeImageQuality, renderSimulatedFrame } from '../utils/visibilityProcessor';
import { VoiceAlertController } from '../utils/voiceAlert';
import { EmergencyBuzzerController } from '../utils/emergencyBuzzer';
import { drawDetectionsOverlay } from '../utils/canvasOverlay';

const INITIAL_IMAGE_QUALITY: ImageQualityMetrics = {
  brightness: 0,
  contrast: 0,
  sharpness: 0,
  overallScore: 0,
  reliability: 'reliable',
  warningReason: null,
};

function formatClockTime(ts: number): string {
  return new Date(ts).toLocaleTimeString([], {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function useSiteGuardEngine() {
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [isMonitoring, setIsMonitoring] = useState(false);
  const [cameraStatus, setCameraStatus] = useState<CameraStatus>('disconnected');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameras, setCameras] = useState<CameraDeviceInfo[]>([]);

  const [modelStatus, setModelStatus] = useState<ModelStatus>('idle');
  const [modelError, setModelError] = useState<string | null>(null);
  const [backendName, setBackendName] = useState<string>('');

  const [detections, setDetections] = useState<TrackedDetection[]>([]);
  const [warningLevel, setWarningLevel] = useState<WarningLevel>('clear');
  const [activeAlertMessage, setActiveAlertMessage] = useState<string>(WARNING_MESSAGES.STANDBY);
  const [lastWarningMessage, setLastWarningMessage] = useState<string>('None recorded yet');
  const [lastDetectedObject, setLastDetectedObject] = useState<{
    label: string;
    confidence: number;
    time: string;
  } | null>(null);

  const [imageQuality, setImageQuality] = useState<ImageQualityMetrics>(INITIAL_IMAGE_QUALITY);
  const [history, setHistory] = useState<DetectionHistoryEntry[]>([]);
  const [monitoringSeconds, setMonitoringSeconds] = useState(0);
  const [inferenceFps, setInferenceFps] = useState(0);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [buzzerStatus, setBuzzerStatus] = useState<BuzzerStatus>('standby');
  const [buzzerClearRemainingSec, setBuzzerClearRemainingSec] = useState(0);
  const [buzzerError, setBuzzerError] = useState<string | null>(null);

  // Refs for DOM elements & mutable loop state
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const displayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const processingCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const modelRef = useRef<cocoSsdTypes.ObjectDetection | null>(null);
  const trackerRef = useRef<ObjectTracker>(new ObjectTracker());
  const voiceRef = useRef<VoiceAlertController>(new VoiceAlertController());
  const buzzerRef = useRef<EmergencyBuzzerController>(new EmergencyBuzzerController());
  const latestDetectionsRef = useRef<TrackedDetection[]>([]);
  const settingsRef = useRef<AppSettings>(settings);
  const isMonitoringRef = useRef<boolean>(false);
  const rafIdRef = useRef<number | null>(null);
  const inferenceBusyRef = useRef<boolean>(false);
  const lastInferenceAtRef = useRef<number>(0);
  const lastQualityCheckAtRef = useRef<number>(0);
  const lastLoggedByTrackRef = useRef<Map<number, number>>(new Map());

  // Subscribe to emergency buzzer state updates
  useEffect(() => {
    const buzzer = buzzerRef.current;
    buzzer.setListener((snapshot) => {
      setBuzzerStatus(snapshot.status);
      setBuzzerClearRemainingSec(snapshot.clearRemainingSec);
      setBuzzerError(snapshot.error);
    });
    return () => {
      buzzer.setListener(null);
    };
  }, []);

  // Sync refs & audio controllers with React state
  useEffect(() => {
    settingsRef.current = settings;
    if (!settings.voiceEnabled || settings.alertSoundMode === 'muted') {
      voiceRef.current.stopSpeech();
      setIsSpeaking(false);
    }
    buzzerRef.current.configure({
      enabled: settings.buzzerEnabled,
      volume: settings.buzzerVolume,
      clearDelaySec: settings.buzzerClearDelaySec,
    });
  }, [settings]);

  // Coordinate buzzer volume gently while voice synthesis is speaking
  useEffect(() => {
    buzzerRef.current.setVoiceSpeaking(isSpeaking);
  }, [isSpeaking]);

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    if (
      patch.buzzerEnabled !== undefined ||
      patch.buzzerVolume !== undefined ||
      patch.buzzerClearDelaySec !== undefined
    ) {
      buzzerRef.current.unlockAudio();
    }
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  // Load TensorFlow.js + COCO-SSD real-time model client-side
  const loadDetectionModel = useCallback(async (): Promise<cocoSsdTypes.ObjectDetection | null> => {
    if (modelRef.current) {
      setModelStatus('ready');
      return modelRef.current;
    }

    setModelStatus('loading');
    setModelError(null);

    try {
      const [tf, cocoSsd] = await Promise.all([
        import('@tensorflow/tfjs'),
        import('@tensorflow-models/coco-ssd'),
      ]);

      try {
        await tf.setBackend('webgl');
      } catch {
        await tf.setBackend('cpu');
      }
      await tf.ready();
      setBackendName(tf.getBackend() || 'webgl');

      const loaded = await cocoSsd.load({
        base: 'lite_mobilenet_v2',
      });

      modelRef.current = loaded;
      setModelStatus('ready');
      return loaded;
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Failed to load client-side COCO-SSD object detection model.';
      setModelStatus('error');
      setModelError(
        `Unable to load the AI object detection model (${msg}). Check your internet connection to download model weights and retry.`
      );
      return null;
    }
  }, []);

  // Preload AI model on initial mount so monitoring starts fast
  useEffect(() => {
    void loadDetectionModel();
  }, [loadDetectionModel]);

  // Enumerate available camera devices
  const refreshCameras = useCallback(async () => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) {
      return [];
    }
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const videoInputs = devices
        .filter((d) => d.kind === 'videoinput')
        .map((d, index) => ({
          deviceId: d.deviceId,
          label: d.label || `Camera ${index + 1}`,
        }));
      setCameras(videoInputs);
      setSettings((prev) => {
        if (!prev.selectedCameraId && videoInputs.length > 0) {
          return { ...prev, selectedCameraId: videoInputs[0].deviceId };
        }
        return prev;
      });
      return videoInputs;
    } catch {
      return [];
    }
  }, []);

  useEffect(() => {
    void refreshCameras();
    const handleDeviceChange = () => {
      void refreshCameras();
    };
    navigator.mediaDevices?.addEventListener?.('devicechange', handleDeviceChange);
    return () => {
      navigator.mediaDevices?.removeEventListener?.('devicechange', handleDeviceChange);
    };
  }, [refreshCameras]);

  // Stop active webcam tracks cleanly
  const stopCameraStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => {
        t.onended = null;
        t.stop();
      });
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const stopMonitoring = useCallback(() => {
    isMonitoringRef.current = false;
    setIsMonitoring(false);
    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    stopCameraStream();
    voiceRef.current.reset();
    buzzerRef.current.stopAll();
    trackerRef.current.reset();
    latestDetectionsRef.current = [];
    lastLoggedByTrackRef.current.clear();

    setIsSpeaking(false);
    setDetections([]);
    setWarningLevel('clear');
    setActiveAlertMessage(WARNING_MESSAGES.STANDBY);
    setCameraStatus('disconnected');
    setInferenceFps(0);
    setImageQuality(INITIAL_IMAGE_QUALITY);
  }, [stopCameraStream]);

  // Main requestAnimationFrame loop: renders simulated camera frame at full smoothness,
  // draws latest real detections, and schedules throttled COCO-SSD inference.
  const runMonitoringLoop = useCallback(() => {
    const step = (timestamp: number) => {
      if (!isMonitoringRef.current) return;

      const video = videoRef.current;
      const displayCanvas = displayCanvasRef.current;
      if (!processingCanvasRef.current) {
        processingCanvasRef.current = document.createElement('canvas');
      }
      const procCanvas = processingCanvasRef.current;
      const currentSettings = settingsRef.current;

      if (video && video.readyState >= 2) {
        const rendered = renderSimulatedFrame(
          video,
          procCanvas,
          currentSettings.visibilityMode,
          currentSettings.visibilityLevel,
          timestamp
        );

        if (rendered) {
          if (displayCanvas) {
            if (
              displayCanvas.width !== procCanvas.width ||
              displayCanvas.height !== procCanvas.height
            ) {
              displayCanvas.width = procCanvas.width;
              displayCanvas.height = procCanvas.height;
            }

            const displayCtx = displayCanvas.getContext('2d');
            if (displayCtx) {
              displayCtx.drawImage(procCanvas, 0, 0);
              drawDetectionsOverlay(
                displayCtx,
                displayCanvas.width,
                displayCanvas.height,
                latestDetectionsRef.current,
                currentSettings.visibilityMode,
                currentSettings.visibilityLevel
              );
            }
          }

          // Periodic optical image quality & visibility evaluation (~400ms)
          const now = Date.now();
          if (now - lastQualityCheckAtRef.current >= 400) {
            lastQualityCheckAtRef.current = now;
            const quality = analyzeImageQuality(
              procCanvas,
              currentSettings.visibilityMode,
              currentSettings.visibilityLevel
            );
            setImageQuality(quality);
          }

          // Throttled non-blocking COCO-SSD object detection (~120ms cadence)
          if (
            modelRef.current &&
            !inferenceBusyRef.current &&
            now - lastInferenceAtRef.current >= 120
          ) {
            inferenceBusyRef.current = true;
            const inferStart = performance.now();

            modelRef.current
              .detect(procCanvas, 12, currentSettings.confidenceThreshold)
              .then((predictions) => {
                if (!isMonitoringRef.current) return;

                const inferEnd = performance.now();
                const inferDuration = Math.max(16, inferEnd - inferStart);
                const effectiveInterval = Math.max(120, inferDuration);
                setInferenceFps(Math.round((1000 / effectiveInterval) * 10) / 10);

                const rawDetections: RawDetection[] = predictions
                  .filter((p) => p.score >= settingsRef.current.confidenceThreshold)
                  .map((p) => ({
                    class: p.class,
                    score: p.score,
                    bbox: p.bbox,
                  }));

                const detectNow = Date.now();
                const tracked = trackerRef.current.update(rawDetections, detectNow);
                latestDetectionsRef.current = tracked;
                setDetections(tracked);

                const humans = tracked.filter((t) => t.category === 'human');
                const obstacles = tracked.filter((t) => t.category !== 'human');
                const hasHuman = humans.length > 0;
                const hasObstacle = obstacles.length > 0;

                // Priority 1: Emergency human buzzer system (independent of voice system)
                buzzerRef.current.updateHumanDetection(hasHuman, detectNow);
                const buzzerPriorityActive = buzzerRef.current.isActiveOrHolding();

                // Priority 2: Voice announcements coordinated alongside emergency buzzer
                const alertResult = voiceRef.current.evaluate(
                  {
                    hasHuman,
                    hasObstacle,
                    buzzerPriorityActive,
                    now: detectNow,
                    voiceEnabled: settingsRef.current.voiceEnabled,
                    alertSoundMode: settingsRef.current.alertSoundMode,
                    speechRate: settingsRef.current.speechRate,
                    cooldownSec: settingsRef.current.warningCooldownSec,
                  },
                  (speaking) => setIsSpeaking(speaking)
                );

                setWarningLevel(alertResult.level);
                setActiveAlertMessage(alertResult.message);

                if (alertResult.triggered) {
                  setLastWarningMessage(alertResult.message);
                }

                // Update last detected object & log significant detection events
                if (tracked.length > 0) {
                  const primary = tracked[0]; // humans are sorted first, then highest confidence
                  setLastDetectedObject({
                    label: primary.displayLabel,
                    confidence: Math.round(primary.score * 100),
                    time: formatClockTime(detectNow),
                  });

                  const newEntries: DetectionHistoryEntry[] = [];
                  for (const item of tracked) {
                    const lastLogged = lastLoggedByTrackRef.current.get(item.trackId) ?? 0;
                    const logInterval = item.category === 'human' ? 5000 : 7500;
                    if (detectNow - lastLogged >= logInterval) {
                      lastLoggedByTrackRef.current.set(item.trackId, detectNow);
                      const isHuman = item.category === 'human';
                      newEntries.push({
                        id: `${detectNow}-${item.trackId}-${Math.random().toString(36).slice(2, 6)}`,
                        timestamp: detectNow,
                        timeFormatted: formatClockTime(detectNow),
                        objectLabel: item.displayLabel,
                        rawClass: item.className,
                        trackId: item.trackId,
                        confidence: Math.round(item.score * 100),
                        warningLevel: isHuman ? 'critical' : 'obstacle',
                        alertMessage: isHuman
                          ? WARNING_MESSAGES.CRITICAL_HUMAN
                          : WARNING_MESSAGES.OBSTACLE_AHEAD,
                        visibilityMode: settingsRef.current.visibilityMode,
                      });
                    }
                  }

                  if (newEntries.length > 0) {
                    setHistory((prev) => [...newEntries, ...prev].slice(0, 200));
                  }
                }
              })
              .catch(() => {
                // Ignore transient frame decode error while camera transitions
              })
              .finally(() => {
                lastInferenceAtRef.current = Date.now();
                inferenceBusyRef.current = false;
              });
          }
        }
      }

      rafIdRef.current = requestAnimationFrame(step);
    };

    rafIdRef.current = requestAnimationFrame(step);
  }, []);

  const connectCamera = useCallback(
    async (requestedDeviceId?: string): Promise<boolean> => {
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setCameraStatus('error');
        setCameraError(
          'Browser camera access is unavailable in this environment. Ensure you are running on HTTPS or localhost.'
        );
        return false;
      }

      setCameraStatus('connecting');
      setCameraError(null);
      stopCameraStream();

      const targetDeviceId = requestedDeviceId ?? settingsRef.current.selectedCameraId;

      const constraints: MediaStreamConstraints = {
        audio: false,
        video: targetDeviceId
          ? {
              deviceId: { exact: targetDeviceId },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            }
          : {
              facingMode: 'environment',
              width: { ideal: 1280 },
              height: { ideal: 720 },
            },
      };

      try {
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia(constraints);
        } catch (err) {
          // Fallback to default camera if specific deviceId/facingMode was overconstrained
          if (err instanceof DOMException && err.name === 'OverconstrainedError') {
            stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
          } else {
            throw err;
          }
        }

        streamRef.current = stream;

        // Detect sudden hardware disconnection while monitoring
        const [videoTrack] = stream.getVideoTracks();
        if (videoTrack) {
          const activeDeviceId = videoTrack.getSettings().deviceId;
          if (activeDeviceId) {
            setSettings((prev) =>
              prev.selectedCameraId === activeDeviceId
                ? prev
                : { ...prev, selectedCameraId: activeDeviceId }
            );
          }

          videoTrack.onended = () => {
            if (isMonitoringRef.current) {
              stopMonitoring();
              setCameraStatus('error');
              setCameraError(
                'Camera stream was disconnected unexpectedly. Reconnect your camera and restart monitoring.'
              );
            }
          };
        }

        const videoEl = videoRef.current;
        if (!videoEl) {
          throw new Error('Video element is not mounted.');
        }

        videoEl.srcObject = stream;
        await videoEl.play();

        setCameraStatus('connected');
        await refreshCameras();
        return true;
      } catch (err) {
        stopCameraStream();
        if (err instanceof DOMException) {
          if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
            setCameraStatus('permission_denied');
            setCameraError(
              'Camera permission was denied. Allow webcam access in your browser address bar settings and try again.'
            );
          } else if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
            setCameraStatus('error');
            setCameraError(
              'No webcam was detected on this device. Connect a camera and refresh camera devices.'
            );
          } else if (err.name === 'NotReadableError' || err.name === 'TrackStartError') {
            setCameraStatus('error');
            setCameraError(
              'The camera is currently in use by another application. Close other video apps and retry.'
            );
          } else {
            setCameraStatus('error');
            setCameraError(`Camera initialization error: ${err.message}`);
          }
        } else {
          setCameraStatus('error');
          setCameraError('Unable to access the camera feed.');
        }
        return false;
      }
    },
    [refreshCameras, stopCameraStream, stopMonitoring]
  );

  const startMonitoring = useCallback(async () => {
    // Unlock both audio subsystems inside direct user gesture (autoplay compliance)
    voiceRef.current.unlockAudio();
    buzzerRef.current.unlockAudio();

    const model = await loadDetectionModel();
    if (!model) {
      return;
    }

    const connected = await connectCamera();
    if (!connected) {
      return;
    }

    trackerRef.current.reset();
    voiceRef.current.reset();
    buzzerRef.current.stopAll();
    lastLoggedByTrackRef.current.clear();
    latestDetectionsRef.current = [];
    setMonitoringSeconds(0);
    setWarningLevel('clear');
    setActiveAlertMessage(WARNING_MESSAGES.CLEAR_VIEW);

    isMonitoringRef.current = true;
    setIsMonitoring(true);
    runMonitoringLoop();
  }, [connectCamera, loadDetectionModel, runMonitoringLoop]);

  const switchCamera = useCallback(
    async (deviceId: string) => {
      updateSettings({ selectedCameraId: deviceId });
      if (isMonitoringRef.current) {
        await connectCamera(deviceId);
      }
    },
    [connectCamera, updateSettings]
  );

  const clearHistory = useCallback(() => {
    setHistory([]);
    lastLoggedByTrackRef.current.clear();
  }, []);

  const testVoiceAlert = useCallback(() => {
    voiceRef.current.unlockAudio();
    const { alertSoundMode, speechRate } = settingsRef.current;
    if (alertSoundMode === 'voice_and_chime' || alertSoundMode === 'chime_only') {
      voiceRef.current.playAlertChime('critical');
    }
    if (alertSoundMode === 'voice_and_chime' || alertSoundMode === 'voice_only') {
      voiceRef.current.speakMessage(WARNING_MESSAGES.CRITICAL_HUMAN, {
        priority: 'critical',
        speechRate,
        onStateChange: (speaking) => setIsSpeaking(speaking),
      });
    }
  }, []);

  const triggerTestBuzzer = useCallback(() => {
    buzzerRef.current.toggleTestBuzzer();
  }, []);

  // Monitoring duration counter (1s ticks)
  useEffect(() => {
    if (!isMonitoring) return;
    const timer = window.setInterval(() => {
      setMonitoringSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isMonitoring]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      isMonitoringRef.current = false;
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
      }
      stopCameraStream();
      voiceRef.current.stopSpeech();
      buzzerRef.current.dispose();
    };
  }, [stopCameraStream]);

  const humanCount = detections.filter((d) => d.category === 'human').length;
  const obstacleCount = detections.filter((d) => d.category !== 'human').length;

  return {
    // Refs
    videoRef,
    displayCanvasRef,
    // State
    settings,
    isMonitoring,
    cameraStatus,
    cameraError,
    cameras,
    modelStatus,
    modelError,
    backendName,
    detections,
    humanCount,
    obstacleCount,
    warningLevel,
    activeAlertMessage,
    lastWarningMessage,
    lastDetectedObject,
    imageQuality,
    history,
    monitoringSeconds,
    inferenceFps,
    isSpeaking,
    buzzerStatus,
    buzzerClearRemainingSec,
    buzzerError,
    // Actions
    updateSettings,
    startMonitoring,
    stopMonitoring,
    switchCamera,
    refreshCameras,
    loadDetectionModel,
    clearHistory,
    testVoiceAlert,
    triggerTestBuzzer,
  };
}
