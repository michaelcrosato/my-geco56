// What he does when he is left alone. He shifts his weight from one leg to the other, and every few seconds he finds something to do: stretches,
// taps his foot, looks at his hand, brushes his sleeve, kicks a stone. What it is depends on his mood, which is the face that he keeps
// (hero.feel('sad', 0)), on his health and on the weather; it is never the same twice in a row, nor on the same side, nor as quick. Whoever is
// played and left alone for long sits down, and nods off. At the first touch of the stick all of it is over. The poses are written by hand, like
// those in stances.ts, over the clip in which he stands; hands and feet by the measures of the body, so they fit everybody who is built like a person.
import { clamp, damp, fxRng, lerp, smooth } from '../../core/math'
import { t as text } from '../../ui/lines'
import type { Feels, HeroHabit } from './habits'
import type { BodyPose } from './pose'
import type { Posture } from './stances'
import type { Six } from './springs'

type Size = BodyPose['size']
export type Mood = 'calm' | 'merry' | 'stern' | 'sad' | 'afraid' | 'tired' | 'hurt' | 'cold' | 'wet'
/** Something small to do. */
interface Fidget {
  /** How long it takes, and the arms it needs: none, the right one (the left one when he does it the other way round), or both. */ seconds: number; arms: 0 | 2 | 3
  /** How much he likes it in each mood; 1 in those that are not named, or 0 if only is set. */ likes?: Partial<Record<Mood, number>>; only?: true
  /** His hands go to places of his body: only for those who are built like a person, not for toys with round bodies and big heads. */ person?: true
  /** t: seconds since it began. k: how far he goes this time, about 1. */ pose(p: Posture, b: Size, t: number, k: number): void
  lay?(t: number, add: Six): void
  /** What he looks at meanwhile: to the side of his free hand, up and ahead of his feet, in heights of the hips. */ eyes?: readonly [number, number, number]
  /** How far he yawns, 0..1, and how far he is up on his toes, in radians. */ gape?(t: number): number; heels?(t: number): number
}
const TAU = Math.PI * 2, wave = (t: number, seconds: number, late = 0) => Math.sin((t / seconds + late) * TAU)
/** A value that goes softly from moment to moment: [seconds, value, seconds, value …]. */
const key = (t: number, K: readonly number[]) => { if (t <= K[0]) return K[1]; for (let i = 2; i < K.length; i += 2) if (t < K[i]) return lerp(K[i - 1], K[i + 1], smooth(K[i - 2], K[i], t)); return K[K.length - 1] }
/** Hands on his hips. */
const akimbo = (p: Posture, b: Size, left: number) => { if (left > 0) p.handL(b.wide + 0.055 * b.hip, 1.1 * b.hip, 0.03 * b.hip).elbowL(1, 0, -0.45).palmL(-0.9, 0.1, -0.4).fingersL(-0.15, -0.83, 0.63); p.handR(-b.wide - 0.055 * b.hip, 1.1 * b.hip, 0.03 * b.hip).elbowR(-1, 0, -0.45).palmR(0.9, 0.1, -0.4).fingersR(0.15, -0.83, 0.63) }

