import './style.css';
import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { Vector3 } from 'three';
import type { Object3D } from 'three';
import { Music } from './audio/music.ts';
import { Sound } from './audio/sound.ts';
import { level as build, preview } from './game/levels.ts';
import type { Level } from './game/levels.ts';
import { solve } from './game/players.ts';
import { newGame, paws, tap } from './game/rules.ts';
import { BRANCHES, TAIL_SLOT } from './game/types.ts';
import type { GameEvent, GameState, Group } from './game/types.ts';
import { KEY, loadSettings, newJourney, saveSettings, withResult } from './settings.ts';
import type { Settings } from './settings.ts';
import { Ui } from './ui.ts';
import { BY_ID, ITEMS } from './game/catalog.ts';
import type { Slot } from './game/catalog.ts';
import { coinsFor, openBox, takeOff, wear } from './game/wardrobe.ts';
import type { Closet } from './game/wardrobe.ts';
import { WardrobeUi } from './wardrobeUi.ts';
import { Gift } from './view/gift.ts';
import { Fireflies } from './view/fireflies.ts';
import { Hint } from './view/hint.ts';
import { JarsView } from './view/jarsView.ts';
import { Cast, HOME } from './view/marley.ts';
import { loadModels } from './view/models.ts';
import { Playback } from './view/playback.ts';
import { room } from './view/room.ts';
import { Stage } from './view/stage.ts';
import type { Focus } from './view/stage.ts';
import { TownView } from './view/townView.ts';

const DARK_MS = 1200;
const SEASON = { spring: 'Blossom Season', summer: 'Summer Evening', autumn: 'Harvest Moon', winter: 'First Snow' };

/** Where the camera goes for each kind of clothing. Marley sits at HOME, turned a little toward the jars. */
const LOOK_AT: Record<Slot | 'gift', Focus> = {
  hat: { at: [HOME.x, 4.7, HOME.z + 0.9], distance: 19, yaw: -0.05, lower: 0.42 },
  collar: { at: [HOME.x, 3.3, HOME.z + 0.9], distance: 15, yaw: -0.15, lower: 0.42 },
  outfit: { at: [HOME.x, 2.5, HOME.z + 0.3], distance: 23, yaw: -0.65, lower: 0.42 },
  shoes: { at: [HOME.x, 0.8, HOME.z + 1.2], distance: 13, yaw: -0.2, lower: 0.42 },
  gift: { at: [HOME.x - 1.4, 2.2, HOME.z + 1.2], distance: 25, yaw: 0.05, lower: 0.1 },
};

function storage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

