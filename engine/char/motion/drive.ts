// How fast he goes and how he gets there: from the stick to m/s, on the ground, in the air. Two ways of answering: 'flow' gathers speed, turns
// in arcs and keeps what it has; 'crisp' is there at once, with the numbers from before the motion system (people.ts, creature-walk.ts).
// The table stands here because the look and the sliders of the Playground go by it too: it is read on every step, so it may be changed while playing.
import { Vector3 } from 'three'
import { clamp, lerp, smooth, wrapAngle } from '../../core/math'
import { STEP } from '../../core/time'
import type { HandlingOptions } from '../skills'
import type { Body } from './body'
import { HELP } from './law'
import type { HeroMove, V3 } from './move'

/** Metres, seconds, radians. Speeds in shares of his run unless it says m/s; m/s² are those of somebody who runs 5.5 m/s, and grow with his run. */
export const DRIVE = {
  /** Stick: run · push^log2(run / walk), never below this share of his run. */ least: 0.08,
  /** Sprint blends in between these shares of a push. */ sprint: [0.4, 0.8],
  /** First step at once, then m/s² × (1.15 - .75 · v / asked). */ first: 0.3, gather: 22,
  /** m/s²: stick let go, and a lower stick. */ stop: 24, ease: 16,
  /** Radians a second: standing, at a run, at a sprint; and how much less speed a tight turn asks for, from how many radians left. */ turn: [22, 8, 5.5], tight: [0.3, 1.2],
  /** Stick more than so many radians off his course, above this speed: brakes at m/s², then the first step the new way. */ skid: [2.09, 0.55, 26],
  /** Over his top he loses m/s²; no move makes him faster than this share of a sprint, so skilled hands win no more than that; on hills it is the other. */ bleed: 6, cap: [1.15, 1.7],
  /** On the ground another move just as one ends keeps what he has: seconds between the two, seconds it lasts, share that is left of what he loses meanwhile, and shares of a sprint that each of them gives. */ links: [0.1, 1.3, 0.2, 0.04],
  /** Share of speed that a grade of 1 takes uphill, and gives downhill. */ grade: [0.35, 0.1],
  /** In the air: m/s² of the stick, m/s² lost without it, radians a second he comes round, share of the rise left by a tap. */ air: 16, drift: 3.6, round: 6, tap: 0.62,
}
/** Where in the stance of a foot he is with his first step, and with that on which he comes down from a flight: shares of the round, at a walk and at a run. So the other foot leaves at once, and the hips have no way to sink. */
const SETS_OFF = [0.2, 0.12], COMES_DOWN = [0.17, 0.02]
const strideAt = ([walk, run]: number[], e: Body['e'], v: number) => lerp(walk, run, clamp((v - e.walkSpeed) / Math.max(0.1, e.speed - e.walkSpeed)))
/** Below this share of his run he turns on the spot: at once. From this push on the stick is at its rim: what travels to other machines is rounded. */
const SPOT = 0.18, RIM = 0.994
/** The table with what a game says over it. */
export function tuned(o: HandlingOptions): typeof DRIVE {
  const own: Partial<typeof DRIVE> = {}; for (const k of ['gather', 'stop', 'air'] as const) if (o[k] !== undefined) own[k] = o[k]
  if (o.turn !== undefined) { const [stand, run, sprint] = DRIVE.turn; own.turn = [Math.max(stand, o.turn), o.turn, o.turn * sprint / run] } if (o.skid !== undefined) own.skid = [DRIVE.skid[0], DRIVE.skid[1], o.skid]
  return Object.assign(Object.create(DRIVE), own)
}
/** Steps a second at a speed, for somebody 1.78 m tall. */
const CADENCE = [[0, 0.2], [0.45, 1.3], [0.95, 1.65], [1.4, 2], [3, 2.6], [5.5, 2.9], [8.25, 3.3], [12, 3.7]] as const
/** How many feet come down in a second at v m/s. Long legs take fewer and longer steps, and the shortest no more than one can still tell from one another. */
export function stepsAt(v: number, height = 1.78) {
  const k = Math.sqrt(height / 1.78), s = v / k; let i = 1; while (i < CADENCE.length - 1 && s > CADENCE[i][0]) i++
  const lo = CADENCE[i - 1], hi = CADENCE[i]; return Math.min(6.4, Math.max(0, lo[1] + (hi[1] - lo[1]) * (s - lo[0]) / (hi[0] - lo[0])) / k)
}
/** As tall as somebody grown whose legs are like his: his steps go by that. A toy is all head, and patters. */
export const leggy = (e: { readonly height: number; readonly _legLength?: number }) => e.height * Math.min(1, (e._legLength ?? 0.5) / 0.44)
/** Steps a second of a move that says how long its steps are, or that he goes in it as always. legs: see leggy(). */
export const paceOf = (stride: HeroMove['stride'], v: number, height: number, legs = height) => !stride || stride === true ? stepsAt(v, legs) : v / ((typeof stride === 'number' ? stride : stride(v, legs / height)) * height / 1.78)

