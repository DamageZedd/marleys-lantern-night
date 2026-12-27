import { BOXED, BY_ID, ITEMS } from './game/catalog.ts';
import type { Item, Rarity, Slot } from './game/catalog.ts';
import { foundSlots, LOOK_REWARD, lookOf, LOOKS } from './game/looks.ts';
import type { Look } from './game/looks.ts';
import { BOX_PRICE, DOUBLE_PRICE, foundAll, SLOTS } from './game/wardrobe.ts';
import type { Closet } from './game/wardrobe.ts';

/** The tabs of the wardrobe: one for each slot, and one for whole looks. */
export type Tab = Slot | 'looks';

const TAB: Record<Slot, string> = { hat: 'Hats', collar: 'Collars', outfit: 'Outfits', shoes: 'Shoes' };
const PART: Record<Slot, string> = { hat: 'Hat', collar: 'Collar', outfit: 'Outfit', shoes: 'Shoes' };
const KIND: Record<Rarity, string> = { common: 'New!', rare: 'Rare find!', golden: 'Golden treasure!' };
const picture = (item: Item): string => `art/wear/${item.id}.webp`;

const find = <T extends HTMLElement>(id: string): T => {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing #${id} in index.html`);
  return element as T;
};

interface Actions {
  close(): void;
  look(tab: Tab): void;
  /** Puts on a whole look. */
  dress(look: Look): void;
  photo(): void;
  wear(id: string): void;
  takeOff(slot: Slot): void;
  buy(): void;
}

/** What to show in a tab: things Marley owns first, newest first, then everything still to find. */
export function shelf(closet: Closet, slot: Slot): { item: Item; owned: boolean }[] {
  const mine = [...closet.owned].reverse().map((id) => BY_ID.get(id)).filter((i): i is Item => i?.slot === slot);
  const owned = new Set(closet.owned);
  return [...mine.map((item) => ({ item, owned: true })), ...ITEMS.filter((i) => i.slot === slot && !i.gift && !owned.has(i.id)).map((item) => ({ item, owned: false }))];
}

/** The wardrobe: one tab for each kind of clothing, a shelf to pick from, and the gift boxes. */
export class WardrobeUi {
  tab: Tab = 'hat';
  private talkTimer = 0;
  private actions: Actions;
  private shown = '';

  constructor(actions: Actions) {
    this.actions = actions;
    find('wardrobe-close').onclick = () => actions.close();
    find('box').onclick = () => actions.buy();
    find('to-photo').onclick = () => actions.photo();
    find('tabs').replaceChildren(
      ...([...SLOTS, 'looks'] as Tab[]).map((slot) => {
        const tab = document.createElement('button');
        tab.type = 'button';
        tab.role = 'tab';
        tab.dataset.slot = slot;
        tab.onclick = () => actions.look(slot);
        return tab;
      }),
    );
  }

  get open(): boolean {
    return !find('wardrobe').hidden;
  }

  show(open: boolean): void {
    find('wardrobe').hidden = !open;
    if (!open) {
      this.shown = '';
      this.say('');
    }
  }

  /** What Marley thinks of it. `done` is for a finished look. */
  say(text: string, done = false): void {
    const box = find('says');
    if (text) box.textContent = text;
    box.classList.toggle('done', done);
    box.classList.toggle('show', text !== '');
    window.clearTimeout(this.talkTimer);
    if (text) this.talkTimer = window.setTimeout(() => box.classList.remove('show'), done ? 4200 : 2600);
  }

