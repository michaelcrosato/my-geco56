// The roads of a scene as one network: the paths and roads of g.world, the streets of g.city, a g.track, and what a game adds itself.
// It knows the way along them, for arrows on the ground, for the line on the map and for whoever drives by itself.
import { Vector3 } from 'three'
import type { Game, Plugin } from '../game'
import { fail } from '../core/errors'
import { clamp, toVec, type Place } from '../core/math'
import type { Level } from './level/level'
import { trackOf } from './track'
import type { Street } from '../kit/traffic/net'

/** Metres from one point of a road to the next, as the search sees it. */
const STEP = 3
/** Open country counts as so many times longer than a road, at the wheel the more the further it is, and so many times where a house or a hill stands in the way. */
const ROUGH = 1.5, WHEEL = (d: number) => 1.6 + Math.min(2.4, d / 25), WALL = 5
/** Whoever drives rather goes on for so many metres than turns round. */
const TURN = 14

type Road = Pick<Street, 'pts' | 'width' | 'closed'> & Partial<Street>
export interface RoadWishes {
  /** Metres that a road must be wide: 3 keeps cars off footpaths. */
  wide?: number
  /** The way somebody looks who would rather not turn round, in radians. */
  yaw?: number
}

export class Roads {
  private own: Road[] = []; private sign = ''
  private x: number[] = []; private y: number[] = []; private z: number[] = []; private half: number[] = []; private next: number[][] = []
  constructor(readonly g: Game) {}

  /** Adds a road you have built yourself: its middle as a list of places. Where it meets another one they are joined. */
  add(points: Place[], width = 5): this {
    if (!Array.isArray(points) || points.length < 2) fail('g.roads.add() needs at least two places.', 'Example: g.roads.add([[0, 0], [60, 0], [60, 40]], 8).')
    if (!(width > 0)) fail(`g.roads.add(): a road cannot be ${width} m wide.`, 'Give metres from edge to edge, 5 by default.')
    this.own.push({ pts: points.map((p) => toVec(p, new Vector3(), (x, z) => this.g.groundAt(x, z), 'g.roads.add()')), width }); return this
  }
  /** Is there any road at all, or one so wide? */
  any(wide = 0): boolean { this.learn(); return wide ? this.half.some((h) => h * 2 >= wide) : this.x.length > 0 }
  /** Metres from a place to the middle of the nearest road, so wide or wider. Infinity without one. */
  near(at: Place, wide = 0): number { this.learn(); const p = toVec(at, _a); let least = Infinity; for (let i = 0; i < this.x.length; i++) if (this.half[i] * 2 >= wide) least = Math.min(least, this.gap(i, p, this.next[i].includes(i + 1))); return least }
  /** The way from one place to another along the roads, as a list of places: g.roads.route(car, shop, { wide: 3 }). Nothing where no road makes it any easier. */
  route(from: Place, to: Place, o: RoadWishes = {}): Vector3[] | undefined {
    this.learn(); const { x, z, half } = this, n = x.length, a = toVec(from, new Vector3(), (u, v) => this.g.groundAt(u, v), 'g.roads.route()'), b = toVec(to, new Vector3(), (u, v) => this.g.groundAt(u, v), 'g.roads.route()'), wide = o.wide ?? 0
    // Everybody may join a road wherever he likes and leave it anywhere: what counts is the sum.
    let least = Infinity; const gaps = new Float64Array(n); for (let i = 0; i < n; i++) { const d = gaps[i] = half[i] * 2 < wide ? Infinity : this.gap(i, a); if (d < least) least = d } if (least === Infinity) return
    const wheel = wide >= 3; let best = this.rough(a, b, -1, wheel), end = -1; const cost = new Float64Array(n).fill(Infinity), was = new Int32Array(n).fill(-1), heap = new Heap(), done = new Uint8Array(n)
    for (let i = 0; i < n; i++) if (gaps[i] < least + 25) { const back = o.yaw !== undefined && gaps[i] > 2 && (x[i] - a.x) * Math.sin(o.yaw) + (z[i] - a.z) * Math.cos(o.yaw) < 0; cost[i] = (gaps[i] > half[i] + 1 ? this.rough(a, b, i, wheel) : gaps[i]) + (back ? TURN : 0); heap.push(i, cost[i]) }
    while (heap.size) {
      const i = heap.pop(), c = cost[i]; if (c >= best) break; if (done[i]) continue; done[i] = 1; const all = c + this.gap(i, b) * ROUGH < best ? c + this.rough(b, a, i, wheel) : Infinity; if (all < best) { best = all; end = i }
      for (const j of this.next[i]) { if (half[j] * 2 < wide) continue; const d = c + Math.hypot(x[j] - x[i], z[j] - z[i]); if (d < cost[j]) { cost[j] = d; was[j] = i; heap.push(j, d) } }
    }
    if (end < 0) return; const way = [b]; for (let i = end; i >= 0; i = was[i]) way.push(new Vector3(x[i], this.y[i], z[i])); way.push(a); return way.reverse()
  }
  /** What it costs to go straight from one place to another, or to a point of a road, over whatever lies there. */
  private rough(a: Vector3, b: Vector3, i: number, wheel: boolean): number { const to = i < 0 ? b : _b.set(this.x[i], this.y[i], this.z[i]), d = i < 0 ? Math.hypot(b.x - a.x, b.z - a.z) : this.gap(i, a); return d * (d < 3 || this.g.physics.clear(_c.copy(a).setY(a.y + 1), _d.copy(to).setY(to.y + 1)) ? wheel ? WHEEL(d) : ROUGH : WALL) }
  /** From a place to a point of a road, or to the piece of road that begins there. Height counts twice: whoever stands under a bridge is not on it. */
  private gap(i: number, p: Vector3, piece = false) {
    let { [i]: x } = this.x, { [i]: y } = this.y, { [i]: z } = this.z; if (piece) { const dx = this.x[i + 1] - x, dz = this.z[i + 1] - z, k = clamp(((p.x - x) * dx + (p.z - z) * dz) / Math.max(1e-6, dx * dx + dz * dz)); x += dx * k; y += (this.y[i + 1] - y) * k; z += dz * k }
    return Math.hypot(x - p.x, z - p.z) + Math.max(0, Math.abs(y - p.y) - 1.5) * 2
  }