/** The speed by which his feet go. Who gathers speed sets off with short quick steps, and who stops has another foot on the ground before he stands. */
export function hurry(b: Body, v: number) { const { asked: a, quick } = b; return b.quick = a > v ? lerp(v, a, 0.45) : Math.max(v, Math.min(quick, v + 5 * b.e.speed / 5.5) - (a > 0 ? 24 : 6) * STEP) }

/** How much somebody limps, 0..1: from half of his health down. */
export const limpOf = (c: { alive: boolean; hp: number; maxHp: number }) => c.alive && c.maxHp > 0 && c.hp < Infinity ? clamp((0.5 - c.hp / c.maxHp) / 0.35) : 0
/** Shares of a round by which the good leg of somebody who limps, the left one, stands longer than on sound legs, and the bad one comes down later and stands shorter: at a walk, at a run. */
export const LAME = [0.1, 0.05]
/** m/s from which on somebody grown leaps over stairs by the round of his gait: just above a run. Below that he takes them two at a time at most. */
export const LEAPS = 5.7
/** Nobody gets further up with one step than so many times the length of his leg. */
export const SHORT = 1.1
/** On stairs his feet go so many times a second at most, and more so with each m/s: up and down, and never more than the last. Whoever leaps goes on leaping until he is so slow. */
const STAIRS = { up: [3.2, 1.1], down: [1.12, 1.6], most: 8.4, still: 4.8 }
/** How many treads he takes with one step: no more than he has to for that. So at a run he takes two at a time, and at a sprint he leaps up three; down he then flies over nearly as many as on the level. was: how many it has been so far on these stairs. */
export function treadsAt(v: number, tread: number, up: boolean, height = 1.78, was = 0, rise = 0) {
  // Legs too short for two of them take each one by itself, and one hears every one of them as long as an ear can follow.
  if (up && 2 * rise > SHORT * 0.44 * height) return Math.max(1, Math.ceil(v / (tread * 9.5)))
  const k = Math.sqrt(height / 1.78), s = v / k, { most } = STAIRS; if (!up && s > 6.75) return Math.max(1, Math.round(v / (1.35 * stepsAt(v, height) * tread) - 0.2), Math.ceil(v / (tread * most)))
  const [still, more] = up ? STAIRS.up : STAIRS.down, x = v / (tread * Math.min(most, (still + more * s) / Math.min(1, k))), n = was && Math.abs(x - was + 0.5) < 0.62 ? was /* not to and fro */ : Math.max(1, Math.ceil(x - 0.02)); return s > (was > 2 ? STAIRS.still : LEAPS) ? n : Math.min(2, n)
}
/** Steps a second on stairs: each of them is so many whole treads long that every foot comes down on the middle of one. */
export const onTreads = (b: Body, v: number, steps: number) => (b.treads = b.tread > 0 && b.asked > 0 ? treadsAt(v, b.tread, b.flight.rise > 0, b.leggy, b.treads, b.flight.rise) : 0) ? v / (b.tread * b.treads) : steps
/** Counts the stairs that he goes up or down, when his way has taken him so many metres on and so much higher than the ground is steep. */
function stairs(b: Body, far: number, up: number) {
  const F = b.flight; F.since += far; if (Math.abs(up) > 0.06 && Math.abs(up) < 0.45) { if (F.since > 1 || F.rise * up < 0) F.n = F.long = 0; else { F.n += Math.max(1, Math.round(up / (F.rise || up))); F.long += F.since } if (!F.n) F.rise = up; F.since = 0; b.tread = F.n ? F.long / F.n : 0 }
  else if (F.since > Math.max(0.5, 1.8 * b.tread)) { b.tread = 0; if (F.since > 1) F.rise = 0 }
}

