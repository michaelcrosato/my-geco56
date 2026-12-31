// What keeps realistic bodies alive between their moves: breath, twitches, eyes that follow, a jolt where a blow lands, falls that are never the
// same, a second body on the same legs, a hold on the ceiling, and those who only move when nobody looks. Looks run in frames, rules in steps.
import { Bone, Quaternion, Vector3 } from 'three'
import { angleTo, clamp, damp, fxRng, noise2, smooth, yawOf } from '../core/math'
import type { Entity, Hurt } from '../core/entity'
import type { Character } from './character'
import { check, warn } from '../core/errors'
import { spin } from './ik'
import { PEOPLE, THROATS, woundOf, type Throat, type Voice } from './throats'

/** Those who only move when nobody looks. */
export interface StatueOptions {
  /** How fast it comes while nobody looks, in metres a second. Default 4.5. */ speed?: number
  /** Harm when it reaches somebody. Default 35. */ damage?: number
  /** From how far it begins to come, in metres. Default 18. */ range?: number
  /** Which of the ten poses it starts in, 1 to 10. Without it each has its own. */ pose?: number
  /** Called when it has reached somebody. */ caught?: (who: Entity) => void
}
const UP = new Vector3(0, 1, 0), _v = new Vector3(), _w = new Vector3(), _q = new Quaternion(), _p = new Quaternion(), _r = new Quaternion(), _s = new Vector3(), _z = new Vector3()
const STILL = /mannequin|doll/, FREEZES = 10
interface Spring { x: number; v: number }
const pull = (s: Spring, dt: number, k = 150, c = 13) => { for (let n = Math.min(8, Math.ceil(dt * 90)), h = dt / n; n > 0; n--) { s.v += (-k * s.x - c * s.v) * h; s.x += s.v * h } }
/** Turned by an angle about an axis of the world, in the space of the bone's parent, on top of what is there. */
function twist(E: Map<number, Quaternion>, bones: Bone[], i: number | undefined, axis: Vector3, a: number) {
  if (i === undefined || i < 0 || Math.abs(a) < 1e-4) return; const par = bones[i].parent; if (!par) return; par.matrixWorld.decompose(_v, _q, _s); _q.setFromAxisAngle(_w.copy(axis).applyQuaternion(_q.invert()), a); const e = E.get(i); e ? e.premultiply(_q) : E.set(i, _q.clone())
}
export class Nerves {
  /** Metres it hangs above the place where it stands for the rules, and how many on the step before. */ clung = 0; private hung = 0
  private t = fxRng.next() * 40; private wait = 1 + fxRng.next() * 3; private who = 0; private jolt = { x: 0, y: 0, z: 0, k: 0 }; private pant = 0
  private chest = { a: { x: 0, v: 0 }, b: { x: 0, v: 0 } }; private head = { a: { x: 0, v: 0 }, b: { x: 0, v: 0 } }; private arm = { l: { x: 0, v: 0 }, r: { x: 0, v: 0 } }; private dip = { x: 0, v: 0 }
  private at = new Map<string, number>(); private twins: { b: Bone; a: Bone; rest: Quaternion; un: Quaternion; free: boolean; now: Quaternion }[] = []
  private ceiling = 0; private turn = 0; private fallen = false
  statue?: StatueOptions & { n: number; seen: boolean; ready: number }
  readonly beast: boolean; /** Goes on two legs like people do. */ private strides: boolean; /** Can do what people do: a body with two legs and two arms, and one of them. */ readonly human: boolean
  constructor(private c: Character, tags: string, twin: boolean) {
    this.beast = /monster/.test(tags); this.throat = THROATS[c.modelName]; this.strides = !/fours|four legged|stilts|coat/.test(tags) && !STILL.test(c.modelName); this.human = this.strides && !twin; this.facing = c.yaw; const B = c.anim.bones as Bone[]; B.forEach((b, i) => this.at.set(b.name, i))
    // The bones of a second body are its own: the shared skeleton does not know them.
    if (twin) c.model.traverse((o) => { if (!(o as Bone).isBone || !o.name.startsWith('twin_')) return; const a = B[this.at.get(o.name.slice(5)) ?? -1]; if (a) this.twins.push({ b: o as Bone, a, rest: o.quaternion.clone(), un: a.quaternion.clone().invert(), free: /upperarm/.test(o.name), now: o.quaternion.clone() }) })
  }
  /** What a blow does to the body: the part it met gives way. */
  hit(i: Hurt) {
    const c = this.c, k = clamp(i.amount / Math.max(1, c.maxHp) * 2.2, 0.25, 1), at = (i as any).point as Vector3 | undefined, d = i.dir ? _v.copy(i.dir) : i.from ? _v.copy(c.pos).sub(i.from.pos) : _v.set(-Math.sin(c.yaw), 0, -Math.cos(c.yaw)), fx = Math.sin(c.yaw), fz = Math.cos(c.yaw), n = Math.hypot(d.x, d.z) || 1, along = (d.x * fx + d.z * fz) / n
    const y = at ? (at.y - c.pos.y - this.clung) / c.height : 0.7, side = at ? clamp(((at.x - c.pos.x) * fz - (at.z - c.pos.z) * fx) / 0.2, -1, 1) : fxRng.next() * 2 - 1
    this.chest.a.v += along * 5.5 * k * (y > 0.5 ? 1 : -0.5); this.chest.b.v += side * -along * 9 * k; if (y > 0.82) { this.head.a.v += along * 13 * k; this.head.b.v += side * 9 * k } else { this.head.a.v -= along * 5 * k }
    if (Math.abs(side) > 0.55 && y < 0.85) this.arm[side > 0 ? 'l' : 'r'].v += along * -14 * k; this.dip.v += (y < 0.5 ? 2.6 : 1.1) * k * c.height * 0.4; this.pant = 1
  }
  private throat?: Throat; private saying?: { stop(fade?: number): void }; private said = -9;
  /** Its voice when it is hurt and when it dies. The player's own is another's business. */
  cry(what: 'hurt' | 'die') {
    const c = this.c, g = c.g, T = this.throat, own = PEOPLE[(g.assets.meta('model', c.modelName) as any)?.sex] ?? PEOPLE.m; if (c.player?.local && !c.player.bot || g.time - this.said < (what === 'hurt' ? 0.45 : 0)) return; this.said = g.time
    const v: Voice = T ? T[what] : what === 'die' ? own.die : [fxRng.pick(own.hurt), 1], say = (k: number, volume: number) => g.assets.has('sfx', v[0]) ? g.sfx?.(v[0], { at: c, volume, pitch: v[1] * k * (0.94 + fxRng.next() * 0.12), priority: 6 }) : undefined
    this.saying?.stop(0.08); const s = say(1, what === 'die' ? 1.1 : 0.85); if (s) { this.saying = s; g.after(what === 'die' ? 2.6 : 0.9, () => { s.stop(0.5); if (this.saying === s) this.saying = undefined }) } if (T?.two) { const q = say(T.two, 0.8); if (q) g.after(what === 'die' ? 3 : 1.1, () => q.stop(0.5)) }
  }
  /** What is heard of it with every step, besides the floor. */
  tread(volume = 1) { const t = this.throat?.step; if (t && this.c.g.assets.has('sfx', t[0])) this.c.g.sfx?.(t[0], { at: this.c, volume: t[2] * volume, pitch: t[1] * (0.85 + fxRng.next() * 0.3) }) }
  /** Down with all its weight. */
  thud() {
    const c = this.c, g = c.g, me = g.player?.entity; if (!g.fx) return; const heart = c.part('chest') ?? c.pos, at = new Vector3(heart.x, c.pos.y + 0.02, heart.z), wound = woundOf(c.modelName, this.beast); g.fx('thud', at, { scale: clamp(c.height / 1.8, 0.7, 1.4) })
    g.sfx?.(fxRng.pick(['body_fall_1', 'body_fall_2']), { at: c, volume: 0.9, pitch: clamp(1.8 / c.height, 0.7, 1.3) }); if (me && c.dist(me) < 6 && c.height > 2) g.shake?.(0.12, c.pos); if (c.alive) return
    if (wound === 'blood' || wound === 'wound_dark') g.after(0.5, () => { if (!c.alive) g.fx('pool', at, { scale: clamp(c.height / 1.8, 0.6, 1.3), color: wound === 'blood' ? undefined : '#120302' }) }); else g.fx(wound, at.setY(at.y + 0.15), { dir: [0, 1, 0], sfx: false })
  }
  rise() { this.fallen = false }
  /** Which way it goes down: from where the blow came, how fast it was, and not as the one before it. */
  fall(i?: Hurt): string | undefined {
    const c = this.c, list: string[] = ((c.g.assets.meta('model', c.modelName) as any)?.falls ?? []).filter((f: string) => c.can(f)); this.fallen = true; if (!list.length) return
    const d = i?.dir ?? (i?.from ? _v.copy(c.pos).sub(i.from.pos) : undefined), ahead = d ? (d.x * Math.sin(c.yaw) + d.z * Math.cos(c.yaw)) / (Math.hypot(d.x, d.z) || 1) : 0, hard = i ? i.amount / Math.max(1, c.maxHp) : 0, n = c.id * 7 + c.g.clock.tick
    const fit = c.vel.x * Math.sin(c.yaw) + c.vel.z * Math.cos(c.yaw) > 2.2 ? ['fall_face', 'fall_side', 'fall_knees'] : ahead < -0.3 ? hard > 0.45 ? ['fall_back', 'fall_side', 'fall_sit'] : ['fall_knees', 'fall_sit', 'fall_heap', 'fall_back'] : ['fall_face', 'fall_knees', 'fall_heap', 'fall_side'], open = fit.filter((f) => list.includes(f) && f !== lastFall.get(c.g)), pick = open[n % open.length] ?? list[n % list.length]; lastFall.set(c.g, pick); return pick
  }
  // ---- how it goes: each creature has its own ways of walking, and takes the one whose own speed is nearest, so that feet stay where they step ----
  private way = ''; private facing = 0; private whirl = 0
  /** The move for this speed and how fast that move goes by itself, in metres a second at its size. */
  gait(s: number, stride: number): [string, number] {
    const c = this.c as any, own = (n: string) => (c._clip(n)?.speed || 2.5) * stride, ways = this.ways ??= ['walk', 'stalk', 'run'].filter((n) => c.can(n) && (n !== 'stalk' || this.strides && c._clip(n) !== c._clip('walk'))).map((n) => [n, own(n)] as [string, number]).sort((a, b) => a[1] - b[1])
    let i = 0; for (; i < ways.length - 1; i++) { const at = ways[i][1] ** 0.4 * ways[i + 1][1] ** 0.6; if (s < at * (ways[i][0] === this.way ? 1.08 : ways[i + 1][0] === this.way ? 0.92 : 1)) break } this.way = ways[i][0]; return ways[i]
  }
  private ways?: [string, number][]
  /** How fast it walks when nobody says: as its legs like it. */
  get amble() { const c = this.c as any; return c.can('walk') ? clamp((c._clip('walk')?.speed || 1) * c.stride * 1.3, 0.55, 2) : 2 }
  /** Turning on the spot takes steps too: how fast its feet go round, in metres a second. */
  round(dt: number) { const c = this.c, w = dt > 0 ? Math.abs(angleTo(this.facing, c.yaw)) / dt : 0; this.facing = c.yaw; this.whirl = damp(this.whirl, Math.min(6, w), 10, dt); return this.whirl * 0.16 * c.height }
  // ---- rules ----
  step(dt: number) {
    const c = this.c, S = this.statue; if (this.ceiling && c.alive) { const t = (c as any).brain?.target as Entity | undefined; if (t?.alive && Math.hypot(t.pos.x - c.pos.x, t.pos.z - c.pos.z) < 2.1) this.ceiling = 0 }
    // Up to the ceiling and down again. A shot asks how high it hangs, so this is counted in steps and not where it is drawn.
    this.hung = this.clung; if (this.ceiling && c.alive) this.clung = damp(this.clung, this.ceiling, 7, dt); else if (this.clung > 0) { this.fallV += 19 * dt; this.clung = Math.max(0, this.clung - this.fallV * dt); if (!this.clung) { this.fallV = 0; this.landed() } }
    if (!S || !c.alive || c.player) return; const g = c.g; let near: Entity | undefined, d = S.range ?? 18, seen = false
    for (const p of g.players) { const e = p.entity; if (!e?.alive) continue; const q = e.dist(c); if (q < d && !(e as Character).hiding) { d = q; near = e } if (!seen && q < 40 && g.ai.inView(e, c)) seen = true }
    S.ready = Math.max(0, S.ready - dt); if (seen || !near) { if (!S.seen) { S.seen = true; (c as any).stopGoing?.(); (c as any)._route = undefined; c.move({ x: 0, z: 0 }); if (near && d < 9) S.n = d < 3 ? [1, 9, 2][S.n % 3] : 1 + (S.n + 2) % FREEZES; c.rest = pose(c, S.n) } c.rooted = Math.max(c.rooted, 0.05); return }
    if (S.seen) { S.seen = false; S.ready = Math.max(S.ready, 0.35); c.speed = c.walkSpeed = S.speed ?? 4.5 } if (S.ready > 0) return
    if (d > 1.15 + c.radius) { if (g.clock.tick % 12 === 0) c.goTo(near, { near: 0.8 } as any) } else { S.ready = 1.6; near.hurt(S.damage ?? 35, { from: c, kind: 'strike' } as any); S.caught?.(near) }
  }
  /** Up to the ceiling, or down again. */
  hold(on: boolean) {
    const c = this.c, g = c.g; if (!on) { this.ceiling = 0; return } const up = g.physics.ray(_v.set(c.pos.x, c.pos.y + 0.6, c.pos.z), _z.set(0, 1, 0), { max: 9, ignore: [c] }); if (!up) { warn(`${c.label}.cling(): there is no ceiling above it.`, 'Call it in a room or a corridor lower than nine metres.'); return } this.ceiling = up.dist + 0.6
  }
  get clinging() { return this.ceiling > 0 }
  // ---- looks ----
  /** Whom it looks at when nobody told it: the nearest player it could see. */
  notice(): Entity | undefined {
    const c = this.c; if (!this.beast || this.statue || /^freeze|^doll|frozen/.test(c.rest) || STILL.test(c.modelName) || !(c as any).brain && /real_frozen/.test(c.modelName)) return; let best: Entity | undefined, d = 11
    for (const p of c.g.players) { const e = p.entity; if (!e?.alive || (e as any).hiding) continue; const q = e.dist(c); if (q < d && Math.abs(angleTo(c.yaw, yawOf(e.pos.x - c.pos.x, e.pos.z - c.pos.z))) < 2) { d = q; best = e } } return best
  }
  pose(dt: number, E: Map<number, Quaternion>) {
    const c = this.c, B = c.anim.bones as Bone[], I = (n: string) => this.at.get(n), still = !c.alive || !!this.statue || /^freeze|frozen/.test(c.rest) || STILL.test(c.modelName) || !(c as any).brain && /real_frozen/.test(c.modelName); this.t += dt; const X = _z.set(Math.cos(c.yaw), 0, -Math.sin(c.yaw)).clone(), F = new Vector3(Math.sin(c.yaw), 0, Math.cos(c.yaw))
    if (!still) {
      this.pant = damp(this.pant, c.pacing > 2.5 ? 1 : 0, 0.7, dt); const b = Math.sin(this.t * (1.7 + 3.4 * this.pant)), k = (this.beast ? 0.022 : 0.009) * (1 + 1.6 * this.pant); twist(E, B, I('spine_02'), X, -b * k); twist(E, B, I('spine_03'), X, -b * k); twist(E, B, I('neck_01'), X, b * k * 1.4); twist(E, B, I('clavicle_l'), F, b * k * 1.2); twist(E, B, I('clavicle_r'), F, -b * k * 1.2)
      if (this.beast) { // a shudder that begins and ends within two breaths
        this.wait -= dt; const J = this.jolt; if (this.wait < 0) { this.wait = 1.4 + fxRng.next() * 4.5 * (c.pacing > 0.5 ? 0.5 : 1); this.who = Math.floor(fxRng.next() * 4); const s = 0.16 + fxRng.next() * 0.26; J.x = (fxRng.next() - 0.5) * s; J.y = (fxRng.next() - 0.5) * 2 * s; J.z = (fxRng.next() - 0.5) * 2.4 * s; J.k = 1 }
        J.k = Math.max(0, J.k - dt * 3.2); if (J.k > 0) { const a = J.k > 0.86 ? (1 - J.k) / 0.14 : J.k / 0.86, r = a * (0.8 + 0.2 * Math.sin(this.t * 55)), n = ['head', 'neck_01', 'clavicle_l', 'lowerarm_r'][this.who]; twist(E, B, I(n), UP, J.y * r); twist(E, B, I(n), F, J.z * r); twist(E, B, I(n), X, J.x * r) }
        const w = noise2(this.t * 0.35, c.id * 3.1) * 0.1; twist(E, B, I('head'), F, w) }
    }
    for (const s of [this.chest.a, this.chest.b, this.head.a, this.head.b, this.arm.l, this.arm.r, this.dip]) if (Math.abs(s.x) + Math.abs(s.v) > 1e-3) pull(s, Math.min(dt, 0.09)); else s.x = s.v = 0
    if (!this.fallen) { twist(E, B, I('spine_02'), X, this.chest.a.x); twist(E, B, I('spine_03'), UP, this.chest.b.x); twist(E, B, I('neck_01'), X, this.head.a.x * 0.6); twist(E, B, I('head'), X, this.head.a.x * 0.6); twist(E, B, I('head'), F, this.head.b.x); twist(E, B, I('upperarm_l'), X, this.arm.l.x); twist(E, B, I('upperarm_r'), X, this.arm.r.x) }
  }
  /** After the pose: the second body follows the first a little later, and its arms hang as weight wants. */
  late(dt: number) {
    if (!this.twins.length) return; const now = this.c.g.time, k = now - this.drawn > 0.5 ? 1 : 1 - Math.exp(-5 * dt); this.drawn = now
    for (const w of this.twins) { const { a, b } = w; if (w.free) { a.getWorldQuaternion(_q); b.parent!.getWorldQuaternion(_p); _r.copy(_p.invert()).multiply(_q) } else _r.copy(w.rest).multiply(w.un).multiply(a.quaternion); w.now.slerp(_r, k); b.quaternion.copy(w.now) }
  }
  private bones?: Record<string, Bone>
  /** The fallen come to rest on the floor whatever their build: hips, chest, head, hands and feet are let down until they touch it. */
  lie() {
    const c = this.c, a = c.anim.actions.at(-1); if (!this.fallen || c.alive || !a || !/fall_/.test(a.clip.name)) return; const k = smooth(0.62, 1, a.t / a.clip.dur); if (k <= 0) return
    const N = this.bones ??= Object.fromEntries(['pelvis', 'spine_01', 'spine_03', 'neck_01', 'head', ...['thigh_', 'calf_', 'foot_', 'upperarm_', 'hand_'].flatMap((n) => [n + 'l', n + 'r'])].map((n) => [n, c.anim.bones[this.at.get(n) ?? 0] as Bone])), y0 = c._ob.position.y, u = c.height / 1.8
    N.pelvis.getWorldPosition(_v); _v.y += (y0 + 0.115 * u - _v.y) * k; N.pelvis.position.copy(N.pelvis.parent!.worldToLocal(_v))
    const down = (from: string, to: string, high: number, free = 0, low = 0.02) => { const b = N[from]; b.getWorldPosition(_v); N[to].getWorldPosition(_w); const h = _w.y - y0; if (free && h > low * u && h < free * u) return; _w.sub(_v); const L = _w.length(), turn = Math.asin(clamp((y0 + high * u - _v.y) / L, -1, 1)) - Math.asin(clamp(_w.y / L, -1, 1)); if (Math.hypot(_w.x, _w.z) < 0.02) return; spin(b, _r.setFromAxisAngle(_z.crossVectors(_w, UP).normalize(), clamp(turn, -1.2, 1.2) * k)) }
    down('spine_01', 'spine_03', 0.13); down('spine_03', 'neck_01', 0.1, 0.4, 0.07); down('neck_01', 'head', 0.1)
    for (const [s, o] of [['l', 1], ['r', -1]] as const) {
      down('thigh_' + s, 'foot_' + s, 0.06, 0.12)
      if (/knees|heap|face/.test(a.clip.name)) { // face down, knees cannot stand up: they fall out to their side
        const T = N['thigh_' + s]; T.getWorldPosition(_v); N['foot_' + s].getWorldPosition(_w).sub(_v).normalize(); N['calf_' + s].getWorldPosition(_z).sub(_v); _z.addScaledVector(_w, -_z.dot(_w)); const r = _z.length(); if (r > 0.03 && _z.y > r * 0.2) { _s.crossVectors(_w, UP).normalize(); const side = Math.sign(_z.dot(_s)) || o, now = Math.asin(clamp(_z.y / r, -1, 1)), turn = side * (now - 0.12); spin(T, _r.setFromAxisAngle(_w, turn * k)); N['calf_' + s].getWorldPosition(_z); if (_z.y - y0 > r * 0.5 * k + 0.1) spin(T, _r.setFromAxisAngle(_w, -2 * turn * k)) }
      }
      down('upperarm_' + s, 'hand_' + s, 0.04, 0.09) }
  }
  /** Where its body is drawn: hanging head down under the ceiling, or on the ground. */
  place(dt: number) {
    const c = this.c, P = c.pivot; this.turn = this.ceiling && c.alive ? damp(this.turn, 1, 7, dt) : this.clung > 0 ? damp(this.turn, 0, 16, dt) : 0
    if (this.turn) P.rotation.z += Math.PI * smooth(0, 1, this.turn); P.position.y += this.hung + (this.clung - this.hung) * c.g.alpha; if (!this.fallen && this.dip.x > 0) P.position.y -= Math.min(0.12, this.dip.x * 0.12)
  }
  private fallV = 0; private drawn = -9
  private landed() { const c = this.c, g = c.g; this.thud(); if (c.alive) { const way = (c as any)._clip('walk')?.name ?? '', m = /fours/.test(way) ? 'fours_lunge' : /stilt/.test(way) ? 'stilt_hit' : 'pall_drop'; if (c.can(m)) void c.play(m, { fade: 0.05 }) } }
}
const lastFall = new WeakMap<object, string>()
const pose = (c: Character, n: number) => { const r = 'freeze_' + n; if (c.can(r)) return r; return c.rest }
/** @internal */
export function makeStatue(c: Character, n: Nerves, o: StatueOptions = {}) {
  check(o, 'StatueOptions', `${c.label}.statue`); if (!c.can('freeze_1')) warn(`${c.label}.statue(): ${c.modelName} knows none of the ten frozen poses.`, "Those with a realistic human skeleton do, such as real_frozen and real_mannequin. If one of them does not: game({ assets: ['*freeze_*'] })."); if ((c as any).brain) warn(`${c.label}.statue(): it has a brain as well, and that moves it while one looks.`, 'Leave out brain.')
  n.statue = { ...o, n: clamp(Math.round(o.pose ?? 1 + (c.id * 7) % FREEZES), 1, FREEZES), seen: true, ready: 0 }; c.rest = pose(c, n.statue.n)
}
