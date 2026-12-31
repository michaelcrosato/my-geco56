// Who presses the water, where it is open, and what that does to whatever floats. Boats, swimmers, crates, stones and shots do it by themselves. The waves are worked out in waves.ts, their picture is in ripples.ts.
import { Quaternion, Vector3 } from 'three'
import type { Game } from '../game'
import type { Entity } from '../core/entity'
import { fail } from '../core/errors'
import { Rng, clamp } from '../core/math'
import { GROUPS, type Body } from '../physics/physics'
import type { Water } from './water'
import { CELL, DT, EVERY, SIDE, TILE, Waves, type Tile } from './waves'

/** How far from those who play there are waves, in metres. */
export const RANGE = 88
/** Seconds until the water has answered to what presses it now: a hull presses where it will be then, or its waves would lag behind it. */
const AHEAD = (EVERY + 1) / 60
/** Metres of water in which waves run freely. In less they are slower, and at the rim they run out. */
const FREE = 1.3
/** Something that holds the water down for a while. */
interface Hold { x: number; z: number; r: number; depth: number; foam: number; /** Moments left. */ n: number }
/** A blow on the water, for whatever floats around it: how far that is felt, how fast it throws what is close, and how many steps ago it was. */
interface Blow { x: number; z: number; reach: number; speed: number; age: number }
/** Metres per second that something floating gets of a blow, for each metre that the water is pressed down. */
const THROWS = 5
/** Steps for which nothing is drawn into the hollow that a blow has left. */
export const LASTS = 42
/** Half the size of a body, along its own axes, and where its middle is. */
interface Girth { half: Vector3; mid: Vector3; /** Half as wide as it is on the whole, seen from above. */ r: number; /** It is as round as a ball. */ ball: boolean }

const flat = (x: number, z: number) => Math.sqrt(x * x + z * z) // hypot may be rounded in other ways elsewhere
const girths = new WeakMap<Body, Girth>(), _a = new Vector3(), _b = new Vector3(), _v = new Vector3(), _q = new Quaternion()
/** Which way something faces along x and z, without a sine that every browser rounds as it likes. */
const headOf = ({ quat: q }: Entity): [number, number] => { const s = 2 * (q.x * q.z + q.w * q.y), c = 1 - 2 * (q.x * q.x + q.y * q.y), l = Math.sqrt(s * s + c * c) || 1; return [s / l, c / l] }
/** How deep a hull is built below its waterline, in metres. Never measured on what is drawn: that is another one on every machine. */
const keelOf = (e: { keel?: number; mid?: Vector3; half?: Vector3 }) => clamp(e.keel ?? e.half!.y - e.mid!.y, 0.05, 2)
/** Every corner of what a body is made of, along its own axes. */
export function corners(b: Body, fn: (at: Vector3) => void) {
  const at = b.rb.translation(), q = b.rb.rotation(); for (const c of b.colliders) {
    const s = c.shape as { halfExtents?: { x: number; y: number; z: number }; borderRadius?: number; radius?: number; halfHeight?: number; vertices?: Float32Array }, p = c.translation(), rim = s.borderRadius ?? 0
    // Where the piece lies on the body: turned back by the way the body is turned.
    _a.set(p.x - at.x, p.y - at.y, p.z - at.z).applyQuaternion(_q.set(-q.x, -q.y, -q.z, q.w)); if (s.vertices) { for (let i = 0; i < s.vertices.length; i += 3) fn(_b.set(s.vertices[i], s.vertices[i + 1], s.vertices[i + 2]).add(_a)); continue }
    const x = s.halfExtents ? s.halfExtents.x + rim : s.radius ?? 0.3, z = s.halfExtents ? s.halfExtents.z + rim : x, y = s.halfExtents ? s.halfExtents.y + rim : (s.halfHeight ?? 0) + (s.halfHeight === undefined || s.radius === undefined ? x : 0); for (let i = 0; i < 8; i++) fn(_b.set(i & 1 ? x : -x, i & 2 ? y : -y, i & 4 ? z : -z).add(_a))
  }
}
/** How large a body is, from its shapes. */
export function girthOf(b: Body): Girth {
  let g = girths.get(b); if (g) return g; const lo = new Vector3(1e9, 1e9, 1e9), hi = new Vector3(-1e9, -1e9, -1e9), one = b.colliders[0]?.shape as { radius?: number; halfHeight?: number } | undefined; corners(b, (v) => { lo.min(v); hi.max(v) })
  const half = new Vector3().subVectors(hi, lo).multiplyScalar(0.5), by = [half.x, half.y, half.z].sort((x, y) => y - x); g = { half, mid: new Vector3().addVectors(hi, lo).multiplyScalar(0.5), r: Math.sqrt(by[0] * by[1]), ball: b.colliders.length === 1 && one!.radius !== undefined && one!.halfHeight === undefined }; girths.set(b, g); return g
}

