// The sun or moon, and where its shadow is drawn: a sharp map near the eye and a coarse one behind it, or one map for all where the eye is far from all there is to see.
import { Color, Matrix4, Object3D, Vector3, Vector4, type Camera, type OrthographicCamera, type PerspectiveCamera } from 'three'
import { Sight } from '../gpu/draw'

const _turn = new Matrix4(), _back = new Matrix4(), _dir = new Vector3(), _up = new Vector3(), _mid = new Vector3(), _eye = new Vector3(), _ahead = new Vector3(), _v = new Vector3(), _proj = new Matrix4(), _view = new Matrix4()
/** From the screen of a light (x and y -1 to 1) to its shadow map (0 to 1 from the top left). */
export const TO_MAP = new Matrix4().set(0.5, 0, 0, 0.5, 0, -0.5, 0, 0.5, 0, 0, 1, 0, 0, 0, 0, 1)

/** three.js layers of things that nobody sees and that only throw shadows: CASTS into every map, CASTS_FAR not into the sharp one of the sun near the eye. */
export const CASTS = 1, CASTS_FAR = 2
const ALL = 1 | 1 << CASTS | 1 << CASTS_FAR

export class Sun extends Object3D {
  readonly isSun = true
  readonly color: Color; intensity: number
  /** Metres from the eye up to which there are shadows. */ far = 80
  /** One map serves all of that: half the draw calls. */ single = false
  /** Pixels along the side of a map. */ size = 2048
  /** The world as each map sees it: to its screen, and to its pixels. */ readonly screens = [new Matrix4(), new Matrix4()]; readonly maps = [new Matrix4(), new Matrix4()]; /** -, where each ends, where it begins to give way. */ readonly ends = [new Vector4(0, -1), new Vector4(0, -1)]; readonly sights = [new Sight(), new Sight()]
  /** position says only from which direction it shines. */
  constructor(color: number | string = 0xffffff, intensity = 3) { super(); this.name = 'sun'; this.color = new Color(color); this.intensity = intensity; this.castShadow = true }
  /** Fits the maps to what an eye sees. They do not change their size when it turns, and move by whole pixels, so edges do not crawl. */
  place(cam: Camera): number {
    const eye = cam as PerspectiveCamera & OrthographicCamera, near = eye.near, far = Math.max(near + 1e-6, Math.min(this.far, eye.far)), n = this.single ? 1 : 2, P = eye.projectionMatrix.elements; _dir.copy(this.position).normalize(); if (!_dir.lengthSq()) _dir.set(0, 1, 0)
    _up.set(0, 1, 0); if (Math.abs(_dir.y) > 0.99) _up.set(0, 0, 1); _turn.lookAt(_dir, _v.set(0, 0, 0), _up); _back.copy(_turn).transpose(); _eye.setFromMatrixPosition(eye.matrixWorld); _ahead.set(0, 0, -1).transformDirection(eye.matrixWorld)
    // half between even parts and parts that grow with the distance
    const middle = (near + (far - near) * 0.5 + near * Math.sqrt(far / Math.max(near, 1e-3))) * 0.5, parts = n === 1 ? [[near, far]] : [[near, middle], [middle - (middle - near) * 0.1, far]]
    parts.forEach(([a, b], i) => {
      let c: number, r: number
      if (eye.isPerspectiveCamera) { const k2 = (1 / P[0]) ** 2 + (1 / P[5]) ** 2; if (k2 >= (b - a) / (b + a)) { c = b; r = b * Math.sqrt(k2) } else { c = 0.5 * (b + a) * (1 + k2); r = 0.5 * Math.sqrt((b - a) ** 2 + 2 * (b * b + a * a) * k2 + (b + a) ** 2 * k2 * k2) } } // the smallest ball round that part of what it sees
      else { c = (a + b) / 2; r = Math.hypot(1 / P[0], 1 / P[5], (b - a) / 2) }
      r /= 1 - 1 / this.size; const texel = 2 * r / this.size; _mid.copy(_ahead).multiplyScalar(c).add(_eye).applyMatrix4(_back); _mid.x = Math.round(_mid.x / texel) * texel; _mid.y = Math.round(_mid.y / texel) * texel
      const deep = 2 * r + far + 1; _mid.z += r + far + 0.5; _mid.applyMatrix4(_turn) // what stands outside the view may cast into it
      _view.copy(_turn).setPosition(_mid).invert(); _proj.set(1 / r, 0, 0, 0, 0, 1 / r, 0, 0, 0, 0, -1 / deep, 0, 0, 0, 0, 1); this.screens[i].multiplyMatrices(_proj, _view); this.maps[i].multiplyMatrices(TO_MAP, this.screens[i])
      this.sights[i].from(this.screens[i]); this.sights[i].mask = n > 1 && !i ? ALL ^ 1 << CASTS_FAR : ALL; this.sights[i].at.copy(_mid); this.sights[i].dir.copy(_dir).negate(); this.ends[i].set(0, b, b - 0.1 * (b - (i ? middle : a)), 0)
    })
    if (n === 1) { this.maps[1].copy(this.maps[0]); this.screens[1].copy(this.screens[0]); this.ends[0].set(0, far, far * 0.9, 0); this.ends[1].set(0, far, far * 0.9, 0) }
    return n
  }
}
/** The world as a cone light sees it. */
export function placeCone(at: Vector3, dir: Vector3, angle: number, range: number, screen: Matrix4, map: Matrix4, sight: Sight) {
  _up.set(0, 1, 0); if (Math.abs(dir.y) > 0.99) _up.set(0, 0, 1); _turn.lookAt(_v.set(0, 0, 0), dir, _up); _view.copy(_turn).setPosition(at).invert()
  const n = 0.08, f = Math.max(1, range), k = 1 / Math.tan(Math.min(1.5, angle * 1.02)); _proj.set(k, 0, 0, 0, 0, k, 0, 0, 0, 0, -f / (f - n), -f * n / (f - n), 0, 0, -1, 0); screen.multiplyMatrices(_proj, _view); map.multiplyMatrices(TO_MAP, screen); sight.from(screen); sight.mask = ALL; sight.at.copy(at); sight.dir.copy(dir)
}
