// What houses look like from outside: walls, roofs, windows and doors by name, and what each style of place wears unless a game says more.
import { check, fail, pickNamed } from '../../../core/errors'
import type { Rng, Tint } from '../../../core/math'
import type { DoorLook } from '../doors'
import type { Surf } from '../surface'
import type { RoofLook } from './roof'

export type WallName = 'plaster' | 'boards' | 'planks' | 'logs' | 'timber' | 'brick' | 'stone' | 'blocks' | 'sandstone' | 'concrete' | 'iron' | 'panels' | 'hull'
export type RoofName = 'tiles' | 'clay' | 'slate' | 'shingles' | 'thatch' | 'iron' | 'metal' | 'copper' | 'turf' | 'flat' | 'battlements'
export type ShapeName = 'gables' | 'hips' | 'half' | 'mansard' | 'barn' | 'vault' | 'saw' | 'flat'
export type PorchName = 'porch' | 'hood' | 'portico' | 'none'
export interface OutsideOptions {
  /** What the walls are made of. */
  walls?: WallName
  /** What covers it; 'flat' has a parapet, 'battlements' are for castles. */
  roof?: RoofName
  /** Shape of the roof: 'gables', 'hips' on all sides, 'half' for hips over low gables, 'mansard' with a steep foot, 'barn', a round 'vault', 'saw' for factories, or 'flat'. */
  shape?: ShapeName
  /** Colour of the walls. */
  color?: Tint
  /** Colour of the roof. */
  top?: Tint
  /** Colour of window frames, posts and the edges of the roof. */
  trim?: Tint
  /** Colour of the doors and shutters. */
  door?: Tint
  /** Chimneys: how many. A hearth inside always has one, and it smokes while the fire burns. */
  chimneys?: number
  /** Small windows that stand in the roof: how many at most. */
  dormers?: number
  /** Round towers at the corners: how many. */
  towers?: number
  /** Shutters beside the windows. */
  shutters?: boolean
  /** Bars before the windows. */
  bars?: boolean
  /** What stands before the main door: 'porch', 'hood', a 'portico' of columns, or 'none'. */
  porch?: PorchName
  /** Words over the main door: 'The Gilded Goose'. */
  sign?: string
  /** Bushes at the foot of its walls and a trodden way to its door, on a g.world: 0 none of it, 1 overgrown. */
  green?: number
  /** Same seed, same face. Default the level's. */
  seed?: number | string
}

/** How the long walls of a kind of house are divided: pillars of the wall's own stone, buttresses, the seams of panels, thick ribs that go on over the roof. */
export type Rhythm = 'piers' | 'buttress' | 'seams' | 'ribs'
/** Architecture that only one kind of house has. */
export type Kind = 'temple' | 'chapel' | 'mound' | 'bunker' | 'ship' | 'base' | 'toy'
/** All that the builders ask. */
export interface Look {
  walls: WallName; main: Surf; /** Upper storeys, where they are of something else. */ upper?: Surf; gable: Surf; base?: Surf; /** Metres that the base is high. */ foot: number
  corner: 'none' | 'boards' | 'quoins' | 'logs' | 'flash'; trim: Surf; /** Sills, lintels, quoins and steps. */ stone: Surf; beam?: Surf; rhythm?: Rhythm; kind?: Kind
  casing: 'boards' | 'stone' | 'steel' | 'timber' | 'toy'; frame: Surf; /** Doors and shutters. */ leaf: Surf; shutters: boolean; bars?: Surf; /** Flowers under the windows, and curtains behind them. */ box: boolean; curtains: boolean
  /** What a long wall without windows shows. */ blank: 'shut' | 'slit' | 'panel' | 'none'; /** What is up in a gable. */ eye: 'window' | 'round' | 'hatch' | 'none'
  porch: PorchName; /** The floor of a porch. */ deck: Surf; sign?: string; chimneys: number; dormers: number; stack: Surf; towers: number; /** Pointed roofs on them. */ cones?: Surf
  roof: RoofLook; lamp: 'lantern' | 'bulkhead' | 'torch'; /** The doors that lead out. */ door?: { look?: DoorLook; color: Tint }; /** How much grows round it. */ green: number; /** The colour of its cloth. */ banner: Tint; /** What lies on it in a land of snow. */ snow?: Surf
}

