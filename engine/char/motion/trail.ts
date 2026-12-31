// The hand along the wall. Whoever runs close by a wall, a fence, a crate or a parked cart puts a hand up to it: the hand goes out ahead of him,
// touches with the tips of its fingers, falls back a little and runs along, over every bump, on whatever that is made of. Low things have it on
// top. Where they end it stays behind on the edge until the arm is long, and then comes home by its own swing. Whoever stops there leans on it for
// a while. It is a habit (habits.ts): all of it happens in frames.
import { Vector3 } from 'three'
import type { Entity } from '../../core/entity'
import { clamp, damp, fxRng, lerp, smooth } from '../../core/math'
import type { Game } from '../../game'
import { t as text } from '../../ui/lines'
import { copy } from './cue'
import type { Feels, HeroHabit, Met } from './habits'
import { wayOn } from './knobs'
import { HELP } from './law'
import type { Grip, Side } from './move'
import type { Six } from './springs'

/** Metres of the flagship: how much further ahead of its place the hand meets a wall, how far it may stay behind on an edge until the arm is long, how far in it lies on what is low, and how far it is lifted where there is nothing under it. */
const MEETS = 0.17, BEHIND = -0.4, IN = 0.045, OVER = 0.03
/** Seconds that he sees ahead: he puts his hand out before the wall begins, and only if it goes on for a while. */
const SEES = 0.2, LASTS = 0.42
/** Lines that slope down beside him, as far apart as a rail is thick, so that none lies between them: how many, and the height and way out of the points of the lowest, added up. */
const LINES = 6, LOWEST = 1.14, NEXT = 0.1, SLOPE = Math.SQRT1_2
/** Metres ahead of his shoulder where the hand is at ease: far ahead beside a near wall, with the elbow down; a little behind beside one that takes a long arm. */
const ease = (gap: number) => lerp(0.26, -0.06, clamp((gap - 0.34) / 0.28))
/** Does this thing go anywhere? Then a hand on it goes along. */
export const moves = (e?: Entity) => !!e?.body && e.body.kind !== 'static'
const _p = new Vector3()
/** What is heard of a hand that runs along something, by what that is made of, and how much of it a controller lets one feel. */
const RUBS: Record<string, readonly [string, number]> = { stone: ['rub_stone', 0.07], wood: ['rub_wood', 0.05], metal: ['rub_metal', 0.025], glass: ['rub_glass', 0.015], grass: ['rub_leaves', 0.045], leaves: ['rub_leaves', 0.045], carpet: ['rub_cloth', 0.02], snow: ['rub_cloth', 0.02] }, made = new WeakMap<Entity, readonly [string, number]>()
export function rubOf(g: Game, e?: Entity) { let r = e && made.get(e); if (!r) { r = RUBS[e && g.audio?.madeOf(e) || 'stone'] ?? RUBS.stone; if (e) made.set(e, r) } return r }

/** What one hand knows of what it runs along. */
class Trail {
  /** It lies on top of something low, not against something high. */ private low = false; private host?: Entity
  /** Which way the wall faces, and the top of what is low; and the way he goes along it. */ private readonly out = new Vector3(); private readonly top = new Vector3(); private readonly way = new Vector3()
  /** Where the last ray found it; metres that the hand is off it, over a dent, before a bump, where there is nothing. */ private readonly last = new Vector3(); private off = 0
  /** Metres from his middle to it, over his feet, and ahead of his shoulder. */ private gap = 0; private up = 0; private ahead = 0
  /** Has it been under his hand yet? Seconds since it is not any more, and since he stopped; and where the hand stays when he has. */ private met = false; private gone = 0; private rest = 0; private readonly spot = new Vector3()
  /** How long he leans there this time. */ private patient = 2

