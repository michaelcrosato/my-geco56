// Models made in code: bevelled, painted, softly shaded pieces joined into one mesh that is drawn as cheaply as a library model.
import { BoxGeometry, BufferAttribute, BufferGeometry, CapsuleGeometry, CatmullRomCurve3, Color, CylinderGeometry, ExtrudeGeometry, IcosahedronGeometry, LatheGeometry, Matrix4, Mesh, MeshStandardMaterial, Object3D, Quaternion, Euler, Shape, SphereGeometry, TorusGeometry, Vector2, Vector3 } from 'three'
import type { Game, Plugin } from '../game'
import { check, fail, suggest, legless } from '../core/errors'
import { clamp, fbm, noise3, Rng, toColor, type Tint } from '../core/math'
import { boxGeometry, Prop, type PropOptions, type Steered } from '../world/props'
import type { Hero } from '../char/hero'
import { partsOf } from './batch'
import { loft } from '../kit/garage/bodyshop'

export interface SculptOptions {
  /** Softly darkens creases and undersides, 0..1. Default 0.8. */
  shade?: number
  /** Lightens towards the top and darkens towards the bottom, 0..1. Default 0.25. */
  fade?: number
  /** Small random differences of colour between pieces, 0..1. Default 0.12. */
  vary?: number
  /** Bends straight edges a little, as if made by hand, in metres. Default 0. */
  wobble?: number
  /** Changes the random details. */
  seed?: number
  /** Metres between the seams of 'hull' and 'windows'. Default from the size of the model. */
  plates?: number
  /** How worn 'hull' looks, 0 fresh from the yard to 1. Default 0.5. */
  wear?: number
  /** How it is solid when placed: 'box', 'hull', 'mesh', 'cylinder' or 'none'. Default 'hull'. */
  shape?: 'box' | 'hull' | 'mesh' | 'cylinder' | 'ball' | 'none'
}
/** How m.loft skins its slices. Turns run from 0, the left side, over the top (0.25) round to 1. */
export interface LoftOptions {
  /** How square its slices are: 2 is round, 6 a box with soft corners. Default 2.4. */
  square?: number
  /** The same for the half below its middle, for keels and flat bellies. */
  belly?: number
  /** Metres its rounded ends stick out: one number, or [back, front]. Default 0, flat. */
  cap?: number | [number, number]
  /** Skins only this stretch, 0 (back) to 1 (front): canopies, bands, engine rings. */
  part?: [number, number]
  /** Skins only this way round, in turns: [0.1, 0.4] is the top. */
  arc?: [number, number]
  /** Lifts the skin off the body, in metres, so that a stripe or a canopy lies on the same slices. */
  grow?: number
  /** Corners all the way round. Default 24. */
  sides?: number
}
export interface WingOptions {
  /** Metres the tip lies further back than the root. Default 0. */
  sweep?: number
  /** Metres the tip lies higher. Default 0. */
  rise?: number
  /** Metres thick at the root. Default a tenth of the root. */
  thick?: number
}
/** Surfaces by name: roughness, metal, glow. Hull and windows get their seams, wear and lights from the shader. */
const SURFACES: Record<string, { rough: number; metal: number; glow?: number; color?: string; plated?: number; /** Which scan lies over it in a level (level/fit.ts). */ skin?: number }> = {
  hull: { rough: 0.52, metal: 0.25, color: '#a9adb3', plated: 1 }, windows: { rough: 0.5, metal: 0.25, color: '#6f757e', plated: 2 },
  matte: { rough: 0.92, metal: 0, skin: 6 }, wood: { rough: 0.82, metal: 0, color: '#9a6a3c', skin: 3 }, stone: { rough: 0.95, metal: 0, color: '#9a9890', skin: 6 }, paint: { rough: 0.45, metal: 0, skin: 1 }, gloss: { rough: 0.18, metal: 0, skin: 9 }, plastic: { rough: 0.38, metal: 0, skin: 5 }, enamel: { rough: 0.24, metal: 0, skin: 7 }, leather: { rough: 0.55, metal: 0, color: '#3a2820', skin: 5 }, print: { rough: 0.95, metal: 0, color: '#c9c2ae', skin: 8 }, rubber: { rough: 0.95, metal: 0, color: '#26272b', skin: 5 }, cloth: { rough: 1, metal: 0, skin: 4 }, clay: { rough: 0.75, metal: 0, skin: 6 },
  metal: { rough: 0.36, metal: 1, color: '#b9bec6', skin: 2 }, iron: { rough: 0.6, metal: 0.85, color: '#5b5f66', skin: 2 }, gold: { rough: 0.24, metal: 1, color: '#ffc64a' }, copper: { rough: 0.32, metal: 1, color: '#d98452', skin: 2 }, chrome: { rough: 0.06, metal: 1, color: '#eef2f6' }, flesh: { rough: 0.42, metal: 0, skin: 10, color: '#6d2a22' }, ice: { rough: 0.16, metal: 0, skin: 11, color: '#8fa9b4' }, glow: { rough: 0.6, metal: 0, glow: 1 }, neon: { rough: 0.6, metal: 0, glow: 2.6 }, lamp: { rough: 0.6, metal: 0, glow: 1.6, color: '#ffd98a' },
}
type V3 = [number, number, number]
const _v = new Vector3(), _q = new Quaternion(), _e = new Euler(), _m = new Matrix4(), _c = new Color()

/** One or more pieces you can still move, bend and paint. Every method returns the piece, so calls can be chained. */
export class Piece {
  constructor(readonly geos: Raw[]) {}
  private each(f: (v: Vector3) => void) { for (const g of this.geos) { const p = g.pos; for (let i = 0; i < p.length; i += 3) { _v.set(p[i], p[i + 1], p[i + 2]); f(_v); p[i] = _v.x; p[i + 1] = _v.y; p[i + 2] = _v.z } g.moved = true } return this }
  private map(m: Matrix4) { return this.each((v) => v.applyMatrix4(m)) }
  /** Moves it. */
  at(x: number, y = 0, z = 0) { return this.map(_m.makeTranslation(x, y, z)) }
  /** Turns it by radians around x, y and z, about the origin. Turn before you move. */
  turn(x = 0, y = 0, z = 0) { return this.map(_m.makeRotationFromEuler(_e.set(x, y, z, 'YXZ'))) }
  scale(x: number, y = x, z = x) { this.map(_m.makeScale(x, y, z)); if (x * y * z < 0) for (const g of this.geos) for (let i = 0; i < g.idx.length; i += 3) { const t = g.idx[i]; g.idx[i] = g.idx[i + 1]; g.idx[i + 1] = t } return this }
  private span() { let lo = Infinity, hi = -Infinity; for (const g of this.geos) for (let i = 1; i < g.pos.length; i += 3) { lo = Math.min(lo, g.pos[i]); hi = Math.max(hi, g.pos[i]) } return [lo, hi - lo || 1] as const }
  /** Makes the top narrower (0.5 is half as wide) or wider. */
  taper(x: number, z = x) { const [lo, h] = this.span(); return this.each((v) => { const t = (v.y - lo) / h; v.x *= 1 + (x - 1) * t; v.z *= 1 + (z - 1) * t }) }
  /** Twists the top by some radians. */
  twist(a: number) { const [lo, h] = this.span(); return this.each((v) => { const t = (v.y - lo) / h * a, c = Math.cos(t), s = Math.sin(t), x = v.x; v.x = x * c + v.z * s; v.z = -x * s + v.z * c }) }
  /** Curves it towards +Z by some radians from bottom to top. */
  bend(a: number) { if (Math.abs(a) < 1e-4) return this; const [lo, h] = this.span(), R = h / a; return this.each((v) => { const t = (v.y - lo) / h * a, r = R - v.z; v.y = lo + r * Math.sin(t); v.z = R - r * Math.cos(t) }) }
  /** Bulges the middle outwards (or in, below 0). */
  bulge(k: number) { const [lo, h] = this.span(); return this.each((v) => { const t = (v.y - lo) / h, s = 1 + k * Math.sin(Math.PI * t); v.x *= s; v.z *= s }) }
  /** Roughens it: amount in metres, detail in bumps per metre. */
  noise(amount = 0.05, detail = 2, seed = 0) { return this.each((v) => { const x = v.x * detail + seed, y = v.y * detail, z = v.z * detail, a = noise3(x, y, z), b = noise3(x + 31, y, z), c = noise3(x, y + 47, z); v.x += a * amount; v.y += b * amount; v.z += c * amount }) }
  /** Paints it: any colour, and a surface name such as 'metal' or 'glow' if you like. */
  color(c: Tint, surface?: string) { toColor(c, _c); for (const g of this.geos) { g.color = [_c.r, _c.g, _c.b]; if (surface) surfaceOf(surface, g) } return this }
  /** Blends to another colour towards the top. */
  to(c: Tint) { toColor(c, _c); for (const g of this.geos) g.top = [_c.r, _c.g, _c.b]; return this }
  /** Flat facets, as if cut with a knife. */
  facets() { for (const g of this.geos) g.flat = true; return this }
}
interface Raw { pos: Float32Array; idx: Uint32Array | number[]; nor?: Float32Array; color: V3; top?: V3; rough: number; metal: number; glow: number; plated?: number; skin: number; fit?: Float32Array; /** A colour of its own for every corner, times the paint: stains, what shimmers through ice. */ shade?: Float32Array; flat: boolean; moved: boolean; part: string; crease: number }
const surfaceOf = (name: string, r: Raw) => { const s = SURFACES[name]; if (!s) fail(`There is no surface called "${name}".`, suggest(name, Object.keys(SURFACES))); r.rough = s.rough; r.metal = s.metal; r.glow = s.glow ?? 0; r.plated = s.plated ?? 0; r.skin = s.skin ?? 0 }

