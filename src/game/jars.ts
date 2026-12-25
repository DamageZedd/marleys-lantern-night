import { rng } from './players.ts';
import type { Color, Jar, Town } from './types.ts';

export type Difficulty = 'easy' | 'medium' | 'hard';

export interface Order {
  seed: number;
  min: number;
  max: number;
}

/** Share of games each computer player should win. */
export const TARGETS: Record<Difficulty, { random: [number, number]; careful: number }> = {
  easy: { random: [0.7, 1], careful: 0.95 },
  medium: { random: [0.25, 0.45], careful: 0.75 },
  hard: { random: [0.05, 0.2], careful: 0.5 },
};

/** Seeds come from `node tools/find-jars.ts`. */
export const ORDERS: Record<Difficulty, Order> = {
  easy: { seed: 2, min: 14, max: 22 },
  medium: { seed: 10, min: 10, max: 18 },
  hard: { seed: 44, min: 8, max: 14 },
};

export function makeJars(town: Town, seed: number, min: number, max: number): Jar[][] {
  const random = rng(seed);
  const totals = new Map<Color, number>();
  for (const s of town.spots) totals.set(s.color, (totals.get(s.color) ?? 0) + 1);

  const jars: Jar[] = [];
  for (const [color, total] of [...totals].sort((a, b) => a[0] - b[0])) {
    let left = total;
    while (left > 0) {
      const count = Math.min(left, min + Math.floor(random() * (max - min + 1)));
      jars.push({ color, count });
      left -= count;
    }
  }
  for (let i = jars.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [jars[i], jars[j]] = [jars[j], jars[i]];
  }
  const columns: Jar[][] = [[], [], []];
  jars.forEach((jar, i) => columns[i % 3].push(jar));
  return columns;
}
