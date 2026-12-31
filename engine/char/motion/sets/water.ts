// In, on, under and out of water. On the surface he keeps his way, as things in water do; under it he goes where he looks, and floats up when
// nobody asks him for anything. Whoever goes by today's numbers swims as he did (SWIM). Rows 43 and 44 of the plan.
import { Vector3 } from 'three'
import { angleTo, clamp, smooth, yawOf } from '../../../core/math'
import { STEP } from '../../../core/time'
import { t as text } from '../../../ui/lines'
import { enjoys } from '../airs'
import type { Body } from '../body'
import type { Cue } from '../cue'
import { gripOn } from '../knobs'
import type { HeroMove, MoveSet } from '../move'
import { carried, leapOut, streams } from '../people'

const _v = new Vector3(), _a = new Vector3()
/** Metres from his middle to his hands when he lies in the water: he stops before a wall with all of him. */ const NOSE = 0.9
/** Metres a second at which the air in him brings him up, when he does nothing for it. */ const RISES = 2.7
/** Is a wall in his way that he would have his head in, or something that hangs over the water, a jetty, a raft, a deck? Which way it faces goes to b.out, how far off it is to b.mark; 9 if there is none. */
function blocked(b: Body) {
  const { pos: p, vel: v, pad, m, sea } = b, w = pad.push > 0.2 ? yawOf(pad.way.x, pad.way.z) : b.yaw, k = b.h / 1.78, long = NOSE * k, ahead = (y: number) => b.around.cast(p.x, y, p.z, Math.sin(w), 0, Math.cos(w), long + 0.4); b.mark = 9
  // A deck over the water is met with the head and the hands, not with the hips.
  let h = ahead(Math.min(p.y, sea.top) - 0.08); if (!h && p.y > sea.top - 0.5) h = ahead(sea.top + 0.2 * k) ?? ahead(sea.top + 0.5 * k)
  if (!h || h.timeOfImpact < 1e-3 /* it begins in the bed */ || Math.abs(h.normal.y) > 0.5) { if (!m.wall || pad.push < 0.2 || pad.way.x * m.wallNormal.x + pad.way.z * m.wallNormal.z > -0.4) return false; b.out.copy(m.wallNormal); b.mark = b.r; return true }
  b.out.set(h.normal.x, 0, h.normal.z).normalize(); b.mark = h.timeOfImpact; const into = -(v.x * b.out.x + v.z * b.out.z), most = Math.max(0, (b.mark - long) * 6); if (into > most) { v.x += b.out.x * (into - most); v.z += b.out.z * (into - most) } return b.mark < long + 0.12
}
/** Towards the stick at most this fast, m/s: speed is gathered slowly and goes slowly, and the stream takes him along. pull, drag: m/s² of somebody who runs 5.5 m/s; stops: how much the water itself holds up whoever comes in faster than anybody swims. */
function strokes(b: Body, most: number, pull: number, drag: number, stops = 0.3) {
  const { e, pad, vel: v } = b, still = e.rooted > 0, want = still ? 0 : pad.push * most, x = pad.way.x * want - v.x, z = pad.way.z * want - v.z, d = Math.hypot(x, z), a = Math.min(d, (want > 0.05 ? pull : drag) * e.speed / 5.5 * STEP); b.asked = want; if (d > 1e-6) { v.x += x / d * a; v.z += z / d * a }
  const s = b.speed; if (s > most) { const k = Math.max(most, s - stops * s * s * STEP) / s; v.x *= k; v.z *= k }
  if (!e.strafe && want > 0.05) b.yaw += clamp(angleTo(b.yaw, yawOf(pad.way.x, pad.way.z)), -4.5 * STEP, 4.5 * STEP)
  b.stick = blocked(b) && want > 0.25 * most ? b.stick + STEP * Math.min(1, 1.5 * pad.push) : Math.max(0, b.stick - 2 * STEP); streams(b, 1)
}
/** The way itself, off the ground: he neither falls nor stands. */
function drifts(b: Body) { const m = b.m; m.free = Math.max(m.free, 0.04); b.rising = false; b.shift(); m.air = 0; b.fell = 0; b.off = 0; b.carried = true }
/** On the surface. */
function floats(b: Body) {
  if (!carried(b)) { b.go(); return } strokes(b, b.top, 7.5, 2.8); b.vel.y += ((b.sea.top - 0.06 - b.pos.y) * 34 - b.vel.y * 9) * STEP; drifts(b)
}
/** Under water, up or down at m/s. legs: how much he needs under his hips, in heights of his. glides: straight as an arrow, so that hardly anything holds him up. False: he is back at the surface, or out of the water. */
function under(b: Body, up: number, eager = 5, legs = 0.24, glides = false): boolean {
  if (!carried(b)) { b.go(); return false } const v = b.vel, p = b.pos; if (glides) strokes(b, b.top * 0.95, 2.5, 1, 0.1); else strokes(b, b.top * 0.95, 6, 2.6); v.y += clamp(up - v.y, -eager * 1.6 * STEP, eager * 1.6 * STEP)
  // The bed carries him: he glides along it.
  const bed = b.sea.top - b.sea.depth + legs * b.h; v.y = Math.max(v.y, Math.min(1, (bed - p.y) * 5))
  drifts(b); if (b.e.g.clock.tick % 14 === 0 && p.y < b.sea.top - 0.3) b.e.g.fx?.('bubbles', [p.x + Math.sin(b.yaw) * 0.6, p.y, p.z + Math.cos(b.yaw) * 0.6], { scale: 0.35, seconds: 0.4, sfx: false }); return p.y < b.sea.top - 0.24
}
/** He is in the water with so much of a fall: its share that he loses in a second so that it takes him down to there. deep: metres that his hips go under. */
const slows = (b: Body, deep: number) => { const v = Math.max(1, -b.vel.y); return v / Math.max(0.35, b.pos.y - b.sea.top + deep) }
/** Seconds ago that he was thrown about, or dived: how he comes into the water. */
const FLAT = ['knockdown', 'pitched', 'flung', 'bonk', 'slumped', 'whoops'], LAIN = ['floored', 'face_down', 'dazed', 'get_up', 'push_up', 'roll_aside', 'belly', 'belly_up'], lately = (b: Body, ...moves: string[]) => moves.some((m) => b.since(m) < 0.07)
/** Metres further in at which an edge is felt for again: one place may lie in the slit between two planks. */ const PLANKS = [0, 0.09, 0.15]
/** The edge of a quay or a boat before him, low enough over the water: its height. Which way it faces is in b.out, how far off it is in b.mark. */
function bank(b: Body): number | undefined {
  blocked(b); if (b.mark > 2) { const a = b.yaw; b.out.set(-Math.sin(a), 0, -Math.cos(a)); b.mark = b.r } _a.copy(b.pos).addScaledVector(b.out, b.r - b.mark)
  for (const deeper of PLANKS) { const top = b.around.top(b.out, 1.25 * b.h / 1.78, 0.6, _a.addScaledVector(b.out, -deeper)); if (top !== undefined && top > b.pos.y - 0.15) return top }
  // The edge of ice is thin, and no wall to feel for: the ice itself says how high it lies.
  const k = b.mark + b.r + 0.2, ice = b.e.g._iced?.(b.pos.x - b.out.x * k, b.pos.z - b.out.z * k); return ice !== undefined && ice > b.pos.y - 0.15 ? ice : undefined
}
/** Of crouch and jump the last press counts, for a thumb that holds crouch down by itself. */ const dips = (b: Body) => b.pad.down('crouch') && b.pad.since('crouch') < b.pad.since('jump')
/** At the surface: with the speed of a kick he shoots out of it. */ const shoots = (b: Body) => b.vel.y > RISES + 0.4 ? 'breach' : ''
const stroke = (v: number) => v < 2.1 ? 0.85 : 1.55
/** Does he stay where he is, and only tread water? */ const treads = (c: Cue) => c.asked < 0.2 && c.vel.x * c.vel.x + c.vel.z * c.vel.z < 0.5, hovers = (c: Cue) => treads(c) && Math.abs(c.vel.y) < 1
/** Seconds go round in a clip that lasts so long. */ const round = (c: Cue, dur: number) => c.tick / 60 / dur % 1

