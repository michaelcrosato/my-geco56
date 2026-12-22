// Moves a creature's skeleton: gait with planted feet, breathing, looking, moves from the table, and springs for
// everything loose. Only for looks: it runs once per drawn frame and never touches the rules of the game.
import { clamp, fxRng, smooth } from '../core/math'
import type { Chain, Look, Rig } from './creature-grow'
import { GAPE } from './creature-grow'
import { PARAMS, SLOT, WIDTH } from './creature-draw'
import { CH, CHANNELS, EYES, FACES, sample, type Face, type Move } from './creature-moves'

const { x: X, y: Y, z: Z, p: P, w: W, r: R, s: S, k: K, bx: BX, by: BY, bz: BZ, bp: BP, bw: BW, br: BR, cp: CP, cw: CW, cr: CR, hy: HY, hz: HZ, hp: HP, hw: HW, hr: HR, lp: LP, lr: LR, lw: LW, le: LE, rp: RP, rr: RR, rw: RW, re: RE, Ly: LY, Lz: LZ, Lp: LPT, Ry: RY, Rz: RZ, Rp: RPT, Iy: IY, Iz: IZ, Jy: JY, Jz: JZ, e: E, t: T, tw: TW, wf: WF, wo: WO, bb: BB, m: M, sm: SM, eo: EO, es: ES, et: ET, pu: PU, gx: GX, gy: GY } = CH
/** Arms and feet follow a move instead of adding to it. */
const TAKES = new Uint8Array(CHANNELS.length); for (const c of [LP, LR, LW, LE, RP, RR, RW, RE]) TAKES[c] = 1; for (const c of [LY, LZ, LPT, RY, RZ, RPT, IY, IZ, JY, JZ]) TAKES[c] = 2
const MOOD = ['eo', 'es', 'et', 'pu', 'sm', 'm', 'e', 't', 'hp', 'wink', 'blush'] as const
/** Who moves a bone, where it is not its parent alone. */
const TAU = Math.PI * 2, LEG = 1, CHAIN = 2, HELD = 3

/** What the rules know about a creature on this frame. Speeds are in body lengths per second, in its own directions. */
export interface Drive { side: number; ahead: number; turn: number; up: number; grounded: boolean; phase: number; run: number; /** Slope of the ground sideways and ahead. */ sx: number; sz: number; /** World turn and place, for the springs. */ yaw: number; px: number; py: number; pz: number; unit: number; jumped: boolean; /** Swimming. */ wet: boolean; /** Where it looks, in its own directions, or nothing. */ gaze: { x: number; y: number; z: number } | null }
export interface Playing { move: Move; /** Seconds into it. */ t: number; speed: number; /** Blending in and out, 0..1. */ w: number; ending: boolean; upper: boolean; fade: number; loop: boolean }
/** Steps per second for a speed in body lengths, and the share of each step a foot is on the ground. */
export const cadence = (v: number, plan: string) => plan === 'hop' ? 1.25 + v * 0.16 : plan === 'crawl' ? 1.6 + v * 0.9 : plan === 'quadruped' ? 0.9 + 0.5 * Math.pow(v, 0.72) : 1.05 + 0.66 * Math.pow(v, 0.72)

export class Pose {
  readonly c = new Float32Array(CHANNELS.length)
  /** Turned places of all bones in the creature's own space. */ readonly q: Float32Array; readonly p: Float32Array
  /** The whole body: offset, turn (x, y, z, w), scale. */ readonly root = { x: 0, y: 0, z: 0, qx: 0, qy: 0, qz: 0, qw: 1, sx: 1, sy: 1, sz: 1 }
  readonly plays: Playing[] = []
  /** The look on its face. */ face: Face = FACES.neutral; faceName = 'neutral'
  talking = 0; /** How open the mouth is while it talks, if a voice says so. */ level?: () => number; time = fxRng.range(0, 9); /** Holds still: no blinking, no looking about. */ still = false
  /** Extra things a kind does with its body. */ waddle = 1; wag = 0; hunch = 0
  private kind: Uint8Array; private lq: Float32Array; private lt: Float32Array; private sc: Float32Array; private rest: Float32Array
  private legAt = new Map<number, number>(); private segs: { chain: Chain; k: number; dir: [number, number, number]; len: number }[] = []; private segAt = new Map<number, number>(); private sp: Float32Array
  private legGeo: { l1: number; l2: number; d1: [number, number, number]; d2: [number, number, number] }[]
  private sq = 0; private sqv = 0; private air = 0; private lift = 0; private go = 0; private runs = 0; private lean = 0; private vx = 0; private vz = 0; private belly = [0, 0, 0, 0]
  private blink = 1; private nextBlink = 1 + fxRng.next() * 3; private look = { x: 0, y: 0, tx: 0, ty: 0, next: 0.5 + fxRng.next() * 2 }; private hy = 0; private hp = 0; private f = { eo: 0, es: 0, et: 0, pu: 0, sm: 0, m: 0, e: 0, t: 0, hp: 0, wink: 0, blush: 0 }; private mouth = 0; private fidget = 4 + fxRng.next() * 6
  private fresh = true; private wet = 0; private middle = 0
  constructor(readonly rig: Rig, readonly look0: Look) {
    const n = rig.at.length; this.q = new Float32Array(n * 4); this.p = new Float32Array(n * 3); this.lq = new Float32Array(n * 4); this.lt = new Float32Array(n * 3); this.sc = new Float32Array(n).fill(1); this.kind = new Uint8Array(n); this.rest = new Float32Array(rig.at.flat())
    rig.legs.forEach((l, i) => { this.kind[l.up] = LEG; this.kind[l.low] = this.kind[l.foot] = HELD; this.legAt.set(l.up, i) })
    for (const c of rig.chains) c.bones.forEach((b, k) => { const a = rig.at[b], z = k + 1 < c.bones.length ? rig.at[c.bones[k + 1]] : c.tip, d = [z[0] - a[0], z[1] - a[1], z[2] - a[2]], len = Math.hypot(d[0], d[1], d[2]) || 0.05; this.kind[b] = CHAIN; this.segAt.set(b, this.segs.length); this.segs.push({ chain: c, k, dir: [d[0] / len, d[1] / len, d[2] / len], len: Math.max(0.06, len) }) })
    this.sp = new Float32Array(this.segs.length * 6); this.hunch = look0.extra.includes('hunched') ? look0.head === 'none' ? 0.45 : look0.material === 'stone' ? 0.6 : 1 : 0
    this.legGeo = rig.legs.map((l) => { const a = [l.knee[0] - l.hip[0], l.knee[1] - l.hip[1], l.knee[2] - l.hip[2]], b = [l.ankle[0] - l.knee[0], l.ankle[1] - l.knee[1], l.ankle[2] - l.knee[2]], l1 = Math.hypot(a[0], a[1], a[2]), l2 = Math.hypot(b[0], b[1], b[2]); return { l1, l2, d1: [a[0] / l1, a[1] / l1, a[2] / l1], d2: [b[0] / l2, b[1] / l2, b[2] / l2] } })
  }
  /** Makes the body bounce: below 0 squashes, above 0 stretches. */
  bump(v: number) { this.sqv += v }
  /** Flicks everything loose. */
  flick(v = 1) { for (let i = 0; i < this.segs.length; i++) { this.sp[i * 6 + 3] += (fxRng.next() - 0.5) * 4 * v; this.sp[i * 6 + 5] += (fxRng.next() - 0.5) * 4 * v } }

