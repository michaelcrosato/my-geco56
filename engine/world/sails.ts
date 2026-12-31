// What a ship leaves on the water in the picture alone, beside the waves that it makes by the rules (wakes.ts): spray at its bow once it is fast enough, and a trail of foam as far as one sees. Waves are only near those who
// play, and only before the eye are they laid out finely, but a white line behind whatever sails shows from the shore to the horizon. No rule hears of it.
import { DataTexture, LinearFilter, RepeatWrapping, RGFormat, UnsignedByteType, Vector4 } from 'three'
import type { Game } from '../game'
import { Entity } from '../core/entity'
import type { Sheet } from '../gpu/pictures'
import type { Shader } from '../gpu/shader'
import { effect } from '../render/passes'
import { clamp, fxRng, smooth } from '../core/math'
import { RANGE, type Wakes } from './wakes'

/** Cells along a side of the map of trails, and metres of one. A place in the world always lies on the same cell, so nothing is moved when the eye moves: what is further off than the map is wide lies on it anew. */
const CELLS = 256, CELL = 2.5
/** Cells along a side of a block: only blocks with foam in them are gone through. */
const BLOCK = 16, BLOCKS = CELLS / BLOCK
/** Metres of the square of it that is laid out around those who look, and in what steps that square follows them. */
const SPAN = 480, STEP = 40
/** Seconds until a trail is gone, seconds between two pictures of the map, m/s from which on a bow throws spray. */
const LIFE = 14, EACH = 1 / 15, BOW = 4
/** What is known of a ship: where it was in the last picture and at the last stroke of its trail, how fast it goes, and when it throws spray again. */
interface Ship { x: number; z: number; ax: number; az: number; vx: number; vz: number; due: number }
/** Half as wide and as long as it is, and the way it points. */
interface Hull { w: number; l: number; sin: number; cos: number }
const _h: Hull = { w: 0, l: 0, sin: 0, cos: 1 }

/** Something that sails, if it is that: boats, crafts on the water, whatever the game itself moves about on it. */
function hullOf(e: Entity): Hull | undefined {
  const f = e._afloat, x = e as Entity & { half?: { x: number; z: number }; kind?: string; surface?: string }; if (f) { if (f.o.drift) return; _h.w = f.w / 0.7; _h.l = f.l / 0.7; _h.sin = f.sin; _h.cos = f.cos; return _h }
  if (!x.half || x.kind !== 'boat' && x.surface !== 'water') return; const { quat: q } = e, s = 2 * (q.x * q.z + q.w * q.y), c = 1 - 2 * (q.x * q.x + q.y * q.y), l = Math.hypot(s, c) || 1; _h.w = x.half.x; _h.l = x.half.z; _h.sin = s / l; _h.cos = c / l; return _h
}

