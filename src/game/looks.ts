import { BY_ID } from './catalog.ts';
import type { Slot } from './catalog.ts';
import { SLOTS } from './wardrobe.ts';
import type { Closet, Worn } from './wardrobe.ts';

/** How Marley takes it when he puts something on. */
export type Feeling = 'wow' | 'pet' | 'yawn' | 'happy';

/** Clothes that belong together. A look is complete when Marley wears one matching thing in every slot. */
export interface Look {
  id: string;
  name: string;
  feeling: Feeling;
  /** What it says when he puts on any part of it. */
  line: string;
  parts: Record<Slot, string[]>;
}

/** What the first time wearing a whole look pays. */
export const LOOK_REWARD = 30;

const look = (id: string, name: string, feeling: Feeling, line: string, hat: string, col: string, out: string, shoe: string): Look => {
  const ids = (kind: string, names: string): string[] => names.split(' ').map((n) => `${kind}_${n}`);
  return { id, name, feeling, line, parts: { hat: ids('hat', hat), collar: ids('col', col), outfit: ids('out', out), shoes: ids('shoe', shoe) } };
};

export const LOOKS: Look[] = [
  look('lantern', 'Lantern Keeper', 'happy', 'Marley glows with pride.', 'halo sun', 'kaitlyn lantern jar', 'yukata kimono', 'star wings'),
  look('sweets', 'Sweet Tooth', 'pet', 'Marley smells like sugar!', 'candles cherry cupcake donut icecream pancakes', 'candy cookie cupcake donut icecream lollipop strawcake gingerbread', 'cupcake donut icecream gingerbread', 'cookie cupcake donut ginger icecream lollipop pancakes'),
  look('snacks', 'Snack Time', 'wow', 'Marley tries to eat it.', 'burger egg onigiri popcorn sushi taco banana chef', 'avocado burger cheese egg milk onigiri pizza shrimp sushi toast', 'avocado burger chef sushi sushichef picnic', 'avocado burger cheese egg onigiri pizza popcorn shrimp sushi taco toast banana'),
  look('sea', 'Under the Sea', 'wow', 'Marley still will not touch the water.', 'octopus whale sailor', 'anchor crab fish octopus shell starfish whale turtle', 'diver octopus shark whale turtle peacoat', 'anchor crab octopus starfish whale turtle'),
  look('space', 'Moon Landing', 'wow', 'One small step for a cat!', 'planet rocket ufo robot', 'moon planet rocket ufo robot star', 'alien astronaut planetary robot', 'planet robot rocket space star ufo'),
  look('christmas', 'Christmas Morning', 'happy', 'Marley already opened your presents.', 'antlers holly santa xmastree present', 'candycane gift jingle tree ribbon', 'elf santa sweater tree', 'candycane elf present xmas'),
  look('winter', 'Snow Day', 'pet', 'Warm paws, warm heart.', 'snowflake snowman ushanka penguin beanie', 'penguin scarf snowflake snowman ruff mug', 'parka penguin puffer snowman cardigan', 'penguin snow snowflake snowman socks'),
  look('spooky', 'Spooky Night', 'wow', 'Boo! Marley scared himself.', 'bat ghost horns pumpkin wizard', 'bat ghost jack skull potion', 'bat ghost pumpkin skeleton wizard', 'bat ghost pumpkin skull'),
  look('royal', 'Royal Court', 'happy', 'Bow to King Marley.', 'crown jester tiara top', 'chain diamond gem key pearls', 'ballgown royal tux knight', 'crown diamond ballet'),
  look('garden', 'Flower Garden', 'pet', 'Marley stops to smell the flowers.', 'bonnet bucket flowers rose sunflower straw', 'lei rose sunflower tulip leaves', 'gardener hula sundress fairy', 'rose sunflower tulip'),
  look('meadow', 'Buzzing Meadow', 'wow', 'Bzzz! Marley wants to chase it.', 'bees butterfly', 'bee butterfly ladybug snail', 'bee beekeeper butterfly ladybug snail', 'bee butterfly ladybug snail'),
  look('fruit', 'Fruit Salad', 'pet', 'Fresh from the market!', 'pineapple melon strawberry', 'banana cherries lemon pineapple', 'melon pineapple strawberry', 'cherry lemon melon pineapple'),
  look('forest', 'Forest Friends', 'happy', 'Marley feels wild and free.', 'acorn fox leaf mushroom owl bunny frog', 'acorn leaf mushroom owl', 'fox frog hedgehog bunny campfire', 'acorn bunny fox frog hedgehog leaf mushroom owl'),
  look('rain', 'After the Rain', 'pet', 'No puddle can stop him now.', 'cloudhat rainbow umbrella', 'cloud rainbow raindrop bolt', 'cloudy rainbow raincoat', 'bolt cloud drizzle rain rainbow'),
  look('adventure', 'Big Adventure', 'wow', 'Marley is off to see the world!', 'aviator cowboy pirate viking bicorne cactus', 'bandana camera compass cactus horseshoe', 'backpack cowboy explorer pilot pirate poncho', 'cactus cowboy dino'),
  look('party', 'Party Animal', 'happy', 'Marley owns the dance floor.', 'headphones party propeller sombrero', 'bowtie note dice beads', 'superstar flamenco raver cheer', 'roller guitar dice'),
  look('work', 'Hard Worker', 'happy', 'Marley is ready for work. After a nap.', 'conductor fire hardhat police grad', 'medal tie watch bulb', 'doctor fireman painter police postman scientist lumber overalls', 'sneaker hightop'),
  look('bedtime', 'Bedtime', 'yawn', 'So cozy. So sleepy.', 'nightcap shower', 'moon cloud mug', 'pajamas hoodie koala', 'bear pompom socks koala'),
  look('cat', 'Best Cat Life', 'pet', 'Purrfect. Exactly his style.', 'yarn', 'yarn mouse bones paw bell fish', 'yarnball', 'yarn kitty mouse fishbone'),
];

