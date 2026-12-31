// Habits: what arms, head and trunk do by themselves while nobody else needs them: a hand along the wall, arms out on a beam, a glance back.
// They run in frames, move nobody and tell nobody anything, so no game online ever parts over them. Habits are for all people near the
// camera; { habits: false } or a list chooses. One habit is a record: what it wants to see, where the hand goes, what the body does with it.
// Who stands first in the table is asked first. An arm belongs to one of them at a time, and to none while his move, his hands or play() has it.
import { Vector3 } from 'three'
import type { Entity } from '../../core/entity'
import { pickNamed } from '../../core/errors'
import { clamp, fxRng, smooth } from '../../core/math'
import { t as text } from '../../ui/lines'
import type { Character } from '../character'
import { Senses } from './around'
import { Bearing } from './bearing'
import type { Body } from './body'
import { copy, type Cue } from './cue'
import { gripOn } from './knobs'
import { HELP } from './law'
import type { Limbs } from './limbs'
import type { Grip, LimbName, Side, V3 } from './move'
import { B, type BodyPose, type Pose } from './pose'
import type { Six, Springs } from './springs'
import { Posture, strike } from './stances'
import { look } from './eyes'
import { hang } from './hangs'
import { atRest, idle } from './idle'
import { moves, trail } from './trail'

/** Which of his habits he has. All of them, unless something else is said. */
export interface HabitsOptions {
  /** Everything there is: { all: false, trail: true } leaves only one. */ all?: boolean
  /** A hand runs along a wall, a fence or a row of crates as he goes past, and is heard on it. */ trail?: boolean
  /** Both palms on a wall that he runs into. */ palms?: boolean
  /** His hands go up to an edge before he has it. */ reach?: boolean
  /** Arms out on what is narrow. */ beam?: boolean
  /** Fights for his balance with his toes over an edge. */ teeter?: boolean
  /** Arms and legs go round in a long fall. */ flail?: boolean
  /** Stretches his legs for the ground. */ ready?: boolean
  /** Looks where he will turn and land, at people and things, and about him. */ look?: boolean
  /** Ducks his head under something low. */ nod?: boolean
  /** Turns a shoulder out of the way of whoever comes past. */ shoulder?: boolean
  /** Leans into a hill, and back on the way down. */ hill?: boolean
  /** Breathes, and gets his breath back after a run. */ breath?: boolean
  /** Holds on somewhere and waits: shifts his weight from one leg to the other, looks about him, shakes out a hand. */ hang?: boolean
  /** Carries himself by the face that he keeps: feel('sad', 0) hangs his shoulders, feel('joy', 0) puts a spring in his step. */ mood?: boolean
  /** Water, mud and embers leave traces on whoever is played: wet clothes that drip and dry, dirty boots, smoking soles, and footprints behind him. */ traces?: boolean
  /** Shifts his weight, stretches, taps his foot: by mood, health and weather. Left alone for long he sits down and nods off. */ idle?: boolean
}
export type Habit = Exclude<keyof HabitsOptions, 'all'>

