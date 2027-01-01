// Where things can walk, and the way from here to there.
// The ground is mapped in patches of 32 × 32 squares, each made the first time a search reaches it. A patch knows every
// storey above every square, already shrunk by the size of the walker, and joins the squares into rectangles. Searches run
// over the rectangles, so crossing an open field is a few steps, and the way found is pulled tight like a string.
import { Vector3 } from 'three'
import type RAPIER from '@dimforge/rapier3d-compat'
import type { Game } from '../game'
import type { Entity } from '../core/entity'
import type { Body } from '../physics/physics'
import { check, fail } from '../core/errors'
import { clamp, toVec, type Place } from '../core/math'
import type { NavShowOptions } from './show'
import { shapeOf } from './body'
import { Columns, GroundSolid, MeshSolid, N, RoundSolid, SolidIndex, solidsOf, type Solid } from './solids'

export interface NavPathOptions {
  /** Takes the size and the abilities of this entity. */
  as?: Entity
  /** Half as wide as the walker, in metres. Default 0.35. */
  r?: number
  /** How tall the walker is. Default 1.8. */
  h?: number
  /** Widest gap it can jump over, in metres. Default 0: it only walks. */
  jump?: number
  /** Deepest it may drop down, in metres. Default 0. */
  drop?: number
  /** May cross deep water. */
  swim?: boolean
  /** When there is no way, gives the way to the nearest place it can reach instead of null. */
  partial?: boolean
}
export interface NavZoneOptions {
  /** How much walkers dislike it: 1 is normal ground, 5 is only worth it when the way round is five times as long, 0.5 draws them in. */
  cost?: number
  /** Nobody walks here. */
  block?: boolean
  /** Metres: [width, depth], for a rectangle instead of a circle. */
  size?: [number, number]
}
export interface NavLinkOptions {
  /** Can be used in both directions. Default true. */
  both?: boolean
  /** How long it seems, in metres. Default the distance. */
  cost?: number
  /** Moves the walker from one end to the other, for lifts, ladders and portals. Without it the walker hops across. */
  use?: (who: Entity, to: Vector3) => void
}
export interface NavDoorOptions {
  /** Called by a walker that wants to pass. Default: the door's own open(), or an 'interact' event on it. */
  open?: (by: Entity) => void
  /** True while nobody can pass. Default: the door's own locked. */
  locked?: () => boolean
}

/** What a walker can do besides walking. */
export interface Can {
  /** Widest gap in metres. */ jump: number
  /** Highest it jumps up. Default a little under half of jump, 1.5 at most. */ up?: number
  /** Deepest it drops down. */ drop: number
  /** Crosses deep water. */ swim: boolean
}
export const WALK: Can = { jump: 0, drop: 0, swim: false }
/** Size class of a walker. Walkers of about the same size share a map. */
export class Layer {
  readonly patches = new Map<number, Patch>()
  /** Counts patches thrown away, so that neighbours know when to look again. */ deaths = 0; /** @internal Goes through all of them, a few in each step: see Nav.tidy(). */ round?: Iterator<Patch>
  constructor(readonly id: string, readonly r: number, readonly h: number, readonly step: number, readonly cos: number, readonly s: number) {}
}
interface Area { cost: number; block?: boolean; deep?: boolean; door?: Door }
export interface Door { e: Entity; area: number; open: (by: Entity) => void; locked: () => boolean; /** Was it locked at the last step? */ shut?: boolean; box: [number, number, number, number, number, number] }
/** Where a rectangle meets the next one. side: 0 +x, 1 +z, 2 -x, 3 -z. The crossing runs from a to b along the other axis, at line. */
interface Edge { to: Rect; side: number; line: number; a: number; b: number }
/** A way that is not walking: a jump, a drop or one the game added. */
export interface Hop { from: Rect; to: Rect; a: Vector3; b: Vector3; gap: number; cost: number; link?: Link }
export interface Link { a: Vector3; b: Vector3; o: NavLinkOptions; alive: boolean }

class Node { run = 0; g = 0; x = 0; z = 0; from: Rect | null = null; edge: Edge | null = null; hop: Hop | null = null; closed = false }
export class Rect {
  edges: Edge[] | null = null; hops: Hop[] | null = null; back: Hop[] = []; seen = -1
  readonly nodes: Node[] = []
  constructor(readonly p: Patch, readonly id: number, readonly i0: number, readonly j0: number, readonly i1: number, readonly j1: number, readonly area: number) {}
}
export class Patch {
  dead = false; rects: Rect[] = []; hopsFor = ''; hopsSeen = -1; /** The step in which somebody last stood on it, looked across it or came to it in a search. */ used = 0
  constructor(readonly id: number, readonly born: number, readonly cx: number, readonly cz: number, readonly ox: number, readonly oz: number, /** First floor of each square. */ readonly start: Uint16Array, readonly y: Float32Array, readonly area: Uint8Array, readonly rect: Uint16Array, /** For each floor, the floor next to it in four directions. */ readonly next: Uint16Array) {}
}
const NONE = 65535, DX = [1, 0, -1, 0], DZ = [0, 1, 0, -1]
/** So many patches are kept whatever becomes of them, some fifty megabytes. Of what is more those go that nobody has used for so many steps, and the sooner the more there are. To make one again takes a tenth of a millisecond. */
const KEPT = 2000, IDLE = 3600
/** @internal A look far ahead makes so many patches at most, and the next one goes on from there: half a kilometre at once would hold up a step. */
export const AHEAD = 16
/** A place on the map. */
export class Spot { p!: Patch; f = 0; i = 0; j = 0; x = 0; y = 0; z = 0; get rect() { return this.p.rects[this.p.rect[this.f]] } set(o: Spot) { this.p = o.p; this.f = o.f; this.i = o.i; this.j = o.j; this.x = o.x; this.y = o.y; this.z = o.z; return this } }
/** A way: its corners, and how to get from a corner to the next when that is not walking. */
export interface Route { pts: Vector3[]; hops: (Hop | null)[]; partial: boolean; at: number; /** It only gets near, because the search had gone on for too long: from its end the way may be found. */ cut?: boolean }

class Heap {
  private f: number[] = []; private n: number[] = []; private v: Rect[] = []; private seq = 0
  get size() { return this.v.length }
  clear() { this.f.length = this.n.length = this.v.length = 0; this.seq = 0 }
  push(r: Rect, f: number) {
    const F = this.f, S = this.n, V = this.v; let i = V.length; const n = this.seq++; F.push(f); S.push(n); V.push(r)
    while (i > 0) { const p = (i - 1) >> 1; if (F[p] <= f) break; F[i] = F[p]; S[i] = S[p]; V[i] = V[p]; i = p } F[i] = f; S[i] = n; V[i] = r
  }
  pop(): Rect {
    const F = this.f, S = this.n, V = this.v, top = V[0], f = F.pop()!, n = S.pop()!, r = V.pop()!, len = V.length; if (!len) return top
    let i = 0; for (;;) { let c = 2 * i + 1; if (c >= len) break; if (c + 1 < len && (F[c + 1] < F[c] || (F[c + 1] === F[c] && S[c + 1] < S[c]))) c++; if (F[c] > f || (F[c] === f && S[c] > n)) break; F[i] = F[c]; S[i] = S[c]; V[i] = V[c]; i = c } F[i] = f; S[i] = n; V[i] = r
    return top
  }
}

