/** How the player has zoomed in. `x` and `y` are how far the middle of the view has moved, as shares of the screen. */
export interface Zoom {
  scale: number;
  x: number;
  y: number;
}

export const WHOLE: Zoom = { scale: 1, x: 0, y: 0 };
export const MOST = 4;

/** Keeps the view inside the picture. */
function inside(z: Zoom): Zoom {
  const scale = Math.min(MOST, Math.max(1, z.scale));
  const room = 0.5 - 0.5 / scale;
  const clamp = (v: number): number => Math.min(room, Math.max(-room, v)) + 0;
  return { scale, x: clamp(z.x), y: clamp(z.y) };
}

/** Zooms by `factor` while the spot under the fingers stays under the fingers. `px` and `py` run from 0 to 1 across the screen. */
export function zoomAt(z: Zoom, factor: number, px: number, py: number): Zoom {
  const scale = Math.min(MOST, Math.max(1, z.scale * factor));
  const shift = (p: number): number => (p - 0.5) * (1 / z.scale - 1 / scale);
  return inside({ scale, x: z.x + shift(px), y: z.y + shift(py) });
}

/** Moves the view along with a finger. `dx` and `dy` are shares of the screen. */
export function panBy(z: Zoom, dx: number, dy: number): Zoom {
  return inside({ ...z, x: z.x - dx / z.scale, y: z.y - dy / z.scale });
}
