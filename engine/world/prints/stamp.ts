// Presses prints into the ground for the picture. The ground near the eyes is cut into tiles of 80 cm, and only those with a print in them have a field: at each of its places how deep it lies within the outline of a sole, a paw or a
// tyre, or how far outside of it. The largest value wins, so prints on prints are one trampled place, and it does not matter in which order they are pressed. All of it comes from the list of the rules (prints.ts): what is wiped there goes here
// too, and what was forgotten, because nobody was near, is pressed again when somebody comes.
import { Vector3 } from 'three'
import type { Entity } from '../../core/entity'
import { COVER, LEAF } from '../../gpu/book'
import type { Prints } from '../prints'
import { ALL, PRINT_KINDS, RINGS, SOILS } from './kinds'
import { AROUND, FIRST, HEAD, ROW, ROWS, SIDE, TILE, WIDE } from './wgsl'

/** Metres of a place in a tile, and those over which the field goes from the outline to its end: within it, and around it, where the ground is churned up. */ const CELL = TILE / SIDE, SOFT = 0.05, WIDER = 0.15
/** From so near on prints are pressed, and so many tiles there may be. */ const REACH = 46, MOST: Record<string, number> = { low: 240, medium: 500, high: 900, ultra: 1200 }
/** Depth in metres, how steep, how high the lip; the colour of the floor, and how rough it is (0: as before). */
const HOW: Record<string, number[]> = { snow: [0.12, 0.32, 0.014, 0, 0.82, 0.88, 0.97, 0], ash: [0.07, 0.4, 0.01, 0, 0.55, 0.54, 0.54, 0], sand: [0.05, 0.55, 0.014, 0, 0.72, 0.67, 0.61, 0], mud: [0.05, 0.36, 0.016, 0, 0.55, 0.52, 0.5, 0.3], dust: [0.012, 0.5, 0.002, 0, 0.8, 0.78, 0.76, 0] }
/** In deep and loose ground a print is wider than the foot. */ const GROWS: Record<string, number> = { snow: 1.25, ash: 1.15, sand: 1.12 }
interface Tile { x: number; z: number; y: number; soil: number; /** How far the ground had filled up when its field was written. */ since: number; leaf: number; field: Uint8Array; stale: boolean; slot: number }
/** Where a wheel or a runner touches the ground, from the middle of what rides on it, and half its width. */ interface Wheel { x: number; z: number; half: number }
const K = Object.fromEntries(PRINT_KINDS.map((k, i) => [k, i])) as Record<(typeof PRINT_KINDS)[number], number>, WET = SOILS.indexOf('wet'), _p = new Vector3(), NOBODY = {}

const oval = (u: number, v: number, a: number, b: number) => { const x = u / a, y = v / b; return (1 - Math.sqrt(x * x + y * y)) * (a < b ? a : b) }
/** A stroke with round ends from one place to another. */
const bar = (u: number, v: number, x0: number, y0: number, x1: number, y1: number, r: number) => { const dx = x1 - x0, dy = y1 - y0; let t = ((u - x0) * dx + (v - y0) * dy) / (dx * dx + dy * dy); t = t < 0 ? 0 : t > 1 ? 1 : t; const a = u - x0 - dx * t, b = v - y0 - dy * t; return r - Math.sqrt(a * a + b * b) }
const max = Math.max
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
/** The same of a strip: u across it, v along it from where it began, half its width. */
function strip(kind: number, u: number, v: number, half: number): number {
  const edge = half - Math.abs(u); if (edge < 0 || kind === K.runner || kind === K.trail) return edge; if (kind === K.belt) return Math.min(edge, Math.abs(((v * 6.5) % 1 + 1) % 1 - 0.5) * 0.11 - 0.008) // plates of a belt
  const a = Math.abs(u) / half, lug = Math.abs((((v + Math.abs(u) * 0.8) * 11) % 1 + 1) % 1 - 0.5) * 0.07 - 0.004; return Math.min(edge, max(a < 0.42 && a > 0.1 ? 0.35 * SOFT : -1, a > 0.5 ? lug : a < 0.1 ? 0.25 * SOFT : -1, 0.12 * SOFT)) // two ribs in the middle, and lugs at the sides
}

