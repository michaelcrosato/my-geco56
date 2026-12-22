// The ready-made behaviours. Each is a handful of states; a state runs on every step and may name the next one.
// All of them share what to do when calm, when something is suspicious, and when the target is lost.
import { Vector3 } from 'three'
import { TAU, clamp } from '../core/math'
import type { Entity } from '../core/entity'
import type { BossPhaseOptions, Brain, BrainState, KindDef } from './brain'
import { armed, blow } from './fight'
import { crouch, daze, gaze, knock, shamble, walkOf } from './body'

type States = Record<string, BrainState>
const _v = new Vector3()

// ---- things many states need ----
/** Where to go when the fight is over for now, or nothing to stay in it. */
const over = (b: Brain): string | undefined => {
  if (b.o.leash && b.e.dist(b.home) > b.o.leash) { b.done(); b.senses.set('calm'); b.senses.sure = -1; return 'idle' }
  if (b.level === 'alert' && b.target) return
  b.done(); return b.level === 'calm' ? 'idle' : 'search'
}
/** After the target while it is known where it is, else to where it was last seen. */
const pursue = (b: Brain, gap: number, speed?: number) => { const T = b.target; if (b.sees || b.senses.unseen < 1) b.e.legs.chase(T, { near: Math.max(0.1, gap) + b.size(T) + b.size(b.e), speed, lead: b.e.id % 3 * 0.55 * b.skill * 2 }); /* some run to cut it off */ else b.e.goTo(b.last, { near: 0.7, speed }) }
const walking = (b: Brain) => walkOf(b.e) || b.e.legs.walkSpeed
/** Metres per second at which it and its target come together. */
const closing = (b: Brain) => { const T = b.target, d = b.e.dirTo(T); return (b.e.vel.x - T.vel.x) * d.x + (b.e.vel.z - T.vel.z) * d.z }
/** Steps away from the target, still facing it. */
const backOff = (b: Brain, metres: number, speed?: number) => {
  const p = b.e.pos, t = b.target.pos, a = Math.atan2(p.x - t.x, p.z - t.z), nav = b.g.nav
  for (const turn of [0, 0.7, -0.7, 1.3, -1.3]) { const x = p.x + Math.sin(a + turn) * metres, z = p.z + Math.cos(a + turn) * metres; if (nav.straight(b.e, [x, p.y - b.e.legs.foot, z], { as: b.e })) { b.e.goTo([x, p.y - b.e.legs.foot, z], { look: b.target, speed: speed ?? walking(b) * 1.5 }); return true } }
  return false
}
/** Turns this way and that, as somebody does who looks for something. */
const peer = (b: Brain, from: number) => { b.e.yaw += (from + Math.sin(b.t * 2.1) * 1.1 - b.e.yaw) * 0.08 }

// ---- calm, suspicious, lost ----
const idle: BrainState = {
  enter(b) { b.done(); b.mem.yaw = undefined },
  tick(b) {
    if (b.level === 'alert' && b.has('fight')) return 'fight'
    if (b.level === 'suspicious') return 'look'
    const e = b.e, o = b.o
    if (!e._legs) return
    if (o.patrol?.length) e.patrol(o.patrol, { walk: true, wait: 1.4 })
    else if (o.roam) e.wander(o.roam, { at: b.home, rest: [2, 6] })
    else if (e.dist(b.home) > 0.9) e.goTo(b.home, { walk: true })
    else b.face(_v.set(b.home.x + Math.sin(b.homeYaw) * 5, b.home.y, b.home.z + Math.cos(b.homeYaw) * 5), 3)
  },
}
const look: BrainState = {
  enter(b) { b.e._legs?.stop(); b.mem.there = 0 },
  tick(b, dt) {
    if (b.level === 'alert') return 'fight'
    if (b.level === 'calm') return 'idle'
    // First a look, then over there, then a careful search of the place. It stays curious until it has done so.
    if (b.t < 16) b.senses.since = b.g.time
    if (b.t < 0.8 || b.sees || !b.e._legs) { b.face(b.last, 5); return }
    if (b.e.dist(b.last) > 1.4 && b.mem.there === 0 && b.t < 14) { b.e.goTo(b.last, { walk: true, near: 1.2 }); if (b.e.legs.short) b.mem.there = 0.01; return }
    if (!b.mem.there) b.mem.yaw = b.e.yaw
    b.mem.there += dt; peer(b, b.mem.yaw ?? b.e.yaw); if (b.mem.there > 2.6) { b.senses.set('calm'); return 'idle' }
  },
}
const search: BrainState = {
  enter(b) { b.mem.spots = 0; b.mem.to = null; b.mem.pause = 0 },
  tick(b, dt) {
    if (b.level === 'alert') return 'fight'
    if (b.level === 'calm') return 'idle'
    if (b.mem.pause > 0) { b.mem.pause -= dt; peer(b, b.mem.yaw); return }
    // Where it was last seen, a little further the way it went, then around there.
    b.mem.to ??= b.mem.spots === 0 ? b.last.clone().addScaledVector(b.senses.heading, 0.5) : b.g.nav.random(b.last, 5 + b.mem.spots * 2, { as: b.e })
    if (!b.mem.to || b.e.dist(b.mem.to) < 1.3 || (b.e.legs.short && b.t > 1)) { b.mem.to = null; b.mem.spots++; b.mem.pause = 1.1; b.mem.yaw = b.e.yaw; b.e.stop(); if (b.mem.spots > 4) b.senses.set('calm'); return }
    b.e.goTo(b.mem.to, { near: 1.2, walk: b.mem.spots > 0 })
  },
}
const base: States = { idle, look, search }

