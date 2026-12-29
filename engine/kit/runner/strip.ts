// The ground of a run: long pieces of 32 metres that follow the way, a few of them, used again and again. When the last one lies far behind, its numbers are
// written anew for the next stretch, so nothing is made and nothing thrown away however far somebody runs.
import { Box3, BufferAttribute, BufferGeometry, Color, DoubleSide, Euler, Matrix4, Mesh, MeshStandardMaterial, Object3D, Vector3, Vector4, type Material } from 'three'
import type { Game } from '../../game'
import { fail } from '../../core/errors'
import { angleTo, clamp, noise2, smooth } from '../../core/math'
import { hook } from '../../gpu/shader'
import { partsOf, type Part, type Slot } from '../../render/batch'
import { worldNoise } from '../../world/bake'
import { paintLayers, type Layer } from '../../world/ground'
import { roadMaterial } from '../../world/track/road'
import type { StyleDef } from '../../world/track/style'
import type { Way } from './way'

/** Metres of one piece, from row to row, rows of one piece, and pieces in all. */ export const CHUNK = 32
const ROW = 2, ROWS = CHUNK / ROW + 1 + 14, KEPT = 7
export interface Hole { s0: number; s1: number }
/** One cross-section, repeated along the way: where its corners lie, metres to the right, and what is told to the shader of each. */
export interface Profile {
  /** Metres to the right of the middle, from left to right. */ xs: readonly number[]
  /** Height of a corner over the way. hole: 0 on firm ground, 1 in a gap. */ y(s: number, x: number, i: number, hole: number, at: Vector3): number
  /** Four numbers for each corner. */ tell(s: number, x: number, i: number, out: [number, number, number, number]): void
  /** In a gap there is nothing at all. */ open?: boolean
  /** Rows this close together, for ways with corners. */ fine?: boolean
  attr: string; /** Another attribute that its material asks for: two numbers, 0 everywhere. */ blank?: string; material: Material; shadow?: boolean; order?: number
}
const _m = new Matrix4(), _n = new Matrix4(), _e = new Euler(), _p = new Vector3(), _o = new Vector3(), _t: [number, number, number, number] = [0, 0, 0, 0]

