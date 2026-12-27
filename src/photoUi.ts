import { BACKDROPS, canShare, savePhoto, sharePhoto } from './view/photo.ts';
import type { Backdrop } from './view/photo.ts';

const find = <T extends HTMLElement>(id: string): T => {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing #${id} in index.html`);
  return element as T;
};

interface Actions {
  close(): void;
  backdrop(backdrop: Backdrop): void;
  pose(): void;
  /** Takes the photo inside this part of the screen. */
  shoot(view: DOMRect): HTMLCanvasElement;
}

/** The camera: backdrops, poses, the shutter, and the finished photo. */
export class PhotoUi {
  private card: HTMLCanvasElement | null = null;

  constructor(actions: Actions) {
    find('photo-close').onclick = () => actions.close();
    find('pose').onclick = () => actions.pose();
    find('styles').replaceChildren(
      ...BACKDROPS.map((backdrop) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.role = 'radio';
        button.dataset.id = backdrop.id;
        button.setAttribute('aria-label', backdrop.name);
        button.style.background = backdrop.sky ?? 'linear-gradient(#8fa08a 55%, #a8693a 55%)';
        button.onclick = () => {
          this.choose(backdrop);
          actions.backdrop(backdrop);
        };
        return button;
      }),
    );
    find('shutter').onclick = () => {
      this.card = actions.shoot(find('view').getBoundingClientRect());
      const flash = find('flash');
      flash.classList.remove('on');
      void flash.offsetWidth; // restarts the animation
      flash.classList.add('on');
      find<HTMLImageElement>('shot').src = this.card.toDataURL('image/jpeg', 0.85);
      find('picture-says').textContent = '';
      find('share').hidden = !canShare();
      find('picture').hidden = false;
    };
    find('again').onclick = () => this.hidePicture();
    find('keep').onclick = () => void this.tryTo(savePhoto, 'Saved!');
    find('share').onclick = () => void this.tryTo(sharePhoto, '');
  }

  private async tryTo(action: (card: HTMLCanvasElement) => Promise<void>, done: string): Promise<void> {
    if (!this.card) return;
    const says = find('picture-says');
    try {
      await action(this.card);
      says.textContent = done;
    } catch (error) {
      // Closing the share sheet is not a mistake.
      says.textContent = error instanceof DOMException && error.name === 'AbortError' ? '' : 'That did not work. Please try again.';
    }
  }

  private choose(backdrop: Backdrop): void {
    for (const button of find('styles').children as HTMLCollectionOf<HTMLElement>) button.setAttribute('aria-checked', String(button.dataset.id === backdrop.id));
  }

  get open(): boolean {
    return !find('photo').hidden;
  }

  get pictureOpen(): boolean {
    return !find('picture').hidden;
  }

  show(open: boolean): void {
    find('photo').hidden = !open;
    document.body.classList.toggle('posing', open);
    this.hidePicture();
    if (open) this.choose(BACKDROPS[0]);
  }

  hidePicture(): void {
    find('picture').hidden = true;
    this.card = null;
  }
}
