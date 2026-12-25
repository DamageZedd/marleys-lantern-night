# Marley's Lantern Night: First Playable Town Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** One 3D town, playable on a phone, where Marley knocks over firefly jars, chains light the town, and the player can win, lose, and get better.

**Architecture:** A pure rules module resolves each tap instantly and returns a list of events. A playback module turns events into timed animation, so the 3D scene and sound only ever follow the rules and never decide them. Automated players use the same rules module to prove the town is fair.

**Tech Stack:** TypeScript, Three.js, Vite, Vitest, Web Audio. Marley is modeled in Blender and exported as `.glb`.

**Spec:** `marleys-lantern-night-design.md`

## Global Constraints

- Node 22.12 or newer (24.15.0 is installed).
- Runtime dependency: `three` only. Dev dependencies: `typescript`, `vite`, `vitest`, `@types/three`, `@types/node`.
- `package.json` has `"type": "module"`. Local imports include the `.ts` extension, and `tsconfig.json` sets `strict`, `noEmit`, `allowImportingTsExtensions`, and `erasableSyntaxOnly`, so Node can run the tools directly.
- Three columns, front jar only. Five branches plus Marley's tail. A seventh waiting group loses.
- "She can lose, and she gets better with practice." No ads, purchases, timers, limited lives, wait before retrying, or guilt messages.
- Retry restarts the same town with the same jars in under two seconds.
- Marley: "Sleek, short, solid black fur. Tall, wide-set ears with dusty pink-brown insides. Large, round, yellow-green eyes with an amber rim and narrow pupils."
- The knock takes under half a second. Jars never shatter.
- Target 60 frames per second. No real-time shadows and no full-screen bloom pass. Glow uses additive sprites.
- **Android first (added 2026-12-25 at the user's request).** The game ships as an installable Android app: the same Three.js game packaged with Capacitor. It works offline and uses vibration. iPhone and app store release are out of scope.
- Never copy the photo of Marley into the project or commit it.
- Refer to Marley by name in all game text, never by a pronoun.

## Review Focus

1. Tapping quickly while fireflies are still flying: every tap counts and the picture ends up matching the rules. (Task 4)
2. Tapping an empty column, or tapping after the town is won or lost: nothing happens. (Task 1)
3. Locking the phone or switching apps mid-flight: play resumes without a jump, a burst of sound, or silence. (Tasks 4 and 7)
4. Small, tall, or sideways screens: the whole town and all three jars stay visible and tappable. (Task 5)
5. A browser that blocks saved settings: the game still starts with defaults. (Task 8)

## File Structure

| File | Responsibility |
|---|---|
| `src/game/types.ts` | Shared types and constants |
| `src/game/rules.ts` | Tap resolution, win, loss, paws |
| `src/game/town.ts` | The first town's spots, neighbors, and 3D positions |
| `src/game/players.ts` | Random and careful players, solver |
| `src/game/jars.ts` | Jar order generation and the three saved orders |
| `tools/find-jars.ts` | Finds jar orders that meet the difficulty targets |
| `src/view/playback.ts` | Turns events into timed flights and landings |
| `src/view/stage.ts` | Renderer, camera, resize, tap picking |
| `src/view/townView.ts` | Houses, lights, stars, fireflies, branches |
| `src/view/marley.ts` | Marley model loading and animation |
| `src/view/jarsView.ts` | Jar shelf and tipping |
| `src/audio/sound.ts` | Notes, lullaby, mute, unlock |
| `src/ui.ts` | Difficulty buttons, result panel, settings |
| `src/main.ts` | Connects everything |
| `public/marley.glb` | Marley model |

---

### Task 1: Rules

**Files:**
- Create: `package.json`, `tsconfig.json`, `.gitignore`, `index.html`, `src/main.ts` (empty module), `src/game/types.ts`, `src/game/rules.ts`
- Test: `tests/rules.test.ts`

**Interfaces:**
- Produces, in `types.ts`:

```ts
export const BRANCHES = 5;
export const TAIL_SLOT = 5;
export type Color = 0 | 1 | 2 | 3 | 4 | 5;
export type SpotKind = 'window' | 'bulb' | 'lantern' | 'star';
export interface Spot { id: number; color: Color; kind: SpotKind; x: number; y: number; z: number; neighbors: number[]; house: number | null }
export interface Town { spots: Spot[]; lampNeighbors: number[]; distance: number[] }
export interface Jar { color: Color; count: number }
export interface Group { color: Color; count: number; slot: number }
export interface GameState { lit: boolean[]; columns: Jar[][]; waiting: Group[]; peakWaiting: number; usedTail: boolean; status: 'playing' | 'won' | 'lost' }
export type GameEvent =
  | { type: 'pour'; column: number; jar: Jar }
  | { type: 'land'; spot: number; from: 'jar' | number; chain: number }
  | { type: 'park'; slot: number; color: Color; count: number }
  | { type: 'win' } | { type: 'lose' };
```

- Produces, in `rules.ts`:
  - `makeTown(spots: Spot[], lampNeighbors: number[]): Town` (`distance` is breadth-first steps from the lamp; lamp neighbors are 1)
  - `newGame(town: Town, columns: Jar[][]): GameState` (index 0 of a column is the front)
  - `tap(town: Town, state: GameState, column: number): { state: GameState; events: GameEvent[] }` (does not change its input)
  - `openSpots(town: Town, lit: boolean[], color: Color): number[]` (sorted by distance, then id)
  - `paws(state: GameState): 0 | 1 | 2 | 3`

**Resolution order for one tap.** Repeat full passes until a pass lands nothing: first the poured jar lands all it can, then each waiting group lands all it can, oldest first. The nearest open spot always fills first. `chain` starts at 0 and rises by 1 each time a waiting group launches. Later landings carry the current value. Only after the last pass do jar leftovers park, in the lowest free slot. If all six slots are taken, emit `lose`. Update `peakWaiting` once, after parking.

- [ ] **Step 1: Set up the project**

Run `git init`, then `npm install three` and `npm install -D typescript vite vitest @types/three @types/node`. Scripts: `dev` = `vite`, `build` = `tsc && vite build`, `test` = `vitest run`. Ignore `node_modules` and `dist`.

- [ ] **Step 2: Write the failing tests**

`line(colors)` is a test helper that builds a town whose spots form one line, with spot 0 beside the lamp.

```ts
const R = 0, B = 1;
const play = (town, s, cols) => cols.reduce((st, c) => tap(town, st, c).state, s);

test('chains release waiting groups and win', () => {
  const town = line([R, B, R, B]);
  let s = newGame(town, [[{ color: B, count: 2 }], [{ color: R, count: 2 }], []]);
  const first = tap(town, s, 0);
  expect(first.state.waiting).toEqual([{ color: B, count: 2, slot: 0 }]);
  const second = tap(town, first.state, 1);
  const lands = second.events.filter(e => e.type === 'land');
  expect(lands.map(e => e.spot)).toEqual([0, 1, 2, 3]);
  expect(lands.map(e => e.chain)).toEqual([0, 1, 1, 2]);
  expect(second.state.status).toBe('won');
  expect(paws(second.state)).toBe(3);
});

const sevenBlue = () => {
  const town = line([R, B, B, B, B, B, B, B]);
  const one = { color: B, count: 1 };
  return { town, s: newGame(town, [Array(7).fill(one), [{ color: R, count: 1 }], []]) };
};

test('sixth group uses the tail, seventh loses', () => {
  const { town, s } = sevenBlue();
  const six = play(town, s, [0, 0, 0, 0, 0, 0]);
  expect(six.waiting.map(g => g.slot)).toEqual([0, 1, 2, 3, 4, 5]);
  expect(six.usedTail).toBe(true);
  expect(six.status).toBe('playing');
  expect(tap(town, six, 0).state.status).toBe('lost');
});

test('can recover from a full tail', () => {
  const { town, s } = sevenBlue();
  const end = play(town, s, [0, 0, 0, 0, 0, 0, 1, 0]);
  expect(end.status).toBe('won');
  expect(paws(end)).toBe(1);
});

test('four waiting groups without the tail earn two paws', () => {
  const { town, s } = sevenBlue();
  expect(paws(play(town, s, [0, 0, 0, 0, 1, 0, 0, 0]))).toBe(2);
});

test('empty columns and finished towns ignore taps', () => {
  const { town, s } = sevenBlue();
  expect(tap(town, s, 2)).toEqual({ state: s, events: [] });
  const lost = play(town, s, [0, 0, 0, 0, 0, 0, 0]);
  expect(tap(town, lost, 1)).toEqual({ state: lost, events: [] });
});
```

- [ ] **Step 3: Run** `npm test`. Expected: FAIL, `rules.ts` has no exports.
- [ ] **Step 4: Implement `types.ts` and `rules.ts`** as specified above.
- [ ] **Step 5: Run** `npm test` and `npx tsc`. Expected: all pass, no type errors.
- [ ] **Step 6: Commit** with message `add firefly rules`.

---

### Task 2: The first town

**Files:**
- Create: `src/game/town.ts`
- Test: `tests/town.test.ts`

**Interfaces:**
- Consumes: `makeTown`, `Spot`, `Town`
- Produces: `firstTown(): Town`; `HOUSES: { id: number; x: number; z: number; width: number; height: number; depth: number }[]`; `LAMP: { x: number; y: number; z: number }`; `CONSTELLATION: [number, number][]` (pairs of star spot ids joined by lines)

**Layout.** The town faces the camera along +z. It fits x from -5 to 5, y from 0 to 12, and z from -4 to 2. Six houses in two staggered rows have windows and door lanterns on front faces only. Strings of bulbs join the houses. Trees and the well carry lanterns. Stars sit at y 8 to 12, at z -4, reached through chimney lanterns. Star lines form a sitting cat with tall ears. Colors come in clusters of 3 to 8 connected spots, and clusters alternate so that each color blocks others. Everything is fixed data or fixed loops, with no randomness.

- [ ] **Step 1: Write the failing tests** for `firstTown()`:

```ts
expect(town.spots.length).toBeGreaterThanOrEqual(280);
expect(town.spots.length).toBeLessThanOrEqual(320);
// exactly 5 colors, each used by at least 30 spots
// every spot id equals its index
// every neighbor link exists in both directions, and no spot neighbors itself
// every distance is finite
// at least 24 stars, and every CONSTELLATION id is a star
// every pair of spots is at least 0.16 apart when compared by x and y only
```

Write each comment as its own named test. The last one keeps lights from hiding behind each other.

- [ ] **Step 2: Run** `npm test -- town`. Expected: FAIL, module missing.
- [ ] **Step 3: Implement `town.ts`.**
- [ ] **Step 4: Run** `npm test`. Expected: PASS.
- [ ] **Step 5: Commit** with message `add first town`.

---

### Task 3: Fair and skill-based jar orders

**Files:**
- Create: `src/game/players.ts`, `src/game/jars.ts`, `tools/find-jars.ts`
- Test: `tests/players.test.ts`, `tests/jars.test.ts`

**Interfaces:**
- Produces:
  - `rng(seed: number): () => number` in `players.ts`
  - `randomPick(town, state, random): number` and `carefulPick(town, state, random): number`, both returning a column that has jars
  - `winRate(town, columns, pick, games: number, seed: number): number` from 0 to 1
  - `solve(town, columns, maxWaiting: number, nodeLimit?: number): number[] | null`, a winning list of columns, default limit 200,000
  - `makeJars(town, seed: number, min: number, max: number): Jar[][]` in `jars.ts`
  - `type Difficulty = 'easy' | 'medium' | 'hard'` and `ORDERS: Record<Difficulty, { seed: number; min: number; max: number }>`

**Careful player:** try each front jar with `tap`. Skip losing taps if any other exists. Prefer the fewest waiting groups, then the most landings, then the leftmost column. In 10% of taps, pick at random, to imitate a relaxed person.

**Solver:** depth-first search, trying moves in the careful player's order and stopping any path where `waiting.length` goes over `maxWaiting`. Remember visited states by column depths, lit spots, and waiting groups.

**Targets, over 500 games with seed 1:**

| Difficulty | Jar size | Random wins | Careful wins | Three paws |
|---|---|---|---|---|
| Easy | 14-22 | at least 70% | at least 95% | proven by `solve(..., 3)` |
| Medium | 10-18 | 25-45% | at least 75% | proven |
| Hard | 8-14 | 5-20% | at least 50% | proven |

- [ ] **Step 1: Write the failing tests**

```ts
// players: on the Task 1 'sevenBlue' town
expect(solve(town, columns, 3)).not.toBeNull();
expect(replay(town, columns, solve(town, columns, 3)!).status).toBe('won');
// players: a town that starts with red but whose jars are buried behind seven blue jars returns null
// jars: makeJars totals equal spot totals for every color, for seeds 1 to 50
// jars: every jar count is at least 1 and at most max; the same seed gives the same jars
// jars: columns differ in length by at most 1
// jars: each ORDERS entry meets its row in the target table
```

- [ ] **Step 2: Run** `npm test`. Expected: FAIL, modules missing.
- [ ] **Step 3: Implement `players.ts` and `makeJars`.** Split each color's total into jars within `min` and `max`. A final small remainder may be below `min`. Shuffle, then deal to columns in turn.
- [ ] **Step 4: Implement `tools/find-jars.ts`** to try seeds 1 to 5,000 for each difficulty and print the first that meets every target, with its win rates.
- [ ] **Step 5: Run** `node tools/find-jars.ts`. Copy the seeds into `ORDERS`. If a difficulty finds none, change the town's color clusters or that row's jar sizes and rerun. Do not loosen the win-rate targets without asking.
- [ ] **Step 6: Run** `npm test`. Expected: PASS.
- [ ] **Step 7: Commit** with message `add fair jar orders`.

---

### Task 4: Playback

**Files:**
- Create: `src/view/playback.ts`
- Test: `tests/playback.test.ts`

**Interfaces:**
- Consumes: `GameEvent`
- Produces:

```ts
export interface Flight { event: GameEvent; from: 'jar' | number; to: { spot: number } | { slot: number }; progress: number }
export class Playback {
  constructor(onEvent: (event: GameEvent) => void);
  push(events: GameEvent[]): void;
  update(dtMs: number): void;
  flights(): Flight[];
  readonly idle: boolean;
  clear(): void;
}
```

**Timing:** jar tip 350 ms before the first firefly. Fireflies leave 18 ms apart and fly for 450 ms. Each rise in `chain` adds a 180 ms pause. `onEvent` fires when a flight arrives, and `win` or `lose` fires after all flights. If another tap is queued, time runs 2.5 times faster until the queue catches up. `update` treats any gap over 50 ms as 50 ms.

- [ ] **Step 1: Write the failing tests**

```ts
// events arrive in the order they were pushed
// nothing lands before 800 ms (350 + 450); the first landing is at 800 ms
// pushing two taps back to back delivers every event exactly once, in order, and ends idle
// update(60_000) moves time by only 50 ms
// 'win' arrives after the last landing
// clear() drops everything, sets idle to true, and later updates fire nothing
```

- [ ] **Step 2: Run** `npm test -- playback`. Expected: FAIL.
- [ ] **Step 3: Implement `Playback`.**
- [ ] **Step 4: Run** `npm test`. Expected: PASS.
- [ ] **Step 5: Commit** with message `add animation playback`.

---

### Task 5: The 3D town

**Files:**
- Create: `src/view/stage.ts`, `src/view/townView.ts`, `src/view/jarsView.ts`, `.claude/launch.json`
- Modify: `index.html`, `src/main.ts`
- Test: `tests/stage.test.ts`

**Interfaces:**
- Produces:
  - `fitCamera(width: number, height: number): { fov: number; distance: number }`, pure
  - `class Stage { scene; camera; constructor(canvas: HTMLCanvasElement); onTap(fn: (hit: { column: number } | 'marley' | null) => void): void; start(frame: (dtMs: number) => void): void }`
  - `class TownView { constructor(scene, town); setLit(spot: number, lit: boolean): void; showWaiting(waiting: Group[]): void; drawFlights(flights: Flight[]): void; wake(house: number): void; showConstellation(on: boolean): void; reset(): void; update(dtMs: number): void }`
  - `class JarsView { constructor(scene); setColumns(columns: Jar[][]): void; tip(column: number): void; update(dtMs: number): void }`

**Look:** deep blue night fog, one cool moonlight, one hemisphere light, and a warm glow on the windowsill. Houses are rounded boxes with pitched roofs. Colors: red `#ff6b6b`, amber `#ffc857`, green `#7bd88f`, blue `#5cc8ff`, violet `#c792ff`, with matching symbols heart, sun, leaf, drop, moon. Unlit spots show 25% brightness, and lit spots show full brightness plus a glow. Each jar shows its color, symbol, and count, with the next jar visible behind.

**Speed:** one `InstancedMesh` per spot kind, one for fireflies, and one additive glow sprite set. Set `instanceColor.needsUpdate = true` after `setColorAt`. Pixel ratio is capped at 2 and drops to 1.25 if the average frame takes over 22 ms for two seconds.

**Input:** use `pointerdown` and `pointerup`. Under 10 pixels of movement is a tap. Each finger counts separately. More movement tilts the camera by up to 15 degrees, and it springs back. Tap areas for jars are invisible boxes at least 64 pixels wide on a 390-pixel screen.

- [ ] **Step 1: Write the failing test** for `fitCamera`: at 320x568, 390x844, 430x932, 768x1024, and 844x390, project the corners of the play area (x -5 to 5, y -4 to 12, z 2) with a `PerspectiveCamera` using the result. Every corner must land within -1 to 1 on both axes.
- [ ] **Step 2: Run** `npm test -- stage`. Expected: FAIL.
- [ ] **Step 3: Implement the three view files** and connect them in `main.ts` with `tap` and `Playback`. Set `touch-action: none` on the canvas. In `townView.ts`, waiting groups sit on five branches between the town and the windowsill.
- [ ] **Step 4: Run** `npm test` and `npm run build`. Expected: PASS.
- [ ] **Step 5: Look at it** in the browser at 390x844, 320x568, and 844x390. Confirm that jars tip, fireflies fly, lights turn on, all spots are visible, and the console has no errors.
- [ ] **Step 6: Commit** with message `add 3D town`.

---

### Task 6: Marley

**Files:**
- Create: `art/marley.blend`, `public/marley.glb`, `src/view/marley.ts`
- Modify: `src/main.ts`, `src/view/townView.ts`
- Test: `tests/marley.test.ts`

**Interfaces:**
- Produces:
  - `type Mood = 'idle' | 'knock' | 'worried' | 'zoomies' | 'pet' | 'yawn' | 'curl'`
  - `nextMood(current: Mood, elapsedMs: number, request: Mood | null): Mood`, pure
  - `class Marley { static load(scene): Promise<Marley>; request(mood: Mood, column?: number): void; tailPoint(target: Vector3): Vector3; update(dtMs: number): void }`

**Model:** follow the look in the design's Marley section, simplified into a cute cartoon with a slightly large head and large eyes. Separate named parts with pivots at the joints: `Body`, `Head`, `EarL`, `EarR`, `EyeL`, `EyeR`, `PupilL`, `PupilR`, `LidL`, `LidR`, `PawL`, `PawR`, `Tail1` to `Tail5`. Plain material colors, no image textures. Under 15,000 triangles and under 1 MB.

**Behavior:**
- `knock` lasts 350 ms: a wide-eyed stare at the camera, then one paw pushes the chosen jar. It rotates through paw, head bump, and tail swish. A new `knock` always interrupts any other mood, including an earlier knock.
- `worried` holds while the tail has a group: huge pupils, flat ears, twitching tail.
- `zoomies` starts at chain 4 or higher: a run across the rooftops lasting 1.5 seconds.
- `pet` is a slow blink. `yawn` plays on a loss. `curl` plays on a win, in the largest house's window.
- `idle` breathes, blinks every 3 to 6 seconds, and follows the nearest firefly with the eyes.

- [ ] **Step 1: Write the failing tests** for `nextMood`: a knock returns to idle at 350 ms; a knock interrupts idle, pet, zoomies, and knock; a finished knock returns to `worried` when that is requested; `yawn` and `curl` hold until `idle` is requested.
- [ ] **Step 2: Run** `npm test -- marley`. Expected: FAIL.
- [ ] **Step 3: Model Marley in Blender,** starting in a new, empty scene without changing any open work. Compare front and side views with the photo the user supplied, then export `public/marley.glb` with `+Y up`. If Blender is not reachable, stop and ask the user to open it.
- [ ] **Step 4: Implement `marley.ts`** with `GLTFLoader` from `three/addons/loaders/GLTFLoader.js` and `getObjectByName`. Throw a clear error if any named part is missing.
- [ ] **Step 5: Run** `npm test` and `npm run build`. Expected: PASS.
- [ ] **Step 6: Look at it** at 390x844. Marley must be easy to see against the night. Send the user a screenshot and ask whether it looks like Marley before going on.
- [ ] **Step 7: Commit** with message `add Marley`.

---

### Task 7: Sound

**Files:**
- Create: `src/audio/sound.ts`
- Modify: `src/main.ts`
- Test: `tests/sound.test.ts`

**Interfaces:**
- Produces:
  - `noteFor(landing: number, chain: number): number`, a frequency in Hz, pure
  - `class Sound { unlock(): void; land(landing: number, chain: number): void; clink(): void; purr(): void; tension(on: boolean): void; win(): void; lose(): void; setMuted(muted: boolean): void }`

**Sound design:** all sound is generated, with no audio files. Landings use a soft bell on the C major pentatonic scale starting at 261.63 Hz, stepping up the scale with each landing and one octave higher at chain 3 or more, never above 2,100 Hz. `win` plays an original 16-note lullaby. `lose` plays three gentle falling notes. `tension` softens the background hum while the tail is full. At most 24 notes sound at once, and extra notes are skipped.

- [ ] **Step 1: Write the failing tests:** `noteFor(0, 0)` is 261.63; every result for landings 0 to 400 and chains 0 to 10 is a C, D, E, G, or A and at most 2,100 Hz; `noteFor(0, 3)` is twice `noteFor(0, 0)`.
- [ ] **Step 2: Run** `npm test -- sound`. Expected: FAIL.
- [ ] **Step 3: Implement `sound.ts`.** Create the audio context on the first tap. When the page is hidden, suspend audio. When it is visible again, resume it, and try again on the next tap if the browser refuses.
- [ ] **Step 4: Run** `npm test`. Expected: PASS.
- [ ] **Step 5: Commit** with message `add sound`.

---

### Task 8: Winning, losing, and settings

**Files:**
- Create: `src/ui.ts`, `src/settings.ts`
- Modify: `index.html`, `src/main.ts`
- Test: `tests/settings.test.ts`

**Interfaces:**
- Produces:
  - `interface Settings { muted: boolean; reducedMotion: boolean; strongSymbols: boolean; best: Record<Difficulty, 0 | 1 | 2 | 3> }`
  - `loadSettings(store: Pick<Storage, 'getItem'> | null): Settings` and `saveSettings(store: Pick<Storage, 'setItem'> | null, settings: Settings): void`

**Flow:**
- The game opens straight into Easy. Three small buttons read `Easy`, `Medium`, `Hard` and show the best paws for each.
- **Win:** houses finish waking, constellation lines draw, the lullaby plays, fireworks go off, and Marley curls up. Then show the paws earned, one line on how to earn the next paw, and `Again` and `Next` buttons. After Hard, hide `Next`.
  - 1 paw: `Next paw: keep Marley's tail free.`
  - 2 paws: `Next paw: never have more than three groups waiting.`
  - 3 paws: `Perfect glow!`
- **Lose:** fireflies drift off, lights go out house by house within 1.2 seconds, and Marley yawns. Show `Marley needs a nap. One more try?` with `Try again`. Tapping anywhere also retries. The same jars return in under two seconds.
- **Reduced motion:** no camera sway, zoomies, or fireworks. It starts on if the phone asks for reduced motion.

- [ ] **Step 1: Write the failing tests:** a `null` store, a store that throws, and a store holding `"{broken"` all load defaults; saving to a store that throws does not throw; saved settings load back unchanged.
- [ ] **Step 2: Run** `npm test -- settings`. Expected: FAIL.
- [ ] **Step 3: Implement `settings.ts`, `ui.ts`, and the flow in `main.ts`.** Starting a new game calls `Playback.clear()` first. In development builds only, `?demo=win` plays the solver's moves and `?demo=lose` taps the jar that leaves the most groups waiting.
- [ ] **Step 4: Run** `npm test` and `npm run build`. Expected: PASS.
- [ ] **Step 5: Check in the browser** at 390x844: a win, a loss, a retry under two seconds, and each setting. Reload to confirm that paws and settings stay. Confirm no console errors.
- [ ] **Step 6: Commit** with message `add winning and losing`.

---

### Task 9: Phone test

**Files:**
- Create: `README.md` (how to run, test, and find jar orders)

- [ ] **Step 1: Run everything:** `npm test`, `npm run build`. Expected: PASS. Confirm that the built download, including Marley, is under 2 MB compressed.
- [ ] **Step 2: Start it for the phone:** `npm run dev -- --host`. The user opens the network address it prints, with the phone on the same Wi-Fi. If Windows asks about network access, the user decides.
- [ ] **Step 3: Ask the user to play all three difficulties** and answer:
  1. Is knocking over a jar still funny after thirty taps?
  2. After losing, did you want to try again right away, and did you know what you would do differently?
  3. Did you play better by the end?
  4. Was anything slow, hard to see, or hard to tap?
- [ ] **Step 4: Record the answers in `README.md`** under `First playtest`, and commit with message `record first playtest`.

### Task 10: Android app

**Files:**
- Create: `capacitor.config.ts`, `android/` (generated), app icon
- Modify: `package.json`, `src/main.ts`, `README.md`

- [ ] **Step 1: Ask the user** before installing Java and the Android build tools. They are not on this computer, and installing them means accepting Google's license.
- [ ] **Step 2: Add Capacitor** and generate the Android project. Lock to portrait, draw behind the system bars, and allow vibration.
- [ ] **Step 3: Back button** closes an open panel first, then leaves the app.
- [ ] **Step 4: Build a debug APK** and run it on the user's phone with the network off. Expected: it installs, plays, vibrates, and keeps paws after a restart.
- [ ] **Step 5: Commit** with message `package for Android`.

Stop here. More towns, the map, nightly towns, collecting, and sending the link get their own plan after this test.
