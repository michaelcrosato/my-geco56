// The lights of a city: a mast at every arm of a crossing that has them, with a head over the lane, one at its foot and small ones for those who walk. The masts are things one can run into;
// which lamp burns is only a picture of Net.sign, which cars and people obey.
import { CircleGeometry, Matrix4, MeshStandardMaterial, Object3D, Quaternion, Vector3 } from 'three'
import type { Game } from '../../game'
import type { Entity } from '../../core/entity'
import { Stand } from '../../render/stand'
import { Net, type Arm } from './net'

const RED = [1, 0.09, 0.05], AMBER = [1, 0.5, 0.05], GREEN = [0.08, 1, 0.42], DARK = [0.05, 0.05, 0.05], REACH = 2.9, /** Seconds for which the walkers' green blinks. */ BLINKS = 3.5
interface Bulb { arm: Arm; /** 0 red, 1 yellow, 2 green; 3 and 4 stop and walk for those on foot. */ is: number; slot: number; on?: boolean }
const _m = new Matrix4(), _q = new Quaternion(), _p = new Vector3(), _o = new Vector3(), UP = new Vector3(0, 1, 0), _s = new Vector3(1, 1, 1)
export class Signs {
  readonly root = new Object3D(); readonly masts: Entity[] = []; private bulbs: Bulb[] = []; private was = -1; private posts: { handle: number }[] = []; private stand?: Stand; private mat = new MeshStandardMaterial({ color: '#ffffff', roughness: 0.4 })
  constructor(readonly g: Game, readonly net: Net) {
    const arms = net.nodes.flatMap((n) => n.lights ? n.arms.filter((a) => a.ins.length) : []); if (!arms.length) return; this.root.name = 'traffic lights'; g.scene.add(this.root); const { side } = net
    const head = (m: any, x: number, y: number, z: number) => { m.paint('#1c2120', 'paint'); m.box(0.3, 0.92, 0.2, 0.04).at(x, y, z); for (const k of [0.29, 0, -0.29]) m.lathe([[0.115, 0], [0.13, 0.14]], { sides: 10 }).turn(Math.PI / 2, 0, 0).at(x, y + k, z + 0.1) }
    const mast = g.model((m) => { m.paint('#39423f', 'metal'); m.cylinder(0.14, 0.5, { sides: 12 }).at(0, 0.25); m.cylinder(0.075, 5.7, { top: 0.055, sides: 12 }).at(0, 2.85); m.cylinder(0.04, REACH, { sides: 8 }).turn(0, 0, Math.PI / 2).at(-REACH / 2 * side, 5.55); head(m, -REACH * side, 5.1, 0.06); head(m, 0, 3.1, 0.18); m.paint('#1c2120', 'paint'); m.box(0.16, 0.5, 0.26, 0.03).at(-0.16 * side, 2.3) })
    const post = g.model((m) => { m.paint('#39423f', 'metal'); m.cylinder(0.12, 0.35, { sides: 12 }).at(0, 0.18); m.cylinder(0.05, 2.65, { sides: 10 }).at(0, 1.33); m.paint('#1c2120', 'paint'); m.box(0.16, 0.5, 0.26, 0.03).at(0.14 * side, 2.3) })
    this.stand = new Stand(g, this.root, 'traffic lamps', [{ off: 0, pieces: [{ geo: new CircleGeometry(0.105, 14), material: this.mat, shadow: false }] }], { far: 260, shadow: false })
    for (const a of arms) {
      const { half } = a, ux = Math.sin(a.a), uz = Math.cos(a.a), rx = uz * side, rz = -ux * side, d = Math.max(0.4, a.stop - 0.25), y = a.node.y + a.edge.street.kerb, at = (out: number, right: number): [number, number, number] => [a.node.x + ux * out + rx * right, y, a.node.z + uz * out + rz * right], one = at(d, half + 0.55), two = at(a.mouth + 0.35, -(half + 0.55)), walks = !!a.zebra
      this.masts.push(mast.put({ pos: one, rot: a.a, body: 'none', name: 'traffic light', tag: 'traffic_light', data: { tall: true } })); if (walks) this.masts.push(post.put({ pos: two, rot: a.a, body: 'none', name: 'traffic light', tag: 'traffic_light' }))
      const lamp = (base: number[], x: number, h: number, z: number, yaw: number, is: number) => { _p.set(x, h, z).applyAxisAngle(UP, a.a); this.bulbs.push({ arm: a, is, slot: this.stand!.add(_m.compose(_o.set(base[0] + _p.x, base[1] + _p.y, base[2] + _p.z), _q.setFromAxisAngle(UP, a.a + yaw), _s)) }) }
      for (const [x, h, z] of [[-REACH * side, 5.1, 0.165], [0, 3.1, 0.285]]) for (const k of [0, 1, 2]) lamp(one, x, h + 0.29 - k * 0.29, z, 0, k)
      if (walks) for (const k of [3, 4]) { lamp(one, -0.245 * side, 2.3 + (k === 3 ? 0.12 : -0.12), 0, -Math.PI / 2 * side, k); lamp(two, 0.225 * side, 2.3 + (k === 3 ? 0.12 : -0.12), 0, Math.PI / 2 * side, k) }
    }
    const { ColliderDesc } = g.physics.R; for (const e of this.masts) {
      this.posts.push(g.physics.addWorld(ColliderDesc.cylinder(1.6, 0.11).setTranslation(e.pos.x, e.pos.y + 1.6, e.pos.z), true))
      // Cameras go past it, but know that it hides whoever stands behind it: the mast, and the lamps on it.
      const hides = (x: number, y: number, z: number, w: number, h: number, d: number) => { const at = _p.set(x, y, z).applyAxisAngle(UP, e.yaw).add(e.pos); this.posts.push(g.physics.shade(ColliderDesc.cuboid(w / 2, h / 2, d / 2).setTranslation(at.x, at.y, at.z).setRotation(_q.setFromAxisAngle(UP, e.yaw)))) }
      hides(0, 1.6, 0, 0.16, 3.2, 0.16); if (e.data.tall) hides(0, 3.1, 0.18, 0.3, 0.92, 0.24)
    }
  }
  frame(time: number) {
    const C = this.stand?.copies; if (!C || Math.abs(time - this.was) < 0.09) return; this.was = time; const blink = time * 1.6 % 1 < 0.55
    for (const b of this.bulbs) {
      const s = Net.sign(b.arm, time), late = (b.arm.half * 2) / 1.3 + 0.5 /* from here on it is late to set out: green blinks, and then it is red for those who are still at the kerb */, on = b.is === 0 ? s.is === 'red' : b.is === 1 ? s.is === 'yellow' : b.is === 2 ? s.is === 'green' : b.is === 4 ? s.is === 'red' && (s.left > late || s.left > late - BLINKS && blink) : s.is !== 'red' || s.left <= late - BLINKS; if (on === b.on) continue
      b.on = on; const c = b.is === 0 || b.is === 3 ? RED : b.is === 1 ? AMBER : GREEN, d = on ? c : DARK; C.color(b.slot, d[0], d[1], d[2]); C.put(b.slot, 24, on ? 5 : 0)
    }
  }
  dispose() { this.stand?.end(); this.mat.dispose(); this.root.removeFromParent(); for (const e of this.masts) if (e.alive) e.remove(); for (const c of this.posts) this.g.physics.world.removeCollider(c as any, false) }
}
