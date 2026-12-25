import { makeTown, tap } from '../src/game/rules.ts';
import type { Color, GameState, Jar, Town } from '../src/game/types.ts';

export const R: Color = 0;
export const B: Color = 1;

/** Spots in one line, with spot 0 beside the lamp. */
export function line(colors: Color[]): Town {
  return makeTown(
    colors.map((color, id) => ({
      id,
      color,
      kind: 'window' as const,
      x: id,
      y: 0,
      z: 0,
      yaw: 0,
      neighbors: [id - 1, id + 1].filter((n) => n >= 0 && n < colors.length),
      house: null,
    })),
    [0],
  );
}

export function play(town: Town, state: GameState, columns: number[]): GameState {
  return columns.reduce((s, c) => tap(town, s, c).state, state);
}

/** One red spot blocks seven blue ones. */
export function sevenBlue(): { town: Town; columns: Jar[][] } {
  return {
    town: line([R, B, B, B, B, B, B, B]),
    columns: [Array.from({ length: 7 }, () => ({ color: B, count: 1 })), [{ color: R, count: 1 }], []],
  };
}
