/** Everything Marley can wear: 90 sculpted shapes, painted in 400 different ways. */
export type Slot = 'hat' | 'collar' | 'outfit' | 'shoes';
export type Rarity = 'common' | 'rare' | 'golden';
export type Pattern = 'plain' | 'stripes' | 'dots' | 'plaid' | 'hearts' | 'stars' | 'zigzag' | 'leopard' | 'flowers' | 'checks' | 'rainbow' | 'galaxy';
/** Main color (it carries the pattern), second color, accent, and the darkest detail. */
export type Paint = [string, string, string, string];

export interface Item {
  id: string;
  slot: Slot;
  /** The model file. */
  shape: string;
  name: string;
  pattern: Pattern;
  paint: Paint;
  rarity: Rarity;
}

type Theme = [name: string, pattern: Pattern, ...paint: Paint];

const THEMES = {
  candy: ['Cotton Candy', 'plain', '#ff8fbf', '#fff4fa', '#8fd8ff', '#5b3a6b'],
  mint: ['Minty', 'plain', '#6fd3b0', '#f4fff8', '#ffb3a0', '#24544a'],
  sunny: ['Sunny', 'plain', '#ffc531', '#fff6d8', '#ff7f50', '#6b4312'],
  sky: ['Sky Blue', 'plain', '#62b4f2', '#f5fbff', '#ffd45e', '#24466e'],
  lilac: ['Lilac', 'plain', '#b493f0', '#faf5ff', '#ffd76b', '#46306e'],
  peach: ['Peachy', 'plain', '#ffa57d', '#fff3e6', '#7cc6a4', '#6e3a2a'],
  cherry: ['Cherry', 'plain', '#dc2f4b', '#fff1e8', '#5aa84a', '#4a1220'],
  forest: ['Forest', 'plain', '#3f8f56', '#f3ecd2', '#e8a13c', '#1f3d2b'],
  cocoa: ['Cocoa', 'plain', '#8d5a3b', '#f9e4c8', '#ff9fb0', '#3b2318'],
  snow: ['Snowy', 'plain', '#eef5fb', '#8ec5ea', '#ffcf5a', '#3c5470'],
  berry: ['Blueberry', 'plain', '#4a63c9', '#e9eeff', '#ff8fa8', '#1f2a5c'],
  peppermint: ['Peppermint', 'stripes', '#e8394f', '#fffaf4', '#3fa66b', '#4a1a22'],
  sailor: ['Seaside', 'stripes', '#2f6fb5', '#fdfdf8', '#ffc94a', '#1c3354'],
  bumble: ['Bumblebee', 'stripes', '#ffc22e', '#4a3529', '#fff3d0', '#33241c'],
  melon: ['Watermelon', 'stripes', '#ff6b7f', '#5fbf6a', '#fff2dc', '#2d4a30'],
  taffy: ['Taffy', 'stripes', '#ffa3cf', '#a5e3e8', '#ffe07a', '#5a3560'],
  polka: ['Polka Dot', 'dots', '#ef4d74', '#fff7ef', '#ffcf4a', '#4c1f3a'],
  bubble: ['Bubble', 'dots', '#58c4dc', '#ffffff', '#ff8cb8', '#1f4e63'],
  confetti: ['Confetti', 'dots', '#fff3df', '#ff6f91', '#54b8e6', '#5a3a52'],
  picnic: ['Picnic', 'checks', '#e4475b', '#fff8ee', '#6fb65a', '#4d1b25'],
  race: ['Checkered', 'checks', '#3a3f58', '#f4f4f6', '#ff5a4d', '#20222f'],
  cabin: ['Cabin Plaid', 'plaid', '#c93a3a', '#f7dfb8', '#e5a23a', '#3a1c1c'],
  highland: ['Highland Plaid', 'plaid', '#3f8a6b', '#f1e6bd', '#dd5a4f', '#1e3b32'],
  sweetheart: ['Sweetheart', 'hearts', '#ff9ebd', '#e62e5c', '#fff3f7', '#6b1f3d'],
  valentine: ['Valentine', 'hearts', '#d92b4c', '#ffd3df', '#ffcf5a', '#4b0f22'],
  starry: ['Starry Night', 'stars', '#34479e', '#ffe48a', '#9fb4ff', '#1a2350'],
  hero: ['Superstar', 'stars', '#e23b3b', '#ffe06b', '#3f73d8', '#40151d'],
  twinkle: ['Twinkle', 'stars', '#a98be8', '#fff6c9', '#ff9fc8', '#40306b'],
  zigzag: ['Zigzag', 'zigzag', '#ff8a4c', '#fff1d6', '#3fb0a5', '#53301e'],
  aztec: ['Canyon', 'zigzag', '#2fa3a0', '#ffe3b0', '#f0634a', '#173f45'],
  leopard: ['Leopard', 'leopard', '#f0b765', '#5a3620', '#ff8fa3', '#33200f'],
  snowcat: ['Snow Leopard', 'leopard', '#eef0f4', '#5e6478', '#8fc7f0', '#363b4d'],
  meadow: ['Meadow', 'flowers', '#7ccf86', '#fffaf0', '#ffc93f', '#2c5a3c'],
  garden: ['Garden Party', 'flowers', '#ffb3c9', '#ffffff', '#ff9a3c', '#6a3350'],
  tropical: ['Tropical', 'flowers', '#1fa8a0', '#ffd6e2', '#ffb42e', '#124a4e'],
  rainbow: ['Rainbow', 'rainbow', '#ff6f7d', '#ffffff', '#ffd24a', '#4a3b78'],
  galaxy: ['Galaxy', 'galaxy', '#2b2260', '#c9a6ff', '#7fe0ff', '#141034'],
  royal: ['Royal Gold', 'plain', '#ffc53a', '#fff6de', '#c2304f', '#5a3a10'],
  moonlit: ['Moonlit Silver', 'stars', '#c9d3e6', '#ffffff', '#8aa6f5', '#3a4568'],
} satisfies Record<string, Theme>;
type ThemeKey = keyof typeof THEMES;
const GOLDEN: ThemeKey[] = ['rainbow', 'galaxy', 'royal', 'moonlit'];

