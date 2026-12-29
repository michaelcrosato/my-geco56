// What everybody can do without a word in skills: go, skid, jump, fall, land, roll, dash, crouch. Rows 1 to 8 of the plan.
import { clamp, wrapAngle, yawOf } from '../../../core/math'
import { STEP } from '../../../core/time'
import { t as text } from '../../../ui/lines'
import { dreads, offNothing, strains } from '../airs'
import type { Body } from '../body'
import type { Cue } from '../cue'
import { DRIVE } from '../drive'
import { HELP } from '../law'
import type { HeroMove, MoveSet } from '../move'
import { rustle, scuff } from '../small'
import { air, TODAY as HEADS } from './air'
import { TODAY as GEAR } from './climb'
import { TODAY as EDGES } from './ledge'
import { feels } from './low'
import { TODAY as WALLS, wallSoon } from './wall'
import { SWIM } from './water'

/** As free as on the ground, from the first moment. */
export const FREE = { dash: 0, jump: 0, roll: 0, crouch: 0, use: 0, attack: 0 }
/** How far off to his left he goes from where he looks, in radians. */
const aslant = (c: Cue) => c.vel.x * c.vel.x + c.vel.z * c.vel.z > 0.04 ? wrapAngle(yawOf(c.vel.x, c.vel.z) - c.yaw) : 0
/** Turns what he has to where the stick points, at once. */
const aside = (b: Body) => { const { way, push } = b.pad, v = b.vel, s = b.speed; if (push < 0.2) return; v.x = way.x * s; v.z = way.z * s; if (!b.e.strafe) b.yaw = yawOf(way.x, way.z) }
const pushed = (b: Body) => b.pad.push > 0.3

