// Poses of a fight that no recording has: how he holds his guard with a shield, a blade, both hands or his fists, how it takes a blow and how it beats one aside; how he
// leans out of one; how he aims. In the same words as those in stances.ts. c.guard tells what he guards with and what has met it.
import type { BodyPose } from './pose'
import type { Cue } from './cue'
import { mix, onBack, part, smooth, wave, type Film, type Posture, type Stance } from './stances'

const clamp = (x: number, lo: number, hi: number) => x < lo ? lo : x > hi ? hi : x
/** How much of a blow that his guard has taken so many seconds ago is left: there in a moment, and gone by and by. */
const taken = (t: number) => t < 0 || t > 0.45 ? 0 : smooth(t / 0.035) * (1 - smooth((t - 0.05) / 0.4))
/** A blow beaten aside: out in a tenth of a second, and back again. */
const beaten = (t: number) => t < 0 || t > 0.36 ? 0 : smooth(t / 0.07) * (1 - smooth((t - 0.13) / 0.23))

/** Low, one foot ahead, his weight between them. left: it is the left foot that is ahead, 1, or the right one, -1. */
function stance(s: Posture, b: BodyPose['size'], left: 1 | -1, low: number, back: number, wide = 1) {
  const h = b.hip, w = b.wide * wide; s.hips(0, -low * h, -back * h)
  if (left > 0) s.footL(0.6 * w, 0, 0.27 * h).soleL(0, 0.12).kneeL(0.25, 0, 1).footR(-0.95 * w, 0, -0.27 * h).soleR(0.16, -0.75).kneeR(-0.55, 0, 1)
  else s.footR(-0.6 * w, 0, 0.27 * h).soleR(0, -0.12).kneeR(-0.25, 0, 1).footL(0.95 * w, 0, -0.27 * h).soleL(0.16, 0.75).kneeL(0.55, 0, 1)
}
/** A hand that holds a haft or a hilt, so that this points to (x, y, z) and his knuckles as far as they can to where he fights. */
function hilt(s: Posture, right: boolean, x: number, y: number, z: number, fx = 0, fy = 0, fz = 1) {
  const d = x * fx + y * fy + z * fz; fx -= d * x; fy -= d * y; fz -= d * z; const l = Math.hypot(fx, fy, fz) || 1; fx /= l; fy /= l; fz /= l
  // At rest his thumb, which is where a hilt points, his fingers and his palm stand on each other like the edges of a box.
  const px = y * fz - z * fy, py = z * fx - x * fz, pz = x * fy - y * fx; if (right) s.palmR(px, py, pz).fingersR(fx, fy, fz); else s.palmL(-px, -py, -pz).fingersL(fx, fy, fz)
}

