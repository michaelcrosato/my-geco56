// All numbers and words of the game: the three kingdoms, who raids them, what the towers do.
import type { CreatureLookOptions, FoeOptions, SiegeWaveOptions } from 'geco'

export type TowerId = 'archer' | 'cannon' | 'mage' | 'frost' | 'fire' | 'mint'
export type BranchId = 'longbow' | 'volley' | 'mortar' | 'scatter' | 'prism' | 'hex' | 'blizzard' | 'icicle' | 'dragon' | 'forge' | 'treasury' | 'bounty'
export interface Gun { range: number; rate: number; damage: number }
export interface Step { cost: number; text: string; gun?: Gun; earns?: [number, number]; helps?: [number, number]; tall: number }
export interface Tower { label: string; text: string; color: string; steps: [Step, Step]; branches: [BranchId, BranchId] }
export interface Branch { of: TowerId; label: string; text: string; color: string; steps: [Step, Step] }

export const TOWERS: Record<TowerId, Tower> = {
  archer: { label: 'Archers', text: 'Quick arrows. *Hits fliers.*', color: '#3f86d8', branches: ['longbow', 'volley'], steps: [
    { cost: 50, text: '', gun: { range: 4.5, rate: 1.5, damage: 9 }, tall: 1.75 },
    { cost: 60, text: 'A second archer, sharper arrows.', gun: { range: 5, rate: 2.1, damage: 13 }, tall: 2.05 }] },
  cannon: { label: 'Cannon', text: 'Slow blasts for crowds. *Ground only.*', color: '#d8503a', branches: ['mortar', 'scatter'], steps: [
    { cost: 80, text: '', gun: { range: 4, rate: 0.6, damage: 24 }, tall: 1.05 },
    { cost: 95, text: 'A bigger ball and a wider blast.', gun: { range: 4.4, rate: 0.7, damage: 42 }, tall: 1.25 }] },
  mage: { label: 'Mage', text: 'Magic goes *through armour.*', color: '#9258e0', branches: ['prism', 'hex'], steps: [
    { cost: 90, text: '', gun: { range: 4.3, rate: 0.8, damage: 22 }, tall: 2.1 },
    { cost: 110, text: 'A brighter moon hits harder.', gun: { range: 4.7, rate: 0.95, damage: 38 }, tall: 2.4 }] },
  frost: { label: 'Frost', text: 'A snow globe. Little harm, but *slows them down.*', color: '#4cc0ea', branches: ['blizzard', 'icicle'], steps: [
    { cost: 70, text: '', gun: { range: 3.9, rate: 1, damage: 5 }, tall: 1.5 },
    { cost: 80, text: 'Colder, quicker flakes.', gun: { range: 4.3, rate: 1.35, damage: 10 }, tall: 1.75 }] },
  fire: { label: 'Brazier', text: 'Burns all close by. *Keeps neighbours warm.*', color: '#ff8a2a', branches: ['dragon', 'forge'], steps: [
    { cost: 85, text: '', gun: { range: 2.8, rate: 1.6, damage: 6 }, tall: 1.35 },
    { cost: 100, text: 'A hotter, wider fire.', gun: { range: 3.1, rate: 1.9, damage: 11 }, tall: 1.6 }] },
  mint: { label: 'Market', text: 'Fights nobody, *earns coins.*', color: '#f0b429', branches: ['treasury', 'bounty'], steps: [
    { cost: 80, text: '', earns: [5, 6], tall: 1.3 },
    { cost: 90, text: 'More stalls, more coins.', earns: [9, 6], tall: 1.5 }] },
}
export const BRANCHES: Record<BranchId, Branch> = {
  longbow: { of: 'archer', label: 'Longbow', text: 'Reaches very far, hits two in a row, *double against fliers.*', color: '#2f63c8', steps: [
    { cost: 130, text: '', gun: { range: 7.4, rate: 0.95, damage: 37 }, tall: 2.45 }, { cost: 210, text: 'Arrows as long as a spoon.', gun: { range: 8.4, rate: 1.1, damage: 66 }, tall: 2.65 }] },
  volley: { of: 'archer', label: 'Volley', text: 'Shoots at *three at once.*', color: '#28a08c', steps: [
    { cost: 130, text: '', gun: { range: 5, rate: 1.6, damage: 14 }, tall: 2.3 }, { cost: 210, text: 'Shoots at *five at once.*', gun: { range: 5.4, rate: 2, damage: 20 }, tall: 2.5 }] },
  mortar: { of: 'cannon', label: 'Pepper pot', text: 'Lobs shells *very far*, over everything. Ground only.', color: '#8a5a3a', steps: [
    { cost: 170, text: '', gun: { range: 8, rate: 0.42, damage: 80 }, tall: 1.4 }, { cost: 260, text: 'Hot pepper: the ground *burns.*', gun: { range: 9, rate: 0.5, damage: 130 }, tall: 1.55 }] },
  scatter: { of: 'cannon', label: 'Marbles', text: 'A spray of marbles hits all in front and *throws them back.*', color: '#e0455f', steps: [
    { cost: 170, text: '', gun: { range: 3.7, rate: 0.8, damage: 46 }, tall: 1.4 }, { cost: 260, text: 'A bigger bag of marbles.', gun: { range: 4.1, rate: 0.95, damage: 78 }, tall: 1.55 }] },
  prism: { of: 'mage', label: 'Magnifier', text: 'A beam that *burns hotter* the longer it stays on one foe.', color: '#ffb52e', steps: [
    { cost: 190, text: '', gun: { range: 4.8, rate: 5, damage: 8 }, tall: 2.45 }, { cost: 290, text: 'A thicker glass.', gun: { range: 5.3, rate: 5, damage: 14 }, tall: 2.65 }] },
  hex: { of: 'mage', label: 'Chicken hex', text: 'Turns the toughest into a *chicken* for a while. Bosses only itch.', color: '#e05ab8', steps: [
    { cost: 190, text: '', gun: { range: 4.9, rate: 0.55, damage: 40 }, tall: 2.45 }, { cost: 290, text: 'More chickens, for longer.', gun: { range: 5.3, rate: 0.8, damage: 66 }, tall: 2.65 }] },
  blizzard: { of: 'frost', label: 'Blizzard', text: 'Slows *everybody around it* at once, fliers too.', color: '#8fdcff', steps: [
    { cost: 150, text: '', gun: { range: 3.9, rate: 1.1, damage: 9 }, tall: 1.95 }, { cost: 230, text: 'A colder, wider storm.', gun: { range: 4.6, rate: 1.4, damage: 16 }, tall: 2.15 }] },
  icicle: { of: 'frost', label: 'Icicle', text: '*Freezes* one solid. Blasts shatter the frozen.', color: '#3a78e8', steps: [
    { cost: 150, text: '', gun: { range: 4.8, rate: 0.6, damage: 42 }, tall: 2.05 }, { cost: 230, text: 'Freezes longer and more often.', gun: { range: 5.2, rate: 0.85, damage: 74 }, tall: 2.25 }] },
  dragon: { of: 'fire', label: 'Dragon', text: 'A long breath of fire. *Reaches fliers.*', color: '#e8402a', steps: [
    { cost: 180, text: '', gun: { range: 4.4, rate: 3, damage: 12 }, tall: 1.75 }, { cost: 270, text: 'A bigger dragon.', gun: { range: 5, rate: 3.4, damage: 20 }, tall: 1.95 }] },
  forge: { of: 'fire', label: 'Forge', text: 'Still burns, and towers near it *shoot faster.*', color: '#b0603a', steps: [
    { cost: 180, text: '', gun: { range: 3.3, rate: 2, damage: 13 }, helps: [4, 1.3], tall: 1.75 }, { cost: 270, text: 'White heat: neighbours race.', gun: { range: 3.6, rate: 2.3, damage: 20 }, helps: [4.6, 1.5], tall: 1.95 }] },
  treasury: { of: 'mint', label: 'Piggy bank', text: 'Earns, and pays *a tenth of your coins* after each wave, up to 50.', color: '#f08ab0', steps: [
    { cost: 150, text: '', earns: [12, 6], tall: 1.5 }, { cost: 220, text: 'A fatter pig: *a sixth* of your coins, up to 90.', earns: [17, 6], tall: 1.7 }] },
  bounty: { of: 'mint', label: 'Bounty board', text: 'Foes beaten near it pay *half as much again.*', color: '#c8743a', steps: [
    { cost: 150, text: '', earns: [9, 6], helps: [4.6, 1], tall: 1.6 }, { cost: 220, text: 'Foes beaten near it pay *double.*', earns: [12, 6], helps: [5.6, 1], tall: 1.8 }] },
}

