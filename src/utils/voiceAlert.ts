import type { AlertSoundMode, WarningLevel } from '../types/safety';
import { WARNING_MESSAGES } from '../types/safety';

interface VoiceDecisionInput {
  hasHuman: boolean;
  hasObstacle: boolean;
  buzzerPriorityActive: boolean;
  now: number;
  voiceEnabled: boolean;
  alertSoundMode: AlertSoundMode;
  speechRate: number;
  cooldownSec: number;
}

export interface AlertTriggerResult {
  triggered: boolean;
  level: WarningLevel;
  message: string;
  spoke: boolean;
}

/**
 * Manages browser SpeechSynthesis announcements, Web Audio API safety chimes,
 * human-priority preemption, and cooldown / reappearance detection so alerts
 * are immediate without repeating continuously.
 */
export class VoiceAlertController {
  private audioCtx: AudioContext | null = null;
  private lastHumanSpokenAt = 0;
  private lastObstacleSpokenAt = 0;
  private humanPresent = false;
  private obstaclePresent = false;
  private humanAbsentSince = 0;
  private obstacleAbsentSince = 0;
  private lastActiveLevel: WarningLevel = 'clear';
  private preferredVoice: SpeechSynthesisVoice | null = null;
  private isSpeaking = false;

  constructor() {
    this.initVoices();
  }

  private initVoices(): void {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const selectVoice = () => {
      const voices = window.speechSynthesis.getVoices();
      if (!voices.length) return;
      // Prefer a crisp, clear English voice
      this.preferredVoice =
        voices.find((v) => v.lang.startsWith('en') && /google|samantha|daniel|alex|natural/i.test(v.name)) ||
        voices.find((v) => v.lang === 'en-US') ||
        voices.find((v) => v.lang.startsWith('en')) ||
        voices[0];
    };
    selectVoice();
    window.speechSynthesis.addEventListener?.('voiceschanged', selectVoice);
  }

  public reset(): void {
    this.lastHumanSpokenAt = 0;
    this.lastObstacleSpokenAt = 0;
    this.humanPresent = false;
    this.obstaclePresent = false;
    this.humanAbsentSince = 0;
    this.obstacleAbsentSince = 0;
    this.lastActiveLevel = 'clear';
    this.stopSpeech();
  }

  public stopSpeech(): void {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    this.isSpeaking = false;
  }

