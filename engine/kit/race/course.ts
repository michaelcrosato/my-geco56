// A way without a road: gates in order on water, snow, grass or in the air, and a smooth line through them for whoever the computer steers. It goes round what stands
// in the way, and answers the same questions as a track, so that a race runs on either.
import { Object3D, Vector3 } from 'three'
import type { Game } from '../../game'
import { check, fail, warn } from '../../core/errors'
import { clamp, lerp, toVec, yawOf, type Place } from '../../core/math'
import { GROUPS } from '../../physics/physics'
import { climb, project, spot, type Track, type TrackNear, type TrackSpot } from '../../world/track'
import { Furniture } from '../../world/track/furniture'
import { blur, curve, even, type Line, type XYZ } from '../../world/track/line'
import { STYLES } from '../../world/track/style'
import { t } from '../../ui/lines'

export interface GateOptions {
  /** Its middle: [x, z] rests on the ground or the water, [x, y, z] hangs in the air. */
  at: Place
  /** Metres from post to post. Default: the width of the race. */
  width?: number
  /** Which way it is gone through, in radians: 0 is along +Z. Default: from the gate before it to the one after it. */
  yaw?: number
}
/** One gate of a course. */
export interface Gate {
  /** Its number, from 0 at the start line. */ i: number
  /** Its middle. */ pos: Vector3
  /** Which way it is gone through. */ yaw: number; dir: Vector3; right: Vector3
  width: number
  /** Where along the way round it lies, 0..1. */ t: number
}
/** What the way leads over. */
export type Ground = 'water' | 'ground' | 'air'

/** Metres between two samples, between two places looked at beside the line, and the furthest looked at. */
const STEP = 2, LOOK = 2.5, FAR = 30, NO_TURN = { x: 0, y: 0, z: 0, w: 1 }
/** Height of the water at a place, if there is any. */
const sea = (g: Game) => (x: number, z: number): number => g.water?.height?.(x, z) ?? -Infinity

/** What a race, its drivers and its cameras ask of the way it follows: a track answers all of it, and so does a course. */
export type Way = Pick<Track, 'line' | 'best' | 'bend' | 'length' | 'closed' | 'at' | 'along' | 'widthAt' | 'nearest' | 'grid' | 'outline' | 'title' | 'limit' | 'floor' | 'level' | 'footing' | 'behind' | 'signal' | 'covered' | 'tunnels' | 'crowds' | 'boxes' | 'dodges' | 'pads' | 'ramps' | 'zones' | 'gaps' | 'cuts' | 'cutAt' | 'width' | 'style' | 'styleName' | 'furniture'> & { /** How far apart the lanes of drivers lie, compared with a road. */ readonly lanes?: number }

export class Course implements Way {
  /** The gates, in the order in which they are passed. */ readonly gates: Gate[]
  /** Samples of the way, two metres apart: place, direction, bend, and how much room there is to both sides. */ line!: Line
  /** How hard the way bends at each sample. It is the quickest one already, so best is 0. */ bend!: Float64Array; best!: Float64Array
  readonly width: number; readonly closed: boolean; readonly ground: Ground
  // What a track may have and a course has not.
  readonly pads: any[] = []; readonly ramps: any[] = []; readonly cuts: any[] = []; readonly gaps: any[] = []; readonly zones: any[] = []; readonly dodges: any[] = []; readonly boxes: any[] = []; readonly tunnels: any[] = []; readonly crowds: Vector3[] = []
  /** Metres beside the way at which somebody is brought back. */ readonly limit = 130; floor = -60
  readonly root = new Object3D(); readonly styleName: 'beach' | 'space' | 'snow' | 'dirt'; private items?: Furniture; private size = 1.2; private long = 2; private stiff = 16; private via: XYZ[][]; private sure = false
  /** What it is called unless the race says something else. */ title = ''