/** What a ray met: how far off, where, which way it faces, and whose it is. Filled in anew by the next one. */
export interface Met { far: number; readonly at: Vector3; readonly out: Vector3; host?: Entity }
/** What a habit may ask about the frame that is being drawn, and about the hand it is for. */
export interface Feels {
  readonly who: Character; readonly cue: Cue; readonly dt: number; /** Flat, m/s, and seconds since he went. */ readonly speed: number; readonly stood: number; /** His size against the flagship's, how long his arms are against hers, half his width, and his measures in metres. */ readonly k: number; readonly reach: number; readonly wide: number; readonly size: BodyPose['size']
  /** Where he is drawn, the way he looks, and that to his left. */ readonly at: V3; readonly on: V3; readonly left: V3
  /** Does this habit last, seconds since it took hold, and since it had its last reason; its share, 0..1; what it remembers from picture to picture. */ readonly lasts: boolean; readonly t: number; readonly lost: number; readonly share: number; readonly mind: any; /** Is it at work on his other side? */ readonly other: boolean
  /** The first thing on a line that a hand could lie on: nobody, nothing light, nothing one can jump through. */ ray(x: number, y: number, z: number, dx: number, dy: number, dz: number, far: number): Met | null
  /** The wall beside him: so high over his feet, so many metres ahead, no further off. */ side(s: Side, up: number, ahead: number, far: number): Met | null
  /** His shoulder, and where his hand lies on its place now, in the world. */ shoulder(s: Side): V3; palm(s: Side): V3
  /** Looks there on this frame, turning so much of the way, unless somebody has said already where. */ gaze(x: number, y: number, z: number, much?: number): void; readonly gazing: boolean
  /** Puts his hips, and all above them, so many metres to his left, lifts his heels by so many radians, and has his feet go that much on one line, 0..1; where they stand they stay. */ shift(left: number, heels?: number, line?: number): void
  /** On a wall one knee is high and the other leg long: 1 his left one, -1 his right one, or between the two. */ weighs(leg: number): void
  /** His palms are on a wall that he runs into, by this share: his arms take the stop, and his face stays off it. far: metres to it, ahead of his feet. */ catches(share: number, far: number): void
  /** A hand lets go of what it holds so far, 0..1, on this frame. Only in the picture: the rules do not know of it. */ loosens(s: Side, off: number): void
  /** Arms that nobody has yet on this frame: 1 the left one, 2 the right one. */ readonly arms: number
  /** Who comes past him: metres to his left, how near they get, and in how many seconds. */ readonly past: { left: number; near: number; soon: number } | null
  /** What rules ask too, asked anew: an edge that he will reach in so many seconds, how wide that is on which he stands, what is over him. */ readonly senses: Senses
}
export interface HeroHabit {
  /** Takes arms that a flight only waves about. */ air?: boolean
  /** When it comes, in one line: docs and signs. */ say: string
  limb: 'arm' | 'arms' | 'head' | 'trunk'
  /** Seconds he waits before it. */ after?: number; /** Seconds there and back. */ out: number; back: number; /** Seconds without a reason that it bridges. */ patience?: number
  /** What it remembers of one person, and for each of his hands. */ mind?(): object
  /** What it found, or nothing. on: it lasts already, so it may let go later than it took hold. false: it ends at once, without patience. A habit without this is made elsewhere: in poser.ts, in springs.ts. */ want?(f: Feels, s: Side, on: boolean): unknown
  /** Where the limb goes: fills in the grip, on every frame. */ at?(f: Feels, s: Side, found: any, g: Grip): void
  /** A pose over what he does, for the parts it names; begin() it. May say how much of it shows. */ pose?(f: Feels, p: Posture, b: BodyPose['size']): number | void
  /** What the rest of the body does with it, by the share that is reached. */ lay?(f: Feels, s: Side, share: number, add: Six): void
  /** It has ended: nothing of it is heard any more. */ hush?(mind: any): void
}

const HANDS: readonly LimbName[] = ['handL', 'handR'], TAU = Math.PI * 2, wave = (t: number, seconds: number, late = 0) => Math.sin((t / seconds + late) * TAU)

