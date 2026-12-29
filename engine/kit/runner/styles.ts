// What a way looks like: one short record for each kind of place. All 22 landscapes of g.world are styles too, with their ground, plants, sky and sounds; what
// stands on the way there follows from what grows and lies there.
import type { MusicStyle } from '../../audio/music'
import { BIOMES, type BiomeName } from '../../world/biomes'
import type { SkyOptions } from '../../world/sky'
import type { StyleDef } from '../../world/track/style'
import type { Palette, RunnerShapeName } from './models'
import type { Need } from './patterns'
import type { Edge } from './places'
import type { RunnerChaserOptions, RunnerRide } from './setup'
import type { RunnerModel } from './stretch'
import type { Lay } from './strip'

/** The surface of the way: a pattern, or a model of your own that is laid one behind the other. */ export type RunnerRoad = StyleDef['pattern'] | Exclude<RunnerModel, string>
export type RunnerBeside = 'land' | 'street' | 'roofs' | 'ruins' | 'river' | 'stars'
/** What stands on the way, by its kind: names of the kit's own drawings, of plants and stones of g.scatter, of library models, or models of your own; in a list one of them each time. */
export interface RunnerThingsOptions {
  /** To be jumped over. Ours: 'barrier' 'cones' 'crates' 'beam' 'ruin' 'pipes' 'graves' 'beams'. */ low?: Thing
  /** To slide under. Ours: 'boom' 'fallen' 'lintel' 'washing' 'highBeams'. */ high?: Thing
  /** To go round. Ours: 'street' 'boulders' 'stump' 'idol' 'roofs' 'tomb' 'pods'. */ wall?: Thing
  /** To run on top of. Ours: 'bank' 'mesa' 'basalt' 'logs' 'terrace' 'crypt' 'haycart' 'cargo' 'module' 'tram' 'container' 'shed'. */ deck?: Thing
  /** Up onto one of those, or into the air. Ours: 'plankRamp' 'stoneRamp' 'metalRamp'. */ ramp?: Thing
  /** To grind along. Ours: 'pipeRail' 'poleRail'. */ rail?: Thing
  /** A wall beside the way to run along. Ours: 'board' 'face'. */ side?: Thing
  /** What comes towards him. Ours: 'car' 'roundStone' 'crates' 'drone' 'drift'. */ mover?: Thing
  /** What rolls across. Ours: 'barrel' 'rollingLog' 'roundStone'. */ roller?: Thing
  /** What stands across the way at the finish. */ finish?: RunnerModel
}
/** Colours, as '#rrggbb', of what the kit itself draws. */
export interface RunnerPaletteOptions {
  /** Boards. */ wood?: string
  /** Bark, posts, dark wood. */ bark?: string
  /** Walls and rocks. */ stone?: string
  /** Their lighter parts. */ stone2?: string
  metal?: string
  /** The colour one notices first: stripes, cars, cloth. */ main?: string
  /** What goes with it: the other stripe. */ second?: string
  /** Lights, arrows, small things. */ accent?: string
  leaf?: string
  /** What lies on everything: moss, snow, sand. */ top?: string
}
type Thing = RunnerModel | RunnerModel[]
export interface RunnerStyleOptions {
  /** The style it begins with. */
  like?: RunnerStyleName
  /** The landscape beside the way, as in g.world. */
  land?: BiomeName
  /** The surface of the way: 'asphalt' 'earth' 'sand' 'snow' 'ice' 'planks' 'cobbles' 'plastic' 'panels' 'glow'; or a model of yours, laid one behind the other for as long as it is deep: rails, ropes, keys. */
  road?: RunnerRoad
  /** Its two colours, between which it wanders. */
  colors?: [string, string]
  /** What stands on it, by kind: { low: 'log', wall: ['boulders', myStatue] }. */
  things?: RunnerThingsOptions
  /** Colours of what stands on it: { main: '#d8432f', accent: '#ffc21f' }. */
  palette?: RunnerPaletteOptions
  /** Sky, light and weather, as for g.sky. */
  sky?: SkyOptions
  /** Kind of music, unless the game plays some of its own. */
  music?: MusicStyle | false
  /** Sound of the place, as for g.ambience. */
  ambience?: string
  /** Metres that hills beside it go up and down. */
  hills?: number
  /** What stands beside it by itself: 'land' 'street' 'roofs' 'ruins' 'river' 'stars', or false: nothing but what your pieces bring. Models of yours, or names, stand among it: beside: [teapot, 'rock']. Default as in the style it begins with. */
  beside?: RunnerBeside | false | RunnerModel | (RunnerBeside | false | RunnerModel)[]
  /** @internal */ lay?: Lay; /** @internal */ free?: boolean; /** @internal */ flies?: boolean; /** @internal */ water?: boolean; /** @internal Walls stand beside it, so there may be corners. */ walled?: boolean
  /** @internal */ speed?: [number, number]; /** @internal */ has?: Need[]; /** @internal */ ride?: RunnerRide; /** @internal */ chaser?: RunnerChaserOptions; /** @internal */ bends?: { radius?: number; down?: number; waves?: number; round?: number }; /** @internal */ line?: Partial<StyleDef>; /** @internal What feet are heard on. */ surface?: string; /** @internal What lines the way. */ edge?: Edge; /** @internal Models of the game's own that stand beside it. */ stands?: RunnerModel[]; /** @internal */ graves?: boolean; /** @internal The way goes down a mountain, high over the clouds. */ falls?: boolean
}
const PAL: Palette = { wood: '#b98552', bark: '#5d4632', stone: '#8d8a80', stone2: '#a8a498', metal: '#6b7280', main: '#d8432f', second: '#f6efe0', accent: '#ffb31f', leaf: '#5f8f34', top: '#6f9a3a' }
/** What lies and stands about in the open, by the kind of land. */
const WOODS: RunnerThingsOptions = { low: ['log', 'log', 'crates'], high: 'fallen', wall: ['rock_big', 'rock_tall', 'stump', 'rock'], deck: ['bank', 'logs'], ramp: 'plankRamp', rail: 'poleRail', side: 'face', mover: 'roundStone', roller: 'rollingLog' }, ROCKS: RunnerThingsOptions = { ...WOODS, low: ['ruin', 'log'], wall: ['rock_big', 'rock_tall', 'rock'], deck: 'bank', roller: 'roundStone' }
interface Wild { edge?: Edge; graves?: boolean; pal?: Partial<Palette>; road?: RunnerRoad; colors?: [string, string]; things?: RunnerThingsOptions; lay?: Lay; chaser?: string; tall?: number; music: MusicStyle; bends?: RunnerStyleOptions['bends']; surface?: string }
const WILD: Record<BiomeName, Wild> = {
  meadow: { music: 'folk', chaser: 'cow', tall: 1.7 }, forest: { music: 'folk', chaser: 'bear', tall: 2 }, pinewood: { music: 'folk', chaser: 'wolf', tall: 1.4, pal: { bark: '#6b4a33' } }, autumn: { music: 'folk', chaser: 'bear', tall: 2, pal: { top: '#c98a34', leaf: '#d9822a' } },
  jungle: { music: 'tribal', chaser: 'tiger', tall: 1.5, things: { ...WOODS, low: ['log', 'ruin'], wall: ['idol', 'rock_big', 'rock_tall'], deck: ['terrace', 'bank'] }, edge: 'rope', pal: { stone: '#7d8068', stone2: '#96977c' } }, swamp: { music: 'tribal', chaser: 'frog', tall: 1.8, edge: 'rope', things: { ...WOODS, deck: 'logs' }, road: 'planks', colors: ['#6d5a40', '#85704f'], surface: 'wood' },
  desert: { music: 'western', chaser: 'lion', tall: 1.6, things: { ...ROCKS, deck: 'mesa' }, pal: { top: '#e9bd79', leaf: '#8a9a4a' } }, canyon: { music: 'western', chaser: 'bat', tall: 1.3, edge: 'rope', things: { ...ROCKS, deck: 'mesa' }, lay: { hills: 1, left: [17, 5, 9], right: [15, 6, 10] }, pal: { stone: '#b56a42', stone2: '#d18a5c', top: '#d99a66' } }, savanna: { music: 'tribal', chaser: 'elephant', tall: 2.6, things: { ...WOODS, deck: ['mesa', 'logs'] }, pal: { top: '#c9a24a', leaf: '#a8a04a', bark: '#7a5a3c' } },
  beach: { music: 'pirate', chaser: 'crab', tall: 1.5, edge: 'rope', things: { ...WOODS, deck: 'cargo' }, bends: { radius: 210, waves: 0, round: 430 }, lay: { hills: 0.7, left: [4, 4, 16], right: [-5, 2.5, 13] }, pal: { top: '#ecd8a6', leaf: '#6f9a3c' } }, island: { music: 'pirate', chaser: 'monkey', tall: 1.5, edge: 'rope', things: { ...WOODS, deck: ['cargo', 'bank'] }, bends: { radius: 180, waves: 0, round: 400 }, lay: { hills: 1.2, left: [8, 4, 13], right: [-6, 2.5, 11] } },
  snow: { music: 'winter', chaser: 'imp', edge: 'poles', things: { ...WOODS, low: ['log'], wall: ['rock_big', 'rock_tall', 'rock'], deck: 'bank', roller: 'roundStone' }, pal: { top: '#f6faff', stone: '#76808f', stone2: '#a9c9e6', bark: '#54402f', leaf: '#cfe0ee' }, road: 'snow', colors: ['#c3d6ec', '#dfeaf6'], bends: { down: 0.2, waves: 2.4, radius: 120 }, lay: { hills: 2.2 }, surface: 'snow' }, tundra: { music: 'winter', chaser: 'wolf', tall: 1.5, edge: 'wall', things: ROCKS, pal: { top: '#a8a068' } },
  volcano: { music: 'heavymetal', chaser: 'dragon', tall: 2.4, edge: 'wall', things: { ...ROCKS, low: 'ruin', deck: 'basalt' }, road: 'cobbles', colors: ['#4a4344', '#5f5656'], pal: { stone: '#4a4040', stone2: '#6a5c58', top: '#2c2626', leaf: '#3a3030', accent: '#ff6a1a' } }, alien: { music: 'synthwave', chaser: 'alien', tall: 1.8, edge: 'lights', things: { ...ROCKS, high: 'fallen' }, pal: { stone: '#54406e', stone2: '#7c64a0', bark: '#3b2a55', wood: '#7dffd8', top: '#45a48d', leaf: '#7dffd8', accent: '#ff9be8' } }, moon: { music: 'ambient', chaser: 'robot', tall: 1.8, edge: 'lights', things: { ...ROCKS, low: ['pipes', 'beams'], high: 'highBeams', deck: 'module', ramp: 'metalRamp', rail: 'pipeRail' }, pal: { stone: '#7c7b82', stone2: '#9a99a2', top: '#b3b2b8', accent: '#ff8a3d' } },
  farmland: { music: 'folk', chaser: 'pig', tall: 1.5, things: { ...WOODS, low: ['crates', 'log'], wall: ['rock_big', 'stump'], deck: 'haycart' } }, graveyard: { music: 'dungeon', chaser: 'ghost', tall: 1.9, edge: 'iron', graves: true, things: { ...ROCKS, low: ['graves', 'ruin'], high: 'lintel', wall: 'tomb', deck: 'crypt', ramp: 'stoneRamp' }, road: 'cobbles', colors: ['#5c5a58', '#74726e'], pal: { stone: '#6a6d72', stone2: '#868a90', top: '#4f6238', accent: '#8fd0a0' }, surface: 'stone' }, wasteland: { music: 'heavymetal', chaser: 'robot', tall: 1.9, edge: 'wire', things: { ...ROCKS, low: ['crates', 'pipes'], high: 'boom', wall: ['street', 'rock_big'], deck: 'container', ramp: 'metalRamp', rail: 'pipeRail', roller: 'barrel' }, pal: { top: '#a08a68', accent: '#c8642a', main: '#a8442a' } },
  mushroom: { music: 'puzzle', chaser: 'mushroom', tall: 1.9, edge: 'lights', pal: { top: '#5f9a80', leaf: '#9fe0c0', bark: '#5a4660' } }, crystal: { music: 'ambient', chaser: 'golem', tall: 2.4, edge: 'lights', things: { ...ROCKS, wall: ['crystal', 'rock_big', 'crystal'] }, pal: { stone: '#50516e', stone2: '#9db4ea', top: '#8a8db0', leaf: '#a2b6ea', accent: '#c4dcff' } }, cherry: { music: 'eastern', chaser: 'fox', tall: 1.5, pal: { top: '#f3c6d0', leaf: '#ffb3cc' } },
}
const SURFACE: Record<string, string> = { path: 'dirt', mud: 'mud', sand: 'sand', gravel: 'gravel', snow: 'snow' }
/** A landscape as a style. */
function wild(name: BiomeName): RunnerStyleOptions {
  const w = WILD[name], b = BIOMES[name], p = b.ground.layers.path ?? b.ground.layers.a, c = b.ground.layers.cliff.colors
  return { land: name, beside: 'land', road: w.road ?? 'earth', colors: w.colors ?? [p.colors[1], p.colors[2]], things: w.things ?? WOODS, palette: { ...PAL, stone: c[1], stone2: c[2], ...w.pal }, sky: b.sky, ambience: b.ambience, music: w.music, edge: w.edge ?? 'wood', graves: w.graves, lay: w.lay ?? { hills: 1.7 }, bends: w.bends, chaser: { model: w.chaser!, tall: w.tall }, surface: w.surface ?? SURFACE[p.surface] ?? 'dirt', line: { grain: 0.7, rough: 0.96, wear: 0.5 } }
}
const OWN = {
  city: {
    beside: 'street', road: 'asphalt', colors: ['#4d525c', '#5b616c'], line: { middle: '#f3efe2', line: '#f3efe2', kerb: undefined, side: ['#a5a49e', '#b9b7af'], rough: 0.82, wear: 0.3 }, walled: true, surface: 'stone', music: 'funk', ambience: 'city', sky: { time: 10.4, weather: 'fair', haze: 1.1 }, chaser: { model: 'dog', tall: 1.35 },
    things: { low: ['barrier', 'cones', 'crates'], high: 'boom', wall: 'street', deck: ['tram', 'container'], ramp: 'metalRamp', rail: 'pipeRail', side: 'board', mover: 'car', roller: 'barrel' }, palette: { ...PAL, main: '#e0432f', accent: '#ffb31f', metal: '#5d6672' }, bends: { radius: 150, waves: 0.35 },
  },
  rooftops: {
    beside: 'roofs', road: 'plastic', colors: ['#9a8d84', '#aa9c90'], line: { grain: 0.4, rough: 0.9, side: ['#8b7f77', '#9d9086'], wear: 0.1 }, walled: true, surface: 'stone', music: 'funk', ambience: 'city', sky: { time: 'golden', weather: 'fair', haze: 1.5 }, chaser: { model: 'monkey', tall: 1.4 },
    things: { low: ['pipes', 'crates'], high: ['washing', 'washing', 'boom'], wall: 'roofs', deck: 'shed', ramp: 'plankRamp', rail: 'pipeRail', side: 'board', mover: 'crates', roller: 'barrel' }, palette: { ...PAL, stone: '#b5694c', stone2: '#8f4c36', main: '#3f7f9f', second: '#f3ead6', accent: '#ff9a3d', metal: '#7a848e' }, bends: { radius: 150, waves: 0.25 },
  },
  temple: {
    beside: 'ruins', road: 'cobbles', colors: ['#a19a83', '#b8b096'], line: { grain: 0.6, rough: 0.92, side: ['#7d8060', '#8f9270'], wear: 0.15 }, walled: true, surface: 'stone', music: 'tribal', ambience: 'jungle', land: 'jungle', sky: { time: 'morning', weather: 'fair', haze: 2.6, motes: 'pollen' }, chaser: { model: 'golem', tall: 2.5 },
    things: { low: ['ruin', 'beam'], high: ['lintel', 'fallen'], wall: 'idol', deck: 'terrace', ramp: 'stoneRamp', rail: 'poleRail', side: 'face', mover: 'roundStone', roller: 'roundStone' }, palette: { ...PAL, stone: '#a39b80', stone2: '#c0b698', top: '#6f8c3e', accent: '#2fa89a', main: '#b8432e' }, bends: { radius: 0, waves: 0.4 },
  },
  river: {
    beside: 'river', land: 'forest', road: 'ice', water: true, free: true, ride: 'raft', surface: 'water', music: 'folk', ambience: 'river', sky: { time: 'morning', weather: 'fair', haze: 1.4, motes: 'pollen' }, lay: { hills: 1.6, bed: 1.5, left: [4.2, 0.5, 6], right: [3.8, 1, 7] }, speed: [7, 14], bends: { radius: 95, down: 0.045, waves: 0.4 },
    things: { wall: ['rock_big', 'rock', 'rock_tall', 'drift'], mover: 'drift' }, palette: { ...PAL, stone: '#757368', stone2: '#a09c8c' },
  },
  space: {
    beside: 'stars', road: 'panels', flies: true, speed: [11, 28], music: 'synthwave', sky: { space: 'aurora', planets: [{ kind: 'gas', rings: true, yaw: 0.5, pitch: 0.22, size: 0.42 }, { kind: 'ice', yaw: -0.7, pitch: 0.34, size: 0.12 }] }, chaser: { model: 'alien', tall: 1.6 }, surface: 'metal',
    things: { low: 'beams', high: 'highBeams', wall: 'pods', mover: 'drone' }, palette: { ...PAL, stone: '#8b95a5', stone2: '#aab4c4', metal: '#4d586a', accent: '#39e6ff', second: '#ff4fb0', main: '#ff7a2f' }, bends: { radius: 120, waves: 1.4 },
  },
} satisfies Record<string, RunnerStyleOptions>
const snow = wild('snow')
export type RunnerStyleName = keyof typeof OWN | BiomeName
/** All styles by name. On snow one goes down on skis. */
export const STYLES: Record<RunnerStyleName, RunnerStyleOptions> = {
  ...Object.fromEntries((Object.keys(BIOMES) as BiomeName[]).map((n) => [n, wild(n)])) as Record<BiomeName, RunnerStyleOptions>, ...OWN,
  snow: { ...snow, free: true, ride: 'skis', chaser: undefined, speed: [10, 24], has: ['low', 'high', 'wall', 'ramp', 'comes'], falls: true, sky: { ...snow.sky, haze: 0.35 } /* one sees far from up there */ },
}
export type { RunnerShapeName }
