// The sun or moon, and where its shadow is drawn: a sharp map near the eye and coarser ones behind it, or one map for all where the eye is far from all there is to see.
import { Color, Matrix4, Object3D, Vector3, Vector4, type Camera, type OrthographicCamera, type PerspectiveCamera } from 'three'
import { Sight } from '../gpu/draw'
import type { Outlet } from './images'

const _turn = new Matrix4(), _back = new Matrix4(), _dir = new Vector3(), _up = new Vector3(), _mid = new Vector3(), _eye = new Vector3(), _ahead = new Vector3(), _v = new Vector3(), _proj = new Matrix4(), _view = new Matrix4(), _all = new Sight()
/** From the screen of a light (x and y -1 to 1) to its shadow map (0 to 1 from the top left). */
export const TO_MAP = new Matrix4().set(0.5, 0, 0, 0.5, 0, -0.5, 0, 0.5, 0, 0, 1, 0, 0, 0, 0, 1)
/** Most maps at once. */
export const SUN_PARTS = 4
/** three.js layers of things that nobody sees and that only throw shadows. CASTS: into every map. Whoever has a shape for each distance puts it into the sun's first two maps (NEAR), into the second alone (MID) or into those behind (FAR). */
export const CASTS = 1, CASTS_NEAR = 2, CASTS_MID = 3, CASTS_FAR = 4
const bits = (...l: number[]) => l.reduce((a, b) => a | 1 << b, 0), ALL = bits(0, CASTS, CASTS_NEAR, CASTS_MID, CASTS_FAR), SEES = [bits(0, CASTS, CASTS_NEAR), bits(0, CASTS, CASTS_NEAR, CASTS_MID), bits(0, CASTS, CASTS_FAR), bits(0, CASTS, CASTS_FAR)]
/** One map: the world as it sees it, to its screen and to its pixels; where it ends and begins to give way to the next; and the ball it covers. */
class Part { readonly screen = new Matrix4(); readonly map = new Matrix4(); readonly sight = new Sight(); readonly dir = new Vector3(); r = 0; age = 1e9; end = 0; fade = 0 }

const _at = Array.from({ length: 8 }, () => new Vector3()), _flat = Array.from({ length: 8 }, () => new Vector3())
/** The corners of what an eye sees from a to b metres ahead. */
function corners(eye: Camera, a: number, b: number) {
  const P = eye.projectionMatrix.elements, lens = !!(eye as PerspectiveCamera).isPerspectiveCamera, side = (s: number, z: number, k: number, off: number) => lens ? (s + off) * z / k : (s - off) / k
  return _at.map((c, i) => { const z = i & 4 ? b : a; return c.set(side(i & 1 ? 1 : -1, z, P[0], P[lens ? 8 : 12]), side(i & 2 ? 1 : -1, z, P[5], P[lens ? 9 : 13]), -z).applyMatrix4(eye.matrixWorld) })
}
/** The planes that stand round these places as the sun sees them, so many metres outside. Whatever throws a shadow on one of them, or between them, stands within. */
function round(at: Vector3[], wide: number): number[] {
  if (at[0].x !== at[0].x) return [] // an eye that is nowhere: see Render.draw()
  const X = _turn.elements, all = at.map((c, i) => _flat[i].copy(c).applyMatrix4(_back)).sort((a, b) => a.x - b.x || a.y - b.y), hull: Vector3[] = [], sides: number[] = []
  for (let way = 0; way < 2; way++, all.reverse()) { const from = hull.length + 1; for (const c of all) { for (let a, b; hull.length > from && (a = hull[hull.length - 2], b = hull[hull.length - 1], (b.x - a.x) * (c.y - a.y) <= (b.y - a.y) * (c.x - a.x));) hull.pop(); hull.push(c) } hull.pop() }
  hull.forEach((a, i) => { const b = hull[(i + 1) % hull.length], l = Math.hypot(b.x - a.x, b.y - a.y) || 1, x = (a.y - b.y) / l, y = (b.x - a.x) / l; sides.push(X[0] * x + X[4] * y, X[1] * x + X[5] * y, X[2] * x + X[6] * y, wide - a.x * x - a.y * y) }); return sides.length > 32 ? [] : sides
}

