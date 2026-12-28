// Little people, animals, carts, sails and flags by the dozen: each kind is one drawing, and their limbs move on the graphics card.
import { BufferAttribute, BufferGeometry, DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, Object3D, Quaternion, Vector3 } from 'three'
import type { Game } from '../game'
import { hook, type Hook } from '../gpu/shader'
import { toColor, type Tint } from '../core/math'
import { Late, paintOf } from '../render/late'

/** What a part does, by the name it has in the model. A name that ends in _dye takes the colour of its owner. */
const LIMBS: Record<string, number> = { leg_l: 1, leg_r: 2, arm_l: 3, arm_r: 4, head: 5, wheel: 6, sail: 7, wing_l: 8, wing_r: 9, flag: 10, tail: 11, spin: 12, leaf: 13 }
/** @internal Moves the limbs of whatever join() made. aLimb: the joint and what hangs on it; iAct of every copy: where in its stride it is, how fast it walks, what it works at, and a number of its own. The town's houses and trees move the same way. */
export const LIMBED: Hook = {
  name: 'limbs', alike: true, attrs: 'aLimb: vec4f, iAct: vec4f',
  defs: /* wgsl */`
fn aroundX(a: f32) -> mat3x3f { let s = sin(a); let c = cos(a); return mat3x3f(1, 0, 0, 0, c, s, 0, -s, c); }
fn aroundY(a: f32) -> mat3x3f { let s = sin(a); let c = cos(a); return mat3x3f(c, 0, -s, 0, 1, 0, s, 0, c); }
fn aroundZ(a: f32) -> mat3x3f { let s = sin(a); let c = cos(a); return mat3x3f(c, s, 0, -s, c, 0, 0, 0, 1); }
fn limb(kind: f32, act: vec4f) -> mat3x3f {
  let sw = sin(act.x); let w = act.y; let work = max(0.0, act.z); let cheer = max(0.0, -act.z); let t = g.time + act.w * 7.0; let beat = fract(t * 0.85); let chop = select(1.0 - smoothstep(0.55, 0.7, beat), smoothstep(0.0, 0.55, beat), beat < 0.55);
  switch i32(floor(kind + 0.5)) {
    case 1: { return aroundX(sw * 0.75 * w); } case 2: { return aroundX(-sw * 0.75 * w); }
    case 3: { return aroundX(-sw * 0.6 * w - work * (0.7 + 1.2 * chop) - cheer * (2.8 + 0.3 * sin(t * 11.0))); } case 4: { return aroundX(sw * 0.6 * w - work * (0.7 + 1.7 * chop) - cheer * (2.8 - 0.3 * sin(t * 11.0))); }
    case 5: { return aroundY(sin(t * 0.7) * 0.45 * (1.0 - w)) * aroundX(work * (0.35 + 0.1 * sin(t * 5.0))); } case 6: { return aroundX(act.x); } case 7: { return aroundZ(t * 0.8); }
    case 8: { return aroundZ(sin(t * 8.0) * 0.7 * w + 0.08); } case 9: { return aroundZ(-sin(t * 8.0) * 0.7 * w - 0.08); }
    case 11: { return aroundY(sin(t * 5.0) * 0.5); } case 12: { return aroundY(t * 0.7); } default: { return mat3x3f(1, 0, 0, 0, 1, 0, 0, 0, 1); }
  }
}`,
  vertex: /* wgsl */`
    let at = in.aLimb.xyz; let turned = limb(in.aLimb.w, in.iAct); n = turned * n;
    if (floor(in.aLimb.w + 0.5) == 10.0) { let d = length(p.xz - at.xz); let t = g.time + in.iAct.w * 7.0; p.z += sin(t * 4.5 - d * 7.0) * d * 0.22; p.y += sin(t * 3.1 - d * 5.0) * d * 0.08; } // a flag
    p = turned * (p - at) + at;`,
}
const PUPPET: Hook = { name: 'puppets', attrs: 'gMat: vec3f, aDye: f32, iDye: vec3f', vary: 'gMat: vec3f', vertex: 'v.gMat = in.gMat; c = vec4f(c.rgb * mix(vec3f(1), in.iDye, in.aDye), c.a);', surface: 's.rough *= clamp(v.gMat.x, 0.08, 1.0); s.metal *= saturate(wrap(v.gMat.y + 0.001, 2.0)); s.glow += s.albedo * v.gMat.z * 2.2;' }

