// Presses prints into the ground for the picture. The ground near the eyes is cut into tiles of 80 cm, and only those with a print in them have a field: at each of its places how deep it lies within the outline of a sole, a paw or a
// tyre, or how far outside of it. The largest value wins, so prints on prints are one trampled place, and it does not matter in which order they are pressed. All of it comes from the list of the rules (prints.ts): what is wiped there goes here
// too, and what was forgotten, because nobody was near, is pressed again when somebody comes.
import { Color, Vector3 } from 'three'
import type { Entity } from '../../core/entity'
import { COVER, LEAF } from '../../gpu/book'
import type { Prints } from '../prints'
import { ALL, DRIES, PRINT_KINDS, RINGS, SOILS, WET } from './kinds'
import { AROUND, FIRST, HEAD, ROW, ROWS, SIDE, TILE, WIDE } from './wgsl'

/** Metres of a place in a tile, and those over which the field goes from the outline to its end: within it, and around it, where the ground is churned up and grass lies flat. */ const CELL = TILE / SIDE, SOFT = 0.05, WIDER = 0.35
/** From so near on prints are pressed; so many tiles there may be; and so many prints are pressed for one picture, for whoever comes to a trampled place all at once. */ const REACH: Record<string, number> = { low: 26, medium: 38, high: 46, ultra: 60 }, MOST: Record<string, number> = { low: 360, medium: 750, high: 1400, ultra: 1800 }, EACH = 60
/** Depth in metres, how steep, how high the lip, and how much it shines; the colour of the floor, or that of the light, and how rough it is (0: as before). A trail has to be made out by whoever walks beside it, through grass and by the light of the moon. */
const HOW: Record<string, number[]> = { snow: [0.13, 0.32, 0.016, 0, 0.5, 0.64, 0.9, 0], ash: [0.08, 0.4, 0.012, 0, 0.36, 0.35, 0.36, 0], sand: [0.055, 0.5, 0.016, 0, 0.56, 0.5, 0.45, 0], mud: [0.06, 0.36, 0.016, 0, 0.42, 0.4, 0.38, 0.3], dust: [0.035, 0.45, 0.006, 0, 0.44, 0.38, 0.33, 0], rot: [0.04, 0.36, 0.01, 1.1, 0.6, 0.2, 1, 0] }
/** The field between two prints of somebody, and the metres over which it goes to nothing at its sides. */ const SCUFF = 0.17, SCUFFED = 0.2
/** In deep and loose ground a print is wider than the foot. */ const GROWS: Record<string, number> = { snow: 1.6, ash: 1.5, sand: 1.35, mud: 1.2, dust: 1.4, rot: 1.45 }
interface Tile { x: number; z: number; y: number; soil: number; /** When something was pressed into it last. */ at: number; /** How far the ground had filled up when its field was written. */ since: number; leaf: number; field: Uint8Array; stale: boolean; slot: number }
/** Where a wheel or a runner touches the ground, from the middle of what rides on it, and half its width. */ interface Wheel { x: number; z: number; half: number }
const K = Object.fromEntries(PRINT_KINDS.map((k, i) => [k, i])) as Record<(typeof PRINT_KINDS)[number], number>, _p = new Vector3(), _c = new Color()

