// What somebody knows: whom they see, what they hear, where they last saw it, and how worried they are.
import { Vector3 } from 'three'
import type { Game } from '../game'
import type { Entity } from '../core/entity'
import { angleTo, clamp, toVec, yawOf, type Place } from '../core/math'

/** calm, suspicious (it noticed something and looks), alert (it knows and acts), lost (it knew, and searches). */
export type Alert = 'calm' | 'suspicious' | 'alert' | 'lost'
export interface SenseSettings { sight: number; fov: number; hearing: number; notice: number; memory: number }

const _a = new Vector3(), _b = new Vector3(), _v = new Vector3()
const eyes = (e: any, out: Vector3) => out.set(e.pos.x, e.pos.y + (e.eye ?? (e.height ? e.height * 0.9 : (e._legs ? 1.6 - e._legs.foot : 1))) * (e.crouching ? 0.6 : 1), e.pos.z)
/** How loud somebody's own steps are, as metres at which they can be heard. */
export const stepNoise = (e: any) => { const v = Math.hypot(e.vel.x, e.vel.z); return v < 0.4 ? 0 : e.crouching ? v * 0.45 : v * 1.55 }

export class Senses {
  /** Whom it minds now. */ target?: Entity
  /** Sees the target at this moment. */ sees = false
  /** 0..1: how sure it is that something is there. */ sure = 0
  level: Alert = 'calm'
  /** @internal it is not its turn: it notices nobody */ shut = false
  /** Where it last saw, heard or felt the target. */ readonly last = new Vector3()
  /** Which way the target was going then. */ readonly heading = new Vector3()
  /** Game time at which it last saw the target. */ seenAt = -1e9
  /** The last sound it noticed. */ heard?: { at: Vector3; time: number; loud: number; by?: Entity }
  /** Game time when the level last changed. */ since = 0
  private turn: number
  constructor(readonly g: Game, readonly e: Entity, readonly s: SenseSettings, private foes: () => Entity[], private change: (now: Alert, was: Alert) => void) { this.turn = e.id % 6 }

