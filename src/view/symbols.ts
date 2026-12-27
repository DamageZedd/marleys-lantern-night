import { CanvasTexture, SRGBColorSpace } from 'three';

export const HEX = ['#ff6b6b', '#ffc857', '#7bd88f', '#5cc8ff', '#c792ff', '#ffffff'];

type Draw = (g: CanvasRenderingContext2D) => void;

/** Each shape fills a box from -1 to 1. */
const SHAPES: Draw[] = [
  // heart
  (g) => {
    g.moveTo(0, 0.85);
    g.bezierCurveTo(-1.5, -0.2, -0.75, -1.15, 0, -0.4);
    g.bezierCurveTo(0.75, -1.15, 1.5, -0.2, 0, 0.85);
  },
  // sun
  (g) => {
    for (let i = 0; i < 16; i++) {
      const r = i % 2 === 0 ? 0.95 : 0.55;
      const a = (i * Math.PI) / 8;
      g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
  },
  // leaf
  (g) => {
    g.moveTo(-0.7, 0.8);
    g.quadraticCurveTo(-0.95, -0.7, 0.8, -0.8);
    g.quadraticCurveTo(0.9, 0.8, -0.7, 0.8);
  },
  // drop
  (g) => {
    g.moveTo(0, -0.95);
    g.bezierCurveTo(0.3, -0.35, 0.7, 0, 0.7, 0.3);
    g.arc(0, 0.28, 0.68, 0, Math.PI);
    g.bezierCurveTo(-0.7, 0, -0.3, -0.35, 0, -0.95);
  },
  // moon
  (g) => {
    g.arc(0, 0, 0.88, 0.35, Math.PI * 2 - 0.35 - 0.6);
    g.quadraticCurveTo(-0.45, -0.1, 0.82, 0.3);
  },
  // diamond
  (g) => {
    g.moveTo(0, -0.95);
    g.lineTo(0.72, 0);
    g.lineTo(0, 0.95);
    g.lineTo(-0.72, 0);
    g.closePath();
  },
];

function canvas(size: number, height = size): CanvasRenderingContext2D {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = height;
  return c.getContext('2d')!;
}

function texture(g: CanvasRenderingContext2D): CanvasTexture {
  const t = new CanvasTexture(g.canvas);
  t.colorSpace = SRGBColorSpace;
  return t;
}

function drawSymbol(g: CanvasRenderingContext2D, color: number, x: number, y: number, r: number, fill: string): void {
  g.save();
  g.translate(x, y);
  g.scale(r, r);
  g.beginPath();
  SHAPES[color](g);
  g.closePath();
  g.fillStyle = fill;
  g.fill();
  g.restore();
}

/** A white symbol on a clear background. */
export function symbolTexture(color: number): CanvasTexture {
  const g = canvas(64);
  drawSymbol(g, color, 32, 32, 27, '#ffffff');
  return texture(g);
}

/** A soft round glow. */
/** A small golden flag that says where the light begins. */
export function startTexture(): CanvasTexture {
  const g = canvas(256, 128);
  g.font = '700 60px Fredoka, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.fillStyle = '#5a2d12';
  g.beginPath();
  g.roundRect(18, 8, 220, 84, 42);
  g.moveTo(104, 88);
  g.lineTo(128, 124);
  g.lineTo(152, 88);
  g.fill();
  g.fillStyle = '#ffd45e';
  g.beginPath();
  g.roundRect(25, 15, 206, 70, 35);
  g.moveTo(110, 82);
  g.lineTo(128, 112);
  g.lineTo(146, 82);
  g.fill();
  g.fillStyle = '#5a2d12';
  g.fillText('START', 128, 53);
  return texture(g);
}

/** A thin, soft ring that grows out of a lantern. */
export function ringTexture(): CanvasTexture {
  const g = canvas(128);
  g.strokeStyle = '#fff';
  for (const [width, alpha] of [[13, 0.18], [8, 0.45], [4, 1]]) {
    g.globalAlpha = alpha;
    g.lineWidth = width;
    g.beginPath();
    g.arc(64, 64, 54, 0, 7);
    g.stroke();
  }
  return texture(g);
}

export function glowTexture(): CanvasTexture {
  const g = canvas(128);
  const fade = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  fade.addColorStop(0, 'rgba(255,255,255,1)');
  fade.addColorStop(0.18, 'rgba(255,255,255,0.55)');
  fade.addColorStop(0.5, 'rgba(255,255,255,0.14)');
  fade.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = fade;
  g.fillRect(0, 0, 128, 128);
  return texture(g);
}

/** A rounded tag with a symbol and a firefly count. */
export function countTexture(color: number, count: number): CanvasTexture {
  const g = canvas(192, 96);
  g.beginPath();
  g.roundRect(4, 4, 184, 88, 44);
  g.fillStyle = 'rgba(10,14,40,0.88)';
  g.fill();
  g.lineWidth = 6;
  g.strokeStyle = HEX[color];
  g.stroke();
  drawSymbol(g, color, 54, 48, 27, HEX[color]);
  g.font = '700 58px Fredoka, system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#ffffff';
  g.fillText(String(count), 126, 51);
  return texture(g);
}

/** A small bead of colored glass with a bright spot. */
export function beadTexture(): CanvasTexture {
  const g = canvas(64);
  const body = g.createRadialGradient(26, 24, 2, 32, 32, 27);
  body.addColorStop(0, '#ffffff');
  body.addColorStop(0.45, '#e2e2e2');
  body.addColorStop(1, '#8f8f8f');
  g.fillStyle = body;
  g.beginPath();
  g.arc(32, 32, 27, 0, Math.PI * 2);
  g.fill();
  g.lineWidth = 3;
  g.strokeStyle = 'rgba(20,14,30,0.75)';
  g.stroke();
  return texture(g);
}

/** The soap bubble that shows the next jar. */
export function bubbleTexture(): CanvasTexture {
  const g = canvas(192);
  const fill = g.createRadialGradient(70, 60, 8, 96, 96, 90);
  fill.addColorStop(0, 'rgba(255,255,255,0.35)');
  fill.addColorStop(0.5, 'rgba(190,215,255,0.12)');
  fill.addColorStop(0.9, 'rgba(200,225,255,0.3)');
  fill.addColorStop(1, 'rgba(255,255,255,0.75)');
  g.fillStyle = fill;
  g.beginPath();
  g.arc(96, 96, 90, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = 'rgba(255,255,255,0.8)';
  g.beginPath();
  g.ellipse(62, 48, 22, 11, -0.6, 0, Math.PI * 2);
  g.fill();
  g.font = '700 34px Fredoka, system-ui, sans-serif';
  g.textAlign = 'center';
  g.lineWidth = 6;
  g.strokeStyle = 'rgba(60,35,20,0.85)';
  g.fillStyle = '#ffeec4';
  g.strokeText('NEXT', 96, 172);
  g.fillText('NEXT', 96, 172);
  return texture(g);
}

/** The painted firefly, with its glow changed to one color. */
export function bugTexture(source: CanvasImageSource, width: number, height: number, color: number): CanvasTexture {
  const g = canvas(width, height);
  g.drawImage(source, 0, 0, width, height);
  const pixels = g.getImageData(0, 0, width, height);
  const { data } = pixels;
  const hex = HEX[color];
  const tint = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  for (let i = 0; i < data.length; i += 4) {
    const light = Math.max(data[i], data[i + 1], data[i + 2]);
    const warm = Math.min(1, Math.max(0, (data[i] - data[i + 2] - 30) / 60)) * Math.min(1, Math.max(0, (light - 110) / 60));
    const wing = data[i + 3] < 235 && light > 120 ? 0.6 : 0;
    const k = Math.max(warm, wing, 0.1);
    for (let c = 0; c < 3; c++) {
      const glow = Math.min(255, tint[c] * (0.35 + 0.65 * (light / 255)) + (light / 255) ** 3 * 90);
      data[i + c] = data[i + c] * (1 - k) + glow * k;
    }
    if (k > 0.4) data[i + 3] = Math.min(255, data[i + 3] * 1.5);
  }
  g.putImageData(pixels, 0, 0);
  return texture(g);
}
