// A land of kilometres. Nobody works all of it out: pieces of 64 by 64 squares are made where somebody asks for them, fine ones where people, wheels and shots are, coarse ones for what is only seen from afar.
// How a piece comes out follows from the land alone, never from who asked or when: so it is the same on every machine, whatever anybody looks at. What a game changes is a stamp, which every piece it touches gets,
// those that are there and those that come later. sheets.ts has what the graphics card keeps of it.
import { DataUtils, Vector3, type Material } from 'three'
import type { Game } from '../game'
import { aside, helped } from '../core/aside'
import { clamp } from '../core/math'
import { GROUPS, type Touch } from '../physics/physics'
import { closest, NEAR, snap } from './terrain'
import { Sheets } from './wide/sheets'
import { CELLS, PAD, SIDE, Tile, worn, type Grid } from './wide/tile'
import { doze } from './wide/doze'
import type { Ground } from './wide/order'
import type { Woods } from './wide/woods'

/** So many pieces are kept, and for so many steps a solid one after nobody has moved on it any more. */
const MOST = 480, REST = 300, /** So far beside whoever moves the land is solid. */ REACH = 14
export type Box = [number, number, number, number]
/** What the rough plan of the whole land knows: see ways.ts. */
export interface Plan { readonly step: number; top(x: number, z: number): number; peak(x: number, z: number, side: number): number; touch(box: Box): void }

export class Wide {
  readonly wide = true; readonly lines = true; readonly half: number; /** Metres between the points on which people walk. */ readonly step = 1; /** Metres from the middle to where the land ends altogether, well beyond the border. */ readonly reach: number; /** The level of the one piece that has all of it. */ readonly top: number
  readonly sheets: Sheets; plan?: Plan; /** What grows on it by itself. */ woods?: Woods
  /** @internal Counts its changes. */ turn = 0; private tiles = new Map<number, Tile>(); private last?: Tile; private tick = 0; private stamps: { box: Box; fn: (t: Grid) => void }[] = []; private solid = new Map<number, { body: any; used: number }>()
  /** Works out a piece as nature made it. */ nature: (t: Tile, /** Worked out already, by a thread. */ given?: Float64Array) => void = (t) => t.h.fill(0)
  constructor(readonly g: Game, readonly size: number) { this.half = size / 2; let side = CELLS, top = 0; while (side < size + 4000) { side *= 2; top++ } this.reach = side / 2; this.top = top; this.sheets = new Sheets(this) }
  get uniforms() { return this.sheets.uniforms } get flags() { return this.sheets.flags } get mesh() { return this.sheets.mesh } get triangles() { return this.sheets.triangles }

