// What makes every room of a realistic place another film: walls, floor, ceiling, height, beams, air and lamps of its own, and one big
// thing (landmarks.ts). Laid over the kinds in grim.ts and over the rooms of the modern styles; no two of a style share walls and ceiling.
import { AIR, LAMPS, MOODS } from './air'
import { beams, KINDS, lit, paint, rail, S, skirt, vault, zone, type Kind } from './grim'
import { BUILD, DOORS, YARDS } from './skins'
import type { Dresser } from './dress'
import type { Style } from './styles'
import type { Surf } from './surface'

const { tiles, broken, concrete, rust, planks, brick, wood, parquet, carpet, steel } = S
const of = (map: string, tile: number, tint: string, o: Partial<Surf> = {}): Surf => ({ map, tile, tint, tone: 0.3, ...o })
const clean = (tint: string, o: Partial<Surf> = {}): Surf => ({ map: 'stucco', plain: true, tile: 1.8, tint, tone: 0.08, bump: 0.28, rough: 0.9, ...o }), gloss = (tint: string): Surf => ({ tint, rough: 0.4, tone: 0.08 })
const slate = (tint: string, wet = 0): Surf => of('tiles_slate', 2.4, tint, { rough: 0.45, wet }), pool = (tint: string): Surf => of('tiles_pool', 1.6, tint, { rough: 0.35 }), checker = (tint: string): Surf => of('tiles_checker', 2.4, tint, { rough: 0.5 }), terra = (tint: string): Surf => of('tiles_terracotta', 2, tint)
const sheet = (tint: string): Surf => of('metal_corrugated', 2.4, tint, { metal: 0.4, rough: 0.6 }), rivets = (tint: string): Surf => of('metal_riveted', 2, tint, { metal: 0.15, rough: 0.8 }), office = (tint: string): Surf => of('ceiling_office', 4.8, tint, { bump: 0.6 }), panels = (tint: string): Surf => of('concrete_panels', 4, tint)
const FROST: Surf = { map: 'metal_corrugated', tile: 2.4, tint: '#9fc0d0', rough: 0.35, tone: 0.5 }, ICE = '#9fd4ff', GROW = '#ff50d8', TOXIC = '#48ff9a', AMBER = '#ffb060', WARM = '#ffd29a', COLD = '#d4ecff', PALE = '#e2f4ea'
const GREENHOUSE: Omit<Kind, 'wall'> = { air: ['#1a0a1c', 0.03], lamp: ['grow', 3.4, 1, GROW], rows: ['grow_rack', 3.2, 2.4], back: [['bed_wild', 3], ['real_drum_blue', 1]], hang: [['vines', 3.1, 6], ['pipe_run', 2.9, 4]], corner: ['bucket'], over: ['vines_top', 0] }
const SHAFT: Omit<Kind, 'wall'> = { air: ['#04150c', 0.03], lamp: ['bulkhead', 6, 0.35, '#b8ffd0'], mid: 'shaft_hoist', glow: [0, 0.7, 0, TOXIC, 2.4], back: [['switchgear', 1], ['real_tool_chest', 1]], hang: [['cables', 2.8, 4], ['pipe_big', 3.6, 6], ['catwalk', 3.1, 5]], corner: ['real_drum_blue', 'debris'], strew: [['debris'], 2] }
const GARAGE: Omit<Kind, 'wall'> = { air: ['#14110a', 0.014], lamp: ['bay', 5.5, 0.62, '#ffd890'], face: 'shutter_big', mid: 'real_pickup', back: [['workbench_steel', 1], ['real_tool_chest', 1], ['shelf_stores', 1]], corner: ['real_tyre', 'real_jerrycan', 'real_drum_blue', 'real_tyre'], hang: [['fuse_box', 1.5], ['cables', 2.8, 3]], strew: [['debris', 'papers'], 1] }
const LAUNDRY: Omit<Kind, 'wall'> = { air: ['#171310', 0.03], lamp: ['tube', 3.6, 0.8, '#ffe9b8'], back: [['washers', 2], ['bench_waiting', 1]], rows: ['sheets_line', 4.2, 1.9], hang: [['pipe_big', 2.7, 7], ['pipe_run', 2.3, 5], ['sinks', 0]], corner: ['bucket', 'bag_rubbish'], strew: [['bucket', 'debris'], 1] }
const CINEMA: Omit<Kind, 'wall'> = { air: ['#0a0c10', 0.03], lamp: ['cage', 9, 0.35, '#ff9a50'], high: 2.1, face: 'cinema_screen', shine: [1.85, '#c4d4d0', 3.6], rows: ['seats_cinema', 2.9, 1.25], corner: ['debris'], strew: [['papers', 'debris'], 2] }
const ORATORY: Omit<Kind, 'wall'> = { air: ['#141018', 0.022], lamp: ['candelabra', 5, 1.1, '#ffb868'], face: 'altar_cross', shine: [1.5, '#ffb060', 1.8], rows: ['pew', 3, 1.35], hang: [['window_glass', 3.3, 6]], tint: ['#ffa078', '#8aa8ff', '#ffd07a'], corner: ['debris', 'books_fallen'], strew: [['books_fallen', 'debris', 'papers'], 2] }
const GROTTO: Omit<Kind, 'wall'> = { air: ['#04121a', 0.03], lamp: ['spot', 7, 0.6, '#8fe0ff'], back: [['boulders', 0.9]], over: ['stalactites', 3.4], corner: ['boulders', 'boulders'], strew: [['debris'], 1] }
const yard = (sky: Surf['view'], [wall, floor]: [Surf, Surf], air: string, o: Partial<Kind> = {}): Kind => ({ wall: [{ s: wall, to: 3.2, out: 0.06 }, { s: { view: sky } }], ceil: { view: sky }, floor, moldings: [], ribs: false, tall: 11, sky, air: [air, 0.02], lamp: ['mast', 9, 0.8, '#ffc27c'], ...o })

