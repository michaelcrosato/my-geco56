// Every number and word of a town: what can be built, what it makes, takes, needs and brings, in three families that share their rules.
import { fail, suggest } from '../../core/errors'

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

const K = (group: TownGroup, icon: string, label: string, text: string, cost: number, o: TownKindOptions = {}): TownKindOptions => ({ group, icon, label, text, cost, ...o })
const VILLAGE: Record<string, TownKindOptions> = {
  road: K('ground', 'road', 'Road', 'Everybody and everything travels on it. Crosses water on a bridge.', 2, { lay: 'line' }),
  wall: K('ground', 'brick_wall', 'Dike', 'Holds back high water. Lay it between the water and what you love.', 5, { lay: 'line', goods: { stone: 1 }, dam: true, opens: 18 }),
  home: K('homes', 'house', 'Homes', 'People move in and pay taxes. It grows by itself as long as it has what it needs.', 24, { lay: 'area', goods: { wood: 3 }, homes: [3, 5, 8, 12], taxes: [2.2, 2.7, 3.2, 3.8], needs: [['road', 'food'], ['water'], ['food:2', 'fun', 'tools'], ['school', 'health', 'joy:62']] }),
  fish: K('food', 'fish', 'Fishing hut', 'Fish for the table. Too many huts beside each other share the same water.', 50, { near: 'water', goods: { wood: 5 }, makes: { fish: 15 }, from: 'water', workers: 2, upkeep: 3 }),
  farm: K('food', 'family_house', 'Farm', 'Works the fields within 5 cells. The harvest is best in autumn, winter gives nothing.', 65, { size: [2, 2], goods: { wood: 8 }, makes: { grain: 34 }, from: 'fields', workers: 3, upkeep: 4, reach: 5, opens: 9 }),
  field: K('food', 'wheat', 'Field', 'Belongs to the nearest farm. Dark green ground bears most.', 3, { lay: 'area', opens: 9 }),
  mill: K('food', 'windmill', 'Mill', 'Grinds grain into flour. Its sails are loved.', 90, { goods: { wood: 10, stone: 4 }, takes: { grain: 26 }, makes: { flour: 26 }, workers: 2, upkeep: 5, joy: 3, reach: 3, opens: 16 }),
  bakery: K('food', 'bread', 'Bakery', 'Two loaves from every sack of flour.', 90, { goods: { wood: 8, stone: 6 }, takes: { flour: 15 }, makes: { bread: 30 }, workers: 2, upkeep: 5, opens: 16 }),
  wood: K('work', 'wood_axe', 'Woodcutter', 'Fells and plants the trees within 4 cells.', 45, { near: 'trees', makes: { wood: 13 }, from: 'trees', workers: 2, upkeep: 2, joy: -2, reach: 4 }),
  stone: K('work', 'stone_pile', 'Quarry', 'Breaks stone. Has to stand beside grey rock.', 70, { near: 'rock', goods: { wood: 8 }, makes: { stone: 10 }, from: 'rock', workers: 3, upkeep: 4, joy: -5, reach: 3, opens: 12 }),
  workshop: K('work', 'anvil', 'Workshop', 'Makes wares from wood. Houses want them, ships pay well for them.', 110, { goods: { wood: 10, stone: 8 }, takes: { wood: 8 }, makes: { tools: 10 }, workers: 4, upkeep: 6, joy: -4, reach: 3, opens: 26 }),
  store: K('work', 'warehouse', 'Storehouse', 'Keeps 160 goods and sends its carts for them.', 60, { size: [2, 1], goods: { wood: 10 }, stores: 160, workers: 1, upkeep: 2, opens: 12 }),
  harbour: K('work', 'anchor', 'Harbour', 'A ship a day buys what your stores can spare.', 170, { size: [2, 2], near: 'water', goods: { wood: 22, stone: 10 }, stores: 80, trade: true, workers: 4, upkeep: 8, opens: 38 }),
  station: K('work', 'train', 'Coach station', 'Coaches bring people quicker and buy what is spare.', 240, { size: [2, 2], goods: { wood: 18, stone: 22, tools: 6 }, trade: true, stores: 60, workers: 3, upkeep: 10, opens: 70 }),
  well: K('town', 'well', 'Well', 'Clean water within 7 steps.', 30, { goods: { stone: 2 }, serves: 'water', reach: 7, upkeep: 1 }),
  market: K('town', 'market', 'Market', 'Homes within 12 steps buy food and wares here.', 80, { size: [2, 1], goods: { wood: 10 }, sells: ['food', 'tools'], stores: 60, workers: 2, upkeep: 4, reach: 12, joy: 2, opens: 14 }),
  shop: K('town', 'shop', 'Shop', 'Sells food and wares and pays rent.', 100, { goods: { wood: 8, stone: 6 }, sells: ['food', 'tools'], stores: 30, workers: 2, upkeep: -6, reach: 7, joy: 2, opens: 34 }),
  tavern: K('town', 'beer', 'Tavern', 'Music and stories within 11 steps.', 95, { goods: { wood: 12, stone: 4 }, serves: 'fun', workers: 2, upkeep: 5, reach: 11, opens: 22 }),
  fire: K('town', 'fire_truck', 'Fire watch', 'Its cart puts out fires within 14 steps.', 110, { goods: { wood: 10, stone: 8 }, serves: 'safety', workers: 2, upkeep: 6, reach: 14, opens: 28 }),
  school: K('town', 'school', 'School', 'Children within 13 steps learn here.', 150, { size: [2, 1], goods: { wood: 14, stone: 14 }, serves: 'school', workers: 2, upkeep: 9, reach: 13, opens: 44 }),
  doctor: K('town', 'doctor', 'Doctor', 'Looks after everybody within 13 steps.', 150, { goods: { wood: 10, stone: 14, tools: 2 }, serves: 'health', workers: 2, upkeep: 9, reach: 13, opens: 50 }),
  theatre: K('town', 'drama_masks', 'Theatre', 'The whole quarter is proud of it.', 240, { size: [2, 2], goods: { wood: 24, stone: 26, tools: 4 }, serves: 'fun', workers: 3, upkeep: 12, reach: 18, joy: 6, opens: 75 }),
  tree: K('nature', 'tree', 'Trees', 'Joy for the homes beside them, and wood in time.', 3, { lay: 'area' }),
  park: K('nature', 'park_bench', 'Park', 'Benches, flowers and a fountain: joy within 4 cells.', 40, { goods: { stone: 2 }, joy: 8, reach: 4, upkeep: 2, opens: 10 }),
  power: K('nature', 'lantern', 'Lamplighter', 'Lamps and warm windows along the streets: joy within 6 cells.', 70, { goods: { wood: 4, stone: 4, tools: 1 }, joy: 6, reach: 6, workers: 1, upkeep: 3, opens: 32 }),
  lighthouse: K('great', 'lighthouse', 'Lighthouse', 'Every ship on the coast will know your name.', 320, { size: [2, 2], near: 'water', goods: { stone: 40, wood: 20 }, landmark: true, most: 1, joy: 8, reach: 8, opens: 80, seconds: 22, stages: [{ cost: 420, goods: { stone: 50, tools: 10 }, text: 'The white tower' }, { cost: 560, goods: { stone: 40, tools: 25 }, text: 'The great lamp' }] }),
  cathedral: K('great', 'church', 'Cathedral', 'Bells that are heard in three valleys.', 380, { size: [2, 3], goods: { stone: 60, wood: 20 }, landmark: true, most: 1, joy: 10, reach: 8, opens: 95, seconds: 22, stages: [{ cost: 480, goods: { stone: 70, wood: 40 }, text: 'Nave and roof' }, { cost: 640, goods: { stone: 60, tools: 25 }, text: 'Two spires' }] }),
  castle: K('great', 'castle', 'Castle', 'A crown for the hill.', 420, { size: [3, 3], goods: { stone: 80, wood: 30 }, landmark: true, most: 1, joy: 8, reach: 10, opens: 110, seconds: 24, stages: [{ cost: 520, goods: { stone: 90, tools: 10 }, text: 'Walls and gate' }, { cost: 700, goods: { stone: 80, tools: 30 }, text: 'The keep' }] }),
  hall: K('town', 'flag', 'Town hall', 'The first house of the town. Keeps goods, and homes within 9 steps buy food here.', 0, { size: [2, 2], sells: ['food', 'tools'], stores: 160, reach: 9, joy: 3, most: 1, tool: false }),
}
const CITY: Record<string, TownKindOptions> = {
  road: { label: 'Street', text: 'Everybody and everything travels on it. Crosses water on a bridge.' }, wall: { label: 'Flood wall' },
  home: { label: 'Homes', icon: 'buildings', needs: [['road', 'food'], ['water', 'power'], ['food:2', 'fun', 'tools'], ['school', 'health', 'joy:62']] },
  fish: { label: 'Fish farm', icon: 'fish' }, farm: { label: 'Glasshouses', icon: 'greenhouse', text: 'Works the beds within 5 cells. Winter gives nothing.' }, field: { label: 'Beds', icon: 'plant' }, mill: { label: 'Food plant', icon: 'factory', text: 'Turns the harvest into flour.', joy: -3 }, bakery: { label: 'Bakery' },
  wood: { label: 'Timber yard' }, stone: { label: 'Quarry' }, workshop: { label: 'Factory', icon: 'factory', text: 'Makes wares from timber. Homes want them, ships pay well for them.' }, store: { label: 'Warehouse' }, harbour: { label: 'Port' }, station: { label: 'Railway station', text: 'Trains bring people quicker and buy what is spare.' },
  well: { label: 'Water tower', icon: 'water_drop', reach: 8, cost: 45 }, market: { label: 'Supermarket', icon: 'shopping_cart' }, shop: { label: 'Corner shop' }, tavern: { label: 'Café', icon: 'coffee' }, fire: { label: 'Fire station' }, doctor: { label: 'Clinic', icon: 'first_aid' }, theatre: { label: 'Theatre' },
  power: K('work', 'power', 'Power station', 'Electricity within 14 steps.', 90, { size: [2, 1], goods: { stone: 6 }, serves: 'power', reach: 14, workers: 2, upkeep: 6, joy: -5, opens: 10 }),
  lighthouse: K('great', 'crane_tower', 'Sky tower', 'The tallest house for a hundred miles.', 420, { near: undefined, size: [2, 2], goods: { stone: 50, wood: 20 }, landmark: true, most: 1, joy: 6, reach: 8, opens: 80, seconds: 22, stages: [{ cost: 520, goods: { stone: 60, tools: 15 }, text: 'Forty floors' }, { cost: 700, goods: { stone: 40, tools: 35 }, text: 'The crown of light' }] }),
  cathedral: { label: 'Museum', icon: 'greek_temple', text: 'Everything worth remembering, under one roof.', stages: [{ cost: 480, goods: { stone: 70, wood: 40 }, text: 'The great halls' }, { cost: 640, goods: { stone: 60, tools: 25 }, text: 'The glass dome' }] },
  castle: { label: 'Stadium', icon: 'football', text: 'Thirty thousand voices.', stages: [{ cost: 520, goods: { stone: 90, tools: 10 }, text: 'The stands' }, { cost: 700, goods: { stone: 80, tools: 30 }, text: 'Roof and floodlights' }] },
  hall: { label: 'City hall' },
}
const COLONY: Record<string, TownKindOptions> = {
  road: { label: 'Track', text: 'Rovers and people travel on it. Crosses gaps on a bridge.' }, wall: { label: 'Dust wall', text: 'Holds back whatever rises from the lowlands.' },
  pipe: K('ground', 'pipes', 'Pipe', 'Carries water from a pump to whatever lies beside it.', 3, { lay: 'line', carries: 'water', reach: 2, opens: 8 }),
  home: { label: 'Habitats', icon: 'habitat_dome', needs: [['road', 'food'], ['water', 'power'], ['food:2', 'fun', 'tools'], ['school', 'health', 'joy:62']] },
  fish: { label: 'Algae farm', icon: 'fish_eggs', text: 'Algae from the pools: not pretty, but it feeds.' }, farm: { label: 'Bio dome', icon: 'greenhouse', text: 'Tends the beds within 5 cells. They sleep in the cold season.' }, field: { label: 'Beds', icon: 'plant' }, mill: { label: 'Processor', icon: 'gears', text: 'Presses greens into paste.', joy: -1 }, bakery: { label: 'Kitchen', icon: 'cooking_pot', text: 'Two meals from every tube of paste.' },
  wood: { label: 'Fibre harvester', text: 'Cuts and plants the growths within 4 cells.' }, stone: { label: 'Ore drill', icon: 'mining' }, workshop: { label: 'Fabricator', icon: 'robot', text: 'Prints parts from fibre.' }, store: { label: 'Depot' }, harbour: { label: 'Sea dock', text: 'A hover ship a day buys what your depots can spare.' }, station: { label: 'Landing pad', icon: 'rocket', text: 'Shuttles bring people quicker and buy what is spare.' },
  well: { label: 'Water pump', icon: 'water_drop', reach: 6, cost: 40 }, market: { label: 'Commissary' }, shop: { label: 'Outfitter' }, tavern: { label: 'Lounge', icon: 'coffee' }, fire: { label: 'Rescue post' }, school: { label: 'Academy' }, doctor: { label: 'Med bay', icon: 'first_aid' }, theatre: { label: 'Holo theatre' }, tree: { label: 'Growths', icon: 'crystal_growth', text: 'Glowing company for the homes beside them, and fibre in time.' }, park: { label: 'Garden dome', text: 'A piece of home under glass: joy within 4 cells.' },
  power: K('work', 'solar_power', 'Solar field', 'Power within 14 steps.', 90, { size: [2, 1], goods: { stone: 6 }, serves: 'power', reach: 14, workers: 1, upkeep: 4, opens: 10 }),
  lighthouse: K('great', 'radar_dish', 'Star beacon', 'Home will hear you.', 340, { near: undefined, size: [2, 2], goods: { stone: 40, wood: 20 }, landmark: true, most: 1, joy: 8, reach: 8, opens: 80, seconds: 22, stages: [{ cost: 420, goods: { stone: 50, tools: 10 }, text: 'The mast' }, { cost: 560, goods: { stone: 40, tools: 25 }, text: 'The great dish' }] }),
  cathedral: { label: 'Biosphere', icon: 'habitat_dome', text: 'The first forest of a new world.', stages: [{ cost: 480, goods: { stone: 70, wood: 40 }, text: 'The great dome' }, { cost: 640, goods: { stone: 60, tools: 25 }, text: 'The first forest' }] },
  castle: { label: 'Star gate', icon: 'portal', text: 'The way is open in both directions.', stages: [{ cost: 520, goods: { stone: 90, tools: 10 }, text: 'The ring' }, { cost: 700, goods: { stone: 80, tools: 30 }, text: 'The light within' }] },
  hall: { label: 'Lander', icon: 'rocket', text: 'The ship you came with. Keeps goods, and homes within 9 steps eat here.' },
}
const FAMILIES: Record<TownFamily, Record<string, TownKindOptions>> = { village: {}, city: CITY, colony: COLONY }
const GOODS: Record<string, Required<TownGoodOptions>> = {
  wood: { label: 'Wood', icon: 'wood_pile', price: 2, food: false }, stone: { label: 'Stone', icon: 'stone_block', price: 3, food: false }, fish: { label: 'Fish', icon: 'fish', price: 2, food: true }, grain: { label: 'Grain', icon: 'wheat', price: 1, food: false },
  flour: { label: 'Flour', icon: 'flour', price: 2, food: false }, bread: { label: 'Bread', icon: 'bread', price: 2.5, food: true }, tools: { label: 'Wares', icon: 'toolbox', price: 8, food: false },
}
const GOOD_WORDS: Record<TownFamily, Record<string, TownGoodOptions>> = { village: {}, city: { wood: { label: 'Timber' } }, colony: { wood: { label: 'Fibre', icon: 'leaf' }, stone: { label: 'Ore', icon: 'ore' }, fish: { label: 'Algae', icon: 'fish_eggs' }, grain: { label: 'Greens', icon: 'plant' }, flour: { label: 'Paste', icon: 'paint_bucket' }, bread: { label: 'Meals', icon: 'cooking_pot' }, tools: { label: 'Parts', icon: 'gears' } } }
/** What a service is called when it is missing, and its picture. */
export const SERVICES: Record<string, { label: string; icon: string }> = { water: { label: 'water', icon: 'water_drop' }, school: { label: 'a school', icon: 'school' }, health: { label: 'a doctor', icon: 'doctor' }, fun: { label: 'a place to go in the evening', icon: 'beer' }, safety: { label: 'a fire watch', icon: 'fire_truck' }, power: { label: 'power', icon: 'power' }, culture: { label: 'culture', icon: 'drama_masks' } }
export const GROUPS: { id: TownGroup; label: string; icon: string }[] = [{ id: 'ground', label: 'Ways', icon: 'road' }, { id: 'homes', label: 'Homes', icon: 'house' }, { id: 'food', label: 'Food', icon: 'wheat' }, { id: 'work', label: 'Work', icon: 'hammer' }, { id: 'town', label: 'Town', icon: 'market' }, { id: 'nature', label: 'Green', icon: 'tree' }, { id: 'great', label: 'Great', icon: 'crown' }]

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
