import { dateOf, NIGHT_FROM_LEVEL } from './game/tonight.ts';
import type { Tonight } from './game/tonight.ts';
import { BOX_PRICE } from './game/wardrobe.ts';
import type { Paws, Settings } from './settings.ts';

const HINT: Record<Exclude<Paws, 0>, string> = {
  1: "Want another paw? Keep Marley's tail free.",
  2: 'Want another paw? Never fill all three branches.',
  3: 'Perfect! Every paw earned.',
};

const find = <T extends HTMLElement>(id: string): T => {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing #${id} in index.html`);
  return element as T;
};

function pawRow(earned: number): string {
  return [1, 2, 3].map((n) => `<img src="art/paw.webp" alt="" class="${n > earned ? 'lost' : ''}">`).join('');
}

/** Runs the action only once a screen has been up for a moment, so leftover taps do nothing. */
export function afterPause(ms: number, action: () => void, now: () => number = () => performance.now()): () => void {
  const from = now() + ms;
  return () => {
    if (now() >= from) action();
  };
}

/** The levels offered in the menu: the newest first, with a way back to every one that was finished. */
export function menuLevels(open: number): number[] {
  return Array.from({ length: Math.min(open, 200) }, (_, i) => open - i);
}

interface Actions {
  /** The player's own backup code. */
  code(): string;
  /** Looks at a backup code. Returns what is in it, or null when it is not right. */
  checkCode(code: string): string | null;
  useCode(code: string): void;
  /** What would be lost, in words. */
  belongings(): string;
  eraseAll(): void;
  /** Opens the wardrobe, or a gift box right away. */
  wardrobe(openBox: boolean): void;
  home(): void;
  newGame(): void;
  play(level: number): void;
  /** Plays the same village once more. */
  replay(): void;
  playTonight(): void;
  /** Shares tonight's result. Returns a word to show on the button. */
  shareTonight(): Promise<string>;
  change(settings: Partial<Settings>): void;
}

/** Everything drawn with page elements: the level bar, tips, banners, and panels. */
export class Ui {
  private actions: Actions;
  private chainTimer = 0;
  private tipTimer = 0;

  constructor(actions: Actions) {
    this.actions = actions;
    find('gear').onclick = find('settings').onclick = () => this.openMenu(true);
    find('close').onclick = () => this.openMenu(false);
    find('to-wardrobe').onclick = () => {
      this.openMenu(false);
      actions.wardrobe(false);
    };
    find('to-home').onclick = () => {
      this.openMenu(false);
      actions.home();
    };
    find('to-backup').onclick = () => {
      this.openMenu(false);
      this.openBackup(true);
    };
    find('to-wipe').onclick = () => {
      this.openMenu(false);
      this.openWipe(1);
    };
    find('wipe-no').onclick = find('wipe-stop').onclick = () => this.openWipe(0);
    find('have-code').onclick = () => this.openBackup(true);
    find('backup-close').onclick = () => this.openBackup(false);
    find('copy').onclick = () => void this.copyCode();
    const paste = find<HTMLTextAreaElement>('paste');
    paste.oninput = () => {
      const inside = actions.checkCode(paste.value);
      find<HTMLButtonElement>('use-code').disabled = inside === null;
      find('code-says').textContent = !paste.value.trim() ? '' : inside === null ? 'This code is not complete.' : `${inside}. This replaces the game on this phone.`;
    };
    find('use-code').onclick = () => {
      const code = paste.value;
      this.openBackup(false);
      actions.useCode(code);
    };
    find('wardrobe-open').onclick = () => actions.wardrobe(false);
    find('new-game').onclick = () => this.askNewGame(true);
    find('sure-no').onclick = () => this.askNewGame(false);
    find('sure-yes').onclick = () => {
      this.askNewGame(false);
      actions.newGame();
    };
    find('tonight').onclick = () => actions.playTonight();
    find('win-share').onclick = () => void this.shareResult();
    find('win-box').onclick = () => actions.wardrobe(find('win-box').dataset.buy === 'true');
    find<HTMLInputElement>('sound').onchange = (e) => actions.change({ muted: !(e.target as HTMLInputElement).checked });
    find<HTMLInputElement>('music').oninput = (e) => actions.change({ music: Number((e.target as HTMLInputElement).value) / 100 });
    find<HTMLInputElement>('calm').onchange = (e) => actions.change({ reducedMotion: (e.target as HTMLInputElement).checked });
    find<HTMLInputElement>('symbols').onchange = (e) => actions.change({ strongSymbols: (e.target as HTMLInputElement).checked });
  }

  get wipeOpen(): boolean {
    return !find('wipe').hidden || !find('wipe-sure').hidden;
  }

