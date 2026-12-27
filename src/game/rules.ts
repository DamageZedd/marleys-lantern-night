import { TAIL_SLOT } from './types.ts';
import type { Color, GameEvent, GameState, Jar, Spot, Town } from './types.ts';

export function makeTown(spots: Spot[], lampNeighbors: number[]): Town {
  const distance = spots.map(() => Infinity);
  let edge = lampNeighbors;
  for (let step = 1; edge.length > 0; step++) {
    const next: number[] = [];
    for (const id of edge) {
      if (distance[id] !== Infinity) continue;
      distance[id] = step;
      next.push(...spots[id].neighbors);
    }
    edge = next;
  }
  return { spots, lampNeighbors, distance };
}

export function newGame(town: Town, columns: Jar[][]): GameState {
  return {
    lit: town.spots.map(() => false),
    columns,
    waiting: [],
    peakWaiting: 0,
    usedTail: false,
    status: 'playing',
  };
}

/** Lanterns that light could reach next: beside the middle lantern, or beside one that is lit. */
export function reachable(town: Town, lit: ArrayLike<boolean | number>): number[] {
  return town.spots.filter((s) => !lit[s.id] && (town.lampNeighbors.includes(s.id) || s.neighbors.some((n) => lit[n]))).map((s) => s.id);
}

export function openSpots(town: Town, lit: boolean[], color: Color): number[] {
  return town.spots
    .filter(
      (s) =>
        s.color === color &&
        !lit[s.id] &&
        (town.distance[s.id] === 1 || s.neighbors.some((n) => lit[n])),
    )
    .map((s) => s.id)
    .sort((a, b) => town.distance[a] - town.distance[b] || a - b);
}

export function tap(
  town: Town,
  state: GameState,
  column: number,
): { state: GameState; events: GameEvent[] } {
  const jar = state.columns[column]?.[0];
  if (state.status !== 'playing' || !jar) return { state, events: [] };

  const lit = [...state.lit];
  const events: GameEvent[] = [{ type: 'pour', column, jar }];
  let waiting = state.waiting.map((g) => ({ ...g }));
  const poured = { color: jar.color, count: jar.count };
  let chain = 0;

  const landAll = (group: { color: Color; count: number }, from: 'jar' | number): boolean => {
    let landed = false;
    while (group.count > 0) {
      const open = openSpots(town, lit, group.color);
      if (open.length === 0) break;
      if (!landed && from !== 'jar') chain++;
      landed = true;
      lit[open[0]] = true;
      group.count--;
      events.push({ type: 'land', spot: open[0], from, chain });
    }
    return landed;
  };

  let moved = true;
  while (moved) {
    moved = landAll(poured, 'jar');
    for (const group of waiting) moved = landAll(group, group.slot) || moved;
    waiting = waiting.filter((g) => g.count > 0);
  }

  const columns = state.columns.map((jars, i) => (i === column ? jars.slice(1) : jars));
  const freeSlot = (): number => {
    let slot = 0;
    while (waiting.some((g) => g.slot === slot)) slot++;
    return slot;
  };
  const onTail = waiting.find((g) => g.slot === TAIL_SLOT);
  if (onTail && freeSlot() < TAIL_SLOT) {
    onTail.slot = freeSlot();
    events.push({ type: 'move', from: TAIL_SLOT, slot: onTail.slot, color: onTail.color, count: onTail.count });
  }

  let { usedTail } = state;
  let status: GameState['status'] = 'playing';

  if (poured.count > 0) {
    const slot = freeSlot();
    if (slot > TAIL_SLOT) {
      status = 'lost';
      events.push({ type: 'lose' });
    } else {
      waiting.push({ ...poured, slot });
      usedTail ||= slot === TAIL_SLOT;
      events.push({ type: 'park', slot, color: poured.color, count: poured.count });
    }
  }
  if (lit.every(Boolean)) {
    status = 'won';
    events.push({ type: 'win' });
  }

  const peakWaiting = Math.max(state.peakWaiting, waiting.length);
  return { state: { lit, columns, waiting, peakWaiting, usedTail, status }, events };
}

export function paws(state: GameState): 0 | 1 | 2 | 3 {
  if (state.status !== 'won') return 0;
  if (state.peakWaiting <= 2) return 3;
  return state.usedTail ? 1 : 2;
}
