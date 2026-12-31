// What a flight is to whoever plays it, beyond his body in the picture: his voice, the wind that rises as he falls and rushes past him, and
// the place where he will come down. Looks and sounds only, no rule knows of it. His voice goes by steps, as moves begin; the rest goes by pictures.
import { clamp, damp, smooth } from '../../core/math'
import { SPEAKERS } from '../../audio/lines'
import type { Entity } from '../../core/entity'
import type { Decal } from '../../fx/decals'
import type { Effect } from '../../fx/effects'
import type { Character } from '../character'
import type { Cue } from './cue'
import type { Effort } from './move'
import { rubOf } from './trail'

/** How loud he is, by what it takes. */
const LOUD: Record<Effort | 'gasp', number> = { hup: 0.5, hah: 0.7, yah: 0.85, uff: 0.8, gasp: 0.5 }
/** How tall whoever was recorded is taken to be, in metres. */
const GROWN = 1.78
/** m/s at which a fall is first heard, at which it is as loud as it gets, and at which it takes his breath away. */
const RUSH = [9, 21] as const, DREAD = 13
/** Metres that a flight has to end lower than it began, for a mark to lie there; seconds ahead that it is shown under a cloth. */
const LOW = 1.6, AHEAD = 2.6
/** Seconds under water after which he gasps for air as he comes up; and those from one cry to the next while his soles burn, or all of him. */
const LONG = 2, OUCH = 0.62

/** Whose voice he has, as its sounds in the library begin, and how much higher than they were recorded. Nothing if he is silent, or his game has not brought it. */
function throat(c: Character): readonly [string, number] | undefined {
  const o = typeof c.voice === 'object' ? c.voice : { voice: c.voice }; if (o.voice === false || o.efforts === false) return
  const model = c.g.assets.meta('model', c.modelName) as { sex?: string; voice?: string } | undefined, his = o.voice ?? model?.voice, kind: string | undefined = his && (SPEAKERS[his]?.like ?? his), man = o.voice && kind ? /^(man|elder|giant|robot)$/.test(kind) : model?.sex === 'm', has = (who: string) => c.g.assets.has('sfx', who + '_hah_1')
  // A model brings the voice of its own sex. Somebody who is told to sound like the other one makes do with it, deeper or higher.
  const own = has(man ? 'male' : 'female'), who = man === own ? 'male' : 'female'; if (!own && !has(who)) return
  return [who, (o.pitch ?? 1) * clamp((GROWN / c.height) ** 0.6, 0.7, 1.7) * (kind === 'child' || kind === 'critter' ? 1.2 : 1) * (own ? 1 : man ? 0.72 : 1.4)]
}

/** A sound that lasts, and as it is set now. */
interface Loop { name: string; volume: number; pitch: number; sound?: ReturnType<Character['g']['sfx']> }
const loop = (): Loop => ({ name: '', volume: 0, pitch: 1 })
/** Has it go on, louder and higher as things stand, change to another one, or end: that is ''. */
function goesOn(c: Character, l: Loop, name: string, volume: number, pitch: number) {
  if (l.name !== name) { l.sound?.stop(0.15); l.sound = undefined; l.name = name; if (!name) return } else if (!name || l.sound && Math.abs(volume - l.volume) < 0.05 && Math.abs(pitch - l.pitch) < 0.02) return
  l.volume = volume; l.pitch = pitch; if (l.sound) l.sound.set(l); else l.sound = c.g.sfx(name, { at: c, loop: true, volume, pitch, fade: 0.12 })
}

export class Aloft {
  /** Efforts in one go, each a little higher than the last, and seconds on the ground since the last of them. */ private chain = 0; private rest = 0; private dreads = false; private dived = 0; private said?: { stop(fade?: number): void }
  /** The wind in his ears: how much of it there is, 0..1, and what one sees of it; and his boots on a wall that he slides down. */ private rush = 0; private readonly wind = loop(); private past?: Effect; private readonly boots = loop()
  /** Where he left the ground, how deep, 0..1, he is in a fall or under a cloth, and the mark where that ends. */ private from = 0; private long = false; private mark?: Decal; private pool?: Effect
  constructor(private readonly c: Character) {}

  /** After every step: what he lets out as a move begins. */
  count(was: Cue, now: Cue, dt: number) {
    const m = now.body, v = now.vel.y; if (now.on !== 'air') this.dreads = false; if (now.on === 'ground' && (this.rest += dt) > 0.4) this.chain = 0
    if (m.name !== was.body.name || m.t < was.body.t) { const { effort } = m.move.look; if (effort) this.cry(effort) }
    else if ((m.name === 'hot_foot' || m.name === 'ablaze') && Math.floor(m.t / OUCH) > Math.floor(was.body.t / OUCH)) this.cry('hah')
    const w = now.on === 'water' ? now.water : undefined; if (w && w.bed + w.depth - now.pos.y > 0.35) this.dived += dt; else { if (this.dived > LONG) this.cry('gasp'); this.dived = 0 }
    if (now.on === 'air' && !this.dreads && v < -DREAD && m.move.like !== 'pound' && !(now.landing && now.landing.t < 0.3)) { this.dreads = true; this.cry('gasp') }
  }
  private cry(what: Effort | 'gasp') {
    const { c } = this, t = throat(c); if (!t || what === 'gasp' && !c.g.assets.has('sfx', what)) return; const k = Math.min(7, this.chain); this.rest = 0; if (what !== 'uff') this.chain++; this.said?.stop(0.05)
    this.said = c.g.sfx(what === 'gasp' ? what : `${t[0]}_${what}`, { at: c, bus: 'voice', volume: LOUD[what], pitch: t[1] * (1 + 0.025 * k), vary: 0.12, priority: 4 })
  }

