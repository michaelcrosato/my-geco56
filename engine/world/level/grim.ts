// Realistic places with a past: asylum, bunker, outpost, plant, manor. A room is a short list: its own walls, floor and lamp, what stands
// at the walls, in the middle and in corners, what hangs and what lies about. Wear (glsl.ts, surface.ts) does the rest.
import { BufferGeometry, Color, Float32BufferAttribute } from 'three'
import { toColor } from '../../core/math'
import type { Dresser } from './dress'
import type { Ribs } from './ribs'
import type { Band, Bay, Molding, Paint } from './shell'
import type { Style } from './styles'
import type { Surf } from './surface'
import { ceilingLights, wallLights } from './hang'
import { MORE_SETS } from './sets'

export type Names = string | string[]
export interface Kind extends Paint {
  /** Lamp, metres between two of them, power, colour. With high: it hangs on walls that many metres up. on: it stands on what is in the middle. */ lamp: [kind: string, every: number, power?: number, color?: string]; high?: number; on?: boolean
  /** Against the walls: what, and how many (to 10 square metres when below 1). */ back?: [Names, number][]
  /** In the middle, with seats around it, or in rows of [name, across, along]. */ mid?: string; seat?: string; rows?: [string, number, number]
  /** On what stands in the middle or in front of walls: small things. */ top?: string[]; corner?: string[]; hang?: [Names, number, number?][]; strew?: [string[], number]
  /** Against the wall furthest from the doors, seen first; and the light it gives: height, colour, power. */ face?: string; shine?: [number, string, number]
  /** Light of things that glow: [across, up, forward] from each of them, colour, power, which thing (else what stands in the middle). */ glow?: [number, number, number, string, number, string?]
  /** Under the ceiling: what, and metres between two. */ over?: [string, number]; /** An air duct along the longest wall. */ duct?: boolean; /** Strings of coloured bulbs. */ fairy?: string[]; /** Light of coloured windows. */ tint?: string[]
  sky?: Surf['view']
}
export const paint = (tint: string, o: Partial<Surf> = {}): Surf => ({ map: 'stucco', plain: true, tile: 2.1, bump: 0.35, tint, rough: 0.6, tone: 0.18, peel: 0.55, ...o })
export const S = {
  tiles: (tint = '#cfd6cc'): Surf => ({ map: 'tiles_bathroom', tile: 2.2, tint, rough: 0.5, tone: 0.25 }), broken: (tint = '#d6d6ca'): Surf => ({ map: 'tiles_broken', tile: 2.4, tint, tone: 0.3 }),
  concrete: (tint = '#a9a79c', o: Partial<Surf> = {}): Surf => ({ map: 'concrete_worn', tile: 3.2, tint, tone: 0.45, ...o }), rust: (tint = '#b9b3a6'): Surf => ({ map: 'metal_painted_rusty', tile: 2.2, tint, metal: 0.2, tone: 0.3, repaint: true }), planks: (tint = '#9c8468'): Surf => ({ map: 'planks_old', tile: 2.4, tint, tone: 0.35 }), brick: (tint = '#a89a8c'): Surf => ({ map: 'brick_old', tile: 2.2, tint, tone: 0.4 }),
  wood: (tint = '#6a4630'): Surf => ({ map: 'wood_dark', tile: 1.6, tint, tone: 0.3, rough: 0.55 }), parquet: (tint = '#9a7452'): Surf => ({ map: 'parquet_oak', tile: 2.6, tint, tone: 0.35, rough: 0.55 }), carpet: (tint: string): Surf => ({ map: 'carpet', tile: 1.6, tint, tone: 0.4 }), steel: (tint = '#5c605e'): Surf => ({ tint, metal: 0.3, rough: 0.55 }),
}
export const zone = (low: Surf, to: number, high: Surf, out = 0.02): Band[] => [{ s: low, to, out }, { s: high }]
export const skirt = (s: Surf, h: number, out = 0.02): Molding => ({ s, pts: [[-0.02, h], [out * 0.6, h], [out, h - 0.012], [out, 0]] }), rail = (s: Surf, y: number, h: number, out: number): Molding => ({ s, pts: [[-0.02, y + h / 2], [out, y + h / 2], [out, y - h / 2], [-0.02, y - h / 2]] })
/** Beams across the ceiling, and ribs of a vault: surface, width, height, cells between them. */
export const beams = (s: Surf, w: number, h: number, every: number): Ribs => ({ s, kind: 'beam', w, h, every, max: 14 }), vault = (s: Surf, w: number, h: number, every = 1): Ribs => ({ s, kind: 'arch', w, h, every, max: 14 })
const DAMP = S.wood('#35241a'), T = '#cfe2f2', W = '#ffb468', R = '#ff3a22'

