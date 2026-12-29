// Furnishes rooms: knows which floor is free, keeps the ways between doors clear, and puts things against walls, into corners,
// into the middle, onto tables and onto walls. Themes (themes.ts) say what; this file knows where.
import { Color, Vector3 } from 'three'
import { clamp, Rng } from '../../core/math'
import { warn } from '../../core/errors'
import { DIRS, isOpen, type LevelCell, type LevelRoom } from './map'
import { FLOOR, POOL, type Lattice, type Run } from './lattice'
import type { LampOptions } from './fixtures'
import type { Bay } from './shell'
import type { Level, Pose } from './level'
import { FURNITURE, WALL as ON_WALL } from './furniture'
import { DULL, FACES, FLOOR as STANDS, FULL, KITS, kindOf, LEANS, LIES, HOME, LIKE, NEXT, ROOM_KIT, SCALE, SETS, USED } from './sets'
import { LAMP_IN, SCREENS } from './fixtures'
import { LITTER, type LevelThing } from './things'
import TOPS from './tops.json'

const WHITE = new Color(1, 1, 1), WALL = 1, WAY = 2, TAKEN = 4, FLATS = TOPS as unknown as Record<string, [y: number, x: number, z: number, w: number, d: number, clear: number][]>
/** Tools that lie on the floor, for nobody stands them on their head. */
const LONG = /^(pickaxe|axe|sword|spear|shovel|hammer|torch)/
/** Which parts of a storey's floor are free, in squares of a quarter metre. */
export class Space {
  readonly k = 4; readonly nx: number; readonly nz: number; readonly x0: number; readonly z0: number; readonly a: Uint8Array
  constructor(L: Lattice, /** Rooms in which one walks on the bed of a track. */ low: (room: number) => boolean = () => false) {
    this.x0 = L.xs[0]; this.z0 = L.zs[0]; this.nx = Math.ceil((L.xs[L.N] - this.x0) * 4); this.nz = Math.ceil((L.zs[L.M] - this.z0) * 4); this.a = new Uint8Array(this.nx * this.nz).fill(WALL)
    for (let j = 0; j < L.M; j++) for (let i = 0; i < L.N; i++) if (L.kind[j * L.N + i] === FLOOR || L.kind[j * L.N + i] === POOL && low(L.room[j * L.N + i])) for (let z = Math.round((L.zs[j] - this.z0) * 4); z < Math.round((L.zs[j + 1] - this.z0) * 4); z++) for (let x = Math.round((L.xs[i] - this.x0) * 4); x < Math.round((L.xs[i + 1] - this.x0) * 4); x++) this.a[z * this.nx + x] = 0
  }
  /** Everything found in the squares a turned rectangle touches. Walls count only where it really reaches into them, for squares are coarse and things stand close to walls. */
  box(x: number, z: number, hx: number, hz: number, yaw: number, mark = 0): number {
    const c = Math.cos(yaw), s = Math.sin(yaw), ex = Math.abs(hx * c) + Math.abs(hz * s), ez = Math.abs(hx * s) + Math.abs(hz * c), e = 0.06; let got = this.at(x, z) & WALL
    for (let j = Math.floor((z - ez - this.z0) * 4 + e); j <= Math.ceil((z + ez - this.z0) * 4 - e) - 1; j++) for (let i = Math.floor((x - ex - this.x0) * 4 + e); i <= Math.ceil((x + ex - this.x0) * 4 - e) - 1; i++) {
      const px = this.x0 + (i + 0.5) / 4 - x, pz = this.z0 + (j + 0.5) / 4 - z, u = Math.abs(px * c - pz * s), v = Math.abs(px * s + pz * c), mask = u > hx || v > hz ? WAY | TAKEN : 7; if (u > hx + 0.13 || v > hz + 0.13) continue
      if (i < 0 || j < 0 || i >= this.nx || j >= this.nz) { got |= WALL & mask; continue } const n = j * this.nx + i; got |= this.a[n] & mask; if (mark > 0) this.a[n] |= mark; else if (mark) this.a[n] &= ~-mark
    }
    return got
  }
  /** Closes what lies behind rock, which stands further out than the plan says. */
  rock(open: (x: number, z: number) => boolean) { for (let j = 0; j < this.nz; j++) for (let i = 0; i < this.nx; i++) if (!(this.a[j * this.nx + i] & WALL) && !open(this.x0 + (i + 0.5) / 4, this.z0 + (j + 0.5) / 4)) this.a[j * this.nx + i] |= WALL }
  at(x: number, z: number) { const i = Math.floor((x - this.x0) * 4), j = Math.floor((z - this.z0) * 4); return i < 0 || j < 0 || i >= this.nx || j >= this.nz ? WALL : this.a[j * this.nx + i] }
  /** Keeps the ways through a corridor clear, as far from its walls as they can be: there things may stand. */
  middle(ends: Vector3[], lo: Vector3, hi: Vector3, width: number, lean: [number, number] = [0, 0]) {
    const i0 = Math.max(0, Math.floor((lo.x - this.x0) * 2) - 2), j0 = Math.max(0, Math.floor((lo.z - this.z0) * 2) - 2), W = Math.min(this.nx >> 1, Math.ceil((hi.x - this.x0) * 2) + 2) - i0, H = Math.min(this.nz >> 1, Math.ceil((hi.z - this.z0) * 2) + 2) - j0, n = W * H, far = new Float32Array(n).fill(99), at = (v: Vector3) => clamp(Math.floor((v.z - this.z0) * 2) - j0, 0, H - 1) * W + clamp(Math.floor((v.x - this.x0) * 2) - i0, 0, W - 1), near = (k: number) => { const x = k % W; return [x > 0 ? k - 1 : -1, x < W - 1 ? k + 1 : -1, k >= W ? k - W : -1, k < n - W ? k + W : -1] }
    let q: number[] = []; for (let k = 0; k < n; k++) { const x = (i0 + k % W) * 2, z = (j0 + Math.floor(k / W)) * 2; if (this.a[z * this.nx + x] & WALL || this.a[(z + 1) * this.nx + x + 1] & WALL) { far[k] = 0; q.push(k) } } for (let i = 0; i < q.length; i++) for (const m of near(q[i])) if (m >= 0 && far[m] > far[q[i]] + 1) { far[m] = far[q[i]] + 1; q.push(m) }
    const on = new Set([at(ends[0])]), left = new Set(ends.slice(1).map(at)); for (const k of on) left.delete(k)
    while (left.size) {
      const cost = new Float32Array(n).fill(1e9), from = new Int32Array(n).fill(-1); q = [...on]; for (const k of q) cost[k] = 0; let best = -1
      for (let i = 0; i < q.length && i < 60000; i++) { const k = q[i]; for (const m of near(k)) { if (m < 0 || (!far[m] && !left.has(m))) continue; const c = cost[k] + 1 + 9 / (far[m] + 0.3) ** 2 + (lean[0] ? 5 * Math.abs((lean[0] > 0 ? hi.x : lo.x) - this.x0 - (i0 + m % W + 0.5) / 2) / (hi.x - lo.x) : 0) + (lean[1] ? 5 * Math.abs((lean[1] > 0 ? hi.z : lo.z) - this.z0 - (j0 + Math.floor(m / W) + 0.5) / 2) / (hi.z - lo.z) : 0); if (c < cost[m] - 1e-4) { cost[m] = c; from[m] = k; q.push(m) } } } for (const k of left) if (from[k] >= 0 && (best < 0 || cost[k] < cost[best])) best = k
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
/** A piece of wall: of which, from where to where along it, from foot to top over the floor. Lengths of pipe that join end to end do not get in each other's way. */
type Piece = [run: Run, from: number, to: number, foot: number, top: number]
const piece = (b: Bay, shift: number, w: number, foot: number, h: number): Piece => [b.run, b.s + shift - w / 2 + 0.01, b.s + shift + w / 2 - 0.01, foot, foot + h]
/** What a theme has in its hands while it furnishes one room. */
export class Dresser {
  readonly rng: Rng; readonly bays: Bay[]; readonly corners: { x: number; z: number; yaw: number }[]; readonly w: number; readonly d: number; readonly y: number; used = new Set<Bay>(); /** Red lamps hang high up there: furniture may stand below, but no clock or sign hangs beside them. */ readonly marked = new Set<Bay>(); /** Where something hangs. */ private readonly hung: Piece[] = []
  /** The small things of this kind of place. */ readonly kit?: (typeof KITS)[string]; /** What was put last. */ last?: LevelThing; /** What small things may still be set out on, and which. */ private decks = new Map<LevelThing, { top?: string[]; n?: number }>(); private deep = false; private asked = new Set<string>(); private lamps = 0
  constructor(readonly level: Level, readonly room: LevelRoom, readonly space: Space) {
    this.rng = new Rng(`${level.seed}/${room.id}`); this.bays = level.shell.bays.filter((b) => b.room === room.id); this.w = room.size[0]; this.d = room.size[1]; this.y = room.ground; this.corners = []; for (const b of this.bays) { const c = level.read.storeys[room.floor].at(b.cell.col + b.nx, b.cell.row + b.nz); if (c && level.climbs_(c)) this.used.add(b) /* no lamp and no shelf behind a ladder */ }
    // A corner is where two walls that face each other's side meet.
    for (const r of level.shell.runs[room.floor]) if (r.room === room.id && r.right === 'in' && r.kind === FLOOR) this.corners.push({ x: r.x + r.dx * r.len, z: r.z + r.dz * r.len, yaw: Math.atan2(r.nx - r.dx, r.nz - r.dz) })
    this.kit = KITS[level.o.style ?? ''] ?? KITS[ROOM_KIT[room.theme]]
  }
  /** Is there one of these in the room already? Along a corridor only those count that are less than five metres from a bay. */
  there(name: string, b?: Bay) { const w = this.kit?.swap[name], real = typeof w === 'string' && this.has(w, true) ? w : name; return this.level.things.some((t) => t.room === this.room && t.name === real && (!b || this.room.kind !== 'corridor' || Math.hypot(t.pos.x - b.x, t.pos.z - b.z) < 5)) }
  /** What a name stands for in this kind of place: a scanned thing where there is one, and of several one that is not there yet. */
  real(name: string): string { const w = this.deep ? undefined : this.kit?.swap[name]; if (!w) return name; const l = [w].flat().filter((n) => this.has(n, true)); if (l.length < 2) return l[0] ?? name; const other = l.filter((n) => !this.there(n)); return this.rng.pick(other.length ? other : l) }
  /** How worn the room is. */ get wear() { return this.level.wearOf(this.room) }
  get big() { return Math.min(this.w, this.d) }
  /** Floor to ceiling: from the bed of a track in a tunnel. */ get tall() { return this.level.tallOf(this.room) - this.low } private get low() { return this.y - this.level.origin.y - this.room.floor * this.level.shell.rise }
  /** Old: stone and timber. New: made in our time. Next: of the future. */ get era() { return this.level.style.era ?? 'old' }
  /** Width, height and depth of a thing. */
  size(name: string, raw = false): [number, number, number] { const w = this.deep || raw ? undefined : this.kit?.swap[name]; if (w) name = [w].flat().find((n) => this.has(n, true)) ?? name; const s = SETS[name]; if (s) return this.size([s.main].flat().find((n) => this.has(n, true)) ?? 'crate_wood', true); return name in FURNITURE ? this.level.furniture(name).size : (this.level.g.assets.meta('model', name)?.size ?? [1, 1, 1]) as [number, number, number] }
  has(name: string, raw = false): boolean { if (this.level.young(this.room) && LITTER.test(name) && !this.asked.has(name)) return false /* in a new room nothing lies about */; const s = SETS[name]; if (s) return [s.main].flat().some((n) => this.has(n, true)); if (!raw && this.kit?.swap[name]) return true; return name in FURNITURE || this.level.g.assets.has('model', name) }
  /** Stands something on the floor (or at height y) if there is room for it. */
  put(name: string, x: number, z: number, yaw = 0, o: ThingOptions = {}): boolean {
    if (!this.has(name)) return false; name = this.real(name); if (SETS[name]) return this.group(name, x, z, yaw, undefined, o); const k = o.scale ?? 1, [w, h, d] = this.size(name), gap = o.gap ?? 0.02
    if (!o.free && !o.y) { const hit = this.space.box(x, z, w * k / 2 + gap, d * k / 2 + gap, yaw); if (hit & (o.force ? WALL | TAKEN : o.with ? WALL | WAY : WALL | WAY | TAKEN)) return false; this.space.box(x, z, w * k / 2, d * k / 2, yaw, TAKEN) }
    const t = this.last = this.level.place(name, x, this.y + (o.y ?? 0) + (o.lie ? w * k / 2 : 0), z, yaw, { room: this.room.id, scale: k, roll: o.lie ? Math.PI / 2 : 0, solid: o.solid ?? (!o.free && !((o.y ?? 0) > 0.05) && h * k > 0.3), low: o.shade !== false && !((o.y ?? 0) > 0.05) && h * k > 0.2, far: o.far, tint: o.tint ?? this.dull(name), floor: this.room.floor }); if (t && !o.lie && this.kit && !this.deep) this.decks.set(t, {}); return true
  }
  /** Colours fade where a place is worn. */
  private dull(name: string): Color | undefined { const c = this.kit && this.wear > 0.3 ? DULL[name] : undefined; return c ? new Color(c).lerp(WHITE, 0.22 * this.rng.next()) : undefined }
  /** Bays of wall nobody has used, longest free stretch from doors first or in random order. */
  free(want: (b: Bay) => boolean = () => true) { return this.rng.shuffle(this.bays.filter((b) => !b.hole && !b.pool && !this.used.has(b) && want(b))) }
  /** Puts a thing with its back to a wall, somewhere along a bay. */
  back(name: string, b: Bay, shift = 0, o: ThingOptions & { off?: number } = {}): boolean {
    name = this.real(name); const [w, h, d] = this.size(name), k = o.scale ?? 1, s = clamp(shift, -b.left + w * k / 2, b.right - w * k / 2), q = d * k / 2 + 0.04 + (o.off ?? this.level.style.skin.wallGap ?? 0.12) + this.lean(b, h * k), x = b.x + b.dx * s + b.nx * q, z = b.z + b.dz * s + b.nz * q, used = !!this.kit && USED.test(name), front = (mark = 0) => this.space.box(x + b.nx * (d * k / 2 + 0.36), z + b.nz * (d * k / 2 + 0.36), Math.min(w * k / 2, 0.5), 0.3, b.yaw, mark)
    // In a corridor nothing tall stands close under a lamp: it would leave half of the way dark.
    if (this.room.kind === 'corridor' && h * k > 1.5 && this.level.lamps.some((l) => l.room === this.room.id && !l.backup && !l.always && Math.hypot(l.pos.x - x, l.pos.z - z) < w * k / 2 + 0.7)) return false
    if (!this.bare(piece(b, s, w * k, 0, h * k)) || used && !o.force && front() & (WALL | TAKEN)) return false; if (!(SETS[name] ? this.group(name, x, z, b.yaw, b, o) : this.put(name, x, z, b.yaw, o))) return false; if (used) front(WAY); return true
  }
  /** Tries names on free bays until n of them stand. */
  wall(names: string[], n: number, o: ThingOptions & { off?: number; keep?: boolean; then?: (b: Bay, name: string, x: number, z: number) => void } = {}) {
    let got = 0; for (const b of this.free()) { if (got >= n) break; const name = this.rng.pick(names), [, , d] = this.size(name), q = d * (o.scale ?? 1) / 2 + 0.04 + (o.off ?? this.level.style.skin.wallGap ?? 0.12); if (this.back(name, b, 0, o)) { got++; if (!o.keep) this.used.add(b); o.then?.(b, name, b.x + b.nx * q, b.z + b.nz * q) } } return got
  }
  /** How far the wall of a round ceiling has come in, so many metres over the floor. */
  lean(b: Bay, high: number) { return this.level.vaults?.lean(b, high + this.low) ?? 0 }
  /** Does nothing hang there yet? */
  private bare([run, from, to, foot, top]: Piece) { return !this.hung.some((q) => q[0] === run && from < q[2] && to > q[1] && foot < q[4] && top > q[3]) }
  /** Does something stand close before a piece of wall that would hide what hangs there? */
  private behind(b: Bay, [, from, to, foot]: Piece) {
    return this.level.things.some((t) => {
      if (t.room !== this.room || t.base || ON_WALL.has(t.name) || t.pos.y > this.y + 0.3 || t.top < this.y + foot) return false
      const c = Math.abs(Math.cos(t.yaw - b.yaw)), s = Math.abs(Math.sin(t.yaw - b.yaw)), x = t.pos.x - b.x, z = t.pos.z - b.z, out = x * b.nx + z * b.nz, at = b.s + x * b.dx + z * b.dz, r = (t.size[0] * c + t.size[2] * s) / 2
      return out > 0 && out - (t.size[2] * c + t.size[0] * s) / 2 < 0.5 && at + r > from && at - r < to
    })
  }
  /** Hangs something on a wall, its origin y metres up, but not where something else hangs. With a gap it keeps so many metres away from that, and is not hidden by what stands there either. */
  hang(name: string, b: Bay, y: number, shift = 0, o: ThingOptions = {}) {
    if (!this.has(name)) return false; name = this.real(name); const own = name in FURNITURE, meta = this.level.g.assets.meta('model', name) as any, [w, h, d] = this.size(name, true), k = o.scale ?? 1, hook = own || meta?.mount === 'wall', flat = !hook && h < d * 0.6; let pose: Pose | undefined, out = 0.01
    // What has no hook of its own hangs by its back, or with its flat side to the wall.
    if (flat) pose = { size: [w, d, h], k: 1, pitch: -Math.PI / 2, roll: 0, lift: 0, along: 0, aside: 0, spin: Math.PI }; else if (!hook) { out = d / 2 + 0.01; y -= h / 2 }
    // Pipes that come down to the floor run past whatever hangs there, as those along the wall do.
    const foot = y + (own ? this.level.furniture(name).low : flat ? -d / 2 : meta?.low ?? 0) * k, tall = (flat ? d : h) * k, gap = o.gap ?? 0, at = piece(b, shift, w * k, foot, tall), lean = this.lean(b, foot + tall); if (lean > 0.4) return false; out += lean; if (foot > 0.1) { if (!this.bare(piece(b, shift, w * k + gap * 2, foot - gap, tall + gap * 2)) || gap && this.behind(b, at)) return false; this.hung.push(at) }
    this.last = this.level.place(name, b.x + b.dx * shift + b.nx * out, this.y + y, b.z + b.dz * shift + b.nz * out, b.yaw, { pose, room: this.room.id, scale: o.scale, far: o.far ?? 70, tint: o.tint ?? this.dull(name), floor: this.room.floor }); if (this.kit && /phone|fuse_box/.test(name)) this.space.box(b.x + b.dx * shift + b.nx * 0.45, b.z + b.dz * shift + b.nz * 0.45, 0.35, 0.4, b.yaw, WAY); return true
  }
  /** Hangs up to n things on free bays, no more than shift metres beside the middle. Those of a list come once into a room, and return along a corridor. */
  adorn(names: string | string[], n: number, y: number, shift = 0) {
    for (const b of this.free()) { if (n <= 0) break; const l = typeof names === 'string' ? [names] : names.filter((q) => !this.there(q, b)); if (l.length && this.hang(l.length > 1 ? this.rng.pick(l) : l[0], b, y, shift && this.rng.range(-shift, shift), { gap: 0.2 })) n-- }
  }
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
  /** Stands a group: its main thing, then what belongs beside, before, under, on and over it. */
  group(name: string, x: number, z: number, yaw: number, wall?: Bay, o: ThingOptions = {}): boolean {
    const s = SETS[name], one = (n?: string | string[]) => { const l = [n ?? []].flat().map((q) => { const w = q.startsWith('real_') && this.kit?.swap[q]; return typeof w === 'string' && this.has(w, true) ? w : q }).filter((q) => this.has(q, true)); return l.length ? this.rng.pick(l) : undefined }, main = (!/bed|bunk/.test(name) && one([s.main].flat().filter((n) => !(n in FURNITURE)))) || one(s.main); if (!main) return false // a scan before what is made in code
    const was = this.deep; this.deep = true; if (!this.put(main, x, z, yaw, o)) { this.deep = was; return false } const t = this.last!, [w, , d] = t.size, c = Math.cos(yaw), q = Math.sin(yaw), at = (u: number, v: number): [number, number] => [x + u * c + v * q, z - u * q + v * c], end = { 1: w / 2, [-1]: w / 2 } as Record<number, number>
    if (s.seat) { const n = one(s.seat); if (n) { const [u, v] = at(this.rng.range(-0.15, 0.15), d / 2 + this.size(n)[2] * 0.3 + this.rng.range(0, 0.2)); this.put(n, u, v, yaw + Math.PI + this.rng.range(-0.4, 0.4), { with: true, gap: -0.12 }) } }
    if (s.round) { const [names, n] = s.round, from = this.rng.range(0, 1); for (let i = 0; i < n; i++) { const c = one(names); if (!c || this.rng.chance(0.12)) continue; const [, , e] = this.size(c), a = from + i / n * 6.2832 + this.rng.range(-0.15, 0.15), k = Math.min(w / 2 / Math.max(1e-3, Math.abs(Math.sin(a))), d / 2 / Math.max(1e-3, Math.abs(Math.cos(a)))) + e * 0.36 + this.rng.range(0, 0.2), [u, v] = at(Math.sin(a) * k, Math.cos(a) * k); this.put(c, u, v, yaw + a + Math.PI + this.rng.range(-0.3, 0.3), { with: true, gap: -0.12 }) } }
    for (const [names, side, out = 0] of s.by ?? []) {
      const n = one(names); if (!n || (!wall && LEANS.test(n))) continue; const p = this.pose(n), [a, , b] = p.size, first = side || (this.rng.chance(0.5) ? 1 : -1), lean = LEANS.test(n), gap = this.rng.range(0.04, 0.14), turn = lean || b > 0.9 ? 0 : this.rng.range(-0.22, 0.22)
      for (const e of [first, -first]) { const [u, v] = at(e * (end[e] + gap + a / 2), -d / 2 + out + b / 2 + (lean ? 0.12 : 0)); if (!this.fits(u, v, a, b, yaw + turn, this.room.cells.length < 6)) continue; this.space.box(u, v, a / 2, b / 2, yaw + turn, TAKEN); this.lay(n, u, v, yaw + turn, 0, undefined, lean ? { ...p, pitch: -0.13 } : p); end[e] += gap + a; if (/crate|cardboard/.test(n) && this.rng.chance(0.45)) this.stack(this.last!, n); break }
    }
    for (const [names, out, side = 0] of s.before ?? []) { const n = one(names); if (!n) continue; const p = this.pose(n), r = Math.max(p.size[0], p.size[2]) / 2, [u, v] = at(side, d / 2 + Math.max(out, r * 0.75)); if (!(this.space.box(u, v, r * 0.8, r * 0.8, 0) & (WALL | TAKEN))) this.level.place(n, u, this.y, v, yaw + this.rng.range(-0.8, 0.8), { pose: p, room: this.room.id, floor: this.room.floor, far: 40 }) }
    const low = one(s.under); if (low) { const [a, b, e] = this.size(low), flat = b > e * 1.3, p = flat ? { size: [a, e, b] as [number, number, number], k: 1, pitch: Math.PI / 2, roll: 0, lift: e / 2, along: -b / 2, aside: 0 } : this.pose(low), [u, v] = at(this.rng.range(-0.05, 0.12), this.rng.range(-0.1, d / 2 - (flat ? b : e) / 2 + 0.12)); this.lay(low, u, v, yaw + this.rng.range(-0.15, 0.15) + (a > w ? Math.PI / 2 : 0), 0, undefined, p) }
    if (/crate|cardboard/.test(main) && this.rng.chance(0.5)) this.stack(t, one(s.main)!); this.deep = was; if (s.lamp) { const [kind, side, power, color] = s.lamp, f = FLATS[main]?.[0]; if (f && this.lamps < 3) { this.lamps++; const [u, v] = at(side * (f[3] / 2 - 0.14), f[2] - f[4] * 0.22); this.lamp(kind, u, f[0], v, yaw - side * 0.6, { power, color, on: t }) } }
    if (s.bears || s.top || !FULL.test(main)) this.deck(t, (s.bears ?? []).map((n) => one(n) ?? n), s.top, s.n); if (s.over && wall) { this.hang([s.over[0]].flat().find((n) => this.has(n)) ?? '', wall, Math.min(s.over[1], this.tall - 0.5), clamp(0, -wall.left + 0.3, wall.right - 0.3)); this.used.add(wall) } this.last = t; return true
  }
  /** Is there room close to other things? The squares are coarse, so only the middle of a thing must find them free. */
  private fits(x: number, z: number, w: number, d: number, yaw: number, ways = false) { return !(this.space.box(x, z, w / 2 - 0.03, d / 2 - 0.03, yaw) & WALL) && !(this.space.box(x, z, Math.max(0.04, w / 2 - 0.17), Math.max(0.04, d / 2 - 0.17), yaw) & (ways ? TAKEN | WAY : TAKEN)) }
  /** Another of its kind on top, turned a little. */
  private stack(t: LevelThing, name: string) { const [a, h, b] = this.size(name), f = FLATS[t.name]?.[0]; if (!f || a > t.size[0] * 1.1 || b > t.size[2] * 1.15 || t.size[1] + h > this.tall - 0.4) return; this.lay(name, t.pos.x, t.pos.z, t.yaw + this.rng.range(-0.14, 0.14), t.size[1] * 0.985, t) }
  /** How a small thing lies or stands. */
  pose(name: string): Pose {
    const k = SCALE[name] ?? 1, [w, h, d] = this.size(name).map((v) => v * k), low = ((this.level.g.assets.meta('model', name) as any)?.low ?? 0) * k; if (name in FURNITURE || !LIES.test(name)) return { size: [w, h, d], k, pitch: 0, roll: 0, lift: name in FURNITURE ? 0 : -low, along: 0, aside: 0 }
    return h < Math.min(w, d) * 1.2 ? { size: [w, h, d], k, pitch: 0, roll: 0, lift: -low, along: 0, aside: 0 } : d <= w ? { size: [w, d, h], k, pitch: Math.PI / 2, roll: 0, lift: d / 2, along: -(low + h / 2), aside: 0 } : { size: [h, w, d], k, pitch: 0, roll: Math.PI / 2, lift: w / 2, along: 0, aside: low + h / 2 }
  }
  private lay(name: string, x: number, z: number, yaw: number, y: number, on?: LevelThing, pose = this.pose(name)) {
    const big = !on && pose.size[1] > 0.3, l = this.level, t = this.last = l.place(name, x, this.y + y, z, yaw, { pose, on, room: this.room.id, floor: this.room.floor, far: on ? 28 : 45, solid: big, tint: this.dull(name), low: !on && pose.size[1] > 0.2 }); if (!t) return
    // Lanterns burn, screens flicker: a few of them in a room.
    const lamp = LAMP_IN[name], screen = SCREENS[name]; if (lamp && this.lamps < 3 && this.rng.chance(0.85)) { this.lamps++; this.level.fixture(lamp, x, this.y + y, z, yaw, this.room, { model: false, on: t }) }
    if (screen && this.lamps < 3 && this.rng.chance(0.7)) { this.lamps++; const [u, v, f, w, h, lean, color] = screen, k = pose.k, c = Math.cos(yaw), s = Math.sin(yaw), X = (a: number, b: number) => x + (a * c + b * s) * k, Z = (a: number, b: number) => z + (b * c - a * s) * k; t.stills.push(...l.stills.box({ tint: '#0a0c0e', glow: color, power: 0.9, rough: 0.3 }, w * k, h * k, 0.004, X(u, f), this.y + y + v * k, Z(u, f), { yaw, pitch: lean, round: 0, room: this.room.id, far: 40 })); this.level.fixture('screen', X(u, f + 0.3), this.y + y + v * k, Z(u, f + 0.3), yaw, this.room, { color, on: t, sure: true }) }
  }
  /** Sets things out on what stands there: first what belongs there, at the back and facing whoever comes, then small ones in the room that is left. */
  deck(t: LevelThing, first: string[] = [], list?: string[], n?: number) {
    this.decks.delete(t); const all = (FLATS[t.name] ?? []).filter((f) => f[0] > 0.2 && f[0] < 1.95 && f[5] > 0.17), kind = kindOf(t.name), shelf = kind === 'shelf'; if (!all.length || t.size[1] > this.tall) return; const names = (list ?? this.kit?.[kind] ?? []).filter((m) => this.has(m, true)), must = first.filter((m) => this.has(m, true)); if (!names.length && !must.length) return
    const c = Math.cos(t.yaw), s = Math.sin(t.yaw), rows = shelf ? all : all.filter((f, i) => !i || (f[5] > 0.3 && /cart|side_1/.test(t.name))), bag: string[] = []; let main: [number, number, number] | undefined
    if (must.length > 1) must.splice(1); rows.forEach((f, row) => {
      const [y, fx, fz, W, D, clear] = f, put: [number, number, number, number][] = t.holds.filter((h) => Math.abs(h.pos.y - this.y - y) < 0.05).map((h) => { const dx = h.pos.x - t.pos.x, dz = h.pos.z - t.pos.z, r = Math.max(h.size[0], h.size[2]) / 2; return [dx * c - dz * s - fx, dx * s + dz * c - fz, r, r] }), m = n !== undefined ? row ? Math.ceil(n / 2) : n : shelf ? (this.rng.chance(0.92) ? Math.round(W * this.rng.range(2.2, 4)) : 0) : Math.max(1, Math.round(W * D * this.rng.range(2.4, 4.2))), want = [...(row ? [] : must), ...Array.from({ length: m }, () => '')]
      for (const sure of want) for (let j = 0; j < (sure ? 3 : 7); j++) {
        if (!bag.length) bag.push(...this.rng.shuffle(names.slice())); const name = sure || bag.pop()!; if (!name) break; if (!shelf && !sure && t.holds.some((h) => h.name === name)) continue; const p = this.pose(name), [a, h, b] = p.size, looks = FACES.test(name), yaw = looks || shelf ? this.rng.range(-0.18, 0.18) * (sure ? 0.7 : 1) : this.rng.range(-0.7, 0.7), ex = (Math.abs(a * Math.cos(yaw)) + Math.abs(b * Math.sin(yaw))) / 2, ez = (Math.abs(a * Math.sin(yaw)) + Math.abs(b * Math.cos(yaw))) / 2; if (h > clear - 0.015 || ex * 2 > W + 0.02 || ez * 2 > D + 0.04) continue
        const u = sure ? this.rng.range(-0.12, 0.12) * Math.max(0, W - ex * 2) : this.rng.range(-1, 1) * Math.max(0, W / 2 - ex - 0.02), v = sure ? -Math.max(0, D / 2 - ez - 0.03) * 0.6 : this.rng.range(shelf ? -0.4 : -1, 1) * Math.max(0, D / 2 - ez - 0.02); if (!sure && main && h > 0.2 && v > main[1] && Math.abs(u - main[0]) < ex + main[2]) continue; if (put.some(([p, q, x, z]) => Math.abs(p - u) < (x + ex) + 0.012 && Math.abs(q - v) < (z + ez) + 0.012)) continue
        put.push([u, v, ex, ez]); if (sure) main = [u, v, ex]; const U = fx + u, V = fz + v; this.lay(name, t.pos.x + U * c + V * s, t.pos.z - U * s + V * c, t.yaw + yaw, y, t, p); break
      }
    })
  }
  /** A lamp on a desk or table, to one side at the back. */
  lampOn(t: LevelThing, kind: string, o: LampOptions) { const f = FLATS[t.name]?.[0]; if (!f) return; const u = f[3] / 2 - 0.16, v = f[2] - f[4] * 0.24, c = Math.cos(t.yaw), s = Math.sin(t.yaw); this.lamps++; this.lamp(kind, t.pos.x + u * c + v * s, f[0], t.pos.z - u * s + v * c, t.yaw - 0.5, { ...o, on: t }) }
  /** Says what lies on the thing put last. */
  on(top?: string[], n?: number) { const t = this.last; if (t && this.decks.has(t)) this.decks.set(t, { top, n }) }
  /** What the game itself wants to stand here: a place at a wall, under the ceiling, on a table or on the floor, whichever suits it. */
  ask(name: string) {
    if (name === 'carriage' && this.level.tracks) return // it stands on its track already
    const meta = this.level.g.assets.meta('model', name) as any, [w, h, d] = this.size(name), was = this.last; this.asked.add(name); this.last = undefined; this.deep = true; const done = () => { this.deep = false; return !!this.last }
    if (meta?.mount === 'ceiling') { const c = this.room.center, m = this.middle(w, d) ?? { x: c.x, z: c.z, yaw: 0 }; this.last = this.level.place(name, m.x, this.y + this.tall, m.z, m.yaw, { room: this.room.id, floor: this.room.floor, top: true, far: 70 }); done(); return }
    if (meta?.mount === 'wall' || ON_WALL.has(name)) { for (const b of [...this.free((b) => b.left > w / 2 && b.right > w / 2), ...this.free()]) if (!(this.space.box(b.x + b.nx * 0.5, b.z + b.nz * 0.5, 0.35, 0.35, b.yaw) & TAKEN) && this.hang(name, b, /camera/.test(name) ? this.tall - 0.45 : 1.5)) { this.used.add(b); this.space.box(b.x + b.nx * 0.45, b.z + b.nz * 0.45, 0.35, 0.4, b.yaw, WAY); break } if (done()) return }
    else if (h < 0.75 && Math.max(w, d) * (SCALE[name] ?? 1) < 1.15 && !STANDS.test(name) && !(name in FURNITURE && !/radio_set|crt|typewriter|microscope|papers|books/.test(name))) {
      const table = Math.max(w, d) > 0.35 ? ['real_desk_metal', 'real_table_plain', 'desk_old'] : ['real_table_plain', 'desk_old'], T = table.find((n) => this.has(n, true))!, own = SETS[`set_${/radio/.test(name) ? 'radio' : /laptop/.test(name) ? 'laptop' : /microscope/.test(name) ? 'microscope' : /television/.test(name) ? 'tv' : 'none'}`]
      const free = [...this.level.things].reverse().find((t) => t.room === this.room && t.data.table && t.holds.length < 3); if (free && Math.max(w, d) < 0.35) { this.last = undefined; this.deck(free, [], [name], 1) } if (done()) return; this.deep = true
      for (const b of this.free()) { if (!this.back(T, b)) continue; const t = this.last!; t.data.table = true; this.decks.delete(t); this.used.add(b); this.last = undefined; this.deck(t, [name], own?.top ?? (own ? undefined : []), own ? 2 : 0); if (this.lamps < 3 && !/lamp|lantern|television|laptop/.test(name)) this.lampOn(t, 'pipe', { power: 0.8 }); if (own?.seat) { const n = [own.seat].flat().find((q) => this.has(q, true)); if (n) { const r = t.size[2] / 2 + 0.2, keep = this.last; this.put(n, t.pos.x + Math.sin(t.yaw) * r, t.pos.z + Math.cos(t.yaw) * r, t.yaw + Math.PI + this.rng.range(-0.3, 0.3), { with: true, gap: -0.12 }); this.last = keep } } this.last = this.level.things.find((q) => q.base === t && q.name === name); break }
      if (done()) return; this.deep = true
    }
    for (const b of this.free()) if (this.back(name, b)) { this.used.add(b); break } if (!this.last) for (const force of [false, true]) { if (this.last) break; const cells = this.rng.shuffle(this.room.cells.filter((c) => c.kind === 'floor')); for (const c of cells) if (this.put(name, c.pos.x, c.pos.z, this.rng.range(0, 6.28), { force })) break }
    if (!done()) warn(`g.level has: there is no room left for '${name}' in the ${this.w.toFixed(1)} × ${this.d.toFixed(1)} m of '${this.room.theme || 'a room'}'.`, 'Make the room larger, or put fewer things into it.'); this.last ??= was
  }
  /** Is this thing here already, because the game asked for it? Then its place in a list is filled. */
  given(name: string) { const s = SETS[name]; for (const n of s ? [s.main, s.bears ?? []].flat() : [name, this.kit?.swap[name] ?? []].flat()) if (this.asked.delete(n)) return true; return false }
  /** The last touch: small things on whatever is still bare, and something to walk round where a large room is empty in the middle. */
  finish() {
    // Walls that are still bare get what one finds in such a place, each once.
    const like = (this.level.o.style === 'house' ? HOME : LIKE).find((l) => l.rooms.test(this.room.theme)); if (this.kit && like) { const hall = this.room.kind === 'corridor', bays = this.free((b) => b.left + b.right > 0.9), list = this.rng.shuffle(like.side.filter((n) => this.has(n) && !(this.era === 'old' ? /radiator|cabinet_files/ : /sheeted/).test(n) && !this.level.things.some((t) => t.room === this.room && t.name === n))); const side = hall ? this.side : undefined; let left = Math.round(bays.length * (hall ? 0.4 : this.wear > 0.3 ? 0.85 : 0.5)); for (const b of side ? bays.filter(side) : bays) { if (left <= 0 || !list.length) break; for (let i = list.length - 1; i >= Math.max(0, list.length - 6); i--) if (this.back(list[i], b, this.rng.range(-0.3, 0.3))) { list.splice(i, 1); left--; this.used.add(b); break } } }
    for (const name of this.empty(this.kit ? like?.isle ?? [] : this.era === 'next' ? NEXT[this.room.theme] ?? [] : [])) { let best: [number, number] | undefined, far = this.w * this.d > 70 ? 1.4 : 1.05; for (const c of this.room.cells) for (const [a, b] of [[0, 0], [0.5, 0.5]]) { const x = c.pos.x + a * this.level.cell, z = c.pos.z + b * this.level.cell; for (let q = far; q < 3.4; q += 0.25) { if (this.space.box(x, z, q, q, 0) & 7) break; far = q + 0.01; best = [x, z] } } if (!best) break; const t = this.rng.int(0, 3) * Math.PI / 2; this.put(name, best[0], best[1], t + (this.wear > 0.2 ? this.rng.range(-0.35, 0.35) : this.rng.range(-0.06, 0.06))) }
    for (const [t, q] of [...this.decks]) if (!FULL.test(t.name)) this.deck(t, [], q.top, q.n); this.decks.clear()
  }
  /** Corridors are furnished along one side, so that nobody has to weave through them. */
  readonly side = (b: Bay): boolean => { const e = this.w >= this.d ? b.nz : b.nx; return Math.abs(e) < 0.5 || (e > 0) === this.room.id % 2 > 0 }
/** Groups for the middle: the larger the room, the more, each of them three times at most. */
  private empty(isle: string[]) { const list = this.rng.shuffle(isle.filter((q) => this.has(q))), n = this.room.kind === 'corridor' || this.room.outside || !list.length ? 0 : Math.min(12, list.length * 3, Math.floor((this.w * this.d - 16) / 18)); return Array.from({ length: Math.max(0, n) }, (_, i) => list[i % list.length]) }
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
  for (const [r, l] of exits) { if (r.kind === 'corridor' && l.length > 1) { const [w, q] = r.size, e = r.id % 2 ? 1 : -1; space.middle(l, r.min, r.max, Math.min(wide, 1.1), w >= q ? q < 4.5 ? [0, e] : undefined : w < 4.5 ? [e, 0] : undefined); continue } const done = [l[0]], left = l.slice(1); while (left.length) { let bi = 0, bj = 0, bd = Infinity; left.forEach((p, i) => done.forEach((q, j) => { const d = p.distanceToSquared(q); if (d < bd) { bd = d; bi = i; bj = j } })); space.way(done[bj], left[bi], wide); done.push(left.splice(bi, 1)[0]) } }
}