  // ---- pieces ----
  /** The number of a piece. */ key(level: number, i: number, j: number) { return (level * 1024 + j) * 1024 + i }
  /** A piece, made now if nobody has asked for it lately. */
  piece(level: number, i: number, j: number): Tile {
    const key = this.key(level, i, j), { tiles } = this; let t = tiles.get(key); if (!t) { t = this.make(level, i, j); tiles.set(key, t); if (tiles.size > MOST) this.sweep() } t.used = ++this.tick; return t
  }
  /** What a thread beside the game has worked out for it, and what it is still at. */ private given = new Map<number, Float64Array | null>(); /** What to tell a thread about this land. */ order?: Omit<Ground, 'x' | 'z' | 'step'>
  /** Has a piece worked out ahead. True when making it takes no more than a moment. Which way it came makes no difference to it: a thread does the same sums. */
  ask(level: number, i: number, j: number): boolean {
    const key = this.key(level, i, j), { given } = this, had = given.get(key); if (this.tiles.has(key) || had) return true; if (had === null) return false; if (!this.order || !helped('land')) return true; if (this.asked >= 12) return false; if (given.size > 60) for (const [k, v] of given) if (v) { given.delete(k); break }
    const side = CELLS << level, sent = aside('land', { ...this.order, x: i * side - this.reach, z: j * side - this.reach, step: 1 << level } satisfies Ground, (got?: Float64Array) => { if (got) given.set(key, got); else given.delete(key) }); if (sent) given.set(key, null); return !sent
  }
  /** Pieces a thread is at. */ get asked() { let n = 0; for (const v of this.given.values()) if (!v) n++; return n }
  private make(level: number, i: number, j: number) {
    const side = CELLS << level, t = new Tile(level, i, j, i * side - this.reach, j * side - this.reach), key = this.key(level, i, j), given = this.given.get(key); this.nature(t, given ?? undefined); if (given) this.given.delete(key); round(t); const s = t.step, a: Box = [t.x - PAD * s, t.z - PAD * s, t.x + side + PAD * s, t.z + side + PAD * s]
    for (const { box: b, fn } of this.stamps) if (b[0] <= a[2] && b[2] >= a[0] && b[1] <= a[3] && b[3] >= a[1]) { fn(t); round(t) /* after each, as for those that were there already */ } for (const fn of this.lies) fn(t); return t
  }
  /** Forgets the pieces from a level on and below another: something that they show is settled only now, or has changed, and whoever asks for one gets it anew. */
  forget(level: number, below = Infinity) { for (const [k, t] of this.tiles) if (t.level >= level && t.level < below) this.tiles.delete(k); this.sheets.old(level, below) }
  /** Forgets those that nobody has asked for the longest. */
  private sweep() { const all = [...this.tiles.entries()].sort((a, b) => a[1].used - b[1].used); for (const [k, t] of all.slice(0, MOST >> 2)) if (t !== this.last) this.tiles.delete(k) }
  /** Changes the land within a box, for good: fn runs on every piece there, now and whenever one is made. It must not ask for anything that may change. where: boxes that say more closely in which places heights change. */
  stamp(box: Box, fn: (t: Grid) => void, where: Box[] = [box]) {
    this.turn++; this.stamps.push({ box, fn }); for (const b of where) this.plan?.touch(b); for (const t of this.tiles.values()) { const s = t.step, side = CELLS * s; if (box[0] <= t.x + side + PAD * s && box[2] >= t.x - PAD * s && box[1] <= t.z + side + PAD * s && box[3] >= t.z - PAD * s) { fn(t); round(t); t.turn++ } }
    for (const [k, c] of this.solid) { const i = k % 1024, j = (k / 1024 | 0) % 1024, x = i * CELLS - this.reach, z = j * CELLS - this.reach; if (box[0] <= x + CELLS + 1 && box[2] >= x - 1 && box[1] <= z + CELLS + 1 && box[3] >= z - 1) { this.g.physics.leave(c.body, true); this.solid.delete(k) } }
    this.sheets.worn(box); this.g.physics.dirty = true
  }

  /** What lies on the ground only for a while and leaves its shape as it is, as where the grass has gone from a bed: laid on every piece that is made, after all that has changed it for good. */ readonly lies: ((t: Grid) => void)[] = []
  /** Changes the masks of the pieces that are there within a box. */
  paint(box: Box, fn: (t: Grid) => void) { for (const t of this.tiles.values()) { const s = t.step, side = CELLS * s; if (box[0] <= t.x + side + PAD * s && box[2] >= t.x - PAD * s && box[1] <= t.z + side + PAD * s && box[3] >= t.z - PAD * s) { fn(t); t.turn++ } } this.sheets.worn(box) }

