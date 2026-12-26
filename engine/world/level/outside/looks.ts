// What houses look like from outside: walls, roofs, windows and doors by name, and what each style of place wears unless a game says more.
import { check, fail, pickNamed } from '../../../core/errors'
import type { Rng, Tint } from '../../../core/math'
import type { Surf } from '../surface'
import type { RoofLook } from './roof'

export type WallName = 'plaster' | 'boards' | 'planks' | 'logs' | 'timber' | 'brick' | 'stone' | 'blocks' | 'sandstone' | 'concrete' | 'iron' | 'panels' | 'hull'
export type RoofName = 'tiles' | 'clay' | 'slate' | 'shingles' | 'thatch' | 'iron' | 'metal' | 'copper' | 'turf' | 'flat' | 'battlements'
export type ShapeName = 'gables' | 'hips' | 'half' | 'vault' | 'flat'
export interface OutsideOptions {
  /** What the walls are made of. */
  walls?: WallName
  /** What covers it; 'flat' has a parapet, 'battlements' are for castles. */
  roof?: RoofName
  /** Shape of the roof: 'gables', 'hips' on all sides, 'half' for hips over low gables, a round 'vault', or 'flat'. */
  shape?: ShapeName
  /** Colour of the walls. */
  color?: Tint
  /** Colour of the roof. */
  top?: Tint
  /** Colour of window frames, shutters and the edges of the roof. */
  trim?: Tint
  /** Chimneys: how many. A hearth inside always has one, and it smokes while the fire burns. */
  chimneys?: number
  /** Small windows that stand in the roof: how many at most. */
  dormers?: number
  /** Shutters beside the windows. */
  shutters?: boolean
  /** Bars before the windows. */
  bars?: boolean
  /** What stands before the main door: 'porch', 'hood', a 'portico' of columns, or 'none'. */
  porch?: PorchName
  /** Words over the main door: 'The Gilded Goose'. */
  sign?: string
  /** Same seed, same face. Default the level's. */
  seed?: number | string
}
export type PorchName = 'porch' | 'hood' | 'portico' | 'none'

