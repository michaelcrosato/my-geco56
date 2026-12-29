// A blow as it is seen. A recording knows neither for whom it is meant, nor when the game says that it lands, nor how long the blade is. So it is read once for
// what he strikes with: when he has drawn back furthest, when the blow is spent, which limb strikes and where that goes. Then he draws back and waits as long as
// the game does, strikes in a moment, and meets the skin of the other one just as it lands, there the blade stays for a moment, and goes on or springs back.
// His feet take one step each into the stance that he strikes from, and his weight goes with them.
import { Quaternion, Vector3, type Mesh, type Object3D } from 'three'
import { clamp, lerp, smooth } from '../../core/math'
import type { Entity } from '../../core/entity'
import type { Character } from '../character'
import type { Table } from './clips'
import { after, type Cue, type Jolt } from './cue'
import type { V3 } from './move'
import { B, type Build, norm, PARTS, Pose, sample, sampleHip } from './pose'
import type { Stroke } from './strokes'

/** Where his feet go in a blow, one that he strikes or one that meets him: when the left and the right one leave their places and when they come down, in seconds from its beginning, and where, in the world. */
export interface Footing {
  /** Which blow it is. */ of?: unknown; /** Seconds into it. */ t: number; /** He comes back from it: from here on they step after him as they do when he stands. */ done: boolean; readonly from: [number, number]; readonly till: [number, number]
  /** Their places; or how far each goes on from where the pose has it. */ readonly at?: readonly [V3, V3]; readonly on?: V3
}
/** What a recording says of a blow, in its own seconds and in the metres of this body. */
interface Read {
  /** Drawn back furthest, meant to land, spent. */ wound: number; hit: number; spent: number
  /** What strikes: 0, 1 the left or the right hand, 2, 3 a foot. */ limb: number
  /** Both ends of what strikes at each look, six numbers; and the balls of his feet, two for each, left and right. */ ends: Float32Array; feet: Float32Array; n: number
}
/** Looks at a recording in a second. */ const LOOKS = 60
/** Of a blade, from the hand on: the part that he strikes with. */ const EDGE = [0.5, 0.92]
/** Metres that hand or foot are led off their way at most, for somebody 1.78 m tall. */ const MOST = 0.34
/** Metres a second that a lunge has at its end at most. */ const DRIVE = 4.8
/** How much quicker than recorded a blow is shown while he draws back, strikes and comes back from it. */ const PACE = [1.6, 1.1, 1.2]
/** Seconds for which a blade stays in what it has met, by the weight of the blow; and those in which it springs back from a shield. */ const STICKS = [0.045, 0.09], SPRINGS = 0.12
/** Seconds that a blow takes at least to die away behind what it was meant for. */ const GOES = 0.13
/** How low his hips go at most while he draws back and strikes, as a share of how high they are when he stands. */ const LOW = 0.76
const reads = new Map<string, Read>(), ALL = [...PARTS.legs, ...PARTS.trunk, ...PARTS.head, ...PARTS.armL, ...PARTS.armR], WRISTS = [B.handL, B.handR, B.footL, B.footR]
const _v = new Vector3(), _w = new Vector3(), _q = new Quaternion(), _s = new Vector3()
const flat = (x: number, z: number) => Math.sqrt(x * x + z * z)

export class Steel {
  private pose?: Pose; private tool?: Object3D; /** The far end of what is in his right hand, seen from the bone. */ private readonly tip = new Vector3(); private long = 0
  private o?: Stroke; private table?: Table; private R!: Read
  /** Seconds of the recording at which it begins and at which the blade is on him; and seconds of the blow at which he strikes. */ private first = 0; private meets = 0; private strikes = 0; private sure = false
  /** By how much hand or foot is led so that it meets him there, in the model. */ private readonly lead = new Vector3()
  readonly footing: Footing & { at: readonly [V3, V3] } = { t: 0, done: false, from: [0, 0], till: [0, 0], at: [{ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }] }
  /** Shares of the recording a second, at the moment that at() was asked for. */ rate = 0
  /** He is on his way back from it, and not where the recording would be. */ back = false
  constructor(private readonly who: Character, private readonly body: Build) {}
  /** What strikes: see Read.limb. */ get limb() { return this.R.limb }
  /** Seconds in which he comes to it from whatever he did before. */ get joins() { return clamp(0.9 * this.strikes, 0.06, 0.16) }

