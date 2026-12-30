// What everybody else sees of somebody who looks through his own eyes: in a mirror, on a monitor, on the other half of the display. The arms before his eyes are only his (view.ts). His body holds the same things, points them where he looks,
// and his torch shines into one's face. Looks only, and only while somebody else sees him.
import { CircleGeometry, Matrix4, Mesh, Quaternion, Vector3, type Object3D } from 'three'
import type { Character } from '../char/character'
import { spin } from '../char/ik'
import { clamp } from '../core/math'
import type { Game } from '../game'
import type { Gun } from './shooter'

/** Where hands are, in metres from the eye: to the left, up and ahead, as in view.ts, but no straighter than an arm is. other: from there to where the second one takes hold of what needs two. */
const HANDS: Record<'gun' | 'long' | 'one' | 'torch', { at: [number, number, number]; other?: [number, number, number] }> = { gun: { at: [-0.13, -0.2, 0.46], other: [0.035, -0.02, 0.01] }, long: { at: [-0.13, -0.23, 0.26], other: [0.05, 0, 0.27] }, one: { at: [-0.24, -0.26, 0.4] }, torch: { at: [0.2, -0.24, 0.44] } }
const _s = new Vector3(), _e = new Vector3(), _h = new Vector3(), _t = new Vector3(), _d = new Vector3(), _p = new Vector3(), _q = new Quaternion(), _r = new Quaternion(), _m = new Matrix4(), UP = new Vector3(0, 1, 0)

/** Puts a hand somewhere, as far as the arm goes, with the elbow towards a side. */
function reach([upper, fore, hand]: Object3D[], to: Vector3, elbow: Vector3) {
  upper.getWorldPosition(_s); fore.getWorldPosition(_e); hand.getWorldPosition(_h); const a = _s.distanceTo(_e), b = _e.distanceTo(_h), way = _d.subVectors(to, _s), far = clamp(way.length(), Math.abs(a - b) + 0.01, (a + b) * 0.995); way.normalize(); if (!(a > 0.01 && b > 0.01)) return
  const cos = clamp((a * a + far * far - b * b) / (2 * a * far), -1, 1), side = _p.copy(elbow).addScaledVector(way, -elbow.dot(way)).normalize(), at = _t.copy(_s).addScaledVector(way, cos * a).addScaledVector(side, Math.sqrt(1 - cos * cos) * a), end = way.multiplyScalar(far).add(_s).clone(), knee = at.clone()
  spin(upper, _q.setFromUnitVectors(_e.sub(_s).normalize(), at.sub(_s).normalize())); fore.getWorldPosition(_e); hand.getWorldPosition(_h); spin(fore, _q.setFromUnitVectors(_h.sub(_e).normalize(), end.sub(knee).normalize()))
}
/** A thing as it lies before one's eyes, but in its own place, and without the light of its own that it has there. */
const likeness = (o: Object3D) => { const c = o.clone(true); c.position.set(0, 0, 0); c.quaternion.identity(); c.scale.setScalar(1); c.traverse((x) => { x.renderOrder = 0 }); return c }
export class Outward {
  private gun?: Gun; private item?: Object3D; private torch?: Object3D; private lens?: Mesh; private had?: Object3D
  constructor(readonly g: Game, readonly who: Character) {}
  /** Has it been taken out of the hand, which has nothing else since? */ private lost(hand: 'left' | 'right', o?: Object3D) { return !o?.parent && !this.who.holding(hand) }
  private put(hand: 'left' | 'right', o: Object3D | undefined, way: string, was?: Object3D) { const { who: c } = this; if (was && c.holding(hand) === was) c.hold(hand); return o && !c.holding(hand) ? c._grip(hand, o, way, hand === 'right' ? 'gun' : 'torch') : undefined }
  /** The arms are posed, and are laid anew on top of that. way: how a gun is held. */
  frame(way: 'gun' | 'long' | 'one') {
    const { g, who: c } = this, cam = c.player!.camera, at = _p.copy(c.drawnAt); at.y += c.height / 2; if (!c.alive || !g.render.eyes.list.some((e) => e.rig !== cam && e.sees(at.x, at.y, at.z, c.height))) return
    const { gun } = c, t = g.torches.get(c), body = t && gun?.view !== t.body ? t.body : undefined
    if (gun !== this.gun || gun && this.lost('right', this.item)) { this.gun = gun; this.item = this.put('right', gun && likeness(gun.view), way, this.item) }
    if (body !== this.had || body && this.lost('left', this.torch)) { this.had = body; const o = body && likeness(body); if (o) { this.lens = new Mesh(new CircleGeometry(0.0205, 20).translate(0, 0, 0.1068), g.mat({ color: '#000000', glow: t!.lamp.color, power: 26 })); o.add(this.lens) } this.torch = this.put('left', o, 'one', this.torch) } if (this.lens) this.lens.visible = !!t?.on
    const B = c.rig.bones, { bones } = c.anim, k = c.height / 1.8, A = c.aim, L = new Vector3().crossVectors(UP, A).normalize(), U = new Vector3().crossVectors(A, L), eye = c.eyes.clone().sub(c.pos).add(c.drawnAt), arm = (s: 'L' | 'R') => { const hand = bones[B[`hand${s}`]]; return [bones[B[`arm${s}`]], hand?.parent, hand] as Object3D[] }, to = ([x, y, z]: [number, number, number], from = eye) => from.clone().addScaledVector(L, x * k).addScaledVector(U, y * k).addScaledVector(A, z * k)
    const R = arm('R'), l = arm('L'); if (![...R, ...l].every((b) => b) || R[1] === R[0]) return; const turn = _r.setFromRotationMatrix(_m.makeBasis(L, U, A)), out = (s: number) => new Vector3(0, -1, 0).addScaledVector(L, s * 0.45)
    if (this.item) { const { at, other } = HANDS[way], p = to(at); reach(R, p, out(-1)); this.item.getWorldQuaternion(_q); spin(R[2], _q.invert().premultiply(turn)); if (other && !this.torch) reach(l, to(other, p), out(1)) }
    if (this.torch) { reach(l, to(HANDS.torch.at), out(1)); const hand = l[2].getWorldQuaternion(_q); this.torch.quaternion.copy(hand.invert().multiply(turn)); this.torch.updateWorldMatrix(false, true) }
  }
}
