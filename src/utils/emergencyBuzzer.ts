import type { BuzzerStatus } from '../types/safety';

export interface BuzzerStateSnapshot {
  status: BuzzerStatus;
  clearRemainingSec: number;
  error: string | null;
  audioUnlocked: boolean;
}

type StateListener = (snapshot: BuzzerStateSnapshot) => void;

/**
 * Self-contained Web Audio API Emergency Buzzer System.
 *
 * Generates a loud, repeating industrial electronic emergency buzzer pattern
 * (triple-pulse piezo hazard cadence) without external audio files.
 *
 * Key guarantees:
 * - Independent of SpeechSynthesis (works even if voice is muted or OFF).
 * - Never restarts its oscillator/cadence on every video frame.
 * - Holds the alert for a configurable short clear delay after a human leaves
 *   the frame before shutting off, and immediately sustains/reactivates if a
 *   human reappears.
 * - Gently ducks gain while a voice announcement is actively speaking so both
 *   emergency buzzer and spoken driver warnings remain clearly intelligible.
 * - Initializes/resumes AudioContext strictly on user interaction (autoplay safe)
 *   and reports any Web Audio errors gracefully.
 */
export class EmergencyBuzzerController {
  private audioCtx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private audioUnlocked = false;
  private error: string | null = null;

  private enabled = true;
  private volume = 0.85; // 0.1 - 1.0
  private clearDelayMs = 2000;
  private voiceSpeaking = false;

  // Detection & pattern runtime state
  private isSounding = false;
  private isTesting = false;
  private humanCurrentlyDetected = false;
  private undetectedSince: number | null = null;

  private patternIntervalId: number | null = null;
  private clearCheckIntervalId: number | null = null;
  private testTimeoutId: number | null = null;
  private activeOscillators = new Set<OscillatorNode>();

  private status: BuzzerStatus = 'standby';
  private clearRemainingSec = 0;
  private listener: StateListener | null = null;

  // Repeating emergency pattern cadence: 3 urgent pulses + brief gap = 1080ms cycle
  private static readonly CYCLE_DURATION_MS = 1080;

  public setListener(listener: StateListener | null): void {
    this.listener = listener;
    this.emitState();
  }

  public getSnapshot(): BuzzerStateSnapshot {
    return {
      status: this.status,
      clearRemainingSec: this.clearRemainingSec,
      error: this.error,
      audioUnlocked: this.audioUnlocked,
    };
  }

  public isActiveOrHolding(): boolean {
    return this.status === 'active' || this.status === 'clearing' || this.status === 'testing';
  }

  private emitState(): void {
    this.listener?.(this.getSnapshot());
  }

