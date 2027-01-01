// Down walls, off them, along them and up them. Rows 15 and 20 of the plan.
import { Vector3 } from 'three'
import type { Entity } from '../../../core/entity'
import { angleTo, clamp, smooth, yawOf } from '../../../core/math'
import { STEP } from '../../../core/time'
import { t as text } from '../../../ui/lines'
import { strains } from '../airs'
import type { Body } from '../body'
import { rideOn, rides } from '../holding'
import { gripOn } from '../knobs'
import { HELP } from '../law'
import type { Grip, HeroMove, LimbName, MoveSet, Palm, Side, V3, Wall } from '../move'

const _a = new Vector3(), TWO = [1, -1], HANDS = ['handL', 'handR'] as const, FEET = ['footL', 'footR'] as const
/** Is there a wall to jump off beside him? One that he has just left counts for a moment. Its direction goes to b.out. */
function wallBeside(b: Body): boolean {
  const { e, m, plane: k } = b, w = e.wish; if (e.g.time - b.besideAt < HELP.wall[1]) { b.out.copy(b.beside); return true }
  // Whoever brushes along one has it beside him, wherever the stick points.
  if (b.flows && m.wall && Math.abs(m.wallNormal.y) < 0.3) { b.out.copy(m.wallNormal).setY(0).normalize(); return true }
  const y = e.pos.y + b.h * 0.45, r = b.r + 0.22, some = w.lengthSq() > 0.1
  for (const s of TWO) {
    const x = k === 'z' ? 0 : k ? s : some ? w.x * s : Math.sin(e.yaw), z = k === 'z' ? s : k ? 0 : some ? w.z * s : Math.cos(e.yaw), l = Math.hypot(x, z), h = b.around.cast(e.pos.x, y, e.pos.z, x / l, 0, z / l, r)
    if (h && Math.abs(h.normal.y) < 0.3) { b.out.set(h.normal.x, 0, h.normal.z).normalize(); return true } if (!k && !some) return false
  } return false
}
/** Is he about to touch a wall that he can kick off? A press waits for it. */
export function wallSoon(b: Body) { const [early] = HELP.wall; if (!b.e.skills.wall || b.pad.since('jump') > early - STEP) return false; const w = b.around.ahead(early); return !!w && w.gap < b.r + 0.22 + b.speed * early && w.top > b.h * 0.8 }
/** Whoever falls faster than this, m/s, no longer runs along a wall, however he comes at it: it catches him. */ const DROPS = 7
/** Off the wall that b.out points away from, with a share of the speed he had along it. The same one again throws him only half as high. The foot already coming forward goes to the wall at knee height, before the body gets out of reach. */
export function kick(b: Body) {
  const e = b.e, n = b.out, v = b.vel, again = b.same.dot(n) > 0.9, along = (v.x * n.z - v.z * n.x) * (b.since('wall_run') < 0.2 ? 0.8 : 0.5); b.same.copy(n); e._fresh(); b.dashes = e.skills.dashes; b.sailed = 0
  const h = b.around.cast(b.pos.x, b.pos.y + b.h * 0.3, b.pos.z, -n.x, 0, -n.z, b.r + 0.4); if (h) b.hold(FEET[b.phase < 0.5 ? 1 : 0], gripOn(b.around.owner(h), 'point', 'flat', _a.set(b.pos.x - n.x * h.timeOfImpact, b.pos.y + b.h * 0.36, b.pos.z - n.z * h.timeOfImpact), n), 0.04)
  b.how = 'wall'; b.leap(again ? 0.5 : 1.05); const out = 1.12 * b.run; v.x = n.x * out + n.z * along; v.z = n.z * out - n.x * along; if (!e.strafe && Math.abs(angleTo(e.yaw, yawOf(v.x, v.z))) > 1.2 /* else he turns in flight */) e.yaw = yawOf(v.x, v.z); b.lock = 0.18; b.again = 0.1; b.besideAt = -9; flies(b)
}
const flies = (b: Body) => { const e = b.e, n = b.out; e.g.fx?.('step', _a.set(e.pos.x - n.x * b.r, e.pos.y + b.h * 0.2, e.pos.z - n.z * b.r), { amount: 1.5 }) }
/** He flies, and looks where he flies to, wherever the stick points; the foot that has pushed him off lets go when its leg is straight. */
export const pushed = (b: Body) => { if (b.t > 0.12) b.drop(); const y = b.yaw; b.fly(0.5); if (b.speed > 0.4 * b.run && !b.e.strafe) b.yaw = y + clamp(angleTo(y, b.course), -9 * STEP, 9 * STEP) }

