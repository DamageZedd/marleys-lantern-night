import { expect, test } from 'vitest';
import { GAP_MS, Mischief } from '../src/view/mischief.ts';
import type { Act } from '../src/view/mischief.ts';
import { rng } from '../src/game/random.ts';

/** Runs for a while and lists what Marley did, and when. */
function run(m: Mischief, ms: number, free: (now: number) => boolean = () => true): [Act, number][] {
  const acts: [Act, number][] = [];
  for (let now = 0; now < ms; now += 50) {
    const act = m.update(50, free(now));
    if (act) acts.push([act, now]);
  }
  return acts;
}

test('Marley is silly now and then, not all the time', () => {
  const acts = run(new Mischief(rng(1)), 600_000);
  expect(acts.length).toBeGreaterThan(8);
  acts.slice(1).forEach(([, at], i) => expect(at - acts[i][1]).toBeGreaterThanOrEqual(GAP_MS));
  acts.slice(1).forEach(([act], i) => expect(act).not.toBe(acts[i][0]));
  expect(new Set(acts.map(([act]) => act)).size).toBe(4);
});

test('he never starts while the game is busy', () => {
  expect(run(new Mischief(rng(2)), 300_000, () => false)).toEqual([]);
});

test('someone who taps every few seconds never finds him asleep on the village', () => {
  const m = new Mischief(rng(3));
  const seen: Act[] = [];
  for (let now = 0; now < 900_000; now += 50) {
    if (now % 6000 === 0) m.touch();
    const act = m.update(50, true);
    if (act) seen.push(act);
  }
  expect(seen.length).toBeGreaterThan(5);
  expect(seen).not.toContain('nap');
});

test('he finishes his washing before he is silly, and still finds time for a nap', () => {
  const m = new Mischief(rng(4));
  const seen: Act[] = [];
  for (let now = 0; now < 900_000; now += 50) {
    const washing = now % 20_000 < 7000;
    const act = m.update(50, true, washing);
    if (act) {
      expect(washing).toBe(false);
      seen.push(act);
    }
  }
  expect(seen.length).toBeGreaterThan(8);
  expect(seen).toContain('nap');
});