/** Every shape: what it is called, the way it looks best, and the themes it also comes in. */
type Shape = [shape: string, noun: string, own: Theme, ...themes: ThemeKey[]];

const HATS: Shape[] = [
  ['party', 'Party Hat', ['Birthday Hat', 'stripes', '#ff5f9e', '#5ed0f5', '#ffd54a', '#5a2a5e'], 'confetti', 'twinkle', 'rainbow'],
  ['wizard', 'Wizard Hat', ['Great Wizard Hat', 'stars', '#4b3aa8', '#ffc93d', '#ffc53a', '#241a5c'], 'forest', 'cherry', 'galaxy'],
  ['crown', 'Crown', ['King of the Table', 'plain', '#ffc53a', '#b3243f', '#3aa0f0', '#fff6ea'], 'snow', 'candy', 'moonlit'],
  ['flowers', 'Flower Crown', ['Spring Flower Crown', 'plain', '#ff8fb4', '#fff3e0', '#ffb21f', '#4f8a3a'], 'lilac', 'sunny', 'sky'],
  ['beanie', 'Beanie', ['Cozy Beanie', 'stripes', '#2f9c95', '#fff1dc', '#ff7a59', '#1d4b48'], 'peppermint', 'highland', 'leopard'],
  ['straw', 'Sun Hat', ['Straw Sun Hat', 'plain', '#ecc873', '#e4475b', '#fff3dc', '#7a5a20'], 'garden', 'sailor', 'picnic'],
  ['top', 'Top Hat', ['Gentlecat Top Hat', 'plain', '#3b3f63', '#d6336c', '#ffd566', '#22243d'], 'polka', 'peppermint', 'royal'],
  ['santa', 'Santa Hat', ['Santa Hat', 'plain', '#d8283a', '#fffaf2', '#fffaf2', '#5a0f18'], 'starry', 'highland', 'candy'],
  ['cap', 'Ball Cap', ['Home Run Cap', 'plain', '#2f66c4', '#f6f8ff', '#ffc531', '#17305f'], 'hero', 'race', 'zigzag'],
  ['propeller', 'Propeller Cap', ['Whirly Cap', 'plain', '#ffcb2f', '#3f8fe0', '#ef4b4b', '#4a4f66'], 'bubble', 'melon', 'rainbow'],
  ['cowboy', 'Cowboy Hat', ['Sheriff Hat', 'plain', '#a5693d', '#5b3420', '#ffc53a', '#3a2114'], 'candy', 'leopard', 'aztec'],
  ['pirate', 'Pirate Hat', ['Captain Marley', 'plain', '#34384f', '#ffc53a', '#fff8ea', '#15172a'], 'cherry', 'sailor', 'galaxy'],
  ['chef', "Chef's Hat", ["Chef's Hat", 'plain', '#fffdf8', '#fff3e2', '#e4475b', '#6b5a4a'], 'picnic', 'mint', 'polka'],
  ['bucket', 'Bucket Hat', ['Daisy Bucket Hat', 'plain', '#8ed0ef', '#ffffff', '#fffdf4', '#f5b51f'], 'garden', 'bumble', 'leopard'],
  ['beret', 'Beret', ['Paris Beret', 'plain', '#c92f46', '#8f1c30', '#ffd566', '#3a0f18'], 'lilac', 'cabin', 'sweetheart'],
  ['viking', 'Viking Helmet', ['Viking Helmet', 'plain', '#8f9bb0', '#d8a13a', '#fff3d8', '#3a4256'], 'berry', 'cherry', 'royal'],
  ['bunny', 'Bunny Ears', ['Bunny Ears', 'plain', '#fffaf6', '#ff9fc0', '#ffb3cb', '#6b4a55'], 'cocoa', 'lilac', 'garden'],
  ['frog', 'Frog Hat', ['Froggy Hat', 'plain', '#6cc24f', '#ff9fa8', '#ffffff', '#22301c'], 'candy', 'bubble', 'sunny'],
  ['mushroom', 'Mushroom Hat', ['Toadstool Hat', 'plain', '#e23b3b', '#fff8ec', '#ff9aa5', '#3a1a1a'], 'berry', 'lilac', 'cocoa'],
  ['unicorn', 'Unicorn Horn', ['Unicorn Horn', 'rainbow', '#ffb9dd', '#fff6fb', '#ff8fc0', '#9f8bf0'], 'snow', 'mint', 'royal'],
  ['antlers', 'Antlers', ['Reindeer Antlers', 'plain', '#a06a42', '#d8283a', '#ffc53a', '#2f7a44'], 'snow', 'candy', 'peppermint'],
  ['bow', 'Hair Bow', ['Big Red Bow', 'plain', '#e8304c', '#b51f38', '#ffd566', '#5a0f1c'], 'polka', 'taffy', 'starry'],
  ['strawberry', 'Berry Hat', ['Strawberry Hat', 'plain', '#ef3a4e', '#58b04a', '#ffe27a', '#4a1218'], 'berry', 'candy', 'sunny'],
  ['pumpkin', 'Pumpkin Hat', ['Pumpkin Hat', 'plain', '#f58a2c', '#5f9a3e', '#ff6f61', '#3a1f10'], 'snow', 'mint', 'galaxy'],
  ['sailor', 'Sailor Hat', ['Little Sailor', 'plain', '#fdfdfb', '#2f66c4', '#ffc53a', '#1c3354'], 'taffy', 'cherry', 'moonlit'],
];

