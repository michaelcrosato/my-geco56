// What somebody has on of whom nothing is said, and how his hair is cut: drawn from his name, so that a street of names is a street of people. An outfit
// is a list of garments, and each names its colour by its part in a palette: main, dark, bright or light. Whoever is told what to wear keeps only what is missing.
import type { Rng } from '../../core/math'
import type { BeardKind, FleshBuild, FleshWearOptions, HairKind, WearKind } from './maker'

/** Which of what he wears takes the place of what he would wear by himself. */
export const TOPS: readonly WearKind[] = ['shirt', 'tshirt', 'blouse', 'jumper', 'hoodie', 'tunic', 'dress', 'gown', 'robe'], SKIRTS: readonly WearKind[] = ['skirt', 'dress', 'gown', 'robe'], LEGS: readonly WearKind[] = ['trousers', 'shorts', 'breeches', 'leggings', 'dungarees', ...SKIRTS], SHOES: readonly WearKind[] = ['shoes', 'boots', 'wellies', 'trainers', 'clogs', 'slippers', 'pointed', 'heavy'], OVER: readonly WearKind[] = ['waistcoat', 'jacket', 'tailcoat', 'coat', 'raincoat', 'armour', 'apron', 'cape', 'shawl']
/** Colours that go together: main, dark, bright, light. */
const PALETTES = [
  ['#c9563f', '#38445c', '#e8b04a', '#f0e6d2'], ['#4f7d8c', '#4a3b30', '#d98a4a', '#ece6d6'], ['#d9a441', '#3c4a63', '#8c3f34', '#f2ece0'], ['#7c8f5a', '#5a4636', '#d9b36a', '#efe6d2'], ['#8c5a7c', '#3f4456', '#e0a0a0', '#f0e8ea'], ['#5b6fa8', '#3a3a42', '#e0c060', '#e8ecf2'],
  ['#b8432f', '#4a5a4c', '#f0d8a0', '#f4efe4'], ['#3f8f7a', '#6a4a3a', '#f0a860', '#f2ecdc'], ['#d98c96', '#5a6a8c', '#8c3f5a', '#fbf4ee'], ['#6a4a8c', '#33405a', '#e8b04a', '#e9e2ee'], ['#2f4a6c', '#8a6a48', '#c9563f', '#efe9dc'], ['#a8653a', '#3f5a6a', '#e6c88a', '#f2e8d8'],
] as const
/** Leather and shoes, dark to light. */ const HIDES = ['#3a2a20', '#5a3a22', '#6a4326', '#8a5c38'], CANVAS = ['#d8d3c6', '#c9563f', '#3f6f8f', '#e0b04a', '#4a4f58']
type Ink = 0 | 1 | 2 | 3 | 'hide' | 'canvas'; type Piece = [kind: WearKind, color: Ink, o?: Omit<FleshWearOptions, 'color' | 'second'> & { second?: Ink }]
const A = 0, B = 1, C = 2, D = 3, H = 'hide', boots: Piece = ['boots', H], shoes: Piece = ['shoes', H], trainers: Piece = ['trainers', 'canvas'], belt: Piece = ['belt', H], glasses: Piece = ['glasses', B], trousers: Piece = ['trousers', B]
const MEN: Piece[][] = [
  [['shirt', D, { pattern: 'stripes', second: A, sleeves: 1.3 }], trousers, belt, boots], [['jumper', A, { pattern: 'hoops', second: D, print: 1.6 }], trousers, trainers], [['shirt', D], ['waistcoat', A], trousers, shoes, ['flatcap', B]], [['tshirt', D], ['jacket', B], ['trousers', A], trainers],
  [['hoodie', A], trousers, trainers, ['cap', C]], [['tshirt', D, { pattern: 'hoops', second: A }], ['dungarees', B], boots], [['shirt', A, { pattern: 'checks', second: B, print: 0.8 }], trousers, belt, ['heavy', H], ['beanie', C]], [['jumper', D], ['coat', A], trousers, boots, ['scarf', C]],
  [['tshirt', A, { pattern: 'stripes', second: D }], ['shorts', B], trainers], [['shirt', D], ['tie', C], ['jacket', B], ['trousers', B], shoes, glasses], [['jumper', A], ['trousers', B, { pattern: 'checks', second: C, print: 0.5 }], shoes], [['shirt', C, { sleeves: 1.2 }], ['trousers', A], belt, ['heavy', H]],
]
const WOMEN: Piece[][] = [
  [['dress', A, { pattern: 'dots', second: D }], shoes], [['blouse', D], ['skirt', A, { long: 1.1 }], shoes], [['jumper', A], trousers, boots, ['scarf', C]], [['tshirt', D, { pattern: 'hoops', second: C }], ['dungarees', B], trainers], [['blouse', D], ['jacket', A, { long: 0.9 }], trousers, shoes, glasses], [['dress', B, { long: 1.2 }], ['belt', C], boots, ['straw', C]],
  [['jumper', A], ['skirt', B, { pattern: 'tartan', second: C }], ['leggings', B, { long: 0.95 }], boots], [['hoodie', C], ['leggings', B], trainers], [['jumper', D], ['coat', A], trousers, boots, ['beret', C]], [['tunic', A, { sleeves: 1.8 }], ['leggings', B], boots], [['shirt', A, { pattern: 'checks', second: D, print: 0.8, sleeves: 1.3 }], trousers, belt, boots], [['blouse', C], ['waistcoat', A], trousers, shoes],
]
const OLD_MEN: Piece[][] = [
  [['shirt', D], ['waistcoat', A], trousers, shoes, glasses], [['jumper', A, { pattern: 'diamonds', second: D, print: 0.8 }], trousers, shoes], [['shirt', D], ['bowtie', C], ['jacket', B, { of: 'wool' }], ['trousers', A], shoes], [['jumper', D], ['coat', B], trousers, boots, ['scarf', A], ['flatcap', B]], [['shirt', A, { pattern: 'checks', second: D }], ['dungarees', B], boots, ['straw', C]],
  [['shirt', C, { pattern: 'stripes', second: D }], trousers, ['slippers', A], glasses], [['jumper', B, { pattern: 'hoops', second: C, print: 2 }], ['trousers', A], ['slippers', B]], [['shirt', D], ['jacket', A, { pattern: 'checks', second: B, print: 0.6 }], trousers, shoes, ['bowler', B]],
]
const OLD_WOMEN: Piece[][] = [
  [['dress', A, { pattern: 'dots', second: D, long: 1.25, sleeves: 1.6 }], ['apron', D], ['slippers', C]], [['blouse', D], ['skirt', A, { long: 1.35 }], ['shawl', C, { of: 'wool' }], shoes], [['dress', B, { long: 1.3, sleeves: 1.8 }], ['belt', A], glasses, shoes], [['jumper', A], ['skirt', B, { pattern: 'tartan', second: C, long: 1.3 }], shoes, glasses],
  [['jumper', D], ['coat', A], ['skirt', B, { long: 1.2 }], boots, ['headscarf', C]], [['blouse', D, { pattern: 'stripes', second: A }], trousers, ['slippers', A]], [['tunic', C, { sleeves: 1.8, long: 1.6 }], trousers, shoes], [['dress', C, { pattern: 'diamonds', second: D, long: 1.2, sleeves: 1.2, print: 0.6 }], shoes, ['beret', B]],
]
const CHILDREN: Piece[][] = [
  [['tshirt', D, { pattern: 'hoops', second: A }], ['dungarees', B], trainers], [['tshirt', A], ['shorts', B], trainers, ['cap', C]], [['jumper', C, { pattern: 'hoops', second: D, print: 1.6 }], trousers, ['boots', H]], [['hoodie', A], ['shorts', B, { long: 1.15 }], trainers], [['jumper', D], ['dungarees', A], ['wellies', C]],
  [['shirt', D], ['shorts', B], ['bowtie', C], shoes], [['tshirt', C, { pattern: 'stripes', second: D }], trousers, trainers, ['beanie', A]], [['jumper', A], trousers, ['scarf', C], ['wellies', C]], [['shirt', A, { pattern: 'checks', second: D, sleeves: 1.2 }], ['shorts', B], trainers], [['leggings', B], ['raincoat', C], ['wellies', A], ['tshirt', D]],
]
const GIRLS: Piece[][] = [
  [['dress', A, { pattern: 'dots', second: D }], ['leggings', D, { long: 0.95 }], shoes], [['jumper', C], ['skirt', A, { long: 0.85 }], ['leggings', B, { pattern: 'hoops', second: D }], ['boots', H]], [['blouse', D], ['skirt', B, { pattern: 'tartan', second: C, long: 0.85 }], shoes], [['dress', C, { sleeves: 1.2, long: 0.9 }], ['leggings', B, { long: 0.95 }], trainers], [['tunic', A, { sleeves: 1.9 }], ['leggings', B, { pattern: 'stripes', second: C }], ['wellies', C]],
]
const HEROES: Piece[][] = [
  [['tunic', A, { sleeves: 1.8 }], ['breeches', B], boots, ['cape', C, { long: 0.85 }]], [['shirt', D, { wide: 1.3 }], ['waistcoat', B], ['breeches', B], ['sash', A], boots], [['jumper', B], ['jacket', A, { of: 'leather' }], trousers, ['gloves', H], boots], [['shirt', D], ['breeches', B], belt, boots, ['cape', A]], [['tunic', C, { sleeves: 1 }], ['leggings', B], ['gloves', H], boots], [['jumper', A], trousers, ['scarf', C], ['satchel', H], boots],
]
const DWARVES: Piece[][] = [
  [['tunic', A, { sleeves: 1.8 }], trousers, ['heavy', H]], [['shirt', D, { sleeves: 1.3 }], ['apron', H, { of: 'leather' }], trousers, ['heavy', H]], [['jumper', A, { pattern: 'hoops', second: C, print: 2 }], ['dungarees', B], ['heavy', H]], [['shirt', C], ['waistcoat', A, { of: 'leather' }], ['breeches', B], belt, ['boots', H]], [['tunic', B], ['breeches', A], ['heavy', H], ['viking', B, { of: 'metal' }]],
]
const GIANTS: Piece[][] = [
  [['shirt', A, { sleeves: 1.2 }], ['dungarees', B, { pattern: 'patches', second: C, print: 2 }], ['heavy', H]], [['tunic', B, { sleeves: 0.8 }], ['breeches', A], ['heavy', H]], [['shirt', D, { sleeves: 1.2 }], ['waistcoat', H, { of: 'fur' }], ['trousers', B], ['boots', H]], [['jumper', A], ['trousers', B, { pattern: 'patches', second: A, print: 2 }], ['heavy', H]],
]
const GHOSTS: Piece[][] = [[['robe', B, { long: 1 }]], [['shirt', D], ['tailcoat', B], ['trousers', B], ['shoes', H], ['top', B]], [['gown', D, { of: 'cloth', folds: 1.5 }]], [['jumper', B], ['coat', A, { long: 1.5 }], ['trousers', B], ['boots', H]], [['shirt', D, { wide: 1.6, folds: 2 }], ['breeches', B], ['shoes', H]]]
const SMALL: readonly WearKind[] = ['belt', 'sash', 'scarf', 'tie', 'bowtie', 'glasses', 'satchel', 'gloves']