/** Every kind of room, by name. */
export const KINDS: Record<string, Kind> = {
  // ---- asylum ----
  old_ward: { lamp: ['pendant', 4.4, 0.95, W], back: [[['bed_iron', 'bed_iron', 'bed_frame'], 0.95], [['real_chair_white', 'trolley_tools'], 2], ['radiator', 1]], corner: ['screen_folding', 'wheelchair', 'bag_rubbish'], hang: [['notes', 1.5]], strew: [['papers', 'tile_fallen', 'bucket'], 3] },
  operating: { wall: zone(S.broken('#a9c0b0'), 2.2, paint('#b9b8a4')), floor: S.tiles('#93a398'), lamp: ['theatre', 5, 1.15, '#f4f2dc'], mid: 'gurney', back: [['cabinet_glass', 2], ['trolley_tools', 2]], corner: ['bucket', 'screen_folding'], hang: [['sinks', 0], ['clock', 2.35]], strew: [['papers', 'debris'], 2] },
  bathhall: { wall: zone(S.broken('#c4d0c4'), 2.5, paint('#8fa294')), floor: S.broken('#8b9a92'), lamp: ['bulkhead', 4.5, 0.75, T], back: [['bath', 3], ['toilet', 1]], hang: [['sinks', 0], ['pipe_run', 2.5, 3], ['pipe_drop', 0, 2]], corner: ['bucket', 'debris'], strew: [['debris', 'bucket'], 2] },
  isolation: { wall: [{ s: { map: 'fabric_canvas', tile: 1.1, tint: '#b3a888', tone: 0.5, bump: 1.4 }, to: 2.3, out: 0.05 }, { s: paint('#8d8a78') }], floor: S.concrete('#8c8779'), moldings: [rail(S.wood('#4a3826'), 2.3, 0.07, 0.08), rail(S.wood('#4a3826'), 1.15, 0.03, 0.065)], lamp: ['bulkhead', 6, 0.6, W], mid: 'chair_straps', back: [['bed_frame', 1]], corner: ['bucket'], strew: [['papers'], 1] },
  records: { wall: zone(paint('#6b6a4e'), 1.15, paint('#b7ab88')), floor: S.planks('#8a7458'), lamp: ['desk', 5, 0.9, W], on: true, mid: 'desk_old', seat: 'real_chair_white', top: ['typewriter', 'papers_pile', 'books_fallen'], back: [['cabinet_files', 4], ['real_bookshelf_empty', 2]], corner: ['real_cardboard_box', 'real_cardboard_box', 'papers_pile'], hang: [['notes', 1.55, 2], ['clock', 2.3]], strew: [['papers', 'books_fallen'], 4] },
  dispensary: { wall: zone(S.tiles('#a9bfae'), 1.5, paint('#a9b09a')), floor: S.tiles('#8f7f6a'), lamp: ['tube', 4, 0.8, T], back: [['cabinet_glass', 4], ['shelf_stores', 1]], mid: 'trolley_tools', corner: ['real_cardboard_box', 'gas_bottles'], hang: [['sinks', 0]], strew: [['papers', 'debris'], 2] },
  dayroom: { wall: zone(S.wood('#5a4030'), 1.1, paint('#9a8a5c')), floor: S.planks('#8f7352'), lamp: ['pendant', 5, 0.85, W], back: [['real_armchair', 2], ['piano', 1]], mid: 'real_table_wood', seat: 'real_chair_white', top: ['papers_pile', 'books_fallen'], hang: [['portrait', 1.7], ['clock', 2.3]], strew: [['papers', 'books_fallen'], 2] },
  morgue: { wall: [{ s: S.tiles('#b4c4be') }], floor: S.tiles('#76827e'), lamp: ['tube', 5, 0.7, '#cfe8e4'], back: [['morgue_drawers', 2], ['trolley_tools', 1]], rows: ['gurney', 1.9, 3], hang: [['sinks', 0], ['vent', 2.5]], corner: ['bucket'], strew: [['papers'], 1] },
  asylum_hall: { lamp: ['pendant', 6.5, 0.8, W], back: [[['gurney', 'wheelchair', 'real_chair_white', 'radiator', 'real_fire_extinguisher'], 0.35]], hang: [['pipe_run', 2.55, 9], ['pipe_drop', 0, 1], [['notes', 'fuse_box'], 1.7, 2]], strew: [['papers', 'debris', 'tile_fallen'], 4] },
  // ---- bunker ----
  command: { lamp: ['bulkhead', 5, 0.9, W], mid: 'table_map', seat: 'real_chair_white', top: ['papers_pile'], back: [['cabinet_files', 1], ['switchgear', 1]], hang: [['notes', 1.6, 2], ['clock', 2.2], ['cables', 2.45, 4]], corner: ['real_ammo_crate'], strew: [['papers'], 3] },
  barracks: { lamp: ['bulb', 5, 0.8, W], back: [['bunk_army', 0.7], ['lockers', 2]], mid: 'real_table_wood', seat: 'stool_round', top: ['papers_pile', 'real_lantern_oil'], hang: [['coats', 1.75], ['cables', 2.45, 3]], corner: ['bag_rubbish', 'real_ammo_crate'], strew: [['papers', 'books_fallen'], 2] },
  radio: { wall: zone(S.rust('#7f8f84'), 1.5, S.concrete('#8f9088')), lamp: ['desk', 5, 0.7, W], on: true, mid: 'desk_old', seat: 'stool_round', top: ['papers_pile', 'real_notepads', 'real_thermos', 'real_binder'], back: [['switchgear', 1], ['cabinet_files', 1]], hang: [['cables', 2.3, 6], ['notes', 1.6, 2], ['fuse_box', 1.5]], strew: [['papers'], 4] },
  arsenal: { floor: S.concrete('#6a6a60'), lamp: ['bulkhead', 4.5, 0.75, '#ffc27a'], back: [['shelf_stores', 3], ['lockers', 1], ['workbench_steel', 1]], rows: ['isle_crates', 3.6, 3], corner: ['real_ammo_crate', 'real_ammo_crate_open', 'sandbags'], hang: [['cables', 2.45, 3]], strew: [['papers'], 1] },
  generators: { wall: zone(S.rust('#8a6a4a'), 1.3, S.concrete('#77766c')), floor: S.concrete('#5f5d54', { wet: 0.5 }), lamp: ['cage', 6, 1, '#ffb066'], high: 2.1, mid: 'generator', back: [['switchgear', 1], ['real_tool_chest', 1]], corner: ['real_drum_blue', 'real_jerrycan', 'real_jerrycan'], hang: [['pipe_run', 2.35, 6], ['valve_wall', 1.3], ['fuse_box', 1.5]], strew: [['debris'], 1] },
  stores: { lamp: ['bulb', 4.5, 0.65, W], rows: ['shelf_stores', 1.7, 2.1], back: [['shelf_stores', 3]], corner: ['real_cardboard_box', 'real_cardboard_box', 'real_ammo_crate'], hang: [['cables', 2.45, 2]], strew: [['papers', 'debris'], 2] },
  infirmary: { wall: zone(S.tiles('#b2bba8'), 1.5, paint('#9fa08a')), floor: S.tiles('#7d8478'), lamp: ['tube', 4.5, 0.75, T], back: [['bed_iron', 2], ['cabinet_glass', 1], ['trolley_tools', 1]], mid: 'gurney', corner: ['screen_folding', 'gas_bottles'], hang: [['sinks', 0]], strew: [['papers'], 2] },
  holding: { wall: [{ s: S.concrete('#7a786e') }], lamp: ['emergency', 8, 1, R], high: 2.2, back: [['bed_frame', 1], ['toilet', 1]], mid: 'chair_straps', corner: ['bucket'], hang: [['vent', 2.4]], strew: [['debris', 'papers'], 2] },
  bunker_hall: { lamp: ['bulkhead', 7, 0.8, W], back: [[['real_ammo_crate', 'sandbags', 'real_fire_extinguisher', 'lockers'], 0.2]], hang: [['pipe_big', 2.35, 9], ['cables', 2.05, 9], [['fuse_box'], 1.7, 1]], strew: [['debris', 'papers'], 2] },
  // ---- outpost ----
  bunkroom: { lamp: ['bulb', 5, 0.85, W], back: [['bunk_army', 0.7], ['lockers', 1], ['stove_iron', 1]], hang: [['coats', 1.75, 2]], corner: ['bag_rubbish', 'real_cardboard_box'], strew: [['books_fallen', 'papers'], 3] },
  messhut: { wall: zone(S.wood('#6d5038'), 1.05, paint('#a89a74')), lamp: ['pendant', 4.5, 1, W], mid: 'real_table_wood', seat: 'real_chair_white', top: ['papers_pile', 'real_lantern_oil'], back: [['stove_iron', 1], ['fridge', 1]], hang: [['notes', 1.6], ['clock', 2.1]], corner: ['bag_rubbish', 'bag_rubbish'], strew: [['papers', 'bucket'], 2] },
  wetlab: { wall: [{ s: S.rust('#a9b4b0') }], floor: S.tiles('#7f8c8a'), lamp: ['tube', 3.6, 0.95, '#dcefff'], rows: ['bench_lab', 2.8, 2.7], back: [['cabinet_glass', 2], ['freezer', 1], ['trolley_tools', 1]], corner: ['gas_bottles'], hang: [['sinks', 0], ['notes', 1.6]], strew: [['papers'], 3] },
  comms: { lamp: ['desk', 5, 0.75, W], on: true, mid: 'desk_old', seat: 'real_chair_white', top: ['crt', 'papers_pile', 'real_thermos', 'real_notepads'], back: [['switchgear', 1], ['cabinet_files', 2]], hang: [['cables', 2.2, 5], ['notes', 1.55, 2]], strew: [['papers', 'papers'], 5] },
  coldshop: { floor: S.concrete('#8a8a84'), lamp: ['bulb', 5, 0.8, W], back: [['real_tool_chest', 1], ['shelf_stores', 1]], mid: 'pump', corner: ['real_tyre', 'real_jerrycan', 'real_drum_blue'], hang: [['fuse_box', 1.5], ['cables', 2.2, 2]], strew: [['debris'], 1] },
  coldstore: { wall: [{ s: { tint: '#93a4a8', metal: 0.3, rough: 0.4, tone: 0.3 } }], floor: S.rust('#7e8a8c'), lamp: ['tube', 6, 0.6, '#a9d4ff'], back: [['freezer', 3], ['shelf_stores', 2]], rows: ['freezer', 2.4, 2.2], hang: [['vent', 2.3, 2]], strew: [['debris'], 1] },
  genshed: { wall: [{ s: S.rust('#8c5a44') }], floor: S.concrete('#6f6c64'), lamp: ['emergency', 5, 1.7, R], high: 2.1, mid: 'generator', back: [['switchgear', 1]], corner: ['real_jerrycan', 'real_drum_blue'], hang: [['pipe_run', 2.2, 4], ['valve_wall', 1.2]] },
  leader: { wall: [{ s: S.wood('#7a5a40') }], floor: S.carpet('#6d3f34'), lamp: ['desk', 5, 0.95, W], on: true, mid: 'desk_old', seat: 'real_armchair', top: ['typewriter', 'papers_pile', 'real_vase_brass'], back: [['cabinet_files', 1], ['stove_iron', 1]], hang: [['notes', 1.6], ['coats', 1.75]], strew: [['papers', 'books_fallen'], 3] },
  outpost_hall: { lamp: ['bulb', 6.5, 0.75, W], back: [[['lockers', 'real_fire_extinguisher', 'real_cardboard_box'], 0.25]], hang: [['cables', 2.25, 9], ['coats', 1.75, 2], [['notes', 'fuse_box'], 1.6, 1]], strew: [['papers', 'debris'], 2] },
  // ---- plant ----
  boilers: { lamp: ['cage', 6.5, 1.1, '#ffab62'], high: 2.5, rows: ['boiler', 3.4, 4.6], back: [['switchgear', 1], ['real_tool_chest', 1]], hang: [['pipe_big', 3.1, 9], ['pipe_run', 2.65, 9], ['valve_wall', 1.3, 2], ['pipe_drop', 0, 3]], corner: ['real_barrel_explosive', 'bucket'], strew: [['debris', 'papers'], 2] },
  controls: { wall: zone(paint('#5c6f66'), 1.4, paint('#a3a78f')), floor: S.tiles('#7d7a6c'), lamp: ['tube', 4, 0.75, T], back: [['desk_control', 3], ['switchgear', 3]], mid: 'desk_old', seat: 'real_chair_white', top: ['crt', 'papers_pile'], hang: [['clock', 2.5], ['notes', 1.6]], strew: [['papers'], 4] },
  pumps: { wall: zone(S.rust('#6f8a88'), 1.6, S.concrete('#8b8a80')), lamp: ['bay', 7, 0.45, '#ffe2b0'], rows: ['pump', 2.7, 2.4], back: [['switchgear', 1], ['workbench_steel', 1]], hang: [['pipe_big', 2.7, 9], ['valve_wall', 1.3, 3]], corner: ['real_drum_blue', 'bucket'], strew: [['debris'], 2] },
  switchroom: { floor: S.concrete('#605f58'), lamp: ['emergency', 6, 1.1, R], high: 2.4, rows: ['switchgear', 1.7, 2.3], back: [['switchgear', 4]], hang: [['cables', 2.6, 6], ['cables', 2.3, 6], ['fuse_box', 1.5, 2]], strew: [['papers', 'debris'], 2] },
  washroom: { wall: zone(S.broken('#c2c0a8'), 2.2, paint('#8a937e')), floor: S.broken('#8c8a7c'), lamp: ['bulkhead', 4.5, 0.75, T], back: [['lockers', 3], ['toilet', 2], ['bench_waiting', 1]], hang: [['sinks', 0, 2], ['pipe_run', 2.6, 4]], corner: ['bucket', 'bag_rubbish'], strew: [['debris', 'papers'], 2] },
  foreman: { wall: zone(S.wood('#5e4632'), 1.1, paint('#a59364')), floor: S.planks('#84694c'), lamp: ['desk', 5, 0.9, W], on: true, mid: 'desk_old', seat: 'real_armchair', top: ['typewriter', 'papers_pile'], back: [['cabinet_files', 3], ['lockers', 1], ['radiator', 1]], hang: [['notes', 1.55, 2], ['clock', 2.3], ['coats', 1.75]], strew: [['papers', 'papers'], 4] },
  valves: { lamp: ['bulkhead', 5, 0.8, '#ffc98a'], back: [['pump', 1]], hang: [['valve_wall', 1.25, 6], ['pipe_run', 2.2, 9], ['pipe_big', 2.75, 9], ['pipe_drop', 0, 4]], mid: 'pump', corner: ['bucket', 'debris'], strew: [['debris'], 2] },
  partstore: { wall: [{ s: S.brick('#8e8274') }], lamp: ['bulb', 5, 0.75, W], rows: ['shelf_stores', 1.7, 2.2], back: [['shelf_stores', 3], ['real_utility_box', 1]], corner: ['real_cardboard_box', 'real_drum_blue', 'real_tyre'], strew: [['debris', 'papers'], 3] },
  plant_hall: { lamp: ['cage', 7.5, 0.85, '#ffb870'], high: 2.4, back: [[['real_fire_extinguisher', 'real_drum_blue', 'real_utility_box', 'gas_bottles'], 0.22]], hang: [['pipe_big', 2.9, 9], ['pipe_run', 2.4, 9], ['valve_wall', 1.25, 1], ['cables', 2.05, 3]], strew: [['debris', 'papers'], 2] },
  // ---- manor ----
  drawing: { floor: S.carpet('#5c2c28'), lamp: ['fire', 9, 0.7], back: [['real_armchair', 1], ['clock_tall', 1]], mid: 'table_coffee', top: ['books_fallen', 'real_candelabra_3'], hang: [['portrait', 1.85, 3]], corner: ['sheeted'], strew: [['books_fallen', 'papers'], 2] },
  banquet: { wall: zone(S.wood('#553625'), 1.5, paint('#6b2f2a', { under: '#a0937c' })), lamp: ['chandelier', 6, 0.7, '#ffc07c'], rows: ['real_table_wood', 3.2, 2.4], seat: 'real_chair_white', top: ['real_candelabra_3', 'real_vase_ceramic'], back: [['clock_tall', 1], ['cabinet_glass', 1]], hang: [['portrait', 1.95, 4]], corner: ['sheeted', 'debris'], strew: [['debris'], 1] },
  master: { wall: [{ s: paint('#54614e', { under: '#a0937c' }) }], floor: S.carpet('#3f4a3c'), lamp: ['nightstand', 9, 0.9, '#ffbe78'], back: [['real_bed_gothic', 1], ['wardrobe', 1], ['real_armchair', 1], ['clock_tall', 1]], hang: [['portrait', 1.8, 2]], corner: ['sheeted'], strew: [['books_fallen', 'papers'], 2] },
  nursery: { wall: zone(paint('#8d8a70'), 1, paint('#94797a', { under: '#a89c86' })), floor: S.planks('#9a8062'), lamp: ['bulb', 6, 0.55, '#ffc890'], back: [['crib', 2], ['bed_iron', 1], ['real_bookshelf_empty', 1]], corner: ['doll', 'doll', 'real_cardboard_box'], mid: 'doll', hang: [['notes', 1, 2], ['portrait', 1.7]], strew: [['doll', 'doll', 'books_fallen', 'papers'], 4] },
  library_old: { wall: [{ s: S.wood('#52351f') }], floor: S.parquet('#6e4e34'), lamp: ['desk', 6, 1, W], on: true, mid: 'desk_old', seat: 'real_armchair', top: ['typewriter', 'papers_pile', 'books_fallen'], back: [['shelf_books', 5], ['real_bust_marble', 0], ['clock_tall', 1]], hang: [['portrait', 1.9]], corner: ['books_fallen', 'papers_pile'], strew: [['books_fallen', 'papers', 'books_fallen'], 6] },
  scullery: { wall: zone(S.broken('#cbc6ae'), 1.6, paint('#9c9478')), floor: S.tiles('#7a5a46'), lamp: ['pendant', 5, 0.75, W], mid: 'real_table_wood', top: ['bucket', 'real_vase_ceramic'], back: [['stove', 1], ['stove_iron', 1], ['cabinet_glass', 1], ['shelf_stores', 1]], hang: [['sinks', 0], ['pipe_drop', 0]], corner: ['bag_rubbish', 'bucket'], strew: [['debris', 'papers'], 2] },
  attic: { wall: [{ s: S.planks('#7a6650') }], floor: S.planks('#7d6a54'), ceil: S.planks('#5f4f3e'), moldings: [], lamp: ['bulb', 7, 0.6, '#ffc282'], back: [['real_chest_sea', 2], ['sheeted', 2], ['crib', 1]], corner: ['real_cardboard_box', 'real_cardboard_box', 'books_fallen'], strew: [['books_fallen', 'papers', 'doll'], 4] },
  music: { wall: zone(S.wood('#4c3020'), 1.1, paint('#465364', { under: '#a0937c' })), lamp: ['candelabra', 5, 1, '#ffb870'], back: [['piano', 1], ['clock_tall', 1]], mid: 'table_coffee', top: ['real_candelabra_3', 'papers_pile'], hang: [['portrait', 1.85, 3]], corner: ['sheeted'], strew: [['papers', 'papers'], 4] },
  manor_hall: { lamp: ['cage', 6, 0.85, '#ffb870'], high: 1.95, back: [[['clock_tall', 'real_chair_white', 'radiator', 'sheeted'], 0.22]], hang: [['portrait', 1.8, 5]], strew: [['papers', 'debris'], 2] },
}
const NIGHT = { glass: '#8fa0a4', light: '#7f9fd8', strength: 0.55, sun: { color: '#9db8f4', power: 2.2, high: 0.6 }, shafts: 0.4 }
export const lit = (d: Dresser) => { const k = KINDS[d.room.theme]; if (!k || k.on || /^(fire|nightstand|candelabra)$/.test(k.lamp[0])) return; const [kind, every, power, color] = k.lamp; if (kind === 'mast') wallLights(d, kind, 0, every, { power, color }); else if (k.high) wallLights(d, kind, Math.min(k.high, d.tall - 0.4), every, { power, color }); else ceilingLights(d, kind, every, { power, color, min: 1 }) }
const rooms = (...names: string[]) => Object.fromEntries(names.map((n) => [n, 1])), paints = (...names: string[]) => Object.fromEntries(names.filter((n) => { const k = KINDS[n]; return k.wall || k.floor || k.ceil }).map((n) => { const { wall, floor, ceil, moldings } = KINDS[n]; return [n, { wall, floor, ceil, moldings } as Paint] }))
const place = (hall: string, names: string[]) => ({ light: lit, lamps: { power: 2.3, range: 1.15 }, rooms: rooms(...names), corridor: hall, paint: paints(hall, ...names) })
const frame = (s: Surf, w = 0.09, out = 0.03) => ({ s, w, out })