const oval = (u: number, v: number, a: number, b: number) => { const x = u / a, y = v / b; return (1 - Math.sqrt(x * x + y * y)) * (a < b ? a : b) }
/** A stroke with round ends from one place to another. */
const bar = (u: number, v: number, x0: number, y0: number, x1: number, y1: number, r: number) => { const dx = x1 - x0, dy = y1 - y0; let t = ((u - x0) * dx + (v - y0) * dy) / (dx * dx + dy * dy); t = t < 0 ? 0 : t > 1 ? 1 : t; const a = u - x0 - dx * t, b = v - y0 - dy * t; return r - Math.sqrt(a * a + b * b) }
const max = Math.max, /** One of the ways that soles are worked out for. */ WAY = Math.PI / 32
/** Metres within the outline of a sole, below 0 outside. u to its left, v ahead, L how tall whoever left it is. side: -1 a left foot, 1 a right one. */
function sole(kind: number, u: number, v: number, L: number, side: number): number {
  switch (kind) {
    case K.foot: { const F = 0.18 * L, a = u + side * 0.02 * F; return max(oval(a, v - 0.17 * F, 0.21 * F, 0.33 * F), oval(u, v + 0.33 * F, 0.16 * F, 0.17 * F), Math.min(bar(a, v, 0, -0.25 * F, 0, 0.1 * F, 0.1 * F), 0.3 * SOFT)) }
    case K.paw: { const F = 0.085 * L; return max(oval(u, v + 0.17 * F, 0.3 * F, 0.24 * F), oval(u - 0.14 * F, v - 0.34 * F, 0.115 * F, 0.17 * F), oval(u + 0.14 * F, v - 0.34 * F, 0.115 * F, 0.17 * F), oval(u - 0.37 * F, v - 0.12 * F, 0.11 * F, 0.16 * F), oval(u + 0.37 * F, v - 0.12 * F, 0.11 * F, 0.16 * F)) }
    case K.claw: { const F = 0.17 * L; return max(oval(u, v + 0.12 * F, 0.17 * F, 0.2 * F), bar(u, v, 0, 0, 0, 0.5 * F, 0.065 * F), bar(u, v, 0, -0.05 * F, 0.33 * F, 0.36 * F, 0.06 * F), bar(u, v, 0, -0.05 * F, -0.33 * F, 0.36 * F, 0.06 * F)) }
    case K.hoof: { const F = 0.08 * L; return max(oval(u - 0.17 * F, v, 0.15 * F, 0.42 * F), oval(u + 0.17 * F, v, 0.15 * F, 0.42 * F)) }
    case K.horseshoe: { const F = 0.085 * L, o = oval(u, v, 0.42 * F, 0.48 * F); return max(Math.min(o, 0.13 * F - o, v + 0.32 * F), Math.min(o, 0.15 * SOFT)) }
    case K.web: { const F = 0.11 * L; return max(Math.min(oval(u, v - 0.12 * F, 0.34 * F, 0.36 * F), 0.3 * SOFT), bar(u, v, 0, -0.3 * F, 0, 0.5 * F, 0.05 * F), bar(u, v, 0, -0.3 * F, 0.32 * F, 0.36 * F, 0.05 * F), bar(u, v, 0, -0.3 * F, -0.32 * F, 0.36 * F, 0.05 * F)) }
    case K.bird: { const F = 0.12 * L; return max(bar(u, v, 0, -0.5 * F, 0, 0.5 * F, 0.055 * F), bar(u, v, 0, -0.06 * F, 0.36 * F, 0.32 * F, 0.05 * F), bar(u, v, 0, -0.06 * F, -0.36 * F, 0.32 * F, 0.05 * F)) }
    default: { const r = 0.075 * L; return oval(u, v, r, r * 1.08) }
  }
}
/** The field at so many metres within an outline: a half on it, 1 well within, 0 where nothing is churned up any more. */ const value = (d: number) => d >= SOFT ? 1 : d > 0 ? 0.5 + d / SOFT / 2 : d > -WIDER ? 0.5 * (1 + d / WIDER) ** 2 : 0
/** The same of a strip: u across it, v along it from where it began, half its width. */
function strip(kind: number, u: number, v: number, half: number): number {
  const edge = half - Math.abs(u); if (edge < 0 || kind === K.runner || kind === K.trail) return edge; if (kind === K.belt) return Math.min(edge, Math.abs(((v * 6.5) % 1 + 1) % 1 - 0.5) * 0.11 - 0.008) // plates of a belt
  const a = Math.abs(u) / half, lug = Math.abs((((v + Math.abs(u) * 0.8) * 11) % 1 + 1) % 1 - 0.5) * 0.07 - 0.004; return Math.min(edge, max(a < 0.42 && a > 0.1 ? 0.35 * SOFT : -1, a > 0.5 ? lug : a < 0.1 ? 0.25 * SOFT : -1, 0.12 * SOFT)) // two ribs in the middle, and lugs at the sides
}

