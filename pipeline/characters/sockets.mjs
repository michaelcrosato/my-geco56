// Where held and worn things go on a 'universal' body. Every place is a node of its own, so attaching is node.add(thing).
// A held thing follows pipeline/notes/kits.md: grip at its origin, +Y up the blade, +Z out over the knuckles (edge, barrel, front of a shield).
import { Matrix4, Quaternion, Vector3 } from 'three'
const V = (...a) => new Vector3(...a)
const basis = (y, z) => { z = z.clone().normalize(); y = y.clone().addScaledVector(z, -y.dot(z)).normalize(); return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(V().crossVectors(y, z), y, z)) }
/** Rest-pose world axes of a hand: where the knuckles, the thumb and the palm point. */
export const hand = (s) => ({ k: V(s === 'l' ? 1 : -1, 0, 0), t: V(0, 0, 1), p: V(0, -1, 0) })
/** Middle of the closed fist at rest. */
export function fistAt(rig, s) { const h = hand(s), m = rig.bone('index_01_' + s).wp.clone().add(rig.bone('pinky_01_' + s).wp).multiplyScalar(0.5); return m.addScaledVector(h.p, 0.03).addScaledVector(h.k, 0.004) }
/** World rotation at rest → rotation in the bone's own axes. */
const local = (rig, bone, q) => rig.bone(bone).wq.clone().invert().multiply(q), put = (rig, bone, p) => p.clone().sub(rig.bone(bone).wp).applyQuaternion(rig.bone(bone).wq.clone().invert()).toArray()
/**
 * poses: world rotations of the hands while aiming, taken from the moves, so that a barrel or an arrow points exactly ahead.
 * Returns [{ name, bone, p, q }].
 */
export function sockets(rig, poses, { headTop = 1.8, back = -0.13, chest = 0.13, hip = 0.17 } = {}) {
  const out = [], add = (name, bone, p, q) => out.push({ name, bone, p: put(rig, bone, p), q: local(rig, bone, q).toArray() }), tilt = (s, a) => { const h = hand(s); return basis(h.t.clone().applyAxisAngle(V().crossVectors(h.t, h.k).normalize(), a), h.k.clone().applyAxisAngle(V().crossVectors(h.t, h.k).normalize(), a)) }
  for (const [name, s] of [['hold_right', 'r'], ['hold_left', 'l']]) add(name, 'hand_' + s, fistAt(rig, s), tilt(s, 0.2))
  // poses.x is the hand's turn away from rest when the thing should stand straight: rest rotation = inverse of that turn
  const at = (name, s, turn) => add(name, 'hand_' + s, fistAt(rig, s), turn.clone().invert())
  at('hold_gun', 'r', poses.gun); at('hold_long', 'r', poses.long); at('hold_bow', 'l', poses.bow)
  { const h = hand('l'), a = rig.bone('lowerarm_l').wp, b = rig.bone('hand_l').wp; add('hold_shield', 'lowerarm_l', a.clone().lerp(b, 0.82).add(V(0, 0.055, 0)), basis(h.t, V(0, 1, 0))) }
  const top = rig.bone('head').wp, up = V(0, 1, 0), fwd = V(0, 0, 1)
  add('at_head', 'head', V(0, headTop, top.z), basis(up, fwd)); add('at_face', 'head', V(0, top.y + 0.085, top.z + 0.12), basis(up, fwd))
  add('at_back', 'spine_03', V(0, rig.bone('spine_03').wp.y + 0.05, back), basis(V(0.55, 1, 0), V(0, 0, -1))); add('at_chest', 'spine_03', V(0, rig.bone('spine_03').wp.y + 0.06, chest), basis(up, fwd))
  const py = rig.bone('pelvis').wp.y + 0.06; add('at_hip_l', 'pelvis', V(hip, py, 0.01), basis(V(0, -1, -0.35), V(0, -0.35, 1))); add('at_hip_r', 'pelvis', V(-hip, py, 0.01), basis(V(0, -1, -0.35), V(0, -0.35, 1))); add('at_hips', 'pelvis', V(0, py, back), basis(up, V(0, 0, -1)))
  return out
}
const NAMES = { hold_right: 'right', hold_left: 'left', hold_gun: 'gun', hold_long: 'long', hold_bow: 'bow', hold_shield: 'shield', at_head: 'head', at_face: 'face', at_back: 'back', at_chest: 'chest', at_hips: 'hips', at_hip_l: 'hip_l', at_hip_r: 'hip_r' }, short = (l, n) => l.map((v) => +v.toFixed(n))
/** The same places as the catalogue tells them: { right: { bone, pos, rot } }, in the bone's own axes and units. */
export const socketMeta = (list, scale = 1) => Object.fromEntries(list.map((s) => [NAMES[s.name] ?? s.name, { bone: s.bone, pos: short(s.p.map((v) => v / scale), 4), rot: short(s.q, 4) }]))
