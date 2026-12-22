// The 22 landscapes: the shape of the land, its ground, plants, water, light and air.
import { smooth } from '../core/math'
import type { Game } from '../game'
import type { GroundSpec, Layer, Paint, Surface } from './ground'
import type { GrassLayer } from './grass'
import { duneRidge, type Edge, type Horizon, type Land, type ShapeFn } from './land'
import type { PlantRule } from './plants'

export type BiomeName = 'meadow' | 'forest' | 'pinewood' | 'autumn' | 'jungle' | 'swamp' | 'desert' | 'canyon' | 'savanna' | 'beach' | 'island' | 'snow' | 'tundra' | 'volcano' | 'alien' | 'moon' | 'farmland' | 'graveyard' | 'wasteland' | 'mushroom' | 'crystal' | 'cherry'
export type WaterKind = 'lake' | 'ocean' | 'river' | 'swamp' | 'lava' | 'slime' | 'toxic' | 'ice'

export interface BiomeDef {
  about: string
  shape: ShapeFn; edge: Edge; horizon: Horizon; far?: number; erode?: number
  /** Water height, or null when dry. */ level: number | null; water?: WaterKind; waves?: number
  river?: { width: number; depth: number }; lakes?: { r: number; depth: number; count: number }
  /** Colours of its fresh water. */ tone?: { color: string; deep: string; clear?: number }; /** What grows at the edge of pools, if not the reeds in the list of plants. */ bank?: string[]; /** Water lilies on still water. */ lilies?: boolean
  trails?: number; trail?: number; cover: number; patchy?: number
  ground: GroundSpec
  /** Forest on the far hills, 0..1, and its colours; height where snow begins on far peaks. */ wood?: number; leaf?: [string, string]; peaks?: number
  /** Tall things that stand around the first view. */ frame?: string[]
  /** What grows, in order of size. */ plants: PlantRule[]; grass: GrassLayer[]
  /** What may stand at the ends of the trails. */ sights: string[]
  crystals?: [string, string, string]; /** How much moss, sand or snow lies on rocks. */ mossy?: number; /** Light of glowing plants. */ glow?: number
  sky: Record<string, any>; ambience: string
  /** Whatever else belongs to this landscape. */ extra?: (w: { g: Game; land: Land; size: number }) => void
}
const L = (paint: Paint, colors: string, surface: Surface, more: Partial<Layer> = {}): Layer => ({ paint, colors: colors.split(' ') as [string, string, string], surface, ...more })
/** Trees that close the view beyond the border. */
const wall = (what: string[], per = 210, scale: [number, number] = [0.9, 1.35]): PlantRule => ({ what, per, scale, only: 'edge', beyond: 1, slope: [0, 1.1], path: 1 })
const roll = (big: number, amp: number, small = 0.5, lift = 3): ShapeFn => (t) => (x, z) => lift + (t.n(x, z, big, 3) * amp + t.n(x, z, big * 0.32, 2, 1) * amp * 0.22) * t.hills + t.n(x, z, 13, 2, 2) * small * 0.4

const GREY_ROCK = '#57554f #858178 #b4afa1', WARM_ROCK = '#6b5442 #9c7f64 #c9ab88', SOIL = '#6e4f30 #99744a #bf9a69', SAND = '#a98c5c #cfb480 #ead7a8'