  update(dt: number, d: Drive) {
    const c = this.c, rig = this.rig, L = this.look0, plan = L.plan, t = this.time += dt, k = (rate: number) => 1 - Math.exp(-rate * dt); c.fill(0)
    const four = plan === 'quadruped', legs = rig.legs.length > 0, hover = plan === 'fly' || plan === 'float' || plan === 'swim'
    this.vx += (d.side - this.vx) * k(14); this.vz += (d.ahead - this.vz) * k(14); const v = Math.hypot(this.vx, this.vz); this.go += (smooth(0.04, 0.5, v) - this.go) * k(16); this.runs += (d.run - this.runs) * k(8)
    this.wet += ((d.wet ? 1 : 0) - this.wet) * k(6); this.air += ((d.grounded || hover || d.wet ? 0 : 1) - this.air) * k(d.grounded ? 26 : 14); this.lift += (clamp(d.up * 0.1, -1, 1) - this.lift) * k(12); this.lean += (clamp(d.turn * Math.min(v, 5) * 0.035, -0.35, 0.35) - this.lean) * k(8)
    const A = this.go * (1 - this.air) * (1 - this.wet), I = 1 - A, run = this.runs, ph = d.phase * TAU, breath = Math.sin(t * 2.4)
    // ---- breathing and standing ----
    c[S] += 0.007 * breath * I; this.sc[rig.chest] = 1 + 0.012 * breath; c[LR] += 0.03 * breath * I; c[RR] += 0.03 * breath * I; c[BX] += Math.sin(t * 0.63) * 0.006 * I * (legs ? 1 : 0); c[BR] += Math.sin(t * 0.63) * -0.018 * I; c[HR] += Math.sin(t * 0.47 + 1) * 0.035 * I; c[HP] += Math.sin(t * 1.2 + 0.6) * 0.012
    c[TW] += this.wag * Math.sin(t * 9) * (0.5 + 0.5 * Math.sin(t * 0.7)) * I + Math.sin(t * 1.3) * 0.14
    // Shoulders forward, arms hanging: for things with bad intentions.
    if (this.hunch) { const a = this.hunch; c[BP] += 0.2 * a; c[CP] += 0.16 * a; c[HP] -= 0.34 * a; c[HZ] += 0.02 * a; c[LP] += 0.34 * a; c[RP] += 0.34 * a; c[LR] += 0.1 * a; c[RR] += 0.1 * a; c[LE] += 0.25 * a; c[RE] += 0.25 * a; c[BR] += Math.sin(t * 0.9) * 0.03 * a * I }
    // ---- getting about ----
    const f = cadence(v, plan); let duty = 0.6, reach = 0
    if (plan === 'biped') {
      const max = 0.15 * (L.sizes.legs ?? 1); duty = clamp(2 * max * f / Math.max(0.01, v), 0.2, 0.6); reach = Math.min(max, v * duty / (2 * f)); const mid = ph - duty * Math.PI, w = this.waddle, sway = Math.cos(mid), bounce = Math.cos(2 * mid)
      c[BR] -= A * sway * (0.085 - 0.035 * run) * w; c[BX] += A * sway * 0.013 * w; c[BY] += A * bounce * (0.009 - 0.032 * run); c[S] += A * bounce * -0.03 * run; c[BW] -= A * Math.cos(ph) * (0.1 + 0.08 * run) * w; c[CW] += A * Math.cos(ph) * (0.16 + 0.12 * run) * w; c[HW] -= A * Math.cos(ph) * 0.05
      const swing = Math.cos(ph) * (0.55 + 0.55 * run); c[LP] -= A * swing; c[RP] += A * swing; c[LE] += A * (0.2 + 0.75 * run); c[RE] += A * (0.2 + 0.75 * run); c[LR] += A * 0.14; c[RR] += A * 0.14
      c[BP] += A * (0.035 + 0.17 * run) * Math.sign(this.vz || 1); c[HP] -= A * (0.02 + 0.1 * run); c[HR] += A * sway * 0.05 * w; c[E] -= A * run * 0.45; c[T] += A * 0.25 * run; c[TW] += A * Math.cos(ph) * 0.25; c[BB] += A * bounce * 0.5
    } else if (four) {
      const max = 0.17 * (L.sizes.legs ?? 1); duty = clamp(2 * max * f / Math.max(0.01, v), 0.24, 0.62); reach = Math.min(max, v * duty / (2 * f)); const g = run, mid = 2 * (ph - duty * Math.PI)
      c[BY] += A * (Math.cos(mid) * 0.007 * (1 - g) + Math.sin(ph + 0.5) * 0.034 * g); c[BP] += A * g * Math.sin(ph - 0.7) * 0.15; c[CP] -= A * g * Math.sin(ph - 0.2) * 0.12; c[HP] -= A * (g * Math.sin(ph - 0.9) * 0.16 - 0.04 * Math.cos(mid)); c[BR] += A * Math.cos(ph - duty * Math.PI) * 0.035 * (1 - g); c[CW] += A * Math.sin(ph) * 0.05 * (1 - g); c[S] += A * g * Math.sin(ph + 0.5) * 0.04; c[E] -= A * g * 0.6; c[T] += A * (0.25 + 0.5 * g); c[TW] += A * Math.sin(ph) * 0.2 * (1 - g); c[BB] += A * Math.cos(mid) * 0.5
    } else if (plan === 'hop') {
      const u = d.phase, ground = 0.3, up = u < ground ? 0 : (u - ground) / (1 - ground), h = 0.13 + 0.035 * Math.min(v, 5), sq = u < ground ? Math.sin(u / ground * Math.PI) : 0
      c[Y] += A * h * 4 * up * (1 - up); c[S] += A * (-0.3 * sq + (u >= ground ? 0.2 * Math.abs(1 - 2 * up) ** 2 * (up < 0.5 ? 1 : 0.7) : 0)); c[P] += A * (u >= ground ? 0.2 * (2 * up - 1) + 0.05 : 0.1); c[LR] += A * (u >= ground ? 1.5 * Math.sin(up * Math.PI) : 0); c[RR] += A * (u >= ground ? 1.5 * Math.sin(up * Math.PI) : 0); c[E] += A * (up < 0.5 ? -0.6 : 0.5) * (u >= ground ? 1 : 0); c[LP] -= A * 0.4; c[RP] -= A * 0.4
      if (legs) { const tuck = u >= ground ? Math.sin(up * Math.PI) : 0; c[LZ] += A * (u >= ground ? 0.14 * (2 * up - 1) : 0.14 * (1 - 2 * u / ground)); c[RZ] = c[LZ]; c[LY] += A * tuck * 0.03; c[RY] = c[LY]; c[LPT] += A * (up > 0 && up < 0.5 ? 0.9 * (1 - 2 * up) : 0); c[RPT] = c[LPT]; c[BP] += A * 0.12 } else { c[S] += 0.028 * Math.sin(t * 2.9) * I; c[BR] += 0.02 * Math.sin(t * 1.7) * I }
    } else if (plan === 'crawl') {
      const max = 0.1 * (L.sizes.legs ?? 1); duty = 0.55; reach = Math.min(max, v * duty / (2 * f)); c[BY] += A * Math.abs(Math.sin(ph)) * 0.012; c[BR] += A * Math.sin(ph) * 0.03; c[BP] += A * 0.03
    } else if (plan === 'fly') {
      c[Y] += Math.sin(t * 2.6) * 0.035; c[BP] += clamp(this.vz * 0.085, -0.3, 0.5); c[HP] -= clamp(this.vz * 0.06, -0.2, 0.35); c[BR] += clamp(-this.vx * 0.08, -0.4, 0.4); c[LZ] -= 0.02; c[RZ] -= 0.02; c[LP] -= 0.2 + this.go * 0.3; c[RP] -= 0.2 + this.go * 0.3; c[WO] = 1; c[T] -= 0.2
      if (plan === 'fly' && !rig.wings.length) { const f = t * (10 + this.go * 3), up = 1.3 + Math.sin(f) * 0.95, tip = Math.sin(f - 0.9) * 0.45; c[LR] += up; c[RR] += up; c[LE] -= tip; c[RE] -= tip; c[Y] -= Math.sin(f) * 0.014 } // its arms are its wings
    } else if (plan === 'float') {
      c[Y] += Math.sin(t * 1.9) * 0.045; c[P] += clamp(this.vz * 0.075, -0.3, 0.42); c[R] += clamp(-this.vx * 0.07, -0.3, 0.3) + Math.sin(t * 1.1) * 0.03; c[S] += Math.sin(t * 1.9 + 1.2) * 0.02; c[LR] += Math.sin(t * 1.9) * 0.18 + 0.25; c[RR] += Math.sin(t * 1.9 + 0.5) * 0.18 + 0.25; c[LP] -= this.go * 0.9; c[RP] -= this.go * 0.9; c[HP] -= clamp(this.vz * 0.05, -0.2, 0.25)
    } else if (plan === 'swim') {
      const rate = t * 4.2 + ph * 1.0, amp = 0.09 + 0.1 * this.go; c[Y] += Math.sin(t * 1.5) * 0.025; c[BW] += Math.sin(rate) * amp; c[CW] -= Math.sin(rate + 0.5) * amp * 1.3; c[TW] = Math.sin(rate - 0.9) * (0.5 + 0.5 * this.go); c[R] += clamp(-this.vx * 0.1, -0.4, 0.4) + Math.sin(t * 0.9) * 0.03; c[P] += clamp(-d.up * 0.12, -0.5, 0.5)
    }
    c[BR] -= this.lean * (hover ? 1.4 : 1); c[HR] += this.lean * 0.5
    // ---- in the air ----
    if (this.air > 0.01 && !hover) {
      const a = this.air, up = this.lift, fall = Math.max(0, -up), rise = Math.max(0, up), flail = fall > 0.5 ? Math.sin(t * 24) * (fall - 0.5) : 0
      c[S] += a * (rise * 0.16 + fall * 0.1); c[LR] += a * (0.5 + fall * 1.5 + flail * 0.5); c[RR] += a * (0.5 + fall * 1.5 - flail * 0.5); c[LP] += a * (rise * 0.9 - 0.2); c[RP] += a * (rise * 0.9 - 0.2); c[E] += a * (rise * -0.7 + fall * 0.9); c[T] += a * (fall * 0.8 - rise * 0.3); c[HP] += a * (fall * 0.22 - rise * 0.18); c[BP] += a * (rise * 0.06 - fall * 0.08); c[WO] += a; c[WF] += a * fall * 0.6
      const tuck = 0.045 * (1 - fall); c[LY] += a * tuck; c[RY] += a * tuck * 0.5; c[LZ] += a * (0.05 * rise + 0.02); c[RZ] -= a * 0.05 * rise; c[LPT] += a * 0.4; c[RPT] += a * 0.5; if (four) { c[IZ] -= a * 0.07 * rise; c[JZ] -= a * 0.07 * rise; c[LZ] += a * 0.05; c[RZ] += a * 0.1 * rise }
    }
    if (this.wet > 0.01) { // paddling
      const a = this.wet, s = Math.sin(t * 7), q = Math.cos(t * 7); c[Y] += a * Math.sin(t * 2.1) * 0.02; c[BP] += a * (0.18 + 0.4 * this.go); c[HP] -= a * (0.2 + 0.32 * this.go); c[LP] += a * (0.9 + s * 0.8); c[RP] += a * (0.9 - s * 0.8); c[LR] += a * (0.5 + q * 0.4); c[RR] += a * (0.5 - q * 0.4); c[LE] += a * 0.5; c[RE] += a * 0.5; c[BR] += a * s * 0.05; c[LZ] += a * s * 0.07; c[RZ] -= a * s * 0.07; c[LPT] += a * 0.8; c[RPT] += a * 0.8; if (four) { c[IZ] -= a * s * 0.07; c[JZ] += a * s * 0.07 }
    }
    // ---- moves ----
    let eyes = -1, act = 0; this.middle = 0
    for (let i = this.plays.length - 1; i >= 0; i--) {
      const pl = this.plays[i], mv = pl.move; pl.w = clamp(pl.w + (pl.ending ? -dt : dt) / pl.fade); if (pl.ending && pl.w <= 0) { this.plays.splice(i, 1); continue }
      const u = pl.loop ? (pl.t / mv.dur) % 1 : Math.min(1, pl.t / mv.dur), w = pl.w * pl.w * (3 - 2 * pl.w), rim = pl.loop || mv.hold ? w : w * smooth(0, 0.12, u) * smooth(1, 0.82, u); act = Math.max(act, w); if (mv.mid) this.middle = 1
      for (let j = 0; j < CHANNELS.length; j++) if (TAKES[j] === 1) c[j] *= 1 - rim * 0.92
      for (const key of mv.keys) { const ch = key.ch, a = sample(key, u); if (TAKES[ch] === 2) { if (!pl.upper) c[ch] += a * w * (1 - A) } else if (!(pl.upper && ch < BP)) c[ch] += a * w }
      if (mv.eyes >= 0 && w > 0.5) eyes = mv.eyes
    }
    // ---- looking around, blinking, feeling ----
    const G = this.look, ex = this.face, fc = this.f, kf = k(11)
    for (const n of MOOD) fc[n] += ((ex[n] ?? 0) - fc[n]) * kf
    if (ex.eyes && eyes < 0) eyes = EYES[ex.eyes]
    let tx = 0, ty = 0
    if (d.gaze) { const g = d.gaze, flat = Math.hypot(g.x, g.z); tx = clamp(Math.atan2(g.x, g.z), -1.25, 1.25); ty = clamp(Math.atan2(g.y, flat), -0.7, 0.8); if (Math.abs(Math.atan2(g.x, g.z)) > 2.3) tx *= 0.4 }
    else { if ((G.next -= dt) < 0) { const calm = fxRng.next(); G.next = 0.7 + fxRng.next() * 2.6; G.tx = calm < 0.4 ? 0 : (fxRng.next() - 0.5) * 1.5; G.ty = (fxRng.next() - 0.45) * 0.4 } tx = G.tx * I * (1 - act); ty = G.ty * I * (1 - act) }
    this.hy += (tx * 0.78 - this.hy) * k(7); this.hp += (ty * 0.7 - this.hp) * k(7); c[HW] += this.hy; c[HP] -= this.hp; G.x += (clamp((tx - this.hy) * 1.5 + c[GX], -1, 1) - G.x) * k(26); G.y += (clamp((ty - this.hp) * 1.8 + c[GY], -1, 1) - G.y) * k(26)
    if (!this.still && (this.nextBlink -= dt) < 0) { this.nextBlink = fxRng.next() < 0.18 ? 0.22 : 1.6 + fxRng.next() * 3.8; this.blink = 0 } this.blink = Math.min(1, this.blink + dt / 0.17)
    if ((this.fidget -= dt) < 0) { this.fidget = 3 + fxRng.next() * 6; this.flick(1.6) }
    c[E] += fc.e; c[T] += fc.t; c[HP] += fc.hp
    // ---- bounce ----
    const steps = Math.ceil(dt / 0.009); for (let i = 0; i < steps; i++) { const h = dt / steps; this.sqv += (-340 * this.sq - 15 * this.sqv) * h; this.sq += this.sqv * h } c[S] += clamp(this.sq, -0.5, 0.4)
    this.solve(dt, d, duty, reach, A); this.show(eyes)
  }