  constructor(readonly g: Game, list: (Place | GateOptions)[], o: { width?: number; closed?: boolean }) {
    if (!Array.isArray(list) || list.length < 2) fail(`g.race → gates: ${Array.isArray(list) ? list.length : 'no'} gates are not enough.`, 'Give at least two places in the order in which they are passed, the first is the start line: gates: [[0, 40], [60, 80], [20, 120]].')
    const closed = this.closed = o.closed !== false, width = this.width = o.width ?? 14, all = list.map((x, i): GateOptions => { const own = !Array.isArray(x) && typeof (x as any)?.at === 'object', q = own ? check(x as GateOptions, 'GateOptions', `g.race → gates[${i}]`) : { at: x as Place }; if (!((q.width ?? width) >= 2)) fail(`g.race → gates[${i}]: width is ${q.width ?? width}.`, 'Metres from post to post, such as 14.'); return q })
    if (closed && list.length < 3) fail('g.race → gates: a ring needs at least three gates.', 'Add one, or say closed: false for a way from the first gate to the last.')
    // Over water, over ground, or through the air: where most of its gates are.
    const water = sea(g), land = (x: number, z: number) => g.terrainHeight?.(x, z) ?? g.groundAt(x, z), pos = all.map((q, i) => { const flat = Array.isArray(q.at) && q.at.length === 2, p = toVec(q.at, new Vector3(), land, `g.race → gates[${i}]`), w = water(p.x, p.z); if (flat && w > p.y) p.y = w; return { p, wet: w > land(p.x, p.z) + 0.3 && p.y < w + 3, high: !flat && p.y > Math.max(land(p.x, p.z), w) + 3 } })
    const most = (k: 'wet' | 'high') => pos.filter((q) => q[k]).length > pos.length / 2; this.ground = most('high') ? 'air' : most('wet') ? 'water' : 'ground'; const n = pos.length
    if (this.ground === 'water') { const level = pos.filter((q) => q.wet).map((q) => q.p.y).sort((a, b) => a - b)[0]; for (const q of pos) if (q.wet) q.p.y = level }
    this.gates = pos.map(({ p }, i) => {
      const a = pos[closed ? (i + n - 1) % n : Math.max(0, i - 1)].p, b = pos[closed ? (i + 1) % n : Math.min(n - 1, i + 1)].p; let dx = b.x - a.x, dz = b.z - a.z; if (closed || i > 0 && i < n - 1) { const u = unit(p.x - a.x, p.z - a.z), v = unit(b.x - p.x, b.z - p.z); dx = u[0] + v[0]; dz = u[1] + v[1]; if (Math.hypot(dx, dz) < 0.2) { dx = -u[1]; dz = u[0] } }
      const yaw = all[i].yaw ?? yawOf(dx, dz), dir = new Vector3(Math.sin(yaw), 0, Math.cos(yaw)); return { i, pos: p.clone(), yaw, dir, right: new Vector3(-dir.z, 0, dir.x), width: all[i].width ?? width, t: 0 }
    })
    for (let i = 1; i < n; i++) if (this.gates[i].pos.distanceTo(this.gates[i - 1].pos) < 6) warn(`g.race: gates ${i - 1} and ${i} stand ${this.gates[i].pos.distanceTo(this.gates[i - 1].pos).toFixed(1)} m apart.`, 'Give each a place of its own, 25 m from the last one or more.')
    this.styleName = this.ground === 'water' ? 'beach' : this.ground === 'air' ? 'space' : g.surfaceAt?.(pos[0].p.x, pos[0].p.z) === 'snow' ? 'snow' : 'dirt'; this.title = this.ground === 'water' ? t`Open Water` /* name of a race over the sea */ : this.ground === 'air' ? t`Open Sky` /* name of a race through the air */ : this.styleName === 'snow' ? t`White Run` /* name of a race over snow */ : t`Open Country` /* name of a race across the land */
    this.via = this.gates.map(() => []); this.lay(); this.floor = Math.min(...this.gates.map((q) => q.pos.y)) - 60; this.root.name = 'course'; g.scene.add(this.root)
  }
  /** Bends the way to those who go it: half their width and length, their top speed, and how fast they turn. */
  fit(size: number, long: number, speed: number, turn: number) { this.size = size; this.long = long; this.stiff = clamp(speed / turn, 6, 50); this.lay() }
  /** Plants make room for the gates, and for so many who line up. */
  tidy(n: number) {
    const land = (this.g as any).land; if (!land || this.ground === 'air') return; for (const q of this.gates) land.clear([q.pos.x, q.pos.z], q.width / 2 + 1.5); const a = this.gates[0], far = this.grid(n - 1).pos.distanceTo(a.pos) + 8; for (let m = 0; m < far; m += 6) land.clear([a.pos.x - a.dir.x * m, a.pos.z - a.dir.z * m], a.width / 2 + 1)
  }
  /** What stands or lies there for a race, in the style of the place. */
  get furniture() { if (!this.items) { this.items = new Furniture(this.g, this.style); this.root.add(this.items.root) } return this.items }
  get style() { return STYLES[this.styleName] } get length() { return this.line.length }