const COLLARS: Shape[] = [
  ['bell', 'Bell Collar', ['Classic Bell Collar', 'plain', '#d92f43', '#fff3e2', '#ffc53a', '#3a1a14'], 'sky', 'polka', 'leopard'],
  ['bowtie', 'Bow Tie', ['Dapper Bow Tie', 'plain', '#3b56b8', '#ffd566', '#ffd566', '#1c2a5c'], 'polka', 'cabin', 'peppermint'],
  ['bandana', 'Bandana', ['Trail Bandana', 'plaid', '#d63d3d', '#fff3e0', '#ffcf5a', '#3f1414'], 'garden', 'sailor', 'galaxy'],
  ['scarf', 'Scarf', ['Winter Scarf', 'stripes', '#2f8f8a', '#fff1dc', '#ff7a59', '#1d4b48'], 'highland', 'candy', 'rainbow'],
  ['pearls', 'Pearls', ['Evening Pearls', 'plain', '#fdf6ec', '#ffd9e4', '#ffc53a', '#c9b48e'], 'lilac', 'sky', 'moonlit'],
  ['beads', 'Bead Necklace', ['Summer Camp Beads', 'plain', '#ff6f61', '#5ac8c8', '#ffd24a', '#7a5fd0'], 'melon', 'berry', 'forest'],
  ['ruff', 'Fluffy Ruff', ['Snow Queen Ruff', 'plain', '#fffaf4', '#7fb8f0', '#ffd566', '#6a7890'], 'candy', 'cocoa', 'mint'],
  ['lei', 'Flower Lei', ['Island Lei', 'plain', '#ff6fa0', '#fff3d6', '#ffb21f', '#3f9a5a'], 'sunny', 'lilac', 'peach'],
  ['locket', 'Locket', ['Heart Locket', 'plain', '#c92f58', '#ff9fb8', '#ffc53a', '#4a1022'], 'berry', 'mint', 'royal'],
  ['studs', 'Star Studs', ['Rock Star Collar', 'plain', '#33364d', '#9aa3c0', '#ffc53a', '#1a1c2b'], 'cherry', 'candy', 'galaxy'],
  ['fish', 'Fish Tag', ['Gone Fishing', 'plain', '#2f8fc4', '#bfe8f7', '#ffb03a', '#17405c'], 'peach', 'bubble', 'zigzag'],
  ['star', 'Star Pendant', ['Wishing Star', 'plain', '#4a3aa0', '#ffe27a', '#ffc53a', '#211a50'], 'snow', 'hero', 'taffy'],
  ['moon', 'Moon Pendant', ['Goodnight Moon', 'plain', '#2b3a7a', '#fff2b0', '#ffd566', '#151d42'], 'lilac', 'forest', 'moonlit'],
  ['ribbon', 'Grand Bow', ['Present Bow', 'plain', '#e8304c', '#ffd566', '#ffd566', '#5a0f1c'], 'taffy', 'confetti', 'royal'],
  ['frill', 'Frill', ['Storybook Frill', 'plain', '#ffffff', '#ffd9e4', '#e8335a', '#ffc53a'], 'mint', 'berry', 'sweetheart'],
  ['medal', 'Medal', ['First Place', 'stripes', '#2f66c4', '#ffffff', '#ffc53a', '#17305f'], 'cherry', 'race', 'forest'],
  ['gem', 'Jewel Collar', ['Ruby Collar', 'plain', '#4a2a5e', '#ffd566', '#e8234a', '#ffc53a'], 'snow', 'forest', 'candy'],
  ['chain', 'Gold Chain', ['Heart of Gold', 'plain', '#ffc53a', '#e8335a', '#ffdf8a', '#6b4710'], 'snow', 'candy', 'cocoa'],
  ['leaves', 'Leaf Garland', ['Autumn Garland', 'plain', '#e2762e', '#d8a63a', '#c22f3a', '#6b4326'], 'forest', 'mint', 'snow'],
  ['candy', 'Candy Necklace', ['Sweet Shop', 'plain', '#ff7fae', '#fff6ee', '#7fd8e8', '#6a2f56'], 'peppermint', 'sunny', 'lilac'],
  ['paw', 'Paw Tag', ['Good Cat Tag', 'plain', '#3f9a8a', '#5a3420', '#ffc53a', '#1d4b48'], 'polka', 'cabin', 'starry'],
  ['jingle', 'Jingle Bells', ['Jingle Bells', 'plain', '#c9283c', '#2f7a44', '#ffc53a', '#3a1a14'], 'forest', 'snow', 'taffy'],
  ['tie', 'Necktie', ['Monday Tie', 'stripes', '#2f4a8a', '#c9d6f5', '#ffc53a', '#17254a'], 'polka', 'leopard', 'hero'],
  ['lantern', 'Lantern', ['Lantern Keeper', 'plain', '#5a3a24', '#ffd98a', '#e0a030', '#2e1c10'], 'berry', 'cherry', 'mint'],
  ['jar', 'Firefly Jar', ['Firefly Jar', 'plain', '#3f7a4c', '#cfeef2', '#ffe45a', '#8a5a34'], 'starry', 'candy', 'galaxy'],
];

