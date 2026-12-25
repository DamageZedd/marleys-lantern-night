import { afterEach, expect, test, vi } from 'vitest';
import { noteFor, Sound } from '../src/audio/sound.ts';

test('the first note is middle C', () => {
  expect(noteFor(0, 0)).toBeCloseTo(261.63, 2);
});

test('big chains play an octave higher', () => {
  expect(noteFor(0, 3)).toBeCloseTo(noteFor(0, 0) * 2, 5);
});

test('every note is C, D, E, G or A, and never shrill', () => {
  for (let landing = 0; landing <= 400; landing++) {
    for (let chain = 0; chain <= 10; chain++) {
      const hz = noteFor(landing, chain);
      const semitone = ((Math.round(12 * Math.log2(hz / 261.6256)) % 12) + 12) % 12;
      expect([0, 2, 4, 7, 9]).toContain(semitone);
      expect(hz).toBeLessThanOrEqual(2100);
    }
  }
});

/** Just enough of an audio device to count the notes that are started. */
class FakeAudio {
  static started: number[] = [];
  currentTime = 0;
  state = 'running';
  destination = {};
  private param = () => ({
    value: 0,
    setValueAtTime: () => {},
    linearRampToValueAtTime: () => {},
    exponentialRampToValueAtTime: () => {},
    setTargetAtTime: () => {},
  });
  createGain = () => {
    const node = { gain: this.param(), disconnect: () => {}, connect: (to: unknown) => to };
    return node;
  };
  createOscillator = () => {
    const frequency = this.param();
    return { type: '', frequency, onended: null, connect: (to: unknown) => to, start: () => FakeAudio.started.push(frequency.value), stop: () => {} };
  };
}
afterEach(() => vi.unstubAllGlobals());

test('the whole lullaby plays even right after a burst of landings', () => {
  vi.stubGlobal('AudioContext', FakeAudio);
  const sound = new Sound();
  sound.unlock();
  for (let i = 0; i < 40; i++) sound.land(i, 0);
  FakeAudio.started = [];
  sound.win();
  expect(FakeAudio.started.length).toBe(32);
});

test('notes still play after a win is skipped', () => {
  vi.stubGlobal('AudioContext', FakeAudio);
  const sound = new Sound();
  sound.unlock();
  sound.win();
  sound.stopTune();
  FakeAudio.started = [];
  sound.land(0, 0);
  expect(FakeAudio.started.length).toBe(1);
});
