// What stands along a track: barriers, start arch, arrow boards, grandstands with a crowd, lamps, flags, pillars, pads.
import { BatchedMesh, BufferAttribute, BufferGeometry, Color, DoubleSide, Matrix4, Mesh, Object3D, Quaternion, Vector3, type Material } from 'three'
import type { Game } from '../../game'
import { Rng } from '../../core/math'
import { Shader } from '../../gpu/shader'
import { atDetail, egg, lathe, LIGHT, paintMaterial, plate, quad, rbox, Shop, tube, warp, type P3 } from '../../kit/garage/bodyshop'
import type { StyleDef } from './style'

const FLAT: P3 = [-Math.PI / 2, 0, 0], _m = new Matrix4(), _q = new Quaternion(), _p = new Vector3(), _s = new Vector3(1, 1, 1), _c = new Color(), Y = new Vector3(0, 1, 0)
/** Where copies stand: place, heading, size, colour. */
export interface Spot { x: number; y: number; z: number; yaw: number; s?: number; sy?: number; color?: string; tilt?: Quaternion }

type Coat = 'paint' | 'crowd' | 'flag'
/** Copies of many shapes in one coat of paint. A shape is one draw call however many of its copies are in sight, and the others cost nothing. */
class Lot {
  readonly mesh: BatchedMesh; private ids = new Map<BufferGeometry, number>(); private v = 16384; private n = 49152
  /** Copies that have a simpler shape for when they are far away. */ readonly pairs: { i: number; at: Vector3; near: number; far: number; away: boolean }[] = []
  constructor(mat: Material, name: string, casts: boolean) { const m = this.mesh = new BatchedMesh(256, this.v, this.n, mat); m.name = name; m.castShadow = casts; m.receiveShadow = true; m.userData.noCollide = true }
  /** The number of a shape. */
  id(g: BufferGeometry): number {
    let i = this.ids.get(g); if (i !== undefined) return i; const m = this.mesh, v = g.attributes.position.count, n = g.index!.count
    if (m.unusedVertexCount < v || m.unusedIndexCount < n) m.setGeometrySize(this.v = this.v * 2 + v, this.n = this.n * 2 + n); this.ids.set(g, i = m.addGeometry(g)); return i
  }
  add(id: number, at: Matrix4, color?: Color): number { const m = this.mesh; if (m.instanceCount >= m.maxInstanceCount) m.setInstanceCount(m.maxInstanceCount * 2); const i = m.addInstance(id); m.setMatrixAt(i, at); if (color) m.setColorAt(i, color); return i }
}
/** Builds and places everything beside one track. All of it shares three materials in the style's colours. */
export class Furniture {
  readonly root = new Object3D(); private mats: Record<string, Material> = {}; private lots: Record<string, Lot> = {}; private turn = 0
  constructor(readonly g: Game, readonly style: StyleDef) { this.root.name = 'track furniture' }
  mat(kind: Coat = 'paint') { return this.mats[kind] ??= paintMaterial(this.g, this.style.trim[0], this.style.trim[1], { plain: true, hop: kind === 'crowd', wave: kind === 'flag' }) }
  /** Makes geometry with the body shop. */
  shape(make: (s: Shop) => void, detail = 0.6): BufferGeometry { return atDetail(this.g.render.quality.name === 'low' ? detail * 0.75 : detail, () => { const s = new Shop(); make(s); const g = s.geometry(); g.deleteAttribute('skinIndex'); g.deleteAttribute('skinWeight'); return g }) }
  /** Many copies. far: a simpler shape for those that are not near. */
  many(geo: BufferGeometry, spots: Spot[], o: { mat?: Coat; shadow?: boolean; far?: BufferGeometry } = {}) {
    if (!spots.length) return; const kind = o.mat ?? 'paint'; if (!geo.boundingSphere) geo.computeBoundingSphere()
    const casts = o.shadow !== false && !(this.g.render.quality.name === 'low' && geo.boundingSphere!.radius * Math.max(...spots.map((s) => s.s ?? 1)) < 1), key = kind + casts // on a weak device small things throw no shadow
    let lot = this.lots[key]; if (!lot) this.root.add((lot = this.lots[key] = new Lot(this.mat(kind), `many ${kind}`, casts)).mesh); const near = lot.id(geo), far = o.far && lot.id(o.far); if (far !== undefined && !this.turn) { this.turn = 1; this.g.frame(() => this.thin()) }
    for (const s of spots) {
      _q.setFromAxisAngle(Y, s.yaw); if (s.tilt) _q.premultiply(s.tilt); const k = s.s ?? 1, i = lot.add(near, _m.compose(_p.set(s.x, s.y, s.z), _q, _s.set(k, (s.sy ?? 1) * k, k)), s.color ? _c.set(s.color) : undefined); if (far !== undefined) lot.pairs.push({ i, at: _p.clone(), near, far, away: false })
    }
  }
  /** What has come near to an eye gets its full shape, the rest the simple one. */
  private thin() {
    if (this.turn++ % 8 !== 1) return; const eyes = this.g.render.rigs.map((r) => r.three.position), reach = /high|ultra/.test(this.g.render.quality.name) ? 60 : 36
    for (const { mesh, pairs } of Object.values(this.lots)) for (const p of pairs) { const away = eyes.every((e) => e.distanceToSquared(p.at) > (p.away ? reach * 0.95 : reach) ** 2); if (away !== p.away) { p.away = away; mesh.setGeometryIdAt(p.i, away ? p.far : p.near) } }
  }
  one(geo: BufferGeometry, at: Spot, o: { mat?: Coat; shadow?: boolean } = {}) { const m = new Mesh(geo, this.mat(o.mat)); m.position.set(at.x, at.y, at.z); m.rotation.y = at.yaw; m.castShadow = o.shadow !== false; m.receiveShadow = true; m.userData.noCollide = true; this.root.add(m); return m }