  /** On every picture. */
  frame(q: Cue, dt: number) {
    const { c } = this, { vel: v } = q, glides = q.body.move.like === 'glide', air = q.on === 'air' && c.alive, fast = Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z), to = !air || q.body.move.like === 'pound' ? 0 : glides ? 0.3 + 0.7 * smooth(4, 14, fast) : smooth(...RUSH, -v.y)
    this.rush = damp(this.rush, to, to > this.rush ? 6 : 12, dt); const k = this.rush, foot = q.body.name === 'wall_slide' ? q.holds.footL?.grip ?? q.holds.footR?.grip : undefined, on = foot?.host
    goesOn(c, this.wind, k > 0.04 ? 'wind' : '', 1.5 * k, 0.75 + 0.6 * k); goesOn(c, this.boots, foot && v.y < -0.8 ? rubOf(c.g, on && 'pos' in on ? on as Entity : undefined)[0] : '', 1.2 + 0.25 * fast, 0.5 + 0.05 * fast)
    if (!to || glides || k < 0.25) { this.past?.stop(0.06); this.past = undefined } else (this.past ??= c.g.fx?.('_past', c, { scale: c.height / GROWN })).amount = k
    this.ends(q, air, glides, dt)
  }
  /** Where a long flight ends a ring lies on the ground. It comes when that is known, and closes around the place as he gets there. On water rings run together where he meets it. */
  private ends(q: Cue, air: boolean, glides: boolean, dt: number) {
    const { c } = this, { g } = c, at = c._ob.position, { vel: v, landing: L } = q; if (!air) { this.from = at.y; this.long = false; this.unmark(0.25); return }
    let t = 0, y = 0, n: { x: number; y: number; z: number } | undefined
    if (glides) { if (v.y < -0.3 && !g.physics.dirty) { const h = g.physics.ray(at, v, { max: 2 * AHEAD * Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z), ignore: c }); if (h && h.normal.y > 0.5) { t = (at.y - h.point.y) / -v.y; y = h.point.y; n = h.normal } } }
    else if (L) { t = L.t; y = L.y }
    const top = t ? (g as any).water?.height?.(at.x + v.x * t, at.z + v.z * t) ?? -Infinity : -Infinity, wet = top > y + 0.3; if (wet) { t = top < at.y ? t - (top - y) / (glides ? -v.y : L!.speed) : 0; y = top }
    if (!t || (glides ? t > AHEAD : !(this.long ||= this.from - y > LOW))) { this.unmark(0.2); return }
    const x = at.x + v.x * t, z = at.z + v.z * t; if (g.physics.gates?.lies(x, y, z)) { this.unmark(0.1); return } if (wet) { this.unmark(0.1, false); (this.pool ??= g.fx?.('_pool', [x, y, z], { scale: c.radius / 0.4 }))?.pos.set(x, y + 0.03, z); return } this.pool?.stop(0.1); this.pool = undefined
    const wide = c.radius * (1.7 + 2.2 * Math.min(1, t)); let d = this.mark; if (!d) { d = this.mark = g.decal('halo', [x, y, z], { seconds: 0, normal: [0, 1, 0], color: '#ffffff', glow: 0.5, rot: 0, size: wide, opacity: 0 }); d.pos.set(x, y, z) }
    // Steering moves it along; what the ground does under it, it does at once.
    const e = 1 - Math.exp(-18 * dt); d.pos.set(d.pos.x + (x - d.pos.x) * e, y, d.pos.z + (z - d.pos.z) * e); if (n) d.normal.set(n.x, n.y, n.z); d.w = d.l = damp(d.w, wide, 14, dt); d.opacity = damp(d.opacity, 0.35 + 0.45 * clamp(1 - t / 0.9), 7, dt)
  }
  private unmark(seconds: number, pool = true) { this.mark?.remove(seconds); this.mark = undefined; if (pool) { this.pool?.stop(seconds / 2); this.pool = undefined } }
  /** Nobody sees him any more, or he is somewhere else. */
  clear() { this.rush = 0; this.past?.stop(0); this.past = undefined; for (const l of [this.wind, this.boots]) goesOn(this.c, l, '', 0, 1); this.unmark(0.1); this.long = false; this.from = this.c.pos.y }
}
