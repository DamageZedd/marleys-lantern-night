import { makeJars, ORDERS } from './game/jars.ts';
import { newGame, tap } from './game/rules.ts';
import { firstTown } from './game/town.ts';
import type { GameEvent, Group } from './game/types.ts';
import { JarsView } from './view/jarsView.ts';
import { Playback } from './view/playback.ts';
import { Stage } from './view/stage.ts';
import { TownView } from './view/townView.ts';

const town = firstTown();
const stage = new Stage(document.querySelector<HTMLCanvasElement>('#game')!);
const townView = new TownView(stage.scene, town);
const jarsView = new JarsView(stage.scene);
townView.mouth = (column, target) => jarsView.mouth(column, target);
jarsView.hitBoxes.forEach((box, column) => stage.addTarget(box, { column }));

const { seed, min, max } = ORDERS.easy;
let state = newGame(town, makeJars(town, seed, min, max));
let shownWaiting: Group[] = [];

const playback = new Playback(show);

function show(event: GameEvent): void {
  if (event.type === 'land') {
    townView.setLit(event.spot, true);
    if (event.from !== 'jar') {
      shownWaiting = shownWaiting
        .map((g) => (g.slot === event.from ? { ...g, count: g.count - 1 } : g))
        .filter((g) => g.count > 0);
      townView.showWaiting(shownWaiting);
    }
  } else if (event.type === 'park') {
    shownWaiting = [...shownWaiting, { slot: event.slot, color: event.color, count: event.count }];
    townView.showWaiting(shownWaiting);
  }
}

stage.onTap((hit) => {
  if (!hit || hit === 'marley') return;
  const result = tap(town, state, hit.column);
  if (result.events.length === 0) return;
  state = result.state;
  jarsView.tip(hit.column);
  playback.push(result.events);
});

jarsView.setColumns(state.columns);
stage.start((dt) => {
  playback.update(dt);
  townView.drawFlights(playback.flights());
  townView.update(dt);
  jarsView.update(dt);
});