// ---- what is asked of him ----
/** From a push of the stick to m/s: one curve without a step in it, through nothing, his walk at half a push, his run at a whole one. */
export const speedOf = (push: number, run: number, walk: number) => push <= 0 ? 0 : push >= 1 ? run : run * Math.max(DRIVE.least, Math.pow(push, Math.max(0.3, Math.log2(run / walk))))
/** The push that asks for a speed: whoever plays by the stick and knows how fast he wants to go. */
export const pushFor = (speed: number, run: number, walk: number) => speed <= 0 ? 0 : speed >= run ? 1 : Math.pow(speed / run, 1 / Math.max(0.3, Math.log2(run / walk)))
/** Reads the stick, or the orders of his code: b.top is his speed if it were pushed all the way. */
export function ask(b: Body) {
  const e = b.e, p = b.pad.push, all = p > (b.plane ? 0.95 /* up or down as well, on keys */ : RIM), s = b.pad.sprint, from = DRIVE.sprint[0], to = DRIVE.sprint[1]; let top = b.runs ? e.speed : e.walkSpeed
  if (b.ways.swim && b.ways.afloat(b)) top = e.speed * b.ways.swim[b.sprints ? 1 : 0]; else if (e.crouching) top = e.walkSpeed * 0.85
  else if (!b.steered) { if (b.sprints) top = e.sprintSpeed } else if (p < 1e-6) top = !b.ways.eager ? e.walkSpeed : s > 0 ? e.sprintSpeed : e.speed
  else { const k = b.sprints ? s * (all ? 1 : clamp((p - from) / (to - from))) : 0, foot = speedOf(all ? 1 : p, e.speed, e.walkSpeed); top = k <= 0 ? foot : k >= 1 ? e.sprintSpeed : lerp(foot, e.sprintSpeed, k); if (!all) top /= p }
  // Water at his thighs holds him back.
  if (b.sunk > 0.1 * b.h) top *= 1 - 0.5 * smooth(0.1, 0.62, b.sunk / b.h)
  b.top = top * e.pace * e._slow * (e.charging! > 0 ? 0.35 : e.blocking ? 0.45 : 1)
}

// ---- going ----
/** Goes on by the stick for one step: on the ground with a share of the speed it asks for, in the air with a share of its power. */
export function travel(b: Body, share: number, air: number) {
  const e = b.e, still = e.rooted > 0; share *= b.legs; b.asked = still ? 0 : Math.min(b.crawl, b.top * Math.hypot(e.wish.x, e.wish.z))
  // Whoever is held, thrown, strafing or afloat goes by today's numbers.
  const S = e.skills, thrown = S.keep > 0 && !still && !b.ways.bound(b); if (!thrown) { S.keep = 0; if (!b.flows || e.strafe || still || b.ways.bound(b)) { b.ways.crisp(b, share, air); return } }
  if (b.m.grounded) ground(b, share); else sky(b, air); carry(b); b.ways.flow?.(b)
  // What a rope has thrown keeps its speed in the air, whoever it is, and runs out on the ground.
  if (thrown) S.keep = b.speed <= e.speed ? 0 : Math.min(S.keep, b.m.grounded ? 0.5 : 9) - STEP
}
/** Loses grip m/s each second, bent by a share of the stick. */
export function slide(b: Body, grip: number, steer: number) {
  const v = b.e.vel, s = Math.hypot(v.x, v.z), now = Math.max(0, s - grip * b.e.speed / 5.5 * STEP); if (s > 1e-6) { v.x *= now / s; v.z *= now / s }
  if (steer > 0 && now > 0.5 && b.pad.push > 0.2) { const r = turnAt(b, now) * steer * STEP, a = Math.atan2(v.x, v.z), y = a + clamp(wrapAngle(Math.atan2(b.pad.way.x, b.pad.way.z) - a), -r, r); v.x = Math.sin(y) * now; v.z = Math.cos(y) * now; if (!b.e.strafe) b.e.yaw = y }
  carry(b)
}
/** Radians a second at a speed. How quickly a game lets him turn counts here too: 14 is what everybody has. */
const turnAt = (b: Body, s: number) => { const e = b.e, T = b.hand.turn, r = e.speed; return (s < r ? lerp(T[0], T[1], smooth(0, 1, s / r)) : lerp(T[1], T[2], clamp((s - r) / Math.max(0.1, e.sprintSpeed - r)))) * (e.turnRate ?? 14) / 14 }
/** Turns the body towards an angle, by so many radians at most. */
const turnTo = (b: Body, to: number, most: number) => { if (b.e.strafe) return; if (b.plane) b.e.skills.turn(Math.sin(to), Math.cos(to), STEP); else b.e.yaw += clamp(wrapAngle(to - b.e.yaw), -most, most) }

