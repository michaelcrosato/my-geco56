// What people have in a way of their own: how they go by today's numbers (handling 'crisp', held, thrown, strafing), how water carries them,
// what is seen and heard when they land and tread, how they dash, are thrown and are hit when somebody asks for it from outside.
import { Vector3 } from 'three'
import type { RecipeOptions } from '../../audio/dsp'
import type { Hurt } from '../../core/entity'
import { clamp, dampAngle, smooth, yawOf } from '../../core/math'
import { STEP } from '../../core/time'
import type { Character } from '../character'
import { chimes, sound } from './airs'
import type { Body, Ways } from './body'
import { carry, DRIVE } from './drive'
import type { Dash } from './halves'
import { HELP } from './law'
import { heard, scuff, underfoot } from './small'

const _v = new Vector3()

/** There at once: speed towards what is asked for, today's numbers to the bit. */
function crisp(b: Body, share: number, air: number) {
  const c = b.e as Character, v = c.vel, m = b.m, w = c.wish, stopped = c.rooted > 0, top = b.top * share, B = c.burst; if (c.swimming && !b.flows) splashes(b)
  if (B) { B.t += STEP; const k = Math.pow(Math.max(0, 1 - B.t / B.total), 1 / Math.max(0.2, B.drag)); v.x = B.v.x * k; v.z = B.v.z * k; if (B.t >= B.total) c.burst = undefined }
  else {
    const wx = stopped ? 0 : w.x * top, wz = stopped ? 0 : w.z * top, want = Math.hypot(wx, wz), now = Math.hypot(v.x, v.z)
    let a = want > 0.05 ? (now > want * 1.15 ? 26 : 9 * Math.max(5, top)) : 8.5 * Math.max(4, c.speed); if (c.swimming) a = 9; else if (!m.grounded) a *= want > 0.05 ? c.airControl * air : 0.12; if (b.slip > 0) { b.slip -= STEP; a = Math.min(a, 16) }
    const dx = wx - v.x, dz = wz - v.z, d = Math.hypot(dx, dz), s = Math.min(d, a * STEP); if (d > 1e-6) { v.x += dx / d * s; v.z += dz / d * s }
  }
  if (afloat(b)) { b.shift(); m.air = 0; if (!c.strafe && w.lengthSq() > 0.01) c.yaw = dampAngle(c.yaw, yawOf(w.x, w.z), 5, STEP); b.fell = 0; b.carried = true; return }
  carry(b); if (!c.strafe && !c.burst && !stopped && w.lengthSq() > 0.01) c.skills.turn(w.x, w.z, STEP, c.turnRate)
}

/** Today whoever has walked into the water, or has a jump left, jumps in it as on land, and the water damps it. Only the others leap out of it. */
function splashes(b: Body) {
  const c = b.e as Character, p = b.pad, on = b.off < HELP.coyote; if (!b.steered || b.locked || !(c.jumpHeight > 0) || !p.waits('jump') || !on && (b.jumps <= 0 || p.since('jump') >= 1.5 * STEP)) return
  p.eat('jump'); b.jumps = on ? c.jumps - 1 : b.jumps - 1; b.how = on ? 'ground' : 'air'; b.leap(1); if (!on && c.jumps > 1) PEOPLE.again!(b); if (!p.down('jump')) c.vel.y = Math.min(c.vel.y, b.m.rise(c.jumpHeight) * DRIVE.tap)
}

