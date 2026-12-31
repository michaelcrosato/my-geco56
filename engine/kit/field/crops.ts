// What grows on a field, in numbers: days, seasons, thirst, prices. How each looks stands in grow.ts.
import { check, fail, pickNamed, suggest, warn } from '../../core/errors'
import type { Tint } from '../../core/math'
import { say, texts } from '../../ui/lines'

export type FieldSeason = 'spring' | 'summer' | 'autumn' | 'winter'
/** The ready plants: days, seasons, harvest and prices of each on the page crops. */
export type CropName = 'carrot' | 'radish' | 'beet' | 'turnip' | 'potato' | 'onion' | 'leek' | 'lettuce' | 'cabbage' | 'kale' | 'tomato' | 'bean' | 'pea' | 'cucumber' | 'grape' | 'pepper' | 'eggplant' | 'blueberry' | 'strawberry' | 'pumpkin' | 'melon' | 'zucchini' | 'wheat' | 'maize' | 'sunflower' | 'tulip' | 'lavender' | 'poppy' | 'rose' | 'mint' | 'mushroom' | 'moonbell' | 'apple' | 'orange' | 'cherry'
export interface CropOptions {
  /** One of the ready plants, with its looks and numbers. Default: the key, if it is one of these names. */ like?: CropName
  /** What players read. */ label?: string
  /** One line about it, for shops and bags. */ text?: string
  /** Days from the seed to the harvest. Ready plants are quicker where g.days has seasons of less than seven days. */ days?: number
  /** It bears again after so many days; 0: a harvest is its end. */ again?: number
  /** When it grows. Default for a ready one: its own; all four for one of yours. */ seasons?: FieldSeason[]
  /** How fast it drinks its earth dry: 1 wants water every day, 0.5 every other day, 0 never. */ thirst?: number
  /** Pieces to a harvest: 3, or [2, 4]. Whoever never let it run dry gets a quarter more. */ gives?: number | [number, number]
  /** What one piece sells for. */ price?: number
  /** What the seeds for one square cost. */ seeds?: number
  /** Dies in the first night of frost. */ tender?: boolean
  /** Grows by night, not by day. */ moon?: boolean
  /** Colours it over: '#ffb0d0'. */ tint?: Tint
  /** Metres it is tall when ripe, if not as tall as the ready one. */ tall?: number
}
export interface Crop { id: string; look: CropName; label: string; text: string; days: number; again: number; seasons: readonly FieldSeason[]; thirst: number; gives: [number, number]; price: number; seeds: number; tender: boolean; moon: boolean; tint?: Tint; size: number; /** Its days were given by the game, which nobody changes. */ said: boolean }

export const ALL_SEASONS: readonly FieldSeason[] = ['spring', 'summer', 'autumn', 'winter']
const ALL = ALL_SEASONS
const S = (s: string) => ALL.filter((x) => s.includes(x[0] === 's' ? x.slice(0, 2) : x[0]))
/** Days, days until it bears again, seasons, thirst, pieces, price of one, price of seeds. */
const TABLE: Record<CropName, [number, number, readonly FieldSeason[], number, [number, number], number, number]> = {
  radish: [2, 0, S('sp a'), 1, [4, 4], 4, 6], carrot: [3, 0, S('sp a'), 0.8, [4, 4], 7, 12], lettuce: [3, 0, S('sp su'), 1, [1, 1], 34, 14], pea: [4, 2, S('sp'), 0.9, [3, 5], 7, 24], onion: [4, 0, S('sp su'), 0.6, [4, 4], 9, 16], tulip: [4, 0, S('sp'), 0.6, [4, 4], 10, 18], potato: [5, 0, S('sp su'), 0.6, [4, 6], 10, 20], strawberry: [5, 2, S('sp su'), 1, [4, 6], 8, 40], cabbage: [6, 0, S('sp a'), 0.8, [1, 1], 86, 32], cherry: [9, 4, S('sp su'), 0.3, [5, 8], 11, 140], rose: [6, 3, S('sp su'), 0.7, [2, 3], 24, 60], mint: [3, 2, S('sp su a'), 0.8, [3, 4], 6, 18],
  tomato: [4, 2, S('su'), 1, [3, 5], 11, 36], bean: [4, 2, S('su'), 0.8, [4, 6], 7, 30], cucumber: [4, 2, S('su'), 1, [2, 4], 12, 30], pepper: [4, 2, S('su'), 0.8, [3, 5], 12, 38], zucchini: [4, 2, S('su'), 1, [1, 3], 16, 30], melon: [6, 0, S('su'), 0.9, [2, 2], 60, 54], maize: [6, 0, S('su a'), 0.8, [4, 4], 16, 30], sunflower: [6, 0, S('su a'), 0.5, [1, 1], 80, 34], blueberry: [4, 2, S('su'), 0.5, [6, 9], 7, 64], lavender: [4, 2, S('su'), 0.2, [4, 4], 11, 40], poppy: [4, 0, S('su'), 0.4, [4, 4], 10, 18], orange: [10, 4, S('a w'), 0.3, [4, 6], 17, 150],
  eggplant: [5, 2, S('su a'), 0.9, [2, 3], 15, 36], pumpkin: [6, 0, S('a'), 0.8, [1, 1], 130, 60], grape: [4, 2, S('a'), 0.5, [2, 4], 22, 70], beet: [4, 0, S('a'), 0.7, [4, 4], 11, 18], turnip: [3, 0, S('a w'), 0.6, [4, 4], 8, 13], leek: [5, 0, S('a w'), 0.6, [4, 4], 13, 22], wheat: [4, 0, S('sp su a'), 0.3, [6, 9], 3, 8], apple: [9, 4, S('su a'), 0.3, [4, 7], 15, 140], kale: [4, 2, S('a w'), 0.6, [2, 3], 13, 28], mushroom: [4, 2, S('a w'), 0.8, [4, 6], 7, 36], moonbell: [6, 0, ALL, 0.5, [4, 4], 30, 50],
}
/** They stay for years, and may take more than their first season to bear. */ const TREES = new Set<CropName>(['apple', 'orange', 'cherry'])
const TENDER = new Set<CropName>(['tomato', 'bean', 'cucumber', 'pepper', 'eggplant', 'melon', 'zucchini', 'maize', 'sunflower', 'poppy', 'strawberry', 'pumpkin', 'tulip'])
/** One piece, and several of them. */
const NAMES = texts({ /* something that grows in a garden, on cards and in counts, max 14 */
  carrot: 'Carrot', radish: 'Radish', beet: 'Beetroot', turnip: 'Turnip', potato: 'Potato', onion: 'Onion', leek: 'Leek', lettuce: 'Lettuce', cabbage: 'Cabbage', kale: 'Kale', tomato: 'Tomato', bean: 'Beans', pea: 'Peas', cucumber: 'Cucumber', grape: 'Grapes', pepper: 'Pepper', eggplant: 'Aubergine', blueberry: 'Blueberries', strawberry: 'Strawberry', pumpkin: 'Pumpkin', melon: 'Melon', zucchini: 'Courgette', wheat: 'Wheat', maize: 'Maize', sunflower: 'Sunflower', tulip: 'Tulip', lavender: 'Lavender', poppy: 'Poppy', rose: 'Rose', mint: 'Mint', mushroom: 'Mushroom', moonbell: 'Moonbell', apple: 'Apple', orange: 'Orange', cherry: 'Cherries',
})
export const CROP_NAMES = Object.keys(TABLE) as CropName[]

