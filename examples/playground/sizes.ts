// Every height and width of the yard, worked out from what the flagship can do, and tried in place by tests/motion-yard.test.mjs. Another
// body has other numbers: give them here and the whole yard fits it.
import { clamp } from 'geco'

/** The body it is built for: metres tall, height of a plain jump, and where its hands are when it reaches up, in heights. */
export const BODY = { tall: 1.78, jump: 1.5, hands: 1.17 }
/** Metres his feet rise in a jump of so many jump heights: a little less than asked, because he moves in steps. */
export const rise = (jumps = 1) => BODY.jump * jumps * 0.975
/** Leaps of so many jump heights on level ground: how high his feet are when u of it is behind him, and how many seconds it lasts. The big ones, which a short press does not make smaller, hang longer at the top. */
export const height = (jumps: number, u: number) => rise(jumps) * (u < 0.5 ? 4 * u * (1 - u) : 1 - (2 * u - 1) ** 2.8)
export const lasts = (jumps: number, whole = jumps > 1.4 || jumps < 1) => (whole ? 0.6 : 0.53) * Math.sqrt(rise(jumps))
const cm = (x: number) => Math.round(x * 100) / 100
export const SIZE = {
  /** A stair, and the highest step he walks up. */ stair: 0.17, step: cm(Math.min(0.42, BODY.tall * 0.24)),
  /** Tops: he vaults from the first to the second, jumps onto the third, scrambles up the fourth, hangs on the fifth after a jump and on the sixth after a triple; nobody gets up the last. */
  vault: [cm(BODY.tall * 0.34), cm(BODY.tall * 0.56)], onto: cm(rise() - 0.06), scramble: 1.94, hang: cm(rise() + BODY.tall * BODY.hands - 0.14), triple: cm(rise(1.9) + BODY.tall * BODY.hands - 0.17), never: 5.3,
  /** Two steps up a wall and he goes over this; and the roof of the long house. */ two: 3.9, roof: 5,
  /** Roofs: under the first he ducks and runs on, under the second he slides or goes on hands and knees, under the third on his belly. */
  duck: cm(BODY.tall * 0.81), low: cm(BODY.tall * 0.55), belly: 0.45,
  /** Drops, each with a landing of its own. */ drops: [0.7, 1.4, 2.7, 3.8, 5],
  /** Where a hand runs along a wall, and how high the fence is on which it lies. */ hand: cm(BODY.tall * 0.66), fence: 1,
  beam: 0.3,
}
/** Water stands this far below the lawn. */
export const SEA = -0.55
/** The hill: the middle of its level top, and how high that is. Steps lead up in the east, a chute down in the south. */
export const HILL = { at: [-30, 24.4], top: 4, stairs: [-16.4, -26], slide: -29 } as const

/** Height of the chute at z: level, down at 45 degrees, level again, and up to a lip. */
export const SLIDE = { from: 18, to: 6.4, wide: 2.8 }
export function chute(z: number) {
  const s = clamp(SLIDE.from - z, 0, SLIDE.from - SLIDE.to), top = HILL.top + 0.15
  if (s < 1.2) return top - s * s / 2.4
  if (s < 3.7) return top - 0.6 - (s - 1.2)
  const u = Math.min(2, s - 3.7), foot = top - 3.1 - (u - u * u / 4), up = Math.max(0, s - 8)
  return foot + 0.0528 * up * up
}
/** Height of the steps up the hill at x. */
export const climb = (x: number) => HILL.top * clamp((x - HILL.stairs[0]) / (HILL.stairs[1] - HILL.stairs[0]))