const HANDS_X = [0, 1.6, 0.45, 0.75, 1, 0.42, 2.35, 0.42, 2.75, 3.7, 3.25, 1.7] as const, HANDS_Y = [0, 0.62, 0.45, 0.95, 1, 1.3, 2.35, 1.3, 2.75, 1.02, 3.25, 0.62] as const, HANDS_Z = [0, 0.05, 0.45, 0.3, 1, 0.02, 2.35, -0.05, 2.75, -0.04, 3.25, 0.04] as const, HIGH = [0.6, 0, 1.05, 1, 2.3, 1, 2.75, 0] as const, SWAY = [0.95, 0, 1.4, 1, 1.85, -1, 2.35, 0] as const
/** What he does at once when a mood comes over him. */
const GREETS: Partial<Record<Mood, string>> = { merry: 'cheer', sad: 'sigh', stern: 'crossed', afraid: 'hug' }
const CHEER = [0, 0, 0.12, -0.15, 0.34, 1, 0.8, 1, 1.25, 0] as const
const SIGH = [0, 0, 0.9, -1, 1.9, 1, 3.6, 0.6] as const, SWEEP = [0.35, 0, 0.75, 1, 0.95, 0, 1.35, 1, 1.55, 0.6] as const, KICK = [0, 0, 0.35, -1, 0.58, 1, 0.75, 0.75, 1.15, 0] as const, TIPTOE = (t: number) => 0.5 - 0.5 * Math.cos(t * TAU / 1.4), YAWN = (t: number) => smooth(0.4, 1.1, t) * smooth(2.5, 1.9, t)
export const FIDGETS: Record<string, Fidget> = {
  // Hands up before his chest and over his head, on his toes, to one side and to the other; then his arms fall apart.
  stretch: { seconds: 3.4, arms: 3, person: true, likes: { stern: 0.3, afraid: 0, hurt: 0, tired: 2 }, pose: (p, b, t, k) => {
    const x = key(t, HANDS_X) * b.wide, y = key(t, HANDS_Y) * b.shoulder, z = key(t, HANDS_Z) * b.hip, high = key(t, HIGH), s = key(t, SWAY) * k, j = 0.008 * high * wave(t, 0.11), way = 0.09 * s * b.hip
    // Let the fingers hang with the arm as it rises and drops.
    p.palmWeight = smooth(0.37, 0.82, t) * (1 - smooth(2.48, 3.01, t))
    p.handL(x + way, y + j + 0.03 * b.hip * high, z).handR(-x + way, y - j, z).elbowL(1, -0.2, -0.3 - 0.4 * high).elbowR(-1, -0.2, -0.3 - 0.4 * high).palmL(-0.7 * high, 0.6 * high, 1 - high).palmR(0.7 * high, 0.6 * high, 1 - high)
    p.chest(-0.17 * high * k, 0.05 * s, 0.17 * s).head(-0.2 * high * k, 0, 0.1 * s)
  }, heels: (t) => 0.3 * key(t, HIGH), lay: (t, add) => { add.down -= 0.045 * key(t, HIGH) }, eyes: [0, 3.2, 2] },
  // One foot forward, and it taps.
  tap: { seconds: 3.4, arms: 3, person: true, likes: { merry: 2, stern: 2, sad: 0, afraid: 0.5, tired: 0.2 }, pose: (p, b, t) => { const on = smooth(0.4, 0.7, t) * smooth(3.1, 2.8, t); akimbo(p, b, 1); p.footR(-1.05 * b.wide, 0, 0.13 * b.hip * smooth(0, 0.3, t) * smooth(3.4, 3.1, t)).soleR(-0.34 * on * Math.max(0, wave(t, 0.42)), -0.25) } },
  // Scratches his head.
  scratch: { seconds: 2.3, arms: 2, person: true, likes: { stern: 0.4, afraid: 0 }, pose: (p, b, t) => { const on = smooth(0.35, 0.5, t) * smooth(2, 1.8, t), j = 0.017 * on * wave(t, 0.19); p.handR(-0.55 * b.wide + j, 1.175 * b.shoulder + 0.6 * j, -0.05 * b.hip).elbowR(-1, 0.35, 0.15).palmR(0.42, -0.8, 0.1).fingersR(0.62, 0.55, -0.2).head(0.12, 0.18, -0.16) }, eyes: [-1, 0.2, 2.2] },
  // Looks at the palm of his hand, and at the back of it.
  hand: { seconds: 3, arms: 2, person: true, likes: { merry: 0.6, stern: 0.6 }, pose: (p, b, t) => { const over = smooth(1.4, 1.75, t), w = wave(t, 1.9); p.handR((0.12 * w - 0.35) * b.wide, (0.9 + 0.012 * w) * b.shoulder, 0.32 * b.hip).elbowR(-0.7, -1, 0).palmR(0.35 + 0.15 * w, -0.1, lerp(-1, 1, over)).fingersR(0.29, 1, 0.78).head(0.12, -0.05).chest(0.06) }, eyes: [0.1, 1.35, 0.42] },
  // Brushes something off his sleeve.
  brush: { seconds: 2, arms: 3, person: true, likes: { afraid: 0, sad: 0.4 }, pose: (p, b, t) => { const s = key(t, SWEEP); p.handL(0.5 * b.wide, 0.83 * b.shoulder, 0.33 * b.hip).elbowL(0.9, -1, 0).handR(lerp(1.15, 0.45, s) * b.wide, lerp(0.93, 0.87, s) * b.shoulder, lerp(0.14, 0.37, s) * b.hip).elbowR(-0.6, -0.8, 0.3).palmR(0.5, -0.9, 0).fingersR(1, 0.53, 0.78).head(0.12, 0.08) }, eyes: [-0.2, 1.2, 0.36] },
  // Kicks a stone that only he sees.
  kick: { seconds: 1.5, arms: 0, likes: { merry: 1.5, sad: 1.6, afraid: 0, tired: 0.2, hurt: 0 }, pose: (p, b, t) => { const s = key(t, KICK); p.footR(-0.75 * b.wide, 0.05 * b.hip * smooth(0.05, 0.25, t) * smooth(1.2, 1, t), (s > 0 ? 0.36 : 0.26) * s * b.hip).soleR(s < 0 ? -0.5 * s : 0.12 * s).head(0.1).chest(0.06 - 0.05 * s, -0.16 * s) }, eyes: [0.1, 0, 0.9] },
  // Turns to one side and to the other, and his arms swing after him.
  swing: { seconds: 3, arms: 3, likes: { calm: 0.6, merry: 2, stern: 0.3, sad: 0, afraid: 0, tired: 0.3, hurt: 0, cold: 2 }, pose: (p, _b, t, k) => { const on = smooth(0, 0.5, t) * smooth(3, 2.4, t) * k, s = on * wave(t, 1.4), l = on * wave(t, 1.4, -0.11); p.chest(0.03, 0.42 * s).head(0, -0.3 * s).armL(0.42 + 0.12 * on, -0.85, -0.75 * l).armR(-0.42 - 0.12 * on, -0.85, 0.75 * l) } },
  // Something is in his shoe.
  shake: { seconds: 2, arms: 0, likes: { afraid: 0, hurt: 0, wet: 2 }, pose: (p, b, t) => { const on = smooth(0.1, 0.4, t) * smooth(1.8, 1.5, t); p.footR(-0.9 * b.wide, 0.1 * b.hip * on, 0.2 * b.hip * on).soleR(0.24 * on * wave(t, 0.17)).chest(0.02, 0, 0.05 * on) }, eyes: [0.2, 0, 0.7] },
  // A hand before his mouth, and all of him goes back.
  yawn: { seconds: 2.8, arms: 2, person: true, likes: { calm: 0.4, merry: 0.2, stern: 0, sad: 0.6, afraid: 0, tired: 5, hurt: 0, cold: 0 }, pose: (p, b, t) => { const o = YAWN(t); p.handR(-0.1 * b.wide, (1.035 + 0.02 * o) * b.shoulder, (0.2 - 0.05 * o) * b.hip).elbowR(-1, -0.7, 0.2).palmR(0.2, 0, -1).head(-0.34 * o, 0.1).chest(-0.16 * o) }, gape: (t) => YAWN(t) },
  // Both fists up beside his head, and up on his toes.
  cheer: { seconds: 1.25, arms: 3, person: true, only: true, likes: { merry: 0.7 }, pose: (p, b, t) => { const o = key(t, CHEER), j = 0.02 * o * wave(t, 0.21); p.handL(lerp(1, 1.35, o) * b.wide, lerp(0.72, 1.27, o) * b.shoulder + j, lerp(0.3, 0.12, o) * b.hip).handR(-lerp(1, 1.35, o) * b.wide, lerp(0.72, 1.27, o) * b.shoulder - j, lerp(0.3, 0.12, o) * b.hip).elbowL(1, -0.7, -0.2).elbowR(-1, -0.7, -0.2).palmL(-0.6, 0, 0.8).palmR(0.6, 0, 0.8).chest(-0.16 * o).head(-0.16 * o) }, heels: (t) => 0.32 * key(t, CHEER), lay: (t, add) => { add.down += 0.05 * smooth(0, 0.14, t) * smooth(0.3, 0.16, t) } },
  // Hands behind his back, up and down on his toes.
  rock: { seconds: 4.2, arms: 3, person: true, likes: { merry: 3, calm: 0.6, sad: 0, stern: 0.5, afraid: 0, tired: 0, hurt: 0 }, pose: (p, b, t) => { p.handL(0.35 * b.wide, 0.98 * b.hip, -0.17 * b.hip).handR(-0.35 * b.wide, 1.02 * b.hip, -0.19 * b.hip).elbowL(1, -0.4, -0.7).elbowR(-1, -0.4, -0.7).palmL(0, 0, -1).palmR(0, 0, -1).fingersL(-0.74, -0.65, 0).fingersR(0.74, -0.65, 0).head(-0.05, 0, 0.13 * wave(t, 2.8)).chest(-0.08) }, heels: (t) => 0.42 * TIPTOE(t), lay: (t, add) => { add.down -= 0.062 * TIPTOE(t) } },
  // Arms crossed.
  crossed: { seconds: 6.5, arms: 3, person: true, likes: { calm: 0.5, merry: 0, stern: 5, sad: 0.3, afraid: 0, tired: 0.4, cold: 0.6 }, pose: (p, b, t) => { p.handL(-0.62 * b.wide, 0.85 * b.shoulder, 0.22 * b.hip).elbowL(1, -0.75, 0.25).palmL(0.23, -0.22, -1).fingersL(-0.7, 0.7, -0.4).handR(0.44 * b.wide, 0.81 * b.shoulder, 0.21 * b.hip).elbowR(-1, -0.75, 0.25).palmR(-0.08, 0.3, -1).fingersR(0.9, 0.5, -0.3).chest(-0.05).head(0.04 + 0.03 * wave(t, 3.1)) } },
  // Holds himself, and shivers.
  hug: { seconds: 4, arms: 3, person: true, only: true, likes: { cold: 3, afraid: 4, wet: 1 }, pose: (p, b, t) => { const j = 0.012 * wave(t, 0.13); p.handL(-0.95 * b.wide + j, 0.93 * b.shoulder, 0.16 * b.hip).elbowL(0.9, -1, 0.3).palmL(0.35, 0, -0.8).fingersL(-0.66, 0.5, -0.35).handR(0.9 * b.wide + j, 0.89 * b.shoulder, 0.2 * b.hip).elbowR(-0.9, -1, 0.3).palmR(-0.35, 0, -0.8).fingersR(0.66, 0.5, -0.35).chest(0.2, j * 2).head(0.22, j * 4) }, lay: (_t, add) => { add.down += 0.035 } },
  // Rubs his hands, and breathes into them.
  rub: { seconds: 3.2, arms: 3, person: true, only: true, likes: { cold: 4 }, pose: (p, b, t) => { const blow = smooth(1.5, 1.8, t) * smooth(3, 2.7, t), j = 0.035 * (1 - blow) * wave(t, 0.2), y = lerp(0.84, 1.02, blow) * b.shoulder, z = lerp(0.3, 0.23, blow) * b.hip; p.handL(0.03 * b.hip, y + j, z).handR(-0.03 * b.hip, y - j, z).elbowL(1, -0.9, 0).elbowR(-1, -0.9, 0).palmL(-1, 0, 0).palmR(1, 0, 0).fingersL(0, 0.8, 0.6 - 0.48 * blow).fingersR(0, 0.8, 0.6 - 0.48 * blow).head(0.12 + 0.18 * blow).chest(0.12) } },
  // Drops his shoulders and lets his head hang.
  sigh: { seconds: 3.6, arms: 0, only: true, likes: { sad: 4, tired: 1, hurt: 1 }, pose: (p, _b, t) => { const o = key(t, SIGH); p.chest(0.1 + 0.13 * o).head(0.22 + 0.24 * o, 0.12) }, lay: (t, add) => { add.down += 0.02 * smooth(1, 1.9, t) }, eyes: [0.1, 0, 1.1] },
  // One palm up, and a look at the sky.
  sky: { seconds: 3, arms: 2, only: true, likes: { wet: 5 }, pose: (p, b, t) => { p.handR(-1.7 * b.wide, 0.8 * b.shoulder, 0.36 * b.hip).elbowR(-0.5, -1, -0.4).palmR(0, 1, 0).head(-0.2 + 0.03 * wave(t, 1.7)).chest(-0.1) }, eyes: [0.6, 4, 2.6] },
  // Holds his side.
  side: { seconds: 5, arms: 2, person: true, only: true, likes: { hurt: 6 }, pose: (p, b, t) => { p.handR(-0.2 * b.wide, 0.76 * b.shoulder, 0.15 * b.hip).elbowR(-1, -0.8, 0).palmR(0.2, 0, -1).fingersR(1, -0.2, 0.1).chest(0.24 + 0.02 * wave(t, 1.4), 0, -0.12).head(0.2) }, lay: (_t, add) => { add.down += 0.03 } },
}
const NAMES = Object.keys(FIDGETS)
/** The mood behind a face that he keeps. */
export const MOODS: Record<string, Mood> = { smile: 'merry', joy: 'merry', laugh: 'merry', stern: 'stern', rage: 'stern', effort: 'stern', sad: 'sad', cry: 'sad', pain: 'hurt', shock: 'afraid', asleep: 'tired', dazed: 'tired' }