export class Sun extends Object3D {
  readonly isSun = true
  readonly color: Color; intensity: number
  /** Metres from the eye up to which there are shadows. */ far = 80
  /** How many maps share that way. */ count = 3
  /** One map serves all of it: fewer draw calls. */ single = false
  /** @internal Over this share of the way that the last map serves its shadows fade. */ ebb = 0.1
  /** What the eye looks at is so far away: the sharpest map reaches it. */ focus = 5
  /** Pixels along the side of a map. */ size = 2048
  readonly parts = Array.from({ length: SUN_PARTS }, () => new Part()); /** How many maps the last view took. */ taken = 0
  /** position says only from which direction it shines. */
  constructor(color: number | string = 0xffffff, intensity = 3) { super(); this.name = 'sun'; this.color = new Color(color); this.intensity = intensity; this.castShadow = true }
  /**
   * Where the i-th map ends: the first takes what matters most, what the eye looks at and all before it; the others share the rest, each as many times longer than the one before.
   * Where the first goes far already, as in views from above, fewer of them are as fine. On the way there the last one gets less and less to do, so nobody sees when it is left out.
   */
  end(i: number, near: number, far = this.far, focus = this.focus): number {
    const more = this.single ? 0 : this.count - 1, least = more > 1 ? 0.07 : 0.24, first = Math.min(far * (more > 1 ? 0.4 : 0.5), Math.max(near * 2, far * least, focus * 1.35)), need = more * Math.log(first / far) / Math.log(least)
    const b = more ? first * (far / first) ** (i / (Math.floor(need) + Math.min(1, need % 1 * 6))) : far; return b > far * 0.9 ? far : b
  }
  /** The planes round what the eye sees from a to b metres ahead, so many metres outside. */
  private stretch(s: Sight, a: number, b: number, wide: number) { const at = _ahead.dot(_eye), { x, y, z } = _ahead; for (let i = 0; i < 16; i++) s.stretch[i] = _all.p[i] + (i % 4 === 3 ? wide : 0); s.stretch.set([x, y, z, wide - at - a, -x, -y, -z, wide + at + b], 16); s.fell(s.dir.copy(_dir).negate()) }
  /**
   * Fits the maps to what an eye sees and gives back those that have to be drawn. They do not change their size when it turns, and move by whole pixels, so edges do not crawl.
   * Only what can throw a shadow into the picture is drawn there: not what stands beside it with the sun on the same side.
   * lazy: the far ones are drawn a little larger and only every second and fourth time, as long as they still cover what they should: from there nobody sees the difference.
   */
  place(cam: Camera, lazy = false): Part[] {
    const eye = cam as PerspectiveCamera & OrthographicCamera, near = eye.near, far = Math.max(near + 1e-6, Math.min(this.far, eye.far)), P = eye.projectionMatrix.elements, draw: Part[] = []; _dir.copy(this.position).normalize(); if (!_dir.lengthSq()) _dir.set(0, 1, 0)
    _up.set(0, 1, 0); if (Math.abs(_dir.y) > 0.99) _up.set(0, 0, 1); _turn.lookAt(_dir, _v.set(0, 0, 0), _up); _back.copy(_turn).transpose(); _eye.setFromMatrixPosition(eye.matrixWorld); _ahead.set(0, 0, -1).transformDirection(eye.matrixWorld)
    _all.from(_proj.multiplyMatrices(eye.projectionMatrix, _view.copy(eye.matrixWorld).invert())); this.taken = 0; for (let i = 0, a = near, b = 0; b < far; i++) {
      const p = this.parts[i], a0 = a; b = this.end(i, near, far); this.taken++; const at = corners(eye, a, b); let c: number, r: number
      if (eye.isPerspectiveCamera) { const k2 = ((1 + Math.abs(P[8])) / P[0]) ** 2 + ((1 + Math.abs(P[9])) / P[5]) ** 2 /* wider for one whose picture is shifted: setViewOffset() */; if (k2 >= (b - a) / (b + a)) { c = b; r = b * Math.sqrt(k2) } else { c = 0.5 * (b + a) * (1 + k2); r = 0.5 * Math.sqrt((b - a) ** 2 + 2 * (b * b + a * a) * k2 + (b + a) ** 2 * k2 * k2) } } // the smallest ball round that part of what it sees
      else { c = (a + b) / 2; r = Math.hypot((1 + Math.abs(P[12])) / P[0], (1 + Math.abs(P[13])) / P[5], (b - a) / 2) }
      r /= 1 - 1 / this.size; _v.copy(_ahead).multiplyScalar(c).add(_eye); p.end = b; p.fade = b - (b < far ? 0.1 : this.ebb) * (b - a); a = b - 0.1 * (b - a); let wide = Math.min(1.5, far * 0.03) + 6 * r / this.size // so far beside a place its soft edge and the place itself are looked up
      if (lazy && i && ++p.age < (i > 1 ? 4 : 2) && p.dir.dot(_dir) > 0.9999999 && at.every((c) => p.sight.holds(c.x, c.y, c.z, wide))) continue
      if (lazy && i) { wide += r * 0.08; r *= 1.08 } p.age = 0; p.r = r; p.dir.copy(_dir); draw.push(p)
      const texel = 2 * r / this.size; _mid.copy(_v).applyMatrix4(_back); _mid.x = Math.round(_mid.x / texel) * texel; _mid.y = Math.round(_mid.y / texel) * texel
      const deep = 2 * r + far + 1; _mid.z += r + far + 0.5; _mid.applyMatrix4(_turn) // what stands outside the view may cast into it
      _view.copy(_turn).setPosition(_mid).invert(); _proj.set(1 / r, 0, 0, 0, 0, 1 / r, 0, 0, 0, 0, -1 / deep, 0, 0, 0, 0, 1); p.screen.multiplyMatrices(_proj, _view); p.map.multiplyMatrices(TO_MAP, p.screen)
      p.sight.from(p.screen); p.sight.within(round(at, wide)); p.sight.lens = false; p.sight.wide = 2 * r; this.stretch(p.sight, a0, b, wide); p.sight.mask = i || b < far ? SEES[i] : ALL; p.sight.at.copy(_mid); p.sight.dir.copy(_dir).negate()
    }
    if (lazy && draw.length > 2) for (const p of draw) p.age = [0, -1, -2, -4][this.parts.indexOf(p)] // after a cut all are new: from here on not two far ones in the same picture
    for (let i = this.taken; i < SUN_PARTS; i++) this.parts[i].age = 1e9; return draw
  }
}
/** A light other than the sun that throws a shadow, as this picture's map of it sees the world. */
export interface ConeShadow { screen: Matrix4; map: Matrix4; sight: Sight; /** The opening that its light comes out of: nothing before that throws a shadow, and beside it all is dark. */ out?: Outlet }
export const cone = (): ConeShadow => ({ screen: new Matrix4(), map: new Matrix4(), sight: new Sight() })
/** So many of them at once. */
export const CONES = 4
/** The world as a cone light sees it. out: it begins at an opening, wherever the light stands behind that. */
export function placeCone(at: Vector3, dir: Vector3, angle: number, range: number, c: ConeShadow, out?: Outlet) {
  const { screen, map, sight } = c; _up.set(0, 1, 0); if (Math.abs(dir.y) > 0.99) _up.set(0, 0, 1); _turn.lookAt(_v.set(0, 0, 0), dir, _up); _view.copy(_turn).setPosition(at).invert(); c.out = out
  const n = 0.08, f = Math.max(1, range), t = Math.tan(Math.min(1.5, angle * 1.02)), k = 1 / t; _proj.set(k, 0, 0, 0, 0, k, 0, 0, 0, 0, -f / (f - n), -f * n / (f - n), 0, 0, -1, 0)
  if (out) { // depth is 0 in the opening, and grows behind it as it does for other cones: so lampPlace() takes the same metres off
    const { x, y, z } = _v.copy(out.front).transformDirection(_view), far = Math.max(1e-3, _mid.subVectors(out.at, at).dot(out.front)), s = Math.min(n / far, 0.999 / Math.max(1e-3, (Math.abs(x) + Math.abs(y)) * t - z)), e = _proj.elements; e[2] = s * x; e[6] = s * y; e[10] = s * z; e[14] = -s * far
  }
  screen.multiplyMatrices(_proj, _view); map.multiplyMatrices(TO_MAP, screen); sight.from(screen); sight.lens = true; sight.wide = 2 / k; sight.mask = ALL; sight.at.copy(at); sight.dir.copy(dir); if (out) sight.p.set([-dir.x, -dir.y, -dir.z, dir.dot(at) + f], 20)
}
/** Can any of its light fall on what an eye sees? What stands in the ball round its cone counts. */
export function shinesOn({ sight: { at, dir, p, wide, lens } }: ConeShadow, eye: Sight): boolean {
  if (!lens) return true; const far = p[20] * at.x + p[21] * at.y + p[22] * at.z + p[23]; return eye.sees(at.x + dir.x * far / 2, at.y + dir.y * far / 2, at.z + dir.z * far / 2, Math.hypot(far, far * wide) / 2)
}
/** The world as a light sees it that shines one way from everywhere: what lies in the box of its shadow camera. */
export function placeBox(at: Vector3, dir: Vector3, box: OrthographicCamera, { screen, map, sight }: ConeShadow) {
  _turn.lookAt(_v.set(0, 0, 0), dir, _up.set(0, 1, 0)); _view.copy(_turn).setPosition(at).invert()
  const { zoom, near: n } = box, w = (box.right - box.left) / zoom, h = (box.top - box.bottom) / zoom, deep = box.far - n, near = 0.03 + 0.002 * Math.max(w, h) // so many metres nearer to the light a place is looked up, two pixels of its map
  const k = (0.00032 + Math.sqrt(1.024e-7 + 0.0064 * near / deep)) * deep / near / 2; _proj.set(2 / w, 0, 0, -(box.right + box.left) / w, 0, 2 / h, 0, -(box.top + box.bottom) / h, 0, 0, -1 / deep, -n / deep, 0, 0, 0, 1).multiplyScalar(k) // times k it is the same picture, and lampShade(), which was made for cones, takes just those metres off
  screen.multiplyMatrices(_proj, _view); map.multiplyMatrices(TO_MAP, screen); sight.from(screen); sight.lens = false; sight.wide = Math.max(w, h); sight.mask = ALL; sight.at.copy(at); sight.dir.copy(dir)
}
