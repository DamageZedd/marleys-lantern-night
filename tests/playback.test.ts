import { expect, test } from 'vitest';
import type { GameEvent } from '../src/game/types.ts';
import { Playback } from '../src/view/playback.ts';

const pour = (column = 0): GameEvent => ({ type: 'pour', column, jar: { color: 0, count: 2 } });
const land = (spot: number, chain = 0): GameEvent => ({ type: 'land', spot, from: chain ? 1 : 'jar', chain });
const park: GameEvent = { type: 'park', slot: 2, color: 0, count: 3 };

function recorder() {
  const seen: { at: number; event: GameEvent }[] = [];
  let at = 0;
  const playback = new Playback((event) => seen.push({ at, event }));
  const run = (ms: number) => {
    for (let i = 0; i < ms; i++) {
      at++;
      playback.update(1);
    }
  };
  return { seen, playback, run };
}

test('the jar tips at once and the first firefly lands after 800 ms', () => {
  const { seen, playback, run } = recorder();
  playback.push([pour(), land(5)]);
  run(1);
  expect(seen.map((s) => s.event.type)).toEqual(['pour']);
  run(798);
  expect(seen.length).toBe(1);
  run(1);
  expect(seen[1].event).toEqual(land(5));
  expect(playback.idle).toBe(true);
});

test('fireflies land 18 ms apart, with a 180 ms pause before each chain', () => {
  const { seen, playback, run } = recorder();
  playback.push([pour(), land(1), land(2), land(3, 1)]);
  run(2000);
  const times = seen.slice(1).map((s) => s.at);
  expect(times[1] - times[0]).toBe(18);
  expect(times[2] - times[1]).toBe(198);
});

test('events arrive in order, with winning last', () => {
  const { seen, playback, run } = recorder();
  const events = [pour(), land(1), land(2, 1), park, { type: 'win' } as GameEvent];
  playback.push(events);
  run(3000);
  expect(seen.map((s) => s.event)).toEqual(events);
});

test('quick taps play every event exactly once and in order', () => {
  const { seen, playback, run } = recorder();
  const first = [pour(0), land(1), land(2)];
  const second = [pour(1), land(3), park];
  const third = [pour(2), land(4)];
  playback.push(first);
  playback.push(second);
  playback.push(third);
  run(5000);
  expect(seen.map((s) => s.event)).toEqual([...first, ...second, ...third]);
  expect(playback.idle).toBe(true);
});

test('a queued tap speeds up the one that is playing', () => {
  const slow = recorder();
  slow.playback.push([pour(), land(1)]);
  slow.run(3000);
  const fast = recorder();
  fast.playback.push([pour(), land(1)]);
  fast.playback.push([pour(1), land(2)]);
  fast.run(3000);
  expect(slow.seen[1].at).toBe(800);
  expect(fast.seen[1].at).toBe(320);
});

test('a long pause, such as a locked phone, moves time by only 50 ms', () => {
  const { seen, playback, run } = recorder();
  playback.push([pour(), land(1)]);
  playback.update(60_000);
  expect(seen.length).toBe(1);
  run(749);
  expect(seen.length).toBe(1);
  run(1);
  expect(seen.length).toBe(2);
});

test('flights report where each firefly is going and how far along it is', () => {
  const { playback, run } = recorder();
  playback.push([pour(), land(7), park]);
  expect(playback.flights()).toEqual([]);
  run(575);
  const [flight, ...rest] = playback.flights();
  expect(flight.to).toEqual({ spot: 7 });
  expect(flight.from).toBe('jar');
  expect(flight.progress).toBeCloseTo(0.5);
  expect(rest[0].to).toEqual({ slot: 2 });
});

test('clearing drops everything', () => {
  const { seen, playback, run } = recorder();
  playback.push([pour(), land(1)]);
  playback.push([pour(1), land(2)]);
  playback.clear();
  expect(playback.idle).toBe(true);
  run(3000);
  expect(seen).toEqual([]);
  expect(playback.flights()).toEqual([]);
});

test('a loss waits until the jar has been knocked over, even when nothing lands', () => {
  const { seen, playback, run } = recorder();
  playback.push([pour(), { type: 'lose' }]);
  run(499);
  expect(seen.map((s) => s.event.type)).toEqual(['pour']);
  run(1);
  expect(seen.map((s) => s.event.type)).toEqual(['pour', 'lose']);
});