let runs = 0
/** A search over the rectangles that can stop and go on later. */
class Finder {
  private heap = new Heap(); private run = 0
  L!: Layer; can!: Can; goals = new Map<Rect, Vector3>(); gx = 0; gz = 0; best: Rect | null = null; private bestH = Infinity; visited = 0; deaths = 0; reverse = false; root: Rect | null = null; /** Portals, and how far it is from their other ends to the goal: without them a way through one, which leads away from it at first, would never be found where one can walk straight on. */ doors: { x: number; z: number; left: number }[] = []
  constructor(readonly nav: Nav, readonly slot: number) {}
  node(r: Rect) { return r.nodes[this.slot] ??= new Node() }
  has(r: Rect) { const n = r.nodes[this.slot]; return !!n && n.run === this.run && n.closed }
  /** Has it come to a patch, or is one of its goals there? */
  knows(p: Patch) { for (const r of p.rects) { const n = r.nodes[this.slot]; if (n && this.holds(n) || this.goals.has(r)) return true } return false }
  /** Was it there, and not one before it? */ holds(n: Node) { return n.run === this.run }
  /** Nobody goes on with it: it holds nothing of the map any more. */
  ends() { if (!this.root) return; this.heap.clear(); this.goals = new Map(); this.best = this.root = null; this.run = -1 }
  begin(L: Layer, can: Can, from: Rect, x: number, z: number, reverse = false) {
    this.L = L; this.can = can; this.run = ++runs; this.heap.clear(); this.visited = 0; this.best = from; this.bestH = Infinity; this.reverse = reverse; this.deaths = L.deaths; this.root = from; if (reverse) this.goals.clear()
    const n = this.node(from); n.run = this.run; n.g = 0; n.x = x; n.z = z; n.from = null; n.edge = null; n.hop = null; n.closed = false; this.heap.push(from, 0)
  }
  /** Goes on for some work, or until a goal is reached. */
  go(work: number): 'busy' | 'found' | 'none' {
    const { nav, heap, L, can, slot, run } = this
    while (heap.size) {
      if (work <= 0) return 'busy'
      const r = heap.pop(), n = r.nodes[slot]; if (n.closed) continue
      n.closed = true; this.visited++; work--; r.p.used = nav.now
      if (!this.reverse) { if (this.goals.has(r)) { this.best = r; return 'found' } const h = Math.hypot(n.x - this.gx, n.z - this.gz); if (h < this.bestH) { this.bestH = h; this.best = r } }
      const spent = nav.spent, cost = nav.areas[r.area].cost
      for (const e of nav.edgesOf(L, r)) {
        const to = e.to, area = nav.areas[to.area]; if (area.block || (area.deep && !can.swim) || (area.door && area.door.locked())) continue
        // Cross where the shortest way to the goal would.
        let x: number, z: number; const ends = this.goals.get(to), gx = this.reverse ? n.x : ends ? ends.x : this.gx, gz = this.reverse ? n.z : ends ? ends.z : this.gz
        if (e.side & 1) { z = e.line; const g = (gz - z) * (e.side === 1 ? 1 : -1) >= 0 ? gz : 2 * z - gz, k = Math.abs(g - n.z) < 1e-6 ? 0 : (z - n.z) / (g - n.z); x = n.x + (gx - n.x) * k; x = x < e.a ? e.a : x > e.b ? e.b : x }
        else { x = e.line; const g = (gx - x) * (e.side === 0 ? 1 : -1) >= 0 ? gx : 2 * x - gx, k = Math.abs(g - n.x) < 1e-6 ? 0 : (x - n.x) / (g - n.x); z = n.z + (gz - n.z) * k; z = z < e.a ? e.a : z > e.b ? e.b : z }
        this.reach(to, n.g + Math.hypot(x - n.x, z - n.z) * cost + (area.door ? 1 : 0), x, z, r, e, null)
      }
      if (can.jump > 0 || can.drop > 0 || nav.links.length) {
        nav.hopsNear(L, r, this.reverse)
        for (const h of this.reverse ? r.back : r.hops!) {
          const to = this.reverse ? h.from : h.to, dy = h.b.y - h.a.y; if (to.p.dead || (this.reverse && !to.hops?.includes(h))) continue
          if (h.link) { if (!h.link.alive) continue } else if (h.gap > can.jump && !(dy < -0.3 && h.gap <= 1.3 && can.drop > 0)) continue
          else if (dy > (can.up ?? Math.min(1.5, can.jump * 0.45)) || -dy > Math.max(can.drop, can.jump > 0 ? 1 : 0)) continue
          const area = nav.areas[to.area]; if (area.block || (area.deep && !can.swim)) continue
          const p = this.reverse ? h.b : h.a, q = this.reverse ? h.a : h.b
          this.reach(to, n.g + Math.hypot(p.x - n.x, p.z - n.z) * cost + h.cost, q.x, q.z, r, null, h)
        }
      }
      work -= nav.spent - spent
    }
    return 'none'
  }
  /** Metres that are left at least. */ private rest(x: number, z: number) { let d = Math.hypot(x - this.gx, z - this.gz); for (const q of this.doors) d = Math.min(d, Math.hypot(x - q.x, z - q.z) + q.left); return d }
  private reach(to: Rect, g: number, x: number, z: number, from: Rect, edge: Edge | null, hop: Hop | null) {
    const m = this.node(to); if (m.run === this.run && (m.closed || m.g <= g + 1e-4)) return
    m.run = this.run; m.closed = false; m.g = g; m.x = x; m.z = z; m.from = from; m.edge = edge; m.hop = hop
    this.heap.push(to, this.reverse ? g : g + this.rest(x, z))
  }
}

interface Rec { solids: Solid[]; body?: Body; c?: RAPIER.Collider; x: number; y: number; z: number; qx: number; qy: number; qz: number; qw: number; moving: number; at: number; door?: Door }
/** Steps a moving thing must rest before it is part of the map again. */
const REST = 20
const SIZES = [0.2, 0.3, 0.4, 0.55, 0.8, 1.1, 1.5, 2.2], TALLS = [0.6, 0.9, 1.2, 1.5, 1.8, 2.1, 2.5, 3, 3.6, 4.5, 6, 8]
const pickNear = (list: number[], v: number) => list.reduce((a, b) => Math.abs(b - v) < Math.abs(a - v) ? b : a)

export class Nav {
  /** True once something has asked for a way. Until then the map costs nothing. */
  live = false
  /** The map that the rules walk on, and a second one for whoever asks between steps, such as drawing code: so asking never changes what happens. */
  readonly layers = new Map<string, Layer>(); private readonly aside = new Map<string, Layer>()
  readonly areas: Area[] = [{ cost: 1 }, { cost: 4, deep: true }]
  readonly links: Link[] = []
  /** Patches made so far. */ made = 0; /** @internal The step it is. */ now = 0
  /** @internal work done besides visiting rectangles, in the same unit: about a microsecond */ spent = 0
  /** Goes up whenever the map changes. */ version = 0
  /** Recent changes: version, x0, z0, x1, z1. */ readonly changes: [number, number, number, number, number][] = []
  private index = new SolidIndex(); private recs = new Map<Body | number, Rec>(); private pending = new Set<Body>(); private watch: Rec[] = []; private movers: Rec[] = []
  private zones: { area: number; x: number; z: number; r: number; w: number; d: number }[] = []; /** @internal */ doors: Door[] = []; private fields = 0; private ground?: Solid; private groundFn?: any
  private cols = new Columns(); private finder = new Finder(this, 0); private asker = new Finder(this, 1); private probe = new Finder(this, 2); private left = 400; private shared: { f: Finder; key: string; used: number }[] = []
  private queue: Ask[] = []; private asking: Ask | null = null
  private keep = new Float64Array(64)
  private tmpY = new Float32Array(16384); private tmpA = new Uint8Array(16384)
  /** Draws the walkable ground, the ways and what brains see and think. Call it again with false to stop. */
  show!: (on?: boolean | NavShowOptions) => void
  constructor(readonly g: Game) { this.hook() }

  // ---- the questions a game asks ----
  /** The way from one place to another, as a list of corners, or null when there is none. */
  path(from: Place, to: Place, o?: NavPathOptions): Vector3[] | null {
    check(o, 'NavPathOptions', 'g.path'); const L = this.layerFor(o?.as, o), can = this.canOf(o?.as, o), a = this.spotAt(L, from), goal = this.goalsAt(L, to, a)
    if (!a || !goal) return null
    const route = this.find(L, can, a, goal, !!o?.partial); return route && route.pts
  }
  /** Can you walk from one place to another? */
  reachable(from: Place, to: Place, o?: NavPathOptions): boolean { return !!this.path(from, to, { ...o, partial: false }) }
  /** A random place to walk to within some metres of another, always one that can be reached from it. */
  random(at: Place, r = 10, o?: NavPathOptions): Vector3 | null {
    const L = this.layerFor(o?.as, check(o, 'NavPathOptions', 'g.nav.random')), s = this.spotAt(L, at, 3); if (!s) return null
    const can = this.canOf(o?.as, o), c = toVec(at, _a), list: Rect[] = [s.rect], seen = new Set<Rect>(list); let sum = 0; const sizes: number[] = []
    for (let k = 0; k < list.length && k < 400; k++) {
      const q = list[k]; sizes.push(sum += (q.i1 - q.i0 + 1) * (q.j1 - q.j0 + 1))
      for (const e of this.edgesOf(L, q)) { const p = e.to.p, x0 = p.ox + e.to.i0 * L.s, x1 = p.ox + (e.to.i1 + 1) * L.s, z0 = p.oz + e.to.j0 * L.s, z1 = p.oz + (e.to.j1 + 1) * L.s, area = this.areas[e.to.area]; if (seen.has(e.to) || area.block || area.cost > 2 || (area.deep && !can.swim) || area.door?.locked()) continue; seen.add(e.to); if (Math.hypot(Math.max(x0 - c.x, 0, c.x - x1), Math.max(z0 - c.z, 0, c.z - z1)) < r) list.push(e.to) }
    }
    for (let k = 0; k < 24; k++) {
      const v = this.g.rng.next() * sum; let i = 0; while (sizes[i] <= v) i++
      const q = list[i], x = q.p.ox + (q.i0 + this.g.rng.next() * (q.i1 - q.i0 + 1)) * L.s, z = q.p.oz + (q.j0 + this.g.rng.next() * (q.j1 - q.j0 + 1)) * L.s
      if (Math.hypot(x - c.x, z - c.z) <= r) return new Vector3(x, this.yIn(L, q, x, z), z)
    }
    return new Vector3(s.x, s.y, s.z)
  }
  /** The nearest place a walker can stand on, or null when there is none within reach. */
  floor(at: Place, reach = 2, o?: NavPathOptions): Vector3 | null { const s = this.spotAt(this.layerFor(o?.as, check(o, 'NavPathOptions', 'g.nav.floor')), at, reach); return s && new Vector3(s.x, s.y, s.z) }
  /** Can you walk in a straight line from one place to another? */
  straight(from: Place, to: Place, o?: NavPathOptions): boolean {
    const L = this.layerFor(o?.as, check(o, 'NavPathOptions', 'g.nav.straight')), a = this.spotAt(L, from, 0.8), b = toVec(to, _b); if (!a) return false
    return this.line(L, a, b.x, b.z, this.canOf(o?.as, o), _t) && Math.abs(_t.y - b.y) < L.h
  }
  /** A place to hide from something: near, reachable, and out of its sight. */
  cover(at: Place, from: Place, r = 10, o?: NavPathOptions): Vector3 | null {
    const L = this.layerFor(o?.as, check(o, 'NavPathOptions', 'g.nav.cover')), s = this.spotAt(L, at, 2); if (!s) return null
    const c = toVec(at, new Vector3()), t = toVec(from, new Vector3()), found: [number, Vector3][] = []
    // Things worth hiding behind: seen from the threat, the far side of whatever stands around here.
    this.index.near(c.x - r, c.z - r, c.x + r, c.z + r, (q) => {
      if (q.y1 < s.y + L.h * 0.55 || q.y0 > s.y + 0.6 || Math.max(q.x1 - q.x0, q.z1 - q.z0) > 14 || found.length > 40) return
      const x = (q.x0 + q.x1) / 2, z = (q.z0 + q.z1) / 2, l = Math.hypot(x - t.x, z - t.z) || 1, w = Math.max(q.x1 - q.x0, q.z1 - q.z0) / 2 + L.r + 0.15, px = x + (x - t.x) / l * w, pz = z + (z - t.z) / l * w, d = Math.hypot(px - c.x, pz - c.z)
      if (d < r && l > 2) found.push([d + Math.max(0, 5 - Math.hypot(px - t.x, pz - t.z)) * 3, new Vector3(px, s.y, pz)])
    })
    found.sort((a, b) => a[0] - b[0]); let tries = 0
    for (const [, p] of found) {
      if (tries++ > 8) break
      const q = this.spotAt(L, p, 0.7); if (!q || this.g.physics.clear([t.x, t.y + 1.5, t.z], [q.x, q.y + 0.9, q.z])) continue
      const to = new Vector3(q.x, q.y, q.z), way = this.find(L, WALK, s, new Map([[q.rect, to]]), false); if (!way) continue
      let len = 0; for (let i = 1; i < way.pts.length; i++) len += way.pts[i].distanceTo(way.pts[i - 1]); if (len < r * 1.8) return to
    }
    return null
  }