/** For every corner its place on its face in metres, and how large the face is: across and up, the grain along the longer side. Nothing where a shape has no faces. */
function metres(pos: Float32Array, g: BufferGeometry, shape: string): Float32Array {
  const nor = g.attributes.normal, uv = g.attributes.uv
  const n = pos.length / 3, out = new Float32Array(n * 4); if (!shape || !nor) return out; const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < pos.length; i++) { lo[i % 3] = Math.min(lo[i % 3], pos[i]); hi[i % 3] = Math.max(hi[i % 3], pos[i]) }
  const size = hi.map((v, i) => v - lo[i]), r = Math.max(size[0], size[2]) / 2, put = (i: number, u: number, v: number, w: number, h: number) => { out[i * 4] = u; out[i * 4 + 1] = v; out[i * 4 + 2] = w; out[i * 4 + 3] = h }
  // The faces of a box come one after the other, each with corners of its own.
  if (shape === 'box') for (const { start, count, materialIndex: f = 0 } of g.groups) for (let j = start; j < start + count; j++) { const k = g.index!.getX(j), a = f < 2 ? 2 : 0, b = f === 2 || f === 3 ? 2 : 1, [c, d] = size[a] >= size[b] ? [a, b] : [b, a]; put(k, pos[k * 3 + c] - lo[c], pos[k * 3 + d] - lo[d], size[c], size[d]) }
  else for (let i = 0; i < n; i++) { const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2]; if (Math.abs(nor.getY(i)) > 0.9 && size[1] < r * 6) put(i, x + r, z + r, 0, 0); else put(i, y - lo[1], uv.getX(i) * r * 6.2832 + 50, size[1], 1e3) }
  return out
}
/** Hands you pieces to build with. Sizes are metres; new pieces are centred on the origin, so move them with .at(x, y, z). */
export class Maker {
  /** @internal */ raws: Raw[] = []; private cur = { color: [0.8, 0.8, 0.8] as V3, rough: 0.85, metal: 0, glow: 0, plated: 0, skin: 6 }; private stack: Raw[][] = []; private partName = ''; /** @internal */ pivots = new Map<string, Vector3>()
  /** Random numbers for this model; always the same for the same seed. */
  readonly rng: Rng
  /** @internal Fewer triangles where nobody sees them: furniture, of which a level has hundreds. */ lean = false; /** @internal Worn like the place it stands in: every piece knows its own metres, for the scans that lie over it (level/fit.ts). */ worn?: MeshStandardMaterial
  constructor(seed: number) { this.rng = new Rng(seed) }
  /** Paint for the pieces that follow: a colour, a surface ('wood', 'stone', 'metal', 'gold', 'glow', 'cloth', 'gloss' …), or both. */
  paint(c: Tint, surface?: string) { const s = typeof c === 'string' ? SURFACES[c] : undefined; if (s) { if (s.color) { toColor(s.color, _c); this.cur.color = [_c.r, _c.g, _c.b] } Object.assign(this.cur, { rough: s.rough, metal: s.metal, glow: s.glow ?? 0, plated: s.plated ?? 0, skin: s.skin ?? 0 }) } else { toColor(c, _c); this.cur.color = [_c.r, _c.g, _c.b]; if (surface) { const x: any = {}; surfaceOf(surface, x); Object.assign(this.cur, x) } else if ((this.cur.glow || this.cur.metal) && !this.cur.plated) Object.assign(this.cur, { rough: 0.85, metal: 0, glow: 0 }) } return this }
  private add(g: BufferGeometry, crease = 0.7, shape = ''): Piece {
    const n = g.index ? g : g, p = n.attributes.position, idx = n.index ? Array.from(n.index.array) : Array.from({ length: p.count }, (_, i) => i), raw: Raw = { pos: new Float32Array(p.count * 3), idx, color: [...this.cur.color], rough: this.cur.rough, metal: this.cur.metal, glow: this.cur.glow, plated: this.cur.plated, skin: this.cur.skin, flat: false, moved: true, part: this.partName, crease }
    for (let i = 0; i < p.count; i++) { raw.pos[i * 3] = p.getX(i); raw.pos[i * 3 + 1] = p.getY(i); raw.pos[i * 3 + 2] = p.getZ(i) }
    if (this.worn) raw.fit = metres(raw.pos, n, shape)
    g.dispose(); this.raws.push(raw); for (const s of this.stack) s.push(raw); return new Piece([raw])
  }
  /** A box with bevelled edges. bevel in metres; 0 for sharp. */
  box(w: number, h = w, d = w, bevel = Math.min(w, h, d) * 0.1) { const div = (x: number) => Math.min(6, Math.max(1, Math.round(x / Math.max(w, h, d) * 3))); if (this.lean && (bevel < 0.007 || Math.min(w, h, d) < 0.03)) { const long = Math.max(w, h, d) > 0.7, n = (x: number) => long && x > 0.3 ? Math.min(3, Math.round(x / 0.4)) || 1 : 1; return this.add(new BoxGeometry(w, h, d, n(w), n(h), n(d)), 0.6, 'box') } if (bevel > 0) return this.add(boxGeometry(w, h, d, bevel), 0.7, 'box'); return this.add(new BoxGeometry(w, h, d, div(w), div(h), div(d)), 0.6, 'box') }
  ball(r: number, detail = r < 0.15 ? 10 : 20) { if (this.lean && r < 0.05) detail = Math.min(detail, 7); return this.add(new SphereGeometry(r, detail, Math.round(detail * 0.7)), 2) }
  /** A cylinder, prism (few sides) or cut cone (top smaller than r). */
  cylinder(r: number, h: number, o: { top?: number; sides?: number; bevel?: number } = {}) {
    const t = o.top ?? r, slim = this.lean && r < 0.06, sides = slim ? Math.min(o.sides ?? 9, r < 0.02 ? 6 : 9) : o.sides ?? Math.max(12, Math.min(this.lean ? 26 : 40, Math.round((this.lean ? 9 : 10) + r * 18))), b = slim ? 0 : Math.min(o.bevel ?? Math.min(r, h) * 0.12, r * 0.45, h * 0.45, t > 0.001 ? t * 0.9 : 1), pts: Vector2[] = [new Vector2(0, -h / 2)]
    const arc = (cx: number, cy: number, a0: number, a1: number) => { const k = this.lean ? 2 : 3; for (let i = 0; i <= k; i++) { const a = a0 + (a1 - a0) * i / k; pts.push(new Vector2(Math.max(0, cx + Math.cos(a) * b), cy + Math.sin(a) * b)) } }
    if (b > 0.0005) { arc(r - b, -h / 2 + b, -Math.PI / 2, 0); if (t > b * 1.01) arc(t - b, h / 2 - b, 0, Math.PI / 2); pts.push(new Vector2(0, h / 2)) } else pts.push(new Vector2(r, -h / 2), new Vector2(t, h / 2), new Vector2(0, h / 2))
    return this.add(new LatheGeometry(pts, sides), sides < 11 ? 0.5 : 0.75, 'round')
  }
  cone(r: number, h: number, sides?: number) { return this.cylinder(r, h, { top: 0.0001, sides }) }
  capsule(r: number, h: number) { return this.add(new CapsuleGeometry(r, Math.max(0.001, h - 2 * r), 6, 18), 2) }
  /** A ring lying flat; t is half its thickness. */
  ring(r: number, t: number, arc = Math.PI * 2) { return this.add(new TorusGeometry(r, t, t < 0.02 ? (this.lean ? 5 : 6) : t < 0.08 ? (this.lean ? 6 : 8) : 12, Math.max(12, Math.min(this.lean ? 32 : 96, Math.round((10 + 20 * Math.sqrt(r)) * Math.min(1, arc / 6.283 + 0.1)))), arc).rotateX(Math.PI / 2), 2) }
  /** Spins an outline around the y axis: [[radius, height], …] from bottom to top. Vases, domes, bells, wheels. */
  lathe(outline: [number, number][], sides = 28) { if (this.lean) sides = Math.min(sides, Math.round(12 + 30 * Math.max(...outline.map((p) => p[0])))); return this.add(new LatheGeometry(outline.map(([x, y]) => new Vector2(Math.max(0, x), y)), sides), 0.75, 'round') }
  /** Cuts a flat outline [[x, y], …] and gives it a thickness, with bevelled edges. Signs, gears, leaves, blades, roofs. */
  plate(outline: [number, number][], thick = 0.1, bevel = Math.min(0.04, thick * 0.3)) { const s = new Shape(outline.map(([x, y]) => new Vector2(x, y))), g = new ExtrudeGeometry(s, { depth: Math.max(0.001, thick - bevel * 2), bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 2, curveSegments: 10 }); g.translate(0, 0, -thick / 2 + bevel); return this.add(g, 0.6) }
  /** A pipe, rope, branch or tentacle through points. r may be a function of 0..1 along it. */
  tube(points: V3[], r: number | ((t: number) => number), sides = 10) {
    if (this.lean) sides = Math.min(sides, 8)
    const c = new CatmullRomCurve3(points.map((p) => new Vector3(...p)), false, 'centripetal'), n = Math.max(4, Math.min(60, Math.round(points.length * (this.lean ? 4.5 : 7)))), fr = c.computeFrenetFrames(n, false), pos: number[] = [], idx: number[] = [], rad = typeof r === 'function' ? r : () => r
    for (let i = 0; i <= n; i++) { const p = c.getPointAt(i / n), R = Math.max(0.0005, rad(i / n)); for (let j = 0; j < sides; j++) { const a = j / sides * Math.PI * 2, x = Math.cos(a) * R, y = Math.sin(a) * R; pos.push(p.x + fr.normals[i].x * x + fr.binormals[i].x * y, p.y + fr.normals[i].y * x + fr.binormals[i].y * y, p.z + fr.normals[i].z * x + fr.binormals[i].z * y) } }
    for (let i = 0; i < n; i++) for (let j = 0; j < sides; j++) { const a = i * sides + j, b = i * sides + (j + 1) % sides; idx.push(a, b, a + sides, b, b + sides, a + sides) }
    for (const [k, dir] of [[0, 1], [n, -1]] as const) { const p = c.getPointAt(k / n), v = pos.length / 3; pos.push(p.x, p.y, p.z); for (let j = 0; j < sides; j++) { const a = k * sides + j, b = k * sides + (j + 1) % sides; dir > 0 ? idx.push(v, b, a) : idx.push(v, a, b) } }
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setIndex(idx); return this.add(g, 1.1)
  }
  /** A straight pipe with bends of radius bend: exhausts, rails, hoses, frames. For soft curves use tube. */
  pipe(points: V3[], r: number, bend = r * 2.5, sides = 10) {
    if (!(points?.length > 1)) fail(`m.pipe() needs at least two points, it got ${points?.length ?? 0}.`, 'Example: m.pipe([[0, 0, 0], [0, 1, 0], [0, 1, 2]], 0.05).')
    const at: Vector3[] = [], P = points.map((p) => new Vector3(...p))
    P.forEach((p, i) => { if (!i || i === P.length - 1) { at.push(p); return } const a = P[i - 1].clone().sub(p), b = P[i + 1].clone().sub(p), k = Math.min(bend, a.length() * 0.49, b.length() * 0.49); a.setLength(k).add(p); b.setLength(k).add(p); for (let j = 0; j <= 4; j++) { const t = j / 4; at.push(a.clone().multiplyScalar((1 - t) ** 2).addScaledVector(p, 2 * t * (1 - t)).addScaledVector(b, t * t)) } })
    const way = at.map((_, i) => at[Math.min(at.length - 1, i + 1)].clone().sub(at[Math.max(0, i - 1)]).normalize()), n = new Vector3(0, 1, 0), pos: number[] = [], idx: number[] = []; if (Math.abs(way[0].y) > 0.9) n.set(1, 0, 0)
    at.forEach((p, i) => { const d = way[i]; n.addScaledVector(d, -n.dot(d)).normalize(); const b = new Vector3().crossVectors(d, n); for (let j = 0; j < sides; j++) { const a = j / sides * Math.PI * 2, x = Math.cos(a) * r, y = Math.sin(a) * r; pos.push(p.x + n.x * x + b.x * y, p.y + n.y * x + b.y * y, p.z + n.z * x + b.z * y) } })
    for (let i = 0; i < at.length - 1; i++) for (let j = 0; j < sides; j++) { const a = i * sides + j, b = i * sides + (j + 1) % sides; idx.push(a, b, a + sides, b, b + sides, a + sides) }
    for (const [k, front] of [[0, false], [at.length - 1, true]] as const) { const c = pos.length / 3; pos.push(at[k].x, at[k].y, at[k].z); for (let j = 0; j < sides; j++) { const a = k * sides + j, b = k * sides + (j + 1) % sides; front ? idx.push(c, a, b) : idx.push(c, b, a) } }
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setIndex(idx); return this.add(g, 1.1)
  }
  /**
   * A smooth body through slices from back to front: [[z, width, height, y], …]. Hulls of ships, boats and cars, fish, handles, helmets.
   * m.loft([[-3, 1, 0.8], [0, 1.4, 1], [3, 0.2, 0.2, -0.2]], { square: 3 }).
   */
  loft(slices: number[][], o: LoftOptions = {}) {
    check(o, 'LoftOptions', 'm.loft'); if (!(slices?.length > 1)) fail(`m.loft() needs at least two slices, it got ${slices?.length ?? 0}.`, 'Each is [z, width, height] or [z, width, height, y]: m.loft([[-2, 1, 0.8], [0, 1.4, 1], [2, 0.2, 0.2]]).')
    for (const s of slices) if (!(s?.length > 2) || s.some((v) => typeof v !== 'number' || Number.isNaN(v))) fail(`m.loft(): ${JSON.stringify(s)} is not a slice.`, 'A slice is [z, width, height] or [z, width, height, y], in metres.')
    const [back, front] = Array.isArray(o.cap) ? o.cap : [o.cap ?? 0, o.cap ?? 0], open = o.arc || o.part, n = o.square ?? 2.4
    const geo = loft(slices.map(([z, w, h, y = 0]) => ({ z, w: w / 2, h: h / 2, y, n, m: o.belly ?? n })), { ring: o.sides ?? 24, steps: 5, arc: o.arc, part: o.part, grow: o.grow, cap: open && o.cap === undefined ? [null, null] : [front, back] })
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(geo.p), 3)); g.setIndex(new BufferAttribute(new Uint32Array(geo.i), 1)); return this.add(g, 0.9)
  }
  /** One wing from its root at x = 0 to its tip at x = span; root and tip are metres from its front edge to its back edge. Put it in m.both(…) for a pair, turn it by z = π/2 for a fin. */
  wing(span: number, root: number, tip = root * 0.5, o: WingOptions = {}) {
    check(o, 'WingOptions', 'm.wing'); const T = o.thick ?? root * 0.1, ts = [0, 0.35, 0.7, 0.93, 1], ring = 14, pos: number[] = [], idx: number[] = []
    ts.forEach((t, i) => { const c = (root + (tip - root) * t) * (i === 4 ? 0.82 : 1), th = T * (1 - 0.62 * t) * (i === 4 ? 0.3 : 1), z0 = -(o.sweep ?? 0) * t; for (let j = 0; j < ring; j++) { const a = j / ring * Math.PI * 2, x = Math.cos(a), nose = 0.5 + 0.5 * x; pos.push(t * span, (o.rise ?? 0) * t + Math.sin(a) * th * 0.5 * (0.35 + 0.65 * Math.sqrt(Math.max(0, nose))) * 1.15, z0 + x * c / 2) } })
    for (let i = 0; i < ts.length - 1; i++) for (let j = 0; j < ring; j++) { const a = i * ring + j, b = i * ring + (j + 1) % ring; idx.push(a, a + ring, b, b, a + ring, b + ring) }
    for (const [k, out] of [[0, false], [ts.length - 1, true]] as const) { const v = pos.length / 3; let y = 0, z = 0; for (let j = 0; j < ring; j++) { y += pos[(k * ring + j) * 3 + 1] / ring; z += pos[(k * ring + j) * 3 + 2] / ring } pos.push(ts[k] * span, y, z); for (let j = 0; j < ring; j++) { const a = k * ring + j, b = k * ring + (j + 1) % ring; out ? idx.push(v, b, a) : idx.push(v, a, b) } }
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setIndex(idx); return this.add(g, 0.8)
  }
  /** A stone: rough, faceted, never the same twice. */
  rock(w: number, h = w * 0.7, d = w, detail = 2) { const g = new IcosahedronGeometry(0.5, detail), p = g.attributes.position, s = this.rng.range(0, 99); for (let i = 0; i < p.count; i++) { _v.fromBufferAttribute(p as any, i); const k = 1 + fbm(_v.x * 1.7 + s, _v.y * 1.7 + _v.z * 1.9, 3) * 0.55; _v.multiplyScalar(k); _v.y = Math.max(_v.y, -0.32); p.setXYZ(i, _v.x * w, (_v.y + 0.32) * h * 1.2, _v.z * d) } return this.add(g).facets() }
  /** Balls that melt together: [[x, y, z, r], …]. Clouds, bushes, dough, faces. blend is how far they reach for each other. */
  blob(balls: [number, number, number, number][], blend = 0.25, detail = 22) {
    const lo = new Vector3(Infinity, Infinity, Infinity), hi = lo.clone().negate(); for (const [x, y, z, r] of balls) { lo.min(_v.set(x - r, y - r, z - r)); hi.max(_v.set(x + r, y + r, z + r)) } const pad = blend * 0.5 + 0.02; lo.addScalar(-pad); hi.addScalar(pad)
    const size = Math.max(hi.x - lo.x, hi.y - lo.y, hi.z - lo.z) / detail, nx = Math.ceil((hi.x - lo.x) / size) + 1, ny = Math.ceil((hi.y - lo.y) / size) + 1, nz = Math.ceil((hi.z - lo.z) / size) + 1, k = blend || 1e-3
    const f = (x: number, y: number, z: number) => { let d = 1e9; for (const [a, b, c, r] of balls) { const X = x - a, Y = y - b, Z = z - c, e = Math.sqrt(X * X + Y * Y + Z * Z) - r, h = clamp(0.5 + 0.5 * (e - d) / k); d = e + (d - e) * h - k * h * (1 - h) } return d }
    return this.add(surfaceNets(nx, ny, nz, lo, size, f), 2)
  }
  /** Your own three.js geometry. */
  geometry(g: BufferGeometry) { return this.add(g.clone()) }
  /** Everything made inside fn, to move or paint together. */
  group(fn: () => void): Piece { const l: Raw[] = []; this.stack.push(l); fn(); this.stack.pop(); return new Piece(l) }
  /** Makes fn n times in a circle of radius r, each turned to face outwards. */
  around(n: number, r: number, fn: (i: number) => void, from = 0, to = Math.PI * 2) { const all: Raw[] = []; for (let i = 0; i < n; i++) { const a = from + (to - from) * i / (Math.abs(to - from) > 6.28 ? n : Math.max(1, n - 1)), p = this.group(() => fn(i)); p.at(0, 0, r).turn(0, a, 0); all.push(...p.geos) } return new Piece(all) }
  /** Makes fn n times in a line, step metres apart, centred. */
  row(n: number, step: number, fn: (i: number) => void, axis: 'x' | 'y' | 'z' = 'x') { const all: Raw[] = []; for (let i = 0; i < n; i++) { const o = (i - (n - 1) / 2) * step, p = this.group(() => fn(i)); p.at(axis === 'x' ? o : 0, axis === 'y' ? o : 0, axis === 'z' ? o : 0); all.push(...p.geos) } return new Piece(all) }
  /** Makes fn twice, the second time mirrored left to right. */
  both(fn: () => void) { const a = this.group(fn), b = this.group(fn); b.scale(-1, 1, 1); return new Piece([...a.geos, ...b.geos]) }
  /** A named part that can turn and move by itself later: entity.part('door'). pivot is its hinge. */
  part(name: string, pivot: V3, fn: () => void) { const was = this.partName; this.partName = name; this.pivots.set(name, new Vector3(...pivot)); const p = this.group(fn); this.partName = was; return p }
}
/** Meshes the zero surface of a distance function with smooth, even quads. */
export function surfaceNets(nx: number, ny: number, nz: number, lo: Vector3, size: number, f: (x: number, y: number, z: number) => number): BufferGeometry {
  const v = new Float32Array(nx * ny * nz), Y = nx, Z = nx * ny, id = new Int32Array(nx * ny * nz).fill(-1), pos: number[] = [], idx: number[] = [], OFF = [0, 1, Y, Y + 1, Z, Z + 1, Z + Y, Z + Y + 1]; let i = 0
  for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) v[i++] = f(lo.x + x * size, lo.y + y * size, lo.z + z * size)
  for (let z = 0; z < nz - 1; z++) for (let y = 0; y < ny - 1; y++) for (let x = 0; x < nx - 1; x++) {
    i = z * Z + y * Y + x; let inside = 0; for (let k = 0; k < 8; k++) if (v[i + OFF[k]] < 0) inside++; if (!inside || inside === 8) continue
    let n = 0, sx = 0, sy = 0, sz = 0
    for (let k = 0; k < 12; k++) { const a = EDGES[k][0], b = EDGES[k][1], p = v[i + OFF[a]], q = v[i + OFF[b]]; if (p < 0 === q < 0) continue; const t = p / (p - q); sx += (a & 1) + ((b & 1) - (a & 1)) * t; sy += (a >> 1 & 1) + ((b >> 1 & 1) - (a >> 1 & 1)) * t; sz += (a >> 2 & 1) + ((b >> 2 & 1) - (a >> 2 & 1)) * t; n++ }
    id[i] = pos.length / 3; pos.push(lo.x + (x + sx / n) * size, lo.y + (y + sy / n) * size, lo.z + (z + sz / n) * size)
  }
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; flip ? idx.push(a, c, b, a, d, c) : idx.push(a, b, c, a, c, d) }
  for (let z = 1; z < nz - 1; z++) for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) {
    i = z * Z + y * Y + x; const s = v[i] < 0
    if (s !== v[i + 1] < 0) quad(id[i - Y - Z], id[i - Z], id[i], id[i - Y], !s)
    if (s !== v[i + Y] < 0) quad(id[i - 1 - Z], id[i - 1], id[i], id[i - Z], !s)
    if (s !== v[i + Z] < 0) quad(id[i - 1 - Y], id[i - Y], id[i], id[i - 1], !s)
  }
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setIndex(idx); return g
}
const EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]]