interface Sea { depth(x: number, z: number): number; height(x: number, z: number): number; at(x: number, z: number): { flowAt(x: number, z: number, out: Vector3): Vector3 } | undefined }
const seaOf = (b: Body): Sea | undefined => (b.e.g as any).water
/** Thrown, diving or lying he is under water where he could still stand. */
const flat = (b: Body) => b.flows && (b.on === 'air' || b.on === 'down') && (b.body.x.m.tall ?? 1) <= 0.6
/** Deep enough to carry him where he is. Whoever swims already or does not stand needs less, and a swimmer may be as far down as there is water. */
function deep(b: Body, depth: number, top: number) { const h = b.h, y = b.pos.y, was = !!b.e.swimming; return depth > h * (was || flat(b) ? 0.55 : 0.7) && y < top + (was && b.flows ? 0.9 /* a wave may sink away under him */ : 0.4) && y > (was ? Math.min(top - h * 2, top - depth - 0.3) : top - h * 2) && (was || y < top - h * 0.3 && !(b.flows && !b.m.grounded && b.vel.y > 1.2) /* he leaps up out of it */) }
function wet(b: Body) { const W = seaOf(b), p = b.pos, depth = !W || b.dry > 0 ? 0 : W.depth(p.x, p.z); return depth > 0 && deep(b, depth - made(b), W!.height(p.x, p.z)) }
/** Metres that somebody's waves raise the water where he is, or lower it. His own splash digs a hollow around him, and that says nothing about how deep the pond is. */
const made = (b: Body) => b.e.g._wakes?.height(b.pos.x, b.pos.z) ?? 0
/** Will he fall into deep water within so many seconds? What he presses then is meant for the water. */
export function wetSoon(b: Body, s: number) { const W = seaOf(b), p = b.pos, v = b.vel, x = p.x + v.x * s, z = p.z + v.z * s; return !!W && v.y < 0 && W.depth(x, z) > 0.7 * b.h && p.y + v.y * s - 14 * s * s < W.height(x, z) - 0.3 * b.h }
/** The stream takes him along, with so much of its speed. */
export function streams(b: Body, share: number) { const W = seaOf(b)?.at(b.pos.x, b.pos.z); if (!W) return; W.flowAt(b.pos.x, b.pos.z, _v); b.m.blown.x += _v.x * share; b.m.blown.z += _v.z * share }
/** Shallow water over ground on which he could not stand: he swims on until there is some. */
function steep(b: Body, depth: number, top: number) { const p = b.pos, h = depth > 0.12 * b.h ? b.around.cast(p.x, top, p.z, 0, -1, 0, depth + 0.3) : null; return !!h && h.normal.y < Math.cos(b.m.s.slope) }
/** What there is of him over his hips, as a share of his height: only that bumps into things while he swims. */
const LIES = 0.45
/** How high over his place his hips are now: hardly anything of somebody who lies on his back. */
const middle = (b: Body) => { const { x: { m }, t } = b.body, H = m.middle; return H ? b.hips / 0.52 * (H[0] + (H[1] - H[0]) * clamp(t / H[2])) : b.hips }
/** Does deep water carry him on this step? If not he stands, falls or has leapt out. In the water his place is that of his hips, on land that of his feet. */
export function carried(b: Body): boolean {
  const c = b.e as Character, g = c.g, W = seaOf(b), p = c.pos, was = c.swimming, own = b.flows && !!b.ways.dives
  const { sea } = b, depth = sea.depth = !W || b.dry > 0 || !c.alive ? 0 : W.depth(p.x, p.z), top = sea.top = depth > 0 ? W!.height(p.x, p.z) : 0
  const waves = depth > 0 ? made(b) : 0, still = depth - waves; sea.still = top - waves; c.swimming = deep(b, still, top) || was && own && still < b.h * 0.55 && steep(b, depth, top)
  if (!c.swimming) {
    // Back on its feet where it gets shallow: the body stands at once, the picture follows.
    // Over a wall, or where somebody has let the water out, there is none at all: his feet hang down as far as there is room.
    if (was && own && c.alive && !(depth > 0) && b.dry <= 0) { const low = clamp(b.around.below(0, 0), 0, b.hips); b.shifts(-low); if (low < b.hips) { b.m.grounded = true; b.m.free = 0; c.vel.y = 0 } return false }
    if (was && c.alive && depth > 0 && b.dry <= 0) { const rise = p.y - (top - depth); if (rise > 0 && rise < c.height) { if (own) { b.shifts(-rise); b.m.grounded = true; b.m.free = 0 } else { p.y -= rise; b.m.lift += rise } c.vel.y = 0 } } return false
  }
  if (own) b.duck(LIES); if (!was) { c.crouching = c.blocking = false; if (c.vel.y < -6) g.fx?.('plunge' /* its rings are real ones */, [p.x, top, p.z], { scale: clamp(-c.vel.y / 10, 0.6, 1.4) }); if (own) { let up = middle(b); while (up > 0 && !b.around.fits(up)) up -= b.hips / 8; b.shifts(Math.max(0, up)) /* less under a jetty, or he would come up through it */; if (b.m.grounded) c.vel.y = Math.max(c.vel.y, 1.2) /* he pushes himself off */ } } return true
}
/** One step in deep water by today's numbers: he rises to the surface and stays there. False when he stands, falls or has leapt out. */
function afloat(b: Body): boolean {
  const c = b.e as Character, p = c.pos, m = b.m; if (!carried(b)) return false
  // In the water the origin of the moves is the surface.
  c.vel.y += ((b.sea.top - 0.06 - p.y) * 34 - c.vel.y * 9) * STEP; m.free = Math.max(m.free, 0.04); b.rising = false
  if (b.steered && !b.flows && b.pad.since('jump') <= 0.1 && b.pad.waits('jump')) { b.pad.eat('jump'); b.becomes('leap_out'); b.rising = false; return false }
  return true
}
/** Out of the water: the body stands no more in it, and a jump carries him. */
export function leapOut(b: Body) { const e = b.e, p = e.pos; b.dry = 0.45; e.swimming = false; b.m.grounded = false; b.leap(0.95); e.g.fx?.('plunge', [p.x, seaOf(b)?.height(p.x, p.z) ?? p.y, p.z], { scale: 0.6 }) }