const OUTFITS: Shape[] = [
  ['sweater', 'Sweater', ['Candy Cane Sweater', 'stripes', '#d9364b', '#fff0da', '#ffd566', '#5a1520'], 'highland', 'sweetheart', 'zigzag', 'leopard'],
  ['raincoat', 'Raincoat', ['Rainy Day Coat', 'plain', '#ffcf33', '#f0a512', '#ff7a3c', '#6b4a10'], 'bubble', 'candy', 'forest', 'polka'],
  ['cape', 'Hero Cape', ['Super Marley', 'plain', '#d8263c', '#ffc53a', '#ffd566', '#4a0f1a'], 'starry', 'forest', 'lilac', 'rainbow'],
  ['royal', 'Royal Robe', ['Royal Robe', 'plain', '#a81f3c', '#fffaf2', '#3aa0f0', '#ffc53a'], 'berry', 'forest', 'lilac', 'galaxy'],
  ['tux', 'Tuxedo', ['Opening Night', 'plain', '#4c61c8', '#fffaf2', '#e4385a', '#1c2348'], 'mint', 'race', 'garden', 'royal'],
  ['bee', 'Bee Suit', ['Busy Bee', 'stripes', '#ffc02e', '#3a2c28', '#fff0c0', '#dff4ff'], 'taffy', 'melon', 'sailor', 'snow'],
  ['butterfly', 'Butterfly Wings', ['Monarch', 'plain', '#4a3428', '#fff1d8', '#ff8a2c', '#2b1c16'], 'sky', 'lilac', 'garden', 'rainbow'],
  ['angel', 'Angel Wings', ['Little Angel', 'plain', '#dfeaff', '#ffffff', '#ffffff', '#7a8cb5'], 'candy', 'starry', 'mint', 'moonlit'],
  ['dino', 'Dino Suit', ['Marleysaurus', 'plain', '#62b85a', '#b6e07a', '#ffb23a', '#254a2a'], 'lilac', 'peach', 'sky', 'galaxy'],
  ['hoodie', 'Hoodie', ['Lazy Sunday Hoodie', 'plain', '#7f8bb5', '#fff6ea', '#ff8fa8', '#333b5a'], 'polka', 'cherry', 'race', 'sweetheart'],
  ['tutu', 'Tutu', ['Swan Lake', 'plain', '#ffc2da', '#fffafc', '#ffd566', '#e8709c'], 'lilac', 'starry', 'taffy', 'rainbow'],
  ['strawberry', 'Berry Dress', ['Strawberry Dress', 'plain', '#ee3f55', '#fff3ea', '#ffe27a', '#4f9e46'], 'berry', 'candy', 'sunny', 'mint'],
  ['varsity', 'Varsity Jacket', ['Team Captain', 'plain', '#b5283c', '#fff3e0', '#ffc53a', '#3a141c'], 'berry', 'forest', 'race', 'leopard'],
  ['backpack', 'Explorer Set', ['Little Explorer', 'plain', '#7aa05a', '#f6e2b5', '#e07a3c', '#5a3a22'], 'sky', 'picnic', 'cabin', 'aztec'],
  ['ladybug', 'Ladybug Shell', ['Ladybug', 'plain', '#e02f38', '#fff3e6', '#ffd566', '#2a1c20'], 'sunny', 'candy', 'mint', 'royal'],
  ['shark', 'Shark Suit', ['Tiny Shark', 'plain', '#6f93b5', '#f6fbff', '#ff8fa8', '#2f475e'], 'candy', 'mint', 'berry', 'snowcat'],
  ['knight', 'Knight Armor', ['Brave Knight', 'plain', '#b8c3d6', '#ffd27a', '#ffc53a', '#4a556b'], 'berry', 'cherry', 'forest', 'royal'],
  ['kimono', 'Festival Robe', ['Cherry Blossom Robe', 'plain', '#7a5fc0', '#ffd9e6', '#ffc53a', '#ffb3cb'], 'cherry', 'mint', 'tropical', 'starry'],
  ['poncho', 'Poncho', ['Desert Poncho', 'zigzag', '#e2703a', '#fff0d0', '#2fa3a0', '#5a2a18'], 'highland', 'meadow', 'taffy', 'aztec'],
  ['pajamas', 'Pajamas', ['Sleepy Stars', 'stars', '#33479c', '#ffe48a', '#ff9fb8', '#1a2350'], 'confetti', 'peppermint', 'garden', 'bubble'],
];