  // ---- what a game can say about its ground ----
  /** Looks again at the ground around a place. Only needed for things changed behind the engine's back; props, doors and terrain are noticed. */
  dirty(at: Place, r = 5) {
    if (!this.live) return
    const p = toVec(at, _a), w = this.g.physics.world
    for (const [k, rec] of this.recs) if (typeof k === 'number' && !rec.c!.isValid()) this.drop(k)
    this.g.physics.dirty = true; this.g.physics.flush()
    w.collidersWithAabbIntersectingAabb({ x: p.x, y: p.y, z: p.z }, { x: r, y: 1000, z: r }, (c) => { if (!this.g.physics.owners.has(c.handle) && !this.recs.has(c.handle)) this.loose(c); return true })
    this.wipe(p.x - r, p.z - r, p.x + r, p.z + r)
  }
  /** Makes a round (or rectangular) piece of ground dearer, cheaper or forbidden. Returns a handle with remove(). */
  zone(at: Place, r: number, o: NavZoneOptions = {}): { remove(): void } {
    check(o, 'NavZoneOptions', 'g.nav.zone'); if (o.cost !== undefined && !(o.cost > 0)) fail(`g.nav.zone(): cost is ${o.cost}.`, 'Use a number above 0, or block: true to close the ground.')
    const p = toVec(at, _a), z = { area: this.newArea({ cost: o.cost ?? 1, block: o.block }), x: p.x, z: p.z, r, w: (o.size?.[0] ?? 0) / 2, d: (o.size?.[1] ?? 0) / 2 }, w = Math.max(z.w, z.d, o.size ? 0 : r)
    this.zones.push(z); this.wipe(z.x - w, z.z - w, z.x + w, z.z + w)
    return { remove: () => { const i = this.zones.indexOf(z); if (i >= 0) { this.zones.splice(i, 1); this.wipe(z.x - w, z.z - w, z.x + w, z.z + w); this.spare.push(z.area) } } }
  }
  /** Joins two places that walking does not: a ladder, a lift, a portal, a long jump. Returns a handle with remove(). */
  link(a: Place, b: Place, o: NavLinkOptions = {}): { remove(): void } {
    check(o, 'NavLinkOptions', 'g.nav.link'); const l: Link = { a: toVec(a, new Vector3(), (x, z) => this.g.groundAt(x, z)), b: toVec(b, new Vector3(), (x, z) => this.g.groundAt(x, z)), o, alive: true }
    this.links.push(l); this.forgetHops(); return { remove: () => { l.alive = false; const i = this.links.indexOf(l); if (i >= 0) this.links.splice(i, 1) } }
  }
  /** Tells walkers that this entity is a door: they plan ways through it and open it when they get there. Entities tagged 'door' are noticed without this. */
  door(e: Entity, o: NavDoorOptions = {}) {
    check(o, 'NavDoorOptions', 'g.nav.door'); const x = e as any
    const d: Door = this.doors.find((q) => q.e === e) ?? { e, area: 0, open: (by) => { if (typeof x.open === 'function') x.open(by); else e.emit('interact', by) }, locked: () => x.locked === true, box: [0, 0, 0, 0, 0, 0] }
    if (o.open) d.open = o.open; if (o.locked) d.locked = o.locked
    if (!d.area) { d.area = this.newArea({ cost: 1, door: d }); this.doors.push(d); if (this.live && e.body) { this.drop(e.body); this.track(e.body) } }
    return d
  }
  private spare: number[] = []
  /** @internal Whoever is stuck marks the ground there for a while, but leaves room for the zones of the game: a horde before a wall would take them all. */
  get room() { return this.spare.length > 0 || this.areas.length < 150 }
  private newArea(a: Area) { const i = this.spare.pop(); if (i !== undefined) { this.areas[i] = a; return i } if (this.areas.length > 250) fail('There are more than 250 nav zones and doors.', 'Remove zones you no longer need: zone.remove().'); this.areas.push(a); return this.areas.length - 1 }

