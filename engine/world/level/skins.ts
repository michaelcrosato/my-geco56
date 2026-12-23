// How the five realistic places are built: what walls, floors and ceilings are made of, and the frames that hold them. Nearly everything is
// off-white, grey, bare steel, concrete and old wood; rooms differ by what they are made of. Scanned surfaces: relief.ts.
import type { Frame } from './frames'
import type { Ribs } from './ribs'
import type { Band, Molding, Paint, Skin } from './shell'
import type { Surf } from './surface'

type O = Partial<Surf>
const of = (map: string, tint: string, o: O = {}): Surf => ({ map, tint, tone: 0.22, ...o })
/** Painted sheets of steel, chipped to the bare metal, to rust, or nearly gone. */
export const M = {
  white: (tint = '#e2dccb', o: O = {}) => of('steel_white_chipped', tint, { runs: 0.55, hands: 0.6, ...o }), pale: (tint = '#c2c8ba', o: O = {}) => of('steel_pale_rusted', tint, { runs: 0.5, hands: 0.5, ...o }), grey: (tint = '#ffffff', o: O = {}) => of('steel_grey_rusted', tint, { runs: 0.4, hands: 0.4, ...o }), dark: (tint = '#ffffff', o: O = {}) => of('steel_dark_worn', tint, o), framed: (tint = '#ffffff', o: O = {}) => of('steel_framed_rusted', tint, o),
  chipped: (tint = '#ece5d2', o: O = {}) => of('plaster_chipped', tint, { hands: 0.5, runs: 0.2, ...o }), flaking: (tint = '#ffffff', o: O = {}) => of('plaster_flaking', tint, { hands: 0.4, ...o }), fallen: (tint = '#ffffff', o: O = {}) => of('plaster_fallen', tint, o), cracked: (tint = '#ffffff', o: O = {}) => of('paint_cracked', tint, { hands: 0.6, runs: 0.2, ...o }), wallpaper: (tint = '#ffffff', o: O = {}) => of('wallpaper_decrepit', tint, { hands: 0.3, ...o }),
  stained: (tint = '#ffffff', o: O = {}) => of('concrete_stained', tint, { runs: 0.3, ...o }), boarded: (tint = '#ffffff', o: O = {}) => of('concrete_boarded', tint, { runs: 0.35, ...o }), broken: (tint = '#ffffff', o: O = {}) => of('concrete_broken', tint, { runs: 0.4, ...o }),
  tiles: (tint = '#ffffff', o: O = {}) => of('tiles_cracked', tint, { runs: 0.45, hands: 0.3, ...o }), grimy: (tint = '#ffffff', o: O = {}) => of('tiles_grimy', tint, o), vinyl: (tint = '#ffffff', o: O = {}) => of('vinyl_checker_worn', tint, o), floor: (tint = '#ffffff', o: O = {}) => of('floor_damaged', tint, o), tread: (tint = '#ffffff', o: O = {}) => of('steel_tread_dirty', tint, { plate: [1.2, 2.4, 0.012], ...o }),
  sheet: (tint = '#ffffff', o: O = {}) => of('corrugated_flaking', tint, { runs: 0.4, ...o }), frost: (tint = '#ffffff', o: O = {}) => of('frost_crust', tint, o),
  brick: (tint = '#a89f94', o: O = {}) => of('brick_old', tint, { tile: 2.2, tone: 0.4, runs: 0.3, ...o }), block: (tint = '#a5a296', o: O = {}) => of('cinder_block', tint, { tile: 2.4, runs: 0.35, hands: 0.4, ...o }), slabs: (tint = '#a09d92', o: O = {}) => of('concrete_panels', tint, { tile: 4, runs: 0.35, ...o }),
  planks: (tint = '#9a8b78', o: O = {}) => of('planks_old', tint, { tile: 2.4, tone: 0.35, ...o }), boards: (tint = '#a3927c', o: O = {}) => of('planks_worn', tint, { tile: 2.3, hands: 0.4, ...o }), wood: (tint = '#7c5f49', o: O = {}) => of('wood_dark', tint, { tile: 1.6, rough: 0.55, hands: 0.3, ...o }), parquet: (tint = '#8a7058', o: O = {}) => of('parquet_oak', tint, { tile: 2.6, tone: 0.35, rough: 0.55, ...o }), carpet: (tint = '#55504a'): Surf => ({ map: 'carpet', tile: 1.6, tint, tone: 0.45 }),
  rivets: (tint = '#6a6c68', o: O = {}) => of('metal_riveted', tint, { tile: 2, metal: 0.15, rough: 0.8, runs: 0.5, ...o }), office: (tint = '#b9b7ab'): Surf => ({ map: 'ceiling_office', tile: 4.8, tint, bump: 0.8, tone: 0.3 }), snow: (tint = '#a9b8c8'): Surf => ({ map: 'snow', tile: 3, tint, tone: 0.3 }), rock: (tint: string, o: O = {}): Surf => ({ map: 'rock_slate', tile: 3.2, tint, tone: 0.5, bump: 1.6, ...o }),
  /** Frames, rails and posts. */ iron: (tint = '#8d8e88', o: O = {}) => of('steel_dark_worn', tint, { tile: 1.1, ...o }), trim: (tint = '#a9ab9f', o: O = {}) => of('steel_grey_rusted', tint, { tile: 0.9, ...o }),
}
/** Sheets of steel as wide as half a cell, with a joint between them. */
export const sheets = (s: Surf, w: number, h = 9): Surf => ({ ...s, plate: [w, h, 0.007] })
export const two = (low: Surf, to: number, high: Surf, out = 0.02): Band[] => [{ s: low, to, out }, { s: high }], one = (s: Surf): Band[] => [{ s }]
/** A board or plate at the foot, with a bevel. */
export const foot = (s: Surf, h = 0.14, out = 0.03): Molding => ({ s, pts: [[-0.02, h], [out * 0.6, h], [out, h - out * 0.4], [out, 0]] })
/** A strip along the wall whose edges are broken, so that light runs along them. */
export const strip = (s: Surf, y: number, h = 0.07, out = 0.035, b = 0.008): Molding => ({ s, pts: [[-0.02, y + h / 2], [out - b, y + h / 2], [out, y + h / 2 - b], [out, y - h / 2 + b], [out - b, y - h / 2], [-0.02, y - h / 2]] })
/** The same under the ceiling. */
export const head = (s: Surf, h = 0.16, out = 0.05, b = 0.01): Molding => ({ s, pts: [[out, -0], [out, -h + b], [out - b, -h], [-0.02, -h]] })
/** An angle iron: a flange that stands out over a flat strip. */
export const angle = (s: Surf, y: number, h = 0.09, out = 0.05): Molding => ({ s, pts: [[-0.02, y + h / 2], [out, y + h / 2], [out, y + h / 2 - 0.012], [0.014, y + h / 2 - 0.02], [0.014, y - h / 2], [-0.02, y - h / 2]] })
export const beam = (s: Surf, w: number, h: number, every = 1, o: Partial<Ribs> = {}): Ribs => ({ s, kind: 'beam', w, h, every, max: 14, ...o }), vault = (s: Surf, w: number, h: number, every = 1): Ribs => ({ s, kind: 'arch', w, h, every, max: 14 })
export const posts = (s: Surf, o: Partial<Frame> = {}): Frame => ({ s, w: 0.1, d: 0.045, bolts: true, ...o })
const reveal = (s: Surf, w: number, out: number) => ({ s, w, out }), DARK: Surf = { tint: '#0f1112', metal: 0.3, rough: 0.55 }