/** One of them. Write to it as you like; it is drawn where it says. */
export interface Puppet { x: number; y: number; z: number; yaw: number; roll: number; scale: number; /** Where in its stride it is. */ phase: number; /** 0 stands, 1 walks. */ walk: number; /** 1 works or grazes, -1 throws up its arms. */ work: number; seed: number; seen: boolean }
/** A limb that waves as cloth does: see LIMBED. */
const FLAG = 10
const _m = new Matrix4(), _q = new Quaternion(), _p = new Vector3(), _s = new Vector3(), UP = new Vector3(0, 1, 0), _q2 = new Quaternion(), AHEAD = new Vector3(0, 0, 1)

/** Three numbers for every corner, however the shape keeps them. */
function numbers(g: BufferGeometry, name: string): ArrayLike<number> | undefined { const a = g.attributes[name], same = paintOf(g, name); if (same || !a) return same?.array; const d = new Float32Array(a.count * 3); for (let i = 0; i < a.count; i++) { d[i * 3] = a.getX(i); d[i * 3 + 1] = a.getY(i); d[i * 3 + 2] = a.getZ(i) } return d }
/** All meshes of a model in one, each corner knowing its limb. */
export function join(root: Object3D): BufferGeometry {
  const list: Mesh[] = []; let n = 0, many = 0, flags = false; root.updateMatrixWorld(true); root.traverse((o) => { const m = o as Mesh; if (!m.isMesh) return; const g = m.geometry, c = g.attributes.position.count; list.push(m); n += c; many += g.index?.count ?? c })
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), mat = new Float32Array(n * 3), limb = new Float32Array(n * 4), dye = new Float32Array(n), idx = n > 65535 ? new Uint32Array(many) : new Uint16Array(many), paints: [BufferGeometry, number][] = []; let v = 0, f = 0
  for (const m of list) {
    const g = m.geometry, count = g.attributes.position.count, P = numbers(g, 'position')!, N = numbers(g, 'normal')!, G = numbers(g, 'gMat'), base = v, E = m.matrixWorld.elements; let name = m.name, up: Object3D | null = m; while (!name && (up = up!.parent)) name = up.name; paints.push([g, base])
    const dyed = +name.endsWith('_dye'), kind = LIMBS[name.replace(/_dye$/, '').replace(/\d+$/, '')] ?? 0; flags ||= kind === FLAG && count > 0
    for (let i = 0, o = v * 3; i < count * 3; i += 3, o += 3, v++) {
      const x = P[i], y = P[i + 1], z = P[i + 2], a = N[i], b = N[i + 1], c = N[i + 2], nx = E[0] * a + E[4] * b + E[8] * c, ny = E[1] * a + E[5] * b + E[9] * c, nz = E[2] * a + E[6] * b + E[10] * c, l = 1 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1), q = v * 4
      pos[o] = E[0] * x + E[4] * y + E[8] * z + E[12]; pos[o + 1] = E[1] * x + E[5] * y + E[9] * z + E[13]; pos[o + 2] = E[2] * x + E[6] * y + E[10] * z + E[14]; nor[o] = nx * l; nor[o + 1] = ny * l; nor[o + 2] = nz * l
      if (G) { mat[o] = G[i]; mat[o + 1] = G[i + 1]; mat[o + 2] = Math.max(0, G[i + 2]) } else mat[o] = 0.9; limb[q] = E[12]; limb[q + 1] = E[13]; limb[q + 2] = E[14]; limb[q + 3] = kind; dye[v] = dyed
    }
    const ix = g.index; if (ix) for (let i = 0, a = ix.array; i < a.length; i++) idx[f++] = base + a[i]; else for (let i = 0; i < count; i++) idx[f++] = base + i
  }
  const g = new BufferGeometry(), col = new Float32Array(n * 3), paint = new Late(col, 3), put = (n: string, a: Float32Array, k: number) => g.setAttribute(n, new BufferAttribute(a, k)); put('position', pos, 3); put('normal', nor, 3); g.setAttribute('color', paint)
  for (const [g, at] of paints) { const a = g.attributes.color; if (a instanceof Late && a.late) { paint.take(a, at * 3); continue } const C = numbers(g, 'color'); if (C) col.set(C, at * 3); else col.fill(1, at * 3, (at + g.attributes.position.count) * 3) }
  put('gMat', mat, 3); put('aLimb', limb, 4); put('aDye', dye, 1); g.setIndex(new BufferAttribute(idx, 1)); g.computeBoundingSphere(); if (flags) g.userData.keep = Uint8Array.from({ length: n }, (_, i) => +(limb[i * 4 + 3] === FLAG)) /* flat at rest, and yet it needs all its corners */; return g
}
let worn: MeshStandardMaterial | undefined
const material = () => { if (!worn) { worn = hook(hook(new MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 }), LIMBED), PUPPET); worn.name = 'puppets' } return worn }