export class Wakes {
  readonly waves: Waves; private holds: Hold[] = []; /** @internal The oldest first. */ readonly blows: Blow[] = []; /** What has been pressed since the last picture: ripples.ts makes the smallest rings of it. */ readonly fresh: Hold[] = []; /** Steps since the last moment of the waves. */ private n = EVERY - 1; /** @internal Where those who play are. */ who: Vector3[] = []; private next = 0; /** Tiles in which something solid has moved. */ private readonly moved: Tile[] = []; private lies = new WeakMap<Entity, { x: number; y: number; z: number; /** How far the water carries it by now, 0 to 1. */ much: number }>()
  constructor(readonly g: Game, readonly waters: Water[]) { this.waves = new Waves(this.may, this.survey, this.rough, this.far) }
  /** Metres that things have raised the water at a place, or lowered it. What floats there does not count the hole that it presses itself. */
  height(x: number, z: number, /** Gets how steeply the water rises along x and z there, and how fast it rises (y). */ out?: Vector3): number { return this.waves.height(x, z, (this.n + 1) / EVERY, out) }
  /** How far a picture is from the last moment to this one. */ share(alpha: number) { return clamp((this.n + alpha) / EVERY) }
  /** Holds the water down at a place, for so many seconds. */
  hold(x: number, z: number, r: number, depth: number, seconds: number, foam: number) {
    if (![x, z, r, depth].every(Number.isFinite)) fail(`g.water.press() was given ${JSON.stringify({ at: [x, z], r, depth })}.`, 'Example: g.water.press([4, 10], { r: 2, depth: 0.6, foam: 0.5 }).')
    // What is smaller than the cells of the waves is spread over a few of them: as much water, not as deep.
    const wide = Math.max(r, 1) * 1.35, k = r / Math.max(r, 1), deep = clamp(depth * k * k, -3, 3); this.holds.push({ x, z, r: wide, depth: deep, foam, n: Math.max(1, Math.round(seconds * 60 / EVERY)) });
    // Who holds it down for long, step by step, does not strike it every time.
    const on = this.blows.find((b) => b.age < 9 && (b.x - x) ** 2 + (b.z - z) ** 2 < wide * wide * 0.25); if (on) on.age = Math.min(on.age, 1); else if (Math.abs(deep) > 0.05) this.blows.push({ x, z, reach: wide * 2, speed: Math.max(0, deep) * THROWS, age: 0 })
    if (this.fresh.length < 12) this.fresh.push({ x, z, r, depth: Math.abs(depth), foam, n: 0 })
  }
  clear() { this.waves.clear(); this.stood.clear(); this.moved.length = this.holds.length = this.fresh.length = this.blows.length = 0; this.dice = new Rng('wakes'); this.n = EVERY - 1; this.next = this.owed = 0; this.known = NaN }