export class Stamps {
  private readonly tiles: Tile[] = []; private readonly table: (Tile | undefined)[] = new Array(AROUND * AROUND).fill(undefined); private at = 0; private hand = 0; private begun = false; /** Where those who look stood when it was asked last what of the list is near. */ private stood: Vector3[] = []
  /** What of the list has been pressed: 1 yes, 2 yes and it has gone since, 3 it had to make room for others. */ private readonly done = new Uint8Array(ALL); private wiped = false; /** What rolls, its newest entry, and how far its track is drawn. */ private readonly live = new Map<Entity, { i: number; x: number; z: number }>()
  private readonly shapes = new Map<number, Uint8Array>()
  constructor(private readonly of: Prints) {}
  /** Its place in the list belongs to another print from now on; what is pressed stays. */ lost(i: number) { this.done[i] = 0 }
  /** It is wiped away. */ gone(i: number) { if (this.done[i] === 1) { this.done[i] = 2; this.wiped = true } }
  /** Before every picture. */
  draw() {
    const { of } = this, { g } = of, { render } = g, { gpu } = render; if (g.clock.tick - of.dripped < DRIES * 60) this.wets(); if (!this.begun && (this.ahead(), !this.begun)) return; const { book } = gpu; if (!this.at) this.lay(); if (this.wiped) this.wipe(); const { eyes } = render
    // What is new, and what nobody was near enough to see until now.
    if (this.moved()) for (let i = 0; i < ALL; i++) if (this.done[i] === 3) this.done[i] = 0; let left = g.tool.hold ? Infinity : EACH; const reach = REACH[render.quality.name] ?? 46; for (let i = 0; i < ALL && left > 0; i++) if (of.n[i] && !this.done[i] && of.soil[i] !== WET && eyes.looks(_p.set(of.x[i], of.y[i], of.z[i])) < reach) { this.press(i); left-- }
    this.rolls(); const F = book.floats; for (let s = 0; s < WET; s++) F[FIRST + 1 + s] = of.fill[s]; this.shines(F); book.changed(FIRST, 56); for (const t of this.tiles) if (t.stale) this.send(t); book.send()
  }
  /** A foot breaks the crust of what has rotted, and the light of that region wells up. */
  private shines(F: Float32Array) { const v = this.of.g._veils.find((v) => v._o.soil === 'rot'); if (v) _c.set(v._o.edge[0]).toArray(F, ROWS + SOILS.indexOf('rot') * ROW + 4) }
  /** Wet soles press nothing into the floor. They are marks on it, until they have dried. */
  private wets() {
    const { of } = this, { g } = of; for (let i = 0; i < ALL; i++) if (of.n[i] && of.soil[i] === WET && !this.done[i] && g.render.eyes.looks(_p.set(of.x[i], of.y[i], of.z[i])) < 40) {
      this.done[i] = 1; const sole = of.kind[i] === K.foot || of.kind[i] === K.round, l = of.size[i] * (sole ? 0.246 : 0.15), left = of.left(i); if (left > 0) g.decal?.(sole ? 'foot' : 'paw', [_p.x, _p.y, _p.z], { size: [l * (sole ? 0.85 : 1), l], rot: of.yaw[i], color: '#565b60', seconds: left * DRIES, opacity: 0.9 })
    }
  }
  /** Asked when the land or a region is made: where ground keeps prints from the first picture on all shaders are made with them at once, and not when somebody takes his first step. */
  ahead() { const { of } = this; if (!this.begun && of.on && (of.deep || this.soft())) this.begun = of.g.render.gpu.wants.prints = true }
  private soft() { const { g } = this.of, l = g.land?.def.ground.layers; return g.sky.now.white > 0.3 || g._veils.some((v) => v._o.soil) || !!l && /snow|sand/.test(`${l.a.surface} ${l.b?.surface}`) }
  /** Has somebody gone on to where other prints are near? Else what makes room for others would push these out again, for ever. */
  private moved() { const { at } = this.of.g.render.eyes, { stood } = this; if (at.length === stood.length && at.every((p, i) => p.distanceToSquared(stood[i]) < 100)) return false; this.stood = at.map((p) => p.clone()); return true }
  private lay() {
    const { book } = this.of.g.render.gpu, n = Math.ceil(AROUND * AROUND / LEAF); this.at = book.take(n); book.ints.fill(0, this.at, this.at + n * LEAF); book.changed(this.at, n * LEAF); const F = book.floats; F[FIRST] = this.at; SOILS.forEach((s, i) => { if (HOW[s]) F.set(HOW[s], ROWS + i * ROW) }); book.changed(FIRST, 56)
  }
  /** Presses the i-th of the list. */
  private press(i: number) {
    const { of } = this, kind = of.kind[i], x = of.x[i], z = of.z[i], y = of.y[i], yaw = of.yaw[i], L = of.size[i]; this.done[i] = 1
    if (kind >= K.wheel) { const j = of.foot[i] && kind !== K.trail ? -1 : this.before(i); if (j >= 0) this.roll(of.who[i], kind, L, of.x[j], of.z[j], of.yaw[j], x, z, yaw, (y + of.y[j]) / 2, of.soil[i], of.was[i]); return }
    const soil = of.soil[i], a = this.shape(kind, L * (GROWS[SOILS[soil]] ?? 1), of.foot[i], yaw), wide = Math.sqrt(a.length), h = (wide - 1) / 2, X = Math.floor(x / CELL) - h, Z = Math.floor(z / CELL) - h
    for (let tz = Math.floor((Z - 1) / SIDE); tz * SIDE - 1 <= Z + wide - 1; tz++) for (let tx = Math.floor((X - 1) / SIDE); tx * SIDE - 1 <= X + wide - 1; tx++) {
      const ox = tx * SIDE - 1 - X, oz = tz * SIDE - 1 - Z, i0 = Math.max(0, -ox), i1 = Math.min(WIDE, wide - ox), j0 = Math.max(0, -oz), j1 = Math.min(WIDE, wide - oz); if (i0 >= i1 || j0 >= j1) continue
      const t = this.tile(tx, tz, y, soil), k = this.fresh(t, of.was[i]), { field } = t; for (let j = j0; j < j1; j++) for (let q = j * WIDE + i0, p = (j + oz) * wide + i0 + ox, e = q + i1 - i0; q < e; q++, p++) { const v = a[p] * k; if (v > field[q]) field[q] = v }
    } const j = this.before(i); if (j >= 0) this.went(of.x[j], of.z[j], x, z, 0.07 * L, (y + of.y[j]) / 2, soil, of.was[i])
  }
  /** Where somebody went from one print to the next grass lies flat, and the ground is scuffed: so a trail is a line for whoever stands beside it, and not a row of dots. half: half its width. */
  private went(x0: number, z0: number, x1: number, z1: number, half: number, y: number, soil: number, was: number) {
    const dx = x1 - x0, dz = z1 - z0, d = Math.sqrt(dx * dx + dz * dz); if (d < 0.3) return; const ux = dx / d, uz = dz / d, out = half + SCUFFED
    for (let tz = Math.floor((Math.min(z0, z1) - out) / TILE); tz * TILE <= Math.max(z0, z1) + out; tz++) for (let tx = Math.floor((Math.min(x0, x1) - out) / TILE); tx * TILE <= Math.max(x0, x1) + out; tx++) {
      const mx = (tx + 0.5) * TILE - x0, mz = (tz + 0.5) * TILE - z0; if (Math.abs(mx * uz - mz * ux) > out + TILE * 0.72 || Math.abs(mx * ux + mz * uz - d / 2) > d / 2 + TILE * 0.72) continue
      const X = tx * TILE - CELL / 2 - x0, Z = tz * TILE - CELL / 2 - z0, t = this.tile(tx, tz, y, soil), k = this.fresh(t, was) * 255 * SCUFF, { field } = t
      for (let j = 0; j < WIDE; j++) { // in every row only what lies on the way
        const c = Z + j * CELL; let a = -X, b = SIDE * CELL + 1 - X, i0 = 0, i1 = WIDE - 1; if (Math.abs(uz) > 1e-3) { const m = c * ux / uz, w = out / Math.abs(uz); a = m - w; b = m + w } else if (Math.abs(c) > out) continue
        if (Math.abs(ux) > 1e-3) { const m = (d / 2 - c * uz) / ux, w = d / 2 / Math.abs(ux); a = max(a, m - w); b = Math.min(b, m + w) } else if (c * uz < 0 || c * uz > d) continue
        i0 = max(i0, Math.ceil((a - X) / CELL)); i1 = Math.min(i1, Math.floor((b - X) / CELL)); for (let i = i0, q = j * WIDE + i0; i <= i1; i++, q++) { const e = Math.abs((X + i * CELL) * uz - c * ux) - half, v = e <= 0 ? k : e < SCUFFED ? k * (1 - e / SCUFFED) : 0; if (v > field[q]) field[q] = v }
      }
    }
  }
  /** The field of one sole, a square of places with it in the middle: worked out once for each kind, size, foot and one of 64 ways, for a crowd takes hundreds of steps in a second. */
  private shape(kind: number, L: number, foot: number, yaw: number): Uint8Array {
    const way = ((Math.round(yaw / WAY) % 64) + 64) % 64, tall = Math.round(L * 20), key = kind + foot * 16 + way * 32 + tall * 2048, had = this.shapes.get(key); if (had) return had
    const s = Math.sin(way * WAY), c = Math.cos(way * WAY), size = tall / 20, h = Math.ceil((0.12 * size + WIDER) / CELL), wide = h * 2 + 1, a = new Uint8Array(wide * wide), weight = Math.min(1, 0.45 + 0.35 * size), side = foot ? 1 : -1
    for (let j = 0, q = 0; j < wide; j++) for (let i = 0; i < wide; i++, q++) { const x = (i - h) * CELL, z = (j - h) * CELL, d = sole(kind, x * c - z * s, x * s + z * c, size, side); a[q] = value(d > 0 ? d * weight : d) * 255 } if (this.shapes.size > 600) this.shapes.clear(); this.shapes.set(key, a); return a
  }
  /** The entry of the same thing before this one, if it went on from there. */
  private before(i: number) { const { of } = this, [from, room] = RINGS.find(([a, n]) => i < a + n)!; let best = -1; for (let j = from; j < from + room; j++) if (of.n[j] && of.n[j] < of.n[i] && of.who[j] === of.who[i] && of.kind[j] === of.kind[i] && (best < 0 || of.n[j] > of.n[best])) best = j; return best >= 0 && (of.x[best] - of.x[i]) ** 2 + (of.z[best] - of.z[i]) ** 2 < 9 ? best : -1 }
  /** From the last entry of whatever rolls to where it is now, so that its track ends at its wheels. */
  private rolls() {
    const { of, live } = this, [from, room] = RINGS[2]; for (const l of live.values()) l.i = -1
    for (let i = from; i < from + room; i++) { const e = of.who[i]; if (!of.n[i] || !e?.alive || !this.done[i]) continue; const l = live.get(e); if (!l) live.set(e, { i, x: of.x[i], z: of.z[i] }); else if (l.i < 0 || of.n[i] > of.n[l.i]) l.i = i }
    for (const [e, l] of live) { const { i } = l; if (i < 0) { live.delete(e); continue } const p = e.pos, d = (p.x - of.x[i]) ** 2 + (p.z - of.z[i]) ** 2; if (d < 0.0016 || d > 4 || (p.x - l.x) ** 2 + (p.z - l.z) ** 2 < 0.0016 || !of._rolling(e)) continue; l.x = p.x; l.z = p.z; this.roll(e, of.kind[i], of.size[i], of.x[i], of.z[i], of.yaw[i], p.x, p.z, e.yaw, p.y, of.soil[i], of.was[i]) }
  }
  /** All wheels of something from one place to the next. */
  private roll(e: Entity | undefined, kind: number, wide: number, x0: number, z0: number, yaw0: number, x1: number, z1: number, yaw1: number, y: number, soil: number, was: number) {
    const c0 = Math.cos(yaw0), s0 = Math.sin(yaw0), c1 = Math.cos(yaw1), s1 = Math.sin(yaw1); for (const w of wheelsOf(e, kind, wide)) {
      const ax = x0 + w.x * c0 + w.z * s0, az = z0 - w.x * s0 + w.z * c0, bx = x1 + w.x * c1 + w.z * s1, bz = z1 - w.x * s1 + w.z * c1, dx = bx - ax, dz = bz - az, d = Math.sqrt(dx * dx + dz * dz); if (d < 0.01) continue; const ux = dx / d, uz = dz / d, from = ax * ux + az * uz
      this.over((ax + bx) / 2, (az + bz) / 2, d / 2 + w.half + WIDER, y, soil, was, (X, Z) => { const qx = X - ax, qz = Z - az, v = qx * ux + qz * uz; if (v < -0.03 || v > d + 0.03) return -1; return strip(kind, qx * uz - qz * ux, v + from, w.half) })
    }
  }
  /** Writes a shape into all tiles within r of a place, unless what is there lies deeper. */
  private over(x: number, z: number, r: number, y: number, soil: number, was: number, shape: (x: number, z: number) => number) {
    for (let tz = Math.floor((z - r - CELL) / TILE); tz * TILE - CELL <= z + r; tz++) for (let tx = Math.floor((x - r - CELL) / TILE); tx * TILE - CELL <= x + r; tx++) {
      const X = tx * TILE - CELL / 2, Z = tz * TILE - CELL / 2, i0 = Math.max(0, Math.floor((x - r - X) / CELL)), i1 = Math.min(WIDE - 1, Math.ceil((x + r - X) / CELL)), j0 = Math.max(0, Math.floor((z - r - Z) / CELL)), j1 = Math.min(WIDE - 1, Math.ceil((z + r - Z) / CELL)); if (i0 > i1 || j0 > j1) continue
      const t = this.tile(tx, tz, y, soil), k = this.fresh(t, was) * 255, { field } = t; for (let j = j0; j <= j1; j++) for (let i = i0, q = j * WIDE + i0; i <= i1; i++, q++) { const v = value(shape(X + i * CELL, Z + j * CELL)) * k; if (v > field[q]) field[q] = v }
    }
  }
  /** It is pressed into now. Gives back how much of a print is left that was made when its ground had filled up so far. */
  private fresh(t: Tile, was: number) { if (was - t.since > 0.02) this.settle(t, this.of.fill[t.soil]); t.stale = true; t.at = this.of.g.time; return Math.min(1, 2 ** (was - t.since)) }
  /** Writes into its field how far it has filled up. */
  private settle(t: Tile, now: number) { const k = 2 ** (t.since - now), { field } = t; for (let q = 0; q < field.length; q++) field[q] *= k; t.since = now }
  private tile(x: number, z: number, y: number, soil: number): Tile {
    const now = this.of.fill[soil], slot = (x & AROUND - 1) + (z & AROUND - 1) * AROUND, was = this.table[slot]; if (was && was.x === x && was.z === z && Math.abs(was.y - y) < 1) { if (was.soil !== soil) { this.settle(was, this.of.fill[was.soil]); was.soil = soil; was.since = now } return was }
    const { g } = this.of, { book } = g.render.gpu; let t: Tile; if (was) { this.forget(was); t = was } else if (this.tiles.length >= (MOST[g.render.quality.name] ?? 900)) {
      // Of some that come round in turn the farthest makes room, and rather an old one.
      let far = -1, best = this.tiles[0]; for (let k = 0; k < 20; k++) { const o = this.tiles[this.hand = (this.hand + 1) % this.tiles.length], d = g.render.eyes.looks(_p.set((o.x + 0.5) * TILE, o.y, (o.z + 0.5) * TILE)) + (g.time - o.at) * 0.4; if (d > far) { far = d; best = o } } this.forget(best); t = best; this.table[t.slot] = undefined; this.point(t.slot, 0)
    } else { t = { x, z, y, soil, at: 0, since: now, leaf: book.take(), field: new Uint8Array(WIDE * WIDE), stale: true, slot }; this.tiles.push(t) }
    t.x = x; t.z = z; t.y = y; t.soil = soil; t.since = now; t.slot = slot; t.field.fill(0); this.table[slot] = t; this.point(slot, 1 + (t.leaf - COVER) / LEAF); return t
  }
  /** What stood in it is no longer pressed, and may be again when somebody comes near. */
  private forget(t: Tile) { for (let i = 0; i < ALL; i++) if (this.done[i] === 1 && this.touches(t, i)) this.done[i] = 3 }
  /** May something of a print lie in a tile? Of those on foot also the way from the one before it. */
  private touches(t: Tile, i: number) { const { of } = this, r = TILE / 2 + (i < RINGS[2][0] ? 3.3 : 1.95); return Math.abs(of.x[i] - (t.x + 0.5) * TILE) < r && Math.abs(of.z[i] - (t.z + 0.5) * TILE) < r }
  /** Tiles in which something was wiped are pressed anew, without it. */
  private wipe() {
    this.wiped = false; const { of, done } = this, went: number[] = []; for (let i = 0; i < ALL; i++) if (done[i] === 2) { went.push(i); done[i] = 0 } const anew = this.tiles.filter((t) => went.some((i) => this.touches(t, i)))
    for (const t of anew) { t.field.fill(0); t.since = of.fill[t.soil]; t.stale = true } for (let i = 0; i < ALL; i++) if (done[i] === 1 && anew.some((t) => this.touches(t, i))) this.press(i)
  }
  private point(slot: number, to: number) { const { book } = this.of.g.render.gpu; book.ints[this.at + slot] = to; book.changed(this.at + slot, 1) }
  private send(t: Tile) { const { book } = this.of.g.render.gpu, { floats: F, ints: I } = book, { leaf, field: a } = t; t.stale = false; F[leaf] = t.x; F[leaf + 1] = t.z; F[leaf + 2] = t.y; I[leaf + 3] = t.soil; F[leaf + 4] = t.since; for (let w = leaf + HEAD, q = 0; q < a.length; w++, q += 3) I[w] = a[q] | a[q + 1] << 8 | a[q + 2] << 16; book.changed(leaf, HEAD + a.length / 3) }
  end() { this.live.clear(); this.tiles.length = 0; this.table.fill(undefined); this.done.fill(0); this.at = this.hand = 0; this.stood = []; this.begun = this.wiped = false; const { gpu } = this.of.g.render; if (gpu.wants.prints) { gpu.wants.prints = false; gpu.book.clear() } }
}
/** Where whatever rolls touches the ground: its own wheels if it is still there, else two lines so far apart. */
const known = new WeakMap<object, Wheel[]>()
function wheelsOf(e: Entity | undefined, kind: number, wide: number): Wheel[] {
  let l = e && known.get(e); if (l) return l; const v = e as { rig?: { wheels: { x: number; z: number; r: number }[] }; scale?: { x: number }; kind?: string } | undefined, k = v?.scale?.x ?? 1
  l = kind === K.wheel && v?.rig?.wheels.length ? v.rig.wheels.map((w) => ({ x: w.x * k, z: w.z * k, half: Math.max(0.03, w.r * (v.kind === 'bike' ? 0.22 : 0.4)) * k })) : kind === K.trail ? [{ x: 0, z: 0, half: 0.09 * wide }] : [1, -1].map((s) => ({ x: s * wide / 2, z: 0, half: kind === K.belt ? 0.24 * k : Math.min(kind === K.runner ? 0.045 : 0.1, 0.11 * wide) })); if (e) known.set(e, l); return l
}