const SHOES: Shape[] = [
  ['rain', 'Rain Boots', ['Puddle Jumpers', 'plain', '#ffcb2b', '#fff3cf', '#e07a1c', '#6b4a10'], 'cherry', 'bubble', 'melon', 'polka'],
  ['sneaker', 'Sneakers', ['Red Runners', 'plain', '#e63b4d', '#fffaf2', '#ffd24a', '#4a1a22'], 'sky', 'mint', 'leopard', 'rainbow'],
  ['bunny', 'Bunny Slippers', ['Bunny Slippers', 'plain', '#ffd3e2', '#ffffff', '#ff8fb4', '#5a3040'], 'cocoa', 'snow', 'lilac', 'mint'],
  ['snow', 'Snow Boots', ['Snow Day Boots', 'plain', '#4b86d8', '#fffaf2', '#ffd566', '#5a3a28'], 'cabin', 'candy', 'forest', 'moonlit'],
  ['ballet', 'Ballet Flats', ['Ballet Slippers', 'plain', '#ff9fc4', '#fff0f6', '#ffd566', '#b5476f'], 'lilac', 'snow', 'cherry', 'royal'],
  ['star', 'Star Boots', ['Stardust Boots', 'plain', '#5a43b5', '#fff2a0', '#ffe27a', '#251a5c'], 'cherry', 'sky', 'candy', 'galaxy'],
  ['bear', 'Bear Slippers', ['Teddy Slippers', 'plain', '#a8734a', '#f6dfc0', '#ff9fa8', '#33201a'], 'snow', 'candy', 'mint', 'sunny'],
  ['frog', 'Frog Shoes', ['Froggy Shoes', 'plain', '#6cc24f', '#ffffff', '#ffb0a0', '#22301c'], 'sky', 'lilac', 'peach', 'bubble'],
  ['duck', 'Duck Slippers', ['Quack Slippers', 'plain', '#ffd84a', '#fffbe8', '#ff8a2c', '#3a2a18'], 'snow', 'sky', 'candy', 'mint'],
  ['kitty', 'Kitty Slippers', ['Mini Marleys', 'plain', '#3a3644', '#fff6ea', '#ff9fb8', '#120f18'], 'peach', 'snow', 'cocoa', 'lilac'],
  ['dino', 'Dino Feet', ['Stomp Stomp', 'plain', '#5fb85c', '#fffbe8', '#ffb23a', '#254a2a'], 'lilac', 'cherry', 'sky', 'leopard'],
  ['wings', 'Winged Sneakers', ['Swift Paws', 'plain', '#f4f7ff', '#ffffff', '#ffc53a', '#5a6484'], 'cherry', 'mint', 'starry', 'royal'],
  ['elf', 'Elf Shoes', ['Workshop Shoes', 'plain', '#3f9a4c', '#d8283a', '#ffc53a', '#1f3d2b'], 'peppermint', 'lilac', 'twinkle', 'rainbow'],
  ['cowboy', 'Cowboy Boots', ['High Noon Boots', 'plain', '#a5633a', '#f3d6a4', '#ffc53a', '#3a2114'], 'candy', 'cherry', 'aztec', 'snowcat'],
  ['roller', 'Roller Skates', ['Disco Skates', 'plain', '#ff7fb2', '#fffaf2', '#5ed0e8', '#4a4f66'], 'sunny', 'lilac', 'race', 'rainbow'],
  ['socks', 'Socks', ['Toasty Socks', 'stripes', '#e2574c', '#fff1dc', '#3fa6a0', '#4a1f1c'], 'highland', 'sweetheart', 'bumble', 'zigzag'],
  ['pompom', 'Pom-Pom Slippers', ['Pom-Pom Slippers', 'plain', '#b99af0', '#fffaff', '#fff0a8', '#46306e'], 'candy', 'mint', 'cherry', 'polka'],
  ['hightop', 'High Tops', ['Court Kings', 'plain', '#2f66c4', '#fffdf8', '#ffc531', '#17305f'], 'cherry', 'race', 'leopard', 'galaxy'],
  ['space', 'Moon Boots', ['Moon Boots', 'plain', '#e8edf5', '#ff8a4c', '#7fe0ff', '#4a556b'], 'berry', 'candy', 'mint', 'galaxy'],
  ['mary', 'Mary Janes', ['Shiny Mary Janes', 'plain', '#2f2b3a', '#4a4560', '#ffc53a', '#15131c'], 'cherry', 'candy', 'sky', 'polka'],
];

function paint(slot: Slot, prefix: string, shapes: Shape[]): Item[] {
  return shapes.flatMap(([shape, noun, [name, pattern, ...colors], ...themes]) => [
    { id: `${prefix}_${shape}`, slot, shape: `${prefix}_${shape}`, name, pattern, paint: colors, rarity: 'common' as Rarity },
    ...themes.map((key): Item => {
      const [adjective, themed, ...paints] = THEMES[key] as Theme;
      return {
        id: `${prefix}_${shape}_${key}`,
        slot,
        shape: `${prefix}_${shape}`,
        name: `${adjective} ${noun}`,
        pattern: themed,
        paint: paints,
        rarity: GOLDEN.includes(key) ? 'golden' : themed === 'plain' ? 'common' : 'rare',
      };
    }),
  ]);
}

export const ITEMS: Item[] = [...paint('hat', 'hat', HATS), ...paint('collar', 'col', COLLARS), ...paint('outfit', 'out', OUTFITS), ...paint('shoes', 'shoe', SHOES)];
export const BY_ID = new Map(ITEMS.map((item) => [item.id, item]));
