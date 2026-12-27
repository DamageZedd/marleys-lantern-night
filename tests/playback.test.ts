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

test('the jar tips at once and the first firefly lands after 1550 ms', () => {
  const { seen, playback, run } = recorder();
  playback.push([pour(), land(5)]);
  run(1);
  expect(seen.map((s) => s.event.type)).toEqual(['pour']);
  run(1548);
  expect(seen.length).toBe(1);
  run(1);
  expect(seen[1].event).toEqual(land(5));
  expect(playback.idle).toBe(true);
});

test('fireflies land 60 ms apart, with a 420 ms pause before each chain', () => {
  const { seen, playback, run } = recorder();
  playback.push([pour(), land(1), land(2), land(3, 1)]);
  run(4000);
  const times = seen.slice(1).map((s) => s.at);
  expect(times[1] - times[0]).toBe(60);
  expect(times[2] - times[1]).toBe(480);
});

test('events arrive in order, with winning last', () => {
  const { seen, playback, run } = recorder();
  const events = [pour(), land(1), land(2, 1), park, { type: 'win' } as GameEvent];
  playback.push(events);
  run(6000);
  expect(seen.map((s) => s.event)).toEqual(events);
});

test('quick taps tip their jars at once, and every firefly still lands once and in order', () => {
  const { seen, playback, run } = recorder();
  playback.push([pour(0), land(1), land(2)]);
  run(100);
  playback.push([pour(1), land(3), park]);
  run(100);
  playback.push([pour(2), land(4)]);
  run(8000);
  expect(seen.filter((s) => s.event.type === 'pour').map((s) => s.at)).toEqual([1, 101, 201]);
  expect(seen.filter((s) => s.event.type !== 'pour').map((s) => s.event)).toEqual([land(1), land(2), land(3), park, land(4)]);
  expect(playback.idle).toBe(true);
});

test('quick taps never make a firefly fly faster', () => {
  const { playback, run } = recorder();
  playback.push([pour(), land(1), land(2), land(3)]);
  playback.push([pour(1), land(4)]);
  run(800);
  const before = playback.flights().find((f) => 'spot' in f.to && f.to.spot === 1)!.progress;
  run(120);
  const after = playback.flights().find((f) => 'spot' in f.to && f.to.spot === 1)!.progress;
  expect(after - before).toBeCloseTo(0.1);
});

test('fireflies leave a branch only after the light that frees them has landed', () => {
  const { seen, playback, run } = recorder();
  playback.push([pour(), park]);
  playback.push([pour(1), land(1), { ...land(2, 1), from: 2 } as GameEvent]);
  let left = 0;
  for (let ms = 1; ms < 8000 && !left; ms++) {
    run(1);
    if (playback.flights().some((f) => f.from === 2)) left = ms;
  }
  expect(left).toBeGreaterThanOrEqual(seen.find((s) => s.event === park)!.at);
});

test('a long pause, such as a locked phone, moves time by only 50 ms', () => {
  const { seen, playback, run } = recorder();
  playback.push([pour(), land(1)]);
  playback.update(60_000);
  expect(seen.length).toBe(1);
  run(1499);
  expect(seen.length).toBe(1);
  run(1);
  expect(seen.length).toBe(2);
});

test('flights report where each firefly is going and how far along it is', () => {
  const { playback, run } = recorder();
  playback.push([pour(), land(7), park]);
  expect(playback.flights()).toEqual([]);
  run(950);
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

test('nothing happens until Marley reaches the jar', () => {
  const { seen, playback, run } = recorder();
  playback.push([pour(), land(1)], 500);
  run(499);
  expect(seen).toEqual([]);
  expect(playback.idle).toBe(false);
  run(1);
  expect(seen.map((s) => s.event.type)).toEqual(['pour']);
  run(1550);
  expect(seen.length).toBe(2);
});

test('fireflies leave the tail after the branch is free, and fly there', () => {
  const seen: string[] = [];
  const playback = new Playback((e) => seen.push(e.type));
  playback.push([
    { type: 'pour', column: 0, jar: { color: 0, count: 1 } },
    { type: 'land', spot: 0, from: 'jar', chain: 0 },
    { type: 'land', spot: 1, from: 0, chain: 1 },
    { type: 'move', from: 3, slot: 0, color: 2, count: 2 },
  ]);
  let flew = false;
  for (let i = 0; i < 400 && !playback.idle; i++) {
    playback.update(16);
    flew ||= playback.flights().some((f) => f.event.type === 'move' && f.from === 3 && 'slot' in f.to && f.to.slot === 0);
  }
  expect(seen).toEqual(['pour', 'land', 'land', 'move']);
  expect(flew).toBe(true);
});