  // ---- keeping up with the world ----
  private hook() {
    const P = this.g.physics, set = P.bodies as any, add = set.add, del = set.delete, more = P.addWorld
    set.add = (b: Body) => { if (this.live) this.pending.add(b); return add.call(set, b) }
    set.delete = (b: Body) => { if (this.live) { this.pending.delete(b); this.drop(b) } return del.call(set, b) }
    P.addWorld = (d, slim) => { const c = more.call(P, d, slim); if (this.live) this.loose(c); return c }
  }
  /** Forgets everything; the next question starts a new map. */
  reset() {
    this.live = false; this.layers.clear(); this.aside.clear(); this.areas.length = 2; this.spare = []; this.links.length = 0; this.changes.length = 0; this.index = new SolidIndex(); this.recs.clear(); this.pending.clear(); this.watch = []; this.movers = []; this.zones = []; this.doors = []
    this.fields = 0; this.ground = this.groundFn = undefined; this.shared = []; this.queue = []; this.asking = null; this.made = this.now = 0; for (const f of [this.finder, this.asker, this.probe]) f.ends()
  }
  /** @internal */ sync() {
    if (!this.live) {
      this.live = true; const P = this.g.physics
      for (const d of this.doors) if (d.e.body) this.track(d.e.body)
      for (const b of P.bodies) if (!this.recs.has(b)) this.track(b)
      P.world.forEachCollider((c) => { if (!P.owners.has(c.handle)) this.loose(c) })
    }
    if (this.pending.size) { const list = [...this.pending]; this.pending.clear(); for (const b of list) this.track(b) }
    const fn = this.fields && !this.g.physics.land?.wide ? undefined : this.g.terrainHeight
    if (fn !== this.groundFn) { this.groundFn = fn; if (this.ground) this.index.remove(this.ground); this.ground = undefined; if (fn) this.index.add(this.ground = new GroundSolid(fn, 0.4)); this.wipe(-Infinity, -Infinity, Infinity, Infinity) }
  }
  /** Things that walk by themselves are not part of the ground. */
  private walks(e: Entity) { const x = e as any; return !!x._legs || typeof x.move === 'function' || x.mover || this.g.players?.some((p) => p.entity === e) }
  /** The world, bodies, landscapes and panes. */ private counts(c: RAPIER.Collider) { return !c.isSensor() && ((c.collisionGroups() >>> 16) & 579) > 0 }
  private solids(c: RAPIER.Collider, out: Solid[]) {
    const R = this.g.physics.R; solidsOf(R, c.shape, c.translation(), c.rotation(), out, () => { c.clearShapeCache(); return c.shape })
    if (c.shape.type === R.ShapeType.HeightField || (!c.parent() && out[out.length - 1] instanceof MeshSolid && (c.shape as any).indices.length > 12000)) this.fields++
  }
  private track(b: Body) {
    if (b.kind === 'sensor' || b.kind === 'dynamic' || b.kind === 'none' || !b.e.alive || this.recs.has(b)) return
    if (b.kind === 'kinematic' && this.walks(b.e)) return
    const e = b.e, rec: Rec = { solids: [], body: b, x: e.pos.x, y: e.pos.y, z: e.pos.z, qx: e.quat.x, qy: e.quat.y, qz: e.quat.z, qw: e.quat.w, moving: 0, at: this.watch.length }
    this.recs.set(b, rec); this.watch.push(rec); if (b.kind === 'kinematic') this.movers.push(rec)
    let door = this.doors.find((d) => d.e === e); if (!door && e.is('door')) { door = this.door(e); if (this.recs.get(b) !== rec) return }
    this.shape(rec); rec.door = door
    if (door) {
      const x = door.box; x[0] = x[1] = x[2] = Infinity; x[3] = x[4] = x[5] = -Infinity
      for (const s of rec.solids) { x[0] = Math.min(x[0], s.x0); x[1] = Math.min(x[1], s.y0); x[2] = Math.min(x[2], s.z0); x[3] = Math.max(x[3], s.x1); x[4] = Math.max(x[4], s.y1); x[5] = Math.max(x[5], s.z1) }
      rec.solids = []; this.wipe(x[0], x[2], x[3], x[5])
    } else this.put(rec)
  }
  private loose(c: RAPIER.Collider) { if (!this.counts(c) || this.g.physics.brief.has(c.handle)) return; const rec: Rec = { solids: [], c, x: 0, y: 0, z: 0, qx: 0, qy: 0, qz: 0, qw: 1, moving: 0, at: -1 }; this.solids(c, rec.solids); this.recs.set(c.handle, rec); this.put(rec) }
  private shape(rec: Rec) {
    rec.solids = []; const b = rec.body!, e = b.e, now = b.rb.translation()
    // Game code moves entities; the physics world hears of it at the end of the step.
    if (Math.abs(now.x - e.pos.x) + Math.abs(now.y - e.pos.y) + Math.abs(now.z - e.pos.z) > 1e-5 || Math.abs(e.quat.dot(b.rb.rotation() as any)) < 0.999999) { b.rb.setTranslation(e.pos, false); b.rb.setRotation(e.quat, false); this.g.physics.world.propagateModifiedBodyPositionsToColliders() }
    const door = this.doors.some((d) => d.e === e); for (const c of b.colliders) if (this.counts(c) && (door || c.isEnabled())) this.solids(c, rec.solids)
  }
  private put(rec: Rec) { for (const s of rec.solids) { this.index.add(s); this.wipe(s.x0, s.z0, s.x1, s.z1) } }
  private lift(rec: Rec) { for (const s of rec.solids) { this.index.remove(s); this.wipe(s.x0, s.z0, s.x1, s.z1) } rec.solids = [] }
  private drop(k: Body | number) {
    const rec = this.recs.get(k); if (!rec) return
    this.recs.delete(k); this.lift(rec); if (rec.at >= 0) { const l = this.watch.pop()!; if (l !== rec) { this.watch[rec.at] = l; l.at = rec.at } } let i = this.movers.indexOf(rec); if (i >= 0) this.movers.splice(i, 1)
    if (rec.door) { const x = rec.door.box; i = this.doors.indexOf(rec.door); if (i >= 0) this.doors.splice(i, 1); this.wipe(x[0], x[2], x[3], x[5]); this.spare.push(rec.door.area) }
  }
  /** @internal something began to walk by itself */ walker(e: Entity) { if (this.live && e.body && this.recs.has(e.body)) this.drop(e.body) }
  /** Throws away the patches under a rectangle. */
  private wipe(x0: number, z0: number, x1: number, z1: number) {
    if (!(x1 >= x0)) return
    this.version++; this.changes.push([this.version, x0, z0, x1, z1]); if (this.changes.length > 32) this.changes.shift()
    for (const all of [this.layers, this.aside]) for (const L of all.values()) {
      const m = L.r + L.s, w = N * L.s
      const kill = (p: Patch) => { this.off(L, p); L.deaths++ }
      if ((x1 - x0) * (z1 - z0) / (w * w) > L.patches.size) { for (const p of [...L.patches.values()]) if (p.ox < x1 + m && p.ox + w > x0 - m && p.oz < z1 + m && p.oz + w > z0 - m) kill(p); continue }
      for (let cx = Math.floor((x0 - m) / w); cx <= Math.floor((x1 + m) / w); cx++) for (let cz = Math.floor((z0 - m) / w); cz <= Math.floor((z1 + m) / w); cz++) { const p = L.patches.get(keyOf(cx, cz)); if (p) kill(p) }
    }
  }
  private look(rec: Rec) {
    const b = rec.body!, e = b.e, same = Math.abs(e.pos.x - rec.x) + Math.abs(e.pos.y - rec.y) + Math.abs(e.pos.z - rec.z) < 0.004 && Math.abs(e.quat.x * rec.qx + e.quat.y * rec.qy + e.quat.z * rec.qz + e.quat.w * rec.qw) > 0.99999
    if (rec.door || (e.brain && b.kind === 'static')) return
    if (same) { if (rec.moving && this.g.clock.tick - rec.moving >= REST) { rec.moving = 0; this.shape(rec); this.put(rec) } return }
    rec.x = e.pos.x; rec.y = e.pos.y; rec.z = e.pos.z; rec.qx = e.quat.x; rec.qy = e.quat.y; rec.qz = e.quat.z; rec.qw = e.quat.w
    if (!rec.moving) this.lift(rec); rec.moving = this.g.clock.tick
  }
  /** @internal once per step: notices what moved, and works on the questions that wait */
  tick() {
    if (!this.live) return
    this.now = this.g.clock.tick; this.sync()
    for (const r of this.movers) this.look(r)
    for (const d of this.doors) { const l = d.locked(); if (l !== d.shut) { if (d.shut !== undefined) this.wipe(d.box[0], d.box[2], d.box[3], d.box[5]); d.shut = l } }
    const l = this.watch, n = Math.ceil(l.length / 20); for (let k = 0; k < n; k++) { const r = l[(this.g.clock.tick * n + k) % l.length]; if (r && r.body!.kind === 'static') this.look(r) }
    this.left = Math.min(320, this.left + 320); this.work(); this.tidy(this.layers); this.tidy(this.aside)
  }
  /**
   * Lets go of patches, a few in each step: to look for a way of two kilometres takes thousands of them, and to walk it a handful. Nothing has changed on their ground, so no search begins anew and nobody asks again, and made once more they are the
   * same. Whatever a search that still goes on has come to stays. What counts is the step in which each was used last, so every machine lets go of the same ones.
   */
  private tidy(all: Map<string, Layer>) {
    let n = 0; for (const L of all.values()) n += L.patches.size; if (n <= KEPT) return
    this.finder.ends(); this.probe.ends(); if (!this.asking) this.asker.ends(); for (const s of this.shared) if (this.now - s.used > 600) { s.key = ''; s.f.ends() }
    for (const L of all.values()) for (let k = Math.ceil(L.patches.size / 240); k > 0 && n > KEPT; k--) {
      let p = L.round?.next().value as Patch | undefined; if (!p) { L.round = L.patches.values(); p = L.round.next().value as Patch | undefined; if (!p) break }
      if ((this.now - p.used) * n * n > IDLE * KEPT * KEPT && !this.sought(L, p)) { this.off(L, p); n-- }
    }
  }
  private sought(L: Layer, p: Patch) { if (this.asking && this.asker.L === L && this.asker.knows(p)) return true; for (const s of this.shared) if (s.key && s.f.L === L && s.f.knows(p)) return true; return false }
  /** Takes a patch off the map, and out of all that those beside it know: whoever goes there finds it again. Nothing is left in it that leads on to others, or one of them would hold all that were ever there; only the search that goes on just now finds its way back. */
  private off(L: Layer, p: Patch) {
    const live = this.asking ? this.asker : undefined, cut = (r: Rect, all = false) => { for (const n of r.nodes) if (n && (all || n.from?.p === p) && !live?.holds(n)) n.from = n.edge = n.hop = null }; L.patches.delete(p.id); p.dead = true
    for (let d = 0; d < 4; d++) for (const r of L.patches.get(keyOf(p.cx + DX[d], p.cz + DZ[d]))?.rects ?? []) { if (r.edges?.some((e) => e.to.p === p)) r.edges = null; cut(r) }
    for (const r of p.rects) {
      for (const h of r.hops ?? []) { cut(h.to); const l = h.to.back, i = l.indexOf(h); if (i >= 0) l.splice(i, 1) } for (const h of r.back) { const { from: q } = h, i = q.hops?.indexOf(h) ?? -1; cut(q); if (i >= 0) q.hops!.splice(i, 1); q.p.hopsFor = ''; q.p.hopsSeen = -1 }
      cut(r, true); r.edges = r.hops = null; r.back = []
    }
  }

  /**
   * @internal In the first step of a scene, which still passes behind the curtain: makes the map round those who think, first where it is nearest to somebody who plays. Otherwise all of that waits for the step in which
   * they look round for the first time, in the middle of play, and a phone stands still for it. A part of the rules: every machine makes the same.
   */
  open(who: readonly { L: Layer; at: Vector3; hops: boolean }[], players: readonly Vector3[], most = 56, far = 10) {
    const list = new Map<string, [score: number, L: Layer, cx: number, cz: number]>()
    for (const { L, at } of who) {
      const w = N * L.s, d = Math.min(200, ...players.map((p) => Math.hypot(p.x - at.x, p.z - at.z))) * 0.2
      for (let cx = Math.floor((at.x - far) / w); cx <= Math.floor((at.x + far) / w); cx++) for (let cz = Math.floor((at.z - far) / w); cz <= Math.floor((at.z + far) / w); cz++) {
        const off = Math.hypot(Math.max(cx * w - at.x, 0, at.x - (cx + 1) * w), Math.max(cz * w - at.z, 0, at.z - (cz + 1) * w)); if (off > far) continue; const k = `${L.id}/${cx}/${cz}`, was = list.get(k); if (!was || was[0] > d + off) list.set(k, [d + off, L, cx, cz])
      }
    }
    if (!list.size) return; this.sync(); for (const [, L, cx, cz] of [...list.values()].sort((a, b) => a[0] - b[0]).slice(0, most)) this.patch(L, cx, cz)
    for (const { L, at, hops } of who) { const p = L.patches.get(keyOf(Math.floor(at.x / (N * L.s)), Math.floor(at.z / (N * L.s)))); if (hops && p) this.hopsOf(L, p) }
  }

