// Every number and word of a town: what can be built, what it makes, takes, needs and brings, in three families that share their rules.
import { fail, suggest } from '../../core/errors'
import { shown, t } from '../../ui/lines'
import type { Season } from './sim'

export type TownFamily = 'village' | 'city' | 'colony'
export type TownGroup = 'ground' | 'homes' | 'food' | 'work' | 'town' | 'nature' | 'great'
export interface TownGoodOptions {
  label?: string
  icon?: string
  /** What one brings when it is shipped away. */ price?: number
  /** People eat it. */ food?: boolean
}
export interface TownStageOptions {
  /** Price of this step. */ cost?: number
  goods?: Record<string, number>
  /** What is being built, in a few words. */ text?: string
}
export interface TownKindOptions {
  /** Starts from another kind and changes only what you say: { like: 'bakery', label: 'Pizzeria', cost: 80 }. */ like?: string
  label?: string
  /** One line of what it is good for. */ text?: string
  icon?: string
  /** Where it lies in the tools. */ group?: TownGroup
  cost?: number
  /** Goods it is built from: { wood: 6 }. */ goods?: Record<string, number>
  /** Cells wide and deep, 1 to 3. */ size?: [number, number]
  /** How it is laid: one at a time, a line (roads, walls, pipes) or a rectangle (fields, homes, trees). */ lay?: 'one' | 'line' | 'area'
  /** Ground it needs beside it: water (a shore), rock or trees. */ near?: 'water' | 'rock' | 'trees'
  /** What it makes in a day when everybody is at work: { bread: 24 }. */ makes?: Record<string, number>
  /** What it uses up for that in a day. */ takes?: Record<string, number>
  /** What its work lives on: the fields around it, trees or water. The fewer there are, the less it makes. */ from?: 'fields' | 'trees' | 'water' | 'rock'
  /** Room for goods of all kinds. */ stores?: number
  /** Goods people within reach can buy here: 'food' for all that is eaten, or names. */ sells?: string[]
  /** How many work here. */ workers?: number
  /** Money it costs in a day. */ upkeep?: number
  /** What it does for homes within reach: 'water', 'school', 'health', 'fun', 'safety', 'power', 'culture', or a word of your own that homes need. */ serves?: string
  /** Steps along the road it reaches; for walls, pipes and parks cells around it. */ reach?: number
  /** Joy it gives homes near it, below 0 for noise and smoke. */ joy?: number
  /** People who can live here, stage by stage. This makes it a home that grows by itself. */ homes?: number[]
  /** Money each of them pays in a day, stage by stage. */ taxes?: number[]
  /** What a home needs to reach each stage: 'road', a good, 'food' or 'food:2' (two sorts), a service, 'joy:60'. */ needs?: string[][]
  /** Ships or trains leave from here with what is left over. */ trade?: boolean
  /** Holds back high water. */ dam?: boolean
  /** Carries a service along the line, such as 'water': whatever lies beside it has it, if the line begins at a building that serves it. */ carries?: string
  /** People the town must have had before it can be built. */ opens?: number
  /** How many there may be. */ most?: number
  /** Seconds until it stands. */ seconds?: number
  /** Further steps the player pays for. The last one of a landmark wins the game. */ stages?: TownStageOptions[]
  /** Finishing it wins. */ landmark?: boolean
  /** What it looks like: a library name, a g.model, or a function of the stage. Default: the model of the kind it is like. About 2 m to a cell, front towards -Z. */ model?: any
  /** false: not in the tools, but build() can still set it. */ tool?: boolean
}
export interface TownKind extends TownKindOptions { id: string; label: string; text: string; icon: string; group: TownGroup; cost: number; size: [number, number]; lay: 'one' | 'line' | 'area'; look: string; seconds: number; opens: number }
export interface TownGood { id: string; label: string; icon: string; price: number; food: boolean }

