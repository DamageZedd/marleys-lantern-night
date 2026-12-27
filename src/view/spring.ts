import { Quaternion, Vector3 } from 'three';

const STEP_MS = 5;
const TOP_SPEED = 40;

/** A direction that follows another one like something with weight: it sets off late, swings past, and settles. */
export class Spring {
  readonly at = new Quaternion();
  private speed = new Vector3();
  private fresh = true;
  private stiff: number;
  private brake: number;
  private error = new Quaternion();
  private turn = new Quaternion();

  /** `quick` is how many times it would swing in a second. `damping` 1 never swings past the goal, 0 never comes to rest. */
  constructor(quick: number, damping: number) {
    const w = 2 * Math.PI * quick;
    this.stiff = w * w;
    this.brake = 2 * damping * w;
  }

  /** Jumps to the goal, without any swing left. */
  reset(): void {
    this.fresh = true;
  }

  follow(goal: Quaternion, dtMs: number): Quaternion {
    if (this.fresh) {
      this.fresh = false;
      this.speed.set(0, 0, 0);
      return this.at.copy(goal);
    }
    const steps = Math.max(1, Math.ceil(dtMs / STEP_MS));
    const h = dtMs / steps / 1000;
    const { error, turn, speed, at } = this;
    for (let i = 0; i < steps; i++) {
      error.copy(at).conjugate().premultiply(goal);
      if (error.w < 0) error.set(-error.x, -error.y, -error.z, -error.w);
      const sin = Math.hypot(error.x, error.y, error.z);
      const pull = sin < 1e-6 ? 2 : (2 * Math.atan2(sin, error.w)) / sin;
      speed.x += (this.stiff * error.x * pull - this.brake * speed.x) * h;
      speed.y += (this.stiff * error.y * pull - this.brake * speed.y) * h;
      speed.z += (this.stiff * error.z * pull - this.brake * speed.z) * h;
      speed.clampLength(0, TOP_SPEED);
      const angle = speed.length() * h;
      if (angle < 1e-7) continue;
      const s = Math.sin(angle / 2) / (angle / h);
      at.premultiply(turn.set(speed.x * s, speed.y * s, speed.z * s, Math.cos(angle / 2))).normalize();
    }
    return at;
  }
}