  // ---- making patches ----
  /** The map for walkers of a size. */
  layer(r = 0.35, h = 1.8, step = 0.4, slope = 0.87, rules = this.g._inTick): Layer {
    const R = pickNear(SIZES, r * 0.9), H = TALLS.find((t) => t >= h * 0.93) ?? Math.ceil(h), S = Math.round(Math.min(step, h * 0.5) * 10) / 10 || 0.1, A = Math.round(slope * 20) / 20, id = `${R},${H},${S},${A}`
    const all = rules ? this.layers : this.aside; let L = all.get(id); if (!L) all.set(id, L = new Layer(id, R, H, S, Math.cos(A), R < 0.25 ? 0.2 : R < 0.5 ? 0.25 : R < 1 ? 0.4 : 0.6)); this.sync(); return L
  }
  layerFor(e?: Entity, o?: NavPathOptions, rules?: boolean): Layer { const s = shapeOf(e); return this.layer(o?.r ?? s.r ?? 0.35, o?.h ?? s.h ?? 1.8, s.step, s.slope, rules) }
  canOf(e?: Entity, o?: NavPathOptions): Can { const c: Can | undefined = (e as any)?._legs?.can; if (!o || (o.jump === undefined && o.drop === undefined && o.swim === undefined)) return c ?? WALK; const jump = o.jump ?? c?.jump ?? 0; return { jump, up: o.jump === undefined ? c?.up : undefined, drop: o.drop ?? c?.drop ?? 0, swim: o.swim ?? c?.swim ?? false } }
  patch(L: Layer, cx: number, cz: number): Patch { const p = L.patches.get(keyOf(cx, cz)) ?? this.make(L, cx, cz); p.used = this.now; return p }
  private make(L: Layer, cx: number, cz: number): Patch {
    this.made++; this.spent += 60
    const s = L.s, w = N * s, ox = cx * w, oz = cz * w, C = this.cols, m = L.r + s
    C.begin(ox, oz, s, L.r, L.cos); this.index.near(ox - m, oz - m, ox + w + m, oz + w + m, (q) => q.fill(C))
    const land = this.g.physics.land; if (land?.trunks) land.trunks(ox - m, oz - m, ox + w + m, oz + w + m, (x, y, z, r, h) => new RoundSolid('cylinder', x, y + h / 2, z, r, h / 2).fill(C))
    // Keep the surfaces where the whole body fits.
    const start = new Uint16Array(N * N + 1), ys = this.keep; let n = 0
    if (this.tmpY.length < C.nf) { this.tmpY = new Float32Array(C.nf * 2); this.tmpA = new Uint8Array(C.nf * 2) }
    const Y = this.tmpY, A = this.tmpA, H = L.h - 0.02, S = L.step + 0.03, wet = this.waterAt(ox, oz, w), zones = this.zones.filter((q) => { const a = q.w || q.r, b = q.d || q.r; return q.x + a > ox && q.x - a < ox + w && q.z + b > oz && q.z - b < oz + w }), doors = this.doors.filter((d) => d.box[3] + L.r > ox && d.box[0] - L.r < ox + w && d.box[5] + L.r > oz && d.box[2] - L.r < oz + w)
    const { fHead, fNext, fY, fOk, bHead, bNext, bLo, bHi } = C, special = wet !== null || zones.length > 0 || doors.length > 0
    for (let c = 0; c < N * N; c++) {
      start[c] = n; const first = fHead[c]; let k = 0
      for (let f = first; f >= 0 && k < 64; f = fNext[f]) {
        if (!fOk[f]) continue
        const y = fY[f], over = y + S; let ok = true
        if (f !== first || fNext[f] >= 0) for (let q = first; q >= 0; q = fNext[q]) { const d = fY[q] - y; if (d > 0 ? d <= S : d === 0 && q < f && fOk[q]) { ok = false; break } }
        if (ok) for (let b = bHead[c]; b >= 0; b = bNext[b]) if (bHi[b] > over && bLo[b] < y + H) { ok = false; break }
        if (!ok) continue
        let i = k++; while (i > 0 && ys[i - 1] > y) { ys[i] = ys[i - 1]; i-- } ys[i] = y
      }
      if (special && k) {
        const x = ox + (c % N + 0.5) * s, z = oz + ((c / N | 0) + 0.5) * s, sea = wet ? wet[(c >> 7) * 8 + (c % N >> 2)] : -Infinity
        for (let i = 0; i < k; i++) {
          let a = sea - ys[i] > 1.1 && !((this.g.terrainHeight?.(x, z) ?? -Infinity) > ys[i] + 1) /* a cellar in the land lies lower than the lake beside it, and is dry */ ? 1 : 0
          for (const q of zones) if (q.w ? Math.abs(x - q.x) <= q.w && Math.abs(z - q.z) <= q.d : (x - q.x) ** 2 + (z - q.z) ** 2 <= q.r * q.r) a = q.area
          for (const d of doors) if (x > d.box[0] - L.r && x < d.box[3] + L.r && z > d.box[2] - L.r && z < d.box[5] + L.r && ys[i] < d.box[4] && ys[i] > d.box[1] - 0.6) a = d.area
          Y[n] = ys[i]; A[n++] = a
        }
      } else for (let i = 0; i < k; i++) { Y[n] = ys[i]; A[n++] = 0 }
    }
    start[N * N] = n
    const y = Y.slice(0, n), area = A.slice(0, n), rect = new Uint16Array(n), next = new Uint16Array(n * 4).fill(NONE), reach = Math.max(L.step + 0.05, s * Math.tan(Math.acos(L.cos)) + 0.05)
    // Whoever swims is at the surface, and gets out onto ice from there, however deep the bed lies.
    const icy = wet !== null && this.icy, out = (f: number, c: number, q: number, d: number) => icy && (area[f] === 1 && this.ice(ox + (d % N + 0.5) * s, oz + ((d / N | 0) + 0.5) * s, y[q]) || area[q] === 1 && this.ice(ox + (c % N + 0.5) * s, oz + ((c / N | 0) + 0.5) * s, y[f]))
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const c = j * N + i
      for (let f = start[c]; f < start[c + 1]; f++) {
        if (i < N - 1) for (let q = start[c + 1]; q < start[c + 2]; q++) if (Math.abs(y[q] - y[f]) <= reach || out(f, c, q, c + 1)) { next[f * 4] = q; next[q * 4 + 2] = f; break }
        if (j < N - 1) for (let q = start[c + N]; q < start[c + N + 1]; q++) if (Math.abs(y[q] - y[f]) <= reach || out(f, c, q, c + N)) { next[f * 4 + 1] = q; next[q * 4 + 3] = f; break }
      }
    }
    const p = new Patch(keyOf(cx, cz), this.made, cx, cz, ox, oz, start, y, area, rect, next); this.rects(p); L.patches.set(p.id, p); return p
  }
  /** Joins squares into rectangles, growing each one to both sides in turn so they come out squarish. */
  private rects(p: Patch) {
    const { start, next, area, rect } = p, done = new Uint8Array(rect.length), row = _row, col = _col, add = _add
    for (let c = 0; c < N * N; c++) for (let f0 = start[c]; f0 < start[c + 1]; f0++) {
      if (done[f0]) continue
      const i0 = c % N, j0 = c / N | 0, a = area[f0], id = p.rects.length; let w = 1, h = 1, wide = true, deep = true; done[f0] = 1; rect[f0] = id; row[0] = col[0] = f0 // row: last row, col: last column
      while (wide || deep) {
        if (wide && i0 + w < N) {
          let ok = true; for (let k = 0; k < h; k++) { const f = next[col[k] * 4]; if (f === NONE || done[f] || area[f] !== a || (k && next[add[k - 1] * 4 + 1] !== f)) { ok = false; break } add[k] = f }
          if (ok) { for (let k = 0; k < h; k++) { col[k] = add[k]; done[add[k]] = 1; rect[add[k]] = id } row[w] = add[h - 1]; w++ } else wide = false
        } else wide = false
        if (deep && j0 + h < N) {
          let ok = true; for (let k = 0; k < w; k++) { const f = next[row[k] * 4 + 1]; if (f === NONE || done[f] || area[f] !== a || (k && next[add[k - 1] * 4] !== f)) { ok = false; break } add[k] = f }
          if (ok) { for (let k = 0; k < w; k++) { row[k] = add[k]; done[add[k]] = 1; rect[add[k]] = id } col[h] = add[w - 1]; h++ } else deep = false
        } else deep = false
      }
      p.rects.push(new Rect(p, id, i0, j0, i0 + w - 1, j0 + h - 1, a))
    }
  }
  /** Height of the water over a patch, for every fourth square, or null when it is dry. */
  private waterAt(ox: number, oz: number, w: number): Float64Array | null {
    if (typeof (this.g as any).water?.height !== 'function') return null; const at = (a: number, b: number) => this.sea(ox + a * w, oz + b * w)
    let any = false; for (const a of [0.05, 0.5, 0.95]) for (const b of [0.05, 0.5, 0.95]) any ||= at(a, b) > -Infinity; if (!any) return null
    const out = new Float64Array(64); for (let k = 0; k < 64; k++) out[k] = at((k % 8 + 0.5) / 8, ((k >> 3) + 0.5) / 8); return out
  }
  /** Height of the water at a place as if it lay still: with its waves the map would be another one at every moment. */
  private sea(x: number, z: number): number { const W = (this.g as any).water, y = (W._still ?? W.height)(x, z); return typeof y === 'number' && y === y ? y : -Infinity }
  /** The floor next to one, across patches too. Returns false when there is none. */
  private stepTo(L: Layer, s: Spot, d: number): boolean {
    const f = s.p.next[s.f * 4 + d]; if (f !== NONE) { s.f = f; s.i += DX[d]; s.j += DZ[d]; return true }
    const i = s.i + DX[d], j = s.j + DZ[d]; if (i >= 0 && j >= 0 && i < N && j < N) return false
    const q = this.patch(L, s.p.cx + DX[d], s.p.cz + DZ[d]), k = this.meet(L, s.p.y[s.f], q, (i + N) % N, (j + N) % N, s.p.area[s.f]); if (k === NONE) return false
    s.p = q; s.f = k; s.i = (i + N) % N; s.j = (j + N) % N; return true
  }
  private meet(L: Layer, y: number, q: Patch, i: number, j: number, area = 0) {
    const c = j * N + i, reach = Math.max(L.step + 0.05, L.s * Math.tan(Math.acos(L.cos)) + 0.05); for (let k = q.start[c]; k < q.start[c + 1]; k++) if (Math.abs(q.y[k] - y) <= reach) return k
    if (this.icy) for (let k = q.start[c]; k < q.start[c + 1]; k++) if (area === 1 && this.ice(q.ox + (i + 0.5) * L.s, q.oz + (j + 0.5) * L.s, q.y[k]) || q.area[k] === 1 && area !== 1 && Math.abs(this.sea(q.ox + (i + 0.5) * L.s, q.oz + (j + 0.5) * L.s) - y) < 0.2) return k; return NONE
  }
  /** Is there water that can freeze? */ private get icy() { return this.g._veils?.some((v) => v._o.freezes) }
  /** Is that floor the ice on a lake? */ private ice(x: number, z: number, y: number) { const h = this.g._iced?.(x, z); return h !== undefined && Math.abs(h - y) < 0.15 }
  /** @internal */ edgesOf(L: Layer, r: Rect): Edge[] {
    if (r.edges && (r.seen < 0 || r.seen === L.deaths)) return r.edges
    const p = r.p, { start, next, rect } = p, out: Edge[] = [], s = L.s; r.seen = -1
    for (let side = 0; side < 4; side++) {
      const along = side & 1, n0 = along ? r.i0 : r.j0, n1 = along ? r.i1 : r.j1, fix = side === 0 ? r.i1 : side === 2 ? r.i0 : side === 1 ? r.j1 : r.j0, out0 = (side < 2 ? fix === N - 1 : fix === 0)
      const q = out0 ? this.patch(L, p.cx + DX[side], p.cz + DZ[side]) : p, id = r.id, line = along ? p.oz + (side === 1 ? r.j1 + 1 : r.j0) * s : p.ox + (side === 0 ? r.i1 + 1 : r.i0) * s; let open: Edge | null = null
      if (out0) r.seen = L.deaths
      for (let k = n0; k <= n1; k++) {
        const c = along ? fix * N + k : k * N + fix; let f = start[c]; while (rect[f] !== id) f++
        const t = out0 ? this.meet(L, p.y[f], q, along ? k : side === 0 ? 0 : N - 1, along ? (side === 1 ? 0 : N - 1) : k, p.area[f]) : next[f * 4 + side]
        if (t === NONE) { open = null; continue }
        const to = q.rects[q.rect[t]], at = (along ? p.ox : p.oz) + (k + 0.5) * s
        if (open && open.to === to) open.b = at; else out.push(open = { to, side, line, a: at, b: at })
      }
    }
    return r.edges = out
  }

  // ---- jumps, drops and links ----
  private forgetHops() { for (const all of [this.layers, this.aside]) for (const L of all.values()) for (const p of L.patches.values()) { p.hopsFor = ''; p.hopsSeen = -1 } }
  /** @internal makes sure a rectangle knows the hops that start here (and, for searches from the goal, those that end here) */
  hopsNear(L: Layer, r: Rect, back: boolean) {
    const p = r.p; this.hopsOf(L, p); if (back) for (let z = -1; z <= 1; z++) for (let x = -1; x <= 1; x++) if (x || z) this.hopsOf(L, this.patch(L, p.cx + x, p.cz + z))
    // A link may come from far away, as a portal does.
    if (back) { const w = N * L.s, of = (v: Vector3) => [Math.floor(v.x / w), Math.floor(v.z / w)] as const; for (const l of this.links) for (const [a, b] of l.o.both === false ? [[l.a, l.b]] : [[l.a, l.b], [l.b, l.a]]) { const [x, z] = of(b), [i, j] = of(a); if (x === p.cx && z === p.cz && (Math.abs(i - x) > 1 || Math.abs(j - z) > 1)) this.hopsOf(L, this.patch(L, i, j)) } }
  }
  private hopsOf(L: Layer, p: Patch) {
    if (p.hopsSeen === L.deaths) return
    p.hopsSeen = L.deaths; let key = ''; for (let z = -1; z <= 1; z++) for (let x = -1; x <= 1; x++) key += this.patch(L, p.cx + x, p.cz + z).born + ','
    if (p.hopsFor === key) return
    p.hopsFor = key; this.spent += 120; const s = L.s, far = Math.floor(5 / s), P = this.g.physics
    for (const r of p.rects) { for (const h of r.hops ?? []) { const i = h.to.back.indexOf(h); if (i >= 0) h.to.back.splice(i, 1) } r.hops = [] }
    const spot = new Spot(), posts: number[] = []; if (P.land?.wide) P.land.trunks?.(p.ox - 5, p.oz - 5, p.ox + N * s + 5, p.oz + N * s + 5, (x, y, z, r, h) => { posts.push(x, z, r, y, y + h) })
    // On a land of kilometres trunks are solid only while somebody is near, but a leap leads through none of them at any time.
    const trunk = (x0: number, z0: number, x1: number, z1: number, y: number) => { for (let k = 0; k < posts.length; k += 5) { const dx = posts[k] - clamp(posts[k], Math.min(x0, x1), Math.max(x0, x1)), dz = posts[k + 1] - clamp(posts[k + 1], Math.min(z0, z1), Math.max(z0, z1)); if (dx * dx + dz * dz < posts[k + 2] ** 2 && y > posts[k + 3] && y < posts[k + 4]) return true } return false }
    for (const r of p.rects) {
      if (r.i1 - r.i0 + r.j1 - r.j0 < 1 && this.edgesOf(L, r).length === 0) continue
      const id = r.id
      for (let side = 0; side < 4; side++) {
        const along = side & 1, n0 = along ? r.i0 : r.j0, n1 = along ? r.i1 : r.j1, fix = side === 0 ? r.i1 : side === 2 ? r.i0 : side === 1 ? r.j1 : r.j0; let run = 0
        for (let k = n0; k <= n1; k++) {
          const i = along ? k : fix, j = along ? fix : k, c = j * N + i; let f = p.start[c]; while (p.rect[f] !== id) f++
          spot.p = p; spot.f = f; spot.i = i; spot.j = j
          if (this.stepTo(L, spot, side)) { run = 0; continue }
          // One take-off point per metre of edge, and one in the middle of short edges.
          if (run++ % Math.round(1 / s) !== Math.min(Math.round(0.5 / s), n1 - n0 >> 1)) continue
          const y = p.y[f], ax = p.ox + (i + 0.5) * s, az = p.oz + (j + 0.5) * s; let low = false, level = false
          for (let d = 1; d <= far && !(low && level); d++) {
            const I = i + DX[side] * d, J = j + DZ[side] * d, q = I >= 0 && J >= 0 && I < N && J < N ? p : this.patch(L, p.cx + Math.floor(I / N), p.cz + Math.floor(J / N)), cc = ((J % N + N) % N) * N + (I % N + N) % N
            for (let t = q.start[cc + 1] - 1; t >= q.start[cc]; t--) {
              const dy = q.y[t] - y, kind = dy < -L.step ? 1 : 2; if (dy > 1.7 || dy < -8 || (kind === 1 ? low || d * s > 2.2 : level)) continue
              const bx = ax + DX[side] * d * s, bz = az + DZ[side] * d * s, top = Math.max(y, q.y[t]) + 0.9
              if (kind === 1) low = true; else level = true
              // Is the air between free? One line at chest height, and one down to the landing.
              if (!P.clearForGood([ax, y + 1, az], [ax, top, az]) || !P.clearForGood([ax, top, az], [bx, top, bz]) || !P.clearForGood([bx, top, bz], [bx, q.y[t] + 0.4, bz]) || trunk(ax, az, bx, bz, top)) break
              // Not where a step on foot leads to the same place.
              const to = q.rects[q.rect[t]]; if (to === r || this.edgesOf(L, r).some((e) => e.to === to)) break
              const h: Hop = { from: r, to, a: new Vector3(ax, y, az), b: new Vector3(bx, q.y[t], bz), gap: d * s, cost: d * s * 1.3 + (kind === 1 ? 0.6 - dy * 0.4 : 1.5 + Math.max(0, dy) * 1.5) }
              r.hops!.push(h); to.back.push(h); break
            }
          }
        }
      }
    }
    for (const l of this.links) for (const [a, b] of l.o.both === false ? [[l.a, l.b]] : [[l.a, l.b], [l.b, l.a]]) {
      const w = N * s; if (a.x < p.ox - 2 || a.x > p.ox + w + 2 || a.z < p.oz - 2 || a.z > p.oz + w + 2) continue
      const u = this.spot(L, a.x, a.y, a.z, 1.5); if (!u || u.p !== p) continue; const v = this.spot(L, b.x, b.y, b.z, 1.5); if (!v) continue
      const h: Hop = { from: u.rect, to: v.rect, a: new Vector3(u.x, u.y, u.z), b: new Vector3(v.x, v.y, v.z), gap: 0, cost: l.o.cost ?? a.distanceTo(b), link: l }; u.rect.hops!.push(h); v.rect.back.push(h)
    }
  }

  // ---- finding places ----
  spotAt(L: Layer, at: Place, reach = 1.6): Spot | null { const p = toVec(at, _c, (x, z) => this.g.groundAt(x, z)); return this.spot(L, p.x, p.y, p.z, reach) }
  /** The square a body at a place stands on: the first floor below it, or the nearest one around. */
  spot(L: Layer, x: number, y: number, z: number, reach = 1.6, out = new Spot()): Spot | null {
    const s = L.s, w = N * s; let best = Infinity
    const look = (px: number, pz: number, flat: number) => {
      const cx = Math.floor(px / w), cz = Math.floor(pz / w), p = this.patch(L, cx, cz), i = Math.min(N - 1, Math.floor((px - p.ox) / s)), j = Math.min(N - 1, Math.floor((pz - p.oz) / s)), c = j * N + i
      for (let f = p.start[c]; f < p.start[c + 1]; f++) {
        const up = p.y[f] - y, d = up > L.step + 0.35 ? flat + up * 3 + 1 : up > 0 ? flat + up * 0.2 : flat - up * (flat > 0 ? 0.9 : 0.25); if (d >= best || up > 2.5 || (flat > 0 && up < -3)) continue
        best = d; out.p = p; out.f = f; out.i = i; out.j = j; out.y = p.y[f]
        if (flat > 0) { out.x = p.ox + (i + 0.5) * s; out.z = p.oz + (j + 0.5) * s } else { out.x = x; out.z = z }
      }
    }
    look(x, z, 0); if (best < 1) return out
    for (let k = 1; k * s <= reach && best > (k - 1) * s; k++) for (let a = -k; a <= k; a++) { const f = Math.hypot(k, a) * s; if (f > reach || f >= best) continue; look(x + a * s, z - k * s, f); look(x + a * s, z + k * s, f); if (Math.abs(a) < k) { look(x - k * s, z + a * s, f); look(x + k * s, z + a * s, f) } }
    return best < Infinity ? out : null
  }
  private yIn(L: Layer, r: Rect, x: number, z: number) { const p = r.p, i = Math.min(r.i1, Math.max(r.i0, Math.floor((x - p.ox) / L.s))), j = Math.min(r.j1, Math.max(r.j0, Math.floor((z - p.oz) / L.s))), id = r.id; let f = p.start[j * N + i]; while (p.rect[f] !== id) f++; return p.y[f] }
  /** Height of the ground under a spot, smooth over slopes and stairs. */
  smoothY(L: Layer, s: Spot, x: number, z: number): number {
    const u = (x - s.p.ox) / L.s - s.i - 0.5, v = (z - s.p.oz) / L.s - s.j - 0.5, y = s.p.y[s.f], a = u > 0 ? 0 : 2, b = v > 0 ? 1 : 3, k = Math.abs(u), m = Math.abs(v)
    const one = (d: number, e = -1) => { _u.set(s); if (!this.stepTo(L, _u, d) || (e >= 0 && !this.stepTo(L, _u, e))) return NaN; return _u.p.y[_u.f] }
    let ya = one(a), yb = one(b), yc = one(a, b); if (ya !== ya) ya = y; if (yb !== yb) yb = y; if (yc !== yc) yc = ya + yb - y
    return (y * (1 - k) + ya * k) * (1 - m) + (yb * (1 - k) + yc * k) * m
  }
  /** Highest cost of the ground crossed by the last line(). */ private dear = 1
  /** @internal Has the last line() not come to its end, though nothing was in the way: it had made as many patches as it may, or that is too far to see? */ later = false
  /** Walks in a straight line from a spot. True when it gets there; out is where it stopped. With most it also stops when it has made so many patches of the map for it. */
  line(L: Layer, from: Spot, x: number, z: number, can: Can = WALK, out: Spot = _s, most = Infinity): boolean {
    const s = L.s, x0 = from.x, z0 = from.z, dx = x - x0, dz = z - z0, w = _w.set(from), gx = Math.floor(x / s), gz = Math.floor(z / s); let ax = w.p.cx * N + w.i, az = w.p.cz * N + w.j
    const sx = dx > 0 ? 1 : -1, sz = dz > 0 ? 1 : -1, tx = dx ? s / Math.abs(dx) : Infinity, tz = dz ? s / Math.abs(dz) : Infinity; let mx = dx ? ((ax + (dx > 0 ? 1 : 0)) * s - x0) / dx : Infinity, mz = dz ? ((az + (dz > 0 ? 1 : 0)) * s - z0) / dz : Infinity, t = 0, ok = true, moved = false; this.dear = this.areas[w.p.area[w.f]].cost; const end = this.made + most; let n = 0; this.later = false
    for (; n < 2000 && (ax !== gx || az !== gz); n++) {
      const inX = mx < mz; const at = inX ? mx : mz; if (at > 1 + 1e-6) break; if (this.made >= end) { this.later = true; ok = false; break }
      t = at; if (!this.stepTo(L, w, inX ? (sx > 0 ? 0 : 2) : sz > 0 ? 1 : 3)) { ok = false; break }
      const a = this.areas[w.p.area[w.f]]; if (a.block || (a.deep && !can.swim) || (a.door && a.door.locked())) { ok = false; break } if (a.cost > this.dear) this.dear = a.cost
      if (inX) { ax += sx; mx += tx } else { az += sz; mz += tz }
      out.set(w); moved = true
    }
    if (!ok) { if (!moved) out.set(from); const k = Math.max(0, t - 0.02 / (Math.hypot(dx, dz) || 1)); out.x = x0 + dx * k; out.z = z0 + dz * k; out.y = out.p.y[out.f]; return false }
    this.later = n === 2000; out.set(w); out.x = x; out.z = z; out.y = w.p.y[w.f]; return true
  }
  /** Where to go to be at a place: the place itself, or the free ground around a thing that stands there. */
  goalsAt(L: Layer, to: Place, from: Spot | null = null): Map<Rect, Vector3> | null {
    const p = toVec(to, new Vector3(), (x, z) => this.g.groundAt(x, z)), e = (to as any).pos ? to as unknown as Entity : undefined, s = this.spot(L, p.x, p.y, p.z, 0.3), out = new Map<Rect, Vector3>()
    let big = 0, base = p.y; if (e?.body && this.recs.has(e.body)) for (const q of this.recs.get(e.body)!.solids) { base = Math.min(base, q.y0); big = Math.max(big, q.x1 - p.x, p.x - q.x0, q.z1 - p.z, p.z - q.z0) }
    // The top of a chest is no place to walk to; the top of a platform is.
    const island = s && (big > 0 ? big < 1.3 : this.edgesOf(L, s.rect).length === 0 && (s.rect.i1 - s.rect.i0 + 1) * (s.rect.j1 - s.rect.j0 + 1) * L.s * L.s < 2)
    if (s && !island && Math.abs(s.y - p.y) < 2.5) { out.set(s.rect, new Vector3(s.x, s.y, s.z)); return out }
    // It stands in something solid: try all around, nearest first, but not behind a wall.
    const seen: [number, Spot][] = []; big = Math.min(big, 12)
    // On the floor beside it, not on its rim; higher ground only when there is no other.
    for (const high of [0.5, 1.6]) if (!seen.length) for (let k = 0; k < 16; k++) {
      const a = k / 16 * Math.PI * 2, X = Math.cos(a), Z = Math.sin(a)
      for (let d = 0.3; d < big + L.r + 1.4; d += L.s) { const q = this.spot(L, p.x + X * d, p.y, p.z + Z * d, 0); if (!q || q.y - base > high || p.y - q.y > 1.6) continue; if (e ? !this.touches(e, p, q) : !this.g.physics.clear([p.x, p.y + 0.8, p.z], [q.x, q.y + 0.8, q.z]) && d > 0.8) break; seen.push([d + (from ? Math.hypot(q.x - from.x, q.z - from.z) * 0.02 : 0), q]); break }
    }
    if (!seen.length) { if (s) { out.set(s.rect, new Vector3(s.x, s.y, s.z)); return out } const q = this.spot(L, p.x, p.y, p.z, 2.5); if (q) out.set(q.rect, new Vector3(q.x, q.y, q.z)); return out.size ? out : null }
    seen.sort((a, b) => a[0] - b[0]); for (const [, q] of seen) if (!out.has(q.rect)) out.set(q.rect, new Vector3(q.x, q.y, q.z))
    return out
  }
  private touches(e: Entity, p: Vector3, q: Spot) { const d = new Vector3(p.x - q.x, 0, p.z - q.z), h = this.g.physics.ray([q.x, q.y + 0.6, q.z], d.lengthSq() > 1e-6 ? d : { x: 1, y: 0, z: 0 }, { max: d.length() + 0.1 }); return !h || h.entity === e }

  // ---- ways ----
  /** @internal the way from a spot to one of several goals, found at once */
  find(L: Layer, can: Can, a: Spot, goals: Map<Rect, Vector3>, partial: boolean): Route | null {
    const easy = this.easy(L, can, a, goals); if (easy) return easy
    const shut = this.shut(L, can, a, goals); if (shut && !partial) return null
    const f = this.finder; this.aim(f, L, can, a, goals); const res = f.go(shut ? 500 : 12000); if (res !== 'found' && !partial) return null
    return this.trace(f, L, can, a, res === 'found' ? goals.get(f.best!)! : null)
  }
  /** Most ways are a straight line. */
  private easy(L: Layer, can: Can, a: Spot, goals: Map<Rect, Vector3>, most?: number): Route | null {
    if (goals.size > 1) return null
    for (const b of goals.values()) if (!this.shorter(a, b) && this.line(L, a, b.x, b.z, can, _s, most) && !this.later && Math.abs(_s.y - b.y) < 0.7 && this.dear <= 1) return { pts: [new Vector3(a.x, a.y, a.z), b.clone()], hops: [null], partial: false, at: this.version }
    return null
  }
  /** Looks around the goals first: when the ground there ends without meeting the walker, no way leads to them. */
  private shut(L: Layer, can: Can, a: Spot, goals: Map<Rect, Vector3>): boolean {
    for (const [r, b] of goals) { if (r === a.rect) return false; const f = this.probe; f.begin(L, can, r, b.x, b.z, true); if (f.go(60) !== 'none' || f.has(a.rect)) return false }
    return true
  }
  private aim(f: Finder, L: Layer, can: Can, a: Spot, goals: Map<Rect, Vector3>) { let x = 0, z = 0; for (const p of goals.values()) { x += p.x / goals.size; z += p.z / goals.size } f.goals = goals; f.gx = x; f.gz = z; f.doors = this.g.physics.gates?.all.length ? this.g.physics.gates.left(_goal.set(x, [...goals.values()][0]?.y ?? a.y, z)).map((q) => ({ x: q.x.at.x, z: q.x.at.z, left: q.left })) : NONE_NEAR; f.begin(L, can, a.rect, a.x, a.z) }
  /** Turns the chain of rectangles a search left behind into corners. goal is null for a way that only gets near. */
  private trace(f: Finder, L: Layer, can: Can, a: Spot, goal: Vector3 | null): Route | null {
    const chain: Node[] = []; let r: Rect | null = f.best!; const end = r!
    for (let k = 0; r && k < 20000; k++) { if (r.p.dead) return null; const n: Node = r.nodes[f.slot]; if (n.from) chain.push(n); r = n.from }
    chain.reverse()
    let to = goal; if (!to) { const p = end.p, x = Math.min(p.ox + (end.i1 + 0.5) * L.s, Math.max(p.ox + (end.i0 + 0.5) * L.s, f.gx)), z = Math.min(p.oz + (end.j1 + 0.5) * L.s, Math.max(p.oz + (end.j0 + 0.5) * L.s, f.gz)); to = new Vector3(x, this.yIn(L, end, x, z), z) }
    const steps: Step[] = chain.map((n) => ({ from: n.from!, to: n.edge ? n.edge.to : n.hop!.to, edge: n.edge, hop: n.hop, side: n.edge ? n.edge.side : 0 }))
    return this.pull(L, can, a, steps, end, to, !goal)
  }
  /** Pulls a way tight through its crossings. */
  private pull(L: Layer, can: Can, a: Spot, steps: Step[], end: Rect, goal: Vector3, partial: boolean): Route {
    const pts: Vector3[] = [new Vector3(a.x, a.y, a.z)], hops: (Hop | null)[] = []; let from = pts[0], first = 0
    for (let k = 0; k <= steps.length; k++) {
      const s = steps[k]
      if (s && !s.hop) continue
      const to = s ? s.hop!.a : goal; funnel(from, to, steps, first, k, (x, z, i) => { const l = pts[pts.length - 1]; if (Math.abs(l.x - x) + Math.abs(l.z - z) < 1e-3 && i < k) return; pts.push(new Vector3(x, this.yIn(L, i < k ? steps[i].to : s ? s.from : end, x, z), z)); hops.push(null) })
      if (s) { pts.push(s.hop!.b.clone()); hops.push(s.hop!); from = s.hop!.b; first = k + 1 }
    }
    // Corners left over from the edges of patches: skip those that a straight walk does not need.
    const out = [pts[0]], how: (Hop | null)[] = []; let i = 0
    while (i < pts.length - 1) {
      let j = i + 1
      if (!hops[i]) { const u = this.spot(L, pts[i].x, pts[i].y, pts[i].z, 0.4, _v); if (u) { u.x = pts[i].x; u.z = pts[i].z; for (let m = Math.min(pts.length - 1, i + 6); m > j; m--) { let plain = true; for (let q = i; q < m; q++) if (hops[q]) { plain = false; break } if (plain && this.line(L, u, pts[m].x, pts[m].z, can) && Math.abs(_s.y - pts[m].y) < 0.7 && this.cheap(u, _s)) { j = m; break } } } }
      out.push(pts[j]); how.push(hops[j - 1]); i = j
    }
    for (let k = 1; k < out.length - 1 && k < 9; k++) if (!how[k - 1] && !how[k]) { this.tighten(L, can, out[k - 1], out[k], out[k + 1]); this.tighten(L, can, out[k + 1], out[k], out[k - 1]) }
    return { pts: out, hops: how, partial, at: this.version }
  }
  /** Slides a corner back towards a as far as b can still be reached from it in a straight line. */
  private tighten(L: Layer, can: Can, a: Vector3, c: Vector3, b: Vector3) {
    const x = c.x, z = c.z, y = c.y, dx = a.x - x, dz = a.z - z, dy = a.y - y; if (dx * dx + dz * dz < 0.2) return
    for (let t = 0, step = 0.5, k = 0; k < 6; k++, step /= 2) {
      const u = t + step, s = this.spot(L, x + dx * u, y + dy * u, z + dz * u, 0, _v); if (!s || Math.abs(s.y - y - dy * u) > 1) continue
      if (this.line(L, s, b.x, b.z, can) && Math.abs(_s.y - b.y) < 0.7 && this.cheap(s, _s)) { t = u; c.set(s.x, s.y, s.z) }
    }
  }
  /** Shortcuts must not leave a cheap road, nor cross dear ground. */
  private cheap(a: Spot, b: Spot) { return a.p.area[a.f] === b.p.area[b.f] && this.dear <= this.areas[a.p.area[a.f]].cost }
  /** Is it clearly nearer through a portal? */ private shorter(a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }) { const G = this.g.physics.gates; return !!G?.all.length && !!G.shorter(_from.set(a.x, a.y, a.z), _goal.set(b.x, b.y, b.z)) }
  /** @internal is a straight walk clear, and as good as the ground here? */ fair(L: Layer, a: Spot, x: number, z: number, can: Can, out: Spot, most?: number) { this.later = false; return !this.shorter(a, { x, y: a.y, z }) && this.line(L, a, x, z, can, out, most) && this.dear <= Math.max(1, this.areas[a.p.area[a.f]].cost) }

  // ---- many walkers with one goal ----
  /** @internal a way to a goal that others share: one search from the goal serves them all. 'busy' means ask again next step. */
  toShared(L: Layer, can: Can, a: Spot, goal: Spot): Route | 'busy' | null {
    const g = goal.rect, key = `${L.id}|${can.jump},${can.up ?? ''},${can.drop},${can.swim ? 1 : 0}`; let s = this.shared.find((q) => q.key === key && q.f.root === g && !g.p.dead && q.f.deaths === L.deaths)
    if (!s) {
      const old = this.shared.length < 6 ? undefined : this.shared.reduce((x, y) => x.used < y.used ? x : y)
      s = old ?? { f: new Finder(this, 3 + this.shared.length), key, used: 0 }; if (!old) this.shared.push(s); s.key = key; s.f.begin(L, can, g, goal.x, goal.z, true)
    }
    s.used = this.g.clock.tick; const r = a.rect
    if (!s.f.has(r)) {
      if (s.f.visited > 9000) return null
      let res = 'busy'; while (this.left > 0 && res === 'busy' && !s.f.has(r)) { const v = s.f.visited, m = this.spent; res = s.f.go(24); this.left -= s.f.visited - v + this.spent - m }
      if (!s.f.has(r)) return res === 'busy' ? 'busy' : null
    }
    const steps: Step[] = []; let q: Rect = r; for (let k = 0; q !== g && k < 9000; k++) { const n = q.nodes[s.f.slot]; if (!n.from || n.from.p.dead) return 'busy'; steps.push({ from: q, to: n.from, edge: n.edge, hop: n.hop, side: n.edge ? n.edge.side ^ 2 : 0 }); q = n.from }
    this.left -= 12; return this.pull(L, can, a, steps, g, new Vector3(goal.x, goal.y, goal.z), false)
  }

  // ---- waiting in line ----
  /** @internal asks for a way; the answer comes within a few steps, so that many questions at once do not cost a frame */
  ask(q: Ask) { this.queue.push(q) }
  /** @internal */ forget(q: Ask) { const i = this.queue.indexOf(q); if (i >= 0) this.queue.splice(i, 1); if (this.asking === q) this.asking = null }
  private work() {
    while (this.left > 0) {
      let q = this.asking; const f = this.asker
      if (!q) {
        q = this.queue.shift() ?? null; if (!q) return
        const a = this.spot(q.L, q.from.x, q.from.y, q.from.z), goals = a && (q.goals ?? this.goalsAt(q.L, q.to, a)); if (!a || !goals) { q.done(null); this.left -= 5; continue }
        const easy = this.easy(q.L, q.can, a, goals, AHEAD); if (easy) { q.done(easy); this.left -= 5; continue }
        q.goals = goals; q.a = a; q.shut = this.shut(q.L, q.can, a, goals); this.left -= 30; this.asking = q; this.aim(f, q.L, q.can, a, goals)
      }
      const v0 = f.visited, m0 = this.spent, res = f.go(this.left); this.left -= f.visited - v0 + this.spent - m0 + 12
      if (res === 'busy' && f.visited < (q.shut ? 500 : 9000)) return
      this.asking = null
      let stale = f.deaths !== q.L.deaths && (q.again = (q.again ?? 0) + 1) < 4
      if (!stale) { const way = this.trace(f, q.L, q.can, q.a!, res === 'found' ? q.goals!.get(f.best!)! : null); if (way) { way.cut = res === 'busy' && !q.shut; q.done(way); continue } stale = (q.again = (q.again ?? 0) + 1) < 4; if (!stale) { q.done(null); continue } }
      q.goals = undefined; this.queue.unshift(q)
    }
  }
}
export interface Ask { L: Layer; can: Can; from: Vector3; to: Place; done: (r: Route | null) => void; goals?: Map<Rect, Vector3>; a?: Spot; again?: number; shut?: boolean; /** Whoever set out before there is an answer has run against something, and waits for it there. */ held?: boolean }
interface Step { from: Rect; to: Rect; edge: Edge | null; hop: Hop | null; side: number }
const keyOf = (cx: number, cz: number) => (cx + 32768) * 65536 + cz + 32768
const NONE_NEAR: Finder['doors'] = [], _a = new Vector3(), _b = new Vector3(), _c = new Vector3(), _from = new Vector3(), _goal = new Vector3(), _s = new Spot(), _t = new Spot(), _u = new Spot(), _v = new Spot(), _w = new Spot(), _row = new Uint16Array(N), _col = new Uint16Array(N), _add = new Uint16Array(N)