/** Things that get words of their own. */
const LINES: Record<string, string> = {
  col_kaitlyn: 'Marley never wants to take it off.',
  shoe_kitty: 'Four tiny Marleys! He approves.',
  hat_unicorn: 'Marley believes in magic now.',
  out_cape: 'Super Marley, at your service!',
  out_ninja: 'Marley? Where did he go?',
  out_dino: 'Rawr! That means "feed me".',
  out_dragon: 'Marley breathes fire. And tuna.',
  out_phoenix: 'Marley is ready to fly.',
};

export function reaction(id: string): { line: string; feeling: Feeling } {
  const item = BY_ID.get(id);
  const found = item && LOOKS.find((l) => l.parts[item.slot].includes(id));
  return { line: LINES[id] ?? found?.line ?? 'Marley likes it!', feeling: found?.feeling ?? 'pet' };
}

/** The whole look Marley wears, if there is one. */
export function lookOf(worn: Worn): Look | null {
  return LOOKS.find((l) => SLOTS.every((slot) => worn[slot] !== null && l.parts[slot].includes(worn[slot]))) ?? null;
}

/** The slots a look can already fill. */
export function foundSlots(closet: Closet, l: Look): Slot[] {
  return SLOTS.filter((slot) => l.parts[slot].some((id) => closet.owned.includes(id)));
}

/** Pays for a look the first time Marley wears all of it. */
export function finishLook(closet: Closet): { closet: Closet; look: Look } | null {
  const done = lookOf(closet.worn);
  if (!done || closet.looks.includes(done.id)) return null;
  return { look: done, closet: { ...closet, coins: closet.coins + LOOK_REWARD, looks: [...closet.looks, done.id] } };
}

/** Dresses Marley in matching things he owns. Null while a slot is still missing. */
export function wearLook(closet: Closet, l: Look, random: () => number = Math.random): Closet | null {
  if (foundSlots(closet, l).length < SLOTS.length) return null;
  const worn = { ...closet.worn };
  for (const slot of SLOTS) {
    const mine = l.parts[slot].filter((id) => closet.owned.includes(id));
    worn[slot] = mine[Math.min(mine.length - 1, Math.floor(random() * mine.length))];
  }
  return { ...closet, worn };
}