  private solve(dt: number, d: Drive, duty: number, reach: number, A: number) {
    const c = this.c, rig = this.rig, { q, p, lq, lt, rest, sc } = this, n = rig.at.length, L = this.look0, t = this.time, four = L.plan === 'quadruped', hover = L.plan === 'fly' || L.plan === 'float' || L.plan === 'swim'
    for (let i = 0; i < n; i++) { lq[i * 4] = lq[i * 4 + 1] = lq[i * 4 + 2] = 0; lq[i * 4 + 3] = 1; lt[i * 3] = lt[i * 3 + 1] = lt[i * 3 + 2] = 0 }
    // The whole body, resting on whatever part of it is lowest.
    const o = this.root, s = clamp(c[S], -0.6, 0.7), size = Math.max(0.001, 1 + c[K]); yxz(_q, 0, c[P], c[W], c[R]); o.qx = _q[0]; o.qy = _q[1]; o.qz = _q[2]; o.qw = _q[3]
    const yx = 2 * (o.qx * o.qy + o.qw * o.qz), yy = 1 - 2 * (o.qx * o.qx + o.qz * o.qz), yz = 2 * (o.qy * o.qz - o.qw * o.qx), H = rig.top * 0.5, mid = this.middle, wide = Math.max(rig.wide, 0.2), deep = Math.max(rig.deep, 0.2)
    o.sy = (1 + s) * size; o.sx = o.sz = size / Math.sqrt(1 + s); const lift = Math.sqrt((wide * yx) ** 2 + (H * yy) ** 2 + (deep * yz) ** 2) - yy * H
    const cx = 2 * (o.qx * o.qy - o.qw * o.qz) * H, cz = 2 * (o.qy * o.qz + o.qw * o.qx) * H
    o.x = c[X] - cx * mid; o.y = c[Y] + lift * o.sy; o.z = c[Z] - cz * mid
    // Body, chest, neck and head.
    const h = rig.hips; yxz(lq, h, c[BP], c[BW], c[BR]); lt[h * 3] = c[BX]; lt[h * 3 + 1] = c[BY]; lt[h * 3 + 2] = c[BZ]; if (!hover && !four && rig.legs.length) { lt[h * 3 + 1] -= Math.abs(c[BR]) * 0.02 }
    // A face on the body looks about by twisting the body.
    if (rig.neck) yxz(lq, rig.chest, c[CP], c[CW], c[CR]); else { yxz(lq, rig.chest, c[CP] + c[HP] * 0.4, c[CW] + c[HW] * 0.62, c[CR] + c[HR] * 0.5); lt[h * 3 + 2] += c[HZ]; lt[rig.chest * 3 + 1] = c[HY] }
    if (rig.neck) { yxz(lq, rig.neck, c[HP] * 0.35, c[HW] * 0.3, c[HR] * 0.3); lt[rig.neck * 3 + 1] = c[HY]; lt[rig.neck * 3 + 2] = c[HZ]; yxz(lq, rig.head, c[HP] * 0.65, c[HW] * 0.7, c[HR] * 0.7) }
    const open = clamp(this.mouth, 0, 1.2); if (rig.jaw >= 0) yxz(lq, rig.jaw, L.snout === 'jaws' ? -GAPE + 0.03 + open * 0.8 : open * 0.55, 0, 0)
    if (rig.belly >= 0) { // a belly that keeps moving a moment longer
      const b = this.belly, ky = 170, by = c[BB] * 0.012 - (c[BY] + c[Y]) * 0.25; b[1] += ((by - b[0]) * ky - b[1] * 9) * Math.min(dt, 0.03); b[0] += b[1] * Math.min(dt, 0.03); lt[rig.belly * 3 + 1] = clamp(b[0], -0.03, 0.03); sc[rig.belly] = 1 + 0.02 * Math.sin(t * 2.4) + c[BB] * 0.03
    }
    for (const b of rig.brows) { const sd = rig.at[b][0] > 0 ? 1 : -1; yxz(lq, b, 0, 0, sd * this.f.et * 0.35 + sd * c[ET] * 0.35); lt[b * 3 + 1] = (this.f.eo + c[EO]) * 0.03 - (this.f.et + c[ET]) * 0.012 }
    for (const a of rig.arms) {
      const l = a.side > 0, pitch = c[l ? LP : RP], raise = c[l ? LR : RR], turn = c[l ? LW : RW], elbow = c[l ? LE : RE], claw = a.kind === 'claw', twig = a.kind === 'twig', base = claw ? 0 : twig ? 0.1 : a.kind === 'flipper' ? -0.42 : -0.4
      if (claw) { yxz(lq, a.up, -pitch * 0.8, a.side * (-turn * 0.9 + Math.sin(t * 1.4 + a.side) * 0.05), a.side * raise * 0.4); yxz(lq, a.low, -elbow * 0.3 + Math.sin(t * 2.1 + a.side) * 0.06, a.side * -elbow * 0.6, 0) }
      else { xyz(lq, a.up, -pitch, -a.side * turn, a.side * (base + raise * (twig ? 0.45 : 1))); xyz(lq, a.low, -elbow, 0, a.side * raise * 0.08) }
    }
    for (const w of rig.wings) {
      const wo = clamp(c[WO], 0, 1), bat = w.kind === 'bat', bird = w.kind === 'bird', fly = L.plan === 'fly', a = w.side
      if (w.kind === 'bee') { const fl = Math.sin(t * 62 + (w.bones[0] & 1)) * (0.5 * Math.max(wo, 0.12)); yxz(lq, w.bones[0], 0, a * (0.35 - wo * 0.2), a * (fl + c[WF] * 0.4)) }
      else if (w.kind === 'fin') yxz(lq, w.bones[0], 0, a * Math.sin(t * 5 + 0.6) * 0.3, a * Math.sin(t * 5) * 0.25)
      else if (bat || bird) { const beat = fly ? Math.sin(t * (9 + this.go * 3)) * 0.75 : 0, tip = fly ? Math.sin(t * (9 + this.go * 3) - 0.9) * 0.5 : 0, fold = 1 - wo; yxz(lq, w.bones[0], 0, a * (fold * 0.75 + 0.1), a * (beat + c[WF] * 0.8 - fold * 0.25 + Math.sin(t * 1.6) * 0.03)); yxz(lq, w.bones[1], 0, a * fold * 0.95, a * (tip + c[WF] * 0.3)) }
    }
    // Down the tree.
    q[0] = q[1] = q[2] = 0; q[3] = 1; p[0] = p[1] = p[2] = 0; const wake = this.fresh || d.jumped; this.fresh = false
    for (let i = 1; i < n; i++) {
      const kd = this.kind[i]; if (kd === HELD) continue
      const a = rig.parent[i], b = i * 3, e = a * 3; turnBy(q, a, rest[b] - rest[e] + lt[b], rest[b + 1] - rest[e + 1] + lt[b + 1], rest[b + 2] - rest[e + 2] + lt[b + 2]); p[b] = p[e] + _v[0]; p[b + 1] = p[e + 1] + _v[1]; p[b + 2] = p[e + 2] + _v[2]
      if (kd === LEG) { this.leg(this.legAt.get(i)!, d, duty, reach, A); continue }
      if (kd === CHAIN) { this.loose(i, dt, d, wake); continue }
      mul(q, i, q, a, lq, i)
    }
    this.write()
  }