/** How many of its seasons follow each other: a carrot of spring and autumn has one at a time. */
export function inARow(seasons: readonly FieldSeason[]): number { let most = 0, n = 0; for (const s of [...ALL, ...ALL]) { n = seasons.includes(s) ? n + 1 : 0; most = Math.max(most, n) } return Math.min(4, most) }
/**
 * Fits the plants to seasons of so many days: what is sown in the first days of its season has to bear in it. The ready ones are made for seven, in shorter ones they hurry as much;
 * what the game said itself stays, and it is told where that cannot work.
 */
export function paced(crops: Map<string, Crop>, length: number) {
  for (const c of crops.values()) {
    const most = Math.max(1, length * inARow(c.seasons) - 1), tree = TREES.has(c.look); if (c.said) { if (c.days > most + 1 && !tree) warn(`g.field(): ${c.id} takes ${c.days} days and has only ${most + 1} in a row to grow in (${c.seasons.join(', ')}): it rests before it bears, until its season comes again.`, `Give it fewer days, crops: { ${c.id}: { days: ${Math.max(1, Math.round(most * 0.8))} } }, or longer seasons: g.days({ length: ${Math.ceil(c.days / inARow(c.seasons)) + 2} }).`); continue }
    if (length >= 7) continue; const k = length / 7; c.again &&= Math.max(1, Math.round(c.again * k)); c.days = Math.max(1, Math.min(Math.round(c.days * k), tree ? Infinity : most))
  }
}
/** The crops of a field, with what the game changes about them. */
export function readCrops(said: CropName[] | Record<string, CropOptions | true> | undefined, where: string): Map<string, Crop> {
  const out = new Map<string, Crop>(), all: [string, CropOptions][] = !said ? CROP_NAMES.map((n) => [n, {}]) : Array.isArray(said) ? said.map((n) => [n, {}]) : Object.entries(said).map(([k, v]) => [k, v === true ? {} : v]); if (!all.length) fail(`${where}: crops is empty.`, `Name some: crops: ['carrot', 'tomato'], or leave it out for all of them.`)
  for (const [id, o] of all) {
    check(o, 'CropOptions', `${where} → crops.${id}`); const like = o.like ?? (id in TABLE ? id as CropName : undefined); if (!like) fail(`${where}: there is no ready plant called "${id}".`, `${suggest(id, CROP_NAMES)} Or say what it looks like: ${id}: { like: 'tomato', days: 5 }.`.trim())
    pickNamed(TABLE, like, 'crop', where); const [days, again, seasons, thirst, gives, price, seeds] = TABLE[like], mine = like !== id, g = o.gives ?? gives, d = o.days ?? days
    if (!(d > 0)) fail(`${where}: crops.${id} ripens in ${d} days.`, 'Give it more than 0: days: 4.')
    for (const s of o.seasons ?? []) pickNamed({ spring: 1, summer: 1, autumn: 1, winter: 1 }, s, 'season', `${where} → crops.${id}`)
    out.set(id, { id, look: like, label: o.label ?? (mine ? id[0].toUpperCase() + id.slice(1).replace(/_/g, ' ') : say(NAMES[like])), text: o.text ?? '', days: d, again: o.again ?? (o.days && again ? Math.max(1, Math.round(d * again / days)) : again), seasons: o.seasons ?? (mine ? ALL : seasons), thirst: o.thirst ?? thirst, gives: typeof g === 'number' ? [g, g] : g, price: o.price ?? price, seeds: o.seeds ?? seeds, tender: o.tender ?? (!mine && TENDER.has(like)), moon: o.moon ?? like === 'moonbell', tint: o.tint, size: o.tall ?? 0, said: o.days !== undefined })
  } return out
}