export const GRIM = {
  asylum: {
    era: 'new', spare: ['pendant', 5.4, 0.7], exits: true, star: 'pendant', wear: 0.7, about: 'An old clinic: wet tiles below, flaking plaster above, iron beds, baths and files.', ground: 'stone', ambience: 'dungeon', door: 'rusty', doorColor: '#8fa294', locked: 'rusty', mood: { haze: 0.008, air: '#0c1112', fill: '#8fa6b4', fillPower: 0.12, bounce: 1.5 }, windows: { ...NIGHT, view: 'wood', bar: S.steel('#77776a') },
    skin: {
      cell: 2.2, thick: 0.34, tall: 3.2, wallGap: 0.05, wall: zone(S.tiles('#a9bfb2'), 1.45, paint('#b5b095')), cap: S.steel('#0f1112'), floor: { ...S.tiles('#8d8f80'), wet: 0.35 }, other: S.concrete(), ceil: { map: 'planks_worn', tile: 2.4, tint: '#8d9288', tone: 0.3 }, moldings: [skirt(S.steel('#3c453f'), 0.14, 0.03), rail(DAMP, 1.47, 0.1, 0.045), rail(paint('#8f8b76'), 3.12, 0.16, 0.05)],
      door: { w: 1.15, h: 2.2, top: 'flat', frame: frame(DAMP, 0.1, 0.035) }, window: { w: 1.5, h: 2.75, sill: 1.1, top: 'flat', frame: frame(paint('#a7a48f'), 0.08) }, pool: { kind: 'water', depth: 0.4, level: 0.1, s: S.broken() }, stairs: { s: S.concrete(), side: S.steel() }, pillar: { s: S.tiles('#a9b6aa'), r: 0.22, every: 3, base: 0.15, cap: 0.1 },
    }, ...place('asylum_hall', ['old_ward', 'operating', 'bathhall', 'isolation', 'records', 'dispensary', 'dayroom', 'morgue']),
  },
  bunker: {
    era: 'new', spare: ['bulkhead', 5.4, 0.75], exits: true, star: 'bulkhead', wear: 0.6, about: 'Concrete under the earth: maps, bunks, radios, generators and stores.', ground: 'stone', ambience: 'dungeon', door: 'blast', doorColor: '#6d7560', locked: 'blast', mood: { haze: 0.012, air: '#0d0e0c', fill: '#a3a68f', fillPower: 0.12, bounce: 1.5 },
    skin: {
      cell: 2.4, thick: 0.6, tall: 2.9, wallGap: 0.05, wall: zone(paint('#56614b', { under: '#8b897f' }), 1.25, S.concrete('#a6a497')), cap: S.steel('#0f1010'), floor: S.concrete('#7f7d73', { wet: 0.4 }), other: S.rust(), ceil: S.concrete('#8a887d'), moldings: [rail(paint('#8f3a26'), 1.28, 0.055, 0.012), skirt(S.concrete('#5f5e57'), 0.16, 0.03)],
      door: { w: 1.2, h: 2.15, top: 'cut', frame: frame(S.rust('#777d6c'), 0.16, 0.06) }, window: { w: 1.4, h: 2.1, sill: 1.1, top: 'flat', frame: frame(S.rust()) }, pool: { kind: 'water', depth: 0.4, level: 0.08, s: S.concrete() }, stairs: { s: S.rust(), side: S.steel(), open: true },
      ribs: { s: S.concrete('#8f8d82'), kind: 'beam', w: 0.36, h: 0.22, every: 2, max: 9, post: { s: S.concrete('#8f8d82'), w: 0.4, d: 0.1, base: 0, cap: 0 }, pillar: { s: S.concrete('#8f8d82'), r: 0.26, every: 3, base: 0, cap: 0 } },
    }, ...place('bunker_hall', ['command', 'barracks', 'radio', 'arsenal', 'generators', 'stores', 'infirmary', 'holding']),
  },
  outpost: {
    era: 'new', spare: ['bulb', 5.4, 0.75], star: 'bulb', wear: 0.5, about: 'Huts and labs in a hostile place: bunks, stoves, cold stores, and snow at the window.', ground: 'wood', ambience: 'wind', door: 'rusty', doorColor: '#9a5a3a', locked: 'blast', mood: { haze: 0.006, air: '#10161c', fill: '#9ab4d0', fillPower: 0.12, bounce: 1.5 }, windows: { ...NIGHT, light: '#a9c4ec', strength: 0.9, view: 'snow', bar: S.steel('#8a8d88') },
    skin: {
      cell: 2.2, thick: 0.28, tall: 2.7, wallGap: 0.05, wall: zone(paint('#5f7a80'), 1.1, paint('#a8a48e')), cap: S.steel('#101214'), floor: S.planks('#8b7a64'), other: S.concrete(), ceil: { map: 'metal_corrugated', tile: 2.4, tint: '#7d8886', tone: 0.3, metal: 0.3, rough: 0.6 }, moldings: [rail(S.steel('#4f5654'), 1.12, 0.06, 0.03), skirt(S.steel('#3f4442'), 0.12, 0.025), rail(S.steel('#4f5654'), 2.64, 0.12, 0.06)],
      door: { w: 1.1, h: 2.1, top: 'flat', frame: frame(S.steel('#4f5654'), 0.1, 0.04) }, window: { w: 1.3, h: 2.1, sill: 1.1, top: 'flat', frame: frame(S.steel('#5f6664'), 0.09) }, pool: { kind: 'water', depth: 0.4, level: 0.08, s: S.concrete() }, stairs: { s: S.rust(), side: S.steel(), open: true },
    }, ...place('outpost_hall', ['bunkroom', 'messhut', 'wetlab', 'comms', 'coldshop', 'coldstore', 'genshed', 'leader']),
  },
  plant: {
    era: 'new', spare: ['bulkhead', 6.2, 0.8, '#ffb870'], exits: true, star: 'cage', wear: 0.75, about: 'Boilers, pumps, pipes on every wall and a control room above it all.', ground: 'stone', ambience: 'station', door: 'rusty', doorColor: '#7c6a3e', locked: 'blast', mood: { haze: 0.014, air: '#12100c', fill: '#a89a80', fillPower: 0.12, bounce: 1.5 }, windows: { ...NIGHT, view: 'yard', bar: S.steel('#4a4d49') },
    skin: {
      cell: 2.6, thick: 0.4, tall: 4, wallGap: 0.06, wall: zone(paint('#5e6d63'), 1.6, S.brick('#a39282')), cap: S.steel('#0f0f0e'), floor: S.concrete('#77736a', { wet: 0.5 }), other: { map: 'metal_diamond', tint: '#8a857a' }, ceil: S.concrete('#6f6b61'), moldings: [rail(paint('#a3862e'), 1.62, 0.07, 0.015), skirt(S.concrete('#55534b'), 0.2, 0.05)],
      door: { w: 1.25, h: 2.3, top: 'flat', frame: frame(S.rust('#8a7a4c'), 0.12, 0.05) }, window: { w: 2, h: 3.5, sill: 1.9, top: 'flat', frame: frame(S.steel()) }, pool: { kind: 'water', depth: 0.5, level: 0.12, s: S.concrete('#6a665c') }, stairs: { s: S.rust(), side: S.steel('#8a7430'), open: true },
      ribs: { s: S.steel('#4c4640'), kind: 'beam', w: 0.2, h: 0.3, every: 2, max: 12, post: { s: S.steel('#4c4640'), w: 0.2, d: 0.14, base: 0, cap: 0 }, pillar: { s: S.concrete('#7c776b'), r: 0.28, every: 3, base: 0, cap: 0 } },
    }, ...place('plant_hall', ['boilers', 'controls', 'pumps', 'switchroom', 'washroom', 'foreman', 'valves', 'partstore']),
  },
  manor: {
    era: 'old', spare: ['bulb', 5.6, 0.95, '#ffc684'], star: 'candelabra', wear: 0.55, about: 'An old house left in a hurry: panelling, damp wallpaper, portraits, sheeted chairs.', ground: 'wood', ambience: 'wind', door: 'manor', locked: 'manor', mood: { haze: 0.007, air: '#0f0d0c', night: '#7590d8', lift: 0.5, fill: '#8d9ab8', fillPower: 0.2, bounce: 1.5 }, windows: { ...NIGHT, view: 'wood', strength: 0.7, bar: S.wood('#4a3324') },
    skin: {
      cell: 2.4, thick: 0.36, tall: 3.5, wallGap: 0.07, wall: zone(S.wood('#5a3c28'), 1.15, paint('#77705a', { peel: 0.7, under: '#a89c86' })), cap: S.steel('#0e0c0b'), floor: S.parquet('#7f5e42'), other: S.carpet('#5c2c28'), ceil: paint('#a39c88'), moldings: [{ s: S.wood('#4a2f1e'), pts: [[-0.02, 0.24], [0.02, 0.24], [0.035, 0.2], [0.035, 0]] }, { s: S.wood('#4a2f1e'), pts: [[-0.02, 1.24], [0.05, 1.22], [0.055, 1.18], [0.025, 1.12], [-0.02, 1.12]] }, { s: paint('#8f8872'), smooth: true, pts: [[0.16, -0], [0.16, -0.03], [0.1, -0.07], [0.04, -0.13], [0.03, -0.18], [-0.02, -0.18]] }],
      door: { w: 1.15, h: 2.35, top: 'flat', frame: frame(S.wood('#4a2f1e'), 0.15, 0.045) }, window: { w: 1.4, h: 2.9, sill: 0.8, top: 'flat', frame: frame(S.wood('#4a2f1e'), 0.13, 0.05) }, pool: { kind: 'water', depth: 0.4, level: 0.08, s: S.concrete() }, stairs: { s: S.wood('#5a3c28'), side: S.wood('#4a2f1e') }, pillar: { s: S.wood('#4a2f1e'), r: 0.16, every: 3, base: 0.3, cap: 0.2 },
    }, ...place('manor_hall', ['drawing', 'banquet', 'master', 'nursery', 'library_old', 'scullery', 'attic', 'music']),
  },
} satisfies Record<string, Style>

