// Plants feet on uneven ground: lowers the hips to the lower foot and bends the legs to reach.
import { Object3D, Quaternion, Vector3 } from 'three'
import { clamp, damp } from '../core/math'
import type { Character } from './character'
const H = new Vector3(), K = new Vector3(), F = new Vector3(), T = new Vector3(), a = new Vector3(), b = new Vector3(), ax = new Vector3(), q = new Quaternion(), p = new Quaternion(), UP = new Vector3(0, 1, 0)
/** Turns a bone by a rotation given in world space. */
export function spin(bone: Object3D, world: Quaternion) { bone.parent!.getWorldQuaternion(p); bone.quaternion.premultiply(p).premultiply(world).premultiply(p.invert()); bone.updateWorldMatrix(false, true) }
function reach(thigh: Object3D, calf: Object3D, foot: Object3D, target: Vector3) {
  thigh.getWorldPosition(H); calf.getWorldPosition(K); foot.getWorldPosition(F); const l1 = H.distanceTo(K), l2 = K.distanceTo(F), d = clamp(H.distanceTo(target), Math.abs(l1 - l2) + 0.01, (l1 + l2) * 0.998)
  a.copy(H).sub(K); b.copy(F).sub(K); const now = a.angleTo(b), want = Math.acos(clamp((l1 * l1 + l2 * l2 - d * d) / (2 * l1 * l2), -1, 1)); ax.crossVectors(a, b); if (ax.lengthSq() < 1e-8) return; spin(calf, q.setFromAxisAngle(ax.normalize(), want - now))
  foot.getWorldPosition(F); a.copy(F).sub(H).normalize(); b.copy(target).sub(H).normalize(); spin(thigh, q.setFromUnitVectors(a, b))
}
export interface FootState { l: number; r: number; drop: number; on: number }
/** Runs after the pose. s keeps the smoothed heights between frames. */
export function plantFeet(c: Character, s: FootState, dt: number) {
  const B = c.rig.bones, bones = c.anim.bones; if (B.thighL < 0 || B.calfL < 0 || B.footL < 0 || B.thighR < 0 || B.calfR < 0 || B.footR < 0) return
  const still = c.grounded && !c.mover.lift ? clamp(1.4 - c.pacing / 2.2) : 0; s.on = damp(s.on, still, 10, dt); if (s.on < 0.02) { s.l = s.r = s.drop = 0; return }
  c._ob.updateWorldMatrix(true, true); const y = c._ob.position.y, max = c.height * 0.2, off = (bone: number) => { bones[bone].getWorldPosition(F); const g = c.g.physics.ground(F.x, F.z, y + c.height * 0.4, c); if (!g || Math.abs(g.y - y) > max) return 0; return g.y - y }
  s.l = damp(s.l, off(B.footL), 14, dt); s.r = damp(s.r, off(B.footR), 14, dt); const lift = [s.l * s.on, s.r * s.on], drop = Math.max(0, -Math.min(lift[0], lift[1])); if (drop < 0.004 && Math.max(lift[0], lift[1]) < 0.004) return
  const hips = bones[B.hips]; if (drop > 0) { hips.getWorldPosition(a); a.y -= drop; hips.position.copy(hips.parent!.worldToLocal(a)); hips.updateWorldMatrix(false, true) }
  for (const [i, t, k, f] of [[0, B.thighL, B.calfL, B.footL], [1, B.thighR, B.calfR, B.footR]] as const) {
    bones[f].getWorldPosition(T); T.y += drop + lift[i]; reach(bones[t], bones[k], bones[f], T)
    const n = c.g.physics.ground(T.x, T.z, y + c.height * 0.4, c)?.normal; if (n && n.y > 0.6 && n.y < 0.999) spin(bones[f], q.setFromUnitVectors(UP, n).slerp(p.identity(), 1 - 0.75 * s.on))
  }
}