export const water: MoveSet = {
  swim: { of: 'go', like: 'swim', on: 'water', say: text`Go where the water is deep.`, starts: { world: 'water' }, stride: stroke, cut: { jump: 0, crouch: 0 },
    step: (b: Body) => { if (!b.flows || !b.ways.dives) return b.go(); if (b.stick > 0.16 && b.steered && bank(b) !== undefined) return 'climb_out'; floats(b) },
    // Treading, breast stroke, front crawl: by how fast he wants to go.
    look: { clip: (c) => treads(c) ? 'swim_idle' : c.asked < 2 ? 'swim' : 'swim_crawl', by: (c) => treads(c) ? round(c, 3.33) : c.phase, stance: 'swim', feet: 'free', palm: 'flat' } },
  leap_out: { of: 'go', like: 'jump', say: text`[jump] in the water.`, starts: { jump: 'water' }, tap: true, air: 1, when: (b: Body) => b.flows && b.pos.y < b.sea.top - 0.5 ? 'he is under water' : undefined, begin: (b: Body) => { b.how = 'ground'; leapOut(b) }, look: { effort: 'hah', face: enjoys, stance: 'surface', instead: 'jump', by: 'rise', side: 'foot', hips: 'level' } },
  breach: { of: 'swim', like: 'jump', say: text`[jump] under water, not too deep: you shoot out of it.`, air: 1, begin: (b: Body) => { b.how = 'ground'; leapOut(b) }, look: { effort: 'hah', stance: 'surface', instead: 'jump', by: 'rise', side: 'foot', hips: 'level' } },
  // Hands on the edge, one push, a knee, and he stands.
  climb_out: { of: 'go', like: 'pull', on: 'hold', say: text`[jump] at the edge of the water, or swim against it.`, hands: 2, starts: { jump: 'water' }, cut: { dash: false, crouch: false, world: false }, then: { gone: 'fall' }, beats: { reach: 0.15, press: 0.18, knee: 0.13, stand: 0.14 },
    when: (b: Body) => { if (!b.ways.dives || !b.flows) return 'only people do'; const top = bank(b); b.found = top; return top === undefined ? 'no edge to climb out on' : undefined },
    begin: (b: Body) => {
      // He is drawn to the edge first; there he goes up, and over it.
      const { e, pos: p, out: n } = b, top = bank(b) ?? p.y, face = b.around.cast(p.x, Math.min(p.y, top) - 0.1, p.z, -n.x, 0, -n.z, 2), gap = face ? face.timeOfImpact : b.r, k = gap + b.r + 0.2, host = face ? b.around.owner(face) : undefined; b.host = host; if (host) b.hostAt.copy(host.pos)
      if (!e.strafe) b.yaw = yawOf(-n.x, -n.z); b.from.copy(p); b.to.set(p.x - n.x * k, top + 0.01, p.z - n.z * k); b.mark = clamp((gap - b.r) / k); b.span = 0.6; b.dry = 0.75; e.swimming = false; e.vel.set(0, 0, 0); b.stick = 0
      // An overhanging deck can be closer to his hands than the face below the surface.
      const edge = b.around.cast(p.x, top - 0.06, p.z, -n.x, 0, -n.z, 2), ledge = Math.min(gap, edge?.timeOfImpact ?? gap)
      b.grip = gripOn(host, 'line', 'flat', _a.set(p.x - n.x * (ledge + 0.12), top, p.z - n.z * (ledge + 0.12)), UP, _v.set(n.z, 0, -n.x)); b.hold('hands', b.grip, 0.13); e.g.fx?.('drip', [p.x, top, p.z], { scale: 0.8 })
    },
    step: (b: Body) => {
      const { e, m, from: a, to: z, host: h } = b; if (h?.alive) { _a.copy(h.pos).sub(b.hostAt); a.add(_a); z.add(_a); b.hostAt.copy(h.pos) } const k = clamp((b.t - 0.12) / (b.span - 0.12)), y = smooth(0, 0.75, k), f = b.mark * smooth(0, 0.16, b.t) + (1 - b.mark) * smooth(0.35, 1, k); if (k > 0.42) b.drop('hands')
      e.pos.set(a.x + (z.x - a.x) * f, a.y + (z.y - a.y) * y, a.z + (z.z - a.z) * f); e.vel.set(0, 0, 0); b.moved = true; m.air = 0; m.grounded = k > 0.86; if (k < (b.pad.push > 0.3 ? 0.87 : 1)) return; m.free = 0; e.vel.copy(e.wish).multiplyScalar(e.speed * 0.5); return ''
    },
    look: { effort: 'hup', face: 'effort', stance: 'out_of_water', instead: 'ledge_up', join: 0.14, cut: { reach: [0.95, 1.0], press: [1.0, 1.3], knee: [1.3, 1.45], stand: [1.45, 1.75] }, hips: 'way', palm: 'flat' } },
  // He comes into the water: feet first straight down, head first in a long glide, or flat, and that smarts.
  dive_in: { of: 'swim', like: 'swim', on: 'water', say: text`Dive into deep water, or jump in from up high.`, starts: { world: 'water' }, cut: { jump: 0.3, crouch: false, world: false }, then: { water: 'go' },
    when: (b: Body) => !b.ways.dives || !b.flows ? 'only people do' : b.body.name !== 'swim' || b.body.t > 0.08 ? 'he is in the water already' : lately(b, ...LAIN) ? 'he comes up from the bed' : lately(b, 'dive', ...FLAT) || b.vel.y < -3.4 ? undefined : 'he came in too gently',
    begin: (b: Body) => { if (lately(b, ...FLAT)) b.becomes('belly_flop'); else if (!lately(b, 'dive')) b.becomes('plunge_in'); else { b.vel.y = Math.min(b.vel.y, -3.2); b.span = slows(b, 0.3 * b.h + b.vel.y * b.vel.y / 240) } },
    step: (b: Body) => { const v = b.vel; if (b.t < 0.42) v.y *= Math.exp(-b.span * STEP); if (!under(b, b.t < 0.42 ? v.y : RISES, 4, 0.2, true) && v.y > 0) return ''; return b.t > (dips(b) ? 0.3 : 0.6) ? 'sink' : undefined }, look: { stance: 'dive_in', feet: 'free' } },
  // From where anybody jumps his chin hardly gets wet, and at once he bobs up again. From up high he goes deeper, and hangs there for a moment in a cloud of bubbles.
  plunge_in: { of: 'swim', like: 'swim', on: 'water', say: text`Jump into deep water from up high.`, cut: { jump: 0.2, crouch: false, world: false }, then: { water: 'go' }, begin: (b: Body) => { b.span = slows(b, Math.min(1.6 * b.h, 0.33 * b.h + b.vel.y * b.vel.y / 300)) },
    step: (b: Body) => {
      const { vel: v, pos: p } = b, falls = v.y < -0.8; if (falls) v.y *= Math.exp(-b.span * STEP); if (b.pad.push < 0.2) { const d = Math.exp(-3 * STEP); v.x *= d; v.z *= d } const deep = under(b, falls ? v.y : RISES, 6.5, 0.42); if (v.y < 0) return dips(b) && b.t > 0.2 ? 'sink' : undefined
      return !deep || b.pad.push > 0.3 && p.y > b.sea.top - 0.2 * b.h ? '' : p.y < b.sea.still - 0.62 * b.h ? 'sink' : undefined
    }, look: { stance: 'plunge_in', feet: 'free' } },
  belly_flop: { of: 'swim', like: 'swim', on: 'water', say: text`Fall flat into the water. It smarts.`, beats: { slap: 0.2, drift: 0.42 }, cut: { jump: 'drift', crouch: false, world: false }, then: { water: 'go' },
    begin: (b: Body) => { const { e } = b; e.g.sfx?.(SLAP, { at: e, volume: 0.9 }); (e.g as any).water?.splash?.(b.pos, 1.4); e.player?.camera.shake(0.2); b.vel.y = 0 }, step: (b: Body) => { if (!carried(b)) { b.go(); return } b.asked = 0; const d = Math.exp(-2.5 * STEP); b.vel.x *= d; b.vel.z *= d; b.vel.y += ((b.sea.top - 0.1 - b.pos.y) * 34 - b.vel.y * 9) * STEP; drifts(b); return b.beat === 'drift' && b.pad.push > 0.3 ? '' : undefined }, look: { effort: 'uff', face: 'pain', stance: 'belly_flop', side: 'way', feet: 'free' } },
  // Head down, and under. As long as crouch is held he goes deeper. Let go, he glides on for a moment, and then he comes up, faster and faster.
  sink: { of: 'swim', like: 'swim', on: 'water', say: text`[crouch] in the water: you dive under. Hold it to go deeper, let go to come up, [jump] to come up faster.`, starts: { crouch: 'water' }, stride: 0.85, cut: { jump: 0.12, crouch: false, world: false }, then: { water: 'go' }, when: (b: Body) => !b.ways.dives || !b.flows ? 'only people do' : b.sea.depth < 0.8 * b.h ? 'the water is not deep enough' : b.body.name === 'swim' && lately(b, 'dive') ? 'he dives in already' : undefined,
    // dust: seconds since he wanted to go down.
    begin: (b: Body) => { b.span = b.pos.y > b.sea.top - 0.3 && !lately(b, 'dive_in', 'plunge_in', 'kick_up') /* they have taken him down already, or up */ ? 0.35 : 0; b.dust = b.span ? 0 : 9; if (b.span) b.vel.y = -1.4 },
    step: (b: Body) => { const down = dips(b) || b.t < b.span; b.dust = down ? 0 : b.dust + STEP; return under(b, down ? -2.2 : 0.4 + (RISES - 0.4) * smooth(0.15, 0.8, b.dust)) || b.t < 0.3 && b.vel.y < 2 ? undefined : shoots(b) },
    look: { clip: (c) => hovers(c) ? 'hover' : 'swim', by: (c) => hovers(c) ? round(c, 1.93) : c.phase, stance: 'under', join: 0.44 /* he goes head over */, feet: 'free', palm: 'flat' } },
  // One strong kick upwards. Who is near the surface shoots out of it.
  kick_up: { of: 'swim', like: 'swim', on: 'water', say: text`[jump] under water: one strong kick upwards.`, starts: { jump: 'water' }, beats: { kick: 0.46 }, cut: { jump: 0.2, crouch: false, world: false }, when: (b: Body) => !b.ways.dives || !b.flows ? 'only people do' : b.pos.y < b.sea.top - 0.4 ? undefined : 'he is at the surface', begin: (b: Body) => { b.vel.y = Math.max(b.vel.y, 0) + 1.5 },
    step: (b: Body) => under(b, 5, 9) || b.t < 0.05 ? undefined : shoots(b), then: { time: 'sink', water: 'go' }, look: { stance: 'kick_up', feet: 'free' } },
}
const UP = { x: 0, y: 1, z: 0 }, SLAP = { volume: 0.9, layers: [{ wave: 'noise' as const, seconds: 0.09, attack: 0.001, filter: 'high' as const, cutoff: 900, fade: 4, volume: 1.4 }, { wave: 'noise' as const, seconds: 0.35, filter: 'low' as const, cutoff: 1800, cutoffTo: 300, fade: 2, volume: 0.8 }] }
/** On the surface by today's numbers. */
export const SWIM: HeroMove = { ...water.swim as HeroMove, stride: undefined, cut: { jump: false }, step: (b) => b.go(), look: { clip: 'swim', by: 'way', feet: 'free' } }
