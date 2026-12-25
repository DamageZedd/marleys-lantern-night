/** Where everything stands on the tray. Units are shared with the 3D models: x right, y up, z toward the front corner's left side. */

/** Half the width of the grass. */
export const TRAY = 6;

export interface Place {
  x: number;
  z: number;
  /** Turn around the up axis, in radians. 0 faces +z. */
  turn: number;
}

export type HouseKind = 'cottage' | 'cottage2' | 'bakery';
export interface HousePlace extends Place {
  kind: HouseKind;
}

const EAST = Math.PI / 2;

/** The stream runs along z, with a bridge in the middle. Houses face the street on their side. */
export const HOUSES: HousePlace[] = [
  { kind: 'cottage', x: -4.3, z: -4, turn: EAST },
  { kind: 'cottage2', x: -4.3, z: -0.1, turn: EAST },
  { kind: 'bakery', x: -4.2, z: 3.9, turn: EAST },
  { kind: 'cottage2', x: 4.2, z: -4.1, turn: 0 },
  { kind: 'cottage', x: 4.3, z: -0.4, turn: 0 },
  { kind: 'cottage2', x: 4.2, z: 3.6, turn: 0 },
];
export const TREES: (Place & { size: number })[] = [
  { x: -5.4, z: -5.4, turn: 0, size: 1 }, { x: -1.9, z: -5.2, turn: 1, size: 0.85 }, { x: 1.9, z: -5.3, turn: 2, size: 1 },
  { x: 5.4, z: -2.2, turn: 3, size: 0.8 }, { x: -5.4, z: -2.1, turn: 4, size: 0.8 }, { x: -5.4, z: 1.9, turn: 5, size: 0.9 },
  { x: 5.4, z: 1.7, turn: 0.5, size: 0.9 }, { x: 1.9, z: 5.2, turn: 1.5, size: 0.75 },
];
export const BRIDGE: Place = { x: 0, z: 0, turn: 0 };
/** The first lamp, always lit. The light starts here. */
export const START = { x: 0, y: 1.5, z: 0 };

export type LanternKind = 'post' | 'house' | 'tree' | 'water';
export interface Lantern {
  kind: LanternKind;
  x: number;
  y: number;
  z: number;
}

function build(): Lantern[] {
  const all: Lantern[] = [];
  const add = (kind: LanternKind, x: number, y: number, z: number): void => {
    const near = all.some((a) => Math.hypot(a.x - x, a.y - y, a.z - z) < 0.72);
    if (!near && Math.hypot(x - START.x, z - START.z) > 0.7) all.push({ kind, x, y, z });
  };
  // Lamp posts along both streets and at the corners of the bridge.
  for (const side of [-1, 1]) {
    for (const end of [-1, 1]) add('post', side * 1.45, 1.15, end * 0.75);
    for (let i = 0; i < 9; i++) if (i !== 4) add('post', side * 2.35, 1.15, -4.8 + i * 1.2);
  }
  // Each house has lanterns along the two walls that face the camera, and one on its roof.
  for (const h of HOUSES) {
    for (const along of [-0.85, 0, 0.85]) {
      add('house', h.x + 1.35, 0.95, h.z + along);
      add('house', h.x + along, 0.95, h.z + 1.4);
    }
    add('house', h.x, 2.75, h.z);
  }
  for (const t of TREES) {
    add('tree', t.x + 0.55 * t.size, 1.55 * t.size, t.z + 0.55 * t.size);
    add('tree', t.x, 2.45 * t.size, t.z);
  }
  // Lily lanterns float on the stream.
  for (const z of [-4.6, -3.2, -1.9, 1.9, 3.2, 4.6]) add('water', Math.sin(z) * 0.3, 0.15, z);
  return all;
}

export const LANTERNS: Lantern[] = build();
