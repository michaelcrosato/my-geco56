// Plays skeleton animation from tables instead of three's mixer: about five times faster, with exact blending,
// body masks and matching footsteps. Clips are sampled once per skeleton family at 30 frames a second.
import { AnimationClip, Object3D, Quaternion, Vector3, SkinnedMesh, Bone } from 'three'
import type { Game } from '../game'
import { clamp } from '../core/math'

const FPS = 30, _v = new Vector3(), _q = new Quaternion(), _a = new Quaternion()
export interface Baked { name: string; dur: number; loop: boolean; frames: number; /** per frame, per bone: x y z w */ q: Float32Array; has: Uint8Array; /** hips and other moving joints */ p: { bone: number; data: Float32Array }[]; hit?: number; speed: number; phase: number; /** expression that goes with it */ face?: string }

/** One skeleton family: its bones in order, resting pose, and the clips made for it. */
export class Rig {
  readonly names: string[]; readonly index = new Map<string, number>(); readonly parent: Int16Array; readonly restQ: Float32Array; readonly restP: Float32Array
  readonly baked = new Map<string, Baked>(); readonly upper: Float32Array; readonly bones: Record<string, number> = {}; readonly hipHeight: number
  /** @internal How what carries the first bone is turned and where it is, for models whose skeleton hangs on something that is no bone. */ readonly baseQ = new Quaternion(); readonly baseP = new Vector3()
  constructor(readonly id: string, root: Object3D, readonly info: any) {
    const list: Object3D[] = []; root.traverse((o) => { if ((o as Bone).isBone) list.push(o) })
    this.names = list.map((b) => b.name); this.names.forEach((n, i) => this.index.set(n, i)); this.parent = new Int16Array(list.map((b) => b.parent ? list.indexOf(b.parent) : -1))
    this.restQ = new Float32Array(list.length * 4); this.restP = new Float32Array(list.length * 3); list.forEach((b, i) => { b.quaternion.toArray(this.restQ, i * 4); b.position.toArray(this.restP, i * 3) })
    const find = (...words: RegExp[]) => { for (const w of words) { const i = this.names.findIndex((n) => w.test(n)); if (i >= 0) return i } return -1 }
    const B = info?.bones ?? {}, at = (k: string, ...w: RegExp[]) => { this.bones[k] = B[k] !== undefined && this.index.has(B[k]) ? this.index.get(B[k])! : find(...w) }
    at('hips', /^hips$/i, /pelvis/i, /hip/i); at('spine', /^spine(_?0?1)?$/i, /spine/i, /abdomen/i, /torso/i); at('chest', /spine_03/i, /chest/i, /spine_02/i, /torso/i); at('neck', /neck/i); at('head', /^head$/i, /head/i)
    for (const [s, x] of [['L', '[._]?l(eft)?$'], ['R', '[._]?r(ight)?$']] as const) {
      at('hand' + s, new RegExp('^hand' + x, 'i'), new RegExp('(hand|palm|wrist)' + x, 'i')); at('foot' + s, new RegExp('^foot' + x, 'i'), new RegExp('foot' + x, 'i')); at('thigh' + s, new RegExp('(thigh|upperleg|upleg)' + x, 'i')); at('calf' + s, new RegExp('(calf|lowerleg|shin)' + x, 'i')); at('arm' + s, new RegExp('^upperarm' + x, 'i'), new RegExp('(upperarm|arm)' + x, 'i'))
    }
    // Everything from the lowest spine bone up counts as the upper body.
    this.upper = new Float32Array(list.length); const listed: string[] | undefined = info?.upper
    if (listed) for (const n of listed) { const i = this.index.get(n); if (i !== undefined) this.upper[i] = 1 }
    else for (let i = 0; i < list.length; i++) { let k = i; while (k >= 0) { if (k === this.bones.spine) { this.upper[i] = 1; break } k = this.parent[k] } }
    root.updateMatrixWorld(true); const holder = list[0]?.parent; if (holder && holder !== root) { const m = root.matrixWorld.clone().invert().multiply(holder.matrixWorld); m.decompose(this.baseP, this.baseQ, _v); this.baseP.divideScalar(_v.y || 1) }
    const hips = list[this.bones.hips]; this.hipHeight = hips ? hips.getWorldPosition(_v).y - root.getWorldPosition(new Vector3()).y : 1
  }
  /** Samples a clip into a table. */
  bake(clip: AnimationClip, meta: any = {}): Baked {
    const old = this.baked.get(clip.name); if (old) return old
    const n = this.names.length, frames = Math.max(2, Math.round(clip.duration * FPS) + 1), q = new Float32Array(frames * n * 4), has = new Uint8Array(n), p: Baked['p'] = []
    for (const t of clip.tracks) {
      const dot = t.name.lastIndexOf('.'), bone = this.index.get(t.name.slice(0, dot).replace(/^.*[/[]|\]$/g, '')), prop = t.name.slice(dot + 1); if (bone === undefined) continue
      const it = (t as any).createInterpolant()
      if (prop === 'quaternion') { has[bone] = 1; for (let f = 0; f < frames; f++) { const v = it.evaluate(Math.min(clip.duration, f / FPS)); _q.set(v[0], v[1], v[2], v[3]).normalize(); if (f) { _a.fromArray(q, ((f - 1) * n + bone) * 4); if (_a.dot(_q) < 0) _q.set(-_q.x, -_q.y, -_q.z, -_q.w) } _q.toArray(q, (f * n + bone) * 4) } }
      else if (prop === 'position') { const data = new Float32Array(frames * 3); let moves = 0; for (let f = 0; f < frames; f++) { const v = it.evaluate(Math.min(clip.duration, f / FPS)); data[f * 3] = v[0]; data[f * 3 + 1] = v[1]; data[f * 3 + 2] = v[2]; moves = Math.max(moves, Math.abs(v[0] - this.restP[bone * 3]) + Math.abs(v[1] - this.restP[bone * 3 + 1]) + Math.abs(v[2] - this.restP[bone * 3 + 2])) } if (moves > 1e-3) p.push({ bone, data }) }
    }
    const b: Baked = { name: clip.name, dur: clip.duration || 1e-3, loop: meta.loop ?? /idle|walk|run|sprint|loop|strafe|back|swim|fall|dance|sit_idle|aim/i.test(clip.name), frames, q, has, p, hit: meta.hit, speed: meta.speed ?? 0, phase: 0, face: meta.face }
    // Climbing over an edge is recorded with the way up in it; here the body goes there by itself, so the hips stay where they belong.
    if (/(ledge|climb)_up$/.test(clip.name) || meta.pinned) for (const x of p) if (x.bone === this.bones.hips) for (let f = 0; f < frames; f++) for (let j = 0; j < 3; j++) x.data[f * 3 + j] = this.restP[x.bone * 3 + j] * (j === 1 ? 0.9 : 1)
    this.study(b); this.baked.set(clip.name, b); return b
  }
  /** Finds where in the cycle the left foot is furthest forward, so that walking and running blend in step, and how fast the feet travel. */
  private study(b: Baked) {
    const L = this.bones.footL, R = this.bones.footR; if (L < 0 || R < 0 || !b.loop || !/walk|run|sprint|jog|strafe|back|sneak|crouch/i.test(b.name)) return
    let best = -Infinity, at = 0, prev: Vector3 | null = null, fast = 0; const foot = new Vector3(), other = new Vector3()
    for (let f = 0; f < b.frames; f++) { this.joint(b, f, L, foot); this.joint(b, f, R, other); const d = foot.z - other.z; if (d > best) { best = d; at = f } if (prev && foot.y <= other.y) fast = Math.max(fast, Math.hypot(foot.x - prev.x, foot.z - prev.z) * FPS); prev = foot.clone() }
    b.phase = at / (b.frames - 1); if (!b.speed) b.speed = fast * 0.85
  }
  private joint(b: Baked, f: number, bone: number, out: Vector3) {
    out.set(0, 0, 0); const n = this.names.length; let k = bone, first = true
    while (k >= 0) { const pt = b.p.find((x) => x.bone === k); if (!first) { b.has[k] ? _q.fromArray(b.q, (f * n + k) * 4) : _q.fromArray(this.restQ, k * 4); out.applyQuaternion(_q) } out.x += pt ? pt.data[f * 3] : this.restP[k * 3]; out.y += pt ? pt.data[f * 3 + 1] : this.restP[k * 3 + 1]; out.z += pt ? pt.data[f * 3 + 2] : this.restP[k * 3 + 2]; first = false; k = this.parent[k] }
    return out
  }
}
/** A move being played over the walking and running. */
export interface Action { clip: Baked; /** What play() was asked for. */ name?: string; t: number; speed: number; loop: boolean; upper: number; w: number; fadeIn: number; fadeOut: number; ending: boolean; hold: boolean; done?: () => void; marks: { t: number; fn: () => void; hit: boolean }[] }

