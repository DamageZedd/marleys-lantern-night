import { expect, test } from 'vitest';
import { fromCode, toCode } from '../src/backup.ts';
import { patternWins, solve } from '../src/game/players.ts';
import { NIGHT_REWARD, nightOf, NO_NIGHT, resultText, tonight, triedTonight, wonTonight } from '../src/game/tonight.ts';
import { DEFAULTS, readSettings } from '../src/settings.ts';

const first = nightOf(new Date(2026, 11, 27, 20));

test('everyone gets the same village all evening, and a new one the next morning', () => {
  expect(nightOf(new Date(2026, 11, 27, 9))).toBe(first);
  expect(nightOf(new Date(2026, 11, 28, 1, 30))).toBe(first);
  expect(nightOf(new Date(2026, 11, 28, 4))).toBe(first + 1);
  expect(nightOf(new Date(2027, 0, 1, 12))).toBe(first + 5);
});

test('the clock change never skips or repeats a night', () => {
  let last = nightOf(new Date(2027, 0, 1, 12));
  for (let day = 2; day < 400; day++) {
    const next = nightOf(new Date(2027, 0, day, 12));
    expect(next).toBe(last + 1);
    last = next;
  }
});

test('a village belongs to one night', () => {
  const look = (n: number) => JSON.stringify([tonight(n).town.spots, tonight(n).columns]);
  expect(look(first)).toBe(look(first));
  expect(tonight(first).night).toBe(first);
  expect(new Set(Array.from({ length: 40 }, (_, i) => look(first + i))).size).toBe(40);
});

test('every village of the coming month can earn three paws, and never by a tapping pattern', () => {
  for (let n = first; n < first + 31; n++) {
    const { town, columns } = tonight(n);
    expect(patternWins(town, columns), `night ${n}`).toEqual([]);
    expect(solve(town, columns, 2, 60_000), `night ${n}`).not.toBeNull();
  }
}, 60_000);

test('the first win of a night pays once and remembers the try', () => {
  let t = triedTonight(triedTonight(NO_NIGHT, first), first);
  const win = wonTonight(t, first, 2);
  expect(win.coins).toBe(NIGHT_REWARD);
  expect(win.tonight).toMatchObject({ night: first, paws: 2, wonOn: 2, lit: 1 });
  t = triedTonight(win.tonight, first);
  const better = wonTonight(t, first, 3);
  expect(better.coins).toBe(0);
  expect(better.tonight).toMatchObject({ paws: 3, wonOn: 2, lit: 1 });
  expect(wonTonight(better.tonight, first, 1).tonight.paws).toBe(3);
  const next = wonTonight(triedTonight(better.tonight, first + 1), first + 1, 1);
  expect(next).toMatchObject({ coins: NIGHT_REWARD, tonight: { paws: 1, wonOn: 1, lit: 2 } });
});

test('the result reads well in a chat', () => {
  expect(resultText({ night: first, tries: 1, wonOn: 1, paws: 3, lit: 1 })).toBe("Marley's Lantern Night, December 27\n🐾🐾🐾 on the first try\nCan you beat that?");
  expect(resultText({ night: first, tries: 4, wonOn: 3, paws: 1, lit: 1 })).toContain('🐾 on try 3');
});

test('the night is saved, survives a backup, and damage is dropped', () => {
  const t = { night: first, tries: 2, wonOn: 2, paws: 3 as const, lit: 9 };
  const mine = { ...DEFAULTS, tonight: t };
  expect(readSettings(JSON.parse(JSON.stringify(mine))).tonight).toEqual(t);
  expect(fromCode(toCode(mine), DEFAULTS)?.tonight).toEqual(t);
  for (const bad of [undefined, 7, null, { night: 'x' }, { ...t, paws: 9 }, { ...t, lit: -1 }]) expect(readSettings({ tonight: bad }).tonight).toEqual(NO_NIGHT);
});