  /** A blow begins, or goes on. */
  takes(T: Table, o: Stroke, q: Cue, t: number) {
    if (o !== this.o || T !== this.table) {
      this.o = o; this.table = T; this.weighs(); const R = this.R = this.read(T), { lands } = o; this.sure = false; this.finds(q)
      // Where the game leaves him the time he strikes no quicker than somebody did it.
      const own = this.meets - R.wound; this.strikes = lands - Math.min(clamp(lands - R.wound, own / PACE[1], own / 0.8), 0.6 * lands); this.first = Math.max(0, R.wound - PACE[0] * this.strikes); this.steps(q)
    } else if (!this.sure && t >= this.strikes) { this.sure = true; this.finds(q) }
    this.footing.t = t; if (!o.to && t < o.lands) this.stands(q)
  }
  /** How far through the recording he is so many seconds into the blow, 0..1. */
  at(t: number): number {
    const { R, first, meets, strikes, table } = this, { lands, ends, met, stopped } = this.o!, dur = table!.dur; let x: number, v: number; this.back = false
    if (t < strikes) {
      // Drawn back he waits, and still draws back a little.
      const long = Math.min(strikes, 2.2 * (R.wound - first) + 0.02), s = clamp(t / long), e = 1 - (1 - s) ** 1.7; x = first + (R.wound - first) * e; v = s < 1 ? (R.wound - first) * 1.7 * (1 - s) ** 0.7 / long : 0
    } else if (t < lands) { const s = (t - strikes) / (lands - strikes); x = R.wound + (meets - R.wound) * s ** 1.25; v = (meets - R.wound) * 1.25 * s ** 0.25 / (lands - strikes) }
    else {
      let u = t - lands; const sticks = met ? stopped ? SPRINGS : lerp(STICKS[0], STICKS[1], smooth(0.3, 0.6, lands)) : 0
      if (u < sticks) { const s = u / sticks; if (stopped) { const far = 0.4 * (meets - R.wound); x = meets - far * (1 - (1 - s) ** 2); v = -2 * far * (1 - s) / sticks } else { x = meets + 0.008 * s; v = 0.008 / sticks } }
      else {
        // The rest of it goes by at its own pace; then he comes back, in the time that is left.
        u -= sticks; const from = meets + (met && !stopped ? 0.008 : 0), through = Math.max(GOES, (R.spent - from) / (R.limb > 1 ? 1.5 * PACE[1] /* a leg does not hang in the air */ : PACE[1])), left = Math.max(0.1, ends - lands - sticks - through)
        this.back = !!stopped
        if (stopped) { x = R.spent + (dur - R.spent) * clamp(u / (left + through)); v = (dur - R.spent) / (left + through) }
        else if (u < through) { const s = u / through; x = from + (R.spent - from) * (1.5 * s - 0.5 * s * s); v = (R.spent - from) * (1.5 - s) / through }
        else { x = R.spent + (dur - R.spent) * clamp((u - through) / left); v = (dur - R.spent) / left }
      }
    }
    this.footing.done = t > lands + 0.1 && x > lerp(R.spent, dur, 0.4); this.rate = x < dur ? v / dur : 0; return clamp(x / dur)
  }
  /** Metres that he is drawn behind the place where the rules have him: they send him off at once and evenly, but nobody drives forward before he has drawn back. */
  lag(q: Cue, t: number): number {
    const { lands, to } = this.o!, { go } = this; if (!to || go < 0.06 || t >= lands) return 0
    const gone = go - flat(to.x - q.pos.x, to.z - q.pos.z), e = clamp(DRIVE * lands / go, 1.15, this.R.limb > 1 ? 1.3 /* he goes on the other foot, and that stands already */ : 3); return clamp(gone - go * (t / lands) ** e, 0, 0.45 * go)
  }
  private go = 0
  /** Metres that his hips stay higher than recorded: whoever kneels down to draw back comes too late. */
  lifts(y: number, t: number) { const { hip } = this.body.size, { lands } = this.o!; return Math.max(0, LOW * hip - y) * 0.8 * (1 - smooth(lands, lands + 0.12, t)) * smooth(0, 0.06, t) }
  /** Writes by how much what strikes goes elsewhere in this picture, in the model. */
  leads(out: Vector3, t: number) { const { lands, free } = this.o!, { strikes } = this; return out.copy(this.lead).multiplyScalar(t < lands ? smooth(strikes - 0.5 * (lands - strikes), lands, t) : 1 - smooth(lands + 0.07, Math.max(free, lands + 0.2), t)) }

