// The streets as those who use them see them: lanes to drive on, ways round every corner, pavements, crossings and lights. Worked out once from the middle lines of all roads;
// nothing here knows who is on them. A node is where roads meet or end, an arm is where one of them comes in.
import { fail } from '../../core/errors'
import { clamp, wrapAngle } from '../../core/math'
import type { Car } from './flow'

/** A road as whoever built it knows it. */
export interface Street {
  /** Its middle, from end to end. */ pts: { x: number; y: number; z: number }[]; /** Metres from edge to edge. */ width: number; closed?: boolean
  /** Metres of pavement on either side. 0: nobody walks there. */ walk: number; /** Metres at either edge where cars stand. */ park: number; /** So far the road lies below the pavement. */ kerb: number
  /** How high it is at a place, where it lies on hills or leans in bends. y: about how high. */ high?: (x: number, y: number, z: number) => number
}
const onto = <T extends { x: number; y: number; z: number }>(s: Street, l: T[]) => { if (s.high) for (const p of l) p.y = s.high(p.x, p.y, p.z); return l }
/** A place on a way, and the way it goes there (a flat unit vector). */
export interface At { x: number; y: number; z: number; dx: number; dz: number }
export const here = (): At => ({ x: 0, y: 0, z: 0, dx: 0, dz: 1 })
/** A line through places that lie equally far apart, so that any stretch of it is found at once. */
export class Path {
  readonly len: number; private readonly n: number; private readonly step: number; private readonly p: Float64Array; /** Which way it goes at each of its places: so what lies beside it goes round a corner without a leap. */ private readonly t: Float64Array
  constructor(pts: { x: number; y: number; z: number }[], fine = 2) {
    const s = [0]; for (let i = 1; i < pts.length; i++) s.push(s[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z)); this.len = Math.max(1e-3, s[s.length - 1])
    const n = this.n = pts.length < 3 ? 1 : Math.max(1, Math.ceil(this.len / fine)), p = this.p = new Float64Array((n + 1) * 3); this.step = this.len / n
    for (let i = 0, k = 0; i <= n; i++) { const d = i * this.step; while (k < pts.length - 2 && s[k + 1] < d) k++; const a = pts[k], b = pts[k + 1] ?? a, u = clamp((d - s[k]) / Math.max(1e-9, (s[k + 1] ?? 1) - s[k])); p[i * 3] = a.x + (b.x - a.x) * u; p[i * 3 + 1] = a.y + (b.y - a.y) * u; p[i * 3 + 2] = a.z + (b.z - a.z) * u }
    const t = this.t = new Float64Array((n + 1) * 2); for (let i = 0; i <= n; i++) { let x = 0, z = 0; for (const k of [i - 1, i]) if (k >= 0 && k < n) { const a = p[k * 3 + 3] - p[k * 3], b = p[k * 3 + 5] - p[k * 3 + 2], l = Math.sqrt(a * a + b * b) || 1; x += a / l; z += b / l } const l = Math.sqrt(x * x + z * z) || 1; t[i * 2] = x / l; t[i * 2 + 1] = z / l }
  }
  /** The place so many metres from its beginning, side metres to the right of it. Beyond its ends it goes straight on. */
  at(d: number, out: At, side = 0): At {
    const { p, t, step } = this, k = clamp(Math.floor(d / step), 0, this.n - 1), i = k * 3, j = k * 2, u = d / step - k, v = clamp(u), x = t[j] + (t[j + 2] - t[j]) * v, z = t[j + 1] + (t[j + 3] - t[j + 1]) * v, l = Math.sqrt(x * x + z * z) || 1
    out.dx = x / l; out.dz = z / l; out.x = p[i] + (p[i + 3] - p[i]) * u - out.dz * side; out.y = p[i + 1] + (p[i + 4] - p[i + 1]) * v; out.z = p[i + 2] + (p[i + 5] - p[i + 2]) * u + out.dx * side; return out
  }
  /** The nearest place on it: how far along, and how far to the right of it one stands. */
  near(x: number, z: number): { s: number; side: number } {
    const { p, step, n } = this; let best = Infinity, s = 0, side = 0
    for (let i = 0; i < n; i++) { const k = i * 3, ax = p[k], az = p[k + 2], dx = p[k + 3] - ax, dz = p[k + 5] - az, l2 = dx * dx + dz * dz || 1, u = clamp(((x - ax) * dx + (z - az) * dz) / l2), ex = x - ax - dx * u, ez = z - az - dz * u, d = ex * ex + ez * ez; if (d < best) { best = d; s = (i + u) * step; side = (ez * dx - ex * dz) / Math.sqrt(l2) } }
    return { s, side }
  }
  /** Its places again, moved to the right by so much, from one of its metres to another. */
  part(from: number, to: number, side = 0): { x: number; y: number; z: number }[] { const n = this.n === 1 ? 1 : Math.max(1, Math.ceil(Math.abs(to - from) / this.step)), l: { x: number; y: number; z: number }[] = []; for (let i = 0; i <= n; i++) { const a = this.at(from + (to - from) * i / n, here(), side); l.push({ x: a.x, y: a.y, z: a.z }) } return l }
}

