const FULL_AT = 12;
const LARGEST_AT = 70;

/** How much of its full width the village board has. It fills the screen from level 12 on. */
export function boardSize(level: number): number {
  return 0.8 + 0.2 * Math.min(1, (level - 1) / (FULL_AT - 1));
}

/** The size of the room, Kaitlyn, Marley and the jars next to the table. They shrink beside bigger and bigger maps, so the table looks larger. */
export function roomSize(level: number): number {
  return 1 - 0.26 * Math.max(0, Math.min(1, (level - FULL_AT) / (LARGEST_AT - FULL_AT)));
}

/** The room shrinks toward this edge of the table, where Kaitlyn sits. */
export const TABLE_BACK = -5.5;