// ---- who comes ----
const look = (l: CreatureLookOptions) => l
export const FOES: Record<string, FoeOptions> = {
  fluff: { label: 'Dust bunny', text: 'Lived under the bed. Marches straight on.', hp: 42, speed: 1.2, pay: 6, tall: 1.35, color: '#ff6a5a', model: look({ kind: 'rabbit', material: 'fuzzy', lids: -0.5, teeth: 'fangs', mouth: 'jagged', extra: ['brows', 'claws'], colors: { main: '#8d7fa8', belly: '#d8cce8', second: '#4a3f62' } }) },
  mouse: { label: 'Scamper', text: 'Very fast. *Slow it down.*', hp: 32, speed: 2.25, pay: 6, tall: 1.2, color: '#ffd23f', model: look({ kind: 'mouse', lids: -0.4, hat: 'beanie', extra: ['whiskers', 'bandit'], colors: { main: '#d98a3c', belly: '#ffe9c4', second: '#5a3018' } }) },
  ant: { label: 'Crumb ants', text: 'Weak, but so many. *Blasts and fire.*', hp: 15, speed: 1.7, pay: 2, tall: 0.78, color: '#ff9a4a', model: look({ kind: 'spider', legs: 6, eyeCount: 2, eyes: 'big', antennae: 'thin', colors: { main: '#8c2f22', belly: '#e8a070', second: '#40120c' } }) },
  moth: { label: 'Moth', text: 'Flies: *cannons cannot reach it.*', hp: 40, speed: 1.65, pay: 8, tall: 1.15, fly: 1.35, color: '#7fd0ff', model: look({ kind: 'bat', material: 'fuzzy', antennae: 'ball', ears: 'none', eyes: 'big', mouth: 'smile', teeth: 'none', belly: 'patch', pattern: 'eyes', colors: { main: '#d8b878', belly: '#fff2d0', second: '#8a4a7a' } }) },
  toad: { label: 'Old toad', text: 'Slow and very tough. Costs *two* hearts.', hp: 230, speed: 0.8, pay: 16, harm: 2, tall: 1.75, color: '#8ae05a', model: look({ kind: 'frog', body: 'pear', pattern: 'spots', hat: 'helmet', lids: 0.2, colors: { main: '#6d8f3a', belly: '#e8e0a0', second: '#3a5020' } }) },
  beetle: { label: 'Tin beetle', text: 'Its armour stops arrows and balls. *Use magic or fire.*', hp: 85, speed: 0.98, pay: 11, tall: 1.4, armour: 0.65, color: '#5fd0c8', model: look({ kind: 'ladybug', material: 'metal', horns: 'rhino', lids: -0.5, pattern: 'plain', colors: { main: '#2f8f9a', belly: '#f0d8a0', second: '#143c4a', horns: '#ffe6a8' } }) },
  jam: { label: 'Jam blob', text: 'Bursts, and *ants* crawl out.', hp: 95, speed: 1.05, pay: 8, tall: 1.4, splits: ['ant', 3], color: '#ff5a8a', model: look({ kind: 'slime', mouth: 'smile', pattern: 'seeds', tuft: 'leaf', colors: { main: '#d82a58', belly: '#ff9ab8', second: '#7a0f30' } }) },
  nurse: { label: 'Mould nurse', text: 'Heals the others. *Stop her first.*', hp: 80, speed: 1.1, pay: 13, tall: 1.4, heals: [2.4, 6], color: '#7fe07a', model: look({ kind: 'mushroom', pattern: 'spots', cheeks: 1, mouth: 'smile', extra: ['lashes'], colors: { main: '#f2ffe6', belly: '#fff4d8', second: '#2fae4a' } }) },
  wasp: { label: 'Wasp', text: 'A flier in a hurry.', hp: 58, speed: 2.4, pay: 10, tall: 1.15, fly: 1.5, color: '#ffe14a', model: look({ kind: 'bee', lids: -0.6, mouth: 'jagged', teeth: 'fangs', tail: 'stinger', colors: { main: '#ffb81c', belly: '#fff0b0', second: '#2a1a10' } }) },
  ghost: { label: 'Cobweb ghost', text: 'Cold, fire and hexes *do nothing* to it.', hp: 80, speed: 1.45, pay: 11, tall: 1.5, immune: ['slow', 'freeze', 'burn', 'stun'], color: '#c9b8ff', model: look({ kind: 'ghost', colors: { main: '#cfd4e8', second: '#6a5a98' } }) },
  baron: { label: 'Baron Nibbles', text: 'Whistles for his mice when he is hurt.', hp: 1500, speed: 0.62, pay: 120, harm: 10, boss: true, armour: 0.15, tall: 2.6, color: '#ff3b5c', model: look({ kind: 'mouse', body: 'pear', hat: 'top', lids: -0.6, teeth: 'flat', extra: ['brows', 'whiskers', 'claws'], colors: { main: '#6a5870', belly: '#e8cfc0', second: '#2e2436' } }) },
  scarab: { label: 'The Scarab Queen', text: 'Curls up in her shell and lays *tin beetles.*', hp: 1700, speed: 0.6, pay: 130, harm: 10, boss: true, armour: 0.35, tall: 2.5, color: '#ffcf3f', model: look({ kind: 'ladybug', material: 'metal', hat: 'crown', horns: 'rhino', lids: -0.4, pattern: 'back', extra: ['lashes', 'claws'], colors: { main: '#1f9a92', belly: '#ffd98a', second: '#c8921c', horns: '#ffe08a' } }) },
  empress: { label: 'The Moth Empress', text: 'Her dust puts towers to *sleep.*', hp: 1150, speed: 0.72, pay: 120, harm: 6, boss: true, fly: 1.6, tall: 2.4, color: '#c08aff', model: look({ kind: 'bat', material: 'fuzzy', antennae: 'glow', ears: 'none', eyes: 'big', hat: 'crown', belly: 'patch', pattern: 'eyes', lids: -0.3, teeth: 'fangs', colors: { main: '#e8dcf4', belly: '#fff6ff', second: '#7a3ab0' } }) },
  king: { label: 'The Rat King', text: 'All of the attic is his, he says.', hp: 2600, speed: 0.58, pay: 200, harm: 20, boss: true, armour: 0.25, tall: 2.9, color: '#ff3b5c', model: look({ kind: 'mouse', body: 'pear', hat: 'crown', lids: -0.8, teeth: 'fangs', mouth: 'jagged', horns: 'none', extra: ['brows', 'whiskers', 'claws', 'eyepatch'], sizes: { arms: 1.4 } as any, colors: { main: '#45404f', belly: '#b8a8a0', second: '#1c1824', eyes: '#ff5a3a' } }) },
}