// ---- with a blade: close in, take turns, strike, step back ----
const ringOf = (b: Brain) => b.o.range + 1.5 + (1 - b.o.aggression) * 1.6 + b.e.id % 3 * 0.35
const blade: States = {
  fight(b) {
    const out = over(b); if (out) return out
    if (b.dist < b.o.range + 5 && b.turn()) return 'close'
    if (b.dist > ringOf(b) + 0.8 || !b.sees) pursue(b, ringOf(b)); else return 'circle'
  },
  circle: {
    enter(b) { b.mem.side = b.ai.ring(b.target).side(b) > 0 ? 1 : -1; b.mem.stop = b.g.range(0.8, 2.4); b.mem.feint = false },
    tick(b, dt) {
      const out = over(b); if (out) return out
      if (b.turn()) return 'close'
      if (b.dist > ringOf(b) + 2.4 || (!b.sees && b.senses.unseen > 0.8)) return 'fight'
      // Spreads out around the target first; when all sides are covered it prowls, stops, and feints a step forward.
      const s = b.ai.ring(b.target).side(b), r = ringOf(b) + b.size(b.target) + b.size(b.e)
      if (Math.abs(s) > 0.45) { b.mem.side = Math.sign(s); b.e.circle(b.target, r, { side: b.mem.side, speed: b.e.legs.speed * 0.72 }); b.mem.stop = b.g.range(0.4, 1.2); return }
      b.mem.stop -= dt; if (b.mem.stop < -0.8) { b.mem.stop = b.g.range(0.9, 2.4); b.mem.side = -b.mem.side; b.mem.feint = b.g.chance(0.3 + b.o.aggression * 0.3) }
      if (b.mem.stop < 0) { b.e.legs.stop(); b.face() } else b.e.circle(b.target, r - (b.mem.feint && b.mem.stop < 0.45 ? 1.1 : 0), { side: b.mem.side, speed: walking(b) * (1 + b.o.aggression * 0.4) })
    },
  },
  close(b) {
    const out = over(b); if (out) return out
    if (b.dist < b.o.range * 0.82) { if (b.attack()) { b.mem.blows = 1; return 'swing' } b.face() }
    pursue(b, b.o.range * 0.55); if (b.t > 3.5 && b.dist > b.o.range + 1.5) { b.done(); return 'fight' }
  },
  swing: {
    enter(b) { b.e._legs?.stop() },
    tick(b) {
      if (b.busy) return
      if (b.mem.blows < 1 + Math.round(b.o.aggression + b.skill) && b.target && b.dist < b.o.range && b.g.chance(0.25 + b.o.aggression * 0.4)) { b.cool('attack', 0); if (b.attack({ windup: b.o.windup * 0.7, move: 'attack2' })) { b.mem.blows++; return } }
      b.done(); return b.level === 'alert' && b.o.aggression < 0.9 ? 'back' : 'fight'
    },
  },
  back: { enter(b) { if (!b.target || !backOff(b, 2.6)) return 'fight' }, tick(b) { const out = over(b); if (out) return out; if (b.t > 0.55 + (1 - b.o.aggression) * 0.7) return 'fight' } },
}

// ---- with a gun or a bow: keep the distance, keep moving, use cover ----
const gun: States = {
  fight(b) {
    const out = over(b); if (out) return out
    const T = b.target, R = b.o.range, d = b.dist, e = b.e
    if (b.busy) { b.face(); return }
    if (!b.sees) { pursue(b, 1); return }
    if (d < R * 0.3 && b.every('retreat', 1.1) && backOff(b, 4, e.legs.speed * 0.85)) return
    if (d <= R && b.off(T) < 0.6 && b.turn(true)) { e.legs.stop(); b.mem.burst = 1 + Math.round(b.skill * 2 * b.g.rng.next()); if (b.shoot()) return 'aim' }
    if (d > R * 0.92) { pursue(b, R * 0.75); return }
    if (b.g.time - (b.mem.hurtAt ?? -9) < 0.5 && b.every('cover', 5)) return 'hide'
    if (e.legs.order?.kind === 'goTo' && !e.legs.short && b.left('retreat') > 0.2) return
    if (b.every('sway', 1.3 + (e.id % 5) * 0.2)) b.mem.side = b.g.pick([-1, 1, 1, 0]); if (b.mem.side) e.circle(T, clamp(d + b.size(T) + b.size(e), R * 0.45, R * 0.85), { side: b.mem.side, speed: walking(b) * 1.15 }); else { e.legs.stop(); b.face() }
  },
  aim(b) {
    if (b.busy) { b.face(undefined, 5); return }
    if (--b.mem.burst > 0 && b.sees) { b.cool('attack', 0); if (b.shoot({ windup: 0.18 })) return }
    b.done(); return b.level === 'alert' && b.g.chance(0.35) && b.every('cover', 6) ? 'hide' : 'fight'
  },
  hide: {
    enter(b) { b.done(); const c = b.target && b.g.nav.cover(b.e, b.target, 9, { as: b.e }); if (!c) return 'fight'; b.mem.cover = c; b.mem.rest = b.g.range(0.9, 2.2) },
    tick(b, dt) {
      const out = over(b); if (out && out !== 'search') return out
      if (b.e.dist(b.mem.cover) > 0.7 && b.t < 5 && !b.mem.sat) { b.e.goTo(b.mem.cover, { near: 0.5 }); return }
      b.mem.sat = true; b.e.legs.stop(); b.face(b.last); crouch(b.e, true); b.mem.rest -= dt; if (b.mem.rest <= 0 || b.dist < 2.5) return 'fight'
    },
    exit(b) { crouch(b.e, false); b.mem.sat = false },
  },
}
/** Runs straight ahead and hits what it meets. Returns when it is done, or true while it runs. */
const rush = (b: Brain, x: number, z: number, speed: number, metres: number, o: { damage: number; push: number; range: number }): 'run' | 'hit' | 'wall' | 'end' => {
  const m = b.mem, l = b.e.legs; if (!m.rush) { m.rush = { x: b.e.pos.x, z: b.e.pos.z, hit: new Set(), slow: 0, lx: b.e.pos.x, lz: b.e.pos.z }; l.rush(x, z, speed, metres / speed + 0.1) }
  const r = m.rush, p = b.e.pos, went = Math.hypot(p.x - r.x, p.z - r.z), step = Math.hypot(p.x - r.lx, p.z - r.lz); r.lx = p.x; r.lz = p.z; let hit = false
  for (const t of b.ai.foesOf(b) as any[]) if (!r.hit.has(t) && b.gap(t) < o.range && Math.abs(t.pos.y - p.y) < 2) { r.hit.add(t); if (t.hurt(o.damage, { from: b.e, push: knock(t, o.push) }) > 0) { hit = true; b.e.emit('attack', t) } }
  r.slow = b.t > 0.2 && step < speed / 60 * 0.35 ? r.slow + 1 : 0; const end = (v: 'wall' | 'end') => { m.rush = null; l.stop(); return v }
  if (r.slow > 5) return end('wall'); if (went >= metres || b.t > metres / speed + 0.6) return end('end'); return hit ? 'hit' : 'run'
}

