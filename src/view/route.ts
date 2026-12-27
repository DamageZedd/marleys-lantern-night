/** A place on the table: across, and toward the player. */
export interface Place {
  x: number;
  z: number;
  /** Height above the table, where that is not 0. */
  y?: number;
}

export type StepKind = 'leap' | 'walk' | 'swat';

interface Step {
  kind: StepKind;
  from: Place;
  to: Place;
  start: number;
  end: number;
}

export interface Moment {
  kind: StepKind | 'rest';
  /** How far along this step is, from 0 to 1. */
  progress: number;
  position: Place;
  height: number;
  /** The way to face, as an angle around the up axis. */
  heading: number;
  /** How far has been walked, to time the legs. */
  walked: number;
}

const SWAT_MS = 210;
/** The paw touches the jar this long after the swat begins. */
const TOUCH_MS = 110;
const LINGER_MS = 1300;
const WALK_SPEED = 0.0056;
const LONGEST_LEAP = 10;

const distance = (a: Place, b: Place): number => Math.hypot(a.x - b.x, a.z - b.z);
const heading = (a: Place, b: Place): number => Math.atan2(b.x - a.x, b.z - a.z);
const leapMs = (far: number): number => 190 + far * 24;

/** Plans how Marley gets around the table: leaps to a jar, swats it, and strolls back home. Nothing ever jumps from one place to another. */
export class Route {
  private home: Place;
  /** Just past the right corner of the village tray. Every trip between home and the jars goes over it. */
  private corner: Place;
  private jars: Place[];
  private restHeading: number;
  private steps: Step[] = [];
  private place: Place;
  private facing: number;
  private lastBusy = 0;
  private walkedSoFar = 0;
  /** Marley stays where he is at least until then. */
  private stayUntil = 0;

  constructor(home: Place, corner: Place, jars: Place[], restHeading: number) {
    this.home = home;
    this.corner = corner;
    this.jars = jars;
    this.restHeading = restHeading;
    this.place = { ...home };
    this.facing = restHeading;
  }

  get resting(): boolean {
    return this.steps.length === 0 && distance(this.place, this.home) < 0.01;
  }

  /** Sends Marley to knock over a jar. Returns how long until the paw touches it. */
  knock(column: number, now: number): number {
    this.stayUntil = 0;
    const lastSwat = this.steps.map((s) => s.kind).lastIndexOf('swat');
    if (lastSwat >= 0) this.steps.length = lastSwat + 1; // finish the jars that are waiting, then come here
    else this.stop(now);
    const target = this.jars[column];
    this.travel(target, now);
    const start = this.freeAt(now);
    this.steps.push({ kind: 'swat', from: target, to: target, start, end: start + SWAT_MS });
    return start + TOUCH_MS - now;
  }

  /** Sends Marley somewhere for a while. Returns how long until he is there. */
  visit(place: Place, now: number, stayMs: number): number {
    this.stop(now);
    this.travel(place, now);
    const there = this.freeAt(now);
    this.stayUntil = there + stayMs;
    return there - now;
  }

  goHome(now: number): void {
    this.stayUntil = 0;
    if (this.steps.some((s) => s.kind === 'swat') || distance(this.end(), this.home) < 0.01) return;
    this.travel(this.home, now, 'walk');
  }

  at(now: number): Moment {
    while (this.steps.length > 0 && this.steps[0].end <= now) {
      const done = this.steps.shift()!;
      this.place = { ...done.to };
      if (done.kind !== 'swat') this.facing = heading(done.from, done.to);
      if (done.kind === 'walk') this.walkedSoFar += distance(done.from, done.to);
      this.lastBusy = done.end;
    }
    if (this.steps.length === 0 && distance(this.place, this.home) > 0.01 && now - this.lastBusy > LINGER_MS && now >= this.stayUntil) this.goHome(now);
    const step = this.steps[0];
    if (!step || step.start > now) {
      return { kind: 'rest', progress: 0, position: this.place, height: this.place.y ?? 0, heading: this.resting ? this.restHeading : this.facing, walked: this.walkedSoFar };
    }
    const progress = (now - step.start) / (step.end - step.start);
    if (step.kind === 'swat') return { kind: 'swat', progress, position: step.to, height: 0, heading: SWAT_HEADING, walked: this.walkedSoFar };
    const t = step.kind === 'leap' ? Math.min(1, Math.max(0, (progress - 0.16) / 0.74)) : progress;
    const far = distance(step.from, step.to);
    const base = (step.from.y ?? 0) + ((step.to.y ?? 0) - (step.from.y ?? 0)) * t;
    return {
      kind: step.kind,
      progress,
      position: { x: step.from.x + (step.to.x - step.from.x) * t, z: step.from.z + (step.to.z - step.from.z) * t },
      height: step.kind === 'leap' ? base + 4 * t * (1 - t) * (0.7 + far * 0.24) : 0,
      heading: heading(step.from, step.to),
      walked: this.walkedSoFar + (step.kind === 'walk' ? far * t : 0),
    };
  }

  private freeAt(now: number): number {
    return Math.max(now, this.steps.at(-1)?.end ?? now);
  }

  private end(): Place {
    return this.steps.at(-1)?.to ?? this.place;
  }

  /** Breaks off a stroll where it is. A leap always lands first. */
  private stop(now: number): void {
    if (this.steps.length === 0) return;
    const { kind, position } = this.at(now);
    if (kind === 'leap') {
      this.steps.length = 1;
      return;
    }
    this.place = { ...position };
    this.steps = [];
  }

  private travel(to: Place, now: number, gait: 'leap' | 'walk' = 'leap'): void {
    const from = this.end();
    // The village itself is a straight leap away.
    const direct = from.y !== undefined || to.y !== undefined;
    const near = distance(from, this.home) < distance(from, this.corner) && from.z < 0;
    const stops = !direct && near !== (to === this.home) ? [this.corner, to] : [to];
    for (const stop of stops) {
      const start = this.end();
      const far = distance(start, stop);
      if (far < 0.05) continue;
      // Only a leap clears the corner of the tray. Long leaps are split in two.
      const over = start.z < 0 || stop === this.home || direct;
      const kind = over ? 'leap' : gait;
      const parts = kind === 'leap' ? Math.ceil(far / LONGEST_LEAP) : 1;
      for (let i = 1; i <= parts; i++) {
        const a = this.end();
        const b = i === parts ? stop : { x: start.x + ((stop.x - start.x) * i) / parts, z: start.z + ((stop.z - start.z) * i) / parts };
        const at = this.freeAt(now);
        this.steps.push({ kind, from: a, to: b, start: at, end: at + (kind === 'leap' ? leapMs(distance(a, b)) : distance(a, b) / WALK_SPEED) });
      }
    }
  }
}

/** Marley stands behind and to the left of a jar, and swats it to the right. */
export const SWAT_HEADING = 0.46;
