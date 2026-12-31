// What somebody knows: whom they see, what they hear, where they last saw it, and how worried they are.
import { Vector3 } from 'three'
import type { Game } from '../game'
import type { Entity } from '../core/entity'
import type { Gate } from '../physics/gates'
import { angleTo, clamp, toVec, yawOf, type Place } from '../core/math'
import { underfoot } from '../world/underfoot'

/** calm, suspicious (it noticed something and looks), alert (it knows and acts), lost (it knew, and searches). */
export type Alert = 'calm' | 'suspicious' | 'alert' | 'lost'
/** What made somebody look up. */
export type Notice = 'sight' | 'step' | 'print' | 'noise' | 'door' | 'body' | 'lamp' | 'light' | 'call' | 'touch' | 'blow'
export interface SenseSettings { sight: number; fov: number; hearing: number; notice: number; memory: number; shadows?: boolean }

const _a = new Vector3(), _b = new Vector3(), _v = new Vector3(), _p = new Vector3(), _d = new Vector3()
const eyes = (e: any, out: Vector3) => out.set(e.pos.x, e.pos.y + (e.eye ?? (e.height ? e.height * 0.9 : (e._legs ? 1.6 - e._legs.foot : 1))) * (e.crouching ? 0.6 : 1), e.pos.z)
/** How loud somebody's own steps are, as metres at which they can be heard. */
export const stepNoise = (e: any) => { const v = Math.hypot(e.vel.x, e.vel.z); return v < 0.4 ? 0 : e.crouching ? v * 0.45 : v * 1.55 }
/** How much louder or quieter a floor is than stone, for ears that care. */
const FLOOR: Record<string, number> = { metal: 1.35, water: 1.25, gravel: 1.2, leaves: 1.2, wood: 1.1, glass: 1.1, dirt: 0.8, mud: 0.8, snow: 0.8, grass: 0.75, sand: 0.7, carpet: 0.55 }
const under = (g: Game, e: any) => FLOOR[underfoot(g, e.pos, e.mover?.ground)] ?? 1
/** How far one sees somebody on whom that much light falls, as a share of plain sight: 1 under a lamp, half in moonlight, a fifth in the dark. */
export const byLight = (lit: number) => 0.2 + 0.8 * Math.min(1, lit * 2) ** 0.8 + 0.5 * Math.max(0, lit - 0.5)
/** The same for somebody as they are now: light, crouching, moving, what hides them, and the air. 1.25 at most in the sun, 1.56 for somebody who sprints there. */
export function openness(g: Game, t: any): number {
  const T = g.torches?.get(t), v = Math.hypot(t.vel.x, t.vel.z), lit = g.lit(t), roofed = isFinite((g as any).roofAt?.(t.pos) ?? Infinity)
  return byLight(T?.on && T.charge > 0 && !t.hiding ? Math.max(0.6, lit) /* a torch shows who holds it */ : lit) * (t.crouching ? 0.6 : 1) * (v < 0.3 ? 0.8 : v <= (t.walkSpeed ?? 2) * 1.3 ? 1 : v <= (t.speed ?? 5.5) * 1.15 ? 1.12 : 1.25) * (1 - clamp(t.cover ?? 0)) * (roofed ? 1 : (g.sky as any).falls(_v).clear)
}

export class Senses {
  /** Whom it minds now. */ target?: Entity
  /** Sees the target at this moment. */ sees = false
  /** 0..1: how sure it is that something is there. */ sure = 0
  level: Alert = 'calm'
  /** @internal it is not its turn: it notices nobody */ shut = false
  /** Where it last saw, heard or felt the target. */ readonly last = new Vector3()
  /** It has seen the target through a portal, there behind that: it looks there, and goes to where he is. */ beyond?: Vector3; /** Which way the target was going then. */ readonly heading = new Vector3()
  /** Game time at which it last saw the target. */ seenAt = -1e9
  /** The last sound it noticed. */ heard?: { at: Vector3; time: number; loud: number; by?: Entity }
  /** Game time when the level last changed. */ since = 0
  /** Radians its head is turned to the left: it looks there. */ turned = 0
  /** Multiplies how far it sees: above 1 while there is an alarm. */ wary = 1
  /** What it noticed last: 'sight', 'step', 'door', 'body' … */ why?: Notice; private toldAt = -9
  private turn: number
  constructor(readonly g: Game, readonly e: Entity, readonly s: SenseSettings, private foes: () => Entity[], private change: (now: Alert, was: Alert) => void) { this.turn = e.id % 6 }