/** Poses one character's bones each frame. */
export class Animator {
  readonly bones: Object3D[]
  /** Looping clips with weights, set by the walking logic. Weights add up to 1. */
  base: { clip: Baked; w: number }[] = []
  /** 0..1 through the walking cycle. */
  phase = 0
  private idleT = 0
  /** How fast loops run that do not follow the feet. Below 0 they run backwards. */ rate = 1
  readonly actions: Action[] = []
  /** Turns of single bones laid on top, for looking and leaning: bone index → quaternion in the bone's parent space. */
  readonly extra = new Map<number, Quaternion>()
  private q: Float32Array; private p: Float32Array; private touched: Uint8Array
  /** Ratio of this body's hip height to the skeleton family's. */
  scale = 1
  hipDrop = 0
  constructor(readonly rig: Rig, root: Object3D) {
    const by = new Map<string, Object3D>(); root.traverse((o) => { if ((o as Bone).isBone) by.set(o.name, o) })
    this.bones = rig.names.map((n) => by.get(n) ?? new Object3D()); const n = rig.names.length; this.q = new Float32Array(n * 4); this.p = new Float32Array(n * 3); this.touched = new Uint8Array(n)
    const h = this.bones[rig.bones.hips], o = rig.bones.hips * 3; this.scale = h ? h.position.length() / Math.hypot(rig.restP[o], rig.restP[o + 1], rig.restP[o + 2]) || 1 : 1; if (!isFinite(this.scale) || this.scale < 0.2 || this.scale > 5) this.scale = 1
    this.restP = new Float32Array(n * 3); this.bones.forEach((b, i) => b.position.toArray(this.restP, i * 3))
  }
  private restP: Float32Array
  play(a: Partial<Action> & { clip: Baked }): Action {
    const x: Action = { t: 0, speed: 1, loop: false, upper: 0, w: 0, fadeIn: 0.1, fadeOut: 0.16, ending: false, hold: false, marks: [], ...a }
    for (const o of this.actions) if (!o.ending && (x.upper < 0.5 || o.upper > 0.5)) { o.ending = true; o.fadeOut = Math.max(0.06, x.fadeIn) }
    this.actions.push(x); return x
  }
  stop(a?: Action, fade = 0.15) { for (const o of this.actions) if (!a || o === a) { o.ending = true; o.fadeOut = fade } }
  /** Moves time on. Runs in the step, because hits depend on it. */
  advance(dt: number, cycle: number) {
    this.phase = (this.phase + cycle * dt) % 1; if (this.phase < 0) this.phase += 1; this.idleT += dt * this.rate; if (this.idleT < 0) this.idleT += 3600
    for (let i = this.actions.length - 1; i >= 0; i--) {
      const a = this.actions[i], len = a.clip.dur; a.t += dt * a.speed
      for (const m of a.marks) if (!m.hit && a.t >= m.t && !a.ending) { m.hit = true; m.fn() }
      if (a.t >= len) { if (a.loop) { a.t %= len; for (const m of a.marks) m.hit = false } else if (a.hold) a.t = len - 1e-4; else a.ending = true }
      if (!a.loop && !a.hold && a.t > len - a.fadeOut * a.speed * 0.8) a.ending = true
      a.w = clamp(a.w + (a.ending ? -dt / Math.max(0.01, a.fadeOut) : dt / Math.max(0.01, a.fadeIn)))
      if (a.ending && a.done) { const d = a.done; a.done = undefined; d() }
      if (a.ending && a.w <= 0) this.actions.splice(i, 1)
    }
  }
  private sample(c: Baked, t: number, w: number, first: boolean, sum: number, mask: Float32Array | null, upper: number) {
    // Mixes one clip into the pose. For the base, w is a share of the running sum; for actions it is an amount.
    const n = this.bones.length, x = clamp(t / c.dur) * (c.frames - 1), f0 = Math.min(c.frames - 1, x | 0), f1 = Math.min(c.frames - 1, f0 + 1), k = x - f0, a = f0 * n * 4, b = f1 * n * 4, Q = c.q, q = this.q, rest = this.rig.restQ
    for (let i = 0; i < n; i++) {
      let m = first ? 1 : w / sum; if (mask) { m = w * (upper >= 1 ? mask[i] : 1 - upper * (1 - mask[i])); if (m <= 0) continue }
      const o = i * 4; let qx: number, qy: number, qz: number, qw: number
      if (c.has[i]) { const s = a + o, e = b + o; qx = Q[s] + (Q[e] - Q[s]) * k; qy = Q[s + 1] + (Q[e + 1] - Q[s + 1]) * k; qz = Q[s + 2] + (Q[e + 2] - Q[s + 2]) * k; qw = Q[s + 3] + (Q[e + 3] - Q[s + 3]) * k }
      else { qx = rest[o]; qy = rest[o + 1]; qz = rest[o + 2]; qw = rest[o + 3] }
      if (first && !mask) { q[o] = qx; q[o + 1] = qy; q[o + 2] = qz; q[o + 3] = qw; continue }
      if (q[o] * qx + q[o + 1] * qy + q[o + 2] * qz + q[o + 3] * qw < 0) { qx = -qx; qy = -qy; qz = -qz; qw = -qw }
      q[o] += (qx - q[o]) * m; q[o + 1] += (qy - q[o + 1]) * m; q[o + 2] += (qz - q[o + 2]) * m; q[o + 3] += (qw - q[o + 3]) * m
    }
    const mm = first && !mask ? 1 : mask ? 0 : w / sum, S = this.scale, P = this.p, R = this.restP
    for (const pt of c.p) { const i = pt.bone, m = mask ? w * (upper >= 1 ? mask[i] : 1 - upper * (1 - mask[i])) : mm; if (m <= 0) continue; const d = pt.data, o = i * 3; this.touched[i] = 1; const hips = i === this.rig.bones.hips ? S : 1; for (let j = 0; j < 3; j++) { const v = (d[f0 * 3 + j] + (d[f1 * 3 + j] - d[f0 * 3 + j]) * k) * hips; P[o + j] += (v - P[o + j]) * m } }
    void R
  }
  /** Writes the pose into the bones. Runs in the frame, and only when it can be seen. */
  pose() {
    const n = this.bones.length, q = this.q, p = this.p; p.set(this.restP); this.touched.fill(0)
    let sum = 0, first = true
    if (!this.base.length) q.set(this.rig.restQ)
    for (const b of this.base) { if (b.w <= 0.001) continue; sum += b.w; const t = b.clip.speed > 0 && b.clip.loop && b.clip.phase >= 0 && this.walks(b.clip) ? ((this.phase + b.clip.phase) % 1) * b.clip.dur : b.clip.loop ? this.idleT % b.clip.dur : Math.min(this.idleT, b.clip.dur); this.sample(b.clip, t, b.w, first, sum, null, 0); first = false }
    for (const a of this.actions) if (a.w > 0) { const s = a.w * a.w * (3 - 2 * a.w); this.sample(a.clip, a.t, s, false, 1, a.upper > 0 ? this.rig.upper : ONES(n), a.upper > 0 ? a.upper : 0) }
    for (let i = 0; i < n; i++) {
      const o = i * 4, l = 1 / Math.sqrt(q[o] * q[o] + q[o + 1] * q[o + 1] + q[o + 2] * q[o + 2] + q[o + 3] * q[o + 3] || 1), b = this.bones[i]
      b.quaternion.set(q[o] * l, q[o + 1] * l, q[o + 2] * l, q[o + 3] * l); if (this.touched[i]) b.position.set(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]); else b.position.fromArray(this.restP, i * 3)
      const x = this.extra.get(i); if (x) b.quaternion.premultiply(x)
    }
    if (this.hipDrop && this.rig.bones.hips >= 0) this.bones[this.rig.bones.hips].position.y -= this.hipDrop
  }
  walks(c: Baked) { return c.phase > 0 || /walk|run|sprint|jog|strafe|back|sneak|lurch|stalk|rush/i.test(c.name) }
}
const ones = new Map<number, Float32Array>(); const ONES = (n: number) => { let o = ones.get(n); if (!o) ones.set(n, o = new Float32Array(n).fill(1)); return o }

const rigs = new Map<string, Rig>()
/** The skeleton family of a model. Models without one get a family of their own. */
export function rigFor(g: Game, name: string, root: Object3D, family?: string): Rig {
  const id = family ?? 'own:' + name; let r = rigs.get(id)
  // A body of a game's own may be a child or a giant: it knows what the family is like.
  if (!r) rigs.set(id, r = new Rig(id, family && (g.assets.meta('model', name) as { kin?(): Object3D } | undefined)?.kin?.() || root, family ? (g.assets.manifest[`data:rig/${family}`] as any) : undefined))
  return r
}
export const skinnedIn = (o: Object3D) => { const l: SkinnedMesh[] = []; o.traverse((x) => { if ((x as SkinnedMesh).isSkinnedMesh) l.push(x as SkinnedMesh) }); return l }