  // ---- the line ----
  /** A springy rod through all gates and round what the survey has found: straight where the field lines up, elsewhere bent as little as it can be. A good rider goes along it. */
  private lay() {
    const { gates, closed } = this, n = gates.length, pins: XYZ[] = [], put = (p: XYZ) => { pins.push({ x: p.x, y: p.y, z: p.z }) }
    const beside = (q: Gate, m: number): XYZ => ({ x: q.pos.x + q.dir.x * m, y: q.pos.y, z: q.pos.z + q.dir.z * m }), back = closed ? Math.min(34, gates[0].pos.distanceTo(gates[n - 1].pos) * 0.45) : 46
    if (!closed) { put(beside(gates[0], -back)); put(beside(gates[0], -back / 2)) } gates.forEach((q, i) => { put(q.pos); for (const v of this.via[i]) put(v); if (!closed && i === n - 1) put(beside(q, 40)) }); if (closed) { put(beside(gates[0], -back)); put(beside(gates[0], -back / 2)) }
    // Twice, because along the first rod its places lie closer together in one part than in another.
    let p = even(curve(pins, closed), closed, STEP); for (let turn = 0; turn < 2; turn++) p = even(rod(p, pins, closed, this.stiff / STEP), closed, STEP); this.measure(p)
  }
  /** Directions, bends, where each gate lies, and how much room there is beside the line. */
  private measure(p: XYZ[]) {
    const { gates, closed } = this, m = p.length, L: Line = { n: m, closed, step: 0, length: 0, x: new Float64Array(m), y: new Float64Array(m), z: new Float64Array(m), dx: new Float64Array(m), dz: new Float64Array(m), bend: new Float64Array(m), bank: new Float64Array(m), half: new Float64Array(m), rise: new Float64Array(m) }, w = (i: number) => closed ? (i + m) % m : clamp(i, 0, m - 1)
    p.forEach((q, i) => { L.x[i] = q.x; L.y[i] = q.y; L.z[i] = q.z }); for (let i = 0; i < (closed ? m : m - 1); i++) { const j = w(i + 1); L.length += Math.hypot(L.x[j] - L.x[i], L.z[j] - L.z[i]) } L.step = L.length / (closed ? m : m - 1)
    for (let i = 0; i < m; i++) { const a = w(i - 1), b = w(i + 1), dx = L.x[b] - L.x[a], dz = L.z[b] - L.z[a], d = Math.hypot(dx, dz) || 1; L.dx[i] = dx / d; L.dz[i] = dz / d; L.rise[i] = (L.y[b] - L.y[a]) / d }
    for (let i = 0; i < m; i++) { const a = w(i - 1), b = w(i + 1); L.bend[i] = Math.atan2(L.dx[a] * L.dz[b] - L.dz[a] * L.dx[b], L.dx[a] * L.dx[b] + L.dz[a] * L.dz[b]) / (2 * L.step) } blur(L.bend, closed, 3); this.line = L; this.bend = L.bend; this.best = new Float64Array(m)
    let at = 0; gates.forEach((q, i) => { let b = Infinity; const from = at; for (let k = from; k < m; k++) { const d = (L.x[k] - q.pos.x) ** 2 + (L.z[k] - q.pos.z) ** 2 + (L.y[k] - q.pos.y) ** 2; if (d < b) { b = d; at = k } if (b < q.width ** 2 && d > b + 900) break } if (i === 0 && closed) at = 0; project(L, q.pos, at, _n); q.t = i === 0 && closed ? 0 : _n.t })
    // Between two gates there is room to choose one's own way, at a gate only between its posts.
    for (let i = 0; i < m; i++) { let d = Infinity, wide = this.width; for (const q of gates) { let s = Math.abs(i / (closed ? m : m - 1) - q.t) * L.length; if (closed) s = Math.min(s, L.length - s); if (s < d) { d = s; wide = q.width / 2 - Math.abs((L.x[i] - q.pos.x) * q.right.x + (L.z[i] - q.pos.z) * q.right.z) * +(s < 5) } } L.half[i] = wide + Math.min(18, Math.max(0, d - 2)) }
  }