  /** Asks twice before everything is deleted. Step 0 closes the question. */
  openWipe(step: 0 | 1 | 2): void {
    find('wipe').hidden = step !== 1;
    if (!find('splash').hidden) find('home').hidden = step > 0;
    find('wipe-sure').hidden = step !== 2;
    find('shade').classList.toggle('deep', step > 0);
    find('shade').hidden = step === 0;
    // A quick double tap must never get through both questions.
    find('wipe-yes').onclick = afterPause(500, () => this.openWipe(2));
    if (step !== 2) {
      find('wipe-really').onclick = null;
      return;
    }
    find('wipe-list').textContent = `You would lose ${this.actions.belongings()}.`;
    find('wipe-really').onclick = afterPause(1000, () => {
      this.openWipe(0);
      this.actions.eraseAll();
    });
  }

  get backupOpen(): boolean {
    return !find('backup').hidden;
  }

  openBackup(open: boolean): void {
    find('backup').hidden = !open;
    const atHome = !find('splash').hidden;
    if (atHome) find('home').hidden = open;
    find('shade').classList.toggle('deep', open);
    find('shade').hidden = !open;
    if (!open) return;
    // Someone who just installed the game has nothing to save yet.
    find('my-code').hidden = atHome && find('new-game').hidden;
    find<HTMLTextAreaElement>('code').value = this.actions.code();
    find<HTMLTextAreaElement>('paste').value = '';
    find('code-says').textContent = '';
    find('copy').textContent = 'Copy my code';
    find<HTMLButtonElement>('use-code').disabled = true;
  }

  private async shareResult(): Promise<void> {
    try {
      const says = await this.actions.shareTonight();
      if (says) find('win-share').textContent = says;
    } catch (error) {
      // Closing the share sheet is not a mistake.
      if (!(error instanceof DOMException && error.name === 'AbortError')) find('win-share').textContent = 'That did not work';
    }
  }

  /** Shows on the main menu how tonight's village is going. */
  tonight(level: number, night: number, t: Tonight): void {
    const button = find('tonight');
    button.hidden = level < NIGHT_FROM_LEVEL;
    const won = t.night === night && t.paws > 0;
    button.innerHTML = `Tonight's Village<small>${won ? pawRow(t.paws) : t.night === night && t.tries > 0 ? 'Still dark. Try again!' : `New for ${dateOf(night)}`}</small>`;
  }

  private async copyCode(): Promise<void> {
    const box = find<HTMLTextAreaElement>('code');
    try {
      await navigator.clipboard.writeText(box.value);
      find('copy').textContent = 'Copied!';
    } catch {
      // Not allowed here: mark the text, so it can be copied by hand.
      box.select();
      find('copy').textContent = 'Hold the code to copy it';
    }
  }

  /** Shows the present instead of the main menu. */
  present(open: boolean): void {
    find('load').hidden = true;
    find('loading').hidden = true;
    this.leaveHome();
    find('present').hidden = !open;
    find('unwrap').hidden = false;
    find('note').hidden = true;
  }

  onUnwrap(action: () => void): void {
    find('unwrap').onclick = () => {
      find('unwrap').hidden = true;
      action();
    };
  }

  /** The note from the present. */
  note(done: () => void): void {
    find('note').hidden = false;
    find('thanks').onclick = done;
  }

  get menuOpen(): boolean {
    return !find('menu').hidden;
  }

  loading(share: number): void {
    find('load').firstElementChild!.setAttribute('style', `width:${Math.round(share * 100)}%`);
  }

  /** Shows the title over the village until the player starts. */
  welcome(level: number, start: () => void): void {
    find('load').hidden = true;
    find('loading').hidden = true;
    find('splash').classList.add('ready');
    find('splash').hidden = false;
    find('top').hidden = true;
    find('home').hidden = false;
    // A brand-new player has nothing to continue or to start over.
    find('new-game').hidden = level === 1;
    find('have-code').hidden = level !== 1;
    const play = find('play');
    play.innerHTML = level === 1 ? 'Play' : `Continue<small>Level ${level}</small>`;
    play.onclick = () => {
      this.leaveHome();
      start();
    };
  }

  /** The title goes away and the game's own bar comes back. */
  leaveHome(): void {
    find('splash').hidden = true;
    find('top').hidden = false;
  }

  /** Keeps the win screen's gift button right after a visit to the wardrobe. */
  boxes(coins: number): void {
    const button = find('win-box');
    const enough = coins >= BOX_PRICE;
    button.textContent = enough ? 'Open a gift box!' : `Next gift box: ${coins} / ${BOX_PRICE} coins`;
    button.dataset.buy = String(enough);
    button.classList.toggle('ready', enough);
  }

  get asking(): boolean {
    return !find('sure').hidden;
  }

  askNewGame(open: boolean): void {
    find('sure').hidden = !open;
    find('home').hidden = open;
  }

  /** Hides the game's own screens while the wardrobe is open. */
  stepAside(away: boolean): void {
    document.body.classList.toggle('dressing', away);
  }