const english = () => /^en\b/.test(t.lang)
/** A building or a good in the middle of a sentence: 'mill', 'a mill' as English has it. Any other language gets the name as it stands in the table, and builds the sentence round it. */
export const low = (s: string) => english() ? shown(s).toLowerCase() : shown(s), an = (s: string) => { const w = low(s); return english() ? `${/^[aeiou]/.test(w) ? 'an' : 'a'} ${w}` : w }, An = (s: string) => { const w = an(s); return w.charAt(0).toUpperCase() + w.slice(1) }

const K = (group: TownGroup, icon: string, label: string, text: string, cost: number, o: TownKindOptions = {}): TownKindOptions => ({ group, icon, label, text, cost, ...o })
const VILLAGE: Record<string, TownKindOptions> = { /* a building of a village, on a small card, or what it does */
  road: K('ground', 'road', t`Road`, t`Everybody and everything travels on it. Crosses water on a bridge.`, 2, { lay: 'line' }),
  wall: K('ground', 'brick_wall', t`Dike`, t`Holds back high water. Lay it between the water and what you love.`, 5, { lay: 'line', goods: { stone: 1 }, dam: true, opens: 18 }),
  home: K('homes', 'house', t`Homes`, t`People move in and pay taxes. It grows by itself as long as it has what it needs.`, 24, { lay: 'area', goods: { wood: 3 }, homes: [3, 5, 8, 12], taxes: [2.2, 2.7, 3.2, 3.8], needs: [['road', 'food'], ['water'], ['food:2', 'fun', 'tools'], ['school', 'health', 'joy:62']] }),
  fish: K('food', 'fish', t`Fishing hut`, t`Fish for the table. Too many huts beside each other share the same water.`, 50, { near: 'water', goods: { wood: 5 }, makes: { fish: 15 }, from: 'water', workers: 2, upkeep: 3 }),
  farm: K('food', 'family_house', t`Farm`, t`Works the fields within 5 cells. The harvest is best in autumn, winter gives nothing.`, 65, { size: [2, 2], goods: { wood: 8 }, makes: { grain: 34 }, from: 'fields', workers: 3, upkeep: 4, reach: 5, opens: 9 }),
  field: K('food', 'wheat', t`Field`, t`Belongs to the nearest farm. Dark green ground bears most.`, 3, { lay: 'area', opens: 9 }),
  mill: K('food', 'windmill', t`Mill`, t`Grinds grain into flour. Its sails are loved.`, 90, { goods: { wood: 10, stone: 4 }, takes: { grain: 26 }, makes: { flour: 26 }, workers: 2, upkeep: 5, joy: 3, reach: 3, opens: 16 }),
  bakery: K('food', 'bread', t`Bakery`, t`Two loaves from every sack of flour.`, 90, { goods: { wood: 8, stone: 6 }, takes: { flour: 15 }, makes: { bread: 30 }, workers: 2, upkeep: 5, opens: 16 }),
  wood: K('work', 'wood_axe', t`Woodcutter`, t`Fells and plants the trees within 4 cells.`, 45, { near: 'trees', makes: { wood: 13 }, from: 'trees', workers: 2, upkeep: 2, joy: -2, reach: 4 }),
  stone: K('work', 'stone_pile', t`Quarry`, t`Breaks stone. Has to stand beside grey rock.`, 70, { near: 'rock', goods: { wood: 8 }, makes: { stone: 10 }, from: 'rock', workers: 3, upkeep: 4, joy: -5, reach: 3, opens: 12 }),
  workshop: K('work', 'anvil', t`Workshop`, t`Makes wares from wood. Houses want them, ships pay well for them.`, 110, { goods: { wood: 10, stone: 8 }, takes: { wood: 8 }, makes: { tools: 10 }, workers: 4, upkeep: 6, joy: -4, reach: 3, opens: 26 }),
  store: K('work', 'warehouse', t`Storehouse`, t`Keeps 160 goods and sends its carts for them.`, 60, { size: [2, 1], goods: { wood: 10 }, stores: 160, workers: 1, upkeep: 2, opens: 12 }),
  harbour: K('work', 'anchor', t`Harbour`, t`A ship a day buys what your stores can spare.`, 170, { size: [2, 2], near: 'water', goods: { wood: 22, stone: 10 }, stores: 80, trade: true, workers: 4, upkeep: 8, opens: 38 }),
  station: K('work', 'train', t`Coach station`, t`Coaches bring people quicker and buy what is spare.`, 240, { size: [2, 2], goods: { wood: 18, stone: 22, tools: 6 }, trade: true, stores: 60, workers: 3, upkeep: 10, opens: 70 }),
  well: K('town', 'well', t`Well`, t`Clean water within 7 steps.`, 30, { goods: { stone: 2 }, serves: 'water', reach: 7, upkeep: 1 }),
  market: K('town', 'market', t`Market`, t`Homes within 12 steps buy food and wares here.`, 80, { size: [2, 1], goods: { wood: 10 }, sells: ['food', 'tools'], stores: 60, workers: 2, upkeep: 4, reach: 12, joy: 2, opens: 14 }),
  shop: K('town', 'shop', t`Shop`, t`Sells food and wares and pays rent.`, 100, { goods: { wood: 8, stone: 6 }, sells: ['food', 'tools'], stores: 30, workers: 2, upkeep: -6, reach: 7, joy: 2, opens: 34 }),
  tavern: K('town', 'beer', t`Tavern`, t`Music and stories within 11 steps.`, 95, { goods: { wood: 12, stone: 4 }, serves: 'fun', workers: 2, upkeep: 5, reach: 11, opens: 22 }),
  fire: K('town', 'fire_truck', t`Fire watch`, t`Its cart puts out fires within 14 steps.`, 110, { goods: { wood: 10, stone: 8 }, serves: 'safety', workers: 2, upkeep: 6, reach: 14, opens: 28 }),
  school: K('town', 'school', t`School`, t`Children within 13 steps learn here.`, 150, { size: [2, 1], goods: { wood: 14, stone: 14 }, serves: 'school', workers: 2, upkeep: 9, reach: 13, opens: 44 }),
  doctor: K('town', 'doctor', t`Doctor`, t`Looks after everybody within 13 steps.`, 150, { goods: { wood: 10, stone: 14, tools: 2 }, serves: 'health', workers: 2, upkeep: 9, reach: 13, opens: 50 }),
  theatre: K('town', 'drama_masks', t`Theatre`, t`The whole quarter is proud of it.`, 240, { size: [2, 2], goods: { wood: 24, stone: 26, tools: 4 }, serves: 'fun', workers: 3, upkeep: 12, reach: 18, joy: 6, opens: 75 }),
  tree: K('nature', 'tree', t`Trees`, t`Joy for the homes beside them, and wood in time.`, 3, { lay: 'area' }),
  park: K('nature', 'park_bench', t`Park`, t`Benches, flowers and a fountain: joy within 4 cells.`, 40, { goods: { stone: 2 }, joy: 8, reach: 4, upkeep: 2, opens: 10 }),
  power: K('nature', 'lantern', t`Lamplighter`, t`Lamps and warm windows along the streets: joy within 6 cells.`, 70, { goods: { wood: 4, stone: 4, tools: 1 }, joy: 6, reach: 6, workers: 1, upkeep: 3, opens: 32 }),
  lighthouse: K('great', 'lighthouse', t`Lighthouse`, t`Every ship on the coast will know your name.`, 320, { size: [2, 2], near: 'water', goods: { stone: 40, wood: 20 }, landmark: true, most: 1, joy: 8, reach: 8, opens: 80, seconds: 22, stages: [{ cost: 420, goods: { stone: 50, tools: 10 }, text: t`The white tower` }, { cost: 560, goods: { stone: 40, tools: 25 }, text: t`The great lamp` }] }),
  cathedral: K('great', 'church', t`Cathedral`, t`Bells that are heard in three valleys.`, 380, { size: [2, 3], goods: { stone: 60, wood: 20 }, landmark: true, most: 1, joy: 10, reach: 8, opens: 95, seconds: 22, stages: [{ cost: 480, goods: { stone: 70, wood: 40 }, text: t`Nave and roof` }, { cost: 640, goods: { stone: 60, tools: 25 }, text: t`Two spires` }] }),
  castle: K('great', 'castle', t`Castle`, t`A crown for the hill.`, 420, { size: [3, 3], goods: { stone: 80, wood: 30 }, landmark: true, most: 1, joy: 8, reach: 10, opens: 110, seconds: 24, stages: [{ cost: 520, goods: { stone: 90, tools: 10 }, text: t`Walls and gate` }, { cost: 700, goods: { stone: 80, tools: 30 }, text: t`The keep` }] }),
  hall: K('town', 'flag', t`Town hall`, t`The first house of the town. Keeps goods, and homes within 9 steps buy food here.`, 0, { size: [2, 2], sells: ['food', 'tools'], stores: 160, reach: 9, joy: 3, most: 1, tool: false }),
}
const CITY: Record<string, TownKindOptions> = { /* a building of a city, on a small card, or what it does */
  road: { label: t`Street`, text: t`Everybody and everything travels on it. Crosses water on a bridge.` }, wall: { label: t`Flood wall` },
  home: { label: t`Homes`, icon: 'buildings', needs: [['road', 'food'], ['water', 'power'], ['food:2', 'fun', 'tools'], ['school', 'health', 'joy:62']] },
  fish: { label: t`Fish farm`, icon: 'fish' }, farm: { label: t`Glasshouses`, icon: 'greenhouse', text: t`Works the beds within 5 cells. Winter gives nothing.` }, field: { label: t`Beds`, icon: 'plant' }, mill: { label: t`Food plant`, icon: 'factory', text: t`Turns the harvest into flour.`, joy: -3 }, bakery: { label: t`Bakery` },
  wood: { label: t`Timber yard` }, stone: { label: t`Quarry` }, workshop: { label: t`Factory`, icon: 'factory', text: t`Makes wares from timber. Homes want them, ships pay well for them.` }, store: { label: t`Warehouse` }, harbour: { label: t`Port` }, station: { label: t`Railway station`, text: t`Trains bring people quicker and buy what is spare.` },
  well: { label: t`Water tower`, icon: 'water_drop', reach: 8, cost: 45 }, market: { label: t`Supermarket`, icon: 'shopping_cart' }, shop: { label: t`Corner shop` }, tavern: { label: t`Café`, icon: 'coffee' }, fire: { label: t`Fire station` }, doctor: { label: t`Clinic`, icon: 'first_aid' }, theatre: { label: t`Theatre` },
  power: K('work', 'power', t`Power station`, t`Electricity within 14 steps.`, 90, { size: [2, 1], goods: { stone: 6 }, serves: 'power', reach: 14, workers: 2, upkeep: 6, joy: -5, opens: 10 }),
  lighthouse: K('great', 'crane_tower', t`Sky tower`, t`The tallest house for a hundred miles.`, 420, { near: undefined, size: [2, 2], goods: { stone: 50, wood: 20 }, landmark: true, most: 1, joy: 6, reach: 8, opens: 80, seconds: 22, stages: [{ cost: 520, goods: { stone: 60, tools: 15 }, text: t`Forty floors` }, { cost: 700, goods: { stone: 40, tools: 35 }, text: t`The crown of light` }] }),
  cathedral: { label: t`Museum`, icon: 'greek_temple', text: t`Everything worth remembering, under one roof.`, stages: [{ cost: 480, goods: { stone: 70, wood: 40 }, text: t`The great halls` }, { cost: 640, goods: { stone: 60, tools: 25 }, text: t`The glass dome` }] },
  castle: { label: t`Stadium`, icon: 'football', text: t`Thirty thousand voices.`, stages: [{ cost: 520, goods: { stone: 90, tools: 10 }, text: t`The stands` }, { cost: 700, goods: { stone: 80, tools: 30 }, text: t`Roof and floodlights` }] },
  hall: { label: t`City hall` },
}
const COLONY: Record<string, TownKindOptions> = { /* a building of a settlement on another planet, on a small card, or what it does */
  road: { label: t`Track`, text: t`Rovers and people travel on it. Crosses gaps on a bridge.` }, wall: { label: t`Dust wall`, text: t`Holds back whatever rises from the lowlands.` },
  pipe: K('ground', 'pipes', t`Pipe`, t`Carries water from a pump to whatever lies beside it.`, 3, { lay: 'line', carries: 'water', reach: 2, opens: 8 }),
  home: { label: t`Habitats`, icon: 'habitat_dome', needs: [['road', 'food'], ['water', 'power'], ['food:2', 'fun', 'tools'], ['school', 'health', 'joy:62']] },
  fish: { label: t`Algae farm`, icon: 'fish_eggs', text: t`Algae from the pools: not pretty, but it feeds.` }, farm: { label: t`Bio dome`, icon: 'greenhouse', text: t`Tends the beds within 5 cells. They sleep in the cold season.` }, field: { label: t`Beds`, icon: 'plant' }, mill: { label: t`Processor`, icon: 'gears', text: t`Presses greens into paste.`, joy: -1 }, bakery: { label: t`Kitchen`, icon: 'cooking_pot', text: t`Two meals from every tube of paste.` },
  wood: { label: t`Fibre harvester`, text: t`Cuts and plants the growths within 4 cells.` }, stone: { label: t`Ore drill`, icon: 'mining' }, workshop: { label: t`Fabricator`, icon: 'robot', text: t`Prints parts from fibre.` }, store: { label: t`Depot` }, harbour: { label: t`Sea dock`, text: t`A hover ship a day buys what your depots can spare.` }, station: { label: t`Landing pad`, icon: 'rocket', text: t`Shuttles bring people quicker and buy what is spare.` },
  well: { label: t`Water pump`, icon: 'water_drop', reach: 6, cost: 40 }, market: { label: t`Commissary` }, shop: { label: t`Outfitter` }, tavern: { label: t`Lounge`, icon: 'coffee' }, fire: { label: t`Rescue post` }, school: { label: t`Academy` }, doctor: { label: t`Med bay`, icon: 'first_aid' }, theatre: { label: t`Holo theatre` }, tree: { label: t`Growths`, icon: 'crystal_growth', text: t`Glowing company for the homes beside them, and fibre in time.` }, park: { label: t`Garden dome`, text: t`A piece of home under glass: joy within 4 cells.` },
  power: K('work', 'solar_power', t`Solar field`, t`Power within 14 steps.`, 90, { size: [2, 1], goods: { stone: 6 }, serves: 'power', reach: 14, workers: 1, upkeep: 4, opens: 10 }),
  lighthouse: K('great', 'radar_dish', t`Star beacon`, t`Home will hear you.`, 340, { near: undefined, size: [2, 2], goods: { stone: 40, wood: 20 }, landmark: true, most: 1, joy: 8, reach: 8, opens: 80, seconds: 22, stages: [{ cost: 420, goods: { stone: 50, tools: 10 }, text: t`The mast` }, { cost: 560, goods: { stone: 40, tools: 25 }, text: t`The great dish` }] }),
  cathedral: { label: t`Biosphere`, icon: 'habitat_dome', text: t`The first forest of a new world.`, stages: [{ cost: 480, goods: { stone: 70, wood: 40 }, text: t`The great dome` }, { cost: 640, goods: { stone: 60, tools: 25 }, text: t`The first forest` }] },
  castle: { label: t`Star gate`, icon: 'portal', text: t`The way is open in both directions.`, stages: [{ cost: 520, goods: { stone: 90, tools: 10 }, text: t`The ring` }, { cost: 700, goods: { stone: 80, tools: 30 }, text: t`The light within` }] },
  hall: { label: t`Lander`, icon: 'rocket', text: t`The ship you came with. Keeps goods, and homes within 9 steps eat here.` },
}
const FAMILIES: Record<TownFamily, Record<string, TownKindOptions>> = { village: {}, city: CITY, colony: COLONY }
const GOODS: Record<string, Required<TownGoodOptions>> = { /* goods that a town makes and uses */
  wood: { label: t`Wood`, icon: 'wood_pile', price: 2, food: false }, stone: { label: t`Stone`, icon: 'stone_block', price: 3, food: false }, fish: { label: t`Fish`, icon: 'fish', price: 2, food: true }, grain: { label: t`Grain`, icon: 'wheat', price: 1, food: false },
  flour: { label: t`Flour`, icon: 'flour', price: 2, food: false }, bread: { label: t`Bread`, icon: 'bread', price: 2.5, food: true }, tools: { label: t`Wares`, icon: 'toolbox', price: 8, food: false },
}
const GOOD_WORDS: Record<TownFamily, Record<string, TownGoodOptions>> = { /* goods that a town makes and uses */ village: {}, city: { wood: { label: t`Timber` } }, colony: { wood: { label: t`Fibre`, icon: 'leaf' }, stone: { label: t`Ore`, icon: 'ore' }, fish: { label: t`Algae`, icon: 'fish_eggs' }, grain: { label: t`Greens`, icon: 'plant' }, flour: { label: t`Paste`, icon: 'paint_bucket' }, bread: { label: t`Meals`, icon: 'cooking_pot' }, tools: { label: t`Parts`, icon: 'gears' } } }
/** What a service is called where a home has it, and where it is missing, and its picture. */
export const SERVICES: Record<string, { label: string; lack: string; icon: string }> = { /* what the people of a town want near their homes, or that it is missing */
  water: { label: t`Water`, lack: t`No clean water`, icon: 'water_drop' }, school: { label: t`A school`, lack: t`No school near`, icon: 'school' }, health: { label: t`A doctor`, lack: t`No doctor near`, icon: 'doctor' }, fun: { label: t`Somewhere to go in the evening`, lack: t`Nowhere to go in the evening`, icon: 'beer' },
  safety: { label: t`A fire watch`, lack: t`No fire watch near`, icon: 'fire_truck' }, power: { label: t`Electricity`, lack: t`No electricity`, icon: 'power' }, culture: { label: t`Culture`, lack: t`No culture`, icon: 'drama_masks' },
}
export const SEASONS: Record<Season, string> = { spring: t`Spring` /* the season */, summer: t`Summer`, autumn: t`Autumn`, winter: t`Winter` }
export const GROUPS: { id: TownGroup; label: string; icon: string }[] = [ /* a tab: buildings of one sort, max 9 */ { id: 'ground', label: t`Ways`, icon: 'road' }, { id: 'homes', label: t`Homes`, icon: 'house' }, { id: 'food', label: t`Food`, icon: 'wheat' }, { id: 'work', label: t`Work`, icon: 'hammer' }, { id: 'town', label: t`Town`, icon: 'market' }, { id: 'nature', label: t`Green`, icon: 'tree' }, { id: 'great', label: t`Great`, icon: 'crown' }]