/** Down onto the ground by way of a squat and one hand behind him, arms round his knees; later his head sinks onto them. Metres are heights of the hips. */
const DOWN = [0, 0, 0.55, -0.44, 1, -0.855] as const, BACK = [0, 0, 0.55, -0.17, 1, -0.3] as const, BOW = [0, 0, 0.55, 0.8, 1, 0.3, 1.7, 0.44] as const, TIP = [0, 0, 0.55, 0.3, 1, -0.1] as const, FACE = [0, 0, 0.55, 0.55, 1, 0.25, 1.7, 0.2] as const
function sits(p: Posture, b: Size, t: number, sleeps: number) {
  const h = b.hip, z = key(t, BACK), hold = smooth(0.95, 1.65, t), lean = smooth(0.25, 0.8, t) * (1 - hold), w = 0.012 * wave(t, 4.1)
  p.hips(0, key(t, DOWN) * h, z * h).body(key(t, TIP)).chest(key(t, BOW) + 0.3 * sleeps + w, 0.05 * hold).head(key(t, FACE) + 0.62 * sleeps, 0.25 * sleeps + 0.05 * hold)
  p.footL(0.7 * b.wide, 0, 0.11 * h).soleL(0, 0.2).kneeL(0.25, 1, 0.6).footR(-0.7 * b.wide, 0, 0.05 * h).soleR(0, -0.2).kneeR(-0.25, 1, 0.6)
  p.handL(lerp(1.5, 0.28, hold) * b.wide, lerp(lerp(0.8, 0.5, lean), 0.4, hold) * h, lerp(0.2, 0.11, hold) * h).elbowL(1, -0.5, -0.2); p.handR(lerp(-1.6, -0.3, hold) * b.wide, lerp(lerp(0.85, 0.05, lean), 0.36, hold) * h, lerp(lerp(0, -0.48, lean), 0.13, hold) * h).elbowR(-1, -0.3, -0.5)
}