/** By kind of room. */
export const FINISH: Record<string, Partial<Kind>> = {
  // ---- asylum ----
  old_ward: { air: ['#14150f', 0.014], hall: ['set_bed', 3.3, 4.6] },
  operating: { air: ['#081210', 0.024], lamp: ['surgeon', 12, 1, '#f0f8e8'], hang: [['sinks', 0], ['catwalk', 3.05, 4], ['clock', 2.35]] },
  bathhall: { air: ['#071614', 0.032], lamp: ['bulkhead', 4.5, 0.95, '#ffbe78'], mid: 'plunge_pool' },
  isolation: { air: ['#120f08', 0.022], lamp: ['spot', 9, 1.1, '#ffe0a0'] },
  records: { lamp: ['desk', 5, 1.4, '#ffb468'], air: ['#17110a', 0.024], rows: ['shelf_archive', 2.6, 2.1], back: [['shelf_fallen', 2], ['cabinet_files', 4], ['shelf_archive', 2]] },
  dispensary: { air: ['#0a140c', 0.012], lamp: ['tube', 5, 0.8, '#d2e8ff'] },
  dayroom: { air: ['#1a130a', 0.012], lamp: ['pendant', 4.6, 0.95, '#ffbe70'] },
  morgue: { air: ['#06101a', 0.026], lamp: ['tube', 5, 0.7, '#a8d4ff'], rows: ['slab_body', 2.4, 3.1], back: [['morgue_drawers', 3], ['trolley_tools', 1]] },
  // ---- bunker ----
  command: { air: ['#0c120e', 0.018], lamp: ['pendant', 5, 0.7, '#ffcf88'], face: 'screen_bank', shine: [1.6, '#58d8b8', 2.2] },
  barracks: { air: ['#15110a', 0.014], lamp: ['bulb', 5, 0.9, '#ffc070'] },
  radio: { air: ['#120c06', 0.02], face: 'screen_bank', shine: [1.6, '#ff9a48', 1.6] },
  arsenal: { air: ['#120d06', 0.016], lamp: ['cage', 5, 1.1, '#ffa850'], high: 2.2, back: [['bars_cell', 1], ['shelf_stores', 3], ['lockers', 1], ['workbench_steel', 1]] },
  generators: { shade: '#a8405a', air: ['#1c0c04', 0.03], lamp: ['cage', 6, 1.2, '#ff9040'], mid: 'turbine', glow: [0, 1.2, 1, '#ff7a30', 1.8], corner: ['real_drum_blue', 'real_jerrycan'], strew: [['cables_floor', 'cables_floor', 'debris'], 2] },
  stores: { air: ['#0f0f0a', 0.018], rows: ['shelf_archive', 2.7, 2.1] },
  infirmary: { air: ['#0a1414', 0.012], lamp: ['tube', 4.5, 0.85, PALE] },
  holding: { shade: '#8a3a6a', air: ['#160402', 0.028], lamp: ['emergency', 4.5, 2.1, '#ff4a2a'], back: [['bars_cell', 2], ['toilet', 1], ['bed_frame', 1]] },
  // ---- outpost ----
  bunkroom: { air: ['#1a1008', 0.012], lamp: ['bulb', 5, 0.95, '#ffb868'] },
  messhut: { air: ['#170f0a', 0.014], fairy: ['#ffb050', '#ff5a40', '#60d0a0'], lamp: ['pendant', 5, 0.7, AMBER] },
  wetlab: { lamp: ['tube', 5, 0.55, '#dcefff'], air: ['#06161a', 0.018], back: [['tank', 1], ['tank', 1], ['cabinet_glass', 1], ['freezer', 1]], glow: [1.4, 1.4, 1, '#40f0b8', 0.45, 'tank'] },
  comms: { air: ['#08121a', 0.018], face: 'screen_bank', shine: [1.6, '#58b8e8', 2] },
  coldshop: { air: ['#12100a', 0.014], lamp: ['bay', 6, 0.55, WARM] },
  coldstore: { air: ['#0c2434', 0.045], lamp: ['tube', 4.4, 0.85, ICE], mid: 'ice_figure', back: [['shelf_frost', 4], ['freezer', 1]], rows: undefined, over: ['meat_rail', 3.6] },
  genshed: { shade: '#b83c4a', air: ['#1c0503', 0.03], mid: 'turbine', glow: [0, 1.2, 1, '#ff6a28', 1.6], strew: [['cables_floor', 'debris'], 2] },
  leader: { air: ['#160d06', 0.012] },
  // ---- plant ----
  boilers: { shade: '#8a4a78', air: ['#241006', 0.026], lamp: ['cage', 5, 1.7, '#ff9444'], hang: [['pipe_big', 4.6, 9], ['pipe_run', 2.65, 9], ['catwalk', 3.6, 6], ['valve_wall', 1.3, 2]], glow: [0, 1, 1.7, '#ff7a28', 1.5, 'boiler'] },
  controls: { air: ['#081412', 0.014], lamp: ['pendant', 5, 0.75, '#ffbe78'], face: 'screen_bank', shine: [1.6, '#50d8c0', 2.6] },
  pumps: { air: ['#06141a', 0.024], lamp: ['hanging', 5.2, 0.95, '#ffc888'], hang: [['pipe_big', 3.6, 9], ['catwalk', 3, 4], ['valve_wall', 1.3, 3]] },
  switchroom: { shade: '#8a3a6a', air: ['#1a0302', 0.026] },
  washroom: { air: ['#10130e', 0.02], lamp: ['bulkhead', 4.5, 0.9, '#ffc27a'] },
  foreman: { air: ['#171006', 0.012] },
  valves: { air: ['#141004', 0.024], lamp: ['bulkhead', 4.6, 0.9, '#ffc84a'] },
  partstore: { air: ['#0c0f12', 0.016], lamp: ['hanging', 5, 0.85, '#ffd09a'], rows: ['shelf_archive', 2.7, 2.2] },
  // ---- manor ----
  drawing: { air: ['#170b07', 0.016] },
  banquet: { air: ['#150e07', 0.016], back: [['organ', 1], ['clock_tall', 1], ['cabinet_glass', 1]] },
  master: { air: ['#0a0e16', 0.016] },
  nursery: { air: ['#130e12', 0.014], mid: 'rock_horse', face: 'window_round', shine: [2, '#9ab8ff', 1.6], corner: ['doll', 'doll', 'real_cardboard_box'] },
  library_old: { air: ['#140d06', 0.02], back: [['shelf_library', 7], ['real_bust_marble', 0], ['clock_tall', 1]] },
  scullery: { air: ['#120f08', 0.018] },
  attic: { air: ['#0c0c14', 0.034], face: 'window_round', shine: [1.8, '#8aacff', 2.6], hang: [['cables', 2.3, 1]] },
  music: { air: ['#0e0b16', 0.018], face: 'organ' },
  // ---- metro ----
  tickethall: { lamp: ['tube', 5, 0.8], mid: 'turnstiles', back: [['booth_ticket', 1], ['bench_station', 2], ['vending', 1], ['real_payphone', 0]], hang: [['clock', 2.4], ['wall_plan', 1.6]], corner: ['bin_station', 'bag_rubbish'], strew: [['papers', 'debris'], 3] },
  // ---- places of their own ----
  greenhouse: GREENHOUSE, shaft: SHAFT, garage: GARAGE, laundry: LAUNDRY, cinema: CINEMA, oratory: ORATORY, grotto: GROTTO,
  snowyard: yard('snow', YARDS.snowyard, '#1a2836', { fall: 'snow', lamp: ['mast', 9, 0.42, '#ffbe74'], fairy: ['#ffb860', '#ff8a4a', '#ffd89a'], mid: 'real_snowcat', back: [['real_crate_military', 0.3], ['real_welding_cart', 0.2]], corner: ['real_drum_blue', 'real_jerrycan', 'real_gas_bottle'] }),
  courtyard: yard('wood', YARDS.courtyard, '#101824', { fall: 'rain', fairy: ['#ffb860', '#ffd89a'], mid: 'tree_dead', corner: ['boulders', 'debris'], hang: [['vines', 3, 5]] }),
  roofyard: yard('yard', YARDS.roofyard, '#14161c', { fall: 'rain', back: [['switchgear', 0.5], ['real_aircon_unit', 0.6]], hang: [['pipe_run', 1.4, 5]], corner: ['real_drum_blue', 'debris'] }),
  // ---- farm ----
  haybarn: { lamp: ['lantern', 5, 0.8], high: 1.95, tall: 4.6, back: [['hay_wall', 2], ['hay_stack', 1], [['barrel', 'crate_wood', 'sack', 'churns'], 2], ['trough', 0]], mid: 'cart', corner: ['hay_heap', 'hay', 'sack', 'bucket_wood'], hang: [['farm_tools', 1.75], ['horseshoe', 2]], strew: [['straw'], 9] },
  stable: { lamp: ['lantern', 5, 0.8], high: 1.95, back: [['trough', 1], [['barrel', 'sack', 'churns', 'hay'], 2]], corner: ['hay', 'bucket_wood', 'sack'], hang: [['tack', 1.8, 2], ['farm_tools', 1.75], ['horseshoe', 2]], strew: [['straw'], 9] },
  hayloft: { floor: of('planks_old', 2.2, '#c4a47c'), lamp: ['lantern', 6, 0.7], high: 1.9, back: [['hay_wall', 3], ['hay_stack', 2]], rows: ['hay_stack', 4.6, 4.2], corner: ['hay_heap', 'hay', 'hay_heap'], hang: [['horseshoe', 1.8]], strew: [['straw'], 12] },
  feedway: { lamp: ['lantern', 5.5, 0.7], high: 1.95, back: [[['sack', 'barrel', 'hay', 'churns'], 0.2]], hang: [['farm_tools', 1.75], ['tack', 1.8]], strew: [['straw'], 6] },
  // ---- hospital ----
  ward: { wall: zone(gloss('#7fb8b4'), 1.1, clean('#eef2e6')), ceil: office('#f2f4ee'), tall: 3, tone: '#fff2dc' }, surgery: { wall: [{ s: tiles('#a8d0b8') }], floor: slate('#8fb0a8'), ceil: clean('#c4d4cc'), tall: 3.4, tone: '#f0fff4' }, reception: { wall: zone(of('wood_oak', 1.8, '#d8b48c'), 1.2, clean('#f0e6d4')), floor: of('terrazzo', 1.4, '#e4dccc'), ceil: clean('#f4f0e6'), tall: 3.8, tone: '#ffe6c0' }, medstore: { wall: [{ s: clean('#c8b8dc') }], floor: checker('#c4c8d0'), ceil: panels('#b4b8bc'), tall: 2.7, tone: '#e4e8ff' }, waiting: { wall: zone(gloss('#e0a860'), 0.95, clean('#f4ead0')), floor: of('terrazzo', 1.4, '#d8c8a8'), ceil: office('#e8e0d0'), tall: 3.2, tone: '#ffe8c8' },
  // ---- office ----
  desks: { wall: [{ s: clean('#dfe4e4') }], ceil: office('#eef2f2'), tall: 3 }, meeting: { wall: [{ s: clean('#3f6a8a') }], floor: carpet('#5a6a7c'), ceil: clean('#dce4ea'), tall: 2.8, tone: '#e8f2ff' }, boss: { wall: [{ s: of('wood_oak', 1.8, '#c89a6c') }], floor: parquet('#b8845a'), ceil: clean('#e8dcc8'), tall: 3.2, tone: '#ffdcae' }, servers: { wall: [{ s: gloss('#26303c') }], floor: of('scifi_wall', 2, '#7a8694'), ceil: rivets('#4a5664'), tall: 3.4, air: ['#081424', 0.012], tone: '#7fb8ff' }, lounge: { wall: zone(gloss('#4a8a78'), 1, clean('#e8d8b8')), floor: of('terrazzo', 1.4, '#dcc8ac'), ceil: of('planks_worn', 2.4, '#c8a884'), tall: 3.4, tone: '#ffe0b8' }, archive: { wall: [{ s: of('cinder_block', 2.4, '#c4bca8') }], floor: concrete('#a49c8c'), ceil: panels('#a8a498'), tall: 3.6, tone: '#ffeccc' },
  // ---- school ----
  classroom: { wall: zone(gloss('#7fa88f'), 1.25, clean('#f0e8cc')), ceil: office('#efeee6'), tall: 3.4 }, science: { wall: zone(tiles('#a8ccd8'), 1.4, clean('#e4eef0')), floor: checker('#b8c4c8'), ceil: clean('#dce8ec'), tall: 3.2, tone: '#eaf6ff' }, staff: { wall: [{ s: clean('#c88a5c') }], floor: carpet('#7a5a48'), ceil: of('planks_worn', 2.4, '#d8bc98'), tall: 2.9, tone: '#ffe0b0' }, canteen: { wall: zone(gloss('#d8a83c'), 1.1, clean('#f4f0dc')), floor: checker('#d8d0bc'), ceil: sheet('#c8d0cc'), tall: 4.2, tone: '#fff0d0' },
  // ---- warehouse ----
  loading: { wall: zone(of('cinder_block', 2.4, '#d0a03c'), 1.6, sheet('#8a98a4')), floor: concrete('#a49c90', { wet: 0.5 }), ceil: sheet('#5a6470'), tall: 6, face: 'shutter_big', tone: '#ffe2b0' }, workshop: { wall: zone(gloss('#3f6a5c'), 1.4, brick('#a88a78')), floor: of('metal_diamond', 1.6, '#8a8c88'), ceil: planks('#7a6850'), tall: 5, tone: '#ffd8a0' },
  // ---- laboratories and ships ----
  biolab: { floor: of('scifi_panel', 4, '#b8dcd0', { rough: 0.3 }), ceil: of('scifi_panel', 4, '#90b8ac'), wall: zone(gloss('#4a9a88'), 0.9, clean('#d8ece4')), tall: 3.8, air: ['#0a2a24', 0.01], tone: '#a8ffe0', back: [['tank', 2]], glow: [1.4, 1.4, 1, '#40f0b8', 0.45, 'tank'] },
  medbay: { floor: of('scifi_panel', 4, '#e4e0ec', { rough: 0.3 }), ceil: of('scifi_wall', 4, '#d4d0e0'), wall: zone(gloss('#b8a8d8'), 0.9, clean('#f0eef6')), tall: 3.2, tone: '#f0e4ff' }, bridge: { floor: of('scifi_wall', 3, '#3c4a5c'), ceil: of('scifi_wall', 3, '#2c3644'), wall: [{ s: gloss('#2f3f54') }], tall: 4, air: ['#06101e', 0.012], tone: '#70b8ff' }, crew: { floor: carpet('#a87a5c'), ceil: of('scifi_wall', 4, '#c8a888'), wall: zone(gloss('#b87a50'), 1, clean('#ecdcc4')), tall: 2.9, tone: '#ffcf98' }, core: { floor: rivets('#5a6470'), ceil: rivets('#3c4650'), air: ['#04182a', 0.02], tone: '#58c8ff' }, cargo: { floor: of('scifi_wall', 3, '#8a7a4c'), ceil: rivets('#5c5440'), air: ['#141006', 0.012], tone: '#ffc870' }, armory: { floor: rivets('#5c4a48'), ceil: of('scifi_wall', 3, '#4a3634'), air: ['#1a0806', 0.014], tone: '#ff8a68' }, mess: { floor: of('scifi_panel', 4, '#d8c8a0'), ceil: of('scifi_wall', 4, '#b8a47c'), tone: '#ffe0a0' },
}
for (const [n, b] of Object.entries(BUILD)) FINISH[n] = { ...FINISH[n], ...b }
for (const [n, a] of Object.entries(AIR)) FINISH[n] = { ...FINISH[n], ...a }
for (const [n, f] of Object.entries(FINISH)) if (KINDS[n]) Object.assign(KINDS[n], f); else if (f.lamp) KINDS[n] = f as Kind
/** Rooms a style has beside its own, now and then. */
const MORE: Record<string, string[]> = { asylum: ['laundry', 'oratory', 'greenhouse'], bunker: ['shaft', 'laundry', 'garage'], outpost: ['shaft', 'snowyard'], plant: ['shaft', 'garage', 'roofyard'], manor: ['oratory', 'courtyard'], warehouse: ['garage'] }
/** Rooms that every realistic style can have: a game names them, and the build packs what they are made of. */
export const ANYWHERE = ['greenhouse', 'shaft', 'garage', 'laundry', 'cinema', 'oratory', 'grotto', 'snowyard', 'courtyard', 'roofyard', 'stable', 'haybarn', 'hayloft']
/** Gives the rooms of a style their finish. */
export function finish(name: string, s: Style) {
  if (!s.era || s.era === 'toy' || s.town) return; s.mood = { ...s.mood, ...MOODS[name] }; if (MOODS[name]) s.lamps = LAMPS; for (const r of MORE[name] ?? []) s.rooms[r] ??= /yard$/.test(r) ? 0.3 : 0.6
  const light = s.light; if (light !== lit) s.light = Object.assign((d: Dresser) => FINISH[d.room.theme]?.lamp ? lit(d) : light(d), { toString: () => light.toString() })
  if (DOORS[name]) s.doorColor = DOORS[name]
  const own = s.paint ?? {}; s.paint = { ...own }; for (const r of [...Object.keys(s.rooms), ...Object.keys(s.above ?? {}), s.corridor ?? '']) { const f = FINISH[r] ?? KINDS[r]; if (f) { const { wall, floor, ceil, moldings, tall, ribs, frame, works, air, shade, tone, fall } = f; s.paint[r] = Object.fromEntries(Object.entries({ ...own[r], wall: wall ?? own[r]?.wall, floor: floor ?? own[r]?.floor, ceil, moldings, tall, ribs, frame, works, air, shade, tone, fall }).filter(([, v]) => v !== undefined)) } }
}
