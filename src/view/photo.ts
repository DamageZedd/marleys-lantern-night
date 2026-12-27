import { Capacitor, registerPlugin } from '@capacitor/core';

export interface Backdrop {
  id: string;
  name: string;
  /** The color behind Marley, or null for the apartment. */
  sky: string | null;
  paper: string;
  ink: string;
  /** What is scattered along the edge of the paper. */
  mark: 'none' | 'heart' | 'star' | 'paw' | 'snow';
  markColor: string;
}

export const BACKDROPS: Backdrop[] = [
  { id: 'home', name: 'Apartment', sky: null, paper: '#fffdf6', ink: '#6b3414', mark: 'none', markColor: '' },
  { id: 'love', name: 'Hearts', sky: '#ff9dbb', paper: '#ffe3ec', ink: '#b8325e', mark: 'heart', markColor: '#ff6f97' },
  { id: 'night', name: 'Starry night', sky: '#4a4391', paper: '#2a2558', ink: '#ffe9a6', mark: 'star', markColor: '#ffd45e' },
  { id: 'mint', name: 'Paw prints', sky: '#8fd9c0', paper: '#e4f8ee', ink: '#1f6a56', mark: 'paw', markColor: '#54b897' },
  { id: 'snow', name: 'Snow', sky: '#a9cdf2', paper: '#f4faff', ink: '#2f5c91', mark: 'snow', markColor: '#8db9e8' },
];

export const SIZE = { width: 1080, height: 1350, side: 40, photo: 1000, tall: 1060 };

function drawMark(g: CanvasRenderingContext2D, mark: Backdrop['mark'], x: number, y: number, r: number, turn: number): void {
  g.save();
  g.translate(x, y);
  g.rotate(turn);
  g.beginPath();
  if (mark === 'heart') {
    g.moveTo(0, r * 0.9);
    g.bezierCurveTo(-r * 1.5, -r * 0.1, -r * 0.8, -r * 1.2, 0, -r * 0.4);
    g.bezierCurveTo(r * 0.8, -r * 1.2, r * 1.5, -r * 0.1, 0, r * 0.9);
  } else if (mark === 'star') {
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5 - Math.PI / 2;
      const far = i % 2 ? r * 0.48 : r;
      g.lineTo(Math.cos(a) * far, Math.sin(a) * far);
    }
  } else if (mark === 'paw') {
    g.ellipse(0, r * 0.35, r * 0.58, r * 0.46, 0, 0, 7);
    for (const [px, py] of [[-0.72, -0.18], [-0.27, -0.62], [0.27, -0.62], [0.72, -0.18]]) {
      g.moveTo(px * r + r * 0.24, py * r);
      g.ellipse(px * r, py * r, r * 0.24, r * 0.3, 0, 0, 7);
    }
  } else if (mark === 'snow') {
    for (let i = 0; i < 3; i++) {
      const a = (i * Math.PI) / 3;
      g.moveTo(-Math.cos(a) * r, -Math.sin(a) * r);
      g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    g.lineWidth = r * 0.24;
    g.lineCap = 'round';
    g.stroke();
  }
  g.closePath();
  if (mark !== 'snow') g.fill();
  g.restore();
}

/** Puts a picture on a card, with a caption under it. `from` is the part of the source to use, in its own pixels. */
export function makeCard(source: CanvasImageSource, from: { x: number; y: number; width: number; height: number }, backdrop: Backdrop, caption: string): HTMLCanvasElement {
  const { width, height, side, photo, tall } = SIZE;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const g = canvas.getContext('2d')!;
  g.fillStyle = backdrop.paper;
  g.fillRect(0, 0, width, height);
  g.imageSmoothingQuality = 'high';
  g.drawImage(source, from.x, from.y, from.width, from.height, side, side, photo, tall);
  g.fillStyle = g.strokeStyle = backdrop.markColor;
  if (backdrop.mark !== 'none') {
    // Along the bottom, and over the corners of the photo.
    const spots = [[72, 1160, 34], [150, 1270, 24], [1008, 1160, 34], [930, 1270, 24], [48, 1310, 18], [1032, 1310, 18], [70, 78, 40], [150, 52, 22], [52, 160, 22], [1010, 78, 40], [930, 52, 22], [1028, 160, 22]];
    spots.forEach(([x, y, r], i) => drawMark(g, backdrop.mark, x, y, r, ((i * 37) % 11) / 11 - 0.5));
  }
  g.fillStyle = backdrop.ink;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  let size = 92;
  do g.font = `700 ${size}px Fredoka, sans-serif`;
  while (g.measureText(caption).width > 700 && (size -= 4) > 40);
  g.fillText(caption, width / 2, 1192);
  g.font = '500 36px Fredoka, sans-serif';
  g.globalAlpha = 0.8;
  g.fillText("Marley's Lantern Night", width / 2, 1278);
  return canvas;
}

interface PhotosPlugin {
  save(options: { data: string; name: string }): Promise<void>;
  share(options: { data: string; name: string }): Promise<void>;
  shareText(options: { text: string }): Promise<void>;
}
const Photos = registerPlugin<PhotosPlugin>('Photos');
const fileName = (): string => `Marley-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.jpg`;
const native = Capacitor.isNativePlatform();

/** Puts the photo in the phone's gallery, or in the downloads of a browser. */
export async function savePhoto(card: HTMLCanvasElement): Promise<void> {
  const url = card.toDataURL('image/jpeg', 0.93);
  if (native) return Photos.save({ data: url.split(',')[1], name: fileName() });
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName();
  link.click();
}

export const canShare = (): boolean => native || typeof navigator.share === 'function';

export async function sharePhoto(card: HTMLCanvasElement): Promise<void> {
  if (native) return Photos.share({ data: card.toDataURL('image/jpeg', 0.93).split(',')[1], name: fileName() });
  const blob = await new Promise<Blob | null>((done) => card.toBlob(done, 'image/jpeg', 0.93));
  if (blob) await navigator.share({ files: [new File([blob], fileName(), { type: 'image/jpeg' })] });
}

/** Hands a message to another app, or copies it where that is not possible. Returns what happened, in a word to show. */
export async function shareText(text: string): Promise<string> {
  if (native) await Photos.shareText({ text });
  else if (typeof navigator.share === 'function') await navigator.share({ text });
  else {
    await navigator.clipboard.writeText(text);
    return 'Copied!';
  }
  return '';
}