  /** Two-bone inverse kinematics from the hip to a foot that stays where it is put. */
  private leg(i: number, d: Drive, duty: number, reach: number, A: number) {
    const rig = this.rig, l = rig.legs[i], g = this.legGeo[i], { q, p } = this, c = this.c, L = this.look0, four = L.plan === 'quadruped', bug = L.plan === 'crawl', hover = L.plan === 'fly' || L.plan === 'float' || L.plan === 'swim'
    let fx = 0, fy = 0, fz = 0, toe = 0
    if (L.plan !== 'hop' && reach > 0) {
      let off = l.phase; if (four) { const gallop = [[0, 0.14], [0.5, 0.64]][l.row][l.side > 0 ? 0 : 1], trot = l.row ? (l.side > 0 ? 0.5 : 1) : l.side > 0 ? 0 : 0.5; off = trot + (gallop - trot) * this.runs }
      let u = (d.phase - off) % 1; if (u < 0) u += 1
      // Each foot moves with the ground under it, turning included.
      const wx = this.vx + d.turn * l.ankle[2], wz = this.vz - d.turn * l.ankle[0], w = Math.hypot(wx, wz) || 1, r = reach * Math.min(1.3, w / Math.max(0.2, Math.hypot(this.vx, this.vz))), ux = wx / w, uz = wz / w; let along: number
      if (u < duty) along = r * (1 - 2 * u / duty); else { const s = (u - duty) / (1 - duty), e = s * s * (3 - 2 * s); along = r * (2 * e - 1); fy = A * Math.sin(s * Math.PI) * (bug ? 0.055 : 0.035 + 0.055 * Math.min(1, w / 4)) * (L.sizes.legs ?? 1); toe = A * (s < 0.5 ? Math.sin(s * TAU) * (0.5 + 0.5 * this.runs) : Math.sin(s * TAU) * 0.35) }
      fx = ux * along * A; fz = uz * along * A
    }
    const first = l.row === 0, left = l.side > 0
    if (first || four) { fy += c[first ? (left ? LY : RY) : left ? IY : JY]; fz += c[first ? (left ? LZ : RZ) : left ? IZ : JZ]; if (first) toe += c[left ? LPT : RPT] }
    const loose = hover ? 1 : Math.max(this.air, this.wet), hipB = l.up * 3, body = rig.hips, hx = p[hipB], hy = p[hipB + 1], hz = p[hipB + 2]
    let ax = l.ankle[0] + fx, ay = l.ankle[1] + fy, az = l.ankle[2] + fz; ay += (d.sx * ax + d.sz * az) * (1 - loose)
    if (loose > 0.01) { turnBy(q, body, ax - l.hip[0], ay - l.hip[1], az - l.hip[2]); ax += (hx + _v[0] - ax) * loose; ay += (hy + _v[1] - ay) * loose; az += (hz + _v[2] - az) * loose }
    let dx = ax - hx, dy = ay - hy, dz = az - hz; const D = Math.hypot(dx, dy, dz) || 1e-5, full = g.l1 + g.l2, st = Math.max(1, D / (full * 0.995)), l1 = g.l1 * st, l2 = g.l2 * st, ca = clamp((l1 * l1 + D * D - l2 * l2) / (2 * l1 * D), -1, 1), sa = Math.sqrt(1 - ca * ca); dx /= D; dy /= D; dz /= D
    // The knee points ahead or back, or up and out for crawlers.
    let kx = bug ? l.ankle[0] - l.hip[0] : l.side * 0.12, ky = bug ? 0.5 : 0, kz = bug ? l.ankle[2] - l.hip[2] : l.bend; const dot = kx * dx + ky * dy + kz * dz; kx -= dx * dot; ky -= dy * dot; kz -= dz * dot; const kl = Math.hypot(kx, ky, kz) || 1; kx /= kl; ky /= kl; kz /= kl
    const nx = hx + dx * l1 * ca + kx * l1 * sa, ny = hy + dy * l1 * ca + ky * l1 * sa, nz = hz + dz * l1 * ca + kz * l1 * sa, low = l.low * 3, ft = l.foot * 3
    from(q, l.up, g.d1, (nx - hx) / l1, (ny - hy) / l1, (nz - hz) / l1); from(q, l.low, g.d2, (ax - nx) / l2, (ay - ny) / l2, (az - nz) / l2); p[low] = nx; p[low + 1] = ny; p[low + 2] = nz; p[ft] = ax; p[ft + 1] = ay; p[ft + 2] = az
    this.sc[l.up] = this.sc[l.low] = st; yxz(q, l.foot, toe + d.sz * -0.8 * (1 - loose), 0, d.sx * 0.8 * (1 - loose)); if (loose > 0.3) { mul(_t, 0, q, body, q, l.foot); q.set(_t.subarray(0, 4), l.foot * 4) }
  }