  /** On every step of the game. */
  tick() {
    const { waves, g } = this, { tiles } = waves; if (++this.n < EVERY) { waves.work(this.n); return } this.n = 0
    this.who = g.players?.filter((p) => !p.bot && p.entity?.alive).map((p) => p.entity!.place) ?? []; if (!this.who.length) this.who = g.players?.filter((p) => p.entity?.alive).map((p) => p.entity!.place) ?? []
    waves.begin(); for (const e of g.entities) if (e.alive && !e.parent && !e.asleep) this.weigh(e)
    for (const w of this.waters) this.boil(w); let k = 0; for (const h of this.holds) { waves.push(h.x, h.z, h.r, h.r, 0, 1, h.depth); if (h.foam > 0) waves.whiten(h.x, h.z, h.r * 0.8, h.foam); if (--h.n > 0) this.holds[k++] = h } this.holds.length = k
    waves.work(0); if (!tiles.length) return // where a gate has moved one looks at once whether the water is open, everywhere else now and then: tides come slowly
    const at = this.moved.findIndex((t) => waves.turn - t.looked > 3 || waves.turn < t.looked) /* a raft that sails there all the time is not looked for in every moment */, t = at < 0 ? undefined : this.moved.splice(at, 1)[0]; if (t && tiles.includes(t)) waves.look(t); else if (waves.turn % 3 === 0 && (this.news(tiles.length) || waves.turn % 24 === 0)) waves.look(tiles[this.next = (this.next + 1) % tiles.length])
  }
  /** Is something solid new, or gone, or has a water risen by a finger's breadth? Then every tile is looked at once more, one after the other. Otherwise that would find what it found before. */
  private news(all: number) { let now = this.g.physics?.built ?? 0; for (const w of this.waters) now += (w.alive ? 1 : 0) + Math.round(w.level * 50) * 1e6; if (now !== this.known) { this.known = now; this.owed = all } if (this.owed <= 0) return false; this.owed--; return true }
  private known = NaN; private owed = 0
  /** Water that comes up quickly is never smooth: here and there near those who play it wells up. */
  private boil(w: Water) {
    const was = this.levels.get(w) ?? w.level, fast = (w.level - was) / DT; this.levels.set(w, w.level); if (!w.alive || fast < 0.06 || w.kind === 'ice') return; const { dice } = this
    for (const p of this.who) for (let i = 0; i < 2; i++) { const a = dice.range(-13, 13), b = dice.range(-13, 13), x = p.x + a, z = p.z + b; if (w.height(x, z) === -Infinity) continue; this.waves.push(x, z, dice.range(1.4, 2.6), dice.range(1.4, 2.6), 0, 1, Math.min(0.9, fast * 1.6) * (dice.chance(0.5) ? 1 : -1)); if (dice.chance(0.5)) this.waves.whiten(x, z, dice.range(0.7, 1.6), Math.min(0.8, fast * 2)) }
  }
  private readonly levels = new WeakMap<Water, number>(); private dice = new Rng('wakes')
  /** A hull half as wide and long as said, sunk so deep, heavy as said. The faster it goes, the shorter it stays over a place, and the harder it has to press to get the water out of its way. */
  private hull(p: Vector3, vx: number, vz: number, [sin, cos]: [number, number], w: number, l: number, sunk: number, heavy: number, much: number, foam: number, bow = 0) {
    const { waves } = this, fast = flat(vx, vz), long = Math.max(l, 0.8), wide = Math.max(w, 0.6), white = clamp((fast - 2) / 11) * foam * much; much *= clamp((fast - 0.4) / 1.6); if (much <= 0) return // whoever only bobs up and down leaves the water alone
    const on = waves.shut(p.x, p.z, p.x + vx * AHEAD, p.z + vz * AHEAD) ? 0 : AHEAD /* not beyond a wall */; waves.push(p.x + vx * on, p.z + vz * on, wide * 2.1, long * 1.5, sin, cos, (sunk + heavy * Math.min(5, fast * fast / (37 * long))) * much, sunk * much)
    if (white > 0) for (let k = 0; k < 3; k++) waves.whiten(p.x - sin * long * 0.9 - vx * DT * k / 3, p.z - cos * long * 0.9 - vz * DT * k / 3, wide * (0.95 + 0.1 * ((waves.turn * 5 + k * 3) % 7) / 7), white)
    const curls = clamp((fast - 3) / 9) * bow; if (curls > 0.05) for (const side of [1, -1]) for (let k = 0; k < 3; k++) { const a = long * (0.99 - 0.18 * k), b = side * wide * (0.12 + 0.36 * k); waves.whiten(p.x + vx * AHEAD + sin * a + cos * b, p.z + vz * AHEAD + cos * a - sin * b, 0.6 + wide * 0.16 * (k + 1), curls * (1.1 - 0.15 * k)) }
  }
  /** What a thing does to the water it lies in. */
  private weigh(e: Entity) {
    const x = e as Entity & { half?: Vector3; mid?: Vector3; keel?: number; mover?: unknown; radius?: number; height?: number; kind?: string; surface?: string; swimming?: boolean }, kind = e.body?.kind, { pos: p } = e, { waves } = this
    const boat = x.half && (x.kind === 'boat' || x.kind === 'hover' || x.surface === 'water'), walks = !boat && x.mover !== undefined; if (!boat && !walks && !e._afloat && kind !== 'dynamic' && kind !== 'kinematic') return
    const top = this.g.water.height(p.x, p.z); if (top === -Infinity) return
    let l = this.lies.get(e); if (!l) this.lies.set(e, l = { x: p.x, y: p.y, z: p.z, much: 0 })
    if (boat) {
      const { half: h } = x, low = p.y - top; if (!h) return; l.much += ((low < 0.6 && low > -h.y * 2 ? 1 : 0) - l.much) * 0.4; if (l.much < 0.05) return; const hovers = x.kind === 'hover'
      this.hull(p, e.vel.x, e.vel.z, headOf(e), h.x, h.z, hovers ? 0.06 : keelOf(x), hovers ? 0.06 : clamp(h.y * 0.35, 0.15, 1.6), l.much, hovers ? 0.5 : 0.95); return
    }
    if (walks) {
      // The place of a person who swims is that of his hips, close under the surface; whoever stands has it at his feet, and so do creatures.
      const tall = x.height ?? 1.7, deep = top - p.y + (x.swimming && 'cues' in x ? 0.5 * tall : 0); if (deep < 0.12 || deep > tall + 0.3) return; const fast = flat(e.vel.x, e.vel.z), r = clamp(x.radius ?? 0.4, 0.3, 3), swims = deep > tall * 0.45; if (fast < 0.3) return
      // Whoever swims lies on it and pushes hardly anything aside. More, and he would ride up and down on waves of his own.
      const depth = x.swimming ? (0.015 + Math.min(0.09, fast * 0.022)) * r / 0.4 : (swims ? 0.05 : 0.03) * r / 0.4 + Math.min(0.3, fast * 0.045) * Math.min(1, r / 0.4); waves.push(p.x, p.z, Math.max(0.85, r * 1.6), Math.max(0.85, r * (swims ? 2.4 : 1.6)), ...headOf(e), depth); if (fast > 1.2) waves.whiten(p.x, p.z, Math.max(0.6, r * 1.3), clamp((fast - 1) * 0.08, 0, 0.2)); return
    }
    // What rides on the water like a ship on rails, moved by the game, leaves a wake as well.
    if (e._afloat) { const { w, l: long, deep, sin, cos, o } = e._afloat, vx = (p.x - l.x) / DT, vz = (p.z - l.z) / DT, fast = flat(vx, vz); l.x = p.x; l.z = p.z; if (!o.drift && fast > 0.5 && fast < 60) this.hull(p, vx, vz, [sin, cos], w / 0.7, long / 0.7, deep, clamp(deep, 0.1, 1.6), 1, 0.95, 0.85); return }
    // Whatever waves carry along leaves none itself: it would ride on its own, ever faster and higher. Only what something else moves through the water presses it.
    const s = e.body ? girthOf(e.body) : undefined; if (!s) return; const h = s.half.y, c = _v.copy(s.mid).applyQuaternion(e.quat).add(p), deep = top - (c.y - h)
    const fast = flat(c.x - l.x, c.z - l.z) / DT, sinks = Math.abs(c.y - l.y) / DT, free = kind === 'dynamic' && !e.tags.has('sinks'), wet = deep > 0.02 && deep < 2 * h + 0.6; l.x = c.x; l.y = c.y; l.z = c.z; if (kind === 'kinematic' && fast + sinks > 0.03) for (let a = -s.r; a <= s.r; a += Math.max(s.r, 1)) for (const [x, z] of [[c.x + a, c.z], [c.x, c.z + a]]) { const t = waves.tile(Math.floor(x / TILE), Math.floor(z / TILE)); if (t && !this.moved.includes(t)) this.moved.push(t) }
    if (wet && fast > 2.5) waves.whiten(c.x, c.z, Math.max(0.6, s.r), clamp((fast - 2) * 0.1, 0, 0.7)); if (free || !wet) return
    const wide = Math.max(1, s.r * 1.4), depth = Math.min(1.2, 0.3 * h * Math.min(6, fast + sinks)) * Math.min(1, s.r * 1.4) ** 2; if (depth > 0.01) waves.push(c.x, c.z, wide, wide, 0, 1, depth)
  }
  /** Waves are only near those who play. Where nobody does, wherever something happens. */
  private may = (x: number, z: number) => { const cx = (x + 0.5) * TILE, cz = (z + 0.5) * TILE; return !this.who.length || this.who.some((p) => (p.x - cx) ** 2 + (p.z - cz) ** 2 < RANGE * RANGE) }