export class Sails {
  /** How much foam lies on each cell: all of it, and what lies where there are no waves. */ private readonly foam = [new Float32Array(CELLS * CELLS), new Float32Array(CELLS * CELLS)]; private readonly data = new Uint8Array(CELLS * CELLS * 2); private readonly map: DataTexture; /** In which blocks there is any. */ private readonly some = new Uint8Array(BLOCKS * BLOCKS)
  /** Lays the square before the shaders of water: ripples.ts gives it a layer of the sheet that they read. */ readonly paint: Shader; private readonly ships = new WeakMap<Entity, Ship>(); private live = false; private last?: Sheet; private due = 0; private stale = true; private x = 0; private z = 0; /** Rows of blocks in which something has changed since the card was told, and the blocks with foam that it shows. */ private readonly rows = new Uint8Array(BLOCKS); private readonly told = new Uint8Array(BLOCKS * BLOCKS)
  constructor(readonly g: Game, private readonly wakes: Wakes) {
    const m = this.map = new DataTexture(this.data, CELLS, CELLS, RGFormat, UnsignedByteType); m.magFilter = m.minFilter = LinearFilter; m.wrapS = m.wrapT = RepeatWrapping; m.needsUpdate = true
    this.paint = effect('trails', /* wgsl */`fn paint(uv: vec2f, px: vec2f) -> vec4f { let q = ((uv - 0.5) * m.uAt.z + m.uAt.xy) * ${(1 / (CELLS * CELL)).toFixed(8)}; let e = ${(0.5 / CELLS).toFixed(8)}; var o = vec4f(0); for (var i = 0; i < 4; i++) { o += textureSampleLevel(tTrail, tTrailS, q + (vec2f(f32(i & 1), f32(i >> 1)) - 0.5) * e, 0) * 0.25; } return o; }`, { tTrail: { value: m }, uAt: { value: new Vector4() } })
  }
  /** On every picture. sees: does anybody see a place of the water? sheet has a layer of it painted, or only gives it. box gets the middle of the square, one over its metres, and the number of its layer plus one while there is anything on it. */
  frame(eyes: readonly { x: number; z: number }[], dt: number, sees: (x: number, z: number, r: number) => boolean, sheet: (paint?: Shader) => Sheet, layer: number, box: Vector4) {
    const { g } = this; let x = 0, z = 0; for (const e of eyes) { x += e.x / eyes.length; z += e.z / eyes.length } x = Math.round(x / STEP) * STEP; z = Math.round(z / STEP) * STEP; if (x !== this.x || z !== this.z) { this.x = x; this.z = z; this.stale = true }
    for (const e of g.entities) if (e.alive && !e.parent && e.visible) { const h = hullOf(e); if (h) this.sail(e, h, eyes, dt) }
    if ((this.due -= dt) <= 0 && this.live) { this.fade(EACH - this.due); this.due = EACH } if (!this.live) { box.w = 0; return }
    // Fading trails are laid out anew many times a second, but not while nobody sees any of them: until then all lies as it did, where nobody looks.
    if (!this.stale && box.w === layer + 1 && sheet() === this.last || !this.shown(this.some, x, z, sees) && !(box.w && this.shown(this.told, box.x, box.y, sees))) return
    const { map, rows } = this; for (let b = 0; b < BLOCKS; b++) if (rows[b]) { rows[b] = 0; map.addUpdateRange(b * BLOCK * CELLS * 2, BLOCK * CELLS * 2); map.needsUpdate = true }
    this.stale = false; this.told.set(this.some); this.paint.uniforms.uAt.value.set(x, z, SPAN, 0); this.last = sheet(this.paint); box.set(x, z, 1 / SPAN, layer + 1)
  }
  /** Is one of these blocks before those who look, in the square around a place? */
  private shown(some: Uint8Array, x: number, z: number, sees: (x: number, z: number, r: number) => boolean): boolean {
    const wide = BLOCK * CELL, from = (v: number) => Math.floor((v - SPAN / 2) / wide), n = SPAN / wide; for (let j = from(z), jj = j + n; j <= jj; j++) for (let i = from(x), ii = i + n; i <= ii; i++) if (some[(j & BLOCKS - 1) * BLOCKS + (i & BLOCKS - 1)] && sees((i + 0.5) * wide, (j + 0.5) * wide, wide * 0.71)) return true; return false
  }
  private sail(e: Entity, h: Hull, eyes: readonly { x: number; z: number }[], dt: number) {
    const p = e.drawnAt; let s = this.ships.get(e); if (!s) this.ships.set(e, s = { x: p.x, z: p.z, ax: p.x, az: p.z, vx: 0, vz: 0, due: 0 }); if (dt <= 0) return; const dx = p.x - s.x, dz = p.z - s.z; s.x = p.x; s.z = p.z
    if (dx * dx + dz * dz > 25) { s.ax = p.x; s.az = p.z; s.vx = s.vz = 0; return } /* it was put there */ const k = 1 - Math.exp(-10 * dt); s.vx += (dx / dt - s.vx) * k; s.vz += (dz / dt - s.vz) * k; const fast = Math.hypot(s.vx, s.vz); if (fast < 1.5) { s.ax = p.x; s.az = p.z; return }
    const far = Math.hypot(p.x - s.ax, p.z - s.az), top = this.g.water.height(p.x, p.z); if (Math.abs(p.x - this.x) > SPAN * 0.6 || Math.abs(p.z - this.z) > SPAN * 0.6 || p.y - top > Math.max(1.5, h.w)) { s.ax = p.x; s.az = p.z; return }
    if (far > 1.6) {
      const who = this.wakes.who, near = who.length ? Math.sqrt(Math.min(...who.map((q) => (q.x - p.x) ** 2 + (q.z - p.z) ** 2))) : 0, much = clamp((fast - 1.5) / 7) * 0.95; this.stroke(this.foam[0], s.ax, s.az, p.x, p.z, h, much); const out = smooth(RANGE - 26, RANGE - 8, near); if (out > 0) this.stroke(this.foam[1], s.ax, s.az, p.x, p.z, h, much * out); s.ax = p.x; s.az = p.z; this.live = true
    }
    // The faster and broader, the more water it throws to both sides. Boats that one drives have spray of their own (kit/garage/fx.ts).
    if (!e._afloat || fast < BOW || (s.due -= dt) > 0) return; let d = Infinity; for (const q of eyes) d = Math.min(d, Math.hypot(q.x - p.x, q.z - p.z)); if (d > 70) return; s.due = 0.07; const wide = Math.max(0.3, h.w), size = clamp(wide * 0.4, 0.3, 1.2) * smooth(BOW - 1, BOW + 7, fast)
    for (const side of [1, -1]) { const x = h.cos * side, z = -h.sin * side, back = fxRng.next() * 0.18, a = h.l * (0.99 - back), b = wide * (0.08 + back * 2.2), X = p.x + h.sin * a + x * b, Z = p.z + h.cos * a + z * b; this.g.fx?.('bow', [X, Math.max(top, this.g.water.height(X, Z)) + 0.1, Z], { dir: [x * 0.35 + h.sin, 0.6, z * 0.35 + h.cos], scale: size, sfx: false }) }
  }
  /** Foam from one place to another, behind something so wide. */
  private stroke(F: Float32Array, x0: number, z0: number, x1: number, z1: number, { w, l, sin, cos }: Hull, much: number) {
    const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / CELL * 2), r = Math.max(w, CELL * 0.5) + CELL * 0.6; x0 -= sin * l * 0.7; x1 -= sin * l * 0.7; z0 -= cos * l * 0.7; z1 -= cos * l * 0.7
    for (let k = 1; k <= n; k++) { const x = x0 + (x1 - x0) * k / n, z = z0 + (z1 - z0) * k / n; for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++) for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++) { const d = Math.hypot((i + 0.5) * CELL - x, (j + 0.5) * CELL - z), q = (j & CELLS - 1) * CELLS + (i & CELLS - 1), v = much * clamp((r - d) / (CELL * 0.8)); if (v > F[q]) { F[q] = v; this.some[((j & CELLS - 1) >> 4) * BLOCKS + ((i & CELLS - 1) >> 4)] = 1 } } }
  }
  /** Time goes on for all trails. */
  private fade(dt: number) {
    const { data, some, foam: [A, B] } = this, less = dt / LIFE; let all = false; for (let b = 0; b < some.length; b++) {
      if (!some[b]) continue; let any = 0; const from = ((b / BLOCKS | 0) * CELLS + b % BLOCKS) * BLOCK
      for (let y = 0; y < BLOCK; y++) for (let i = from + y * CELLS, end = i + BLOCK; i < end; i++) { const a = A[i] > less ? A[i] - less : 0, c = B[i] > less ? B[i] - less : 0; A[i] = a; B[i] = c; data[i * 2] = a * 255; data[i * 2 + 1] = c * 255; if (a > 0) any = 1 }
      some[b] = any; this.rows[b / BLOCKS | 0] = 1; all = true
    }
    this.live = all; if (all) this.map.needsUpdate = this.stale = true
  }
  clear() { for (const f of this.foam) f.fill(0); this.data.fill(0); this.some.fill(0); this.told.fill(0); this.live = false; this.stale = true; this.map.clearUpdateRanges(); this.map.needsUpdate = true }
}