/** The stretch of wall furthest from the doors: what stands there is seen first. */
function faceWall(d: Dresser): Bay | undefined {
  const doors = d.bays.filter((b) => b.hole && b.hole.cell.kind !== 'window'), away = (b: Bay) => doors.reduce((m, q) => Math.min(m, Math.hypot(q.x - b.x, q.z - b.z)), 99) + doors.reduce((m, q) => m - (q.nx * b.nx + q.nz * b.nz), 0)
  return d.bays.filter((b) => !b.hole && !b.pool).map((b) => ({ b, v: away(b) - Math.abs(b.s - b.run.len / 2) * 1.2 })).sort((a, b) => b.v - a.v)[0]?.b
}
/** Puts it there, narrower where the wall is short, and keeps the wall behind it free. */
function standFace(d: Dresser, name: string, b: Bay) {
  const [w, , q] = d.size(name), wide = Math.min(1, (b.run.len - 0.3) / w), mid = Math.min(Math.max(b.s, w * wide / 2 + 0.1), b.run.len - w * wide / 2 - 0.1) - b.s, x = b.x + b.dx * mid, z = b.z + b.dz * mid, wall = /cinema|shutter|round|glass/.test(name), off = wall ? 0.04 : q / 2 + 0.06
  if (wide < 0.45 || (!wall && d.space.box(x + b.nx * off, z + b.nz * off, w * wide / 2 - 0.1, q / 2 - 0.05, b.yaw) & 6)) return false
  if (name === 'window_round') d.level.place(name, x + b.nx * 0.03, d.y + Math.min(1.9, d.tall - 0.95), z + b.nz * 0.03, b.yaw, { room: d.room.id, floor: d.room.floor })
  else d.level.place(name, x + b.nx * off, d.y, z + b.nz * off, b.yaw, { room: d.room.id, floor: d.room.floor, stretch: wide, solid: !wall, low: !wall })
  d.space.box(x + b.nx * 0.5, z + b.nz * 0.5, w * wide / 2, 0.6, b.yaw, 4); for (const o of d.bays) if (o.run === b.run && Math.abs(o.s - b.s - mid) < w * wide / 2 + 0.4) d.used.add(o); return true
}
/** Strings of coloured bulbs from corner to corner. */
function fairy(d: Dresser, colors: string[], out = false) {
  const l = d.level, { min, max } = d.room, y = d.y + (out ? 3.5 : d.tall - 0.2), put = { room: d.room.id, top: true, far: 60 }; let n = 0
  for (const [ax, az, bx, bz] of [[min.x, min.z, max.x, max.z], [max.x, min.z, min.x, max.z], [min.x, (min.z + max.z) / 2, max.x, (min.z + max.z) / 2]]) {
    const len = Math.hypot(bx - ax, bz - az), m = Math.round(len / 0.42), P = (t: number) => [ax + (bx - ax) * t, y - Math.sin(Math.PI * t) * 0.35 - Math.abs(Math.sin(t * Math.PI * 3)) * 0.22, az + (bz - az) * t] as const
    for (let i = 1; i < m; i++) { const [x, h, z] = P(i / m), [x1, h1, z1] = P((i + 1) / m), color = colors[n++ % colors.length]; if (l.under([x, z], d.room.floor)?.room !== d.room) continue; l.stills.box({ tint: '#151310', rough: 0.9 }, Math.hypot(x1 - x, h1 - h, z1 - z), 0.01, 0.01, (x + x1) / 2, (h + h1) / 2, (z + z1) / 2, { ...put, round: 0, yaw: -Math.atan2(z1 - z, x1 - x) }); l.stills.box({ tint: color, glow: color, power: 3 }, 0.045, 0.07, 0.045, x, h - 0.05, z, put); if (i % 2) l.glow.halo(x, h - 0.05, z, 0.32, toColor(color, new Color()), 0.8) }
    for (const t of [0.25, 0.75]) { const [x, h, z] = P(t); d.lamp('shine', x, h - d.y - 0.3, z, 0, { power: 0.42, color: colors[n++ % colors.length] }) }
  }
}
/** An air duct under the ceiling, along the longest wall. */
function duct(d: Dresser) {
  const name = 'real_airduct_long', b = d.bays.filter((b) => !b.pool).sort((a, b) => b.run.len - a.run.len)[0]; if (!b || !d.has(name) || d.tall < 2.7) return; const L = 1.8, n = Math.floor((b.run.len - 0.1) / L), y = d.y + d.tall - 0.34
  for (let i = 0; i < n; i++) { const s = b.run.len / 2 - b.s + (i - (n - 1) / 2) * L; d.level.place(name, b.x + b.dx * s + b.nx * 0.46, y, b.z + b.dz * s + b.nz * 0.46, b.yaw + Math.PI / 2, { room: d.room.id, floor: d.room.floor, top: true, far: 60 }) }
}
/** Furnishes a room from its list. */
export function furnishKind(d: Dresser, k: Kind, sets = true) {
  const area = d.w * d.d, note = (name: string, x: number, z: number, yaw: number, top?: string[]) => { if (k.glow && name === (k.glow[5] ?? k.mid)) { const [a, b, c, color, power] = k.glow; d.lamp('shine', x + (k.glow[5] ? 0 : a) * Math.cos(yaw) + c * Math.sin(yaw), b, z - (k.glow[5] ? 0 : a) * Math.sin(yaw) + c * Math.cos(yaw), 0, { power, color }) } const t = d.last; if (!t || !top) return; if (d.kit) d.on(top, top.length > 2 ? 5 : 3); else { const [w, h, q] = t.size; d.top(top, 3, x, z, yaw, w * 0.7, q * 0.8, h) } if (lamp) { lamp = false; d.lampOn(t, 'pipe', { power: k.lamp[2], color: k.lamp[3] }) } }; let lamp = !!k.on
  const seats = (x: number, z: number, yaw: number, name: string) => { if (!k.seat) return; const [w, , q] = d.size(name), [, , s] = d.size(k.seat), long = Math.max(1, Math.round((w - 0.2) / 0.8)), one = /desk/.test(name); for (const e of one ? [1] : [1, -1]) for (let i = 0; i < (one ? 1 : long); i++) { if (!one && d.rng.chance(0.2)) continue; const u = ((i + 0.5) / (one ? 1 : long) - 0.5) * (w - 0.3), v = e * (q / 2 + s * 0.32 + d.rng.range(0, 0.22)); d.put(k.seat, x + u * Math.cos(yaw) + v * Math.sin(yaw), z - u * Math.sin(yaw) + v * Math.cos(yaw), yaw + (e > 0 ? Math.PI : 0) + d.rng.range(-0.35, 0.35), { with: true, gap: -0.12 }) } }
  if (k.face) { const b = faceWall(d); if (b && standFace(d, k.face, b)) { if (k.shine) { const [y, color, power] = k.shine; d.lamp('shine', b.x + b.nx * 1.1, y, b.z + b.nz * 1.1, 0, { power, color }) } } }
  if (k.over?.[1]) { const [name, every] = k.over, nx = Math.max(1, Math.round(d.w / every)), nz = Math.max(1, Math.round(d.d / every)); for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const x = d.room.min.x + (i + 0.5) * d.w / nx, z = d.room.min.z + (j + 0.5) * d.d / nz; if (d.level.under([x, z], d.room.floor)?.room === d.room) d.level.place(name, x, d.y + d.tall, z, name === 'meat_rail' ? 0 : d.rng.range(0, 6), { room: d.room.id, floor: d.room.floor, top: true, far: 60 }) } }
  if (k.fairy) fairy(d, k.fairy, !!k.sky)
  if (k.sky === 'snow') for (const b of d.bays.filter((b) => b.hole?.cell.kind === 'door').slice(0, 3)) d.level.place('footprints', b.x + b.nx * 2, d.y + 0.006, b.z + b.nz * 2, b.yaw + d.rng.range(-0.15, 0.15), { room: d.room.id, floor: d.room.floor, far: 40 })
  if (!k.lamp) k = { ...k, lamp: ['none', 9] }
  if (k.lamp[0] === 'fire' || k.lamp[0] === 'nightstand') { const b = d.free((b) => b.left > 0.9 && b.right > 0.9)[0] ?? d.free()[0]; if (b) { const q = k.lamp[0] === 'fire' ? 0 : 0.3; d.used.add(b); d.space.box(b.x + b.nx * 0.5, b.z + b.nz * 0.5, 0.75, 0.6, b.yaw, 4); d.lamp(k.lamp[0], b.x + b.nx * q, 0, b.z + b.nz * q, b.yaw, { power: k.lamp[2], color: k.lamp[3] }) } }
  if (k.lamp[0] === 'candelabra') for (const c of d.corners.slice(0, area > 20 ? 2 : 1)) { const x = c.x + Math.sin(c.yaw) * 0.6, z = c.z + Math.cos(c.yaw) * 0.6; if (!(d.space.box(x, z, 0.25, 0.25, 0) & 5)) { d.space.box(x, z, 0.25, 0.25, 0, 4); d.lamp('candelabra', x, 0, z, 0, { power: k.lamp[2], color: k.lamp[3] }) } }
  // Sinks need the floor under them.
  for (const [names, y, n = 1] of k.hang ?? []) if (y === 0 && names === 'sinks') { let left = n; for (const b of d.free((b) => b.left > 0.95 && b.right > 0.95)) { if (!left--) break; if (d.space.box(b.x + b.nx * 0.3, b.z + b.nz * 0.3, 0.95, 0.28, b.yaw) & 6) { left++; continue } d.space.box(b.x + b.nx * 0.3, b.z + b.nz * 0.3, 0.95, 0.28, b.yaw, 4); d.hang('sinks', b, 0); d.used.add(b) } }
  if (k.mid) { const [w, , q] = d.size(k.mid), m = d.middle(w + 0.5, q + 0.7) ?? d.middle(w + 0.1, q + 0.1); if (m) { const yaw = m.yaw + (k.mid === 'desk_old' || k.mid === 'gurney' ? d.rng.range(-0.12, 0.12) : 0); if (d.put(k.mid, m.x, m.z, yaw)) { note(k.mid, m.x, m.z, yaw, k.top ?? (/desk|table/.test(k.mid) ? ['papers_pile'] : undefined)); seats(m.x, m.z, yaw, k.mid) } } }
  if (k.rows) { const [name, dx, dz] = k.rows, along = d.w > d.d, nx = Math.floor((d.w - 2.2) / (along ? dx : dz)), nz = Math.floor((d.d - 2.2) / (along ? dz : dx)), yaw = along ? 0 : Math.PI / 2; for (let i = 0; i < Math.max(1, nx); i++) for (let j = 0; j < Math.max(1, nz); j++) { if (d.rng.chance(0.12)) continue; const x = d.room.center.x + (i - (Math.max(1, nx) - 1) / 2) * (along ? dx : dz), z = d.room.center.z + (j - (Math.max(1, nz) - 1) / 2) * (along ? dz : dx), a = yaw + d.rng.range(-0.05, 0.05); if (d.put(name, x, z, a)) { note(name, x, z, a, /table|bench/.test(name) ? k.top : undefined); seats(x, z, a, name) } } }
  if (sets) for (const [name, n] of MORE_SETS[d.room.theme] ?? []) { let left = d.given(name) ? n - 1 : area < 14 && n > 1 ? 1 : area > 34 && n > 0 && /stock|crates|pantry|nook|trunk/.test(name) ? n + 1 : n; for (const b of d.free((b) => b.left + b.right > 1)) { if (left <= 0) break; if (d.back(name, b, d.rng.range(-0.2, 0.2))) { left--; d.used.add(b) } } }
  // Low things may stand under windows; what is long takes the wall beside it too.
  for (const [names, n] of k.back ?? []) {
    const list = typeof names === 'string' ? [names] : names; let left = n < 1 ? Math.max(n && 1, Math.round(n * area / 7)) : n > 1 ? Math.round(n * Math.max(1, area / 24)) : area > 40 && !/organ|clock_tall|piano|fridge|stove/.test(list[0]) ? 2 : n
    for (const b of d.rng.shuffle(d.bays.filter((b) => !b.pool && !d.used.has(b) && (!b.hole || b.hole.cell.kind === 'window')))) { if (left <= 0) break; const name = d.rng.pick(list), [, h, q] = d.size(name); if (d.given(name)) { left--; continue } if (b.hole && h > b.hole.y0 - d.y + 0.15) continue; if (!d.back(name, b, d.rng.range(-0.25, 0.25))) continue; left--; if (h > 1.3) d.used.add(b); const off = q / 2 + 0.04 + (d.level.style.skin.wallGap ?? 0.12); note(name, b.x + b.nx * off, b.z + b.nz * off, b.yaw) }
  }
  if (k.duct) duct(d)
  if (lamp) ceilingLights(d, 'bulb', 5, { power: 0.8, color: k.lamp[3], min: 1 })
  if (k.corner) { d.corner(k.corner, Math.min(3, k.corner.length)); d.corner(k.corner.slice(1).concat(k.corner[0]), 2) }
  for (const [names, y, n = 1] of k.hang ?? []) {
    if (names === 'sinks') continue; const list = typeof names === 'string' ? [names] : names, run = /pipe_run|pipe_big|cables|catwalk/.test(list[0]); let left = n; const high = y > 2 ? Math.min(y, d.tall - 0.32) : y
    for (const b of run ? d.bays.filter((b) => !b.pool && (!b.hole || b.hole.y1 - d.y < high - 0.3)) : d.free((b) => b.left > 0.5 && b.right > 0.5)) { if (!left--) break; const name = d.rng.pick(list); if (run) { const w = b.left + b.right; d.level.place(name, b.x + b.dx * (b.right - b.left) / 2 + b.nx * 0.01, d.y + high, b.z + b.dz * (b.right - b.left) / 2 + b.nz * 0.01, b.yaw, { room: d.room.id, far: 60, floor: d.room.floor, stretch: w / 2 }) } else { d.hang(name, b, high, d.rng.range(-0.15, 0.15)); if (y > 1 && y < 2.3) d.used.add(b); if (k.tint && name === 'window_glass') d.lamp('shine', b.x + b.nx * 0.5, high, b.z + b.nz * 0.5, 0, { power: 0.45, color: k.tint[left % k.tint.length + (left < 0 ? 1 : 0)] ?? k.tint[0] }) } }
  }
  if (k.strew) d.strew(k.strew[0], Math.round(k.strew[1] * Math.max(0.6, area / 26)), { edge: false })
}
/** What years leave behind in any place: gaps in the ceiling, rubble, paper, bags. */
export function decay(d: Dresser, wear: number, blood: number) {
  const area = d.w * d.d, l = d.level, n = wear * area / 24; if (l.style.era === 'toy') return
  if (/ceiling_office/.test(l.skin.ceil?.map ?? '')) for (let i = 0; i < n * 1.4; i++) { const c = d.rng.pick(d.room.cells); l.place('ceiling_gap', c.pos.x, d.y + d.tall, c.pos.z, d.rng.int(0, 1) * Math.PI / 2, { room: d.room.id, top: true, far: 60 }); d.put('tile_fallen', c.pos.x + d.rng.range(-0.4, 0.4), c.pos.z + d.rng.range(-0.4, 0.4), d.rng.range(0, 6), { free: true, solid: false, far: 40 }) }
  if (!KINDS[d.room.theme] && l.style.era !== 'old') { d.strew(['papers', 'debris', 'papers', 'bag_rubbish'], Math.round(n * 1.6), { edge: true }); if (wear > 0.4) d.corner(['bag_rubbish', 'real_cardboard_box', 'debris'], 2) } else if (wear > 0.4) d.strew(['debris'], Math.round(n * 0.5), { edge: true })
  if (blood > 0) { const m = Math.max(d.rng.chance(blood) ? 1 : 0, Math.round(blood * area / 22)); for (let i = 0; i < m; i++) { const c = d.rng.pick(d.room.cells); if (c.kind === 'floor') spill(d, c.pos.x + d.rng.range(-0.5, 0.5), c.pos.z + d.rng.range(-0.5, 0.5), d.rng.range(0.25, 0.6)) } }
}
const BLOOD: Surf = { tint: '#3a0403', rough: 0.16 }
/** A pool with drops around it and sometimes the trail of what was dragged out of it. */
function spill(d: Dresser, x: number, z: number, r: number) {
  const p: number[] = [], idx: number[] = [], rng = d.rng, blob = (cx: number, cz: number, R: number, n: number, sx = 1, a0 = 0) => { const o = p.length / 3, a = rng.range(0, 6), b = rng.range(0, 6); p.push(cx, 0, cz); for (let i = 0; i < n; i++) { const t = i / n * 6.2832, q = R * (0.8 + 0.17 * Math.sin(t * 3 + a) + 0.11 * Math.sin(t * 7 + b)), u = Math.cos(t) * q * sx, v = Math.sin(t) * q; p.push(cx + u * Math.cos(a0) + v * Math.sin(a0), 0, cz - u * Math.sin(a0) + v * Math.cos(a0)); idx.push(o, o + 1 + (i + 1) % n, o + 1 + i) } }
  blob(0, 0, r, 30); for (let i = 0; i < 14; i++) { const a = rng.range(0, 6.28), q = r * rng.range(1.05, 2.1); blob(Math.cos(a) * q, Math.sin(a) * q, r * rng.range(0.02, 0.1), 8) } if (rng.chance(0.4)) { const a = rng.range(0, 6.28); for (const s of [-0.12, 0.02, 0.15]) blob(Math.cos(a) * r * 2 - Math.sin(a) * s, -Math.sin(a) * r * 2 - Math.cos(a) * s, r * 0.1, 14, 12, a) }
  const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(p, 3)); g.setAttribute('normal', new Float32BufferAttribute(p.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setIndex(idx); for (let i = 0; i < p.length; i += 3) if (!d.level.inside([x + p[i], d.y, z + p[i + 2]])) { p[i] = p[i + 2] = 0 } g.setAttribute('position', new Float32BufferAttribute(p, 3)); d.level.stills.geometry(BLOOD, g, d.level.stills.matrix(x, d.y + 0.004, z), { room: d.room.id, far: 50 })
}