/** Where a road comes into a node: which way it leads from there, half its width, and how far from the middle of the node its edges are free of the other roads. */
export interface Arm { node: Node; edge: Edge; /** Its road begins here, or ends here. */ first: boolean; a: number; half: number; mouth: number; /** Metres from the middle of the node to where cars stop. */ stop: number; /** Which of the lights it obeys. */ group: number; ins: Lane[]; outs: Lane[]; zebra?: Walk }
export interface Node { id: number; x: number; y: number; z: number; arms: Arm[]; /** Red and green in turn; without, whoever came first goes first. */ lights?: Lights; /** Whoever has set out to cross it. */ inside: Car[]; /** Whoever has to drive round something on it waits until it is empty: nobody else sets out before this time. */ asks?: Car; until: number; /** Half as wide as it is. */ r: number }
/** Seconds of green, and when a node's day begins. */
export interface Lights { groups: number; green: number; shift: number }
export interface Edge { id: number; from: Node; to: Node; path: Path; street: Street; lanes: Lane[] }
/** Where the ways of two cars meet in the middle of a node: from which to which metre of mine the other is in my way, and the same of the other. */
export interface Meet { with: Lane; s0: number; s1: number; o0: number; o1: number }
/** A way round a corner crosses a crossing: from metre s0 to s1 of mine, at metre u of whoever walks. */
export interface Stripes { walk: Walk; s0: number; s1: number; u: number }
export interface Turn { /** -1 left, 0 straight on, 1 right, 2 back where one came from. */ way: number; from: Lane; into: Lane; node: Node; /** Ways that cross mine or run into it, and those that come close enough for a bus, whose tail cuts the corner. */ meets: Meet[]; sweeps: Meet[]; /** Ways that begin like mine: so far they lie side by side. */ forks: Meet[]; stripes: Stripes[] }
export interface Lane { id: number; path: Path; len: number; /** Metres per second. */ limit: number; /** The same every three metres, where it winds: slow enough for the bend that comes. */ pace?: Float32Array; edge?: Edge; /** Where it ends. */ arm?: Arm; /** Ways on from its end, and ways that lead to its beginning. */ on: Lane[]; from: Lane[]; turn?: Turn; /** The lane beside it that comes the other way, and the ones beside it that go along. */ back?: Lane; left?: Lane; right?: Lane; /** Metres from the middle of the road. */ off: number; /** Who drives on it, the first one first. */ cars: Car[]; /** What is in the way on it in this step, and who is parked beside it. */ stops: Stop[]; kerb: Stop[]; /** Until then nobody gets through there: somebody has turned round. */ shut: number }
/** Something on a lane: how far along its middle is, how far to the right, half its length and width, and how fast it goes along. who: whom it belongs to. */
export interface Stop { s: number; side: number; half: number; wide: number; v: number; who: unknown }
/** Where people walk: along a road, round a corner, or across. */
export interface Walk { id: number; path: Path; len: number; a: Spot; b: Spot; /** Half as wide as it is. */ half: number; /** It crosses this arm of a road. */ over?: Arm; /** On its way from a to b the houses are on the right (1) or on the left (-1). */ wall: number; /** Who is on a crossing just now: metres from a, and which way they go. */ on: { s: number; dir: number; v: number }[]; /** Until then whoever wants to cross lets those go who have waited long enough at the wheel. */ hold: number }
/** Where several of these meet. */
export interface Spot { id: number; x: number; y: number; z: number; walks: Walk[] }