/** What he puts on besides what was said. said: that; want: which parts of him are still bare; all: nothing at all was said, so he may have a hat of his own. */
export function outfit(rng: Rng, build: FleshBuild | undefined, woman: boolean, said: readonly WearKind[], want: { top: boolean; legs: boolean; feet: boolean; all: boolean }): { kind: WearKind; o: FleshWearOptions }[] {
  const old = build === 'elder', kid = build === 'child' || build === 'toy', all = kid ? woman ? [...GIRLS, ...CHILDREN.slice(0, 4)] : CHILDREN : old ? woman ? OLD_WOMEN : OLD_MEN : build === 'hero' ? HEROES : build === 'dwarf' ? DWARVES : build === 'giant' ? GIANTS : build === 'ghost' ? GHOSTS : woman ? WOMEN : MEN
  // Where one half of him is told, the other one has to be one by itself; and nobody wears two coats.
  const whole = want.top && want.legs, over = said.some((w) => OVER.includes(w) && w !== 'cape' && w !== 'apron'), fits = all.filter((l) => (whole || !l.some(([k]) => k === 'dress' || k === 'gown' || k === 'robe' || !want.top && k === 'dungarees' || k === 'tunic' && said.some((w) => w === 'dungarees' || SKIRTS.includes(w)) /* that hangs over them */)) && (!over || !l.some(([k]) => OVER.includes(k) || k === 'hoodie' || k === 'tunic'))), l = rng.pick(fits.length ? fits : woman ? WOMEN : MEN), inks = rng.pick(PALETTES), hide = rng.pick(HIDES), canvas = rng.pick(CANVAS)
  const ink = (c: Ink) => c === 'hide' ? hide : c === 'canvas' ? canvas : inks[c], show = rng.next() < 0.6 // a hat, or glasses, not on everybody who could have them
  return l.filter(([k]) => TOPS.includes(k) ? want.top : OVER.includes(k) ? want.top && !over : LEGS.includes(k) ? want.legs : SHOES.includes(k) ? want.feet : SMALL.includes(k) ? k === 'belt' || k === 'sash' ? whole && !over /* not round a coat */ : want.all && (k !== 'glasses' || show) : want.all && show).map(([kind, c, { second, ...o } = {}]) => ({ kind, o: { color: ink(c), ...(second !== undefined ? { second: ink(second) } : {}), ...o } }))
}

