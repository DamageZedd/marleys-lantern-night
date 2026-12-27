/** The middle of Marley's neck, and the direction the neck points, as collars are built. */
const NECK = { y: 0.989, z: 0.517, up: 0.867, forward: 0.498 };
const TURNS = 72;
const ROWS = 40;
const ROW = 0.014;
/** Below this height, seen along the neck, everything hangs from the collar. */
const HANGS = -0.035;
const GAP = 0.008;
const MOST = 0.16;

const mod = (a: number): number => ((a % TURNS) + TURNS) % TURNS;
const smooth = (x: number): number => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };

interface Spot {
  turn: number;
  row: number;
  height: number;
  far: number;
  sin: number;
  cos: number;
}

/** Where a point is around the neck. Turn 0 is the front of the throat. */
function spot(points: ArrayLike<number>, i: number): Spot {
  const x = points[i];
  const y = points[i + 1] - NECK.y;
  const z = points[i + 2] - NECK.z;
  const far = Math.hypot(x, z) || 1e-6;
  const height = y * NECK.up + z * NECK.forward;
  return { turn: (Math.atan2(x, z) / (2 * Math.PI)) * TURNS, row: Math.round(height / ROW) + ROWS - 8, height, far, sin: x / far, cos: z / far };
}

/** The widest value nearby, then an even blend, so a stiff charm moves as one piece. */
function spread(values: Float32Array, reach: number): Float32Array {
  const widest = values.map((_, a) => { let m = 0; for (let k = -reach; k <= reach; k++) m = Math.max(m, values[mod(a + k)]); return m; });
  const blend = Math.max(1, reach - 2);
  return widest.map((_, a) => { let sum = 0; for (let k = -blend; k <= blend; k++) sum += widest[mod(a + k)]; return sum / (2 * blend + 1); });
}

/** Moves the front of a collar and its charm outward, just far enough to lie on top of the outfit. */
export function layOver(collar: Float32Array, outfit: ArrayLike<number>): Float32Array {
  const cloth = new Float32Array(TURNS * ROWS);
  for (let i = 0; i < outfit.length; i += 3) {
    const { turn, row, far, cos } = spot(outfit, i);
    if (cos < -0.35 || row < 0 || row >= ROWS || far > 0.6) continue;
    // Cloth has few points, so each one also counts for its neighbors.
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      if (row + b < 0 || row + b >= ROWS) continue;
      const cell = mod(Math.round(turn) + a) * ROWS + row + b;
      cloth[cell] = Math.max(cloth[cell], far);
    }
  }
  const spots = Array.from({ length: collar.length / 3 }, (_, i) => spot(collar, i * 3));
  const inner = new Float32Array(TURNS * ROWS).fill(Infinity);
  for (const { turn, row, far } of spots) {
    if (row < 0 || row >= ROWS) continue;
    const cell = mod(Math.round(turn)) * ROWS + row;
    inner[cell] = Math.min(inner[cell], far);
  }
  const band = new Float32Array(TURNS);
  const charm = new Float32Array(TURNS);
  for (let a = 0; a < TURNS; a++) for (let row = 0; row < ROWS; row++) {
    const cell = a * ROWS + row;
    if (!cloth[cell] || inner[cell] === Infinity) continue;
    // The back may disappear into a hood; only the front has to be on top.
    const front = smooth((Math.cos((a / TURNS) * 2 * Math.PI) + 0.35) / 0.6);
    const need = Math.max(0, Math.min(MOST, cloth[cell] + GAP - inner[cell])) * front;
    const part = (row - ROWS + 8) * ROW < HANGS ? charm : band;
    part[a] = Math.max(part[a], need);
  }
  const near = spread(band, 3);
  const low = spread(charm, 7).map((d, a) => Math.max(d, near[a]));
  if (!low.some((d) => d > 0)) return collar;
  const at = (values: Float32Array, turn: number): number => {
    const a = Math.floor(turn);
    return values[mod(a)] + (values[mod(a + 1)] - values[mod(a)]) * (turn - a);
  };
  const out = collar.slice();
  spots.forEach(({ turn, height, sin, cos }, i) => {
    const hanging = smooth((HANGS + 0.012 - height) / 0.04);
    const push = at(near, turn) * (1 - hanging) + at(low, turn) * hanging;
    out[i * 3] += sin * push;
    out[i * 3 + 2] += cos * push;
  });
  return out;
}
