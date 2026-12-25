import './style.css';
import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { Vector3 } from 'three';
import { Sound } from './audio/sound.ts';
import { makeJars, ORDERS } from './game/jars.ts';
import type { Difficulty } from './game/jars.ts';
import { solve } from './game/players.ts';
import { newGame, paws, tap } from './game/rules.ts';
import { firstTown } from './game/town.ts';
import { TAIL_SLOT } from './game/types.ts';
import type { GameEvent, GameState, Group } from './game/types.ts';
import { loadSettings, saveSettings, withResult } from './settings.ts';
import type { Settings } from './settings.ts';
import { isOpen, LEVELS, Ui } from './ui.ts';
import { Fireflies } from './view/fireflies.ts';
import { JarsView } from './view/jarsView.ts';
import { loadArt, room } from './view/layers.ts';
import { Cast } from './view/marley.ts';
import { Playback } from './view/playback.ts';
import { Stage } from './view/stage.ts';
import { bugTexture } from './view/symbols.ts';
import { TownView } from './view/townView.ts';

const DARK_MS = 1200;

function storage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

async function start(): Promise<void> {
  await document.fonts.load('700 40px Fredoka').catch(() => []);
  const art = await loadArt();
  const town = firstTown();
  const stage = new Stage(document.querySelector<HTMLCanvasElement>('#game')!);
  const { scene } = stage;

  const wall = room(art.room);
  scene.add(wall);
  const bugMaps = [0, 1, 2, 3, 4].map((c) => bugTexture(art.bug.texture.image as CanvasImageSource, 200, 192, c));
  const cast = new Cast(stage, art);
  const village = new TownView(scene, town, art.village);
  const jars = new JarsView(scene, art.jar, bugMaps);
  const flies = new Fireflies(scene, bugMaps, art.branch);
  const sound = new Sound();
  flies.mouth = (column, target) => jars.mouth(column, target);
  flies.spot = (id, target) => village.spotPosition(id, target);
  flies.spotColor = (id) => town.spots[id].color;
  jars.hitBoxes.forEach((box, column) => stage.addTarget(box, { column }));

  const store = storage();
  let settings: Settings = loadSettings(store);
  if (!store?.getItem('marleys-lantern-night') && matchMedia('(prefers-reduced-motion: reduce)').matches) {
    settings = { ...settings, reducedMotion: true };
  }
  let level: Difficulty = LEVELS.filter((l) => isOpen(l, settings.best)).at(-1) ?? 'easy';
  let state: GameState;
  let waiting: Group[] = [];
  let lit = 0;
  let landings = 0;
  let chain = 0;
  let peak = 0;
  let tailUsed = false;
  let opened: Difficulty | null = null;
  let game = 0;
  const point = new Vector3();

  const playback = new Playback(show);
  const ui = new Ui({
    play,
    change(change) {
      settings = { ...settings, ...change };
      saveSettings(store, settings);
      applySettings();
    },
  });

  function applySettings(): void {
    sound.setMuted(settings.muted);
    stage.reducedMotion = settings.reducedMotion;
    flies.reducedMotion = settings.reducedMotion;
    village.setStrongSymbols(settings.strongSymbols);
    ui.settings(settings, level);
  }

  function showWaiting(next: Group[]): void {
    waiting = next;
    peak = Math.max(peak, waiting.length);
    flies.showWaiting(waiting);
    const tailFull = waiting.some((g) => g.slot === TAIL_SLOT);
    tailUsed ||= tailFull;
    cast.setTailFull(tailFull);
    sound.tension(tailFull);
    ui.warn(tailFull);
  }

  function showProgress(): void {
    ui.progress(lit, town.spots.length, tailUsed ? 1 : peak > 3 ? 2 : 3);
  }

  /** Shows one thing that happened, at the moment it reaches the eye. */
  function show(event: GameEvent): void {
    switch (event.type) {
      case 'pour':
        chain = 0;
        flies.sparkle(jars.mouth(event.column, point), event.jar.color, 14);
        break;
      case 'land':
        lit++;
        village.setLit(event.spot, true);
        sound.land(landings++, event.chain);
        if (event.from !== 'jar') {
          const from = event.from;
          showWaiting(waiting.map((g) => (g.slot === from ? { ...g, count: g.count - 1 } : g)).filter((g) => g.count > 0));
        }
        if (event.chain > chain) {
          chain = event.chain;
          if (chain >= 2) {
            ui.chain(chain);
            sound.chain(chain);
            cast.ask('wow');
          }
        }
        break;
      case 'park':
        showWaiting([...waiting, { slot: event.slot, color: event.color, count: event.count }]);
        break;
      case 'win':
        finish();
        break;
      case 'lose':
        goDark();
    }
    showProgress();
  }

  function finish(): void {
    const earned = paws(state);
    if (earned === 0) return;
    ui.settings(settings, level);
    cast.setTailFull(false);
    cast.ask('happy');
    flies.celebrate();
    sound.win();
    vibrate([30, 60, 30, 60, 80]);
    later(900, () => ui.win(earned, level, opened));
  }

  /** Saves a win at the tap that earned it, in case the game is closed before the celebration. */
  function saveWin(): void {
    const following = LEVELS[LEVELS.indexOf(level) + 1];
    const wasOpen = !following || isOpen(following, settings.best);
    settings = withResult(settings, level, paws(state));
    opened = wasOpen ? null : following;
    saveSettings(store, settings);
  }

  function goDark(): void {
    flies.driftAway();
    showWaiting([]);
    village.goDark(DARK_MS);
    cast.ask('yawn');
    sound.lose();
    vibrate(120);
    later(DARK_MS, () => ui.lose(level));
  }

  /** Runs later, unless a new game has started by then. */
  function later(ms: number, action: () => void): void {
    const current = game;
    window.setTimeout(() => {
      if (current === game) action();
    }, ms);
  }

  function vibrate(pattern: number | number[]): void {
    if (!settings.reducedMotion) navigator.vibrate?.(pattern);
  }

  function play(next: Difficulty): void {
    game++;
    level = next;
    const { seed, min, max } = ORDERS[level];
    state = newGame(town, makeJars(town, seed, min, max));
    playback.clear();
    sound.stopTune();
    ui.clear();
    village.reset();
    flies.reset();
    lit = 0;
    chain = 0;
    peak = 0;
    tailUsed = false;
    showWaiting([]);
    cast.ask('idle');
    jars.setColumns(state.columns);
    ui.settings(settings, level);
    showProgress();
  }

  function pour(column: number): void {
    const result = tap(town, state, column);
    if (result.events.length === 0) return;
    state = result.state;
    if (state.status === 'won') saveWin();
    jars.tip(column);
    cast.ask('knock', column);
    sound.clink();
    vibrate(18);
    playback.push(result.events);
  }

  stage.onTap((hit) => {
    sound.unlock();
    if (hit === 'marley') {
      if (state.status !== 'playing' || waiting.some((g) => g.slot === TAIL_SLOT)) return;
      cast.ask('pet');
      sound.purr();
      vibrate([20, 30, 20, 30, 20]);
    } else if (hit === 'kaitlyn') {
      if (state.status === 'playing') cast.ask('wow');
    } else if (hit) pour(hit.column);
  });
  document.addEventListener('pointerdown', () => sound.unlock());

  if (Capacitor.isNativePlatform()) {
    // The phone's back button closes the menu first, then leaves the game.
    void App.addListener('backButton', () => {
      if (ui.menuOpen) ui.openMenu(false);
      else void App.minimizeApp();
    });
  }

  play(level);
  applySettings();
  ui.ready();
  stage.start((dt) => {
    playback.update(dt);
    flies.showFlights(playback.flights());
    const share = village.share;
    wall.material.color.setRGB(0.6 + 0.4 * share, 0.62 + 0.36 * share, 0.8 + 0.14 * share);
    cast.setLight(share);
    cast.update(dt);
    village.update(dt);
    jars.update(dt);
    flies.update(dt);
  });

  if (import.meta.env.DEV) {
    const demo = new URLSearchParams(location.search).get('demo');
    Object.assign(window, {
      pour,
      play,
      state: () => state,
      solution: () => solve(town, state.columns, 3),
      worst: () =>
        [0, 1, 2]
          .filter((c) => state.columns[c].length > 0)
          .sort((a, b) => tap(town, state, b).state.waiting.length - tap(town, state, a).state.waiting.length)[0],
      demo,
    });
  }
}

start().catch((error: unknown) => {
  console.error(error);
  document.getElementById('loading')!.textContent =
    'The fireflies could not wake up. Please close the game and open it again.';
});
