import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three';
import { rng } from '../game/random.ts';
import type { Season, Village } from '../game/village.ts';
import { CELL } from '../game/village.ts';

export function canvas(width: number, height = width): CanvasRenderingContext2D {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  return c.getContext('2d')!;
}

export function toTexture(g: CanvasRenderingContext2D, repeat = 0): CanvasTexture {
  const t = new CanvasTexture(g.canvas);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) {
    t.wrapS = t.wrapT = RepeatWrapping;
    t.repeat.set(repeat, repeat);
  }
  return t;
}

/** Planks of wood with long grain. */
export function wood(base: string, dark: string, planks: number, seed = 3): CanvasRenderingContext2D {
  const g = canvas(1024);
  const random = rng(seed);
  const h = 1024 / planks;
  for (let p = 0; p < planks; p++) {
    g.save();
    g.beginPath();
    g.rect(0, p * h, 1024, h);
    g.clip();
    g.fillStyle = base;
    g.fillRect(0, p * h, 1024, h);
    g.fillStyle = dark;
    g.globalAlpha = 0.05 + random() * 0.16;
    g.fillRect(0, p * h, 1024, h);
    for (let i = 0; i < 90; i++) {
      const y = p * h + random() * h;
      g.globalAlpha = 0.04 + random() * 0.13;
      g.strokeStyle = random() < 0.7 ? dark : '#ffd9a8';
      g.lineWidth = 0.6 + random() * 2.6;
      g.beginPath();
      g.moveTo(-10, y);
      const bend = (random() - 0.5) * 26;
      g.bezierCurveTo(300, y + bend, 700, y - bend, 1034, y + (random() - 0.5) * 12);
      g.stroke();
    }
    g.globalAlpha = 0.55;
    g.fillStyle = dark;
    g.fillRect(0, (p + 1) * h - 2.5, 1024, 2.5);
    g.restore();
  }
  return g;
}

const GRASS: Record<Season, [string, string, string]> = {
  spring: ['#7fb648', '#96cb58', '#5c9438'],
  summer: ['#6ea53d', '#87bd4b', '#4e832f'],
  autumn: ['#a39a45', '#c0a94e', '#7d7734'],
  winter: ['#dfe9f4', '#f6fbff', '#b9cbe0'],
};

