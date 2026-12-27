import { afterEach, expect, test, vi } from 'vitest';
import { Music, TRACKS } from '../src/audio/music.ts';

/** Just enough of an audio player to follow what the music does. */
class FakePlayer {
  src = '';
  volume = 1;
  paused = true;
  preload = '';
  refuse = false;
  played: string[] = [];
  onended: (() => void) | null = null;
  onerror: (() => void) | null = null;
  play = (): Promise<void> => {
    if (this.refuse) return Promise.reject(new Error('needs a tap'));
    this.paused = false;
    this.played.push(this.src);
    return Promise.resolve();
  };
  pause = (): void => {
    this.paused = true;
  };
}
const made = () => {
  const player = new FakePlayer();
  return { player, music: new Music(() => player as unknown as HTMLAudioElement) };
};
afterEach(() => vi.useRealTimers());

test('nothing plays before the first tap', () => {
  const { player } = made();
  expect(player.played).toEqual([]);
});

test('every track plays once before any repeats, and never twice in a row', () => {
  const { player, music } = made();
  music.unlock();
  for (let i = 1; i < TRACKS.length * 3; i++) player.onended!();
  expect(new Set(player.played.slice(0, TRACKS.length)).size).toBe(TRACKS.length);
  for (let i = 1; i < player.played.length; i++) expect(player.played[i]).not.toBe(player.played[i - 1]);
});

test('more taps do not restart the track', () => {
  const { player, music } = made();
  music.unlock();
  music.unlock();
  expect(player.played.length).toBe(1);
});

test('a phone that refuses the first try plays on the next tap', async () => {
  const { player, music } = made();
  player.refuse = true;
  music.unlock();
  await Promise.resolve();
  player.refuse = false;
  music.unlock();
  expect(player.paused).toBe(false);
});

test('sliding the music to zero pauses it, and back up resumes the same track', () => {
  const { player, music } = made();
  music.unlock();
  music.setVolume(0);
  expect(player.paused).toBe(true);
  music.unlock();
  expect(player.paused).toBe(true);
  const track = player.src;
  music.setVolume(0.5);
  expect(player.paused).toBe(false);
  expect(player.src).toBe(track);
});

test('leaving the game pauses the music and coming back resumes it', () => {
  const { player, music } = made();
  music.unlock();
  music.setAway(true);
  expect(player.paused).toBe(true);
  music.unlock();
  expect(player.paused).toBe(true);
  music.setAway(false);
  expect(player.paused).toBe(false);
});

test('game sounds dip the music but never stop it', () => {
  vi.useFakeTimers();
  const { player, music } = made();
  music.unlock();
  const full = player.volume;
  music.dip(400);
  vi.advanceTimersByTime(300);
  expect(player.volume).toBeLessThan(full * 0.8);
  expect(player.volume).toBeGreaterThan(full * 0.4);
  expect(player.paused).toBe(false);
  music.dip(400); // Another sound keeps it down a little longer.
  vi.advanceTimersByTime(300);
  expect(player.volume).toBeLessThan(full * 0.8);
  vi.advanceTimersByTime(3000);
  expect(player.volume).toBeCloseTo(full, 5);
  expect(player.played.length).toBe(1);
});

test('a short sound does not end the dip of a long one', () => {
  vi.useFakeTimers();
  const { player, music } = made();
  music.unlock();
  const full = player.volume;
  music.dip(6000);
  music.dip(300);
  vi.advanceTimersByTime(4000);
  expect(player.volume).toBeLessThan(full * 0.8);
  vi.advanceTimersByTime(4000);
  expect(player.volume).toBeCloseTo(full, 5);
});

test('broken files are skipped, but it does not try forever', () => {
  const { player, music } = made();
  music.unlock();
  for (let i = 0; i < 100; i++) player.onerror!();
  expect(player.played.length).toBeLessThanOrEqual(TRACKS.length + 1);
});

test('the slider changes the volume right away, also while a sound dips it', () => {
  vi.useFakeTimers();
  const { player, music } = made();
  music.setVolume(1);
  music.unlock();
  const loud = player.volume;
  music.setVolume(0.25);
  expect(player.volume).toBeCloseTo(loud / 4, 5);
  music.dip(500);
  vi.advanceTimersByTime(300);
  expect(player.volume).toBeLessThan(loud / 4);
  music.setVolume(1);
  vi.advanceTimersByTime(3000);
  expect(player.volume).toBeCloseTo(loud, 5);
  expect(loud).toBeLessThanOrEqual(1);
});