const _h = here(), NONE: never[] = [], LANE = 2.75, wide = (s: Street) => s.width / 2 - s.park
/** Where two roads leave a node a radians apart, their edges meet so far along the first. */
const corner = (mine: number, other: number, a: number) => { const s = Math.sin(a); return s > 0.12 ? (other + mine * Math.cos(a)) / s : Math.cos(a) < 0 ? 0 : (mine + other) * 2 }

/** How fast one may go along a way that winds, every three metres: what a bend allows, and before it what brakes allow. Nothing for a straight one. */
function paces(p: Path, limit: number): Float32Array | undefined {
  const n = Math.max(2, Math.ceil(p.len / 3) + 1), v = new Float32Array(n), a = here(), b = here(); let winds = false; for (let i = 0; i < n; i++) { p.at(clamp(i * 3 - 3, 0, p.len), a); p.at(clamp(i * 3 + 3, 0, p.len), b); const turn = Math.abs(a.dx * b.dz - a.dz * b.dx) / 6; v[i] = Math.max(3.5, Math.min(limit, Math.sqrt(3 / Math.max(turn, 1e-4)))); if (v[i] < limit * 0.97) winds = true }
  if (!winds) return; for (let i = n - 2; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[i + 1] * v[i + 1] + 2 * 2.4 * 3)); return v
}
/** Squares of so many metres know which lanes and walks pass through them. */
const CELL = 8
export class Net {
  readonly nodes: Node[] = []; readonly edges: Edge[] = []; /** All lanes, ways round corners among them. */ readonly lanes: Lane[] = []; readonly walks: Walk[] = []; readonly spots: Spot[] = []; /** Places at the kerb where a car may stand. */ readonly bays: { at: At; edge: Edge; lane: Lane }[] = []
  /** side: 1 for traffic on the right, -1 for the left. */
  constructor(streets: Street[], readonly side: 1 | -1 = 1, o: { lights?: boolean; limit: number }) {
    if (!streets.length) fail('g.traffic(): there is no road to drive on.', 'Build a city (g.city()), a world with roads, or your own: g.roads.add([[0, 0], [80, 0], [80, 60]], 8).')
    this.cut(streets); for (const n of this.nodes) this.open(n); for (const e of this.edges) this.lay(e, o.limit); for (const n of this.nodes) { this.round(n, o.limit); if (o.lights !== false) this.light(n) } this.pave(); this.lanes.forEach((l) => this.enter(this.cells, l)); this.walks.forEach((w) => this.enter(this.paved, w))
  }
  private readonly cells = new Map<number, Lane[]>(); private readonly paved = new Map<number, Walk[]>(); private readonly key = (x: number, z: number) => Math.floor(x / CELL) * 65536 + Math.floor(z / CELL)
  private enter<T extends { path: Path; len: number }>(to: Map<number, T[]>, l: T) { const a = here(); let last = NaN; for (let s = 0; s <= l.len + 2; s += 2) { l.path.at(Math.min(s, l.len), a); const k = this.key(a.x, a.z); if (k === last) continue; last = k; const c = to.get(k); if (!c) to.set(k, [l]); else if (!c.includes(l)) c.push(l) } }
  private found<T extends { id: number }>(of: Map<number, T[]>, x: number, z: number, r: number, out: T[]): T[] { out.length = 0; for (let a = Math.floor((x - r) / CELL); a <= Math.floor((x + r) / CELL); a++) for (let b = Math.floor((z - r) / CELL); b <= Math.floor((z + r) / CELL); b++) for (const l of of.get(a * 65536 + b) ?? NONE) if (!out.includes(l)) out.push(l); return out }
  private readonly some: Lane[] = []; private readonly few: Walk[] = []
  /** Lanes that pass within r metres of a place, or a little farther: a list that the next question fills anew. */
  near(x: number, z: number, r: number): readonly Lane[] { return this.found(this.cells, x, z, r, this.some) }
  /** The same for where people walk. */
  paths(x: number, z: number, r: number): readonly Walk[] { return this.found(this.paved, x, z, r, this.few) }