// ---- a boss: attacks in a pattern, new ones as its health falls ----
const reach = async (b: Brain, gap: number, seconds: number) => { for (let t = 0; t < seconds; t += 0.1) { if (!b.target || b.dist <= gap) break; pursue(b, gap * 0.8); await b.wait(0.1) } b.e.legs.stop() }
const settled = async (b: Brain) => { do await b.wait(0.05); while (b.busy) }
const BOSS: Record<string, (b: Brain) => Promise<void>> = {
  async combo(b) { await reach(b, b.o.range * 0.8, 3); for (const [move, windup, damage] of [['attack', 1, 1], ['attack2', 0.7, 1], ['heavy', 1.35, 1.5]] as const) { if (!b.target || b.dist > b.o.range + 3) break; if (b.dist > b.o.range) await reach(b, b.o.range * 0.8, 0.6); b.cool('attack', 0); b.attack({ move, windup: b.o.windup * windup, damage: b.o.damage * damage, recover: 0.12, cooldown: 0 }); await settled(b) } },
  async slam(b) { await reach(b, 3, 2.5); const at = b.e.pos.clone(), s = 0.95 / b.mem.pace, r = b.size(b.e) + 3.6; b.ai.mark(at, r, s); b.warn(s, { at, r, name: 'slam' }); b.play('ground_pound', { seconds: s + 0.5 }) || b.play('slam', { seconds: s + 0.4 }) || b.play('heavy', { seconds: s + 0.4 }); await b.wait(s); blow(b, b.target, { at, range: r, damage: b.o.damage * 1.3, push: 9 }); b.e.emit('slam', { at, r }) },
  async charge(b) { const T = b.target; if (!T) return; const s = 0.85 / b.mem.pace; b.warn(s, { name: 'charge' }); b.play('roar', { seconds: s }); for (let t = 0; t < s; t += 0.05) { b.face(T, 8); await b.wait(0.05) } const d = b.e.dirTo(T), m = b.e.dist(T) + 5; b.t = 0; let r: string; do { r = rush(b, d.x, d.z, b.e.legs.speed * 2.6, m, { damage: b.o.damage * 1.2, push: 12, range: 0.7 }); await b.wait(0.001) } while (r === 'run' || r === 'hit'); if (r === 'wall') { b.e.emit('crash'); daze(b.e, 1.6); await b.wait(1.7) } },
  async leap(b) { const T = b.target; if (!T) return; const at = b.g.nav.floor(T.pos.clone().addScaledVector(T.vel, 0.35), 4) ?? T.pos.clone(), s = 0.5, r = b.size(b.e) + 2.4; b.ai.mark(at, r, s + 0.75); b.warn(s + 0.75, { at, r, name: 'leap' }); await b.wait(s); b.e.legs.leapTo(at, 0.75); await b.wait(0.75); blow(b, T, { at, range: r, damage: b.o.damage * 1.3, push: 9 }); b.e.emit('slam', { at, r }) },
  async spin(b) { await reach(b, b.o.range + 1, 2); const s = 0.6 / b.mem.pace; b.warn(s, { at: b.e.pos.clone(), r: b.o.range + 1.4, name: 'spin' }); await b.wait(s); b.play('spin', { seconds: 1.7 }); for (let i = 0; i < 5; i++) { if (b.target) pursue(b, 0.2, b.e.legs.speed * 0.8); blow(b, b.target, { range: b.o.range + 0.5, arc: TAU, damage: b.o.damage * 0.6, push: 6 }); if (!b.e.legs.walker) b.e.yaw += 1.3; await b.wait(0.32) } b.e.legs.stop() },
  async volley(b) { const T = b.target; if (!T) return; b.play('cast', {}); b.face(); for (let i = 0; i < 6 && T.alive; i++) { const at = b.g.nav.floor(new Vector3(T.pos.x + T.vel.x * 0.5 + (i ? b.g.range(-3.5, 3.5) : 0), T.pos.y, T.pos.z + T.vel.z * 0.5 + (i ? b.g.range(-3.5, 3.5) : 0)), 3); if (at) { b.ai.mark(at, 1.9, 1); b.warn(1, { at, r: 1.9, name: 'volley' }); b.after(1, () => { blow(b, T, { at, range: 1.9, damage: b.o.damage, push: 5 }); b.e.emit('strike_ground', { at, r: 1.9 }) }) } await b.wait(0.26 / b.mem.pace) } await b.wait(0.9) },
  async fan(b) { const T = b.target; if (!T) return; for (let k = 0; k < 2; k++) { b.warn(0.6, { name: 'fan' }); b.face(T, 60); await b.wait(0.6 / b.mem.pace); b.play('cast', {}); const d = b.e.dirTo(T), p = b.e.pos, y = p.y - b.e.legs.foot + Math.min(1.1, b.e.legs.h * 0.5); for (let i = -3; i <= 3; i++) { const a = Math.atan2(d.x, d.z) + (i + k * 0.5) * 0.24; (b.g as any).shoot?.({ from: b.e, pos: [p.x + Math.sin(a) * (b.size(b.e) + 0.3), y, p.z + Math.cos(a) * (b.size(b.e) + 0.3)], dir: { x: Math.sin(a), y: 0, z: Math.cos(a) }, speed: 11, r: 0.22, damage: b.o.damage * 0.7, ...b.o.shot }) } b.e.emit('attack', T); await b.wait(0.45) } },
  async summon(b) { b.warn(1, { name: 'summon' }); b.play('summon', { seconds: 1.4 }); await b.wait(1); b.e.emit('summon', b.target); await b.wait(0.7) },
  async rest(b) { b.e.legs.stop(); b.e.emit('rest'); for (let t = 0; t < 1.8 / b.mem.pace; t += 0.1) { b.face(undefined, 2); await b.wait(0.1) } },
}
const PHASES: BossPhaseOptions[] = [{ below: 1, pattern: ['combo', 'charge', 'rest'] }, { below: 0.6, pattern: ['slam', 'combo', 'leap', 'rest'], pace: 1.12 }, { below: 0.3, pattern: ['volley', 'spin', 'charge', 'slam', 'rest'], pace: 1.3 }]
const phaseOf = (b: Brain) => { const l = b.o.phases ?? PHASES, h = b.e.hp / Math.max(1, b.e.maxHp); let i = 0; l.forEach((p, k) => { if (h <= p.below + 1e-6 && p.below <= l[i].below) i = k }); return i }