const GUARDS: Record<NonNullable<Cue['guard']>['how'], (s: Posture, b: BodyPose['size'], to: number, hit: number, side: number, beat: number, legs: boolean, up?: number, on?: number) => void> = {
  // The shield before his chest and up to his chin, that shoulder ahead; his other hand is back and low, ready.
  shield(s, b, to, hit, side, beat, legs, up = 0, on = 0) {
    const T = b.shoulder, a = b.handL; if (legs) stance(s, b, 1, 0.1 + 0.07 * hit, 0.02 + 0.1 * hit)
    s.body(0.05 - 0.12 * hit, -0.42 + 0.4 * to + 0.35 * beat).chest(0.12 - 0.2 * hit + 0.08 * beat, -0.34 + 0.8 * to + 0.75 * beat - 0.16 * hit * side, 0.1 * hit * side).head(0.1 + 0.1 * hit, 0.12 + 0.85 * to - 0.3 * beat)
    s.handL(mix(-0.2, 0.42, beat) * a + 0.5 * to * a, 0.87 * T + 0.1 * beat * a - 0.03 * hit * T + up, mix(0.6 - 0.24 * hit, 0.78, beat) * a + on).elbowL(1, -0.35 + 0.3 * beat, 0.15).palmL(-0.15, 0, -1).fingersL(-1, 0.12, 0.1)
    s.armR(-0.42, -0.62, -0.12 - 0.12 * hit).elbowR(-0.7, 0.1, -1); hilt(s, true, 0.12, 0.5, 0.86)
  },
  // The blade across him from one hip to the other shoulder, his free hand on the hilt.
  blade(s, b, to, hit, side, beat, legs, up = 0, on = 0) {
    const T = b.shoulder, a = b.handR; if (legs) stance(s, b, -1, 0.09 + 0.07 * hit, 0.02 + 0.1 * hit)
    s.body(0.05 - 0.12 * hit, 0.24 + 0.4 * to - 0.3 * beat).chest(0.1 - 0.2 * hit + 0.06 * beat, 0.16 + 0.8 * to - 0.6 * beat - 0.16 * hit * side, 0.1 * hit * side).head(0.06 + 0.08 * hit, 0.75 * to + 0.25 * beat - 0.1)
    const x = (mix(-0.2, -0.62, beat) + 0.5 * to) * a, y = 0.8 * T + 0.16 * beat * a + up, z = mix(0.62 - 0.26 * hit, 0.7, beat) * a + on; s.handR(x, y, z).elbowR(-0.8, -0.8, 0.1); hilt(s, true, mix(0.52, -0.25, beat), 0.82, mix(0.2, 0.5, beat))
    s.handL(x + 0.1 * a, y - 0.14 * a, z - 0.1 * a).elbowL(0.9, -0.7, 0.1); hilt(s, false, 0.5, 0.82, 0.2)
  },
  // The haft held across, a hand on each end of what he grips.
  two(s, b, to, hit, side, beat, legs, up = 0, on = 0) {
    const T = b.shoulder, a = b.handR; if (legs) stance(s, b, 1, 0.1 + 0.08 * hit, 0.03 + 0.1 * hit, 1.15)
    s.body(0.05 - 0.14 * hit, -0.2 + 0.4 * to).chest(0.1 - 0.2 * hit + 0.1 * beat, -0.14 + 0.8 * to + 0.3 * beat - 0.14 * hit * side, 0.1 * hit * side).head(0.08 + 0.08 * hit, 0.1 + 0.75 * to)
    const y = 0.92 * T + 0.2 * beat * a + up, z = mix(0.62 - 0.25 * hit, 0.82, beat) * a + on; s.handR(-0.32 * a, y - 0.06 * a, z).elbowR(-0.9, -0.7, 0.1).handL(0.4 * a, y + 0.06 * a, z).elbowL(0.9, -0.7, 0.1); hilt(s, true, 0.98, 0.16, 0); hilt(s, false, 0.98, 0.16, 0)
  },
  // Both fists before his face and his elbows down before his ribs.
  fists(s, b, to, hit, side, beat, legs, up = 0, on = 0) {
    const T = b.shoulder, a = b.handL; if (legs) stance(s, b, 1, 0.08 + 0.07 * hit, 0.01 + 0.1 * hit)
    s.body(0.08 - 0.1 * hit, -0.3 + 0.4 * to + 0.2 * beat).chest(0.2 - 0.16 * hit, -0.22 + 0.8 * to + 0.5 * beat - 0.18 * hit * side, 0.12 * hit * side).head(0.2 + 0.12 * hit, 0.18 + 0.75 * to)
    s.handL(mix(0.16, 0.55, beat) * a, (0.99 + 0.06 * hit) * T + up, mix(0.62 - 0.26 * hit, 0.72, beat) * a + on).elbowL(0.5, -1, 0.3).palmL(-0.8, 0, -0.6).fingersL(-0.2, 0.9, 0.35); s.handR(-0.14 * a, (0.94 + 0.08 * hit) * T + up, (0.46 - 0.16 * hit) * a + on).elbowR(-0.5, -1, 0.3).palmR(0.8, 0, -0.6).fingersR(0.2, 0.9, 0.35)
  },
}