/** Both palms on a wall that he runs into: there before he is, so that his arms catch him; and as long as he pushes. On the last metre he comes upright, or he would have his head in it. On a beam that he does not fit under as well: then he looks what is behind it. */
const palms: HeroHabit = {
  say: text`Run straight at a wall.`, limb: 'arms', after: 0.05, out: 0.13, back: 0.22, patience: 0.1, mind: () => ({ at: new Vector3(), out: new Vector3(), high: 0, beam: 0, gap: 9, /** Metres that it goes back on a metre up. */ back: 0, /** How much he leans on a wall, and bends before a beam. */ leans: 0, bends: 0 }),
  want: (f, _s, on) => {
    const { cue, size, reach: k, on: d, at, speed, mind: m } = f, asks = cue.asked > (on ? 0.3 : 0.8); if (cue.on !== 'ground' || cue.job /* a door, say */ || cue.tall < 0.9 || !asks && speed < 1.5) return false
    // He may be drawn lower than he is, on his way up stairs for one: inside a tread no ray finds the next.
    const feet = Math.max(at.y, cue.pos.y), y = 0.58 * size.shoulder, near = f.wide + 0.3 * k, far = near + 0.2 * speed; let w = f.ray(at.x, feet + y, at.z, d.x, 0, d.z, far), beam = 0
    if (!w && (on ? m.beam : cue.roof === Infinity)) for (const b of BEAM) {
      // Long enough for both hands: a post with a button on it is none.
      const h = feet + b * size.shoulder, x = size.wide + 0.05 * k, there = (o: number) => f.ray(at.x + f.left.x * o, h, at.z + f.left.z * o, d.x, 0, d.z, far); if (!there(x) || !there(-x) || !(w = there(0))) continue
      // Under one that he only has to duck for he runs on.
      const duck = feet + (HELP.roof[1] + 0.02) * f.who.height; if (h > duck && f.ray(w.at.x - 0.04 * w.out.x, duck - 0.01, w.at.z - 0.04 * w.out.z, 0, 1, 0, h - duck + 0.01)) { w = null; continue } beam = b * size.shoulder; break
    }
    // Rock that leans back stands nearer to his feet than to his hands.
    if (!w || Math.abs(w.out.y) > (beam ? 0.3 : 0.55)) return false; const leans = !beam && w.out.y > 0.12; m.beam = beam; m.back = leans ? w.out.y / Math.hypot(w.out.x, w.out.z) : 0; m.out.set(w.out.x, 0, w.out.z).normalize(); const { out } = leans ? m : w, face = -(d.x * out.x + d.z * out.z), gap = (at.x - w.at.x) * out.x + (at.z - w.at.z) * out.z; if (face < (on ? 0.7 : 0.82)) return false
    m.at.copy(w.at); if (gap > near && speed < 1 && !leans) return
    // A low wall takes the hands on its edge. Steps are no wall: not quite half way up to that edge one of them stands nearer. The foot of a wall is lower than that.
    if (beam) m.high = 0; else if (!on) { const h = 1.05 * size.shoulder, t = f.ray(m.at.x - m.out.x * 0.05, at.y + h, m.at.z - m.out.z * 0.05, 0, -1, 0, h - y + 0.1 /* a look is as thick as a finger */); m.high = t && t.out.y > 0.8 ? t.at.y - at.y : 0
      const low = f.ray(at.x, Math.max(at.y + 0.45 * (m.high || h), feet + 0.2 * k), at.z, d.x, 0, d.z, gap / face + 0.1); if (!leans && low && (at.x - low.at.x) * m.out.x + (at.z - low.at.z) * m.out.z < gap - 0.12) return
      // A tall step can be at chest height for a toy. Keep the hands
      // free if the controller will walk straight up onto it.
      if (m.high && at.y + m.high <= cue.pos.y + f.who.mover.s.step + 0.015) return false
    }
    return m
  },
  at: (f, s, m, g) => { const { at, reach: k, size } = f, n = m.out, gap = (at.x - m.at.x) * n.x + (at.z - m.at.z) * n.z, low = m.high > 0, x = (s ? -1 : 1) * (size.wide + 0.05 * k), y = low ? m.high : m.beam || (0.9 + (s ? 0.03 : 0)) * size.shoulder, z = low ? gap + 0.05 * k : m.back ? gap + m.back * (y - 0.58 * size.shoulder) : gap; g.kind = 'point'; g.palm = 'flat'; if (low) { g.out.x = g.out.z = 0; g.out.y = 1 } else copy(g.out, n); g.at.x = at.x - n.x * z - n.z * x; g.at.y = at.y + y; g.at.z = at.z - n.z * z + n.x * x },
  // The faster he comes, the sooner: where he is a moment later his face has to be before the wall.
  pose: ({ at, speed, reach: k, mind: m }, p) => { const gap = m.gap = (at.x - m.at.x) * m.out.x + (at.z - m.at.z) * m.out.z; p.begin(false).chest(speed < 1 ? 0.12 : 0.02).head(0.04); return m.beam ? 0 : smooth(1.05, 0.5, (gap - 0.045 * speed) / k) },
  lay: (f, _s, share, add) => {
    // Whether he still goes, and has a wall or a beam before him, can change from one picture to the next. His hips follow by and by.
    const { at, on, mind: m } = f, { beam, at: a, out: n } = m, stops = f.speed < 1 ? 1 : 0, soon = f.t < 0.02 ? 1 : 1 - Math.exp(-10 * f.dt); m.leans += ((beam ? 0 : stops) - m.leans) * soon; m.bends += ((beam ? 0.4 + 0.6 * stops : 0) - m.bends) * soon
    add.bend += share * (0.05 * m.leans + 0.46 * m.bends); add.down += share * (0.05 * m.leans + 0.21 * m.bends)
    if (beam) f.gaze(at.x + on.x * 2.5, at.y + 0.3 * f.k, at.z + on.z * 2.5, share); else f.catches(share, ((at.x - a.x) * n.x + (at.z - a.z) * n.z) / Math.max(0.5, -on.x * n.x - on.z * n.z) - 0.04 * f.speed /* before he is there */)
  },
}
/** How high he looks for a beam, in heights of his shoulders. */ const BEAM = [0.8, 0.92, 0.7]
/** His hands go up to an edge before the rules have him on it: the same test, so many seconds ahead, and nearer where that is inside the wall already. */
const reach: HeroHabit = {
  say: text`Jump at an edge.`, limb: 'arms', air: true, out: 0.15, back: 0.16, patience: 0.05, mind: () => ({ at: new Vector3(), out: new Vector3(), goes: false, grip: null as Grip | null }),
  want: (f, _s, on) => {
    const { cue, who, mind: m, at, k } = f; if (cue.on !== 'air' || cue.vel.y > 5 || !who.skills.tells('hang', 'ledge') || who.player && cue.asked < 0.1) return false
    // Where it is does not change while he flies there.
    if (on && !m.goes) {
      const gap = (at.x - m.at.x) * m.out.x + (at.z - m.at.z) * m.out.z, up = m.at.y - at.y
      // A short-legged figure can still be tall. Keep the reach for the same
      // edge that the jump saw, including while the hands are going up.
      return gap > -0.1 && gap < f.wide + 0.6 * k + HELP.ahead.lip * f.speed &&
        up > 0.3 * k && up < Math.max(2.4 * k, 1.35 * who.height) ? m : false
    }
    for (let i = 0, s = HELP.ahead.lip; i < 4; i++, s -= HELP.ahead.lip / 3) { const down = cue.landing; if (down && down.t < s) continue /* he is on his feet again before that */; const l = f.senses.lip(Math.max(0, s)); if (!l || l.out.x * l.out.x + l.out.z * l.out.z < 0.5) continue; m.at.set(l.at.x, l.y, l.at.z); copy(m.out, l.out); m.goes = moves(l.host); m.grip = gripOn(l.host, 'line', 'hook', m.at, l.out, l.along); return m } return undefined
  },
  at: (_f, _s, m, g) => { const G = m.grip as Grip; g.kind = 'line'; g.palm = 'hook'; g.host = G.host; g.along = G.along; copy(g.at, G.at); copy(g.out, G.out) },
}
/** Arms out on what is narrow: they go up and down against how he sways. */
const beam: HeroHabit = {
  say: text`Go along a beam.`, limb: 'arms', after: 0.1, out: 0.3, back: 0.35, patience: 0.25, mind: () => ({ sway: 0, v: 0, late: fxRng.next() * 9 }),
  want: (f, _s, on) => f.cue.on === 'ground' && f.cue.tall > 0.7 && f.senses.width() < HELP.beam[on ? 1 : 0] * f.k,
  pose: (f, p) => {
    const { cue, dt, mind: m, left, speed } = f, t = f.who.g.time + m.late, across = cue.push.x * left.x + cue.push.z * left.z, slow = clamp(1.4 - speed / 4)
    // A pole that he carries in his arms, and that swings after him.
    // What rolls under him, however little, throws him about, and so does a foot that is not on the middle of it.
    const { middle } = f.senses, off = clamp(middle / (0.16 * f.k), -1, 1), wild = 1 + 0.9 * Math.abs(off) + clamp(1.6 * Math.abs(across)), to = -0.62 * across / (0.8 + Math.abs(across)) + 0.24 * off + wild * ((0.1 + 0.16 * slow) * wave(t, 2.3) + (0.05 + 0.12 * slow) * wave(t, 1.1, 0.3)); m.v += ((to - m.sway) * 60 - m.v * 7) * dt; m.sway += m.v * dt; const x = clamp(m.sway, -0.8, 0.8), run = clamp((speed - 2) / 4), y = 0.02 - 0.16 * run
    p.begin(false).armL(0.88 - 0.1 * run, y + 0.55 * x, 0.12 - 0.05 * run + 0.05 * wave(t, 3.1)).armR(-0.88 + 0.1 * run, y - 0.55 * x, 0.12 - 0.05 * run - 0.05 * wave(t, 2.7)).palmL(0.15, -1, 0.1).palmR(-0.15, -1, 0.1).elbowL(0, -1, -0.3).elbowR(0, -1, -0.3); f.shift(0, 0, 0.8 * clamp(0.55 + speed / 2) * f.share)
    const { at, on } = f; f.gaze(at.x + on.x * 2, at.y, at.z + on.z * 2, (0.6 - 0.45 * run) * f.share)
  },
  lay: (f, _s, share, add) => { const x = clamp(f.mind.sway, -0.8, 0.8); add.aside += 0.16 * x * share; add.twist += 0.05 * x * share },
}
/** With his toes over an edge: his arms go round, his chest pulls back, and he looks down. After a while he has his balance. */
const teeter: HeroHabit = {
  say: text`Stop on the very edge.`, limb: 'arms', after: 0.05, out: 0.12, back: 0.35, mind: () => ({ way: 0, there: false, went: 0, next: 0, had: false, hand: 1 }),
  want: (f, _s, on) => {
    const { cue, at, stood, mind: m, left, k } = f; if (cue.on !== 'ground' || cue.going || cue.asked > 0.1) { m.had = m.there = false; m.next = 0; if (f.speed > 0.5) m.went = Math.atan2(cue.vel.x, cue.vel.z); return false } if (m.had || stood > 2.4) return false
    const d = HELP.teeter[1] * 1.3 * k, y = 0.3 * k, empty = (w: number) => !f.ray(at.x + Math.sin(w) * d, at.y + y, at.z + Math.cos(w) * d, 0, -1, 0, y + HELP.teeter[0] * k)
    if (m.there && empty(m.way)) { if (!on || f.t < 1.5) return m; m.had = true; return false } if (on) { m.had = true; return false }
    // As he comes to rest: is there nothing where the next step would be? First the way he was going, then all round. What comes later than that is no stop on an edge.
    if (stood < m.next) return; m.next = stood + 0.15; if (stood > 0.7) { m.had = true; return false } const narrow = f.senses.width() < HELP.beam[0] * k; let ground = 0; m.there = false
    for (let i = 0; i < 8; i++) { const w = m.went + (i & 1 ? 1 : -1) * (i + 1 >> 1) * Math.PI / 4; if (!empty(w)) ground++; else if (!m.there && !(narrow && Math.abs(Math.sin(w) * left.x + Math.cos(w) * left.z) > 0.6 /* beside a beam there is nothing anyway */) && empty(w + 0.2) /* and no crack between two floors */) { m.there = true; m.way = w } }
    if (!ground || !m.there) { m.there = false; return } m.hand = fxRng.next() < 0.5 ? 1 : -1; return m
  },
  pose: (f, p) => {
    const { mind: m, on, left } = f, t = f.t * (1 + 0.25 * f.t), k = clamp(1.25 - f.t / 1.5), ahead = Math.sin(m.way) * on.x + Math.cos(m.way) * on.z, aside = Math.sin(m.way) * left.x + Math.cos(m.way) * left.z, a = -9.5 * t * (ahead < -0.3 ? -1 : 1), b = a + 2.6 * m.hand
    // Ahead and behind the arms go round beside him, to a side they go up and down.
    const x = 0.62 + 0.28 * Math.abs(aside), z = 0.62 * (1 - 0.7 * Math.abs(aside)), y = 0.12; p.begin(false).armL(x, y + 0.75 * k * Math.sin(a), 0.12 + z * k * Math.cos(a)).armR(-x, y + 0.75 * k * Math.sin(b), 0.12 + z * k * Math.cos(b)).elbowL(0.3, -1, -0.4).elbowR(-0.3, -1, -0.4)
    f.gaze(f.at.x + Math.sin(m.way) * 0.9, f.at.y - 0.6, f.at.z + Math.cos(m.way) * 0.9, 0.9)
  },
  lay: (f, _s, share, add) => { const { mind: m, on, left } = f, k = share * clamp(1.25 - f.t / 1.5), ahead = Math.sin(m.way) * on.x + Math.cos(m.way) * on.z, aside = Math.sin(m.way) * left.x + Math.cos(m.way) * left.z, x = -0.16 + 0.34 * Math.sin(8.2 * f.t + 1.2); add.bend += x * ahead * k; add.aside += x * aside * k; add.down += 0.035 * share },
}
/** Down and down, and no ground: arms and legs go round. */
const flail: HeroHabit = {
  say: text`Fall from high up.`, limb: 'arms', air: true, out: 0.25, back: 0.25, mind: () => ({ late: fxRng.next() * 9 }),
  want: (f, _s, on) => { const { cue } = f, L = cue.landing; return cue.on === 'air' && cue.vel.y < (on ? -5 : -8) && cue.body.name !== 'fall' && (!L || L.t > (on ? 0.36 : 0.5)) },
  pose: (f, p, b) => {
    const t = f.t + f.mind.late, a = 8.4 * t, l = 6.6 * t; p.begin(false).armL(0.72, 0.42 + 0.42 * Math.sin(a), 0.38 * Math.cos(a)).armR(-0.72, 0.42 + 0.42 * Math.sin(a * 0.93 + 2.4), 0.38 * Math.cos(a * 0.93 + 2.4)).elbowL(0.2, -1, -0.5).elbowR(-0.2, -1, -0.5)
    p.footL(0.75 * b.wide, (0.17 + 0.12 * Math.sin(l)) * b.hip, 0.24 * Math.cos(l) * b.hip).soleL(0.35).footR(-0.75 * b.wide, (0.17 - 0.12 * Math.sin(l)) * b.hip, -0.24 * Math.cos(l) * b.hip).soleR(0.35)
  },
  lay: (_f, _s, share, add) => { add.bend += 0.12 * share },
}
/** Under something that he would just not touch he ducks his head all the same. */
const nod: HeroHabit = {
  say: text`Run under something low.`, limb: 'trunk', out: 0.09, back: 0.22, patience: 0.08,
  want: (f) => {
    const { cue, at, on, speed, who } = f, h = who.mover.s.height; if (cue.on !== 'ground' || !cue.going || speed < 1.5 || cue.roof < h) return false; const d = 0.07 * speed + 0.15 * f.k, w = f.ray(at.x + on.x * d, at.y + 0.6 * h, at.z + on.z * d, 0, 1, 0, 0.4 * h + 0.14 * f.k); return w ? w.out.y < -0.5 : undefined
  },
  lay: (f, _s, share, add) => { const { at, on, size } = f; add.bend += 0.1 * share; add.down += 0.03 * share; f.gaze(at.x + on.x * 2, at.y + 0.35 * size.shoulder, at.z + on.z * 2, 0.8 * share) },
}
/** Past somebody close by he turns the near shoulder out of the way. */
const shoulder: HeroHabit = {
  say: text`Go close past somebody.`, limb: 'trunk', out: 0.16, back: 0.22, patience: 0.1, mind: () => ({ left: 1 }),
  want: (f, _s, on) => { const p = f.past; if (!p || !f.cue.going || f.cue.on !== 'ground' || p.near > (on ? 0.95 : 0.8) * f.k || p.soon > 0.35) return; f.mind.left = p.left < 0 ? -1 : 1; return true },
  lay: (f, _s, share, add) => { const { left } = f.mind; add.twist += 0.42 * left * share; add.aside -= 0.06 * left * share },
}
/** Uphill he leans into it, downhill he sits back and lets his arms out. */
const hill: HeroHabit = {
  say: text`Go up or down a hill.`, limb: 'trunk', out: 0.3, back: 0.35, mind: () => ({ grade: 0 }),
  want: (f, _s, on) => { const { cue, mind: m } = f, { grade } = cue.floor, yes = cue.on === 'ground' && cue.going && cue.tall > 0.9 && Math.abs(grade) > (on ? 0.1 : 0.16); if (yes || on) m.grade += (clamp(grade, -0.9, 0.9) - m.grade) * (1 - Math.exp(-6 * f.dt)); return yes },
  lay: (f, _s, share, add) => { const { grade } = f.mind, fast = clamp(f.speed / 3, 0.4, 1); add.bend += (grade > 0 ? 0.36 : 0.26) * grade * fast * share; if (grade < 0) { add.arms -= 0.34 * grade * share; add.down -= 0.05 * grade * share } },
}