/** All that the builders ask. */
export interface Look {
  walls: WallName; main: Surf; /** Upper storeys, where they are of something else. */ upper?: Surf; gable: Surf; base?: Surf; /** Metres that the base is high. */ foot: number
  corner: 'none' | 'boards' | 'quoins' | 'logs' | 'flash'; trim: Surf; /** Sills, lintels, quoins and steps. */ stone: Surf; beam?: Surf
  casing: 'boards' | 'stone' | 'steel' | 'timber'; frame: Surf; shutters?: Surf; /** Shutters that nobody opens any more. */ shut: Surf; bars?: Surf; /** Flowers under the windows. */ box?: boolean; /** What a long wall without windows shows. */ blank: 'shut' | 'slit' | 'none'; /** The window up in a gable. */ eye: 'window' | 'round' | 'none'; porch: PorchName; /** The floor of a porch. */ deck: Surf; sign?: string; chimneys: number; dormers: number; stack: Surf; towers?: boolean; /** Pointed roofs on them. */ cones?: Surf; roof: RoofLook; lamp: 'lantern' | 'bulkhead' | 'torch'
}
const wood = (tint: Tint, o: Partial<Surf> = {}): Surf => ({ map: 'wood_dark', tile: 1.6, tint, tone: 0.3, ...o }), paint = (tint: Tint, o: Partial<Surf> = {}): Surf => ({ tint, rough: 0.6, ...o }), rough = (tint: Tint, o: Partial<Surf> = {}): Surf => ({ map: 'concrete_worn', tile: 2.6, tint, tone: 0.4, ...o })
/** Paint on whatever is under it: the relief stays, the colour is one's own; years let it flake. */
const painted = (map: string, tile: number, tint: Tint, wear: number, under: Tint, o: Partial<Surf> = {}): Surf => ({ map, plain: true, tile, tint, tone: 0.16, grime: 0.25 + wear * 0.5, ...(wear > 0.15 ? { peel: wear * 0.75, under } : {}), ...o })
interface Wall { main(tint: Tint | undefined, wear: number): Surf; tint: Tint; base?: (wear: number) => Surf; foot?: number; corner?: Look['corner']; casing: Look['casing']; stone?: Tint; upper?: boolean }
const RUBBLE = (wear: number): Surf => ({ map: 'stone_wall', tile: 2.6, tint: '#a9a49a', tone: 0.4, moss: 0.15 + wear * 0.5 }), CAST = (wear: number): Surf => ({ map: 'concrete_worn', tile: 3, tint: '#9d9a92', tone: 0.4, grime: 0.3 + wear * 0.5 })
export const WALLS: Record<WallName, Wall> = {
  plaster: { main: (t, w) => painted('stucco', 1.8, t ?? '#ece4d2', w, '#8d7f6c', { bump: 0.5 }), tint: '#ece4d2', base: CAST, foot: 0.42, casing: 'boards' },
  boards: { main: (t, w) => painted('planks_blue', 1.8, t ?? '#e6e1d3', w, '#7d7062'), tint: '#e6e1d3', base: RUBBLE, foot: 0.45, corner: 'boards', casing: 'boards' },
  planks: { main: (t, w) => t ? painted('planks_old', 2, t, w, '#6f665a') : { map: 'planks_old', tile: 2, tint: '#c2ab90', tone: 0.35 }, tint: '#8a7862', base: RUBBLE, foot: 0.35, corner: 'boards', casing: 'boards' },
  logs: { main: (t) => ({ map: 'log_wall', tile: 2.4, tint: t ?? '#e0cdb8', tone: 0.35 }), tint: '#775c43', base: RUBBLE, foot: 0.4, corner: 'logs', casing: 'boards' },
  timber: { main: (t, w) => painted('plaster_white', 3, t ?? '#efe4cc', w * 0.7, '#8d7a62', { bump: 0.8 }), tint: '#efe4cc', base: RUBBLE, foot: 0.7, casing: 'timber' },
  brick: { main: (t, w) => ({ map: w > 0.35 ? 'brick_old' : 'brick_red', tile: w > 0.35 ? 2.4 : 2, tint: t ?? '#e2cfc4', tone: 0.35, grime: 0.2 + w * 0.5, moss: w * 0.3 }), tint: '#8c5a47', base: CAST, foot: 0.5, corner: 'quoins', casing: 'stone' },
  stone: { main: (t, w) => ({ map: 'stone_wall', tile: 2.6, tint: t ?? '#c9c4ba', tone: 0.4, grime: 0.2 + w * 0.4, moss: 0.08 + w * 0.4 }), tint: '#a5967b', corner: 'quoins', casing: 'stone' },
  blocks: { main: (t, w) => ({ map: 'stone_blocks', tile: 3, tint: t ?? '#d9d3c6', tone: 0.45, grime: 0.3 + w * 0.4, moss: 0.1 + w * 0.6 }), tint: '#86847e', base: (w) => ({ map: 'stone_blocks', tile: 3, tint: '#a8a49a', tone: 0.4, moss: 0.3 + w * 0.5 }), foot: 0.8, casing: 'stone' },
  sandstone: { main: (t, w) => ({ map: 'sandstone_blocks', tile: 3, tint: t ?? '#f3e8d2', tone: 0.35, grime: 0.25 + w * 0.4 }), tint: '#ab977b', base: () => ({ map: 'sandstone_blocks', tile: 3, tint: '#c9b48e', tone: 0.35 }), foot: 0.7, casing: 'stone', stone: '#e9d6b0' },
  concrete: { main: (t, w) => ({ map: 'concrete_panels', tile: 4, tint: t ?? '#d2d0c8', tone: 0.3, grime: 0.2 + w * 0.6 }), tint: '#a2a19e', base: CAST, foot: 0.3, casing: 'steel' },
  iron: { main: (t, w) => ({ map: w > 0.4 ? 'metal_corrugated_rusty' : 'metal_corrugated', tile: 2.6, tint: t ?? '#b9c2c4', metal: 0.25, rough: 0.65, tone: 0.25, grime: 0.15 + w * 0.4 }), tint: '#a6a9ab', base: CAST, foot: 0.7, corner: 'flash', casing: 'steel' },
  hull: { main: (t, w) => ({ map: 'scifi_hull', tile: 6, tint: t ?? '#a7b0b8', metal: 0.2, rough: 0.55, tone: 0.2, grime: 0.2 + w * 0.6 }), tint: '#969ca2', base: CAST, foot: 0.3, corner: 'flash', casing: 'steel' },
  panels: { main: (t, w) => ({ map: 'metal_painted', tile: 2.4, tint: t ?? '#dde2e4', metal: 0.05, rough: 0.5, tone: 0.12, grime: 0.12 + w * 0.6 }), tint: '#c9c8c4', base: CAST, foot: 0.25, corner: 'flash', casing: 'steel' },
}
interface Cover { s(tint: Tint | undefined, wear: number): Surf; tint: Tint; pitch: number; low: number; thick: number; eave: number; verge: number; ridge: RoofLook['ridge']; cap?: Tint; gutter: boolean }
const LEAD = paint('#5d6266', { metal: 0.35, rough: 0.55, tone: 0.3 })
export const COVERS: Record<Exclude<RoofName, 'flat' | 'battlements'> | 'toy', Cover> = {
  tiles: { s: (t, w) => ({ map: 'roof_red', tile: 2.4, tint: t ?? '#d9b3a2', tone: 0.4, moss: 0.1 + w * 0.7 }), tint: '#a55d43', pitch: 0.95, low: 0.5, thick: 0.18, eave: 0.42, verge: 0.28, ridge: 'tiles', gutter: true },
  clay: { s: (t, w) => ({ map: 'roof_clay', tile: 2.6, tint: t ?? '#e2cbb8', tone: 0.3, moss: w * 0.5 }), tint: '#a4643f', pitch: 0.5, low: 0.36, thick: 0.18, eave: 0.45, verge: 0.24, ridge: 'tiles', gutter: true },
  slate: { s: (t, w) => ({ map: 'roof_slate', tile: 1.8, tint: t ?? '#d2dae0', tone: 0.35, moss: 0.05 + w * 0.6 }), tint: '#5d615f', pitch: 1.12, low: 0.5, thick: 0.17, eave: 0.4, verge: 0.24, ridge: 'sheet', gutter: true },
  shingles: { s: (t, w) => ({ map: 'roof_dark', tile: 2.2, tint: t ?? '#c4b8ac', tone: 0.4, moss: w * 0.6 }), tint: '#4d4c55', pitch: 0.8, low: 0.4, thick: 0.16, eave: 0.45, verge: 0.3, ridge: 'tiles', gutter: true },
  thatch: { s: (t, w) => ({ map: w > 0.35 ? 'thatch_old' : 'thatch', tile: w > 0.35 ? 1.6 : 2.2, tint: t ?? '#e9dcc0', tone: 0.45, moss: w * 0.6 }), tint: '#9f8963', pitch: 1.15, low: 0.8, thick: 0.38, eave: 0.52, verge: 0.36, ridge: 'roll', cap: '#cdbb94', gutter: false },
  iron: { s: (t, w) => ({ map: w > 0.35 ? 'metal_corrugated_rusty' : 'metal_corrugated', tile: 2.6, tint: t ?? '#c4c8c8', metal: 0.3, rough: 0.6, tone: 0.3 }), tint: '#a6a9ab', pitch: 0.42, low: 0.2, thick: 0.09, eave: 0.3, verge: 0.2, ridge: 'sheet', gutter: true },
  metal: { s: (t, w) => ({ map: 'metal_painted', tile: 2.4, tint: t ?? '#4c5458', metal: 0.2, rough: 0.5, tone: 0.2, grime: w * 0.5 }), tint: '#c9c8c4', pitch: 0.6, low: 0.16, thick: 0.12, eave: 0.45, verge: 0.3, ridge: 'sheet', gutter: true },
  copper: { s: (t) => ({ map: 'metal_patina', tile: 2.6, tint: t ?? '#c9d6cc', metal: 0.2, rough: 0.7, tone: 0.3 }), tint: '#8fbcae', pitch: 0.9, low: 0.2, thick: 0.12, eave: 0.35, verge: 0.24, ridge: 'sheet', gutter: true },
  toy: { s: (t) => ({ map: 'toy_roof', plain: true, tile: 2.4, tint: t ?? '#ff9a80', rough: 0.7 }), tint: '#d66249', pitch: 0.95, low: 0.5, thick: 0.27, eave: 0.55, verge: 0.4, ridge: 'tiles', gutter: false },
  turf: { s: (t) => ({ map: 'grass_lush', tile: 3, tint: t ?? '#d9dcc0', tone: 0.5 }), tint: '#5b7d35', pitch: 0.55, low: 0.3, thick: 0.34, eave: 0.4, verge: 0.3, ridge: 'none', gutter: false },
}
/** What a style wears: several faces, of which the seed takes one. */
type Face = Omit<OutsideOptions, 'seed'> & { high?: number; hat?: number; wide?: 'deck' | 'rows'; pitch?: number; upper?: WallName; lamp?: Look['lamp']; box?: boolean; blank?: Look['blank']; eye?: Look['eye']; towers?: boolean; cones?: boolean; leaf?: Tint }
const some = (r: Rng, l: [Face, number][]): Face => { let q = r.next() * l.reduce((n, [, k]) => n + k, 0); for (const [f, k] of l) if ((q -= k) <= 0) return f; return l[0][0] }
const LEAVES = ['#41614c', '#3b5168', '#74392e', '#5d4a38', '#2f3b40', '#7a7f5a'], MODERN: Face = { roof: 'flat', porch: 'hood', lamp: 'bulkhead', blank: 'none', chimneys: 0, eye: 'none' }, KEEP: Face = { walls: 'blocks', roof: 'battlements', blank: 'slit', porch: 'none', lamp: 'torch', chimneys: 0 }, MOUND: Face = { walls: 'stone', roof: 'turf', shape: 'hips', blank: 'none', porch: 'none', chimneys: 0, eye: 'none', high: 3.4 }
export const FACES: Record<string, (r: Rng) => Face> = {
  house: (r) => some(r, [
    [{ walls: 'boards', color: r.pick(['#ece7da', '#b7c4bd', '#93a7b2', '#dccda6', '#e6e0d2', '#66766a', '#c9bda6', '#a4513d']), roof: r.pick(['shingles', 'slate', 'shingles']), top: r.pick([undefined, '#b5a698', '#93a0a8']), trim: '#f3efe4', leaf: r.pick(LEAVES), shutters: r.chance(0.55), shape: r.chance(0.8) ? 'gables' : 'hips', porch: r.chance(0.65) ? 'porch' : 'hood', pitch: 0.95, dormers: r.int(0, 3), box: r.chance(0.4) }, 3],
    [{ walls: 'plaster', color: r.pick(['#f0e6d0', '#e6d2ae', '#dfd9cb', '#e8cdb4', '#cfd8cd', '#d9b99a']), roof: 'tiles', trim: r.pick(['#6d543e', '#f1ebdd', '#5a6b5e']), leaf: r.pick(LEAVES), shutters: r.chance(0.75), shape: r.pick(['gables', 'half', 'gables']), porch: 'hood', pitch: 1.05, dormers: r.int(0, 2), box: r.chance(0.6) }, 2],
    [{ walls: 'brick', roof: r.pick(['tiles', 'slate']), trim: '#efe9db', leaf: r.pick(LEAVES), shutters: r.chance(0.4), shape: r.chance(0.7) ? 'gables' : 'hips', porch: r.chance(0.5) ? 'hood' : 'porch', pitch: 1.05, dormers: r.int(0, 3), box: r.chance(0.3) }, 2]]),
  tavern: (r) => ({ walls: 'timber', color: r.pick(['#efe4cc', '#e8d3a8', '#dccaa6']), roof: r.pick(['thatch', 'tiles', 'thatch']), trim: '#7a5a40', leaf: r.pick(LEAVES), shutters: r.chance(0.6), shape: 'half', porch: 'hood', dormers: r.int(2, 4), chimneys: 2, box: true }),
  manor: (r) => ({ walls: r.pick(['brick', 'stone', 'brick']), color: r.pick([undefined, '#b8a79c']), roof: 'slate', top: r.pick([undefined, '#b9bfd0']), trim: '#c9c0ac', leaf: r.pick(['#2f3b40', '#3f4a3c']), shape: r.chance(0.75) ? 'gables' : 'hips', pitch: 1.35, high: 6.5, hat: 1.6, porch: 'portico', dormers: r.int(3, 5), chimneys: r.int(3, 4), eye: 'round', shutters: r.chance(0.35) }),
  castle: (r) => ({ ...KEEP, color: r.pick([undefined, '#e4dac6', '#d2d3d0']), towers: true, cones: r.chance(0.7), top: r.pick(['#8fa3bd', '#c98f78', '#7d8a86']) }), dungeon: (r) => ({ ...KEEP, color: '#aba79c', towers: r.chance(0.6) }), crypt: () => ({ ...KEEP, color: '#b7bbbd', roof: 'slate', shape: 'gables', pitch: 0.75, porch: 'portico', eye: 'round', bars: true, lamp: 'lantern' }), temple: () => ({ ...KEEP, walls: 'sandstone', roof: 'flat', porch: 'portico' }),
  cave: () => MOUND, mine: () => MOUND, sewer: () => MOUND,
  office: (r) => ({ ...MODERN, walls: 'concrete', color: r.pick(['#d8d8d2', '#c4c8cc', '#d6cdbd']), trim: '#3a4046' }), school: (r) => ({ ...MODERN, walls: 'brick', trim: '#e6ebe6', ...(r.chance(0.5) ? { roof: 'tiles', shape: 'hips', pitch: 0.7, eye: 'round' } as Face : {}) }), hospital: (r) => ({ ...MODERN, walls: 'plaster', color: r.pick(['#eef1ee', '#e4e9ea', '#ece6da']), trim: '#5f8a8c' }),
  lab: () => ({ ...MODERN, walls: 'panels', color: '#e3e8eb', trim: '#36454f' }), bunker: () => ({ ...MODERN, walls: 'concrete', color: '#b3b0a4', trim: '#4a4d44', porch: 'none' }),
  warehouse: (r) => ({ ...MODERN, walls: 'iron', color: r.pick(['#9fb2c2', '#b4bab2', '#b8705a', '#8c9f8f']), roof: 'iron', shape: 'gables', wide: 'rows', pitch: 0.3, high: 2.8, trim: '#59626a' }),
  scifi: () => ({ ...MODERN, walls: 'hull', color: '#a7b0b8', roof: 'metal', shape: 'vault', high: 3, trim: '#b0432f' }), station: () => ({ ...MODERN, walls: 'panels', color: '#eef1f3', roof: 'metal', top: '#dfe5e9', shape: 'vault', high: 3, trim: '#7f8d99' }), spaceship: () => ({ ...MODERN, walls: 'hull', color: '#7a838c', roof: 'metal', top: '#59636d', shape: 'vault', high: 2.4, trim: '#3f8fd0' }),
  toy: (r) => ({ walls: 'plaster', roof: 'toy' as RoofName, top: r.pick(['#ff9a80', '#8fc4ff', '#b4e08a', '#ffd070']), shape: 'gables', trim: '#fff3dc', pitch: 0.95, chimneys: 1, dormers: 1, porch: 'none' }),
  asylum: (r) => ({ walls: 'brick', color: r.pick(['#bcaea2', '#a99a92']), roof: 'slate', shape: 'hips', pitch: 0.85, trim: '#b9b5a6', bars: true, porch: 'portico', chimneys: 4, dormers: 2, eye: 'round', high: 4.6 }),
  outpost: (r) => ({ ...MODERN, walls: 'panels', color: r.pick(['#b5482f', '#c9702e', '#4d7080', '#62805a']), roof: 'iron', shape: r.pick(['vault', 'gables']), pitch: 0.32, high: 1.7, trim: '#d8d4c4', chimneys: 1 }),
  plant: (r) => ({ ...MODERN, walls: 'brick', color: r.pick(['#c0afa2', '#b0a49c']), roof: 'iron', shape: 'gables', wide: 'rows', pitch: 0.6, high: 2.6, eye: 'round', trim: '#5a6058', chimneys: 1 }),
}
/** What a build may stand in for when it has not packed how something looks after many years, or when it is new. */
const TWIN: Record<string, string> = { brick_old: 'brick_red', brick_red: 'brick_old', thatch_old: 'thatch', thatch: 'thatch_old', metal_corrugated_rusty: 'metal_corrugated', metal_corrugated: 'metal_corrugated_rusty' }
const ROOFS = Object.fromEntries([...Object.keys(COVERS).filter((k) => k !== 'toy'), 'flat', 'battlements'].map((k) => [k, 1]))
/** The look of a house: what its style wears, changed by what the game asks for. */
export function lookOf(style: string, o: OutsideOptions, wear: number, rng: Rng, has: (s: Surf) => boolean, own?: Surf): Look {
  check(o, 'OutsideOptions', 'g.level outside'); if (o.walls !== undefined) pickNamed(WALLS, o.walls, 'walls', 'g.level outside'); if (o.roof !== undefined) pickNamed(ROOFS, o.roof, 'roof', 'g.level outside'); if (o.shape !== undefined) pickNamed({ gables: 1, hips: 1, half: 1, vault: 1, flat: 1 }, o.shape, 'shape', 'g.level outside'); if (o.porch !== undefined) pickNamed({ porch: 1, hood: 1, portico: 1, none: 1 }, o.porch, 'porch', 'g.level outside')
  const by = (FACES[style] ?? FACES.house)(rng), f: Face = { ...by, ...Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) }; if (o.walls && o.walls !== by.walls && !o.color) f.color = undefined; if (o.roof && o.roof !== by.roof) { if (!o.top) f.top = undefined; if (!o.shape) f.shape = o.roof === 'thatch' ? 'half' : by.shape ?? 'gables'; f.pitch = undefined }
  const there = (s: Surf): Surf => !has(s) && s.map && TWIN[s.map] && has({ ...s, map: TWIN[s.map] }) ? { ...s, map: TWIN[s.map] } : s, W = WALLS[f.walls ?? 'plaster'], flat = f.roof === 'flat' || f.roof === 'battlements' || f.shape === 'flat', C = COVERS[flat ? 'slate' : f.roof as keyof typeof COVERS ?? 'tiles'], main = there(W.main(f.color, wear)), trim = paint(f.trim ?? '#efe9db', { tone: 0.1, grime: 0.15 + wear * 0.4 }), dark = wood('#b8967a'), stone = rough(W.stone ?? '#b4b0a4', { grime: 0.2 + wear * 0.4 }), cover = there(C.s(f.top, wear)), leaf = paint(f.leaf ?? f.trim ?? '#efe9db', { tone: 0.12, grime: 0.15 + wear * 0.4 })
  // Whoever names something must have it. What a style wears by itself may be missing where the build did not see which style it is: then the walls look as they do inside.
  for (const [k, s] of [['walls', main], ['roof', cover]] as const) if (o[k] && !has(s) && (k !== 'roof' || !flat)) fail(`g.level: what '${o[k]}' looks like is not in this build.`, `Write it where the build sees it: outside: { ${k}: '${o[k]}' }.`)
  const or = (s: Surf, tint: Tint): Surf => has(s) ? s : own && has(own) && s === main ? own : paint(tint, { tone: 0.3, grime: 0.3 })
  const face = or(main, W.tint), skin = or(cover, C.tint), base = W.base?.(wear), rock = or(stone, '#a8a498'), sheet = C.ridge === 'sheet', thick = C.thick > 0.28
  return {
    walls: f.walls ?? 'plaster', main: face, upper: f.upper && WALLS[f.upper].main(undefined, wear), gable: face, base: base && or(base, '#8f8a80'), foot: W.foot ?? 0, corner: W.corner ?? 'none', trim, stone: rock, beam: f.walls === 'timber' ? or(dark, '#6a4a34') : undefined, casing: W.casing, frame: trim, shutters: f.shutters ? leaf : undefined, shut: leaf, bars: f.bars ? paint('#33363a', { metal: 0.4, rough: 0.6 }) : undefined, box: f.box, blank: f.blank ?? 'shut', eye: f.eye ?? 'window',
    porch: f.porch ?? 'hood', deck: or({ map: 'planks_old', tile: 2, tint: '#b8a48c', tone: 0.3 }, '#7d6c58'), sign: f.sign, chimneys: f.chimneys ?? 1, dormers: f.dormers ?? 0, stack: f.walls === 'brick' ? face : or(there({ map: 'brick_red', tile: 2, tint: '#d8c4b8', tone: 0.4 }), '#8a5a48'), towers: f.towers, cones: f.cones ? skin : undefined, lamp: f.lamp ?? 'lantern',
    roof: {
      form: flat ? 'flat' : f.shape as RoofLook['form'] ?? 'gables', pitch: f.pitch ?? C.pitch, low: Math.min(C.low, f.pitch ?? 9), high: f.high ?? (thick ? 6 : 5), hat: f.hat ?? (thick ? 2 : 1.35), wide: f.wide ?? 'deck', thick: C.thick, eave: C.eave, verge: C.verge, cover: skin, edge: trim, under: thick ? skin : or(wood('#c4a888'), '#8a745c'), ridge: C.ridge, cap: sheet ? LEAD : C.ridge === 'roll' ? { ...skin, tint: C.cap } : { ...skin, light: 0.8 }, valley: LEAD,
      gutter: C.gutter ? paint('#4b4f52', { metal: 0.35, rough: 0.5 }) : undefined, rafters: thick || sheet ? undefined : or(wood('#b89a7c'), '#7d6650'), deck: or({ map: 'concrete_worn', tile: 3, tint: '#8d8b86', tone: 0.5, wet: 0.4 }, '#7d7b76'),
      parapet: { high: f.roof === 'battlements' ? 0.95 : 0.55, thick: 0.28, s: face, cope: rock, ...(f.roof === 'battlements' ? { merlon: [0.85, 0.55, 0.75] as [number, number, number], corbels: true } : {}) },
    },
  }
}