/** Held from behind: up on his toes, his back bent over the other one's hip, both hands at the arm round his neck; then his knees give way. */
const held: Stance = (s, b, c) => { const h = b.hip, a = b.handL, k = 0.03 * wave(c.body.t, 0.22); s.hips(0, -0.04 * h, 0.05 * h).body(-0.16).chest(-0.3 + k, 0.1).head(-0.35, -0.15 + k); s.handL(0.14 * a, 0.96 * b.shoulder, 0.3 * a).elbowL(0.9, -0.5, 0.4).handR(-0.12 * a, 0.95 * b.shoulder, 0.3 * a).elbowR(-0.9, -0.5, 0.4); s.footL(0.8 * b.wide, 0.03 * h, 0.12 * h).soleL(0.4, 0.15).footR(-0.8 * b.wide, 0.02 * h, -0.02 * h).soleR(0.35, -0.2) },
  limp: Stance = (s, b) => { const h = b.hip; s.hips(0, -0.52 * h, -0.02 * h).body(-0.5).chest(-0.42, 0.12).head(0.25, 0.3, 0.2); s.armL(0.35, -0.85, 0.05).elbowL(1, 0, -0.4).armR(-0.35, -0.85, 0).elbowR(-1, 0, -0.4); s.footL(0.95 * b.wide, 0, 0.5 * h).soleL(-0.1, 0.25).kneeL(0.4, 1, 0.5).footR(-0.85 * b.wide, 0, 0.36 * h).soleR(0.05, -0.2).kneeR(-0.4, 1, 0.6) },
  /** (stances.ts is still being read when this is.) */ lies: Stance = (s, b, c, u, n) => onBack(s, b, c, u, n), SINKS: Film = [[0, held], [0.5, limp], [1, lies]]

