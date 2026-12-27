const QUARTER = Math.PI / 2;
/** A drag this far, in radians, goes on to the next side. A shorter one swings back. */
const ENOUGH = 0.3;
/** How far a quick swipe carries on, in milliseconds of its speed. */
const CARRY_MS = 160;
/** How much room there is toward Marley, next to the tray's own width. A corner that turns past him has to shrink a little. */
const ROOM = 1.137;

/** The village turns like a cake on a stand. It follows the finger, and comes to rest with a corner to the front. */
export class Turntable {
  /** How far it is turned, in radians. */
  angle = 0;
  private goal: number | null = 0;
  private side = 0;
  private speed = 0;
  private moved = 0;

  /** Turns along with a finger. */
  turn(by: number): void {
    if (this.goal !== null) this.side = Math.round(this.goal / QUARTER);
    this.goal = null;
    this.angle += by;
    this.moved += by;
  }

  /** The finger is gone: swing on to a side. */
  release(): void {
    if (this.goal !== null) return;
    const aim = this.angle + this.speed * CARRY_MS;
    let side = Math.round(aim / QUARTER);
    const from = this.angle - this.side * QUARTER;
    if (side === this.side && Math.abs(from) > ENOUGH) side += Math.sign(from);
    this.goal = side * QUARTER;
    this.speed = 0;
  }

  /** Swings back to the front, the short way. */
  home(): void {
    this.goal = Math.round(this.angle / (4 * QUARTER)) * 4 * QUARTER;
  }

  /** Back to the front at once. */
  reset(): void {
    this.angle = this.goal = this.side = this.speed = this.moved = 0;
  }

  /** True while another side than the usual one is in front. */
  get turned(): boolean {
    const at = this.goal ?? this.angle;
    return Math.abs(at - Math.round(at / (4 * QUARTER)) * 4 * QUARTER) > 0.1;
  }

  get size(): number {
    return Math.min(1, ROOM * Math.cos(this.angle - Math.round(this.angle / QUARTER) * QUARTER));
  }

  update(dtMs: number): void {
    if (this.goal === null) {
      if (dtMs > 0) this.speed += (this.moved / dtMs - this.speed) * 0.35;
      this.moved = 0;
      return;
    }
    this.moved = 0;
    this.angle += (this.goal - this.angle) * (1 - Math.exp(-dtMs / 150));
    if (Math.abs(this.goal - this.angle) < 0.0005) this.angle = this.goal;
  }
}
