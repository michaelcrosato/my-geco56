// Facts about moves: ground speed the feet imply, moment of impact, where root motion goes, how well a loop closes.
import { Quaternion, Vector3 } from 'three'
const track = (take, rig, bones) => { const pose = {}, ix = bones.map((b) => rig.index.get(b)), out = bones.map(() => new Float32Array(take.n * 3)); for (let f = 0; f < take.n; f++) { rig.pose(take, f, pose); ix.forEach((b, i) => pose.wp[b].toArray(out[i], f * 3)) } return out }
const median = (l) => { const s = [...l].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : 0 }
/** Metres per second [x, z] the body must travel so that the feet on the ground stand still. */
export function groundSpeed(take, rig, feet) {
  const P = track(take, rig, feet), xs = [], zs = []
  P.forEach((p) => { let lo = 1e9; for (let f = 0; f < take.n; f++) lo = Math.min(lo, p[f * 3 + 1]); for (let f = 0; f < take.n - 1; f++) if (p[f * 3 + 1] < lo + 0.012 && p[f * 3 + 4] < lo + 0.012) { xs.push((p[f * 3] - p[f * 3 + 3]) * take.fps); zs.push((p[f * 3 + 2] - p[f * 3 + 5]) * take.fps) } })
  return [median(xs), median(zs)]
}
/** Speed of a point fixed to a bone, per frame. tip is its place in the bone's own axes. */
export function tipSpeed(take, rig, bone, tip = [0, 0, 0]) { const pose = {}, b = rig.index.get(bone), a = new Vector3(), last = new Vector3(), v = new Float32Array(take.n), P = []; for (let f = 0; f < take.n; f++) { rig.pose(take, f, pose); a.fromArray(tip).applyQuaternion(pose.wq[b]).add(pose.wp[b]); P.push(a.clone()); if (f) v[f] = a.distanceTo(last) * take.fps; last.copy(a) } v[0] = v[1]; return { v, P } }
/** Moment (seconds) when a swung thing passes in front at full speed, or a thrust is at its longest. */
export function impact(take, rig, bone, { tip, thrust = false, from = 0, to = 1 } = {}) {
  const { v, P } = tipSpeed(take, rig, bone, tip); let best = 0, bv = -1e9; const a = Math.floor(from * (take.n - 1)), b = Math.ceil(to * (take.n - 1))
  if (thrust) { for (let f = a; f <= b; f++) if (P[f].z > bv) { bv = P[f].z; best = f } return best / take.fps }
  for (let f = a; f <= b; f++) { const s = v[f] * (0.35 + Math.max(0, Math.min(1, P[f].z + 0.2))); if (s > bv) { bv = s; best = f } } return best / take.fps
}
/** Largest turn in degrees between the last and the first frame. */
export function seam(take) { let w = 0; const a = new Quaternion(), b = new Quaternion(); for (const d of take.rot) { a.fromArray(d); b.fromArray(d, (take.n - 1) * 4); w = Math.max(w, 2 * Math.acos(Math.min(1, Math.abs(a.dot(b)))) * 57.3) } return w }
/** Lowest point of the feet over the move, and how far they sink or float. */
export function footHeights(take, rig, feet) { const P = track(take, rig, feet), lo = new Float32Array(take.n).fill(1e9); P.forEach((p) => { for (let f = 0; f < take.n; f++) lo[f] = Math.min(lo[f], p[f * 3 + 1]) }); return lo }
export { track, median }