/** The ground of one village, seen from above: grass, stone paths, and the stream bed. */
export function ground(village: Village, seed: number): CanvasRenderingContext2D {
  const N = village.cells > 6 ? 2048 : 1024;
  const g = canvas(N);
  const random = rng(seed + 5);
  const size = village.half * 2;
  const px = (v: number): number => ((v + village.half) / size) * N;
  const unit = N / size;
  const [base, light, dark] = GRASS[village.season];
  g.fillStyle = base;
  g.fillRect(0, 0, N, N);
  for (let i = 0; i < 520; i++) {
    g.globalAlpha = 0.1 + random() * 0.16;
    g.fillStyle = random() < 0.5 ? light : dark;
    g.beginPath();
    g.ellipse(random() * N, random() * N, 14 + random() * 50, 10 + random() * 30, random() * 3, 0, 7);
    g.fill();
  }
  // Short strokes read as blades of grass.
  for (let i = 0; i < 9000; i++) {
    const x = random() * N;
    const y = random() * N;
    g.globalAlpha = 0.16 + random() * 0.3;
    g.strokeStyle = random() < 0.55 ? light : dark;
    g.lineWidth = 1 + random() * 1.4;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + (random() - 0.5) * 5, y - 4 - random() * 7);
    g.stroke();
  }
  g.globalAlpha = 1;

  // Paths run from the village square to every door and across the bridge.
  const stops = [...village.houses.map((h) => ({ x: h.x + 0.55, z: h.z + 0.55 })), ...village.bridges];
  const trail = (width: number, style: string): void => {
    g.strokeStyle = style;
    g.lineWidth = width * unit;
    g.lineCap = g.lineJoin = 'round';
    for (const s of stops) {
      g.beginPath();
      g.moveTo(px(village.start.x), px(village.start.z));
      g.quadraticCurveTo(px(s.x), px(village.start.z), px(s.x), px(s.z));
      g.stroke();
    }
    g.beginPath();
    g.arc(px(village.start.x), px(village.start.z), (0.5 + width / 2) * unit, 0, 7);
    g.fillStyle = style;
    g.fill();
  };
  trail(1.02, dark);
  trail(0.9, '#8a7a66');
  // Cobbles follow the same paths.
  const mask = canvas(N);
  const keep = mask.canvas;
  mask.strokeStyle = mask.fillStyle = '#fff';
  mask.lineWidth = 0.8 * unit;
  mask.lineCap = 'round';
  for (const s of stops) {
    mask.beginPath();
    mask.moveTo(px(village.start.x), px(village.start.z));
    mask.quadraticCurveTo(px(s.x), px(village.start.z), px(s.x), px(s.z));
    mask.stroke();
  }
  mask.beginPath();
  mask.arc(px(village.start.x), px(village.start.z), 0.9 * unit, 0, 7);
  mask.fill();
  const inside = mask.getImageData(0, 0, keep.width, keep.height).data;
  const gap = 0.2 * unit;
  for (let row = 0; row * gap < N; row++) {
    for (let col = 0; col * gap < N; col++) {
      const x = (col + (row % 2) * 0.5) * gap + (random() - 0.5) * gap * 0.3;
      const y = row * gap + (random() - 0.5) * gap * 0.3;
      if (!inside[(Math.min(N - 1, Math.max(0, Math.round(y))) * N + Math.min(N - 1, Math.max(0, Math.round(x)))) * 4 + 3]) continue;
      const tone = 172 + Math.floor(random() * 46);
      g.fillStyle = `rgb(${tone + 12},${tone - 2},${tone - 24})`;
      g.beginPath();
      g.ellipse(x, y, gap * (0.4 + random() * 0.08), gap * (0.36 + random() * 0.08), random() * 3, 0, 7);
      g.fill();
      g.globalAlpha = 0.35;
      g.fillStyle = '#fff6e2';
      g.beginPath();
      g.ellipse(x - gap * 0.1, y - gap * 0.12, gap * 0.2, gap * 0.13, 0, 0, 7);
      g.fill();
      g.globalAlpha = 1;
    }
  }

  // The stream bed, with an earthy bank.
  const flow = (width: number, style: string): void => {
    if (village.stream.length === 0) return;
    g.strokeStyle = style;
    g.lineWidth = width * unit;
    g.lineCap = g.lineJoin = 'round';
    g.beginPath();
    streamPoints(village).forEach((p, i) => (i ? g.lineTo(px(p.x), px(p.z)) : g.moveTo(px(p.x), px(p.z))));
    g.stroke();
  };
  flow(CELL * 0.86, village.season === 'winter' ? '#9fb3c8' : '#7a5a3a');
  flow(CELL * 0.74, '#3d6f78');
  return g;
}

/** The middle of the stream as a smooth line that runs off both edges of the tray. */
export function streamPoints(village: Village): { x: number; z: number }[] {
  const s = village.stream;
  if (s.length < 2) return [];
  const reach = (a: { x: number; z: number }, b: { x: number; z: number }): { x: number; z: number } => {
    // Continue straight out over the nearest edge.
    const alongX = Math.abs(a.x) > village.half - CELL * 0.6 && (Math.abs(a.x - b.x) > 0.1 || Math.abs(a.z) < village.half - CELL * 0.6);
    return alongX ? { x: Math.sign(a.x) * (village.half + 0.6), z: a.z } : { x: a.x, z: Math.sign(a.z) * (village.half + 0.6) };
  };
  const line = [reach(s[0], s[1]), ...s, reach(s[s.length - 1], s[s.length - 2])];
  const out: { x: number; z: number }[] = [];
  for (let i = 0; i < line.length - 1; i++) {
    const p = [line[Math.max(0, i - 1)], line[i], line[i + 1], line[Math.min(line.length - 1, i + 2)]];
    for (let k = 0; k < 10; k++) {
      const t = k / 10;
      const f = (a: number, b: number, c: number, d: number): number =>
        0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3);
      out.push({ x: f(p[0].x, p[1].x, p[2].x, p[3].x), z: f(p[0].z, p[1].z, p[2].z, p[3].z) });
    }
  }
  out.push(line[line.length - 1]);
  return out;
}
