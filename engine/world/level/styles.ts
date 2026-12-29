// The styles: what each kind of place is built from, how it is lit and which rooms it has.
import type { Tint } from '../../core/math'
import type { DoorLook } from './doors'
import type { Dresser } from './dress'
import type { Level } from './level'
import type { Band, Molding, Paint, Skin } from './shell'
import type { Surf } from './surface'
import type { Town } from './town'
import { finish } from './finish'
import { GRIM } from './grim'
import { ceilingLights, wallLights } from './hang'
import { clouds, panelLights } from './themes'
import { UNDERGROUND } from './under'

export interface Mood { /** Haze per metre, and the colour of the air. */ haze: number; air: Tint; /** Colour that light leans to where no lamp reaches; the look decides how far. */ shade?: Tint; /** Light that is everywhere. */ fill: Tint; fillPower: number; /** How strongly surfaces pass light on; 1 is as in nature. */ bounce?: number; /** Colour of an open sky above. */ sky?: Tint; /** How bright the darkest corner of a room is, as a share of the whole room. Default 0.22. */ lift?: number; /** What the lamps of a room must give together, by the size of its walls. Default 2. */ least?: number; /** Colour of the faint light when the power is out. */ night?: Tint }
export interface Style {
  about: string; /** How worn it is unless the map says so, 0 to 1. */ wear?: number; /** Furniture of what time. */ era?: 'old' | 'new' | 'next' | 'toy'; skin: Skin; mood: Mood; /** What footsteps sound like. */ ground: string; ambience?: string
  door?: DoorLook; doorColor?: Tint; /** Doors that need a key. */ locked?: DoorLook
  lamps?: { tone?: Tint; power?: number; range?: number }; /** The lamp that * stands for. Default 'brazier'. */ star?: string; /** The lamp that is added where a room has none within so many metres, and its power. */ spare?: [kind: string, every: number, power: number, color?: string]; /** Signs that shine over the doors that lead out of rooms. */ exits?: boolean
  windows?: { glass?: Tint; glow?: Tint; power?: number; /** Daylight that comes in. */ light?: Tint; strength?: number; bar?: Surf; /** Sunbeams: colour, strength, height of the sun in radians. */ sun?: { color: Tint; power: number; high?: number }; /** How dusty the air in them is. */ shafts?: number; /** Stars outside. */ space?: boolean; /** Night outside, seen through the glass. */ view?: 'wood' | 'snow' | 'yard' }
  light(d: Dresser): void
  /** Kinds of rooms and how common they are; and over the ground floor, where that is another matter. */ rooms: Record<string, number>; above?: Record<string, number>; corridor?: string
  /** Kinds of rooms that have surfaces of their own. */ paint?: Record<string, Paint>
  /** What lies about where nobody cleans, instead of paper, rubble and rubbish bags. */ litter?: string[]
  extra?(d: Dresser): void
  /** What rooms with a track are, those one cell wide and all others. */ tracks?: [tunnel: string, station: string]
  /** Adds to the architecture, before anything is furnished. */ build?(l: Level): void
  /** Rough rock instead of straight walls: how far it bulges, in metres. */ rock?: { bulge: number; ceil: boolean }
  /** Under the sky, with walls only where they are drawn. */ outdoors?: boolean
  /** Streets and houses: rooms behind doors get roofs, thick walls become whole buildings. */ town?: Town
}
const brick = (tint: Tint, o: Partial<Surf> = {}): Surf => ({ map: 'village/brick', tile: 2.2, tint, grime: 0.7, tone: 0.5, ...o })
const cobble = (tint: Tint, o: Partial<Surf> = {}): Surf => ({ map: 'village/cobble', tile: 2.6, tint, grime: 0.5, tone: 0.5, bump: 0.7, ...o })
const stone = (tint: Tint, o: Partial<Surf> = {}): Surf => ({ map: 'concrete_worn', tile: 2.6, tint, tone: 0.45, grime: 0.5, ...o })
const rough = (tint: Tint, o: Partial<Surf> = {}): Surf => ({ map: 'plaster_white', tile: 3, tint, tone: 0.3, grime: 0.5, bump: 0.6, ...o })
const plaster = (tint: Tint, o: Partial<Surf> = {}): Surf => ({ map: 'stucco', plain: true, tile: 1.8, tint, tone: 0.08, bump: 0.28, rough: 0.92, ...o })
const paint = (tint: Tint, o: Partial<Surf> = {}): Surf => ({ tint, rough: 0.55, ...o })
const wood = (tint: Tint, o: Partial<Surf> = {}): Surf => ({ map: 'wood_dark', tile: 1.6, tint, tone: 0.3, ...o })
const plinth = (s: Surf, h: number, out: number): Molding => ({ s, pts: [[-0.1, h], [out * 0.5, h], [out, h - out * 0.6], [out, 0]] })
const corbel = (s: Surf, h: number, out: number): Molding => ({ s, pts: [[out, -0], [out, -h * 0.45], [out * 0.3, -h], [-0.1, -h]] })
const skirting = (s: Surf, h: number, out = 0.02): Molding => ({ s, pts: [[-0.02, h], [out * 0.6, h], [out, h - 0.012], [out, 0]] })
const crown = (s: Surf, h: number): Molding => ({ s, smooth: true, pts: [[h, -0], [h, -h * 0.16], [h * 0.62, -h * 0.42], [h * 0.26, -h * 0.74], [h * 0.2, -h], [-0.02, -h]] })
const rail = (s: Surf, y: number, h: number, out: number): Molding => ({ s, pts: [[-0.02, y + h / 2], [out, y + h / 2], [out, y - h / 2], [-0.02, y - h / 2]] })
const BLACK: Surf = { tint: '#121317', rough: 1 }, DAY = { light: '#dcebff', glow: '#cfe4ff', power: 1.6, strength: 4, sun: { color: '#ffe6bf', power: 15 }, shafts: 0.35 }
const METAL: Surf = { map: 'scifi_wall', tile: 3, tint: '#59626d', rough: 0.6 }, WHITE: Surf = { map: 'scifi/smooth', tile: 3, tint: '#e4e9ee', rough: 0.45 }, LINE: Surf = { tint: '#4a545f', metal: 0.4, rough: 0.5 }
const TOYSTONE: [string[], string[]] = [['toy_floor_stone_large', 'toy_floor_stone_large', 'toy_floor_stone_large', 'toy_floor_stone_large_rocks'], ['toy_floor_stone_small']], TOYWOOD: [string[], string[]] = [['toy_floor_wood_large'], ['toy_floor_wood_small']]
const two = (low: Surf, to: number, high: Surf, out = 0.02): Band[] => [{ s: low, to, out }, { s: high }]