  /**
   * Must be called inside a user gesture handler (click/tap/keydown) to satisfy
   * browser autoplay policies before emergency alerts sound.
   */
  public unlockAudio(): boolean {
    if (typeof window === 'undefined') return false;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;

      if (!AudioCtx) {
        this.error = 'Web Audio API is not supported in this browser.';
        this.emitState();
        return false;
      }

      if (!this.audioCtx) {
        this.audioCtx = new AudioCtx();
        this.masterGain = this.audioCtx.createGain();
        this.masterGain.gain.value = this.computeEffectiveGain();
        this.masterGain.connect(this.audioCtx.destination);
      }

      if (this.audioCtx.state === 'suspended') {
        void this.audioCtx
          .resume()
          .then(() => {
            this.audioUnlocked = true;
            this.error = null;
            this.emitState();
          })
          .catch(() => {
            this.error = 'Browser blocked audio playback. Click Test Buzzer or Start Monitoring to enable sound.';
            this.emitState();
          });
      } else {
        this.audioUnlocked = true;
        this.error = null;
      }

      this.emitState();
      return true;
    } catch (err) {
      this.error =
        err instanceof Error
          ? `Audio hardware error: ${err.message}`
          : 'Unable to initialize Web Audio emergency buzzer.';
      this.emitState();
      return false;
    }
  }

  public configure(options: {
    enabled: boolean;
    volume: number;
    clearDelaySec: number;
  }): void {
    const prevEnabled = this.enabled;
    this.enabled = options.enabled;
    this.volume = Math.max(0.05, Math.min(1.0, options.volume));
    this.clearDelayMs = Math.max(500, Math.min(5000, Math.round(options.clearDelaySec * 1000)));

    this.applyGainSmoothly();

    if (!this.enabled) {
      this.stopPatternNow();
      this.humanCurrentlyDetected = false;
      this.undetectedSince = null;
      this.clearRemainingSec = 0;
      this.status = 'disabled';
      this.emitState();
    } else if (!prevEnabled && this.enabled) {
      this.status = 'standby';
      this.emitState();
    }
  }

  /**
   * Coordinates gently with browser SpeechSynthesis so the buzzer remains audible
   * alongside spoken human warnings without drowning out speech intelligibility.
   */
  public setVoiceSpeaking(speaking: boolean): void {
    if (this.voiceSpeaking === speaking) return;
    this.voiceSpeaking = speaking;
    this.applyGainSmoothly();
  }

  private computeEffectiveGain(): number {
    // Scale to a loud, clear industrial buzzer level without digital clipping
    const baseGain = this.volume * 0.42;
    // Duck slightly while speech synthesis is actively speaking so voice stays crisp
    return this.voiceSpeaking && !this.isTesting ? baseGain * 0.42 : baseGain;
  }

  private applyGainSmoothly(): void {
    if (!this.audioCtx || !this.masterGain) return;
    try {
      const target = this.computeEffectiveGain();
      this.masterGain.gain.setTargetAtTime(target, this.audioCtx.currentTime, 0.04);
    } catch {
      // Ignore transient gain scheduling error
    }
  }

  /**
   * Called on every AI detection cycle with whether at least one human is present.
   * Never restarts an already running buzzer cycle on consecutive frames.
   */
  public updateHumanDetection(humanDetected: boolean, now: number): void {
    if (!this.enabled) {
      if (this.status !== 'disabled') {
        this.status = 'disabled';
        this.emitState();
      }
      return;
    }

    // If a manual test is currently running and a real human appears, promote seamlessly to active emergency
    if (humanDetected) {
      if (this.isTesting) {
        this.cancelTestTimer();
        this.isTesting = false;
      }

      this.humanCurrentlyDetected = true;
      this.undetectedSince = null;
      this.clearRemainingSec = 0;
      this.stopClearCountdownLoop();

      if (!this.isSounding) {
        this.startRepeatingPattern();
      }

      if (this.status !== 'active') {
        this.status = 'active';
        this.emitState();
      }
      return;
    }

    // Human is NOT currently detected in this frame
    if (this.isTesting) {
      return;
    }

    if (this.humanCurrentlyDetected || this.isSounding) {
      this.humanCurrentlyDetected = false;
      if (this.undetectedSince === null) {
        this.undetectedSince = now;
      }

      const elapsed = now - this.undetectedSince;
      const remainingMs = Math.max(0, this.clearDelayMs - elapsed);

      if (remainingMs <= 0) {
        this.stopPatternNow();
        this.undetectedSince = null;
        this.clearRemainingSec = 0;
        this.status = 'standby';
        this.emitState();
      } else {
        this.clearRemainingSec = Math.ceil(remainingMs / 100) / 10;
        this.status = 'clearing';
        this.ensureClearCountdownLoop();
        this.emitState();
      }
    } else if (this.status !== 'standby') {
      this.status = 'standby';
      this.clearRemainingSec = 0;
      this.emitState();
    }
  }

  /**
   * Triggers a single self-contained emergency buzzer test burst (or stops an ongoing test).
   * Works independently of monitoring status and voice settings.
   */
  public toggleTestBuzzer(): void {
    if (this.isTesting) {
      this.stopTestBuzzer();
      return;
    }

    // Do not interrupt a real live human detection emergency
    if (this.status === 'active' || this.status === 'clearing') {
      return;
    }

    const ok = this.unlockAudio();
    if (!ok) return;

    this.isTesting = true;
    this.status = 'testing';
    this.emitState();

    // Schedule one full triple-pulse emergency pattern cycle
    this.scheduleEmergencyCycle();

    this.cancelTestTimer();
    this.testTimeoutId = window.setTimeout(() => {
      this.isTesting = false;
      this.testTimeoutId = null;
      this.status = this.enabled ? 'standby' : 'disabled';
      this.emitState();
    }, EmergencyBuzzerController.CYCLE_DURATION_MS);
  }

  public stopTestBuzzer(): void {
    if (!this.isTesting) return;
    this.cancelTestTimer();
    this.isTesting = false;
    this.silenceActiveOscillators();
    this.status = this.enabled ? 'standby' : 'disabled';
    this.emitState();
  }

  public stopAll(): void {
    this.cancelTestTimer();
    this.isTesting = false;
    this.humanCurrentlyDetected = false;
    this.undetectedSince = null;
    this.clearRemainingSec = 0;
    this.stopPatternNow();
    this.status = this.enabled ? 'standby' : 'disabled';
    this.emitState();
  }

  public dispose(): void {
    this.stopAll();
    if (this.audioCtx) {
      try {
        void this.audioCtx.close();
      } catch {
        // Ignore close error
      }
      this.audioCtx = null;
      this.masterGain = null;
    }
  }

  private cancelTestTimer(): void {
    if (this.testTimeoutId !== null) {
      window.clearTimeout(this.testTimeoutId);
      this.testTimeoutId = null;
    }
  }

  private ensureClearCountdownLoop(): void {
    if (this.clearCheckIntervalId !== null) return;
    // Smoothly tick down the clear hold delay even between slower inference frames
    this.clearCheckIntervalId = window.setInterval(() => {
      if (this.humanCurrentlyDetected || this.undetectedSince === null) {
        this.stopClearCountdownLoop();
        return;
      }
      const remainingMs = Math.max(0, this.clearDelayMs - (Date.now() - this.undetectedSince));
      if (remainingMs <= 0) {
        this.stopPatternNow();
        this.undetectedSince = null;
        this.clearRemainingSec = 0;
        this.status = this.enabled ? 'standby' : 'disabled';
        this.emitState();
      } else {
        this.clearRemainingSec = Math.ceil(remainingMs / 100) / 10;
        this.emitState();
      }
    }, 100);
  }

  private stopClearCountdownLoop(): void {
    if (this.clearCheckIntervalId !== null) {
      window.clearInterval(this.clearCheckIntervalId);
      this.clearCheckIntervalId = null;
    }
  }

  private startRepeatingPattern(): void {
    if (this.isSounding) return;

    if (!this.audioCtx || this.audioCtx.state === 'suspended') {
      const unlocked = this.unlockAudio();
      if (!unlocked) return;
    }

    this.isSounding = true;
    this.scheduleEmergencyCycle();

    this.patternIntervalId = window.setInterval(() => {
      if (!this.isSounding || !this.enabled) {
        this.stopPatternNow();
        return;
      }
      this.scheduleEmergencyCycle();
    }, EmergencyBuzzerController.CYCLE_DURATION_MS);
  }

  private stopPatternNow(): void {
    this.isSounding = false;
    this.stopClearCountdownLoop();
    if (this.patternIntervalId !== null) {
      window.clearInterval(this.patternIntervalId);
      this.patternIntervalId = null;
    }
    this.silenceActiveOscillators();
  }

  private silenceActiveOscillators(): void {
    for (const osc of this.activeOscillators) {
      try {
        osc.stop();
        osc.disconnect();
      } catch {
        // Already stopped
      }
    }
    this.activeOscillators.clear();
  }

  /**
   * Synthesizes one unmistakable 3-pulse industrial piezo emergency buzzer burst:
   * Pulse 1 (0.00s - 0.15s) -> gap -> Pulse 2 (0.22s - 0.37s) -> gap -> Pulse 3 (0.44s - 0.62s)
   * Followed by ~0.46s pause before next repeating cycle.
   */
  private scheduleEmergencyCycle(): void {
    if (!this.audioCtx || !this.masterGain) return;

    try {
      if (this.audioCtx.state === 'suspended') {
        void this.audioCtx.resume().catch(() => {
          this.error = 'Audio playback paused by browser policy. Interact with the page to resume.';
          this.emitState();
        });
      }

      const now = this.audioCtx.currentTime;
      const pulses: Array<{ start: number; duration: number; freqA: number; freqB: number }> = [
        { start: 0.0, duration: 0.145, freqA: 940, freqB: 1880 },
        { start: 0.215, duration: 0.145, freqA: 940, freqB: 1880 },
        { start: 0.43, duration: 0.19, freqA: 1020, freqB: 2040 },
      ];

      for (const pulse of pulses) {
        this.scheduleBuzzerPulse(
          now + pulse.start,
          pulse.duration,
          pulse.freqA,
          pulse.freqB
        );
      }
    } catch (err) {
      this.error =
        err instanceof Error
          ? `Buzzer playback error: ${err.message}`
          : 'Emergency buzzer failed to play audio.';
      this.emitState();
    }
  }

  private scheduleBuzzerPulse(
    startTime: number,
    duration: number,
    freqA: number,
    freqB: number
  ): void {
    if (!this.audioCtx || !this.masterGain) return;

    const ctx = this.audioCtx;

    // Bandpass/lowpass filter shapes raw square+sawtooth into an authentic piezo industrial buzzer
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1450, startTime);
    filter.Q.setValueAtTime(1.1, startTime);

    const pulseEnv = ctx.createGain();
    pulseEnv.gain.setValueAtTime(0.0001, startTime);
    pulseEnv.gain.exponentialRampToValueAtTime(1.0, startTime + 0.012);
    pulseEnv.gain.setValueAtTime(1.0, startTime + Math.max(0.02, duration - 0.018));
    pulseEnv.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    const oscPrimary = ctx.createOscillator();
    oscPrimary.type = 'square';
    oscPrimary.frequency.setValueAtTime(freqA, startTime);

    const oscHarmonic = ctx.createOscillator();
    oscHarmonic.type = 'sawtooth';
    oscHarmonic.frequency.setValueAtTime(freqB, startTime);

    const harmonicGain = ctx.createGain();
    harmonicGain.gain.setValueAtTime(0.45, startTime);

    oscPrimary.connect(filter);
    oscHarmonic.connect(harmonicGain);
    harmonicGain.connect(filter);
    filter.connect(pulseEnv);
    pulseEnv.connect(this.masterGain);

    this.activeOscillators.add(oscPrimary);
    this.activeOscillators.add(oscHarmonic);

    const stopAt = startTime + duration + 0.02;
    oscPrimary.onended = () => {
      this.activeOscillators.delete(oscPrimary);
      try {
        oscPrimary.disconnect();
        filter.disconnect();
        pulseEnv.disconnect();
      } catch {
        // Ignore cleanup errors
      }
    };
    oscHarmonic.onended = () => {
      this.activeOscillators.delete(oscHarmonic);
      try {
        oscHarmonic.disconnect();
        harmonicGain.disconnect();
      } catch {
        // Ignore cleanup errors
      }
    };

    oscPrimary.start(startTime);
    oscHarmonic.start(startTime);
    oscPrimary.stop(stopAt);
    oscHarmonic.stop(stopAt);
  }
}
