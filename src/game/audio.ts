class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterVolume = 0.7;
  private sfxVolume = 0.85;
  private lastFootstep = 0;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public unlock(): void {
    this.ensureContext();
  }

  public setVolumes(master: number, sfx: number): void {
    this.masterVolume = Math.max(0, Math.min(1, master));
    this.sfxVolume = Math.max(0, Math.min(1, sfx));
  }

  private gainValue(base: number): number {
    return base * this.masterVolume * this.sfxVolume;
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType = 'sine',
    volume = 0.16,
    delay = 0
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const gVal = this.gainValue(volume);
    if (gVal <= 0.001) return;

    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, start);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), start + duration);
    }

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(gVal, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  public playClick(): void {
    this.playTone(540, 720, 0.06, 'triangle', 0.12);
  }

  public playCountdown(final = false): void {
    if (final) {
      this.playTone(660, 880, 0.24, 'triangle', 0.22);
    } else {
      this.playTone(440, 440, 0.11, 'sine', 0.16);
    }
  }

  public playJump(): void {
    this.playTone(210, 480, 0.16, 'sine', 0.14);
  }

  public playBouncePad(): void {
    this.playTone(260, 820, 0.28, 'triangle', 0.2);
  }

  public playFootstep(sprinting: boolean): void {
    const now = performance.now();
    const interval = sprinting ? 230 : 350;
    if (now - this.lastFootstep < interval) return;
    this.lastFootstep = now;
    const jitter = (Math.random() - 0.5) * 30;
    this.playTone(115 + jitter, 72, 0.055, 'triangle', sprinting ? 0.08 : 0.045);
  }

  public playDash(): void {
    this.playTone(320, 140, 0.14, 'sawtooth', 0.1);
  }

  public playTag(): void {
    this.playTone(460, 180, 0.16, 'square', 0.18);
    this.playTone(720, 320, 0.14, 'triangle', 0.15, 0.03);
  }

  public playFreeze(): void {
    this.playTone(980, 1420, 0.22, 'sine', 0.18);
    this.playTone(1320, 880, 0.28, 'triangle', 0.14, 0.06);
  }

  public playRescue(): void {
    this.playTone(440, 660, 0.16, 'triangle', 0.16);
    this.playTone(660, 880, 0.22, 'sine', 0.18, 0.09);
  }

  public playDisguise(): void {
    this.playTone(340, 620, 0.13, 'triangle', 0.15);
  }

  public playStormAlert(): void {
    this.playTone(240, 190, 0.45, 'sawtooth', 0.13);
    this.playTone(310, 230, 0.45, 'sine', 0.14, 0.18);
  }

  public playVictory(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone(n, n * 1.01, 0.22, 'triangle', 0.18, idx * 0.1);
    });
  }

  public playDefeat(): void {
    const notes = [392, 349.23, 293.66];
    notes.forEach((n, idx) => {
      this.playTone(n, n * 0.94, 0.26, 'sine', 0.16, idx * 0.14);
    });
  }
}

export const soundEngine = new SoundEngine();
