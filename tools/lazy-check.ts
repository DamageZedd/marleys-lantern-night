// Counts the levels that can be beaten without looking: node tools/lazy-check.ts [levels]
import { level } from '../src/game/levels.ts';
import { newGame, tap } from '../src/game/rules.ts';

const ORDERS = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
const count = Number(process.argv[2] ?? 200);
const wins: Record<string, number[]> = {};
for (let n = 1; n <= count; n++) {
  const { town, columns } = level(n);
  for (const kind of ['empty', 'around']) for (const order of ORDERS) {
    let state = newGame(town, columns);
    for (let turn = 0; state.status === 'playing' && turn < 999; turn++) {
      const left = order.filter((c) => state.columns[c].length > 0);
      if (kind === 'empty' && left.length > 0) state = tap(town, state, left[0]).state;
      if (kind === 'around') state = tap(town, state, order[turn % 3]).state;
    }
    if (state.status === 'won') (wins[`${kind} ${order.join('')}`] ??= []).push(n);
  }
}
for (const [k, v] of Object.entries(wins)) console.log(k, v.length, v.slice(0, 25).join(' '));
console.log('any', new Set(Object.values(wins).flat()).size, 'of', count);