  /** Seconds since it last saw the target. */
  get unseen() { return this.g.time - this.seenAt }
  /** Where somebody is for its eyes: there, or behind the end of a portal through which it sees him. */
  private at(t: any, x?: Gate): Vector3 { return x ? x.other.place(_p.copy(t.pos)) : t.pos }
  /** Is there nothing in between, and if it looks through a portal, is it that one? */
  private free(from: Vector3, to: Vector3, x?: Gate): boolean { const P = this.g.physics; if (!x) return P.clear(from, to, NOBODY); const far = _d.subVectors(to, from).length(); return P.gates!.cross(from, _d.divideScalar(far), far)?.gate === x && !P.ray(from, _d, { max: far - 0.05, through: true, tag: '\u0000none' }) }
  /** Could it see this entity now? Looks at distance, angle, fog and what stands between. x: through this end of a portal. */
  canSee(t: any, range = this.s.sight, x?: Gate): boolean {
    const e = this.e, at = this.at(t, x), dx = at.x - e.pos.x, dz = at.z - e.pos.z, d = Math.hypot(dx, dz); if (this.shut || d > range || t.alive === false || t.hidden === true || t.hiding) return false
    const off = Math.abs(angleTo(e.yaw, yawOf(dx, dz))), half = this.level === 'alert' ? Math.PI : this.s.fov / 2, close = 1.3 + (t.crouching ? 0 : 0.7)
    if (d > close && (off > half * 1.35 || (off > half && d > range * 0.45))) return false
    // Its chest first, then its head: half hidden behind a crate is still seen.
    this.parts(t, x)
    // Through fog it sees as much less far as less gets through.
    if (d > range * this.g.mist.clear(_a, _v)) return false; return this.free(_a, _v, x) || this.free(_a, _b, x)
  }
  /** Its own eyes (_a), and the chest (_v) and the eyes (_b) of the other one, as it sees them. */
  private parts(t: any, x?: Gate) { eyes(this.e, _a); eyes(t, _b); const h = _b.y - t.pos.y; _v.set(_b.x, t.pos.y + h * 0.6, _b.z); if (x) { x.other.place(_v); x.other.place(_b) } }
  /** How well it sees somebody at this moment: 0 not at all, 1 plainly. Those with shadows see people in the light from afar and people in the dark only close by. */
  view(t: any, x?: Gate): number {
    const S = this.s, e = this.e, at = this.at(t, x), dx = at.x - e.pos.x, dz = at.z - e.pos.z, d = Math.hypot(dx, dz), hot = this.level === 'alert' ? 1.35 : this.wary
    if (!S.shadows) return this.canSee(t, S.sight * (this.level === 'alert' ? 1.35 : 1), x) ? clamp(1.5 - d / S.sight, 0.25, 1.5) / 1.5 * (t.crouching ? 0.5 : 1) : 0
    if (this.shut || d > S.sight * hot * 1.6 || t.alive === false || t.hidden === true || t.hiding) return 0
    const off = Math.abs(angleTo(e.yaw + this.turned, yawOf(dx, dz))), half = Math.min(Math.PI, S.fov / 2 * (this.level === 'alert' ? 1.5 : 1)); if (off > half * 1.25) return 0
    // The corner of the eye sees less.
    let far = S.sight * hot * (off > half ? 0.35 : 1 - 0.4 * clamp((off / half - 0.6) / 0.4)) * openness(this.g, t); if (d > far) return 0
    this.parts(t, x); far *= this.g.mist.clear(_a, _v); if (d > far) return 0
    if (!this.free(_a, _v, x)) { far *= 0.6; if (d > far || !this.free(_a, _b, x)) return 0 } // only its head shows
    return clamp(1.12 - d / far, 0.1, 1)
  }
  /** Says what it has noticed: 'notice' with { what, at, by }. */
  private tells(what: Notice, at: Vector3, by?: Entity) { this.why = what; if (this.g.time - this.toldAt < 1 && this.level !== 'calm') return; this.toldAt = this.g.time; this.e.emit('notice', { what, at: at.clone(), by }) }
  /** Something is not as it should be: it grows suspicious and wants to know what is there. */
  wonder(what: Notice, at: Vector3, by?: Entity) { if (this.shut || this.level === 'alert') return; this.tells(what, at, by); this.last.copy(at); if (this.level === 'suspicious') this.since = this.g.time; else this.set('suspicious') }
  set(l: Alert) { if (l === this.level) return; const was = this.level; this.level = l; this.since = this.g.time; if (l === 'calm') { this.target = undefined; this.sure = 0; this.heard = undefined } this.change(l, was) }
  /** Learns where somebody is, from a blow, a shout or a touch. */
  tell(t: Entity, sure = true, why: Notice = 'touch') { if (this.shut) return; if (this.level !== 'alert') this.tells(why, t.pos, t); this.target = t; this.last.copy(t.pos); this.seenAt = Math.max(this.seenAt, this.g.time - 0.5); if (sure) { this.sure = 1; this.set('alert') } else if (this.level === 'calm') this.set('suspicious') }
  /** Something made a noise. Returns true when it was heard. */
  hear(at: Vector3, loud: number, by?: Entity, what: Notice = 'noise'): boolean {
    if (this.shut) return false
    const d = Math.hypot(at.x - this.e.pos.x, at.z - this.e.pos.z) + Math.abs(at.y - this.e.pos.y) * 0.7; let r = loud * this.s.hearing; if (d > r) return false
    eyes(this.e, _a); _b.copy(at); _b.y += 0.8; if (!this.g.physics.clear(_a, _b, NOBODY)) r *= 0.45; if (d > r) return false
    const near = 1 - d / r, fuzz = d * 0.12 * (1 - near); this.heard = { at: new Vector3(at.x + this.g.range(-fuzz, fuzz), at.y, at.z + this.g.range(-fuzz, fuzz)), time: this.g.time, loud: near, by }
    if (this.level !== 'alert' || !this.sees) this.last.copy(this.heard.at)
    if (this.level !== 'alert') this.tells(what, this.heard.at, by); if (this.level === 'calm' || this.level === 'lost') this.set('suspicious'); else this.since = this.g.time
    this.e.emit('hear', this.heard); return true
  }
  /** Once per step. */
  tick(dt: number) {
    const g = this.g, T = this.target; if (T && (!T.alive || T.parent)) { this.target = undefined; this.sees = false; if (this.level === 'alert') this.set('lost') }
    if (this.sees && this.target) { this.last.copy(this.target.pos); this.heading.copy(this.target.vel); this.seenAt = g.time }
    // For a moment after losing sight it still knows which way you went.
    else if (this.target && this.level === 'alert' && this.unseen < 0.9) this.last.copy(this.target.pos)
    if ((g.clock.tick + this.turn) % 6) return
    const step = dt * 6, e = this.e, S = this.s, hush = S.shadows ? 1 - 0.45 * Math.max(g.sky.now.rain, g.sky.now.wind > 2 ? 0.7 : 0) /* rain and storm cover steps */ : 1; let best: Entity | undefined, bs = Infinity, plain = 0, beyond: Gate | undefined; const gates = g.physics.gates?.all
    for (const t of this.foes()) {
      if (t === e || !t.alive || t.parent) continue; const d = Math.hypot(t.pos.x - e.pos.x, t.pos.z - e.pos.z) + Math.abs(t.pos.y - e.pos.y) * 0.5 - (t === this.target ? 3.5 : 0)
      const view = S.shadows || d < bs ? this.view(t) : 0; if (view) { g.ai.seen(t, view, e); if (d < bs) { bs = d; best = t; plain = view; beyond = undefined } }
      // Whoever is seen through a portal is known to be there, but no blow and no shot is aimed at him: it goes to where he is.
      if (!view && !best && gates) for (const x of gates) if (x.open && x.before(e.pos) > 0) { const v = this.view(t, x); if (v > plain) { best = t; plain = v; beyond = x; g.ai.seen(t, v, e) } }
      const loud = S.hearing > 0 && t !== best ? stepNoise(t) * (S.shadows ? under(g, t) * hush : 1) : 0; if (loud && d < loud * S.hearing && (!this.sees || t !== this.target) && !(this.heard && g.time - this.heard.time < 0.45)) this.hear(t.pos, loud, t, 'step')
    }
    this.sees = !!best && !beyond; if (beyond) (this.beyond ??= new Vector3()).copy(this.at(best, beyond)); else if (best || this.unseen > 3) this.beyond = undefined
    if (best) {
      const d = beyond ? S.sight * (1.5 - 1.5 * plain) : e.dist(best), vis = (best as any).crouching ? 0.5 : 1; if (best !== this.target && (this.level !== 'alert' || !this.target || this.unseen > 0.5)) this.target = best; else if (best !== this.target) this.target = best
      this.sure = clamp(this.sure + step / Math.max(0.05, S.notice) * (S.shadows ? (0.3 + 1.2 * plain) * this.wary ** 2 : clamp(1.5 - d / S.sight, 0.25, 1.5) * vis) * (this.level === 'suspicious' || this.level === 'lost' ? 1.6 : 1)); this.last.copy(best.pos); this.seenAt = g.time
      if (this.sure >= 1 ? this.level !== 'alert' : this.sure > 0.3 && this.level === 'calm') this.tells('sight', best.pos, best); if (this.sure >= 1) this.set('alert'); else if (this.sure > 0.3 && this.level === 'calm') this.set('suspicious')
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
export function noise(g: Game, all: { senses: Senses; e: Entity; hostile(by: Entity): boolean }[], at: Place, loud: number, by?: Entity, what: Notice = 'noise') {
  const p = toVec(at, new Vector3(), (x, z) => g.groundAt(x, z)); let n = 0
  for (const b of all) if (b.e !== by && b.e.alive && b.senses.s.hearing > 0 && (!by || b.hostile(by)) && b.senses.hear(p, loud, by, what)) n++
  return n
}