  /** Seconds since it last saw the target. */
  get unseen() { return this.g.time - this.seenAt }
  /** Could it see this entity now? Looks at distance, angle, fog and what stands between. */
  canSee(t: any, range = this.s.sight): boolean {
    const e = this.e, dx = t.pos.x - e.pos.x, dz = t.pos.z - e.pos.z, d = Math.hypot(dx, dz); if (this.shut || d > range || t.alive === false || t.hidden === true || t.hiding) return false
    const off = Math.abs(angleTo(e.yaw, yawOf(dx, dz))), half = this.level === 'alert' ? Math.PI : this.s.fov / 2, close = 1.3 + (t.crouching ? 0 : 0.7)
    if (d > close && (off > half * 1.35 || (off > half && d > range * 0.45))) return false
    // Its chest first, then its head: half hidden behind a crate is still seen.
    const P = this.g.physics; eyes(e, _a); eyes(t, _b); const h = _b.y - t.pos.y; _v.set(_b.x, t.pos.y + h * 0.6, _b.z)
    // Through fog it sees as much less far as less gets through.
    if (d > range * this.g.mist.clear(_a, _v)) return false; return P.clear(_a, _v, NOBODY) || P.clear(_a, _b, NOBODY)
  }
  set(l: Alert) { if (l === this.level) return; const was = this.level; this.level = l; this.since = this.g.time; if (l === 'calm') { this.target = undefined; this.sure = 0; this.heard = undefined } this.change(l, was) }
  /** Learns where somebody is, from a blow, a shout or a touch. */
  tell(t: Entity, sure = true) { if (this.shut) return; this.target = t; this.last.copy(t.pos); this.seenAt = Math.max(this.seenAt, this.g.time - 0.5); if (sure) { this.sure = 1; this.set('alert') } else if (this.level === 'calm') this.set('suspicious') }
  /** Something made a noise. Returns true when it was heard. */
  hear(at: Vector3, loud: number, by?: Entity): boolean {
    if (this.shut) return false
    const d = Math.hypot(at.x - this.e.pos.x, at.z - this.e.pos.z) + Math.abs(at.y - this.e.pos.y) * 0.7; let r = loud * this.s.hearing; if (d > r) return false
    eyes(this.e, _a); _b.copy(at); _b.y += 0.8; if (!this.g.physics.clear(_a, _b, NOBODY)) r *= 0.45; if (d > r) return false
    const near = 1 - d / r, fuzz = d * 0.12 * (1 - near); this.heard = { at: new Vector3(at.x + this.g.range(-fuzz, fuzz), at.y, at.z + this.g.range(-fuzz, fuzz)), time: this.g.time, loud: near, by }
    if (this.level !== 'alert' || !this.sees) this.last.copy(this.heard.at)
    if (this.level === 'calm' || this.level === 'lost') this.set('suspicious'); else this.since = this.g.time
    this.e.emit('hear', this.heard); return true
  }
  /** Once per step. */
  tick(dt: number) {
    const g = this.g, T = this.target; if (T && (!T.alive || T.parent)) { this.target = undefined; this.sees = false; if (this.level === 'alert') this.set('lost') }
    if (this.sees && this.target) { this.last.copy(this.target.pos); this.heading.copy(this.target.vel); this.seenAt = g.time }
    // For a moment after losing sight it still knows which way you went.
    else if (this.target && this.level === 'alert' && this.unseen < 0.9) this.last.copy(this.target.pos)
    if ((g.clock.tick + this.turn) % 6) return
    const step = dt * 6, e = this.e, S = this.s; let best: Entity | undefined, bs = Infinity
    for (const t of this.foes()) {
      if (t === e || !t.alive) continue; const d = Math.hypot(t.pos.x - e.pos.x, t.pos.z - e.pos.z) + Math.abs(t.pos.y - e.pos.y) * 0.5 - (t === this.target ? 3.5 : 0)
      if (d < bs && this.canSee(t, S.sight * (this.level === 'alert' ? 1.35 : 1))) { bs = d; best = t }
      const loud = S.hearing > 0 && t !== best ? stepNoise(t) : 0; if (loud && d < loud * S.hearing && (!this.sees || t !== this.target) && !(this.heard && g.time - this.heard.time < 0.45)) this.hear(t.pos, loud, t)
    }
    this.sees = !!best
    if (best) {
      const d = e.dist(best), vis = (best as any).crouching ? 0.5 : 1; if (best !== this.target && (this.level !== 'alert' || !this.target || this.unseen > 0.5)) this.target = best; else if (best !== this.target) this.target = best
      this.sure = clamp(this.sure + step / Math.max(0.05, S.notice) * clamp(1.5 - d / S.sight, 0.25, 1.5) * vis * (this.level === 'suspicious' || this.level === 'lost' ? 1.6 : 1)); this.last.copy(best.pos); this.seenAt = g.time
      if (this.sure >= 1) this.set('alert'); else if (this.sure > 0.3 && this.level === 'calm') this.set('suspicious')
    } else {
      if (this.level !== 'alert') this.sure = Math.max(0, this.sure - step / 2.5)
      if (this.level === 'alert' && this.unseen > S.memory) this.set('lost')
      else if ((this.level === 'suspicious' && g.time - this.since > 5) || (this.level === 'lost' && g.time - this.since > S.memory * 1.6)) this.set('calm')
    }
  }
  /** Where the target will be in some seconds, if it goes on as it did. */
  ahead(seconds: number, out = new Vector3()) { const t = this.target; return t && this.sees ? out.copy(t.pos).addScaledVector(_v.set(t.vel.x, 0, t.vel.z), seconds) : out.copy(this.last) }
}
const NOBODY: Entity[] = []
export function noise(g: Game, all: { senses: Senses; e: Entity; hostile(by: Entity): boolean }[], at: Place, loud: number, by?: Entity) {
  const p = toVec(at, new Vector3(), (x, z) => g.groundAt(x, z)); let n = 0
  for (const b of all) if (b.e !== by && b.e.alive && b.senses.s.hearing > 0 && (!by || b.hostile(by)) && b.senses.hear(p, loud, by)) n++
  return n
}