/** Finds out quickly whether a short line meets any triangle. */
class Rays {
  private cells = new Map<number, number[]>(); private size: number; private last: Int32Array; private ray = 0
  constructor(private t: Float32Array, radius: number, private floor: number) {
    const n = t.length / 9, s = this.size = Math.max(radius / 10, 1e-3); this.last = new Int32Array(n)
    for (let i = 0; i < n; i++) {
      const o = i * 9, ax = Math.floor(Math.min(t[o], t[o + 3], t[o + 6]) / s), ay = Math.floor(Math.min(t[o + 1], t[o + 4], t[o + 7]) / s), az = Math.floor(Math.min(t[o + 2], t[o + 5], t[o + 8]) / s), bx = Math.floor(Math.max(t[o], t[o + 3], t[o + 6]) / s), by = Math.floor(Math.max(t[o + 1], t[o + 4], t[o + 7]) / s), bz = Math.floor(Math.max(t[o + 2], t[o + 5], t[o + 8]) / s)
      if ((bx - ax + 1) * (by - ay + 1) * (bz - az + 1) > 4000) continue
      for (let x = ax; x <= bx; x++) for (let y = ay; y <= by; y++) for (let z = az; z <= bz; z++) { const k = this.key(x, y, z), l = this.cells.get(k); l ? l.push(i) : this.cells.set(k, [i]) }
    }
  }
  private key(x: number, y: number, z: number) { return (x + 512) * 1048576 + (y + 512) * 1024 + (z + 512) }
  /** Distance to the first hit within max, or max. */
  cast(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number) {
    const s = this.size, last = this.last, ray = ++this.ray; let best = max; if (dy < -1e-6) { const g = (this.floor - oy) / dy; if (g > 0 && g < best) best = g }
    let x = Math.floor(ox / s), y = Math.floor(oy / s), z = Math.floor(oz / s); const sx = Math.sign(dx) || 1, sy = Math.sign(dy) || 1, sz = Math.sign(dz) || 1, ix = Math.abs(s / (dx || 1e-9)), iy = Math.abs(s / (dy || 1e-9)), iz = Math.abs(s / (dz || 1e-9))
    let tx = ((sx > 0 ? x + 1 : x) * s - ox) / (dx || 1e-9 * sx), ty = ((sy > 0 ? y + 1 : y) * s - oy) / (dy || 1e-9 * sy), tz = ((sz > 0 ? z + 1 : z) * s - oz) / (dz || 1e-9 * sz), t0 = 0
    for (let i = 0; i < 40 && t0 < best; i++) {
      const l = this.cells.get(this.key(x, y, z)); if (l) for (let j = 0; j < l.length; j++) { const k = l[j]; if (last[k] === ray) continue; last[k] = ray; const h = this.hit(k * 9, ox, oy, oz, dx, dy, dz); if (h > 1e-4 && h < best) best = h }
      if (tx < ty && tx < tz) { t0 = tx; x += sx; tx += ix } else if (ty < tz) { t0 = ty; y += sy; ty += iy } else { t0 = tz; z += sz; tz += iz }
    }
    return best
  }
  private hit(o: number, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number) {
    const t = this.t, ax = t[o], ay = t[o + 1], az = t[o + 2], e1x = t[o + 3] - ax, e1y = t[o + 4] - ay, e1z = t[o + 5] - az, e2x = t[o + 6] - ax, e2y = t[o + 7] - ay, e2z = t[o + 8] - az, px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x, det = e1x * px + e1y * py + e1z * pz; if (Math.abs(det) < 1e-12) return -1
    const inv = 1 / det, tx = ox - ax, ty = oy - ay, tz = oz - az, u = (tx * px + ty * py + tz * pz) * inv; if (u < 0 || u > 1) return -1; const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x, v = (dx * qx + dy * qy + dz * qz) * inv; if (v < 0 || u + v > 1) return -1; return (e2x * qx + e2y * qy + e2z * qz) * inv
  }
}
/**
 * The same question, how open is this spot, for models of many thousand triangles: they are poured into a grid that is halved again and
 * again, and five cones look through the coarser and coarser grids. The cost hardly grows with the model.
 */
