// Today's rules of getting about on foot: stick and orders to speed, jumps, rolls, falls, water, footsteps, word for word as they stood in
// character.ts before the motion system. Recorded runs hold them to the bit (tests/motion-runs.mjs). They also write the cue, so that
// a new look can draw what they do. The file goes when everybody walks by runner.ts.
import { Vector3 } from 'three'
import type { Hurt } from '../../core/entity'
import { clamp, dampAngle, yawOf } from '../../core/math'
import { STEP } from '../../core/time'
import { GROUPS, type Physics } from '../../physics/physics'
import { underfoot } from '../../world/underfoot'
import type { Print } from './body'
import type { Character } from '../character'
import type { Mover } from '../controller'
import { PRESSED, type Doing } from '../skills'
import { copy, show, type Hold, type Note } from './cue'
import type { SkillsToday } from './skills-today'
import { stepsAt } from './drive'
import type { Dash, Rules } from './halves'
import { gripOn } from './knobs'
import { moveNamed, stanceOf, type HeroMove, type MoveLook, type Side } from './move'
import './sets'
import './skills-today'

const _v = new Vector3(), _n = new Vector3()
/** What it looks like while it does something special. */
export const POSES: Record<string, string> = { wall: 'wall_slide', hang: 'ledge_hang', pull: 'jump', climb: 'climb', rope: 'climb', rail: 'rail_stand', zip: 'rope_hang', hook: 'hook_fly', swing: 'swing_hang', glide: 'glide', pound: 'pound', slide: 'slide_loop' }
const SLOW: Record<string, string> = { back: 'back_walk', strafe_left: 'strafe_left_walk', strafe_right: 'strafe_right_walk' }

