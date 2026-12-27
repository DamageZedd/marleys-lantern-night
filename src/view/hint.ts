/** How long a player may think before the game helps. */
export const HINT_AFTER = 5000;
const FADE_MS = 500;

/** Counts how long the player has been thinking, and fades the help in once that is long. */
export class Hint {
  private thought = 0;

  /** 0 while the player should work it out alone, up to 1 when the help shows fully. */
  get shown(): number {
    return Math.min(1, Math.max(0, this.thought - HINT_AFTER) / FADE_MS);
  }

  restart(): void {
    this.thought = 0;
  }

  /** `thinking` is false while the player cannot pour, such as in a menu. */
  update(dtMs: number, thinking: boolean): void {
    if (thinking) this.thought += dtMs;
  }
}