class Pour {
  private levels: { n: [number, number, number]; v: Float32Array }[] = []; private lo: V3; private s: number
  constructor(t: Float32Array, private floor: number) {
    const lo: V3 = [Infinity, Infinity, Infinity], hi: V3 = [-Infinity, -Infinity, -Infinity]; for (let i = 0; i < t.length; i += 3) for (let k = 0; k < 3; k++) { const x = t[i + k]; if (x < lo[k]) lo[k] = x; if (x > hi[k]) hi[k] = x }
    const s = this.s = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2], 1e-3) / 60; this.lo = lo.map((v) => v - s * 4) as V3; const n = lo.map((_, k) => (Math.ceil((hi[k] - lo[k]) / s / 8) + 2) * 8) as V3, v = new Float32Array(n[0] * n[1] * n[2])
    for (let i = 0; i < t.length; i += 9) {
      const ax = t[i], ay = t[i + 1], az = t[i + 2], ux = t[i + 3] - ax, uy = t[i + 4] - ay, uz = t[i + 5] - az, wx = t[i + 6] - ax, wy = t[i + 7] - ay, wz = t[i + 8] - az, long = Math.max(Math.abs(ux), Math.abs(uy), Math.abs(uz), Math.abs(wx), Math.abs(wy), Math.abs(wz)), k = Math.min(64, Math.ceil(long / s * 1.2) + 1)
      for (let a = 0; a < k; a++) for (let b = 0; b < k - a; b++) { const p = (a + 0.33) / k, q = (b + 0.33) / k, x = ((ax + ux * p + wx * q - this.lo[0]) / s) | 0, y = ((ay + uy * p + wy * q - this.lo[1]) / s) | 0, z = ((az + uz * p + wz * q - this.lo[2]) / s) | 0; v[(z * n[1] + y) * n[0] + x] = 1 }
    }
    this.levels.push({ n, v }); for (let l = 0; l < 3; l++) { const A = this.levels[l], m = A.n.map((x) => x >> 1) as V3, w = new Float32Array(m[0] * m[1] * m[2]); for (let z = 0; z < m[2]; z++) for (let y = 0; y < m[1]; y++) for (let x = 0; x < m[0]; x++) { let c = 0; for (let i = 0; i < 8; i++) c += A.v[(((z << 1) + (i >> 2)) * A.n[1] + (y << 1) + (i >> 1 & 1)) * A.n[0] + (x << 1) + (i & 1)]; w[(z * m[1] + y) * m[0] + x] = Math.min(1, c / 8 * 1.5) } this.levels.push({ n: m, v: w }) }
  }
  private at(l: number, x: number, y: number, z: number) {
    const L = this.levels[l], n = L.n, v = L.v, s = this.s * (1 << l), ground = y < this.floor ? Math.min(1, (this.floor - y) / s) : 0; x = (x - this.lo[0]) / s - 0.5; y = (y - this.lo[1]) / s - 0.5; z = (z - this.lo[2]) / s - 0.5; const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z); if (i < 0 || j < 0 || k < 0 || i >= n[0] - 1 || j >= n[1] - 1 || k >= n[2] - 1) return ground
    const a = x - i, b = y - j, c = z - k, o = (k * n[1] + j) * n[0] + i, p = n[0], r = o + n[0] * n[1], A = 1 - a, B = 1 - b
    return Math.max(ground, ((v[o] * A + v[o + 1] * a) * B + (v[o + p] * A + v[o + p + 1] * a) * b) * (1 - c) + ((v[r] * A + v[r + 1] * a) * B + (v[r + p] * A + v[r + p + 1] * a) * b) * c)
  }
  /** 1 in the open, towards 0 in a corner. */
  open(x: number, y: number, z: number, n: Vector3) {
    const s = this.s; _q.setFromUnitVectors(_v.set(0, 0, 1), n); let sum = 0
    for (let i = 0; i < CONES.length; i++) { const cone = CONES[i]; _v.set(cone[0], cone[1], cone[2]).applyQuaternion(_q); let see = 1; for (let l = 0; l < 4 && see > 0.02; l++) { const d = s * (1.7 * (1 << l) + 0.6); see *= 1 - Math.min(1, this.at(l, x + n.x * s * 0.8 + _v.x * d, y + n.y * s * 0.8 + _v.y * d, z + n.z * s * 0.8 + _v.z * d) * 1.1) * NEAR[l] } sum += see * cone[3] }
    return sum
  }
}
const CONES: [number, number, number, number][] = [[0, 0, 1, 0.28], [0.82, 0, 0.57, 0.18], [-0.82, 0, 0.57, 0.18], [0, 0.82, 0.57, 0.18], [0, -0.82, 0.57, 0.18]]
const NEAR = [1, 0.85, 0.65, 0.4]
const DIRS: V3[] = Array.from({ length: 28 }, (_, i) => { const z = 1 - (i + 0.5) / 28, r = Math.sqrt(1 - z * z), a = i * 2.39996; return [Math.cos(a) * r, Math.sin(a) * r, z] })

