// Small solid pieces thrown about by effects: stones, splinters, coins, leaves. One instanced mesh for each kind, in the solid scene, so the real lights fall on them.
import { BufferAttribute, BufferGeometry, Color, CylinderGeometry, DynamicDrawUsage, Float32BufferAttribute, IcosahedronGeometry, InstancedMesh, Matrix4, MeshStandardMaterial, OctahedronGeometry, Quaternion, Vector3 } from 'three'
import type { Game } from '../game'
import { Rng, fxRng } from '../core/math'
import { hook, type Hook } from '../gpu/shader'
import type { Layer } from './recipe'

interface BitKind { geo: () => BufferGeometry; rough: number; metal: number; /** Every face is flat. */ facets?: 1; glow?: number; /** Falls like a leaf. */ flutter?: number; /** Rests this far above the ground, for a piece of size 1. */ rest: number; /** Lies flat when it lands. */ flat?: 1 }
/** A sheet from an outline: points up the right side, mirrored, bent along its length. */
function sheet(side: [number, number][], bend: number, curl: number): BufferGeometry {
  const pos: number[] = [], idx: number[] = [], z = (x: number, y: number) => bend * (0.25 - y * y) + curl * Math.abs(x)
  const n = side.length * 3; for (const _ of [0, 1]) side.forEach(([x, y]) => pos.push(-x, z(x, y), y, 0, z(0, y), y, x, z(x, y), y)) // its back has corners of its own, which look the other way
  for (let i = 0; i < side.length - 1; i++) { const a = i * 3; for (const k of [0, 1]) { const q = [a + k, a + k + 1, a + k + 4, a + k, a + k + 4, a + k + 3]; idx.push(...q, ...q.reverse().map((j) => j + n)) } }
  const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g
}
function rough(g: BufferGeometry, seed: string, amount: number, sx = 1, sy = 1, sz = 1): BufferGeometry {
  const r = new Rng(seed), p = g.attributes.position as BufferAttribute, seen = new Map<string, number>()
  for (let i = 0; i < p.count; i++) { const k = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => v.toFixed(3)).join(); let f = seen.get(k); if (f === undefined) seen.set(k, f = 1 + r.range(-amount, amount)); p.setXYZ(i, p.getX(i) * f * sx, p.getY(i) * f * sy, p.getZ(i) * f * sz) }
  g.computeVertexNormals(); return g
}
/** A shape turned around z: [radius, z] from its bottom to its top. */
function lathe(profile: [number, number][], n: number): BufferGeometry {
  const pos: number[] = [], idx: number[] = []
  profile.forEach(([r, z]) => { for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2; pos.push(Math.cos(a) * r, Math.sin(a) * r, z) } })
  for (let j = 0; j < profile.length - 1; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + n + 1; idx.push(a, a + 1, b + 1, a, b + 1, b) }
  const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(pos, 3)); g.setIndex(idx); const f = g.toNonIndexed(); f.computeVertexNormals(); return f
}
const kinds = {
  rock: { geo: () => rough(new IcosahedronGeometry(0.5, 0), 'rock', 0.24, 1, 0.8, 0.9), rough: 0.95, metal: 0, facets: 1, rest: 0.36 },
  splinter: { geo: () => rough(new OctahedronGeometry(0.5, 0), 'wood', 0.12, 0.22, 0.16, 1.15), rough: 0.9, metal: 0, facets: 1, rest: 0.07, flat: 1 },
  metal: { geo: () => rough(new CylinderGeometry(0.5, 0.42, 0.07, 5), 'metal', 0.18, 1, 1, 0.7), rough: 0.42, metal: 0.85, facets: 1, rest: 0.05, flat: 1 },
  glass: { geo: () => rough(new CylinderGeometry(0.5, 0.5, 0.03, 3), 'glass', 0.2, 0.7, 1, 1), rough: 0.05, metal: 0.1, facets: 1, glow: 0.12, rest: 0.03, flat: 1 },
  ice: { geo: () => rough(new OctahedronGeometry(0.5, 0), 'ice', 0.1, 0.42, 0.42, 1), rough: 0.12, metal: 0, facets: 1, glow: 0.28, rest: 0.18, flat: 1 },
  gem: { geo: () => { const g = new CylinderGeometry(0.28, 0.5, 0.2, 8); g.translate(0, 0.1, 0); const c = lathe([[0.5, 0], [0, 0.52]], 8); c.rotateX(Math.PI / 2); return merge([g.toNonIndexed(), c]) }, rough: 0.06, metal: 0.05, facets: 1, glow: 0.35, rest: 0.4 },
  coin: { geo: () => lathe([[0, -0.028], [0.36, -0.028], [0.39, -0.055], [0.5, -0.055], [0.5, 0.055], [0.39, 0.055], [0.36, 0.028], [0, 0.028]], 18).rotateX(Math.PI / 2), rough: 0.3, metal: 0.85, glow: 0.3, rest: 0.06, flat: 1 },
  shell: { geo: () => lathe([[0, -0.5], [0.2, -0.5], [0.2, -0.43], [0.13, -0.4], [0.17, -0.36], [0.15, 0.3], [0.13, 0.5], [0, 0.5]], 9), rough: 0.3, metal: 1, rest: 0.17, flat: 1 },
  bone: { geo: () => lathe([[0, -0.5], [0.14, -0.47], [0.19, -0.38], [0.09, -0.28], [0.07, 0], [0.09, 0.28], [0.19, 0.38], [0.14, 0.47], [0, 0.5]], 7), rough: 0.7, metal: 0, rest: 0.14, flat: 1 },
  leaf: { geo: () => sheet([[0.02, -0.5], [0.2, -0.3], [0.27, -0.05], [0.18, 0.25], [0.01, 0.5]], 0.35, 0.35), rough: 0.75, metal: 0, glow: 0.12, flutter: 1, rest: 0.05, flat: 1 },
  petal: { geo: () => sheet([[0.05, -0.42], [0.25, -0.15], [0.33, 0.12], [0.24, 0.36], [0.05, 0.4]], 0.6, 0.3), rough: 0.7, metal: 0, glow: 0.2, flutter: 1.2, rest: 0.05, flat: 1 },
  feather: { geo: () => sheet([[0.015, -0.5], [0.03, -0.32], [0.13, -0.22], [0.15, 0.1], [0.1, 0.36], [0.01, 0.5]], 0.5, 0.25), rough: 0.85, metal: 0, glow: 0.15, flutter: 1.5, rest: 0.05, flat: 1 },
  paper: { geo: () => sheet([[0.3, -0.5], [0.3, 0], [0.3, 0.5]], 0.5, 0), rough: 0.45, metal: 0, glow: 0.3, flutter: 0.9, rest: 0.03, flat: 1 },
} satisfies Record<string, BitKind>
export type BitName = keyof typeof kinds
export const BITS = kinds as Record<BitName, BitKind>
function merge(list: BufferGeometry[]): BufferGeometry { const pos: number[] = []; for (const g of list) pos.push(...(g.attributes.position.array as any)); const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return g }