/** Built like a person? Else he does only what needs no hand at his face, and does not sit down. */
const like = ({ size, k }: Feels) => Math.abs(size.shoulder / 1.418 / k - 1) < 0.12
/** An idle pose and the transition out of it must agree about when he is free. */
export const atRest = (q: Feels['cue'], who: Feels['who']) =>
  q.on === 'ground' && !q.going && q.tall >= 0.9 && q.asked <= 0.05 && q.body.name === 'go' && !q.body.clip &&
  !q.plays.length && !q.job && who.rest === 'idle' && !who.strafe && !who.crouching && !who.blocking && !(q.look && who.brain)

/** What one person makes of his time. */
class Life {
  /** For tests and tools: what he does next, and at once. */ next = ''
  private now?: Fidget; private name = ''; private last = ''; private t = 0; private pace = 1; private much = 1; private mirrored = false; private wait = fxRng.range(4, 7)
  /** The leg he rests on, -1 to 1 his left one, now and soon, and until when. */ private leg = 0; private on = 0; private until = fxRng.range(1, 6)
  /** Seconds he has been sitting, below 0 on his feet; seconds of standing after which he does; how fast asleep, and the face he had before. */ private sat = -1; private tires = fxRng.range(17, 26); private sleeps = 0; private face = ''
  private gone = false; private keep = 1; /** The mood that he has shown last. */ private felt?: Mood
  private faceOf?: Feels['who']['mood']
  get heavy() { return this.sat > 0 ? 2.2 : 1 }
  /** Wake on the first step. A new expression from the game wins over the old one. */
  wake() {
    const mood = this.faceOf
    if (mood) {
      if (this.sleeps && mood.lasting === 'asleep') mood.show(this.face, 0)
      if (this.now?.gape) mood.yawn = 0
    }
    this.gone = true
  }
  find(f: Feels): this | false {
    const { cue, who, stood, dt } = f; this.faceOf = who.mood
    if (stood < 0.7 || !atRest(cue, who)) { this.gone = true; return false }
    if (this.gone) { if (f.share > 0) return false; this.stops(who); this.sat = -1; this.leg = this.on = 0; this.wait = fxRng.range(4, 7) * (who.player ? 1 : 2); this.gone = false }
    if ((this.until -= dt) < 0) { this.until = fxRng.range(4, 9); this.on = this.on > 0 ? -1 : 1 } this.leg = damp(this.leg, this.on, 2.5, dt)
    const mood = MOODS[who.mood.lasting]; if (mood !== this.felt) { const at = mood && this.sat < 0 && !this.next && GREETS[mood]; if (at && !(FIDGETS[at].arms & ~f.arms) && (like(f) || !FIDGETS[at].person)) { if (this.now) this.stops(who); this.next = at; this.wait = 0 } this.felt = mood }
    if (this.sat >= 0) { this.sat += dt; const deep = this.sat > 13; if (deep && !this.sleeps) { this.face = who.mood.lasting; who.mood.show('asleep', 0) } this.sleeps = deep ? Math.min(1, this.sleeps + dt / 2.5) : 0; return this }
    const { now } = this; if (now) { const arms = now.arms === 2 && this.mirrored ? 1 : now.arms; if ((f.arms & arms) !== arms) this.keep -= dt / 0.3; if ((this.t += dt * this.pace) > now.seconds || this.keep <= 0) { this.stops(who); this.wait = fxRng.range(2.5, 6.5) * (who.player ? 1 : 2) } return this }
    if (this.next === 'sit' || stood > this.tires && this.rests(f)) { this.next = ''; this.sat = 0; return this }
    if ((this.wait -= dt) < 0 || this.next) this.begins(this.next || this.pick(this.mood(f), like(f), f.arms === 3)); return this
  }
  /** Does he sit down now? Who is played does, on even ground, in peace and in the dry. */
  private rests(f: Feels) {
    const { who, at, on, k } = f, { g } = who; if (!who.player || who.player.bot || who.steers === false || g.filming || f.arms !== 3 || !like(f) || g.sky?.now.rain > 0.1) return false
    this.tires = f.stood + 4; for (let i = -1; i < 2; i++) { const w = f.ray(at.x + on.x * 0.35 * i * k, at.y + 0.3 * k, at.z + on.z * 0.35 * i * k, 0, -1, 0, 0.35 * k); if (!w || Math.abs(w.at.y - at.y) > 0.04 * k) return false }
    for (const e of g.entities) if (e.actor && e.alive && e !== who && (e.team || (e as Feels['who']).brain) && e.team !== who.team && e.pos.distanceToSquared(who.pos) < 300) return false; return true
  }
  private mood({ who, cue }: Feels): Mood {
    const s = who.g.sky?.now; if (who.maxHp > 0 && who.hp < 0.35 * who.maxHp) return 'hurt'; if (s && fxRng.next() < 0.6) { if (s.rain > 0.15) return 'wet'; if (s.snow > 0.15 || cue.floor.host === undefined && s.white > 0.5) return 'cold' }
    return MOODS[who.mood.lasting] ?? (s && s.dark > 0.7 && fxRng.next() < 0.3 ? 'tired' : 'calm')
  }
  private pick(mood: Mood, person: boolean, arms: boolean): string {
    let all = 0, name = ''; for (const n of NAMES) { const x = FIDGETS[n], w = n === this.last || x.arms && !arms || x.person && !person ? 0 : x.likes?.[mood] ?? (x.only ? 0 : 1); if (w && fxRng.next() * (all += w) < w) name = n } return name
  }
  private begins(name: string) { this.next = ''; this.keep = 1; const x = FIDGETS[name]; if (!x) { this.wait = 3; return } this.now = x; this.name = this.last = name; this.t = 0; this.pace = fxRng.range(0.88, 1.12); this.much = fxRng.range(0.8, 1.15); this.mirrored = fxRng.next() < 0.5 }
  private stops(who: Feels['who']) { if (this.sleeps) { this.sleeps = 0; this.tires = fxRng.range(17, 26) } who.mood.yawn = 0; this.now = undefined }
  /** What he shows, and how much of it. */
  pose(f: Feels, p: Posture, b: Size): number {
    const { sat, now } = this; if (sat >= 0) { sits(p.begin(false), b, sat, smooth(0, 1, this.sleeps) * (1 + 0.04 * wave(sat, 3.4))); if (this.sleeps) f.gaze(f.at.x + f.on.x, f.at.y, f.at.z + f.on.z, 0.6 * this.sleeps); return smooth(0, 0.25, sat) }
    const { t } = this, much = now ? smooth(0, 0.35, t) * smooth(now.seconds, now.seconds - 0.4, t) * smooth(0, 1, this.keep) : 0; f.shift(this.leg * 0.034 * f.k * f.share, now?.heels ? now.heels(t) * much * f.share : 0); if (!now) return 0; now.pose(p.begin(this.mirrored), b, t, this.much)
    if (now.gape) f.who.mood.yawn = now.gape(t) * much * smooth(0, 1, f.share); const e = now.eyes; if (e) { const { at, on, left } = f, x = (this.mirrored ? 1 : -1) * e[0] * b.hip, z = e[2] * b.hip; f.gaze(at.x + left.x * x + on.x * z, at.y + e[1] * b.hip, at.z + left.z * x + on.z * z, much * f.share) } return much
  }
  lay(f: Feels, share: number, add: Six) { add.aside -= 0.045 * this.leg * share; const { now } = this; if (now?.lay && this.sat < 0) { this.six.bend = this.six.aside = this.six.twist = this.six.down = this.six.tuck = this.six.arms = 0; now.lay(this.t, this.six); add.down += this.six.down * f.k * share } }
  private readonly six: Six = { bend: 0, aside: 0, twist: 0, down: 0, tuck: 0, arms: 0 }
  /** What he does now, by name. */ get doing() { return this.gone ? '' : this.sat >= 0 ? this.sleeps ? 'doze' : 'sit' : this.now ? this.name : '' }
}
export const idle: HeroHabit = {
  say: text`Leave him alone for a while.`, limb: 'trunk', out: 0.35, back: 0.17, mind: () => new Life(), hush: (m: Life) => m.wake(), want: (f) => (f.mind as Life).find(f), pose: (f, p, b) => (f.mind as Life).pose(f, p, b), lay: (f, _s, share, add) => (f.mind as Life).lay(f, share, add),
}