  /** Ears, tails and feelers: they want to be where the move puts them, and get there a little late. */
  private loose(i: number, dt: number, d: Drive, wake: boolean) {
    const at = this.segAt.get(i)!, g = this.segs[at], ch = g.chain, { q, p, lq, sp } = this, c = this.c, rig = this.rig, a = rig.parent[i], t = this.time, sd = ch.side, k = g.k; let rx = 0, ry = 0, rz = 0
    if (ch.what === 'ear') { const e = clamp(c[E], -1.2, 1.2), droop = !!ch.hang; rz = (ch.hang?.[k] ?? 0) + sd * (droop ? e * 0.5 : e < 0 ? e * 0.55 : e * 0.16); rx = droop ? 0 : e < 0 ? e * 0.5 : e * 0.08; if (this.look0.ears === 'elephant') { rz = 0; rx = 0; ry = sd * (Math.sin(t * 1.7 + k) * 0.16 - e * 0.3) } }
    else if (ch.what === 'tail') { const T0 = clamp(c[T], -1.2, 1.4); rx = T0 * (k ? 0.22 : 0.5) + (ch.curl?.[k] ?? 0); ry = clamp(c[TW], -1, 1) * (0.32 + k * 0.1) + Math.sin(t * 2.2 - k * 0.8) * 0.05 * (1 + k) }
    else if (ch.what === 'fin') ry = Math.sin(t * 4.2 + d.phase * TAU - 0.9 - k * 0.9) * (0.28 + 0.2 * this.go) * (1 + k * 0.4)
    else if (ch.what === 'tentacle') { const w = t * 1.8 + d.phase * TAU * this.go + Math.atan2(ch.tip[0], ch.tip[2]) * 2, amp = 0.09 + 0.14 * this.go, l = Math.hypot(ch.tip[0], ch.tip[2]) || 1, u = Math.sin(w - k * 0.9) * amp - c[S] * 0.5; rx = -ch.tip[2] / l * u; rz = ch.tip[0] / l * u; ry = Math.sin(w * 0.6 + k) * amp * 0.6 }
    else if (ch.what === 'trunk') { rx = -Math.sin(t * 1.1 - k * 0.7) * 0.08 - c[M] * (0.35 + k * 0.25); rz = Math.sin(t * 0.8 - k * 0.6) * 0.07 }
    yxz(lq, i, rx, ry, rz); mul(q, i, q, a, lq, i)
    // The tip lives in the world; the body pulls it along.
    turnBy(q, i, g.dir[0], g.dir[1], g.dir[2]); const b = i * 3, s = at * 6, len = g.len, wx = _v[0], wy = _v[1], wz = _v[2]; const P0 = this.world(p[b], p[b + 1], p[b + 2], d, true), px = P0[0], py = P0[1], pz = P0[2], D = this.world(wx, wy, wz, d, false), ex = D[0], ey = D[1], ez = D[2]
    const gx = px + ex * len, gy = py + ey * len, gz = pz + ez * len
    if (wake) { sp[s] = gx; sp[s + 1] = gy; sp[s + 2] = gz; sp[s + 3] = sp[s + 4] = sp[s + 5] = 0; return }
    const stiff = 520 - 430 * ch.soft - k * 30 * ch.soft, damp = 2 * 0.34 * Math.sqrt(stiff), m = Math.min(4, Math.ceil(dt / 0.012)), h = dt / m
    // Carried along by most of the body's own speed, so running does not pin everything back.
    for (let j = 0; j < m; j++) { sp[s + 3] += ((gx - sp[s]) * stiff - sp[s + 3] * damp) * h; sp[s + 4] += ((gy - sp[s + 1]) * stiff - sp[s + 4] * damp - ch.heavy * 9) * h; sp[s + 5] += ((gz - sp[s + 2]) * stiff - sp[s + 5] * damp) * h; sp[s] += sp[s + 3] * h; sp[s + 1] += sp[s + 4] * h; sp[s + 2] += sp[s + 5] * h }
    let vx = sp[s] - px, vy = sp[s + 1] - py, vz = sp[s + 2] - pz; const l = Math.hypot(vx, vy, vz) || 1; vx /= l; vy /= l; vz /= l; const cos = vx * ex + vy * ey + vz * ez, max = 0.45 + 0.5 * ch.soft
    if (cos < Math.cos(max)) { const f = Math.tan(max), ox = vx - ex * cos, oy = vy - ey * cos, oz = vz - ez * cos, ol = Math.hypot(ox, oy, oz) || 1; vx = ex + ox / ol * f; vy = ey + oy / ol * f; vz = ez + oz / ol * f; const r = Math.hypot(vx, vy, vz); vx /= r; vy /= r; vz /= r }
    sp[s] = px + vx * len; sp[s + 1] = py + vy * len; sp[s + 2] = pz + vz * len
    const V = this.local(vx, vy, vz, d); between(_t, 0, wx, wy, wz, V[0], V[1], V[2]); mul(_t, 1, _t, 0, q, i); q[i * 4] = _t[4]; q[i * 4 + 1] = _t[5]; q[i * 4 + 2] = _t[6]; q[i * 4 + 3] = _t[7]
  }
  /** From the creature's space to the world's, in body lengths. */
  private world(x: number, y: number, z: number, d: Drive, place: boolean): number[] {
    const o = this.root; _t[8] = o.qx; _t[9] = o.qy; _t[10] = o.qz; _t[11] = o.qw; turnBy(_t, 2, x * (place ? o.sx : 1), y * (place ? o.sy : 1), z * (place ? o.sz : 1)); let a = _v[0], b = _v[1], c = _v[2]; if (place) { a += o.x; b += o.y; c += o.z }
    const s = Math.sin(d.yaw), k = Math.cos(d.yaw), w = _w[place ? 0 : 1]; w[0] = a * k + c * s; w[1] = b; w[2] = c * k - a * s; if (place) { w[0] += d.px / d.unit; w[1] += d.py / d.unit; w[2] += d.pz / d.unit } return w
  }
  private local(x: number, y: number, z: number, d: Drive): number[] { const s = Math.sin(d.yaw), k = Math.cos(d.yaw), o = this.root, w = _w[2]; _t[8] = -o.qx; _t[9] = -o.qy; _t[10] = -o.qz; _t[11] = o.qw; turnBy(_t, 2, x * k - z * s, y, z * k + x * s); w[0] = _v[0]; w[1] = _v[1]; w[2] = _v[2]; return w }

