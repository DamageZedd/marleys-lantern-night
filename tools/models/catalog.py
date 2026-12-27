"""Turns the lists written by pack.py into src/game/catalog.ts. Run after packing every group."""
import glob, json
SLOT = {'hat': 'hat', 'col': 'collar', 'out': 'outfit', 'shoe': 'shoes'}
items = {}
for f in glob.glob('C:/ModelLab/out/bin/_*.json'): items.update(json.load(open(f)))
order = {k: i for i, k in enumerate(SLOT)}
rows = [f"  ['{k}', {json.dumps(v['name'])}, '{v['rarity']}', '{v['pattern']}', '{v['b']}', '{v['c']}']," for k, v in sorted(items.items(), key=lambda q: (order[q[0].split('_')[0]], q[0]))]
full = lambda h: h if len(h) == 7 else '#' + ''.join(x * 2 for x in h[1:])
open('C:/Marley/src/game/catalog.ts', 'w', encoding='utf-8', newline='\n').write("""/** Everything Marley can wear: 400 models from the gift boxes and a present, each sculpted on its own. Written by tools/models/catalog.py. */
export type Slot = 'hat' | 'collar' | 'outfit' | 'shoes';
export type Rarity = 'common' | 'rare' | 'golden';
export type Pattern = 'plain' | 'stripes' | 'dots' | 'plaid' | 'hearts' | 'stars' | 'zigzag' | 'leopard' | 'flowers' | 'checks' | 'rainbow' | 'galaxy';

export interface Item {
  /** Also the name of the model and the picture. */
  id: string;
  slot: Slot;
  name: string;
  rarity: Rarity;
  /** Printed on the main cloth, in the model's own color and these two. */
  pattern: Pattern;
  accents: [string, string];
  /** A present. It never comes out of a gift box. */
  gift: boolean;
}

const GIFTS = ['col_kaitlyn'];

const LIST: [id: string, name: string, rarity: Rarity, pattern: Pattern, second: string, third: string][] = [
""" + '\n'.join(rows) + """
];

const SLOT_OF: Record<string, Slot> = { hat: 'hat', col: 'collar', out: 'outfit', shoe: 'shoes' };

export const ITEMS: Item[] = LIST.map(([id, name, rarity, pattern, second, third]) => ({ id, slot: SLOT_OF[id.split('_')[0]], name, rarity, pattern, accents: [second, third], gift: GIFTS.includes(id) }));
/** What the gift boxes can hold. */
export const BOXED = ITEMS.filter((item) => !item.gift);
export const BY_ID = new Map(ITEMS.map((item) => [item.id, item]));
""")
from collections import Counter
print(len(items), Counter(k.split('_')[0] for k in items), Counter(v['rarity'] for v in items.values()), 'same names', [n for n, c in Counter(v['name'] for v in items.values()).items() if c > 1])