  // ---- pieces ----
  tyreStack(far = false) { return this.shape((s) => { for (let k = 0; k < 3; k++) s.put(lathe(far ? [[0.385, -0.125], [0.385, 0.125], [0.2, 0.125]] : [[0.17, -0.12], [0.33, -0.125], [0.385, 0], [0.33, 0.125], [0.17, 0.12]], far ? 7 : 13, 2), k === 1 ? 'own' : 'rubber', { at: [0, 0.14 + k * 0.27, 0], rot: FLAT }) }) }
  bale() { return this.shape((s) => { s.put(rbox(0.75, 0.62, 1.25, 0.09, 2), { c: '#d9b45c', r: 0.95 }, { at: [0, 0.31, 0] }); for (const z of [-0.3, 0.3]) s.put(rbox(0.77, 0.64, 0.035, 0.01), { c: '#b0402c', r: 0.8 }, { at: [0, 0.31, z] }) }) }
  boulder(seed: number) { const r = new Rng(`rock${seed}`), a = r.range(0, 9), c = this.style.deck; return this.shape((s) => s.put(warp(egg(0.62, 0.5, 0.7, { seg: 13 }), (x, y, z) => { const k = 1 + 0.16 * Math.sin(x * 6 + a) + 0.13 * Math.sin(y * 7 + z * 5 + a * 2) + 0.1 * Math.sin(z * 8 - a); return [x * k, Math.max(-0.12, y * k) + 0.24, z * k] }), { c, r: 0.95 })) }
  blockPiece() { return this.shape((s) => { s.put(rbox(0.5, 0.62, 1.86, 0.07), 'own', { at: [0, 0.31, 0] }); for (const z of [-0.62, 0, 0.62]) s.put(lathe([[0.15, 0], [0.145, 0.085], [0, 0.09]], 12), 'own', { at: [0, 0.61, z], rot: FLAT }) }) }
  post(kind: 'rail' | 'fence' | 'rope') { return this.shape((s) => { if (kind === 'rail') { s.put(rbox(0.1, 0.8, 0.14, 0.02), 'steel', { at: [0.1, 0.4, 0] }) } else if (kind === 'fence') { s.put(rbox(0.13, 1.0, 0.13, 0.03), { c: '#8c6239', r: 0.85 }, { at: [0.03, 0.5, 0] }); s.put(rbox(0.16, 0.05, 0.16, 0.02), 'accent', { at: [0.03, 1.01, 0] }) } else { s.put(tube([[0, 0, 0], [0, 0.75, 0]], 0.06, { seg: 8 }), 'wood'); s.put(egg(0.085, 0.085, 0.085, { seg: 10 }), 'paint', { at: [0, 0.78, 0] }) } }) }
  /** A pillar one metre high, stretched to fit. */
  pillar() { return this.shape((s) => { s.put(rbox(1.1, 1, 1.5, 0.12, 2), { c: this.style.deck, r: 0.85 }, { at: [0, 0.5, 0] }) }) }
  /** Boards with arrows for sharp corners, pointing to the right. */
  arrowBoard() {
    return this.shape((s) => {
      for (const x of [-0.62, 0.62]) s.put(rbox(0.09, 1.5, 0.09, 0.02), 'dark', { at: [x, 0.6, -0.06] }); s.put(rbox(1.9, 1.15, 0.09, 0.05, 2), 'white', { at: [0, 1.25, 0] }); s.put(rbox(1.98, 1.23, 0.06, 0.05, 2), 'paint', { at: [0, 1.25, -0.03] })
      for (const x of [-0.42, 0.2]) s.put(plate([[x - 0.2, 0.42], [x + 0.06, 0.42], [x + 0.42, 0], [x + 0.06, -0.42], [x - 0.2, -0.42], [x + 0.16, 0]], 0.03, 0.008), this.style.glow ? 'glow' : 'paint', { at: [0, 1.25, 0.05] })
    })
  }
  /** The arch over the start line: w is the clear width. */
  arch(w: number) {
    const h = w / 2 + 1.1, glow = !!this.style.glow
    return this.shape((s) => {
      for (const m of [1, -1]) { s.put(rbox(0.8, 5.6, 0.8, 0.12, 2), 'paint', { at: [m * h, 2.8, 0] }); s.put(rbox(1.15, 0.5, 1.15, 0.12, 2), 'white', { at: [m * h, 0.25, 0] }); for (let k = 0; k < 3; k++) s.put(rbox(0.82, 0.42, 0.82, 0.12, 2), glow ? 'glow' : 'white', { at: [m * h, 1.5 + k * 1.3, 0] }) }
      s.put(rbox(h * 2 + 1.5, 1.7, 0.7, 0.16, 3), 'paint', { at: [0, 6.1, 0] }); s.put(rbox(h * 2 + 1.7, 0.14, 0.86, 0.05), glow ? 'glow' : 'white', { at: [0, 6.98, 0] }); s.put(rbox(h * 2 + 1.7, 0.14, 0.86, 0.05), glow ? 'glow' : 'white', { at: [0, 5.22, 0] })
      // a chequered band on both faces
      const n = Math.floor((h * 2 + 0.7) / 0.4), at0 = -n * 0.2; for (const f of [1, -1]) for (let r = 0; r < 3; r++) for (let k = 0; k < n; k++) s.put(quad(0.4, 0.4), (r + k) % 2 ? 'black' : 'white', { at: [at0 + 0.2 + k * 0.4, 5.7 + r * 0.4, f * 0.356], rot: [0, f > 0 ? 0 : Math.PI, 0] })
      for (const m of [1, -1]) { s.put(tube([[m * h, 7.0, 0], [m * h, 8.6, 0]], 0.05, { seg: 8 }), 'white'); s.put(egg(0.12, 0.12, 0.12, { seg: 10 }), 'gold', { at: [m * h, 8.65, 0] }) }
      // the start lights hang under the beam
      s.put(rbox(2.7, 0.62, 0.3, 0.08, 2), 'black', { at: [0, 4.8, 0] }); for (const x of [-0.85, 0, 0.85]) s.put(tube([[x, 5.2, 0], [x, 5.0, 0]], 0.04, { seg: 6 }), 'dark')
    }, 0.75)
  }
  /** One lamp of the start lights, a glowing disc. */
  startLamp() { return this.shape((s) => { s.put(lathe([[0.235, -0.03], [0.25, 0.05], [0.21, 0.09], [0.2, 0.03]], 20), 'dark'); s.put(egg(0.2, 0.2, 0.07, { seg: 16 }), { c: '#ffffff', r: 0.3, g: 0.0, k: 1, slot: 2 }) }, 0.9) }
  flag() { return this.shape((s) => { s.put(tube([[0, 0, 0], [0, 4.2, 0]], 0.045, { seg: 7 }), 'white'); s.put(egg(0.09, 0.09, 0.09, { seg: 8 }), 'gold', { at: [0, 4.25, 0] }); const g = { p: [] as number[], n: [] as number[], i: [] as number[] }; for (const f of [1, -1]) { const b = g.p.length / 3; for (let y = 0; y <= 3; y++) for (let x = 0; x <= 8; x++) { g.p.push(0.05 + x * 0.21, 2.95 + y * 0.36, 0); g.n.push(0, 0, f) } for (let y = 0; y < 3; y++) for (let x = 0; x < 8; x++) { const a = b + y * 9 + x, c = a + 9; f > 0 ? g.i.push(a, a + 1, c, a + 1, c + 1, c) : g.i.push(a, c, a + 1, a + 1, c, c + 1) } } s.put(g, 'own') }) }
  lamp(kind: NonNullable<StyleDef['lamps']>) {
    return this.shape((s) => {
      if (kind === 'post') { s.put(tube([[0, 0, 0], [0, 4.6, 0], [0, 5.5, 0.55], [0, 5.6, 1.7]], [0.1, 0.07, 0.06, 0.05], { seg: 8 }), 'dark'); s.put(rbox(0.34, 0.12, 0.8, 0.05, 2), 'dark', { at: [0, 5.58, 1.9] }); s.put(rbox(0.26, 0.05, 0.66, 0.02), 'lamp', { at: [0, 5.51, 1.9] }); s.put(rbox(0.36, 0.3, 0.36, 0.06), 'dark', { at: [0, 0.15, 0] }) }
      else if (kind === 'neon') { s.put(rbox(0.3, 4.4, 0.3, 0.06, 2), 'dark', { at: [0, 2.2, 0] }); s.put(rbox(0.09, 4.0, 0.34, 0.03), 'glow', { at: [0, 2.3, 0] }); s.put(rbox(0.5, 0.12, 0.5, 0.05), 'glow', { at: [0, 4.5, 0] }) }
      else if (kind === 'stake') { s.put(tube([[0, -0.3, 0], [0, 2.0, 0]], 0.055, { seg: 8 }), 'white'); for (const y of [0.35, 0.95, 1.55]) s.put(tube([[0, y, 0], [0, y + 0.32, 0]], 0.062, { seg: 8, open: true }), 'paint'); s.put(egg(0.075, 0.075, 0.075, { seg: 10 }), 'lamp', { at: [0, 2.05, 0] }) }
      else if (kind === 'torch') { s.put(tube([[0, 0, 0], [0.03, 2.0, 0]], [0.085, 0.065], { seg: 8 }), 'wood'); s.put(lathe([[0.07, 0], [0.18, 0.3], [0.2, 0.34], [0.16, 0.3], [0, 0.28]], 12), 'iron', { at: [0.03, 1.95, 0], rot: FLAT }); s.put(warp(egg(0.14, 0.3, 0.14, { seg: 10 }), (x, y, z) => { const k = y > 0 ? 1 - y * 2.4 : 1; return [x * k, y, z * k] }), { c: '#ff9a2e', r: 0.5, g: 3.6 }, { at: [0.03, 2.42, 0] }) }
      else { const pts: P3[] = [[0, 0, 0], [0, 3.0, 0], [0, 3.7, 0.25], [0, 3.85, 0.75], [0, 3.6, 1.2], [0, 3.2, 1.3]]; s.put(tube(pts, 0.16, { seg: 10 }), 'white'); for (let k = 0; k < 7; k++) s.put(tube([[0, 0.3 + k * 0.45, 0], [0, 0.52 + k * 0.45, 0]], 0.168, { seg: 10, open: true }), 'paint'); s.put(egg(0.24, 0.24, 0.24, { seg: 12 }), 'lamp', { at: [0, 2.95, 1.3] }) }
    })
  }
  /** A stand 9 m wide with five rows, facing +z. */
  stand() {
    return this.shape((s) => {
      for (let k = 0; k < 5; k++) { s.put(rbox(9, 0.5 + k * 0.62, 0.95, 0.04), { c: '#b9bcc4', r: 0.85 }, { at: [0, (0.5 + k * 0.62) / 2, -k * 0.92] }); s.put(rbox(8.9, 0.09, 0.42, 0.03), k % 2 ? 'accent' : 'paint', { at: [0, 0.56 + k * 0.62, -k * 0.92 - 0.12] }) }
      for (const x of [-4.4, 0, 4.4]) s.put(tube([[x, 0, -4.5], [x, 5.6, -4.4], [x, 5.9, -3.6]], 0.09, { seg: 8 }), 'white'); s.put(warp(rbox(9.7, 0.12, 6.0, 0.05), (x, y, z) => [x, y + z * 0.13 - z * z * 0.012, z]), 'cloth', { at: [0, 5.75, -1.9] }); for (let k = -4; k <= 4; k += 2) s.put(warp(rbox(1.05, 0.115, 6.04, 0.03), (x, y, z) => [x, y + z * 0.13 - z * z * 0.012, z]), 'cloth2', { at: [k * 1.05, 5.768, -1.9] }); s.put(rbox(9, 0.85, 0.08, 0.03), 'paint', { at: [0, 0.62, 0.52] }); s.put(rbox(9.05, 0.1, 0.12, 0.03), 'white', { at: [0, 1.06, 0.52] })
    })
  }
  person(far = false) { return this.shape((s) => { if (far) { s.put(egg(0.2, 0.36, 0.15, { seg: 5 }), 'own', { at: [0, 0.4, 0] }); s.put(egg(0.13, 0.15, 0.13, { seg: 5 }), 'skin', { at: [0, 0.84, 0] }); return } s.put(warp(egg(0.19, 0.34, 0.15, { seg: 9 }), (x, y, z) => [x * (1 + y * 0.35), y, z]), 'own', { at: [0, 0.36, 0] }); s.put(egg(0.125, 0.14, 0.125, { seg: 9 }), 'skin', { at: [0, 0.82, 0] }); s.put(egg(0.13, 0.13, 0.132, { seg: 9, lat: [0.03, 0.25] }), { c: '#4a3326', r: 0.8 }, { at: [0, 0.83, -0.01] }); for (const m of [1, -1]) s.put(tube([[m * 0.17, 0.56, 0], [m * 0.3, 0.72, 0.04], [m * 0.27, 0.98, 0.06]], 0.045, { seg: 5, steps: 2 }), 'own') }, 0.5) }
  /** A board with arrows that run to its right, or with back to its left: they always point the way the race goes. */
  banner(back = false) { const d = back ? -1 : 1, way = (l: [number, number][]) => back ? l.map(([x, y]) => [-x, y] as [number, number]).reverse() : l; return this.shape((s) => { s.put(rbox(5, 0.95, 0.07, 0.03), 'paint', { at: [0, 0.55, 0] }); s.put(rbox(4.84, 0.56, 0.09, 0.02), 'white', { at: [0, 0.55, 0] }); for (let k = 0; k < 9; k++) s.put(plate(way([[-0.12, -0.2], [0.05, -0.2], [0.2, 0], [0.05, 0.2], [-0.12, 0.2], [0.03, 0]]), 0.02, 0.004), k % 2 ? 'accent' : 'paint', { at: [d * (-2.0 + k * 0.5), 0.55, 0.05] }) }) }
  cone() { return this.shape((s) => { s.put(rbox(0.44, 0.05, 0.44, 0.02), { c: '#ff6a1a', r: 0.6 }, { at: [0, 0.025, 0] }); s.put(lathe([[0.15, 0.04], [0.05, 0.62], [0.03, 0.66], [0, 0.66]], 14), { c: '#ff6a1a', r: 0.55 }, { rot: FLAT }); s.put(lathe([[0.121, 0.22], [0.086, 0.4]], 14), 'white', { rot: FLAT, scale: 1.02 }) }) }
}