// ---- hands and feet that go along a wall with him ----
/** One of them: so many metres over his feet, and so much further out or ahead than its joint. x of it is how far the wall is from his middle, which the step says anew. */
const slides = (b: Body, host: Entity | undefined, palm: Palm, y: number, z: number, x = b.r): Grip => { const g = gripOn(host, 'plane', palm, { x: 0, y: 0, z: 0 }, b.out); g.at = { x, y, z }; return g }
/** Which of his hands is nearer to the wall he runs along. */
const near = (b: Body): Side => Math.cos(b.yaw) * b.out.x - Math.sin(b.yaw) * b.out.z < 0 ? 0 : 1

// ---- along a wall ----
/** Rounds a second in which his feet go on a wall; how much of a round each stands there: as long as his leg reaches; and how much sooner it sets out for the next place. */
const PACE = 1.75, stands = (b: Body, s: number) => clamp(0.64 * b.h * PACE / s, 0.16, 0.36), SOON = 0.16
/** A wall on this side that he goes along, that is near and high enough and goes on for a step at least, and that the stick leans on. */
function beside(b: Body, s: Side): boolean {
  const w = b.around.side(s), v = b.vel, { way } = b.pad; if (!w || w.gap > b.r + 0.3 || w.top < b.h * 1.2 || way.x * w.out.x + way.z * w.out.z > -0.12 || b.ran.dot(w.out as Vector3) > 0.9) return false
  const into = -(v.x * w.out.x + v.z * w.out.z) / b.speed; if (into > 0.82 || into < -0.2 || w.host?.is('slippery')) return false; const k = 0.7 / b.speed, h = b.around.cast(w.at.x + v.x * k + w.out.x * b.r, w.at.y, w.at.z + v.z * k + w.out.z * b.r, -w.out.x, 0, -w.out.z, b.r * 2 + 0.3); if (!h || h.timeOfImpact < 1e-3) return false; b.found = w; return true
}
/** What he has for a run along a wall: his speed, and most of what the wall took as he bumped into it. Whoever comes more along it than at it loses nothing; from straighter on his feet have to turn him first. */
function brings(b: Body, n: V3): number { const v = b.vel, into = Math.max(0, -(v.x * n.x + v.z * n.z)), on = Math.sqrt(Math.max(0, b.speed ** 2 - into ** 2)); return Math.min(Math.hypot(on, b.m.wall ? b.met : into), 1.3 * on) }

/** Is he in the middle of a somersault? Nobody finds a foothold like that. */
function tumbles(b: Body): boolean { const { rise, look: { turn } } = b.body.shown; return !!rise && turn?.axis === 'x' && b.body.t < 0.75 * (turn.by ?? 1) * 2 * Math.sqrt(2 * b.e.jumpHeight * rise / b.m.pull(1, false)) }
/** Two steps up a wall, m/s: so fast at least, so fast out of the second one, and so fast at most, if he does not rise as fast already. */
const STEPS = [4.4, 2.6, 6.5]
/** Metres that they bring him up at the most. */ export const upWall = (b: Body) => 0.22 * STEPS[2] + STEPS[1] ** 2 / (2 * b.m.pull(1, false))