  update(closet: Closet, slot = this.tab): void {
    this.tab = slot;
    const owned = new Set(closet.owned);
    for (const tab of find('tabs').children as HTMLCollectionOf<HTMLElement>) {
      const kind = tab.dataset.slot as Tab;
      tab.setAttribute('aria-selected', String(kind === slot));
      if (kind === 'looks') {
        tab.innerHTML = `Looks<small>${LOOKS.filter((l) => closet.looks.includes(l.id)).length}/${LOOKS.length}</small>`;
        continue;
      }
      const all = BOXED.filter((i) => i.slot === kind);
      tab.innerHTML = `${TAB[kind]}<small>${all.filter((i) => owned.has(i.id)).length}/${all.length}</small>`;
    }
    const box = find<HTMLButtonElement>('box');
    const all = foundAll(closet);
    box.disabled = all || closet.coins < BOX_PRICE;
    box.innerHTML = all ? 'You found everything!' : `Open a gift box <span class="coins">${BOX_PRICE}</span>`;

    const things = find('things');
    things.classList.toggle('looks', slot === 'looks');
    if (slot === 'looks') {
      this.showLooks(things, closet);
      return;
    }
    const list = shelf(closet, slot);
    const key = `${slot}${closet.owned.length}`;
    if (key !== this.shown) {
      this.shown = key;
      const none = document.createElement('button');
      none.type = 'button';
      none.className = 'none';
      none.textContent = 'None';
      none.onclick = () => this.actions.takeOff(slot);
      things.replaceChildren(
        none,
        ...list.map(({ item, owned: mine }) => {
          const button = document.createElement('button');
          button.type = 'button';
          button.className = `${item.rarity}${mine ? '' : ' locked'}`;
          button.dataset.id = item.id;
          button.disabled = !mine;
          button.setAttribute('aria-label', mine ? item.name : 'Not found yet');
          if (mine) {
            const image = document.createElement('img');
            image.loading = 'lazy';
            image.src = picture(item);
            image.alt = '';
            const name = document.createElement('span');
            name.textContent = item.name;
            button.append(image, name);
            button.onclick = () => this.actions.wear(item.id);
          } else button.textContent = '?';
          return button;
        }),
      );
      things.scrollTop = 0;
    }
    for (const button of things.children as HTMLCollectionOf<HTMLElement>) button.setAttribute('aria-pressed', String((button.dataset.id ?? null) === closet.worn[slot]));
  }

  /** Every look, with the slots Marley can already fill. */
  private showLooks(things: HTMLElement, closet: Closet): void {
    const wearing = lookOf(closet.worn)?.id;
    const key = `looks${closet.owned.length}/${closet.looks.length}`;
    if (key !== this.shown) {
      this.shown = key;
      const rows = LOOKS.map((l) => ({ l, found: foundSlots(closet, l), paid: closet.looks.includes(l.id) }));
      // The ones closest to done come first.
      rows.sort((a, b) => Number(a.paid) - Number(b.paid) || b.found.length - a.found.length);
      things.replaceChildren(
        ...rows.map(({ l, found, paid }) => {
          const ready = found.length === SLOTS.length;
          const row = document.createElement('button');
          row.type = 'button';
          row.className = `look${paid ? ' paid' : ''}`;
          row.dataset.id = l.id;
          row.disabled = !ready;
          const words = document.createElement('span');
          const note = document.createElement('small');
          note.innerHTML = paid ? 'Done! Tap to wear it.' : ready ? `Tap to wear it: <span class="coins">${LOOK_REWARD}</span>` : `${found.length} of ${SLOTS.length} found`;
          words.append(l.name, note);
          row.append(
            words,
            ...SLOTS.map((slot) => {
              const part = document.createElement('i');
              const mine = l.parts[slot].find((id) => closet.worn[slot] === id && closet.owned.includes(id)) ?? l.parts[slot].find((id) => closet.owned.includes(id));
              part.className = mine ? 'found' : '';
              if (mine) {
                const image = document.createElement('img');
                image.loading = 'lazy';
                image.src = picture(BY_ID.get(mine)!);
                image.alt = PART[slot];
                part.append(image);
              } else part.textContent = PART[slot];
              return part;
            }),
          );
          row.onclick = () => this.actions.dress(l);
          return row;
        }),
      );
      things.scrollTop = 0;
    }
    for (const row of things.children as HTMLCollectionOf<HTMLElement>) row.setAttribute('aria-pressed', String(row.dataset.id === wearing));
  }

  /** Clears the screen while a box is opening. */
  opening(on: boolean): void {
    find('closet').hidden = on;
    find('wardrobe').classList.toggle('opening', on);
  }

  prize(item: Item, double: boolean, coins: number, more: boolean, wear: () => void, again: () => void, done: () => void): void {
    find('prize').hidden = false;
    find('prize').className = item.rarity;
    find('prize-title').textContent = double ? 'A double!' : KIND[item.rarity];
    find<HTMLImageElement>('prize-picture').src = picture(item);
    find('prize-name').textContent = item.name;
    find('prize-kind').innerHTML = double ? `Sold for <span class="coins">${DOUBLE_PRICE}</span>` : `${TAB[item.slot]} · ${item.rarity}`;
    find('prize-wear').hidden = double;
    find('prize-wear').onclick = wear;
    const next = find<HTMLButtonElement>('prize-again');
    next.disabled = !more || coins < BOX_PRICE;
    next.innerHTML = `Open another <span class="coins">${BOX_PRICE}</span>`;
    next.onclick = again;
    find('prize-done').onclick = done;
  }

  hidePrize(): void {
    find('prize').hidden = true;
  }

  get prizeOpen(): boolean {
    return !find('prize').hidden;
  }
}
