import type { GameEvent } from '../game/types.ts';

export interface Flight {
  event: GameEvent;
  /** The jar column this tap poured. */
  column: number;
  from: 'jar' | number;
  to: { spot: number } | { slot: number };
  /** 0 when leaving, 1 when landing. */
  progress: number;
}

const TIP_MS = 350;
const GAP_MS = 60;
/** Slow enough to follow one firefly with the eye. */
const FLIGHT_MS = 1200;
const CHAIN_PAUSE_MS = 420;
const LONGEST_STEP_MS = 50;
/** A loss comes a beat after the jar has tipped. */
const LOSE_MS = TIP_MS + 150;

interface Timed {
  event: GameEvent;
  column: number;
  leaves: number;
  arrives: number;
}

/** Plays rule events over time. The rules have already decided the outcome. Quick taps overlap, but landings keep their order. */
export class Playback {
  private steps: Timed[] = [];
  private time = 0;
  /** When the last firefly so far lands. */
  private last = 0;
  private onEvent: (event: GameEvent) => void;

  constructor(onEvent: (event: GameEvent) => void) {
    this.onEvent = onEvent;
  }

  get idle(): boolean {
    return this.steps.length === 0;
  }

  /** `wait` is how long until the jar is knocked over. */
  push(events: GameEvent[], wait = 0): void {
    const now = this.time + wait;
    const before = this.last;
    const column = events.find((e) => e.type === 'pour')?.column ?? 0;
    let flyers = 0;
    for (const event of events) {
      let arrives = Math.max(now, this.last);
      let leaves = arrives;
      if (event.type === 'land' || event.type === 'park' || event.type === 'move') {
        const chain = event.type === 'land' ? event.chain : 0;
        leaves = now + TIP_MS + GAP_MS * flyers++ + CHAIN_PAUSE_MS * chain;
        // Fireflies on a branch may still be on their way there from an earlier tap.
        if (event.type === 'move' || (event.type === 'land' && event.from !== 'jar')) leaves = Math.max(leaves, before);
        arrives = Math.max(leaves + FLIGHT_MS, this.last + GAP_MS);
        // The branch must be empty before anyone else flies there.
        if (event.type === 'move') arrives = Math.max(arrives, this.last + FLIGHT_MS * 0.6);
        leaves = arrives - FLIGHT_MS;
        this.last = arrives;
      } else if (event.type === 'lose') {
        this.last = arrives = Math.max(arrives, now + LOSE_MS);
      } else if (event.type === 'pour') arrives = now;
      this.steps.push({ event, column, leaves, arrives });
    }
    this.steps.sort((a, b) => a.arrives - b.arrives);
  }

  update(dtMs: number): void {
    if (this.idle) return;
    this.time += Math.min(dtMs, LONGEST_STEP_MS);
    while (this.steps.length > 0 && this.steps[0].arrives <= this.time) this.onEvent(this.steps.shift()!.event);
  }

  flights(): Flight[] {
    const flights: Flight[] = [];
    for (const { event, column, leaves } of this.steps) {
      if (leaves > this.time) continue;
      const progress = (this.time - leaves) / FLIGHT_MS;
      if (event.type === 'land') flights.push({ event, column, from: event.from, to: { spot: event.spot }, progress });
      else if (event.type === 'move') flights.push({ event, column, from: event.from, to: { slot: event.slot }, progress });
      else if (event.type === 'park') flights.push({ event, column, from: 'jar', to: { slot: event.slot }, progress });
    }
    return flights;
  }

  clear(): void {
    this.steps = [];
    this.last = this.time;
  }
}
