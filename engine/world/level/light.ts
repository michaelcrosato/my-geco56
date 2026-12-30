// Works out the light of a level once, on the processor, from its ground plan: which lamps reach which cell, and how light
// bounces from room to room. The map says where the walls are, so this takes a few dozen milliseconds, not minutes.
import { Box3, Color, DataTexture, Data3DTexture, HalfFloatType, LinearFilter, RGBAFormat, Vector3 } from 'three'
import { Kept, nameOf } from '../../core/kept'
import { clamp, Rng } from '../../core/math'
import type { Quality } from '../../render/pipeline'
import { Distance, SOLID, STAIRS, VOID, type HoleTop, type Lattice } from './lattice'
import type { Corner } from './vault'
import type { LevelCell } from './map'
import { LV } from './wgsl'
import { HOODS } from './hoods'

/** A lamp that belongs to a level. Any number of them may shine at once. Change power, color or on while playing. */
export class LevelLamp {
  /** 1 is a room lamp, 0.3 a candle. */ power = 1; on = true; /** Burns only while the power is out. */ backup = false; /** Burns whether there is power or not. */ always = false; /** The id of its room: level.rooms[id]. -1: of none. */ room = -1; /** @internal What the power leaves of it now. */ live = 1
  constructor(readonly pos: Vector3, readonly color: Color, power: number, /** Metres it reaches. */ readonly range: number, /** Radius of what shines: larger is softer. */ readonly size: number, /** 0 steady to 0.5 a flame; 0.9 a lamp that fails now and then. */ public flicker: number, /** Shines only downwards, as lamps in a ceiling do. */ readonly down: boolean, readonly floor: number, /** Under the open sky: burns when it is dark. */ readonly outside = false) { this.power = power }
  /** What is round the lamp: 0 nothing or a wide shade, 1 a tray, 2 a shade like a bell, 3 a tube. Only for lamps that shine down. */ hood = 0
}
/** Daylight through a window: middle, direction into the room, area in square metres. */
export interface SkyPane { pos: Vector3; n: [number, number, number]; area: number; color: Color; floor: number }
/** A window the sun shines through: middle, sill and top above the world's zero, half its width, and whether its wall runs along X. */
export interface SunWindow { x: number; z: number; y0: number; y1: number; half: number; alongX: boolean; top: HoleTop; bars: number; thick: number; floor: number }
/** Something lower than a wall that casts shadows: a box or a drum on the floor. */
export interface Low { x: number; z: number; hx: number; hz: number; yaw: number; h: number; round: boolean; floor: number }

const HALF = new Uint16Array(4096), _f = new Float32Array(1), _i = new Uint32Array(_f.buffer)
/** A number as a 16-bit float. */
export function half(v: number) { _f[0] = v; const x = _i[0], s = (x >>> 16) & 0x8000, e = ((x >>> 23) & 255) - 112; return e <= 0 ? s : e >= 31 ? s | 0x7bff : s | (e << 10) | ((x >>> 13) & 1023) }
for (let i = 0; i < 4096; i++) HALF[i] = half(i / 256 - 4)
const near = (v: number) => HALF[v >= 11.99 ? 4095 : v <= -4 ? 0 : ((v + 4) * 256) | 0]
const REACH = 3, shine = (y: number, h: number) => { const t = clamp((y - HOODS.from[h]) / (HOODS.full[h] - HOODS.from[h])), k = HOODS.leak[h] ?? 0; return k + (1 - k) * t * t * (3 - 2 * t) }

