// Furnishes rooms: knows which floor is free, keeps the ways between doors clear, and puts things against walls, into corners,
// into the middle, onto tables and onto walls. Themes (themes.ts) say what; this file knows where.
import { Color, Vector3 } from 'three'
import { clamp, Rng } from '../../core/math'
import { DIRS, isOpen, type LevelCell, type LevelRoom } from './map'
import { FLOOR, type Lattice } from './lattice'
import type { LampOptions } from './fixtures'
import type { Bay } from './shell'
import type { Level } from './level'
import { FURNITURE } from './furniture'

const WALL = 1, WAY = 2, TAKEN = 4
/** Tools that lie on the floor, for nobody stands them on their head. */
const LONG = /^(pickaxe|axe|sword|spear|shovel|hammer|torch)/
/** Which parts of a storey's floor are free, in squares of a quarter metre. */
export class Space {
  readonly k = 4; readonly nx: number; readonly nz: number; readonly x0: number; readonly z0: number; readonly a: Uint8Array
  constructor(L: Lattice) {
    this.x0 = L.xs[0]; this.z0 = L.zs[0]; this.nx = Math.ceil((L.xs[L.N] - this.x0) * 4); this.nz = Math.ceil((L.zs[L.M] - this.z0) * 4); this.a = new Uint8Array(this.nx * this.nz).fill(WALL)
    for (let j = 0; j < L.M; j++) for (let i = 0; i < L.N; i++) if (L.kind[j * L.N + i] === FLOOR) for (let z = Math.round((L.zs[j] - this.z0) * 4); z < Math.round((L.zs[j + 1] - this.z0) * 4); z++) for (let x = Math.round((L.xs[i] - this.x0) * 4); x < Math.round((L.xs[i + 1] - this.x0) * 4); x++) this.a[z * this.nx + x] = 0
  }
  /** Everything found in the squares a turned rectangle touches. Walls count only where it really reaches into them, for squares are coarse and things stand close to walls. */
  box(x: number, z: number, hx: number, hz: number, yaw: number, mark = 0): number {
    const c = Math.cos(yaw), s = Math.sin(yaw), ex = Math.abs(hx * c) + Math.abs(hz * s), ez = Math.abs(hx * s) + Math.abs(hz * c), e = 0.06; let got = this.at(x, z) & WALL
    for (let j = Math.floor((z - ez - this.z0) * 4 + e); j <= Math.ceil((z + ez - this.z0) * 4 - e) - 1; j++) for (let i = Math.floor((x - ex - this.x0) * 4 + e); i <= Math.ceil((x + ex - this.x0) * 4 - e) - 1; i++) {
      const px = this.x0 + (i + 0.5) / 4 - x, pz = this.z0 + (j + 0.5) / 4 - z, u = Math.abs(px * c - pz * s), v = Math.abs(px * s + pz * c), mask = u > hx || v > hz ? WAY | TAKEN : 7; if (u > hx + 0.13 || v > hz + 0.13) continue
      if (i < 0 || j < 0 || i >= this.nx || j >= this.nz) { got |= WALL & mask; continue } const n = j * this.nx + i; got |= this.a[n] & mask; if (mark) this.a[n] |= mark
    }
    return got
  }
  /** Closes what lies behind rock, which stands further out than the plan says. */
  rock(open: (x: number, z: number) => boolean) { for (let j = 0; j < this.nz; j++) for (let i = 0; i < this.nx; i++) if (!(this.a[j * this.nx + i] & WALL) && !open(this.x0 + (i + 0.5) / 4, this.z0 + (j + 0.5) / 4)) this.a[j * this.nx + i] |= WALL }
  at(x: number, z: number) { const i = Math.floor((x - this.x0) * 4), j = Math.floor((z - this.z0) * 4); return i < 0 || j < 0 || i >= this.nx || j >= this.nz ? WALL : this.a[j * this.nx + i] }
  /** Keeps the ways through a corridor clear, as far from its walls as they can be: there things may stand. */
  middle(ends: Vector3[], lo: Vector3, hi: Vector3, width: number) {
    const i0 = Math.max(0, Math.floor((lo.x - this.x0) * 2) - 2), j0 = Math.max(0, Math.floor((lo.z - this.z0) * 2) - 2), W = Math.min(this.nx >> 1, Math.ceil((hi.x - this.x0) * 2) + 2) - i0, H = Math.min(this.nz >> 1, Math.ceil((hi.z - this.z0) * 2) + 2) - j0, n = W * H, far = new Float32Array(n).fill(99), at = (v: Vector3) => clamp(Math.floor((v.z - this.z0) * 2) - j0, 0, H - 1) * W + clamp(Math.floor((v.x - this.x0) * 2) - i0, 0, W - 1), near = (k: number) => { const x = k % W; return [x > 0 ? k - 1 : -1, x < W - 1 ? k + 1 : -1, k >= W ? k - W : -1, k < n - W ? k + W : -1] }
    let q: number[] = []; for (let k = 0; k < n; k++) { const x = (i0 + k % W) * 2, z = (j0 + Math.floor(k / W)) * 2; if (this.a[z * this.nx + x] & WALL || this.a[(z + 1) * this.nx + x + 1] & WALL) { far[k] = 0; q.push(k) } } for (let i = 0; i < q.length; i++) for (const m of near(q[i])) if (m >= 0 && far[m] > far[q[i]] + 1) { far[m] = far[q[i]] + 1; q.push(m) }
    const on = new Set([at(ends[0])]), left = new Set(ends.slice(1).map(at)); for (const k of on) left.delete(k)
    while (left.size) {
      const cost = new Float32Array(n).fill(1e9), from = new Int32Array(n).fill(-1); q = [...on]; for (const k of q) cost[k] = 0; let best = -1
      for (let i = 0; i < q.length && i < 60000; i++) { const k = q[i]; for (const m of near(k)) { if (m < 0 || (!far[m] && !left.has(m))) continue; const c = cost[k] + 1 + 9 / (far[m] + 0.3) ** 2; if (c < cost[m] - 1e-4) { cost[m] = c; from[m] = k; q.push(m) } } } for (const k of left) if (from[k] >= 0 && (best < 0 || cost[k] < cost[best])) best = k
      if (best < 0) return; for (let k = best; k >= 0; k = from[k]) { on.add(k); left.delete(k); this.box(this.x0 + (i0 + k % W + 0.5) / 2, this.z0 + (j0 + Math.floor(k / W) + 0.5) / 2, width / 2, width / 2, 0, WAY) } left.delete(best)
    }
  }
  /** Keeps a strip clear from one place to another, going round walls. */
  way(a: Vector3, b: Vector3, width: number) {
    const d = Math.hypot(b.x - a.x, b.z - a.z), yaw = Math.atan2(b.x - a.x, b.z - a.z); if (d < 0.1) return
    if (!(this.box((a.x + b.x) / 2, (a.z + b.z) / 2, 0.45, d / 2, yaw) & WALL)) { this.box((a.x + b.x) / 2, (a.z + b.z) / 2, width / 2, d / 2 + 0.2, yaw, WAY); return }
    // Half-metre squares are enough to find the way round a corner.
    const W = this.nx >> 1, H = this.nz >> 1, id = (v: Vector3) => clamp(Math.floor((v.z - this.z0) * 2), 0, H - 1) * W + clamp(Math.floor((v.x - this.x0) * 2), 0, W - 1), from = new Int32Array(W * H).fill(-1), s = id(a), t = id(b), q = [s], wall = (n: number) => { const x = (n % W) * 2, z = Math.floor(n / W) * 2, f = (i: number, j: number) => i < 0 || j < 0 || i >= this.nx || j >= this.nz || this.a[j * this.nx + i] & WALL; return f(x, z) || f(x - 1, z - 1) || f(x + 2, z - 1) || f(x - 1, z + 2) || f(x + 2, z + 2) }
    from[s] = s; for (let i = 0; i < q.length && from[t] < 0; i++) { const n = q[i], x = n % W; for (const m of [x > 0 ? n - 1 : -1, x < W - 1 ? n + 1 : -1, n - W, n + W]) if (m >= 0 && m < W * H && from[m] < 0 && (m === t || !wall(m))) { from[m] = n; q.push(m) } }
    if (from[t] < 0) return; for (let n = t; n !== s; n = from[n]) this.box(this.x0 + (n % W + 0.5) / 2, this.z0 + (Math.floor(n / W) + 0.5) / 2, width / 2, width / 2, 0, WAY)
  }
}
export interface ThingOptions { y?: number; scale?: number; /** Lies on its side. */ lie?: boolean; /** Do not take up floor. */ free?: boolean; solid?: boolean; far?: number; tint?: Color; /** Put it even where a way is kept clear. */ force?: boolean; /** Belongs to what stands there already, as a chair does to its table. */ with?: boolean; /** false: a lamp stands in it, so it casts no shadow. */ shade?: boolean; gap?: number }
/** What a theme has in its hands while it furnishes one room. */
export class Dresser {
  readonly rng: Rng; readonly bays: Bay[]; readonly corners: { x: number; z: number; yaw: number }[]; readonly w: number; readonly d: number; readonly y: number; used = new Set<Bay>()
  constructor(readonly level: Level, readonly room: LevelRoom, readonly space: Space) {
    this.rng = new Rng(`${level.seed}/${room.id}`); this.bays = level.shell.bays.filter((b) => b.room === room.id); this.w = room.size[0]; this.d = room.size[1]; this.y = room.cells[0].pos.y; this.corners = []
    // A corner is where two walls that face each other's side meet.
    for (const r of level.shell.runs[room.floor]) if (r.room === room.id && r.right === 'in' && r.kind === FLOOR) this.corners.push({ x: r.x + r.dx * r.len, z: r.z + r.dz * r.len, yaw: Math.atan2(r.nx - r.dx, r.nz - r.dz) })
  }
  get big() { return Math.min(this.w, this.d) }
  /** Floor to ceiling. */ get tall() { return this.level.tallOf(this.room) }
  /** Old: stone and timber. New: made in our time. Next: of the future. */ get era() { return this.level.style.era ?? 'old' }
  /** Width, height and depth of a thing. */
  size(name: string): [number, number, number] { return name in FURNITURE ? this.level.furniture(name).size : (this.level.g.assets.meta('model', name)?.size ?? [1, 1, 1]) as [number, number, number] }
  has(name: string) { return name in FURNITURE || this.level.g.assets.has('model', name) }
  /** Stands something on the floor (or at height y) if there is room for it. */
  put(name: string, x: number, z: number, yaw = 0, o: ThingOptions = {}): boolean {
    if (!this.has(name)) return false; const k = o.scale ?? 1, [w, h, d] = this.size(name), gap = o.gap ?? 0.02
    if (!o.free && !o.y) { const hit = this.space.box(x, z, w * k / 2 + gap, d * k / 2 + gap, yaw); if (hit & (o.force ? WALL | TAKEN : o.with ? WALL | WAY : WALL | WAY | TAKEN)) return false; this.space.box(x, z, w * k / 2, d * k / 2, yaw, TAKEN) }
    this.level.place(name, x, this.y + (o.y ?? 0) + (o.lie ? w * k / 2 : 0), z, yaw, { room: this.room.id, scale: k, roll: o.lie ? Math.PI / 2 : 0, solid: o.solid ?? (!o.free && !((o.y ?? 0) > 0.05) && h * k > 0.3), low: o.shade !== false && !((o.y ?? 0) > 0.05) && h * k > 0.2, far: o.far, tint: o.tint, floor: this.room.floor }); return true
  }
  /** Bays of wall nobody has used, longest free stretch from doors first or in random order. */
  free(want: (b: Bay) => boolean = () => true) { return this.rng.shuffle(this.bays.filter((b) => !b.hole && !b.pool && !this.used.has(b) && want(b))) }
  /** Puts a thing with its back to a wall, somewhere along a bay. */
  back(name: string, b: Bay, shift = 0, o: ThingOptions & { off?: number } = {}): boolean {
    const [w, , d] = this.size(name), k = o.scale ?? 1, s = clamp(shift, -b.left + w * k / 2, b.right - w * k / 2), q = d * k / 2 + 0.04 + (o.off ?? this.level.style.skin.wallGap ?? 0.12); return this.put(name, b.x + b.dx * s + b.nx * q, b.z + b.dz * s + b.nz * q, b.yaw, o)
  }
  /** Tries names on free bays until n of them stand. */
  wall(names: string[], n: number, o: ThingOptions & { off?: number; keep?: boolean; then?: (b: Bay, name: string, x: number, z: number) => void } = {}) {
    let got = 0; for (const b of this.free()) { if (got >= n) break; const name = this.rng.pick(names), [, , d] = this.size(name), q = d * (o.scale ?? 1) / 2 + 0.04 + (o.off ?? this.level.style.skin.wallGap ?? 0.12); if (this.back(name, b, 0, o)) { got++; if (!o.keep) this.used.add(b); o.then?.(b, name, b.x + b.nx * q, b.z + b.nz * q) } } return got
  }
  /** Hangs something on a wall, its origin y metres up. */
  hang(name: string, b: Bay, y: number, shift = 0, o: ThingOptions = {}) { if (!this.has(name)) return false; this.level.place(name, b.x + b.dx * shift + b.nx * 0.01, this.y + y, b.z + b.dz * shift + b.nz * 0.01, b.yaw, { room: this.room.id, scale: o.scale, far: o.far ?? 70, tint: o.tint, floor: this.room.floor }); return true }
  /** Hangs a toy kit's banner or shelf, whose origin is the middle of the wall it hangs on. */
  onWall(name: string, b: Bay, o: ThingOptions = {}) { if (!this.has(name)) return false; const t = this.level.skin.thick / 2; this.level.place(name, b.x - b.nx * t, this.y + (o.y ?? 0), b.z - b.nz * t, b.yaw, { room: this.room.id, far: o.far ?? 90, scale: o.scale, floor: this.room.floor }); return true }
  /** A heap of things in a corner: the largest first, the rest beside it. */
  corner(names: string[], n: number, o: ThingOptions = {}) {
    for (const c of this.rng.shuffle(this.corners.slice())) {
      const a = Math.sin(c.yaw), b = Math.cos(c.yaw); let got = 0
      for (let i = 0; i < n * 3 && got < n; i++) { const name = names[Math.min(names.length - 1, got ? this.rng.int(0, names.length - 1) : 0)], [w, , d] = this.size(name), r = Math.max(w, d) / 2 + (this.level.style.skin.wallGap ?? 0.12), t = got ? this.rng.range(0.5, 1.7) : 0, side = this.rng.chance(0.5) ? 1 : -1, x = c.x + (a * 1.0) * (r * 1.05) + (got ? (side > 0 ? a + b : a - b) * 0.7071 * t : 0), z = c.z + (b * 1.0) * (r * 1.05) + (got ? (side > 0 ? b - a : b + a) * 0.7071 * t : 0); if (this.put(name, x, z, this.rng.range(-0.5, 0.5) + c.yaw, o)) got++ }
      if (got) return true
    }
    return false
  }
  /** Free middle of the room, or undefined when a way leads through it. */
  middle(w: number, d: number): { x: number; z: number; yaw: number } | undefined {
    const c = this.room.center, turn = this.w >= this.d ? 0 : Math.PI / 2; for (const [dx, dz] of [[0, 0], [0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5], [1, 1], [-1, -1], [1, -1], [-1, 1], [2, 0], [-2, 0], [0, 2], [0, -2]]) for (const yaw of [turn, turn + Math.PI / 2]) if (!(this.space.box(c.x + dx, c.z + dz, w / 2, d / 2, yaw))) return { x: c.x + dx, z: c.z + dz, yaw }
  }
  /** Small things strewn over the floor; nobody stumbles over them. */
  strew(names: string[], n: number, o: ThingOptions & { edge?: boolean } = {}) {
    for (let i = 0, got = 0; i < n * 6 && got < n; i++) { const c = this.rng.pick(this.room.cells), C = this.level.cell, x = c.pos.x + this.rng.range(-C, C) / 2, z = c.pos.z + this.rng.range(-C, C) / 2, name = this.rng.pick(names); if (!this.has(name)) continue; const [w, , d] = this.size(name), hit = this.space.box(x, z, w / 2, d / 2, 0); if (hit & (WALL | TAKEN) || (o.edge && hit & WAY)) continue; this.put(name, x, z, this.rng.range(0, 6.28), { free: true, solid: false, far: 40, lie: LONG.test(name) || (/^bottle/.test(name) && this.rng.chance(0.45)), ...o }); got++ }
  }
  /** Sets things out on a flat top: w × d metres around x, z at height y. */
  top(names: string[], n: number, x: number, z: number, yaw: number, w: number, d: number, y: number) {
    const c = Math.cos(yaw), s = Math.sin(yaw), put: [number, number, number][] = []
    for (let i = 0, got = 0; i < n * 5 && got < n; i++) { const name = this.rng.pick(names); if (!this.has(name)) continue; const [a, , b] = this.size(name), r = Math.hypot(a, b) / 2, u = this.rng.range(-1, 1) * Math.max(0, w / 2 - r), v = this.rng.range(-1, 1) * Math.max(0, d / 2 - r); if (put.some(([p, q, R]) => Math.hypot(p - u, q - v) < (R + r) * 0.86)) continue; put.push([u, v, r]); got++; this.level.place(name, x + u * c + v * s, this.y + y, z - u * s + v * c, yaw + this.rng.range(-0.5, 0.5), { room: this.room.id, far: 26, floor: this.room.floor }) }
  }
  /** A lamp of a kind the style knows. */
  lamp(kind: string, x: number, y: number, z: number, yaw = 0, o: LampOptions = {}) { this.level.fixture(kind, x, this.y + y, z, yaw, this.room, o) }
}
/** Marks what must stay free in a storey: the space around doors, stairs and everything the author placed, and ways between them. */
export function clearWays(level: Level, f: number, space: Space, marks: LevelCell[]) {
  const s = level.read.storeys[f], C = level.cell, wide = Math.min(1.5, C * 0.5), exits = new Map<LevelRoom, Vector3[]>(), add = (r: LevelRoom | undefined, v: Vector3) => { if (r) { const l = exits.get(r); l ? l.push(v) : exits.set(r, [v]) } }
  for (const c of s.cells) {
    if (c.kind === 'door' || c.kind === 'arch') { const o = level.shell.opening(c)!, [dx, dz] = DIRS[c.dir]; for (const e of [-1, 1]) { const n = s.at(c.col + dx * e, c.row + dz * e), t = level.style.skin.thick / 2 + 0.7, p = new Vector3(c.pos.x + dx * e * t, c.pos.y, c.pos.z + dz * e * t); space.box(p.x, p.z, dx ? 0.8 : o.w / 2 + 0.15, dx ? o.w / 2 + 0.15 : 0.8, 0, WAY); add(n?.room, p) } }
    if (c.kind === 'stairs') { const [dx, dz] = DIRS[c.dir], n = s.at(c.col - dx, c.row - dz); if (n && isOpen(n.kind) && n.kind !== 'stairs') { space.box(n.pos.x, n.pos.z, C / 2, C / 2, 0, WAY); add(n.room, n.pos) } }
    if (c.kind === 'hole') for (const [dx, dz] of DIRS) { const n = s.at(c.col + dx, c.row + dz); if (n?.kind === 'floor') space.box(n.pos.x, n.pos.z, C / 2, C / 2, 0, WAY) }
    // Where a room opens into the next without a door.
    if (c.room) for (const [dx, dz] of [DIRS[1], DIRS[2]]) { const n = s.at(c.col + dx, c.row + dz); if (n?.room && n.room !== c.room) { const p = new Vector3((c.pos.x + n.pos.x) / 2, c.pos.y, (c.pos.z + n.pos.z) / 2); space.box(p.x, p.z, dx ? 1 : wide / 2, dx ? wide / 2 : 1, 0, WAY); add(c.room, p.clone()); add(n.room, p) } }
  }
  for (const m of marks) if (m.floor === f) { space.box(m.pos.x, m.pos.z, 0.95, 0.95, 0, WAY); add(m.room, m.pos) }
  for (const [r, l] of exits) { if (r.kind === 'corridor' && l.length > 1) { space.middle(l, r.min, r.max, Math.min(wide, 1.1)); continue } const done = [l[0]], left = l.slice(1); while (left.length) { let bi = 0, bj = 0, bd = Infinity; left.forEach((p, i) => done.forEach((q, j) => { const d = p.distanceToSquared(q); if (d < bd) { bd = d; bi = i; bj = j } })); space.way(done[bj], left[bi], wide); done.push(left.splice(bi, 1)[0]) } }
}
