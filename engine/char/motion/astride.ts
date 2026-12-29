// Poses on a board, on skates and on a sledge (sets/toys.ts). A look: how low he goes and how far he leans the rules have written into the toy.
import { mix, smooth, wave, type Stance } from './stances'

/** Seconds since he pushed off, as 0..1..0: the foot goes down and back, and comes up again. */
const stroke = (u: number) => Math.sin(Math.PI * Math.min(1, u))
/** Sideways on it, his left foot ahead, over his bent knees. The right one pushes off beside it. */
const onBoard: Stance = (s, b, c) => {
  const t = c.toy!, { u } = c.body, h = b.hip, high = t.n!.high * h / 0.932, air = c.on === 'air' ? 1 : 0, low = Math.max(t.tuck, 0.3 * air), k = c.body.name === 'rides' && c.body.beat === 'push' ? stroke(u) : 0, v = 0.03 * wave(c.tick / 60, 1.7)
  // Seen as he stands: his chest to the right of the way, more to the front while he pushes.
  const turn = -mix(1.15, 0.45, k), S = Math.sin(turn), C = Math.cos(turn), at = (x: number, z: number, f: (x: number, z: number) => void) => f(x * C - z * S, x * S + z * C), sink = 0.14 + 0.34 * low + 0.05 * k
  at(t.lean * -0.12 * h, mix(-0.04, 0.1, k) * h, (x, z) => s.hips(x, high - sink * h, z)); s.body(mix(0.14, 0.4, Math.max(low, 0.6 * k)), 0, 0.05).chest(mix(0.22, 0.62, Math.max(low, 0.5 * k)), 0.35 + 0.1 * k, v).head(-0.1 - 0.15 * low, 0.95 * (1 - 0.6 * k))
  at(0, mix(0.27, 0.12, k) * h, (x, z) => s.footL(x, high, z)); s.soleL(0, mix(0.35, 0.45, k)).kneeL(0.6, 0, 1)
  // Down beside the board, back along the ground, and up onto it again.
  const back = smooth(u); at(-0.3 * h * k, mix(-0.27, mix(0.24, -0.66, back), k) * h, (x, z) => s.footR(x, high * (1 - Math.min(1, 1.6 * k)) + 0.05 * h * k * back, z)); s.soleR(0.7 * k * back, mix(-0.2, 0.4, k)).kneeR(-0.4, 0, 1)
  s.armL(0.62, -0.35 + 0.3 * air + 0.8 * t.lean, 0.35 + 0.2 * k).elbowL(0.4, -0.5, -0.6).armR(-0.7, -0.32 + 0.3 * air - 0.8 * t.lean, -0.1 - 0.3 * k).elbowR(-0.4, -0.5, -0.6); s.whole(0, turn, 0); s.lean(0, -0.9 * t.lean)
}
/** From one leg to the other, bent forward, arms swinging against them. Written for a push of the right leg. */
const onSkates: Stance = (s, b, c) => {
  const t = c.toy!, { u } = c.body, h = b.hip, high = t.n!.high * h / 0.932, k = c.body.name === 'rides' && c.body.beat === 'push' ? stroke(u) : 0, fast = Math.min(1, Math.hypot(c.vel.x, c.vel.z) / 6), low = Math.max(0.5 * fast, t.tuck)
  s.hips(0.12 * h * k + 0.06 * h * t.lean, high - (0.1 + 0.2 * low + 0.05 * k) * h, -0.08 * h * low).body(0.2 + 0.4 * low, 0.1 * k, -0.08 * k).chest(0.26 + 0.55 * low, 0.3 * k, -0.06 * k).head(-0.2 - 0.25 * low, -0.25 * k)
  s.footL(mix(0.62, 0.4, k) * b.wide, high, 0.06 * h).soleL(0, 0.1).kneeL(0.25, 0, 1).footR(-mix(0.62, 2.6, k) * b.wide, high + 0.1 * h * k * smooth(u * 1.3 - 0.3), mix(-0.03, -0.5, k) * h).soleR(0.5 * k, -0.1 - 0.75 * k).kneeR(-0.4, 0, 1)
  s.armR(-0.35 - 0.1 * k, -0.75 + 0.35 * k, mix(0.05, 0.6, k)).elbowR(-0.8, -0.4, -0.5).armL(0.4 + 0.2 * k, -0.75 + 0.2 * k, mix(0.05, -0.55, k)).elbowL(0.8, -0.2, -0.6); s.lean(0, -0.8 * t.lean)
}
/** Sits, his feet against the front, his hands on the rope; pushes with both hands beside it. */
const onSledge: Stance = (s, b, c) => {
  const t = c.toy!, { u } = c.body, h = b.hip, seat = t.n!.high * h / 0.932 + 0.12 * h, k = c.body.name === 'rides' && c.body.beat === 'push' ? stroke(u) : 0, back = smooth(u), v = Math.min(1, Math.hypot(c.vel.x, c.vel.z) / 9), j = 0.02 * v * Math.sin(c.tick * 0.9)
  s.hips(0, seat - h + 0.03 * h * j * 10 * v, -0.08 * h).body(mix(-0.24, 0.12, k)).chest(mix(-0.12, 0.4, k) + j, 0, 0.35 * t.lean).head(0.02, -0.4 * t.lean)
  s.footL(0.6 * b.wide, 0.24 * h, 0.78 * b.footL - 0.08 * h).soleL(-0.45, 0.1).kneeL(0.25, 1, 0.1).footR(-0.6 * b.wide, 0.24 * h, 0.76 * b.footR - 0.08 * h).soleR(-0.45, -0.1).kneeR(-0.25, 1, 0.1)
  const x = mix(-0.08, 0.32, k), y = mix(-0.4, -0.82, k), z = mix(0.78, mix(0.4, -0.35, back), k); s.armL(x, y, z).elbowL(1, -0.4, -0.2).armR(-x, y, z).elbowR(-1, -0.4, -0.2); s.lean(0, -0.5 * t.lean)
}
export const ASTRIDE: Record<string, Stance> = { rides: (s, b, c, u, n) => { const k = c.toy?.kind; if (k) (k === 'board' ? onBoard : k === 'skates' ? onSkates : onSledge)(s, b, c, u, n) } }
