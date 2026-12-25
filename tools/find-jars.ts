/** Finds jar orders that meet the difficulty targets. Run: node tools/find-jars.ts */
import { makeJars, ORDERS, TARGETS } from '../src/game/jars.ts';
import type { Difficulty } from '../src/game/jars.ts';
import { carefulPick, randomPick, solve, winRate } from '../src/game/players.ts';
import { firstTown } from '../src/game/town.ts';

const GAMES = 500;
const LAST_SEED = 5_000;
const town = firstTown();

for (const difficulty of Object.keys(ORDERS) as Difficulty[]) {
  const { min, max } = ORDERS[difficulty];
  const target = TARGETS[difficulty];
  const meetsTargets = (seed: number): string | null => {
    const columns = makeJars(town, seed, min, max);
    const random = winRate(town, columns, randomPick, GAMES, 1);
    if (random < target.random[0] || random > target.random[1]) return null;
    const careful = winRate(town, columns, carefulPick, GAMES, 1);
    if (careful < target.careful || !solve(town, columns, 3)) return null;
    return `random ${random}, careful ${careful}, jars ${columns.flat().length}`;
  };

  let found: string | null = null;
  for (let seed = 1; seed <= LAST_SEED && !found; seed++) {
    const result = meetsTargets(seed);
    if (result) found = `seed ${seed}: ${result}`;
  }
  console.log(`${difficulty}: ${found ?? 'nothing found'}`);
}
