/**
 * Zero-dependency Web Audio synthesizer for crisp, low-latency game SFX.
 * Respects global mute state and never throws in restricted audio environments.
 */
class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(mute: boolean): void {
    this.muted = mute;
  }

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    try {
      if (!this.ctx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  public unlock(): void {
    this.ensureContext();
  }

  private tone(
    freq: number,
    duration: number,
    type: OscillatorType = 'triangle',
    volume = 0.14,
    endFreq?: number,
    delay = 0,
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(40, freq), now);
      if (endFreq !== undefined) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
      }
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(volume, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    } catch {
      // Ignore audio failures cleanly
    }
  }

  private noise(duration: number, volume = 0.12, highpass = 600): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * duration));
      const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < sampleCount; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.value = highpass;
      const gain = ctx.createGain();
      const now = ctx.currentTime;
      gain.gain.setValueAtTime(volume, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start(now);
    } catch {
      // Ignore audio failures cleanly
    }
  }

  public click(): void {
    this.tone(720, 0.04, 'sine', 0.08, 480);
  }

  public countdown(isGo = false): void {
    if (isGo) {
      this.tone(880, 0.16, 'triangle', 0.18, 1120);
    } else {
      this.tone(440, 0.09, 'triangle', 0.12);
    }
  }

  public hit(): void {
    this.tone(580, 0.075, 'triangle', 0.16, 920);
  }

  public crit(): void {
    this.tone(740, 0.07, 'sine', 0.14, 1280);
    this.tone(1100, 0.09, 'triangle', 0.11, 1480, 0.03);
  }

  public miss(): void {
    this.tone(175, 0.16, 'sawtooth', 0.12, 95);
  }

  public dash(): void {
    this.noise(0.11, 0.14, 1200);
    this.tone(240, 0.1, 'sine', 0.1, 620);
  }

  public jump(): void {
    this.tone(260, 0.09, 'square', 0.07, 540);
  }

  public shoot(): void {
    this.noise(0.055, 0.15, 950);
    this.tone(360, 0.065, 'sawtooth', 0.1, 110);
  }

  public bounce(pitch = 1): void {
    this.tone(480 * pitch, 0.05, 'triangle', 0.12, 340 * pitch);
  }

  public impact(): void {
    this.tone(135, 0.14, 'triangle', 0.22, 48);
    this.noise(0.09, 0.16, 350);
  }

  public explosion(): void {
    this.tone(115, 0.34, 'sawtooth', 0.22, 42);
    this.noise(0.28, 0.24, 180);
  }

  public powerup(): void {
    this.tone(523, 0.07, 'triangle', 0.12);
    this.tone(659, 0.07, 'triangle', 0.12, undefined, 0.05);
    this.tone(784, 0.11, 'triangle', 0.14, undefined, 0.1);
  }

  public warning(): void {
    this.tone(640, 0.08, 'sawtooth', 0.1, 480);
    this.tone(640, 0.08, 'sawtooth', 0.1, 480, 0.11);
  }

  public victory(): void {
    this.tone(523.25, 0.12, 'triangle', 0.15);
    this.tone(659.25, 0.12, 'triangle', 0.15, undefined, 0.08);
    this.tone(783.99, 0.14, 'triangle', 0.16, undefined, 0.16);
    this.tone(1046.5, 0.26, 'triangle', 0.18, undefined, 0.24);
  }

  public defeat(): void {
    this.tone(320, 0.14, 'sawtooth', 0.14, 220);
    this.tone(220, 0.25, 'sawtooth', 0.14, 95, 0.12);
  }
}

export const sound = new SoundEngine();
