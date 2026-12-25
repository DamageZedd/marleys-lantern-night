/**
 * Cuts the reference pictures into game layers, with a depth map for each.
 * Run: node art/cut.mjs <folder with the pictures> [step]
 * Steps: room, village, people, props. Output goes to art/work.
 */
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(path.join(here, 'tools/imaging/package.json'));
const ort = require('onnxruntime-web');
const sharp = require('sharp');
ort.env.wasm.numThreads = 6;

const [, , source, only, just] = process.argv;
const out = (name) => path.join(here, 'work', name);
const sessions = {};
const session = async (name) => (sessions[name] ??= await ort.InferenceSession.create(path.join(here, 'tools/models', name)));

/** RGB pixels as { data, width, height }. */
async function load(id) {
  const { data, info } = await sharp(path.join(source, `${id}-image.jpg`)).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}
const image = (img, channels = 3) => sharp(img.data, { raw: { width: img.width, height: img.height, channels } });
async function crop(img, [x0, y0, x1, y1]) {
  const data = await image(img).extract({ left: x0, top: y0, width: x1 - x0, height: y1 - y0 }).raw().toBuffer();
  return { data, width: x1 - x0, height: y1 - y0 };
}
async function resized(img, width, height, channels = 3) {
  return image(img, channels).resize(width, height, { fit: 'fill' }).toColourspace(channels === 1 ? 'b-w' : 'srgb').raw().toBuffer();
}
function tensor(rgb, size, mean = [0, 0, 0], std = [1, 1, 1]) {
  const n = size * size;
  const t = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) t[c * n + i] = (rgb[i * 3 + c] / 255 - mean[c]) / std[c];
  return new ort.Tensor('float32', t, [1, 3, size, size]);
}
const MEAN = [0.485, 0.456, 0.406];
const STD = [0.229, 0.224, 0.225];

function range(values) {
  let low = Infinity;
  let high = -Infinity;
  for (const v of values) {
    if (v < low) low = v;
    if (v > high) high = v;
  }
  return [low, high];
}