/** Loops by name and how much of each, in the order in which they came. It is emptied and filled on every step, so it keeps its room and makes nothing anew. */
export class Shares {
  readonly names: string[] = []; readonly w: number[] = []; n = 0
  find(k: string) { for (let i = 0; i < this.n; i++) if (this.names[i] === k) return i; return -1 }
  set(k: string, v: number) { let i = this.find(k); if (i < 0) this.names[i = this.n++] = k; this.w[i] = v }
  drop(i: number) { for (this.n--; i < this.n; i++) { this.names[i] = this.names[i + 1]; this.w[i] = this.w[i + 1] } }
  clear() { this.n = 0 }
}
/** Today's answer to "what shows now": which loops, how much of each, and how fast the feet go round. The rules ask because a creature is heard when a foot comes down; today's look draws by it. */
export class Loops {
  /** How much of each is wanted. */ readonly want = new Shares()
  /** Rounds of the feet a second. */ cycle = 0
  /** Share of the way to them on this step. */ pull = 1
  /** Hangs, climbs, glides, swims …: there he is not taken for somebody lifted by hand. */ held = false
  /** The step it was asked on. */ tick = -1
  constructor(readonly c: Character) {}
  private add(k: string, v: number) { if (!(v > 0)) return; const W = this.want, i = W.find(k); W.set(k, (i < 0 ? 0 : W.w[i]) + v) }
  private aside(n: string, slow: boolean) { return slow && this.c._clip(SLOW[n]) ? SLOW[n] : n }
  private gait(n: string, w: number, s: number, natural?: number) {
    const e = this.c, c = e._clip(n); if (!c || w <= 0) return; this.add(n, w); const sp = (natural ?? c.speed) || 2.5
    this.cycle += w * (e.nerves?.beast && !e.strafe ? clamp(s / (sp * e.stride), 0.3, 4.4) : clamp(s / (sp * e.stride), 0.55, 1.9)) / c.dur
  }
  ask(dt: number) {
    const e = this.c, m = e.mover, S = e.skills, act = S.state, pose = POSES[act], round = e.nerves?.beast && !e.strafe && !e.busy ? e.nerves.round(dt) : 0, s = Math.max(e.pacing, round > 0.3 ? round : 0)
    this.want.clear(); this.cycle = 0; this.held = !!pose || e.swimming; this.tick = e.g.clock.tick; e.anim.rate = 1
    if (pose) { const moving = Math.abs(S.rate) > 0.3; this.add(act === 'climb' || act === 'rope' ? moving ? 'climb' : act === 'rope' && s > 1.5 ? 'rope_hang' : 'climb_idle' : act === 'pound' && S.t < S.span ? 'pound_tuck' : act === 'zip' && e._strap ? 'zip_hang' : pose, 1); if (act === 'climb' || act === 'rope') e.anim.rate = moving ? S.rate * 0.42 : 1 }
    else if (e.swimming) { const k = clamp(s / Math.max(0.5, e.walkSpeed)), c = e._clip('swim'); this.add('swim_idle', 1 - k); this.add('swim', k); if (c) this.cycle = clamp(s / ((c.speed || 2) * e.stride), 0.7, 1.7) / c.dur }
    else if (!m.grounded && m.air > 0.09 && dt > 0) this.add(e.vel.y > 1 ? 'jump' : 'fall', 1)
    else if (s < 0.25) this.add(e.crouching ? 'crouch' : e.blocking ? 'block' : e.rest, 1)
    else {
      const fx = Math.sin(e.yaw), fz = Math.cos(e.yaw), ahead = (e.vel.x * fx + e.vel.z * fz) / s, side = (-e.vel.x * fz + e.vel.z * fx) / s
      if (e.crouching) this.gait('crouch_walk', 1, s)
      else if (e.strafe && (ahead < 0.75)) {
        const f = clamp(ahead), b = clamp(-ahead), l = clamp(-side), r = clamp(side), t = f + b + l + r || 1, slow = s <= e.walkSpeed * 1.6
        this.gait(slow ? 'walk' : 'run', f / t, s); this.gait(this.aside('back', slow), b / t, s); this.gait(this.aside('strafe_left', slow), l / t, s); this.gait(this.aside('strafe_right', slow), r / t, s)
      } else if (e.nerves?.beast) {
        const [n, own] = e.nerves.gait(s, e.stride), w = clamp(s / 0.4); this.gait(n, w, s, own / e.stride); this.add(e.rest, 1 - w)
      } else {
        const a = e.walkSpeed, b = e.speed, c = Math.max(e.sprintSpeed, b + 0.1)
        if (s <= a) { this.gait('walk', clamp(s / Math.max(0.1, a) * 1.4), s); this.add(e.rest, 1 - clamp(s / Math.max(0.1, a) * 1.4)) } else if (s <= b) { const k = clamp((s - a) / Math.max(0.1, (b - a) * 0.8)); this.gait('walk', 1 - k, s); this.gait('run', k, s) } else { const k = clamp((s - b) / (c - b)); this.gait('run', 1 - k, s); this.gait('sprint', k, s) }
      }
    }
    this.pull = dt ? 1 - Math.exp(-(m.grounded ? 13 : 17) * dt) : 1
  }
}

export class WalkToday implements Rules {
  readonly loops: Loops
  /** Seconds it keeps sliding after a push. */ private slip = 0
  private run = true; private jumpsLeft = 0; private lastGround = 0; private rising = false; private vyMax = 0; private stepT = 0; private half = 0; private dive = 0
  constructor(readonly c: Character) { this.loops = new Loops(c); this.full = c.mover.s.height }

