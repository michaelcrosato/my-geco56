// The sun, whose shadow can be drawn in one part instead of two.
import { type Camera, Matrix4, type OrthographicCamera, type PerspectiveCamera, Vector3 } from 'three'
import { SunLight } from 'three/addons/lights/SunLight.js'
import { SunLightShadow } from 'three/addons/lights/SunLightShadow.js'

const _turn = new Matrix4(), _view = new Matrix4(), _dir = new Vector3(), _up = new Vector3(), _mid = new Vector3(), _at = Array.from({ length: 8 }, () => new Vector3())
/**
 * three.js draws a sharp map near the eye and a coarse one behind it, and most casters into both. Where the eye is far from all there is to see,
 * the sharp one serves a strip at the edge of the screen. `single` puts all of the reach into one map: half the draw calls and half the triangles.
 */
export class SunShadow extends SunLightShadow {
  private one = false
  get single() { return this.one }
  set single(v: boolean) { if (v === this.one) return; this.one = v; const me = this as any; me._frameExtents.set(v ? 1 : 2, 1); me.map?.dispose(); me.map = null }
  /** While the map is drawn three.js asks for the parts to draw; the shaders always count two. */
  drawing(on: boolean) { (this as any)._viewportCount = on && this.one ? 1 : 2 }
  override updateMatrices(light: any, view?: any) {
    const eye = view as PerspectiveCamera | undefined; if (!this.one || !eye?.isPerspectiveCamera) return (super.updateMatrices as (l: any, v?: Camera) => void)(light, view)
    const me = this as any, cam = this.camera, n = this.mapSize.x, inset = Math.min(0.25, (Math.ceil(this.radius) + 1) / n), res = n * (1 - 2 * inset), near = eye.near, far = Math.max(near + 1e-6, Math.min(cam.far, eye.far)), P = eye.projectionMatrixInverse
    me._viewports[0].set(inset, inset, 1 - 2 * inset, 1 - 2 * inset); _dir.setFromMatrixPosition(light.matrixWorld).negate().normalize(); _up.set(0, 1, 0); if (Math.abs(_up.dot(_dir)) > 0.99) _up.set(0, 0, 1)
    _turn.lookAt(_mid.set(0, 0, 0), _dir, _up); _view.copy(_turn).transpose().multiply(eye.matrixWorld)
    // The corners of what the eye sees, as the sun sees them, and a ball around them: that does not change its size when the eye turns.
    let low = Infinity, high = -Infinity, r = 0; _mid.set(0, 0, 0)
    for (let i = 0; i < 4; i++) { const a = _at[i].set(i & 1 ? 1 : -1, i & 2 ? 1 : -1, -1).applyMatrix4(P), b = _at[i + 4].copy(a).multiplyScalar(far / near); a.applyMatrix4(_view); b.applyMatrix4(_view); _mid.add(a).add(b); low = Math.min(low, a.z, b.z); high = Math.max(high, a.z, b.z) }
    _mid.multiplyScalar(1 / 8); for (const p of _at) r = Math.max(r, p.distanceToSquared(_mid)); r = Math.sqrt(r) / (1 - 1 / res); high += far // what stands outside the view may cast into it
    const texel = 2 * r / res; _mid.x = Math.round(_mid.x / texel) * texel; _mid.y = Math.round(_mid.y / texel) * texel; _mid.z = high + cam.near; _mid.applyMatrix4(_turn)
    const c = me._cameras[0] as OrthographicCamera & { _reversedDepth: boolean }; c.position.copy(_mid); c.quaternion.setFromRotationMatrix(_turn); c.left = c.bottom = -r; c.right = c.top = r; c.near = cam.near; c.far = high - low + 2 * cam.near
    c.coordinateSystem = cam.coordinateSystem; c._reversedDepth = cam.reversedDepth; c.updateProjectionMatrix(); c.updateMatrixWorld(); me._updateMatrix(c, me._matrices[0], me._frustums[0], me._viewports[0]); me._matrices[1].copy(me._matrices[0])
    me._cascadeData[0].set(-1e10, far, far * 0.9, 0); me._cascadeData[1].set(far, far, far, 0) // the second one begins where it ends
  }
}
export class Sun extends SunLight { override shadow = new SunShadow() }
