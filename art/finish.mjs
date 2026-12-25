/** Tidies the cut layers by hand-drawn masks and packs them into public/art. Run after cut.mjs. */
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const sharp = createRequire(path.join(here, 'tools/imaging/package.json'))('sharp');
const work = (n) => path.join(here, 'work', `${n}.png`);
const dest = (n) => path.join(here, '../public/art', n);
mkdirSync(dest(''), { recursive: true });

const line = (points, width) => `<path d="M${points.map((p) => p.join(' ')).join(' L')}" fill="none" stroke-width="${width}"/>`;
const shape = (points) => `<path d="M${points.map((p) => p.join(' ')).join(' L')} Z" stroke="none"/>`;
const dot = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" stroke="none"/>`;
const block = (x0, y0, x1, y1) => shape([[x0, y0], [x1, y0], [x1, y1], [x0, y1]]);

async function mask(w, h, shapes, soft = 1.2) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="#000"/><g fill="#fff" stroke="#fff" stroke-linecap="round" stroke-linejoin="round">${shapes}</g></svg>`;
  return sharp(Buffer.from(svg)).removeAlpha().blur(soft).toColourspace('b-w').raw().toBuffer();
}

const TAIL = line([[37, 362], [101, 349], [153, 400], [146, 503], [127, 593], [153, 684], [230, 761], [330, 800]], 74) +
  dot(114, 316, 24) + dot(196, 456, 26) + dot(100, 584, 24) + dot(194, 584, 24) + dot(232, 700, 26);

/** drop: removed. keep: made solid, and wins over drop. */
const EDITS = {
  village: {
    drop: block(0, 0, 1540, 40) + shape([[0, 610], [130, 665], [690, 1012], [690, 1030], [0, 1030]]) + shape([[1540, 640], [1410, 690], [740, 1000], [690, 1012], [690, 1030], [1540, 1030]]),
    keep: shape([[88, 436], [240, 400], [500, 285], [560, 262], [640, 290], [900, 250], [1120, 290], [1425, 440], [1428, 500], [1470, 540], [1490, 610], [1405, 655], [700, 985], [560, 930], [120, 646], [26, 592], [24, 552], [42, 522], [64, 498], [90, 494]]),
  },
  branch: { drop: block(0, 0, 112, 78) },
  kaitlyn_idle: { drop: shape([[0, 1104], [120, 1100], [300, 1097], [385, 1102], [425, 1130], [450, 1128], [510, 1100], [560, 1084], [596, 1056], [640, 1030], [740, 994], [830, 962], [866, 934], [900, 925], [900, 1140], [0, 1140]]) },
  kaitlyn_wow: { drop: block(555, 320, 700, 470) + block(150, 872, 460, 940) + block(500, 820, 850, 940) },
  kaitlyn_worried: { drop: shape([[540, 740], [600, 690], [650, 640], [900, 640], [900, 1220], [0, 1220], [0, 1155], [420, 1130], [545, 1100]]) },
  kaitlyn_clap: { drop: block(160, 800, 660, 880) + shape([[395, 690], [470, 660], [600, 690], [660, 690], [660, 880], [380, 880]]) },
  marley_wow: { drop: block(0, 560, 420, 660), keep: line([[530, 248], [500, 290], [497, 399], [484, 502], [478, 600]], 58) },
  marley_worried: { drop: block(0, 0, 372, 720) + block(0, 720, 335, 980), keep: TAIL + shape([[504, 20], [506, 150], [600, 110], [560, 60]]) },
};

const manifest = {};
for (const [name, width] of [
  ['village', 1540], ['kaitlyn_idle', 900], ['kaitlyn_wow', 850], ['kaitlyn_worried', 900], ['kaitlyn_clap', 660], ['kaitlyn_soft', 740],
  ['marley_idle', 510], ['marley_wow', 579], ['marley_worried', 919], ['marley_happy', 469], ['marley_yawn', 530],
  ['branch', 380], ['bug', 200], ['paw', 240], ['jar', 300],
]) {
  const { data, info } = await sharp(work(name)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  const edit = EDITS[name] ?? {};
  const drop = edit.drop ? await mask(w, h, edit.drop) : null;
  const keep = edit.keep ? await mask(w, h, edit.keep) : null;
  const night = name === 'marley_idle' || name === 'marley_yawn';
  for (let i = 0; i < w * h; i++) {
    let a = data[i * 4 + 3];
    if (name !== 'bug') a = Math.max(0, Math.min(255, (a - 70) * 1.55));
    if (drop) a *= 1 - drop[i] / 255;
    if (keep) a = Math.max(a, keep[i]);
    if (name === 'jar') {
      const y = Math.floor(i / w);
      const x = i % w;
      const [r, g, b] = [data[i * 4], data[i * 4 + 1], data[i * 4 + 2]];
      const cork = y < 160 && r - b > 28;
      if (!cork) {
        const grey = (r + g + b) / 3;
        const edge = Math.abs(x - w / 2) / (w * 0.42);
        const shine = Math.max(0, (grey - 205) / 50);
        for (let c = 0; c < 3; c++) data[i * 4 + c] = Math.min(255, grey * 0.96 + 12);
        a *= Math.min(1, 0.2 + 0.32 * edge ** 6 + shine * 0.75 + 0.22 * Math.min(1, Math.max(0, (y - 440) / 50)) + 0.25 * Math.min(1, Math.max(0, (185 - y) / 40)));
      }
    }
    // The sheet's Marley was lit for daylight.
    if (night) for (let c = 0; c < 3; c++) data[i * 4 + c] = data[i * 4 + c] * [0.8, 0.76, 0.84][c];
    data[i * 4 + 3] = a;
  }
  await sharp(data, { raw: { width: w, height: h, channels: 4 } }).resize(width).webp({ quality: 86, alphaQuality: 90 }).toFile(dest(`${name}.webp`));
  manifest[name] = [w, h];
}
await sharp(work('room')).removeAlpha().webp({ quality: 84 }).toFile(dest('room.webp'));
manifest.room = [1449, 2576];
for (const name of Object.keys(manifest)) {
  if (['branch', 'bug', 'paw', 'jar', 'room'].includes(name)) continue;
  await sharp(work(`${name}_depth`)).resize(128, 128, { fit: 'fill' }).blur(1.2).toColourspace('b-w').png().toFile(dest(`${name}_depth.png`));
}
writeFileSync(path.join(here, '../src/view/art.json'), JSON.stringify(manifest));
console.log('packed', Object.keys(manifest).length);
