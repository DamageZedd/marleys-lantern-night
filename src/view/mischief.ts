export type Act = 'cork' | 'nap' | 'firefly' | 'chase';

/** Marley behaves at least this long between two acts. */
export const GAP_MS = 35_000;
/** The first act of a visit comes a little sooner. */
const HEAD_START_MS = 15_000;
/** He only starts when nobody has touched the screen for this long. */
const CALM_MS = 4000;
/** Sleeping on the village hides it, so that waits until the player really is not playing. */
const AWAY_MS = 10_000;

/** Decides when Marley does something silly, and what. */
export class Mischief {
  private since = HEAD_START_MS;
  private calm = 0;
  private last: Act | null = null;
  private random: () => number;

  constructor(random: () => number = Math.random) {
    this.random = random;
  }

  /** The player touched the screen. */
  touch(): void {
    this.calm = 0;
  }

  /** `free` is false while Marley is needed, or nobody can see him. `busy` is true while he washes or stretches, which he finishes first. */
  update(dtMs: number, free: boolean, busy = false): Act | null {
    this.since += dtMs;
    if (!free) {
      this.calm = 0;
      return null;
    }
    this.calm += dtMs;
    if (busy || this.since < GAP_MS || this.calm < CALM_MS) return null;
    const acts: Act[] = this.calm >= AWAY_MS ? ['nap', 'cork', 'firefly', 'chase'] : ['cork', 'firefly', 'chase'];
    const choices = acts.filter((act) => act !== this.last);
    this.since = 0;
    return (this.last = choices[Math.floor(this.random() * choices.length)]);
  }
}