export const go: MoveSet = {
  go: { of: 'go', like: 'walk', say: text`Push the stick: a little to tiptoe, halfway to walk, all the way to run. With [sprint] faster still.`, starts: { world: 'ground' }, step: (b) => b.go(), then: { left: 'fall' }, look: {} },
  crouch: { of: 'go', like: 'crouch', say: text`Hold [crouch].` /* tip: how one crouches */, starts: { crouch: 'ground' }, stride: (v, legs) => (0.16 + 0.26 * v) * Math.sqrt(legs) /* quicker steps than on straight legs */, begin: (b) => rustle(b as Body), step: (b) => b.go(), end: (b) => rustle(b as Body, 0.3), then: { left: 'fall' }, look: { stance: 'crouched', instead: 'crouch', join: 0.24 } },
  // The stick thrown back at a run: he brakes on his heels, and the first step the new way comes on the step on which he stands.
  skid: { of: 'go', like: 'run', say: text`Run, and throw the stick back.`, starts: { world: 'ground' }, cut: { ...FREE, world: 0 }, then: { left: 'fall' },
    when: (b: Body) => !pushed(b) ? 'the stick is at rest' : b.speed < b.hand.skid[1] * b.e.speed ? 'too slow for it' : Math.abs(b.pad.turn) < b.hand.skid[0] ? 'the stick does not point back' : b.m.wall ? 'a wall is in the way' : undefined,
    begin: (b: Body) => { scuff(b, 1.2 * b.speed / b.sprint, true); b.dust = 0; b.jolt('skid', b.speed / b.sprint, b.vel) },
    step: (b: Body) => {
      const s = b.speed, now = s - b.hand.skid[2] * b.e.speed / 5.5 * STEP; if (now <= 0 || pushed(b) && Math.abs(b.pad.turn) < 1.2) { if (now <= 0) b.vel.x = b.vel.z = 0; return 'go' }
      if ((b.dust -= STEP) < 0) { b.dust = 0.05; b.e.g.fx?.('step', b.pos, { amount: 0.9 }) } b.glide(b.hand.skid[2])
    },
    look: { clip: 'slide', cut: [0, 0.2], stance: 'skid', feet: 'free' } },
  // At a sprint into a wall: his palms catch him, his elbows give, and they push him half a step back. It costs him nothing, for there he stood anyway.
  rebuff: { of: 'go', like: 'run', say: text`Sprint straight into a wall.`, starts: { world: 'ground' }, hands: 2, beats: { give: 0.13, back: 0.24 }, cut: { ...FREE, stick: false }, then: { left: 'fall' },
    when: (b: Body) => { const { m, pad: { way, push } } = b, n = m.wallNormal; if (!m.wall || b.met < 1.15 * b.run) return 'he does not run into a wall'; if (push < 0.3 || way.x * n.x + way.z * n.z > -0.85) return 'the wall is not before him'; const w = b.around.ahead(); return w && w.top > 0.75 * b.h ? undefined : 'it is too low' },
    begin: (b: Body) => { const n = b.out.copy(b.m.wallNormal), w = b.around.ahead(); b.from.copy(b.pos); b.span = w?.gap ?? b.r; b.host = w?.host; b.vel.set(0, 0, 0); if (!b.e.strafe) b.yaw = yawOf(-n.x, -n.z); feels(b, b.span, 0.92 * b.shoulder / b.h, 0.03, n, 0.07) },
    step: (b: Body) => {
      const { out: n, pad: { way }, vel: v, pos: p, from: a } = b, back = b.beat === 'back'; if (!pushed(b) && back || way.x * n.x + way.z * n.z > -0.4) return ''
      if (b.at('back')) { v.x = n.x * 1.7; v.z = n.z * 1.7 } if (back && b.u > 0.6 && !pushed(b)) b.drop('hands'); else feels(b, b.span + (p.x - a.x) * n.x + (p.z - a.z) * n.z, 0.92 * b.shoulder / b.h, 0.03, n); b.glide(back ? 6 : 40)
    },
    look: { effort: 'hup', face: 'effort', stance: 'rebuffed', side: 'foot', palm: 'flat', feet: 'free', join: 0.13 } },
  jump: { of: 'go', like: 'jump', say: text`[jump]. Hold it to go higher.`, starts: { jump: ['ground', 'air'] }, rise: 1, tap: true, air: 1,
    when: (b: Body) => !(b.e.jumpHeight > 0) ? 'he cannot jump' : b.on === 'ground' || b.off < HELP.coyote ? undefined : 'he is in the air', begin: (b: Body) => { b.jumps = b.e.jumps - 1 }, look: { effort: 'hup', face: strains, stance: 'leap', instead: 'jump', by: 'rise', side: 'foot', hips: 'level' } },
  air_jump: { of: 'go', like: 'jump', say: text`[jump] again in the air.`, starts: { jump: 'air' }, rise: 1, tap: true, air: 1,
    when: (b: Body) => b.jumps > 0 ? b.flows ? wallSoon(b) ? 'a wall is near' : undefined : b.pad.since('jump') < 1.5 * STEP ? undefined : 'too late' : b.e.jumps > 1 ? 'he has used up his jumps' : 'he has only one jump', begin: (b: Body) => { b.jumps--; if (b.flows) offNothing(b); else b.ways.again?.(b) }, look: { effort: 'hah', face: strains, stance: 'air_step', instead: 'jump_ninja', by: 'rise', side: 'foot', hips: 'level' } },
  through: { of: 'go', like: 'fall', say: text`Seen from the side: pull down and [jump] on a thin floor.`, starts: { jump: 'ground' }, air: 1, when: (b: Body) => b.plane && b.pad.y < -0.6 && b.pad.down('jump') && b.m.ground?.data.through !== undefined ? undefined : 'he stands on no thin floor, or does not pull down',
    begin: (b: Body) => { const m = b.m; m.drop = 0.22; m.grounded = false; m.free = 0.05; b.pos.y -= 0.03 }, look: { clip: 'fall' } },
  fall: { of: 'go', like: 'fall', say: text`Off an edge.`, air: 1, look: { face: dreads, stance: 'drop', instead: 'fall', side: 'foot' } },
  // A little too low: the toes find the edge, and he goes on.
  toes: { of: 'go', like: 'walk', say: text`Jump at an edge that is a little too high.`, starts: { world: 'air' },
    when: (b: Body) => {
      const m = b.m, n = m.wallNormal; if (!m.wall || !(b.e.player || b.e.skills.wall) || b.again > 0 || b.vel.y >= 4 || b.e.wish.dot(n) >= -0.3) return 'no edge at his feet'
      const top = b.around.top(n, 0.5 + b.h * 0.12), up = top === undefined ? 0 : top - b.pos.y; b.found = top; return up > 0.02 && up < 0.24 + b.h * 0.11 ? undefined : 'the edge is too high'
    },
    begin: (b: Body) => { const n = b.m.wallNormal, top = b.found as number, up = top - b.pos.y; b.pos.y = top + 0.005; b.pos.x -= n.x * 0.12; b.pos.z -= n.z * 0.12; b.m.lift = -up; b.vel.y = 0; b.m.grounded = true; b.m.free = 0; if (b.flows) { b.vel.x -= n.x * b.met; b.vel.z -= n.z * b.met /* what the edge has just taken from him */ } }, step: () => 'go', look: {} },
  // From up high: with the stick held he rolls on with what he has, without it one hand goes down for a moment.
  land_roll: { of: 'go', like: 'dash', say: text`Hold the stick when you land from up high.`, starts: { world: 'ground' }, when: (b: Body) => b.hard < HELP.rolls ? 'a soft landing' : !pushed(b) ? 'the stick is at rest' : Math.max(b.speed, b.asked) < 0.6 * b.run ? 'at a walk he goes down on one hand' : undefined,
    least: 0.8, tall: 0.5, beats: { over: 0.22, foot: 0.16, up: 0.07 }, open: 'up', cut: { jump: 'foot', roll: 'foot', dash: 'foot' }, begin: (b: Body) => b.ways.rolls?.(b), step: (b) => b.glide(pushed(b as Body) ? 0 : 12, 0.6), then: { left: 'fall' },
    look: { stance: 'tumble', instead: 'roll', side: 'foot', palm: 'flat', join: 0.135, cut: { over: [0.27, 0.52], foot: [0.52, 0.78], up: [0.78, 1] }, hips: 'clip', feet: 'free' } },
  land_hard: { of: 'go', like: 'stand', say: text`Land from up high without the stick.`, starts: { world: 'ground' }, when: (b: Body) => b.hard < 1 ? 'a soft landing' : undefined,
    keep: 0.3, beats: { down: 0.12, up: 0.18 }, open: 'up', cut: { jump: 0, roll: 0, dash: 0 }, begin: (b: Body) => { if (b.hard > 1.7) b.body.stretch = 1.5; b.body.take = b.since('pound') < 0.1 ? 1 : 0 }, step: (b) => b.glide(30), then: { left: 'fall' },
    // It hurts, unless he has crashed down on purpose.
    look: { effort: 'uff', face: 'pain', clip: 'land_hero', cut: [0, 0.25], feet: 'free', also: [{ effort: 'hah', face: 'stern' }] } },
  roll: { of: 'go', like: 'dash', say: text`[roll] on the ground.`, starts: { roll: ['ground', 'down'] }, least: 1.15, tall: 0.5, safe: [0, 0.38], beats: { over: 0.22, foot: 0.16, up: 0.07 }, open: 'up', cut: { jump: 'foot' },
    begin: (b: Body) => { aside(b); b.ways.rolls?.(b) }, step: (b) => b.glide(pushed(b as Body) ? 0 : 12, 0.4), then: { left: 'fall' },
    look: { stance: 'tumble', instead: 'roll', side: 'foot', palm: 'flat', join: 0.135, cut: { over: [0.27, 0.52], foot: [0.52, 0.78], up: [0.78, 1] }, hips: 'clip', feet: 'free' } },
  // Along the ground or in the air; in side views eight ways.
  dash: { of: 'go', like: 'dash', say: text`[dash], also in the air.`, starts: { dash: ['ground', 'air', 'hold'] }, cut: { jump: 0.09, roll: 0.09 }, beats: { go: 0.17 }, nums: { rest: 0.42 },
    when: (b: Body) => b.cool > 0 ? 'he has just dashed' : b.on === 'air' && !b.e.skills.special && b.dashes <= 0 ? 'once until he lands' : undefined,
    begin: (b: Body) => {
      const { e, m, along: d, pad } = b, k = b.plane, w = e.wish; b.stand(); d.set(w.x, 0, w.z); if (k && (Math.abs(pad.y) > 0.4 && !m.grounded || pad.y > 0.4)) d.set(k === 'x' ? Math.sign(Math.abs(w.x) > 0.3 ? w.x : 0) : 0, Math.sign(pad.y), k === 'z' ? Math.sign(Math.abs(w.z) > 0.3 ? w.z : 0) : 0)
      if (d.lengthSq() < 0.05) { if (b.clung === 'wall' || b.clung === 'hang') d.copy(b.out); else d.set(Math.sin(e.yaw), 0, Math.cos(e.yaw)) } d.normalize(); if (!m.grounded) b.dashes--
      b.cool = b.n.rest; b.lock = 0; b.safe(0.2); if (!e.strafe && Math.abs(d.x) + Math.abs(d.z) > 0.1) e.yaw = yawOf(d.x, d.z)
      const g = e.g as any; g.sfx?.('dash', { at: e, volume: 0.5 }); dusts(b); m.free = 0.05
    },
    step: (b: Body) => {
      const { e, m, along: d } = b, v = e.vel, k = b.t / 0.17, speed = Math.max(15, e.speed * 2.7) * (k < 0.75 ? 1 : 0.8); v.copy(d).multiplyScalar(speed); if (v.y) v.y *= 0.85; m.free = 0.03; if (m.grounded && !d.y) { m.free = 0; v.y = 0 } b.shift(); if (!d.y && !m.grounded) v.y = 0
      if (b.t < 0.17) return; slows(b, speed); return ''
    },
    end: (b: Body) => { if (b.flows && b.t < 0.17) slows(b, b.speed) },
    // Ahead it is one long stride, chest first and arms behind him; who looks elsewhere leaps aside.
    look: { clip: (c) => { const a = aslant(c); return Math.abs(a) < 0.9 ? 'jump_run' : Math.abs(a) > 2.3 ? 'dodge' : a > 0 === c.body.side > 0 /* else it is shown in the mirror */ ? 'dodge_left' : 'dodge_right' }, cut: [0.14, 0.34], hips: 'level', tilt: (c, o) => { if (Math.abs(aslant(c)) < 0.9) o.x = 0.42 }, side: 'foot', feet: 'free', wind: ['handL', 'handR'] } },
}
/** What a dash leaves behind: pale copies, in the colours of the players only where there are several, and dust under the foot that pushed off. */
function dusts(b: Body) { const { e } = b, g = e.g as any; g.ghost?.(e, { count: 4, every: 0.04, seconds: 0.24, power: 0.8, color: g.players.length > 1 && e.player?.color || '#d5e6ee' }); if (b.m.grounded) g.fx?.('step', b.pos, { amount: 2.4, sfx: false }) }
/** What is left of a dash when it ends, or when a jump cuts it. */
function slows(b: Body, speed: number) { const e = b.e, v = e.vel, d = b.along, s = Math.min(speed, Math.max(e.speed * 1.35, b.flows && b.pad.sprint > 0 && !d.y ? DRIVE.cap[0] * b.sprint : 0)); v.x = d.x * s; v.z = d.z * s; if (d.y > 0) v.y = Math.min(v.y, b.m.rise(e.jumpHeight) * 0.62); b.lock = 0.08 }
/** Something carries him: a dash or a roll that somebody asks for from outside, and the roll of those who go by today's numbers. He goes on as he is. */
const carried = (say: string, clip: string): HeroMove => ({ of: 'go', like: 'run', say, beats: { over: 0.55 }, cut: { world: 0 }, step: (b) => b.go(), look: { clip } })
export const CARRIED = { roll: carried('hero.dash({ move: \'roll\' })', 'roll'), dash: carried('hero.dash()', 'dodge') }
/** What stands in for some of these where today's numbers rule; null: nothing does. */
export const CRISP: Record<string, HeroMove | null> = { ...WALLS.moves, ...EDGES, ...GEAR, ...HEADS, dash: { ...go.dash as HeroMove, cut: undefined }, pound_jump: { ...air.pound_jump as HeroMove, rise: 1.35, air: 1 }, skid: null, rebuff: null, land_roll: null, land_hard: null, swim: SWIM, climb_out: null, dive_in: null, sink: null, kick_up: null, roll: { ...CARRIED.roll, say: text`[roll] on the ground.`, starts: { roll: 'ground' }, cut: { ...FREE, world: 0 }, when: (b: Body) => b.ways.tired?.(b) ? 'he has just rolled' : undefined, begin: (b: Body) => b.ways.roll(b) } }