/** The tightest way from a to b through the crossings of steps[i0..i1). Calls out for each corner and for b; i is the step after which the corner lies. */
function funnel(a: Vector3, b: Vector3, steps: Step[], i0: number, i1: number, out: (x: number, z: number, i: number) => void) {
  const n = i1 - i0
  // Left and right end of each crossing, seen in the direction of travel; the goal closes the row.
  const lx = _lx, lz = _lz, rx = _rx, rz = _rz
  for (let k = 0; k < n; k++) {
    const s = steps[i0 + k], e = s.edge!, d = s.side
    if (d & 1) { lz[k] = rz[k] = e.line; lx[k] = d === 1 ? e.b : e.a; rx[k] = d === 1 ? e.a : e.b } else { lx[k] = rx[k] = e.line; lz[k] = d === 0 ? e.a : e.b; rz[k] = d === 0 ? e.b : e.a }
  }
  lx[n] = rx[n] = b.x; lz[n] = rz[n] = b.z
  let px = a.x, pz = a.z, Lx = px, Lz = pz, Rx = px, Rz = pz, li = -1, ri = -1
  const turn = (x: number, z: number, X: number, Z: number) => (x - px) * (Z - pz) - (z - pz) * (X - px), at = (x: number, z: number) => Math.abs(x - px) + Math.abs(z - pz) < 1e-6
  for (let k = 0; k <= n; k++) {
    // turn > 0: the second lies to the right of the first.
    if (turn(Rx, Rz, rx[k], rz[k]) <= 1e-9 || at(Rx, Rz)) {
      if (at(Rx, Rz) || turn(Lx, Lz, rx[k], rz[k]) > 1e-9) { Rx = rx[k]; Rz = rz[k]; ri = k }
      else { px = Lx; pz = Lz; out(px, pz, i0 + li); Rx = px; Rz = pz; k = ri = li; continue }
    }
    if (turn(Lx, Lz, lx[k], lz[k]) >= -1e-9 || at(Lx, Lz)) {
      if (at(Lx, Lz) || turn(Rx, Rz, lx[k], lz[k]) < -1e-9) { Lx = lx[k]; Lz = lz[k]; li = k }
      else { px = Rx; pz = Rz; out(px, pz, i0 + ri); Lx = px; Lz = pz; k = li = ri; continue }
    }
  }
  out(b.x, b.z, i1)
}
const _lx: number[] = [], _lz: number[] = [], _rx: number[] = [], _rz: number[] = []