/** Straight into a wall is less than that, of what the stick points along it: he only leans on it. */
const LEANS = 0.25
/** The wall that he pushes against, by the way out of it: in a corner of two the one along which he gets away, or null, if either way along them leads into the other. */
function wallOf(b: Body): V3 | null | undefined {
  const { m, nook: { a, b: c, at }, pos: p, pad: { way: w } } = b; if (m.nook) { a.copy(m.wallNormal); c.copy(m.nookNormal); at.copy(p) } else if ((p.x - at.x) ** 2 + (p.z - at.z) ** 2 > 0.0009 || Math.abs(p.y - at.y) > 0.3) return m.wall ? m.wallNormal : undefined
  const A = w.x * a.x + w.z * a.z, C = w.x * c.x + w.z * c.z, k = a.x * c.x + a.z * c.z; if (A >= 0 || C >= 0) return A < 0 ? a : C < 0 ? c : undefined
  const off = (into: number, other: number) => { const l = Math.sqrt(Math.max(0, 1 - into * into)); return l > LEANS && other - into * k > -0.15 * l }; return off(A, C) ? a : off(C, A) ? c : null
}
function ground(b: Body, share: number) {
  const e = b.e, v = e.vel, m = b.m, H = b.hand, run = e.speed, k = run / 5.5, dt = STEP; let s = Math.hypot(v.x, v.z), want = b.asked * share, { x, z } = b.pad.way; const asks = Math.atan2(x, z)
  // Before what he is about to use or to pick up he digs his heels in.
  const heels = b.work?.past || b.lead && b.work?.spot && !b.lead.bends ? 1.6 : 1; if (want > 0) b.stops = false; else { if (!b.stops && s > 0.7 * run) b.ways.brakes?.(b, s); b.stops = true; const now = Math.max(0, s - H.stop * heels * k * dt); if (s > 0) { v.x *= now / s; v.z *= now / s } return }
  // On a beam his way is bent back onto it while the stick points roughly along it. Who walks off it all the same fights for his balance first.
  if (m.ground && b.steered && !m.wall && !e.strafe && !b.plane) {
    const t = b.around.keeps(b.pad.way, HELP.keep[0]); if (t) { const c = Math.cos(t), n = Math.sin(t), was = x; x = x * c + z * n; z = z * c - was * n } else if (t === 0) b.wavers = 0
    else if (want < 0.6 * run && s < 0.7 * run && b.wavers < HELP.keep[2]) { b.wavers += dt; b.asked = 0; const now = Math.max(0, s - H.stop * k * dt); if (s > 0) { v.x *= now / s; v.z *= now / s } return }
  }
  // Against a wall, what is left of the push goes along it, and he keeps in touch with it. Straight into it he only leans on it.
  let touch = 0; const w = wallOf(b), into = w ? x * w.x + z * w.z : 0; if (w === null) { if (!b.work?.handle) turnTo(b, Math.atan2(x, z), H.turn[0] * dt); v.x = x * 0.4; v.z = z * 0.4; return }
  if (w && into < 0) {
    const tx = x - w.x * into, tz = z - w.z * into, l = Math.hypot(tx, tz), leans = l <= LEANS; if (leans) want = Math.min(want, H.first * run); else { x = tx / l; z = tz / l; want *= l; touch = 0.4 }
    // Along a wall there is no room to come about in an arc: he brakes, and goes the other way from there. Whoever only leans on it comes to a stand, but for the little that leads him round a tree.
    const a = v.x * w.x + v.z * w.z, sx = v.x - w.x * a, sz = v.z - w.z * a, t = Math.hypot(sx, sz), back = sx * tx + sz * tz < 0, least = leans && !back ? want * l : 0
    if (t > 0.05 && (back || leans && t > least + 0.02)) { const now = Math.max(least / t, 1 - H.skid[2] * k * dt / t); v.x = sx * now - w.x * 0.4; v.z = sz * now - w.z * 0.4; return }
  }
  const n = m.normal, slope = -(n.x * x + n.z * z) / Math.max(0.3, n.y); const level = n.y > 0.996, treads = level && b.flight.since < 0.6 /* metres ago he took one */; b.grade += ((treads ? b.around.grade() : 0) - b.grade) * 0.18; const up = level ? b.grade : slope; want *= up > 0 || treads /* down stairs nobody is quicker */ ? 1 - H.grade[0] * Math.min(1, up > 0 ? up : -up / 2) : 1 + H.grade[1] * Math.min(1, -up)
  // Keep facing a handle during the last sidestep. Chasing the direction
  // of a few centimetres of correction spins him around in front of it.
  const face = b.work?.handle && (!b.lead?.way || b.lead.stops) ? b.lead?.yaw : undefined
  const to = Math.atan2(x, z); let way = to, left = 0
  if (s < SPOT * run || face !== undefined && s < 2.3) {
    const by = wrapAngle(to - e.yaw)
    if (s < 0.05) b.phase = strideAt(SETS_OFF, e, want) + ((Math.abs(by) > 0.52 ? by > 0 : b.phase >= 0.5) ? 0.5 : 0)
    if (face === undefined && !b.plane && !e.strafe) e.yaw = to
  } else {
    const at = Math.atan2(v.x, v.z), r = turnAt(b, s) * dt
    left = wrapAngle(to - at)
    const d = clamp(left, -r, r)
    way = at + d; left -= d
  }
  // A tight turn asks for less. The first step is taken at once, the rest gathers; what is over his top bleeds away.
  const goal = want * (1 - H.tight[0] * clamp(Math.abs(left) / H.tight[1])), first = Math.min(goal, H.first * run); if (s < first) s = first
  if (s < goal) s = Math.min(goal, s + H.gather * k * (1.15 - 0.75 * s / goal) * dt); else s = Math.max(goal, s - (heels > 1 ? H.stop * heels : s > want && b.pad.push > 0.9 ? H.bleed * (b.linked > 0 ? H.links[2] : 1) : H.ease) * k * dt)
  v.x = Math.sin(way) * s; v.z = Math.cos(way) * s; if (w && touch) { v.x -= w.x * touch; v.z -= w.z * touch }
  // He turns at once to where the stick points. To where something else takes him he comes round softly first and then faster, and not at a blow back from it either: a wall turns him, a post that he runs into the side of hardly does.
  const away = face === undefined && Math.abs(wrapAngle(way - asks)) > Math.abs(wrapAngle(e.yaw - asks)); b.taken = away ? Math.min(0.15, b.taken + dt) : Math.max(0, b.taken - 2 * dt)
  turnTo(b, face ?? way, (face !== undefined && b.work?.onWall ? 11 : away ? 60 * b.taken : b.taken ? 9 : H.turn[0]) * dt)
}
const _d = new Vector3()
function sky(b: Body, air: number) {
  const e = b.e, v = e.vel, H = b.hand, k = e.speed / 5.5, { way, push } = b.pad; let s = Math.hypot(v.x, v.z)
  // Help that nobody notices: his head is led round the corner of a ceiling, and where a jump turns down it gets the little that it lacks to reach a top.
  if (v.y > 1.5) { if (b.around.corner(_d)) e.pos.addScaledVector(_d, 3.5 * STEP) } else if (v.y < 0 && v.y >= -b.m.pull(0, b.held) * STEP - 1e-9 && s > 0.4 * e.speed && push > 0.5 && Math.abs(b.pad.turn) < 0.6) { const more = b.around.short(); v.x *= more; v.z *= more; s *= more }
  if (push < 0.05) { const now = Math.max(0, s - H.drift * k * STEP); if (s > 0) { v.x *= now / s; v.z *= now / s } return }
  // What he has he keeps: the stick bends it, brakes it, and adds to it only up to what it asks for.
  const a = H.air * k * air * (e.airControl ?? 0.55) / 0.55 * STEP, most = Math.max(s, b.asked); v.x += way.x * a; v.z += way.z * a; const now = Math.hypot(v.x, v.z); if (now > most) { v.x *= most / now; v.z *= most / now }
  turnTo(b, Math.atan2(way.x, way.z), H.round * Math.min(1, air * 2) * STEP)
}
/** The way itself: he falls, goes through Mover, and lands. */
export function carry(b: Body) {
  const m = b.m, v = b.e.vel, flew = m.air, before = m.grounded, { x, y, z } = b.e.pos, { normal: n } = m, steep = before ? (n.x * v.x + n.z * v.z) / Math.max(0.3, n.y) * STEP : 0; b.carried = true
  if (!m.grounded) { m.fall(STEP, b.held); if (v.y <= -1.7) b.rising = b.whole = false; b.fell = Math.min(b.fell, v.y) }
  const up = v.y, fast = b.speed; b.shift(); if (up > 3 && v.y <= 0 && !m.grounded) b.ways.bumps?.(b, up); if (before && m.wall && b.met > 2 && b.met > 0.8 * fast) b.ways.meets?.(b, b.met); if (b.flows) { const p = b.e.pos; if (before && m.grounded && (m.ground?.body?.kind ?? 'static') === 'static') stairs(b, Math.hypot(p.x - x, p.z - z), p.y - y + steep); else b.tread = b.grade = 0 }
  b.off = m.grounded ? 0 : b.off + STEP; if (m.grounded && !before && flew > 0.12) { b.ways.landed(b, -b.fell, flew); if (b.flows) b.phase = (b.phase < 0.5 ? 0.5 : 0) + strideAt(COMES_DOWN, b.e, b.speed) /* on the foot that was to come next */ } if (m.grounded) b.fell = 0
}