/** In the order in which they are asked. The first that wants an arm has it, and where he looks the first says too. */
export const HABITS: Record<Habit, HeroHabit> = {
  reach, flail, palms, teeter, beam, trail, nod, shoulder, hill, hang, idle, look,
  ready: { say: text`Come down from a jump.`, limb: 'trunk', out: 0, back: 0 }, breath: { say: text`Run for a while, then stand still.`, limb: 'trunk', out: 0, back: 0 },
  mood: { say: text`Be glad, sad or angry.` /* tip: how one gets to see it, in shoulders and steps */, limb: 'trunk', out: 0, back: 0 },
  traces: { say: text`Come out of the water, or out of mud.`, limb: 'trunk', out: 0, back: 0 },
}
const NAMES = Object.keys(HABITS) as Habit[]
/** One habit by its name, for signs and lists. */
export const habitNamed = (name: Habit) => pickNamed(HABITS, name, 'habit', 'habitNamed')
/** Which of them he has: from true or false, from a list, or from { idle: false }. */
export function chosen(o: readonly Habit[] | HabitsOptions | boolean | undefined, where: string): Record<Habit, boolean> {
  const list = Array.isArray(o) ? o as Habit[] : undefined, by = !list && o && typeof o === 'object' ? o as HabitsOptions : undefined, now = {} as Record<Habit, boolean>
  for (const n of list ?? Object.keys(by ?? {})) if (n !== 'all') pickNamed(HABITS, n, 'habit', where); for (const n of NAMES) now[n] = list ? list.includes(n) : by ? by[n] ?? by.all ?? true : o !== false; return now
}

