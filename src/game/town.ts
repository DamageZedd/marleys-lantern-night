import { makeTown } from './rules.ts';
import type { Color, Spot, SpotKind, Town } from './types.ts';

/** The village picture, in pixels. */
export const PICTURE = { width: 1540, height: 1030 };
/** The lamp post by the bridge. It is always lit, and the light starts here. */
export const LAMP = { x: 588, y: 355 };

type Point = [number, number];

/** Lights painted on the picture. */
const WINDOWS: Point[] = [
  [246, 368], [230, 425], [270, 447], [343, 381],
  [445, 283], [362, 333],
  [758, 150], [667, 216], [780, 206],
  [957, 192], [934, 246], [975, 265], [1045, 262], [1046, 205],
  [1233, 332], [1213, 410], [1254, 393], [1134, 341],
  [581, 603],
];
const LANTERNS: Point[] = [
  [847, 270], [987, 385], [315, 450], [378, 428], [420, 350], [477, 328], [1106, 394], [1158, 415],
];

/** Fairy lights strung along roofs and rails, from end to end. */
const STRINGS: Point[][] = [
  [[278, 294], [350, 332], [405, 386]], [[200, 378], [290, 414]],
  [[365, 198], [452, 240], [502, 286]], [[318, 288], [400, 322]],
  [[628, 162], [665, 115], [775, 78]], [[712, 200], [815, 168]],
  [[950, 118], [1057, 162], [1098, 208]], [[905, 200], [1000, 244]],
  [[1080, 345], [1128, 294], [1222, 258]], [[1185, 390], [1288, 352]],
  [[510, 480], [582, 522], [630, 556]], [[445, 548], [535, 594]],
  [[635, 397], [683, 361], [734, 329], [783, 317], [829, 328]],
  [[706, 434], [759, 397], [809, 368], [858, 361], [908, 363]],
  [[177, 432], [268, 483]], [[407, 415], [453, 438]], [[505, 328], [550, 352]], [[1058, 385], [1080, 374]],
  [[625, 235], [673, 257]],
];
const TREES: Point[] = [
  [150, 262], [115, 300], [165, 296], [200, 312], [112, 340], [165, 336],
  [828, 50], [800, 88], [848, 92], [822, 122], [888, 100], [865, 145], [905, 145],
  [1365, 283], [1328, 312], [1402, 318], [1318, 350], [1364, 330], [1400, 360],
  [872, 520], [842, 566], [905, 572], [874, 562], [680, 595], [655, 660], [714, 652], [682, 640],
];
const FLOWERS: Point[] = [
  [315, 527], [450, 480], [520, 382], [645, 583], [758, 312], [815, 260], [970, 312], [938, 430], [1130, 518],
  [1248, 488], [1305, 405], [758, 528], [828, 630], [885, 660], [812, 592], [712, 738], [745, 700], [625, 690],
  [415, 465], [738, 495], [715, 290], [897, 250], [1178, 520], [1320, 450], [120, 415], [350, 515], [1385, 420],
  [600, 440], [940, 480], [1040, 505], [1000, 478], [690, 700], [575, 690], [435, 620], [165, 455],
];
/** Small lights set into the stone path. */
const PATH: Point[] = [
  [470, 408], [520, 440], [430, 520], [378, 560], [570, 500], [640, 490], [690, 540], [720, 610], [765, 650], [800, 690],
  [900, 320], [960, 352], [1020, 335], [1060, 440], [1100, 470], [1160, 478], [1220, 510], [775, 275], [840, 300],
];
const WATER: Point[] = [
  [540, 300], [545, 340], [620, 330], [640, 360], [795, 470], [850, 460], [860, 495], [915, 535], [960, 530], [1000, 570],
  [955, 580], [1050, 565], [1100, 585], [1010, 625], [960, 635], [1070, 615],
];

const STEP = 40;
const CLOSEST = 27;
/** Lights this close together pass light to each other. */
export const REACH = 58;
const CLUSTER_SIZES = [4, 3, 6, 3, 5, 7, 3, 4];
const COLORS = 5;

function build(): Town {
  const spots: Spot[] = [];
  const offer = (kind: SpotKind, [x, y]: Point): void => {
    const crowded = [...spots, LAMP].some((s) => Math.hypot(s.x - x, s.y - y) < CLOSEST);
    if (!crowded) spots.push({ id: spots.length, color: 0, kind, x: Math.round(x), y: Math.round(y), neighbors: [] });
  };

  for (const p of WINDOWS) offer('window', p);
  for (const p of LANTERNS) offer('lantern', p);
  for (const line of STRINGS) {
    for (let i = 1; i < line.length; i++) {
      const [ax, ay] = line[i - 1];
      const [bx, by] = line[i];
      const count = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay) / STEP));
      for (let k = 0; k <= count; k++) offer('bulb', [ax + ((bx - ax) * k) / count, ay + ((by - ay) * k) / count]);
    }
  }
  for (const p of TREES) offer('bulb', p);
  for (const p of FLOWERS) offer('flower', p);
  for (const p of PATH) offer('flower', p);
  for (const p of WATER) offer('water', p);

  connect(spots);
  const start = [...spots].sort((a, b) => gap(a, LAMP) - gap(b, LAMP)).slice(0, 2);
  const town = makeTown(spots, start.map((s) => s.id));
  paint(town);
  return town;
}

const gap = (a: { x: number; y: number }, b: { x: number; y: number }): number => Math.hypot(a.x - b.x, a.y - b.y);

/** Links nearby lights, then bridges any islands by their closest pair. */
function connect(spots: Spot[]): void {
  const parent = spots.map((_, i) => i);
  const root = (i: number): number => (parent[i] === i ? i : root(parent[i]));
  const pairs = spots
    .flatMap((a) => spots.slice(a.id + 1).map((b) => ({ a, b, d: gap(a, b) })))
    .sort((p, q) => p.d - q.d);
  for (const { a, b, d } of pairs) {
    if (d > REACH && root(a.id) === root(b.id)) continue;
    parent[root(a.id)] = root(b.id);
    a.neighbors.push(b.id);
    b.neighbors.push(a.id);
  }
}

/** Colors connected clusters outward from the lamp, so each color blocks others. */
function paint(town: Town): void {
  const done = new Set<number>();
  const order = town.spots.map((s) => s.id).sort((a, b) => town.distance[a] - town.distance[b] || a - b);
  let cluster = 0;
  for (const start of order) {
    if (done.has(start)) continue;
    const size = CLUSTER_SIZES[cluster % CLUSTER_SIZES.length];
    const members = [start];
    done.add(start);
    for (let i = 0; i < members.length && members.length < size; i++) {
      for (const n of town.spots[members[i]].neighbors) {
        if (members.length < size && !done.has(n)) {
          done.add(n);
          members.push(n);
        }
      }
    }
    const nearby = new Set<number>();
    for (const m of members) {
      for (const n of town.spots[m].neighbors) {
        if (done.has(n) && !members.includes(n)) nearby.add(town.spots[n].color);
      }
    }
    let color = cluster % COLORS;
    for (let i = 0; i < COLORS && nearby.has(color); i++) color = (color + 1) % COLORS;
    for (const m of members) town.spots[m].color = color as Color;
    cluster++;
  }
}

const town = build();

export function firstTown(): Town {
  return town;
}