export class Strip {
  readonly root = new Object3D(); private readonly pieces: { mesh: Mesh; n: number }[] = []; private next = 0; private readonly rows: number; private readonly P: Float32Array
  constructor(readonly way: Way, readonly o: Profile, name: string, from = -1) {
    this.next = from; const C = o.xs.length, R = this.rows = o.fine ? CHUNK * 2 + 1 + 14 : ROWS, idx: number[] = []; this.P = new Float32Array((R + 2) * C * 3); this.root.name = name; this.root.matrixAutoUpdate = false
    for (let r = 0; r + 1 < R; r++) for (let c = 0; c + 1 < C; c++) { const a = r * C + c, b = a + C; idx.push(a, a + 1, b, a + 1, b + 1, b) } const index = new BufferAttribute(new Uint16Array(idx), 1)
    for (let k = 0; k < KEPT; k++) { const g = new BufferGeometry(), n = R * C; g.setAttribute('position', new BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('uv', new BufferAttribute(new Float32Array(n * 2), 2)); g.setAttribute(o.attr, new BufferAttribute(new Float32Array(n * 4), 4)); if (o.blank) g.setAttribute(o.blank, new BufferAttribute(new Float32Array(n * 2), 2)); g.setIndex(index); const mesh = new Mesh(g, o.material); mesh.name = name; mesh.receiveShadow = true; mesh.castShadow = !!o.shadow; mesh.visible = false; mesh.userData.noCollide = true; mesh.renderOrder = o.order ?? 0; this.root.add(mesh); this.pieces.push({ mesh, n: -99 }) }
  }
  /** Lays one more piece if the way is known so far and one is free. Says whether it did. */
  lay(ready: number, back: number, holes: readonly Hole[]): boolean {
    const n = this.next; if ((n + 1) * CHUNK > ready) return false; const p = this.pieces.find((x) => x.n === -99 || (x.n + 1) * CHUNK < back); if (!p) return false; this.next++; p.n = n; this.write(p.mesh, n * CHUNK, holes); return true
  }
  private write(mesh: Mesh, s0: number, holes: readonly Hole[]) {
    const { way, o, P, rows: R } = this, { xs } = o, C = xs.length, step = o.fine ? 0.5 : ROW, at: { s: number; hole: number }[] = []; for (let s = s0; s <= s0 + CHUNK + 1e-6; s += step) at.push({ s, hole: 0 })
    // The edges of gaps have rows of their own, so that they are sharp.
    for (const h of holes) { if (h.s1 < s0 || h.s0 > s0 + CHUNK) continue; for (const q of at) if (q.s > h.s0 && q.s < h.s1) q.hole = 1; for (const [s, hole] of [[h.s0, 0], [h.s0 + 0.02, 1], [h.s1 - 0.02, 1], [h.s1, 0]] as const) if (s >= s0 && s <= s0 + CHUNK) at.push({ s, hole }) }
    at.sort((a, b) => a.s - b.s); while (at.length > R) at.splice(at.findIndex((q, i) => i > 0 && !q.hole && !at[i - 1].hole), 1); const last = at[at.length - 1]; while (at.length < R) at.push(last)
    way.place(s0 + CHUNK / 2, 0, 0, _o); mesh.position.copy(_o); mesh.visible = true; const pos = mesh.geometry.attributes.position as BufferAttribute, nor = mesh.geometry.attributes.normal as BufferAttribute, uv = mesh.geometry.attributes.uv as BufferAttribute, told = mesh.geometry.attributes[o.attr] as BufferAttribute
    const put = (r: number, s: number, hole: number) => { for (let c = 0; c < C; c++) { const x = o.open && hole ? 0 : xs[c]; way.place(s, x, 0, _p); const y = o.y(s, x, c, hole, _p), k = (r * C + c) * 3; P[k] = _p.x - _o.x; P[k + 1] = _p.y + y - _o.y; P[k + 2] = _p.z - _o.z } }
    put(0, at[0].s - step, 0); at.forEach((q, i) => put(i + 1, q.s, q.hole)); put(R + 1, last.s + step, 0); let r = 0.1
    for (let i = 0; i < R; i++) for (let c = 0; c < C; c++) {
      const k = i * C + c, a = ((i + 1) * C + c) * 3, l = c ? a - 3 : a, q = c < C - 1 ? a + 3 : a; pos.setXYZ(k, P[a], P[a + 1], P[a + 2]); r = Math.max(r, Math.hypot(P[a], P[a + 1], P[a + 2])); let b = a - C * 3, f = a + C * 3; if (at[i].hole !== (at[i - 1] ?? at[i]).hole) b = a; if (at[i].hole !== (at[i + 1] ?? at[i]).hole) f = a
      const ax = P[q] - P[l], ay = P[q + 1] - P[l + 1], az = P[q + 2] - P[l + 2], bx = P[f] - P[b], by = P[f + 1] - P[b + 1], bz = P[f + 2] - P[b + 2]; let nx = by * az - bz * ay, ny = bz * ax - bx * az, nz = bx * ay - by * ax; const d = Math.hypot(nx, ny, nz); if (d > 1e-9) { const g = (ny < 0 ? -1 : 1) / d; nx *= g; ny *= g; nz *= g } else { nx = nz = 0; ny = 1 } nor.setXYZ(k, nx, ny, nz)
      o.tell(at[i].s, xs[c], c, _t); told.setXYZW(k, _t[0], _t[1], _t[2], _t[3]); uv.setXY(k, xs[c], at[i].s - s0)
    }
    pos.needsUpdate = nor.needsUpdate = uv.needsUpdate = told.needsUpdate = true; const G = mesh.geometry; (G.boundingSphere ??= new (G.computeBoundingSphere(), G.boundingSphere!.constructor as new () => NonNullable<typeof G.boundingSphere>)()).center.set(0, 0, 0); G.boundingSphere!.radius = r + 1; mesh.updateMatrixWorld()
  }
  dispose() { this.root.removeFromParent(); for (const p of this.pieces) p.mesh.geometry.dispose(); (this.o.material as Material).dispose() }
}

/** A way that is laid out of a model of the game's own, one behind the other: rails, ropes, keys. */
export class Tiles {
  private readonly there: { slot: Slot; s: number }[] = []; private next: number; private readonly long: number; private readonly from: number; private readonly parts: Part[]
  constructor(readonly g: Game, readonly way: Way, model: Object3D, readonly root = new Object3D()) {
    const { min, max } = new Box3().setFromObject(model); this.long = max.z - min.z; this.from = min.z; if (!(this.long > 0.2)) fail(`g.runner: the model for the road is ${(this.long || 0).toFixed(2)} m deep.`, 'It is laid one behind the other along z: give it a depth of a few metres.'); this.parts = partsOf(model); this.next = Math.floor(-16 / this.long)
  }
  /** Lays one more if the way is known so far, and lets go of what lies behind. Says whether it did. */
  lay(ready: number, back: number, holes: readonly Hole[]): boolean {
    const { there, g, long } = this; while (there.length && there[0].s < back) g.batches.remove(there.shift()!.slot); const a = this.next * long, b = a + long; if (b > ready) return false; this.next++
    // Up to a gap and from there on; what is too short to be seen is left out.
    let from = a; for (const h of holes) { if (h.s1 <= a || h.s0 >= b) continue; this.put(from, Math.min(b, h.s0)); from = Math.max(from, h.s1) } this.put(from, b); return true
  }
  private put(s0: number, s1: number) {
    if (s1 - s0 < 0.1) return; const k = (s1 - s0) / this.long, mid = (s0 + s1) / 2, { way } = this; way.place(mid, 0, 0, _p); _e.set(-Math.atan(way.rise(mid)), way.yaw(mid), 0, 'YXZ'); _m.makeRotationFromEuler(_e).setPosition(_p).multiply(_n.makeScale(1, 1, k * 1.002)).multiply(_n.makeTranslation(0, 0, -this.from - this.long / 2)); this.there.push({ slot: this.g.batches.add('run:road', () => this.parts, _m, 260), s: s1 })
  }
  dispose() { for (const x of this.there) this.g.batches.remove(x.slot); this.there.length = 0 }
}

// ---- what a strip is made of ----
/** The way itself, painted like the roads of races: asphalt, earth, sand, snow, planks, cobbles, panels …. */
export function roadStrip(way: Way, look: Partial<StyleDef>, half: number, o: { verge: number; fine: boolean; melts: boolean; open: boolean; lanes: number; /** What lies beside it is so much higher, with a kerb, and laid with slabs. */ paved?: number }): Strip {
  const def = { pattern: 'asphalt', a: '#4a4d54', b: '#5d6068', grain: 0.5, rough: 0.88, side: ['#8b9097', '#a0a5ab'], wear: 0.35, ...look } as StyleDef, material = roadMaterial(def, { length: 1e9, closed: false, grid: -1, verge: o.verge, feather: o.melts }), v = half + o.verge; material.userData.road.rQ.value.w = -1
  if (o.lanes > 1 && look.middle) lanes(material, o.lanes, half); if (o.paved) slabs(material); material.side = DoubleSide; const k = half + 0.02, up = o.paved ?? 0
  return new Strip(way, { xs: up ? [-v, -k - 0.16, -k - 0.02, -k, -half / 3, half / 3, k, k + 0.02, k + 0.16, v] : [-v, -half, -half / 3, half / 3, half, v], y: (_s, x) => up ? Math.abs(x) > k + 0.01 ? up : 0 : Math.abs(x) > half + 0.01 ? -0.05 : 0, tell(s, x, _i, t) { t[0] = x; t[1] = s; t[2] = half; t[3] = 0 }, open: o.open, fine: o.fine, attr: 'aRoad', blank: 'aWear', material, order: -1 }, 'way')
}
/** Lines between the lanes, where the road of a race has one in its middle. */
function lanes(m: MeshStandardMaterial, n: number, half: number) {
  const u = m.userData.road, mark = u.rMid.value.clone(); u.rQ.value.z = 0
  hook(m, { name: 'lanes', uniforms: { lMark: { value: mark }, lWide: { value: half * 2 / n } }, flags: { EVEN: n % 2 === 0 }, surface: `{ let lx = v.road.x / m.lWide${n % 2 ? ' + 0.5' : ''}; let ld = abs(lx - round(lx)) * m.lWide; let la = fwidth(v.road.x) * 0.8 + 1e-4; let on = step(abs(v.road.x), v.road.z - 0.6) * smoothstep(0.0, 0.04, fract(v.road.y / 6.0) - 0.55); s.albedo = mix(s.albedo, m.lMark, (1.0 - smoothstep(0.055 - la, 0.055 + la, ld)) * on * 0.85); }` })
}

/** Joints between the slabs of a pavement, and a paler kerb. */
const slabs = (m: MeshStandardMaterial) => hook(m, { name: 'slabs', surface: '{ let off = abs(v.road.x) - v.road.z; if (off > 0.04) { let q = vec2f(off - 0.2, v.road.y) / vec2f(0.85, 1.1); let f = abs(fract(q) - 0.5); let w = fwidth(q) + 0.012; let line = max(smoothstep(0.5 - w.x, 0.5, f.x), smoothstep(0.5 - w.y, 0.5, f.y)) * (1.0 - smoothstep(0.1, 0.5, max(w.x, w.y))); let id = floor(q); s.albedo *= select(0.93 + 0.12 * fract(sin(dot(id, vec2f(12.9, 78.2))) * 4375.5) - 0.3 * line, 1.18, off < 0.2); } }' })

/** How the land lies on either side of the way. */
export interface Lay {
  /** Metres that hills beside it go up and down. */ hills?: number
  /** The way is water, so many metres deep. */ bed?: number
  /** It rises to so many metres, beginning so far from the way and done so much further out: left and right. Below 0 it falls. */ left?: [rise: number, from: number, over: number]; right?: [rise: number, from: number, over: number]
}
/** Metres to the right of the middle at which the land has its corners. */
const XS = (half: number) => { const out = [0, 1.1, 2.3, 4, 6.2, 9, 13, 18.5, 26, 37, 54, 84].map((x) => half - 0.5 + x); return [...out.map((x) => -x).reverse(), ...out] }
/** Height of the land over the way at a place beside it. */
export function landHeight(o: Lay, half: number, seed: number, x: number, at: { x: number; z: number }): number {
  const a = Math.abs(x) - half - 0.6; if (o.bed && a < 1.6) return -0.2 - o.bed * (1 - smooth(-1.6, 1.6, a)); if (a <= 0) return -0.03; const k = smooth(0, 13, a), l = x < 0 ? o.left : o.right, big = noise2(at.x / 41, at.z / 41, seed + 11), small = noise2(at.x / 12, at.z / 12, seed + 12); let y = -0.03 + (big * 1.1 + 0.18) * (o.hills ?? 1.6) * k + small * 0.35 * smooth(0, 5, a)
  if (l) y += l[0] * smooth(l[1], l[1] + l[2], a + big * 3) * (1 + small * 0.22); return y
}
/** Metres that a gap is deep. */ const DEEP = 9
/** How the land lies where the way goes down a mountain. */ export const slopes = (o: Lay): Lay => ({ ...o, ...SLOPE })
export function landStrip(g: Game, way: Way, layers: { a: Layer; b?: Layer; cliff: Layer; path?: Layer }, o: Lay & { half: number; seed: number; tints?: [string, string]; bands?: number; cliff?: [number, number]; /** It lies high on a mountain: far out it falls away to a sea of clouds. */ high?: boolean }): Strip {
  const { half } = o, xs = XS(half), mid = xs.length / 2, L = [layers.a, layers.b ?? layers.a, layers.cliff, layers.path ?? layers.a], { a, b } = paintLayers(g, L), low = g.render.quality.name === 'low', col = (c: string) => { const q = new Color(c); return new Vector3(q.r, q.g, q.b) }, t = o.tints ?? ['#e6f0d8', '#fff4dc'], cl = o.cliff ?? [0.62, 0.95]
  const m = new MeshStandardMaterial({ roughness: 1, metalness: 0 }); m.name = 'run land'
  hook(m, {
    name: 'run land', attrs: 'aLand: vec4f', vary: 'land: vec4f', vertex: 'v.land = in.aLand;', flags: { LEAN: low, GLOWS: L.some((l) => (l.glow ?? 0) > 0), HIGH: !!o.high }, ...(o.high ? { world: FALLS } : {}),
    uniforms: { tNoise: { value: worldNoise(g) }, tSodA: { value: a }, tSodB: { value: b }, sTile: { value: new Vector4(...L.map((l) => 1 / (l.tile ?? 4)) as [number, number, number, number]) }, sGlow: { value: new Vector4(...L.map((l) => l.glow ?? 0) as [number, number, number, number]) }, sHot: { value: L.map((l) => col(l.accent ?? '#000')) }, sCliff: { value: new Vector4(cl[0], cl[1], o.bands ?? 0, 0) }, sTintA: { value: col(t[0]) }, sTintB: { value: col(t[1]) }, ...(o.high ? { sAt: { value: new Vector3() }, sDown: { value: new Vector3(0, 1, 0) } } : {}) }, defs: SOD, surface: LAND,
  })
  const strip = new Strip(way, { xs, y: (_s, x, i, hole, at) => { const y = landHeight(o, half, o.seed, x, at); return hole ? y - DEEP * (1 - smooth(16, 44, Math.abs(x) - half)) * (i === mid || i === mid - 1 ? 1 : 1) : y }, tell(s, x, _i, q) { q[0] = x; q[1] = s; q[2] = clamp((Math.abs(x) - half) / 2.6); q[3] = 0 }, attr: 'aLand', material: m }, 'run land'), end = strip.dispose.bind(strip)
  strip.dispose = () => { end(); a.dispose(); b.dispose() }; return strip
}
/** flows: 1 it runs down the way, less: the swell of a sea, which has no banks. */
function waterOf(g: Game, tone: { color: string; deep: string }, flows: number) {
  const m = new MeshStandardMaterial({ roughness: 0.1, metalness: 0 }), q = (c: string) => { const x = new Color(c); return new Vector3(x.r, x.g, x.b) }; m.name = 'run water'
  return hook(m, { name: flows < 1 ? 'run sea' : 'run water', attrs: 'aFlow: vec4f', vary: 'flow: vec4f', vertex: 'v.flow = in.aFlow;', flags: { SEA_SWELL: flows < 1 }, uniforms: { tNoise: { value: worldNoise(g) }, wLight: { value: q(tone.color) }, wDeep: { value: q(tone.deep) } }, surface: WATER })
}
/** Water that runs down the way: faster in the middle, with foam where it is quick, along its banks and behind stones. */
export function waterStrip(g: Game, way: Way, half: number, tone: { color: string; deep: string }): Strip {
  const m = waterOf(g, tone, 1), v = half + 2.4
  return new Strip(way, { xs: [-v, -half, -half * 0.5, 0, half * 0.5, half, v], y: (_s, x, _i, _h, at) => -0.07 + noise2(at.x / 7, at.z / 7, 3) * 0.05 * (1 - Math.abs(x) / v), tell(s, x, _i, t) { t[0] = x; t[1] = s; t[2] = Math.abs(x) / half; t[3] = 0 }, attr: 'aFlow', material: m, order: 1 }, 'run water')
}
const WATER = /* wgsl */`
#if SEA_SWELL
  let flow = vec4f(v.at.x, v.at.z, 0.0, 0.0); let run = g.time * 0.9;
#else
  let flow = v.flow; let run = g.time * 3.6;
#endif
  let fx = flow.x; let near = 1.0 / (1.0 + length(apart) * 0.02); let f1 = vec2f(fx * 0.11, (flow.y - run) * 0.035); let f2 = vec2f(fx * 0.23 + 0.4, (flow.y - run * 1.45) * 0.075); let n1 = textureSample(tNoise, tNoiseS, f1); let n2 = textureSample(tNoise, tNoiseS, f2 + n1.rg * 0.05); let n3 = textureSample(tNoise, tNoiseS, f2 * 3.1 - n2.rg * 0.04);
  let high = n1.r * 0.9 + n2.r * 0.7 + n3.r * 0.28; let bank = smoothstep(0.72, 1.12, flow.z + (n2.g - 0.5) * 0.3);
  // White threads that are drawn out by the current, more of them where it is quick and along the banks.
  let thread = textureSample(tNoise, tNoiseS, vec2f(fx * 0.42 + n1.g * 0.2, (flow.y - run * 1.2) * 0.028)).r; let foam = saturate(smoothstep(0.62, 0.78, thread + (n3.g - 0.5) * 0.35 + bank * 0.16) * 0.85 + smoothstep(0.55, 0.95, bank) * smoothstep(0.35, 0.65, n3.r + n2.g * 0.3) * 0.8);
  s.albedo = mix(mix(m.wDeep, m.wLight, saturate(bank * 0.8 + (high - 0.85) * 0.5)), vec3f(0.86, 0.93, 0.95), foam); s.rough = mix(0.07, 0.6, foam); let d = vec2f(dpdxFine(high), dpdyFine(high)); let ax = dpdx(v.at); let ay = dpdy(v.at);
  s.normal = normalize(s.normal - (ax * d.x / max(1e-5, dot(ax, ax)) + ay * d.y / max(1e-5, dot(ay, ay))) * 0.16 * near);`
/** The land far out on all sides, to the hills at the end of the world: a ring round whoever runs, laid anew every so often. Its heights belong to places in the world, so it does not go along with him. */
export class FarLand {
  readonly mesh: Mesh; readonly sea?: Mesh; private at = -1e9
  constructor(readonly way: Way, material: Material, readonly o: { half: number; seed: number; high: number; steps?: boolean; down: number; round?: number; /** The land falls away on all sides but one, see FALLS. */ falls?: boolean; sea?: { color: string; deep: string } }, g: Game) {
    const n = RINGS * SPOKES, geo = new BufferGeometry(), idx: number[] = []; geo.setAttribute('position', new BufferAttribute(new Float32Array(n * 3), 3)); geo.setAttribute('normal', new BufferAttribute(new Float32Array(n * 3), 3)); geo.setAttribute('uv', new BufferAttribute(new Float32Array(n * 2), 2)); geo.setAttribute('aLand', new BufferAttribute(new Float32Array(n * 4).map((_, i) => i % 4 === 2 || o.falls && i % 4 === 3 ? 1 : 0), 4))
    for (let r = 0; r + 1 < RINGS; r++) for (let a = 0; a < SPOKES; a++) { const i = r * SPOKES + a, j = r * SPOKES + (a + 1) % SPOKES, k = i + SPOKES, l = j + SPOKES; idx.push(i, k, j, j, k, l) } geo.setIndex(new BufferAttribute(new Uint16Array(idx), 1)); this.mesh = new Mesh(geo, material); this.mesh.name = 'run far land'; this.mesh.frustumCulled = false; this.mesh.receiveShadow = false; this.mesh.userData.noCollide = true
    if (o.sea) { const m = waterOf(g, o.sea, 0.35), c = new BufferGeometry(), R = 1050, S = 48, p: number[] = [0, 0, 0], q: number[] = []; for (const r of [R * 0.08, R]) for (let a = 0; a < S; a++) p.push(Math.sin(a / S * 6.2832) * r, 0, Math.cos(a / S * 6.2832) * r); for (let a = 0; a < S; a++) { const b = (a + 1) % S; q.push(0, 1 + a, 1 + b, 1 + a, 1 + S + a, 1 + b, 1 + b, 1 + S + a, 1 + S + b) } c.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); c.setAttribute('normal', new BufferAttribute(new Float32Array(p.length).map((_, i) => i % 3 === 1 ? 1 : 0), 3)); c.setAttribute('uv', new BufferAttribute(new Float32Array(p.length / 3 * 2), 2)); c.setAttribute('aFlow', new BufferAttribute(new Float32Array(p.length / 3 * 4), 4)); c.setIndex(q); this.sea = new Mesh(c, m); this.sea.name = 'run sea'; this.sea.frustumCulled = false; this.sea.receiveShadow = true; this.sea.userData.noCollide = true; this.sea.renderOrder = 1 }
  }
  /** Lays it round this place, if it has gone on far enough since the last time. */
  frame(s: number, sea: number) {
    if (this.o.falls) this.falls(s); if (Math.abs(s - this.at) < CHUNK) return; this.at = s; const { way, o, mesh } = this, P = mesh.geometry.attributes.position as BufferAttribute, N = mesh.geometry.attributes.normal as BufferAttribute, dir = way.yaw(s), sin = Math.sin(dir), cos = Math.cos(dir), near: { x: number; z: number }[] = []; way.place(s, 0, 0, _o); mesh.position.copy(_o); if (o.falls) mesh.position.y = 0; mesh.updateMatrixWorld()
    for (let q = s - 64; q < Math.min(way.end, s + 232); q += 12) { way.place(q, 0, 0, _p); near.push({ x: _p.x - _o.x, z: _p.z - _o.z }) }
    for (let r = 0; r < RINGS; r++) { const d = 56 * Math.pow(FAR / 56, r / (RINGS - 1)); for (let a = 0; a < SPOKES; a++) {
      const v = (a + (r & 1) * 0.5) / SPOKES * 6.2832, x = Math.sin(v) * d, z = Math.cos(v) * d, X = x + _o.x, Z = z + _o.z; let off = 1e9; if (d < 420) for (const q of near) off = Math.min(off, (q.x - x) ** 2 + (q.z - z) ** 2)
      // Under the ground beside the way it dips out of sight; at the very end it sinks below the skyline.
      const out = smooth(90, 620, d), big = noise2(X / 210, Z / 210, o.seed + 21), mid = noise2(X / 74, Z / 74, o.seed + 22); let h = (big * 0.75 + mid * 0.3 + 0.32) * o.high * (0.12 + 0.88 * out); if (o.steps) h = o.high * out * smooth(0.02, 0.12, big + mid * 0.25) * (0.75 + 0.35 * noise2(X / 330, Z / 330, 5)); if (o.round) { const c = Math.hypot(X - way.mid.x, Z - way.mid.z) / o.round; h = c > 1 ? -14 * smooth(1, 1.05, c) : o.high * smooth(0.96, 0.25, c) * (0.7 + mid * 0.5) }
      h -= (1 - smooth(62, 96, Math.sqrt(off))) * 9 + smooth(FAR * 0.86, FAR, d) * (o.round ? 0 : 30); P.setXYZ(r * SPOKES + a, x, o.falls ? h : h - Math.max(-70, Math.min(300, x * sin + z * cos)) * o.down, z)
    } }
    for (let r = 0; r < RINGS; r++) for (let a = 0; a < SPOKES; a++) { const i = r * SPOKES + a, l = r * SPOKES + (a + SPOKES - 1) % SPOKES, q = r * SPOKES + (a + 1) % SPOKES, u = Math.max(0, r - 1) * SPOKES + a, w = Math.min(RINGS - 1, r + 1) * SPOKES + a, ax = P.getX(q) - P.getX(l), ay = P.getY(q) - P.getY(l), az = P.getZ(q) - P.getZ(l), bx = P.getX(w) - P.getX(u), by = P.getY(w) - P.getY(u), bz = P.getZ(w) - P.getZ(u); let nx = by * az - bz * ay, ny = bz * ax - bx * az, nz = bx * ay - by * ax; const k = (ny < 0 ? -1 : 1) / (Math.hypot(nx, ny, nz) || 1); nx *= k; ny *= k; nz *= k; N.setXYZ(i, nx, ny, nz) }
    P.needsUpdate = N.needsUpdate = true; if (this.sea) { this.sea.position.set(_o.x, sea, _o.z); this.sea.updateMatrixWorld() }
  }
  /** Which way it goes down from here, slowly turned, so that no mountain ever jumps. */ private dir?: number; private was = 0
  private falls(s: number) {
    const { way, o } = this, to = way.yaw(Math.min(way.end - 1, s + 70)); this.dir = this.dir === undefined ? to : this.dir + angleTo(this.dir, to) * (1 - Math.exp(-Math.abs(s - this.was) / 110)); this.was = s
    const u = (this.mesh.material as Material & { hooks: { uniforms?: Record<string, { value: unknown }> }[] }).hooks[0].uniforms!; way.place(s, 0, 0, u.sAt.value as Vector3); (u.sDown.value as Vector3).set(Math.sin(this.dir), Math.cos(this.dir), o.down)
  }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); if (this.sea) { this.sea.removeFromParent(); this.sea.geometry.dispose(); (this.sea.material as Material).dispose() } }
}
const RINGS = 13, SPOKES = 72, FAR = 940
/** The way on a mountain: metres that the land rises to its left and falls to its right, see Lay. */ const SLOPE = { left: [11, 5, 34], right: [-15, 6, 40] } satisfies Lay
/** Metres that the clouds lie below whoever comes down. */ const CLOUDS = '46.0'
/** Seen from high on a mountain: ahead and to the right the land falls away, to the left it goes on up, and so far below everything there are clouds, out of which other mountains stand. It is worked out by the card for the place where somebody is now, so nothing hops however far he comes down. */
const FALLS = /* wgsl */`
  if (in.aLand.w > 0.5) { let q = w.xyz - m.sAt; let u = dot(q.xz, m.sDown.xy); let r = q.z * m.sDown.x - q.x * m.sDown.y; let y = w.y - m.sDown.z * clamp(u, -70.0, 300.0) - 48.0 * smoothstep(170.0, 460.0, u) + LEFT * smoothstep(8.0, 45.0, -r) + 55.0 * smoothstep(84.0, 380.0, -r) + RIGHT * smoothstep(10.0, 60.0, r) - 34.0 * smoothstep(84.0, 270.0, r); w.y = m.sAt.y + max(y, -CLOUDS); }`.replace('CLOUDS', CLOUDS).replace('LEFT', SLOPE.left[0].toFixed(1)).replace('RIGHT', `(${SLOPE.right[0].toFixed(1)})`)
