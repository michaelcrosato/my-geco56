// What the eye sees of the waves that things make (waves.ts): each eye has a square of water before it, in which their heights, slopes and foam are laid out as finely as its quality allows. Shaders of water read it there.
// It is the same curve through the same cells as the one that carries boats and swimmers, so nothing floats beside what is seen. Close by, better devices add ripples that are too small to carry anything: rings round whoever
// wades, bobs or falls in. While nothing moves in the water all of this rests.
import { DataTexture, HalfFloatType, LinearFilter, RepeatWrapping, RGFormat, Vector2, Vector4 } from 'three'
import type { Game } from '../game'
import { Entity } from '../core/entity'
import type { Sheet } from '../gpu/pictures'
import type { Shader } from '../gpu/shader'
import type { Eye } from '../render/eyes'
import { effect } from '../render/passes'
import { clamp } from '../core/math'
import { face } from '../render/pipeline'
import { Sails } from './sails'
import { wakesOf, type Wakes } from './wakes'
import { CELL, FALL, SIDE, TILE } from './waves'

/** Tiles along a side of the square that an eye is handed, and its cells: a place in the world always lies on the same ones, so nothing is moved when the eye moves. */
const TILES = 8, CELLS = TILES * SIDE
/** Metres of the square in which the waves are laid out. */
const SPAN = (TILES - 1) * TILE
/** What one eye is handed: for every cell its height and its foam, a moment ago in one sheet and now in the other. They take turns, so every moment only one of them is written. */
interface View { cells: [DataTexture, DataTexture]; /** Which of them shows what is now, and in which of its tiles there is anything. */ n: number; some: [Uint8Array, Uint8Array]; /** Which tiles are in it. */ held: string; /** The moment it shows. */ turn: number; full: boolean; /** Lay out the wide square, and the one close by. */ paint: Shader; close: Shader; /** Make the small ripples from what they were, and from those who stir them: one for each step that a picture may take. */ stirs: Shader[]; drops: Vector4[]; fine?: Fine }
/** The small ripples before one eye: two sheets that take turns, each made from the other. */
interface Fine { at: [Sheet, Sheet]; n: number; x: number; z: number; /** Seconds that are due, and seconds since anything stirred them. */ due: number; idle: number; fresh: boolean; was: WeakMap<Entity, Vector4> }
/** So many hulls keep the water out of them, the nearest first. */
const HULLS = 8
/** Points along a side of the small ripples, metres of their square, at most so many who stir them, and at most so many steps of them in one picture. */
const POINTS = 256, NEAR = 36, MOST = 14, STEPS = 3

const bits = new WeakMap<Float32Array, Uint32Array>(), bitsOf = (f: Float32Array) => { let b = bits.get(f); if (!b) bits.set(f, b = new Uint32Array(f.buffer)); return b }
/** The bits of a number as those of one half as long. */
const half = (b: number) => { const m = b & 0x7fffffff; return m < 0x38800000 ? 0 : b >>> 16 & 0x8000 | m - 0x38000000 >>> 13 }

/** What is shown is what carries: without the hole that a hull presses into the water, for the hull fills it. */
const over = (e: Float32Array, sunk: Float32Array) => { for (let i = 0; i < e.length; i++) FULL[i] = e[i] + sunk[i]; return FULL }, FULL = new Float32Array(SIDE * SIDE)

