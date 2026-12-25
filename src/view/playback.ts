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
const GAP_MS = 18;
const FLIGHT_MS = 450;
const CHAIN_PAUSE_MS = 180;
const CATCH_UP_SPEED = 2.5;
const LONGEST_STEP_MS = 50;
/** A loss comes a beat after the jar has tipped. */
const LOSE_MS = TIP_MS + 150;

interface Timed {
  event: GameEvent;
  leaves: number;
  arrives: number;
}

interface Batch {
  column: number;
  steps: Timed[];
  time: number;
  next: number;
}

/** Plays rule events over time. The rules have already decided the outcome. */
export class Playback {
  private queue: Batch[] = [];
  private onEvent: (event: GameEvent) => void;

  constructor(onEvent: (event: GameEvent) => void) {
    this.onEvent = onEvent;
  }

  get idle(): boolean {
    return this.queue.length === 0;
  }

  push(events: GameEvent[]): void {
    if (events.length === 0) return;
    let flyers = 0;
    let chain = 0;
    let last = 0;
    const steps = events.map((event): Timed => {
      if (event.type === 'land' || event.type === 'park') {
        if (event.type === 'land') chain = event.chain;
        const leaves = TIP_MS + GAP_MS * flyers++ + CHAIN_PAUSE_MS * chain;
        last = leaves + FLIGHT_MS;
        return { event, leaves, arrives: last };
      }
      if (event.type === 'lose') last = Math.max(last, LOSE_MS);
      return { event, leaves: last, arrives: last };
    });
    const pour = events.find((e) => e.type === 'pour');
    this.queue.push({ column: pour?.column ?? 0, steps, time: 0, next: 0 });
  }

  update(dtMs: number): void {
    const batch = this.queue[0];
    if (!batch) return;
    const speed = this.queue.length > 1 ? CATCH_UP_SPEED : 1;
    batch.time += Math.min(dtMs, LONGEST_STEP_MS) * speed;
    while (batch.next < batch.steps.length && batch.steps[batch.next].arrives <= batch.time) {
      const { event } = batch.steps[batch.next++];
      this.onEvent(event);
      if (this.queue[0] !== batch) return; // cleared by the listener
    }
    if (batch.next === batch.steps.length) this.queue.shift();
  }

  flights(): Flight[] {
    const batch = this.queue[0];
    if (!batch) return [];
    const flights: Flight[] = [];
    for (let i = batch.next; i < batch.steps.length; i++) {
      const { event, leaves } = batch.steps[i];
      if (leaves > batch.time) continue;
      const progress = (batch.time - leaves) / FLIGHT_MS;
      if (event.type === 'land') {
        flights.push({ event, column: batch.column, from: event.from, to: { spot: event.spot }, progress });
      } else if (event.type === 'park') {
        flights.push({ event, column: batch.column, from: 'jar', to: { slot: event.slot }, progress });
      }
    }
    return flights;
  }

  clear(): void {
    this.queue = [];
  }
}