export interface LightPlan {
  lattices: Lattice[]; cell: number; /** Floor to ceiling, and floor to the next floor. */ tall: number; /** Floor to ceiling, room by room. */ talls: number[]; rise: number; y0: number
  lamps: LevelLamp[]; panes: SkyPane[]; lows: Low[]; posts: { x: number; z: number; r: number; round: boolean; floor: number }[]; /** What is closed behind bends though the plan says floor. */ corners: Corner[]
  /** Average colours of floor, walls and ceiling, room by room. */ colors: [Color, Color, Color][]
  /** How worn and how mouldy each room is, where they are not all alike. */ years?: [number, number][]
  /** Rooms under the sky, which lights them itself: only their lamps are worked out here. */ outside: boolean[]
  /** No sky above anything. */ closed: boolean; /** It stands on a land. */ land: boolean
  /** How much of the soft light the look leaves: what lamps give through it has to be so much stronger. */ much: number
  /** Extra light everywhere, so that no corner is black. */ fill: Color
  /** How bright the darkest corner of a room is, as a share of the whole room. */ lift: number
  /** What there is when the power is out is worked out as well: red lamps, signs, the moon in the windows. */ blackout: boolean
  /** Towards the sun, its light, and the windows it shines through. */ sun: { dir: Vector3; color: Color } | null; suns: SunWindow[]
}
/** Soft light, worked out: all of it, the same for the card, which room each of its points lies in, and how much of the light of a room comes from its own lamps, 0 to 1. */
interface Baked { grid: Float32Array; soft: Uint16Array<ArrayBuffer>; of: Int16Array; own: Float32Array }
/** The soft light of the last level, with its power on and off. */ const known = new Kept<Baked>(2, 'light')
const dice = (a: number, b: number) => Math.abs(Math.sin(a * 12.9898 + b * 78.233) * 43758.5453) % 1
/** Everything the shaders need to light one level. */
export class Lighting {
  /** Doorways by cell and how wide they are, left here by the builder. */ static gaps: Map<LevelCell, number> = new Map()
  readonly map: DataTexture; readonly soft: Data3DTexture; readonly box = new Box3(); readonly res = new Vector3(); readonly nx: number; readonly ny: number; readonly k: number; readonly per: number
  private readonly wall: Distance[] = []; private data: Uint16Array; private readonly x0: number; private readonly z0: number; private readonly cols: number; private readonly rows: number; private readonly listRow: number; private readonly lampRow: number; private grid!: Float32Array; private nv!: [number, number, number]; private lists!: Int16Array; private edge!: Uint8Array; private seen: number[] = []
  private readonly gaps = new Map(Lighting.gaps); private shut = new Map<LevelCell, number>(); private sent = false
  constructor(readonly p: LightPlan, q: Quality) {
    const L = p.lattices[0], S = p.lattices.length; this.cols = L.s.cols + 2; this.rows = L.s.rows + 2; this.x0 = L.xs[0]; this.z0 = L.zs[0]; this.per = q.name === 'low' ? 2 : q.name === 'medium' ? 3 : 4
    const most = q.name === 'low' ? 384 : 1024, side = Math.max(this.cols, this.rows * S); let per = Math.min(Math.round(p.cell / 0.2), Math.floor(most / side)); per = Math.max(4, per); this.k = per / p.cell; const nx = this.nx = this.cols * per, ny = this.ny = this.rows * per, cells = this.cols * this.rows * S
    this.listRow = ny * S; this.lampRow = this.listRow + Math.ceil(cells * 3 / nx); let H = this.lampRow + Math.max(1, Math.ceil((p.lamps.length + p.suns.length) * 2 / nx)); if (p.years) { this.yearRow = H; H += ny * S }
    this.data = new Uint16Array(nx * H * 4)
    for (let f = 0; f < S; f++) { this.plan(f); if (p.years) this.ages(f, p.years) }
    const choose = (dark: boolean) => { this.lists = new Int16Array(cells * 4).fill(-1); this.edge = new Uint8Array(cells * 4); this.choose(dark); return this.data.slice(this.listRow * nx * 4, this.lampRow * nx * 4) }; this.sunbeams(); this.out = p.blackout ? choose(true) : null; this.measure(q); if (this.out) this.dark = this.baked(q, true).soft; this.lit = choose(false); const day = this.baked(q, false); this.grid = day.grid; this.day = day.soft; this.of = day.of; this.own = day.own; this.full = this.burning(); this.left = new Float32Array(p.outside.length).fill(1)
    this.map = new DataTexture(this.data, nx, H, RGBAFormat, HalfFloatType); this.map.minFilter = this.map.magFilter = LinearFilter; this.map.onUpdate = () => { this.sent = true }; this.lampData()
    const [vx, vy, vz] = this.nv, t = this.soft = new Data3DTexture(this.day, vx, vz, 3 * (vy + 2)); t.format = RGBAFormat; t.type = HalfFloatType; t.minFilter = t.magFilter = LinearFilter; t.needsUpdate = true
  }
  // ---- the plan: how far every place is from walls and from furniture ----
  private plan(f: number) {
    const { nx, ny, k, x0, z0, p, data } = this, L = p.lattices[f], D = new Distance(L, k, REACH, this.gaps), w = D.d, g = new Float32Array(nx * ny).fill(REACH), h = new Float32Array(nx * ny); this.wall.push(D)
    for (const q of p.posts) if (q.floor === f) D.box(q.x, q.z, q.r, q.r, q.round); for (const q of p.corners) if (q.floor === f) D.bend(q)
    this.shadows(f, g, h)
    const inside = new Uint8Array(nx * ny), high = new Uint16Array(nx * ny).fill(half(1 + p.tall)); for (let j = 0; j < L.M; j++) for (let i = 0; i < L.N; i++) { const kind = L.kind[j * L.N + i]; if (kind === VOID) continue; const room = L.room[j * L.N + i], sky = room < 0 ? !p.closed : p.outside[room]; for (let z = Math.round((L.zs[j] - z0) * k); z < Math.round((L.zs[j + 1] - z0) * k); z++) inside.fill(sky ? 1 : 2, z * nx + Math.round((L.xs[i] - x0) * k), z * nx + Math.round((L.xs[i + 1] - x0) * k)) }
    // On a land the outer half of a wall lies outside, with its doorways, or the grass at its foot would stand in the light of the room.
    if (p.land) { const at = (i: number, j: number, fn: (o: number) => void, r = 0) => { for (let z = Math.max(0, Math.round((L.zs[j] - z0) * k) - r); z < Math.min(ny, Math.round((L.zs[j + 1] - z0) * k) + r); z++) for (let x = Math.max(0, Math.round((L.xs[i] - x0) * k) - r); x < Math.min(nx, Math.round((L.xs[i + 1] - x0) * k) + r); x++) fn(z * nx + x) }, wall = new Uint8Array(nx * ny), r = Math.max(1, Math.round(L.thick * k * 0.5)); for (const kind of [SOLID, VOID]) for (let j = 0; j < L.M; j++) for (let i = 0; i < L.N; i++) if (L.kind[j * L.N + i] === kind) kind === SOLID ? at(i, j, (o) => { wall[o] = 1 }) : at(i, j, (o) => { if (wall[o]) inside[o] = 0 }, r) }
    // One more than the height of the ceiling; walls take that of the room beside them. Over stairs there is none: they go on into the next storey, through its floor.
    const up = f < p.lattices.length - 1; if (up || p.talls.some((t) => t !== p.tall)) for (let j = 0; j < L.M; j++) for (let i = 0; i < L.N; i++) { const room = L.room[j * L.N + i], kind = L.kind[j * L.N + i]; if (room < 0 || kind <= SOLID) continue; const v = half(1 + (up && kind === STAIRS ? p.rise + 0.05 : p.talls[room])), w = Math.max(1, Math.round(L.thick * k * 0.5)); for (let z = Math.max(0, Math.round((L.zs[j] - z0) * k) - w); z < Math.min(ny, Math.round((L.zs[j + 1] - z0) * k) + w); z++) high.fill(v, z * nx + Math.max(0, Math.round((L.xs[i] - x0) * k) - w), z * nx + Math.min(nx, Math.round((L.xs[i + 1] - x0) * k) + w)) }
    const base = f * ny * nx * 4; for (let i = 0; i < nx * ny; i++) { const o = base + i * 4; data[o] = near(w[i]); data[o + 1] = near(g[i]); data[o + 2] = near(h[i]); data[o + 3] = inside[i] === 2 ? high[i] : inside[i] ? 0x3800 : 0 }
  }
  /** @internal First row of a further plan: how old every place is. 0 where all are of the same age. */ yearRow = 0
  /** Every room with the walls round it has the years of its own. */
  private ages(f: number, years: [number, number][]) {
    const { nx, ny, k, x0, z0, p, data } = this, L = p.lattices[f], w = Math.max(1, Math.round(L.thick * k * 0.5)), px = (v: number, o: number, most: number, by: number) => clamp(Math.round((v - o) * k) + by, 0, most)
    for (let j = 0; j < L.M; j++) for (let i = 0; i < L.N; i++) { const room = L.room[j * L.N + i]; if (room < 0 || L.kind[j * L.N + i] <= SOLID) continue; const a = half(years[room][0]), b = half(years[room][1]); for (let z = px(L.zs[j], z0, ny, -w); z < px(L.zs[j + 1], z0, ny, w); z++) for (let x = px(L.xs[i], x0, nx, -w), o = ((this.yearRow + f * ny + z) * nx + x) * 4; x < px(L.xs[i + 1], x0, nx, w); x++, o += 4) { data[o] = a; data[o + 1] = b } }
  }
  /** How far every place is from furniture, and how high that is. */
  private shadows(f: number, g: Float32Array, h: Float32Array) {
    const { nx, ny, k, x0, z0, p } = this
    const each = (ax: number, az: number, bx: number, bz: number, fn: (i: number, x: number, z: number) => void) => { const i0 = Math.max(0, Math.floor((ax - x0) * k)), i1 = Math.min(nx - 1, Math.ceil((bx - x0) * k)), j0 = Math.max(0, Math.floor((az - z0) * k)), j1 = Math.min(ny - 1, Math.ceil((bz - z0) * k)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) fn(j * nx + i, x0 + (i + 0.5) / k, z0 + (j + 0.5) / k) }
    for (const q of p.lows) if (q.floor === f) { const c = Math.cos(q.yaw), s = Math.sin(q.yaw), R = 1.3, ex = Math.abs(q.hx * c) + Math.abs(q.hz * s) + R, ez = Math.abs(q.hx * s) + Math.abs(q.hz * c) + R; each(q.x - ex, q.z - ez, q.x + ex, q.z + ez, (i, x, z) => { const px = x - q.x, pz = z - q.z, ax = Math.abs(px * c - pz * s) - q.hx, az = Math.abs(px * s + pz * c) - q.hz, d = q.round ? Math.hypot(px, pz) - q.hx : ax > 0 && az > 0 ? Math.sqrt(ax * ax + az * az) : Math.max(ax, az); if (d < g[i]) { g[i] = d; h[i] = q.h } }) }
  }
  /** Furniture was taken away: nothing stands in the light there any more. */
  clear(gone: Low[]) {
    const { nx, ny, p, data } = this; for (const f of new Set(gone.map((q) => q.floor))) { let first = ny, last = -1; p.lows = p.lows.filter((q) => !gone.includes(q)); const g = new Float32Array(nx * ny).fill(REACH), h = new Float32Array(nx * ny); this.shadows(f, g, h); for (let j = 0, i = 0, o = f * ny * nx * 4; j < ny; j++) { for (let q = 0; q < nx; q++, i++, o += 4) { const a = near(g[i]), b = near(h[i]); if (data[o + 1] !== a || data[o + 2] !== b) { data[o + 1] = a; data[o + 2] = b; first = Math.min(first, j); last = j } } } if (last >= first) this.send(f * ny + first, last - first + 1) }
  }
  /** A door shuts out the light of the next room, more or less as it opens. */
  door(c: LevelCell, open: number) {
    this.shut.set(c, open); if (this.per < 3) return; const { nx, ny, k, x0, z0, data } = this, base = this.wall[c.floor].d, R = REACH, list = [...this.shut].filter(([q, o]) => q.floor === c.floor && o < 0.98 && Math.abs(q.pos.x - c.pos.x) + Math.abs(q.pos.z - c.pos.z) < R * 4).map(([q, o]) => { const w = (this.gaps.get(q) ?? 2) / 2 * (1 - o), a = q.dir % 2 === 0; return [q.pos.x, q.pos.z, a ? w : 0.12, a ? 0.12 : w] })
    const i0 = Math.max(0, Math.floor((c.pos.x - R - 1.2 - x0) * k)), i1 = Math.min(nx - 1, Math.ceil((c.pos.x + R + 1.2 - x0) * k)), j0 = Math.max(0, Math.floor((c.pos.z - R - 1.2 - z0) * k)), j1 = Math.min(ny - 1, Math.ceil((c.pos.z + R + 1.2 - z0) * k))
    for (let j = j0; j <= j1; j++) { for (let i = i0; i <= i1; i++) { const n = j * nx + i, x = x0 + (i + 0.5) / k, z = z0 + (j + 0.5) / k; let d = base[n]; for (const [cx, cz, hx, hz] of list) { const ax = Math.abs(x - cx) - hx, az = Math.abs(z - cz) - hz; d = Math.min(d, ax > 0 && az > 0 ? Math.sqrt(ax * ax + az * az) : Math.max(ax, az)) } data[(c.floor * ny * nx + n) * 4] = near(d) } }
    if (j1 >= j0) this.send(c.floor * ny + j0, j1 - j0 + 1)
  }
  /** How much of a round lamp can be seen from a place, 0..1, looking only at walls. */
  private sees(w: Distance, x: number, z: number, lx: number, lz: number, size = 0.25) {
    const dx = lx - x, dz = lz - z, D = Math.hypot(dx, dz); if (D < 0.4) return 1; const ux = dx / D, uz = dz / D; let t = 0.1, r = 1
    for (let i = 0; i < 40 && t < D - 0.25; i++) { const d = w.at(x + ux * t, z + uz * t); r = Math.min(r, d / (0.04 + size * t / D)); if (r <= 0.02) return 0; t += Math.max(0.12, d) }
    return r
  }
  // ---- which lamps shine on which cell ----
  /** Each place is lit by the few lamps that matter most there. Where the next cell has chosen others, a lamp fades out towards it and the soft light takes over, so nobody sees the seam. */
  private choose(dark: boolean) {
    const { p, cols, rows, lists, edge, per, data, nx, listRow } = this, C = p.cell, S = p.lattices.length, want: Int16Array[] = new Array(cols * rows * S), none = new Int16Array(0), open = new Uint8Array(cols * rows * S), plain = per < 3 // without shadows a lamp has to fade before the next cell that does not see it
    for (let f = 0; f < S; f++) {
      const L = p.lattices[f], lamps = p.lamps.map((l, i) => ({ l, i })).filter(({ l }) => l.floor === f && (dark ? l.backup || l.always : !l.backup))
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        const id = (f * rows + r) * cols + c; want[id] = none; if (!per || !lamps.length) continue
        const pts: [number, number][] = []; for (let b = 0; b < 3; b++) for (let a = 0; a < 3; a++) { const i = c * 3 + a, j = r * 3 + b, k = L.kind[j * L.N + i]; if (k > SOLID && L.xs[i + 1] - L.xs[i] > 1e-6 && L.zs[j + 1] - L.zs[j] > 1e-6) pts.push([(L.xs[i] + L.xs[i + 1]) / 2, (L.zs[j] + L.zs[j + 1]) / 2]) }
        if (!pts.length) continue; open[id] = 1; const mx = L.xs[c * 3] + C / 2, mz = L.zs[r * 3] + C / 2, got: [number, number][] = []
        for (const { l, i } of lamps) { if (plain && l.room >= 0 && (L.room[(r * 3 + 1) * L.N + c * 3 + 1] ?? -1) >= 0 && L.room[(r * 3 + 1) * L.N + c * 3 + 1] !== l.room) continue; const dx = Math.max(0, Math.abs(l.pos.x - mx) - C / 2), dz = Math.max(0, Math.abs(l.pos.z - mz) - C / 2), d2 = dx * dx + dz * dz; if (d2 > l.range * l.range) continue; let v = 0; for (const [x, z] of pts) { v = Math.max(v, this.sees(this.wall[f], x, z, l.pos.x, l.pos.z)); if (v > 0.9) break } const e = l.power * v * (1 - (d2 / (l.range * l.range)) ** 2) ** 2 / (d2 + 2); if (e > 0.004) got.push([e, i]) }
        got.sort((a, b) => b[0] - a[0]); want[id] = Int16Array.from(got, (q) => q[1]); for (let n = 0; n < Math.min(per, got.length); n++) lists[id * 4 + n] = got[n][1]
      }
    }
    // A lamp keeps its strength at a corner of a cell only if every cell that meets there has chosen it or does not want it.
    const at = (f: number, r: number, c: number) => (f * rows + r) * cols + c, chosen = (id: number, l: number) => { for (let n = 0; n < per; n++) if (lists[id * 4 + n] === l) return true; return false }
    for (let f = 0; f < S; f++) for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const id = at(f, r, c); for (let n = 0; n < per; n++) { const l = lists[id * 4 + n]; if (l < 0) break; let bits = 0; for (let k = 0; k < 4; k++) { const sx = k & 1 ? 1 : -1, sz = k & 2 ? 1 : -1; let ok = true; for (const [a, b] of [[sx, 0], [0, sz], [sx, sz]]) { const cc = c + a, rr = r + b; if (cc < 0 || rr < 0 || cc >= cols || rr >= rows) continue; const o = at(f, rr, cc); if ((plain ? open[o] : want[o].includes(l)) && !chosen(o, l)) { ok = false; break } } if (ok) bits |= 1 << k } edge[id * 4 + n] = bits } }
    for (let i = 0; i < cols * rows * S; i++) for (let n = 0; n < 4; n++) { const o = (listRow * nx + i * 3) * 4 + n; data[o] = half(lists[i * 4 + n] + 1); data[o + 4] = half(edge[i * 4 + n]) }
  }
  /** How much of a lamp the shader draws at a place itself, 0..1. */
  private share(id: number, li: number, u: number, v: number) { for (let n = 0; n < 4; n++) if (this.lists[id * 4 + n] === li) { const b = this.edge[id * 4 + n]; return ((b & 1) * (1 - u) + ((b >> 1) & 1) * u) * (1 - v) + (((b >> 2) & 1) * (1 - u) + ((b >> 3) & 1) * u) * v } return 0 }
  // ---- sun through windows ----
  private sunlit!: Float32Array
  /** Follows the sun through every window: notes which cells it touches, and how much light falls on which part of the floor. */
  private sunbeams() {
    const { p, cols, rows, data, nx, listRow, lampRow } = this, sun = p.sun, C = p.cell; if (!sun || !p.suns.length) return; const d = sun.dir, S = p.lattices.length, cells = cols * rows * S, touch = new Map<number, number[]>(), F = this.sunlit = new Float32Array(cols * rows * S * 16), step = 0.14
    p.suns.forEach((q, i) => {
      const w = this.wall[q.floor], y0 = p.y0 + q.floor * p.rise, face = Math.abs(q.alongX ? d.z : d.x), nu = Math.max(3, Math.round(q.half * 2 / step)), nv = Math.max(3, Math.round((q.y1 - q.y0) / step)), flux = face * (q.half * 2 / nu) * ((q.y1 - q.y0) / nv) * 0.8, run = Math.hypot(d.x, d.z)
      for (let a = 0; a < nu; a++) for (let b = 0; b < nv; b++) {
        const u = -q.half + (a + 0.5) / nu * q.half * 2, y = q.y0 + (b + 0.5) / nv * (q.y1 - q.y0), x = q.x + (q.alongX ? u : 0), z = q.z + (q.alongX ? 0 : u), T = (y - y0) / d.y, from = q.thick * 0.5 / Math.max(0.2, face); let t = 0, id = -1, stop = false
        for (; t < T; t += 0.2 / run) { const px = x - d.x * t, pz = z - d.z * t, c = Math.floor((px - this.x0) / C), r = Math.floor((pz - this.z0) / C); if (c < 0 || r < 0 || c >= cols || r >= rows) break; id = (q.floor * rows + r) * cols + c; const l = touch.get(id); if (!l) touch.set(id, [i]); else if (!l.includes(i)) l.push(i); if (t > from + 0.25 && w.at(px, pz) < 0.02) { stop = true; break } }
        if (id < 0 || stop) t = Math.max(0, t - 0.3 / run); else t = T; const px = x - d.x * t, pz = z - d.z * t, c = Math.floor((px - this.x0) / C * 4), r = Math.floor((pz - this.z0) / C * 4); if (c >= 0 && r >= 0 && c < cols * 4 && r < rows * 4) F[(q.floor * rows * 4 + r) * cols * 4 + c] += flux / (C * C / 16) * (stop ? 0.6 : 1)
      }
      const o = (lampRow * nx + (p.lamps.length + i) * 2) * 4; data[o] = half(q.x); data[o + 1] = half(q.z); data[o + 2] = half(q.y0); data[o + 3] = half(q.y1); data[o + 4] = half(q.alongX ? q.half : -q.half); data[o + 5] = half(q.top === 'arch' ? 1 : q.top === 'point' ? 2 : 0); data[o + 6] = half(q.bars); data[o + 7] = half(q.thick)
    })
    for (const [id, l] of touch) if (id < cells) for (let n = 0; n < Math.min(4, l.length); n++) data[(listRow * nx + id * 3 + 2) * 4 + n] = half(p.lamps.length + l[n] + 1)
  }
  /** The lists of lamps while there is power, and while red lamps burn in place of the others: every place has its full number of them either way. */ private lit!: Uint16Array; private out: Uint16Array | null = null; private isOut = false
  private swap(out: boolean) {
    if (!this.out || out === this.isOut) return; this.isOut = out; const from = out ? this.out : this.lit, at = this.listRow * this.nx * 4, n = this.lists.length / 4
    for (let i = 0; i < n; i++) for (let k = 0; k < 8; k++) this.data[at + i * 12 + k] = from[i * 12 + k]
    this.send(this.listRow, this.lampRow - this.listRow); const t = this.soft; if (t && this.dark) { t.image.data = out ? this.dark : this.less ?? this.day; t.needsUpdate = true }
  }
  /** What the lamps of each room give, all told. */
  private burning() { const n = new Float32Array(this.p.outside.length); for (const l of this.p.lamps) if (l.room >= 0 && !l.backup && l.on) n[l.room] += Math.max(0, l.power); return n }
  private of!: Int16Array; private own!: Float32Array; private full!: Float32Array; /** How much of its soft light each room has now. */ private left!: Float32Array; private less?: Uint16Array<ArrayBuffer>; private wait = 0
  /** A room whose lamps go out loses what they had thrown from wall to wall as well, or it would stay as bright as by day. */
  private dim(time: number) {
    if (this.isOut || time < this.wait) return; const now = this.burning(), { left, own, full, of, grid } = this; let any = false
    for (let r = 0; r < left.length; r++) { const k = full[r] > 0 ? Math.round(Math.min(1.5, now[r] / full[r]) * 16) / 16 : 1, v = 1 - own[r] * (1 - k); if (Math.abs(v - left[r]) > 0.02) { left[r] = v; any = true } } if (!any) return
    this.wait = time + 0.12; const to = this.less ??= this.day.slice(), [vx, vy, vz] = this.nv; for (let c = 0; c < 3; c++) for (let y = -1; y <= vy; y++) { const from = clamp(y, 0, vy - 1) * vz * vx, at = (c * (vy + 2) + y + 1) * vz * vx * 4; for (let i = 0; i < vx * vz; i++) { const k = left[of[from + i]], a = (from + i) * 12 + c * 4, b = at + i * 4; for (let q = 0; q < 4; q++) to[b + q] = half(grid[a + q] * k) } }
    this.soft.image.data = to; this.soft.needsUpdate = true
  }
  /** How strong the soft light is. */
  strength(power: number) { return this.isOut ? clamp(1.25 - power * 1.7) : power }
  /** Uploads rows of the plan. */
  private send(row: number, rows: number) { if (!this.map) return; const n = this.nx * 4; if (this.sent) this.map.addUpdateRange(row * n, rows * n); this.map.needsUpdate = true }
  private over = 0
  /** One more plan below the lamps, there from the first time that somebody looks from above: how high everything may stand and how bright it is, before and after a change, a byte each (cut.ts). In a picture of its own it would be one too many for the ground of a land: see Hook.corners. Each eye that looks from above has one: nth counts from the last. */
  cut(D: Uint8Array, nth: number) {
    const { nx, ny, map } = this, n = nx * ny * 4; while (this.over <= nth) { const own = this.data.length - n * this.over, d = new Uint16Array(this.data.length + n); d.set(this.data.subarray(0, own)); d.set(this.data.subarray(own), own + n); this.data = map.image.data = d; map.image.height += ny; map.clearUpdateRanges(); this.over++; this.sent = false }
    const at = this.data.length - n * (nth + 1); for (let i = 0; i < n; i++) this.data[at + i] = half(D[i] / 255); this.send(at / nx / 4, ny)
  }
  /** How dark it is outside. */ night = 1
  private was = 1; private shaky = -1
  /** @internal Writes the lamps again after they have changed. While the power falls or comes back every lamp stutters on its own. */
  lampData(power = 1, time = 0) {
    this.swap(power < 0.45)
    if (power !== this.was) { if (Math.abs(power - this.was) > 1e-4) this.shaky = time + 0.3; this.was = power } const shaky = time < this.shaky && power < 1; this.p.lamps.forEach((l, i) => { l.live = l.always ? 1 : l.backup ? clamp(1 - power * 1.7) : power * (shaky && Math.abs(Math.sin(Math.floor(time * 17 + i * 3.7) * 12.9 + i * 78.2) * 43758.5) % 1 < 0.42 ? 0.12 : 1); if (l.flicker >= 0.9 && dice(Math.floor(time * 1.3 + i * 3.3), i) < 0.4 && dice(Math.floor(time * 19), i + 7) < 0.5) l.live *= 0.07 })
    this.dim(time); const { p, data, nx, lampRow } = this; let same = this.seen.length === p.lamps.length * 4
    p.lamps.forEach((l, i) => { const v = l.on ? Math.max(0, l.power) * l.live * 14 * (l.outside ? Math.round(this.night * 32) / 32 : 1) : 0, o = i * 4; if (this.seen[o] !== v || this.seen[o + 1] !== l.color.r || this.seen[o + 2] !== l.color.g || this.seen[o + 3] !== l.color.b) { same = false; this.seen[o] = v; this.seen[o + 1] = l.color.r; this.seen[o + 2] = l.color.g; this.seen[o + 3] = l.color.b } })
    if (same) return; const o = lampRow * nx * 4
    p.lamps.forEach((l, i) => { const v = this.seen[i * 4], a = o + i * 8; data[a] = half(l.pos.x); data[a + 1] = half(l.pos.y); data[a + 2] = half(l.pos.z); data[a + 3] = half(l.down ? -l.range - 32 * l.hood : l.range); data[a + 4] = half(l.color.r * v); data[a + 5] = half(l.color.g * v); data[a + 6] = half(l.color.b * v); data[a + 7] = half(Math.round(l.flicker >= 0.9 ? 0 : clamp(l.flicker) * 9) + clamp(l.size / 2, 0.02, 0.98)) })
    this.send(lampRow, Math.max(1, Math.ceil((p.lamps.length + p.suns.length) * 2 / nx)))
  }
  // ---- light that has bounced ----
  /** How finely it is worked out, and where. */
  private measure(q: Quality) {
    const { p, cols, rows } = this, { cell } = p, S = p.lattices.length, want = q.name === 'low' ? 14000 : q.name === 'medium' ? 26000 : 60000
    let per = cell >= 3 ? 4 : cell >= 2 ? 2 : 1; const up = Math.max(2, Math.round(p.rise / 1.25)); while (per > 1 && cols * rows * per * per * up * S > want) per >>= 1
    this.nv = [cols * per, up * S, rows * per]; this.box.min.set(this.x0, p.y0, this.z0); this.box.max.set(this.x0 + cols * cell, p.y0 + p.rise * S, this.z0 + rows * cell); this.res.set(...this.nv)
  }
  /** The same place in the same light needs no second look. */
  private baked(q: Quality, out: boolean) {
    const { p } = this, c = (x: Color) => [x.r, x.g, x.b]
    const all = [q.name === 'low' ? 10 : 14, +out, p.cell, p.tall, p.rise, p.y0, p.much, p.lift, this.x0, this.z0, ...this.nv, ...c(p.fill), ...(p.sun ? c(p.sun.color) : []), ...p.talls, ...p.outside.map(Number), ...p.colors.flatMap((r) => r.flatMap(c)), ...p.lamps.flatMap((l) => [l.pos.x, l.pos.y, l.pos.z, ...c(l.color), l.power, l.range, l.hood, l.floor, +l.on + 2 * +l.backup + 4 * +l.always + 8 * +l.down]), ...p.panes.flatMap((a) => [a.pos.x, a.pos.y, a.pos.z, ...a.n, a.area, ...c(a.color), a.floor])]
    return known.get(nameOf(all, this.lists, this.edge, this.sunlit ?? [], ...this.wall.map((w) => w.d), ...p.lattices.flatMap((L) => [L.kind, L.room, L.xs, L.zs, [L.thick]])), () => { const { grid, of, own } = this.bake(q, out); return { grid, soft: this.pack(grid), of, own } })
  }
  private bake(q: Quality, out: boolean) {
    const { p, cols, rows, wall } = this, cell = p.cell, S = p.lattices.length, [vx, vy, vz] = this.nv, per = vx / cols, up = vy / S, s = cell / per, sy = p.rise / up, n = vx * vy * vz, id = (x: number, y: number, z: number) => (y * vz + z) * vx + x
    const ok = new Uint8Array(n), rid = new Int16Array(n), F = new Float32Array(n * 12), U = new Float32Array(n * 12), X = (x: number) => this.x0 + (x + 0.5) * s, Z = (z: number) => this.z0 + (z + 0.5) * s, Y = (y: number) => p.y0 + (y + 0.5) * sy, add = (A: Float32Array, i: number, E: number, c: Color, dx: number, dy: number, dz: number) => { const e = E * 0.25, o = i * 12; for (let k = 0; k < 3; k++) { const v = e * (k ? k > 1 ? c.b : c.g : c.r), a = o + k * 4; A[a] += v; A[a + 1] += v * dx; A[a + 2] += v * dy; A[a + 3] += v * dz } }
    for (let f = 0; f < S; f++) for (let z = 0; z < vz; z++) for (let x = 0; x < vx; x++) { const L = p.lattices[f], px = X(x), pz = Z(z), i = Math.floor(x / per), j = Math.floor(z / per), a = px - (L.xs[i * 3] + cell / 2), b = pz - (L.zs[j * 3] + cell / 2), t = L.thick / 2, part = (j * 3 + (b < -t ? 0 : b > t ? 2 : 1)) * L.N + i * 3 + (a < -t ? 0 : a > t ? 2 : 1); if (L.kind[part] > SOLID) for (let y = 0; y < up; y++) { const v = id(x, f * up + y, z); ok[v] = 1; rid[v] = Math.max(0, L.room[part]) } }
    // Straight from the lamps. F is all of it, for bouncing; U only what the shader does not draw itself.
    for (const [li, l] of p.lamps.entries()) {
      if (!l.on || (out ? !l.backup && !l.always : l.backup)) continue; const w = wall[l.floor], P = l.power * 14, R = l.range * 1.15, x0 = Math.max(0, Math.floor((l.pos.x - R - this.x0) / s)), x1 = Math.min(vx - 1, Math.ceil((l.pos.x + R - this.x0) / s)), z0 = Math.max(0, Math.floor((l.pos.z - R - this.z0) / s)), z1 = Math.min(vz - 1, Math.ceil((l.pos.z + R - this.z0) / s))
      for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
        const px = X(x), pz = Z(z), dx = l.pos.x - px, dz = l.pos.z - pz, h2 = dx * dx + dz * dz; if (h2 > R * R || !ok[id(x, l.floor * up, z)]) continue
        const v = this.sees(w, px, pz, l.pos.x, l.pos.z, 0.5); if (v <= 0) continue; const rest = 1 - this.share((l.floor * rows + Math.floor(z / per)) * cols + Math.floor(x / per), li, (x % per + 0.5) / per, (z % per + 0.5) / per)
        for (let y = 0; y < up; y++) { const dy = l.pos.y - Y(l.floor * up + y), d2 = h2 + dy * dy, d = Math.sqrt(d2), win = 1 - (d2 / (R * R)) ** 2; if (win <= 0) continue; const uy = dy / d, E = P * win * win / (d2 + 1) * v * (l.down ? shine(uy, l.hood) : 1), i = id(x, l.floor * up + y, z); if (E < 1e-4) continue; add(F, i, E, l.color, dx / d, uy, dz / d); if (rest > 0) add(U, i, E * rest / p.much, l.color, dx / d, uy, dz / d) }
      }
    }
    const own = new Float32Array(p.outside.length), sums = () => { const s = new Float32Array(own.length); for (let i = 0; i < n; i++) if (ok[i]) { const o = i * 12; s[rid[i]] += F[o] * 0.3 + F[o + 4] * 0.55 + F[o + 8] * 0.15 } return s }, lamps = sums()
    for (const a of p.panes) {
      const w = wall[a.floor], R = 14, x0 = Math.max(0, Math.floor((a.pos.x - R - this.x0) / s)), x1 = Math.min(vx - 1, Math.ceil((a.pos.x + R - this.x0) / s)), z0 = Math.max(0, Math.floor((a.pos.z - R - this.z0) / s)), z1 = Math.min(vz - 1, Math.ceil((a.pos.z + R - this.z0) / s))
      for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) { const px = X(x), pz = Z(z), dx = a.pos.x - px, dz = a.pos.z - pz, face = -(dx * a.n[0] + dz * a.n[2]); if (face <= 0 || !ok[id(x, a.floor * up, z)]) continue; const v = this.sees(w, px, pz, a.pos.x + a.n[0] * 0.3, a.pos.z + a.n[2] * 0.3, 0.8); if (v <= 0) continue
        for (let y = 0; y < up; y++) { const dy = a.pos.y - Y(a.floor * up + y), d2 = dx * dx + dy * dy + dz * dz, d = Math.sqrt(d2), E = a.area * (face / d) ** 2 / (d2 + a.area / 3.14) * v, i = id(x, a.floor * up + y, z); add(F, i, E, a.color, dx / d, dy / d, dz / d); add(U, i, E, a.color, dx / d, dy / d, dz / d) } }
    }
    { const all = sums(); if (this.sunlit && p.sun) { const [vol, sun] = [s * s * sy, p.sun.color.r * 0.3 + p.sun.color.g * 0.55 + p.sun.color.b * 0.15], each = cell * cell / 16; for (let f = 0; f < S; f++) for (let r = 0; r < rows * 4; r++) for (let c = 0; c < cols * 4; c++) { const q = this.sunlit[(f * rows * 4 + r) * cols * 4 + c]; if (q > 0) all[rid[id(clamp(Math.floor((c + 0.5) / 4 * per), 0, vx - 1), f * up, clamp(Math.floor((r + 0.5) / 4 * per), 0, vz - 1))]] += q * sun * each / vol * 0.25 } } own.forEach((_, r) => { own[r] = all[r] > 0 ? lamps[r] / all[r] : 0 }) } // what of it the sun and the sky in the windows give stays when the lamps go out
    // Two bounces: every place looks around itself and sees how bright floor, walls and ceiling are.
    const RAYS = out ? 7 : q.name === 'low' ? 10 : 14 /* a few red lamps need less care */, dirs: number[] = [], rng = new Rng('bounce'), sets = 16; for (let k = 0; k < sets; k++) { const spin = rng.next() * 6.283, tilt = rng.next(); for (let i = 0; i < RAYS; i++) { const y = 1 - 2 * (i + tilt) / RAYS, r = Math.sqrt(Math.max(0, 1 - y * y)), a = spin + i * 2.39996; dirs.push(Math.cos(a) * r, y, Math.sin(a) * r) } }
    const col = new Float32Array(p.colors.flatMap((r) => r.flatMap((c) => [c.r, c.g, c.b]))), lit = this.sunlit, sc = p.sun ? [p.sun.color.r, p.sun.color.g, p.sun.color.b] : [0, 0, 0]
    let G = new Float32Array(n * 12), T = new Float32Array(n * 12)
    const lobe = (A: Float32Array, o: number, nx: number, ny: number, nz: number) => { const c = A[o]; return c <= 0 ? 0 : Math.max(0, c + 2 * (A[o + 1] * nx + A[o + 2] * ny + A[o + 3] * nz) * 0.85) }
    const gather = (src: Float32Array, out: Float32Array) => {
      out.fill(0)
      for (let f = 0; f < S; f++) {
        const w = wall[f], L = p.lattices[f], yLo = p.y0 + f * p.rise, roofed = (x: number, z: number) => { const i = Math.floor((x - this.x0) / cell), j = Math.floor((z - this.z0) / cell), a = x - this.x0 - (i + 0.5) * cell, b = z - this.z0 - (j + 0.5) * cell, t = L.thick / 2, q = (j * 3 + (b < -t ? 0 : b > t ? 2 : 1)) * L.N + i * 3 + (a < -t ? 0 : a > t ? 2 : 1); return L.kind[q] !== STAIRS && !(L.room[q] >= 0 && p.outside[L.room[q]]) }
        for (let y = 0; y < up; y++) for (let z = 0; z < vz; z++) for (let x = 0; x < vx; x++) {
          const i = id(x, f * up + y, z); if (!ok[i]) continue; const yHi = yLo + (p.talls[rid[i]] ?? p.tall), px = X(x), py = Math.min(Y(f * up + y), yHi - 0.1), pz = Z(z), set = ((x * 7 + z * 13 + y * 5) % sets) * RAYS * 3, o = i * 12
          for (let r = 0; r < RAYS; r++) {
            const dx = dirs[set + r * 3], dy = dirs[set + r * 3 + 1], dz = dirs[set + r * 3 + 2], run = Math.max(0.02, Math.hypot(dx, dz)), stop = dy < 0 ? (yLo - py) / dy : dy > 0 ? (yHi - py) / dy : 60; let t = 0.05, hit = 0
            for (let k = 0; k < 48; k++) { if (t >= stop) { t = stop; hit = dy < 0 ? 1 : 3; break } const d = w.at(px + dx * t, pz + dz * t); if (d < 0.06) { hit = 2; break } t += Math.max(0.12, d) / run }
            if (!hit) continue; const hx = px + dx * t, hz = pz + dz * t; let e0: number, e1: number, e2: number
            if (hit === 3 && !roofed(hx, hz)) continue
            {
              const back = Math.min(t, s * 0.5 / run), ix = clamp(Math.floor((hx - dx * back - this.x0) / s), 0, vx - 1), iz = clamp(Math.floor((hz - dz * back - this.z0) / s), 0, vz - 1), iy = hit === 1 ? f * up : hit === 3 ? f * up + up - 1 : f * up + clamp(Math.floor((py + dy * t - yLo) / sy), 0, up - 1), v = id(ix, iy, iz), j = v * 12, ny = hit === 1 ? 1 : hit === 3 ? -1 : 0, nx = hit === 2 ? Math.abs(dx) > Math.abs(dz) ? -Math.sign(dx) : 0 : 0, nz = hit === 2 ? Math.abs(dx) > Math.abs(dz) ? 0 : -Math.sign(dz) : 0, c = rid[v] * 9 + (hit - 1) * 3
              e0 = lobe(src, j, nx, ny, nz) * col[c] / 3.1416; e1 = lobe(src, j + 4, nx, ny, nz) * col[c + 1] / 3.1416; e2 = lobe(src, j + 8, nx, ny, nz) * col[c + 2] / 3.1416
              if (lit && hit === 1) { const q = lit[(f * rows * 4 + clamp(Math.floor((hz - this.z0) / cell * 4), 0, rows * 4 - 1)) * cols * 4 + clamp(Math.floor((hx - this.x0) / cell * 4), 0, cols * 4 - 1)] / 3.1416; if (q > 0) { e0 += q * sc[0] * col[c]; e1 += q * sc[1] * col[c + 1]; e2 += q * sc[2] * col[c + 2] } }
            }
            const m = 12.566 / RAYS * 0.25; e0 *= m; e1 *= m; e2 *= m; out[o] += e0; out[o + 1] += e0 * dx; out[o + 2] += e0 * dy; out[o + 3] += e0 * dz; out[o + 4] += e1; out[o + 5] += e1 * dx; out[o + 6] += e1 * dy; out[o + 7] += e1 * dz; out[o + 8] += e2; out[o + 9] += e2 * dx; out[o + 10] += e2 * dy; out[o + 11] += e2 * dz
          }
        }
      }
      // Neighbours that no wall separates share what they saw; that takes the noise out.
      for (let pass = 0; pass < 2; pass++) { const from = pass ? T : out, to = pass ? out : T; to.fill(0); for (let y = 0; y < vy; y++) { const w = wall[Math.floor(y / up)]; for (let z = 0; z < vz; z++) for (let x = 0; x < vx; x++) { const i = id(x, y, z); if (!ok[i]) continue; let sum = 2; for (let c = 0; c < 12; c++) to[i * 12 + c] = from[i * 12 + c] * 2; const px = X(x), pz = Z(z); const mix = (j: number, wt: number) => { if (!ok[j]) return; for (let c = 0; c < 12; c++) to[i * 12 + c] += from[j * 12 + c] * wt; sum += wt }
        if (x > 0 && w.at(px - s / 2, pz) > 0.03) mix(i - 1, 1); if (x < vx - 1 && w.at(px + s / 2, pz) > 0.03) mix(i + 1, 1); if (z > 0 && w.at(px, pz - s / 2) > 0.03) mix(i - vx, 1); if (z < vz - 1 && w.at(px, pz + s / 2) > 0.03) mix(i + vx, 1); if (y % up > 0) mix(i - vx * vz, 0.6); if (y % up < up - 1) mix(i + vx * vz, 0.6); for (let c = 0; c < 12; c++) to[i * 12 + c] /= sum } } }
    }
    gather(F, G); const both = F; for (let i = 0; i < both.length; i++) both[i] += G[i]; if (!out) gather(both, G)
    // The darkest corners of a room get a share of what the whole room has, a little cooler than its lamps.
    const mean = new Float32Array(p.outside.length * 4); for (let i = 0; i < n; i++) if (ok[i]) { const m = rid[i] * 4, o = i * 12; mean[m] += both[o]; mean[m + 1] += both[o + 4]; mean[m + 2] += both[o + 8]; mean[m + 3]++ }
    const cool = [0.75, 1, 1.3]; for (let i = 0; i < n; i++) if (ok[i] && !p.outside[rid[i]]) { const m = rid[i] * 4, o = i * 12, k = 1 / Math.max(1, mean[m + 3]), all = (mean[m] * 0.3 + mean[m + 1] * 0.55 + mean[m + 2] * 0.15) * k, here = both[o] * 0.3 + both[o + 4] * 0.55 + both[o + 8] * 0.15, add = p.lift * Math.exp(-here / Math.max(1e-6, all * 0.6)); if (all > 0) for (let c = 0; c < 3; c++) U[o + c * 4] += (mean[m + c] * k * 0.6 + all * 0.4 * cool[c]) * add }
    for (let i = 0; i < n; i++) if (ok[i]) for (let c = 0; c < 3; c++) { const o = i * 12 + c * 4; U[o] += G[o] + (p.outside[rid[i]] ? 0 : (c ? c > 1 ? p.fill.b : p.fill.g : p.fill.r) * 0.3); U[o + 1] += G[o + 1]; U[o + 2] += G[o + 2] + U[o] * 0.04; U[o + 3] += G[o + 3] }
    // Places inside walls take the light of the open place beside them, so that nothing dark bleeds out of a wall.
    for (let pass = 0; pass < 2; pass++) { const was = ok.slice(); for (let y = 0; y < vy; y++) for (let z = 0; z < vz; z++) for (let x = 0; x < vx; x++) { const i = id(x, y, z); if (was[i]) continue; let sum = 0; const take = (j: number) => { for (let c = 0; c < 12; c++) U[i * 12 + c] += U[j * 12 + c]; if (!sum++) rid[i] = rid[j] }; if (x > 0 && was[i - 1]) take(i - 1); if (x < vx - 1 && was[i + 1]) take(i + 1); if (z > 0 && was[i - vx]) take(i - vx); if (z < vz - 1 && was[i + vx]) take(i + vx); if (!sum) for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) if (x + a >= 0 && x + a < vx && z + b >= 0 && z + b < vz && was[i + a + b * vx]) take(i + a + b * vx); if (sum) { for (let c = 0; c < 12; c++) U[i * 12 + c] /= sum; ok[i] = 1 } } }
    return { grid: U, of: rid, own }
  }
  /** The soft light as the shader wants it, with power and without. */ private day!: Uint16Array<ArrayBuffer>; private dark: Uint16Array<ArrayBuffer> | null = null
  private pack(U: Float32Array) {
    const [vx, vy, vz] = this.nv, D = 3 * (vy + 2), out = new Uint16Array(vx * vz * D * 4)
    for (let c = 0; c < 3; c++) for (let y = -1; y <= vy; y++) { const from = clamp(y, 0, vy - 1) * vz * vx, to = (c * (vy + 2) + y + 1) * vz * vx * 4; for (let i = 0; i < vx * vz; i++) { const a = (from + i) * 12 + c * 4, b = to + i * 4; out[b] = half(U[a]); out[b + 1] = half(U[a + 1]); out[b + 2] = half(U[a + 2]); out[b + 3] = half(U[a + 3]) } }
    return out
  }
  /** Average brightness of the bounced light at a place. */
  glow(x: number, y: number, z: number) { const [vx, vy, vz] = this.nv, p = this.p, i = (clamp(Math.floor((y - p.y0) / (p.rise * p.lattices.length) * vy), 0, vy - 1) * vz + clamp(Math.floor((z - this.box.min.z) / (this.box.max.z - this.box.min.z) * vz), 0, vz - 1)) * vx + clamp(Math.floor((x - this.box.min.x) / (this.box.max.x - this.box.min.x) * vx), 0, vx - 1), U = this.grid; return U[i * 12] * 0.3 + U[i * 12 + 4] * 0.55 + U[i * 12 + 8] * 0.15 }
  /** Puts this level's light into the shaders. */
  use(reflections: number) {
    const p = this.p, G = LV; G.softMap.value = this.soft; G.softLo.value.copy(this.box.min); G.softHi.value.copy(this.box.max); G.softSize.value.copy(this.res)
    G.planMap.value = this.map; G.box.value.set(this.x0, this.z0, this.k, p.y0); G.grid.value.set(this.nx, this.ny, p.lattices.length, p.rise); G.data.value.set(this.listRow, this.cols, this.rows, p.cell); G.much.value.set(1, 1, this.per, p.tall); G.more.value.set(this.per > 3 ? 14 : this.per > 2 ? 8 : 0, 0, Math.max(0.01, reflections), p.closed ? -1 : 1); const s = p.suns.length ? p.sun : null; if (s) { G.sun.value.set(s.dir.x, s.dir.y, s.dir.z, 1); G.sunColor.value.copy(s.color) } else G.sun.value.w = 0
  }
  dispose() { this.map.dispose(); this.soft.dispose() }
}