export class Ripples {
  private views: View[] = []; private laid?: Sheet
  /** What the shaders of water read: height, slopes along x and z, foam, which is below 0 within a hull. For each eye a layer for the wide square, and behind it one for what lies close by, ripples and all. */ readonly map = { value: null as Sheet | null, as: 'layers' as const }
  /** For each layer the middle of its square, one over its metres, and 1 where there is anything in it. The ninth is that of the trails behind ships: it says there which layer that is, plus one. */ readonly boxes = { value: Array.from({ length: 9 }, () => new Vector4()) }; private readonly sails: Sails
  /** Who of those who play lies in the water, one after the other: his middle, and how wide he is, 0 after the last. He stays in sight: foam and murk before him thin out (water.ts: sight). */ readonly heads = { value: Array.from({ length: 4 }, () => new Vector4()) }; private readonly lies = new WeakMap<Entity, number>()
  constructor(readonly g: Game, readonly wakes: Wakes) { this.sails = new Sails(g, wakes); this.fit(1); const [v] = this.views; void g.render.pipeline.ahead(g.render.quality.name === 'low' ? [v.paint, this.sails.paint] : [v.paint, v.stirs[0], this.sails.paint], face(this.laid!)) /* its shaders are there before anybody falls in */ }
  /** So many eyes, as fine as the quality wants. */
  private fit(eyes: number) {
    const { gpu, quality } = this.g.render, n = quality.name === 'low' ? 256 : quality.name === 'medium' ? 384 : 512; while (this.views.length < eyes) this.views.push(this.view())
    if (this.laid && this.laid.w === n && this.laid.tex.depthOrArrayLayers >= eyes * 2 + 1) return; if (this.laid) this.laid.dispose()
    this.laid = gpu.pictures.sheet('wakes', n, n, 'rgba16float', { layers: eyes * 2 + 1, dim: '2d-array' }); this.map.value = this.laid
  }
  private view(): View {
    const cells = [0, 1].map(() => { const c = new DataTexture(new Uint16Array(CELLS * CELLS * 2), CELLS, CELLS, RGFormat, HalfFloatType); c.magFilter = c.minFilter = LinearFilter; c.wrapS = c.wrapT = RepeatWrapping; c.needsUpdate = true; return c }) as View['cells']
    const drops = Array.from({ length: MOST }, () => new Vector4()), lays = () => effect('wakes', LAY, { tWas: { value: cells[1] }, tNow: { value: cells[0] }, uAt: { value: new Vector4() }, uWide: { value: 1 }, /** Hulls: where they are and which way they point; half as wide and long as they are, and 1. */ uHull: { value: Array.from({ length: HULLS * 2 }, () => new Vector4()) }, tFine: { value: null }, /** The middle of the small ripples, one over the metres of their square, and 1 while there are any. */ uFine: { value: new Vector4() } })
    return { cells, n: 0, some: [new Uint8Array(TILES * TILES), new Uint8Array(TILES * TILES)], held: '', turn: -1, full: false, drops, stirs: Array.from({ length: STEPS }, () => effect('ripples', RIPPLES, { tWas: { value: null }, uDrop: { value: drops }, uShift: { value: new Vector2() }, uMid: { value: new Vector4() } })), paint: lays(), close: lays() }
  }
  /** Who lies in the water with something of himself below it that is open above: there no water is drawn, or it would stand in every boat. */
  private hulls(to: Vector4[], x: number, z: number) {
    const { g } = this, near: [number, Entity, number, number][] = []; for (const h of to) h.w = 0
    for (const e of g.entities) {
      const f = e._afloat; if (!f || !e.alive || !e.visible) continue; const p = e.drawnAt, d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d > (SPAN / 2) ** 2 || p.y - f.up - g.water.height(p.x, p.z) > 0.12 /* a wave has left it hanging in the air */) continue; near.push([d, e, f.w * 1.08, f.l * 1.08])
    }
    near.sort((a, b) => a[0] - b[0]).slice(0, HULLS).forEach(([, e, w, l], i) => { to[i * 2].set(e.drawnAt.x, e.drawnAt.z, e._afloat!.sin, e._afloat!.cos); to[i * 2 + 1].set(w, l, 0, 1) })
  }
  /** Moves the small ripples before an eye on, and has whoever is in the water stir them. True once it has seen what was pressed. seen: does this eye see any of that? Else they go on by several steps at a time. */
  private ripple(v: View, { three: cam, rig }: Eye, far: number, dt: number, seen: boolean): boolean {
    const { g } = this, { pipeline, gpu, quality } = g.render; if (quality.name === 'low') { if (v.fine) { for (const s of v.fine.at) s.dispose(); v.fine = undefined } return true }
    v.fine ??= { at: [0, 1].map(() => gpu.pictures.sheet('ripples', POINTS, POINTS, 'rgba16float')) as [Sheet, Sheet], n: 0, x: 0, z: 0, due: 0, idle: 9, fresh: true, was: new WeakMap() }
    const f = v.fine, step = NEAR / POINTS, who = rig?.target, on = who instanceof Entity ? who.drawnAt : undefined, e = cam.matrixWorld.elements, flat = Math.hypot(e[8], e[10]) || 1, x = Math.round((on?.x ?? cam.position.x - e[8] / flat * far) / step) * step, z = Math.round((on?.z ?? cam.position.z - e[10] / flat * far) / step) * step; f.due = Math.min(f.due + dt, STEPS / 60); let n = 0
    if (f.due < (seen ? 1 : STEPS - 0.1) / 60) return false; const { drops } = v; for (const d of drops) d.w = 0
    for (const h of this.wakes.fresh) if (n < MOST) drops[n++].set(h.x, h.z, clamp(0.12 + h.r * 0.15, 0.18, 0.6), Math.min(4, 1.2 + h.depth * 3))
    for (const q of g.entities) {
      if (n >= MOST) break; const b = q.body?.kind; if (!q.alive || q.parent || !(b === 'dynamic' || b === 'kinematic' || q._afloat || 'mover' in q)) continue; const p = q.drawnAt; if (Math.abs(p.x - x) > NEAR * 0.46 || Math.abs(p.z - z) > NEAR * 0.46) continue
      const top = g.water.height(p.x, p.z), r = Math.min(1, Math.max(0.24, ((q as { radius?: number }).radius ?? 0.45) * 0.6)), tall = (q as { height?: number }).height ?? r * 3, w = f.was.get(q); if (top === -Infinity || p.y > top + 0.3 || p.y + tall < top - 0.25) { f.was.delete(q); continue }
      if (!w) { f.was.set(q, new Vector4(p.x, p.y - top, p.z)); continue } const fast = Math.hypot(p.x - w.x, p.z - w.z, (p.y - top - w.y) * 1.5) / f.due; w.set(p.x, p.y - top, p.z, 0); if (fast > 0.12) drops[n++].set(p.x, p.z, r, Math.min(1, fast * 0.3))
    }
    f.idle = n ? 0 : f.idle + f.due; if (f.idle > 4) { f.fresh = true; f.due = 0; return true }
    for (let k = 0; k < STEPS && f.due >= 1 / 60; k++) { f.due -= 1 / 60; const stirs = v.stirs[k], u = stirs.uniforms; u.uShift.value.set(k || f.fresh ? 0 : (x - f.x) / NEAR, k || f.fresh ? 0 : (z - f.z) / NEAR); f.x = x; f.z = z; u.uMid.value.set(x, z, NEAR, f.fresh ? 0 : 1); f.fresh = false; u.tWas.value = f.at[f.n]; this.paints.push([stirs, f.at[f.n ^= 1], 0]) } return true
  }
  private heed(dt: number) {
    const { g } = this, { value: heads } = this.heads; let n = 0; for (const { entity } of g.players) {
      const e = entity as Entity & { half?: { x: number; y: number; z: number }; height?: number; swimming?: boolean } | undefined; if (!e || n > 3) continue; const p = e.drawnAt, tall = e.half ? e.half.y * 2 : e.height ?? 1.7, y = p.y + (e.half || e.swimming ? 0 : tall * 0.45)
      const within = e.alive && !e.parent && e.visible && g.water.height(p.x, p.z) > y + tall * (e.half ? 0.3 : -0.3), k = clamp((this.lies.get(e) ?? 0) + (within ? 4 : -4) * dt); this.lies.set(e, k); if (k > 0) heads[n++].set(p.x, y, p.z, k * (e.half ? Math.max(e.half.x, e.half.y, e.half.z) : tall * 0.62))
    } for (; n < 4; n++) heads[n].w = 0
  }
  /** What is painted for this picture, and onto which layer. */ private readonly paints: [Shader, Sheet, number][] = []; private readonly put = () => { const { pipeline } = this.g.render; for (const [x, to, side] of this.paints) pipeline.paint(x, to, { side }); this.paints.length = 0 }
  /** Lays out the waves before the eyes of those who play. Whoever sees water in a mirror stands beside it, and sees theirs. */
  frame(eyes: readonly Eye[], level: number, alpha: number, dt: number) {
    const { paints, g: { render: { pipeline } } } = this; if (paints.length) pipeline.together(this.put) /* no picture was drawn since the last time: that comes first, for now its shaders get other values */; this.lay(eyes, level, alpha, dt); if (paints.length) pipeline.before(this.put)
  }
  private lay(eyes: readonly Eye[], level: number, alpha: number, dt: number) {
    const { waves } = this.wakes, share = this.wakes.share(alpha), { value: boxes } = this.boxes, n = Math.max(1, eyes.length), { eyes: all } = this.g.render, sees = (x: number, z: number, r: number) => all.sees(x, level, z, r + 3 /* a quick hand turns the view so far until the picture is drawn */)
    this.heed(dt); this.sails.frame(eyes.map((e) => e.at), dt, sees, (x) => { this.fit(n); if (x) this.paints.push([x, this.laid!, n * 2]); return this.laid! }, n * 2, boxes[8]); for (let i = 0; i < 8; i++) boxes[i].w = 0; const { fresh } = this.wakes; let k = 0, seen = false; for (const h of fresh) if (h.n++ < 9) fresh[k++] = h /* the water stirs a few steps after the stone went in */; fresh.length = k; if (!waves.tiles.length) return; this.fit(n)
    // Waves behind the back of everybody who looks are not laid out: most of the time nobody sees the harbour where something swims to and fro.
    const some = waves.tiles.some((t) => sees((t.x + 0.5) * TILE, (t.z + 0.5) * TILE, TILE * 0.71)); eyes.forEach((eye, i) => {
      if (i > 3) return; const { three: c } = eye, e = c.matrixWorld.elements, dx = -e[8], dy = -e[9], dz = -e[10], flat = Math.hypot(dx, dz) || 1, far = Math.min(SPAN * 0.3, dy < -0.05 ? Math.max(0, (c.position.y - level) / -dy * flat) : 1e9), x = c.position.x + dx / flat * far, z = c.position.z + dz / flat * far
      const v = this.views[i], x0 = Math.round(x / TILE) - TILES / 2, z0 = Math.round(z / TILE) - TILES / 2; if (some) { this.fill(v, x0, z0); if (!v.full) return }
      seen = this.ripple(v, eye, Math.min(far, 9), dt, some) || seen; if (!some) return; const f = v.fine, close = !!f && f.idle < 4, { uHull } = v.paint.uniforms; this.hulls(uHull.value, x, z)
      const lay = (by: Shader, layer: number, x: number, z: number, span: number) => { const { uniforms: u } = by, step = span / this.laid!.w, mx = Math.round(x / step) * step, mz = Math.round(z / step) * step; u.tNow.value = v.cells[v.n]; u.tWas.value = v.cells[v.n ^ 1]; u.uHull.value = uHull.value; u.tFine.value = f?.at[f.n] ?? null; if (f) u.uFine.value.set(f.x, f.z, 1 / NEAR, close ? 1 : 0); else u.uFine.value.w = 0; u.uAt.value.set(mx, mz, span, share); u.uWide.value = span === SPAN ? 1 : 0; this.paints.push([by, this.laid!, layer]); boxes[layer].set(mx, mz, 1 / span, 1) }
      lay(v.paint, i * 2, x, z, SPAN); if (close) lay(v.close, i * 2 + 1, f.x, f.z, NEAR * 0.94)
    }); if (seen) fresh.length = 0
  }
  /** Writes the tiles that lie before an eye into its cells: only what is new, unless it looks at others than before or has missed a moment. */
  private fill(v: View, x0: number, z0: number) {
    const { waves } = this.wakes, held = `${x0},${z0}`; if (v.turn === waves.turn && v.held === held) return; const on = v.held === held && v.turn === waves.turn - 1; v.turn = waves.turn; v.held = held; v.n ^= 1; v.full = false
    for (const old of on ? [false] : [true, false]) {
      const n = old ? v.n ^ 1 : v.n, to = v.cells[n], data = to.image.data as Uint16Array, had = v.some[n]; let news = false
      for (let j = z0; j < z0 + TILES; j++) { const row = (j % TILES + TILES) % TILES; let other = false; for (let i = x0; i < x0 + TILES; i++) {
        const t = waves.tile(i, j), k = row * TILES + (i % TILES + TILES) % TILES, at = (row * CELLS + k % TILES) * SIDE * 2; if (!t) { if (had[k]) { had[k] = 0; other = true; for (let y = 0; y < SIDE; y++) data.fill(0, at + y * CELLS * 2, at + (y * CELLS + SIDE) * 2) } continue }
        v.full = other = true; had[k] = 1; const a = bitsOf(old ? t.bore ? over(t.was, t.sank!) : t.was : t.pressed ? over(t.e, t.sunk!) : t.e), c = bitsOf(old ? t.froth : t.foam); for (let y = 0, k = 0; y < SIDE; y++) for (let x = 0, o = at + y * CELLS * 2; x < SIDE; x++, k++, o += 2) { data[o] = half(a[k]); data[o + 1] = half(c[k]) }
      } if (other) { news = true; to.addUpdateRange(row * SIDE * CELLS * 2, SIDE * CELLS * 2) } }
      if (news) to.needsUpdate = true
    }
  }
  clear() { this.paints.length = 0; this.sails.clear(); for (const b of this.boxes.value) b.w = 0; for (const v of this.views) { v.turn = -1; if (v.fine) { v.fine.fresh = true; v.fine.idle = 9 } v.cells.forEach((c, n) => { if (v.some[n].some(Boolean)) { (c.image.data as Uint16Array).fill(0); c.clearUpdateRanges(); c.needsUpdate = true; v.some[n].fill(0) } }); v.full = false } }
}
let ripples: Ripples | undefined
export const ripplesOf = (g: Game) => ripples?.g === g ? ripples : ripples = new Ripples(g, wakesOf(g))
/** uAt: the middle of the square in metres, its size, and how far this picture is from one moment of the waves to the next. Heights and foam run through the cells as Waves.height() has them; slopes a little softer, or light would show every cell. */
const LAY = /* wgsl */`
fn paint(uv: vec2f, px: vec2f) -> vec4f {
  let q = ((uv - 0.5) * m.uAt.z + m.uAt.xy) * ${(1 / CELL).toFixed(1)}; let b = floor(q); let f = q - b; let c = floor(q - 0.5); let t = q - 0.5 - c; let i = vec2i(c); let k = vec2f(1.0 - m.uAt.w, m.uAt.w);
  let hx = high(f.x, b.x > c.x); let hz = high(f.y, b.y > c.y); let wx = soft(t.x); let wz = soft(t.y); let sx = steep(t.x); let sz = steep(t.y);
  var o = vec4f(0); for (var y = 0; y < 4; y++) { for (var x = 0; x < 4; x++) { let at = (i + vec2i(x - 1, y - 1)) & vec2i(${CELLS - 1}); let c = textureLoad(tWas, at, 0).xy * k.x + textureLoad(tNow, at, 0).xy * k.y; let h = c.x; o += vec4f(h * hx[x] * hz[y], vec2f(sx[x] * wz[y], wx[x] * sz[y]) * h * ${(1.12 / CELL).toFixed(2)}, c.y * hx[x] * hz[y]); } }
  for (var i = 0; i < ${HULLS * 2}; i += 2) { let k = m.uHull[i + 1]; if (k.w > 0.0) { let a = m.uHull[i]; let d = (uv - 0.5) * m.uAt.z + m.uAt.xy - a.xy; let e = vec2f(d.x * a.w - d.y * a.z, d.x * a.z + d.y * a.w) / k.xy; if (dot(e * e, e * e) < 1.0) { o.w = -1.0; } } }
  if (m.uWide > 0.5) { let rim = smoothstep(vec2f(0), vec2f(0.07), min(uv, 1.0 - uv)); o *= rim.x * rim.y; }
  if (m.uFine.w > 0.0) { let q = (uv - 0.5) * m.uAt.z + m.uAt.xy; let s = (q - m.uFine.xy) * m.uFine.z + 0.5; if (all(s == saturate(s))) { let e = vec2f(${(1 / POINTS).toFixed(7)}, 0); let l = fineAt(s - e); let r = fineAt(s + e); let a = fineAt(s - e.yx); let b = fineAt(s + e.yx); o += vec4f((l + r + a + b) * 0.25, vec2f(r - l, b - a) * ${(POINTS / NEAR / 2).toFixed(3)}, 0); } }
  let steep = length(o.yz); return vec4f(o.x, o.yz / (1.0 + 0.7 * steep), o.w); // no wave is a wall
}
/// What each of four cells counts: for heights three of them, for slopes all.
fn high(f: f32, late: bool) -> vec4f { let w = vec3f(0.5 * (1.0 - f) * (1.0 - f), 0.5 + f - f * f, 0.5 * f * f); return select(vec4f(w, 0), vec4f(0, w), late); }
fn soft(t: f32) -> vec4f { let u = 1.0 - t; return vec4f(u * u * u, 4.0 + t * t * (3.0 * t - 6.0), 4.0 + u * u * (3.0 * u - 6.0), t * t * t) / 6.0; }
fn steep(t: f32) -> vec4f { let u = 1.0 - t; return vec4f(-0.5 * u * u, 1.5 * t * t - 2.0 * t, 2.0 * u - 1.5 * u * u, 0.5 * t * t); }
fn fineAt(s: vec2f) -> f32 { return textureSampleLevel(tFine, tFineS, s, 0).x; }`
/** Rings of looks round a point, and how much each counts: a fit, as in waves.ts, but with one net. What a point stands higher than these, added up, is how fast it sinks: so ripples from 0.4 to 2.5 m run as on deep water, short ones slowly, and trains of them trail behind a swimmer. */
const LOOKS: [number, [number, number][]][] = [[0.3275, [[1, 0], [0, 1]]], [0.1199, [[1, 1], [-1, 1]]], [0.0073, [[2.4, 0.9], [0.9, 2.4], [-0.9, 2.4], [-2.4, 0.9]]], [0.0439, [[4.6, 1.9], [1.9, 4.6], [-1.9, 4.6], [-4.6, 1.9]]]]
const around = LOOKS.map(([w, at]) => `${w} * (${at.map(([x, y]) => `high(q, vec2f(${x}, ${y})) + high(q, vec2f(${-x}, ${-y}))`).join(' + ')})`).join(' + '), ALL = LOOKS.reduce((s, [w, at]) => s + w * at.length * 2, 0)
/** Height in red, height a step ago in green. uMid: middle, size, and 0 to begin with calm water. */
const RIPPLES = /* wgsl */`
fn at(q: vec2f) -> vec4f { return select(vec4f(0), textureSampleLevel(tWas, tWasS, q, 0), all(q == saturate(q))) * m.uMid.w; }
fn high(q: vec2f, by: vec2f) -> f32 { return at(q + by * ${(1 / POINTS).toFixed(7)}).x; }
fn paint(uv: vec2f, px: vec2f) -> vec4f {
  let q = uv + m.uShift; let c = at(q); let p = (uv - 0.5) * m.uMid.z + m.uMid.xy; let sinks = c.x * ${ALL.toFixed(4)} - (${around});
  var h = c.x + (c.x - c.y) * 0.988 - ${(FALL / 3600 / (NEAR / POINTS)).toFixed(5)} * sinks;
  for (var i = 0; i < ${MOST}; i++) { let d = m.uDrop[i]; if (d.w <= 0.0) { continue; } let r = dot(p - d.xy, p - d.xy) / (d.z * d.z); if (r < 24.0) { h -= (exp(-r) - 0.25 * exp(-r * 0.25)) * 0.011 * d.w; } } // as much water as goes down comes up around it
  let rim = smoothstep(vec2f(0), vec2f(0.08), min(uv, 1.0 - uv)); return vec4f(vec2f(h, c.x) * (rim.x * rim.y), 0, 1);
}`