/** Plates, seams, stains and chipped edges in the model's own space, worked out per pixel: no pictures, no triangles. Gives changes of roughness and metal, light from windows and its hue. */
const HULL = /* glsl */`
float gH( vec2 p ) { p = fract( p * vec2( 0.3183099, 0.3678794 ) + 0.1 ); p += dot( p, p.yx + 19.19 ); return fract( ( p.x + p.y ) * p.x * 17.0 ); }
float gN( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( gH( i ), gH( i + vec2( 1, 0 ) ), f.x ), mix( gH( i + vec2( 0, 1 ) ), gH( i + vec2( 1, 1 ) ), f.x ), f.y ); }
vec4 gecoHull( inout vec3 col, vec3 p, vec3 n, float s, float wear ) {
  float lights = step( 1000.0, s ); s -= lights * 1000.0; vec3 a = abs( n ); float side = 0.0; vec2 q = a.y > a.x && a.y > a.z ? p.xz : a.x > a.z ? ( side = 7.0, p.yz ) : ( side = 13.0, p.xy );
  vec2 m = q / s, w = fwidth( q ) + 1e-5; float px = max( w.x, w.y ); m.y *= 0.46; float col0 = floor( m.x ); m.y += gH( vec2( col0, side ) ) * 5.0; vec2 id = vec2( col0, floor( m.y ) + side * 31.0 ), f = fract( m ), size = vec2( s, s / 0.46 );
  float kind = gH( id * 1.7 + 3.0 ); vec2 cut = kind > 0.62 ? vec2( 2.0, 1.0 ) : kind > 0.36 ? vec2( 1.0, 3.0 ) : kind > 0.2 ? vec2( 2.0, 2.0 ) : vec2( 1.0 ), g = f * cut, sub = floor( g ); g = fract( g ); vec2 e = min( f, 1.0 - f ) * size, e2 = min( g, 1.0 - g ) * size / cut;
  float d = min( e.x, e.y ), d2 = min( e2.x, e2.y ), lw = s * 0.012, seen = clamp( lw * 2.2 / px, 0.0, 1.0 ), seam = max( ( 1.0 - smoothstep( lw * 0.6, lw * 0.6 + px * 1.4 + lw, d ) ) * 0.62, ( 1.0 - smoothstep( lw * 0.25, lw * 0.25 + px * 1.4 + lw * 0.5, d2 ) ) * 0.36 ) * seen;
  float tone = gH( id * 2.3 + sub * 5.1 ), big = gN( q / s * 0.33 + side ), fine = gN( q / s * 9.0 ), run = gN( vec2( q.x / s * 7.0, q.y / s * 0.7 ) + side ); vec3 base = col; float grey = dot( col, vec3( 0.3, 0.55, 0.15 ) );
  col *= mix( 1.0, 0.76 + 0.36 * tone, 0.55 + 0.45 * seen ); if ( tone > 0.9 ) col *= 0.55; if ( tone < 0.05 ) col = mix( col, vec3( grey ) * vec3( 0.5, 0.52, 0.56 ), 0.8 ); col *= 1.0 - wear * ( 0.42 * smoothstep( 0.42, 0.8, big * 0.6 + run * 0.4 ) + 0.16 * smoothstep( 0.5, 0.9, run ) );
  float chip = wear * smoothstep( 0.66 - wear * 0.18, 0.74 - wear * 0.18, fine * 0.62 + run * 0.38 ) * smoothstep( s * 0.16, 0.0, d2 ) * clamp( s * 0.12 / px, 0.0, 1.0 ); col = mix( col, vec3( 0.42, 0.42, 0.43 ) * ( 0.5 + grey ), chip * 0.8 ); col *= 1.0 - seam;
  vec4 o = vec4( ( tone - 0.5 ) * 0.2 + big * 0.1 * wear + seam * 0.3 - chip * 0.12, chip * 0.6, 0.0, 0.0 );
  if ( lights > 0.5 && side > 1.0 ) { vec2 c = vec2( side < 8.0 ? q.y : q.x, side < 8.0 ? q.x : q.y ) / s * vec2( 5.0, 4.0 ), r = floor( c ), t = fract( c ) - 0.5; float room = gH( vec2( floor( r.x / 5.0 ), r.y ) * 1.3 + side ), on = step( 0.45, room ) * step( 0.25, gH( r * 1.9 + side ) ), far = clamp( s * 0.09 / px, 0.0, 1.0 ); vec2 b = smoothstep( vec2( 0.34, 0.2 ), vec2( 0.24, 0.1 ), abs( t ) ); o.z = on * mix( 0.12, b.x * b.y, far ) * ( 1.2 + 2.6 * gH( r * 3.1 ) ); o.w = step( 0.8, gH( vec2( floor( r.x / 5.0 ), r.y ) * 2.9 ) ); col *= 1.0 - 0.6 * b.x * b.y * far; }
  return o; }`