export class Stamps {
  private readonly tiles: Tile[] = []; private readonly table: (Tile | undefined)[] = new Array(AROUND * AROUND).fill(undefined); private at = 0; private hand = 0; private begun = false
  /** What of the list has been pressed: 1 yes, 2 yes and it has gone since. */ private readonly done = new Uint8Array(ALL); private wiped = false; /** What rolls, its newest entry, and how far its track is drawn. */ private readonly live = new Map<Entity, { i: number; x: number; z: number }>()
  constructor(private readonly of: Prints) {}
  /** Its place in the list belongs to another print from now on; what is pressed stays. */ lost(i: number) { this.done[i] = 0 }
  /** It is wiped away. */ gone(i: number) { if (this.done[i] === 1) { this.done[i] = 2; this.wiped = true } }
  /** Before every picture. */
  draw() {
    const { of } = this, { g } = of, { render } = g, { gpu } = render; if (!this.begun) { if (!of.on || !of.last && !this.soft()) return; this.begun = true; gpu.wants.prints = true }
    const { book } = gpu; if (!this.at) this.lay(); if (this.wiped) this.wipe(); const { eyes } = render
    // What is new, and what nobody was near enough to see until now.
    for (let i = 0; i < ALL; i++) if (of.n[i] && !this.done[i] && of.soil[i] !== WET && eyes.near(_p.set(of.x[i], of.y[i], of.z[i])) < REACH) this.press(i)
    this.rolls(); const F = book.floats; for (let s = 0; s < 5; s++) F[FIRST + 1 + s] = of.fill[s]; book.changed(FIRST, 8); for (const t of this.tiles) if (t.stale) this.send(t); book.send()
  }
  /** Is there ground that keeps prints from the first picture on? Then all shaders are made with it at once. */
  private soft() { const { g } = this.of, soil = (g.land as any)?.soil?.def?.ground?.layers; return g.sky.now.white > 0.3 || g._veils.some((v) => v._o.soil) || !!soil && /snow|sand/.test(`${soil.a?.surface} ${soil.b?.surface}`) }
  private lay() {
    const { book } = this.of.g.render.gpu, n = Math.ceil(AROUND * AROUND / LEAF); this.at = book.take(n); book.ints.fill(0, this.at, this.at + n * LEAF); book.changed(this.at, n * LEAF); const F = book.floats; F[FIRST] = this.at; SOILS.forEach((s, i) => { if (HOW[s]) F.set(HOW[s], ROWS + i * ROW) }); book.changed(FIRST, 48)
  }
  /** Presses the i-th of the list. */
  private press(i: number) {
    const { of } = this, kind = of.kind[i], x = of.x[i], z = of.z[i], y = of.y[i], yaw = of.yaw[i]; let L = of.size[i]; this.done[i] = 1
    if (kind >= K.wheel) { const j = this.before(i); if (j >= 0) this.roll(of.who[i], kind, L, of.x[j], of.z[j], of.yaw[j], x, z, yaw, (y + of.y[j]) / 2, of.soil[i], of.was[i]); return }
    const c = Math.cos(yaw), s = Math.sin(yaw), side = of.foot[i] ? 1 : -1, weight = Math.min(1, 0.45 + 0.35 * L); L *= GROWS[SOILS[of.soil[i]]] ?? 1; const r = 0.12 * L + WIDER; this.over(x, z, r, y, of.soil[i], of.was[i], (X, Z) => { const dx = X - x, dz = Z - z, d = sole(kind, dx * c - dz * s, dx * s + dz * c, L, side); return d > 0 ? d * weight : d })
  }
  /** The entry of the same thing before this one, if it went on from there. */
  private before(i: number) { const { of } = this, [from, room] = RINGS.find(([a, n]) => i < a + n)!; let best = -1; for (let j = from; j < from + room; j++) if (of.n[j] && of.n[j] < of.n[i] && of.who[j] === of.who[i] && of.kind[j] === of.kind[i] && (best < 0 || of.n[j] > of.n[best])) best = j; return best >= 0 && (of.x[best] - of.x[i]) ** 2 + (of.z[best] - of.z[i]) ** 2 < 9 ? best : -1 }
  /** From the last entry of whatever rolls to where it is now, so that its track ends at its wheels. */
  private rolls() {
    const { of, live } = this, [from, room] = RINGS[2]; for (const l of live.values()) l.i = -1
    for (let i = from; i < from + room; i++) { const e = of.who[i]; if (!of.n[i] || !e?.alive || !this.done[i]) continue; const l = live.get(e); if (!l) live.set(e, { i, x: of.x[i], z: of.z[i] }); else if (l.i < 0 || of.n[i] > of.n[l.i]) l.i = i }
    for (const [e, l] of live) { const { i } = l; if (i < 0) { live.delete(e); continue } const p = e.pos, d = (p.x - of.x[i]) ** 2 + (p.z - of.z[i]) ** 2; if (d < 0.0016 || d > 4 || (p.x - l.x) ** 2 + (p.z - l.z) ** 2 < 0.0016 || (e as { grounded?: boolean }).grounded === false) continue; l.x = p.x; l.z = p.z; this.roll(e, of.kind[i], of.size[i], of.x[i], of.z[i], of.yaw[i], p.x, p.z, e.yaw, p.y, of.soil[i], of.was[i]) }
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
    const now = this.of.fill[soil]; for (let tz = Math.floor((z - r - CELL) / TILE); tz * TILE - CELL <= z + r; tz++) for (let tx = Math.floor((x - r - CELL) / TILE); tx * TILE - CELL <= x + r; tx++) {
      const X = tx * TILE - CELL / 2, Z = tz * TILE - CELL / 2, i0 = Math.max(0, Math.floor((x - r - X) / CELL)), i1 = Math.min(WIDE - 1, Math.ceil((x + r - X) / CELL)), j0 = Math.max(0, Math.floor((z - r - Z) / CELL)), j1 = Math.min(WIDE - 1, Math.ceil((z + r - Z) / CELL)); if (i0 > i1 || j0 > j1) continue
      const t = this.tile(tx, tz, y, soil, now), { field } = t; if (was - t.since > 0.02) { const k = 2 ** (t.since - now); for (let q = 0; q < field.length; q++) field[q] *= k; t.since = now } const k = Math.min(1, 2 ** (was - t.since)) * 255
      for (let j = j0; j <= j1; j++) for (let i = i0, q = j * WIDE + i0; i <= i1; i++, q++) { const d = shape(X + i * CELL, Z + j * CELL); if (d <= -WIDER) continue; const f = d > SOFT ? 1 : d > 0 ? d / SOFT : d / WIDER; const v = Math.round((f + 1) / 2 * k); if (v > field[q]) field[q] = v } t.stale = true
    }
  }
  private tile(x: number, z: number, y: number, soil: number, now: number): Tile {
    const slot = (x & AROUND - 1) + (z & AROUND - 1) * AROUND, was = this.table[slot]; if (was && was.x === x && was.z === z && Math.abs(was.y - y) < 1) { was.soil = soil; return was }
    const { g } = this.of, { book } = g.render.gpu; let t: Tile; if (was) { this.forget(was); t = was } else if (this.tiles.length >= (MOST[g.render.quality.name] ?? 900)) {
      // The farthest of some that come round in turn makes room.
      let far = -1, best = this.tiles[0]; for (let k = 0; k < 20; k++) { const o = this.tiles[this.hand = (this.hand + 1) % this.tiles.length], d = g.render.eyes.near(_p.set((o.x + 0.5) * TILE, o.y, (o.z + 0.5) * TILE)); if (d > far) { far = d; best = o } } this.forget(best); t = best; this.table[t.slot] = undefined; this.point(t.slot, 0)
    } else { t = { x, z, y, soil, since: now, leaf: book.take(), field: new Uint8Array(WIDE * WIDE), stale: true, slot }; this.tiles.push(t) }
    t.x = x; t.z = z; t.y = y; t.soil = soil; t.since = now; t.slot = slot; t.field.fill(0); this.table[slot] = t; this.point(slot, 1 + (t.leaf - COVER) / LEAF); return t
  }
  /** What stood in it is no longer pressed, and is again when somebody comes near. */
  private forget(t: Tile) { this.within(t, (i) => { if (this.done[i] === 1) this.done[i] = 0 }) }
  private within(t: Tile, what: (i: number) => void) { const { of } = this, x = (t.x + 0.5) * TILE, z = (t.z + 0.5) * TILE; for (let i = 0; i < of.n.length; i++) if (this.done[i]) { const r = TILE / 2 + (i < RINGS[2][0] ? 0.35 : 1.8); if (Math.abs(of.x[i] - x) < r && Math.abs(of.z[i] - z) < r) what(i) } }
  /** Tiles in which something was wiped are pressed anew, without it. */
  private wipe() {
    this.wiped = false; const { of } = this, anew = new Set<Tile>(); for (const t of this.tiles) this.within(t, (i) => { if (this.done[i] === 2) anew.add(t) }); for (let i = 0; i < of.n.length; i++) if (this.done[i] === 2) this.done[i] = 0
    for (const t of anew) { t.field.fill(0); t.since = of.fill[t.soil]; t.stale = true } const again = new Set<number>(); for (const t of anew) this.within(t, (i) => again.add(i)); for (const i of again) this.press(i)
  }
  private point(slot: number, to: number) { const { book } = this.of.g.render.gpu; book.ints[this.at + slot] = to; book.changed(this.at + slot, 1) }
  private send(t: Tile) { const { book } = this.of.g.render.gpu, { floats: F, ints: I } = book, { leaf, field: a } = t; t.stale = false; F[leaf] = t.x; F[leaf + 1] = t.z; F[leaf + 2] = t.y; I[leaf + 3] = t.soil; F[leaf + 4] = t.since; for (let w = leaf + HEAD, q = 0; q < a.length; w++, q += 3) I[w] = a[q] | a[q + 1] << 8 | a[q + 2] << 16; book.changed(leaf, HEAD + a.length / 3) }
  end() { this.live.clear(); this.tiles.length = 0; this.table.fill(undefined); this.done.fill(0); this.at = this.hand = 0; this.begun = this.wiped = false; const { gpu } = this.of.g.render; if (gpu.wants.prints) { gpu.wants.prints = false; gpu.book.clear() } }
}
/** Where whatever rolls touches the ground: its own wheels if it is still there, else two lines so far apart. */
const known = new WeakMap<object, Wheel[]>()
function wheelsOf(e: Entity | undefined, kind: number, wide: number): Wheel[] {
  let l = known.get(e ?? NOBODY); if (l && e) return l; const v = e as { rig?: { wheels: { x: number; z: number; r: number }[] }; scale?: { x: number }; kind?: string } | undefined, k = v?.scale?.x ?? 1
  l = kind === K.wheel && v?.rig?.wheels.length ? v.rig.wheels.map((w) => ({ x: w.x * k, z: w.z * k, half: Math.max(0.03, w.r * (v.kind === 'bike' ? 0.22 : 0.4)) * k })) : kind === K.trail ? [{ x: 0, z: 0, half: 0.09 * wide }] : [1, -1].map((s) => ({ x: s * wide / 2, z: 0, half: kind === K.belt ? 0.24 * k : kind === K.runner ? 0.045 : 0.1 })); if (e) known.set(e, l); return l
}