/** A mask drawn as SVG shapes, 255 inside. */
async function mask(width, height, shapes) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="#000"/><g fill="#fff" stroke="#fff" stroke-linecap="round" stroke-linejoin="round">${shapes}</g></svg>`;
  return sharp(Buffer.from(svg)).removeAlpha().toColourspace('b-w').raw().toBuffer();
}

/** Erases the masked part of a box and paints something plausible there. */
async function erase(img, m, box) {
  const lama = await session('lama.onnx');
  const [x0, y0, x1, y1] = box;
  const w = x1 - x0;
  const h = y1 - y0;
  const part = await crop(img, box);
  const local = Buffer.alloc(w * h);
  for (let y = 0; y < h; y++) m.copy(local, y * w, (y + y0) * img.width + x0, (y + y0) * img.width + x1);
  const S = 512;
  const small = await resized(part, S, S);
  const smallMask = await resized({ data: local, width: w, height: h }, S, S, 1);
  const hole = new Float32Array(S * S);
  for (let i = 0; i < hole.length; i++) hole[i] = smallMask[i] > 8 ? 1 : 0;
  const [a, b] = lama.inputNames;
  const result = (await lama.run({ [a]: tensor(small, S), [b]: new ort.Tensor('float32', hole, [1, 1, S, S]) }))[lama.outputNames[0]].data;
  const scale = range(result)[1] <= 2 ? 255 : 1;
  const rgb = Buffer.alloc(S * S * 3);
  for (let i = 0; i < S * S; i++) for (let c = 0; c < 3; c++) rgb[i * 3 + c] = Math.max(0, Math.min(255, result[c * S * S + i] * scale));
  const fill = await resized({ data: rgb, width: S, height: S }, w, h);
  const soft = await sharp(local, { raw: { width: w, height: h, channels: 1 } }).blur(4).toColourspace('b-w').raw().toBuffer();
  const data = Buffer.from(img.data);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const k = Math.min(1, (soft[y * w + x] / 255) * 2);
      if (k === 0) continue;
      const to = ((y + y0) * img.width + x + x0) * 3;
      for (let c = 0; c < 3; c++) data[to + c] = data[to + c] * (1 - k) + fill[(y * w + x) * 3 + c] * k;
    }
  }
  return { ...img, data };
}

/** Finds the main subject. Returns one alpha value per pixel. */
async function subject(img) {
  const net = await session('ormbg.onnx');
  const S = 1024;
  const small = await resized(img, S, S);
  const result = (await net.run({ [net.inputNames[0]]: tensor(small, S) }))[net.outputNames[0]].data;
  const [low, high] = range(result);
  const logits = low < -0.01 || high > 1.01;
  const a = Buffer.alloc(S * S);
  for (let i = 0; i < a.length; i++) a[i] = 255 * (logits ? 1 / (1 + Math.exp(-result[i])) : result[i]);
  return resized({ data: a, width: S, height: S }, img.width, img.height, 1);
}

/** Depth from 0 (far) to 255 (near). */
async function depth(img) {
  const net = await session('depth.onnx');
  const S = 518;
  const small = await resized(img, S, S);
  const result = (await net.run({ [net.inputNames[0]]: tensor(small, S, MEAN, STD) }))[net.outputNames[0]].data;
  const [low, high] = range(result);
  const d = Buffer.alloc(S * S);
  for (let i = 0; i < d.length; i++) d[i] = (255 * (result[i] - low)) / (high - low);
  return { data: d, width: S, height: S };
}

async function save(name, img, alpha, withDepth = true) {
  const n = img.width * img.height;
  const rgba = Buffer.alloc(n * 4);
  for (let i = 0; i < n; i++) {
    rgba[i * 4] = img.data[i * 3];
    rgba[i * 4 + 1] = img.data[i * 3 + 1];
    rgba[i * 4 + 2] = img.data[i * 3 + 2];
    rgba[i * 4 + 3] = alpha ? alpha[i] : 255;
  }
  await sharp(rgba, { raw: { width: img.width, height: img.height, channels: 4 } }).png().toFile(out(`${name}.png`));
  if (withDepth) await image(await depth(img), 1).png().toFile(out(`${name}_depth.png`));
  console.log('saved', name, img.width, img.height);
}
const box = (x0, y0, x1, y1) => `<rect x="${x0}" y="${y0}" width="${x1 - x0}" height="${y1 - y0}"/>`;

const steps = {
  /** The dining room with nobody in it and nothing on the table. */
  async room() {
    let img = await load('401078a1');
    const { width: W, height: H } = img;
    const text = await mask(W, H, box(115, 80, 1350, 340) + box(290, 295, 1155, 445) + box(550, 450, 900, 640) + box(525, 560, 925, 640));
    img = await erase(img, text, [40, 0, 1449, 820]);
    const twig = (y) =>
      `<path d="M1118 ${y} L1210 ${y + 5} L1290 ${y + 14} L1449 ${y + 4}" fill="none" stroke-width="66"/><path d="M1180 ${y - 42} L1225 ${y} M1262 ${y + 60} L1310 ${y + 14} M1345 ${y - 36} L1380 ${y}" fill="none" stroke-width="46"/>`;
    const twigs = await mask(W, H, [535, 662, 792, 915, 1040].map(twig).join('') + box(1105, 830, 1320, 990));
    img = await erase(img, twigs, [880, 380, 1449, 1130]);
    const things = await mask(W, H, `
      <path d="M0 1180 L60 1120 L130 950 L180 800 L300 690 L440 670 L600 710 L710 860 L760 1100 L770 1260 L720 1340 L820 1480 L880 1590 L860 1700 L700 1790 L0 1790 Z" stroke-width="30"/>
      <path d="M925 1100 L990 1130 L1120 1140 L1215 1100 L1235 1330 L1330 1450 L1385 1650 L1449 1660 L1449 1800 L980 1800 L990 1600 L960 1400 L930 1330 Z" stroke-width="34"/>
      <path d="M30 1910 L80 1700 L270 1660 L560 1790 L620 1600 L780 1580 L960 1660 L1160 1640 L1390 1720 L1420 1990 L720 2320 L30 2030 Z" stroke-width="30"/>
      ${box(285, 2100, 560, 2570)}${box(590, 2100, 860, 2570)}${box(895, 2100, 1165, 2570)}<circle cx="1212" cy="2138" r="92"/><circle cx="1158" cy="2195" r="30"/>`);
    img = await erase(img, things, [0, 600, 1449, 2576]);
    const specks = await mask(W, H, [
      [1255, 675, 1449, 745], [1285, 550, 1330, 592], [1405, 540, 1449, 595], [1400, 800, 1449, 840], [1300, 920, 1449, 968],
      [1275, 1015, 1449, 1110], [690, 1300, 765, 1400], [865, 1325, 1020, 1425],
    ].map((b) => box(...b)).join(''));
    img = await erase(img, specks, [1000, 480, 1449, 1160]);
    img = await erase(img, specks, [560, 1180, 1100, 1560]);
    await save('room', img, null);
  },
  async village() {
    const img = await crop(await load('47a0cb4b'), [100, 270, 1640, 1300]);
    await save('village', img, await subject(img));
  },
  async people() {
    for (const [name, id, area] of [
      ['kaitlyn_idle', '401078a1', [0, 650, 900, 1790]],
      ['kaitlyn_wow', '1d0b0bc8', [0, 1260, 850, 2200]],
      ['kaitlyn_worried', 'c3c28179', [0, 950, 900, 2170]],
      ['kaitlyn_clap', '048ed249', [60, 1220, 720, 2100]],
      ['kaitlyn_soft', '41ef603f', [0, 1310, 740, 2400]],
      ['marley_idle', '56b16b1d', [600, 260, 1110, 900]],
      ['marley_wow', '1d0b0bc8', [870, 1610, 1449, 2270]],
      ['marley_worried', 'c3c28179', [530, 1390, 1449, 2370]],
      ['marley_happy', '048ed249', [980, 1410, 1449, 2100]],
      ['marley_yawn', '56b16b1d', [770, 1220, 1300, 1620]],
    ]) {
      if (just && just !== name) continue;
      let img = await crop(await load(id), area);
      if (name === 'kaitlyn_idle') {
        // Repaint the parts of her arms that the village stood in front of.
        const hidden = await mask(900, 1140, '<path stroke-width="10" d="M50 1140 L55 1095 L105 1045 L175 1020 L235 1042 L262 1015 L300 1010 L405 1040 L495 1140 Z M600 1140 L608 1050 L614 950 L735 940 L765 925 L900 925 L900 1140 Z"/>');
        img = await erase(img, hidden, [0, 440, 900, 1140]);
      }
      await save(name, img, await subject(img));
    }
  },
  async props() {
    const sheet = await load('59f76c74');
    for (const [name, area] of [
      ['branch', [1430, 360, 1810, 560]],
      ['bug', [165, 1330, 510, 1660]],
      ['paw', [672, 1355, 912, 1590]],
      ['jar', [150, 395, 450, 935]],
    ]) {
      let img = await crop(sheet, area);
      const alpha = await subject(img);
      if (name === 'jar') img = await erase(img, await mask(300, 540, box(40, 212, 264, 468)), [0, 120, 300, 540]);
      await save(name, img, alpha, false);
    }
  },
};

for (const step of only ? [only] : Object.keys(steps)) await steps[step]();