let shared: MeshStandardMaterial | undefined
/** One material for every sculpted model: colour, roughness, metal and glow are painted into the mesh. */
export function sculptMaterial(): MeshStandardMaterial {
  if (shared) return shared
  const m = shared = new MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 }); m.name = 'sculpt'; const base = m.onBeforeCompile
  m.onBeforeCompile = function (this: any, s: any, r: any) {
    base.call(this, s, r)
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 gMat; varying vec3 vGMat, vGP, vGN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGMat = gMat; vGP = position; vGN = normal;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vGMat, vGP, vGN; vec4 gHull = vec4( 0.0 ); ${HULL}`).replace('#include <color_fragment>', '#include <color_fragment>\nif ( vGMat.z < 0.0 ) gHull = gecoHull( diffuseColor.rgb, vGP, vGN, -vGMat.z, floor( vGMat.y * 0.5 + 0.001 ) * 0.1 );').replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor *= clamp( vGMat.x + gHull.x, 0.08, 1.0 );').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= clamp( mod( vGMat.y + 0.001, 2.0 ) + gHull.y, 0.0, 1.0 );').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vGMat.z < 0.0 ? mix( vec3( 1.0, 0.72, 0.38 ), vec3( 0.7, 0.88, 1.0 ), gHull.w ) * gHull.z : diffuseColor.rgb * vGMat.z * 2.2;')
  }
  m.customProgramCacheKey = () => 'geco-sculpt'; return m
}

/** What the shading needs to know about the whole model: its lowest and highest point, how far it reaches, its corners. */
interface Measured { lo: number; hi: number; rad: number; tri: Float32Array }
/** Bends the pieces if asked, and stops at what cannot be drawn. */
function measure(m: Maker, wobble = 0): Measured {
  if (!m.raws.length) fail('The model is empty.', "Add pieces in the function: g.model((m) => { m.paint('wood'); m.box(1).at(0, 0.5) }).")
  let lo = Infinity, hi = -Infinity, rad = 0.0001, n = 0; for (const r of m.raws) n += r.idx.length; const tri = new Float32Array(n * 3); n = 0
  for (const { pos, idx } of m.raws) {
    if (wobble) for (let i = 0; i < pos.length; i += 3) { const x = pos[i], y = pos[i + 1], z = pos[i + 2]; pos[i] += noise3(x * 1.3, y * 1.3, z * 1.3 + 9) * wobble; pos[i + 1] += noise3(x * 1.3 + 7, y * 1.3, z * 1.3) * wobble; pos[i + 2] += noise3(x * 1.3, y * 1.3 + 5, z * 1.3) * wobble }
    for (let i = 0; i < pos.length; i += 3) { const x = pos[i], y = pos[i + 1], z = pos[i + 2], d = x * x + y * y + z * z; if (Number.isNaN(d)) fail('A piece of the model has NaN in it.', 'Check the numbers given to that shape, often undefined or 0 / 0.'); if (y < lo) lo = y; if (y > hi) hi = y; if (d > rad) rad = d }
    for (let i = 0; i < idx.length; i++) { const k = idx[i] * 3; tri[n++] = pos[k]; tri[n++] = pos[k + 1]; tri[n++] = pos[k + 2] }
  }
  return { lo, hi, rad: Math.sqrt(rad), tri }
}
/** Joins the pieces of a maker into meshes, one per part, with shading painted in. */
export function finishSculpt(m: Maker, o: SculptOptions, rays: number, { lo, hi, rad, tri }: Measured = measure(m, o.wobble)): Object3D {
  const root = new Object3D(), rng = new Rng(`${o.seed ?? 1}v`), shade = o.shade ?? 0.8, fade = o.fade ?? 0.25, vary = o.vary ?? 0.12, parts = new Map<string, Raw[]>(); for (const r of m.raws) { const l = parts.get(r.part); l ? l.push(r) : parts.set(r.part, [r]) }
  const floor = lo < -0.15 * (hi - lo) ? -1e9 : 0, plates = o.plates ?? Math.max(0.1, rad / 10), many = tri.length / 9 > 1800, pour = shade > 0 && many ? new Pour(tri, floor) : null, caster = shade > 0 && !many ? new Rays(tri, rad, floor) : null, reach = rad * 0.55, seen = new Places(caster ? tri.length / 3 : 0), known = new Float64Array(seen.most), H = hi - lo || 1, n = new Vector3()
  const open = (x: number, y: number, z: number) => {
    if (pour) return pour.open(x, y, z, n); if (!caster) return 1; const was = seen.count, at = seen.find((x * 200) | 0, (y * 200) | 0, (z * 200) | 0, ((n.x * 4) | 0) * 81 + ((n.y * 4) | 0) * 9 + ((n.z * 4) | 0)); if (at < was) return known[at]
    _q.setFromUnitVectors(_v.set(0, 0, 1), n); let sum = 0; const e = reach * 0.012; for (let i = 0; i < rays; i++) { const d = DIRS[(i * 28 / rays) | 0]; _v.set(d[0], d[1], d[2]).applyQuaternion(_q); sum += caster.cast(x + n.x * e, y + n.y * e, z + n.z * e, _v.x, _v.y, _v.z, reach) / reach } return known[at] = Math.pow(sum / rays, 0.85)
  }
  for (const [name, raws] of parts) {
    const done = raws.map(smoothNormals), verts = done.reduce((a, c) => a + c.pos.length, 0), pos = new Float32Array(verts), nor = new Float32Array(verts), col = new Float32Array(verts), mat = new Float32Array(verts), fit = m.worn && new Float32Array(verts / 3 * 4), idx = new Uint32Array(done.reduce((a, c) => a + c.idx.length, 0)), pivot = m.pivots.get(name) ?? new Vector3(); let v = 0, f = 0
    raws.forEach((r, q) => {
      const c = done[q]; if (fit && c.fit) fit.set(c.fit.subarray(0, c.pos.length / 3 * 4), v / 3 * 4); const tint = 1 + (rng.next() - 0.5) * vary, base = v / 3, t = r.top ?? r.color, metal = r.metal + (r.plated ? 2 * Math.round(clamp(o.wear ?? 0.5) * 10) : fit ? 2 * (r.skin + 16 * (q % 16)) : 0), last = r.plated ? -(plates + (r.plated > 1 ? 1000 : 0)) : r.glow; let a = Infinity, b = -Infinity; for (let i = 1; i < c.pos.length; i += 3) { a = Math.min(a, c.pos[i]); b = Math.max(b, c.pos[i]) }
      for (let i = 0; i < c.pos.length; i += 3, v += 3) {
        const x = c.pos[i], y = c.pos[i + 1], z = c.pos[i + 2]; n.set(c.nor[i], c.nor[i + 1], c.nor[i + 2]); const up = (y - a) / (b - a || 1), ao = r.glow ? 1 : 1 - (1 - open(x, y, z)) * shade, k = tint * (r.glow ? 1 : 1 + fade * ((y - lo) / H - 0.55) * 0.9)
        for (let j = 0; j < 3; j++) col[v + j] = clamp((r.color[j] + (t[j] - r.color[j]) * up) * k * (c.shade ? c.shade[i + j] : 1) * (ao + (1 - ao) * DEEP[j]), 0, 1.5)
        pos[v] = x - pivot.x; pos[v + 1] = y - pivot.y; pos[v + 2] = z - pivot.z; nor[v] = n.x; nor[v + 1] = n.y; nor[v + 2] = n.z; mat[v] = r.rough; mat[v + 1] = metal; mat[v + 2] = last
      }
      for (let i = 0; i < c.idx.length; i++) idx[f++] = c.idx[i] + base
    })
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(pos, 3)); g.setAttribute('normal', new BufferAttribute(nor, 3)); g.setAttribute('color', new BufferAttribute(col, 3)); g.setAttribute('gMat', new BufferAttribute(mat, 3)); g.setIndex(new BufferAttribute(verts / 3 < 65535 ? new Uint16Array(idx) : idx, 1))
    if (fit) g.setAttribute('gFit', new BufferAttribute(fit, 4)); const mesh = new Mesh(g, m.worn ?? sculptMaterial()); mesh.name = name || 'body'; mesh.position.copy(pivot); mesh.castShadow = mesh.receiveShadow = true; root.add(mesh)
    if (m.worn && idx.length > 6000) { // from further away without what is smaller than a hand: bolts, latches, labels
      const from = new Map<number, number>(), keep: number[] = []; let at = 0; raws.forEach((r, q) => { const c = done[q], e = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; for (let i = 0; i < c.pos.length; i++) { e[i % 3] = Math.min(e[i % 3], c.pos[i]); e[3 + i % 3] = Math.max(e[3 + i % 3], c.pos[i]) } if (r.glow || Math.max(e[3] - e[0], e[4] - e[1], e[5] - e[2]) > 0.13) for (let i = 0; i < c.idx.length; i++) keep.push(idx[at + i]); at += c.idx.length })
      const list = keep.map((v) => { let n = from.get(v); if (n === undefined) from.set(v, n = from.size); return n }), far = new BufferGeometry(); for (const [k, a] of Object.entries(g.attributes)) { const w = a.itemSize, d = new Float32Array(from.size * w); for (const [v, n] of from) for (let c = 0; c < w; c++) d[n * w + c] = (a.array as Float32Array)[v * w + c]; far.setAttribute(k, new BufferAttribute(d, w)) }
      far.setIndex(list); const less = new Mesh(far, mesh.material); less.name = `${mesh.name}_lod1`; less.position.copy(pivot); less.visible = false; root.add(less)
    }
  }
  return root
}
/** The colour that is left in the deepest crease. */
const DEEP = [0.12, 0.07, 0.16]
/** Numbers places from 0 in the order they turn up; places with the same four whole numbers are one. */
class Places {
  count = 0; private table: Int32Array; private keys: Int32Array
  constructor(readonly most: number) { let size = 16; while (size < most * 2) size *= 2; this.table = new Int32Array(size).fill(-1); this.keys = new Int32Array(most * 4) }
  find(x: number, y: number, z: number, w = 0) {
    const { table, keys } = this, mask = table.length - 1; let h = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791) ^ Math.imul(w, 50331653)) & mask
    for (let i = table[h]; i >= 0; i = table[h = (h + 1) & mask]) { const k = i * 4; if (keys[k] === x && keys[k + 1] === y && keys[k + 2] === z && keys[k + 3] === w) return i }
    const k = this.count * 4; keys[k] = x; keys[k + 1] = y; keys[k + 2] = z; keys[k + 3] = w; return table[h] = this.count++
  }
}
/** Smooth shading that keeps corners sharp: faces share a normal only when they meet at a small angle. */
function smoothNormals(r: Raw) {
  const src = r.pos, tri = r.idx, n = tri.length, faces = n / 3, fn = new Float32Array(n), len = new Float32Array(faces), cos = Math.cos(r.crease), idx = new Uint32Array(n), pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), fit = r.fit && new Float32Array(n * 4), shade = r.shade && new Float32Array(n * 3), same = (v: number, i: number) => { if (r.fit) for (let q = 0; q < 4; q++) if (Math.abs(fit![v * 4 + q] - r.fit[tri[i] * 4 + q]) > 0.002) return false; return true }; let made = 0, used = 0
  for (let f = 0; f < n; f += 3) {
    const a = tri[f] * 3, b = tri[f + 1] * 3, c = tri[f + 2] * 3, ux = src[b] - src[a], uy = src[b + 1] - src[a + 1], uz = src[b + 2] - src[a + 2], wx = src[c] - src[a], wy = src[c + 1] - src[a + 1], wz = src[c + 2] - src[a + 2]
    fn[f] = uy * wz - uz * wy; fn[f + 1] = uz * wx - ux * wz; fn[f + 2] = ux * wy - uy * wx; len[f / 3] = Math.sqrt(fn[f] * fn[f] + fn[f + 1] * fn[f + 1] + fn[f + 2] * fn[f + 2])
  }
  const put = (i: number, x: number, y: number, z: number) => { const s = tri[i] * 3, v = made++ * 3; if (r.fit) for (let q = 0; q < 4; q++) fit![made * 4 - 4 + q] = r.fit[tri[i] * 4 + q]; if (r.shade) for (let q = 0; q < 3; q++) shade![v + q] = r.shade[tri[i] * 3 + q]; pos[v] = src[s]; pos[v + 1] = src[s + 1]; pos[v + 2] = src[s + 2]; nor[v] = x; nor[v + 1] = y; nor[v + 2] = z }
  if (r.flat) for (let i = 0; i < n; i++) { const f = i - (i % 3), l = len[f / 3]; if (l < 1e-12) continue; idx[used++] = made; put(i, fn[f] / l, fn[f + 1] / l, fn[f + 2] / l) }
  else {
    // Corners at the same place (half a millimetre) get the same number. Then the faces round every place, one after the other.
    const places = new Places(n), at = new Int32Array(n); for (let i = 0; i < n; i++) { const v = tri[i] * 3; at[i] = places.find(Math.round(src[v] * 2e3), Math.round(src[v + 1] * 2e3), Math.round(src[v + 2] * 2e3)) }
    const start = new Int32Array(places.count + 1), round = new Int32Array(n); for (let i = 0; i < n; i++) start[at[i] + 1]++; for (let i = 0; i < places.count; i++) start[i + 1] += start[i]; const fill = start.slice(0, places.count); for (let i = 0; i < n; i++) round[fill[at[i]]++] = i - (i % 3)
    const head = new Int32Array(places.count).fill(-1), next = new Int32Array(n)
    for (let i = 0; i < n; i++) {
      const f = i - (i % 3), la = len[f / 3]; if (la < 1e-12) continue; const ax = fn[f] / la, ay = fn[f + 1] / la, az = fn[f + 2] / la, p = at[i]; let x = 0, y = 0, z = 0
      for (let k = start[p]; k < start[p + 1]; k++) { const o = round[k], lb = len[o / 3]; if (lb > 1e-12 && (fn[o] * ax + fn[o + 1] * ay + fn[o + 2] * az) / lb >= cos) { x += fn[o]; y += fn[o + 1]; z += fn[o + 2] } }
      let l = Math.sqrt(x * x + y * y + z * z); if (l < la * 0.02) { x = ax; y = ay; z = az; l = 1 } x /= l; y /= l; z /= l; let v = head[p]
      while (v >= 0 && !(Math.abs(nor[v * 3] - x) < 0.015 && Math.abs(nor[v * 3 + 1] - y) < 0.015 && Math.abs(nor[v * 3 + 2] - z) < 0.015 && same(v, i))) v = next[v]
      if (v < 0) { v = made; next[v] = head[p]; head[p] = v; put(i, x, y, z) } idx[used++] = v
    }
  }
  return { pos: pos.subarray(0, made * 3), nor: nor.subarray(0, made * 3), idx: idx.subarray(0, used), fit, shade }
}

/** The pieces of a model, joined and shaded when somebody first looks: a scene may make fifty models and show ten. */
class Block {
  private done?: Object3D; private parts: unknown[] = []
  constructor(private make?: () => Object3D) {}
  get root() { if (this.make) { this.done = this.make(); this.make = undefined; this.parts = partsIn(this.done) } return this.done! }
  /** Nobody has changed its shapes since they were made. */
  get whole() { if (this.make) return true; const p = partsIn(this.done!); return p.length === this.parts.length && p.every((x, i) => x === this.parts[i] && !(x as BufferAttribute)?.version) }
  get waiting() { return !!this.make }
}
const partsIn = (o: Object3D) => o.children.flatMap((c) => { const g = (c as Mesh).geometry; return [g, g.index, ...Object.values(g.attributes)] })
/** A game that thinks up new models all the time does not have to carry them all. */
const KEEP = 400
/** What this scene has made, and the one before it: the title shows the first level, and a level that starts again makes the same models again. */
let made = new Map<string, Block[]>(), before = new Map<string, Block[]>(), waiting: Block[] = [], turn = 0
/** A name for what a maker has put together: the same pieces, the same name. */
function nameOf(m: Maker, o: SculptOptions, rays: number) {
  let a = 0x811c9dc5, b = 0x1b873593, n = 0; const eat = (x: number) => { a = Math.imul(a ^ x, 0x01000193); b = Math.imul((b << 13 | b >>> 19) ^ x, 0x85ebca6b) + n++ | 0 }
  for (const r of m.raws) { const bits = new Int32Array(r.pos.buffer, r.pos.byteOffset, r.pos.length); for (let i = 0; i < bits.length; i++) eat(bits[i]); for (let i = 0; i < r.idx.length; i++) eat(r.idx[i]) }
  return `${a}/${b}/${n}/${rays}/${JSON.stringify([o, m.raws.map((r) => [r.part, r.color, r.top, r.rough, r.metal, r.glow, r.plated, r.flat, r.crease]), [...m.pivots].map(([k, v]) => [k, v.x, v.y, v.z])])}`
}
/** A model made with g.model. Place it as often as you like: tower.put({ pos: [3, 4] }). */
export class Sculpture {
  private own?: Object3D
  constructor(readonly g: Game, private block: { readonly root: Object3D }, readonly o: SculptOptions, readonly id: string) {}
  /** The finished model as a three.js object. Copies share its shapes. */
  get root(): Object3D { return this.own ??= this.block.root.clone(true) }
  /** Puts a copy in the world. It stands on pos, and is solid unless body is 'none'. With control: true a player steers it: it walks, jumps, has the skills you give it, and looks alive by itself (docs: characters). */
  put(o: PropOptions & Steered): Hero
  put(o?: PropOptions): Prop
  put(o: PropOptions = {}): Prop {
    check(o, 'PropOptions', 'model.put'); const real = () => this.root.clone(true); const mind = (o as any).brain; if (mind) { o = { ...o }; delete (o as any).brain; const x = this.put(o); (this.g as any).brain(x, mind); return x } if (o.control !== undefined) return this.g._hero(o, real, 'model.put'); legless(o, 'model.put'); const e = new Prop(this.g, o, this.id + (o.shadow === false ? 'n' : ''), () => partsOf(this.root, o.shadow !== false), real), sh = this.o.shape ?? 'hull'
    if (o.body !== 'none' && !(o.body === undefined && sh === 'none')) this.g.physics.add(e, { shape: (sh === 'none' ? 'box' : sh) as any, ...o }, real()); e._batch(); return e
  }
  /** A plain three.js copy, to attach to something or use as a pickup. */
  copy(): Object3D { return this.root.clone(true) }
}
declare module '../world/props' { interface Prop { /** A named, movable part of the thing, as a three.js object: chest.part('lid').rotation.x = -1. */ part(name: string): Object3D } }
declare module '../game' {
  interface Game {
    /** Makes your own model from painted, bevelled pieces: const lamp = g.model((m) => { m.paint('iron'); m.cylinder(0.1, 3).at(0, 1.5) }); lamp.put({ pos: [2, 3] }). See: ./geco docs models */
    model(make: (m: Maker) => void, o?: SculptOptions): Sculpture
  }
}
let count = 0
export const sculptPlugin: Plugin = {
  name: 'sculpt',
  install(g) {
    g.model = (make, o = {}) => { check(o, 'SculptOptions', 'g.model'); if (typeof make !== 'function') fail('g.model() needs a function that builds the model.', "Example: g.model((m) => { m.paint('#c84'); m.box(1, 2, 1).at(0, 1) })."); const m = new Maker(o.seed ?? 1); make(m)
      const size = measure(m, o.wobble), rays = { low: 8, medium: 12, high: 20, ultra: 28 }[g.render.quality.name] ?? 14, name = nameOf(m, o, rays), old = before.get(name)?.pop(), l = made.get(name); let b = old?.whole ? old : undefined; if (!b) waiting.push(b = new Block(() => finishSculpt(m, o, rays, size)))
      if (l) { if (l.length < KEEP) l.push(b) } else if (made.size < KEEP) made.set(name, [b]); return new Sculpture(g, b, o, `sculpt${count++}`) }
    Prop.prototype.part = function (this: Prop, name: string) { let f: Object3D | undefined; const names: string[] = []; this.object.traverse((x) => { if (x.name === name) f ??= x; if (x.name) names.push(x.name) }); return f ?? fail(`${this.label} has no part called "${name}".`, `Its parts: ${[...new Set(names)].join(', ') || 'none'}.`) }
  },
  // What nobody has asked for yet is finished bit by bit: at once behind the title, later so slowly that no frame is lost.
  frame(g) { if (g.tool.hold || !waiting.length || (!g.demo && ++turn % 12)) return; let b = waiting.pop(); while (b && !b.waiting) b = waiting.pop(); void b?.root },
  sceneEnd() { before = made; made = new Map() },
}
