// What he does while he holds on somewhere and waits: he shifts his weight from one leg to the other, looks along the edge or over his
// shoulder, and now and then lets a hand hang and shakes it out. Only to be seen: for the rules both his hands stay where they are.
import { damp, fxRng, smooth } from '../../core/math'
import { t as text } from '../../ui/lines'
import type { Feels, HeroHabit } from './habits'
import type { Side } from './move'

/** By the names of moves: how far his hips go over to the leg that bears him, in shares of their height; may he shake out a hand? */
const WHERE: Record<string, readonly [sways: number, shakes: boolean]> = { hang: [0.07, true], climb: [0.05, true], ladder: [0.045, true], pole: [0.03, true], bars: [0.03, true], rope: [0.02, false], high_bar: [0.03, false] }
/** Seconds that a hand is off, and in which it goes and comes back; and for the shaking itself. */
const OFF = 1.7, GOES = 0.32, SHAKES = [0.45, 1.15]
class Waits {
  /** The knee that is high: 1 the left one, -1 the right one, now and soon; and seconds until he changes. */ leg = -1; on = -1; until = 0
  /** The hand that hangs, for how long already, below 0 not at all, and seconds until the next time. */ hand: Side = 1; shakes = -1; next = 0
  /** Where he looks: to his left, up and ahead, in his heights; and how much of his head follows. */ readonly at = [0, 0, 1]; much = 0
  /** Anew, wherever he holds on now. */
  begins() { this.leg = this.on = -1; this.until = fxRng.range(0.9, 2); this.shakes = -1; this.next = fxRng.range(4, 8); this.much = 0 }
}
export const hang: HeroHabit = {
  say: text`Hold on somewhere, and wait.`, limb: 'trunk', after: 0.35, out: 0.5, back: 0.18, mind: () => new Waits(),
  want: (f, _s, on) => {
    const { cue, who, mind: m } = f, still = cue.on === 'hold' && cue.body.name in WHERE && who.wish.lengthSq() < 0.02 && Math.abs(who.skills.rate) < 0.1 && (WHERE[cue.body.name][1] || f.speed < 0.5); if (still && !on) (m as Waits).begins(); return still
  },
  pose: (f, p) => {
    const m = f.mind as Waits, { dt, cue, at, on, left } = f, [sways, may] = WHERE[cue.body.name] ?? [0, false]; if ((m.until -= dt) < 0 && m.shakes < 0) {
      m.until = fxRng.range(2.4, 4.6); m.on = -m.on
      // Along what he holds, over a shoulder and down, or up.
      const x = fxRng.next(), s = fxRng.next() < 0.5 ? 1 : -1; m.much = x < 0.25 ? 0 : 0.85; m.at[0] = s * (x < 0.8 ? 1.4 : 0.4); m.at[1] = x < 0.55 ? 0.9 : x < 0.8 ? 0.35 : 1.6; m.at[2] = x < 0.55 ? 0.35 : x < 0.8 ? -0.7 : 0.6
      if (may && f.lasts && (m.next -= 3) < 0) { m.next = fxRng.range(5, 9); m.hand = m.on > 0 ? 1 : 0; m.shakes = 0; m.until = fxRng.range(2.6, 3.4) }
    }
    const H = f.size.shoulder; f.gaze(at.x + left.x * m.at[0] * H + on.x * m.at[2] * H, at.y + m.at[1] * H, at.z + left.z * m.at[0] * H + on.z * m.at[2] * H, m.much * f.share)
    let off = 0, t = 0; if (m.shakes >= 0 && (t = m.shakes += dt) > OFF) m.shakes = -1; if (m.shakes >= 0) off = smooth(0, GOES, t) * smooth(OFF, OFF - GOES, t)
    // While one hand is off his weight hangs from the other one.
    m.leg = damp(m.leg, m.on, 3.2, dt); f.weighs(m.leg); f.shift(sways * (1.7 * off - 1) * m.leg * f.size.hip * f.share); if (!off) return 0
    // It hangs beside the long leg, where there is room for it.
    const w = Math.sin(t * 38) * smooth(SHAKES[0] - 0.1, SHAKES[0], t) * smooth(SHAKES[1] + 0.15, SHAKES[1], t); f.loosens(m.hand, off * f.share); p.begin(m.hand === 0)
    p.armR(-0.36 - 0.07 * w, -0.88, 0.02 + 0.05 * w).elbowR(-0.7, 0.1, -0.7); return smooth(0, 0.6 * GOES, t) * smooth(OFF, OFF - 0.6 * GOES, t)
  },
  lay: (f, _s, share, add) => { const m = f.mind as Waits; add.aside += 0.05 * m.leg * share; add.twist += 0.06 * m.leg * share },
}