  // ---- what stands in the way ----
  /** Can one of them be here? On water where it is deep enough, on land where it is neither deep nor steep, and nowhere inside something solid. */
  private open(x: number, y: number, z: number, more = 0): boolean {
    const { g, ground } = this, r = ground === 'ground' ? Math.min(this.size + 0.6 + more, 0.8 + more * 0.5) : this.size + 0.6 + more, W = g.physics.world, T = g.terrainHeight, water = sea(g); let at = y
    if (ground === 'water') { if (T && water(x, z) - Math.max(T(x, z), T(x + r, z), T(x - r, z), T(x, z + r), T(x, z - r)) < 0.5) return false; at = y + 0.7 }
    else if (ground === 'ground') { const h = T ? T(x, z) : W ? g.physics.ground(x, z, y + 1)?.y ?? -Infinity : y; /* Without a landscape the floor is where the gates stand: neither the top of a wall nor a pit. */ if (water(x, z) > h + 0.7 || !T && h < y - 1.2) return false; if (T && Math.max(Math.abs(T(x + 1.5, z) - T(x - 1.5, z)), Math.abs(T(x, z + 1.5) - T(x, z - 1.5))) > 3.4) return false; at = h + r + 0.15 /* just over the floor */ }
    else if ((T?.(x, z) ?? -Infinity) > y - 3 - more) return false; if (!W) return true
    let free = true; W.intersectionsWithShape({ x, y: at, z }, NO_TURN, new g.physics.R.Ball(r), (c) => { const e = g.physics.owners.get(c.handle); if (e && (e.body?.kind !== 'static' || e.is('gate'))) return true; free = false; return false }, g.physics.R.QueryFilterFlags.EXCLUDE_SENSORS, GROUPS.thickQuery); return free
  }
  private clear(a: XYZ, b: XYZ, more = 0) { const d = Math.hypot(b.x - a.x, b.z - a.z), n = Math.ceil(d / 2); for (let k = 0; k <= n; k++) if (!this.open(lerp(a.x, b.x, k / (n || 1)), lerp(a.y, b.y, k / (n || 1)), lerp(a.z, b.z, k / (n || 1)), more)) return false; return true }
  /**
   * Looks once at what the game has put there: where the line runs into something it is led round, and everywhere it is noted how much room there is beside it.
   * Before the first step of a race, when everything stands.
   */
  survey() {
    if (this.sure) return; this.sure = true; const { gates, closed } = this, n = gates.length; this.g.physics.flush()
    for (let turn = 0; turn < 3; turn++) {
      const L = this.line, bad = new Set<number>(); for (let i = 0; i < L.n; i++) if (!this.open(L.x[i], L.y[i], L.z[i])) { const t = i / (closed ? L.n : L.n - 1); let k = gates.length - 1; while (k > 0 && gates[k].t > t) k--; if (closed || k < n - 1 && t >= gates[0].t) bad.add(k) }
      if (!bad.size) break; let found = false; for (const k of bad) { const a = gates[k], b = gates[(k + 1) % n], out = Math.min(a.width * 0.35, 6), way = this.round({ x: a.pos.x + a.dir.x * out, y: a.pos.y, z: a.pos.z + a.dir.z * out }, { x: b.pos.x - b.dir.x * out, y: b.pos.y, z: b.pos.z - b.dir.z * out }, turn); if (way) { this.via[k] = way; found = true } else if (!turn) warn(`g.race: there is no way ${this.ground === 'water' ? 'by water ' : ''}from gate ${k} at [${a.pos.x.toFixed(0)}, ${a.pos.z.toFixed(0)}] to gate ${(k + 1) % n} at [${b.pos.x.toFixed(0)}, ${b.pos.z.toFixed(0)}].`, 'Something solid, land or steep ground lies between them on every side. Move one of them, or put another gate where the way leads round.') }
      if (!found) break; this.lay()
    }
    const L = this.line; for (let i = 0; i < L.n; i += 2) { let free = FAR; for (const s of [-1, 1]) { let d = 0; while (d < Math.min(free, L.half[i] + LOOK) && this.open(L.x[i] - L.dz[i] * s * (d + LOOK), L.y[i], L.z[i] + L.dx[i] * s * (d + LOOK))) d += LOOK; if (d < L.half[i]) free = Math.min(free, d + 1) } for (const j of [i, i + 1]) if (j < L.n) L.half[j] = Math.min(L.half[j], Math.max(1.6, free)) }
    const h = L.half.slice(); for (let i = 0; i < L.n; i++) for (const k of [-2, -1, 1, 2]) { const j = closed ? (i + k + L.n) % L.n : clamp(i + k, 0, L.n - 1); L.half[i] = Math.min(L.half[i], h[j] + Math.abs(k) * STEP) }
  }
  /** The shortest way from a to b on a grid, pulled tight. */
  private round(a: XYZ, b: XYZ, turn: number): XYZ[] | undefined {
    const C = 3, more = [1.2, 2, 0.4][turn], wide = 45 + Math.hypot(b.x - a.x, b.z - a.z) * 0.5, x0 = Math.min(a.x, b.x) - wide, z0 = Math.min(a.z, b.z) - wide, nx = Math.ceil((Math.max(a.x, b.x) + wide - x0) / C), nz = Math.ceil((Math.max(a.z, b.z) + wide - z0) / C); if (nx * nz > 90000) return
    const id = (x: number, z: number) => Math.round((x - x0) / C) + Math.round((z - z0) / C) * nx, at = (i: number): XYZ => { const x = x0 + (i % nx) * C, z = z0 + Math.floor(i / nx) * C, k = clamp(((x - a.x) * (b.x - a.x) + (z - a.z) * (b.z - a.z)) / ((b.x - a.x) ** 2 + (b.z - a.z) ** 2 || 1)); return { x, y: lerp(a.y, b.y, k), z } }
    const free = new Int8Array(nx * nz), can = (i: number) => { if (!free[i]) { const p = at(i); free[i] = this.open(p.x, p.y, p.z, more) ? 1 : -1 } return free[i] > 0 }, start = id(a.x, a.z), end = id(b.x, b.z), cost = new Float64Array(nx * nz).fill(Infinity), from = new Int32Array(nx * nz).fill(-1), left = (i: number) => Math.hypot(i % nx - end % nx, Math.floor(i / nx) - Math.floor(end / nx))
    const heap: [number, number][] = [[left(start), start]], push = (x: [number, number]) => { heap.push(x); let i = heap.length - 1; while (i && heap[(i - 1) >> 1][0] > heap[i][0]) { const j = (i - 1) >> 1; [heap[i], heap[j]] = [heap[j], heap[i]]; i = j } }, pop = () => { const top = heap[0], last = heap.pop()!; if (heap.length) { heap[0] = last; let i = 0; for (;;) { let j = i * 2 + 1; if (j >= heap.length) break; if (j + 1 < heap.length && heap[j + 1][0] < heap[j][0]) j++; if (heap[i][0] <= heap[j][0]) break; [heap[i], heap[j]] = [heap[j], heap[i]]; i = j } } return top[1] }
    cost[start] = 0; let there = false; while (heap.length) { const i = pop(); if (i === end) { there = true; break } const x = i % nx, z = Math.floor(i / nx); for (let dx = -1; dx < 2; dx++) for (let dz = -1; dz < 2; dz++) { if (!dx && !dz || x + dx < 0 || z + dz < 0 || x + dx >= nx || z + dz >= nz) continue; const j = i + dx + dz * nx, c = cost[i] + Math.hypot(dx, dz); if (c < cost[j] - 1e-6 && (j === end || can(j))) { cost[j] = c; from[j] = i; push([c + left(j), j]) } } }
    if (!there) return; const path = [b]; for (let i = from[end]; i >= 0 && i !== start; i = from[i]) path.push(at(i)); path.push(a); path.reverse()
    // Pulled tight, then with a place every now and then, so that the curve cannot swing out into what it goes round.
    const tight = [path[0]]; for (let i = 0; i < path.length - 1;) { let j = path.length - 1; while (j > i + 1 && !this.clear(path[i], path[j], more * 0.6)) j--; tight.push(path[j]); i = j }
    const out: XYZ[] = []; for (let i = 0; i < tight.length - 1; i++) { const p = tight[i], q = tight[i + 1], m = Math.max(1, Math.round(Math.hypot(q.x - p.x, q.z - p.z) / 14)); for (let k = i ? 0 : 1; k < m; k++) out.push({ x: lerp(p.x, q.x, k / m), y: lerp(p.y, q.y, k / m), z: lerp(p.z, q.z, k / m) }) } return out
  }