/** Everybody of one kind. */
export class Puppets {
  readonly list: Puppet[] = []; readonly mesh: InstancedMesh; private act: InstancedBufferAttribute; private dye: InstancedBufferAttribute
  constructor(g: Game, model: Object3D, readonly most: number, shadow = true) {
    const geo = join(model), dyn = (k: number) => { const a = new InstancedBufferAttribute(new Float32Array(most * k), k); a.setUsage(DynamicDrawUsage); return a }
    const m = this.mesh = new InstancedMesh(geo, material(), most); Object.assign(m, { perCopy: { iAct: this.act = dyn(4), iDye: this.dye = dyn(3) } }); m.name = 'puppets'; m.instanceMatrix.setUsage(DynamicDrawUsage); m.count = 0; m.frustumCulled = false; m.castShadow = shadow; m.receiveShadow = true; m.userData.noCollide = m.userData.noRoof = true; g.scene.add(m)
    g.onEnd(() => { geo.dispose(); m.dispose() })
  }
  add(x: number, y: number, z: number, o: Partial<Puppet> & { dye?: Tint } = {}): Puppet {
    const { dye, ...rest } = o, i = Math.min(this.list.length, this.most - 1), p: Puppet = { x, y, z, yaw: 0, roll: 0, scale: 1, phase: 0, walk: 0, work: 0, seed: i * 0.37, seen: true, ...rest }; this.list[i] = p; this.clothe(i, dye ?? '#ffffff'); this.mesh.count = this.list.length; return p
  }
  /** Gives the i-th of them clothes of another colour. */ clothe(i: number, dye: Tint) { const c = toColor(dye); this.dye.setXYZ(i, c.r, c.g, c.b); this.dye.needsUpdate = true }
  /** Call once a frame after moving them. */
  draw() {
    const a = this.act.array as Float32Array, l = this.list
    for (let i = 0; i < l.length; i++) { const p = l[i]; _q.setFromAxisAngle(UP, p.yaw); if (p.roll) _q.multiply(_q2.setFromAxisAngle(AHEAD, p.roll)); const s = p.seen ? p.scale : 0; this.mesh.setMatrixAt(i, _m.compose(_p.set(p.x, p.y, p.z), _q, _s.set(s, s, s))); const k = i * 4; a[k] = p.phase; a[k + 1] = p.walk; a[k + 2] = p.work; a[k + 3] = p.seed }
    this.mesh.instanceMatrix.needsUpdate = true; this.act.needsUpdate = true
  }
}