// ---- who carries them out ----
/** One habit of one person, for one of his hands or for all of him. */
class Doing {
  /** Last simulation tick when this search found nothing. */ missed = -1
  on = false; /** Seconds since it took hold, for which it has had a reason, and since it had the last one. */ t = 0; ripe = 0; lost = 0; share = 0; found: unknown; readonly mind: object
  /** For each hand. */ readonly grips = [0, 1].map((): Grip => ({ host: undefined, kind: 'point', at: { x: 0, y: 0, z: 0 }, out: { x: 0, y: 0, z: 1 }, palm: 'flat' }))
  /** The arms it needs: 1 the left one, 2 the right one. */ readonly arms: number; /** The same for his other hand. */ twin?: Doing
  /** Grows with each time that was hardly worth lifting one hand for, and goes by and by: whoever comes past crate after crate leaves it down. */ shy = 0
  constructor(readonly name: Habit, readonly h: HeroHabit & Required<Pick<HeroHabit, 'want'>>, readonly s: Side) { this.mind = h.mind?.() ?? {}; this.arms = h.limb === 'arms' ? 3 : h.limb === 'arm' ? 1 << s : 0 }
}
export class Habits implements Feels {
  cue!: Cue; dt = 0; speed = 0; stood = 0; readonly k: number; readonly reach: number; readonly wide: number; readonly size: BodyPose['size']; readonly at = new Vector3(); readonly on = new Vector3(); readonly left = new Vector3(); lasts = false; t = 0; lost = 0; share = 0; mind: any; other = false; arms = 0; past: Feels['past'] = null; private readonly passer = { left: 0, near: 0, soon: 0 }; private readonly people: Character[] = []; private round = 0
  readonly all: Doing[] = []; private turn = 0; readonly senses: Senses; private readonly posture = new Posture(); private pose!: Pose; private readonly met: Met = { far: 0, at: new Vector3(), out: new Vector3() }; private readonly spot = new Vector3()
  private gesture?: Doing
  /** Seconds for which his palms still know of the wall that a rule had them on. */
  private had = 0
  /** An idle pose that belongs to this picture, including an interrupted sit or stretch. */
  get posed() { return !!this.gesture }
  /** The next move takes the last idle pose with it. Let go before it starts to turn. */
  leaveRest(q: Cue) {
    const x = this.gesture
    if (!x || this.who.habits.idle && atRest(q, this.who)) return 0
    // Rising from a seat takes longer than straightening up.
    const seconds = (x.mind as { heavy: number }).heavy > 1 ? 0.27 : 0.22
    this.ends(x); x.ripe = x.share = 0; this.gesture = undefined
    return seconds
  }
  constructor(readonly who: Character, body: Body, private readonly limbs: Limbs, private readonly springs: Springs, size: BodyPose['size']) {
    this.bearing = new Bearing(who)
    this.size = size; this.k = size.hip / 0.932; this.reach = (size.wide + 0.88 * size.handL) / 0.583; this.wide = who.radius; this.senses = new Senses(body); for (const name of NAMES) { const h = HABITS[name]; if (h.want) for (const s of h.limb === 'arm' ? [0, 1] as const : [0] as const) this.all.push(new Doing(name, h as Doing['h'], s)) } for (const x of this.all) if (x.h.limb === 'arm') x.twin = this.all.find((y) => y.h === x.h && y !== x)
  }