  // ---- gates ----
  /** The gate with this number, counted on round the ring. */
  gate(i: number): Gate { const n = this.gates.length; return this.gates[(i % n + n) % n] }
  /** When in that step it was, 0..1. */ part = 0
  /** Did somebody who went from a to b in one step go through a gate? 1 between its posts, -1 past it, 0 neither. both: from the other side as well. */
  passed(q: Gate, a: Vector3, b: Vector3, both = false): number {
    const { pos: p, dir: d, right: r } = q, before = (a.x - p.x) * d.x + (a.z - p.z) * d.z, after = (b.x - p.x) * d.x + (b.z - p.z) * d.z; if (!(before < 0 && after >= 0 || both && before >= 0 && after < 0)) return 0
    const k = this.part = before / (before - after), x = lerp(a.x, b.x, k) - p.x, z = lerp(a.z, b.z, k) - p.z, side = Math.abs(x * r.x + z * r.z), up = Math.abs(lerp(a.y, b.y, k) - p.y); if (this.ground === 'air' ? Math.hypot(side, up) <= q.width / 2 : side <= q.width / 2 && up < 14) return 1; if (before >= 0) return 0
    return side < Math.max(45, q.width * 2.5) ? -1 : 0
  }

  // ---- the questions a race asks ----
  /** The place at t (0 at the first gate, 1 once around), some metres to the right. */
  at(t: number, side = 0): TrackSpot { return spot(this.line, this.closed ? t - Math.floor(t) : clamp(t), side) }
  /** The same, by metres along. */
  along(metres: number, side = 0) { return this.at(metres / this.length, side) }
  /** Metres one may go to both sides there, together. */
  widthAt(t: number) { const L = this.line; return L.half[Math.min(L.n - 1, Math.floor((this.closed ? t - Math.floor(t) : clamp(t)) * L.n))] * 2 }
  /** Where a place is along the way. Pass the last result's i as the hint, and with from and to only that stretch counts: from gate to gate, whatever else runs past. */
  nearest(p: { x: number; y: number; z: number }, hint = -1, out: TrackNear = { t: 0, side: 0, dist: 0, i: 0, cut: -1 }, from = 0, to = 1): TrackNear {
    const L = this.line, all = to - from >= 0.999; let i = hint >= 0 && all ? climb(L, p, hint) : -1
    if (i < 0 || (L.x[i] - p.x) ** 2 + (L.z[i] - p.z) ** 2 > 900) { let b = Infinity; const a = all ? 0 : Math.floor(from * L.n), e = all ? L.n - 1 : Math.ceil(to * L.n); for (let q = a; q <= e; q++) { const k = this.closed ? (q % L.n + L.n) % L.n : clamp(q, 0, L.n - 1), d = (L.x[k] - p.x) ** 2 + (L.z[k] - p.z) ** 2 + (L.y[k] - p.y) ** 2 * (this.ground === 'air' ? 1 : 0); if (d < b) { b = d; i = k } } }
    project(L, p, i, out); if (out.t >= 1) out.t = this.closed ? 0 : 1; out.cut = -1; out.dist = Math.max(0, Math.abs(out.side) - L.half[out.i]); return out
  }
  /** Between two gates there is room for many lanes side by side. */ readonly lanes = 2.4; /** Shows the lamps of the countdown. */ lights?: (n: number, color?: string) => void; signal(n: number, color?: string) { this.lights?.(n, color) }
  level() { return -1e9 } behind() { return false } covered() { return false } footing(t: number) { return t } cutAt(): TrackSpot { return this.at(0) }
  /** Starting place number i, from 0 at the front: two by two behind the first gate, and in the air with room to spread out. */
  grid(i: number): { pos: Vector3; yaw: number; t: number } {
    const q = this.gates[0], room = this.ground === 'air' ? this.long * 5 + 4 : Math.max(3, this.long * 2.6 + 1), back = 3 + this.long * 1.6 + Math.floor(i / 2) * room + (i % 2) * room / 2, side = (i % 2 ? 1 : -1) * Math.min(q.width / 2 - this.size - 0.4, this.size * 2 + 1.2), pos = q.pos.clone().addScaledVector(q.dir, -back).addScaledVector(q.right, side)
    if (this.ground === 'ground') pos.y = this.g.groundAt(pos.x, pos.z); return { pos, yaw: q.yaw, t: this.closed ? 1 - back / this.length : Math.max(0, q.t - back / this.length) }
  }
  /** The way round as [x, z] pairs, for maps. */
  get outline(): [number, number][] { const L = this.line, s = Math.max(1, Math.round(L.n / 160)), out: [number, number][] = []; for (let i = 0; i < L.n; i += s) out.push([L.x[i], L.z[i]]); return out }
}
/** Bends a line of places like a springy rod that is held at the pins: stiff over so many samples, and over more than that as short as it gets. Solved at once, as one row of equations for each direction. */
function rod(p: XYZ[], pins: XYZ[], closed: boolean, stiff: number): XYZ[] {
  const m = p.length, more = closed ? Math.min(m, 90) : 0, N = m + 2 * more, a = new Float64Array(N), b = new Float64Array(N), c = new Float64Array(N), S = stiff * stiff, at = new Map<number, XYZ>(); let k = 0
  for (const q of pins) { let best = Infinity, i = k; for (let j = k; j < m; j++) { const d = (p[j].x - q.x) ** 2 + (p[j].y - q.y) ** 2 + (p[j].z - q.z) ** 2; if (d < best) { best = d; i = j } else if (best < 9 && d > 400) break } at.set(k = i, q) }
  for (let i = 0; i < N; i++) { if (i && i < N - 1) { a[i - 1] += S; a[i] += 4 * S; a[i + 1] += S; b[i - 1] -= 2 * S; b[i] -= 2 * S; c[i - 1] += S } if (i < N - 1) { a[i]++; a[i + 1]++; b[i]-- } } const pin = (i: number) => at.get((i - more + m) % m), W = 1e4 * S; for (let i = 0; i < N; i++) if (pin(i)) a[i] += W
  const d = new Float64Array(N), u = new Float64Array(N), v = new Float64Array(N); for (let i = 0; i < N; i++) { if (i > 1) v[i] = c[i - 2] / d[i - 2]; if (i) u[i] = (b[i - 1] - (i > 1 ? v[i] * u[i - 1] * d[i - 2] : 0)) / d[i - 1]; d[i] = a[i] - (i ? u[i] ** 2 * d[i - 1] : 0) - (i > 1 ? v[i] ** 2 * d[i - 2] : 0) }
  const solve = (f: 'x' | 'y' | 'z') => { const y = new Float64Array(N); for (let i = 0; i < N; i++) y[i] = (pin(i)?.[f] ?? 0) * W - (i ? u[i] * y[i - 1] : 0) - (i > 1 ? v[i] * y[i - 2] : 0); for (let i = N - 1; i >= 0; i--) y[i] = y[i] / d[i] - (i < N - 1 ? u[i + 1] * y[i + 1] : 0) - (i < N - 2 ? v[i + 2] * y[i + 2] : 0); return y }
  const x = solve('x'), y = solve('y'), z = solve('z'); return p.map((_, i) => ({ x: x[i + more], y: y[i + more], z: z[i + more] }))
}
const _n: TrackNear = { t: 0, side: 0, dist: 0, i: 0, cut: -1 }, unit = (x: number, z: number): [number, number] => { const l = Math.hypot(x, z) || 1; return [x / l, z / l] }