// ---- surfaces ----
/** Whatever is only painted shares one material, so that a house takes few draw calls: metal another. */
export const paint = (tint: Tint, light = 1): Surf => ({ tint, rough: 0.62, tone: 0.14, grime: 0.22, ...(light === 1 ? {} : { light }) }), steel = (tint: Tint): Surf => ({ tint, metal: 0.3, rough: 0.5, tone: 0.2, grime: 0.2 })
const wood = (tint: Tint): Surf => ({ map: 'wood_dark', tile: 1.6, tint, tone: 0.3 }), rough = (tint: Tint): Surf => ({ map: 'concrete_worn', tile: 2.6, tint, tone: 0.4, grime: 0.35 })
/** Paint on whatever is under it: the relief stays, the colour is one's own; years let it flake. */
const painted = (map: string, tile: number, tint: Tint, wear: number, under: Tint, o: Partial<Surf> = {}): Surf => ({ map, plain: true, tile, tint, tone: 0.16, grime: 0.25 + wear * 0.5, ...(wear > 0.15 ? { peel: wear * 0.75, under } : {}), ...o })
interface Wall { main(tint: Tint | undefined, wear: number): Surf; /** Its colour where the picture is not in the build. */ tint: Tint; base?: (wear: number) => Surf; foot?: number; corner?: Look['corner']; casing: Look['casing']; stone?: Tint; rhythm?: Rhythm }
const RUBBLE = (wear: number): Surf => ({ map: 'stone_wall', tile: 2.6, tint: '#a9a49a', tone: 0.4, moss: 0.15 + wear * 0.5 }), CAST = (): Surf => rough('#9d9a92')
export const WALLS: Record<WallName, Wall> = {
  plaster: { main: (t, w) => painted('stucco', 1.8, t ?? '#ece4d2', w, '#8d7f6c', { bump: 0.5 }), tint: '#ece4d2', base: CAST, foot: 0.42, casing: 'boards' },
  boards: { main: (t, w) => painted('planks_blue', 1.5, t ?? '#e6e1d3', w, '#7d7062'), tint: '#e6e1d3', base: RUBBLE, foot: 0.45, corner: 'boards', casing: 'boards' },
  planks: { main: (t, w) => t ? painted('planks_old', 1.7, t, w, '#6f665a') : { map: 'planks_old', tile: 1.7, tint: '#c2ab90', tone: 0.35, grime: 0.3 }, tint: '#8a7862', base: RUBBLE, foot: 0.35, corner: 'boards', casing: 'boards' },
  logs: { main: (t) => ({ map: 'log_wall', tile: 2.4, tint: t ?? '#e0cdb8', tone: 0.35 }), tint: '#775c43', base: RUBBLE, foot: 0.4, corner: 'logs', casing: 'boards' },
  timber: { main: (t, w) => painted('plaster_white', 3, t ?? '#efe4cc', w * 0.7, '#8d7a62', { bump: 0.8 }), tint: '#efe4cc', base: RUBBLE, foot: 0.7, casing: 'timber' },
  brick: { main: (t, w) => ({ map: w > 0.35 ? 'brick_old' : 'brick_red', tile: w > 0.35 ? 2 : 1.6, tint: t ?? '#e8d6cc', tone: 0.35, grime: 0.2 + w * 0.5, moss: w * 0.3 }), tint: '#8c5a47', base: CAST, foot: 0.5, corner: 'quoins', casing: 'stone' },
  stone: { main: (t, w) => ({ map: 'stone_wall', tile: 2.6, tint: t ?? '#c9c4ba', tone: 0.4, grime: 0.2 + w * 0.4, moss: 0.08 + w * 0.4 }), tint: '#a5967b', corner: 'quoins', casing: 'stone' },
  blocks: { main: (t, w) => ({ map: 'stone_blocks', tile: 3, tint: t ?? '#d9d3c6', tone: 0.45, grime: 0.3 + w * 0.4, moss: 0.1 + w * 0.6 }), tint: '#86847e', base: (w) => ({ map: 'stone_blocks', tile: 3, tint: '#a8a49a', tone: 0.45, grime: 0.3 + w * 0.4, moss: 0.1 + w * 0.6 }), foot: 0.8, casing: 'stone', rhythm: 'buttress' },
  sandstone: { main: (t, w) => ({ map: 'sandstone_blocks', tile: 3, tint: t ?? '#f3e8d2', tone: 0.35, grime: 0.25 + w * 0.4 }), tint: '#ab977b', base: (w) => ({ map: 'sandstone_blocks', tile: 3, tint: '#c9b48e', tone: 0.35, grime: 0.25 + w * 0.4 }), foot: 0.7, casing: 'stone', stone: '#e9d6b0' },
  concrete: { main: (t, w) => ({ map: 'concrete_panels', tile: 3.6, tint: t ?? '#d2d0c8', tone: 0.3, grime: 0.2 + w * 0.6 }), tint: '#a2a19e', base: CAST, foot: 0.3, casing: 'steel', rhythm: 'piers' },
  iron: { main: (t, w) => ({ map: w > 0.4 ? 'metal_corrugated_rusty' : 'metal_corrugated', tile: 2.6, tint: t ?? '#b9c2c4', metal: 0.2, rough: 0.65, tone: 0.25, grime: 0.15 + w * 0.4 }), tint: '#a6a9ab', base: CAST, foot: 0.9, corner: 'flash', casing: 'steel' },
  panels: { main: (t, w) => w > 0.35 ? { map: 'steel_white_chipped', tile: 2.8, tint: t ?? '#dde2e4', repaint: false, tone: 0.2, grime: 0.25, runs: 0.5 /* drips; and mixed with itself no spot comes again */ } : painted('stucco', 4, t ?? '#dde2e4', 0, '#9aa0a2', { bump: 0.1, rough: 0.5 }), tint: '#c9c8c4', base: CAST, foot: 0.25, corner: 'flash', casing: 'steel', rhythm: 'seams' },
  hull: { main: (t, w) => ({ map: 'scifi_hull', tile: 6, tint: t ?? '#a7b0b8', metal: 0.2, rough: 0.55, tone: 0.2, grime: 0.2 + w * 0.6 }), tint: '#969ca2', base: CAST, foot: 0.3, corner: 'flash', casing: 'steel', rhythm: 'ribs' },
}
interface Cover { s(tint: Tint | undefined, wear: number): Surf; tint: Tint; pitch: number; low: number; thick: number; eave: number; verge: number; ridge: RoofLook['ridge']; cap?: Tint; gutter: boolean }
/** Dull: a strip that mirrors the sky is the brightest thing on a roof. */ const LEAD: Surf = { tint: '#5b5f62', rough: 0.85, tone: 0.2, grime: 0.25 }
export const COVERS: Record<Exclude<RoofName, 'flat' | 'battlements'> | 'toy', Cover> = {
  tiles: { s: (t, w) => ({ map: 'roof_red', tile: 2.4, tint: t ?? '#d9b3a2', tone: 0.4, moss: 0.1 + w * 0.7 }), tint: '#a55d43', pitch: 0.95, low: 0.5, thick: 0.18, eave: 0.45, verge: 0.32, ridge: 'tiles', gutter: true },
  clay: { s: (t, w) => ({ map: 'roof_clay', tile: 2.6, tint: t ?? '#e2cbb8', tone: 0.3, moss: w * 0.5 }), tint: '#a4643f', pitch: 0.5, low: 0.36, thick: 0.18, eave: 0.5, verge: 0.26, ridge: 'tiles', gutter: true },
  slate: { s: (t, w) => ({ map: 'roof_slate', tile: 1.9, tint: t ?? '#d2dae0', tone: 0.4, moss: 0.05 + w * 0.6 }), tint: '#5d615f', pitch: 1.12, low: 0.5, thick: 0.17, eave: 0.42, verge: 0.28, ridge: 'sheet', gutter: true },
  shingles: { s: (t, w) => ({ map: 'roof_dark', tile: 2.2, tint: t ?? '#c4b8ac', tone: 0.4, moss: w * 0.6 }), tint: '#4d4c55', pitch: 0.85, low: 0.4, thick: 0.16, eave: 0.5, verge: 0.36, ridge: 'tiles', gutter: true },
  thatch: { s: (t, w) => ({ map: w > 0.35 ? 'thatch_old' : 'thatch', tile: w > 0.35 ? 1.6 : 2.2, tint: t ?? '#e9dcc0', tone: 0.45, moss: w * 0.6 }), tint: '#9f8963', pitch: 1.15, low: 0.8, thick: 0.38, eave: 0.55, verge: 0.4, ridge: 'roll', cap: '#cdbb94', gutter: false },
  iron: { s: (t, w) => ({ map: w > 0.35 ? 'metal_corrugated_rusty' : 'metal_corrugated', tile: 2.6, tint: t ?? '#c4c8c8', metal: 0.2, rough: 0.6, tone: 0.3 }), tint: '#a6a9ab', pitch: 0.42, low: 0.2, thick: 0.09, eave: 0.3, verge: 0.2, ridge: 'sheet', gutter: true },
  metal: { s: (t) => steel(t ?? '#4c5458'), tint: '#c9c8c4', pitch: 0.6, low: 0.16, thick: 0.12, eave: 0.45, verge: 0.3, ridge: 'sheet', gutter: true },
  copper: { s: (t) => ({ map: 'metal_patina', tile: 2.6, tint: t ?? '#c9d6cc', metal: 0.2, rough: 0.7, tone: 0.3 }), tint: '#8fbcae', pitch: 0.9, low: 0.2, thick: 0.12, eave: 0.35, verge: 0.24, ridge: 'sheet', gutter: true },
  turf: { s: (t) => ({ map: 'grass_lush', tile: 3, tint: t ?? '#d9dcc0', tone: 0.5 }), tint: '#5b7d35', pitch: 0.55, low: 0.3, thick: 0.34, eave: 0.4, verge: 0.3, ridge: 'none', gutter: false },
  toy: { s: (t) => ({ map: 'toy_roof', plain: true, tile: 2.4, tint: t ?? '#ff9a80', rough: 0.7 }), tint: '#d66249', pitch: 0.95, low: 0.5, thick: 0.29, eave: 0.6, verge: 0.45, ridge: 'tiles', gutter: false },
}