  /** The lane somebody is on or beside, who looks along yaw, and how far along it. Never a way round a corner, unless he is in the middle of one. */
  lane(x: number, z: number, yaw: number, r = 9): { lane: Lane; s: number; side: number } | undefined {
    let best: { lane: Lane; s: number; side: number } | undefined, least = Infinity; for (const l of this.near(x, z, r)) { const n = l.path.near(x, z), p = l.path.at(n.s, _h), d = Math.hypot(p.x - x, p.z - z), k = p.dx * Math.sin(yaw) + p.dz * Math.cos(yaw), c = d + (1 - k) * 4 + (l.turn ? 1.5 : 0); if (d < r && k > -0.2 && c < least) { least = c; best = { lane: l, s: n.s, side: n.side } } } return best
  }
  /** Is there a lane within so many metres, whichever way it goes? */
  beside(x: number, z: number, r: number) { return this.near(x, z, r).some((l) => { if (l.turn) return false; const n = l.path.near(x, z), p = l.path.at(n.s, _h); return (p.x - x) ** 2 + (p.z - z) ** 2 < r * r }) }
  /** Lanes from one to the place that is nearest to another place: the shortest way, rather without turning round. s: so far along the first one is already; then the last one is that on whose side the place lies, also if one has to go round the block for it. */
  way(from: Lane, x: number, z: number, s?: number): Lane[] {
    let to = from, least = Infinity; for (const l of this.lanes) { if (l.turn) continue; const n = l.path.near(x, z), p = l.path.at(n.s, _h), d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < least) { least = d; to = l } } const past = s !== undefined && to === from && to.path.near(x, z).s < s; if (to === from && !past || s === undefined && to === from.back) return [from]
    const cost = new Map<Lane, number>([[from, 0]]), was = new Map<Lane, Lane>(), open = [from], done = new Set<Lane>(); while (open.length) { let k = 0; for (let i = 1; i < open.length; i++) if (cost.get(open[i])! < cost.get(open[k])!) k = i; const l = open.splice(k, 1)[0]; if (l === to && was.has(l) || s === undefined && l === to.back) { const w = [l]; for (let q = was.get(l); q && w.length < 200; q = q === from ? undefined : was.get(q)) w.push(q); return w.reverse() } if (done.has(l)) continue; done.add(l); for (const n of l.on) { const c = cost.get(l)! + n.len + (n.turn?.way === 2 ? 120 : 0); if (c < (cost.get(n) ?? Infinity) || past && n === to && !was.has(n)) { cost.set(n, c); was.set(n, l); done.delete(n); open.push(n) } } } return [from]
  }

  // ---- roads into nodes and edges ----
  /** Cuts all roads where they meet, cross or end. */
  private cut(streets: Street[]) {
    const paths = streets.map((s) => new Path(s.closed ? [...s.pts, s.pts[0]] : s.pts, 4)), cuts: { k: number; s: number; x: number; y: number; z: number }[][] = streets.map(() => []), all: (typeof cuts)[0] = [], a = here()
    const add = (k: number, s: number) => { const p = paths[k].at(s, a), c = { k, s, x: p.x, y: p.y, z: p.z }; cuts[k].push(c); all.push(c) }
    const steps = paths.map((p) => { const n = Math.max(1, Math.ceil(p.len / 6)); return Array.from({ length: n + 1 }, (_, i) => { const q = p.at(p.len * i / n, here()); return { x: q.x, y: q.y, z: q.z, s: p.len * i / n } }) }), boxes = steps.map((l) => l.reduce((b, p) => [Math.min(b[0], p.x), Math.min(b[1], p.z), Math.max(b[2], p.x), Math.max(b[3], p.z)], [1e9, 1e9, -1e9, -1e9]))
    streets.forEach((s, k) => { if (!s.closed) { add(k, 0); add(k, paths[k].len) } })
    for (let i = 0; i < streets.length; i++) for (let j = i + 1; j < streets.length; j++) {
      const A = boxes[i], B = boxes[j], m = (streets[i].width + streets[j].width) / 2 + 3; if (A[0] > B[2] + m || B[0] > A[2] + m || A[1] > B[3] + m || B[1] > A[3] + m) continue
      const P = steps[i], Q = steps[j]; for (let u = 1; u < P.length; u++) for (let v = 1; v < Q.length; v++) { // two pieces that cross
        const p = P[u - 1], q = P[u], r = Q[v - 1], t = Q[v], dx = q.x - p.x, dz = q.z - p.z, ex = t.x - r.x, ez = t.z - r.z, d = dx * ez - dz * ex; if (Math.abs(d) < 1e-6) continue
        const g = ((r.x - p.x) * ez - (r.z - p.z) * ex) / d, h = ((r.x - p.x) * dz - (r.z - p.z) * dx) / d; if (g < 0 || g > 1 || h < 0 || h > 1 || Math.abs(p.y + (q.y - p.y) * g - r.y - (t.y - r.y) * h) > 2.5) continue
        add(i, p.s + (q.s - p.s) * g); add(j, r.s + (t.s - r.s) * h) }
      // One that ends at the side of another.
      for (const [x, y] of [[i, j], [j, i]]) if (!streets[x].closed) for (const end of [0, paths[x].len]) { const p = paths[x].at(end, here()), n = paths[y].near(p.x, p.z), q = paths[y].at(n.s, here()); if (Math.hypot(p.x - q.x, p.z - q.z) < streets[y].width / 2 + 2.5 && Math.abs(p.y - q.y) < 2.5) add(y, n.s) }
    }
    // Cuts that lie together are one node.
    const of = new Map<object, Node>(), sums = new Map<Node, number>(); for (const c of all) {
      const w = streets[c.k].width / 2; let n = this.nodes.find((q) => Math.hypot(q.x - c.x, q.z - c.z) < Math.max(4, Math.min(w, q.r) + 2) && Math.abs(q.y - c.y) < 2.5); if (!n) { this.nodes.push(n = { id: this.nodes.length, x: c.x, y: c.y, z: c.z, arms: [], inside: [], until: 0, r: w }); sums.set(n, 0) }
      const k = sums.get(n)! + 1; sums.set(n, k); n.x += (c.x - n.x) / k; n.y += (c.y - n.y) / k; n.z += (c.z - n.z) / k; n.r = Math.max(n.r, w); of.set(c, n)
    }
    streets.forEach((street, k) => {
      const l = cuts[k].sort((p, q) => p.s - q.s), P = paths[k]; if (street.closed && l.length) l.push({ ...l[0], s: l[0].s + P.len }); if (l.length > 1 && street.closed) of.set(l[l.length - 1], of.get(l[0])!)
      if (street.closed && !l.length) { const at = P.at(0, a), n: Node = { id: this.nodes.length, x: at.x, y: at.y, z: at.z, arms: [], inside: [], until: 0, r: street.width / 2 }; this.nodes.push(n); l.push({ k, s: 0, x: at.x, y: at.y, z: at.z }, { k, s: P.len, x: at.x, y: at.y, z: at.z }); for (const c of l) of.set(c, n) }
      for (let i = 1; i < l.length; i++) {
        const from = of.get(l[i - 1])!, to = of.get(l[i])!, s0 = l[i - 1].s, s1 = l[i].s; if (s1 - s0 < 1 || from === to && s1 - s0 < street.width * 3) continue
        const n = Math.max(2, Math.ceil((s1 - s0) / 3)), pts = Array.from({ length: n + 1 }, (_, q) => { const p = P.at((s0 + (s1 - s0) * q / n) % (street.closed ? P.len + 1e-6 : Infinity), here()); return { x: p.x, y: p.y, z: p.z } }); pts[0] = { x: from.x, y: from.y, z: from.z }; pts[n] = { x: to.x, y: to.y, z: to.z }
        const straight = !street.high && pts.every((p, q) => { const u = q / n; return Math.hypot(p.x - from.x - (to.x - from.x) * u, p.z - from.z - (to.z - from.z) * u) < 0.05 && Math.abs(p.y - from.y - (to.y - from.y) * u) < 0.05 }), e: Edge = { id: this.edges.length, from, to, path: new Path(straight ? [pts[0], pts[n]] : pts, 3), street, lanes: [] }; this.edges.push(e)
        const out = e.path.at(1, here()), back = e.path.at(e.path.len - 1, here()), arm = (node: Node, first: boolean, x: number, z: number): Arm => ({ node, edge: e, first, a: Math.atan2(x, z), half: street.width / 2, mouth: 0, stop: 0, group: 0, ins: [], outs: [] }); from.arms.push(arm(from, true, out.dx, out.dz)); to.arms.push(arm(to, false, -back.dx, -back.dz))
      }
    })
  }
  /** How far the roads of a node have to go before they are free of each other, and where one stops. */
  private open(n: Node) {
    const A = n.arms.sort((a, b) => a.a - b.a), k = A.length; for (let i = 0; i < k; i++) {
      const me = A[i]; if (k > 1) for (const o of [A[(i + 1) % k], A[(i + k - 1) % k]]) if (o !== me) me.mouth = Math.max(me.mouth, corner(me.half, o.half, Math.abs(wrapAngle(o.a - me.a)))); me.mouth = clamp(me.mouth, k === 1 ? me.half : 0, me.edge.path.len * 0.3)
    }
    for (const me of A) { const { walk } = me.edge.street; me.stop = Math.min(me.mouth + (k > 2 ? walk ? walk + 1.1 : 1.6 : k === 1 ? 0.5 : 0.8), me.edge.path.len * 0.42) } n.r = Math.max(...A.map((a) => a.mouth), 2)
  }
  private readonly arm = (n: Node, e: Edge, first: boolean) => n.arms.find((a) => a.edge === e && a.first === first)!
  /** The lanes of a road, and where cars stand beside them. */
  private lay(e: Edge, limit: number) {
    const { street, path } = e, half = wide(street), a = this.arm(e.from, e, true), b = this.arm(e.to, e, false), s0 = a.stop, s1 = path.len - b.stop; if (street.width < 4.4 || s1 - s0 < 4) return
    const n = clamp(Math.floor(half / LANE), 1, 3), w = half / n, made: Lane[][] = [[], []], { side } = this
    for (const d of [0, 1]) for (let i = 0; i < n; i++) { // the first direction goes along with the path
      const off = w * (i + 0.5), pts = onto(street, d ? path.part(s1, s0, -off * side) : path.part(s0, s1, off * side)), l: Lane = { id: this.lanes.length, path: new Path(pts), len: 0, limit, edge: e, arm: d ? a : b, on: [], from: [], off, cars: [], stops: [], kerb: [], shut: 0 }; l.len = l.path.len; l.pace = paces(l.path, limit); this.lanes.push(l); made[d].push(l); e.lanes.push(l); (d ? a : b).ins.push(l); (d ? b : a).outs.push(l)
    }
    for (const d of [0, 1]) made[d].forEach((l, i) => { l.back = made[1 - d][0]; const inner = made[d][i - 1], outer = made[d][i + 1]; if (side > 0) { l.left = inner; l.right = outer } else { l.left = outer; l.right = inner } })
    if (street.park > 1.6) for (const d of [0, 1]) { const from = Math.max(a.mouth, 0) + (e.from.arms.length > 1 ? street.walk + 7 : 4), to = path.len - b.mouth - (e.to.arms.length > 1 ? street.walk + 7 : 4), L = made[d][n - 1]; for (let s = from; s <= to; s += 6.1) { const at = path.at(s, here(), (street.width / 2 - street.park / 2 - 0.05) * side * (d ? -1 : 1)); if (d) { at.dx = -at.dx; at.dz = -at.dz } this.bays.push({ at, edge: e, lane: L }) } }
  }
  /** All ways across a node. */
  private round(n: Node, limit: number) {
    const turns: Lane[] = [], { side } = this; for (const A of n.arms) for (const lane of A.ins) {
      const L = A.ins.length, k = A.ins.indexOf(lane), bend = n.arms.length === 2; for (const B of n.arms) {
        if (!B.outs.length || B === A && n.arms.length > 1) continue; const a = B === A ? Math.PI : wrapAngle(B.a - A.a - Math.PI), way = B === A ? 2 : Math.abs(a) < 0.62 ? 0 : a > 0 ? -1 : 1 // yaw grows to the left
        // Who turns goes into the lane that lies nearest: to the kerb side from the outer lane, across from the inner one.
        const near = way * side > 0; if (L > 1 && way && way !== 2 && !bend && k !== (near ? L - 1 : 0)) continue; const into = B.outs[way && !bend ? near ? B.outs.length - 1 : 0 : Math.min(k, B.outs.length - 1)]
        const p = lane.path.at(lane.len, here()), q = into.path.at(0, here()), D = Math.hypot(q.x - p.x, q.z - p.z), curve = (h: number) => { const pts: { x: number; y: number; z: number }[] = []; for (let i = 0; i <= 14; i++) { const u = i / 14, v = 1 - u, c0 = v * v * v, c1 = 3 * v * v * u, c2 = 3 * v * u * u, c3 = u * u * u; pts.push({ x: c0 * p.x + c1 * (p.x + p.dx * h) + c2 * (q.x - q.dx * h) + c3 * q.x, y: p.y + (q.y - p.y) * u, z: c0 * p.z + c1 * (p.z + p.dz * h) + c2 * (q.z - q.dz * h) + c3 * q.z }) } return pts }
        let pts = curve(way === 2 ? Math.max(D * 0.9, 4) : D * (Math.abs(a) > 0.2 ? 0.39 : 0.33)); if (near && !bend) { // round a tight corner one swings out, for people stand there
          const s = Math.sin(A.a), k = Math.cos(A.a), m = Math.sin(B.a - A.a) > 0 ? A.half : -A.half, x = n.x + s * A.mouth + k * m, z = n.z + k * A.mouth - s * m, clear = (l: typeof pts) => Math.min(...l.map((o) => Math.hypot(o.x - x, o.z - z))); for (let h = 0.45; h < 0.85 && clear(pts) < 1.6; h += 0.06) pts = curve(D * h)
        }
        const path = new Path(onto(A.edge.street, pts), 1.2), t: Lane = { id: this.lanes.length, path, len: path.len, limit: clamp(Math.sqrt(2.9 * path.len / Math.max(0.05, Math.abs(way === 2 ? Math.PI : a))), 2.6, limit), on: [into], from: [lane], off: 0, cars: [], stops: [], kerb: [], shut: 0, turn: { way, from: lane, into, node: n, meets: [], sweeps: [], forks: [], stripes: [] } }
        this.lanes.push(t); lane.on.push(t); into.from.push(t); turns.push(t)
      }
    }
    // Where two of them come too close to each other.
    const line = (l: Lane) => { const k = Math.max(2, Math.ceil(l.len / 1.1)), r: number[] = [], a = here(); for (let i = 0; i <= k; i++) { l.path.at(l.len * i / k, a); r.push(a.x, a.z, l.len * i / k) } return r }, lines = turns.map(line)
    for (let i = 0; i < turns.length; i++) for (let j = 0; j < turns.length; j++) {
      const a = turns[i].turn!, b = turns[j].turn!, P = lines[i], Q = lines[j]; if (i !== j) for (const [near, to] of a.from === b.from ? [[2.65, a.forks]] as const : [[2.65, a.meets], [4.4, a.sweeps]] as const) {
        let s0 = Infinity, s1 = -1, o0 = Infinity, o1 = -1; for (let u = 0; u < P.length; u += 3) for (let v = 0; v < Q.length; v += 3) { const x = P[u] - Q[v], z = P[u + 1] - Q[v + 1]; if (x * x + z * z < near * near) { s0 = Math.min(s0, P[u + 2]); s1 = Math.max(s1, P[u + 2]); o0 = Math.min(o0, Q[v + 2]); o1 = Math.max(o1, Q[v + 2]) } } if (s1 >= 0) to.push({ with: turns[j], s0, s1, o0, o1 })
      }
    }
  }
  /** Which arms have green together: those that lie across from each other. */
  private light(n: Node) {
    const A = n.arms.filter((a) => a.ins.length); if (A.length < 4) return /* where a street ends at another one, everybody gives way */; let g = 0; const left = [...A]
    while (left.length) { const a = left.shift()!; a.group = g; let k = -1, best = 2.4; left.forEach((b, i) => { const d = Math.abs(wrapAngle(b.a - a.a)); if (d > best) { best = d; k = i } }); if (k >= 0) left.splice(k, 1)[0].group = g; g++ } // of a T the road that goes through has its time together
    if (g > 1) n.lights = { groups: g, green: 9, shift: (n.id * 7.3) % 27 }
  }

  // ---- pavements ----
  private pave() {
    const ends = new Map<Arm, [Spot, Spot]>(), spot = (x: number, y: number, z: number): Spot => { const s: Spot = { id: this.spots.length, x, y, z, walks: [] }; this.spots.push(s); return s }, q = here()
    const walk = (a: Spot, b: Spot, pts: { x: number; y: number; z: number }[], half: number, wall: number, over?: Arm) => { const path = new Path(pts), w: Walk = { id: this.walks.length, path, len: path.len, a, b, half, wall, over, on: [], hold: 0 }; this.walks.push(w); a.walks.push(w); b.walks.push(w); return w }
    for (const n of this.nodes) { // at every arm a place on either side of the road: 0 to the right of whoever comes out of the node, 1 to the left
      const A = n.arms, k = A.length; for (const a of A) { const { walk: w, kerb } = a.edge.street; if (!w) continue; const d = k === 1 ? -w / 2 : a.mouth + w / 2, s = a.first ? d : a.edge.path.len - d, two = ([1, -1] as const).map((m) => { a.edge.path.at(s, q, (a.half + w / 2) * m * (a.first ? 1 : -1)); return { x: q.x, y: q.y + kerb, z: q.z } }); ends.set(a, two.map((p) => this.spots.find((o) => Math.hypot(o.x - p.x, o.z - p.z) < 1 && Math.abs(o.y - p.y) < 1) ?? spot(p.x, p.y, p.z)) as [Spot, Spot]) }
      for (let i = 0; i < k; i++) { const a = A[i], b = A[(i + 1) % k], ea = ends.get(a), eb = ends.get(b); if (!ea || !eb || a === b && k > 1) continue; const p = ea[1], r = eb[0]; if (p !== r && !p.walks.some((w) => w.a === r || w.b === r)) { // round the outside of a bend by way of its corner
        const turn = (b.a - a.a + Math.PI * 2) % (Math.PI * 2), way = [p, r]; if (turn > Math.PI + 0.35 && k > 1) { const h = a.half + a.edge.street.walk / 2, o = b.half + b.edge.street.walk / 2, d = (o + h * Math.cos(turn)) / Math.sin(turn); if (Math.abs(d) < h * 3) { a.edge.path.at(a.first ? d : a.edge.path.len - d, q, a.first ? -h : h); way.splice(1, 0, { ...p, x: q.x, z: q.z }) } }
        walk(p, r, way, Math.min(a.edge.street.walk, b.edge.street.walk) / 2, 1) } } // the arms are in the order of their yaw, which grows to the left
      if (k > 2) for (const a of A) { const e = ends.get(a); if (e) a.zebra = walk(e[0], e[1], [e[0], e[1]], a.edge.street.walk / 2 - 0.3, 0, a) }
    }
    for (const e of this.edges) { const a = this.arm(e.from, e, true), b = this.arm(e.to, e, false), ea = ends.get(a), eb = ends.get(b); if (!ea || !eb) continue; const { street, path } = e, w = street.walk, s0 = e.from.arms.length === 1 ? -w / 2 : a.mouth + w / 2, s1 = path.len - (e.to.arms.length === 1 ? -w / 2 : b.mouth + w / 2); for (const m of [1, -1]) { const p = ea[m > 0 ? 0 : 1], r = eb[m > 0 ? 1 : 0], pts = onto(street, path.part(s0, s1, (street.width / 2 + w / 2) * m)); for (const x of pts) x.y += street.kerb; walk(p, r, pts, w / 2, m) } }
    // Every way across a node knows the crossings it goes over.
    for (const n of this.nodes) for (const A of n.arms) for (const lane of A.ins) for (const t of lane.on) for (const arm of new Set([A, n.arms.find((a) => a.outs.includes(t.turn!.into))!])) {
      const z = arm.zebra; if (!z) continue; const c = z.path.at(z.len / 2, here()), ux = Math.sin(arm.a), uz = Math.cos(arm.a), mid = (c.x - n.x) * ux + (c.z - n.z) * uz, w = z.half; let s0 = Infinity, s1 = -1, u = 0, m = 0
      for (let s = -1; s <= t.len + 1; s += 0.4) { const p = t.path.at(s, q), out = (p.x - n.x) * ux + (p.z - n.z) * uz, on = z.path.near(p.x, p.z); if (Math.abs(out - mid) < w && on.s > 0.3 && on.s < z.len - 0.3) { s0 = Math.min(s0, s); s1 = Math.max(s1, s); u += on.s; m++ } } if (m) t.turn!.stripes.push({ walk: z, s0, s1, u: u / m })
    }
  }

  // ---- lights ----
  /** Seconds of yellow, and of red for everybody. */ static readonly YELLOW = 2.4; static readonly CLEAR = 1.4
  /** What an arm sees at a time: 'green', 'yellow' or 'red', and for how long still. */
  static sign(arm: Arm, time: number): { is: 'green' | 'yellow' | 'red'; left: number } {
    const L = arm.node.lights!, one = L.green + Net.YELLOW + Net.CLEAR, all = one * L.groups, t = (time + L.shift) % all, k = Math.floor(t / one), u = t - k * one
    if (k === arm.group) return u < L.green ? { is: 'green', left: L.green - u } : u < L.green + Net.YELLOW ? { is: 'yellow', left: L.green + Net.YELLOW - u } : { is: 'red', left: one - u + one * (L.groups - 1) }
    return { is: 'red', left: ((arm.group - k + L.groups) % L.groups) * one - u }
  }
}