  /** One picture: before the springs and the limbs, which do what is found here. arms: those that nobody else has, 1 the left one, 2 the right one; waved: the same of those that his flight waves about. */
  frame(p: Pose, q: Cue, dt: number, arms: number, waved: number) {
    this.gesture = undefined; const own = arms
    const { at: e } = p, v = q.vel; this.pose = p; this.cue = q; this.dt = dt; this.speed = Math.sqrt(v.x * v.x + v.z * v.z)
    this.stood = q.going || q.on !== 'ground' || q.body.name !== 'go' || q.job || q.plays.length || q.asked > 0.05 ? 0 : this.stood + dt
    this.at.set(e[12], e[13], e[14]); this.on.set(e[8], 0, e[10]).normalize(); this.left.set(this.on.z, 0, -this.on.x); this.turn++; this.meets(dt); const has = this.who.habits
    const had = this.had > 0; this.had = q.holds.handL?.grip.kind === 'plane' ? 0.1 : this.had - dt
    for (const x of this.all) {
      // What does not last yet is looked for in every second picture, first for the one hand, then for the other.
      const { h, s } = x, may = has[x.name] && ((h.air ? arms | waved : arms) & x.arms) === x.arms, looks = x.on || (this.turn + s & 1) === 0; this.lasts = x.on; this.t = x.t; this.lost = x.lost; this.share = x.share; this.mind = x.mind; this.other = !!x.twin?.on; this.arms = arms; x.shy = Math.max(0, x.shy - dt / 9); if (!x.on && !looks && !x.share) continue
      // Many pictures can belong to one physics step. After an empty
      // search wait for the next step, but follow a live contact every frame.
      this.dt = x.on ? dt : 2 * dt
      const found = may && looks && (x.on || x.missed !== q.tick) ? h.want(this, s, x.on) : undefined
      this.dt = dt
      if (looks && may && !x.on && !found && (h === trail || h === nod || h === palms)) x.missed = q.tick
      if (x.on) { x.t += dt; x.lost = found ? 0 : x.lost + dt; if (found) x.found = found; if (!may || found === false || x.lost > (h.patience ?? 0)) this.ends(x) }
      else if (looks) { x.ripe = !found ? 0 : had && h === palms ? 1 /* a rule has had them there */ : x.ripe + 2 * dt; if (found && x.ripe >= (h.after ?? 0) + 0.3 * x.shy) { x.on = true; x.t = x.lost = x.ripe = 0; x.found = found } }
      x.share = x.on ? Math.min(1, x.share + dt / h.out) : Math.max(0, x.share - dt / (h.back * ((x.mind as { heavy?: number }).heavy ?? 1))); this.lasts = x.on; this.t = x.t; this.lost = x.lost; this.share = x.share
      if (x.on) { arms &= ~x.arms; waved &= ~x.arms; if (h.at) for (let i = 0; i < 2; i++) if (x.arms >> i & 1) { h.at(this, i as Side, x.found, x.grips[i]); this.limbs.all[HANDS[i]].hold(x.grips[i], h.out) } }
      if (!x.share) continue
      const share = smooth(0, 1, x.share)
      h.lay?.(this, s, share, this.springs.laid)
      if (h.pose) {
        const much = h.pose(this, this.posture, this.size) ?? 1
        if (much > 0) {
          if (h === idle && x.on) this.gesture = x
          strike(p, this.posture.share(share * much), false); p.stand()
        }
        if (this.moved || this.heels || this.line) this.over(p)
      }
    }
    this.bearing.lay(p, q, this.speed, own, has.mood && q.on === 'ground' && (q.body.name === 'go' || q.body.name === 'crouch') && !q.body.clip && !q.plays.length && !this.sits, dt)
  }
  private readonly bearing: Bearing; /** He sits on the ground, or sleeps there. */ private get sits() { return ((this.gesture?.mind as { heavy?: number } | undefined)?.heavy ?? 1) > 1 }
  private ends(x: Doing) { x.on = false; if (x.t < 0.8 && x.h.limb === 'arm') x.shy = Math.min(4, x.shy + 1); if (x.h.at) for (let i = 0; i < 2; i++) if (x.arms >> i & 1) { const l = this.limbs.all[HANDS[i]]; if (l.grip === x.grips[i] && !this.cue.holds[HANDS[i]] /* a rule takes over from there */) l.drop(x.h.back) } x.h.hush?.(x.mind) }
  /** The wall that he runs into or leans on, seen from him: his knees and his feet stay before it. */
  get facing(): Grip | undefined { const x = this.wall ??= this.all.find((y) => y.h === palms), m = x?.mind as { out: Vector3; gap: number; beam: number } | undefined, g = this.face; if (!x?.share || !m || m.beam /* his feet go under it */) return undefined; g.at.x = m.gap; copy(g.out, m.out); return g }
  private wall?: Doing; private readonly face: Grip = { kind: 'plane', at: { x: 9, y: 0, z: 0 }, out: { x: 0, y: 0, z: 1 }, palm: 'flat' }
  /** Does any of them last? */ get busy() { for (const x of this.all) if (x.on) return true; return false }
  clear() { this.stood = 0; this.gesture = undefined; for (const x of this.all) { if (x.on) this.ends(x); x.missed = -1; x.share = x.ripe = 0 } }

