// Poses of those who are not well: asleep, down and waiting for help, scared out of their wits (sets/ails.ts); and what a poison, too much wine, a
// blow on the head, fire or cold makes of whoever goes on with all that: it lies over whatever his legs and his hands do.
import { mix, part, smooth, wave, type Film, type Stance } from './stances'
import { hands } from './together'

/** On his side, knees drawn up, a hand under his cheek: he lies along z with his head behind him, and is rolled over. k: how deep he breathes. */
const onSide: Stance = (s, b, c) => {
  const h = b.hip, v = 0.03 * wave(c.tick / 60, 3.6), y = 0.17 * h; s.hips(0, y - h, 0).body(-1.5).chest(-1.22 + v, 0, 0.05).head(-0.75 + v)
  hands(s, b, y, 0, -1.36, -0.5, 0.7, 0.32, 0.3, 0.56, -0.3).elbowL(1, 0.8, 0.1).elbowR(-0.6, 1, 0.4)
  s.footL(0.35 * b.wide, 0.08 * h, 0.5 * b.footL).soleL(-0.8, 0).kneeL(0.1, 1, -0.1).footR(-0.35 * b.wide, 0.02 * h, 0.62 * b.footR).soleR(-0.9, 0).kneeR(-0.1, 1, -0.1).whole(0, 0, 1.36, y)
}
/** Sinks onto his knees, and from there onto a hand and over. */
const sags: Stance = (s, b) => {
  const h = b.hip, thigh = 0.468 * b.footL; s.hips(0, 1.04 * thigh - h, -0.12 * h).body(0.1, 0, 0.12).chest(0.4, 0, 0.25).head(0.7, 0.1, 0.2); hands(s, b, 1.04 * thigh, -0.12 * h, 0.25, 0.08, -0.85, 0.2, -0.3, -0.8, 0.12).elbowL(1, 0, -0.4).elbowR(-1, 0.2, -0.3)
  s.footL(0.8 * b.wide, 0.05 * h, -0.46 * h).soleL(1.3, 0.1).kneeL(0.3, -0.2, 1).footR(-0.8 * b.wide, 0.05 * h, -0.48 * h).soleR(1.3, -0.1).kneeR(-0.3, -0.2, 1).whole(0, 0, 0, 0)
}
const still: Stance = (s, b) => { const h = b.hip; s.hips(0, -0.05 * h, -0.03 * h).body(0.05).chest(0.2, 0, 0.05).head(0.55, 0.05, 0.1); hands(s, b, 0.95 * h, -0.03 * h, 0.12, 0.12, -0.9, 0.05, -0.12, -0.9, 0.05).elbowL(0.6, 0, -1).elbowR(-0.6, 0, -1); s.footL(0.75 * b.wide, 0, 0.05 * h).soleL(0, 0.12).kneeL(0.2, 0, 1).footR(-0.75 * b.wide, 0, -0.05 * h).soleR(0, -0.12).kneeR(-0.2, 0, 1).whole(0, 0, 0, 0) }
const DOZES: Film = [[0, still], [0.42, sags], [1, onSide]]
/** Sits against nothing on the ground, a hand on his side, and looks up to whoever may help him. */
const waits: Stance = (s, b, c) => {
  const h = b.hip, t = c.tick / 60, v = 0.05 * wave(t, 1.5); s.hips(0, 0.12 * h - h, -0.1 * h).body(-0.34).chest(0.08 + v, 0, 0.12).head(0.05 + v, 0.25 * wave(t, 5.3)); hands(s, b, 0.12 * h, -0.1 * h, -0.13, 0.32, -0.72, -0.48, 0.28, -0.5, 0.34).elbowR(-1, 0, -0.2).elbowL(0.6, 0.2, -1)
  s.footL(0.85 * b.wide, 0, 0.9 * b.footL).soleL(-0.6, 0.25).kneeL(0.3, 1, 0.1).footR(-0.95 * b.wide, 0, 0.6 * b.footR).soleR(-0.1, -0.2).kneeR(-0.3, 1, 0.3).whole(0, 0, 0, 0)
}
const DROPS: Film = [[0, still], [0.45, sags], [1, waits]]

export const AILING: Record<string, Stance> = {
  asleep: (s, b, c, u) => { if (c.body.beat === 'down') s.film(DOZES, b, c, u); else onSide(s, b, c, u, 0) },
  downed: (s, b, c, u) => { if (c.body.beat === 'down') s.film(DROPS, b, c, u); else waits(s, b, c, u, 0) },
  /** Makes himself as small as he can: down on his heels, arms over his head, and he shakes. */
  cowers: (s, b, c, u) => {
    const k = c.body.beat === 'down' ? smooth(u) : c.body.beat === 'up' ? 1 - smooth(u) : 1, h = b.hip, t = c.tick / 60, j = 0.012 * Math.sin(41 * t) * k, peeks = part(Math.sin(t * 0.9), 0.75, 0.95) * k
    s.hips(j * h, -0.54 * h * k, -0.1 * h * k).body(0.55 * k).chest((0.95 - 0.12 * peeks) * k + j).head((0.75 - 0.75 * peeks) * k, 0.35 * peeks)
    s.armL(mix(0.15, -0.3, k), mix(-0.9, 0.62 + 0.08 * peeks, k), mix(0.05, 0.5, k)).elbowL(1, -0.2, 0.5).palmL(-0.3, -1, -0.3).armR(-mix(0.15, -0.3, k), mix(-0.9, 0.66, k), mix(0.05, 0.46, k)).elbowR(-1, -0.2, 0.5).palmR(0.3, -1, -0.3)
    s.footL(0.7 * b.wide, 0.06 * h * k, 0.12 * h * k).soleL(0.45 * k, 0.1).kneeL(0.3, 0.2, 1).footR(-0.7 * b.wide, 0.09 * h * k, -0.06 * h * k).soleR(0.7 * k, -0.1).kneeR(-0.3, 0.2, 1)
  },
}
