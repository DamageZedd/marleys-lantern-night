export const BRANCHES = 3;
export const TAIL_SLOT = BRANCHES;

export type Color = 0 | 1 | 2 | 3 | 4 | 5;
export type SpotKind = 'post' | 'house' | 'tree' | 'water';

/** A lantern in the village. x is right, y is up, z is toward the front. */
export interface Spot {
  id: number;
  color: Color;
  kind: SpotKind;
  x: number;
  y: number;
  z: number;
  neighbors: number[];
}

export interface Town {
  spots: Spot[];
  lampNeighbors: number[];
  /** Steps from the lamp. Spots beside the lamp are 1. */
  distance: number[];
}

export interface Jar {
  color: Color;
  count: number;
}

export interface Group {
  color: Color;
  count: number;
  /** 0 to 2 are branches, TAIL_SLOT is Marley's tail. */
  slot: number;
}

export interface GameState {
  lit: boolean[];
  /** The first jar in each column is the front one. */
  columns: Jar[][];
  /** Oldest group first. */
  waiting: Group[];
  peakWaiting: number;
  usedTail: boolean;
  status: 'playing' | 'won' | 'lost';
}

export type GameEvent =
  | { type: 'pour'; column: number; jar: Jar }
  | { type: 'land'; spot: number; from: 'jar' | number; chain: number }
  | { type: 'park'; slot: number; color: Color; count: number }
  /** A waiting group flies on to a better place: from the tail to a branch that is free again. */
  | { type: 'move'; from: number; slot: number; color: Color; count: number }
  | { type: 'win' }
  | { type: 'lose' };
