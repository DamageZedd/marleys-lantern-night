/** Lo-fi beats from "BEAT TAPE 42." by your best friend jippy. */
export const TRACKS = Array.from({ length: 10 }, (_, i) => `music/${String(i + 1).padStart(2, '0')}.ogg`);

/** The loudest the slider goes. The middle keeps the bells of the landing fireflies on top. */
const LOUDEST = 0.84;
/** The share of the volume that stays while a game sound plays. */
const DIP = 0.6;
const FADE_STEP_MS = 40;

/** Plays the tracks in a shuffled order, one after another. */
export class Music {
  private readonly make: () => HTMLAudioElement;
  private player: HTMLAudioElement | null = null;
  private queue: string[] = [];
  private volume = 0.5;
  private away = false;
  private playing = false;
  private broken = 0;
  private fade: ReturnType<typeof setInterval> | undefined;
  private dipUntil = 0;
  private dipEnd: ReturnType<typeof setTimeout> | undefined;

  constructor(make: () => HTMLAudioElement = () => new Audio()) {
    this.make = make;
  }

  /** Phones only allow music after a tap, so this runs on every tap. */
  unlock(): void {
    if (this.volume === 0 || this.away || this.playing || this.broken >= TRACKS.length) return;
    if (!this.player) {
      this.player = this.make();
      this.player.volume = LOUDEST * this.volume;
      this.player.onended = () => {
        this.broken = 0;
        this.next();
      };
      this.player.onerror = () => {
        this.playing = false;
        if (++this.broken < TRACKS.length) this.next();
      };
      this.next();
    } else this.start();
  }

  /** From 0, which is off, to 1. */
  setVolume(volume: number): void {
    if (volume === this.volume) return;
    this.volume = volume;
    clearInterval(this.fade);
    if (this.player) this.player.volume = LOUDEST * volume * (Date.now() < this.dipUntil ? DIP : 1);
    this.follow();
  }

  /** The game is in the background, so the music waits. */
  setAway(away: boolean): void {
    this.away = away;
    this.follow();
  }

  /** A game sound is playing: the music gets softer under it, but never stops. */
  dip(ms: number): void {
    const until = Date.now() + ms;
    if (until <= this.dipUntil) return;
    this.dipUntil = until;
    clearTimeout(this.dipEnd);
    this.dipEnd = setTimeout(() => this.fadeTo(1, 700), ms);
    this.fadeTo(DIP, 120);
  }

  /** Fades to a share of the volume that the player chose. */
  private fadeTo(share: number, ms: number): void {
    const to = LOUDEST * this.volume * share;
    const { player } = this;
    if (!player) return;
    clearInterval(this.fade);
    const from = player.volume;
    const steps = Math.ceil(ms / FADE_STEP_MS);
    let step = 0;
    this.fade = setInterval(() => {
      step++;
      player.volume = step >= steps ? to : from + ((to - from) * step) / steps;
      if (step >= steps) clearInterval(this.fade);
    }, FADE_STEP_MS);
  }

  private follow(): void {
    if (!this.player) return;
    if (this.volume > 0 && !this.away) this.unlock();
    else {
      this.playing = false;
      this.player.pause();
    }
  }

  private next(): void {
    const { player } = this;
    if (!player) return;
    if (this.queue.length === 0) {
      this.queue = [...TRACKS];
      for (let i = this.queue.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [this.queue[i], this.queue[j]] = [this.queue[j], this.queue[i]];
      }
      // A new round never opens with the track that just ended.
      if (player.src.endsWith(this.queue[0])) this.queue.push(this.queue.shift()!);
    }
    player.src = this.queue.shift()!;
    this.start();
  }

  private start(): void {
    this.playing = true;
    this.player?.play().catch(() => {
      this.playing = false; // Not allowed yet. The next tap tries again.
    });
  }
}