async function start(): Promise<void> {
  let ui: Ui | null = null;
  const showLoading = (share: number): void => document.querySelector('#load i')?.setAttribute('style', `width:${Math.round(share * 100)}%`);
  const [{ models, kaitlyn, marley, furniture: apartment }] = await Promise.all([loadModels(showLoading), document.fonts.load('700 40px Fredoka').catch(() => [])]);
  const stage = new Stage(document.querySelector<HTMLCanvasElement>('#game')!);
  const { scene } = stage;
  room(scene, apartment);
  const cast = new Cast(stage, marley, kaitlyn);
  const gift = new Gift(scene, { x: HOME.x - 2.6, z: HOME.z + 2.6 });
  /** The room, Kaitlyn, Marley and the gift box. Everything added after this belongs to the game on the table. */
  const furniture = new Set(scene.children);
  const village = new TownView(scene, models);
  const jars = new JarsView(scene, models);
  const flies = new Fireflies(scene, models, stage.camera);
  const sound = new Sound();
  const music = new Music();

  const store = storage();
  let settings: Settings = loadSettings(store);
  let fresh = true;
  try {
    fresh = !store?.getItem(KEY);
  } catch {
    // Storage is blocked. Treat this as a first visit.
  }
  if (fresh && matchMedia('(prefers-reduced-motion: reduce)').matches) settings = { ...settings, reducedMotion: true };

  let current: Level;
  let state: GameState;
  let waiting: Group[] = [];
  let lit = 0;
  let landings = 0;
  let chain = 0;
  let peak = 0;
  let tailUsed = false;
  let taps = 0;
  let earnedCoins = 0;
  let game = 0;
  const point = new Vector3();

  flies.mouth = (column, target) => jars.mouth(column, target);
  flies.spot = (id, target) => village.spotPosition(id, target);
  flies.spotColor = (id) => current.town.spots[id].color;
  flies.tail = (i, target) => cast.tail(i, target);
  jars.hitBoxes.forEach((box, column) => stage.addTarget(box, { column }));

  const playback = new Playback(show);
  ui = new Ui({
    play,
    change(change) {
      settings = { ...settings, ...change };
      saveSettings(store, settings);
      applySettings();
    },
    wardrobe: (buy) => openWardrobe(buy),
    home: () => home(),
    newGame: () => {
      settings = newJourney(settings);
      saveSettings(store, settings);
      playing = true;
      play(1);
      ui!.leaveHome();
    },
  });

  function applySettings(): void {
    sound.setMuted(settings.muted);
    sound.setHum(settings.music === 0);
    music.setVolume(settings.music);
    stage.reducedMotion = settings.reducedMotion;
    flies.reducedMotion = settings.reducedMotion;
    village.setStrongSymbols(settings.strongSymbols);
    ui!.settings(settings, current.number, SEASON[current.village.season]);
  }

  /** Shows a lesson the first time it matters. */
  function teach(lesson: string, text: string, ms = 4200): void {
    if (settings.seen.includes(lesson)) return;
    settings = { ...settings, seen: [...settings.seen, lesson] };
    saveSettings(store, settings);
    ui!.tip(text, ms);
  }

  /** Marks the jars worth tapping. */
  function guide(): void {
    const playing = state.status === 'playing';
    const useful = [0, 1, 2].map((c) => playing && state.columns[c].length > 0 && preview(current.town, state, c).length > 0);
    jars.setUseful(useful);
    const helping = playing && (current.number === 1 || (current.number <= 3 && taps === 0));
    const best = [0, 1, 2].filter((c) => useful[c]).sort((a, b) => preview(current.town, state, b).length - preview(current.town, state, a).length)[0];
    pointing = helping && best !== undefined ? best : null;
  }
  let pointing: number | null = null;
  const hint = new Hint();

  function showWaiting(next: Group[]): void {
    waiting = next;
    peak = Math.max(peak, waiting.length);
    flies.showWaiting(waiting);
    const tailFull = waiting.some((g) => g.slot === TAIL_SLOT);
    if (tailFull && !tailUsed) ui!.tip("Branches full! They're on Marley's tail!", 3500, true);
    tailUsed ||= tailFull;
    cast.setTailFull(tailFull);
    sound.tension(tailFull);
  }

  function showProgress(): void {
    ui!.progress(lit, current.town.spots.length, tailUsed ? 1 : peak > 2 ? 2 : 3);
  }

  /** Shows one thing that happened, at the moment it reaches the eye. */
  function show(event: GameEvent): void {
    switch (event.type) {
      case 'pour':
        sound.clink();
        music.dip(350);
        vibrate(18);
        flies.sparkle(jars.mouth(event.column, point), event.jar.color, 16);
        stage.shake();
        break;
      case 'land':
        lit++;
        village.setLit(event.spot);
        flies.sparkle(village.spotPosition(event.spot, point), current.town.spots[event.spot].color, 5, 0.6);
        sound.land(landings++, event.chain);
        music.dip(450);
        if (event.from !== 'jar') {
          const from = event.from;
          showWaiting(waiting.map((g) => (g.slot === from ? { ...g, count: g.count - 1 } : g)).filter((g) => g.count > 0));
        }
        // A later tap starts counting again.
        if (event.chain < chain) chain = event.chain;
        if (event.chain > chain) {
          chain = event.chain;
          teach('chain', 'New light set the waiting fireflies free!');
          if (chain >= 2) {
            ui!.chain(chain);
            sound.chain(chain);
            cast.ask('wow');
          }
        }
        break;
      case 'park':
        showWaiting([...waiting, { slot: event.slot, color: event.color, count: event.count }]);
        teach('wait', 'No lantern for them yet, so they wait on a branch.');
        if (waiting.length === BRANCHES - 1) teach('full', 'Careful! Only one branch is left. Look for a jar that sets them free.');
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
    ui!.settings(settings, current.number, SEASON[current.village.season]);
    cast.setTailFull(false);
    cast.ask('happy');
    flies.celebrate();
    sound.win();
    music.dip(6500);
    vibrate([30, 60, 30, 60, 80]);
    later(1100, () => ui!.win(earned, current.number, earnedCoins, settings.closet.coins));
    // Get the next town ready while the player celebrates.
    later(1500, () => build(current.number + 1));
  }

  function goDark(): void {
    const left = current.town.spots.length - lit;
    flies.driftAway();
    showWaiting([]);
    village.goDark(DARK_MS);
    cast.ask('yawn');
    sound.lose();
    music.dip(2000);
    vibrate(120);
    later(DARK_MS, () => ui!.lose(current.number, left));
  }

  /** Runs later, unless a new game has started by then. */
  function later(ms: number, action: () => void): void {
    const now = game;
    window.setTimeout(() => {
      if (now === game) action();
    }, ms);
  }

  function vibrate(pattern: number | number[]): void {
    if (!settings.reducedMotion) navigator.vibrate?.(pattern);
  }

  function play(number: number): void {
    game++;
    const again = current?.number === number;
    current = build(number);
    state = newGame(current.town, current.columns);
    playback.clear();
    sound.stopTune();
    ui!.clear();
    if (again) village.reset();
    else village.show(current);
    stage.showAll();
    flies.reset();
    lit = chain = peak = taps = 0;
    hint.restart();
    tailUsed = false;
    showWaiting([]);
    cast.ask('idle');
    jars.setColumns(state.columns);
    applySettings();
    showProgress();
    guide();
    if (number === 1) ui!.tip('Light starts at the golden lantern in the middle. Tap a jar!');
    else if (number === 8) teach('zoom', 'The village is growing! Pinch to zoom in for a closer look.', 6000);
    else if (number === 4) teach('peek', 'Not sure? Hold a jar to peek at where its fireflies go.', 6000);
    else if (number === 2) teach('color', 'Fireflies only light lanterns of their own color.', 5000);
    else if (number === 3) teach('wires', 'Light travels along the wires. Tap a lantern to see what it is linked to.', 6500);
    else teach('outward', 'Light starts at the golden lantern in the middle and spreads outward. Shining lanterns can be lit next.', 6500);
  }

  function pour(column: number): void {
    const result = tap(current.town, state, column);
    if (result.events.length === 0) return;
    state = result.state;
    taps++;
    hint.restart();
    if (state.status === 'won') {
      earnedCoins = coinsFor(paws(state), settings.paws[current.number] ?? 0);
      settings = withResult(settings, current.number, paws(state));
      settings = { ...settings, closet: { ...settings.closet, coins: settings.closet.coins + earnedCoins } };
      saveSettings(store, settings);
    }
    vibrate(10);
    // The jar falls when Marley gets there.
    const wait = cast.knock(column);
    jars.tip(column, wait);
    village.showHint([]);
    village.pick(null);
    playback.push(result.events, wait);
    guide();
    if (current.number === 1 && taps === 1) ui!.tip('Now spread the light outward, one lantern at a time!', 3600);
  }

  /** The lantern under a finger, if there is one. */
  function lanternAt(x: number, y: number): number | null {
    let best: { id: number; far: number } | null = null;
    for (const { id } of current.town.spots) {
      const p = stage.toScreen(village.spotPosition(id, point));
      const far = Math.hypot(p.x - x, p.y - y);
      if (far < 24 && far < (best?.far ?? Infinity)) best = { id, far };
    }
    return best?.id ?? null;
  }

  function pet(): void {
    cast.ask('pet');
    sound.purr();
    music.dip(1100);
    vibrate([20, 30, 20, 30, 20]);
  }

  // ---- the wardrobe
  const dressing = new WardrobeUi({
    close: closeWardrobe,
    look: (slot) => {
      dressing.update(settings.closet, slot);
      stage.setFocus(LOOK_AT[slot]);
    },
    wear: (id) => {
      changeCloset(wear(settings.closet, id));
      sound.chain(2);
    },
    takeOff: (slot) => changeCloset(takeOff(settings.closet, slot)),
    buy: buyBox,
  });
  let opening = false;

  function changeCloset(closet: Closet): void {
    settings = { ...settings, closet };
    saveSettings(store, settings);
    applySettings();
    dressing.update(closet);
    void cast.dresser.wear(closet.worn);
  }

  /** Puts the village, jars and branches away, so nothing stands in front of Marley. */
  const away: Object3D[] = [];
  function clearTable(on: boolean): void {
    if (!on) for (const thing of away.splice(0)) thing.visible = true;
    else if (away.length === 0) {
      away.push(...scene.children.filter((thing) => !furniture.has(thing) && thing.visible));
      for (const thing of away) thing.visible = false;
    }
  }

  function openWardrobe(buy: boolean): void {
    ui!.stepAside(true);
    dressing.show(true);
    clearTable(true);
    dressing.opening(false);
    dressing.update(settings.closet);
    stage.setFocus(LOOK_AT[dressing.slot]);
    if (state.status !== 'playing') cast.ask('idle');
    if (buy) buyBox();
  }

  function closeWardrobe(): void {
    if (opening) return;
    dressing.hidePrize();
    dressing.show(false);
    gift.hide();
    ui!.stepAside(false);
    clearTable(false);
    ui!.boxes(settings.closet.coins);
    stage.setFocus(null);
  }

  function closePrize(): void {
    dressing.hidePrize();
    gift.hide();
    dressing.opening(false);
    stage.setFocus(LOOK_AT[dressing.slot]);
  }

  function buyBox(): void {
    if (opening) return;
    const bought = openBox(settings.closet);
    if (!bought) return;
    opening = true;
    // Saved right away, so a closed game never loses a box that was paid for.
    changeCloset(bought.closet);
    dressing.hidePrize();
    dressing.opening(true);
    stage.setFocus(LOOK_AT.gift);
    gift.open(
      () => {
        sound.clink();
        music.dip(500);
        vibrate(20);
      },
      () => {
        sound.chain(4);
        music.dip(1200);
        vibrate([20, 40, 40]);
        cast.ask('wow');
        window.setTimeout(() => {
          opening = false;
          const { item, double } = bought;
          const { closet } = settings;
          dressing.prize(item, double, closet.coins, closet.owned.length < ITEMS.length, () => {
            if (closet.worn[item.slot] !== item.id) changeCloset(wear(settings.closet, item.id));
            sound.chain(3);
            closePrize();
            dressing.update(settings.closet, item.slot);
            stage.setFocus(LOOK_AT[item.slot]);
          }, buyBox, closePrize);
        }, 450);
      },
    );
  }

  let zoomedIn = false;
  stage.onZoom = (scale) => {
    zoomedIn = scale > 1.05;
    ui!.zoomed(zoomedIn, () => stage.showAll());
  };
  stage.onHold = (hit) => {
    const column = hit && typeof hit === 'object' ? hit.column : null;
    jars.setHeld(column);
    village.showHint(column === null ? [] : preview(current.town, state, column));
  };
  stage.onTap = (hit, x, y) => {
    sound.unlock();
    if (dressing.open) {
      if (hit === 'marley') pet();
      return;
    }
    const lantern = hit && typeof hit === 'object' ? null : lanternAt(x, y);
    if (lantern !== null) {
      village.pick(lantern);
      vibrate(8);
      return;
    }
    if (hit === 'marley') {
      if (state.status !== 'playing' || waiting.some((g) => g.slot === TAIL_SLOT)) return;
      pet();
    } else if (hit === 'kaitlyn') {
      if (state.status === 'playing') cast.ask('wow');
    } else if (hit && typeof hit === 'object') pour(hit.column);
  };
  // Phones count the end of a tap, not its start, as permission to play music.
  for (const tap of ['pointerdown', 'pointerup', 'click']) document.addEventListener(tap, () => music.unlock());
  document.addEventListener('visibilitychange', () => music.setAway(document.hidden));
  document.addEventListener('pointerdown', () => sound.unlock());
  if (Capacitor.isNativePlatform()) {
    // The phone's back button closes the menu first, then leaves the game.
    void App.addListener('backButton', () => {
      if (dressing.prizeOpen) closePrize();
      else if (dressing.open) closeWardrobe();
      else if (ui!.asking) ui!.askNewGame(false);
      else if (ui!.menuOpen) ui!.openMenu(false);
      else void App.minimizeApp();
    });
  }

  let playing = false;
  /** The main menu, with the village of the next level behind it. */
  function home(): void {
    playing = false;
    if (current.number !== settings.level || taps > 0) play(settings.level);
    ui!.tip('');
    ui!.welcome(settings.level, () => {
      playing = true;
      play(current.number);
    });
  }
  play(settings.level);
  ui.tip('');
  stage.start((dt) => {
    playback.update(dt);
    flies.showFlights(playback.flights());
    stage.setGlow(village.share);
    cast.update(dt);
    village.update(dt);
    hint.update(dt, playing && state.status === 'playing' && playback.idle && !ui!.menuOpen && !dressing.open);
    jars.setHelp(hint.shown);
    jars.update(dt);
    flies.update(dt);
    gift.update(dt);
    ui!.hand(playing && !zoomedIn && hint.shown > 0 && pointing !== null && playback.idle ? stage.toScreen(jars.top(pointing, point)) : null);
  });
  home();
  void cast.dresser.wear(settings.closet.worn);
  let thinned = false;
  stage.onSlow = () => {
    if (thinned) return false;
    cast.dresser.fur.thin();
    return (thinned = true);
  };

  if (import.meta.env.DEV) {
    Object.assign(window, {
      cast,
      stage,
      scene,
      ITEMS,
      BY_ID,
      give: (closet: Partial<Closet>) => changeCloset({ ...settings.closet, ...closet }),
      openWardrobe,
      pour,
      play,
      state: () => state,
      solution: () => solve(current.town, state.columns, 2, 60_000),
      worst: () =>
        [0, 1, 2]
          .filter((c) => state.columns[c].length > 0)
          .sort((a, b) => tap(current.town, state, b).state.waiting.length - tap(current.town, state, a).state.waiting.length)[0],
    });
  }
}

start().catch((error: unknown) => {
  console.error(error);
  document.getElementById('loading')!.textContent = 'The fireflies could not wake up. Please close the game and open it again.';
});