const IRON = M.iron(), TRIM = M.trim(), WOOD = M.wood('#4d392b')
export const SKINS = {
  asylum: {
    cell: 2.2, thick: 0.34, tall: 3.1, wallGap: 0.06, wall: two(M.tiles('#d3d8cd'), 1.45, M.chipped('#e4dcc6')), cap: DARK, floor: M.vinyl('#e0dfd4', { wet: 0.3 }), other: M.stained(), ceil: M.fallen('#cfc9ba'), moldings: [foot(M.grimy('#8d8f88', { tile: 1.2 }), 0.16, 0.03), strip(WOOD, 1.48, 0.1, 0.045), strip(TRIM, 2.96, 0.05, 0.03)],
    door: { w: 1.15, h: 2.2, top: 'flat', frame: reveal(TRIM, 0.11, 0.045), reveal: M.chipped('#cfc8b6'), step: M.iron('#b4b2a8') }, window: { w: 1.5, h: 2.75, sill: 1.1, top: 'flat', frame: reveal(M.cracked('#d2ccba'), 0.09, 0.03) }, pool: { kind: 'water', depth: 0.4, level: 0.1, s: M.tiles() }, stairs: { s: M.stained(), side: TRIM }, pillar: { s: M.tiles('#c9cec4'), r: 0.22, every: 3, base: 0.15, cap: 0.1 },
  },
  bunker: {
    cell: 2.4, thick: 0.6, tall: 2.8, wallGap: 0.07, wall: two(sheets(M.grey('#d3d8c4'), 1.2), 1.2, M.boarded('#cdcabb')), cap: DARK, floor: M.floor('#c9c6ba', { wet: 0.45 }), other: M.tread(), ceil: M.boarded('#a3a196'), moldings: [strip(IRON, 1.22, 0.08, 0.04), foot(M.stained('#8b8880'), 0.16, 0.035)],
    door: { w: 1.2, h: 2.15, top: 'cut', frame: reveal(TRIM, 0.17, 0.07), reveal: M.stained('#b9b6aa'), step: M.tread('#ffffff', { plate: undefined }) }, window: { w: 1.4, h: 2.1, sill: 1.1, top: 'flat', frame: reveal(TRIM, 0.1, 0.05) }, pool: { kind: 'water', depth: 0.4, level: 0.08, s: M.stained() }, stairs: { s: M.tread('#ffffff', { plate: undefined }), side: TRIM, open: true },
    ribs: { s: M.boarded('#b5b2a6'), kind: 'beam', w: 0.36, h: 0.2, every: 2, max: 9, post: { s: M.boarded('#b5b2a6'), w: 0.4, d: 0.11, base: 0, cap: 0 }, pillar: { s: M.stained('#b9b6aa'), r: 0.26, every: 3, base: 0, cap: 0 } }, frame: posts(IRON, { to: 1.22 }),
  },
  outpost: {
    cell: 2.2, thick: 0.28, tall: 2.6, wallGap: 0.07, wall: two(sheets(M.pale('#8f9ba0'), 1.1), 1.05, sheets(M.white('#e6dfcc'), 1.1)), cap: DARK, floor: M.tread('#cfd0ca'), other: M.stained(), ceil: M.sheet('#a5a7a2'), moldings: [strip(IRON, 1.07, 0.09, 0.035), foot(IRON, 0.13, 0.03), head(IRON, 0.12, 0.06)],
    door: { w: 1.1, h: 2.1, top: 'flat', frame: reveal(IRON, 0.11, 0.055), reveal: M.grey('#c9ccc4'), step: M.tread('#ffffff', { plate: undefined }) }, window: { w: 1.3, h: 2.1, sill: 1.1, top: 'flat', frame: reveal(IRON, 0.09, 0.045) }, pool: { kind: 'water', depth: 0.4, level: 0.08, s: M.stained() }, stairs: { s: M.tread('#ffffff', { plate: undefined }), side: TRIM, open: true },
    ribs: beam(IRON, 0.12, 0.15), frame: posts(IRON),
  },
  plant: {
    cell: 2.6, thick: 0.4, tall: 3.8, wallGap: 0.07, wall: two(sheets(M.grey('#dfe0d0'), 1.3), 1.55, M.brick('#aaa197')), cap: DARK, floor: M.floor('#bdb9ae', { wet: 0.5 }), other: M.tread(), ceil: M.boarded('#8f8c82'), moldings: [strip(M.trim('#c49a45'), 1.58, 0.08, 0.035), foot(M.stained('#7d7a72'), 0.2, 0.05)],
    door: { w: 1.25, h: 2.3, top: 'flat', frame: reveal(IRON, 0.13, 0.06), reveal: M.brick(), step: M.tread('#ffffff', { plate: undefined }) }, window: { w: 2, h: 3.5, sill: 1.9, top: 'flat', frame: reveal(IRON, 0.1, 0.05) }, pool: { kind: 'water', depth: 0.5, level: 0.12, s: M.stained('#9a978c') }, stairs: { s: M.tread('#ffffff', { plate: undefined }), side: M.trim('#c49a45'), open: true },
    ribs: { s: IRON, kind: 'beam', w: 0.18, h: 0.3, every: 2, max: 12, post: { s: IRON, w: 0.18, d: 0.14, base: 0, cap: 0 }, pillar: { s: M.stained('#a9a69a'), r: 0.28, every: 3, base: 0, cap: 0 } }, frame: posts(IRON, { to: 1.58 }),
  },
  manor: {
    cell: 2.4, thick: 0.36, tall: 3.4, wallGap: 0.07, wall: two(M.wood('#6b4f3b'), 1.15, M.wallpaper('#d6c9b0')), cap: DARK, floor: M.parquet(), other: M.carpet('#5a3f3a'), ceil: M.flaking('#d9d2c0'), moldings: [{ s: WOOD, pts: [[-0.02, 0.24], [0.02, 0.24], [0.035, 0.2], [0.035, 0]] }, { s: WOOD, pts: [[-0.02, 1.24], [0.05, 1.22], [0.055, 1.18], [0.025, 1.12], [-0.02, 1.12]] }, { s: M.cracked('#bdb6a4'), smooth: true, pts: [[0.16, -0], [0.16, -0.03], [0.1, -0.07], [0.04, -0.13], [0.03, -0.18], [-0.02, -0.18]] }],
    door: { w: 1.15, h: 2.35, top: 'flat', frame: reveal(WOOD, 0.15, 0.045) }, window: { w: 1.4, h: 2.9, sill: 0.8, top: 'flat', frame: reveal(WOOD, 0.13, 0.05) }, pool: { kind: 'water', depth: 0.4, level: 0.08, s: M.stained() }, stairs: { s: M.wood('#6b4f3b'), side: WOOD }, pillar: { s: WOOD, r: 0.16, every: 3, base: 0.3, cap: 0.2 }, frame: { s: M.wood('#5c4333'), w: 0.07, d: 0.026, to: 1.14, half: true },
  },
} satisfies Record<string, Skin>