// ---- the three kingdoms ----
export interface Kingdom {
  id: 'vale' | 'dunes' | 'frost'; label: string; text: string; twist: string; icon: string; biome: 'meadow' | 'desert' | 'snow'
  paths: [number, number][][]; plots: [number, number][]; water?: any[]; sights?: any[]; free?: [number, number, number][]
  /** Health of the foes: times as much on the first wave, and on the last. */ hard: [number, number]; gold: number; lives: number; waves: SiegeWaveOptions[]; intro: string; boss: Record<string, string>; won: string; lost: string
  rail?: [number, number][]; signal?: [number, number]; storms?: number[]; snaps?: number[]; cat: { side: 'foe' | 'friend'; waves: number[] }
}
export const KINGDOMS: Kingdom[] = [
  {
    id: 'vale', label: 'Buttercup Vale', biome: 'meadow', icon: 'train_simple', twist: 'You signal the toy train', text: 'Green hills, and a toy train that runs over mice when you signal it.',
    paths: [[[14, 4.4], [9, 4.6], [6, 2], [6.6, -2.4], [3.4, -4.6], [0.2, -2.4], [0.4, 2], [-2.6, 4.8], [-6, 3], [-6, -1.4], [-9.4, -3.6], [-14, -3.2]]],
    plots: [[8.6, 1.6], [4, 0], [9, -2.4], [2.6, -1.8], [3, 3.6], [-2.4, 1.6], [-1.6, -4.4], [-3.4, -1], [-8.4, 1], [-6.4, -4.6], [-4.8, 6]],
    water: [[[-15, 7], [-9.4, 5.6], [-8.4, 9]]], rail: [[13, -5.8], [-13, 1.9]], signal: [10.7, -3.5],
    hard: [1.25, 3.1], gold: 170, lives: 20, cat: { side: 'friend', waves: [9] },
    intro: 'Buttercup Vale. The first little kingdom I ever built. And now the mice have found it.',
    boss: { baron: 'Baron Nibbles himself. Mind your cheese.' }, won: 'The Vale is safe, and so is the cheese.', lost: 'The mice are having a picnic in the Vale.',
    waves: [
      { foes: '8 fluff' }, { foes: '9 fluff, 4 mouse' }, { foes: '20 ant', text: 'So many! Cannons and braziers like a crowd.' }, { foes: '8 mouse, 7 fluff', hp: 1.05 },
      { foes: '7 moth, 6 fluff', text: 'Moths! Only arrows, magic and frost reach them.' }, { foes: '3 toad, 8 fluff', hp: 1.1 }, { foes: '7 beetle, 6 mouse', hp: 1.05 },
      { foes: '26 ant, 9 mouse', hp: 1.25 }, { foes: '11 moth, 3 toad', hp: 1.25 }, { foes: '8 beetle, 12 fluff', hp: 1.35 }, { foes: '5 toad, 9 moth, 10 mouse', hp: 1.45 },
      { foes: '8 fluff, 1 baron, 8 mouse', hp: 1.35, title: 'Baron Nibbles', text: 'He came for the cheese in person.' }],
  },
  {
    id: 'dunes', label: 'Duneglass', biome: 'desert', icon: 'tornado', twist: 'Sandstorms move the road', text: 'The road is only sand. A storm can lay it somewhere else.',
    paths: [[[14, -4.6], [9.4, -4.4], [6.6, -1.4], [7, 2.8], [3.4, 4.6], [0.4, 1.8], [0.6, -2.6], [-3, -4.8], [-6, -2], [-6, 2.4], [-9.6, 4], [-14, 3.4]]],
    plots: [[9.4, -1.4], [4, -2.6], [4, 1.4], [9.6, 3.4], [2.8, -5.4], [-2, 0.2], [0, 5.2], [-3.4, -1.9], [-3.6, 3.4], [-8.6, 0.6], [-8.6, -3.6]],
    free: [[11.6, -6.7, 1.9], [8.6, -6.7, 1.8], [-11.5, 1.7, 1.5], [-3, -6.9, 1.4]], hard: [1.4, 2.7], gold: 210, lives: 18, storms: [4, 8, 11], cat: { side: 'foe', waves: [6, 10] },
    intro: 'Duneglass. I made it from the sand of a broken hourglass. It never did keep still.',
    boss: { scarab: 'The Scarab Queen. Her shell is tin, so use magic.' }, won: 'The Queen went back into the matchbox.', lost: 'The beetles have taken Duneglass.',
    waves: [
      { foes: '10 fluff' }, { foes: '9 mouse, 6 fluff' }, { foes: '6 beetle, 10 ant', hp: 1.1 }, { foes: '6 jam, 6 mouse', hp: 1.15, text: 'A storm is coming. Watch the road.' }, { foes: '10 moth, 5 fluff', hp: 1.25 },
      { foes: '3 nurse, 13 fluff', hp: 1.35 }, { foes: '9 beetle, 8 mouse', hp: 1.45 }, { foes: '9 wasp, 5 jam', hp: 1.5 }, { foes: '5 toad, 3 nurse, 8 fluff', hp: 1.7 }, { foes: '30 ant, 10 moth', hp: 1.9 },
      { foes: '10 beetle, 3 nurse, 8 mouse', hp: 2 }, { foes: '6 toad, 12 wasp', hp: 2.1 }, { foes: '10 beetle, 1 scarab, 10 mouse', hp: 1.7, title: 'The Scarab Queen', text: 'She wants the glass for her mirror.' }],
  },
  {
    id: 'frost', label: 'Frostholm', biome: 'snow', icon: 'snowflake', twist: 'Cold snaps freeze your towers', text: 'Two roads, and a cold that freezes every tower without a fire beside it.',
    paths: [[[14, 5.4], [8.6, 5], [5.4, 1.6], [1.4, 1.4], [-1.6, 4.4], [-5, 3], [-6.4, 0], [-10, -1.4], [-14, -1.2]], [[14, -4.6], [9, -4.8], [6, -2], [2, -2.4], [-0.6, -5], [-4.2, -3.8], [-6.4, 0], [-10, -1.4], [-14, -1.2]]],
    plots: [[8.4, 2], [8.2, -1.6], [5, 4.6], [3.6, -0.4], [4.6, -5.2], [-0.4, -1.2], [1.2, 4.6], [-2.6, 1.2], [-3, -1.2], [-8.2, 2], [-7.4, -4], [-4.6, 5.8]],
    free: [[11.8, -6.8, 1.6], [8.6, -6.9, 1.6], [-0.6, -7, 1.3], [-10.5, -3.3, 1.5]], hard: [1.02, 2.08], gold: 340, lives: 18, snaps: [3, 6, 9, 11, 13], cat: { side: 'foe', waves: [5, 10] },
    intro: 'Frostholm, by the attic window. It gets so very cold here. Keep a fire beside your towers.',
    boss: { empress: 'The Moth Empress! Her dust will put your towers to sleep.', king: 'The Rat King. This is the night we built all those towers for.' }, won: 'The Rat King has left the attic. All three kingdoms sleep.', lost: 'The attic belongs to the Rat King now.',
    waves: [
      { foes: '12 fluff' }, { foes: '10 mouse, 8 ant', hp: 1.1 }, { foes: '6 beetle, 8 fluff', hp: 1.2, text: 'A cold snap is coming. A brazier keeps its neighbours warm.' }, { foes: '10 moth, 6 mouse', hp: 1.3 }, { foes: '8 ghost, 6 fluff', hp: 1.4 },
      { foes: '4 toad, 3 nurse, 8 fluff', hp: 1.55 }, { foes: '8 moth, 1 empress', hp: 1.15, title: 'The Moth Empress', text: 'Drawn by the lamps.' }, { foes: '8 jam, 10 mouse', hp: 1.9 }, { foes: '12 beetle, 3 nurse', hp: 2 },
      { foes: '11 wasp, 6 ghost', hp: 2 }, { foes: '7 toad, 12 mouse', hp: 2.3 }, { foes: '36 ant, 10 beetle', hp: 2.5 }, { foes: '10 ghost, 12 wasp, 4 toad', hp: 2.6 },
      { foes: '10 beetle, 1 king, 3 nurse, 10 mouse', hp: 1.15, title: 'The Rat King', text: 'He brought everybody.' }],
  },
]
/** Dame Bramble, by wave. */
export const HERO = { every: 36, stay: 9, reach: 1.9, slam: (n: number) => 55 + n * 14, blow: (n: number) => 13 + n * 3.2, holds: 4 }
export const TRAIN = { every: 34, damage: (n: number) => 110 + n * 16 }
/** Metres a fire keeps its neighbours warm. */
export const WARM = 4.4