/** A strip that glows and runs forward along the road: boost pads. Built in world space, so it lies on hills and banks. */
export const padMaterial = (color: string, color2: string) => new Shader({ name: 'pad', transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6, uniforms: { c1: { value: new Color(color) }, c2: { value: new Color(color2) } }, code: /* wgsl */`
#include air
struct In { position: vec3f, uv: vec2f }
struct Vary { q: vec2f, at: vec3f }
@vertex fn corner(in: In) -> Vary { return Vary(g.viewProj * vec4f(in.position, 1), in.uv, in.position); }
@fragment fn paint(v: Vary) -> @location(0) vec4f {
  let x = abs(v.q.x - 0.5) * 2.0; let e = fwidth(v.q.x) * 2.0 + 0.01; let run = fract(v.q.y * 4.0 + x * 0.55 - g.time * 2.6); let on = smoothstep(0.0, 0.06, run) * (1.0 - smoothstep(0.5, 0.56, run));
  let c = mix(mix(m.c1 * 0.35, mix(m.c1, m.c2, v.q.y) * 2.6, on), m.c2 * 2.8, smoothstep(0.86 - e, 0.86, x)); return vec4f(through(c, v.at), 0.94 * (1.0 - smoothstep(0.98 - e, 0.98, x)) * smoothstep(0.0, 0.03, v.q.y) * (1.0 - smoothstep(0.97, 1.0, v.q.y)));
}` })
/** A barrier of light: two rails with a glow between them and posts every three metres. uv: metres along, and 0 at its foot to 1 at its top. From afar the rails are wider and fainter, so that they do not flicker. */
export const beamMaterial = (color: string) => new Shader({ name: 'lightwall', ...LIGHT, side: DoubleSide, uniforms: { c: { value: new Color(color) } }, code: /* wgsl */`
#include air, maths
struct In { position: vec3f, uv: vec2f }
struct Vary { q: vec2f, at: vec3f }
@vertex fn corner(in: In) -> Vary { return Vary(g.viewProj * vec4f(in.position, 1), in.uv, in.position); }
fn rail(t: f32, wide: f32, pixel: f32) -> f32 { let w = max(wide, pixel); return exp(-pow2(t / w)) * wide / w; }
@fragment fn paint(v: Vary) -> @location(0) vec4f {
  let t = v.q.y; let px = fwidth(v.q) + 1e-5; let post = mix(step(0.94, fract(v.q.x / 3.0)), 0.06, smoothstep(0.1, 0.6, px.x)); let a = (1.0 - t) * 0.1 + rail(t - 0.97, 0.035, px.y) * 3.2 + rail(t - 0.02, 0.03, px.y) * 1.6 + post * 0.22;
  return vec4f(m.c * a * (0.875 + 0.125 * sin(v.q.x * 0.6 - g.time * 5.0)) * (1.0 - airAmount(v.at, g.eye)), 1);
}` })
/** Gives back everything under an object to the graphics card. */
export const scrap = (o: Object3D) => o.traverse((x: any) => { if (x.isMesh) { x.geometry.dispose(); for (const m of [x.material].flat()) m.dispose(); x.dispose?.() } })
/** A band of quads from rows of points. */
export function strip(rows: P3[][], uvs?: [number, number][][]): BufferGeometry {
  const C = rows[0].length, p = new Float32Array(rows.length * C * 3), t = new Float32Array(rows.length * C * 2), i: number[] = []; rows.forEach((r, a) => r.forEach((q, b) => { p.set(q, (a * C + b) * 3); if (uvs) t.set(uvs[a][b], (a * C + b) * 2) }))
  for (let a = 0; a < rows.length - 1; a++) for (let b = 0; b < C - 1; b++) { const x = a * C + b, y = x + C; i.push(x, y, x + 1, x + 1, y, y + 1) } const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(p, 3)); g.setAttribute('uv', new BufferAttribute(t, 2)); g.setIndex(i); g.computeVertexNormals(); g.computeBoundingSphere(); return g
}
