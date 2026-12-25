// The sun or moon, and where its shadow is drawn: a sharp map near the eye and coarser ones behind it, or one map for all where the eye is far from all there is to see.
import { Color, Matrix4, Object3D, Vector3, Vector4, type Camera, type OrthographicCamera, type PerspectiveCamera } from 'three'
import { Sight } from '../gpu/draw'

const _turn = new Matrix4(), _back = new Matrix4(), _dir = new Vector3(), _up = new Vector3(), _mid = new Vector3(), _eye = new Vector3(), _ahead = new Vector3(), _v = new Vector3(), _proj = new Matrix4(), _view = new Matrix4()
/** From the screen of a light (x and y -1 to 1) to its shadow map (0 to 1 from the top left). */
export const TO_MAP = new Matrix4().set(0.5, 0, 0, 0.5, 0, -0.5, 0, 0.5, 0, 0, 1, 0, 0, 0, 0, 1)
/** Most maps at once. */
export const SUN_PARTS = 4
/** three.js layers of things that nobody sees and that only throw shadows. CASTS: into every map. Whoever has a shape for each distance puts it into the sun's first two maps (NEAR), into the second alone (MID) or into those behind (FAR). */
export const CASTS = 1, CASTS_NEAR = 2, CASTS_MID = 3, CASTS_FAR = 4
const bits = (...l: number[]) => l.reduce((a, b) => a | 1 << b, 0), ALL = bits(0, CASTS, CASTS_NEAR, CASTS_MID, CASTS_FAR), SEES = [bits(0, CASTS, CASTS_NEAR), bits(0, CASTS, CASTS_NEAR, CASTS_MID), bits(0, CASTS, CASTS_FAR), bits(0, CASTS, CASTS_FAR)]
/** One map: the world as it sees it, to its screen and to its pixels; where it ends and begins to give way to the next; and the ball it covers. */
class Part { readonly screen = new Matrix4(); readonly map = new Matrix4(); readonly sight = new Sight(); readonly mid = new Vector3(); readonly dir = new Vector3(); r = 0; age = 1e9; end = 0; fade = 0 }

export class Sun extends Object3D {
  readonly isSun = true
  readonly color: Color; intensity: number
  /** Metres from the eye up to which there are shadows. */ far = 80
  /** How many maps share that way. */ count = 3
  /** One map serves all of it: fewer draw calls. */ single = false
  /** What the eye looks at is so far away: the sharpest map reaches it. */ focus = 5
  /** Pixels along the side of a map. */ size = 2048
  readonly parts = Array.from({ length: SUN_PARTS }, () => new Part())
  /** position says only from which direction it shines. */
  constructor(color: number | string = 0xffffff, intensity = 3) { super(); this.name = 'sun'; this.color = new Color(color); this.intensity = intensity; this.castShadow = true }
  /** Where the i-th map ends: the first takes what matters most, what the eye looks at and all before it; the others share the rest, each as many times longer than the one before. */
  end(i: number, near: number, far = this.far, focus = this.focus): number {
    const n = this.single ? 1 : this.count; if (i >= n - 1) return far; const first = Math.min(far * (n > 2 ? 0.4 : 0.5), Math.max(near * 2, far * (n > 2 ? 0.07 : 0.24), focus * 1.35)); return first * (far / first) ** (i / (n - 1))
  }
  /**
   * Fits the maps to what an eye sees and gives back those that have to be drawn. They do not change their size when it turns, and move by whole pixels, so edges do not crawl.
   * lazy: the far ones are drawn a little larger and only every second and fourth time, as long as they still cover what they should: from there nobody sees the difference.
   */
  place(cam: Camera, lazy = false): Part[] {
    const eye = cam as PerspectiveCamera & OrthographicCamera, near = eye.near, far = Math.max(near + 1e-6, Math.min(this.far, eye.far)), n = this.single ? 1 : this.count, P = eye.projectionMatrix.elements, draw: Part[] = []; _dir.copy(this.position).normalize(); if (!_dir.lengthSq()) _dir.set(0, 1, 0)
    _up.set(0, 1, 0); if (Math.abs(_dir.y) > 0.99) _up.set(0, 0, 1); _turn.lookAt(_dir, _v.set(0, 0, 0), _up); _back.copy(_turn).transpose(); _eye.setFromMatrixPosition(eye.matrixWorld); _ahead.set(0, 0, -1).transformDirection(eye.matrixWorld)
    let a = near; for (let i = 0; i < n; i++) {
      const p = this.parts[i], b = this.end(i, near, far); let c: number, r: number
      if (eye.isPerspectiveCamera) { const k2 = (1 / P[0]) ** 2 + (1 / P[5]) ** 2; if (k2 >= (b - a) / (b + a)) { c = b; r = b * Math.sqrt(k2) } else { c = 0.5 * (b + a) * (1 + k2); r = 0.5 * Math.sqrt((b - a) ** 2 + 2 * (b * b + a * a) * k2 + (b + a) ** 2 * k2 * k2) } } // the smallest ball round that part of what it sees
      else { c = (a + b) / 2; r = Math.hypot(1 / P[0], 1 / P[5], (b - a) / 2) }
      r /= 1 - 1 / this.size; _v.copy(_ahead).multiplyScalar(c).add(_eye); p.end = b; p.fade = b - 0.1 * (b - a); a = b - 0.1 * (b - a)
      if (lazy && i && ++p.age < (i > 1 ? 4 : 2) && p.dir.dot(_dir) > 0.9999999 && p.mid.distanceTo(_v) + r <= p.r) continue
      if (lazy && i) r *= 1.08; p.age = lazy && p.age > 8 ? [0, -1, -2, -4][i] : 0 /* not two of them in the same picture */; p.r = r; p.mid.copy(_v); p.dir.copy(_dir); draw.push(p)
      const texel = 2 * r / this.size; _mid.copy(_v).applyMatrix4(_back); _mid.x = Math.round(_mid.x / texel) * texel; _mid.y = Math.round(_mid.y / texel) * texel
      const deep = 2 * r + far + 1; _mid.z += r + far + 0.5; _mid.applyMatrix4(_turn) // what stands outside the view may cast into it
      _view.copy(_turn).setPosition(_mid).invert(); _proj.set(1 / r, 0, 0, 0, 0, 1 / r, 0, 0, 0, 0, -1 / deep, 0, 0, 0, 0, 1); p.screen.multiplyMatrices(_proj, _view); p.map.multiplyMatrices(TO_MAP, p.screen)
      p.sight.from(p.screen); p.sight.mask = n > 1 ? SEES[i] : ALL; p.sight.at.copy(_mid); p.sight.dir.copy(_dir).negate()
    }
    return draw
  }
}
/** The world as a cone light sees it. */
export function placeCone(at: Vector3, dir: Vector3, angle: number, range: number, screen: Matrix4, map: Matrix4, sight: Sight) {
  _up.set(0, 1, 0); if (Math.abs(dir.y) > 0.99) _up.set(0, 0, 1); _turn.lookAt(_v.set(0, 0, 0), dir, _up); _view.copy(_turn).setPosition(at).invert()
  const n = 0.08, f = Math.max(1, range), k = 1 / Math.tan(Math.min(1.5, angle * 1.02)); _proj.set(k, 0, 0, 0, 0, k, 0, 0, 0, 0, -f / (f - n), -f * n / (f - n), 0, 0, -1, 0); screen.multiplyMatrices(_proj, _view); map.multiplyMatrices(TO_MAP, screen); sight.from(screen); sight.mask = ALL; sight.at.copy(at); sight.dir.copy(dir)
}
