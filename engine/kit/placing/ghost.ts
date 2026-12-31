// What somebody sees before he sets a thing down: the thing itself, hovering and glowing a little, in red where it may not stand, with a frame of
// light round its feet. It is only seen: the rules know nothing of it.
import { Vector3, type Material, type Mesh, type MeshStandardMaterial, type Object3D } from 'three'
import type { Game } from '../../game'
import { wrapAngle } from '../../core/math'
import { Frame } from '../frame'
import type { PlacedThing } from '../placing'
import { middle, type Kind, type Spot } from './where'

const FREE = '#cdf5a0', NOT = '#ff6a50', PICKED = '#ffe08a'
/** Metres that light stands up round its feet, so that grass does not hide it. */ const TALL = 0.55
const _v = new Vector3(), skins = new WeakMap<Material, [free: Material, not: Material]>(), owns = new WeakMap<Object3D, Material | Material[]>()
/** The material of a preview: its own with some light of its own, for the night; in red where it may not stand. */
function ghostly(m: Mesh, red: boolean): Material | Material[] {
  const own = owns.get(m) ?? m.material; owns.set(m, own); const dyed = (x: Material, no: boolean) => { const r = x.clone() as MeshStandardMaterial; if (no) r.color?.set('#ff5a40'); r.emissive?.set(no ? '#a01808' : '#7fae5a'); return r }
  const of = (x: Material) => { let two = skins.get(x); if (!two) skins.set(x, two = [dyed(x, false), dyed(x, true)]); return two[+red] }; return Array.isArray(own) ? own.map(of) : of(own)
}
export class Ghost {
  private body?: Object3D; private of = ''; private red?: boolean; private rise = 0; private readonly frame: Frame
  constructor(readonly g: Game, private readonly look: (k: Kind) => Object3D) { this.frame = new Frame(g) }
  /** Once per frame: the thing in the hand and where it would stand; or the one that would be taken up; or nothing. */
  shows(dt: number, k?: Kind, s?: Spot, over?: PlacedThing) {
    const f = this.frame, wall = k?.where.length === 1 && k.where[0] === 'wall'; if (this.body && this.of !== (s ? k?.id : '')) this.gone()
    if (s) { this.floats(dt, k!, s, wall); const [x, z] = middle(k!, s.pos, s.yaw); if (wall) f.show(); else f.show(_v.set(x, s.pos.y + (s.lift ?? 0) + 0.05, z), s.yaw, k!.size.x / 2, k!.size.z / 2, s.why ? NOT : FREE, k!.flat ? 0 : TALL) }
    else if (over && k) { const [x, z] = middle(k, over.pos, over.yaw); f.show(_v.set(x, over.e.pos.y + 0.06, z), over.yaw, k.size.x / 2, k.size.z / 2, PICKED, k.flat ? 0 : TALL) } else f.show()
    f.frame(dt)
  }
  private floats(dt: number, k: Kind, s: Spot, wall: boolean) {
    const { g } = this, red = !!s.why; let o = this.body; if (!o) { o = this.body = this.look(k); this.of = k.id; this.red = undefined; this.rise = 0.5; o.traverse((x) => { x.userData.noCollide = true; x.castShadow = false }); o.position.copy(s.pos); o.rotation.y = s.yaw; g.scene.add(o) }
    if (red !== this.red) { this.red = red; o.traverse((x) => { if ((x as Mesh).isMesh) (x as Mesh).material = ghostly(x as Mesh, red) }) }
    const light = red ? 0.6 : 0.07 + 0.05 * Math.sin(g.time * 4.5); o.traverse((x) => { for (const m of [(x as Mesh).material ?? []].flat() as MeshStandardMaterial[]) if (m.emissive) m.emissiveIntensity = light })
    const p = o.position, a = 1 - Math.exp(-20 * dt); this.rise += (wall ? -this.rise : 0.05 + 0.025 * Math.sin(g.time * 5) - this.rise) * (1 - Math.exp(-9 * dt)); p.x += (s.pos.x - p.x) * a; p.z += (s.pos.z - p.z) * a; p.y += (s.pos.y + (s.lift ?? 0) + (wall ? 0 : this.rise) - p.y) * a; o.rotation.y += wrapAngle(s.yaw - o.rotation.y) * a
  }
  private gone() { this.body?.removeFromParent(); this.body = undefined; this.of = '' }
  end() { this.gone(); this.frame.dispose() }
}