// ---- what each style wears ----
/** One face of a style: what a game may say, and what goes with it. */
type Face = Omit<OutsideOptions, 'seed' | 'roof'> & { roof?: RoofName | 'toy'; /** What the ground floor is made of, if not of the same. */ ground?: WallName; /** Metres a roof may rise, and how many times as high as the walls. */ high?: number; hat?: number; wide?: RoofLook['wide']; pitch?: number; lamp?: Look['lamp']; box?: boolean; blank?: Look['blank']; eye?: Look['eye']; cones?: boolean; banner?: Tint; leaf?: DoorLook; rhythm?: Rhythm | 'none'; kind?: Kind }
const some = (r: Rng, l: [Face, number][]): Face => { let q = r.next() * l.reduce((n, [, k]) => n + k, 0); for (const [f, k] of l) if ((q -= k) <= 0) return f; return l[0][0] }
/** Colours that belong together: walls, roof, frames, doors. */
const suit = (r: Rng, l: [walls: Tint | undefined, roof: Tint | undefined, trim: Tint, door: Tint][]): Face => { const [color, top, trim, door] = r.pick(l); return { color, top, trim, door } }
const WHITE = '#f4f0e6', OAK = '#6d543e'
const MODERN: Face = { roof: 'flat', porch: 'hood', lamp: 'bulkhead', blank: 'panel', chimneys: 0, eye: 'none' }, KEEP: Face = { walls: 'blocks', roof: 'battlements', blank: 'slit', porch: 'none', lamp: 'torch', chimneys: 0, door: '#6a4a34' }, MOUND: Face = { walls: 'stone', roof: 'turf', shape: 'hips', blank: 'none', porch: 'none', chimneys: 0, eye: 'none', kind: 'mound', rhythm: 'none', door: '#6a4a34' }
export const FACES: Record<string, (r: Rng) => Face> = {
  house: (r) => some(r, [
    [{ walls: 'boards', roof: r.pick(['shingles', 'slate', 'shingles']), ...suit(r, [['#f0eadb', '#b5a698', WHITE, '#3c5f4c'], ['#a9b8a3', '#a9a5a6', WHITE, '#8c3a2e'], ['#9fb6c4', '#93a0a8', WHITE, '#c28a2c'], ['#ead8a6', '#b09a88', WHITE, '#2f5570'], ['#a34e3b', '#a39a94', WHITE, '#263a33'], ['#62778a', '#9aa4ac', WHITE, '#c0562f'], ['#efece2', '#c08a74', WHITE, '#2c6a68'], ['#7f9079', '#b0a090', '#efe6cf', '#7a2f2a']]), shutters: r.chance(0.6), shape: r.chance(0.8) ? 'gables' : 'half', porch: r.chance(0.65) ? 'porch' : 'hood', pitch: 0.98, dormers: r.int(0, 3), box: r.chance(0.45) }, 3],
    [{ walls: 'plaster', roof: r.pick(['tiles', 'tiles', 'clay']), ...suit(r, [['#f3e9d6', undefined, OAK, '#46685f'], ['#e8cb96', '#e2b8a0', OAK, '#6b3528'], ['#e6bfa6', undefined, WHITE, '#4b6256'], ['#d2dac8', '#c9a692', WHITE, '#7a3b2e'], ['#f1efe8', undefined, '#4c5a55', '#35586e'], ['#dbb58e', undefined, WHITE, '#3f5a50']]), shutters: r.chance(0.75), shape: r.pick(['gables', 'half', 'gables']), porch: 'hood', pitch: r.range(0.95, 1.1), dormers: r.int(0, 2), box: r.chance(0.6) }, 2.4],
    [{ walls: 'brick', roof: r.pick(['tiles', 'slate']), ...suit(r, [[undefined, undefined, '#efe9db', '#2f4a3c'], ['#f0ddd0', undefined, '#efe9db', '#2f3f58'], ['#d9c2b4', undefined, '#e6decb', '#7a2c26'], ['#ecd9cc', undefined, '#efe9db', '#b8862c']]), shutters: r.chance(0.4), shape: r.chance(0.7) ? 'gables' : 'hips', porch: r.chance(0.5) ? 'hood' : 'porch', pitch: 1.05, dormers: r.int(0, 3), box: r.chance(0.3) }, 1.6]]),
  tavern: (r) => ({ walls: 'timber', roof: r.pick(['thatch', 'tiles', 'thatch']), ...suit(r, [['#f0e6cf', undefined, '#7a5a40', '#41614c'], ['#e8d2a4', undefined, '#7a5a40', '#74392e'], ['#e4d3b8', undefined, '#7a5a40', '#3b5168'], ['#efe4cc', undefined, '#7a5a40', '#6b4a2e']]), shutters: r.chance(0.7), shape: 'half', porch: 'hood', dormers: r.int(2, 4), chimneys: 2, box: true }),
  barn: (r) => ({ walls: 'planks', roof: r.pick(['shingles', 'iron', 'shingles']), ...suit(r, [[undefined, undefined, '#6d543e', '#8a6444'], ['#e8e2d3', '#b08a7c', '#5f7463', '#5f7463'], ['#6f8073', undefined, WHITE, '#6f8073'], ...['#a8432f', '#8f3a2b', '#b0503a', '#9c3d2c', '#a34a35'].map((red): [Tint, undefined, Tint, Tint] => [red, undefined, WHITE, red]) /* most are red */]), shape: 'barn', high: 6, hat: 1.5, porch: 'none', chimneys: 0, blank: 'none', eye: 'hatch', leaf: 'barn' }),
  village: (r) => ({ walls: r.pick(['timber', 'timber', 'timber', 'plaster']), ...(r.chance(0.45) ? { ground: 'stone' } : {}), roof: 'tiles', ...suit(r, [['#efe2c6', '#e8a58e', '#6a4a34', '#41614c'], ['#e6cf9f', '#dc8f78', '#6a4a34', '#74392e'], ['#dfcdb4', '#e8a58e', '#6a4a34', '#3b5168'], ['#e9d9c6', '#d99a80', '#6a4a34', '#7a5a34']]), shape: r.pick(['gables', 'half', 'gables']), pitch: r.range(0.95, 1.15), porch: 'hood', dormers: r.int(0, 2), chimneys: 1, shutters: r.chance(0.6), box: r.chance(0.6) }),
  city: (r) => ({ ...MODERN, walls: r.pick(['brick', 'brick', 'plaster']), ...suit(r, [['#e2cfc4', undefined, '#dcd6c8', '#2f4a40'], ['#c9ab9c', undefined, '#d8d2c4', '#6b2f28'], ['#e8dccb', undefined, '#efe9db', '#28384e'], ['#b7a79b', undefined, '#d4cdbd', '#7a5a34']]), rhythm: 'none', chimneys: 1, lamp: 'lantern' }),
  manor: (r) => ({ walls: r.pick(['brick', 'stone', 'brick']), color: r.pick([undefined, '#c4b4aa']), roof: 'slate', top: r.pick([undefined, '#bcc2d2']), trim: '#cfc6b2', door: r.pick(['#263430', '#3a2620', '#2a2f3c']), shape: r.pick(['gables', 'gables', 'mansard']), pitch: 1.35, high: 6.5, hat: 1.6, porch: 'portico', dormers: r.int(3, 5), chimneys: r.int(3, 4), towers: r.chance(0.6) ? 1 : 0, cones: true, eye: 'round', shutters: r.chance(0.35) }),
  castle: (r) => ({ ...KEEP, color: r.pick([undefined, '#e4dac6', '#d2d3d0']), towers: 4, cones: r.chance(0.75), ...r.pick([{ top: '#9fb4d0', banner: '#2f4f8a' }, { top: '#d89a80', banner: '#8c2f2a' }, { top: '#8c9a94', banner: '#3f5f3a' }]) }), dungeon: (r) => ({ ...KEEP, color: '#aba79c', towers: r.pick([0, 2, 4]) }),
  crypt: () => ({ ...KEEP, color: '#bcc2c6', roof: 'slate', shape: 'gables', pitch: 1.15, high: 7, hat: 1.7, porch: 'none', eye: 'round', bars: true, lamp: 'lantern', kind: 'chapel', door: '#33383c' }), temple: () => ({ ...KEEP, walls: 'sandstone', roof: 'clay', shape: 'gables', pitch: 0.36, high: 4, blank: 'none', eye: 'none', kind: 'temple', rhythm: 'none', door: '#7a5230' }),
  cave: () => MOUND, mine: () => ({ ...MOUND, walls: 'planks', trim: '#5f4a37' }), sewer: () => ({ ...MOUND, walls: 'brick', color: '#c8b4a6' }), winecellar: () => ({ ...MOUND, color: '#ddd0ba', trim: '#6d543e', door: '#5f3d2a', lamp: 'lantern' }), metro: () => ({ ...MOUND, walls: 'concrete', color: '#cfd3cf', trim: '#2c4a72', door: '#2c4a72', lamp: 'bulkhead' }),
  office: (r) => ({ ...MODERN, walls: 'concrete', color: r.pick(['#d8d8d2', '#c4c8cc', '#d6cdbd']), trim: '#3a4046', door: '#3a4046' }), school: (r) => ({ ...MODERN, walls: 'brick', trim: '#e6ebe6', door: '#4f7f9c', blank: 'none', rhythm: 'piers', ...(r.chance(0.5) ? { roof: 'tiles', shape: 'hips', pitch: 0.7, eye: 'round' } as Face : {}) }),
  hospital: (r) => ({ ...MODERN, walls: 'plaster', color: r.pick(['#eef1ee', '#e4e9ea', '#ece6da']), trim: '#5f8a8c', door: '#6fa3a5', rhythm: 'piers' }), lab: () => ({ ...MODERN, walls: 'panels', color: '#e6ebee', trim: '#36454f', door: '#c8d2d8' }), bunker: () => ({ ...MODERN, walls: 'concrete', color: '#aaa898', trim: '#4a4d44', porch: 'none', kind: 'bunker', blank: 'none', door: '#5c5f4e' }),
  warehouse: (r) => ({ ...MODERN, walls: 'iron', color: r.pick(['#9fb2c2', '#b4bab2', '#b8705a', '#8c9f8f']), roof: 'iron', shape: 'gables', wide: 'rows', pitch: 0.34, high: 3, trim: '#59626a', door: '#c8a83c', blank: 'none', rhythm: 'piers' }),
  scifi: () => ({ ...MODERN, walls: 'hull', color: '#a7b0b8', roof: 'metal', top: '#7d8791', shape: 'vault', high: 3, trim: '#b0432f', kind: 'base', blank: 'none' }), station: () => ({ ...MODERN, walls: 'panels', color: '#eef1f3', roof: 'metal', top: '#dfe5e9', shape: 'vault', high: 3, trim: '#7f8d99', kind: 'base', blank: 'none', rhythm: 'ribs' }), spaceship: () => ({ ...MODERN, walls: 'hull', color: '#8a939c', roof: 'metal', top: '#59636d', shape: 'vault', high: 2.4, trim: '#3f8fd0', kind: 'ship', blank: 'none' }),
  toy: (r) => ({ walls: 'plaster', roof: 'toy', ...suit(r, [['#fbeed8', '#ff8f74', '#fff6e4', '#4aa3df'], ['#dff0ff', '#6fb4ff', '#ffffff', '#ff9a4a'], ['#fff3c9', '#8fd06a', '#ffffff', '#e8604c'], ['#ffe1da', '#ffc24a', '#ffffff', '#5fbf8a']]), shape: 'gables', pitch: 0.95, chimneys: 1, dormers: 1, porch: 'hood', shutters: true, box: true, kind: 'toy', high: 6 }),
  asylum: (r) => ({ walls: 'brick', color: r.pick(['#bcaea2', '#a99a92']), roof: 'slate', shape: 'hips', pitch: 0.95, trim: '#b9b5a6', door: '#3d4a44', bars: true, porch: 'portico', chimneys: 4, dormers: 3, eye: 'round', high: 5, rhythm: 'none', blank: 'shut' }),
  outpost: (r) => ({ ...MODERN, walls: 'panels', color: r.pick(['#b5482f', '#c9702e', '#4d7080', '#62805a']), roof: 'iron', shape: r.pick(['vault', 'gables']), pitch: 0.32, high: 1.7, trim: '#d8d4c4', door: '#d8d4c4', chimneys: 1, kind: 'base', blank: 'none' }),
  plant: (r) => ({ ...MODERN, walls: 'brick', color: r.pick(['#c0afa2', '#b0a49c']), roof: 'iron', shape: 'saw', wide: 'rows', pitch: 0.55, high: 2.8, eye: 'round', trim: '#5a6058', door: '#7c6a3e', chimneys: 1, rhythm: 'piers', blank: 'none' }),
}
/** What a kind of house needs of the land: how much wider than its walls it stands, and how high its floor lies, for steps all round. */
export const SITES: Record<string, { out: number; up?: number }> = { temple: { out: 2.5, up: 0.34 }, cave: { out: 5 }, mine: { out: 5 }, sewer: { out: 5 }, winecellar: { out: 5 }, metro: { out: 5 }, bunker: { out: 2.5 } }
/** How much grows round a kind of house. */
const GREEN: Record<string, number> = { barn: 0.4, house: 0.7, tavern: 0.6, manor: 0.65, toy: 0.5, village: 0.5, castle: 0.35, dungeon: 0.5, crypt: 0.6, temple: 0.35, asylum: 0.55, school: 0.45, hospital: 0.4, office: 0.35 }
/** What a build may stand in for when it has not packed how something looks after many years, or when it is new. */
const TWIN: Record<string, string> = { brick_old: 'brick_red', brick_red: 'brick_old', thatch_old: 'thatch', thatch: 'thatch_old', metal_corrugated_rusty: 'metal_corrugated', metal_corrugated: 'metal_corrugated_rusty' }
const named = (...l: string[]) => Object.fromEntries(l.map((k) => [k, 1])), CHOICE: [keyof OutsideOptions, Record<string, unknown>][] = [['walls', WALLS], ['roof', named(...Object.keys(COVERS).filter((k) => k !== 'toy'), 'flat', 'battlements')], ['shape', named('gables', 'hips', 'half', 'mansard', 'barn', 'vault', 'saw', 'flat')], ['porch', named('porch', 'hood', 'portico', 'none')]]
/** The look of a house: what its style wears, changed by what the game asks for. has: is a surface in this build? white: it stands in snow. */
export function lookOf(style: string, o: OutsideOptions, wear: number, rng: Rng, has: (s: Surf) => boolean, white = false): Look {
  check(o, 'OutsideOptions', 'g.level outside'); for (const [k, table] of CHOICE) if (o[k] !== undefined) pickNamed(table, String(o[k]), k, 'g.level outside')
  const by = (FACES[style] ?? FACES.house)(rng), f: Face = { ...by, ...Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) }
  // What was chosen for one surface seldom suits another, nor does the height of one shape suit the next.
  if (o.shape && o.shape !== by.shape) f.high = f.hat = f.wide = f.pitch = undefined
  if (o.walls && o.walls !== by.walls) { if (!o.color) f.color = undefined; f.rhythm = undefined } if (o.roof && o.roof !== by.roof) { if (!o.top) f.top = undefined; if (!o.shape) f.shape = o.roof === 'thatch' ? 'half' : by.shape && by.shape !== 'flat' ? by.shape : 'gables'; f.pitch = undefined }
  const flat = f.roof === 'flat' || f.roof === 'battlements' || f.shape === 'flat', W = WALLS[f.walls ?? 'plaster'], C = COVERS[flat ? 'slate' : f.roof as keyof typeof COVERS ?? 'tiles'], there = (s: Surf): Surf => !has(s) && s.map && TWIN[s.map] && has({ ...s, map: TWIN[s.map] }) ? { ...s, map: TWIN[s.map] } : s, main = there(W.main(f.color, wear)), cover = there(C.s(f.top, wear))
  // Whoever names something must have it. What a style wears by itself may be missing where the build did not see which style it is: then it is painted.
  for (const [k, s] of [['walls', main], ['roof', cover]] as const) if (o[k] && !has(s) && (k !== 'roof' || !flat)) fail(`g.level: what '${o[k]}' looks like is not in this build.`, `Write it where the build sees it: outside: { ${k}: '${o[k]}' }.`)
  const or = (s: Surf, tint: Tint): Surf => has(s) ? s : paint(tint), face = or(main, W.tint), skin = or(cover, C.tint), base = W.base?.(wear), rock = or(rough(W.stone ?? '#b4b0a4'), '#a8a498'), trim = paint(f.trim ?? '#efe9db'), leaf = paint(f.door ?? f.trim ?? '#efe9db'), beam = f.walls === 'timber' ? or(wood('#b8967a'), '#6a4a34') : undefined, sheet = C.ridge === 'sheet', thick = C.thick > 0.28, walls = f.roof === 'battlements', stone = walls || W.casing === 'stone', low = f.ground && !o.walls ? or(there(WALLS[f.ground].main(undefined, wear)), WALLS[f.ground].tint) : undefined
  return {
    walls: f.walls ?? 'plaster', main: low ?? face, upper: low && face, gable: face, base: low ? undefined : base && or(base, '#8f8a80'), foot: low ? 0 : W.foot ?? 0, corner: f.kind === 'toy' ? 'none' : W.corner ?? 'none', trim, stone: rock, beam, rhythm: f.rhythm === 'none' ? undefined : f.rhythm ?? W.rhythm, kind: f.kind, casing: f.kind === 'toy' ? 'toy' : W.casing, frame: trim, leaf, shutters: !!f.shutters, bars: f.bars ? steel('#33363a') : undefined, box: !!f.box, curtains: /^(house|tavern|manor|toy|village)$/.test(style), blank: f.blank ?? 'shut', eye: f.eye ?? 'window',
    porch: f.porch ?? 'hood', deck: or({ map: 'planks_old', tile: 2, tint: '#b8a48c', tone: 0.35, grime: 0.3 }, '#7d6c58'), sign: f.sign, chimneys: f.chimneys ?? 1, dormers: f.dormers ?? 0, stack: f.walls === 'brick' ? face : or(there({ map: 'brick_red', tile: 1.6, tint: '#d8c4b8', tone: 0.35, grime: 0.2 }), '#8a5a48'), towers: f.towers ?? 0, cones: f.cones ? skin : undefined, lamp: f.lamp ?? 'lantern', door: { look: f.leaf, color: f.door ?? '#5a6b5e' }, green: f.green ?? GREEN[style] ?? 0.15, banner: f.banner ?? '#8c2f2a', snow: white ? { tint: '#edf3fa', rough: 0.9, tone: 0.1, grime: 0 } : undefined,
    roof: {
      form: flat ? 'flat' : f.shape ?? 'gables', pitch: f.pitch ?? C.pitch, low: Math.min(C.low, f.pitch ?? 9), high: f.high ?? (thick ? 6 : 5), hat: f.hat ?? (thick ? 2 : 1.35), wide: f.wide ?? 'deck', thick: C.thick, eave: f.kind === 'temple' ? 2.35 : C.eave, verge: f.kind === 'temple' ? 2.35 : C.verge, cover: skin, edge: f.kind === 'temple' ? rock : trim, under: f.kind === 'temple' ? rock : thick ? skin : or(wood('#c4a888'), '#8a745c'), ridge: C.ridge, cap: sheet ? LEAD : C.ridge === 'roll' ? { ...skin, tint: C.cap } : { ...skin, light: 0.8 }, valley: LEAD,
      gutter: C.gutter && f.kind !== 'temple' ? steel('#4b4f52') : undefined, rafters: thick || sheet || f.kind === 'temple' ? undefined : or(wood('#b89a7c'), '#7d6650'), deck: or(rough('#8d8b86'), '#7d7b76'),
      parapet: { high: walls ? 0.95 : 0.55, thick: 0.28, s: face, cope: stone ? rock : { ...rock, tint: '#8e8c86' }, ...(walls ? { merlon: [0.85, 0.55, 0.75] as [number, number, number], corbels: true } : {}) },
    },
  }
}