  /** Bones as rows of the picture's data. */
  private write() { this.out ??= new Float32Array(this.rig.at.length * 12); const { q, p, rest, sc, out } = this, n = this.rig.at.length
    for (let i = 0; i < n; i++) {
      const j = i * 4, x = q[j], y = q[j + 1], z = q[j + 2], w = q[j + 3]; let a = 1 - 2 * (y * y + z * z), b = 2 * (x * y - w * z), c = 2 * (x * z + w * y), d = 2 * (x * y + w * z), e = 1 - 2 * (x * x + z * z), f = 2 * (y * z - w * x), g = 2 * (x * z - w * y), h = 2 * (y * z + w * x), k = 1 - 2 * (x * x + y * y)
      const s = sc[i]
      if (s !== 1) { const li = this.kind[i] === LEG ? i : this.kind[i] === HELD ? i : -1; if (li >= 0) { const D = this.along(i); if (D) { const u = (a * D[0] + b * D[1] + c * D[2]) * (s - 1), v = (d * D[0] + e * D[1] + f * D[2]) * (s - 1), t = (g * D[0] + h * D[1] + k * D[2]) * (s - 1); a += u * D[0]; b += u * D[1]; c += u * D[2]; d += v * D[0]; e += v * D[1]; f += v * D[2]; g += t * D[0]; h += t * D[1]; k += t * D[2] } } else { a *= s; b *= s; c *= s; d *= s; e *= s; f *= s; g *= s; h *= s; k *= s } }
      const r = i * 3, X = rest[r], Y = rest[r + 1], Z = rest[r + 2], o = i * 12; out[o] = a; out[o + 1] = b; out[o + 2] = c; out[o + 3] = p[r] - a * X - b * Y - c * Z; out[o + 4] = d; out[o + 5] = e; out[o + 6] = f; out[o + 7] = p[r + 1] - d * X - e * Y - f * Z; out[o + 8] = g; out[o + 9] = h; out[o + 10] = k; out[o + 11] = p[r + 2] - g * X - h * Y - k * Z
    }
  }
  /** Skinning rows, ready to copy. */ out!: Float32Array
  private dirs = new Map<number, [number, number, number]>()
  private along(i: number) { if (!this.dirs.size) this.rig.legs.forEach((l, k) => { this.dirs.set(l.up, this.legGeo[k].d1); this.dirs.set(l.low, this.legGeo[k].d2) }); return this.dirs.get(i) }
  /** The face, as the painter wants it. */
  readonly paint = { look: [0, 0, 1, 1], lids: [0, 0, 1, 0], open: 0, smile: 1, blush: 0 }
  private show(eyes: number) {
    const c = this.c, f = this.f, o = this.paint, t = this.time, talk = this.talking <= 0 ? 0 : this.level ? this.level() * 0.85 : clamp(0.35 + 0.65 * Math.sin(t * 23) * Math.sin(t * 9.1 + 1)) * 0.75
    this.mouth += (clamp(c[M] + f.m + talk, 0, 1.1) - this.mouth) * 0.55; o.open = this.mouth; o.smile = clamp(0.75 + c[SM] + f.sm, -1.2, 1.25) * (1 - 0.25 * this.mouth)
    const lid = 1 - Math.max(0, this.look0.lids), blink = this.blink < 1 ? Math.abs(this.blink * 2 - 1) : 1, open = clamp(1 + c[EO] + f.eo, 0, 1.12) * lid * blink; o.look[0] = this.look.x; o.look[1] = this.look.y; o.look[2] = open; o.look[3] = open * (1 - f.wink)
    o.lids[0] = clamp(c[ET] + f.et + (this.look0.lids < 0 ? -this.look0.lids : 0), -1.3, 1.3); o.lids[1] = clamp(c[ES] + f.es); o.lids[2] = clamp(1 + c[PU] + f.pu, 0.3, 1.4); o.lids[3] = Math.max(0, eyes); o.blush = f.blush
  }
  /** Copies the pose into the creature's row. */
  send(data: Float32Array, row: number) { data.set(this.out, (row * WIDTH + PARAMS) * 4); const o = this.paint, a = row * WIDTH * 4; data.set(o.look, a + SLOT.look * 4); data.set(o.lids, a + SLOT.lids * 4); data[a + SLOT.jaw * 4] = o.open; data[a + SLOT.jaw * 4 + 1] = o.smile }
}

