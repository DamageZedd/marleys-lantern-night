/** The things Marley does by himself while he sits and waits. */
export type Habit = 'look' | 'tilt' | 'love' | 'flick' | 'wash' | 'stretch' | 'loaf';

export const LASTS_MS: Record<Habit, number> = { look: 1900, tilt: 2100, love: 1900, flick: 900, wash: 6200, stretch: 3900, loaf: 11_000 };
/** These take his whole body, so they wait for a quiet moment. */
export const BIG: Habit[] = ['wash', 'stretch', 'loaf'];
/** Looking around comes up most often, as it does with every cat. */
const SMALL: Habit[] = ['look', 'look', 'look', 'tilt', 'love', 'flick'];
const QUIET_MS = 7000;
const BIG_GAP_MS = 13_000;

/** Decides what a cat does next when nobody needs him. */
export class Habits {
  private now: { kind: Habit; age: number } | null = null;
  private wait = 900;
  private quiet = 0;
  private sinceBig = 4000;
  private lastBig: Habit | null = null;
  private lastSmall: Habit | null = null;
  private random: () => number;

  constructor(random: () => number = Math.random) {
    this.random = random;
  }

  /** True while he does something with his whole body. */
  get deep(): boolean {
    return this.now !== null && BIG.includes(this.now.kind);
  }

  /** Keeps him from starting anything big. */
  hush(): void {
    this.quiet = 0;
  }

  /** What he does right now and for how long already, or null. `free` is false while he is needed. */
  update(dtMs: number, free: boolean): { kind: Habit; age: number } | null {
    if (!free) {
      if (this.now || this.quiet > 0) this.wait = 700 + this.random() * 1500;
      this.now = null;
      this.quiet = 0;
      return null;
    }
    this.quiet += dtMs;
    this.sinceBig += dtMs;
    if (this.now) {
      this.now.age += dtMs;
      if (this.now.age < LASTS_MS[this.now.kind]) return this.now;
      if (BIG.includes(this.now.kind)) this.sinceBig = 0;
      this.now = null;
      this.wait = 500 + this.random() * 2300;
      return null;
    }
    this.wait -= dtMs;
    if (this.wait > 0) return null;
    const big = this.quiet > QUIET_MS && this.sinceBig > BIG_GAP_MS;
    const last = big ? this.lastBig : this.lastSmall === 'look' ? null : this.lastSmall;
    const choices = (big ? BIG : SMALL).filter((h) => h !== last);
    const kind = choices[Math.min(choices.length - 1, Math.floor(this.random() * choices.length))];
    if (big) this.lastBig = kind;
    else this.lastSmall = kind;
    return (this.now = { kind, age: 0 });
  }
}