  /** Within 30 m of them everything counts, at the end of the range only what is three times as high. */
  private far = (x: number, z: number) => { if (!this.who.length) return 1; const cx = (x + 0.5) * TILE, cz = (z + 0.5) * TILE; let d = Infinity; for (const p of this.who) d = Math.min(d, (p.x - cx) ** 2 + (p.z - cz) ** 2); return 1 + 2 * clamp((Math.sqrt(d) - 30) / (RANGE - 30)) }
  private rough = (tx: number, tz: number) => { const x = (tx + 0.5) * TILE, z = (tz + 0.5) * TILE; let most = 0; for (const w of this.waters) { const [a, b, c, d] = w.bounds; if (w.alive && x > a && z > b && x < c && z < d) most = Math.max(most, w.look.waves) } return most }
  /** Where the water of a tile is open: 1 where it is deep, less in the shallows, 0 on land and in walls. True if all of it is. */
  private survey = (tx: number, tz: number, open: Float32Array): boolean => {
    const x0 = tx * TILE, z0 = tz * TILE, here = this.waters.filter((w) => { if (!w.alive || w.kind === 'ice') return false; const [a, b, c, d] = w.bounds; return a < x0 + TILE && c > x0 && b < z0 + TILE && d > z0 }), lines = here.map((w) => w.line && nearby(w.line, x0 + TILE / 2, z0 + TILE / 2, TILE * 0.71 + w.wide)); let all = true, least = Infinity, most = -Infinity
    for (let j = 0, k = 0; j < SIDE; j++) for (let i = 0; i < SIDE; i++, k++) {
      const x = x0 + (i + 0.5) * CELL, z = z0 + (j + 0.5) * CELL; let best = 0, level = -Infinity
      for (let n = 0; n < here.length; n++) {
        const w = here[n], [a, b, c, d] = w.bounds; if (x < a || x > c || z < b || z > d) continue; let y = w.level
        if (lines[n]) { const at = across(lines[n]!, x, z); if (at.d > w.wide / 2 || at.steep > 0.12) continue; y = at.y + w.level - w.born } else if (w.round && (x - (a + c) / 2) ** 2 + (z - (b + d) / 2) ** 2 > ((c - a) / 2) ** 2) continue
        const deep = w.terrain ? y - w.terrain.height(x, z) : FREE; if (deep > 0.04 && y > level) { level = y; best = Math.min(1, deep / FREE) }
      }
      open[k] = best; heights[k] = level; if (best < 1) all = false; if (best > 0) { least = Math.min(least, level); most = Math.max(most, level) }
    }
    if (least === Infinity) return false
    // Two waters of different height beside each other do not hear of one another.
    if (most - least > 0.25) for (let k = 0; k < open.length; k++) if (open[k] > 0) { const x = k % SIDE; if (x + 1 < SIDE && open[k + 1] > 0 && Math.abs(heights[k + 1] - heights[k]) > 0.25 || k + SIDE < open.length && open[k + SIDE] > 0 && Math.abs(heights[k + SIDE] - heights[k]) > 0.25) open[k] = 0 }
    return !this.walls(x0, z0, least, most, open) && all
  }
  /** Shuts the cells in which something solid comes through the surface. True if there are any. Only where a large box finds something are smaller ones asked, and only where something is new, gone or elsewhere since that was last done. */
  private walls(x0: number, z0: number, least: number, most: number, open: Float32Array): boolean {
    const { physics: P } = this.g, W = P?.world; if (typeof W?.intersectionWithShape !== 'function') return false /* nothing is solid in this game */; P.flush(); let any = false
    const solid = (c: { handle: number }) => { const e = P.owners.get(c.handle) as (Entity & { half?: Vector3; mover?: unknown }) | undefined; return !e || !e._afloat && !e.half && !e.mover && e.body?.kind !== 'dynamic' }
    const mid = (n: number, y: number, i: number, j: number) => ({ x: x0 + (i + n / 2) * CELL, y: y - 0.05, z: z0 + (j + n / 2) * CELL }), box = (n: number) => { const h = n > 1 ? n * CELL / 2 : 0.2; return new P.R.Cuboid(h, 0.09 + (n > 1 ? (most - least) / 2 : 0), h) }, half = (least + most) / 2
    const rows: number[][] = []; W.intersectionsWithShape(mid(SIDE, half, 0, 0), STILL, box(SIDE), (c) => { const t = c.translation(), q = c.rotation(); rows.push([c.handle, c.shape.type, t.x, t.y, t.z, q.x, q.y, q.z, q.w, reachOf(c.shape as Parameters<typeof reachOf>[0])]); return true }, P.R.QueryFilterFlags.EXCLUDE_SENSORS, SOLID, undefined, undefined, solid)
    const key = x0 / TILE * 65536 + z0 / TILE; if (!rows.length) { this.stood.delete(key); return false } rows.sort((a, b) => a[0] - b[0]); let was = this.stood.get(key), a0 = -Infinity, b0 = -Infinity, a1 = Infinity, b1 = Infinity
    if (was && was.levels.every((y, k) => y === heights[k])) { // from here to there something has changed
      a0 = b0 = Infinity; a1 = b1 = -Infinity; const touch = (r: number[]) => { const far = r[9] + CELL; a0 = Math.min(a0, r[2] - far); a1 = Math.max(a1, r[2] + far); b0 = Math.min(b0, r[4] - far); b1 = Math.max(b1, r[4] + far) }, had = was.rows
      for (let i = 0, j = 0; i < rows.length || j < had.length;) { const r = rows[i], h = had[j]; if (!h || r && r[0] < h[0]) { touch(r); i++ } else if (!r || h[0] < r[0]) { touch(h); j++ } else { if (r.some((x, k) => x !== h[k])) { touch(r); touch(h) } i++; j++ } } was.rows = rows
    } else { if (this.stood.size > 99) this.stood.clear(); this.stood.set(key, was = { rows, levels: heights.slice(), shut: new Uint8Array(SIDE * SIDE).fill(2) }) }
    const { shut } = was, one = (k: number) => { if (open[k] <= 0) { shut[k] = 2; return } if (shut[k] = +!!W.intersectionWithShape(mid(1, heights[k], k % SIDE, Math.floor(k / SIDE)), STILL, box(1), P.R.QueryFilterFlags.EXCLUDE_SENSORS, SOLID, undefined, undefined, solid)) { open[k] = 0; any = true } }
    const ask = (i: number, j: number, n: number) => {
      if (n === 1) return one(j * SIDE + i); const all = (fn: (k: number) => void) => { for (let v = j; v < j + n; v++) for (let u = i; u < i + n; u++) fn(v * SIDE + u) }
      if (x0 + i * CELL > a1 || x0 + (i + n) * CELL < a0 || z0 + j * CELL > b1 || z0 + (j + n) * CELL < b0) return all((k) => { if (shut[k] > 1 || open[k] <= 0) one(k); else if (shut[k]) { open[k] = 0; any = true } })
      if (n < SIDE && !W.intersectionWithShape(mid(n, half, i, j), STILL, box(n), P.R.QueryFilterFlags.EXCLUDE_SENSORS, SOLID, undefined, undefined, solid)) return all((k) => { shut[k] = open[k] > 0 ? 0 : 2 })
      const m = n / 2; ask(i, j, m); ask(i + m, j, m); ask(i, j + m, m); ask(i + m, j + m, m)
    }
    ask(0, 0, SIDE); return any
  }
  /** What stood in the water of a tile when it was last surveyed, one row for each shape, how high the water was in each cell, and which of them that shut: 1, or 2 where it was dry, so that nobody has asked. */ private readonly stood = new Map<number, { rows: number[][]; levels: Float32Array; shut: Uint8Array }>()
}
/** Metres from the middle of a shape to its farthest corner at most; without end where that is not easy to say. */
const reachOf = (s: { halfExtents?: { x: number; y: number; z: number }; borderRadius?: number; radius?: number; halfHeight?: number }) => s.halfExtents ? Math.sqrt(s.halfExtents.x ** 2 + s.halfExtents.y ** 2 + s.halfExtents.z ** 2) + (s.borderRadius ?? 0) : s.radius !== undefined ? s.radius + (s.halfHeight ?? 0) + (s.borderRadius ?? 0) : Infinity
const heights = new Float32Array(SIDE * SIDE), STILL = { x: 0, y: 0, z: 0, w: 1 }
/** Everything solid but landscapes and unseen fences. */ const SOLID = GROUPS.thickQuery

