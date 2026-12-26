// Living faces: blinking, looking about, talking and feelings, on the eight small bones of the 'universal' people.
import { Object3D, Quaternion, type AnimationClip } from 'three'
import type { Game } from '../game'
const BONES = ['eye_l', 'eye_r', 'lids', 'jaw', 'brow_l', 'brow_r', 'mouth_l', 'mouth_r'], q = new Quaternion()
const JAW = 3, wide = new Quaternion(), /** From which face a yawn takes the mouth and the lids. */ YAWNS = [[JAW, 'shout'], [2, 'asleep']] as const
interface Look { name: string; dur: number; loop: boolean; at: (((t: number) => ArrayLike<number>) | null)[]; /** Moments with the mouth shut and wide open. */ ends?: [number, number] }
const looks = new Map<AnimationClip, Look>()
/** Plays expressions: hero.feel('smile'). Goes back to the calm face, or the one set as usual. */
export class Face {
  private bones: (Object3D | undefined)[]; private rest: Quaternion[]; private now?: Look; private t = 0; private fade = 1; private from: Quaternion[]; private until = 0
  /** Expression when nothing else happens. */ usual = 'calm'
  /** Radians that its eyes are turned to his left and down, on top of what the face shows. */ readonly eyes = { left: 0, down: 0 }
  /** How far he yawns, 0..1: over what the face shows his mouth opens and his eyes close. */ yawn = 0
  /** What it shows until it is told otherwise: the mood he is in. */ get lasting() { return this.until || !this.now ? this.usual : this.now.name }
  /** How open the mouth is while it talks, 0..1, if a voice says so. */ level?: () => number
  constructor(readonly g: Game, root: Object3D, readonly family: string, id = 0) { this.bones = BONES.map((n) => root.getObjectByName(n)); this.rest = this.bones.map((b) => b?.quaternion.clone() ?? new Quaternion()); this.from = this.rest.map((r) => r.clone()); this.t = id * 1.37 % 5 }
  get alive() { return !!this.bones[0] }
  private look(name: string): Look | undefined {
    const c = this.g.assets.clip(`${this.family}/face_${name}`); if (!c) return; let l = looks.get(c)
    if (!l) looks.set(c, l = { name, dur: c.duration || 0.01, loop: !!this.g.assets.meta('clip', `${this.family}/face_${name}`)?.loop, at: BONES.map((b) => { const tr = c.tracks.find((x) => x.name === b + '.quaternion'), i = (tr as any)?.createInterpolant(); return i ? (t: number) => i.evaluate(t) : null }) }); return l
  }
  /** Shows a feeling for some seconds (0: until told otherwise). Unknown names are ignored. */
  show(name: string, seconds = 1.2) { const l = this.look(name); if (!l || (this.now === l && l.loop)) { if (l) this.until = seconds ? this.until + 0 : 0; return } this.bones.forEach((b, i) => { if (b) this.from[i].copy(b.quaternion) }); this.now = l; this.t = l.loop ? this.t : 0; this.fade = 0; this.until = seconds }
  update(dt: number) {
    if (!this.alive) return; this.t += dt; this.fade = Math.min(1, this.fade + dt * 8); if (this.until > 0 && (this.until -= dt) <= 0) { this.until = 0; this.level = undefined; if (this.now?.name !== this.usual) this.show(this.usual, 0) }
    if (!this.now) { this.show(this.usual, 0); this.fade = 1; if (!this.now) return } const l = this.now as Look, t = l.loop ? this.t % l.dur : Math.min(this.t, l.dur)
    this.bones.forEach((b, i) => { if (!b) return; const f = l.at[i]; if (f && i === JAW && this.level && l.name === 'talk') { const [shut, open] = l.ends ??= mouthed(l, this.rest[i]); wide.fromArray(f(open) as any); q.fromArray(f(shut) as any).slerp(wide, this.level()) } else if (f) q.fromArray(f(t) as any); else q.copy(this.rest[i]); b.quaternion.copy(this.from[i]).slerp(q, this.fade) })
    if (this.yawn > 0) for (const [i, name] of YAWNS) { const f = this.look(name)?.at[i]; if (f) this.bones[i]?.quaternion.slerp(q.fromArray(f(0.3) as any), this.yawn) }
    const { left, down } = this.eyes; if (left || down) for (let i = 0; i < 2; i++) this.bones[i]?.quaternion.premultiply(q.set(Math.sin(down / 2), Math.sin(left / 2), 0, 1).normalize())
  }
}
/** When in a talking face the jaw is nearest to its rest, and when furthest from it. */
function mouthed(l: Look, rest: Quaternion): [number, number] { let shut = 0, open = 0, lo = Infinity, hi = -1; for (let i = 0; i < 40; i++) { const t = i / 40 * l.dur, a = q.fromArray(l.at[JAW]!(t) as any).angleTo(rest); if (a < lo) { lo = a; shut = t } if (a > hi) { hi = a; open = t } } return [shut, open] }
