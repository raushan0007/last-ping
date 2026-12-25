/** All sounds are made in the browser, so there are no audio files to license or load. */
export class Sound {
  muted = false;
  private context: AudioContext | null = null;
  private output: GainNode | null = null;

  /** Browsers only allow sound after a press, so this runs on the first one. */
  unlock(): void {
    try {
      if (!this.context) {
        this.context = new AudioContext();
        this.output = this.context.createGain();
        this.output.gain.value = 0.35;
        this.output.connect(this.context.destination);
      }
      if (this.context.state === 'suspended') void this.context.resume();
    } catch {
      this.context = null; // No audio device. The game is fully playable without sound.
    }
  }

  ping(index = 0): void {
    this.tone(988 + index * 120, 0.5, 'sine', 0.5);
    this.tone(1976 + index * 240, 0.18, 'sine', 0.12);
  }

  tap(): void {
    this.tone(330, 0.07, 'triangle', 0.5);
  }

  /** Higher and brighter the closer the tap was. `quality` is 0 to 1. */
  result(quality: number, delay: number): void {
    if (quality <= 0) return this.tone(140, 0.22, 'triangle', 0.5, delay);
    this.tone(392 * 2 ** (Math.round(quality * 12) / 12), 0.24, 'triangle', 0.5, delay);
  }

  clouds(): void {
    const { context, output } = this;
    if (!context || !output || this.muted) return;
    const length = 0.7;
    const buffer = context.createBuffer(1, context.sampleRate * length, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const source = context.createBufferSource();
    source.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 0.8;
    filter.frequency.setValueAtTime(300, context.currentTime);
    filter.frequency.linearRampToValueAtTime(1100, context.currentTime + length);
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.0001, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.25, context.currentTime + 0.25);
    gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + length);
    source.connect(filter).connect(gain).connect(output);
    source.onended = () => gain.disconnect();
    source.start();
  }

  finish(): void {
    [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.5, 'triangle', 0.4, i * 0.11));
  }

  private tone(frequency: number, length: number, type: OscillatorType, volume: number, delay = 0): void {
    const { context, output } = this;
    if (!context || !output || this.muted) return;
    const start = context.currentTime + delay;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = type;
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
    oscillator.connect(gain).connect(output);
    oscillator.onended = () => gain.disconnect();
    oscillator.start(start);
    oscillator.stop(start + length + 0.02);
  }
}