const S = 27, _m = new Matrix4(), _q = new Quaternion(), _v = new Vector3(), _s = new Vector3(), _c = new Color(), _flat = new Quaternion(), UP = new Vector3(0, 1, 0)
/** x y z, speed, turn (4), spin (3), size, age, life, floor, rest, tallness, seed, layer number, emitter, orbit */
const enum B { x, y, z, vx, vy, vz, qx, qy, qz, qw, sx, sy, sz, size, age, life, floor, rest, flutter, seed, layer, em, still, bounce, drag, gravity, wind }

/** What shines by itself does so in its own colour. */
const GLOW: Hook = { name: 'bits', surface: 's.glow *= v.color.rgb;' }
class Heap {
  readonly mesh: InstancedMesh; readonly d: Float32Array; n = 0
  constructor(readonly kind: BitKind, readonly cap: number, shadow: boolean) {
    // All kinds wear one shader and have the same numbers at their corners, so that one empty heap makes it ready for every effect of the game.
    const m = hook(new MeshStandardMaterial({ roughness: kind.rough, metalness: kind.metal, emissive: 0xffffff, emissiveIntensity: kind.glow ?? 0 }), GLOW); let geo = kind.geo(); if (kind.facets) { if (geo.index) geo = geo.toNonIndexed(); geo.computeVertexNormals() } geo.deleteAttribute('uv')
    this.mesh = new InstancedMesh(geo, m, cap); this.mesh.instanceMatrix.setUsage(DynamicDrawUsage); this.mesh.setColorAt(0, _c.set(0xffffff)); this.mesh.instanceColor!.setUsage(DynamicDrawUsage)
    this.mesh.frustumCulled = false; this.mesh.castShadow = shadow; this.mesh.receiveShadow = true; this.mesh.count = 0; this.mesh.name = 'bits'; this.mesh.userData.noCollide = true; this.d = new Float32Array(cap * S)
  }
}
export class Bits {
  private heaps = new Map<BitName, Heap>(); private layers: Layer[] = []; private index = new Map<Layer, number>()
  constructor(readonly g: Game, private shed: (l: Layer, x: number, y: number, z: number, vx: number, vy: number, vz: number, em: number, scale: number, many: boolean) => void) {}
  /** Two empty heaps, a solid and a thin one, that wait in the scene unseen: with their shaders there, the first chip of a fight is seen at once. */ ready() { return (['rock', 'leaf'] as const).map((k) => { const m = this.heap(k).mesh; m.visible = false; this.g.scene.add(m); return m }) }
  get count() { let n = 0; for (const h of this.heaps.values()) n += h.n; return n }
  private heap(name: BitName) { let h = this.heaps.get(name); if (!h) { const q = this.g.render.quality; this.heaps.set(name, h = new Heap(BITS[name], q.name === 'low' ? 160 : 400, q.name === 'high' || q.name === 'ultra')) } return h }
  add(l: Layer, x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, life: number, floor: number, delay: number, em: number) {
    const h = this.heap(l.o.mesh!), R = fxRng, i = h.n < h.cap ? h.n++ : Math.floor(R.next() * h.cap), k = i * S, d = h.d, o = l.o; let li = this.index.get(l); if (li === undefined) this.index.set(l, li = this.layers.push(l) - 1)
    const a = R.next() * 6.283, b = Math.acos(R.next() * 2 - 1); _q.setFromAxisAngle(_v.set(Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a)), R.next() * 6.283)
    const f = h.kind.flutter ?? 0, w = (l.spin[0] || l.spin[1] ? R.range(l.spin[0], l.spin[1]) : f ? 3 : 14), turn = () => (R.next() - 0.5) * 2 * w
    d.set([x, y, z, vx, vy, vz, _q.x, _q.y, _q.z, _q.w, turn(), turn(), turn(), size, -delay, life, floor, h.kind.rest * size, f, R.next(), li, em, 0, o.bounce ?? (f ? 0 : 0.42), o.drag ?? (f ? 2.6 : 0.25), o.gravity ?? (f ? 3.4 : 18), o.wind ?? (f ? 1 : 0.1)], k)
    h.mesh.instanceColor!.setXYZ(i, 1, 1, 1); _c.copy(l.colors[Math.floor(R.next() * l.colors.length)]).multiplyScalar(R.range(0.82, 1.12)); h.mesh.setColorAt(i, _c); h.mesh.instanceColor!.needsUpdate = true
  }
  step(dt: number, wx: number, wz: number, em: Float32Array, EM: number) {
    const { rigs, pipeline } = this.g.render, ink = pipeline.post.ink > 0
    /** What flies into an eye shrinks before it fills the picture. */
    const clear = (x: number, y: number, z: number, size: number) => { let k = 1; for (const r of rigs) { const p = r.three.position, d = Math.hypot(p.x - x, p.y - y, p.z - z); if (d < size * 3 + 0.3) k = Math.min(k, Math.max(0, (d - size * 0.5) / (size * 2.5 + 0.3))) } return k }
    for (const h of this.heaps.values()) {
      // Ink lines are drawn around everything in the depth picture, and would swallow such small things. Thin ones never need to be in it.
      const m = h.mesh.material as MeshStandardMaterial, out = ink || !!h.kind.flutter; if (m.transparent !== out) { m.transparent = out; m.depthWrite = !out }
      if (!h.n) { h.mesh.count = 0; h.mesh.visible = false; continue }
      h.mesh.visible = true; if (!h.mesh.parent) this.g.scene.add(h.mesh)
      const d = h.d, col = h.mesh.instanceColor!, mat = h.mesh.instanceMatrix.array as Float32Array
      for (let i = 0, k = 0; i < h.n;) {
        const age = d[k + B.age] += dt, life = d[k + B.life], l = this.layers[d[k + B.layer]], scale = d[k + B.size] / (l.sizes[0] || 1)
        if (age >= life) {
          if (l.end) for (const s of l.end) this.shed(s, d[k], d[k + 1], d[k + 2], d[k + 3], d[k + 4], d[k + 5], d[k + B.em], scale, true)
          const last = --h.n; if (i < last) { d.copyWithin(k, last * S, last * S + S); col.copyAt(i, col, last); col.needsUpdate = true } continue
        }
        const e = d[k + B.em] * EM, stick = l.o.stick ?? 0; if (stick && e) { d[k] += em[e] * stick; d[k + 1] += em[e + 1] * stick; d[k + 2] += em[e + 2] * stick }
        if (age > 0 && !d[k + B.still]) {
          const f = d[k + B.flutter], drag = d[k + B.drag] * dt, slow = 1 / (1 + drag), blow = drag * d[k + B.wind], s = d[k + B.seed]
          let vx = d[k + 3], vy = d[k + 4] - d[k + B.gravity] * dt, vz = d[k + 5]
          if (f) { const t = age * (2.1 + s * 1.7) + s * 40; vx += Math.sin(t) * 5.5 * f * dt; vz += Math.cos(t * 0.83 + s * 9) * 5.5 * f * dt; vy += Math.abs(Math.sin(t)) * 1.6 * f * dt }
          vx = (vx + blow * wx) * slow; vy *= slow; vz = (vz + blow * wz) * slow
          d[k] += vx * dt; d[k + 1] += vy * dt; d[k + 2] += vz * dt
          if (l.trail && fxRng.next() < (l.trail[0].o.rate ?? 12) * dt * Math.min(1, Math.hypot(vx, vy, vz) * 0.4)) for (const s of l.trail) this.shed(s, d[k], d[k + 1], d[k + 2], vx, vy, vz, d[k + B.em], scale, false)
          const low = d[k + B.floor] + d[k + B.rest], b = d[k + B.bounce]
          if (b >= 0 && d[k + 1] < low && vy <= 0) {
            d[k + 1] = low; if (l.land && vy < -2) for (const s of l.land) this.shed(s, d[k], d[k + B.floor], d[k + 2], vx, vy, vz, d[k + B.em], scale, true)
            if (vy < -1.1) { vy = -vy * b * (0.7 + 0.6 * s); vx *= 0.66; vz *= 0.66; for (let a = 0; a < 3; a++) d[k + B.sx + a] = (fxRng.next() - 0.5) * 16 }
            else { vy = 0; vx *= 1 - 6 * dt; vz *= 1 - 6 * dt; if (vx * vx + vz * vz < 0.02) { d[k + B.still] = 1; if (h.kind.flat) { _q.set(d[k + 6], d[k + 7], d[k + 8], d[k + 9]); _v.copy(UP).applyQuaternion(_q); _flat.setFromUnitVectors(_v, _s.copy(UP).multiplyScalar(_v.y < 0 ? -1 : 1)).multiply(_q); d[k + 6] = _flat.x; d[k + 7] = _flat.y; d[k + 8] = _flat.z; d[k + 9] = _flat.w } } for (let a = 0; a < 3; a++) d[k + B.sx + a] *= 1 - 5 * dt }
          }
          d[k + 3] = vx; d[k + 4] = vy; d[k + 5] = vz
          // turn by the spin
          const qx = d[k + 6], qy = d[k + 7], qz = d[k + 8], qw = d[k + 9], ax = d[k + B.sx] * dt * 0.5, ay = d[k + B.sy] * dt * 0.5, az = d[k + B.sz] * dt * 0.5
          let nx = qx + ax * qw + ay * qz - az * qy, ny = qy + ay * qw + az * qx - ax * qz, nz = qz + az * qw + ax * qy - ay * qx, nw = qw - ax * qx - ay * qy - az * qz; const len = 1 / Math.hypot(nx, ny, nz, nw)
          nx *= len; ny *= len; nz *= len; nw *= len; d[k + 6] = nx; d[k + 7] = ny; d[k + 8] = nz; d[k + 9] = nw
        }
        const t = age / life, size = age < 0 ? 0 : d[k + B.size] * Math.min(1, age * 22 + 0.3) * (t > 0.82 ? (1 - t) / 0.18 : 1) * clear(d[k], d[k + 1], d[k + 2], d[k + B.size])
        _m.compose(_v.set(d[k], d[k + 1], d[k + 2]), _q.set(d[k + 6], d[k + 7], d[k + 8], d[k + 9]), _s.setScalar(size)); _m.toArray(mat, i * 16)
        i++; k += S
      }
      h.mesh.count = h.n; h.mesh.instanceMatrix.clearUpdateRanges(); h.mesh.instanceMatrix.addUpdateRange(0, h.n * 16); h.mesh.instanceMatrix.needsUpdate = true
    }
  }
  clear() { for (const h of this.heaps.values()) { h.n = 0; h.mesh.count = 0; h.mesh.removeFromParent() } }
}