  /** The moment at which it is on him, and what it lacks to that: he stands where the lunge takes him by then, and the other one goes on as he does. */
  private finds(q: Cue) {
    const { R, o } = this, foe = o!.foe, { lead } = this; lead.set(0, 0, 0); this.meets = R.hit; if (!foe) return
    const { to = q.pos } = o!, s = this.who.pivot.getWorldScale(_s).x || 1, wide = girth(foe) / s, tall = (foe as Entity & { height?: number }).height ?? 1, a = q.yaw, X = foe.pos.x - to.x, Z = foe.pos.z - to.z, x = (X * Math.cos(a) - Z * Math.sin(a)) / s, z = (X * Math.sin(a) + Z * Math.cos(a)) / s, low = (foe.pos.y - to.y) / s, high = low + 0.93 * tall / s
    let best = Infinity, bx = 0, by = 0, bz = 0; const { ends } = R, last = Math.min(R.n - 1.001, (R.hit + 0.08) * LOOKS), blade = this.long > 0 && R.limb === 1
    // First how near it comes, then the first moment at which it is hardly further off than that: a leg stays stretched out for a while.
    for (let round = 0; round < 2; round++) for (let i = R.wound * LOOKS; i <= last; i += 0.25) {
      const k = Math.floor(i), f = i - k, at = (j: number) => lerp(ends[k * 6 + j], ends[k * 6 + 6 + j], f), ax = at(0), ay = at(1), az = at(2), dx = at(3) - ax, dy = at(4) - ay, dz = at(5) - az
      // Of what strikes the place that is nearest to the middle of him.
      const u = blade ? clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), EDGE[0], EDGE[1]) : 1, px = ax + dx * u, py = ay + dy * u, pz = az + dz * u
      const d = Math.max(0, flat(px - x, pz - z) - wide) + Math.max(0, py - high) + Math.max(0, low + 0.1 - py); if (!round) best = Math.min(best, d); else if (d < best + 0.03) { this.meets = i / LOOKS; bx = px; by = py; bz = pz; break }
    }
    const d = flat(bx - x, bz - z) || 1, off = wide / d; lead.set(d > wide ? (x - bx) * (1 - off) : 0, clamp(by, low + 0.1, Math.max(low + 0.1, high)) - by, d > wide ? (z - bz) * (1 - off) : 0).clampLength(0, MOST * this.body.size.hip / 0.932)
  }
  /** One step for each foot, from where it is to where the recording has it as the blow lands. The one that goes further forward comes down with the blow, the other one before that or after. */
  private steps(q: Cue) {
    const { R, o, footing: F } = this, { lands, to = q.pos, free } = o!, i = this.stands(q); this.go = flat(to.x - q.pos.x, to.z - q.pos.z); F.of = o
    const ahead = R.feet[i + 1] > R.feet[i + 3] ? 0 : 1, long = clamp(0.62 * lands, 0.1, 0.22)
    F.from[ahead] = lands - 0.012 - long; F.till[ahead] = lands - 0.012; F.from[1 - ahead] = lands - 0.03; F.till[1 - ahead] = Math.min(free, lands + 0.14)
    // Who kicks goes there on the other foot, before the one that strikes leaves the ground.
    if (R.limb > 1) { const kicks = R.limb - 2, till = Math.max(0.12, this.strikes + 0.02, 0.5 * lands); F.from[kicks] = F.till[kicks] = Infinity; F.till[1 - kicks] = till; F.from[1 - kicks] = Math.max(0, till - 0.2) }
  }

  /** Where both feet are when the blow lands. */
  private stands(q: Cue) {
    const { R, footing: F } = this, { to, lands } = this.o!, left = to ? 0 : Math.max(0, lands - F.t) + 0.06 /* it carries him on a little beyond that */, X = to?.x ?? q.pos.x + q.vel.x * left, Z = to?.z ?? q.pos.z + q.vel.z * left, s = this.who.pivot.getWorldScale(_s).x || 1, i = Math.min(R.n - 1, Math.round(this.meets * LOOKS)) * 4, sin = Math.sin(q.yaw), cos = Math.cos(q.yaw)
    for (let f = 0; f < 2; f++) { const x = R.feet[i + f * 2] * s, z = R.feet[i + f * 2 + 1] * s, at = F.at[f]; at.x = X + x * cos + z * sin; at.y = q.pos.y; at.z = Z - x * sin + z * cos } return i
  }

  // ---- the recording ----
  /** How long what he holds is. */
  private weighs() {
    const { who, tip } = this, tool = who.holding('right'); if (tool === this.tool) return; this.tool = tool; this.long = 0; tip.set(0, 0, 0); const bone = who.anim.bones[who.rig.bones.handR]; if (!tool || !bone) return
    bone.updateWorldMatrix(true, true); const k = who.pivot.getWorldScale(_s).x; bone.getWorldQuaternion(_q).invert(); bone.getWorldPosition(_w)
    tool.traverse((o) => { const P = (o as Mesh).geometry?.attributes.position; if (P) for (let i = 0; i < P.count; i++) { _v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld).sub(_w).applyQuaternion(_q).divideScalar(k); const l = _v.length(); if (l > this.long) { this.long = l; tip.copy(_v) } } })
  }
  private read(T: Table): Read {
    const key = `${T.name}|${this.body.kind}|${this.tool ? this.tool.name + this.long.toFixed(2) : ''}`, known = reads.get(key); if (known) return known
    const { body, tip } = this, p = this.pose ??= new Pose(body), n = Math.ceil(T.dur * LOOKS) + 1, all = [0, 1, 2, 3].map(() => new Float32Array(n * 6)), feet = new Float32Array(n * 4), { P } = p
    for (let i = 0; i < n; i++) {
      const x = Math.min(1, i / LOOKS / T.dur); sample(T, x, 1, p.q, ALL, true); norm(p.q, ALL); sampleHip(T, x, body.unit, p.hip, true); p.stand()
      for (let l = 0; l < 4; l++) {
        const o = all[l], a = WRISTS[l] * 3; for (let j = 0; j < 3; j++) o[i * 6 + j] = P[a + j]
        // A fist ends at its knuckles, a foot at its ball.
        if (l > 1) _v.fromArray(P, a + 3); else { body.turned(p, WRISTS[l], _q); if (l && this.long) _v.copy(tip).applyQuaternion(_q); else { const e = a - 3; _v.set(P[a] - P[e], P[a + 1] - P[e + 1], P[a + 2] - P[e + 2]).setLength(0.055 * body.hip.y) } _v.add(_w.fromArray(P, a)) } _v.toArray(o, i * 6 + 3)
      }
      feet[i * 4] = P[B.toeL * 3]; feet[i * 4 + 1] = P[B.toeL * 3 + 2]; feet[i * 4 + 2] = P[B.toeR * 3]; feet[i * 4 + 3] = P[B.toeR * 3 + 2]
    }
    const hit = T.hit ?? 0.4 * T.dur, h = clamp(Math.round(hit * LOOKS), 1, n - 2), speed = (o: Float32Array, i: number, j: number) => { const a = i * 6 + j, b = a - 6; return Math.hypot(o[a] - o[b], o[a + 1] - o[b + 1], o[a + 2] - o[b + 2]) * LOOKS }
    // What is quickest around that moment strikes: a foot only if it is up in the air.
    let limb = 1, most = 0; for (let l = 0; l < 4; l++) { let v = 0, high = 0; for (let i = Math.max(1, h - 9); i <= Math.min(n - 1, h + 2); i++) { v = Math.max(v, speed(all[l], i, 0)); high = Math.max(high, all[l][i * 6 + 1]) } if (l > 1 && high < 0.4 * body.hip.y) continue; if (l === 1 && this.long) v *= 1.6; if (v > most) { most = v; limb = l } }
    const ends = all[limb], v = (i: number) => speed(ends, i, 3); let top = h, i: number
    // A kick lands as soon as the leg is stretched out ahead of him, all else where it is quickest.
    if (limb > 1) { let far = 0; for (i = 1; i < Math.min(n, h + 4); i++) far = Math.max(far, ends[i * 6 + 5]); for (top = 1; top < h && ends[top * 6 + 5] < 0.96 * far;) top++ } else for (i = Math.max(1, h - 14); i <= Math.min(n - 1, h + 3); i++) if (v(i) > v(top)) top = i
    let peak = v(top); if (limb > 1) for (i = Math.max(1, top - 8); i < top; i++) peak = Math.max(peak, v(i)); let wound = top, slow = Infinity; for (i = limb > 1 ? top - 3 : top; i > Math.max(1, top - (limb > 1 ? 17 : 30)); i--) { if (v(i) < slow) { slow = v(i); wound = i } if (slow < 0.12 * peak || slow < 0.4 * peak && v(i) > 1.6 * slow) break }
    let spent = Math.max(top, limb > 1 ? 0 : h) + 1; while (spent < n - 1 && v(spent) > 0.16 * peak && spent < h + 24) spent++
    const lands = limb > 1 ? top / LOOKS : clamp(hit, top / LOOKS, top / LOOKS + 0.06), R: Read = { wound: Math.min(wound - 0.5, top - 1) / LOOKS, hit: lands, spent: Math.min(T.dur, Math.max(lands + 0.03, spent / LOOKS)), limb, ends, feet, n }; reads.set(key, R); return R
  }
}
/** Who is hit and thrown a little catches himself: the foot that is nearer to where he goes sets out at once, the other one follows it, and both stand where he comes to a stop. */
export class Reels {
  readonly footing: Footing & { on: V3 } = { t: 0, done: false, from: [0, 0], till: [0, 0], on: { x: 0, y: 0, z: 0 } }
  private heard = -1; private t = Infinity
  /** Does he, in this picture? A blow that he strikes himself, a run of his own and a fall go on. */
  takes(now: Cue, dt: number, feet: (side: 0 | 1) => V3): boolean {
    const { footing: F } = this, { vel: v } = now; let hit: Jolt | undefined; if (this.heard < 0) for (const j of now.jolts) this.heard = Math.max(this.heard, j.n); for (let j; (j = after(now, this.heard)); this.heard = j.n) if (j.kind === 'hit' && flat(v.x, v.z) > 1.5) hit = j
    this.t += dt; if (hit) { this.t = 0; F.of = hit.n; const l = feet(0), r = feet(1), first = (l.x - r.x) * v.x + (l.z - r.z) * v.z > 0 ? 0 : 1; F.from[first] = 0.01; F.till[first] = 0.16; F.from[1 - first] = 0.13; F.till[1 - first] = 0.31 }
    if (this.t > REELS || now.asked > 0.4 || now.body.name !== 'go' && now.body.name !== 'fall' || v.y < -4) { this.t = Infinity; return false }
    F.t = this.t; F.done = this.t > 0.34; F.on.x = v.x * STOPS; F.on.z = v.z * STOPS; return true
  }
}
/** Seconds for which his feet do that, and in how many he would be at a stop at the speed that he has. */ const REELS = 0.5, STOPS = 0.09
/** Metres from the middle of somebody to his skin, where a blade meets it: his body is slimmer than the room he takes. */
function girth(e: Entity) { const x = e as Entity & { radius?: number; half?: V3; actor?: boolean }; return x.actor ? 0.52 * (x.radius ?? 0.35) : x.half ? Math.min(x.half.x, x.half.z) : 0.5 * (x.radius ?? 0.4) }
