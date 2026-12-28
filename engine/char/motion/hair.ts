// Hair that swings: the two bones in each pigtail (pipeline/characters/tails.mjs). They hang on the head like two weights on a string that
// would rather keep its shape: they lag behind when he starts, fly on when he stops, stream behind him at a sprint, lift in a fall and lie
// along his neck in a roll. They never go into the head, nor into the ground. For those near the camera; all others wear it as it was modelled.
import { Matrix4, Quaternion, Vector3, type Object3D } from 'three'
import { clamp } from '../../core/math'
import { B, type Pose } from './pose'

/** From the middle of the left one to its tip, in the space of the head. */
const TIP = new Vector3(-0.026, -0.098, -0.024)
/** How hard the upper and the lower half come back to their shape, and how soon they are still, 1/s2 and 1/s; how much of a jolt of his head they feel; how much of his own speed is wind to them, 1/s; radians that either half may bend; how thick they are. */
const STIFF = [230, 120], CALM = [10, 6.5], JOLT = 0.5, WIND = 1.55, FALL = 9.8, MOST = [0.95, 0.75], THICK = 0.045
const _at = new Vector3(), _t = new Vector3(), _a = new Vector3(), _n = new Vector3(), _w = new Vector3(), _kick = new Vector3(), _pull = new Vector3(), _q = new Quaternion(), _p = new Quaternion(), _turn = new Quaternion(), _head = new Quaternion(), _back = new Quaternion(), _m = new Matrix4()

/** Turns a so far towards b, both of the length of 1, that no more than so many radians lie between them. */
function within(a: Vector3, b: Vector3, most: number) { const x = clamp(a.dot(b), -1, 1), far = Math.acos(x); if (far <= most) return; const s = Math.sin(far); if (s < 1e-4) { a.copy(b); return } a.multiplyScalar(Math.sin(most) / s).addScaledVector(b, Math.sin(far - most) / s) }