  move(dir: { x: number; z: number }, run: boolean) { const w = this.c.wish; w.set(dir.x, 0, dir.z); if (w.lengthSq() > 1) w.normalize(); this.run = run }
  fresh() { this.jumpsLeft = this.c.jumps - 1; this.rising = false; this.vyMax = 0 }
  leap(height: number, how: string) {
    if (height <= 0) return false; const c = this.c, m = c.mover
    c.vel.y = m.rise(height) + clamp(m.carry.y, 0, 8); m.free = 0.12; m.grounded = false; this.lastGround = 1; this.rising = PRESSED.has(how); this.flight = FLIGHTS[how] ?? 'jump'; c.cues.jolt('jump', 0.3, 0, c.vel.y); c.emit('jump', how); if (how !== 'stomp') c.g.sfx?.('jump', { at: c, volume: 0.5 }); return true
  }
  dash(o: Dash) {
    const c = this.c, d = o.dir ? _v.set(o.dir.x, 0, o.dir.z) : c.wish.lengthSq() > 0.01 ? _v.copy(c.wish) : _v.copy(c.forward); d.y = 0; if (d.lengthSq() < 1e-6) return false; d.normalize()
    const seconds = o.seconds ?? 0.42, speed = o.speed ?? Math.max(9, c.speed * 1.9); this.dashed = c.burst = { v: d.clone().multiplyScalar(speed), t: 0, total: seconds, drag: o.drag ?? 1.6 }; this.rolls = o.move === 'roll'; c.rooted = Math.max(c.rooted, seconds); if (o.safe) c.safe = Math.max(c.safe, o.safe)
    if (!c.strafe || o.move === 'roll') c.yaw = yawOf(d.x, d.z)
    if (o.move) c.play(o.move, { seconds: seconds * 1.15, fade: 0.06 }); c.emit('dash'); return true
  }
  thrown(v: Vector3) { const c = this.c; c.burst = undefined; c.vel.add(v); this.slip = Math.min(0.7, 0.18 + v.length() * 0.035); if (v.y > 1) { c.mover.free = 0.1; c.mover.grounded = false } }
  struck(info: Hurt) {
    const c = this.c, d = info.dir, k = d && d.lengthSq() < 1.01 ? 4 : 1 /* a blow that pushes has its speed in it */; c.cues.jolt('hit', clamp(info.amount / Math.max(1, c.maxHp)), d ? d.x * k : 0, 0, d ? d.z * k : 0); if (c.busy && info.amount < c.maxHp * 0.25) return
    if (c.can('hit')) c.play(info.amount > c.maxHp * 0.3 && c.can('hit_big') ? 'hit_big' : 'hit', { upper: c.pacing > 1 ? 0.8 : 0, speed: 1.25, fade: 0.05 })
  }
  /** Does the game have this action? */ private has(a: string) { return this.c.g.inputs.index.has(a) }
  private steer() {
    const c = this.c, p = c.player!, i = p.input
    if (c.strafe) c.yaw = i.yaw
    c.crouching = this.has('crouch') && i.down('crouch')
    const fast = this.has('sprint') && i.down('sprint') && !c.crouching
    c.wish.copy(i.dir); const own = (c.skills as SkillsToday).read(p), len = c.wish.length(); this.run = len > 0.55; c.sprinting = fast && len > 0.55
    if (c.rooted > 0 || own) return
    if (this.has('jump') && c.jumpHeight > 0) {
      const ready = c.mover.grounded || this.lastGround < 0.1
      if (ready ? i.pressed('jump', 0.13) : this.jumpsLeft > 0 && i.pressed('jump')) { if (!ready) this.jumpsLeft--; else this.jumpsLeft = c.jumps - 1; this.rising = c.jumpUp(c.jumpHeight * (c.skills as SkillsToday).spring, ready ? 'ground' : 'air'); if (!ready && c.can('roll') && c.jumps > 1) c.play('roll', { seconds: 0.5, fade: 0.08 }) }
      // Letting go early makes a smaller hop.
      if (this.rising && !i.down('jump')) { this.rising = false; c.vel.y = Math.min(c.vel.y, c.mover.rise(c.jumpHeight) * 0.62) }
    }
    if (this.has('roll') && i.pressed('roll', 0.15) && c.mover.grounded) c.dash({ move: 'roll', seconds: 0.55, speed: Math.max(7.5, c.speed * 1.45), safe: 0.4, drag: 1.1 })
  }
  step(dt: number) {
    const c = this.c; if (c.parent) return
    if (c._route && c.alive) { c.mover.grounded = true; c.mover.air = 0; this.clocks(dt); return }
    const v = c.vel, m = c.mover
    if (c._ice && m.grounded) { v.set(0, 0, 0); if (c.rooted > 0) c.rooted -= dt; return }
    if (c.player && c.steers && c.alive) this.steer()
    if (!c.alive) c.wish.set(0, 0, 0)
    if (c.rooted > 0) c.rooted -= dt
    const S = c.skills as SkillsToday, was = S.state; if (S.step(dt)) { c.burst = undefined; this.vyMax = 0; this.lastGround = m.grounded ? 0 : 1; if (S.state === 'dash' && was !== 'dash' && c.can('dodge')) c.play('dodge', { seconds: 0.3, fade: 0.05 }); else if (S.state === 'pull' && was !== 'pull') c.play('ledge_up', { seconds: S.span + 0.12, fade: 0.05 }); else if (was === 'pound' && !S.state && m.grounded) { c.cues.jolt('pound', 1.3, 0, 30); c.play('pound_land', { fade: 0.03 }) } else if (S.state && was !== S.state) c.stop(0.06); this.clocks(dt); return } if (was && m.grounded) c.cues.jolt('rise', 0.4)
    const top = (c.swimming ? (c.sprinting ? c.speed * 0.75 : c.speed * 0.52) : c.crouching ? c.walkSpeed * 0.85 : c.sprinting ? c.sprintSpeed : this.run ? c.speed : c.walkSpeed) * c.pace * c._slow * (c.blocking ? 0.45 : 1), stopped = c.rooted > 0; this.asked = stopped ? 0 : top * c.wish.length()
    if (c.burst) { const b = c.burst; b.t += dt; const k = Math.pow(Math.max(0, 1 - b.t / b.total), 1 / Math.max(0.2, b.drag)) ; v.x = b.v.x * k; v.z = b.v.z * k; if (b.t >= b.total) c.burst = undefined }
    else {
      const wx = stopped ? 0 : c.wish.x * top, wz = stopped ? 0 : c.wish.z * top, want = Math.hypot(wx, wz), now = Math.hypot(v.x, v.z)
      let a = want > 0.05 ? (now > want * 1.15 ? 26 : 9 * Math.max(5, top)) : 8.5 * Math.max(4, c.speed); if (c.swimming) a = 9; else if (!m.grounded) a *= want > 0.05 ? c.airControl : 0.12; if (this.slip > 0) { this.slip -= dt; a = Math.min(a, 16) }
      const dx = wx - v.x, dz = wz - v.z, d = Math.hypot(dx, dz), s = Math.min(d, a * dt); if (d > 1e-6) { v.x += dx / d * s; v.z += dz / d * s }
    }
    const flew = m.air, before = m.grounded
    if (this.afloat(dt)) { m.move(dt); m.air = 0; if (!c.strafe && c.wish.lengthSq() > 0.01) c.yaw = dampAngle(c.yaw, yawOf(c.wish.x, c.wish.z), 5, dt); this.vyMax = 0; this.clocks(dt); return }
    if (!m.grounded) { m.fall(dt, this.rising); if (v.y <= -1.7) this.rising = false; this.vyMax = Math.min(this.vyMax, v.y) }
    m.move(dt)
    this.lastGround = m.grounded ? 0 : this.lastGround + dt
    if (m.grounded && !before && flew > 0.12) {
      this.jumpsLeft = c.jumps - 1; const hard = -this.vyMax; c.cues.jolt('land', Math.max(0, (hard * hard / 58 - 0.17) / 3.4), v.x, hard, v.z); c.emit('land', hard)
      c.g.sfx?.('land', { at: c, volume: clamp(hard / 18, 0.15, 0.9) }); if (hard > 9) { c.g.fx?.('land', c.pos, { scale: clamp(hard / 14, 0.6, 1.6) }); if (!c.busy && hard > 13 && c.can('land') && c.wish.lengthSq() < 0.1) c.play('land', { speed: 1.3, fade: 0.05 }) }
      if (c.opts.fallSafe && hard > c.opts.fallSafe) c.hurt((hard - c.opts.fallSafe) * 6, { kind: 'fall', force: true })
    }
    if (m.grounded) this.vyMax = 0
    // Facing
    if (!c.strafe && !c.burst && !stopped && c.wish.lengthSq() > 0.01) c.skills.turn(c.wish.x, c.wish.z, dt, c.turnRate)
    this.clocks(dt); this.steps(dt)
  }
  /** Time goes on in all that plays. Blows hang on it, so it is counted here and not where it is drawn. */
  private clocks(dt: number) { this.loops.ask(dt); this.c.anim.advance(dt, this.loops.cycle) }
  /** One step in deep water: rises to the surface and stays there. */
  private afloat(dt: number): boolean {
    const c = this.c, W = (c.g as any).water, p = c.pos, m = c.mover, was = c.swimming; if (this.dive > 0) this.dive -= dt
    const depth = !W || this.dive > 0 || !c.alive ? 0 : W.depth(p.x, p.z), top = depth > 0 ? W.height(p.x, p.z) : 0, h = c.height
    c.swimming = depth > h * (was ? 0.55 : 0.7) && p.y < top + 0.4 && p.y > top - h * 2 && (was || p.y < top - h * 0.3)
    if (!c.swimming) {
      // Back on its feet where it gets shallow: the body stands at once, the picture follows.
      if (was && c.alive && depth > 0 && this.dive <= 0) { const rise = p.y - (top - depth); if (rise > 0 && rise < h) { p.y -= rise; m.lift += rise; c.vel.y = 0 } } return false
    }
    if (!was) { c.crouching = c.blocking = false; if (c.vel.y < -6) c.g.fx?.('plunge', [p.x, top, p.z], { scale: clamp(-c.vel.y / 10, 0.6, 1.4) }) }
    // In the water the origin of the moves is the surface.
    c.vel.y += ((top - 0.06 - p.y) * 34 - c.vel.y * 9) * dt; m.free = Math.max(m.free, 0.04); this.rising = false
    if (c.player && c.steers && c.g.inputs.index.has('jump') && c.player.input.pressed('jump', 0.1)) { this.dive = 0.45; c.swimming = false; m.grounded = false; c.jumpUp(c.jumpHeight * 0.95); c.g.fx?.('plunge', [p.x, top, p.z], { scale: 0.6 }); return false }
    return true
  }
  private readonly print: Print = { foot: 0, x: 0, y: 0, z: 0, yaw: 0 }
  private steps(dt: number) {
    const c = this.c, s = c.pacing, beast = c.nerves?.beast; if (!c.mover.grounded || s < (beast ? 0.35 : 1.2) || c.burst) return
    // Creatures are heard when a foot comes down, however slowly they go.
    this.stepT += dt * s; const stride = c.crouching ? 1.4 : clamp(1.05 + s * 0.17, 1.2, 2.6) * (c.height / 1.8), half = Math.floor(c.anim.phase * 2)
    if (beast ? half !== this.half : this.stepT > stride) { this.half = half; this.stepT = 0; const surface = underfoot(c.g, c.pos, c.mover.ground), P = this.print, foot = P.foot = beast ? half % 2 as Side : P.foot ? 0 : 1, k = (foot ? -0.055 : 0.055) * c.height; P.yaw = c.yaw; P.x = c.pos.x + Math.cos(c.yaw) * k; P.y = c.pos.y; P.z = c.pos.z - Math.sin(c.yaw) * k; c.emit('step', surface, c, P); c.nerves?.tread(clamp(s / 3, 0.5, 1)); if (c.player || c.g.player?.entity && c.dist(c.g.player.entity) < 14) c.g.sfx?.('footstep_' + surface, { at: c, volume: c.crouching ? 0.12 : c.sprinting ? 0.5 : 0.32 }); if (s > 5 && c.player) c.g.fx?.('step', c.pos, { amount: 0.6 }) }
  }