/** How the hair of somebody is cut of whom nobody says it. dark: his skin, 0 to 1. */
export function haircut(rng: Rng, build: FleshBuild | undefined, woman: boolean, dark: boolean): HairKind {
  if (build === 'elder') return rng.pick(woman ? ['bun', 'bun', 'bob', 'curly', 'short'] as const : ['rim', 'rim', 'short', 'swept', 'crop'] as const)
  if (build === 'child' || build === 'toy') return rng.pick(woman ? ['braids', 'ponytail', 'bob', dark ? 'afro' : 'long', 'curly'] as const : ['short', 'spiky', 'curly', dark ? 'afro' : 'swept', 'short'] as const)
  if (build === 'dwarf') return rng.pick(['long', 'swept', 'braids', 'rim'] as const); if (build === 'ghost') return rng.pick(['long', 'none', 'swept'] as const)
  return rng.pick(woman ? ['bob', 'long', 'bun', 'ponytail', 'braids', 'short', dark ? 'afro' : 'swept', 'curly'] as const : ['short', 'swept', 'crop', dark ? 'afro' : 'spiky', 'curly', 'short', 'rim', dark ? 'crop' : 'long'] as const)
}
/** And his beard, if he has one. */
export function bearded(rng: Rng, build: FleshBuild | undefined): BeardKind {
  const x = rng.next(), kind = rng.pick(build === 'dwarf' ? ['long', 'full', 'braided', 'full'] as const : build === 'elder' ? ['moustache', 'full', 'goatee', 'handlebar'] as const : ['stubble', 'stubble', 'moustache', 'full', 'goatee'] as const); return x < (build === 'dwarf' ? 1 : build === 'elder' ? 0.55 : build === 'giant' ? 0.5 : 0.42) ? kind : 'none'
}