export const wall: MoveSet = {
  wall_slide: { of: 'wall', like: 'wall', on: 'air', say: text`Push into a wall while you fall.`, hands: 1, starts: { world: 'air' }, cut: { dash: 0, jump: 0, roll: false, crouch: false, world: false },
    when: (b: Body) => {
      const m = b.m, n = m.wallNormal, e = b.e, a = b.around, p = e.pos, r = b.r + 0.25; if (b.again > 0 || !m.wall || e.wish.dot(n) >= -0.3) return 'he does not push into a wall'; if (b.vel.y >= 0.5 || m.air <= 0.12) return 'he does not fall yet'; if (b.flows && tumbles(b)) return 'he is head over heels'; if (b.flows && b.vel.y > -DROPS && b.speed > 0.5 * b.run && e.wish.dot(n) > -0.72) return 'he flies along it'
      const h = a.cast(p.x, p.y + b.h * 0.75, p.z, -n.x, 0, -n.z, r), l = a.cast(p.x, p.y + b.h * 0.25, p.z, -n.x, 0, -n.z, r); b.found = h && a.owner(h); return !h || !l ? 'the wall is too small' : a.owner(h)?.is('slippery') ? 'the wall is slippery' : undefined
    },
    begin: (b: Body) => {
      b.out.copy(b.m.wallNormal); b.beside.copy(b.out); b.stick = 0; b.armed = false; b.vel.y = Math.max(b.vel.y, -4); b.moved = true
      // One hand high, one low, a foot under each.
      const on = b.found as Entity | undefined, s = near(b); rideOn(b, on); HANDS.forEach((l, i) => b.hold(l, slides(b, on, 'flat', b.h * b.e._reach * (i === s ? 0.63 : 0.79), 0.02), 0.1)); FEET.forEach((l, i) => b.hold(l, slides(b, on, 'flat', b.h * (i === s ? 0.13 : 0.26), 0.02), 0.12))
    },
    step: (b: Body) => {
      const { e, m, out: n } = b, v = e.vel, p = e.pos; if (b.flows && !rides(b)) return ''; const h = b.around.cast(p.x, p.y + b.h * 0.5, p.z, -n.x, 0, -n.z, b.r + 0.3); b.stick = e.wish.dot(n) < -0.2 ? 0 : b.stick + STEP
      if (b.pad.waits('crouch')) { b.pad.eat('crouch'); b.again = 0.3; return '' }
      if (!h || b.stick > 0.14 || m.grounded) { b.besideAt = e.g.time; b.beside.copy(n); if (b.flows && m.grounded) v.set(0, 0, 0); return '' } if (e.skills.ledge && b.again <= 0 && v.y <= 2 && b.around.lip()) return 'hang'
      // What he had along the wall he loses on it by and by.
      const t = b.flows ? (v.x * n.z - v.z * n.x) * Math.exp(-3.5 * STEP) : 0; n.set(h.normal.x, 0, h.normal.z).normalize(); const top = b.pad.y < -0.5 ? 8 : 2.7, low = b.around.deep() < 0.55, to = b.flows && low ? -1.2 /* off it, with room for his toes */ : 1.5; v.x = -n.x * to; v.z = -n.z * to; if (t) { v.x += n.z * t; v.z -= n.x * t } v.y = v.y > 0 ? v.y - e.g.physics.gravity * m.heavy * STEP : Math.max(-top, v.y - 14 * STEP); if (v.y < -top) v.y = Math.min(-top, v.y + 60 * STEP)
      e.skills.rate = -v.y; m.free = 0; b.shift(); b.face(-n.x, -n.z); if ((b.dust -= STEP) < 0 && v.y < -1) { b.dust = 0.1; e.g.fx?.('step', _a.set(p.x - n.x * b.r, p.y + b.h * 0.75, p.z - n.z * b.r), { amount: 0.5, scale: 0.6 }) } b.beside.copy(n); b.besideAt = e.g.time
      for (const l of HANDS) touches(b, l, h.timeOfImpact); for (const l of FEET) if (low) b.drop(l) /* they get ready for the ground */; else { touches(b, l, h.timeOfImpact); catches(b, l) }
    },
    look: { stance: 'wall_slide', side: 'wall', palm: 'flat' } },
  wall_kick: { of: 'wall', like: 'jump', say: text`[jump] at a wall.`, starts: { jump: 'air' }, tap: true, air: 0.5, when: (b: Body) => b.again > 0 || b.m.air <= 0.1 ? 'he has only just left the ground' : wallBeside(b) ? undefined : 'no wall within reach', begin: kick, step: pushed, look: { effort: 'hah', face: strains, stance: 'push_off', instead: 'jump', by: 'rise', side: 'foot', hips: 'level' } },
  // Along a wall with what he has, a little up and down again, his feet on it and the near hand too.
  wall_run: { of: 'wallrun', like: 'run', on: 'air', say: text`Jump along a wall at a run, and lean the stick against it. [jump] throws you off.`, hands: 1, starts: { world: 'air' }, cut: { world: false }, nums: { seconds: 0.9 },
    when: (b: Body) => b.again > 0 || b.off < 0.05 ? 'he has only just left the ground' : b.flows && tumbles(b) ? 'he is head over heels' : Math.hypot(b.speed, b.m.wall ? b.met : 0) < 0.85 * b.run ? 'too slow' : b.vel.y < -DROPS ? 'he falls too fast' : b.pad.push < 0.5 || Math.abs(b.pad.turn) > 1.2 ? 'the stick does not go his way' : !beside(b, 0) && !beside(b, 1) ? 'no wall beside him that the stick leans on' : brings(b, (b.found as Wall).out) < 0.85 * b.run ? 'too slow' : undefined,
    begin: (b: Body) => {
      const w = b.found as Wall & { out: Vector3 }, v = b.vel, s = brings(b, w.out); b.out.copy(w.out); rideOn(b, w.host); const n = b.out, way = Math.sign(v.x * n.z - v.z * n.x) || 1; b.along.set(n.z * way, 0, -n.x * way); b.ran.copy(n); v.x = b.along.x * s; v.z = b.along.z * s; v.y = clamp(v.y, 2.9, 3.7); b.mark = s; b.yaw = yawOf(v.x, v.z)
      b.hold(HANDS[near(b)], slides(b, w.host, 'flat', b.h * b.e._reach * 0.6, 0.12, w.gap), 0.12); b.e.g.sfx?.('skid', { at: b.e, volume: 0.15 }); b.moved = true
    },
    step: (b: Body) => {
      const { e, m, out: n, along: d, pad } = b, v = e.vel, p = e.pos; if (!rides(b)) return ''; const h = b.around.cast(p.x, p.y + b.h * 0.5, p.z, -n.x, 0, -n.z, b.r + 0.65); b.beside.copy(n); b.besideAt = e.g.time
      if (!h || Math.abs(h.normal.y) > 0.3 || m.grounded || b.t > b.n.seconds || pad.push < 0.2 || pad.way.x * n.x + pad.way.z * n.z > 0.45 || pad.way.x * d.x + pad.way.z * d.z < -0.3 || m.wall && m.wallNormal.dot(n) < 0.7 /* another one than that on which he runs */ && b.met > 0.5 * b.run) return ''
      // Round a tower the wall turns, and he with it.
      n.set(h.normal.x, 0, h.normal.z).normalize(); const way = Math.sign(d.x * n.z - d.z * n.x) || 1, s = b.mark; d.set(n.z * way, 0, -n.x * way); const to = clamp((h.timeOfImpact - b.r) * 14, 1.2, 5) /* over to it, whoever took off further from it */; v.x = d.x * s - n.x * to; v.z = d.z * s - n.z * to; v.y -= 7.4 * STEP; m.free = 0; const x = p.x, z = p.z; b.shift(); if ((p.x - x) * d.x + (p.z - z) * d.z < 0.4 * s * STEP) { v.x = v.z = 0; return '' /* another wall stands in his way */ } v.x = d.x * s; v.z = d.z * s; e.yaw = yawOf(d.x, d.z)
      touches(b, HANDS[near(b)], h.timeOfImpact); treads(b, h.timeOfImpact, s)
    },
    look: { clip: 'run', by: (c) => (c.body.t * PACE + 0.5) % 1, side: 'wall', hips: 'level', tilt: (c, o) => { o.z = (c.body.side ? -1 : 1) * 0.22 * clamp(c.body.t / 0.14) }, feet: 'free' } },
  // Straight at a wall: two steps up it, for what is a little too high.
  two_steps: { of: 'wallrun', like: 'jump', on: 'air', say: text`Jump straight at a high wall, at a run.`, starts: { world: 'air' }, cut: { world: 'up', jump: 0 }, beats: { one: 0.11, two: 0.11, up: 0.24 }, then: { time: 'fall' },
    when: (b: Body) => {
      if (!b.once()) return 'once in a flight'; if (b.flows && tumbles(b)) return 'he is head over heels'; if (b.again > 0 || b.off < 0.05 || b.vel.y < -3) return 'he does not rise'; const w = b.around.ahead(0.06), v = b.vel; if (!w || w.gap > b.r + 0.1 + b.speed * 0.03 || w.top < b.h * (b.flows ? HELP.lip[1] /* what hands do not reach */ : 1.2)) return 'no high wall right before him'; if (w.top < b.h * HELP.lip[1] + Math.max(0, v.y) ** 2 / (2 * b.m.pull(1, false))) return 'its top is within reach without it'
      const { way, push } = b.pad, into = b.m.wall ? b.met : -(v.x * w.out.x + v.z * w.out.z); if (into < 0.72 * b.run || push < 0.5 || way.x * w.out.x + way.z * w.out.z > -0.8 || w.host?.is('slippery')) return 'he does not run straight at it'; b.found = w; return b.around.deep() > b.h ? 'he is too high already' : undefined
    },
    begin: (b: Body) => { const w = b.found as Wall & { out: Vector3 }; b.out.copy(w.out); rideOn(b, w.host); b.yaw = yawOf(-b.out.x, -b.out.z); b.moved = true; b.stick = 0
      // Whoever jumped late begins far down: he keeps as much of his rise as brings his hands to the edge, if there is one that they can come to.
      const last = STEPS[1] ** 2 / (2 * b.m.pull(1, false)), up = (w.top - b.h * HELP.lip[1] - last + 0.08) / 0.22; b.span = b.flows && up < Math.max(STEPS[2], b.vel.y + 0.6) ? Math.max(STEPS[0], up) : STEPS[0]
    },
    step: (b: Body) => {
      const { e, m, out: n } = b, v = e.vel, p = e.pos; if (b.beat === 'up') { b.drop(); b.fly(0.6); return } const h = b.around.cast(p.x, p.y + b.h * 0.3, p.z, -n.x, 0, -n.z, b.r + 0.4); b.beside.copy(n); b.besideAt = e.g.time; if (!h || !rides(b)) return ''
      // The cast starts before the step. The boot stays on that face as
      // his middle goes on another few centimetres towards it.
      const edgeX = p.x - n.x * h.timeOfImpact, edgeZ = p.z - n.z * h.timeOfImpact
      v.x = -n.x * 1.5; v.z = -n.z * 1.5; v.y = b.span; m.free = 0.03; b.shift(); v.y = b.u >= 0.85 && b.beat === 'two' ? STEPS[1] : v.y
      const one = b.at('one')
      if (one || b.at('two')) {
        const s = (b.phase < 0.5) === one ? 1 : 0, across = s ? -0.1 : 0.1
        const k = b.shortArms ? one ? 0.29 : 0.31 : one ? 0.3 : 0.44
        b.drop(FEET[1 - s])
        b.hold(FEET[s], gripOn(b.host, 'point', 'flat', _a.set(edgeX - n.z * across, p.y + b.h * k, edgeZ + n.x * across), n), 0.05)
        e.g.sfx?.('footstep_' + (b.host?.data.surface ?? 'stone'), { at: e, volume: 0.35 })
      }
    },
    look: { clip: 'jump', stance: 'runs_up', palm: 'flat' } },
}
/** The wall is so far from his middle now. */
/** Now one of his feet, now the other finds a hold on the wall, stays behind on it for a moment and slips off again. */
function catches(b: Body, l: LimbName) {
  const g = b.holds[l]?.grip, i = l === 'footL' ? 0 : 1; if (!g || !b.flows) return; const x = (b.t / 0.62 + i / 2) % 1, up = x < 0.3 ? smooth(0, 0.3, x) : 1 - smooth(0.3, 0.52, x); g.at.y = b.h * ((i === near(b) ? 0.13 : 0.26) + 0.085 * up * clamp(4 * b.t))
}
function touches(b: Body, l: LimbName, gap: number) { const h = b.holds[l]; if (h) h.grip.at.x = gap }
/** His feet on a wall: each sets out for its next place shortly before its turn and stays on it for its share of the round. The one at the wall comes first, at once. */
const rounds = (x: number) => Math.floor(x + 1)
function treads(b: Body, gap: number, s: number) {
  const x = b.t * PACE, was = x - PACE * STEP, { out: n, along: d, pos: p } = b, first = near(b), stand = stands(b, s); for (let i = 0; i < 2; i++) {
    const at = i / 2, foot = FEET[(i ? 1 - first : first) as Side], begins = !i && was <= 0; if (begins || rounds(x + SOON - at) !== rounds(was + SOON - at)) {
      const ahead = s * (SOON + stand / 2) / PACE, up = b.vel.y * SOON / PACE; b.hold(foot, gripOn(b.host, 'point', 'flat', _a.set(p.x + d.x * ahead - n.x * gap, p.y + b.h * (i ? 0.1 : 0.17) + up, p.z + d.z * ahead - n.z * gap), n), (begins ? 0.21 : SOON) / PACE); b.e.g.sfx?.('footstep_' + (b.host?.data.surface ?? 'stone'), { at: b.e, volume: 0.3 })
    } else if (rounds(x - stand - at) !== rounds(was - stand - at)) b.drop(foot)
  }
}

/** Off a wall by the numbers of before. */
function kicked(b: Body) {
  const e = b.e, n = b.out, again = b.same.dot(n) > 0.9; b.same.copy(n); e._fresh(); b.dashes = e.skills.dashes; b.sailed = 0
  b.how = 'wall'; b.leap(again ? 0.5 : 0.95); const v = Math.max(6, e.speed * 1.12); e.vel.x = n.x * v; e.vel.z = n.z * v; if (!e.strafe) e.yaw = yawOf(n.x, n.z); b.lock = 0.25; b.again = 0.1; b.besideAt = -9; flies(b)
}
export const TODAY = { kick: kicked, moves: { wall_kick: { ...wall.wall_kick as HeroMove, air: 1, step: undefined, begin: kicked } } as Record<string, HeroMove | null> }