const table = {
  dungeon: {
    about: 'Damp brick vaults lit by torches.', ground: 'stone', ambience: 'dungeon', door: 'wood', locked: 'bars', mood: { haze: 0.011, air: '#15171f', fill: '#6d7fa8', fillPower: 0.28, bounce: 2 },
    skin: {
      cell: 3, thick: 1.4, tall: 4.2, wallGap: 0.18, wall: [{ s: brick('#d8dce4', { moss: 0.5 }) }], cap: BLACK, floor: cobble('#c6c8cc', { wet: 0.85 }), other: { map: 'planks_old', grime: 0.4 }, ceil: brick('#a8acb4', { grime: 0.2 }), moldings: [plinth(stone('#a3a5ab'), 0.55, 0.16), corbel(stone('#a3a5ab'), 0.42, 0.22)],
      door: { w: 1.8, h: 2.8, top: 'arch', frame: { s: stone('#aeb0b5'), w: 0.3, out: 0.09 } }, window: { w: 1.4, h: 2.9, sill: 1.3, top: 'arch', frame: { s: stone('#aeb0b5'), w: 0.2, out: 0.06 } }, pool: { kind: 'water', depth: 0.4, level: 0.13, s: brick('#9aa098', { moss: 1 }) }, stairs: { s: stone('#b4b6bb') },
      ribs: { s: brick('#c4c8d0'), kind: 'arch', w: 0.5, h: 0.36, every: 1, both: true, max: 14, post: { s: brick('#c4c8d0'), w: 0.6, d: 0.26, base: 0.6, cap: 0.36 }, pillar: { s: brick('#c4c8d0'), r: 0.36, every: 2.5, base: 0.7, cap: 0.4 } },
    },
    light(d) { wallLights(d, 'torch', 1.9, 5.5, { power: 0.85 }); if (d.big > 11) ceilingLights(d, 'chandelier', 9) }, rooms: { store: 2, guard: 2, library: 1, prison: 1.5, ritual: 1, smithy: 0.7, sleep: 0.7, treasure: 0.7, hall: 1, ruin: 1.5 }, corridor: 'bare', extra(d) { d.strew(['stone_block_1', 'stone_block_2', 'stone_block_4'], Math.round(d.w * d.d / 60), { edge: true }) },
  },
  castle: {
    about: 'Bright halls of pale stone with banners, carpets and timber ceilings.', ground: 'stone', ambience: 'dungeon', door: 'wood', locked: 'bars', mood: { haze: 0.005, air: '#3a3530', fill: '#aab4d0', fillPower: 0.42, bounce: 1.7 }, windows: { ...DAY, glow: '#ffe9c4', light: '#fff0d6', sun: { color: '#ffd9a0', power: 20, high: 0.7 }, shafts: 1, bar: { tint: '#2f2a26', rough: 0.7 } },
    skin: {
      cell: 3, thick: 1.2, tall: 5.6, wallGap: 0.16, wall: two(brick('#e8e2d6', { grime: 0.3 }), 1.15, { map: 'stone_blocks', tile: 3, tint: '#f1e9da', grime: 0.3, tone: 0.3 }, 0.07), cap: { map: 'stone_blocks', tint: '#8a867e' }, floor: { map: 'paving_slabs', tile: 3, tint: '#e6dccb', grime: 0.25, tone: 0.3, rough: 0.7 }, other: { map: 'velvet_red', tile: 1, tint: '#ffd6cc' }, ceil: { map: 'planks_dark', tile: 2.6, tint: '#d8b48e' },
      moldings: [plinth(stone('#d8d0c0'), 0.4, 0.13), rail(stone('#e0d8c8'), 1.18, 0.12, 0.1), corbel(stone('#d8d0c0'), 0.36, 0.2)], door: { w: 1.9, h: 3, top: 'point', frame: { s: stone('#e6decd'), w: 0.32, out: 0.1 } }, window: { w: 1.2, h: 4.3, sill: 1.7, top: 'point', frame: { s: stone('#e6decd'), w: 0.2, out: 0.07 } }, pool: { kind: 'water', depth: 0.4, level: 0.1, s: brick('#d8d2c4') }, stairs: { s: stone('#d9d1c2') },
      ribs: { s: { map: 'wood_dark', tile: 1.8, tint: '#c9a27c' }, kind: 'beam', w: 0.3, h: 0.34, every: 1, max: 12, post: { s: stone('#ddd5c6'), w: 0.5, d: 0.2, base: 0.5, cap: 0.36 }, pillar: { s: stone('#e0d8c8'), r: 0.36, round: true, every: 2.5, base: 0.6, cap: 0.5 } },
    },
    light(d) { wallLights(d, 'torch', 2.3, 7, { power: 0.9 }); if (d.big > 6) ceilingLights(d, 'chandelier', 8, { power: 1.3 }) }, rooms: { throne: 1.6, feasthall: 1.6, library: 1, guard: 1, royal: 0.8, store: 0.7, hall: 1 }, above: { royal: 1.6, library: 1.2, guard: 1, feasthall: 0.6, hall: 0.6 }, corridor: 'gallery',
  },
  crypt: {
    about: 'Low cold tombs with candles, coffins and bones.', ground: 'stone', ambience: 'crypt', door: 'stone', locked: 'stone', mood: { haze: 0.02, air: '#141b26', fill: '#6f98d0', fillPower: 1.15, bounce: 2 },
    skin: {
      cell: 3, thick: 1.4, tall: 3.5, wallGap: 0.2, wall: [{ s: brick('#b4bfcc', { moss: 0.3, grime: 0.9 }) }], cap: BLACK, floor: { map: 'flagstone_dark', tile: 3, tint: '#f4faff', grime: 0.6, tone: 0.5, wet: 0.45, bump: 0.55 }, other: stone('#8a93a0'), ceil: brick('#8d98a6'), moldings: [plinth(stone('#8e98a6'), 0.5, 0.18), corbel(stone('#8e98a6'), 0.36, 0.2)],
      door: { w: 1.7, h: 2.7, top: 'flat', frame: { s: stone('#98a2b0'), w: 0.34, out: 0.12 } }, window: { w: 1.1, h: 2.4, sill: 1.3, top: 'arch', frame: { s: stone('#98a2b0'), w: 0.18, out: 0.06 } }, pool: { kind: 'pit', depth: 9, level: 8.9, s: brick('#7d8794') }, stairs: { s: stone('#98a2b0') },
      vault: { from: 1.5, ring: { s: stone('#98a2b0'), w: 0.44, d: 0.17, every: 3 }, edge: { s: stone('#98a2b0'), w: 0.2, d: 0.12 } },
      ribs: { s: brick('#a4aebb'), kind: 'arch', w: 0.55, h: 0.34, every: 1, both: true, max: 12, post: { s: brick('#a4aebb'), w: 0.62, d: 0.3, base: 0.5, cap: 0.3 }, pillar: { s: stone('#9aa4b2'), r: 0.34, round: true, every: 2.5, base: 0.6, cap: 0.4 } },
    },
    light(d) { wallLights(d, 'torch', 1.75, 7, { power: 0.75 }); for (const c of d.corners) if (d.rng.chance(0.6)) d.lamp('candelabra', c.x + Math.sin(c.yaw) * 0.9, 0, c.z + Math.cos(c.yaw) * 0.9, 0, { power: 0.9 }) }, rooms: { tomb: 3, ossuary: 1.5, chapel: 1, ritual: 0.8, ruin: 1 }, corridor: 'niches', extra(d) { d.strew(['skulls', 'candle_1', 'vase_broken', 'stone_block_1'], Math.round(d.w * d.d / 45), { edge: true }) },
  },
  temple: {
    about: 'Sandstone halls with columns, gold and pools.', ground: 'stone', ambience: 'cave', door: 'stone', locked: 'stone', mood: { haze: 0.007, air: '#4a3f30', fill: '#c8d0e0', fillPower: 0.55, bounce: 1.4 }, windows: { ...DAY, glow: '#ffdf9e', light: '#ffe6b8', strength: 7, sun: { color: '#ffd48a', power: 26, high: 0.85 }, shafts: 1.4 },
    skin: {
      cell: 3, thick: 1.6, tall: 6.4, wallGap: 0.2, wall: [{ s: { map: 'sandstone_blocks', tile: 3, tint: '#fbf6ea', grime: 0.4, tone: 0.35 } }], cap: { map: 'sandstone_blocks', tint: '#a08a68' }, floor: { map: 'paving_slabs', tile: 3, tint: '#f6e4c8', grime: 0.3, tone: 0.35 }, other: { map: 'tiles_victorian', tile: 1.8 }, ceil: { map: 'sandstone_blocks', tile: 3, tint: '#d8c4a2' },
      moldings: [plinth(stone('#e6cfa6'), 0.6, 0.2), { s: { tint: '#e8b04a', metal: 1, rough: 0.35 }, pts: [[-0.02, 0.72], [0.05, 0.72], [0.05, 0.62], [-0.02, 0.62]] }, corbel(stone('#e6cfa6'), 0.6, 0.34)], door: { w: 1.9, h: 3.2, top: 'flat', frame: { s: stone('#f0dab4'), w: 0.42, out: 0.14 } }, window: { w: 0.9, h: 5, sill: 2.6, top: 'flat', frame: { s: stone('#f0dab4'), w: 0.2, out: 0.08 } }, pool: { kind: 'water', depth: 0.4, level: 0.08, s: { map: 'tiles_pool', tile: 1.8 } }, stairs: { s: stone('#efd9b2') },
      ribs: { s: stone('#e0c99f'), kind: 'beam', w: 0.55, h: 0.42, every: 2, both: true, max: 13, post: { s: { map: 'sandstone_blocks', tile: 2, tint: '#fbe9cc' }, w: 0.8, d: 0.3, base: 0.8, cap: 0.5 }, pillar: { s: { map: 'sandstone_blocks', tile: 2.2, tint: '#fff0d6' }, r: 0.5, round: true, every: 2.4, base: 0.8, cap: 0.8 } },
    },
    light(d) { wallLights(d, 'torch', 2.4, 7.5, { power: 1 }); for (const c of d.corners) if (d.big > 7) d.lamp('brazier', c.x + Math.sin(c.yaw) * 1.2, 0, c.z + Math.cos(c.yaw) * 1.2, 0, { power: 0.5 }) }, rooms: { shrine: 2, statues: 2, treasure: 1, ruin: 1.5, urns: 1 }, corridor: 'statues', extra(d) { d.strew(['stone_block_1', 'stone_block_2', 'stone_block_3'], Math.round(d.w * d.d / 70), { edge: true }) },
  },
  sewer: {
    star: 'campfire', about: 'Wet brick tunnels with channels, pipes and caged lamps.', ground: 'stone', ambience: 'sewer', door: 'steel', doorColor: '#5f6f62', locked: 'bars', mood: { haze: 0.02, air: '#1c261c', fill: '#8fb48c', fillPower: 0.5, bounce: 2 }, lamps: { tone: '#f4e48c' },
    skin: {
      cell: 3, thick: 1.4, tall: 3.8, wallGap: 0.1, wall: [{ s: brick('#c4d0b0', { grime: 0.9, moss: 0.8 }) }], cap: BLACK, floor: { map: 'concrete_worn', tile: 3, tint: '#a9ada0', grime: 0.8, tone: 0.6, wet: 1, moss: 0.35 }, other: { map: 'metal_diamond', tint: '#a8a8a0' }, ceil: brick('#98a488', { grime: 0.5, moss: 0.3 }),
      moldings: [{ s: { map: 'concrete_worn', tile: 2, tint: '#90958a', moss: 0.8, grime: 1 }, pts: [[-0.1, 0.4], [0.05, 0.4], [0.14, 0.3], [0.14, 0]] }], door: { w: 1.7, h: 2.75, top: 'arch', frame: { s: { map: 'concrete_worn', tile: 2, tint: '#a0a59a' }, w: 0.26, out: 0.08 } }, window: { w: 1.4, h: 2.3, sill: 0.9, top: 'arch' }, pool: { kind: 'murk', depth: 0.36, level: 0.1, s: { map: 'concrete_worn', tint: '#6d745e', moss: 1 }, kerb: { map: 'concrete_worn', tile: 2.4, tint: '#a6a897', plate: [0.64, 0.6, 0.012], tone: 0.6, grime: 0.6, moss: 0.35 } }, stairs: { s: { map: 'concrete_worn', tint: '#a0a59a', moss: 0.4 } },
      vault: { from: 1.45, round: true, ring: { s: brick('#b0bc9c', { moss: 0.5 }), w: 0.46, d: 0.14, every: 3 } }, channel: true,
      ribs: { s: brick('#b0bc9c', { moss: 0.5 }), kind: 'arch', w: 0.5, h: 0.3, every: 1, max: 14, post: { s: brick('#b0bc9c', { moss: 0.7 }), w: 0.56, d: 0.24, base: 0.5 }, pillar: { s: brick('#b0bc9c', { moss: 0.7 }), r: 0.4, every: 2.5 } },
    },
    light(d) { wallLights(d, 'cage', 2.2, 5.5, { power: 1.5 }) }, rooms: { pump: 2, drains: 3, store: 0.6, den: 1 }, corridor: 'drains',
  },
  mine: {
    star: 'campfire', about: 'Rock tunnels held up by timber, with rails, carts and lanterns.', ground: 'dirt', ambience: 'cave', door: 'planks', locked: 'planks', mood: { haze: 0.016, air: '#1c1712', fill: '#8a8794', fillPower: 0.3, bounce: 1.9 }, rock: { bulge: 0.5, ceil: true },
    skin: {
      cell: 3, thick: 1.2, tall: 3.7, wallGap: 0.55, wall: [{ s: { map: 'rock_cliff', tile: 4, tint: '#d8cfc4', grime: 0.5, tone: 0.5 } }], cap: { map: 'rock_cliff', tint: '#4a4640' }, floor: { map: 'dirt', tile: 3, tint: '#cbbba6', tone: 0.5, grime: 0.4, wet: 0.25 }, other: { map: 'gravel', tint: '#b8b0a4' }, ceil: { map: 'rock_cliff', tile: 4, tint: '#a8a096' }, moldings: [],
      door: { w: 1.7, h: 2.7, top: 'flat', frame: { s: wood('#c9a070'), w: 0.24, out: 0.12 }, reveal: { map: 'rock_cliff', tile: 3, tint: '#c8bfb4' } }, window: { w: 1.4, h: 2.2, sill: 1, top: 'flat' }, pool: { kind: 'pit', depth: 9, level: 8.9, s: { map: 'rock_cliff', tint: '#9a9288' } }, stairs: { s: { map: 'planks_worn', tint: '#c8a884' }, side: wood('#b08860'), open: true },
      ribs: { s: wood('#c09468'), kind: 'beam', w: 0.28, h: 0.3, every: 1, max: 9, inset: 0.5, drop: 0.5, post: { s: wood('#c09468'), w: 0.3, d: 0.3 }, pillar: { s: wood('#c09468'), r: 0.2, every: 2.2, base: 0.2, cap: 0.3 } },
    },
    light(d) { wallLights(d, 'lantern', 1.75, 5.5, { power: 1.15 }) }, rooms: { dig: 3, minestore: 1.5, camp: 1 }, corridor: 'track', extra(d) { d.strew(['ore', 'rubble', 'stone_block_3'], Math.round(d.w * d.d / 50), { edge: true }) },
  },
  cave: {
    star: 'crystals', about: 'Natural caverns with crystals, glowing mushrooms and dark water.', ground: 'dirt', ambience: 'cave', door: 'planks', locked: 'stone', mood: { haze: 0.018, air: '#121a24', fill: '#7f9fd0', fillPower: 0.95, bounce: 2.2 }, rock: { bulge: 0.85, ceil: true },
    skin: {
      cell: 3, thick: 1.2, tall: 5, wallGap: 0.9, wall: [{ s: { map: 'rock_grey', tile: 4, tint: '#cfd3da', grime: 0.4, tone: 0.5, moss: 0.35 } }], cap: { map: 'rock_grey', tint: '#3c4046' }, floor: { map: 'dirt', tile: 3, tint: '#a8a49e', tone: 0.6, grime: 0.6, wet: 0.7 }, other: { map: 'gravel', tint: '#a09c98' }, ceil: { map: 'rock_grey', tile: 4, tint: '#a8acb4' }, moldings: [],
      door: { w: 1.9, h: 2.8, top: 'arch', reveal: { map: 'rock_grey', tile: 3, tint: '#c0c4cc' }, frame: { s: { map: 'rock_grey', tile: 2, tint: '#d0d4da' }, w: 0.4, out: 0.3 } }, window: { w: 1.6, h: 2.4, sill: 0.9, top: 'arch' }, pool: { kind: 'water', depth: 0.4, level: 0.1, s: { map: 'rock_grey', tint: '#8a919a', moss: 0.6 } }, stairs: { s: { map: 'rock_grey', tile: 2, tint: '#b8bcc4' } }, pillar: { s: { map: 'rock_grey', tile: 3, tint: '#c4c8d0' }, r: 0.5, round: true, every: 3, base: 0.8, cap: 0.8 },
    },
    light(d) { const n = Math.max(1, Math.round(d.w * d.d / 26)); for (const b of d.free().slice(0, n)) { d.used.add(b); const k = d.rng.chance(0.55) ? 'crystals' : 'mushrooms', q = 0.95; d.lamp(k, b.x + b.nx * q, 0, b.z + b.nz * q, b.yaw, k === 'mushrooms' ? { power: 1.5 } : { power: 1.4, color: d.rng.pick(['#7fb4ff', '#b48cff', '#6fe0ff']) }); } }, rooms: { cavern: 3, den: 1, camp: 0.8 }, corridor: 'cavern',
  },
  tavern: {
    star: 'candelabra', about: 'Timber and plaster, a long bar, a fire and many candles.', ground: 'wood', ambience: 'tavern', door: 'wood', mood: { haze: 0.008, air: '#38281a', fill: '#c0a080', fillPower: 0.3, bounce: 1.7 }, windows: { ...DAY, glow: '#ffc07a', power: 1.5, light: '#ffc890', strength: 2, sun: { color: '#ff9a4e', power: 14, high: 0.42 }, shafts: 0.8, bar: wood('#a87c54') },
    skin: {
      cell: 2.5, thick: 0.4, tall: 3.3, wallGap: 0.06, wall: two({ map: 'village/cobble', tile: 2, tint: '#d0c4b0', grime: 0.5 }, 0.95, rough('#f0dfc0'), 0.06), cap: wood('#6a4a30'), floor: { map: 'planks_worn', tile: 2.6, tint: '#e0b890', grime: 0.4, tone: 0.3 }, other: { map: 'fabric_tartan', tile: 1.2, tint: '#d8a0a0' }, ceil: { map: 'planks_dark', tile: 2.6, tint: '#d8b080' },
      moldings: [rail(wood('#c08a58'), 1, 0.13, 0.1), rail(wood('#c08a58'), 3.18, 0.24, 0.09)], door: { w: 1.35, h: 2.65, top: 'arch', frame: { s: wood('#c08a58'), w: 0.17, out: 0.06 } }, window: { w: 1.3, h: 2.35, sill: 1.1, top: 'flat', frame: { s: wood('#c08a58'), w: 0.13, out: 0.05 } }, pool: { kind: 'water', depth: 0.4, level: 0.1, s: { map: 'village/cobble', tint: '#b8a88c' } }, stairs: { s: { map: 'planks_worn', tint: '#e0b890' }, side: wood('#a87a50'), open: true },
      ribs: { s: wood('#c08a58'), kind: 'beam', w: 0.24, h: 0.26, every: 1, max: 11, post: { s: wood('#c08a58'), w: 0.22, d: 0.12 }, pillar: { s: wood('#b88454'), r: 0.13, every: 2.6, base: 0.25, cap: 0.25 } },
    },
    light(d) { if (d.big > 4) ceilingLights(d, 'chandelier', 6, { power: 0.6 }); wallLights(d, 'torch', 1.65, 6, { power: 0.4 }) }, rooms: { taproom: 3, kitchen: 0.9, sleep: 1, cellar: 0.9 }, above: { sleep: 1 }, corridor: 'gallery',
  },
  barn: {
    era: 'old', star: 'lantern', about: 'Planks, posts and beams: stalls with straw, hay up to the roof, tools and tack.', ground: 'dirt', door: 'barn', doorColor: '#8a6a48', mood: { haze: 0.009, air: '#2e2114', fill: '#c4ac8c', fillPower: 0.32, bounce: 1.7 }, windows: { ...DAY, glow: '#ffe2b4', light: '#ffe8c8', strength: 3.4, sun: { color: '#ffd596', power: 18, high: 0.6 }, shafts: 1, bar: wood('#8a6a48') },
    skin: {
      cell: 2.5, thick: 0.26, tall: 4.2, wallGap: 0.05, wall: two({ map: 'stone_wall', tile: 2.6, tint: '#b9b1a2', grime: 0.5, tone: 0.4 }, 0.62, { map: 'planks_old', tile: 2, tint: '#d2b490', grime: 0.4, tone: 0.35 }, 0.05), cap: wood('#5a4230'), floor: { map: 'dirt_dry', tile: 3, tint: '#cdb795', tone: 0.35, grime: 0.3 }, other: { map: 'planks_old', tile: 2, tint: '#c0a07c' }, ceil: { map: 'planks_dark', tile: 2.6, tint: '#c09c74' },
      moldings: [rail(wood('#94724e'), 2.75, 0.16, 0.06)], door: { w: 2.1, h: 2.8, top: 'flat', frame: { s: wood('#94724e'), w: 0.16, out: 0.05 } }, window: { w: 1.1, h: 2.55, sill: 1.7, top: 'flat', frame: { s: wood('#94724e'), w: 0.1, out: 0.04 } }, pool: { kind: 'water', depth: 0.4, level: 0.1, s: { map: 'planks_old', tint: '#8a7050' } }, stairs: { s: { map: 'planks_old', tint: '#c8aa84' }, side: wood('#7a5c3e'), open: true },
      ribs: { s: wood('#94724e'), kind: 'beam', w: 0.22, h: 0.26, every: 1, max: 14, post: { s: wood('#94724e'), w: 0.2, d: 0.14 }, pillar: { s: wood('#8a6844'), r: 0.13, every: 2.6, base: 0.12, cap: 0.16 } },
    },
    light(d) { wallLights(d, 'lantern', 1.95, 5, { power: 0.7 }) }, rooms: { haybarn: 2, stable: 2.4 }, above: { hayloft: 1 }, corridor: 'feedway',
  },
  house: {
    era: 'new', star: 'lamp', about: 'A home with daylight: living room, kitchen, bedrooms, bath.', ground: 'wood', door: 'panel', mood: { haze: 0, air: '#c8d0d8', fill: '#dfe8f4', fillPower: 0.95, bounce: 1.2 }, windows: { ...DAY, strength: 6, bar: paint('#d8d6cf') },
    skin: {
      cell: 1.6, thick: 0.22, tall: 2.7, wallGap: 0.03, wall: [{ s: plaster('#e9e4d8') }], cap: paint('#d9d6cf'), floor: { map: 'parquet_oak', tile: 2.4, tint: '#f4dcc0', tone: 0.15 }, other: { map: 'carpet', tint: '#b8c4cc' }, ceil: plaster('#f6f5f1', { grime: 0 }), moldings: [skirting(paint('#f6f4ee'), 0.12), crown(paint('#f6f4ee'), 0.08)],
      door: { w: 0.95, h: 2.1, top: 'flat', frame: { s: paint('#f6f4ee'), w: 0.09, out: 0.025 } }, window: { w: 1.25, h: 2.2, sill: 0.85, top: 'flat', frame: { s: paint('#f6f4ee'), w: 0.08, out: 0.03 } }, pool: { kind: 'water', depth: 0.4, level: 0.08, s: { map: 'tiles_pool' } }, stairs: { s: { map: 'parquet_oak', tint: '#e8c8a4' }, side: paint('#f2efe8') }, pillar: { s: paint('#f2efe8'), r: 0.14, every: 3, base: 0.15, cap: 0.12 },
    },
    light(d) { ceilingLights(d, 'pendant', 6, { power: 0.8 }) }, rooms: { living: 2, kitchen: 1.6, bedroom: 2, bathroom: 1, study: 0.9, dining: 1 }, above: { bedroom: 3, bathroom: 1.2, study: 1 }, corridor: 'hallway',
    paint: { kitchen: { floor: { map: 'tiles_checker', tile: 2.4, tint: '#ffffff', rough: 0.5 }, wall: two({ map: 'tiles_bathroom', tile: 1.8 }, 1.5, plaster('#dfe8e0'), 0.012) }, bathroom: { floor: { map: 'tiles_bathroom', tile: 1.8, tint: '#b8d4d8' }, wall: two({ map: 'tiles_bathroom', tile: 1.8, tint: '#d8eef0' }, 1.9, plaster('#eef3f2'), 0.012) }, bedroom: { floor: { map: 'fabric_wool', tile: 1.6, light: 1.7, tint: '#e4ded2' }, wall: [{ s: plaster('#c4d0dc') }] }, study: { wall: [{ s: plaster('#5f7a6c') }] }, living: { wall: [{ s: plaster('#ece2cf') }] }, dining: { wall: [{ s: plaster('#d9b89a') }] } },
  },
  office: {
    era: 'new', exits: true, star: 'lamp', about: 'Open-plan desks, meeting rooms and a server room under ceiling panels.', ground: 'carpet', ambience: 'lab', door: 'office', mood: { haze: 0, air: '#c4ccd4', fill: '#e2eaf4', fillPower: 0.5, bounce: 1.1 }, windows: { ...DAY, bar: paint('#4a4f56'), shafts: 0 },
    skin: {
      cell: 1.8, thick: 0.2, tall: 2.9, wallGap: 0.03, wall: [{ s: plaster('#e6e8e8') }], cap: paint('#b8bcc0'), floor: { map: 'fabric_wool', tile: 1.8, tint: '#a8b4c4', tone: 0.2 }, other: { map: 'terrazzo', tile: 1.3 }, ceil: { map: 'ceiling_office', tile: 4.8, tint: '#f4f6f6', bump: 0.6 }, moldings: [skirting(paint('#5a6068'), 0.1)],
      door: { w: 1, h: 2.15, top: 'flat', frame: { s: paint('#5a6068', { metal: 0.4, rough: 0.4 }), w: 0.06, out: 0.02 } }, window: { w: 1.7, h: 2.5, sill: 0.4, top: 'flat', frame: { s: paint('#4a4f56'), w: 0.05, out: 0.02 } }, pool: { kind: 'water', depth: 0.4, level: 0.08, s: { map: 'granite' } }, stairs: { s: { map: 'terrazzo' }, side: paint('#8a9098') }, pillar: { s: plaster('#dfe2e2'), r: 0.2, every: 3, base: 0.12, cap: 0 },
    },
    light(d) { panelLights(d, 0.8) }, rooms: { desks: 3, meeting: 1.4, boss: 0.8, servers: 0.7, lounge: 1, archive: 0.8 }, corridor: 'office_hall', paint: { meeting: { wall: [{ s: plaster('#4f6f8a') }] }, boss: { floor: { map: 'parquet_oak', tint: '#d8b48c' }, wall: [{ s: { map: 'wood_oak', tint: '#d8b48c', tone: 0.2 } }] }, servers: { floor: { map: 'metal_perforated', tile: 0.7, tint: '#9aa4ae' }, wall: [{ s: paint('#3a424c') }], ceil: paint('#2a3038') }, lounge: { floor: { map: 'parquet_oak', tint: '#f0d4b0' }, wall: [{ s: plaster('#e8a860') }] } },
  },
  school: {
    era: 'new', exits: true, star: 'tube', about: 'Classrooms, lockers and long corridors.', ground: 'stone', door: 'office', doorColor: '#4f7f9c', mood: { haze: 0, air: '#cfd4d0', fill: '#e8eee8', fillPower: 0.5, bounce: 1.1 }, windows: { ...DAY, bar: paint('#b9c4c0') },
    skin: {
      cell: 2, thick: 0.26, tall: 3.2, wallGap: 0.03, wall: two(paint('#7fa88f', { rough: 0.4, tone: 0.1 }), 1.25, plaster('#f0ecdc'), 0.006), cap: paint('#b8b8b0'), floor: { map: 'terrazzo', tile: 1.3, tint: '#e8e2d4', rough: 0.55 }, other: { map: 'parquet_oak', tint: '#e8c08c' }, ceil: plaster('#efeee6', { grime: 0 }), moldings: [skirting(paint('#4a5a50'), 0.14), rail(paint('#5f8a74'), 1.26, 0.05, 0.014)],
      door: { w: 1.05, h: 2.15, top: 'flat', frame: { s: paint('#e8e6dc'), w: 0.08, out: 0.025 } }, window: { w: 1.8, h: 2.7, sill: 1, top: 'flat', frame: { s: paint('#e8ebe8'), w: 0.07, out: 0.03 } }, pool: { kind: 'water', depth: 0.4, level: 0.08, s: { map: 'tiles_pool' } }, stairs: { s: { map: 'terrazzo', tint: '#d8d0c0' }, side: paint('#7fa88f') }, pillar: { s: plaster('#f0ecdc'), r: 0.2, every: 3, base: 0.14, cap: 0 },
    },
    light(d) { ceilingLights(d, 'tube', 3.4, { power: 0.85 }) }, rooms: { classroom: 4, library: 1, science: 1, staff: 0.8, canteen: 0.8 }, corridor: 'lockerhall', paint: { library: { floor: { map: 'carpet', tint: '#8fa8b8' } }, science: { wall: two({ map: 'tiles_bathroom', tile: 1.8 }, 1.25, plaster('#dfe8ec'), 0.01) } },
  },
  hospital: {
    era: 'new', exits: true, star: 'panel', about: 'Clean wards with beds, monitors and curtains.', ground: 'stone', ambience: 'lab', door: 'office', doorColor: '#8fb8b8', mood: { haze: 0, air: '#cfdadc', fill: '#e4f2f4', fillPower: 0.55, bounce: 1.1 }, windows: { ...DAY, bar: paint('#aebcc0') },
    skin: {
      cell: 1.8, thick: 0.24, tall: 3, wallGap: 0.03, wall: two(paint('#8fc0c0', { rough: 0.35 }), 1.1, plaster('#f0f5f4', { grime: 0 }), 0.006), cap: paint('#b4bcbc'), floor: { map: 'tiles_bathroom', tile: 3.6, tint: '#dfeae8', rough: 0.4 }, other: paint('#7fb4b4'), ceil: { map: 'ceiling_office', tile: 4.8, bump: 0.6 }, moldings: [skirting(paint('#5f8a8c'), 0.12), rail(paint('#d8c4a0', { rough: 0.4 }), 0.95, 0.12, 0.05)],
      door: { w: 1.2, h: 2.2, top: 'flat', frame: { s: paint('#c8d4d4', { metal: 0.5, rough: 0.35 }), w: 0.07, out: 0.02 } }, window: { w: 1.6, h: 2.5, sill: 0.95, top: 'flat', frame: { s: paint('#e8f0f0'), w: 0.06, out: 0.025 } }, pool: { kind: 'water', depth: 0.4, level: 0.08, s: { map: 'tiles_pool' } }, stairs: { s: { map: 'terrazzo' }, side: paint('#8fc0c0') }, pillar: { s: plaster('#f0f5f4'), r: 0.2, every: 3, base: 0.12, cap: 0 },
    },
    light(d) { panelLights(d, 0.68) }, rooms: { ward: 3, surgery: 1, reception: 1, medstore: 0.9, waiting: 0.9 }, corridor: 'ward_hall',
  },
  warehouse: {
    era: 'new', exits: true, star: 'bay', about: 'High racks, pallets, a forklift and steel trusses.', ground: 'stone', ambience: 'station', door: 'shutter', doorColor: '#c8a83c', mood: { haze: 0.006, air: '#2c3036', fill: '#a8b8cc', fillPower: 0.36, bounce: 1.4 }, windows: { ...DAY, strength: 6, bar: paint('#3a4048'), sun: { color: '#ffe6bf', power: 18, high: 0.75 }, shafts: 1 },
    skin: {
      cell: 3, thick: 0.36, tall: 7, wallGap: 0.06, wall: two({ map: 'cinder_block', tile: 2.4, tint: '#c8ccd0', grime: 0.5, tone: 0.3 }, 2.6, { map: 'metal_corrugated', tile: 2.6, tint: '#a8b4c0', metal: 0.6, rough: 0.55, grime: 0.2, tone: 0.2 }, 0.05), cap: paint('#5a626a'), floor: { map: 'concrete_worn', tile: 3, tint: '#c4c0b8', tone: 0.4, grime: 0.4, wet: 0.2, rough: 0.7 }, other: { map: 'metal_diamond' }, ceil: { map: 'metal_corrugated', tile: 2.6, tint: '#6d7680', metal: 0.6, rough: 0.6 },
      moldings: [{ s: paint('#e0b02c'), pts: [[-0.02, 0.34], [0.012, 0.34], [0.012, 0.18], [-0.02, 0.18]] }], door: { w: 2.6, h: 3, top: 'flat', frame: { s: paint('#e0b02c'), w: 0.14, out: 0.06 } }, window: { w: 2.4, h: 6, sill: 4.6, top: 'flat' }, pool: { kind: 'water', depth: 0.4, level: 0.1, s: { map: 'concrete_worn' } }, stairs: { s: { map: 'metal_diamond' }, side: paint('#e0b02c'), open: true },
      ribs: { s: paint('#5f6a78', { metal: 0.6, rough: 0.5 }), kind: 'beam', w: 0.22, h: 0.5, every: 2, max: 30, post: { s: paint('#5f6a78', { metal: 0.6, rough: 0.5 }), w: 0.3, d: 0.3 } }, pillar: { s: paint('#e0b02c', { rough: 0.5 }), r: 0.16, every: 3, base: 0.4, cap: 0.2 },
    },
    light(d) { ceilingLights(d, 'bay', 7.5, { power: 1.1 }) }, rooms: { racks: 4, loading: 2, workshop: 1 }, corridor: 'racks',
  },
  scifi: {
    era: 'next', star: 'bar', about: 'An outpost of grey panels, red stripes and warm signal lamps.', ground: 'metal', ambience: 'spaceship', door: 'scifi', locked: 'scifi', mood: { haze: 0.006, air: '#1c232c', fill: '#8fa8c8', fillPower: 0.42, bounce: 1.7 }, windows: { space: true, glass: '#9fd0ff' },
    skin: {
      cell: 4, thick: 0.5, tall: 5, wallGap: 0.1, wall: [{ s: METAL }], cap: { tint: '#23282f' }, floor: { map: 'scifi_floor', tile: 2.7, tint: '#b8c0c8', rough: 0.55, tone: 0.25, grime: 0.3 }, other: { map: 'scifi_hex', tile: 2 }, ceil: { map: 'scifi_hull', tile: 6, tint: '#7d8791', rough: 0.7 }, moldings: [],
      door: { w: 2.8, h: 3.53, top: 'cut' }, window: { w: 3.1, h: 2.72, sill: 0.95, top: 'flat' }, pool: { kind: 'acid', depth: 0.4, level: 0.12, s: { map: 'scifi_wall', tint: '#8a929a' } }, stairs: { s: { map: 'metal_diamond' }, side: { tint: '#c03a30', rough: 0.5 }, open: true }, pillar: { s: METAL, r: 0.4, every: 3, base: 0.4, cap: 0.4 },
      panels: { wide: 4, rows: [[['wall_scifi_dark'], 0], [['wall_top_scifi_cables', 'wall_top_scifi_smooth', 'wall_top_scifi_smooth'], 0]], door: ['door_frame_scifi', 1, 2.4], window: 'wall_scifi_window', corner: 'column_scifi', fill: METAL },
    },
    light(d) { ceilingLights(d, 'bar', 5.5, { power: 1 }); wallLights(d, 'step', 0.35, 8, { color: '#ff9a4a' }) }, rooms: { cargo: 2, bridge: 1, crew: 1, core: 1, armory: 1, medbay: 0.8, servers: 0.6, mess: 0.6 }, corridor: 'airway',
  },
  station: {
    era: 'next', star: 'bar', about: 'A bright white space station with rounded panels and stars outside.', ground: 'metal', ambience: 'station', door: 'scifi_white', locked: 'scifi_white', mood: { haze: 0.002, air: '#8fa2b8', fill: '#dfeaf8', fillPower: 0.6, bounce: 1.2 }, windows: { space: true, glass: '#bfe0ff' },
    skin: {
      cell: 4, thick: 0.5, tall: 5, wallGap: 0.1, wall: [{ s: WHITE }], cap: { tint: '#aab2ba' }, floor: { map: 'scifi_panel', tile: 4, metal: 0, light: 1.15, tint: '#e8eef4', rough: 0.3, tone: 0.1 }, other: { map: 'scifi_hex', tile: 2 }, ceil: { map: 'scifi_wall', tile: 4, metal: 0, light: 1.35, tint: '#e6ebf0', rough: 0.6 }, moldings: [],
      door: { w: 2.8, h: 3.53, top: 'cut' }, window: { w: 3.1, h: 2.72, sill: 0.95, top: 'flat' }, pool: { kind: 'water', depth: 0.4, level: 0.1, s: WHITE }, stairs: { s: { map: 'scifi_panel' }, side: WHITE, open: true }, pillar: { s: WHITE, r: 0.4, round: true, every: 3, base: 0.3, cap: 0.3 },
      panels: { wide: 4, rows: [[['wall_scifi_plain'], 0], [['wall_top_scifi_smooth', 'wall_top_scifi_padded', 'wall_top_scifi_smooth'], 0]], door: ['door_frame_scifi', 1, 2.4], window: 'wall_scifi_window', corner: 'column_scifi_round', fill: WHITE },
    },
    light(d) { ceilingLights(d, 'bar', 5, { power: 0.95 }); wallLights(d, 'step', 0.35, 9) }, rooms: { crew: 1.4, medbay: 1.2, bridge: 1, mess: 1.2, biolab: 1, cargo: 0.8, servers: 0.5 }, corridor: 'airway',
  },
  spaceship: {
    era: 'next', star: 'bar', about: 'A dark, narrow ship of riveted plates and blue light.', ground: 'metal', ambience: 'spaceship', door: 'scifi', locked: 'scifi', mood: { haze: 0.012, air: '#10161f', fill: '#5f86b8', fillPower: 0.42, bounce: 1.9 }, windows: { space: true, glass: '#9fd0ff' }, lamps: { tone: '#a8d4ff' },
    skin: {
      cell: 3, thick: 0.42, tall: 3.2, wallGap: 0.06, wall: [{ s: METAL }], cap: { tint: '#1c2026' }, floor: { map: 'metal_diamond', tile: 1.6, tint: '#8a929c', rough: 0.6, tone: 0.3, grime: 0.4 }, other: { map: 'metal_grate' }, ceil: { map: 'scifi_wall', tile: 3, tint: '#59626d', rough: 0.7 }, moldings: [],
      door: { w: 1.8, h: 2.26, top: 'cut' }, window: { w: 2, h: 2.2, sill: 0.8, top: 'cut', frame: { s: { tint: '#5a6470', metal: 0.7, rough: 0.45 }, w: 0.16, out: 0.06 } }, pool: { kind: 'acid', depth: 0.4, level: 0.12, s: METAL }, stairs: { s: { map: 'metal_grate' }, side: METAL, open: true }, pillar: { s: METAL, r: 0.24, every: 3, base: 0.3, cap: 0.3 },
      ribs: { s: { map: 'scifi_wall', tile: 3, tint: '#6d7782', rough: 0.55 }, kind: 'beam', w: 0.34, h: 0.24, every: 2, max: 12, post: { s: { map: 'scifi_wall', tile: 3, tint: '#6d7782', rough: 0.55 }, w: 0.34, d: 0.2 } },
      panels: { wide: 4, scale: 0.8, rows: [[['wall_low_scifi_metal', 'wall_low_scifi_metal', 'wall_low_scifi_dark'], 0], [['wall_low_scifi_dark', 'wall_low_scifi_band'], 2]], door: ['door_frame_scifi', 0.64, 1.54], fill: METAL },
    },
    light(d) { ceilingLights(d, 'bar', 4.5, { power: 0.62 }); wallLights(d, 'step', 0.3, 5, { color: '#3f9cff' }) }, rooms: { bridge: 1.2, crew: 1.4, core: 1, cargo: 1.2, armory: 1, medbay: 0.8, servers: 0.6 }, corridor: 'airway',
  },
  lab: {
    era: 'next', star: 'panel', about: 'White research rooms with tanks, screens and cyan light lines.', ground: 'stone', ambience: 'lab', door: 'scifi_white', locked: 'scifi_white', mood: { haze: 0, air: '#aebccc', fill: '#d4e8fa', fillPower: 0.35, bounce: 1.1 }, windows: { ...DAY, strength: 2, bar: { tint: '#9aa4ae' }, shafts: 0 },
    skin: {
      cell: 3, thick: 0.4, tall: 3.2, wallGap: 0.05, wall: [{ s: LINE, to: 0.14, out: 0.03 }, { s: { tint: '#dfe5ea', rough: 0.4 }, to: 0.9, out: 0.03 }, { s: { tint: '#6fe0ff', glow: '#48c8ff', power: 2.6 }, to: 0.94, out: -0.01 }, { s: { tint: '#dce4ea', rough: 0.5 } }], cap: { tint: '#b4bcc4' }, floor: { map: 'scifi/smooth', tile: 3, tint: '#8fa3b5', rough: 0.2, tone: 0.1 }, other: { map: 'scifi_hex', tile: 1.5 }, ceil: { map: 'ceiling_office', tile: 4.8, bump: 0.6 }, moldings: [{ s: { tint: '#e8edf0', rough: 0.5 }, pts: [[0.26, -0], [0.26, -0.12], [-0.02, -0.12]] }],
      door: { w: 1.7, h: 2.4, top: 'cut', frame: { s: { tint: '#7d8894', metal: 0.5, rough: 0.4 }, w: 0.16, out: 0.05 } }, window: { w: 2.3, h: 2.3, sill: 0.95, top: 'flat', frame: { s: { tint: '#c4ccd4', metal: 0.3, rough: 0.4 }, w: 0.08, out: 0.03 } }, pool: { kind: 'acid', depth: 0.4, level: 0.1, s: { tint: '#c8d0d8' } }, stairs: { s: { map: 'terrazzo' }, side: { tint: '#dfe5ea' } }, pillar: { s: { tint: '#e8edf0', rough: 0.4 }, r: 0.24, round: true, every: 3, base: 0.14, cap: 0.1 },
    },
    light(d) { panelLights(d, 0.62) }, rooms: { biolab: 3, servers: 1, medbay: 1, bridge: 0.7, meeting: 0.6, crew: 0.4 }, corridor: 'office_hall',
  },
  toy: {
    era: 'toy', star: 'campfire', about: 'A cute toy dungeon of chunky stone pieces with torches and treasure.', ground: 'stone', ambience: 'dungeon', door: 'wood', doorColor: '#d98a5a', locked: 'bars', mood: { haze: 0.004, air: '#2b2f45', fill: '#b9c4f4', fillPower: 2.2, bounce: 2 },
    skin: {
      cell: 4, thick: 1, tall: 4, wallGap: 0.1, wall: [{ s: { tint: '#8fa0b4' } }], cap: { tint: '#39465c' }, floor: { tint: '#a39a96' }, other: { tint: '#b0705c' }, ceil: { tint: '#b98662', rough: 0.9 }, moldings: [], door: { w: 2, h: 2.75, top: 'arch' }, window: { w: 2.2, h: 2.9, sill: 1, top: 'arch' }, pool: { kind: 'water', depth: 0.6, level: 0.25, s: { tint: '#6f7d92' } }, stairs: { s: { tint: '#a3aec0' } }, pillar: { s: { tint: '#9aa8bc' }, r: 0.55, round: true, every: 3, base: 0.4, cap: 0.4 },
      pieces: { walls: { straight: ['toy_wall', 'toy_wall', 'toy_wall', 'toy_wall', 'toy_wall_cracked', 'toy_wall_arched', 'toy_wall_pillar'], corner: 'toy_wall_corner', tee: 'toy_wall_tee', cross: 'toy_wall_cross', end: 'toy_wall_half_endcap', post: 'toy_pillar', door: 'toy_wall_doorway', window: 'toy_wall_window_arched_open', skip: /^door/, light: 1.7 }, floors: { '': TOYSTONE, _: TOYWOOD, toytavern: TOYWOOD, toylibrary: TOYWOOD, toysleep: TOYWOOD }, ceil: 'toy_ceiling_tile' },
    },
    light(d) { wallLights(d, 'toytorch', 2, 6, { power: 1.25 }) }, rooms: { toytavern: 1.5, toystore: 2, toylibrary: 1, toysleep: 1, toyarms: 1.2, toytreasure: 0.8, toycrypt: 1 }, corridor: 'toyhall',
  },
  blocks: {
    era: 'toy', star: 'post', about: 'A sunny world of big cubes: grass, stone, wood and water.', ground: 'grass', ambience: 'meadow', door: 'planks', outdoors: true, mood: { haze: 0, air: '#bcd9f2', fill: '#ffffff', fillPower: 0 },
    skin: {
      cell: 2, thick: 2, tall: 4, wallGap: 0.1, wall: [{ s: { tint: '#9aa6b2' } }], cap: { tint: '#8f9ba8' }, floor: { tint: '#2fa060' }, other: { tint: '#c89a62' }, ceil: { tint: '#8a6a4a' }, moldings: [], door: { w: 1.4, h: 2, top: 'flat' }, window: { w: 2, h: 4, sill: 2, top: 'flat' }, pool: { kind: 'water', depth: 2, level: 0.3, s: { tint: '#c9a26a' } }, stairs: { s: { tint: '#b98a5c' } }, pillar: { s: { tint: '#b0785a' }, r: 0.7, every: 3, base: 0, cap: 0 },
      pieces: { blocks: { size: 2, ground: ['toy_block_grass'], other: ['toy_block_wood'], edge: ['toy_block_dirt_grass'], below: ['toy_block_dirt', 'toy_block_dirt', 'toy_block_stone'], deep: 2, walls: [['toy_block_stone', 'toy_block_stone', 'toy_block_bricks_1'], ['toy_block_stone', 'toy_block_bricks_1', 'toy_block_bricks_2']], top: ['toy_block_dirt_grass', 'toy_block_stone', 'toy_block_dirt_grass'] } },
    },
    light() {}, rooms: { blockmeadow: 1 }, corridor: 'blockmeadow',
  },
  platformer: {
    era: 'toy', star: 'post', about: 'Bright floating platforms with springs, flags and clouds below.', ground: 'wood', ambience: 'meadow', door: 'panel', outdoors: true, mood: { haze: 0, air: '#bcd9f2', fill: '#ffffff', fillPower: 0 },
    skin: {
      cell: 4, thick: 4, tall: 2, wallGap: 0.1, wall: [{ s: { tint: '#7fc4e8' } }], cap: { tint: '#7fc4e8' }, floor: { tint: '#2fb060' }, other: { tint: '#e8b83a' }, moldings: [], door: { w: 2, h: 1.8, top: 'flat' }, window: { w: 2, h: 1.6, sill: 0.8, top: 'flat' }, pool: { kind: 'water', depth: 1.2, level: 0.35, s: { tint: '#d8dfe6' } }, stairs: { s: { tint: '#e8b83a' } }, pillar: { s: { tint: '#dfe6ee' }, r: 0.6, round: true, every: 3, base: 0.3, cap: 0.3 },
      pieces: { blocks: { size: 4, high: 2, ground: ['toy_platform_4x4x1_green'], other: ['toy_platform_4x4x1_blue'], walls: [['toy_platform_4x4x2_yellow']] } },
    },
    light() {}, rooms: { course: 1 }, corridor: 'course', extra(d) { if (d.room.id === 0) clouds(d) },
  },
  village: {
    era: 'old', star: 'post', about: 'Timber houses round a square, with gardens and land beyond.', ground: 'stone', ambience: 'village', door: 'wood', outdoors: true, mood: { haze: 0, air: '#bcd9f2', fill: '#c0a080', fillPower: 0.3, bounce: 1.7 }, windows: { glow: '#ffc27a', power: 1.6, light: '#ffd9a8', strength: 1.5, bar: wood('#a87c54') },
    skin: {
      cell: 2.5, thick: 0.4, tall: 3.2, wallGap: 0.06, wall: two({ map: 'village/cobble', tile: 2, tint: '#d0c4b0', grime: 0.5 }, 0.95, rough('#f0dfc0'), 0.06), cap: wood('#6a4a30'), floor: { map: 'planks_worn', tile: 2.6, tint: '#e0b890', grime: 0.4, tone: 0.3 }, other: { map: 'grass_meadow', tile: 3 }, ceil: { map: 'planks_dark', tile: 2.6, tint: '#d8b080' }, moldings: [rail(wood('#c08a58'), 1, 0.13, 0.1), rail(wood('#c08a58'), 3.08, 0.24, 0.09)],
      door: { w: 1.35, h: 2.65, top: 'arch', frame: { s: wood('#c08a58'), w: 0.17, out: 0.06 } }, window: { w: 1.3, h: 2.35, sill: 1.1, top: 'flat', frame: { s: wood('#c08a58'), w: 0.13, out: 0.05 } }, pool: { kind: 'water', depth: 0.5, level: 0.15, s: { map: 'village/cobble', tint: '#b8a88c', moss: 0.5 } }, stairs: { s: { map: 'planks_worn', tint: '#e0b890' }, side: wood('#a87a50'), open: true }, pillar: { s: wood('#b88454'), r: 0.13, every: 2.6, base: 0.25, cap: 0.25 },
    },
    paint: { outside: { ground: true, wall: two(cobble('#d8d2c4', { tile: 2, moss: 0.25 }), 0.95, rough('#efe0c2'), 0.07), yard: [{ s: brick('#cfc8ba', { moss: 0.4 }) }], moldings: [rail(wood('#8a5c3a'), 1, 0.16, 0.12), rail(wood('#8a5c3a'), 3.06, 0.26, 0.1)] } },
    town: { kind: 'village', houses: ['house_1', 'house_2', 'house_3', 'house_4', 'house_small_1', 'house_small_2', 'house_small_3', 'tavern', 'smithy', 'warehouse'], lot: 9.5, kerb: 0, walk: cobble('#cfc8ba', { tile: 2.4, moss: 0.35, grime: 0.6 }), road: { map: 'dirt', tile: 3, tint: '#d8c6a8', tone: 0.4 }, park: { map: 'grass_meadow', tile: 3, tone: 0.3 }, land: { map: 'grass_meadow', tile: 3, tone: 0.5 }, roof: 'gable', tiles: { map: 'village/roof_tiles', tile: 2.4, tint: '#d8a89a', tone: 0.35, moss: 0.3 }, gable: rough('#efe0c2'), beam: wood('#8a5c3a') },
    light(d) { if (d.big > 4) ceilingLights(d, 'chandelier', 6, { power: 0.8 }); else wallLights(d, 'torch', 1.65, 5, { power: 0.7 }) }, rooms: { taproom: 1.2, kitchen: 1.2, sleep: 1.6, store: 1, library: 0.6, smithy: 0.6 }, corridor: 'gallery',
  },
  city: {
    era: 'new', star: 'street', about: 'Streets with crossings, pavements, parked cars, parks and tall blocks.', ground: 'stone', ambience: 'city', door: 'office', doorColor: '#3f5a4c', outdoors: true, mood: { haze: 0, air: '#bcd9f2', fill: '#e4ecf4', fillPower: 0.4, bounce: 1.1 }, windows: { glow: '#dcebff', power: 1.2, light: '#dcebff', strength: 2.5, bar: paint('#3a4048') },
    skin: {
      cell: 3, thick: 0.4, tall: 3.4, wallGap: 0.04, wall: [{ s: plaster('#e6e2d8') }], cap: paint('#7a7c80'), floor: { map: 'parquet_oak', tint: '#e8cca8' }, other: { map: 'grass_lawn', tile: 3 }, ceil: plaster('#f2f1ec'), moldings: [skirting(paint('#4a4f56'), 0.12)],
      door: { w: 1.2, h: 2.3, top: 'flat', frame: { s: paint('#3a4048', { metal: 0.4, rough: 0.4 }), w: 0.12, out: 0.05 } }, window: { w: 2, h: 2.6, sill: 0.8, top: 'flat', frame: { s: { map: 'concrete', tint: '#d8d4ca' }, w: 0.14, out: 0.07 } }, pool: { kind: 'water', depth: 0.6, level: 0.25, s: { map: 'concrete_worn' } }, stairs: { s: { map: 'concrete' }, side: paint('#6a7078') }, pillar: { s: { map: 'concrete' }, r: 0.25, every: 3, base: 0.2, cap: 0.1 },
    },
    paint: { outside: { ground: true, wall: two({ map: 'concrete', tint: '#c8c4ba', grime: 0.4 }, 0.6, { map: 'brick_red', tile: 2, tint: '#e6d2c6', grime: 0.4, tone: 0.3 }, 0.05), yard: [{ s: { map: 'brick_old', tile: 2.2, grime: 0.6 } }], moldings: [rail({ map: 'concrete', tint: '#d8d4ca' }, 3.2, 0.34, 0.16)] }, kitchen: { floor: { map: 'tiles_checker', tile: 2.4 } }, store: { floor: { map: 'concrete_worn' } }, desks: { floor: { map: 'fabric_wool', tile: 1.8, tint: '#a8b4c4' } } },
    town: { kind: 'city', houses: ['building_bank', 'building_brick_large', 'building_brick_medium', 'building_brick_small', 'building_corner', 'building_depot', 'building_flats_1', 'building_flats_2', 'building_office_1', 'building_office_2', 'building_shop_1', 'building_shop_2'], lot: 11.5, kerb: 0.14, walk: { map: 'paving_slabs', tile: 3, tint: '#d4d2cc', tone: 0.2, grime: 0.3 }, road: { map: 'asphalt', tile: 4, tint: '#b8babf', tone: 0.35, wet: 0.12 }, park: { map: 'grass_lawn', tile: 3, tone: 0.3 }, land: { map: 'asphalt', tile: 6, tint: '#b8babf', tone: 0.4 }, roof: 'flat', tiles: { map: 'city/slate', tile: 3, tint: '#b8bcc4' }, gable: { map: 'brick_red', tile: 2, tint: '#e6d2c6' }, beam: { map: 'concrete', tint: '#cfccc4' } },
    light(d) { ceilingLights(d, 'pendant', 5, { power: 0.62 }) }, rooms: { living: 1.4, kitchen: 1, bedroom: 1.2, desks: 1, store: 1, lounge: 0.8, dining: 0.6 }, corridor: 'hallway',
  },
  ...GRIM,
  ...UNDERGROUND,
} satisfies Record<string, Style>
export type LevelStyle = 'metro' | 'winecellar' | 'asylum' | 'bunker' | 'outpost' | 'plant' | 'manor' | 'dungeon' | 'castle' | 'crypt' | 'cave' | 'temple' | 'sewer' | 'mine' | 'house' | 'barn' | 'tavern' | 'village' | 'scifi' | 'station' | 'lab' | 'spaceship' | 'office' | 'city' | 'warehouse' | 'school' | 'hospital' | 'blocks' | 'platformer' | 'toy'
for (const [n, s] of Object.entries(table)) finish(n, s as Style)
export const STYLES: Record<string, Style> = table
