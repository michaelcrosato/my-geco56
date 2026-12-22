// Living faces: blinking, looking about, talking and feelings, on the eight small bones of the 'universal' people.
import { Object3D, Quaternion, type AnimationClip } from 'three'
import type { Game } from '../game'
const BONES = ['eye_l', 'eye_r', 'lids', 'jaw', 'brow_l', 'brow_r', 'mouth_l', 'mouth_r'], q = new Quaternion()
interface Look { name: string; dur: number; loop: boolean; at: (((t: number) => ArrayLike<number>) | null)[] }
const looks = new Map<AnimationClip, Look>()
/** Plays expressions: hero.feel('smile'). Goes back to the calm face, or the one set as usual. */
export class Face {
  private bones: (Object3D | undefined)[]; private rest: Quaternion[]; private now?: Look; private t = 0; private fade = 1; private from: Quaternion[]; private until = 0
  /** Expression when nothing else happens. */ usual = 'calm'
  constructor(readonly g: Game, root: Object3D, readonly family: string, id = 0) { this.bones = BONES.map((n) => root.getObjectByName(n)); this.rest = this.bones.map((b) => b?.quaternion.clone() ?? new Quaternion()); this.from = this.rest.map((r) => r.clone()); this.t = id * 1.37 % 5 }
  get alive() { return !!this.bones[0] }
  private look(name: string): Look | undefined {
    const c = this.g.assets.clip(`${this.family}/face_${name}`); if (!c) return; let l = looks.get(c)
    if (!l) looks.set(c, l = { name, dur: c.duration || 0.01, loop: !!this.g.assets.meta('clip', `${this.family}/face_${name}`)?.loop, at: BONES.map((b) => { const tr = c.tracks.find((x) => x.name === b + '.quaternion'), i = (tr as any)?.createInterpolant(); return i ? (t: number) => i.evaluate(t) : null }) }); return l
  }
  /** Shows a feeling for some seconds (0: until told otherwise). Unknown names are ignored. */
  show(name: string, seconds = 1.2) { const l = this.look(name); if (!l || (this.now === l && l.loop)) { if (l) this.until = seconds ? this.until + 0 : 0; return } this.bones.forEach((b, i) => { if (b) this.from[i].copy(b.quaternion) }); this.now = l; this.t = l.loop ? this.t : 0; this.fade = 0; this.until = seconds }
  update(dt: number) {
    if (!this.alive) return; this.t += dt; this.fade = Math.min(1, this.fade + dt * 8); if (this.until > 0 && (this.until -= dt) <= 0) { this.until = 0; if (this.now?.name !== this.usual) this.show(this.usual, 0) }
    if (!this.now) { this.show(this.usual, 0); this.fade = 1; if (!this.now) return } const l = this.now as Look, t = l.loop ? this.t % l.dur : Math.min(this.t, l.dur)
    this.bones.forEach((b, i) => { if (!b) return; const f = l.at[i]; if (f) q.fromArray(f(t) as any); else q.copy(this.rest[i]); b.quaternion.copy(this.from[i]).slerp(q, this.fade) })
  }
}