type Points = readonly { x: number; y: number; z: number }[]
/** The pieces of a line that come so close to a place: pairs of points. */
function nearby(line: Points, x: number, z: number, r: number): Points { const out: { x: number; y: number; z: number }[] = []; for (let i = 0; i + 1 < line.length; i++) { const a = line[i], b = line[i + 1], ex = b.x - a.x, ez = b.z - a.z, t = clamp(((x - a.x) * ex + (z - a.z) * ez) / (ex * ex + ez * ez || 1)); if ((a.x + ex * t - x) ** 2 + (a.z + ez * t - z) ** 2 < r * r) out.push(a, b) } return out }
/** How far a place is from such pieces, how high the water stands there, and how steeply it falls. */
function across(l: Points, x: number, z: number) { let best = 1e9, y = 0, steep = 0; for (let i = 0; i < l.length; i += 2) { const a = l[i], b = l[i + 1], ex = b.x - a.x, ez = b.z - a.z, q = ex * ex + ez * ez, t = clamp(((x - a.x) * ex + (z - a.z) * ez) / (q || 1)), d = (a.x + ex * t - x) ** 2 + (a.z + ez * t - z) ** 2; if (d < best) { best = d; y = a.y + (b.y - a.y) * t; steep = Math.abs(b.y - a.y) / Math.sqrt(q || 1) } } return { d: Math.sqrt(best), y, steep } }

export const wakesOf = (g: Game): Wakes => g._wakes ??= new Wakes(g, g.water.all)
declare module '../game' { interface Game { /** @internal What things do to the water of this scene. */ _wakes?: Wakes } }