/** How high shallow water stands at a place, if he is in some. */
const pools = (b: Body, x: number, z: number) => { const W = seaOf(b), deep = W?.depth(x, z) ?? 0, top = deep > 0.04 ? W!.height(x, z) : 0; return deep > 0.04 && b.pos.y < top ? top : undefined }
function landed(b: Body, hard: number) {
  const c = b.e as Character, v = c.vel, g = c.g; b.jumps = c.jumps - 1; b.down = g.clock.tick; b.hard = Math.max(0, (hard * hard / 58 - 0.17) / 3.4); c.cues.jolt('land', b.hard, v.x, hard, v.z); c.emit('land', hard)
  // The harder, the louder and deeper. From a fall that he can hardly stand the ground shakes, and a controller with it.
  const deep = smooth(11, 21, hard); g.sfx?.('land', { at: c, volume: clamp(hard / 18, 0.15, 0.9), pitch: 1 - 0.3 * deep }); if (deep > 0.05 && b.flows && c.player) { c.player.camera.shake(0.3 * deep); c.player.input.rumble(0.25 + 0.55 * deep, 0.08 + 0.1 * deep) }
  const wades = pools(b, c.pos.x, c.pos.z) !== undefined; if (hard > (wades ? 4 : 9)) g.fx?.('land', c.pos, { scale: clamp(hard / 14, wades ? 0.4 : 0.6, 1.6), ...(!wades && { sfx: false }) })
  if (hard > 9) { if (!b.flows && !c.busy && hard > 13 && c.can('land') && c.wish.lengthSq() < 0.1) c.play('land', { speed: 1.3, fade: 0.05 }) }
  if (c.opts.fallSafe && hard > c.opts.fallSafe) c.hurt((hard - c.opts.fallSafe) * 6, { kind: 'fall', force: true })
}
function trod(b: Body) {
  if (b.on === 'water') {
    const { e, sea, yaw, pos: p } = b, k = b.h / 1.78; e.g.sfx?.(STROKE, { at: e, volume: 0.35 * clamp(b.speed / 2.5, 0.4, 1), pitch: b.steps % 2 ? 1 : 0.88 })
    // At a crawl one hand goes in ahead of him, and behind him his feet beat the water.
    if (b.flows && b.asked >= 2 && sea.top - p.y < 0.3 * k && sea.depth > 0.85 * b.h) { const x = Math.sin(yaw) * k, z = Math.cos(yaw) * k, a = b.print.foot ? -0.26 : 0.26; e.g.fx?.('paddle', [p.x + x + z * a, sea.top, p.z + z - x * a], { scale: k }); e.g.fx?.('paddle', [p.x - x, sea.top, p.z - z], { scale: 0.75 * k }) } return
  }
  const c = b.e as Character, g = c.g, s = c.pacing, surface = underfoot(b); c.emit('step', surface, c, b.print); c.nerves?.tread(clamp(s / 3, 0.5, 1))
  // Short legs take more steps than others, and lighter ones.
  const light = b.leggy / c.height; if (heard(b)) g.sfx?.('footstep_' + surface, { at: c, volume: (c.crouching ? 0.12 : c.sprinting ? 0.5 : 0.32) * clamp(s / 1.6, 0.3, 1) * (0.5 + 0.5 * light), ...(light < 0.9 && { pitch: 1.3 - 0.3 * light }) })
  if (c.player) { const { x, y, z } = b.print, pool = s > 1.5 ? pools(b, x, z) : undefined; if (pool !== undefined && pool > y) g.fx?.('paddle', [x, pool, z], { scale: (0.6 + s / 10) * c.height / 1.78 }); else if (s > 5) g.fx?.('step', c.pos, { amount: 0.6 * light }) }
  // Whatever burns his soles hisses under each of them.
  if (c.player && b.m.ground?.is('hot')) { g.sfx?.(SIZZLE, { at: c, volume: 0.6 }); g.fx?.('singe', [b.print.x, b.print.y, b.print.z], { scale: c.height / 1.78, sfx: false }) }
  if (c.player && b.since('swim') < 3) g.fx?.('drip', c.pos, { scale: 0.6, sfx: false }) // whoever has just swum leaves a trail
}
/** A sole on something hot. */
const SIZZLE: RecipeOptions = { volume: 0.38, layers: [{ wave: 'noise', seconds: 0.34, attack: 0.004, filter: 'band', cutoff: 3000, cutoffTo: 5200, q: 0.6, fade: 3, volume: 0.8 }, { wave: 'crackle', freq: 90, seconds: 0.2, filter: 'high', cutoff: 1400, volume: 0.8 }] }
/** An arm goes through the water. */
const STROKE: RecipeOptions = { wave: 'noise', seconds: 0.3, attack: 0.07, filter: 'band', cutoff: 700, cutoffTo: 1500, q: 0.8, fade: 2, volume: 0.6 }
/** Two hands on a wall. */
const PALMS: RecipeOptions = { volume: 0.38, layers: [0, 0.028].flatMap((delay) => [{ wave: 'noise' as const, delay, seconds: 0.05, attack: 0.001, filter: 'band' as const, cutoff: 1900, cutoffTo: 800, q: 0.9, fade: 4, volume: 1 }, { wave: 'sine' as const, delay, freq: 210, to: 95, seconds: 0.07, fade: 3, volume: 0.6 }]) }
export const PEOPLE: Ways = {
  crisp, bound: (b) => b.slip > 0 || !!b.e.burst || !!b.e.swimming || wet(b), afloat: (b) => !!b.e.swimming, swim: [0.52, 0.75], dives: true, douses: (b) => wet(b) && carried(b), streams: (b) => streams(b, 0.5 * smooth(0.25, 0.7, b.sunk / b.h)) /* on his feet he stands up to it, and gives way step by step */, landed, trod, jolt: (b, kind, power, x, y, z) => (b.e as Character).cues.jolt(kind, power, x, y, z),
  bumps: (b, speed) => { if (!b.flows) return; const { e } = b; b.jolt('bump', clamp(speed / 7, 0.4, 1)); e.g.sfx?.('punch', { at: e, volume: 0.35 * clamp(speed / 7), pitch: 1.5 }) },
  // Both palms slap on it, one right after the other.
  meets: (b, speed) => { const c = b.e as Character, k = clamp(speed / 8.25); if (!b.flows || !c.player || speed < 0.6 * b.run) return; c.g.sfx?.(PALMS, { at: c, volume: 0.3 + 0.6 * k, pitch: 1.1 - 0.25 * k }); if (k > 0.9) sound(b, 'land', 0.4, 0.8); c.player.camera.shake(0.14 * k * k); c.player.input.rumble(0.15 + 0.4 * k * k, 0.07 + 0.05 * k) },
  roll: (b) => { const c = b.e as Character; c.dash({ move: 'roll', seconds: 0.55, speed: Math.max(7.5, c.speed * 1.45), safe: 0.4, drag: 1.1 }) },
  links: chimes,
  brakes: (b, s) => { scuff(b, 0.8 * s / b.sprint); if ((b.e as Character).player) (b.e as Character).g.fx?.('step', b.pos, { amount: 0.9 * b.leggy / b.h }) },
  rolls: (b) => { sound(b, 'tumble', 0.45); (b.e as Character).g.fx?.('step', b.pos, { amount: 1.4 }) },
  slam: (b) => { const c = b.e as Character; c.cues.jolt('pound', 1.3, 0, 30); if (!b.flows) c.play('pound_land', { fade: 0.03 }) /* else his landing shows it */ },
  again: (b) => { const c = b.e as Character; if (c.can('roll')) c.play('roll', { seconds: 0.5, fade: 0.08 }) },
}