  /** All roads there are now, one by one: what traffic drives on. */
  streets(): Road[] {
    const { g } = this, land = g.land, track = trackOf(g), all: Road[] = [...this.own]
    for (const t of land?.land.trails ?? []) all.push({ width: t.width, high: (x, _y, z) => land!.height(x, z), pts: t.pts.map((p, i) => ({ x: p.x, y: land!.terrain.wide ? t.ys[i] : land!.height(p.x, p.z), z: p.z })) }) // in a land of kilometres asking for the ground would work out every piece of it that a road crosses, all at once
    if (track) { const L = track.line; all.push({ width: track.width, closed: L.closed, high: (x, y, z) => track.level(track.nearest({ x, y, z })), pts: Array.from({ length: L.n }, (_, i) => ({ x: L.x[i], y: L.y[i], z: L.z[i] })) }) }
    for (const c of this.cities()) all.push(...c.roads); return all
  }
  private cities() { return ((this.g as any)._levels?.() ?? []).filter((l: Level) => l.roads.length) as Level[] }
  /** Builds the network anew when a road has come. */
  private learn() {
    const { g } = this, land = g.land, track = trackOf(g), sign = [land?.land.trails.length ?? 0, track ? track.line.n : 0, this.cities().map((c) => c.roads.length).join(), this.own.length].join('/'); if (sign === this.sign) return; this.sign = sign
    this.x = []; this.y = []; this.z = []; this.half = []; this.next = []; const of: number[] = []; this.streets().forEach((r, k) => this.lay(r, k, of)); this.join(of)
  }
  /** Points along one road, each joined with the next. */
  private lay(r: Road, k: number, of: number[]) {
    const pts = r.closed ? [...r.pts, r.pts[0]] : r.pts, first = this.x.length; let last = -1
    const put = (x: number, y: number, z: number) => { const i = this.x.length; this.x.push(x); this.y.push(y); this.z.push(z); this.half.push(r.width / 2); this.next.push([]); of.push(k); if (last >= 0) { this.next[last].push(i); this.next[i].push(last) } last = i }
    put(pts[0].x, pts[0].y, pts[0].z); let left = STEP
    for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], d = Math.hypot(b.x - a.x, b.z - a.z); if (!d) continue; let s = left; for (; s < d - 1e-6; s += STEP) { const u = s / d; put(a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u, a.z + (b.z - a.z) * u) } left = s - d }
    const e = pts[pts.length - 1]; if (r.closed) { this.next[last].push(first); this.next[first].push(last) } else if (Math.hypot(e.x - this.x[last], e.z - this.z[last]) > 0.2) put(e.x, e.y, e.z)
  }
  /** Roads that cross, meet or end at one another are joined there, but not where one passes over the other. */
  private join(of: number[]) {
    const { x, y, z, half } = this, cell = 12, grid = new Map<string, number[]>(), key = (a: number, b: number) => `${a},${b}`; for (let i = 0; i < x.length; i++) { const k = key(Math.floor(x[i] / cell), Math.floor(z[i] / cell)), l = grid.get(k); if (l) l.push(i); else grid.set(k, [i]) }
    for (let i = 0; i < x.length; i++) {
      const cx = Math.floor(x[i] / cell), cz = Math.floor(z[i] / cell), r = Math.min(cell, half[i] + 1.2)
      for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) for (const j of grid.get(key(cx + u, cz + v)) ?? []) { if (j <= i || of[i] === of[j] && j - i < 8 || Math.abs(y[i] - y[j]) > 2.2 || this.next[i].includes(j)) continue; if (Math.hypot(x[i] - x[j], z[i] - z[j]) < Math.min(cell, r + half[j])) { this.next[i].push(j); this.next[j].push(i) } }
    }
  }
}
/** Hands out the cheapest first. */
class Heap {
  private at: number[] = []; private f: number[] = []
  get size() { return this.at.length }
  push(i: number, f: number) { const { at, f: F } = this; let k = at.length; at.push(i); F.push(f); while (k) { const p = (k - 1) >> 1; if (F[p] <= f) break; at[k] = at[p]; F[k] = F[p]; k = p } at[k] = i; F[k] = f }
  pop() {
    const { at, f: F } = this, top = at[0], i = at.pop()!, f = F.pop()!, n = at.length; if (!n) return top; let k = 0
    for (;;) { let c = 2 * k + 1; if (c >= n) break; if (c + 1 < n && F[c + 1] < F[c]) c++; if (F[c] >= f) break; at[k] = at[c]; F[k] = F[c]; k = c } at[k] = i; F[k] = f; return top
  }
}
const _a = new Vector3(), _b = new Vector3(), _c = new Vector3(), _d = new Vector3()

declare module '../game' {
  interface Game {
    /** All roads of the scene as one network: paths and roads of g.world, the streets of g.city, a g.track. g.roads.route(car, shop) is the way along them, g.roads.add([[0, 0], [60, 0]], 8) adds one you have built yourself. g.guide and computer drivers use it. */ roads: Roads
  }
}
export const roadsPlugin: Plugin = { name: 'roads', install(g) { g.roads = new Roads(g) }, sceneStart(g) { g.roads = new Roads(g) } }