class Tail {
  /** Its two halves from where they begin, in the world, and how fast their ends go. */ private readonly at = [new Vector3(), new Vector3()]; private readonly v = [new Vector3(), new Vector3()]
  private readonly rest: readonly [Vector3, Vector3]; private readonly long: readonly [number, number]; private readonly out: Vector3; private readonly root: Vector3
  constructor(private readonly bones: readonly [Object3D, Object3D]) { const s = Math.sign(bones[0].position.x); this.root = bones[0].position.clone(); this.rest = [bones[1].position.clone(), new Vector3(TIP.x * s, TIP.y, TIP.z)]; this.long = [this.rest[0].length(), TIP.length()]; this.out = new Vector3(s, 0, -0.45).normalize(); this.clear(null) }
  /** As it was modelled. */
  clear(turn: Quaternion | null) { for (let i = 0; i < 2; i++) { this.at[i].copy(this.rest[i]).normalize(); if (turn) this.at[i].applyQuaternion(turn); this.v[i].set(0, 0, 0); this.bones[i].quaternion.identity() } }
  /** kick: by how much the speed of his head has changed; pull: what draws at it all the time; high: how high his head is over the ground; all of them in lengths of a person of the usual size. */
  step(turn: Quaternion, kick: Vector3 | null, pull: Vector3, high: number, dt: number) {
    const { at, v, rest, long } = this; _turn.copy(turn); let y = high + _t.copy(this.root).applyQuaternion(turn).y; const n = _n.copy(this.out).applyQuaternion(turn)
    for (let i = 0; i < 2; i++) {
      // Its end goes as if it hung in the air; what holds it is its length, its shape, and the head beside it.
      const a = at[i], w = v[i], t = _t.copy(rest[i]).normalize().applyQuaternion(_turn), L = long[i]; if (kick) w.sub(kick); if (i && kick) w.addScaledVector(kick, 0.35) /* the upper half has taken some of it */
      w.addScaledVector(_a.copy(t).sub(a), STIFF[i] * L * dt).addScaledVector(pull, dt).multiplyScalar(Math.exp(-CALM[i] * dt)); w.addScaledVector(a, -w.dot(a))
      a.addScaledVector(w, dt / L).normalize(); const deep = t.dot(n) - 0.06 - a.dot(n); if (deep > 0) { a.addScaledVector(n, deep).normalize(); const x = w.dot(n); if (x < 0) w.addScaledVector(n, -x) } within(a, t, MOST[i])
      const least = Math.min((THICK - y) / L, 0.98); if (a.y < least) { const flat = Math.hypot(a.x, a.z) || 1e-6, k = Math.sqrt(1 - least * least) / flat; a.set(a.x * k, least, a.z * k); if (w.y < 0) w.y = 0 } y += L * a.y // it lies on the ground
      _turn.premultiply(_q.setFromUnitVectors(t, a))
    }
  }
  write(back: Quaternion) { const { at, rest, bones } = this; for (let i = 0; i < 2; i++) { _p.setFromUnitVectors(_t.copy(rest[i]).normalize(), _a.copy(at[i]).applyQuaternion(back)); bones[i].quaternion.copy(_p); back.premultiply(_q.copy(_p).invert()) } }
}
export class Hair {
  /** Where his head was on the last picture, and how fast it went. */ private readonly was = new Vector3(); private readonly speed = new Vector3(); /** Pictures since it began anew. */ private seen = 0
  private constructor(private readonly head: Object3D, private readonly tails: readonly Tail[]) {}
  /** That of a model, if it has some that swings. */
  static of(model: Object3D): Hair | null {
    const head = model.getObjectByName('head'), tails = ['l', 'r'].map((s) => [1, 2].map((i) => model.getObjectByName(`tail_0${i}_${s}`))).filter((b): b is [Object3D, Object3D] => !!b[0] && !!b[1]).map((b) => new Tail(b)); return head && tails.length ? new Hair(head, tails) : null
  }
  /** As it was modelled: for whoever is too far away to see more, or was put somewhere. */
  clear() { if (this.seen) for (const t of this.tails) t.clear(null); this.seen = 0 }
  /** After his bones have been written. vel: his own speed, without that of a train he stands in; k: his size; ground: how high it is below him, far down while he flies. */
  frame(p: Pose, root: Matrix4, vel: { x: number; y: number; z: number }, k: number, ground: number, dt: number) {
    if (dt <= 0) return
    const { head, was, speed, tails } = this, at = _at, turn = _head
    // The final pose already has the head in model space. Avoid updating
    // the root, hips, spine and neck again just to start the pigtails.
    if (head === p.build.bones[B.head]) {
      at.fromArray(p.P, 3 * B.head).applyMatrix4(root)
      turn.setFromRotationMatrix(_m.extractRotation(root)).multiply(p.build.headBone(p, _p))
    } else {
      head.updateWorldMatrix(true, false)
      at.setFromMatrixPosition(head.matrixWorld)
      turn.setFromRotationMatrix(_m.extractRotation(head.matrixWorld))
    }
    if (!this.seen++) { for (const t of tails) t.clear(turn); was.copy(at); return }
    const now = _w.copy(at).sub(was).divideScalar(dt * k), kick = _kick.copy(now).sub(this.seen > 2 ? speed : now).multiplyScalar(JOLT).clampLength(0, 3); was.copy(at); speed.copy(now)
    // Weight pulls at it as far as his head is not upright; his own way through the air blows at it.
    const pull = _pull.set(0, FALL, 0).applyQuaternion(turn); pull.y -= FALL; pull.x -= vel.x * WIND / k; pull.y -= vel.y * WIND / k; pull.z -= vel.z * WIND / k; const n = Math.min(4, Math.max(1, Math.ceil(dt * 60 - 0.1)))
    for (const t of tails) { for (let i = 0; i < n; i++) t.step(turn, i ? null : kick, pull, (at.y - ground) / k, dt / n); t.write(_back.copy(turn).invert()) }
  }
}