// ---- asked for from outside ----
/** A dash, or a roll that cannot be hurt: something carries him for a while. Gives the seconds it takes, 0 for none. */
export function dashed(c: Character, o: Dash) {
  const d = o.dir ? _v.set(o.dir.x, 0, o.dir.z) : c.wish.lengthSq() > 0.01 ? _v.copy(c.wish) : _v.copy(c.forward); d.y = 0; if (d.lengthSq() < 1e-6) return 0; d.normalize()
  const seconds = o.seconds ?? 0.42, speed = o.speed ?? Math.max(9, c.speed * 1.9); c.burst = { v: d.clone().multiplyScalar(speed), t: 0, total: seconds, drag: o.drag ?? 1.6 }; c.rooted = Math.max(c.rooted, seconds); if (o.safe) c.safe = Math.max(c.safe, o.safe)
  if (!c.strafe || o.move === 'roll') c.yaw = yawOf(d.x, d.z)
  if (o.move) c.play(o.move, { seconds: seconds * 1.15, fade: 0.06 }); c.emit('dash'); return seconds
}
/** Somebody threw him. */
export function thrown(b: Body, v: Vector3) { const c = b.e as Character; c.burst = undefined; c.vel.add(v); b.slip = Math.min(0.7, 0.18 + v.length() * 0.035); if (v.y > 1) { b.m.free = 0.1; b.m.grounded = false } }
/** What a blow is to whoever plays him, beyond what the health it takes tells already (kit/combat.ts): the heavier, the deeper it sounds and the longer the picture holds its breath. */
function jars(c: Character, info: Hurt, weight: number) {
  const p = c.player, { g } = c, k = clamp(weight); if (!p || p.bot || k < 0.2 || info.amount > 0 && info.amount / Math.max(1, c.maxHp) > 0.6 * k) return
  g.sfx?.(k > 0.45 ? 'hit_heavy' : 'punch', { at: c, volume: 0.35 + 0.6 * k, pitch: 1.15 - 0.3 * k }); p.camera.shake(0.1 + 0.35 * k); p.input.rumble(0.25 + 0.65 * k, 0.08 + 0.12 * k); if (k > 0.45 && g.players.filter((q) => !q.bot).length === 1) g.hitstop?.(k > 0.85 ? 0.08 : 0.045)
}
/** A blow that he outlived, of so much weight. thrown: a move of his shows what it does to him. */
export function struck(c: Character, info: Hurt, weight: number, thrown: boolean, hangs = false) {
  jars(c, info, weight)
  const d = info.dir, k = d && d.lengthSq() < 1.01 ? 4 : 1 /* a blow that pushes has its speed in it */; const w = info.way, by = clamp(Math.max(weight, info.amount / Math.max(1, c.maxHp)))
  // Whoever is struck goes with the blade: to the side that it went to, and into his knees under one from above, however much he can take.
  if (w) c.cues.jolt('hit', Math.max(by, clamp((info.push ?? 5) / 20, 0, 0.5)) * (info.blocked ? 0.35 : 1), 0.7 * (d?.x ?? 0) * k + 5 * w.x, 4 * Math.max(0, -w.y), 0.7 * (d?.z ?? 0) * k + 5 * w.z); else c.cues.jolt('hit', by, d ? d.x * k : 0, 0, d ? d.z * k : 0)
  if (thrown || info.blocked /* his guard shows it */ || hangs /* no clip knows of that: it is seen by his springs, and by the hand that slips */ || c.busy && info.amount < c.maxHp * 0.25) return
  if (c.can('hit')) c.play(info.amount > c.maxHp * 0.3 && c.can('hit_big') ? 'hit_big' : 'hit', { upper: c.pacing > 1 && !(w && c.wish.lengthSq() < 0.05) /* he goes where he wants to, and is not only thrown */ ? 0.8 : 0, speed: 1.25, fade: 0.05 })
}