  // ---- what the cue says of them ----
  /** Height of the mover when he stands upright. */ private readonly full: number
  /** Metres a second he asked for. */ private asked = 0
  /** The jump he is on. */ private flight = ''; /** The dash that carried him last (a burst can also come from a blow), and whether it was a roll. */ private dashed?: object; private rolls = false
  /** What he does by its new name, since when, and by which side. */ private name = ''; private since = 0; private side: Side = 0
  /** Through two steps, and how many feet came down: by the new cadence, not by the metres of today's footsteps. */ private phase = 0; private feet = 0
  /** Seconds he has held his guard up. */ private guard = 0; private edge: Hold | null = null; private readonly carry = new Vector3(); /** The landing that was foretold, and his speed on the next step if nothing changes his flight. */ private readonly lands = { t: 0, y: 0, speed: 0 }; private next = 0
  tell(q: Note) {
    const c = this.c, m = c.mover, S = c.skills as SkillsToday, s = c.pacing, on = m.grounded && !c.parent, dash = c.burst && c.burst === this.dashed ? c.burst : undefined; if (on || S.state || c.swimming) this.flight = ''
    const name = !c.alive ? 'dead' : c.parent ? 'carried' : S.state ? NEW[S.state] : c.swimming ? 'swim' : dash ? this.rolls ? 'roll' : 'dash' : !on && (this.flight || m.air > 0.05) ? this.flight || 'fall' : c.crouching ? 'crouch' : 'go', move = moveNamed(name) ?? TODAY[name], walks = name === 'go' || name === 'crouch', where = stanceOf(move)
    if (name === this.name) this.since += STEP; else { this.name = name; this.since = 0; this.side = this.phase < 0.5 ? 0 : 1 }
    q.on = where === 'ground' && !on ? 'air' : where; q.going = on && walks && s > 0.25; q.tall = m.s.height / this.full; q.asked = c.parent || c._ice || !c.alive ? 0 : S.state || c._route ? s : this.asked
    if (q.going) { const was = this.phase * 2 | 0; this.phase += stepsAt(s, c.height) / 2 * STEP; if ((this.phase * 2 | 0) !== was) this.feet++; if (this.phase >= 1) this.phase -= 1; this.side = this.phase < 0.5 ? 0 : 1 } q.phase = this.phase; q.steps = this.feet
    if (dash) show(q.body, name, move, dash.t, dash.total, this.side); else show(q.body, name, move, S.state ? S.t : this.since, S.state === 'pull' || S.state === 'dash' ? S.span : Infinity, this.side)
    if (name === 'go' && !q.going && c.rest !== 'idle') q.body.clip = c.rest
    if (c.blocking) show(q.job = q.hands, 'guard', GUARD, this.guard += STEP, Infinity, 0); else { this.guard = 0; q.job = undefined }
    this.floor(q, on, s); q.landing = q.on === 'air' && !S.state && this.foretell() ? Object.assign(q.end, this.lands) : null
    // Both hands at the edge he hangs from. Every other hold of today is only drawn.
    const host = S._edge(_v, _n); if (host === undefined) this.edge = null; else this.edge ??= { grip: gripOn(host ?? undefined, 'line', 'hook', _v, _n, { x: _n.z, y: 0, z: -_n.x }), from: q.tick, way: 0.05 }; q.holds.handL = q.holds.handR = this.edge
  }
  private floor(q: Note, on: boolean, s: number) {
    const c = this.c, m = c.mover, f = q.floor, n = m.normal, was = this.carry, b = c.cues.before; f.host = on ? m.ground : undefined; copy(f.out, on ? n : UP); f.push.x = f.push.y = f.push.z = f.grade = 0
    if (on) { const x = s > 0.3 ? c.vel.x / s : Math.sin(c.yaw), z = s > 0.3 ? c.vel.z / s : Math.cos(c.yaw); f.grade = -(n.x * x + n.z * z) / Math.max(0.2, n.y) }
    // Stepping onto something that moves is no push of the floor.
    if (on && b.on === 'ground' && b.floor.host === f.host) { f.push.x = (m.carry.x - was.x) / STEP; f.push.y = (m.carry.y - was.y) / STEP; f.push.z = (m.carry.z - was.z) / STEP } was.copy(m.carry)
  }
  /** Where this flight ends, if that is within a second and a half: the fall of the mover worked out ahead, with a ray along each quarter of a second of the way down. Looked for anew on every third step, and at once when his speed is not the one that was expected. Nothing while a wall is in the way: against it he will fall straight down. */
  private foretell() {
    const c = this.c, m = c.mover, L = this.lands, P = c.g.physics, known = this.since && Math.abs(c.vel.y - this.next) < 0.01; this.next = c.vel.y - m.pull(c.vel.y, this.rising) * STEP
    if (known && (c.g.clock.tick + c.id) % 3) { L.t -= STEP; return L.t > 0 } L.t = 0; if (P.dirty) return false
    const F = _f, { origin, dir } = ray ??= new P.R.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 }); F.n = 0; F.y = c.pos.y; F.v = c.vel.y; F.held = this.rising; while (F.v > 0 && F.n < 90) onward(m)
    while (F.n < 90) {
      const { n, y, v, held } = F; for (let i = 0; i < 15; i++) onward(m); const x = c.vel.x / 4, fall = y - F.y, z = c.vel.z / 4, far = Math.hypot(x, fall, z); if (far < 1e-6) return false
      origin.x = c.pos.x + c.vel.x * n * STEP; origin.y = y + 0.05; origin.z = c.pos.z + c.vel.z * n * STEP; dir.x = x / far; dir.y = -fall / far; dir.z = z / far
      const h = P.world.castRayAndGetNormal(ray, far, true, P.R.QueryFilterFlags.EXCLUDE_SENSORS, GROUPS.solidQuery, undefined, c.body?.rb); if (!h) continue; if (h.timeOfImpact < 1e-3 || h.normal.y < 0.5) return false
      // That quarter once more, to the step on which he is there.
      L.y = origin.y - fall * h.timeOfImpact / far; F.n = n; F.y = y; F.v = v; F.held = held; do onward(m); while (F.y > L.y && F.n < 90); L.t = F.n * STEP; L.speed = -F.v; return true
    } return false
  }
}
const UP = { x: 0, y: 1, z: 0 }; let ray: InstanceType<Physics['R']['Ray']> | undefined
/** A fall that is worked out ahead: steps from now, height, speed upwards, and whether the button still holds him up. */
const _f = { n: 0, y: 0, v: 0, held: false }, onward = (m: Mover) => { _f.v -= m.pull(_f.v, _f.held) * STEP; if (_f.v <= -1.7) _f.held = false; _f.y += _f.v * STEP; _f.n++ }
/** How he left the ground, and what a state of the skills is called now. */
const FLIGHTS: Record<string, string> = { air: 'air_jump', wall: 'wall_kick', slide: 'long', rail: 'leap_off', rope: 'leap_off', ladder: 'leap_off', stomp: 'stomp' }, NEW: Record<string, string> = { dash: 'dash', wall: 'wall_slide', hang: 'hang', pull: 'pull_up', climb: 'ladder', rope: 'rope', rail: 'rail', zip: 'zip', glide: 'glide', pound: 'pound', slide: 'slide' }
/** What today's rules can do, told as moves of the new kind, until a set brings a move of that name. */
const old = (like: Doing, look: MoveLook, more: Partial<HeroMove> = {}): HeroMove => ({ of: 'go', say: '', like, look, ...more }), GUARD = old('stand', { clip: 'block', part: 'arms' })
const TODAY: Record<string, HeroMove> = {
  go: old('walk', {}), crouch: old('crouch', { clip: 'crouch' }), jump: old('jump', { clip: 'jump', by: 'rise', side: 'foot', hips: 'level' }, { air: 1 }), air_jump: old('jump', { clip: 'jump_ninja', by: 'rise', hips: 'level' }, { air: 1 }), wall_kick: old('jump', { clip: 'jump', by: 'rise', side: 'wall', hips: 'level' }, { air: 1 }), leap_off: old('jump', { clip: 'jump', by: 'rise', hips: 'level' }, { air: 1 }), stomp: old('jump', { clip: 'jump', by: 'rise', hips: 'level' }, { air: 1 }), fall: old('fall', { clip: 'fall' }, { air: 1 }),
  dash: old('dash', { clip: 'dodge' }), slide: old('slide', { clip: 'slide_loop', feet: 'free' }), pound: old('pound', { stance: 'pound' }, { on: 'air', beats: { turn: 0.2, down: Infinity } }), glide: old('glide', { clip: 'glide', palm: 'bar' }, { on: 'air', hands: 2 }), wall_slide: old('wall', { stance: 'wall_slide', side: 'wall', palm: 'flat' }, { on: 'air', hands: 1 }),
  ladder: old('climb', { clip: 'climb', by: 'way', palm: 'bar' }, { on: 'hold', hands: 1 }), rope: old('rope', { clip: 'rope_hang', palm: 'bar' }, { on: 'hold', hands: 2 }), rail: old('rail', { stance: 'rail_stand' }, { on: 'hold' }), zip: old('zip', { clip: 'glide', palm: 'bar' }, { on: 'hold', hands: 2 }),
  swim: old('swim', { clip: 'swim', by: 'way', feet: 'free' }, { on: 'water' }), carried: old('stand', {}, { on: 'hold' }), dead: old('dead', { feet: 'free' }, { on: 'down' }),
}