const SOD = /* wgsl */`
fn cloudAt(uv: vec2f, dx: vec2f, dy: vec2f) -> f32 { return textureSampleGrad(tNoise, tNoiseS, uv, dx, dy).r; }
struct Turf { a: vec4f, b: vec2f, n: vec3f }
fn turfAt(i: i32, at: vec3f, dx: vec3f, dy: vec3f, N: vec3f, n: vec4f) -> Turf {
  let t = m.sTile[i]; var o = Turf(vec4f(0), vec2f(0.92, 1), vec3f(0));
  if (i == 2) { // a cliff is painted from two sides and from above
    var k = pow(abs(N), vec3f(5)); k /= k.x + k.y + k.z; o.a = textureSampleGrad(tSodA, tSodAS, at.zy * t, 2, dx.zy * t, dy.zy * t) * k.x + textureSampleGrad(tSodA, tSodAS, at.xy * t + 0.37, 2, dx.xy * t, dy.xy * t) * k.z + textureSampleGrad(tSodA, tSodAS, at.xz * t + 0.71, 2, dx.xz * t, dy.xz * t) * k.y;
#if !LEAN
    let p = textureSampleGrad(tSodB, tSodBS, at.zy * t, 2, dx.zy * t, dy.zy * t); let q = textureSampleGrad(tSodB, tSodBS, at.xy * t + 0.37, 2, dx.xy * t, dy.xy * t); let r = textureSampleGrad(tSodB, tSodBS, at.xz * t + 0.71, 2, dx.xz * t, dy.xz * t);
    o.b = p.zw * k.x + q.zw * k.z + r.zw * k.y; o.n = vec3f(0, p.y * 2.0 - 1.0, p.x * 2.0 - 1.0) * k.x + vec3f(q.x * 2.0 - 1.0, q.y * 2.0 - 1.0, 0) * k.z + vec3f(r.x * 2.0 - 1.0, 0, r.y * 2.0 - 1.0) * k.y;
#endif
    let v = at.y * 0.42 + (n.r - 0.5) * 5.0; o.a = vec4f(o.a.rgb * sqrt(mix(vec3f(1), mix(vec3f(0.74, 0.62, 0.6), vec3f(1.24, 1.13, 1.0), smoothstep(0.3, 0.7, textureSample(tNoise, tNoiseS, vec2f(v * 0.061, 0.37)).r)), m.sCliff.z)), o.a.a);
  } else { // a second, larger and turned copy breaks up the repeats
    let q = at.xz * t; let big = mat2x2f(0.31, -0.21, 0.21, 0.31); o.a = mix(textureSampleGrad(tSodA, tSodAS, q, i, dx.xz * t, dy.xz * t), textureSampleGrad(tSodA, tSodAS, big * q + 0.5, i, big * dx.xz * t, big * dy.xz * t), smoothstep(0.35, 0.65, n.g) * 0.55);
#if !LEAN
    let k = textureSampleGrad(tSodB, tSodBS, q, i, dx.xz * t, dy.xz * t); o.b = k.zw; o.n = vec3f(k.x * 2.0 - 1.0, 0, k.y * 2.0 - 1.0);
#endif
  }
  return o;
}`
const LAND = /* wgsl */`
  let at = v.at; let dx = dpdx(at); let dy = dpdy(at); var N = s.normal; let G0 = cross(dx, dy); let G = G0 * (select(-1.0, 1.0, dot(G0, g.eye - at) > 0.0) / max(1e-9, length(G0))); if (abs(G.y) < 0.5) { N = G; } let n1 = textureSample(tNoise, tNoiseS, at.xz * 0.0052); let n2 = textureSample(tNoise, tNoiseS, at.xz * 0.043); let wob = (n2.r - 0.5) * 0.7 + (n2.g - 0.5) * 0.5; let slope = sqrt(1.0 - min(1.0, N.y * N.y)) / max(N.y, 0.05);
  // Trodden earth beside the way, two kinds of ground further out, rock where it is steep.
  let cliff = smoothstep(m.sCliff.x, m.sCliff.y, slope * (1.0 + wob * 0.5)); let trod = (1.0 - smoothstep(0.1, 0.75, v.land.z + wob * 0.8)) * (1.0 - cliff); let other = smoothstep(0.42, 0.58, n1.r + wob * 0.45) * (1.0 - cliff - trod);
  let w = vec4f(max(0.0, 1.0 - cliff - trod - other), other, cliff, trod); var c = vec4f(0); var b = vec2f(0); var d = vec3f(0); var sum = 0.0; var hot = vec3f(0);
  let nn = vec4f(n1.r, n2.r, 0, 0); for (var i = 0; i < 4; i++) { if (w[i] < 0.01) { continue; } let q = turfAt(i, at, dx, dy, N, nn); let k = w[i] * (0.25 + q.a.a); c += vec4f(q.a.rgb * q.a.rgb, q.a.a) * k; b += q.b * k; d += q.n * k; sum += k;
#if GLOWS
    let e = m.sHot[i].xyz; hot += e * (m.sGlow[i] * smoothstep(0.55, 0.9, dot(q.a.rgb * q.a.rgb, e) / max(0.01, dot(e, e)))) * k;
#endif
  }
  let far = 1.0 - exp(-length(apart) * 0.02); s.albedo = c.rgb / sum * mix(m.sTintA, m.sTintB, smoothstep(0.32, 0.68, n1.r * 0.65 + n1.g * 0.15 + n2.r * 0.2)); s.rough = b.x / sum; s.ao = mix(b.y / sum, 1.0, far); s.normal = normalize(N + d / sum * (1.1 - 0.8 * far)); s.glow += hot / sum;
#if HIGH
  let up = at.y - m.sAt.y + CLOUDS; if (v.land.w > 0.0 && up < 26.0) {
    let slow = g.time * vec2f(0.0006, 0.0002); let c1 = cloudAt(at.xz * 0.0021 + slow, dx.xz * 0.0021, dy.xz * 0.0021); let q = at.xz * 0.0083 - slow * 1.6; let ex = dx.xz * 0.0083; let ey = dy.xz * 0.0083; let c2 = cloudAt(q, ex, ey); let puff = c1 * 0.65 + c2 * 0.35; let k = v.land.w * (1.0 - smoothstep(2.0, 13.0, up - (puff - 0.4) * 22.0));
    s.albedo = mix(s.albedo, mix(vec3f(0.62, 0.72, 0.86), vec3f(0.95, 0.96, 0.98), smoothstep(0.32, 0.62, puff)), k); s.rough = mix(s.rough, 1.0, k); s.ao = mix(s.ao, 1.0, k); s.normal = normalize(mix(s.normal, vec3f((c2 - cloudAt(q + vec2f(0.012, 0), ex, ey)) * 2.6, 1.0, (c2 - cloudAt(q + vec2f(0, 0.012), ex, ey)) * 2.6), k));
  }
#endif`.replace('CLOUDS', CLOUDS)
