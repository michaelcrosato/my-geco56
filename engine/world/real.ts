// style: 'real': the same landscapes made of scanned ground, rocks and plants, and of the trees grown from scanned leaves.
// Only data, without imports that run: tools/world-needs.mjs reads it to know what a game must pack.
import type { BiomeDef, BiomeName } from './biomes'
import type { GroundSpec, Layer, Paint, Surface } from './ground'
import type { GrassLayer } from './grass'
import type { PlantRule } from './plants'

/** A scanned ground: the library's picture with its mean colour moved to `tone`. */
const S = (mat: string, tone: string, surface: Surface, tile = 3, more: Partial<Layer> = {}): Layer => ({ paint: 'soil' as Paint, mat, keep: 1, colors: [tone, tone, tone], surface, tile, ...more })
const many = (name: string, n: number, from = 1) => Array.from({ length: n }, (_, i) => `real_${name}_${i + from}`)
const OAK = many('oak', 3), BEECH = many('beech', 3), BIRCH = many('birch', 3), PINE = many('pine', 3), FIR = many('fir', 3), FIR_S = many('fir_small', 2), SNOW = many('fir_snow', 3), SNOW_S = many('fir_small_snow', 2), DEAD = many('tree_dead', 3), HAZEL = many('hazel', 3), FERN = many('fern', 4), MOSSY = ['real_rock_mossy_1', 'real_rock_mossy_3', 'real_rock_mossy_4', 'real_rock_mossy_6'], TUFT = many('grass', 3, 7), DRY = many('grass_dry', 2), SCRUB = ['real_bush_dry_1', 'real_bush_dry_4'], SAND = ['real_boulder_sandstone_1', 'real_boulder_sandstone_2'], STUMP = ['real_stump_1', 'real_stump_2'], FALLEN = ['real_tree_fallen_1', 'real_tree_fallen_2'], BRANCH = many('branch', 3)
const edge = (what: string[], per = 230, scale: [number, number] = [0.9, 1.25]): PlantRule => ({ what, per, scale, only: 'edge', beyond: 1, slope: [0, 1.1], path: 1 })
const wood = (what: string[], per: number, more: Partial<PlantRule> = {}): PlantRule => ({ what, per, scale: [0.8, 1.2], clump: [58, 0.3], set: 1, clear: 9, path: 1.9, slope: [0, 0.8], ...more })
const blades = (color: string, tall = 0.26, density = 34, more: Partial<GrassLayer> = {}): GrassLayer => ({ kind: 'grass', tall, tip: color, density, width: 0.0045, ...more })
const litter = (per = 90): PlantRule[] => [{ what: BRANCH, per: per * 2, scale: [0.9, 1.7], path: 0.6 }]