export const BIOMES: Record<BiomeName, BiomeDef> = {
  meadow: {
    about: 'Rolling green hills, wildflowers, a lake, mountains far away.', shape: roll(85, 4.6), edge: 'forest', horizon: 'peaks', far: 0.9, erode: 0.7, level: 0, water: 'lake', lakes: { r: 24, depth: 3, count: 1 }, lilies: true, trails: 4, cover: 1, patchy: 0.25,
    ground: { layers: { a: L('turf', '#35571a #558427 #86ad3c', 'grass', { tile: 3.2 }), b: L('moss', '#4d6a22 #7c9434 #b0b550', 'grass', { tile: 3.5, accent: '#e6d36a' }), cliff: L('rock', GREY_ROCK, 'rock', { tile: 6, accent: '#7b8f4a' }), path: L('soil', SOIL, 'path', { tile: 3.5, accent: '#8f8778' }), shore: L('pebbles', '#6b5f49 #978a6d #c4b795', 'gravel', { tile: 4 }) }, grass: '#6d9b2e', tints: ['#dcebc4', '#fff3cf'] },
    wood: 0.55, peaks: 74, leaf: ['#25461c', '#6d9a38'],
    frame: ['oak', 'birch', 'oak'],
    plants: [
      wall(['oak', 'birch', 'poplar', 'oak']), { what: ['oak', 'oak', 'birch', 'apple'], per: 46, clump: [70, 0.62], set: 1, clear: 13, path: 2.4 }, { what: 'rock_big', per: 3, slope: [0, 0.9] }, { what: ['rock', 'rock_flat'], per: 9, slope: [0, 1] },
      { what: ['bush', 'bush_flower', 'bush_white'], per: 46, clump: [46, 0.5], set: 1, beyond: 1, path: 1.6 }, { what: 'fern', per: 20, by: 'tree' }, { what: 'reeds', per: 420, up: [-0.25, 0.32], slope: [0, 0.5], clump: [22, 0.5] }, { what: 'stones', per: 26 }, { what: ['shroom_red', 'shroom_brown'], per: 14, by: 'tree' }, { what: 'log', per: 2 }, { what: 'lily', per: 520, up: [-1.7, -0.3], clump: [24, 0.42], set: 11, float: true, slope: [0, 1] }],
    grass: [{ kind: 'grass', tall: 0.44, tip: '#dfe87a' }, { kind: 'daisy', colors: ['#ffffff', '#ffffff', '#fff3b8', '#ffffff'], tall: 0.36, density: 5, width: 0.013, patchy: 1 }, { kind: 'flower', colors: ['#ff4d4d', '#ff7a3c', '#ff4d6a', '#ffb03a'], tall: 0.44, density: 4, width: 0.015, patchy: 1, patch: 1 }, { kind: 'lavender', colors: ['#8a5cf0', '#a77bff', '#6f7bff', '#c07af0'], tall: 0.5, density: 5, width: 0.02, patchy: 1, patch: 2 }],
    sights: ['giant_tree', 'ruin', 'stone_circle', 'cairn'], mossy: 0.7,
    sky: { time: 'afternoon', weather: 'fair', motes: 'pollen' }, ambience: 'meadow',
  },
  forest: {
    about: 'Old broadleaf woods with ferns, mossy rocks and a stream.', shape: roll(62, 5.2, 0.8, 3.4), edge: 'forest', horizon: 'hills', erode: 0.8, level: 0, water: 'river', river: { width: 7, depth: 1.3 }, tone: { color: '#7fa57c', deep: '#173c3a', clear: 2 }, lilies: true, trails: 4, trail: 2.4, cover: 0.72, patchy: 0.6,
    ground: { layers: { a: L('moss', '#2c4a1c #4b7029 #7a963c', 'grass', { tile: 3 }), b: L('litter', '#4a3620 #7a5a30 #a98848', 'leaves', { tile: 3.2, accent: '#a5702a' }), cliff: L('rock', '#4b4b44 #757368 #a09c8c', 'rock', { tile: 5.5 }), path: L('soil', '#54402a #7c6142 #a3855c', 'path', { tile: 3.5, accent: '#777062' }), shore: L('pebbles', '#4b4a42 #777365 #a49e8c', 'gravel', { tile: 4 }) }, grass: '#567f28', tints: ['#d3e4c0', '#fff0cc'] },
    wood: 1, leaf: ['#1f3f1a', '#639434'],
    frame: ['oak_big', 'oak', 'maple', 'birch'],
    plants: [
      wall(['oak', 'maple', 'oak_big', 'birch'], 260), { what: ['oak', 'maple', 'oak_big', 'birch'], per: 150, scale: [0.85, 1.4], clump: [60, 0.3], set: 1, clear: 12, path: 2.2 }, { what: 'jungle_small', per: 0 }, { what: 'rock_big', per: 7, slope: [0, 1] }, { what: ['rock', 'rock_flat', 'rock_tall'], per: 24, slope: [0, 1.2] }, { what: 'log', per: 9 }, { what: 'stump', per: 7 },
      { what: ['bush', 'bush', 'bush_white'], per: 90, clump: [40, 0.36], set: 1, beyond: 0.8, path: 1.4 }, { what: 'fern', per: 300, clump: [26, 0.45], set: 4 }, { what: 'fern', per: 90, by: 'tree' }, { what: ['shroom_red', 'shroom_brown'], per: 90, by: 'tree' }, { what: 'reeds', per: 200, up: [-0.2, 0.3], clump: [20, 0.6] }, { what: 'stones', per: 60 }],
    grass: [{ kind: 'grass', tall: 0.36, tip: '#c6dc6a', density: 52 }, { kind: 'bell', colors: ['#6a78ff', '#8a68ff', '#7d9bff', '#a98cff'], tall: 0.38, density: 7, width: 0.016, patchy: 1 }, { kind: 'daisy', colors: ['#ffffff', '#fffbe0', '#ffffff', '#f4f8ff'], tall: 0.26, density: 5, width: 0.011, patchy: 1, patch: 1 }],
    sights: ['waterfall', 'ruin', 'giant_tree', 'camp'], mossy: 0.95,
    sky: { time: 'morning', weather: 'fair', haze: 1.6, motes: 'pollen' }, ambience: 'forest',
  },
  pinewood: {
    about: 'Tall pines on steep rocky slopes, morning mist, a cold lake.', shape: (t) => (x, z) => 4.5 + (t.n(x, z, 78, 4) * 7 + t.ridge(x, z, 90, 4, 1) * 6 - 2) * t.hills, edge: 'mountains', horizon: 'peaks', far: 1.15, erode: 1.1, level: 0, water: 'lake', lakes: { r: 26, depth: 4, count: 1 }, tone: { color: '#6fa39c', deep: '#0f3644', clear: 3.2 }, trails: 3, trail: 2.4, cover: 0.78, patchy: 0.55,
    ground: { layers: { a: L('moss', '#2c4a22 #4c7233 #83a04c', 'grass', { tile: 3 }), b: L('needles', '#4a3019 #7c5830 #b48c50', 'leaves', { tile: 3, accent: '#a8642c' }), cliff: L('rock', '#51545a #7f838a #aeb2b4', 'rock', { tile: 7 }), path: L('soil', '#4d3c2b #746049 #9a866a', 'path', { tile: 3.5, accent: '#7c7a75' }), shore: L('pebbles', '#4d4f52 #7d7f80 #aaa9a4', 'gravel', { tile: 4 }), top: L('snow', '#aebfd6 #dce6f2 #ffffff', 'snow', { tile: 6 }) }, top: [48, 26], grass: '#55792f', tints: ['#cfdcc8', '#f3ecd6'] },
    wood: 0.9, peaks: 66, leaf: ['#12301f', '#3f6b48'],
    frame: ['pine_tall', 'pine', 'pine'],
    plants: [
      wall(['pine', 'pine_tall', 'pine'], 300, [0.8, 1.3]), { what: ['pine', 'pine_tall', 'pine'], per: 210, scale: [0.75, 1.3], clump: [64, 0.34], set: 1, clear: 12, path: 2.2, slope: [0, 0.8] }, { what: 'pine_small', per: 90, clump: [40, 0.45], set: 1, beyond: 0.8 }, { what: ['rock_big', 'cliff'], per: 7, slope: [0.2, 1.6] }, { what: ['rock', 'rock_tall', 'rock_flat'], per: 34, slope: [0, 1.4] }, { what: 'log', per: 9 }, { what: 'stump', per: 6 },
      { what: 'fern', per: 300, clump: [30, 0.42] }, { what: 'fern', per: 90, by: 'tree' }, { what: 'shroom_brown', per: 70, by: 'tree' }, { what: 'reeds', per: 200, up: [-0.2, 0.3], clump: [24, 0.6] }, { what: 'stones', per: 80, slope: [0, 1] }],
    grass: [{ kind: 'grass', tall: 0.38, tip: '#c4d878', density: 58 }, { kind: 'lavender', colors: ['#c06ae0', '#a066ff', '#e07ac0', '#8f7aff'], tall: 0.42, density: 4, width: 0.018, patchy: 1 }],
    sights: ['waterfall', 'stone_circle', 'cabin_rocks'], mossy: 0.6,
    sky: { time: 7.8, weather: 'fog', amount: 0.17, haze: 1.2, motes: 'pollen' }, ambience: 'pinewood',
  },
  autumn: {
    about: 'Woods in red and gold, falling leaves, low warm sun.', shape: roll(66, 5, 0.7, 3.2), edge: 'forest', horizon: 'hills', erode: 0.8, level: 0, water: 'river', river: { width: 8, depth: 1.4 }, tone: { color: '#a5a064', deep: '#2b413a' }, trails: 4, cover: 0.62, patchy: 0.7,
    ground: { layers: { a: L('litter', '#6a3513 #a55e1f #d99a3a', 'leaves', { tile: 3, accent: '#b5321a' }), b: L('turf', '#6d6a22 #9c9334 #c9b850', 'grass', { tile: 3.2 }), cliff: L('rock', '#5a5148 #877b6c #b4a690', 'rock', { tile: 5.5 }), path: L('soil', '#5e4126 #8c683f #b38e5c', 'path', { tile: 3.5, accent: '#b5702c' }), shore: L('pebbles', '#5c5344 #8a7d67 #b7a88c', 'gravel', { tile: 4 }) }, grass: '#b0953a', tints: ['#ffd9b0', '#fff2c8'] },
    wood: 1, leaf: ['#7a2c10', '#e09a34'],
    frame: ['maple_red', 'oak_gold', 'birch_gold'],
    plants: [
      wall(['oak_gold', 'maple_red', 'oak_rust', 'birch_gold'], 250), { what: ['maple_red', 'oak_gold', 'birch_gold', 'oak_rust', 'birch_gold'], per: 120, scale: [0.85, 1.35], clump: [62, 0.36], set: 1, clear: 12, path: 2.4 }, { what: 'rock_big', per: 5, slope: [0, 1] }, { what: ['rock', 'rock_flat'], per: 18, slope: [0, 1.2] }, { what: 'log', per: 9 }, { what: 'stump', per: 8 },
      { what: ['bush_gold', 'bush_red', 'bush_dry'], per: 70, clump: [44, 0.42], set: 1, beyond: 0.8 }, { what: 'fern_gold', per: 170, clump: [28, 0.5] }, { what: 'shroom_red', per: 90, by: 'tree' }, { what: 'shroom_brown', per: 90, by: 'tree' }, { what: 'reeds_dry', per: 220, up: [-0.2, 0.3], clump: [20, 0.55] }, { what: 'stones', per: 50 }],
    grass: [{ kind: 'grass', tall: 0.4, tip: '#ffd97a', tipMix: 0.35, density: 52 }, { kind: 'wheat', colors: ['#e0a04a', '#f0c070', '#c97a34', '#ffd890'], tall: 0.62, density: 5, width: 0.016, patchy: 1 }],
    sights: ['giant_autumn', 'ruin', 'camp', 'cairn'], mossy: 0.5,
    sky: { time: 'golden', weather: 'fair', haze: 1.2, motes: 'leaves' }, ambience: 'autumn',
  },
  jungle: {
    about: 'Dense and wet: giant trees, palms, vines and a brown river.', shape: roll(58, 6.5, 0.9, 3.6), edge: 'forest', horizon: 'hills', far: 1.5, erode: 1, level: 0, water: 'river', river: { width: 13, depth: 2.2 }, tone: { color: '#9d8a4e', deep: '#35391c', clear: 0.9 }, lilies: true, trails: 4, trail: 2.4, cover: 1, patchy: 0.25,
    ground: { layers: { a: L('moss', '#1f3d16 #38651f #629130', 'grass', { tile: 3 }), b: L('litter', '#33281a #5a4527 #86693a', 'leaves', { tile: 3, accent: '#5c7a28' }), cliff: L('strata', '#3d4436 #66694f #8f8d68', 'rock', { tile: 7, accent: '#4d6e2a' }), path: L('mud', '#4b3220 #744f31 #9b7149', 'mud', { tile: 4, accent: '#7a6a52' }), shore: L('mud', '#46341f #6d5333 #93754b', 'mud', { tile: 4 }) }, grass: '#3f7a22', tints: ['#c8e6b8', '#f4f2c4'] },
    wood: 1, leaf: ['#12361a', '#4f9a34'],
    frame: ['jungle_tree', 'palm', 'jungle_small'],
    plants: [
      wall(['jungle_tree', 'jungle_small', 'palm', 'jungle_small'], 260, [0.85, 1.2]), { what: 'jungle_tree', per: 34, scale: [0.8, 1.25], clear: 14, path: 2.6, slope: [0, 0.9] }, { what: ['jungle_small', 'palm', 'bamboo'], per: 130, scale: [0.8, 1.25], clump: [48, 0.3], set: 1, clear: 11, path: 2 }, { what: ['rock_big', 'slab'], per: 5, slope: [0, 1.6] }, { what: ['rock', 'rock_tall'], per: 20, slope: [0, 1.4] }, { what: 'log', per: 7 },
      { what: ['banana', 'palm_small'], per: 130, clump: [34, 0.36], set: 1, beyond: 0.8, path: 1.6 }, { what: ['fern_big', 'monstera', 'bird_flower'], per: 460, clump: [24, 0.34], set: 1, beyond: 0.4, path: 1.2 }, { what: 'fern_big', per: 60, by: 'tree' }, { what: 'reeds', per: 220, up: [-0.25, 0.35], clump: [20, 0.5] }, { what: 'lily', per: 420, up: [-1.7, -0.3], clump: [20, 0.42], set: 11, float: true, slope: [0, 1] }],
    grass: [{ kind: 'grass', tall: 0.5, tip: '#bfe85a', density: 50 }, { kind: 'tulip', colors: ['#ff5a3c', '#ff3c7a', '#ffb02a', '#ff6ad0'], tall: 0.6, density: 2.4, width: 0.02, patchy: 1 }],
    sights: ['temple', 'waterfall', 'giant_tree', 'arch'], mossy: 1,
    sky: { time: 'noon', weather: 'fair', haze: 2.2, motes: 'pollen' }, ambience: 'jungle',
  },
  swamp: {
    about: 'Black pools, dead trees and reeds under a green mist.', shape: (t) => (x, z) => { const v = t.n(x, z, 34, 4) + t.n(x, z, 90, 2, 1) * 0.5; return 0.55 + (v > 0 ? v * 2.6 : v * 3.4) * t.hills }, edge: 'forest', horizon: 'hills', far: 0.6, erode: 0.3, level: 0, water: 'swamp', lilies: true, trails: 4, trail: 2.8, cover: 0.75, patchy: 0.7,
    ground: { layers: { a: L('moss', '#2e3a1a #4e5e27 #76803a', 'grass', { tile: 3, accent: '#8f9a4a' }), b: L('mud', '#2c2519 #4b3f29 #6d5e3e', 'mud', { tile: 4 }), cliff: L('rock', '#3f4038 #64655a #8c8b7a', 'rock', { tile: 5 }), path: L('soil', '#4a3b25 #6e5a3a #927a52', 'path', { tile: 3.5, accent: '#6b6650' }), shore: L('mud', '#241f15 #40371f #605330', 'mud', { tile: 4 }) }, grass: '#5d6f2c', tints: ['#cfdcb0', '#efe6bc'] },
    wood: 0.9, leaf: ['#27331c', '#6a7a3a'],
    frame: ['willow', 'tree_dead', 'willow'],
    plants: [
      wall(['willow', 'tree_dead', 'tree_dark'], 220), { what: ['willow', 'tree_dead', 'tree_dark', 'willow'], per: 90, scale: [0.8, 1.3], clump: [44, 0.3], set: 1, clear: 11, path: 2.2, up: [-0.5, 40] }, { what: ['rock', 'rock_flat'], per: 14, up: [-0.6, 40] }, { what: 'log', per: 18, up: [-0.25, 40] }, { what: 'stump', per: 12, up: [-0.2, 40] },
      { what: 'bush_dark', per: 60, clump: [34, 0.4], set: 1 }, { what: 'reeds_dark', per: 1500, up: [-0.55, 0.35], clump: [17, 0.4], path: 0.6 }, { what: 'fern', per: 160, clump: [24, 0.5] }, { what: ['shroom_glow', 'shroom_brown'], per: 90, by: 'tree' }, { what: 'lily', per: 420, up: [-1.7, -0.3], clump: [15, 0.42], set: 11, float: true, slope: [0, 1] }],
    grass: [{ kind: 'grass', tall: 0.52, tip: '#c6c96a', density: 44 }, { kind: 'lavender', colors: ['#d8e27a', '#c0d860', '#e8e8a0', '#b8c050'], tall: 0.6, density: 2, width: 0.018, patchy: 1 }],
    sights: ['tree_circle', 'ruin', 'stone_circle', 'camp'], mossy: 0.95, glow: 0.9,
    sky: { time: 6.8, weather: 'fog', amount: 0.16, haze: 1, tint: '#cbdaa6', motes: 'fireflies' }, ambience: 'swamp',
  },
  desert: {
    about: 'Great dunes, cacti and mesas shimmering in the heat.', shape: (t) => (x, z) => 2 + (duneRidge(t, x, z, 58) * 9.5 * smooth(-0.35, 0.35, t.n(x, z, 130, 2, 5)) + t.n(x, z, 80, 3) * 3 + duneRidge(t, x + 40, z, 21, 3) * 0.9) * t.hills, edge: 'none', horizon: 'dunes', far: 1.25, erode: 0, level: null, tone: { color: '#6fb39a', deep: '#17505a' }, bank: ['reeds', 'reeds_dry', 'agave', 'palm_small'], trails: 0, cover: 0.12, patchy: 1,
    ground: { layers: { a: L('sand', '#b97f3f #dba55c #f3cc88', 'sand', { tile: 5, bump: 1.2 }), b: L('sand', '#a8703a #cd9650 #e9bd79', 'sand', { tile: 3.4, bump: 1.4 }), cliff: L('strata', '#8a4f2c #b9743f #e0a263', 'rock', { tile: 9 }), path: L('cracked', '#a9764a #cb9a65 #e6bf8a', 'path', { tile: 4 }), shore: L('sand', '#8a6236 #b58a55 #d6b27c', 'sand', { tile: 4 }) }, cliff: [0.85, 1.25], bands: 0.7, tints: ['#ffe2c4', '#fff6dc'] },
    frame: ['saguaro', 'saguaro', 'rock_tall'],
    plants: [
      { what: ['cliff', 'slab', 'rock_big', 'spire'], per: 6, scale: [0.8, 1.7], clear: 26, clump: [90, 0.42], beyond: 1.2, slope: [0, 1] }, { what: ['saguaro', 'saguaro', 'cactus_small'], per: 26, clump: [70, 0.4], beyond: 1, clear: 9 }, { what: ['barrel_cactus', 'cactus_small'], per: 20, clump: [40, 0.45] }, { what: 'tree_dead', per: 2.2, scale: [0.7, 1] }, { what: ['rock', 'rock_flat', 'rock_tall'], per: 14, clump: [60, 0.35], beyond: 0.6 },
      { what: ['bush_dry', 'agave'], per: 46, clump: [44, 0.45] }, { what: 'aloe_red', per: 14, clump: [40, 0.55] }, { what: 'stones', per: 30 }],
    grass: [{ kind: 'grass', tall: 0.42, tip: '#f0d080', density: 26, width: 0.014 }],
    sights: ['arch', 'ruin', 'oasis', 'cairn'], mossy: 0.75,
    sky: { time: 'afternoon', weather: 'clear', haze: 1.2, motes: 'dust' }, ambience: 'desert',
  },
  canyon: {
    about: 'Red rock walls in steps, arches and a dry river bed.', shape: (t) => (x, z) => { const v = t.n(x, z, 74, 3) * 0.8 + t.n(x, z, 24, 2, 1) * 0.16, m = Math.sqrt(x * x + z * z) / t.half; return 2 + t.terrace(Math.max(0, v - 0.1 + smooth(0.35, 0.95, m) * 0.22) * 44 * t.hills, 8.5, 0.84) + t.n(x, z, 40, 3, 2) * 1.3 }, edge: 'cliffs', horizon: 'mesas', far: 1.2, erode: 0.55, level: null, tone: { color: '#8fb08e', deep: '#2a5450' }, bank: ['reeds_dry', 'agave'], trails: 4, trail: 3.2, cover: 0.16, patchy: 1,
    ground: { layers: { a: L('soil', '#96502b #c07543 #e2a06a', 'dirt', { tile: 4.5, accent: '#b98560' }), b: L('cracked', '#a35f37 #c98554 #e8b382', 'dirt', { tile: 5 }), cliff: L('strata', '#7c3520 #b45a33 #e39259', 'rock', { tile: 10, accent: '#f0c08a', bump: 1.4 }), path: L('sand', '#b87b4c #dba36c #f2c994', 'path', { tile: 4 }), shore: L('mud', '#6a3a22 #96603c #bf8a5e', 'mud', { tile: 4 }) }, cliff: [0.6, 0.95], bands: 1, tints: ['#ffd8c0', '#fff0d8'] },
    frame: ['saguaro', 'tree_dead', 'rock_big'],
    plants: [
      { what: ['cliff', 'slab', 'cliff'], per: 16, scale: [0.7, 1.35], slope: [0.8, 6], beyond: 1.3, path: 3, clear: 16 }, { what: ['spire'], per: 2.2, scale: [0.6, 1.2], clear: 28, path: 4, slope: [0, 0.6] }, { what: ['rock_big', 'rock_flat', 'rock'], per: 26, slope: [0, 1.4], path: 2 }, { what: ['saguaro', 'cactus_small'], per: 12, clump: [60, 0.45] }, { what: 'tree_dead', per: 4, scale: [0.6, 0.95] },
      { what: ['bush_dry', 'agave', 'bush_dry'], per: 80, clump: [40, 0.4] }, { what: 'aloe_red', per: 20, clump: [30, 0.55] }, { what: 'stones', per: 70, slope: [0, 1] }],
    grass: [{ kind: 'grass', tall: 0.4, tip: '#f4d48a', density: 26, width: 0.014 }],
    sights: ['arch', 'arch', 'cairn', 'ruin'], mossy: 0.45,
    sky: { time: 16.3, weather: 'clear', haze: 1, motes: 'dust', moteAmount: 0.6 }, ambience: 'canyon',
  },
  savanna: {
    about: 'Golden grass to the horizon, flat-topped acacias, rock piles.', shape: roll(110, 3.4, 0.4, 2.6), edge: 'none', horizon: 'plain', far: 1.6, erode: 0.4, level: 0, water: 'lake', lakes: { r: 17, depth: 1.6, count: 1 }, tone: { color: '#b39c5e', deep: '#4a4a2a', clear: 1.1 }, trails: 3, trail: 2.8, cover: 1, patchy: 0.25,
    ground: { layers: { a: L('turf', '#8a6a2a #b8923f #dcbd66', 'grass', { tile: 3.2 }), b: L('soil', '#8f5a30 #b57c48 #d6a36e', 'dirt', { tile: 4, accent: '#a07a55' }), cliff: L('rock', WARM_ROCK, 'rock', { tile: 6 }), path: L('soil', '#94592f #bd8049 #dda870', 'path', { tile: 4, accent: '#a57f58' }), shore: L('cracked', '#6e5233 #98774c #bf9c6c', 'mud', { tile: 4 }) }, grass: '#c79d44', tints: ['#ffe7b4', '#fff4d4'] },
    wood: 0.12, leaf: ['#5a5a24', '#a3a34a'],
    frame: ['acacia', 'acacia', 'rock_big'],
    plants: [
      { what: ['acacia', 'acacia', 'acacia'], per: 9, scale: [0.8, 1.35], clear: 16, beyond: 1.4, path: 3 }, { what: 'baobab', per: 1.1, clear: 30, beyond: 0.8 }, { what: ['rock_big', 'slab'], per: 5, clump: [70, 0.62], set: 6, scale: [0.8, 1.5] }, { what: ['rock', 'rock_flat', 'rock_tall'], per: 26, clump: [70, 0.55], set: 6 }, { what: 'tree_dead', per: 1.5, scale: [0.7, 0.9] },
      { what: ['bush_dry', 'bush'], per: 34, clump: [50, 0.45], beyond: 0.8 }, { what: 'reeds_dry', per: 220, up: [-0.2, 0.35], clump: [16, 0.4] }, { what: 'agave', per: 10 }, { what: 'stones', per: 20 }],
    grass: [{ kind: 'grass', tall: 0.78, tip: '#ffe9a8', tipMix: 0.4, density: 50, width: 0.013, soft: 1.3 }, { kind: 'wheat', colors: ['#f4d890', '#e8c070', '#fff0c0', '#dba85a'], tall: 0.95, density: 7, width: 0.016, patchy: 0.8 }],
    sights: ['baobab_lone', 'kopje', 'cairn', 'ruin'], mossy: 0.3,
    sky: { time: 'golden', weather: 'fair', haze: 1.2, motes: 'dust' }, ambience: 'savanna',
  },
  beach: {
    about: 'White sand, palms and surf along a green shore.', shape: (t) => { const a = 0.35 * (t.rng.next() - 0.5), c = Math.cos(a), s = Math.sin(a); return (x, z) => { const d = c * z + s * x - t.half * 0.2 + t.n(x, z, 62, 2) * 13 + t.n(x, z, 19, 2, 1) * 1.6; return d > 0 ? Math.max(-9, 0.25 - d * 0.075 - Math.max(0, d - 26) * 0.06) : 0.25 - d * 0.052 * (1 - smooth(-34, -8, d) * 0.35) + smooth(-14, -46, d) * (t.n(x, z, 44, 3, 2) * 3.4 + 1.6) * t.hills } }, edge: 'forest', horizon: 'islands', far: 1, erode: 0.4, level: 0, water: 'ocean', waves: 0.55, bank: ['reeds', 'fern_big'], trails: 3, cover: 0.85, patchy: 0.6,
    ground: { layers: { a: L('turf', '#40661f #689230 #9dbb4c', 'grass', { tile: 3.2 }), b: L('sand', SAND, 'sand', { tile: 6, bump: 0.55 }), cliff: L('rock', '#6e665a #9b917f #c6bba2', 'rock', { tile: 6 }), path: L('sand', '#b99a66 #dcc18c #f2dfb2', 'path', { tile: 5, bump: 0.4 }), shore: L('sand', '#c8ac76 #e8d2a0 #fff0cc', 'sand', { tile: 6, bump: 0.45 }) }, shore: 2.3, grass: '#83ab3a', tints: ['#fbf0d8', '#fffaf0'] },
    wood: 0.8, leaf: ['#22501f', '#7aab3e'],
    frame: ['palm', 'palm', 'palm_small'],
    plants: [
      wall(['palm', 'jungle_small', 'palm'], 200, [0.8, 1.2]), { what: ['palm', 'palm', 'palm_small'], per: 64, scale: [0.8, 1.25], clump: [44, 0.4], set: 1, up: [1.1, 30], clear: 9, path: 2.2 }, { what: ['rock_big', 'rock_tall', 'slab'], per: 5, up: [-2.4, 30], scale: [0.7, 1.4], clump: [70, 0.4], clear: 16 }, { what: ['rock', 'rock_flat'], per: 14, up: [-1.2, 30] }, { what: 'log_grey', per: 5, up: [0.4, 2.5] },
      { what: ['bush', 'bush_flower', 'banana'], per: 70, clump: [36, 0.45], set: 1, up: [2, 30] }, { what: ['agave', 'fern_big', 'bird_flower'], per: 80, clump: [28, 0.45], set: 1, up: [1.8, 30] }, { what: 'stones', per: 40, up: [-0.4, 30] }],
    grass: [{ kind: 'grass', tall: 0.5, tip: '#e8eb90', tipMix: 0.3, density: 46, width: 0.014 }, { kind: 'flower', colors: ['#ff6a8a', '#ffd24a', '#ff8f5a', '#ffffff'], tall: 0.42, density: 2, width: 0.015, patchy: 1 }],
    sights: ['arch', 'hut', 'ruin', 'cairn'], mossy: 0.5,
    sky: { time: 'noon', weather: 'fair', haze: 0.8 }, ambience: 'beach',
  },
  island: {
    about: 'A tropical island: a green hill, a ring of sand, sea all around.', shape: (t) => (x, z) => { const r = Math.sqrt(x * x + z * z) / t.half, w = t.n(x, z, 58, 3) * 0.17 + t.n(x, z, 21, 2, 1) * 0.045, d = 0.74 - r + w, ox = x - t.half * 0.3, oz = z + t.half * 0.28, peak = Math.max(0, 1 - Math.sqrt(ox * ox + oz * oz) / (t.half * 0.34)); return d < 0 ? Math.max(-10, d * 34) : 0.1 + smooth(0, 0.13, d) * 1.7 + smooth(0.08, 0.4, d) * (3 + t.n(x, z, 40, 3, 2) * 2.4) * t.hills + peak * peak * (3 - 2 * peak) * (22 + t.n(x, z, 24, 3, 4) * 9) * smooth(0, 0.2, d) }, edge: 'water', horizon: 'islands', far: 1.1, erode: 1.2, level: 0, water: 'ocean', waves: 0.6, bank: ['reeds', 'fern_big'], trails: 3, cover: 0.9, patchy: 0.45,
    ground: { layers: { a: L('turf', '#2f5a1b #4f8629 #82ab3c', 'grass', { tile: 3.2 }), b: L('moss', '#3e5f20 #668a30 #97ac4a', 'grass', { tile: 3.2 }), cliff: L('strata', '#5c5144 #8c7c66 #bba88a', 'rock', { tile: 8, accent: '#6d8a3c' }), path: L('sand', '#b99a66 #dcc18c #f2dfb2', 'path', { tile: 5, bump: 0.4 }), shore: L('sand', '#c8ac76 #e8d2a0 #fff0cc', 'sand', { tile: 6, bump: 0.45 }) }, shore: 1.9, grass: '#639a2c', tints: ['#dcedc4', '#fff6d6'] },
    wood: 0.8, leaf: ['#1f4f1f', '#6fa53a'],
    frame: ['palm', 'palm', 'jungle_small'],
    plants: [
      { what: ['cliff', 'slab'], per: 10, scale: [0.6, 1.1], slope: [0.75, 5], beyond: 1, clear: 20 }, { what: ['palm', 'jungle_small', 'palm', 'palm_small'], per: 110, scale: [0.8, 1.25], clump: [46, 0.36], set: 1, up: [1.0, 60], clear: 10, path: 2.2 }, { what: 'jungle_tree', per: 7, up: [3, 60], clear: 18, scale: [0.6, 0.9] }, { what: ['rock_big', 'rock_tall'], per: 9, up: [-3, 60], slope: [0, 1.4], beyond: 0.8, scale: [0.7, 1.5] }, { what: ['rock', 'rock_flat'], per: 24, up: [-1.4, 60], slope: [0, 1.2] },
      { what: ['bush', 'bush_flower', 'banana'], per: 80, clump: [36, 0.42], set: 1, up: [1.8, 60] }, { what: ['fern_big', 'monstera', 'bird_flower', 'agave'], per: 190, clump: [28, 0.42], set: 1, up: [1.7, 60] }, { what: 'stones', per: 50, up: [-0.4, 60] }, { what: 'log_grey', per: 5, up: [0.4, 2] }],
    grass: [{ kind: 'grass', tall: 0.46, tip: '#d8f07a', density: 54 }, { kind: 'tulip', colors: ['#ff5a7a', '#ffb23c', '#ff7ac8', '#fff08a'], tall: 0.5, density: 2.6, width: 0.018, patchy: 1 }],
    sights: ['temple', 'waterfall', 'hut', 'arch'], mossy: 0.8,
    sky: { time: 'morning', weather: 'fair', haze: 0.8 }, ambience: 'island',
  },
  snow: {
    about: 'Deep snow, dark pines and a frozen lake below white peaks.', shape: roll(76, 5.4, 0.6, 3.4), edge: 'mountains', horizon: 'peaks', far: 1.3, erode: 1, level: 0, water: 'ice', lakes: { r: 25, depth: 2.4, count: 1 }, tone: { color: '#7fb0c4', deep: '#0f3450', clear: 3 }, bank: ['reeds_dry'], trails: 3, trail: 2.6, cover: 0.07, patchy: 1,
    ground: { layers: { a: L('snow', '#a9bedb #dfe9f6 #ffffff', 'snow', { tile: 5, accent: '#ffffff' }), b: L('snow', '#9fb6d6 #d3e0f0 #f8fbff', 'snow', { tile: 3.2, accent: '#ffffff', bump: 1.4 }), cliff: L('rock', '#4b5360 #788291 #aab2bd', 'rock', { tile: 7 }), path: L('snow', '#8ea3bf #b9c8da #dde6f0', 'path', { tile: 3, bump: 1.8 }), shore: L('snow', '#9ab3d0 #cddcec #f2f7fc', 'snow', { tile: 4 }) }, cliff: [0.8, 1.15], tints: ['#dfe9fb', '#fff8f0'] },
    wood: 0.6, peaks: 20, leaf: ['#4a6a78', '#dbe8f4'],
    frame: ['pine_snow', 'pine_snow_tall', 'pine_snow_small'],
    plants: [
      wall(['pine_snow', 'pine_snow_tall', 'pine_snow'], 260, [0.8, 1.3]), { what: ['pine_snow', 'pine_snow_tall', 'pine_snow'], per: 120, scale: [0.75, 1.3], clump: [66, 0.42], set: 1, clear: 13, path: 2.4, slope: [0, 0.8] }, { what: 'pine_snow_small', per: 60, clump: [44, 0.45], set: 1 }, { what: ['rock_big', 'cliff'], per: 6, slope: [0.1, 2], clear: 16 }, { what: ['rock', 'rock_flat', 'rock_tall'], per: 24, slope: [0, 1.4] }, { what: 'tree_dead', per: 4, scale: [0.7, 1] },
      { what: 'bush_snow', per: 50, clump: [40, 0.45], set: 1 }, { what: 'log', per: 4 }, { what: 'stones', per: 30 }],
    grass: [{ kind: 'grass', tall: 0.32, tip: '#f4e8c0', tipMix: 0.7, density: 24, width: 0.013 }],
    sights: ['ice_crystals', 'stone_circle', 'arch', 'cairn'], mossy: 1, crystals: ['#3a7ab8', '#9fd8f4', '#ffffff'],
    sky: { time: 'morning', weather: 'clear', haze: 1.2, motes: 'snowflakes', moteAmount: 0.5 }, ambience: 'snow',
  },
  tundra: {
    about: 'Low moss and heather, boulders and patches of old snow.', shape: roll(92, 4.6, 0.8, 2.6), edge: 'mountains', horizon: 'peaks', far: 0.8, erode: 1, level: 0, water: 'lake', lakes: { r: 15, depth: 1.8, count: 3 }, tone: { color: '#7d9a98', deep: '#1c3a48', clear: 2.6 }, trails: 3, cover: 0.6, patchy: 0.8,
    ground: { layers: { a: L('moss', '#4d4a2a #7a7340 #a89a58', 'grass', { tile: 3, accent: '#a2526a' }), b: L('moss', '#5c3430 #8a4f44 #b87a5c', 'grass', { tile: 3, accent: '#c78f6a' }), cliff: L('rock', '#494b4c #747776 #a2a49f', 'rock', { tile: 6 }), path: L('ash', '#544c42 #7b7164 #a29887', 'path', { tile: 4 }), shore: L('pebbles', '#4a4a48 #767571 #a3a19a', 'gravel', { tile: 4 }), top: L('snow', '#a9bcd2 #d8e3ee #ffffff', 'snow', { tile: 5 }) }, top: [7.5, 6], grass: '#97803e', tints: ['#e6dcd0', '#fbf0dc'] },
    peaks: 34, frame: ['pine_small', 'rock_big', 'rock_tall'],
    plants: [
      { what: ['cliff', 'rock_big'], per: 7, slope: [0.35, 3], beyond: 1.3, clear: 18 }, { what: 'pine_small', per: 26, scale: [0.6, 1.1], clump: [60, 0.5], beyond: 0.8 }, { what: ['rock_big', 'slab'], per: 7, clump: [70, 0.35] }, { what: ['rock', 'rock_flat', 'rock_tall'], per: 46, clump: [60, 0.3], slope: [0, 1.2] },
      { what: 'heather', per: 700, clump: [26, 0.4], set: 3, beyond: 0.5 }, { what: 'bush_dry', per: 60, clump: [36, 0.5] }, { what: 'reeds_dry', per: 260, up: [-0.2, 0.35], clump: [18, 0.45] }, { what: 'stones', per: 130 }],
    grass: [{ kind: 'grass', tall: 0.34, tip: '#f0dc9a', tipMix: 0.35, density: 46, width: 0.013 }, { kind: 'daisy', colors: ['#ffffff', '#fff8e8', '#ffffff', '#f4f4ff'], tall: 0.34, density: 5, width: 0.01, patchy: 1 }],
    sights: ['stone_circle', 'cairn', 'arch', 'ruin'], mossy: 0.7,
    sky: { time: 'morning', weather: 'fair', haze: 1.2, motes: 'snowflakes', moteAmount: 0.4 }, ambience: 'tundra',
  },
  volcano: {
    about: 'Black rock, ash and rivers of lava under a burning mountain.', shape: (t) => (x, z) => { const ox = x + 40, oz = z - t.half - 210, r = Math.sqrt(ox * ox + oz * oz) / 205; return 2.6 + (t.n(x, z, 60, 4) * 4.4 + t.ridge(x, z, 46, 3, 1) * 3.2 - 1) * t.hills + (r < 1 ? (1 - r) ** 1.7 * 185 * (1 + 0.1 * t.n(x, z, 40, 3, 6)) - (1 - smooth(0.06, 0.13, r)) * 60 : 0) }, edge: 'mountains', horizon: 'craters', far: 1.1, erode: 1.3, level: 0, water: 'lava', river: { width: 9, depth: 1 }, lakes: { r: 13, depth: 1.2, count: 1 }, trails: 3, trail: 3, cover: 0,
    ground: { layers: { a: L('ash', '#1c1a1b #353132 #575052', 'dirt', { tile: 4, accent: '#4a4344' }), b: L('basalt', '#141214 #2b2728 #4b4443', 'rock', { tile: 5, accent: '#ff5a14', glow: 0 }), cliff: L('rock', '#1f1c1d #3d3736 #655a55', 'rock', { tile: 6 }), path: L('ash', '#3a3433 #5c5350 #82756e', 'path', { tile: 3.5 }), shore: L('basalt', '#161011 #2c2020 #4d3a34', 'rock', { tile: 4.5, accent: '#ff4a08', glow: 5 }) }, cliff: [0.7, 1.1], shore: 1.5, tints: ['#e4dcdc', '#fff0e6'] },
    frame: ['tree_black', 'rock_tall', 'spire'],
    plants: [
      { what: ['cliff', 'spire', 'cliff'], per: 9, scale: [0.6, 1.2], slope: [0.3, 5], beyond: 1.4, clear: 20 }, { what: ['spire'], per: 3, scale: [0.35, 0.75], clear: 18 }, { what: ['rock_big', 'rock_tall'], per: 20, slope: [0, 1.6] }, { what: ['rock', 'rock_flat', 'rock_tall'], per: 60, slope: [0, 1.6], up: [0.2, 90] }, { what: 'tree_black', per: 14, clump: [60, 0.4], scale: [0.7, 1.1] }, { what: 'crystal_small', per: 14, clump: [40, 0.6] }, { what: 'stones', per: 120, slope: [0, 1.2] }],
    grass: [],
    sights: ['arch', 'crystal_heart', 'ruin', 'spires'], mossy: 0.35, crystals: ['#7a1408', '#ff5a1a', '#ffd070'],
    sky: { time: 18.75, weather: 'ash', amount: 0.16, haze: 0.6, tint: '#d2a4ac', motes: 'embers' }, ambience: 'volcano',
    // Streams of lava that find their way down the flank of the mountain.
    extra: ({ g, land, size }) => { for (const [from, width] of [[-0.75, 7], [0.1, 10], [0.62, 6]]) { const path: [number, number, number][] = []; let a = from; for (let r = 24; r < 196; r += 7) { const at = (b: number) => ({ x: Math.sin(b) * r - 40, z: size / 2 + 210 - Math.cos(b) * r }); let low = 1e9, best = a; for (let k = -3; k <= 3; k++) { const p = at(a + k * 0.035), y = land.full(p.x, p.z) + Math.abs(k) * 0.25; if (y < low) { low = y; best = a + k * 0.035 } } a = best; const p = at(a); path.push([p.x, land.full(p.x, p.z) + (r < 165 ? 4 : 1.6), p.z]) } g.water({ kind: 'lava', path, width }) } },
  },
  alien: {
    about: 'Teal moss, glowing plants and stone spires under strange planets.', shape: (t) => (x, z) => { const s = t.n(x, z, 30, 2, 3), m = Math.sqrt(x * x + z * z) / t.half; return 3 + (t.n(x, z, 70, 3) * 5 + Math.abs(t.n(x, z, 34, 2, 1)) * 3.4) * t.hills + smooth(0.3, 0.5, s) * 15 * smooth(0.25, 0.5, m) }, edge: 'cliffs', horizon: 'spires', far: 1.2, erode: 0.7, level: 0, water: 'slime', lakes: { r: 18, depth: 2.4, count: 2 }, bank: ['fan_plant', 'bulbs'], trails: 4, cover: 0.7, patchy: 0.6,
    ground: { layers: { a: L('cellular', '#123c44 #1f6a69 #45a48d', 'grass', { tile: 4, accent: '#7dffd8', glow: 0.7 }), b: L('moss', '#3b1f55 #6a3a86 #a266b0', 'grass', { tile: 3.5, accent: '#ff9be8' }), cliff: L('strata', '#2d1f42 #54406e #8b72a2', 'rock', { tile: 8, accent: '#5fd0c4' }), path: L('ash', '#6b5a86 #9786ae #c5b6d4', 'path', { tile: 4 }), shore: L('cellular', '#1c4a3c #37846a #7cd0a4', 'mud', { tile: 3.5, accent: '#b8ff9a', glow: 0.8 }) }, grass: '#2b8f86', tints: ['#cfe0ff', '#f6e6ff'] },
    wood: 0.4, leaf: ['#1f5a62', '#8a4aa8'],
    frame: ['tree_teal', 'coil', 'tree_violet'],
    plants: [
      { what: ['spire', 'cliff'], per: 7, scale: [0.7, 1.4], slope: [0, 5], beyond: 1.5, clear: 24, clump: [70, 0.3] }, { what: ['tree_teal', 'tree_violet', 'coil'], per: 60, clump: [52, 0.36], set: 1, clear: 12, path: 2.2, beyond: 0.9 }, { what: 'giant_shroom_violet', per: 7, clear: 16, scale: [0.8, 1.6] }, { what: ['bulbs', 'bulbs_pink', 'pod'], per: 70, clump: [38, 0.38], set: 1, beyond: 0.6 }, { what: ['rock', 'rock_tall'], per: 20 },
      { what: ['bush_teal', 'bush_violet'], per: 70, clump: [36, 0.4], set: 1 }, { what: 'fan_plant', per: 190, clump: [24, 0.45], set: 4 }, { what: 'crystal_small', per: 26, clump: [40, 0.5] }, { what: 'shroom_glow', per: 120, by: 'tree' }],
    grass: [{ kind: 'grass', tall: 0.46, tip: '#a8ffe8', tipMix: 0.4, density: 46, soft: 1.4 }, { kind: 'tulip', colors: ['#ff8af0', '#8affd8', '#ffd88a', '#b48aff'], tall: 0.56, density: 4, width: 0.018, patchy: 1, glow: 0.8 }],
    sights: ['crystal_heart', 'arch', 'spires', 'stone_circle'], mossy: 0.7, crystals: ['#5a1a8a', '#c05aff', '#ffc8ff'], glow: 1.3,
    sky: { time: 'golden', weather: 'clear', haze: 1.2, tint: '#c09aff', stars: 2, motes: 'spores', planets: [{ kind: 'gas', rings: true, yaw: 0.42, pitch: 0.36, size: 0.5 }, { kind: 'ice', yaw: -0.5, pitch: 0.5, size: 0.16 }] }, ambience: 'alien',
  },
  moon: {
    about: 'Grey dust and craters under a black sky.', shape: (t) => { const cr: [number, number, number][] = Array.from({ length: 26 }, () => [t.rng.range(-1.3, 1.3) * t.half, t.rng.range(-1.3, 1.3) * t.half, 4 + t.rng.next() ** 3 * 26] as [number, number, number]).filter((c) => Math.sqrt(c[0] ** 2 + c[1] ** 2) > c[2] + 12); return (x, z) => { let h = 3 + (t.n(x, z, 95, 3) * 4 + t.n(x, z, 18, 3, 1) * 0.6) * t.hills; for (const c of cr) { const dx = x - c[0], dz = z - c[1], d = Math.sqrt(dx * dx + dz * dz) / c[2]; if (d < 1.7) h += c[2] * 0.2 * (d < 1 ? Math.max(-1, d * d * 1.7 - 1.1) + 0.0 : 0.6 * (1 - smooth(1, 1.7, d))) } return h } }, edge: 'mountains', horizon: 'craters', far: 1.4, erode: 0.25, level: null, trails: 0, cover: 0,
    ground: { layers: { a: L('ash', '#5b5a5c #85848a #b3b2b8', 'dirt', { tile: 5, accent: '#7f7e84' }), b: L('ash', '#4d4c50 #717076 #9b9aa2', 'dirt', { tile: 3.2, accent: '#8e8d95' }), cliff: L('rock', '#504f54 #7c7b82 #aeadb4', 'rock', { tile: 6 }) }, cliff: [0.75, 1.2], tints: ['#e6e6ee', '#fffdf6'] },
    frame: ['rock_big', 'rock_tall'],
    plants: [
      { what: ['cliff', 'rock_big'], per: 5, slope: [0.3, 4], beyond: 1.4, clear: 18 }, { what: ['rock_big', 'rock_tall'], per: 4 }, { what: ['rock', 'rock_flat'], per: 26, clump: [60, 0.3], beyond: 0.6 }, { what: 'stones', per: 90 }],
    grass: [], sights: [], mossy: 0.7,
    sky: { space: true, time: 'afternoon', planets: [{ kind: 'earth', yaw: 0.35, pitch: 0.34, size: 0.34 }] }, ambience: 'moon',
  },
  farmland: {
    about: 'Fields of wheat and furrows, hedges, a pond, low hills around.', shape: roll(120, 3, 0.25, 2.4), edge: 'forest', horizon: 'hills', far: 0.7, erode: 0.3, level: 0, water: 'lake', lakes: { r: 13, depth: 1.8, count: 1 }, tone: { color: '#86a668', deep: '#25493a', clear: 1.6 }, lilies: true, trails: 4, trail: 3.4, cover: 0.9, patchy: 0.2,
    ground: { layers: { a: L('turf', '#4a6a1f #6f932e #a3b94a', 'grass', { tile: 3.2 }), b: L('furrows', '#5a3d23 #85603a #ab8455', 'dirt', { tile: 6 }), cliff: L('rock', GREY_ROCK, 'rock', { tile: 5 }), path: L('soil', '#7d5c38 #a78354 #cbab7a', 'path', { tile: 3.5, accent: '#9a9080' }), shore: L('mud', '#5b4830 #846b49 #ab9067', 'mud', { tile: 4 }) }, grass: '#84a236', tints: ['#eaf0c8', '#fff4d0'] },
    wood: 0.45, leaf: ['#2a4a1c', '#76a03a'],
    frame: ['oak', 'apple', 'poplar'],
    plants: [
      wall(['oak', 'poplar', 'birch', 'oak'], 170), { what: ['oak', 'apple', 'oak_big'], per: 12, scale: [0.85, 1.25], clear: 16, path: 2.6 }, { what: 'poplar', per: 8, clump: [70, 0.55], path: 2.2 }, { what: 'rock', per: 5 }, { what: ['bush', 'bush_flower'], per: 26, clump: [44, 0.5] }, { what: 'reeds', per: 420, up: [-0.25, 0.35], clump: [18, 0.4] }, { what: 'stones', per: 12 }, { what: 'lily', per: 620, up: [-1.7, -0.3], clump: [18, 0.42], set: 11, float: true, slope: [0, 1] }],
    grass: [{ kind: 'grass', tall: 0.36, tip: '#e6ea86', density: 54 }, { kind: 'wheat', colors: ['#f0c85a', '#e8b848', '#ffdf8a', '#f4d070'], tall: 0.86, density: 24, width: 0.019, patchy: 1, patch: 3 }, { kind: 'flower', colors: ['#ff3c2a', '#ff5a3a', '#ff4a30', '#ff6a4a'], tall: 0.5, density: 4, width: 0.014, patchy: 1, patch: 1 }, { kind: 'daisy', colors: ['#ffffff', '#ffe04a', '#ffffff', '#ffd23c'], tall: 0.34, density: 4, width: 0.012, patchy: 1 }],
    sights: ['farm', 'giant_tree', 'hay', 'hay'], mossy: 0.5,
    sky: { time: 'morning', weather: 'fair', motes: 'pollen' }, ambience: 'farmland',
  },
  graveyard: {
    about: 'Crooked trees, tombstones and ground fog in the moonlight.', shape: roll(54, 4.2, 0.7, 3), edge: 'forest', horizon: 'hills', far: 0.8, erode: 0.5, level: null, tone: { color: '#4f6258', deep: '#0d1614', clear: 0.9 }, bank: ['reeds_dark'], trails: 4, trail: 2.6, cover: 0.7, patchy: 0.6,
    ground: { layers: { a: L('turf', '#26331f #415232 #657347', 'grass', { tile: 3.2 }), b: L('soil', '#2f271f #4d4135 #6f604f', 'dirt', { tile: 3.5, accent: '#6a665c' }), cliff: L('rock', '#3c3e42 #61646a #8d9095', 'rock', { tile: 5.5 }), path: L('cobble', '#3f3e3c #6a6964 #96948c', 'path', { tile: 3.2, accent: '#3a3a26' }), shore: L('mud', '#231d16 #40372b #5f5342', 'mud', { tile: 4 }) }, grass: '#4c5e38', tints: ['#cfd8dc', '#e8e4d8'] },
    wood: 0.9, leaf: ['#1a241e', '#4a5a48'],
    frame: ['tree_black', 'tree_dead', 'cypress'],
    plants: [
      wall(['tree_dark', 'cypress', 'tree_black'], 230), { what: ['tree_black', 'tree_dead', 'cypress', 'tree_dark'], per: 60, scale: [0.8, 1.3], clump: [46, 0.3], clear: 11, path: 2 }, { what: ['rock', 'rock_flat'], per: 14 }, { what: 'log_grey', per: 7 }, { what: 'stump', per: 6 },
      { what: 'bush_dark', per: 60, clump: [34, 0.42] }, { what: 'fern', per: 70, clump: [24, 0.55] }, { what: ['shroom_glow', 'shroom_brown'], per: 60, by: 'tree' }, { what: 'stones', per: 30 }],
    grass: [{ kind: 'grass', tall: 0.42, tip: '#b8c49a', density: 46 }, { kind: 'daisy', colors: ['#e8f0ff', '#d8d8ff', '#ffffff', '#c8d8ff'], tall: 0.34, density: 3, width: 0.011, patchy: 1, glow: 0.12 }],
    sights: ['graves', 'graves', 'ruin', 'stone_circle'], mossy: 0.7, glow: 1.2,
    sky: { time: 'night', weather: 'fog', amount: 0.4, haze: 1.2, moon: 1 }, ambience: 'graveyard',
  },
  wasteland: {
    about: 'Cracked earth, craters, dead trees and a poisoned pool.', shape: (t) => { const cr: [number, number, number][] = Array.from({ length: 9 }, () => [t.rng.range(-0.9, 0.9) * t.half, t.rng.range(-0.9, 0.9) * t.half, 5 + t.rng.next() * 9] as [number, number, number]).filter((c) => Math.sqrt(c[0] ** 2 + c[1] ** 2) > c[2] + 14); return (x, z) => { let h = 2.8 + (t.n(x, z, 80, 4) * 4.2 + t.n(x, z, 20, 2, 1) * 0.6) * t.hills; for (const c of cr) { const dx = x - c[0], dz = z - c[1], d = Math.sqrt(dx * dx + dz * dz) / c[2]; if (d < 1.8) h += c[2] * 0.2 * (d < 1 ? d * d * 1.5 - 1 : 0.5 * (1 - smooth(1, 1.8, d))) } return h } }, edge: 'cliffs', horizon: 'mesas', far: 0.7, erode: 0.8, level: 0, water: 'toxic', lakes: { r: 14, depth: 1.6, count: 2 }, trails: 4, trail: 4, cover: 0.2, patchy: 1,
    ground: { layers: { a: L('cracked', '#5e4a35 #8a7050 #b5976d', 'dirt', { tile: 4.5 }), b: L('soil', '#4e4030 #746049 #9b846a', 'dirt', { tile: 4, accent: '#7d776c' }), cliff: L('rock', '#4d4238 #7a6b5b #a89580', 'rock', { tile: 6 }), path: L('ash', '#5b5145 #81766a #a89c8d', 'path', { tile: 4 }), shore: L('mud', '#3c4022 #5f6630 #8b9240', 'mud', { tile: 4 }) }, bands: 0.4, grass: '#8f7d48', tints: ['#f0dcc4', '#fff2da'] },
    frame: ['tree_dead', 'rock_big', 'tree_black'],
    plants: [
      { what: ['cliff', 'slab'], per: 10, slope: [0.7, 6], beyond: 1.4, clear: 18 }, { what: ['rock_big', 'slab', 'rock_tall'], per: 9 }, { what: ['rock', 'rock_flat'], per: 36, slope: [0, 1.3] }, { what: ['tree_dead', 'tree_black'], per: 14, scale: [0.7, 1.1], clump: [60, 0.3] }, { what: 'log_grey', per: 7 },
      { what: 'bush_dry', per: 70, clump: [38, 0.42] }, { what: 'agave', per: 10 }, { what: 'reeds_dry', per: 160, up: [-0.2, 0.3], clump: [18, 0.5] }, { what: 'stones', per: 110 }],
    grass: [{ kind: 'grass', tall: 0.4, tip: '#e0c88a', density: 28, width: 0.014 }],
    sights: ['ruin', 'spires', 'arch', 'cairn'], mossy: 0.5,
    sky: { time: 'afternoon', weather: 'dust', amount: 0.42, haze: 1.1, tint: '#ffd9a8', motes: 'dust' }, ambience: 'wasteland',
  },
  mushroom: {
    about: 'Giant mushrooms and glowing spores in a violet dusk.', shape: roll(56, 5.4, 0.9, 3.4), edge: 'forest', horizon: 'hills', far: 1.2, erode: 0.4, level: 0, water: 'lake', lakes: { r: 17, depth: 2.4, count: 2 }, tone: { color: '#5fc0b8', deep: '#1f2f66' }, bank: ['reeds', 'shroom_glow'], trails: 4, cover: 0.7, patchy: 0.55,
    ground: { layers: { a: L('moss', '#1f3f35 #35695a #5f9a80', 'grass', { tile: 3, accent: '#9fe0c0' }), b: L('moss', '#3e2a4a #63476f #93719a', 'grass', { tile: 3, accent: '#e0a0d8' }), cliff: L('rock', '#3b3548 #615a72 #91889e', 'rock', { tile: 5.5 }), path: L('soil', '#4c3a42 #755d62 #a08688', 'path', { tile: 3.5, accent: '#b8a4a8' }), shore: L('moss', '#1d4648 #347478 #64a8a4', 'mud', { tile: 3, accent: '#7ffff0' }) }, grass: '#3f8a6c', tints: ['#d0dcf4', '#f8e8f4'] },
    wood: 0.8, leaf: ['#1c4a4a', '#8a4a9a'],
    frame: ['giant_shroom', 'giant_shroom_blue', 'giant_shroom_violet'],
    plants: [
      wall(['giant_shroom', 'giant_shroom_blue', 'giant_shroom_violet', 'tree_teal'], 130, [0.8, 1.6]), { what: ['giant_shroom', 'giant_shroom_blue', 'giant_shroom_violet'], per: 62, scale: [0.45, 1.5], clump: [54, 0.25], set: 1, clear: 13, path: 2.6 }, { what: ['tree_teal'], per: 18, scale: [0.7, 1] }, { what: ['rock_big', 'rock'], per: 16, slope: [0, 1.2] },
      { what: ['bush_teal', 'bush_violet'], per: 60, clump: [36, 0.4] }, { what: 'fern', per: 150, clump: [24, 0.45] }, { what: ['shroom_red', 'shroom_glow', 'shroom_glow'], per: 520, clump: [20, 0.4], scale: [0.9, 2.4] }, { what: ['bulbs', 'bulbs_pink'], per: 26, clump: [40, 0.45] }, { what: 'log', per: 7 }, { what: 'stones', per: 40 }],
    grass: [{ kind: 'grass', tall: 0.4, tip: '#a0f0d0', tipMix: 0.35, density: 48 }, { kind: 'bell', colors: ['#7affe0', '#b48aff', '#ff9ae8', '#7ac8ff'], tall: 0.44, density: 5, width: 0.018, patchy: 1, glow: 0.9 }],
    sights: ['shroom_ring', 'crystal_heart', 'giant_tree', 'stone_circle'], mossy: 0.9, crystals: ['#1f6a8a', '#4fe0d8', '#e0fff4'], glow: 1.4,
    sky: { time: 18.9, weather: 'clear', haze: 1.2, tint: '#cdbcf6', stars: 1.5, motes: 'spores' }, ambience: 'mushroom',
  },
  crystal: {
    about: 'Shining crystals on dark blue rock beneath the stars.', shape: (t) => (x, z) => 3.2 + t.terrace((t.n(x, z, 58, 3) * 7.5 + t.ridge(x, z, 64, 3, 1) * 5) * t.hills, 3.1, 0.62) + t.n(x, z, 20, 2, 2) * 0.5, edge: 'cliffs', horizon: 'spires', far: 0.9, erode: 0.3, level: 0, water: 'lake', lakes: { r: 18, depth: 3, count: 1 }, tone: { color: '#7fa8ec', deep: '#20246a', clear: 4 }, bank: ['crystal_small'], trails: 4, cover: 0.3, patchy: 0.9,
    ground: { layers: { a: L('ash', '#33344a #55587a #8a8db0', 'dirt', { tile: 4, accent: '#98a4d8' }), b: L('facets', '#33375c #5a679e #a2b6ea', 'rock', { tile: 4, accent: '#c4dcff' }), cliff: L('facets', '#2a2a42 #50516e #8a8cac', 'rock', { tile: 6, accent: '#a8b2ea' }), path: L('pebbles', '#5f5e78 #9291aa #c8c7da', 'path', { tile: 3.5 }), shore: L('facets', '#2a4680 #4a80c0 #9ad0f0', 'rock', { tile: 3.5, accent: '#d0f0ff' }) }, grass: '#7c90d2', tints: ['#dcdcff', '#ffe8fa'] },
    frame: ['crystal', 'crystal', 'tree_violet'],
    plants: [
      { what: ['cliff', 'spire'], per: 9, scale: [0.6, 1.2], slope: [0.5, 6], beyond: 1.5, clear: 20 }, { what: 'crystal_giant', per: 2.4, scale: [0.5, 1.1], clear: 26, beyond: 2, path: 5 }, { what: 'crystal', per: 60, scale: [0.6, 1.9], clump: [44, 0.36], set: 1, clear: 10, path: 1.8, beyond: 0.8, slope: [0, 1] }, { what: ['rock_big', 'rock_tall', 'rock'], per: 26, slope: [0, 1.4] }, { what: 'crystal_small', per: 260, clump: [28, 0.36], set: 1, slope: [0, 1.2] }, { what: ['tree_violet'], per: 9, scale: [0.7, 1.1] }, { what: 'bush_violet', per: 24, clump: [36, 0.5] }, { what: 'stones', per: 70 }],
    grass: [{ kind: 'grass', tall: 0.36, tip: '#c8d0ff', tipMix: 0.4, density: 34 }, { kind: 'bell', colors: ['#8ac8ff', '#c89aff', '#ffb0f0', '#a0fff0'], tall: 0.4, density: 4, width: 0.018, patchy: 1, glow: 0.9 }],
    sights: ['crystal_heart', 'arch', 'spires', 'stone_circle'], mossy: 0.4, crystals: ['#2a2ab8', '#7a7aff', '#ffd0ff'], glow: 1.2,
    sky: { time: 'night', weather: 'clear', haze: 0.9, tint: '#c2c8f4', stars: 2, moon: 1, motes: 'spores', moteColor: '#cfd8ff' }, ambience: 'crystal',
  },
  cherry: {
    about: 'Cherry trees in blossom, soft green hills, drifting petals.', shape: roll(72, 5.4, 0.4, 3.6), edge: 'forest', horizon: 'peaks', far: 0.8, erode: 0.7, level: 0, water: 'lake', lakes: { r: 21, depth: 2.6, count: 1 }, tone: { color: '#7fb3a2', deep: '#1b4655' }, lilies: true, trails: 4, trail: 2.8, cover: 0.95, patchy: 0.3,
    ground: { layers: { a: L('turf', '#466a2a #6d9640 #a2bf60', 'grass', { tile: 3.2 }), b: L('litter', '#7a7a4a #c79a98 #f3c6d0', 'leaves', { tile: 2.8, accent: '#ffb3cc' }), cliff: L('rock', '#5e5c5a #8b8884 #b9b4ac', 'rock', { tile: 5.5 }), path: L('pebbles', '#7b736a #a89f92 #d6cdbd', 'gravel', { tile: 3.5 }), shore: L('pebbles', '#63605a #908b80 #bdb6a6', 'gravel', { tile: 4 }) }, grass: '#7fa648', tints: ['#e8f0d8', '#fff2ea'] },
    wood: 0.8, peaks: 66, leaf: ['#3f6a2c', '#f0a8c0'],
    frame: ['cherry_tree', 'cherry_tree', 'cherry_white'],
    plants: [
      wall(['cherry_tree', 'oak', 'cherry_white', 'pine'], 190), { what: ['cherry_tree', 'cherry_tree', 'cherry_white'], per: 52, scale: [0.8, 1.3], clump: [60, 0.38], set: 1, clear: 12, path: 2.4 }, { what: 'bamboo', per: 26, clump: [50, 0.6], set: 8, path: 2.2 }, { what: ['pine'], per: 6, scale: [0.6, 0.9] }, { what: ['rock_big', 'rock_flat'], per: 7 }, { what: ['rock', 'rock_tall'], per: 16 },
      { what: ['bush', 'bush_flower', 'bush_white'], per: 60, clump: [40, 0.42], beyond: 0.8 }, { what: 'fern', per: 70, clump: [24, 0.5] }, { what: 'reeds', per: 320, up: [-0.25, 0.3], clump: [18, 0.45] }, { what: 'stones', per: 40 }, { what: 'lily', per: 560, up: [-1.7, -0.3], clump: [24, 0.42], set: 11, float: true, slope: [0, 1] }],
    grass: [{ kind: 'grass', tall: 0.36, tip: '#eef2a0', density: 58 }, { kind: 'flower', colors: ['#ffb0cc', '#ffffff', '#ff8ab8', '#ffe0ec'], tall: 0.38, density: 5, width: 0.013, patchy: 1 }, { kind: 'daisy', colors: ['#ffffff', '#ffffff', '#fff0b0', '#ffffff'], tall: 0.28, density: 4, width: 0.011, patchy: 1, patch: 2 }],
    sights: ['torii', 'giant_cherry', 'stone_circle', 'cairn'], mossy: 0.7,
    sky: { time: 'morning', weather: 'fair', haze: 1.2, motes: 'petals' }, ambience: 'cherry',
  },
}

