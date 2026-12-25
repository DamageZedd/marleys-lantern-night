import type { Difficulty } from './game/jars.ts';
import type { Paws, Settings } from './settings.ts';

export const LEVELS: Difficulty[] = ['easy', 'medium', 'hard'];
export const LABEL: Record<Difficulty, string> = { easy: 'Easy', medium: 'Medium', hard: 'Hard' };

const HINT: Record<Exclude<Paws, 0>, string> = {
  1: "Next paw: keep Marley's tail free.",
  2: 'Next paw: never have more than three groups waiting.',
  3: 'Perfect glow!',
};

const find = <T extends HTMLElement>(id: string): T => {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing #${id} in index.html`);
  return element as T;
};

function pawRow(earned: number, label: string): string {
  return [1, 2, 3].map((n) => `<img src="art/paw.webp" alt="${n === 1 ? label : ''}" class="${n > earned ? 'lost' : ''}">`).join('');
}

/** A level opens once the one before it has been finished. */
export function isOpen(level: Difficulty, best: Settings['best']): boolean {
  const i = LEVELS.indexOf(level);
  return i === 0 || best[LEVELS[i - 1]] > 0;
}

/** Runs the action only once a screen has been up for a moment, so leftover taps do nothing. */
export function afterPause(ms: number, action: () => void, now: () => number = () => performance.now()): () => void {
  const from = now() + ms;
  return () => {
    if (now() >= from) action();
  };
}

interface Actions {
  play(level: Difficulty): void;
  change(settings: Partial<Settings>): void;
}

/** Everything drawn with regular page elements: title, counters, banners, and panels. */
export class Ui {
  private actions: Actions;
  private chainTimer = 0;

  constructor(actions: Actions) {
    this.actions = actions;
    find('town').onclick = () => this.openMenu(true);
    find('gear').onclick = () => this.openMenu(true);
    find('close').onclick = () => this.openMenu(false);
    find<HTMLInputElement>('sound').onchange = (e) => actions.change({ muted: !(e.target as HTMLInputElement).checked });
    find<HTMLInputElement>('calm').onchange = (e) => actions.change({ reducedMotion: (e.target as HTMLInputElement).checked });
    find<HTMLInputElement>('symbols').onchange = (e) => actions.change({ strongSymbols: (e.target as HTMLInputElement).checked });
  }

  get menuOpen(): boolean {
    return !find('menu').hidden;
  }

  ready(): void {
    find('loading').hidden = true;
  }

  settings(settings: Settings, level: Difficulty): void {
    find<HTMLInputElement>('sound').checked = !settings.muted;
    find<HTMLInputElement>('calm').checked = settings.reducedMotion;
    find<HTMLInputElement>('symbols').checked = settings.strongSymbols;
    find('town-name').textContent = `Firefly Hollow – ${LABEL[level]}`;
    find('levels').replaceChildren(
      ...LEVELS.map((name) => {
        const button = document.createElement('button');
        const open = isOpen(name, settings.best);
        button.type = 'button';
        button.disabled = !open;
        button.setAttribute('aria-current', String(name === level));
        button.innerHTML = `<span>${LABEL[name]}</span><span>${open ? pawRow(settings.best[name], `${settings.best[name]} of 3 paws`) : '🔒'}</span>`;
        button.onclick = () => {
          this.openMenu(false);
          this.actions.play(name);
        };
        return button;
      }),
    );
  }

  openMenu(open: boolean): void {
    find('menu').hidden = !open;
    find('shade').hidden = !open && find('win').hidden && find('lose').hidden;
  }

  progress(lit: number, total: number, paws: number): void {
    find('count').textContent = `Lights: ${lit} / ${total}`;
    const row = find('paws');
    if (row.dataset.paws === String(paws)) return;
    row.dataset.paws = String(paws);
    row.innerHTML = pawRow(paws, `${paws} of 3 paws still possible`);
  }

  chain(size: number): void {
    const banner = find('chain');
    banner.innerHTML = `CHAIN<br>x${size}!`;
    banner.classList.remove('show');
    void banner.offsetWidth; // restarts the animation
    banner.classList.add('show');
    window.clearTimeout(this.chainTimer);
    this.chainTimer = window.setTimeout(() => banner.classList.remove('show'), 1100);
  }

  warn(on: boolean): void {
    find('warning').classList.toggle('show', on);
  }

  win(paws: Exclude<Paws, 0>, level: Difficulty, opened: Difficulty | null): void {
    this.warn(false);
    find('win-paws').innerHTML = pawRow(paws, `${paws} of 3 paws`);
    find('win-title').textContent = `${paws} ${paws === 1 ? 'Paw' : 'Paws'} Earned!`;
    find('win-hint').textContent = opened ? `${LABEL[opened]} unlocked! ${paws === 3 ? HINT[3] : ''}` : HINT[paws];
    const following = LEVELS[LEVELS.indexOf(level) + 1];
    const next = find('next');
    next.hidden = !following;
    next.querySelector('span')!.textContent = 'Next Level';
    next.onclick = () => this.actions.play(following);
    find('replay').onclick = () => this.actions.play(level);
    find('top').hidden = true;
    find('win').hidden = false;
    find('shade').hidden = false;
  }

  lose(level: Difficulty): void {
    this.warn(false);
    const again = (): void => this.actions.play(level);
    find('top').hidden = true;
    find('retry').onclick = again;
    find('shade').onclick = afterPause(700, again);
    find('lose').hidden = false;
    find('shade').hidden = false;
  }

  clear(): void {
    this.warn(false);
    find('chain').classList.remove('show');
    for (const id of ['win', 'lose', 'shade', 'menu']) find(id).hidden = true;
    find('shade').onclick = null;
    find('top').hidden = false;
  }
}