export interface RealDef { ground: GroundSpec; plants: PlantRule[]; grass: GrassLayer[]; frame?: string[]; leaf?: [string, string]; tone?: BiomeDef['tone']; cover?: number; patchy?: number; sky: Record<string, any>; more?: Partial<BiomeDef> }
export const REAL: Partial<Record<BiomeName, RealDef>> = {
  forest: {
    ground: { layers: { a: S('leaves_brown', '#66523c', 'leaves', 2.6), b: S('forest_floor', '#5d6040', 'grass', 3), cliff: S('rock_mossy', '#5c6048', 'rock', 4), path: S('forest_soil', '#5e4b38', 'path', 2.8), shore: S('mud', '#4a3c2d', 'mud', 3) }, tints: ['#dcd8cc', '#fbf3e2'] },
    plants: [edge([...BEECH, ...OAK]), wood([...BEECH, ...BEECH, ...OAK, ...BIRCH], 215), { what: MOSSY, per: 20, slope: [0, 1.2], scale: [0.45, 1.5] }, { what: FALLEN, per: 4, scale: [0.8, 1.1] }, { what: STUMP, per: 9 }, { what: HAZEL, per: 300, clump: [34, 0.4], beyond: 0.7, scale: [0.6, 1.2], path: 1.3 }, { what: FERN, per: 1700, clump: [22, 0.42], set: 4, scale: [1, 1.9] }, { what: FERN, per: 420, by: 'tree', scale: [0.9, 1.6] }, { what: TUFT, per: 1600, clump: [18, 0.4], scale: [0.9, 1.6], path: 0.4 }, ...litter()],
    grass: [], frame: [...OAK, ...BEECH], leaf: ['#232c18', '#4d5a30'], tone: { color: '#5c6650', deep: '#1c2620', clear: 1.4 }, cover: 0.42, patchy: 0.8,
    sky: { hdri: 'sky_summer', motes: [], time: 10, weather: 'fair', haze: 1.3 },
  },
  pinewood: {
    ground: { layers: { a: S('pine_needles', '#5a4330', 'leaves', 2.6), b: S('moss', '#4a5530', 'grass', 2.4), cliff: S('rock_grey', '#6a6b67', 'rock', 5), path: S('gravel', '#746b5e', 'path', 2.6), shore: S('gravel', '#66625a', 'gravel', 2.6), top: S('snow', '#dfe5ee', 'snow', 4) }, top: [48, 26], tints: ['#d8d8d0', '#f6efe2'] },
    plants: [edge([...FIR, ...PINE], 280), wood([...PINE, ...PINE, ...FIR], 250), { what: FIR_S, per: 120, clump: [30, 0.45], beyond: 0.6, scale: [0.5, 1.2] }, { what: MOSSY, per: 34, slope: [0, 1.4], scale: [0.45, 1.8] }, { what: ['real_cliff_2'], per: 2, slope: [0.3, 1.6], scale: [0.8, 1.2] }, { what: FALLEN, per: 6, scale: [0.8, 1.1] }, { what: STUMP, per: 9 }, { what: FERN, per: 1200, clump: [24, 0.5], scale: [0.9, 1.6] }, { what: TUFT, per: 1200, clump: [20, 0.5], scale: [0.9, 1.5], path: 0.4 }, ...litter(130)],
    grass: [], frame: [...PINE, ...FIR], leaf: ['#162019', '#34443a'], tone: { color: '#57686a', deep: '#141f26', clear: 2 }, cover: 0.4, patchy: 0.8,
    sky: { motes: [], time: 7.6, weather: 'fog', amount: 0.2, haze: 0.9 },
  },
  autumn: {
    ground: { layers: { a: S('leaves_autumn', '#7d5a3a', 'leaves', 2.8), b: S('leaves_brown', '#66503a', 'leaves', 2.6), cliff: S('rock_mossy', '#66604a', 'rock', 4), path: S('forest_soil', '#5c4836', 'path', 2.8), shore: S('mud', '#4a3a2a', 'mud', 3) }, tints: ['#e4dccb', '#fff2dc'] },
    plants: [edge([...many('oak_autumn', 3), ...many('birch_autumn', 3)]), wood([...many('oak_autumn', 3), ...many('birch_autumn', 3), ...many('maple_autumn', 3)], 185), { what: MOSSY, per: 16, slope: [0, 1.2], scale: [0.45, 1.4] }, { what: FALLEN, per: 4, scale: [0.8, 1.1] }, { what: STUMP, per: 9 }, { what: DRY, per: 1100, clump: [22, 0.45], scale: [0.7, 1.2], path: 0.5 }, { what: FERN, per: 120, clump: [26, 0.6], scale: [0.9, 1.5] }, ...litter(120)],
    grass: [], frame: [...many('oak_autumn', 3), ...many('maple_autumn', 3)], leaf: ['#4a2c18', '#8a5c30'], tone: { color: '#6a6448', deep: '#262418', clear: 1.4 }, cover: 0.36, patchy: 0.8,
    sky: { hdri: 'sky_golden', time: 16.4, weather: 'fair', haze: 1.2, motes: 'leaves' },
  },
  snow: {
    ground: { layers: { a: S('snow', '#dde3ec', 'snow', 3.4), cliff: S('rock_grey', '#6c6f74', 'rock', 5), path: S('snow_trodden', '#cdd2da', 'snow', 2.4), shore: S('snow_trodden', '#c2c9d2', 'snow', 3) }, tints: ['#eef2f8', '#fffdf8'] },
    plants: [edge(SNOW, 260), wood(SNOW, 190), { what: SNOW_S, per: 90, clump: [34, 0.45], beyond: 0.6, scale: [0.5, 1.2] }, { what: ['real_birch_1'], per: 0 }, { what: DEAD, per: 12 }, { what: ['real_rock_mossy_1', 'real_rock_mossy_4'], per: 14, slope: [0, 1.3], scale: [0.5, 1.8] }, { what: STUMP, per: 7 }, { what: DRY, per: 130, clump: [22, 0.55], scale: [0.7, 1.1], path: 0.5 }, ...litter(24)],
    grass: [], frame: SNOW, leaf: ['#39444c', '#a6b0ba'], sky: { motes: [], time: 10, weather: 'snow', amount: 0.55, haze: 0.9 },
  },
  tundra: {
    ground: { layers: { a: S('grass_mossy', '#6a6644', 'grass', 3), b: S('moss', '#665a38', 'grass', 2.6), cliff: S('rock_grey', '#6c6c68', 'rock', 5), path: S('gravel', '#77736a', 'gravel', 2.6), shore: S('pebbles', '#6e6c66', 'gravel', 2.8), top: S('snow', '#dfe5ee', 'snow', 4) }, top: [26, 14], grass: '#6b6844', tints: ['#dcd8cc', '#f8f0e0'] },
    plants: [{ what: ['real_rock_mossy_1', 'real_rock_mossy_3', 'real_rock_mossy_4', 'real_rock_mossy_6'], per: 46, slope: [0, 1.4], scale: [0.4, 2.2], beyond: 1 }, { what: ['real_cliff_1', 'real_cliff_2'], per: 2.5, slope: [0.15, 1.6], scale: [0.8, 1.5], clear: 30 }, { what: SCRUB, per: 240, clump: [30, 0.45], scale: [0.8, 1.6] }, { what: DRY, per: 1500, clump: [24, 0.35], scale: [0.7, 1.2], path: 0.5 }],
    grass: [blades('#9c9560', 0.2, 34)], leaf: ['#4a4a34', '#7a7450'], sky: { hdri: 'sky_overcast', motes: [], time: 15, weather: 'cloudy', haze: 0.7 },
  },
  swamp: {
    ground: { layers: { a: S('forest_floor', '#4c4a30', 'grass', 3), b: S('moss', '#424a2a', 'grass', 2.6), cliff: S('rock_mossy', '#4c5040', 'rock', 4), path: S('mud_tracks', '#4a3b2c', 'mud', 3), shore: S('mud', '#3a3022', 'mud', 3) }, grass: '#4a5030', tints: ['#d4d6c6', '#efe9d6'] },
    plants: [edge([...DEAD, ...BIRCH]), wood([...DEAD, ...DEAD, ...BIRCH], 130, { up: [-0.35, 1000] }), { what: ['real_roots_1'], per: 30, by: 'tree', reach: 1, scale: [0.6, 1] }, { what: FALLEN, per: 12, up: [-0.3, 1000] }, { what: STUMP, per: 14 }, { what: HAZEL, per: 60, clump: [30, 0.5], scale: [0.5, 1] }, { what: FERN, per: 1300, clump: [20, 0.42], scale: [1, 1.8] }, { what: TUFT, per: 900, up: [-0.12, 0.9], clump: [14, 0.35], scale: [1.2, 2.4] }, { what: 'reeds_dry', per: 260, up: [-0.3, 0.3], clump: [16, 0.5] }, ...litter()],
    grass: [blades('#8a8a50', 0.34, 34)], frame: DEAD, leaf: ['#26291c', '#4c4f34'], tone: { color: '#4a4c34', deep: '#14160f', clear: 0.7 }, sky: { motes: [], time: 7, weather: 'fog', amount: 0.4, haze: 1 },
  },
  farmland: {
    ground: { layers: { a: S('grass_meadow', '#5c6838', 'grass', 3), b: S('soil_plowed', '#67503a', 'dirt', 4), cliff: S('rock_limestone', '#8a8474', 'rock', 5), path: S('gravel', '#85796a', 'gravel', 2.6), shore: S('mud', '#54442f', 'mud', 3) }, grass: '#68753e', tints: ['#dedccb', '#fff4dc'] },
    plants: [edge([...OAK, ...BIRCH], 120), wood([...OAK, ...BIRCH], 20, { clump: [80, 0.6], clear: 18 }), { what: HAZEL, per: 60, clump: [44, 0.6], scale: [0.7, 1.2], path: 1.5 }, { what: ['real_rock_mossy_1', 'real_rock_mossy_3'], per: 5, scale: [0.4, 0.9] }, { what: TUFT, per: 1400, clump: [20, 0.4], scale: [1, 1.8], path: 0.5 }, { what: ['real_dandelion_1', 'real_dandelion_2'], per: 260, clump: [16, 0.45], scale: [1, 1.5] }],
    grass: [blades('#a8a860', 0.34, 16, { width: 0.007 }), { kind: 'wheat', tall: 0.8, tip: '#bfa56c', density: 10, width: 0.007, patchy: 1, patch: 1 }], leaf: ['#2c3820', '#5c6a3a'], cover: 0.95, sky: { hdri: 'sky_clouds', motes: [], time: 15.5, weather: 'fair', haze: 0.9 },
  },
  beach: {
    ground: { layers: { a: S('sand_beach', '#bfa988', 'sand', 3.4), b: S('sand_ripples', '#b8a27e', 'sand', 3.6), cliff: S('rock_limestone', '#8d8676', 'rock', 6), path: S('sand_beach', '#a8936f', 'sand', 3), shore: S('sand_wet', '#8f7c60', 'sand', 4, { rough: 0.55 }) }, tints: ['#efe8da', '#fffaf0'] },
    plants: [{ what: ['real_rock_mossy_3', 'real_rock_mossy_7', 'real_rock_mossy_1'], per: 14, up: [-0.8, 1000], slope: [0, 1.4], scale: [0.5, 1.9], clump: [40, 0.5] }, { what: [...DRY, 'real_grass_dry_3'], per: 900, up: [1.6, 1000], clump: [20, 0.42], scale: [0.7, 1.3], beyond: 1 }, { what: SCRUB, per: 60, up: [2.4, 1000], clump: [30, 0.5], scale: [0.9, 1.7], beyond: 1 }, { what: ['real_log_pale', 'real_log_dead_2'], per: 3, up: [0.2, 2] }, ...litter(16)],
    grass: [], tone: { color: '#5f8a8c', deep: '#1c3f4a', clear: 2.6 }, sky: { hdri: 'sky_golden', motes: [], time: 17, weather: 'fair', haze: 0.6 },
  },
  desert: {
    ground: { layers: { a: S('sand_ripples', '#b98d5e', 'sand', 3.6), b: S('sand_desert', '#b48a5e', 'sand', 4), cliff: S('rock_canyon', '#8f6a4c', 'rock', 7), path: S('dirt_dry', '#9f7a56', 'path', 3) }, tints: ['#f2e6d6', '#fff6ea'] },
    plants: [{ what: SAND, per: 9, slope: [0, 1.4], scale: [0.5, 2.2], beyond: 1, clump: [50, 0.5] }, { what: ['real_cliff_1', 'real_cliff_2'], per: 1.6, scale: [0.9, 1.7], clear: 34, beyond: 0.6 }, { what: SCRUB, per: 70, clump: [34, 0.5], scale: [0.9, 1.9] }, { what: DRY, per: 110, clump: [26, 0.5], scale: [0.7, 1.2] }],
    grass: [], sky: { hdri: 'sky_clear', motes: [], time: 15.5, weather: 'clear', haze: 0.65 },
  },
  canyon: {
    ground: { layers: { a: S('dirt_red', '#8f5a3c', 'dirt', 3), b: S('dirt_dry', '#9a6b48', 'dirt', 3), cliff: S('rock_canyon', '#9c6040', 'rock', 7), path: S('gravel', '#8b6a52', 'gravel', 2.6), shore: S('pebbles', '#7f6a58', 'gravel', 2.8) }, bands: 0.4, tints: ['#efe0d2', '#fff4e8'] },
    plants: [{ what: SAND, per: 26, slope: [0, 1.4], scale: [0.4, 1.9], beyond: 1 }, { what: SCRUB, per: 150, clump: [30, 0.42], scale: [0.9, 1.9] }, { what: DRY, per: 260, clump: [22, 0.45], scale: [0.7, 1.2] }, { what: ['real_tree_dead_3'], per: 4, scale: [0.6, 0.8] }, ...litter(20)],
    grass: [], sky: { hdri: 'sky_clear', motes: [], time: 15.5, weather: 'clear', haze: 0.8 },
  },
  graveyard: {
    ground: { layers: { a: S('forest_floor', '#4c4a36', 'grass', 3), b: S('leaves_brown', '#544330', 'leaves', 2.6), cliff: S('rock_mossy', '#50534a', 'rock', 4), path: S('gravel', '#5c564e', 'gravel', 2.6), shore: S('mud', '#3c3226', 'mud', 3) }, grass: '#4a4d32', tints: ['#d2d4cc', '#efe9dc'] },
    plants: [edge([...DEAD, ...FIR], 240), wood([...DEAD, ...DEAD, 'real_oak_3'], 60, { clump: [60, 0.4], clear: 14 }), { what: MOSSY, per: 14, scale: [0.4, 1] }, { what: STUMP, per: 9 }, { what: ['real_roots_1'], per: 14, by: 'tree', reach: 1, scale: [0.6, 1] }, { what: FERN, per: 200, clump: [26, 0.5], scale: [0.9, 1.5] }, { what: [...DRY, ...TUFT], per: 1700, clump: [18, 0.38], scale: [0.8, 1.6], path: 0.4 }, ...litter(110)],
    grass: [blades('#7c7c4c', 0.26, 34)], frame: DEAD, leaf: ['#1c201a', '#3a3f30'], sky: { motes: [], time: 'night', weather: 'fog', clouds: 0, amount: 0.3, haze: 0.7 },
  },
}
export const REAL_NAMES = Object.keys(REAL) as BiomeName[]
/** The painted landscape with everything one sees exchanged for scanned things; its land, water and sounds stay. */
export function realBiome(b: BiomeDef, r: RealDef): BiomeDef { const { more, ...own } = r; return { ...b, ...own, frame: r.frame, bank: [], lilies: false, sights: [], extra: undefined, crystals: undefined, ...more } }
