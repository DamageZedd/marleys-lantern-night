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
  (g) => g.arc(0, 0, 0.7, 0, Math.PI * 2),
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
  g.font = '700 58px system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#ffffff';
  g.fillText(String(count), 126, 51);
  return texture(g);
}

/** Night sky, dark at the top and violet near the horizon. */
export function skyTexture(): CanvasTexture {
  const g = canvas(4, 512);
  const fade = g.createLinearGradient(0, 0, 0, 512);
  fade.addColorStop(0, '#070b26');
  fade.addColorStop(0.45, '#141a4a');
  fade.addColorStop(0.68, '#2c2a66');
  fade.addColorStop(0.8, '#1a1c46');
  fade.addColorStop(1, '#0a0d28');
  g.fillStyle = fade;
  g.fillRect(0, 0, 4, 512);
  return texture(g);
}