// ---- turning things, on flat arrays ----
const _q = new Float32Array(4), _v = new Float32Array(3), _t = new Float32Array(16), _w = [[0, 0, 0], [0, 0, 0], [0, 0, 0]]
/** Turn by roll, then pitch, then yaw. */
function yxz(o: Float32Array, i: number, x: number, y: number, z: number) { const a = Math.cos(x / 2), b = Math.cos(y / 2), c = Math.cos(z / 2), d = Math.sin(x / 2), e = Math.sin(y / 2), f = Math.sin(z / 2); i *= 4; o[i] = d * b * c + a * e * f; o[i + 1] = a * e * c - d * b * f; o[i + 2] = a * b * f - d * e * c; o[i + 3] = a * b * c + d * e * f }
/** Turn by roll, then yaw, then pitch: for arms, which are raised first and swung after. */
function xyz(o: Float32Array, i: number, x: number, y: number, z: number) { const a = Math.cos(x / 2), b = Math.cos(y / 2), c = Math.cos(z / 2), d = Math.sin(x / 2), e = Math.sin(y / 2), f = Math.sin(z / 2); i *= 4; o[i] = d * b * c + a * e * f; o[i + 1] = a * e * c - d * b * f; o[i + 2] = a * b * f + d * e * c; o[i + 3] = a * b * c - d * e * f }
function mul(o: Float32Array, i: number, a: Float32Array, j: number, b: Float32Array, k: number) { i *= 4; j *= 4; k *= 4; const x = a[j], y = a[j + 1], z = a[j + 2], w = a[j + 3], X = b[k], Y = b[k + 1], Z = b[k + 2], W = b[k + 3]; o[i] = w * X + x * W + y * Z - z * Y; o[i + 1] = w * Y - x * Z + y * W + z * X; o[i + 2] = w * Z + x * Y - y * X + z * W; o[i + 3] = w * W - x * X - y * Y - z * Z }
/** Turns (x, y, z) by quaternion i of a; the result is in _v. */
function turnBy(a: Float32Array, i: number, x: number, y: number, z: number) { i *= 4; const X = a[i], Y = a[i + 1], Z = a[i + 2], W = a[i + 3], u = 2 * (Y * z - Z * y), v = 2 * (Z * x - X * z), w = 2 * (X * y - Y * x); _v[0] = x + W * u + Y * w - Z * v; _v[1] = y + W * v + Z * u - X * w; _v[2] = z + W * w + X * v - Y * u }
/** The shortest turn from one direction to another. */
function between(o: Float32Array, i: number, a: number, b: number, c: number, x: number, y: number, z: number) { i *= 4; const w = 1 + a * x + b * y + c * z; if (w < 1e-4) { o[i] = 1; o[i + 1] = o[i + 2] = o[i + 3] = 0; return } const p = b * z - c * y, q = c * x - a * z, r = a * y - b * x, l = 1 / Math.sqrt(p * p + q * q + r * r + w * w); o[i] = p * l; o[i + 1] = q * l; o[i + 2] = r * l; o[i + 3] = w * l }
const from = (o: Float32Array, i: number, d: [number, number, number], x: number, y: number, z: number) => between(o, i, d[0], d[1], d[2], x, y, z)