  public getIsSpeaking(): boolean {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      return window.speechSynthesis.speaking || this.isSpeaking;
    }
    return false;
  }

  public unlockAudio(): void {
    if (typeof window === 'undefined') return;
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      if (!this.audioCtx) {
        this.audioCtx = new AudioCtx();
      }
      if (this.audioCtx.state === 'suspended') {
        void this.audioCtx.resume();
      }
    } catch {
      // AudioContext unavailable in restricted browser context
    }
  }

  public playAlertChime(level: 'critical' | 'obstacle'): void {
    this.unlockAudio();
    if (!this.audioCtx) return;

    const now = this.audioCtx.currentTime;
    const playTone = (freq: number, startOffset: number, duration: number, peakGain: number) => {
      if (!this.audioCtx) return;
      const osc = this.audioCtx.createOscillator();
      const gain = this.audioCtx.createGain();
      osc.type = level === 'critical' ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(freq, now + startOffset);

      gain.gain.setValueAtTime(0.0001, now + startOffset);
      gain.gain.exponentialRampToValueAtTime(peakGain, now + startOffset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);

      osc.connect(gain);
      gain.connect(this.audioCtx.destination);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + duration + 0.02);
    };

    if (level === 'critical') {
      // Urgent dual-tone industrial safety alarm
      playTone(880, 0, 0.14, 0.16);
      playTone(1046.5, 0.17, 0.18, 0.18);
    } else {
      // Clear single caution chime
      playTone(587.3, 0, 0.16, 0.12);
    }
  }

  public speakMessage(
    text: string,
    options: { priority: 'critical' | 'obstacle'; speechRate: number; onStateChange?: (speaking: boolean) => void }
  ): boolean {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return false;
    }

    try {
      if (options.priority === 'critical') {
        // Human warnings immediately interrupt lower-priority announcements
        window.speechSynthesis.cancel();
      } else if (window.speechSynthesis.speaking) {
        // Do not interrupt an ongoing alert for a lower-priority obstacle warning
        return false;
      }

      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'en-US';
      utterance.volume = 1.0;
      utterance.rate = Math.max(0.8, Math.min(1.4, options.speechRate));
      utterance.pitch = options.priority === 'critical' ? 1.05 : 1.0;

      if (this.preferredVoice) {
        utterance.voice = this.preferredVoice;
      }

      utterance.onstart = () => {
        this.isSpeaking = true;
        options.onStateChange?.(true);
      };
      utterance.onend = () => {
        this.isSpeaking = false;
        options.onStateChange?.(false);
      };
      utterance.onerror = () => {
        this.isSpeaking = false;
        options.onStateChange?.(false);
      };

      window.speechSynthesis.speak(utterance);
      return true;
    } catch {
      return false;
    }
  }

  public evaluate(
    input: VoiceDecisionInput,
    onSpeakingChange?: (speaking: boolean) => void
  ): AlertTriggerResult {
    const {
      hasHuman,
      hasObstacle,
      buzzerPriorityActive,
      now,
      voiceEnabled,
      alertSoundMode,
      speechRate,
      cooldownSec,
    } = input;
    const cooldownMs = Math.max(3000, cooldownSec * 1000);
    const reappearanceGapMs = 2400;

    // Update absence/presence tracking for human
    let humanReappeared = false;
    if (hasHuman) {
      if (!this.humanPresent) {
        const wasAbsentLongEnough =
          this.humanAbsentSince === 0 || now - this.humanAbsentSince >= reappearanceGapMs;
        if (wasAbsentLongEnough) {
          humanReappeared = true;
        }
        this.humanPresent = true;
      }
    } else if (this.humanPresent) {
      this.humanPresent = false;
      this.humanAbsentSince = now;
    }

    // Update absence/presence tracking for obstacles
    let obstacleReappeared = false;
    if (hasObstacle) {
      if (!this.obstaclePresent) {
        const wasAbsentLongEnough =
          this.obstacleAbsentSince === 0 || now - this.obstacleAbsentSince >= reappearanceGapMs;
        if (wasAbsentLongEnough) {
          obstacleReappeared = true;
        }
        this.obstaclePresent = true;
      }
    } else if (this.obstaclePresent) {
      this.obstaclePresent = false;
      this.obstacleAbsentSince = now;
    }

    const canSpeak =
      voiceEnabled &&
      (alertSoundMode === 'voice_and_chime' || alertSoundMode === 'voice_only');
    const canChime =
      voiceEnabled &&
      (alertSoundMode === 'voice_and_chime' || alertSoundMode === 'chime_only');

    // Priority 1: CRITICAL HUMAN ALERT
    if (hasHuman) {
      const escalatedToCritical = this.lastActiveLevel !== 'critical';
      const cooldownElapsed = now - this.lastHumanSpokenAt >= cooldownMs;
      const shouldAlert = escalatedToCritical || humanReappeared || cooldownElapsed;

      this.lastActiveLevel = 'critical';

      if (shouldAlert) {
        this.lastHumanSpokenAt = now;
        // Skip duplicate short chime when the dedicated Emergency Buzzer is actively sounding
        if (canChime && !buzzerPriorityActive) {
          this.playAlertChime('critical');
        }
        let spoke = false;
        if (canSpeak) {
          spoke = this.speakMessage(WARNING_MESSAGES.CRITICAL_HUMAN, {
            priority: 'critical',
            speechRate,
            onStateChange: onSpeakingChange,
          });
        }
        return {
          triggered: true,
          level: 'critical',
          message: WARNING_MESSAGES.CRITICAL_HUMAN,
          spoke,
        };
      }

      return {
        triggered: false,
        level: 'critical',
        message: WARNING_MESSAGES.CRITICAL_HUMAN,
        spoke: false,
      };
    }

    // Priority 2: OBSTACLE ALERT (vehicles or other objects)
    // Yields audio priority while the emergency human buzzer is still clearing
    if (hasObstacle) {
      const escalatedFromClear = this.lastActiveLevel === 'clear';
      const cooldownElapsed = now - this.lastObstacleSpokenAt >= cooldownMs + 2000;
      const shouldAlert =
        !buzzerPriorityActive && (escalatedFromClear || obstacleReappeared || cooldownElapsed);

      this.lastActiveLevel = 'obstacle';

      if (shouldAlert) {
        this.lastObstacleSpokenAt = now;
        if (canChime) {
          this.playAlertChime('obstacle');
        }
        let spoke = false;
        if (canSpeak) {
          spoke = this.speakMessage(WARNING_MESSAGES.OBSTACLE_AHEAD, {
            priority: 'obstacle',
            speechRate,
            onStateChange: onSpeakingChange,
          });
        }
        return {
          triggered: true,
          level: 'obstacle',
          message: WARNING_MESSAGES.OBSTACLE_AHEAD,
          spoke,
        };
      }

      return {
        triggered: false,
        level: 'obstacle',
        message: WARNING_MESSAGES.OBSTACLE_AHEAD,
        spoke: false,
      };
    }

    // Priority 3: CLEAR VIEW (no obstacles detected in current camera view)
    this.lastActiveLevel = 'clear';
    return {
      triggered: false,
      level: 'clear',
      message: WARNING_MESSAGES.CLEAR_VIEW,
      spoke: false,
    };
  }
}