/** The whole table of a town: the ready kinds of its family with the game's own changes. */
export function readKinds(family: TownFamily, own: Record<string, TownKindOptions | false> = {}): Record<string, TownKind> {
  const base: Record<string, TownKindOptions> = {}; for (const id in VILLAGE) base[id] = { ...VILLAGE[id], ...FAMILIES[family][id] }; for (const id in FAMILIES[family]) base[id] ??= FAMILIES[family][id]
  const out: Record<string, TownKind> = {}, looks: Record<string, string> = {}; for (const id in base) looks[id] = id
  for (const [id, o] of Object.entries(own)) {
    if (o === false) { if (!base[id]) fail(`g.town kinds.${id}: there is no such kind to leave out.`, suggest(id, Object.keys(base)) || `There are: ${Object.keys(base).join(', ')}.`); if (id === 'road' || id === 'hall') fail(`g.town kinds.${id} cannot be left out.`, 'A town starts with its hall and grows along its roads. Change them instead: { hall: { label: … } }.'); delete base[id]; continue }
    if (o.like && !base[o.like]) fail(`g.town kinds.${id}: there is nothing called "${o.like}".`, suggest(o.like, Object.keys(base)) || `There are: ${Object.keys(base).join(', ')}.`)
    const from = o.like ?? (base[id] ? id : undefined); if (!from && !o.model) fail(`g.town kinds.${id} has no model.`, `Give it one, or start from a ready kind: ${id}: { like: 'shop', label: '…' }. Ready kinds: ${Object.keys(base).join(', ')}.`)
    const { like, ...rest } = o; base[id] = { ...(from ? base[from] : {}), ...rest }; looks[id] = from ? looks[from] ?? from : id
  }
  for (const [id, k] of Object.entries(base)) {
    const size = k.size ?? [1, 1]; if (!(size[0] >= 1 && size[0] <= 3 && size[1] >= 1 && size[1] <= 3)) fail(`g.town kinds.${id}: size [${size}] is out of range.`, 'Give cells wide and deep, 1 to 3: size: [2, 1].')
    out[id] = { ...k, id, label: k.label ?? id[0].toUpperCase() + id.slice(1).replace(/_/g, ' '), text: k.text ?? '', icon: k.icon ?? 'house', group: k.group ?? 'town', cost: k.cost ?? 50, size: [size[0], size[1]], lay: k.lay ?? 'one', look: looks[id], seconds: k.seconds ?? (k.lay === 'line' ? 0 : 5 + size[0] * size[1] * 2), opens: k.opens ?? 0 }
  }
  return out
}
export function readGoods(family: TownFamily, own: Record<string, TownGoodOptions> = {}): Record<string, TownGood> {
  const out: Record<string, TownGood> = {}; for (const id of new Set([...Object.keys(GOODS), ...Object.keys(own)])) out[id] = Object.assign({ id, label: id[0].toUpperCase() + id.slice(1), icon: 'package', price: 2, food: false }, GOODS[id], GOOD_WORDS[family][id], own[id])
  return out
}
/** Whoever writes a good's name wrong hears about it. */
export function proof(kinds: Record<string, TownKind>, goods: Record<string, TownGood>) {
  const services = new Set([...Object.keys(SERVICES), ...Object.values(kinds).map((k) => k.serves ?? '')]), known = (id: string, n: string, where: string) => { if (!goods[n]) fail(`g.town kinds.${id}.${where}: there is no good called "${n}".`, suggest(n, Object.keys(goods)) || `Add it: goods: { ${n}: { label: '…', price: 3 } }.`) }
  for (const [id, k] of Object.entries(kinds)) {
    for (const w of ['makes', 'takes', 'goods'] as const) for (const n in k[w]) known(id, n, w); for (const s of k.stages ?? []) for (const n in s.goods) known(id, n, 'stages'); for (const n of k.sells ?? []) if (n !== 'food') known(id, n, 'sells')
    for (const l of k.needs ?? []) for (const n of l) { const w = n.split(':')[0]; if (w === 'road' || w === 'food' || w === 'joy' || goods[w]) continue; if (!services.has(w)) fail(`g.town kinds.${id}.needs: nothing gives "${n}".`, suggest(w, [...services, ...Object.keys(goods), 'food', 'road', 'joy']) || `Add a kind with serves: '${w}'.`) }
    if (k.homes && (k.needs?.length ?? 0) < k.homes.length) fail(`g.town kinds.${id}: ${k.homes.length} stages of homes, but needs for ${k.needs?.length ?? 0}.`, `Give needs for each stage: needs: [['road', 'food'], ['water'], …].`)
  }
}
