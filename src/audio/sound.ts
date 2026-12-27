const MIDDLE_C = 261.63;
/** C, D, E, G, A over two octaves, up and back down. */
const STEPS = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 21, 19, 16, 14, 12, 9, 7, 4, 2];
const MAX_VOICES = 24;
/** An original lullaby: semitones above middle C, and beats. */
const LULLABY: [number, number][] = [
  [7, 1], [9, 1], [12, 2], [9, 1], [7, 1], [4, 2], [2, 1], [4, 1], [7, 2], [4, 1], [2, 1], [0, 2], [7, 1], [12, 1], [16, 1], [12, 3],
];

/** The pitch of a landing firefly. Any order of notes sounds pleasant. */
export function noteFor(landing: number, chain: number): number {
  const octave = chain >= 3 ? 12 : 0;
  return MIDDLE_C * 2 ** ((STEPS[landing % STEPS.length] + octave) / 12);
}

/** All sound effects are made here. Only the music comes from files. */
export class Sound {
  private context: AudioContext | null = null;
  private out: GainNode | null = null;
  private hum: GainNode | null = null;
  private tune: GainNode | null = null;
  private voices = 0;
  private muted = false;
  /** The soft room hum only fills the silence when there is no music. */
  private humming = true;
  private tense = false;

  constructor() {
    if (typeof document === 'undefined') return;
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) void this.context?.suspend().catch(() => {});
      else void this.context?.resume().catch(() => {});
    });
  }

  /** Phones only allow sound after a tap, so this runs on every tap. */
  unlock(): void {
    try {
      if (!this.context) this.build();
      if (this.context?.state === 'suspended') void this.context.resume().catch(() => {});
    } catch {
      this.context = null; // No sound on this device. The game plays on.
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.context && this.out) this.out.gain.setTargetAtTime(muted ? 0 : 0.5, this.context.currentTime, 0.03);
  }

  setHum(on: boolean): void {
    this.humming = on;
    if (this.context && this.hum) this.hum.gain.setTargetAtTime(this.humLoudness(), this.context.currentTime, 0.4);
  }

  land(landing: number, chain: number): void {
    this.bell(noteFor(landing, chain), 0.16, 0, 0.9);
  }

  /** A jar being knocked over. */
  clink(): void {
    this.bell(1900, 0.1, 0, 0.18);
    this.bell(2540, 0.07, 0.03, 0.14);
    this.bell(170, 0.22, 0.12, 0.16);
  }

  chain(size: number): void {
    [0, 4, 7, 12].slice(0, Math.min(4, size)).forEach((s, i) => this.bell(MIDDLE_C * 2 * 2 ** (s / 12), 0.14, i * 0.06, 0.6));
  }

  purr(): void {
    const { context, out } = this;
    if (!context || !out) return;
    const now = context.currentTime;
    const low = context.createOscillator();
    const flutter = context.createOscillator();
    const depth = context.createGain();
    const gain = context.createGain();
    low.type = 'triangle';
    low.frequency.value = 58;
    flutter.frequency.value = 23;
    depth.gain.value = 0.16;
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(0.2, now + 0.15);
    gain.gain.linearRampToValueAtTime(0, now + 1.1);
    flutter.connect(depth).connect(gain.gain);
    low.connect(gain).connect(out);
    low.start(now);
    flutter.start(now);
    low.stop(now + 1.15);
    flutter.stop(now + 1.15);
  }

  /** The room goes quiet while Marley's tail is full. */
  tension(on: boolean): void {
    this.tense = on;
    this.setHum(this.humming);
  }

  /** Plays the lullaby on its own channel, so landing notes cannot crowd it out. */
  win(): void {
    const { context, out } = this;
    if (!context || !out) return;
    this.stopTune();
    const tune = context.createGain();
    tune.gain.value = 1;
    tune.connect(out);
    this.tune = tune;
    let at = 0.2;
    for (const [step, beats] of LULLABY) {
      this.bell(MIDDLE_C * 2 ** (step / 12), 0.24, at, 1.5, tune);
      this.bell((MIDDLE_C / 2) * 2 ** (step / 12), 0.1, at, 1.7, tune);
      at += beats * 0.27;
    }
  }

  /** Cuts the lullaby short when a new game starts. */
  stopTune(): void {
    this.tune?.disconnect();
    this.tune = null;
  }

  lose(): void {
    [7, 4, 0].forEach((step, i) => this.bell((MIDDLE_C / 2) * 2 ** (step / 12), 0.26, i * 0.34, 1.3));
  }

  private humLoudness(): number {
    if (!this.humming) return 0;
    return this.tense ? 0.006 : 0.03;
  }

  private build(): void {
    const context = new AudioContext();
    const out = context.createGain();
    out.gain.value = this.muted ? 0 : 0.5;
    out.connect(context.destination);
    const hum = context.createGain();
    hum.gain.value = this.humLoudness();
    hum.connect(out);
    for (const hz of [MIDDLE_C / 4, (MIDDLE_C / 4) * 1.5, MIDDLE_C / 2]) {
      const drone = context.createOscillator();
      drone.frequency.value = hz;
      drone.connect(hum);
      drone.start();
    }
    this.context = context;
    this.out = out;
    this.hum = hum;
  }

  private bell(hz: number, loud: number, delay: number, length: number, tune: GainNode | null = null): void {
    const { context, out } = this;
    if (!context || !out || this.muted) return;
    if (!tune && this.voices >= MAX_VOICES) return;
    const start = context.currentTime + delay;
    const gain = context.createGain();
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(loud, start + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0005, start + length);
    gain.connect(tune ?? out);
    const tone = context.createOscillator();
    tone.type = 'sine';
    tone.frequency.value = hz;
    tone.connect(gain);
    tone.start(start);
    tone.stop(start + length + 0.02);
    if (!tune) this.voices++;
    tone.onended = () => {
      if (!tune) this.voices--;
      gain.disconnect();
    };
  }
}