/** Friends of the same team, near first. */
const friends = (b: Brain, r: number) => (b.g.entities as any[]).filter((x) => x !== b.e && x.alive && x.maxHp > 0 && x.team && x.team === b.e.team && x.dist(b.e) < r)
const runAway = (b: Brain, far: number, from: any = b.target ?? b.last) => b.e.flee(from, { far })

export const KINDS: Record<string, KindDef> = {
  custom: { keeps: true, about: 'Your own states, with the shared calm, suspicious and search states at hand.', set: {}, states: base },
  melee: { about: 'Closes in, circles, and strikes when it is its turn. Steps back after a blow.', set: { speed: 4.2, sight: 18 }, states: blade },
  ranged: { about: 'Keeps its distance, moves sideways, leads its shots, runs for cover when hit.', set: { speed: 4, sight: 24, range: 15, cooldown: 1.5, damage: 8, windup: 0.45, push: 4 }, states: gun },
  charger: {
    about: 'Paws the ground, then runs straight at you. Sidestep it, and it hits the wall and sees stars.', set: { speed: 3.4, sight: 22, range: 0.6, damage: 22, push: 12, cooldown: 1.8, windup: 0.85 },
    states: {
      fight(b) {
        const out = over(b); if (out) return out; const d = b.dist
        if (!b.sees) { pursue(b, 4); return }
        if (b.ready && d > 2 && d < 15 && b.g.nav.straight(b.e, b.target, { as: b.e }) && b.turn()) return 'aim'
        if (d < 4 && b.every('back', 1)) backOff(b, 4, b.e.legs.speed); else if (d > 11) pursue(b, 8); else if (b.left('back') <= 0) b.e.circle(b.target, d + 1.5, { speed: walking(b) })
      },
      aim: { enter(b) { b.e.legs.stop(); b.mem.aim = Math.max(0.35, b.o.windup * (1.3 - 0.6 * b.skill)); b.warn(b.mem.aim, { name: 'charge' }); b.play('angry', { seconds: b.mem.aim }) }, tick(b) { const out = over(b); if (out) return out; if (b.t < b.mem.aim - 0.12) b.face(undefined, 12); if (b.t >= b.mem.aim) { const f = b.e.forward; b.mem.dir = [f.x, f.z]; b.mem.far = b.e.dist(b.target) + 4.5; return 'rush' } } },
      rush: { enter(b) { b.mem.rush = null }, tick(b) { const r = rush(b, b.mem.dir[0], b.mem.dir[1], b.e.legs.speed * 2.9, b.mem.far, b.o); if (r === 'wall') { b.e.emit('crash'); daze(b.e, 1.6); b.mem.rest = 1.7 } else if (r === 'end') b.mem.rest = 0.7; else return; b.done(); b.cool('attack', b.mem.rest + b.o.cooldown); return 'rest' }, exit(b) { b.e.legs.stop() } },
      rest(b) { if (b.t > b.mem.rest) return 'fight' },
    },
  },
  swarm: {
    about: 'Small, quick and many. Comes from all sides, bites, hops back.', set: { speed: 5.2, sight: 20, range: 0.7, cooldown: 0.9, damage: 4, push: 1.5, windup: 0.28, calls: 25, aggression: 1 },
    states: {
      fight(b) {
        const out = over(b); if (out) return out; const d = b.dist
        if (d < b.o.range * 0.85 + 0.25 * Math.max(0, closing(b)) && b.attack({ recover: 0.1, track: true })) return 'swing'
        // From afar each takes its own curve, so that they arrive on all sides.
        if (d > 2.5 && d < 9 && b.sees && b.e.id % 4) { const T = b.target, a = Math.atan2(b.e.pos.x - T.pos.x, b.e.pos.z - T.pos.z) + (b.e.id % 2 ? 1 : -1) * 0.75, r = d * 0.55; b.e.goTo([T.pos.x + Math.sin(a) * r, T.pos.y, T.pos.z + Math.cos(a) * r], { near: 0.3 }); if (!b.e.legs.short) return }
        pursue(b, b.o.range * 0.5)
      },
      // It bites on the run, or nobody who keeps moving would ever feel it.
      swing(b) { if (b.busy) { if (b.target) b.e.chase(b.target, { near: 0.1, speed: b.e.legs.speed * 1.1 }); return } return b.target && backOff(b, 1.6, b.e.legs.speed) ? 'hop' : 'fight' },
      hop(b) { const out = over(b); if (out) return out; if (b.t > 0.35) return 'fight' },
    },
  },
  zombie: {
    about: 'Slow, deaf to danger, never lets go. Lurches when it is close.', set: { speed: 1.7, sight: 14, notice: 0.9, memory: 14, range: 0.8, cooldown: 1, damage: 12, windup: 0.65, roam: 4, aggression: 1, calls: 6, hearing: 1.4 },
    init: (b) => shamble(b.e),
    states: { fight(b) { const out = over(b); if (out) return out; if (b.dist < b.o.range * 0.9 + 0.3 * clamp(closing(b), 0, 3) && b.attack({ track: true })) return 'swing'; if (b.dist < 3.2 && b.dist > 1 && b.every('lurch', 3.5)) b.mem.lurch = b.g.time + 0.6; pursue(b, b.o.range * 0.4, b.e.legs.speed * (b.mem.lurch > b.g.time ? 2.6 : 1)) }, swing(b) { if (!b.busy) return 'fight' } },
  },
  ambusher: {
    keeps: true, about: 'Waits without a sound, pounces when you come close, then slips away to hide again.', start: 'hide', set: { speed: 6, sight: 12, fov: TAU, range: 1.3, damage: 16, cooldown: 1.2, windup: 0.4, calls: 0, notice: 0.1, memory: 6 },
    states: {
      ...blade,
      hide: { enter(b) { b.done(); b.e.legs.stop(); b.e.emit('hide') }, tick(b) { if (b.target && b.level === 'alert') { b.face(undefined, 4); if (b.dist < 4.6 && b.sees) return 'pounce'; if (b.t > 14) return 'stalk' } if (b.g.time - (b.mem.hurtAt ?? -9) < 0.3) return 'fight' } },
      stalk(b) { const out = over(b); if (out) return 'hide'; if (b.dist < 4.6 && b.sees) return 'pounce'; if (b.watched && b.dist < 12) return 'slip'; pursue(b, 3, walking(b)) },
      pounce: { enter(b) { b.e.legs.stop(); b.warn(b.o.windup, { name: 'pounce' }); b.mem.air = false }, tick(b) { const T = b.target; if (!T) return 'slip'; if (b.t < b.o.windup) { b.face(undefined, 14); return } if (!b.mem.air) { b.mem.air = true; const d = Math.max(0.3, b.dist - 0.2), dir = b.e.dirTo(T); b.e.legs.leapTo(_v.copy(b.e.pos).addScaledVector(dir, Math.min(6, d + b.size(T))), 0.42) } if (b.t > b.o.windup + 0.42) { if (blow(b, T, b.o)) b.e.emit('attack', T); b.cool('attack', 0.8); b.mem.jumps = (b.mem.jumps ?? 0) + 1; return b.mem.jumps % 3 ? 'slip' : 'fight' } } },
      slip: { enter(b) { const c = b.target && b.g.nav.cover(b.e, b.target, 16, { as: b.e }); b.mem.cover = c ?? null; if (!c) runAway(b, 13) }, tick(b) { if (b.mem.cover) { b.e.goTo(b.mem.cover); if (b.e.dist(b.mem.cover) < 0.8 || b.t > 6) return 'hide' } else if (!b.e.legs.order || b.t > 5) return 'hide' } },
    },
  },
  guard: { keeps: true, about: 'Walks its round, looks into noises, raises the alarm, and goes back to its post. Shoots if it has a gun or you give it shot.', set: { speed: 4.2, sight: 16, fov: 2, notice: 0.8, memory: 6, leash: 32, calls: 16 }, init(b) { if (armed(b) && b.o.range < 4) b.o.range = 14 }, states: { ...gun, ...blade, fight(b, dt) { return ((armed(b) ? gun.fight : blade.fight) as any)(b, dt) } } },
  sniper: {
    keeps: true, about: 'Far away and patient. Takes aim for a long moment, which you can see, and moves on after two shots.', set: { speed: 4.5, sight: 55, fov: 1.7, range: 50, cooldown: 2.4, damage: 30, windup: 1.4, notice: 0.8, push: 6, shot: { speed: 140 } },
    states: {
      fight(b) {
        const out = over(b); if (out) return out; if (b.busy) { b.face(undefined, 3.5); return }
        if (b.dist < 9 || (b.mem.fired ?? 0) >= 2) return 'move'
        if (!b.sees) { b.face(b.last, 4); if (b.senses.unseen > 2.5) pursue(b, 12); return }
        b.e.legs.stop(); b.face(undefined, 6); if (b.off(b.target) < 0.12 && b.shoot({ true: b.skill > 0.7 })) b.mem.fired = (b.mem.fired ?? 0) + 1
      },
      move: { enter(b) { b.mem.fired = 0; let best: Vector3 | null = null, top = -Infinity; const T = b.target; for (let i = 0; i < 8; i++) { const p = b.g.nav.random(b.home, 16, { as: b.e }); if (!p || !T) continue; const s = Math.min(30, T.dist(p)) - b.e.dist(p) * 0.3 + (b.g.physics.clear([p.x, p.y + 1.5, p.z], [T.pos.x, T.pos.y + 1.2, T.pos.z]) ? 8 : 0); if (s > top) { top = s; best = p } } if (!best) return 'fight'; b.mem.to = best }, tick(b) { b.e.goTo(b.mem.to); if (b.e.dist(b.mem.to) < 1 || b.t > 7) return 'fight' } },
    },
  },
  healer: {
    about: 'Stays behind its friends and mends the most hurt. Take it out first.', set: { speed: 4, sight: 20, range: 7, cooldown: 2.6, damage: 16, windup: 1, calls: 0 },
    states: {
      idle(b) { return b.level === 'suspicious' ? 'look' : friends(b, 18).some((x) => x.hp < x.maxHp * 0.85) || b.level === 'alert' ? 'fight' : (idle as any).tick(b) },
      fight(b) {
        const pals = friends(b, 24), hurt = pals.filter((x) => x.hp < x.maxHp * 0.85).sort((x, y) => x.hp / x.maxHp - y.hp / y.maxHp)[0]
        if (b.target && b.sees && b.dist < 6) { runAway(b, 9); return }
        if (hurt) { if (b.gap(hurt) < b.o.range && b.ready) { b.mem.pal = hurt; return 'mend' } b.e.chase(hurt, { near: b.o.range * 0.7 }); return }
        if (b.level !== 'alert') return b.level === 'calm' ? 'idle' : 'search'
        if (pals[0]) b.e.chase(pals[0], { near: 5 }); else runAway(b, 14)
      },
      mend: { enter(b) { b.e.legs.stop(); b.warn(b.o.windup, { name: 'heal' }); b.play('cast_loop', { seconds: b.o.windup }) || b.play('cast', { seconds: b.o.windup }) }, tick(b) { const p = b.mem.pal; if (!p?.alive || b.gap(p) > b.o.range + 3) return 'fight'; b.face(p, 8); if (b.t >= b.o.windup) { p.heal(b.o.damage); b.e.emit('mend', p); b.cool('attack', b.o.cooldown); return 'fight' } } },
    },
  },
  coward: {
    about: 'Runs, hides and calls for help. Bites when cornered, and joins in when its friends do the work.', set: { speed: 5, sight: 15, range: 1.1, damage: 6, cooldown: 1.2, aggression: 0.3, calls: 20 },
    states: { ...blade, fight(b) { const out = over(b); if (out) return out; if (friends(b, 9).filter((x) => x.brain?.level === 'alert' && x.brain.kind !== 'coward').length >= 2) return (blade.fight as any)(b); if (b.dist < 1.2 && b.t > 1.5) { if (b.attack()) return 'swing' } if (b.dist < 13) runAway(b, 17); else { b.e.legs.stop(); b.face() } }, swing(b) { if (!b.busy) return 'fight' } },
  },
  flyer: {
    about: 'Circles overhead and swoops down. With a gun or shot it fires from the air instead.', set: { fly: 3.4, speed: 5.5, sight: 24, fov: TAU, range: 0.9, cooldown: 2.2, damage: 9, windup: 0.5, roam: 9 },
    states: {
      fight(b) {
        const out = over(b); if (out) return out; const T = b.target; b.e.legs.lower = 0; if (b.busy) { b.face(); return }
        if (b.sees && armed(b) && b.dist < Math.max(14, b.o.range) && b.turn(true) && b.shoot()) { b.done(); return }
        if (b.sees && !armed(b) && b.dist < 11 && b.turn()) return 'swoop'
        if (b.dist > 10) pursue(b, 6); else { const a = Math.atan2(b.e.pos.x - T.pos.x, b.e.pos.z - T.pos.z) + (b.e.id % 2 ? 0.5 : -0.5), r = 6 + b.e.id % 3; b.e.goTo([T.pos.x + Math.sin(a) * r, T.pos.y, T.pos.z + Math.cos(a) * r], { near: 0.3 }); b.e.legs.look = T }
      },
      swoop: { enter(b) { b.e.legs.stop(); b.warn(b.o.windup, { name: 'swoop' }); b.mem.hit = false }, tick(b) { const T = b.target, l = b.e.legs; if (!T || b.t > 3.2) return 'rise'; if (b.t < b.o.windup) { l.lower = 0.6; b.face(undefined, 12); return } l.lower = -(l.fly - (T.height ?? 1.6) * 0.6); b.e.chase(T, { near: 0.1, speed: l.speed * 1.7 }); if (b.dist < b.o.range && Math.abs(b.e.pos.y - T.pos.y - (T.height ?? 1.6) * 0.5) < 1.5) { if (T.hurt(b.o.damage, { from: b.e, push: knock(T, b.o.push) }) > 0) b.e.emit('attack', T); return 'rise' } } },
      rise: { enter(b) { b.done(); b.cool('attack', b.o.cooldown); b.e.legs.lower = 0; if (b.target) b.e.flee(b.target, { far: 7 }) }, tick(b) { if (b.t > 1.1) return 'fight' } },
    },
  },
  hunter: {
    keeps: true, about: 'Almost blind, hears everything. Creep, stand still, or throw something to lead it away. For horror.', set: { speed: 5.6, sight: 2.6, fov: TAU, hearing: 1.9, notice: 0.25, memory: 6, range: 1.1, damage: 35, cooldown: 1.8, windup: 0.4, roam: 14, calls: 0, push: 7 },
    states: {
      look: { enter(b) { b.e.legs.stop(); b.mem.there = 0 }, tick(b, dt) {
        if (b.level === 'alert') return 'fight'; if (b.level === 'calm') return 'idle'; const h = b.heard; if (b.t < 16) b.senses.since = b.g.time
        // A loud step close by gives you away.
        if (h?.by && h.loud > 0.62 && b.hostile(h.by)) { b.senses.tell(h.by); b.senses.sees = false; return 'fight' }
        if (b.t < 0.7) { b.face(b.last, 7); return } if (b.e.dist(b.last) > 1.2 && !b.e.legs.short) { b.mem.there = 0; b.e.goTo(b.last, { near: 0.9, speed: b.e.legs.speed * (h && h.loud > 0.4 ? 0.75 : 0.4) }); return }
        b.e.legs.stop(); b.mem.there += dt; peer(b, b.e.yaw); if (b.mem.there > 3) { b.senses.set('calm'); return 'idle' }
      } },
      fight(b) { const out = over(b); if (out) return out; const h = b.heard; if (h && b.g.time - h.time < 0.4) b.senses.seenAt = b.g.time; if (b.dist < b.o.range * 0.85 && b.sees && b.attack()) return 'swing'; if (b.sees) pursue(b, b.o.range * 0.4); else { b.e.goTo(b.last, { near: 0.8 }); if (b.e.dist(b.last) < 1.1 && b.senses.unseen > 0.8) { b.senses.set('lost'); return 'search' } } },
      swing(b) { if (!b.busy) return 'fight' },
    },
  },
  stalker: {
    about: 'Follows you unseen. Keeps away while you look at it, comes closer when you turn your back.', set: { speed: 5, sight: 40, fov: TAU, range: 1.2, damage: 24, cooldown: 3, windup: 0.35, notice: 0.1, memory: 30, calls: 0 },
    states: {
      fight(b) {
        const out = over(b); if (out) return out; const open = b.g.physics.clear(b.e.pos.clone().setY(b.e.pos.y + 1.2), b.target.pos.clone().setY(b.target.pos.y + 1.2)), looked = b.watched && open
        b.mem.eyed = looked ? (b.mem.eyed ?? 0) + 1 / 60 : Math.max(0, (b.mem.eyed ?? 0) - 1 / 120)
        if (!looked) { if (b.dist < b.o.range * 0.85 && b.attack()) return 'swing'; pursue(b, b.o.range * 0.4, b.dist > 9 ? undefined : b.e.legs.speed * 0.7); return }
        if (b.dist < b.o.range * 1.4 && b.attack()) return 'swing'
        if (b.mem.eyed > 0.35 && b.dist < 14) return 'melt'; b.e.legs.stop(); b.face()
      },
      swing(b) { if (!b.busy) return 'melt' },
      melt: { enter(b) { b.e.emit('hide'); const c = b.target && b.g.nav.cover(b.e, b.target, 18, { as: b.e }); b.mem.cover = c ?? null; if (!c && b.target) runAway(b, 20) }, tick(b) { if (b.mem.cover) b.e.goTo(b.mem.cover); if (b.t > 2.5 && (!b.watched || b.t > 6 || b.dist > 16)) { b.mem.eyed = 0; return 'fight' } } },
    },
  },
  turret: {
    keeps: true, about: 'Stands still, sweeps from side to side, locks on, fires bursts.', set: { sight: 22, fov: 1.6, range: 22, cooldown: 1.1, damage: 6, windup: 0.35, notice: 0.6, memory: 3, push: 2, calls: 0, shot: { speed: 34 } },
    states: {
      idle(b) { if (b.level === 'alert' || b.level === 'suspicious') return 'fight'; b.e.yaw = b.homeYaw + Math.sin(b.g.time * 0.7 + b.e.id) * 0.95 },
      look: () => 'fight',
      search(b) { if (b.level === 'calm') return 'idle'; if (b.level === 'alert') return 'fight'; b.e.yaw += Math.sin(b.t * 1.4) * 0.01 },
      fight(b) {
        if (b.level === 'calm') return 'idle'; if (b.level === 'lost') return 'search'; const p = b.sees && b.target ? b.target.pos : b.last, a = Math.atan2(p.x - b.e.pos.x, p.z - b.e.pos.z), rate = (1.6 + 2.6 * b.skill) / 60, d = Math.atan2(Math.sin(a - b.e.yaw), Math.cos(a - b.e.yaw)); b.e.yaw += clamp(d, -rate, rate)
        if (b.busy || !b.target || !b.sees || b.level !== 'alert') return; if (Math.abs(d) < 0.1 && b.dist < b.o.range && (b.mem.burst > 0 ? (b.cool('attack', 0), b.shoot({ windup: 0.02, recover: 0.09 })) : b.shoot())) b.mem.burst = b.mem.burst > 0 ? b.mem.burst - 1 : 2
      },
    },
  },
  animal: {
    about: 'Grazes with its herd, looks up when you come near, runs when you come too near.', peaceful: true, set: { speed: 6.5, sight: 15, fov: 5, notice: 0.7, hearing: 1.3, memory: 2.5, calls: 14, roam: 9, range: 1 },
    init(b) { b.mem.herd = b.e.name || (b.e as any).modelName || [...b.e.tags][0] },
    states: {
      idle(b) {
        if (b.level === 'alert') return b.dist < 7.5 || b.g.time - (b.mem.hurtAt ?? -9) < 1 ? 'fight' : 'look'; if (b.level === 'suspicious') return 'look'
        if (b.every('herd', 4)) { let x = 0, z = 0, n = 0; for (const q of b.ai.brains) if (q !== b && q.kind === 'animal' && q.mem.herd === b.mem.herd && q.e.dist(b.e) < 22) { x += q.e.pos.x; z += q.e.pos.z; n++ } if (n) { b.home.x += (x / n - b.home.x) * 0.35; b.home.z += (z / n - b.home.z) * 0.35; b.e.legs.stop() } }
        b.e.wander(b.o.roam, { at: b.home, rest: [3, 9] }); if (!b.e.legs.moving && b.every('eat', b.g.range(5, 9))) { b.play('eat', { fade: 0.3 }); b.e.emit('eat') }
      },
      look(b) { if (b.level === 'calm') return 'idle'; if (b.g.time - (b.mem.hurtAt ?? -9) < 1 || (b.level === 'alert' && b.dist < 7.5) || (b.heard && b.heard.loud > 0.75)) return 'fight'; b.e.legs.stop(); b.face(b.last, 6); if (b.level === 'alert' && b.t > 3 && b.dist > 11) { b.senses.set('calm'); return 'idle' } },
      search: () => 'idle',
      fight(b) { if (b.t === 0) b.e.emit('scared', b.target); const t = runAway(b, 19); if (t.done || b.t > 7) { b.senses.set('calm'); return 'idle' } },
    },
  },
  villager: {
    about: 'Goes about the day, turns to you and greets when you come by, runs home from trouble.', peaceful: true, set: { speed: 4.4, sight: 12, fov: 3.5, notice: 0.4, roam: 14, calls: 0, foe: (e: any) => e.team === 'enemy' || e.is('enemy') },
    states: {
      idle(b) {
        if (b.level === 'alert') return 'fight'; const e = b.e, p = b.g.players.map((q) => q.entity).find((x) => x?.alive && x.dist(e) < 4.2 && b.senses.canSee(x, 5)) as any
        if (p && !(b.mem.bored > b.g.time)) { if (b.mem.met !== p.id) { b.mem.met = p.id; b.mem.stay = b.g.time + 6; if (b.every('greet', 18)) { b.play('wave', { upper: 0.9 }); e.emit('greet', p) } } e.legs.stop(); b.face(p, 6); gaze(e, p); if (b.g.time > b.mem.stay) b.mem.bored = b.g.time + 9; return }
        if (b.mem.met) { b.mem.met = undefined; gaze(e) }
        const l = b.o.places; if (!l?.length) { e.wander(b.o.roam, { at: b.home, rest: [2.5, 8] }); return }
        if (b.mem.to === undefined) { b.mem.to = b.g.int(0, l.length - 1); b.mem.rest = b.g.range(3, 9) } if (e.legs.order?.kind !== 'goTo') { if (e.dist(l[b.mem.to]) < 1.6 || e.legs.short) { if ((b.mem.rest -= 1 / 60) < 0) b.mem.to = undefined } else e.goTo(l[b.mem.to], { walk: true, near: 1.1 }) }
      },
      look(b) { if (b.level === 'calm') return 'idle'; if (b.level === 'alert') return 'fight'; b.face(b.last, 4) }, search: () => 'idle',
      fight(b) { if (b.level === 'calm') return 'idle'; if (b.t === 0) b.e.emit('scared', b.target); if (b.target && b.dist < 6) runAway(b, 12); else b.e.goTo(b.home, { near: 1 }); if (b.t > 8 && !b.sees) b.senses.set('calm') },
    },
  },
  companion: {
    about: 'Stays at your side, fights whoever attacks you, and catches up when left behind.', peaceful: true, start: 'follow', set: { speed: 6, sight: 16, fov: TAU, range: 1.4, damage: 9, aggression: 0.8, notice: 0.15, memory: 3, calls: 0 },
    init(b) { if (armed(b) && b.o.range < 4) b.o.range = 14 },
    states: {
      ...gun, ...blade,
      follow(b) {
        const L = (b.o.leader ?? b.g.player?.entity) as Entity | undefined, e = b.e; if (!L) return; if (!e.team) e.team = L.team ??= 'heroes'
        if (b.level === 'alert' && b.target && L.dist(b.target) < 13) return 'fight'; const d = e.dist(L)
        if (d > 30 || (d > 12 && e.legs.short)) { const p = b.g.nav.random(L, 3, { as: e }); if (p) { e.legs.stop(); e.pos.set(p.x, p.y + e.legs.foot, p.z); e.vel.set(0, 0, 0); e._snap(); e.emit('teleport') } return }
        // Beside and a little behind, not in the way.
        if (b.mem.go ? d > 2.6 : d > 4.4) { b.mem.go = true; const y = L.yaw + (e.id % 2 ? 2.2 : -2.2); if (d > 6 || !b.g.nav.straight(e, L, { as: e })) e.chase(L, { near: 2.4 }); else e.goTo([L.pos.x + Math.sin(y) * 2, L.pos.y - ((L as any)._legs?.foot ?? 0), L.pos.z + Math.cos(y) * 2], { near: 0.5, speed: Math.max(walking(b), Math.hypot(L.vel.x, L.vel.z) * 1.12) }) } else { b.mem.go = false; e.legs.stop(); if (e.age % 6 < 2) b.face(L, 3) }
      },
      idle: () => 'follow', look: () => 'follow', search: () => 'follow',
      fight(b, dt) { const L = (b.o.leader ?? b.g.player?.entity) as Entity | undefined; if (!b.target || b.level !== 'alert' || (L && (b.e.dist(L) > 17 || L.dist(b.target) > 19))) { b.done(); b.senses.set('calm'); return 'follow' } return ((armed(b) ? gun.fight : blade.fight) as any)(b, dt) },
    },
  },
  boss: {
    about: 'Attacks in patterns you can learn: combo, slam, charge, leap, spin, volley, fan, summon, rest. New ones as its health falls.', set: { speed: 4.4, sight: 60, fov: TAU, notice: 0.1, memory: 999, range: 2.2, damage: 16, push: 8, windup: 0.6, cooldown: 0.4, calls: 0 },
    init(b) { b.mem.phase = 0; b.mem.step = 0; b.mem.pace = 1 },
    states: {
      fight(b) {
        const l = b.o.phases ?? PHASES, p = phaseOf(b); if (p !== b.mem.phase || !b.mem.begun) return 'phase'; if (!b.target) { b.e.legs.stop(); return b.level === 'calm' ? 'idle' : undefined }
        if (!b.mem.busy) { const list = l[p].pattern, a = list[b.mem.step++ % list.length], fn = typeof a === 'function' ? a : BOSS[a]; if (!fn) { b.mem.busy = true; b.g.after(1, () => { b.mem.busy = false }); throw new Error(`There is no boss attack called "${a}".\n  Fix: use ${Object.keys(BOSS).join(', ')}, or a function (b) => { … }.`) } b.mem.busy = true; b.e.emit('attack_begin', typeof a === 'string' ? a : 'own'); Promise.resolve(fn(b)).then(() => b.wait(0.35 / b.mem.pace)).then(() => { b.mem.busy = false }) }
      },
      phase: { enter(b) { const l = b.o.phases ?? PHASES; b.mem.phase = phaseOf(b); b.mem.step = 0; b.mem.busy = false; b.mem.rush = null; b.mem.pace = l[b.mem.phase].pace ?? 1; const first = !b.mem.begun; b.mem.begun = true; if (first) { l[0].enter?.(b); return 'fight' } b.act = null; b.e.legs.stop(); b.e.safe = Math.max(b.e.safe, 1.5); b.play('roar', { seconds: 1.4 }); b.e.emit('phase', b.mem.phase + 1); l[b.mem.phase].enter?.(b) }, tick(b) { b.face(undefined, 4); if (b.t > 1.5) return 'fight' } },
    },
  },
  wander: { about: 'Strolls about and minds nobody.', peaceful: true, set: { roam: 9, sight: 0, hearing: 0 }, states: { idle(b) { b.e.wander(b.o.roam, { at: b.home }) } } },
  flee: { about: 'Runs from its foes and otherwise strolls about.', peaceful: true, set: { speed: 5.5, sight: 14, fov: 4.5, roam: 7, notice: 0.15, memory: 2 }, states: { fight(b) { const t = runAway(b, 16); if (t.done || b.level === 'calm') { b.senses.set('calm'); return 'idle' } }, look(b) { if (b.level === 'alert') return 'fight'; if (b.level === 'calm') return 'idle'; b.face(b.last) }, search: () => 'fight' } },
}
