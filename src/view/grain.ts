import { Data3DTexture, LinearFilter, RedFormat, RepeatWrapping } from 'three';

let made: Data3DTexture | null = null;

/** Fine random grain in three dimensions, spread evenly from 0 to 1. Fur, skin and eyes all take their detail from it. */
export function grain(): Data3DTexture {
  if (made) return made;
  const n = 64;
  let seed = 7;
  const random = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
  let field = Float32Array.from({ length: n ** 3 }, random);
  // One soft pass makes each grain about two cells wide.
  const at = (f: Float32Array, x: number, y: number, z: number): number => f[((z + n) % n) * n * n + ((y + n) % n) * n + ((x + n) % n)];
  for (const [dx, dy, dz] of [[1, 0, 0], [0, 1, 0], [0, 0, 1]]) {
    const next = new Float32Array(field.length);
    for (let z = 0, i = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++, i++) next[i] = at(field, x, y, z) * 0.5 + (at(field, x + dx, y + dy, z + dz) + at(field, x - dx, y - dy, z - dz)) * 0.25;
    field = next;
  }
  // Spread the values evenly, so a threshold of 0.7 keeps exactly 30%.
  const order = Array.from(field.keys()).sort((a, b) => field[a] - field[b]);
  const data = new Uint8Array(field.length);
  order.forEach((i, rank) => (data[i] = Math.floor((rank / order.length) * 256)));
  made = new Data3DTexture(data, n, n, n);
  made.format = RedFormat;
  made.minFilter = made.magFilter = LinearFilter;
  made.wrapS = made.wrapT = made.wrapR = RepeatWrapping;
  made.unpackAlignment = 1;
  made.needsUpdate = true;
  return made;
}