const WRAIL = (y: number) => strip(WOOD, y, 0.09, 0.04), P11 = 1.1, NONE = { moldings: [] as Molding[] }
const timber = (tint: string, w = 0.16, h = 0.2, every = 1) => beam(M.wood(tint), w, h, every), rails = (y: number, s = IRON): Molding[] => [strip(s, y, 0.08, 0.035), foot(s, 0.13, 0.03), head(s, 0.12, 0.055)], clinic = (y: number, s = TRIM): Molding[] => [strip(s, y, 0.05, 0.025), foot(M.grimy('#8d8f88', { tile: 1.2 }), 0.14, 0.03)]
/** What each kind of room is built of. No frame: false. */
export const BUILD: Record<string, Pick<Paint, 'wall' | 'floor' | 'ceil' | 'moldings' | 'tall' | 'ribs' | 'frame' | 'works'>> = {
  // ---- asylum: plaster, tiles, wood ----
  old_ward: { works: [], wall: two(M.cracked('#b9c2b2'), 1.25, M.flaking('#f0e9d6')), floor: M.vinyl('#d9d6c8'), ceil: M.cracked('#d9d2c0'), tall: 4.1, ribs: vault(M.chipped('#ddd6c4'), 0.36, 0.24), moldings: [strip(TRIM, 1.26, 0.05, 0.025), foot(WOOD, 0.18, 0.03)] },
  operating: { wall: two(M.tiles('#e8ede6'), 2.9, M.stained('#a5a69e')), floor: M.grimy('#e4e8e4', { wet: 0.6 }), ceil: M.boarded('#8f908a'), tall: 4.4, ribs: beam(TRIM, 0.14, 0.24, 1), moldings: [strip(TRIM, 2.92, 0.08, 0.04), foot(M.grimy(), 0.14, 0.03)] },
  bathhall: { wall: two(M.tiles('#d2dcd4'), 2.8, M.fallen('#c4c5bb')), floor: M.tiles('#a8b0a8', { wet: 0.9 }), ceil: M.fallen('#a9aca2'), tall: 4.5, ribs: vault(M.tiles('#c4cdc6'), 0.44, 0.28), moldings: [strip(M.grimy('#b8bdb6', { tile: 0.8 }), 2.82, 0.1, 0.05), foot(M.grimy(), 0.16, 0.04)] },
  isolation: { works: [], wall: [{ s: of('leather_quilted', '#a39a82', { plain: true, tile: 1.5, bump: 1.6, rough: 0.6, tone: 0.45, hands: 1, runs: 0.5 }) }], floor: of('leather_quilted', '#6f695b', { plain: true, tile: 1.5, bump: 1.4, rough: 0.65, tone: 0.5, hands: 0.1 }), ceil: M.chipped('#a8a290'), tall: 2.9, ribs: false, moldings: [strip(IRON, 2.3, 0.05, 0.05)] },
  records: { works: [], wall: two(M.cracked('#8f9384'), 1.15, M.brick('#a89f92')), floor: M.planks('#948471'), ceil: M.boards('#74695c'), tall: 4.1, ribs: timber('#57432f', 0.2, 0.3), moldings: [WRAIL(1.17), foot(WOOD, 0.16, 0.03)] },
  dispensary: { works: ['drain'], wall: two(M.tiles('#c3cdbd'), 1.7, M.cracked('#dcd5c0')), floor: M.vinyl('#c9cbbf'), ceil: M.office('#a8a698'), tall: 2.75, ribs: false, moldings: clinic(1.72) },
  dayroom: { works: [], wall: two(M.wood('#6d533f'), 1.1, M.wallpaper('#dccfa9')), floor: M.parquet('#8f765c'), ceil: M.cracked('#c9c2b0'), tall: 3.3, ribs: timber('#5a4636', 0.18, 0.2), moldings: [WRAIL(1.12), foot(WOOD, 0.2, 0.03), strip(WOOD, 2.86, 0.05, 0.03)], frame: { s: M.wood('#5a4433'), w: 0.07, d: 0.026, to: 1.1, half: true } },
  morgue: { wall: one(M.tiles('#c9d2d0')), floor: M.grimy('#cfd6d6', { wet: 0.8 }), ceil: M.boarded('#9da09c'), tall: 2.65, ribs: beam(TRIM, 0.12, 0.16, 1), moldings: [strip(TRIM, 1.3, 0.05, 0.03), foot(M.grimy(), 0.14, 0.03)] },
  // ---- bunker: concrete and steel ----
  command: { wall: two(sheets(M.pale('#a3ab98'), 1.2), 1.2, M.slabs('#a5a397')), floor: M.floor('#a9a698'), ceil: M.office('#7f7e74'), tall: 3.4, ribs: beam(M.boarded('#a8a598'), 0.3, 0.26, 2), frame: posts(IRON, { to: 1.22 }) },
  barracks: { wall: two(sheets(M.white('#b9b094'), 1.2), 1.2, M.chipped('#cfc7b0')), floor: M.planks('#8f8069'), ceil: M.sheet('#a8a394'), tall: 3.2, ribs: vault(M.trim('#a29c8a'), 0.18, 0.14), frame: posts(IRON, { to: 1.22 }) },
  radio: { wall: two(sheets(M.grey('#d3d0c0'), 1.2), 1.0, of('foam_acoustic', '#6b665c', { tile: 1.2 })), floor: M.carpet('#45443e'), ceil: M.slabs('#6d6a62'), moldings: [strip(IRON, 1.02, 0.08, 0.04), foot(IRON, 0.12, 0.03)], tall: 2.55, ribs: beam(IRON, 0.14, 0.12, 1), frame: posts(IRON) },
  arsenal: { wall: one(M.framed('#c9c9bb')), floor: M.tread('#bdbdb2'), ceil: M.boarded('#83827a'), tall: 3.1, ribs: beam(IRON, 0.18, 0.24, 1), moldings: [foot(IRON, 0.16, 0.04), head(IRON, 0.14, 0.06)], frame: false },
  generators: { wall: two(sheets(M.dark('#d8d0c6'), 1.2), 1.8, M.stained('#8f8a80')), floor: M.tread('#a09c92', { wet: 0.4 }), ceil: M.rivets('#565652'), tall: 4.8, ribs: beam(IRON, 0.26, 0.42, 2), moldings: [strip(IRON, 1.82, 0.1, 0.045), foot(M.stained('#77736b'), 0.2, 0.06)], frame: posts(IRON, { to: 1.82 }) },
  stores: { wall: one(M.block('#aba89c')), floor: M.floor('#b3b0a4'), ceil: M.planks('#776b5b'), tall: 3.5, ribs: timber('#5f4d3b', 0.18, 0.26), moldings: [foot(M.stained('#77756c'), 0.16, 0.03), strip(M.trim('#a8a598'), 1.3, 0.06, 0.02)], frame: false },
  infirmary: { works: ['drain'], wall: two(M.tiles('#ccd3c8'), 1.6, M.chipped('#d5d6ca')), floor: M.vinyl('#c4c9c0'), ceil: M.chipped('#bcbcb0'), tall: 3, ribs: beam(M.boarded('#b5b2a6'), 0.34, 0.2, 2), moldings: clinic(1.62), frame: false },
  holding: { wall: one(M.broken('#b0ada6')), floor: M.stained('#7f7c74', { wet: 0.9 }), ceil: M.broken('#8a8780'), tall: 2.55, ribs: beam(IRON, 0.2, 0.18, 1), moldings: [foot(M.stained('#6f6c65'), 0.14, 0.04)], frame: false },
  // ---- outpost: huts of sheet steel ----
  bunkroom: { wall: one(M.boards('#b09c82')), floor: M.planks('#8d7d69'), ceil: M.boards('#83745f'), tall: 2.6, ribs: timber('#6a523d', 0.14, 0.18), works: [], moldings: [WRAIL(1.1), foot(WOOD, 0.14, 0.025)], frame: { s: M.wood('#6a523d'), w: 0.09, d: 0.04 } },
  messhut: { wall: two(sheets(M.pale('#a7b0a4'), P11), 1.05, sheets(M.white('#ddd4bb'), P11)), floor: M.vinyl('#cfc8b6'), ceil: M.sheet('#b8b5a8'), tall: 3, moldings: rails(1.07) },
  wetlab: { works: ['drain'], wall: one(sheets(M.white('#eceee6'), P11)), floor: M.grimy('#eef0ea', { wet: 0.4 }), ceil: M.office('#b0b2aa'), tall: 2.9, moldings: rails(1.0, TRIM), frame: posts(TRIM) },
  comms: { wall: two(sheets(M.grey('#e0e3dc'), P11), 1.25, M.cracked('#c9c6b8')), floor: M.carpet('#3d4244'), ceil: M.rivets('#5f6463'), tall: 2.5, moldings: rails(1.27) },
  coldshop: { wall: one(M.sheet('#cfccbf')), floor: M.floor('#b9b6ab', { wet: 0.5 }), ceil: M.sheet('#8a8982'), tall: 3.6, ribs: beam(IRON, 0.16, 0.3, 1), moldings: [strip(IRON, 1.3, 0.1, 0.05), foot(IRON, 0.14, 0.04), head(IRON, 0.14, 0.07)] },
  coldstore: { wall: one(sheets(M.pale('#e6eef0', { frost: 0.85, runs: 0.2, hands: 0 }), P11)), floor: M.tread('#c4ccd0', { frost: 0.6 }), ceil: M.frost('#aebcc4'), tall: 3.1, ribs: beam(M.trim('#b4bcc0', { frost: 0.9 }), 0.14, 0.18, 1), moldings: rails(1.3, M.trim('#b4bcc0', { frost: 0.7 })), frame: posts(M.trim('#b4bcc0', { frost: 0.7 })) },
  genshed: { wall: two(sheets(M.dark('#e0d6cc'), P11), 1.2, M.sheet('#a39c90')), floor: M.tread('#aaa59b', { wet: 0.3 }), ceil: M.sheet('#6f6a62'), tall: 4, ribs: beam(IRON, 0.2, 0.34, 2), moldings: rails(1.22) },
  leader: { wall: two(M.wood('#7e634c'), 1.2, M.boards('#b39d80')), floor: M.carpet('#54473f'), ceil: M.boards('#8b7a63'), tall: 2.8, ribs: timber('#5f4936', 0.14, 0.16), works: [], moldings: [WRAIL(1.22), foot(WOOD, 0.16, 0.03)], frame: { s: M.wood('#5f4936'), w: 0.08, d: 0.03, half: true } },
  // ---- plant: brick, steel and tiles ----
  boilers: { wall: one(M.brick('#a8988c')), floor: M.tread('#b5b0a4', { wet: 0.4 }), ceil: M.sheet('#7d776c'), tall: 5.2, moldings: [strip(IRON, 2.8, 0.14, 0.07), foot(M.stained('#6f6b64'), 0.24, 0.06)], frame: posts(IRON, { w: 0.16, d: 0.08 }) },
  controls: { wall: two(sheets(M.pale('#a6b0a4'), 1.3), 1.4, M.chipped('#d0ccb8')), floor: M.vinyl('#b4b5a8'), ceil: M.office('#97968a'), tall: 3.1, ribs: beam(IRON, 0.16, 0.2, 2), moldings: [strip(IRON, 1.42, 0.08, 0.035), foot(IRON, 0.14, 0.03)] },
  pumps: { wall: two(M.tiles('#bcc8c4'), 2.4, M.stained('#a8a9a0')), floor: M.floor('#a3a49c', { wet: 1 }), ceil: M.boarded('#83857f'), tall: 4.8, moldings: [strip(IRON, 2.42, 0.1, 0.05), foot(M.grimy(), 0.2, 0.05)], frame: false },
  switchroom: { wall: one(M.framed('#b5b6ac')), floor: M.tread('#93918a'), ceil: M.rivets('#525350'), tall: 3, ribs: beam(IRON, 0.16, 0.2, 1), moldings: [foot(IRON, 0.18, 0.04), head(IRON, 0.14, 0.06)], frame: false },
  washroom: { wall: two(M.tiles('#d3cdb8'), 2.1, M.flaking('#d5d3c4')), floor: M.grimy('#d5d0c4', { wet: 0.7 }), ceil: M.fallen('#a9a699'), tall: 3.1, ribs: false, moldings: clinic(2.12), frame: false },
  foreman: { wall: two(M.wood('#745a45'), 1.1, M.cracked('#d5c9a4')), floor: M.parquet('#857059'), ceil: M.boards('#948773'), tall: 2.9, ribs: timber('#5a4636', 0.14, 0.16), works: [], moldings: [WRAIL(1.12), foot(WOOD, 0.18, 0.03)], frame: { s: M.wood('#5a4433'), w: 0.07, d: 0.026, to: 1.1, half: true } },
  valves: { wall: two(sheets(M.dark('#d8cdbb'), 1.3), 2, M.stained('#8a877c')), floor: M.tread('#a39f92'), ceil: M.stained('#6d6a61'), tall: 3.3, moldings: [strip(IRON, 2.02, 0.1, 0.045), foot(IRON, 0.18, 0.04)], frame: posts(IRON, { to: 2.02 }) },
  partstore: { wall: one(M.block('#a3a59e')), floor: M.floor('#b0ada3'), ceil: M.planks('#6f6354'), tall: 4.2, moldings: [foot(M.stained('#77756c'), 0.18, 0.03), strip(M.trim('#b98f3e'), 1.3, 0.06, 0.015)], frame: false },
  // ---- manor: wood, paper, plaster ----
  drawing: { wall: two(M.wood('#7a5a43'), 1.2, M.wallpaper('#b89a8c')), floor: M.carpet('#5a433c'), ceil: M.flaking('#e0d8c2'), tall: 3.7 },
  banquet: { wall: two(M.wood('#735540'), 1.9, M.flaking('#cfcbb8')), floor: M.vinyl('#c4bba8'), ceil: M.boards('#5f4c3a'), tall: 5.2, ribs: timber('#4e3a2a', 0.3, 0.38), frame: { s: M.wood('#5c4333'), w: 0.09, d: 0.03, to: 1.88, half: true }, moldings: [{ s: WOOD, pts: [[-0.02, 0.28], [0.02, 0.28], [0.04, 0.23], [0.04, 0]] }, { s: WOOD, pts: [[-0.02, 2], [0.07, 1.98], [0.08, 1.93], [0.03, 1.86], [-0.02, 1.86]] }] },
  master: { wall: one(M.wallpaper('#b0b6ac')), floor: M.carpet('#43464a'), ceil: M.fallen('#c0b9aa'), tall: 3.4, frame: false },
  nursery: { wall: two(M.cracked('#d5cfba'), 1, M.wallpaper('#e0cbb8')), floor: M.planks('#9c8b76'), ceil: M.cracked('#c9cbc6'), tall: 3, frame: false },
  library_old: { wall: one(M.wood('#65493a')), floor: M.parquet('#7d634c'), ceil: M.boards('#5f4a39'), tall: 4.8, ribs: timber('#432f22', 0.24, 0.34), frame: { s: M.wood('#523b2c'), w: 0.09, d: 0.03, half: true } },
  scullery: { wall: two(M.tiles('#d3cdb6'), 1.9, M.fallen('#c0bba6')), floor: of('tiles_terracotta', '#8f7a6b', { tile: 2 }), ceil: M.brick('#97907f'), tall: 2.9, ribs: vault(M.brick('#9a9284'), 0.44, 0.24), moldings: clinic(1.92, WOOD), frame: false },
  attic: { wall: one(M.planks('#8d7d69')), floor: M.planks('#8a7a67'), ceil: M.planks('#6d6053'), tall: 2.9, ribs: timber('#553f2e', 0.18, 0.26), ...NONE, frame: { s: M.wood('#553f2e'), w: 0.14, d: 0.09 } },
  music: { wall: two(M.wood('#6f523d'), 1.15, M.wallpaper('#a5a4a8')), floor: M.parquet('#8a6b52'), ceil: M.chipped('#d9d0b8'), tall: 4.2 },
  // ---- places of their own ----
  greenhouse: { works: [], wall: two(M.brick('#9a9a8e'), 1, M.framed('#d0d8cc')), floor: { map: 'dirt', tile: 2.6, tint: '#7d7264', wet: 0.7 }, ceil: M.rivets('#7f8580'), tall: 4.2, ribs: beam(TRIM, 0.1, 0.24, 1), moldings: [strip(IRON, 1.02, 0.1, 0.06)], frame: false },
  shaft: { wall: two(sheets(M.grey('#c9cdbf'), 1.2), 2.4, M.stained('#8f9189')), floor: M.tread('#aab0a8', { wet: 0.3 }), ceil: M.rivets('#4d504d'), tall: 6.2, ribs: beam(IRON, 0.26, 0.4, 2), moldings: [strip(IRON, 2.42, 0.12, 0.05), foot(IRON, 0.18, 0.04)], frame: posts(IRON, { w: 0.16, d: 0.09 }) },
  garage: { wall: two(M.block('#8f8a7c'), 1.3, M.block('#b5b2a6')), floor: M.floor('#a8a59b', { wet: 0.8 }), ceil: M.sheet('#75756f'), tall: 4.3, ribs: beam(IRON, 0.2, 0.4, 2), moldings: [strip(M.trim('#c49a45'), 1.32, 0.1, 0.02), foot(M.stained('#6f6c65'), 0.18, 0.04)], frame: false },
  laundry: { wall: two(M.tiles('#d5cdb8'), 2, M.flaking('#c9c6bc')), floor: of('tiles_terracotta', '#8a7266', { tile: 2, wet: 0.4 }), ceil: M.sheet('#a09d90'), tall: 3.1, ribs: beam(TRIM, 0.12, 0.16, 1), moldings: clinic(2.02), frame: false },
  cinema: { works: [], wall: two(M.wood('#4d392d'), 1.2, of('velvet_red', '#6f4e48', { tile: 1.4, hands: 0.5 })), floor: M.carpet('#453230'), ceil: M.stained('#4a4743'), tall: 4.5, ribs: false, moldings: [strip(of('metal_painted', '#8a7446', { metal: 0.4 }), 1.22, 0.07, 0.04), foot(WOOD, 0.2, 0.04)], frame: false },
  oratory: { works: [], wall: two(M.brick('#8f877d'), 2.4, M.fallen('#c9c0ac')), floor: M.grimy('#cfc8bc'), ceil: M.planks('#5a4939'), tall: 6, ribs: vault(M.stained('#b5ab99'), 0.42, 0.3), moldings: [strip(M.stained('#a39b8c'), 2.42, 0.14, 0.08), foot(M.stained('#8a8377'), 0.3, 0.08)], frame: false },
  grotto: { works: [], wall: one(M.rock('#8a9296', { wet: 0.2 })), floor: M.rock('#6d7173', { wet: 1, tile: 3 }), ceil: M.rock('#5f676b', { tile: 3.4 }), ...NONE, tall: 4.8, ribs: false, frame: false },
}
/** Walls and ground of the yards, under their own sky. */
export const YARDS: Record<string, [wall: Surf, floor: Surf]> = { snowyard: [M.sheet('#a3aaac', { frost: 0.5 }), M.snow()], courtyard: [M.brick('#77726b'), { map: 'dirt', tile: 2.6, tint: '#6a6458', wet: 1, tone: 0.3 }], roofyard: [M.block('#85827a'), M.stained('#7a7872', { wet: 1 })] }
/** What runs under ceilings and through floors. */
export type Works = 'duct' | 'pipes' | 'drain'
export const KIT_OF: Record<string, { hall: Works[]; room: Works[]; snow?: boolean }> = { asylum: { hall: ['pipes', 'drain'], room: ['drain'] }, bunker: { hall: ['pipes', 'drain'], room: ['duct'] }, outpost: { hall: ['pipes'], room: ['duct'], snow: true }, plant: { hall: ['duct', 'drain'], room: ['duct', 'drain'] }, warehouse: { hall: [], room: ['duct'] } }
/** Colour of the paint on the doors. */
export const DOORS: Record<string, string> = { asylum: '#aab5a3', bunker: '#8f957f', outpost: '#80574b', plant: '#a08a5c' }