  // ---- what they may ask ----
  gaze(x: number, y: number, z: number, much = 1) { const S = this.springs; if (S.heed || much < 0.05) return; S.eyes.set(x, y, z); S.heed = much }
  private moved = 0; private heels = 0; private line = 0; shift(left: number, heels = 0, line = 0) { this.moved = left; this.heels = heels; this.line = line }
  private over(p: Pose) {
    const { P } = p, x = this.moved, a = this.heels / 2, k = this.line; for (let i = B.footL; i <= B.footR; i += B.footR - B.footL) { if (a) p.turn(i, Math.sin(a), 0, 0, Math.cos(a)); if (k) { const d = P[i * 3] * k; P[i * 3] -= d; P[i * 3 + 3] -= d } }
    for (let i = 0; i <= B.thighL; i++) P[i * 3] += x; P[B.thighR * 3] += x; this.moved = this.heels = this.line = 0
  }
  get gazing() { return this.springs.heed > 0 }
  catches(share: number, far: number) { this.springs.caught = share; this.springs.far = far }
  weighs(leg: number) { this.limbs.high = leg } loosens(s: Side, off: number) { this.limbs.loosens(s, off) }
  /** Who is about, looked for now and then; and the one of them whom he will pass closest, if he goes on as he does. */
  private meets(dt: number) {
    const { who, people, at, cue, left, on } = this; this.past = null; if (!cue.going) return
    if ((this.round -= dt) < 0) { this.round = 0.25; people.length = 0; for (const e of who.g.entities) if (e.actor && e !== who && e.alive && !e.parent && people.length < 6 && (e as Character).height > 0.55 * who.height && e.pos.distanceToSquared(who.pos) < 25) people.push(e as Character) }
    let near = 1.4; for (const e of people) {
      const p = e._ob.position, x = p.x - at.x, z = p.z - at.z, u = e.vel.x - cue.vel.x, w = e.vel.z - cue.vel.z, v2 = u * u + w * w; if (v2 < 0.2 || Math.abs(p.y - at.y) > 1) continue; const t = clamp(-(x * u + z * w) / v2, 0, 0.5), X = x + u * t, Z = z + w * t, d = Math.sqrt(X * X + Z * Z); if (d > near || x * on.x + z * on.z < -0.35) continue
      near = d; const q = this.passer; q.left = X * left.x + Z * left.z; q.near = d; q.soon = t; this.past = q
    }
  }
  ray(x: number, y: number, z: number, dx: number, dy: number, dz: number, far: number): Met | null {
    const { senses: S, met: m } = this, h = S.cast(x, y, z, dx, dy, dz, far, true); if (!h || h.timeOfImpact < 1e-3) return null
    const e = S.owner(h); if (e && (e.actor || e.data.through !== undefined || e.body?.kind === 'dynamic' && e.body.mass < 8)) return null
    m.far = h.timeOfImpact; m.at.set(x + dx * m.far, y + dy * m.far, z + dz * m.far); m.out.copy(h.normal as Vector3); m.host = e; if (moves(e)) m.at.add(e!._ob.position).sub(e!.pos) /* it is drawn where it was a moment ago */; return m
  }
  side(s: Side, up: number, ahead: number, far: number) { const { at, on, left } = this, k = s ? -1 : 1; return this.ray(at.x + on.x * ahead, at.y + up, at.z + on.z * ahead, left.x * k, 0, left.z * k, far) }
  private world(x: number, y: number, z: number) { const e = this.pose.at; return this.spot.set(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]) }
  shoulder(s: Side) { const { P } = this.pose, o = (s ? B.armR : B.armL) * 3; return this.world(P[o], P[o + 1], P[o + 2]) }
  palm(s: Side) { const { x, y, z } = this.limbs.palm(s); return this.world(x, y, z) }
}