export const FIGHTING: Record<string, Stance> = {
  taken_down: (s, b, c, u) => { const { beat } = c.body; if (beat === 'lower') s.film(SINKS, b, c, u); else if (beat === 'up') lies(s, b, c, u, 0); else held(s, b, c, u, 0) },
  /** One arm goes round him, the other hand is at his back; he leans away with the weight, and goes down with it on bent knees. */
  takes_down: (s, b, c, u) => {
    const { beat } = c.body, h = b.hip, T = b.shoulder, a = b.handR, on = beat === 'grab' ? smooth(u) : 1, k = beat === 'lower' ? smooth(u) : beat === 'up' ? 1 - smooth(u) : 0, pull = beat === 'hold' ? smooth(u / 0.4) : beat === 'lower' ? 1 - k : 0
    s.hips(0, (-0.06 - 0.4 * k) * h, (-0.05 * pull - 0.12 * k) * h).body(0.12 - 0.26 * pull + 0.4 * k, 0.12 * on).chest(0.16 - 0.32 * pull + 0.62 * k, 0.2 * on * (1 - k)).head(0.1 + 0.05 * k, -0.15)
    const y = (0.98 - 0.12 * pull) * T - 0.95 * k * T * 0.72, z = (0.62 - 0.3 * pull) * a + 0.5 * k * a; s.handL(0.02 * a + 0.1 * k * a, y, z).elbowL(0.9, -0.5, 0.2).handR((-0.28 + 0.1 * k) * a, 0.72 * T - 0.42 * k * T, mix(mix(-0.1, 0.5, on), 0.75, k) * a).elbowR(-0.8, -0.4, -0.6)
    s.footL(0.8 * b.wide, 0, 0.2 * h * on).soleL(0, 0.15).kneeL(0.3, 0, 1).footR(-0.95 * b.wide, 0, -0.26 * h).soleR(0.2 + 0.6 * k, -0.4).kneeR(-0.4, 0, 1)
  },
  /** At a wall: his back and shoulders on it, his head to the side to which he goes, what he holds up before his chest; behind something low all that on bent legs. With his gun up he leans out over the foot on that side. */
  covers: (s, b, c, u) => {
    const h = b.hip, T = b.shoulder, a = b.handR, H = c.hid ?? 0, low = H < 1 ? smooth(H) : H, deep = Math.max(0, H - 1) /* he folds up */, lean = c.aim ? smooth(c.aim.up) : 0, v = Math.hypot(c.vel.x, c.vel.z), t = c.body.t, step = Math.min(1, v / 1.2) * (1 - lean), w = 0.5 * wave(t, 0.62) * step; void u
    s.hips(0.05 * h * lean, (-0.05 - 0.44 * low) * h - 0.02 * h * step, -0.12 * h * (1 - lean)).body(-0.04 + 0.16 * low + 0.35 * deep, 0.05).chest(-0.03 + 0.1 * low + 0.5 * deep, 0.1 * (1 - lean)).head(0.05 - 0.1 * low + 0.3 * deep, (0.95 - 0.5 * deep) * (1 - lean))
    if (c.bare) { const x = 1.7 * b.wide + 0.12 * a, y = 0.64 * T - 0.36 * low * h, z = -0.2 * h; s.handL(x, y, z).elbowL(1, -0.2, 0.4).palmL(0, 0, -1).fingersL(0.55, -0.85, 0); s.handR(-x, y, z).elbowR(-1, -0.2, 0.4).palmR(0, 0, -1).fingersR(-0.55, -0.85, 0) } // flat on the wall
    else { s.handR(-0.12 * a, 0.92 * T - 0.42 * low * h, 0.42 * a).elbowR(-0.7, -1, 0); hilt(s, true, 0.12, 0.97, 0.1); s.handL(0.12 * a, 0.88 * T - 0.42 * low * h, 0.44 * a).elbowL(0.7, -1, 0) }
    s.footL((1.3 + 0.8 * lean) * b.wide + w * h * 0.3, Math.max(0, w) * 0.05 * h, (0.1 + 0.2 * low) * h).soleL(0, 0.3).kneeL(0.4, 0.2, 1).footR(-1.1 * b.wide + w * h * 0.3, Math.max(0, -w) * 0.05 * h, (0.02 + 0.12 * low) * h).soleR(0, -0.25).kneeR(-0.4, 0.2, 1)
  },
  /** His head on one side, a hand behind that ear, the rest of him quite still. */
  listens: (s, b, c, u) => {
    const k = c.body.beat === 'turns' ? smooth(u) : 1, a = b.handL, h = b.hip; s.hips(0.02 * h * k, -0.03 * h * k, 0).body(0.06 * k, 0.1 * k).chest(0.1 * k, 0.16 * k, -0.1 * k).head(0.12 * k, 0.3 * k, -0.32 * k + 0.02 * wave(c.body.t, 4.5))
    s.handL(mix(1.4 * b.wide, 0.75 * b.wide, k), mix(0.62, 1.12, k) * b.shoulder, mix(0, 0.12, k) * a).elbowL(1, -0.6, 0.4).palmL(0.2, 0.1, 1).fingersL(-0.15, 1, 0.1); s.armR(-0.25, -0.86, 0.1).elbowR(-0.6, -0.3, -0.8)
    s.footL(0.75 * b.wide, 0, 0.1 * h).soleL(0, 0.12).footR(-0.8 * b.wide, 0, -0.06 * h).soleR(0.1 * k, -0.2)
  },
  /** His guard is up. It comes up in a moment, takes a blow with his arms, his back and his knees, and beats one aside. */
  guards: (s, b, c) => {
    const G = c.guard; if (!G) return
    GUARDS[G.how](s, b, clamp(G.to, -0.9, 0.9) * 0.5, taken(G.hit), G.side, beaten(G.beat), !c.going && c.on === 'ground')
  },
  /** A staff held out at somebody, the other hand open beside it. */
  points: (s, b, c) => {
    const T = b.shoulder, a = b.handR; if (!c.going && c.on === 'ground') stance(s, b, -1, 0.06, 0)
    s.body(0.04, 0.3).chest(0.06, 0.3).head(0, -0.2); s.handR(-0.12 * a, 0.86 * T, 0.8 * a).elbowR(-0.7, -1, 0.1); hilt(s, true, 0.1, 0.62, 0.78); s.armL(0.55, -0.2, 0.45).elbowL(1, -0.5, -0.2).palmL(-0.2, 0.1, 1)
  },
  /** An arm drawn back to throw, the other one out before him: over it he looks where it is to go. */
  draws_back: (s, b, c) => {
    const T = b.shoulder, a = b.handR; if (!c.going && c.on === 'ground') stance(s, b, 1, 0.07, 0.08)
    s.body(-0.06, -0.55).chest(-0.12, -0.6, -0.08).head(0.02, 0.85); s.handR(-0.5 * a, T + 0.22 * a, -0.42 * a).elbowR(-1, 0.1, -0.3); s.handL(0.18 * a, T + 0.06 * a, 0.78 * a).elbowL(0.8, -0.8, 0).palmL(-0.3, -0.6, 0.6)
  },
  /** One long low step to where he goes, his guard before him: the foot on that side reaches out, the other one pushes him off. */
  steps_aside: (s, b, c, u) => {
    const { vel: v, yaw: a } = c, l = Math.hypot(v.x, v.z) || 1, x = (v.x * Math.cos(a) - v.z * Math.sin(a)) / l, z = (v.x * Math.sin(a) + v.z * Math.cos(a)) / l, k = c.body.beat === 'go' ? smooth(u / 0.35) : 1 - smooth(u), h = b.hip, w = b.wide, left = x > 0.15 || Math.abs(x) <= 0.15 && z < 0
    GUARDS[c.guard?.how ?? 'fists'](s, b, 0, 0, 0, 0, false); s.hips(-0.05 * x * h * k, -(0.1 + 0.08 * k) * h, -0.05 * z * h * k)
    const far = 0.42 * h * k, near = -0.3 * h * k, L = left ? far : near, R = left ? near : far; s.footL(0.75 * w + x * L, (left ? 0.05 : 0) * h * k * (1 - u), 0.1 * h * (1 - k) + z * L).soleL(left ? -0.1 * k : 0.5 * k, 0.15).kneeL(0.3, 0, 1).footR(-0.85 * w + x * R, (left ? 0 : 0.05) * h * k * (1 - u), -0.12 * h * (1 - k) + z * R).soleR(left ? 0.5 * k : -0.1 * k, -0.35).kneeR(-0.4, 0, 1)
  },
  /** Back out of a blow from his hips up, under it, and up again; his feet stay where they are. */
  sways: (s, b, c, u) => {
    const { beat } = c.body, back = beat === 'back' ? part(u, 0, 0.9) : beat === 'under' ? 1 - part(u, 0.15, 1) : 0, under = beat === 'under' ? Math.sin(Math.PI * Math.min(1, u)) : 0, h = b.hip
    GUARDS[c.guard?.how ?? 'fists'](s, b, 0, 0, 0, 0, false, -(0.3 * under + 0.06 * back) * h, (0.22 * under - 0.34 * back) * h); stance(s, b, 1, 0.09 + 0.2 * under + 0.05 * back, 0.02 + 0.16 * back - 0.05 * under)
    s.body(-0.42 * back + 0.35 * under, -0.25 + 0.2 * under, 0.3 * under).chest(-0.5 * back + 0.45 * under, -0.2 + 0.35 * under, 0.42 * under).head(0.35 * back - 0.25 * under, 0.2, -0.25 * under)
  },
}