  // ---- questions ----
  /** The fine piece at a place. */
  private at(x: number, z: number): Tile { const i = clamp(Math.floor((x + this.reach) / CELLS), 0, (1 << this.top) - 1), j = clamp(Math.floor((z + this.reach) / CELLS), 0, (1 << this.top) - 1), l = this.last; return l && l.i === i && l.j === j ? l : this.last = this.piece(0, i, j) }
  /** Height of the ground: the same triangles that are drawn near by and that wheels and stones lie on. */
  height = (x: number, z: number): number => { const t = this.at(x, z); return inside(t, clamp(x - t.x, 0, CELLS), clamp(z - t.z, 0, CELLS)) }
  /** The same from a coarser piece, if not said otherwise from one whose points lie four metres apart: for long lines over land where nobody is yet. */
  rough(x: number, z: number, level = 2): number { const s = 1 << level, side = CELLS * s, n = (1 << (this.top - level)) - 1, t = this.piece(level, clamp(Math.floor((x + this.reach) / side), 0, n), clamp(Math.floor((z + this.reach) / side), 0, n)); return inside(t, clamp((x - t.x) / s, 0, CELLS), clamp((z - t.z) / s, 0, CELLS)) }
  /** Rise per metre towards +X and +Z. */
  gradient(x: number, z: number, out = { x: 0, z: 0 }) { const t = this.at(x, z), u = clamp(x - t.x, 0, CELLS), v = clamp(z - t.z, 0, CELLS); out.x = (inside(t, u + 1, v) - inside(t, u - 1, v)) / 2; out.z = (inside(t, u, v + 1) - inside(t, u, v - 1)) / 2; return out }
  /** One of the masks at a place, 0..1. */
  read(channel: number, x: number, z: number) {
    const t = this.at(x, z), m = t.mask, u = clamp(x - t.x, 0, CELLS), v = clamp(z - t.z, 0, CELLS), i = u | 0, j = v | 0, a = u - i, b = v - j, k = ((j + PAD) * SIDE + i + PAD) * 4 + channel, N = SIDE * 4, y = ((m[k] * (1 - a) + m[k + 4] * a) * (1 - b) + (m[k + N] * (1 - a) + m[k + N + 4] * a) * b) / 255; return channel === 1 ? worn(y, 1) : y
  }
  /** Height of the water near a place, -1000 where there is none. */
  seaAt(x: number, z: number) { const t = this.at(x, z); return t.sea[(Math.round(clamp(z - t.z, 0, CELLS)) + PAD) * SIDE + Math.round(clamp(x - t.x, 0, CELLS)) + PAD] }
  /** Average height of a round place, from points spread over it. */
  mean(x: number, z: number, r: number) { let s = 0; for (let i = 0; i < 49; i++) { const d = Math.sqrt((i + 0.5) / 49) * r, a = i * 2.39996; s += this.height(x + Math.cos(a) * d, z + Math.sin(a) * d) } return s / 49 }
  /** @internal The nearest point of the ground, if it is closer than r. Under the ground, but not deep, it is the point straight above. */
  touch(x: number, y: number, z: number, r: number, out: Touch): boolean {
    const g = this.height(x, z), P = out.point; out.isInside = false; if (y < g) { if (g - y > r * 1.5) return false; out.isInside = true; P.set(x, g, z); return true }
    const i0 = Math.floor(x - r), i1 = Math.floor(x + r), j0 = Math.floor(z - r), j1 = Math.floor(z + r); let best = r * r, hit = false
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const t = this.at(i + 0.5, j + 0.5), k = (j - t.z + PAD) * SIDE + i - t.x + PAD, h = t.h, a = h[k], b = h[k + 1], c = h[k + SIDE], d = h[k + SIDE + 1]; if (y - Math.max(a, b, c, d) >= r) continue
      let q = closest(x, y, z, i, a, j, i, c, j + 1, i + 1, b, j); if (q < best) { best = q; hit = true; P.copy(NEAR) } q = closest(x, y, z, i + 1, d, j + 1, i + 1, b, j, i, c, j + 1); if (q < best) { best = q; hit = true; P.copy(NEAR) }
    } return hit
  }
  /** @internal Where a line first meets the ground from above: metres along it, or -1. normal: which way the ground faces there. Nothing solid need be there for that. The first 240 metres are exact; farther on it meets the land about as coarse as it is drawn there, or every look at the horizon would have the far land worked out to the metre. */
  cast(from: { x: number; y: number; z: number }, d: { x: number; y: number; z: number }, most: number, normal?: Vector3): number {
    const { plan } = this, flat = Math.hypot(d.x, d.z), rank = (t: number) => t < 240 ? 0 : t < 480 ? 2 : t < 960 ? 3 : 4, face = (x: number, z: number, level = 0) => { if (normal && level) { const w = 1 << level, y = (a: number, b: number) => this.rough(a, b, level); normal.set(y(x - w / 2, z) - y(x + w / 2, z), w, y(x, z - w / 2) - y(x, z + w / 2)).normalize() } else if (normal) { const t = this.at(x, z), u = clamp(x - t.x, 0, CELLS - 1e-6), v = clamp(z - t.z, 0, CELLS - 1e-6), i = u | 0, j = v | 0, k = (j + PAD) * SIDE + i + PAD, h = t.h, one = u - i + v - j < 1; normal.set(one ? h[k] - h[k + 1] : h[k + SIDE] - h[k + SIDE + 1], 1, one ? h[k] - h[k + SIDE] : h[k + 1] - h[k + SIDE + 1]).normalize() } }
    if (flat < 1e-9) { const y = from.y - this.height(from.x, from.z); if (d.y >= 0 || y < 0 || y > most) return -1; face(from.x, from.z); return y }
    // From square to square. Where the plan says that all of the land lies far below, whole squares of the plan are passed at once.
    const next = (p: number, v: number, w: number) => v > 0 ? ((Math.floor(p / w) + 1) * w - p) / v : v < 0 ? ((Math.ceil(p / w) - 1) * w - p) / v : Infinity; let t = 0, was = from.y - this.height(from.x, from.z); if (was < 0) return -1
    while (t < most) {
      const x = from.x + d.x * (t + 1e-6), z = from.z + d.z * (t + 1e-6); if (d.y >= 0 && from.y + d.y * t > 2000 || Math.max(Math.abs(x), Math.abs(z)) > this.reach) return -1
      if (plan) { const far = Math.min(most, t + 1e-6 + Math.min(next(x, d.x, plan.step), next(z, d.z, plan.step))); if (Math.min(from.y + d.y * t, from.y + d.y * far) > plan.top(x, z)) { t = far; was = Infinity; continue } }
      const level = rank(t), w = 1 << level, X = Math.floor(x / w) * w, Z = Math.floor(z / w) * w, end = Math.min(most, t + 1e-6 + Math.min(next(x, d.x, w), next(z, d.z, w))), over = (s: number) => { const a = clamp(from.x + d.x * s, X, X + w), b = clamp(from.z + d.z * s, Z, Z + w); return from.y + d.y * s - (level ? this.rough(a, b, level) : this.height(a, b)) }; if (was === Infinity) was = over(t)
      // Within a square there are two triangles: the line goes over each of them evenly.
      const sum = d.x + d.z, cut = Math.abs(sum) > 1e-9 ? (X + Z + w - from.x - from.z) / sum : -1; for (const s of cut > t && cut < end ? [cut, end] : [end]) { const now = over(s); if (now <= 0) { const at = t + (s - t) * (was / Math.max(1e-9, was - now)); face(from.x + d.x * at, from.z + d.z * at, level); return at } was = now; t = s }
    } return -1
  }

  // ---- solid ----
  /** @internal Whoever is far from everybody who plays lies down, and gets up again. */ dozes() { doze(this.g) }
  /** @internal Whoever moves here at such a speed finds the ground solid under him, on this step and the next ones. */
  hold(x: number, y: number, z: number, vx = 0, vz = 0) {
    this.woods?.hold(x, y, z, vx, vz); if (vx * vx + vz * vz > 300) for (const s of [1, 1.7, 2.4]) this.ask(0, Math.floor((x + vx * s + this.reach) / CELLS), Math.floor((z + vz * s + this.reach) / CELLS)) // whoever is fast finds it worked out
    const R = this.reach, now = this.g.clock.tick, n = (1 << this.top) - 1, a = (v: number) => clamp(Math.floor((v + R) / CELLS), 0, n), x0 = a(x - REACH + Math.min(0, vx * 0.25)), x1 = a(x + REACH + Math.max(0, vx * 0.25)), z0 = a(z - REACH + Math.min(0, vz * 0.25)), z1 = a(z + REACH + Math.max(0, vz * 0.25))
    for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) { const key = this.key(0, i, j), c = this.solid.get(key); if (c) c.used = now; else this.solid.set(key, { body: this.block(this.piece(0, i, j)), used: now }) }
  }
  /** @internal Lets go of the ground on which nobody has moved for a while. */
  rest() { this.woods?.rest(); const now = this.g.clock.tick; if (now % 60) return; for (const [k, c] of this.solid) if (now - c.used > REST) { this.g.physics.leave(c.body); this.solid.delete(k) } }
  /** The triangles of a piece and of one row around it, so that nothing that rolls from piece to piece meets a rim. */
  private block(t: Tile) {
    const { physics: { R, world, brief } } = this.g, n = CELLS + 2, H = new Float32Array((n + 1) * (n + 1)); for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) H[j + i * (n + 1)] = t.h[(j + PAD - 1) * SIDE + i + PAD - 1]
    // Moved aside by less than a tenth of a millimetre: see Terrain.collide().
    const c = world.createCollider(R.ColliderDesc.heightfield(n, n, H, { x: n, y: 1, z: n }, R.HeightFieldFlags.FIX_INTERNAL_EDGES).setTranslation(t.x + CELLS / 2 + 0.000087, 0, t.z + CELLS / 2 + 0.000059).setCollisionGroups(GROUPS.land).setFriction(0.8)); brief.add(c.handle); return c
  }
  /** @internal All that has grown there and is solid. */ trunks(x0: number, z0: number, x1: number, z1: number, fn: (x: number, y: number, z: number, r: number, h: number) => void) { this.woods?.trunks(x0, z0, x1, z1, fn) }
  /** From now on physics asks this land. */
  collide() { this.g.physics.land = this; this.g.physics.dirty = true }
  finish() { if (this.g.physics.land !== this) this.collide() }
  /** Water that lay at one height lies at another now. Land that is lower, but where it does not reach, stays dry to the eye. */
  soak(x0: number, z0: number, x1: number, z1: number, was: number | ((x: number, z: number, sea: number) => boolean), now: number, reaches: (x: number, z: number) => boolean) {
    const old = typeof was === 'number' ? Math.fround(was) : 0; this.stamp([Math.max(-1e6, x0), Math.max(-1e6, z0), Math.min(1e6, x1), Math.min(1e6, z1)], (t) => t.each(x0, z0, x1, z1, (k, x, z) => { if (typeof was === 'number' ? t.sea[k] === old : was(x, z, t.sea[k])) t.sea[k] = t.h[k] < now && !reaches(x, z) ? -1000 : now }))
  }

  // ---- the picture ----
  build(material: Material) { return this.sheets.build(material) }
  /** @internal ms: so long it may work on what is missing */
  frame(eyes: Vector3[], fine: number, ms?: number) { this.sheets.frame(eyes, fine, ms) }
  dispose() { this.sheets.dispose(); this.tiles.clear() }
}
/** Height within a piece, metres of its own squares from its corner. */
function inside(t: Tile, u: number, v: number) { const i = Math.min(CELLS + PAD - 1, Math.floor(u)), j = Math.min(CELLS + PAD - 1, Math.floor(v)), a = u - i, b = v - j, k = (j + PAD) * SIDE + i + PAD, h = t.h; return a + b < 1 ? h[k] + a * (h[k + 1] - h[k]) + b * (h[k + SIDE] - h[k]) : h[k + SIDE + 1] + (1 - a) * (h[k + SIDE] - h[k + SIDE + 1]) + (1 - b) * (h[k + 1] - h[k + SIDE + 1]) }
/** Heights are rounded, so every machine agrees on them to the last bit. */
function round(t: Tile) { const h = t.h; for (let k = 0; k < h.length; k++) h[k] = snap(h[k]) }
/** What the card wants to know of the slopes of a piece, for its points from rim to rim: which way they face, how sunken they lie, and how high the water beside them stands. */
export function slopes(t: Tile, out: Uint16Array) {
  const { h, sea, step } = t, half = DataUtils.toHalfFloat; for (let j = 0, o = 0; j <= CELLS; j++) for (let i = 0, k = (j + PAD) * SIDE + PAD; i <= CELLS; i++, k++, o += 4) {
    const y = h[k], gx = (h[k + 1] - h[k - 1]) / (2 * step), gz = (h[k + SIDE] - h[k - SIDE]) / (2 * step), q = 1 / Math.sqrt(1 + gx * gx + gz * gz), curve = (h[k - 2] + h[k + 2] + h[k - 2 * SIDE] + h[k + 2 * SIDE]) * 0.25 - y
    out[o] = half(-gx * q); out[o + 1] = half(-gz * q); out[o + 2] = half(clamp(curve / step * 1.1, -1, 1)); out[o + 3] = half(sea[k])
  } return out
}
