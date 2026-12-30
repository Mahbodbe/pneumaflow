// Pure Web Audio API synthesizer for PneumaFlow (zero external audio files).
// Generates realistic pneumatic exhaust hiss on valve switching and 2.2 kHz buzzer tone.

class PneumaSoundEngine {
  private ctx: AudioContext | null = null;
  private buzzerOsc: OscillatorNode | null = null;
  private buzzerGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private enabled = false;

  public setEnabled(on: boolean): void {
    this.enabled = on;
    if (!on) {
      this.setBuzzer(false);
    } else {
      this.ensureContext();
    }
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public setBuzzer(active: boolean): void {
    if (!this.enabled || !active) {
      if (this.buzzerGain && this.ctx) {
        this.buzzerGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.015);
      }
      return;
    }
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (!this.buzzerOsc || !this.buzzerGain) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.value = 2150;
      gain.gain.value = 0;
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      this.buzzerOsc = osc;
      this.buzzerGain = gain;
    }
    this.buzzerGain.gain.setTargetAtTime(0.055, ctx.currentTime, 0.015);
  }

  public playExhaustHiss(): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    if (!this.noiseBuffer) {
      const len = Math.floor(ctx.sampleRate * 0.22);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.35));
      }
      this.noiseBuffer = buf;
    }

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 3400;
    filter.Q.value = 0.85;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.09, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.2);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start();
  }
}

export const soundEngine = new PneumaSoundEngine();