  /** Is there something for this hand? on: it lies there already. */
  find(f: Feels, s: Side, on: boolean): this | false | undefined {
    const { cue, size, speed, reach: k, at } = f, v = cue.vel, slow = Math.sqrt(f.k), [begin, end, tight] = HELP.trail, flies = cue.on === 'air' /* a leap spreads his arms, and the one beside a wall would go through it: its hand stays on that */; if (cue.on !== 'ground' && !flies || cue.tall < 0.9 || !on && (!flies && speed < 1.2 * slow || f.other)) return false
    if (on) { this.rest = !flies && speed < 0.9 * slow ? this.rest + f.dt : 0; if (this.rest > this.patient || this.spot.y && cue.asked > 0.3) return false; if (this.rest) return this }
    const high = 0.915 * size.shoulder; let w = on ? this.under(f, s) : f.side(s, high, SEES * speed, 0.9 * k); if (!on) this.low = !w && !flies && !!(w = this.below(f, s)); if (w && Math.abs(w.out.y) > 0.3) w = null; if (on && flies && (this.low || !w)) return false // he has left the ground beside something low, or is above the wall: his arm is his own again
    if (on) { this.follow(f, w); if (w) { this.met = true; this.gone = 0 } else this.gone += f.dt } else if (w) { this.out.set(w.out.x, 0, w.out.z).normalize(); this.last.copy(w.at); this.host = w.host; this.gap = this.far(at); if (this.low && !this.lies(f)) return } else return
    const n = this.out, into = -(v.x * n.x + v.z * n.z); if (this.gap < Math.min(tight * k, f.wide) - 0.03 || this.gap > (on ? end : begin) * k || Math.abs(into) > (on ? 0.6 : 0.45) * speed + (flies ? 0.5 : 0)) return false
    if (on) return w || !this.met && f.t < SEES + 0.12 ? this : undefined
    // In a leap not for what he will be above in a moment, nor when he is about to land.
    if (flies) { const rise = Math.max(0, v.y) ** 2 / 50, w = f.side(s, high + rise, 0.6 * speed, 0.9 * k); if (cue.landing && cue.landing.t < 0.4 || !w || w.out.dot(n) < 0.8) return }
    // Not for a post, nor for the last yard of a wall.
    const again = f.side(s, this.low ? this.last.y - at.y - 0.05 * k : high, LASTS * speed + 0.1, 0.9 * k); if (!again || again.out.dot(n) < 0.8) return
    this.off = this.gone = this.rest = this.spot.y = 0; this.met = false; this.up = (0.915 + fxRng.range(-0.03, 0.02)) * size.shoulder; this.patient = fxRng.range(1.4, 3.2); this.order(f); return this
  }
  /** Has its sounds made while the hand is on its way there: the first time that takes a moment. */
  private order({ who }: Feels) { const bank = who.player && who.g.audio?.mixer.bank; if (!bank) return; for (const n of ['pat', rubOf(who.g, this.host)[0]]) for (const t of bank.def(n)?.takes ?? []) void bank.load(t, false, true) }
  /** Rails and crates: two of the sloping lines at a time until one meets something, and then its side. */ private line = 0
  private below(f: Feels, s: Side) {
    const { at, on, left, reach: k, size, speed } = f, side = s ? -1 : 1, x = 0.2 * k, a = SEES * speed; for (let n = 0; n < 2; n++) {
      const y = (LOWEST + NEXT * this.line - 0.2) / 1.418 * size.shoulder, w = f.ray(at.x + on.x * a + left.x * side * x, at.y + y, at.z + on.z * a + left.z * side * x, left.x * side * SLOPE, -SLOPE, left.z * side * SLOPE, 0.8 * k)
      // It meets the side of it, or its top: then the side is a little below that.
      const v = !w || w.at.y - at.y < 0.5 * size.shoulder ? null : w.out.y < 0.3 ? w : f.side(s, w.at.y - at.y - 0.03 * k, a, 0.9 * k); if (v) return v; this.line = (this.line + 1) % LINES
    } return null
  }
  /** Metres from a place to the plane it lies in. */ private far(at: { x: number; z: number }) { const { last: p, out: n } = this; return (at.x - p.x) * n.x + (at.z - p.z) * n.z }
  /** Feels how far it is where the hand lies, and just before where its fingers will be on the next picture: what sticks out there it goes over already. */
  private under(f: Feels, s: Side) {
    const { reach: k, cue: { vel: v }, dt } = f, p = f.palm(s), n = this.out, d = 0.4 * k, y = this.low ? this.last.y - 0.035 * k : p.y, x = p.x + n.x * d, z = p.z + n.z * d, long = d + 0.35 * k, a = f.speed > 1 ? dt + Math.max(0.17 * k / f.speed, 0.038) : 0
    if (!this.low && a) { const w = f.ray(x + v.x * a, y, z + v.z * a, -n.x, 0, -n.z, long); this.ridge = w && Math.abs(w.out.y) < 0.3 ? w.far : 9 } else this.ridge = 9; return f.ray(x, y, z, -n.x, 0, -n.z, long)
  }
  /** What the ray ahead of the hand has met, in metres from where the one at the hand begins. */ private ridge = 9
  /** Is its top there one that a hand can lie on? Then last is on it. */
  private lies(f: Feels) {
    const n = this.out, p = this.last, d = 0.03 * f.reach, h = 0.88 * f.size.shoulder, t = f.ray(p.x - n.x * d, f.at.y + h, p.z - n.z * d, 0, -1, 0, h - 0.5 * f.size.shoulder); if (!t || t.out.y < 0.8) return false
    p.y = t.at.y; this.top.copy(t.out); return true
  }
  /** Goes on along it: over what sticks out at once, into what is hollow by and by. */
  private follow(f: Feels, w: Met | null) {
    const { out: n, last: p, low } = this; let to = w || !this.met ? 0 : OVER * f.reach; if (w) {
      const was = p.y, x = (w.at.x - p.x) * n.x + (w.at.z - p.z) * n.z, up = w.far - this.ridge; p.set(w.at.x, low ? p.y : w.at.y, w.at.z); this.host = w.host; n.lerp(_p.set(w.out.x, 0, w.out.z), 1 - Math.exp(-12 * f.dt)).normalize()
      if (low) { _p.copy(this.top); if (this.lies(f)) { this.off = Math.max(0, this.off + was - p.y); this.top.copy(_p.lerp(this.top, 1 - Math.exp(-12 * f.dt)).normalize()) } } else { to = Math.max(0, up); this.off = Math.max(0, this.off - x) }
    }
    // A fast hand needs time to glide over a projection. Reach out
    // again more slowly when the wall recedes beyond it.
    this.gap = this.far(f.at)
    this.off = damp(this.off, to, to > this.off ? 58 : 22, f.dt)
  }
  /** Where the hand goes. */
  put(f: Feels, s: Side, g: Grip) {
    const { reach: k, at, speed, cue } = f, n = this.out, way = this.way.copy(f.on).addScaledVector(n, -(f.on.x * n.x + f.on.z * n.z)).normalize(), sh = f.shoulder(s), lead = (sh.x - at.x) * way.x + (sh.z - at.z) * way.z, home = ease(this.gap / k) * k; g.palm = 'brush'
    if (this.rest) { if (!this.spot.y) this.spot.copy(f.palm(s)) } else if (this.gone && this.ahead > BEHIND * k && this.gone < 0.15) this.ahead -= speed * f.dt; else {
      if (this.gone) this.gone = Math.max(this.gone, 0.15) /* his arm is long: from here on it comes along, instead of staying behind again on every second picture */
      // At a run the arm still swings a little.
      const swing = 0.03 * k * clamp(speed / 6) * Math.cos(2 * Math.PI * cue.phase) * (s ? 1 : -1), to = home + swing + MEETS * k * (1 - smooth(0.2, 0.55, f.t)); this.ahead = f.t ? damp(this.ahead, to, this.gone ? 8 : 14, f.dt) : to
    }
    if (!this.low && !this.rest) { g.kind = 'plane'; g.at.x = this.gap - this.off; g.at.y = this.up; g.at.z = this.ahead; g.host = moves(this.host) ? this.host : undefined; if (g.host) wayOn(g.host, n, g.out); else copy(g.out, n); return }
    g.kind = 'point'; g.host = undefined; copy(g.out, this.low ? this.top : n); if (this.rest) { copy(g.at, this.spot); return }
    const z = lead + this.ahead, x = this.gap + IN * k; g.at.x = at.x + way.x * z - n.x * x; g.at.y = this.last.y + this.off; g.at.z = at.z + way.z * z - n.z * x
  }
  /** The loop of its sound, as it is set now, and when a controller shook last. */ private sound?: ReturnType<Feels['who']['g']['sfx']>; private readonly how = { volume: 0, pitch: 1 }; private rub = RUBS.stone; private shook = 0
  /** A brushing that rises with his speed, of what he runs along; and in a controller a little of it. Only for whom somebody plays. */
  hear(f: Feels, share: number) {
    const { g, player } = f.who, { how } = this; if (!player || !g.sfx) return; const lies = f.lasts && share >= 1 && this.met && !this.gone && !this.rest, k = clamp(f.speed / 8), rub = lies ? rubOf(g, this.host) : this.rub
    if (this.sound && (!lies || rub !== this.rub)) this.hush(); if (!lies) return; const volume = 0.25 + 0.85 * k, pitch = 0.7 + 0.5 * k
    if (!this.sound) { this.rub = rub; how.volume = volume; how.pitch = pitch; g.sfx('pat', { at: f.who, volume: 0.5 + k }); this.sound = g.sfx(rub[0], { at: f.who, loop: true, volume, pitch, fade: 0.06 }) }
    else if (Math.abs(volume - how.volume) > 0.04 || Math.abs(pitch - how.pitch) > 0.02) { how.volume = volume; how.pitch = pitch; this.sound.set(how) }
    if ((this.shook -= f.dt) < 0) { this.shook = 0.09; const d = g.inputs.devices; if (d.kind(player) === 'gamepad') d.rumble(player, 0, 0.1, rub[1] * (0.5 + 0.8 * k)) }
  }
  hush() { this.sound?.stop(0.1); this.sound = undefined }
  lay(f: Feels, s: Side, share: number, add: Six) { const side = s ? -1 : 1; add.aside += side * (this.gap / f.reach - 0.45) * 0.35 * share; add.twist -= side * 0.55 * this.ahead / f.reach * share }
}
export const trail: HeroHabit = {
  say: text`Run close along a wall, a fence or a crate.`, limb: 'arm', air: true, after: 0.06, out: 0.24, back: 0.2, patience: 0.2, mind: () => new Trail(),
  want: (f, s, on) => (f.mind as Trail).find(f, s, on), at: (f, s, m: Trail, g) => m.put(f, s, g), lay: (f, s, share, add) => { const m = f.mind as Trail; m.hear(f, share); m.lay(f, s, share, add) }, hush: (m: Trail) => m.hush(),
}