  /** `level` is null in tonight's village, which is not a level of the journey. */
  settings(settings: Settings, level: number | null, season: string): void {
    document.body.classList.toggle('calm', settings.reducedMotion);
    find<HTMLInputElement>('sound').checked = !settings.muted;
    const slider = find<HTMLInputElement>('music');
    slider.value = String(Math.round(settings.music * 100));
    slider.style.setProperty('--filled', `${slider.value}%`);
    find<HTMLInputElement>('calm').checked = settings.reducedMotion;
    find<HTMLInputElement>('symbols').checked = settings.strongSymbols;
    for (const purse of document.querySelectorAll('[data-coins]')) purse.textContent = String(settings.closet.coins);
    find('level-name').textContent = level === null ? "Tonight's Village" : `Level ${level}`;
    find('top').classList.toggle('tonight', level === null);
    find('season').textContent = season;
    find('levels').replaceChildren(
      ...menuLevels(settings.level).map((n) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.setAttribute('aria-current', String(n === level));
        button.setAttribute('aria-label', `Level ${n}, ${settings.paws[n] ?? 0} of 3 paws`);
        button.innerHTML = `${n}<small>${settings.paws[n] ? pawRow(settings.paws[n]) : ''}</small>`;
        button.onclick = () => {
          this.openMenu(false);
          this.actions.play(n);
        };
        return button;
      }),
    );
  }

  /** The menu. On the main menu it only holds the settings: levels and ways out belong to a game. */
  openMenu(open: boolean): void {
    find('menu').hidden = !open;
    const atHome = !find('splash').hidden;
    if (atHome) find('home').hidden = open;
    find('levels').hidden = find('menu-ways').hidden = atHome;
    find('menu-title').textContent = atHome ? 'Settings' : "Marley's Lantern Night";
    find('close').textContent = atHome ? 'Done' : 'Back to the game';
    const shade = find('shade');
    shade.classList.toggle('deep', open);
    shade.hidden = !open && find('win').hidden && find('lose').hidden;
  }

  progress(lit: number, total: number, paws: number): void {
    find('count').textContent = `${lit} / ${total} lanterns`;
    find('bar').firstElementChild!.setAttribute('style', `width:${(100 * lit) / total}%`);
    const row = find('paws');
    if (row.dataset.paws === String(paws)) return;
    row.dataset.paws = String(paws);
    row.setAttribute('aria-label', `${paws} of 3 paws still possible`);
    row.innerHTML = pawRow(paws);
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

  /** Shows a short message. It stays until replaced when `ms` is 0. */
  tip(text: string, ms = 0, alarm = false): void {
    const box = find('tip');
    // A hidden tip keeps its words while it fades.
    if (text) box.textContent = text;
    box.classList.toggle('alarm', alarm);
    box.classList.toggle('show', text !== '');
    window.clearTimeout(this.tipTimer);
    if (ms > 0) this.tipTimer = window.setTimeout(() => box.classList.remove('show'), ms);
  }

  /** Offers a way back once the player has zoomed in or turned the village. */
  moved(zoomed: boolean, turned: boolean, back: () => void): void {
    const button = find('whole');
    button.hidden = !zoomed && !turned;
    button.textContent = zoomed ? 'Whole map' : 'Turn back';
    button.onclick = back;
  }

  /** Points a hand at a place on the screen, or hides it. */
  hand(at: { x: number; y: number } | null): void {
    const hand = find('hand');
    hand.hidden = at === null;
    if (at) hand.style.transform = `translate(${at.x}px, ${at.y}px)`;
  }

  /** `next` is the level the big button leads to. `tonight` is set after a win in tonight's village. */
  win(paws: Exclude<Paws, 0>, next: number, earned: number, coins: number, tonight: Tonight | null): void {
    this.boxes(coins);
    find('win-coins').textContent = earned > 0 ? `+${earned}` : '';
    find('win-coins').hidden = earned === 0;
    this.tip('');
    find('win-paws').innerHTML = pawRow(paws);
    find('win-paws').setAttribute('aria-label', `${paws} of 3 paws`);
    find('win-hint').textContent = tonight ? `Lit on ${tonight.wonOn === 1 ? 'the first try' : `try ${tonight.wonOn}`}! A new village comes tomorrow.` : HINT[paws];
    find('next').textContent = tonight ? `Back to Level ${next}` : 'Next Level';
    find('next').onclick = () => this.actions.play(next);
    find('replay').onclick = () => this.actions.replay();
    find('win-share').hidden = tonight === null;
    find('win-share').textContent = 'Share my result';
    find('top').hidden = true;
    find('win').hidden = false;
    find('shade').hidden = false;
  }

  lose(left: number): void {
    this.tip('');
    const again = (): void => this.actions.replay();
    find('lose-hint').textContent = left <= 6 ? `So close! Only ${left} ${left === 1 ? 'lantern' : 'lanterns'} to go.` : 'Look for jars that glow. They have somewhere to go.';
    find('retry').onclick = again;
    find('shade').onclick = afterPause(700, again);
    find('top').hidden = true;
    find('lose').hidden = false;
    find('shade').hidden = false;
  }

  clear(): void {
    this.tip('');
    this.hand(null);
    find('chain').classList.remove('show');
    for (const id of ['win', 'lose', 'shade', 'menu', 'backup', 'wipe', 'wipe-sure']) find(id).hidden = true;
    find('shade').onclick = null;
    if (find('splash').hidden) find('top').hidden = false;
  }
}
