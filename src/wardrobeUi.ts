import { BY_ID, ITEMS } from './game/catalog.ts';
import type { Item, Rarity, Slot } from './game/catalog.ts';
import { BOX_PRICE, DOUBLE_PRICE, SLOTS } from './game/wardrobe.ts';
import type { Closet } from './game/wardrobe.ts';

const TAB: Record<Slot, string> = { hat: 'Hats', collar: 'Collars', outfit: 'Outfits', shoes: 'Shoes' };
const KIND: Record<Rarity, string> = { common: 'New!', rare: 'Rare find!', golden: 'Golden treasure!' };
const picture = (item: Item): string => `art/wear/${item.id}.webp`;

const find = <T extends HTMLElement>(id: string): T => {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing #${id} in index.html`);
  return element as T;
};

interface Actions {
  close(): void;
  look(slot: Slot): void;
  wear(id: string): void;
  takeOff(slot: Slot): void;
  buy(): void;
}

/** What to show in a tab: things Marley owns first, newest first, then everything still to find. */
export function shelf(closet: Closet, slot: Slot): { item: Item; owned: boolean }[] {
  const mine = [...closet.owned].reverse().map((id) => BY_ID.get(id)).filter((i): i is Item => i?.slot === slot);
  const owned = new Set(closet.owned);
  return [...mine.map((item) => ({ item, owned: true })), ...ITEMS.filter((i) => i.slot === slot && !owned.has(i.id)).map((item) => ({ item, owned: false }))];
}

/** The wardrobe: one tab for each kind of clothing, a shelf to pick from, and the gift boxes. */
export class WardrobeUi {
  slot: Slot = 'hat';
  private actions: Actions;
  private shown = '';

  constructor(actions: Actions) {
    this.actions = actions;
    find('wardrobe-close').onclick = () => actions.close();
    find('box').onclick = () => actions.buy();
    find('tabs').replaceChildren(
      ...SLOTS.map((slot) => {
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
    if (!open) this.shown = '';
  }

  update(closet: Closet, slot = this.slot): void {
    this.slot = slot;
    const owned = new Set(closet.owned);
    for (const tab of find('tabs').children as HTMLCollectionOf<HTMLElement>) {
      const kind = tab.dataset.slot as Slot;
      const all = ITEMS.filter((i) => i.slot === kind);
      tab.setAttribute('aria-selected', String(kind === slot));
      tab.innerHTML = `${TAB[kind]}<small>${all.filter((i) => owned.has(i.id)).length}/${all.length}</small>`;
    }
    const box = find<HTMLButtonElement>('box');
    const all = closet.owned.length === ITEMS.length;
    box.disabled = all || closet.coins < BOX_PRICE;
    box.innerHTML = all ? 'You found everything!' : `Open a gift box <span class="coins">${BOX_PRICE}</span>`;

    const things = find('things');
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
