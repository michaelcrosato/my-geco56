// Up, along and down on things that are made for it: ladders, ropes, poles, bars, rails, lines, marked walls, a cloth. Rows 21 to 25 of the plan.
import { Quaternion, Vector3 } from 'three'
import type { Entity } from '../../../core/entity'
import { angleTo, clamp, smooth, wrapAngle, yawOf } from '../../../core/math'
import { STEP } from '../../../core/time'
import type { RecipeOptions } from '../../../audio/dsp'
import { GLIDES, HANGS } from '../../gear'
import { gearOf, type Bar, type Climbable, type Track, type Trunk } from '../../skills'
import { t as text } from '../../../ui/lines'
import { chimes, strains } from '../airs'
import type { Body } from '../body'
import { asks, follows, goAlong, keeps, leadsOn, means, rideOn, rides, STAYS, takes, TURNS, wallAt, type Holds } from '../holding'
import type { Grip, HeroMove, LimbName, MoveSet, Palm, Rungs, V3 } from '../move'
import { brink, caught, overAt } from './ledge'
import { wallSoon } from './wall'

const FEET = ['footL', 'footR'] as const, _a = new Vector3(), _b = new Vector3(), _t = new Vector3(), _q = new Quaternion(), xyz = (x = 0, y = 0, z = 0): V3 => ({ x, y, z })

/** Has all his jumps again, and stands nowhere: he holds on to something. */
function holds(b: Body) { const e = b.e; e._fresh(); b.dashes = e.skills.dashes; b.sailed = 0; b.armed = false; b.same.set(0, 0, 0); b.ran.set(0, 0, 0) }
/** Something that goes along with him, as he has it himself: handles, the rim of a cloth, the posts of a ladder that his hands slide down. x to his left, y over his feet, z ahead. */
const own = (b: Body, palm: Palm, x: number, y: number, z: number, out = xyz(0, 0, -1)): Grip => ({ host: b.e, kind: 'point', palm, at: xyz(x, y, z), out })
/** Which way something looks that looked to out when it was made, however it has turned since. */
const facing = (e: Entity & { data: Record<string, any> }, out: Vector3) => { const was = e.data.$yaw as number | undefined; if (was === undefined) e.data.$yaw = e.yaw; else if (was !== e.yaw) { out.applyAxisAngle(UP, angleTo(was, e.yaw)); e.data.$yaw = e.yaw } return out }
const UP = new Vector3(0, 1, 0)

/** He takes hold from where he is and as fast as he is, and what he lacks to his place there goes in a moment, however that place moves. quick: how soon, shares a second. */
function takesHere(b: Body, to: Vector3, quick: number) { const G = b.grasp; G.off.copy(b.pos).sub(to); G.speed.copy(b.vel); G.quick = quick; G.fresh = true }
function comes(b: Body, to: Vector3) {
  const { off: o, speed: v, quick: q } = b.grasp, t = b.t, k = Math.exp(-q * t); if (b.grasp.fresh) { /* How fast that place goes itself is seen on the first step. */ b.grasp.fresh = false; const p = b.pos; v.x -= (to.x - p.x + o.x) / STEP; v.y -= (to.y - p.y + o.y) / STEP; v.z -= (to.z - p.z + o.z) / STEP; v.clampLength(0, 6) }
  return q * t < 9 ? to.addScaledVector(o, (1 + q * t) * k).addScaledVector(v, t * k) : to
}

// ---- ladders and ropes ----
/** One of them that he is at, and that he means to climb. */
function grabs(b: Body, kind: Climbable['kind']): Climbable | undefined {
  const { e, m, pad, plane } = b, my = pad.y, list = gearOf(e.g).climb, flows = b.flows; if (!list.length || !e.player || b.locked || b.still > 0 || m.grounded && Math.abs(my) <= 0.5 && !flows || e.vel.y > 7 && !my) return
  for (const c of list) {
    if (c.kind !== kind || !c.e.alive) continue; const mid = e.pos.y + b.h * 0.62, p = c.e.pos
    if (kind === 'rope') {
      const s = clamp(p.y - mid, 0.3, c.h), at = c.at(s, _a); if (Math.abs(p.y - mid - s) > 0.75 || m.grounded && my < 0.5) continue; const dx = e.pos.x - at.x, dz = e.pos.z - at.z; if (dx * dx + dz * dz > (b.r + 0.4) ** 2 || c.swing!.rider?.alive) continue; b.mark = s
    } else {
      const up = e.pos.y - p.y; if (up < -0.6 || up > c.h + 0.12) continue; const dx = e.pos.x - p.x, dz = e.pos.z - p.z, o = facing(c.e, c.out), d = dx * o.x + dz * o.z, side = Math.abs(dx * o.z - dz * o.x); if (side > c.w / 2 + b.r * 0.6 || Math.abs(d) > b.r + 0.75) continue
      const into = -(pad.way.x * o.x + pad.way.z * o.z) * pad.push, top = up > c.h - 0.4; if (!plane && !m.grounded && d < -0.1) continue
      // From above, whoever walks out over it means to climb down; at a run he goes on.
      if (m.grounded ? !(top ? (flows ? b.speed < 1.3 * b.walk && d < 0.1 && !brink(b) : my < -0.5) && (!!plane || into < -0.4) : plane ? my > 0.5 : into > (flows ? 0.3 : 0.5) && d > 0) : !(plane ? my > 0.4 || my < -0.4 && up > 0.8 : into > 0.3 || top && e.vel.y < 0 && up > 0.5)) continue; b.mark = up
    }
    return b.found = c
  }
}
/** A ladder that hangs under an edge, whoever goes down there. */
export function ladderAt(b: Body, x: number, y: number, z: number): Climbable | undefined { for (const c of gearOf(b.e.g).climb) if (c.kind === 'climb' && c.e.alive && Math.abs(c.e.pos.y + c.h - y) < 0.3 && Math.hypot(c.e.pos.x - x, c.e.pos.z - z) < c.w / 2 + 0.45) return c }
function takesHold(b: Body, c: Climbable) { const { e, m } = b; b.climbs = c; e.vel.set(0, 0, 0); e.wish.copy(b.pad.plain); m.free = 0.1; m.grounded = false; holds(b); rideOn(b, c.kind === 'climb' ? c.e : undefined); e.g.sfx?.('land', { at: e, volume: 0.2 }) }
function leaves(b: Body) { const w = b.climbs?.swing; if (w?.rider === b.e) w.rider = undefined; b.climbs = undefined; b.e.skills.rope = undefined; b.again = 0.35 }
/** Hands and feet on the rungs of a ladder. */
function onRungs(b: Body, c: Climbable) {
  const every = c.every ?? 0.34, first = c.first ?? every / 2, n = Math.floor((c.h - first) / every + 1e-6), g: Rungs = { host: c.e, kind: 'line', palm: 'bar', at: xyz(0, first), out: xyz(0, 0, 1), along: xyz(0, 1), every, aside: Math.min(0.19, c.w / 2 - 0.1), ends: [0, n * every] }
  b.grip = g; b.hold('handL', g, 0.12); b.hold('handR', g, 0.15); b.hold('footL', g, 0.16); b.hold('footR', g, 0.19)
}
/** So high over his feet is a share of what his hands reach up to. */
const armsOf = (b: Body, share: number) => b.h * b.e._reach * share
/** Metres that a climber's middle is from the rungs. */
const near = (b: Body) => b.r * 0.9 + 0.05
/** How far he wants up a ladder, or down it. To its sides there is no way: the stick pushed towards it is up as well. */
const rungs = (b: Body, o: Vector3) => { const { lift, side, into } = asks(b, o); return side && Math.abs(lift) < 0.8 * Math.abs(side) ? into : lift }
/** So high over the foot of a ladder are his feet on its last rungs: his hands have none above. */
const last = (b: Body, c: Climbable) => b.flows ? Math.max(0, c.h - b.h * 0.66) : c.h
/**
 * From a ladder to what lies a step off, that way and so far past its edge: a floor that is firm, with room for him and nothing between, that begins no higher than that and ends no more than half his height under
 * his feet. tiles: only a roof, which rises behind its eaves. False: there is none.
 */
function stepsOver(b: Body, c: Climbable, x: number, z: number, past: number, high: number, tiles = false): boolean {
  const { pos: p, around: a } = b, d = past + b.r + 0.3, X = c.e.pos.x + x * d, Z = c.e.pos.z + z * d, h = a.cast(X, high, Z, 0, -1, 0, high - p.y + 0.55 * b.h, true), on = h ? a.owner(h) : undefined; if (!h || h.timeOfImpact < 0.01 || h.normal.y < b.m.firm(on) || tiles && on?.data.steep === undefined) return false
  const y = high - h.timeOfImpact + 0.005; if (a.cast(X, y + 0.1, Z, 0, 1, 0, 0.9 * b.h) || a.cast(p.x, Math.max(y, p.y) + 0.5 * b.h, p.z, x, 0, z, d + b.r)) return false
  b.out.set(-x, 0, -z); overAt(b, y, X - x * (b.r + 0.26), Z - z * (b.r + 0.26), b.r + 0.26, 0.36); return true
}
/** On a floor to his right, or to his left: it begins no higher than his waist. */
const beside = (b: Body, c: Climbable, o: Vector3, s: number) => stepsOver(b, c, o.z * s, -o.x * s, c.w / 2, b.pos.y + 0.5 * b.h)
/** A ladder often reaches higher than what it leans on, a roof above all: at its end he steps over to what is there, before him, a little further on, or beside him. */
function goesOver(b: Body, c: Climbable, o: Vector3): boolean {
  const top = c.e.pos.y + c.h + 0.55; for (const past of [0, 0.4]) if (stepsOver(b, c, -o.x, -o.z, past, top) || stepsOver(b, c, -o.x, -o.z, past, top + 0.45 * b.h, true)) return true
  return beside(b, c, o, 1) || beside(b, c, o, -1)
}
/** Up and down the rungs. With a jump he goes three of them at once, with sprint he slides down between his hands and feet. */
function climbsRungs(b: Body): string | void {
  const { e, m, pad, pos: p, grasp: G } = b, c = b.climbs!, S = e.skills; if (!c.e.alive || !rides(b)) return ''; const o = facing(c.e, c.out); let go = rungs(b, o); if (Math.abs(go) < 0.25) go = 0
  if (pad.waits('jump') && go > 0.3 && G.swap <= 0 && b.mark < last(b, c) - 0.01) { pad.eat('jump'); G.swap = 0.2; b.jolt('jump', 0.3) } G.swap -= STEP; const slides = go < -0.4 && pad.sprint > 0.3, was = S.rate
  const want = slides ? -7.5 : G.swap > 0 ? 6.4 : go * (go > 0 ? 3.4 : 4.6), rate = S.rate = was + clamp(want - was, -(slides ? 26 : 60) * STEP, 60 * STEP); if (slides !== (b.dust > 0)) { b.dust = +slides; if (slides) { const w = c.w / 2 - 0.02; for (const s of [1, -1]) { const at = s > 0 ? 'L' : 'R'; b.hold(`hand${at}`, own(b, 'bar', w * s, armsOf(b, 0.63), near(b)), 0.08); b.hold(`foot${at}`, own(b, 'bar', w * s, b.h * 0.12, near(b)), 0.1) } } else onRungs(b, c) }
  b.mark += rate * STEP; const left = c.h - b.mark, top = c.e.pos.y + c.h
  // The top is before his chest: he goes over it, if there is a floor; or over to what else he can step on from there. Else he stays on the last rungs.
  if (left < b.h * 0.66 && go > 0) { _b.set(c.e.pos.x, top, c.e.pos.z).addScaledVector(o, -(b.r + 0.3)); const f = b.around.floor(_b.x, top, _b.z); if (f !== undefined) { b.out.copy(o); overAt(b, f, c.e.pos.x - o.x * 0.04, c.e.pos.z - o.z * 0.04, b.r + 0.34, clamp(left * 0.2 + 0.14, 0.2, 0.36)); return 'pull_up' } if (goesOver(b, c, o)) return 'pull_up' }
  // To what is beside it he steps over from any rung, if he points there.
  if (Math.abs(G.side) > 0.5 && Math.abs(G.lift) < 0.4 * Math.abs(G.side) && b.t > 0.3 && b.mark > 0.5 * b.h && beside(b, c, o, Math.sign(G.side))) return 'pull_up'
  const most = last(b, c); if (b.mark > most) { b.mark = Math.max(most, b.mark - 5 * STEP) /* whoever steps off a roof and catches it comes down to where his hands have rungs */; if (S.rate > 0) S.rate = 0 }
  if (rate < 0 && b.dry <= 0 && b.around.water() && b.around.water()!.depth > b.h * 0.75 && b.around.water()!.top - p.y > b.h * 0.7) return '' // down into the water: there he swims
  if (rate < 0 && (b.mark <= 0 || !c.e.parent && b.around.floor(p.x, p.y + rate * STEP - 0.05, p.z) !== undefined && b.t > 0.2)) { e.vel.set(0, Math.max(rate, -3), 0); return '' } b.mark = Math.max(0, b.mark)
  const k = 1 - Math.exp(-18 * STEP), f = near(b); p.x += (c.e.pos.x + o.x * f - p.x) * k; p.z += (c.e.pos.z + o.z * f - p.z) * k; p.y = c.e.pos.y + b.mark; e.vel.set(0, rate, 0); b.clings(); m.lift *= Math.exp(-14 * STEP); b.face(-o.x, -o.z, 16)
  if (slides) { if (e.g.clock.tick % 6 === 0) e.g.fx?.('step', p, { amount: 0.4, scale: 0.5 }) } else if (Math.abs(rate) > 0.5 && Math.floor(b.mark / 0.7) !== Math.floor((b.mark - rate * STEP) / 0.7)) e.g.sfx?.('footstep_' + (c.e.data.surface ?? 'wood'), { at: e, volume: 0.25 })
}

// ---- a rope ----
/** Share of his height at which his middle is, about which he is turned with a rope or round a bar; and how far a rope is before it. */
const MID = 0.56, BEFORE = 0.21
/** Hands and feet on a rope: on it, as it is drawn. */
function onRope(b: Body, c: Climbable, feet: boolean) { const g = (b.grip as Rungs) ?? (b.grip = { host: c.line, kind: 'line', palm: 'bar', at: xyz(), out: xyz(0, 0, -1), along: xyz(0, 1), aside: 0.01, ends: [-c.h, -0.05] } as Rungs); b.hold('handL', g, 0.1); b.hold('handR', g, 0.1); if (feet) { b.hold('footL', g, 0.16); b.hold('footR', g, 0.16) } }
/** Whoever keeps the stick where he wants to go swings further every time: he pushes only as long as it goes there, and hardly any more when it is high up. */
const pumps = (at: number, v: number, w: number) => w * v < -0.1 ? w * 0.15 : at * w > 0 ? w * clamp((1.05 - Math.abs(at)) / 0.35) : w
/** Hangs before it, turned with it, and pushes with the swing. Whoever stays calm and holds the stick up or down climbs; with [sprint], or looked at from the side, where the swing goes left and right, he does so at once, and with [sprint] he slides down. */
function swings(b: Body): string | void {
  const { e, m, pad, pos: p, grasp: G } = b, S = e.skills, v = e.vel, c = b.climbs!, w = c.swing!, wish = e.wish; if (!c.e.alive) return ''; const fast = Math.hypot(w.vx, w.vz) * b.mark, my = pad.y; G.s = fast < 1.1 && Math.abs(my) > 0.5 ? G.s + STEP : fast > 1.6 || Math.abs(my) < 0.3 ? 0 : G.s
  const beside = !pad.blind && Math.abs(my) > Math.max(0.5, Math.abs(pad.x)) && Math.abs(Math.cos(e.player!.input.yaw - b.yaw)) < 0.6; if ((pad.sprint > 0.3 || beside) && Math.abs(my) > 0.5) G.s = Math.max(G.s, 0.4) + STEP
  const climbs = G.s > 0.35, slides = climbs && my < -0.5 && pad.sprint > 0.3; S.rate = climbs ? Math.sign(my) * (my > 0 ? 2.2 : slides ? 6.4 : 3.2) * Math.min(1, (G.s - 0.35) * 6) : 0;
  // It runs through his hands, and that is hot.
  if (slides && b.mark < c.h - 0.2 && e.g.clock.tick % 5 === 0) { const h = p.y + armsOf(b, 0.7); e.g.fx?.('smoke', [p.x, h, p.z], { amount: 0.35, scale: 0.22, sfx: false }); if (e.g.clock.tick % 20 === 0) e.g.sfx?.('skid', { at: e, volume: 0.3, pitch: 1.5 }) }
  b.mark = clamp(b.mark - S.rate * STEP, 0.55, c.h - 0.15); w.held = b.mark; w.pushX = climbs ? 0 : pumps(w.x, w.vx, wish.x); w.pushZ = climbs ? 0 : pumps(w.z, w.vz, wish.z)
  // He keeps his face to the one end of the swing: he swings back backwards.
  if (pad.push > 0.4 && !beside) { const y = yawOf(pad.way.x, pad.way.z), d = wrapAngle(y - b.yaw), to = Math.abs(d) > 1.9 ? wrapAngle(d + Math.PI) : d; b.yaw += clamp(to, -3 * STEP, 3 * STEP) } const feet = climbs && b.mark < c.h - 0.5 * b.h /* below that there is no rope for them */; if (feet === !b.holds.footL) { if (feet) onRope(b, c, true); else { b.drop('footL'); b.drop('footR') } }
  const x = p.x, y = p.y, z = p.z; p.copy(comes(b, placeBefore(b, c))); v.set(p.x - x, p.y - y, p.z - z).divideScalar(STEP); S.tilt = clamp(w.x, -1, 1); b.clings(); m.lift *= Math.exp(-14 * STEP); if (w.x * w.vx + w.z * w.vz > 0) ripens(b, RIPE.rope, Math.hypot(w.x, w.z), fast)
}
/** His place before it: his middle is as far from it wherever it hangs, and he leans with it. */
function placeBefore(b: Body, c: Climbable): Vector3 {
  const up = b.e.skills._up(_t), x = Math.sin(b.yaw), z = Math.cos(b.yaw), at = c.at(b.mark, _a), f = up.x * x + up.z * z, gx = x - up.x * f, gy = -up.y * f, gz = z - up.z * f, off = BEFORE * b.h / 1.78 / Math.hypot(gx, gy, gz), down = b.h * (0.62 - MID)
  at.x -= gx * off + up.x * down; at.y -= gy * off + up.y * down + b.h * MID; at.z -= gz * off + up.z * down; return at
}
// ---- the moment to let go ----
/** Radians from hanging straight at which a swing throws him furthest, on the way up; metres a second that it takes; and what he gets for it: share faster, share of a jump higher. */
const RIPE = { rope: [0.36, 0.95], bar: [0.5, 1.15] }, FAST = 3, GAIN = [1.16, 0.3]
/** A crown that somebody shakes. */
const RUSTLE: RecipeOptions = { wave: 'noise', filter: 'band', cutoff: 3400, q: 0.5, seconds: 0.42, attack: 0.05, gust: [9, 0.7], volume: 0.5 }
/** What one hears of it. */
const CREAK: RecipeOptions = { wave: 'crackle', freq: 46, to: 120, seconds: 0.24, body: 'wood', ring: 0.35, volume: 0.5 }
/** a: how far he has swung, in radians, on the way up; v: how fast he goes, m/s. A glint at his hands and a creak say when it begins. */
function ripens(b: Body, [from, to]: readonly number[], a: number, v: number) {
  const { g } = b.e, now = g.clock.tick; if (a < from || a > to || v < FAST) return; if (b.steered && now - b.ripe > 2) { const p = b.pos; g.fx?.('pickup', [p.x, p.y + 1.05 * b.h, p.z], { scale: 0.3 * b.h / 1.78, sfx: false }); g.sfx?.(CREAK, { at: b.e, volume: 0.4 }) } b.ripe = now
}
/** He has let go in that moment, or a step or two after it: on he goes, with a note, and on('perfect') hears of it. */
function perfect(b: Body): boolean { if (!b.steered || b.e.g.clock.tick - b.ripe > 4) return false; b.ripe = -1e9; chimes(b, b.prompt = Math.max(b.prompt, b.links) + 1); return true }

// ---- poles and bars ----
/** One that he may take hold of now. Of that which he has let go of he does so again only after something else, or from the ground. */
const barAt = (b: Body, kind: Bar['kind'], ok: (b: Body, r: Bar) => boolean): Bar | undefined => { for (const r of gearOf(b.e.g).bars) if (r.kind === kind && r.e.alive && (r !== b.bar || b.once()) && ok(b, r)) return r }
/** How thick a pole is so many metres over its foot, and where its middle is there: a trunk goes its own way. */
const thick = (r: Bar, y: number) => r.trunk ? r.trunk.thick(y) : r.half, middle = (r: Bar, y: number, out: Vector3) => (r.trunk ? r.trunk.at(y, out) : out.set(0, 0, 0)).add(r.e.pos)
/** So high over his feet he measures how far he is from it, a share of his height. */ const CHEST = 0.6
/** Metres from the middle of a pole to his. */
const round = (b: Body, r: Bar) => thick(r, b.mark + b.h * CHEST) + b.r * 0.62
/** A pole that he flies at, or that he pushes against in the air; or a tree. */
const poleAt = (b: Body) => {
  if (b.again > 0 || !b.steered || b.pad.push < 0.3) return; const r = b.vel.y > 7 ? undefined : barAt(b, 'pole', meetsPole); if (r) return r
  for (const w of gearOf(b.e.g).woods) { const t = w.trunk(b.pos.x, b.pos.z, b, meetsTree); if (t) return t } // at once: else he would run up its bark as up a wall
}
const meetsTree = (b: Body, r: Bar) => (r !== b.bar || b.once()) && meetsPole(b, r)
function meetsPole(b: Body, r: Bar) {
  const { pos: p, vel: v, pad } = b, foot = r.e.pos, up = p.y + b.h * CHEST - foot.y; if (up < b.h * 0.5 || up > r.long) return false
  // What stops him stands upright over the foot of a trunk, however that leans: from there he reaches it as well.
  const m = middle(r, up, _b), half = thick(r, up), near = b.r + half + Math.hypot(m.x - foot.x, m.z - foot.z), x = m.x - p.x, z = m.z - p.z, d = Math.hypot(x, z) || 1
  return d < near + (r.trunk ? 0.5 : 0.28) && half < TRUNK * b.h && (pad.way.x * x + pad.way.z * z) / d > 0.35 && Math.abs(pad.way.x * z - pad.way.z * x) < near /* the stick points at it, not past it */ && (v.x * x + v.z * z) / d > -1
}
/** The thickest trunk that arms go round, a share of his height; and how far round it hands and feet are, in radians from the middle of the side he is on. */
const TRUNK = 0.31, HUG = { handL: -1.15, handR: 1.15, footL: -0.7, footR: 0.7 } as const, LIMBS = ['handL', 'handR', 'footL', 'footR'] as const
/** Hands and feet on bark, each on its own side of the trunk. */
function onBark(b: Body, r: Bar, t: Trunk) {
  const bent = (y: number, way: V3, out: Vector3) => { const k = t.thick(y); t.at(y, out); out.x += way.x * k; out.z += way.z * k; return out }
  LIMBS.forEach((l, i) => b.hold(l, { host: r.e, kind: 'line', palm: 'flat', at: xyz(), out: xyz(), along: xyz(0, 1), ends: [0.05, r.long - 0.04], bent } as Rungs, 0.1 + i * 0.02)); b.grip = b.holds.handL?.grip; turnsRound(b, r)
}
/** They go round it with him. */
function turnsRound(b: Body, r: Bar) { for (const l of LIMBS) { const g = b.holds[l]?.grip; if (g?.host !== r.e) continue; _a.copy(b.out).applyAxisAngle(UP, HUG[l]); g.out.x = _a.x; g.out.z = _a.z } }
/** A crown shakes: leaves come down, and one hears it. */
function rustles(b: Body, r: Bar, amount: number) {
  const { leaf } = r.trunk ?? {}, { g } = b.e, y = r.e.pos.y + Math.max(b.pos.y - r.e.pos.y, r.long * 0.72); if (!leaf) return; g.fx?.('_shaken', [b.pos.x, y, b.pos.z], { color: leaf, amount, sfx: false }); g.sfx?.(RUSTLE, { at: b.e, volume: 0.3 + 0.4 * amount, pitch: 0.8 + 0.3 * g.rng.next() })
}
function onPole(b: Body, r: Bar) {
  if (r.trunk) return onBark(b, r, r.trunk)
  const g: Rungs = { host: r.e, kind: 'line', palm: 'bar', at: xyz(), out: xyz(b.out.x, 0, b.out.z), along: xyz(0, 1), aside: r.half * 0.5, ends: [0.05, r.long - 0.04] }; b.grip = g; b.hold('handL', g, 0.1); b.hold('handR', g, 0.13); b.hold('footL', g, 0.14); b.hold('footR', g, 0.17)
}
/** Does something stand so close beside him that he cannot go on round a pole to that side? 1 is his right. */
const besets = (b: Body, side: number) => !!b.around.cast(b.pos.x, b.pos.y + b.h * 0.55, b.pos.z, b.out.z * side, 0, -b.out.x * side, b.r + 0.06)
/** Up it with the stick, round it to either side, down it faster and faster; and on its top he stands. */
function climbsPole(b: Body): string | void {
  const { e, m, pad, pos: p, out: o, bar } = b, r = bar!, S = e.skills; if (!r.e.alive || !rides(b)) return ''; const { lift, side } = asks(b), up = Math.abs(lift) > 0.35 && Math.abs(lift) >= 0.8 * Math.abs(side) ? lift : 0
  const was = S.rate, want = up > 0 ? 2.3 * up : up < 0 ? -5.2 : 0, rate = S.rate = was + clamp(want - was, -(want < 0 ? 12 : 40) * STEP, 40 * STEP), slides = rate < -1.6; b.mark += rate * STEP; if (side && Math.abs(up) < 0.7 && !besets(b, Math.sign(side))) { keeps(b, Math.sign(side)); o.applyAxisAngle(UP, side * 2.8 * STEP).normalize() }
  if (slides !== (b.dust > 0)) { b.dust = +slides; if (slides) slidesDown(b, r); else onPole(b, r) }
  const g = b.grip as Rungs; if (r.trunk) turnsRound(b, r); else if (g?.host === r.e) { _a.copy(o).applyAxisAngle(UP, -r.e.yaw); g.out.x = _a.x; g.out.z = _a.z }
  // Up in the leaves every pull shakes some of them loose.
  if (r.trunk && rate && b.mark > r.long * 0.45 && Math.floor(b.mark / 0.9) !== Math.floor((b.mark - rate * STEP) / 0.9)) rustles(b, r, 0.25)
  if (b.mark > r.long - b.h * 0.72 && up > 0) { b.moved = true; return 'pole_top' }
  if (rate < 0 && (b.mark <= 0.02 || b.around.floor(p.x, p.y + rate * STEP - 0.05, p.z) !== undefined && b.t > 0.2)) { e.vel.set(0, Math.max(rate, -4), 0); return '' }
  const k = 1 - Math.exp(-20 * STEP), d = round(b, r), mid = middle(r, b.mark + b.h * CHEST, _a), x = p.x, z = p.z; p.x += (mid.x + o.x * d - x) * k; p.z += (mid.z + o.z * d - z) * k; p.y = r.e.pos.y + b.mark; e.vel.set((p.x - x) / STEP, rate, (p.z - z) / STEP); b.clings(); m.lift *= Math.exp(-14 * STEP); b.face(-o.x, -o.z, 18)
}

/** Down it with both hands and both feet round it. */
function slidesDown(b: Body, r: Bar) {
  const d = round(b, r), k = thick(r, b.mark + b.h * CHEST), hold = (l: LimbName, s: number, x: number, y: number, a: number, seconds: number) => b.hold(l, r.trunk ? own(b, 'flat', Math.sin(a) * k * s, y, d - Math.cos(a) * k, xyz(Math.sin(a) * s, 0, -Math.cos(a))) : own(b, 'bar', x * s, y, d), seconds)
  for (const s of [1, -1]) { const at = s > 0 ? 'L' : 'R'; hold(`hand${at}`, s, 0.01, armsOf(b, s > 0 ? 0.71 : 0.59), HUG.handR, 0.08); hold(`foot${at}`, s, 0.03, b.h * (s > 0 ? 0.16 : 0.08), HUG.footR, 0.1) }
}
/** The top of a pole: for both hands, and for each foot. */
const topOf = (r: Bar, x: number): Grip => { const m = r.trunk ? r.trunk.at(r.long, _a) : _a.set(0, 0, 0); return { host: r.e, kind: 'point', palm: 'flat', at: xyz(m.x + x, r.long, m.z), out: xyz(0, 1, 0) } }

/** Bars over his head that his hands meet, if he wants to go along them, not across below them, or holds the jump: how far along them goes to b.mark. */
const barsOver = (b: Body) => b.again > 0 || !b.steered || !b.flows && b.vel.y > 4 || b.pad.push < 0.3 && !b.pad.down('jump') ? undefined : barAt(b, 'bars', meetsBars)
/** At the height of the rung here, including sloping bars. Both the
 * anticipation and the catch use the same clearance. */
function belowBars(b: Body, r: Bar, x: number, y: number, z: number, speed: number) {
  if (Math.abs(x) > r.half + 0.15 || z < -0.3 || z > r.long + 0.3) return false
  const gap = r.rise * clamp(z, 0, r.long) / r.long - y - b.h * b.e._reach
  return gap <= 0.24 && gap >= -0.4 - Math.max(0, -speed * 0.04)
}
function meetsBars(b: Body, r: Bar) {
  const { pos, vel, pad } = b
  if (pad.push > 0.3 && Math.abs(_b.set(0, 0, 1).applyQuaternion(r.e.quat).dot(pad.way)) < 0.35) return false
  _a.copy(pos).sub(r.e.pos).applyQuaternion(_q.copy(r.e.quat).invert())
  if (!belowBars(b, r, _a.x, _a.y, _a.z, vel.y)) return false
  b.mark = clamp(_a.z, 0, r.long); b.stick = _a.x
  return true
}
/** Shares of his height that his hands are lower on them than he reaches: whoever goes hand over hand keeps his arms a little bent. */
const UNDER = 0.1
const placeUnder = (b: Body, r: Bar) => { const to = _a.set(b.stick, r.rise * b.mark / r.long, b.mark).applyQuaternion(r.e.quat).add(r.e.pos); to.y -= b.h * (b.e._reach - UNDER); return to }
/** Hand over hand along them, whichever way he looks. */
function goesUnder(b: Body): string | void {
  const { e, pad, pos: p, bar } = b, r = bar!, S = e.skills; if (!r.e.alive) return ''; const way = _t.set(0, 0, 1).applyQuaternion(r.e.quat), G = b.grasp; let on = b.plane || pad.push > 0.3 ? e.wish.dot(way) : 0
  // Whoever is looked at from the side goes on the way he looks with the stick up, and back with it down.
  if (b.flows && !pad.blind && Math.abs(on) <= 0.35 && Math.abs(pad.y) > 0.5) on = Math.abs(pad.y) * (G.goes ||= b.credit * Math.sign(pad.y)); else G.goes = 0; const go = Math.abs(on) > 0.35 ? on : 0
  // He looks where he goes; over his shoulder he only glances.
  const was = b.span, want = go * 2; b.span = was + clamp(want - was, -9 * STEP, 9 * STEP); let z = b.mark + b.span * STEP; if (z < 0 || z > r.long) { z = clamp(z, 0, r.long); b.span = 0 } b.mark = z; b.stick *= Math.exp(-6 * STEP); S.rate = b.span; if (Math.abs(go) > 0.3) b.credit = Math.sign(go)
  const x = p.x, y = p.y, Z = p.z; p.copy(comes(b, placeUnder(b, r))); e.vel.set(p.x - x, p.y - y, p.z - Z).divideScalar(STEP); b.clings(); b.m.lift *= Math.exp(-14 * STEP); if (b.credit) b.face(way.x * b.credit, way.z * b.credit, 7)
}

// ---- one bar to swing round ----
// A toy can reach above the hands in its hanging clip by tipping
// the helmet clear of the bar. Limit that extra reach to a hand span.
const barReach = (b: Body) => armsOf(b, 0.38) + b.h * clamp(0.74 - b.e._reach, 0, 0.09)
/** One before his hands or right over them, that he flies at. */
const barBefore = (b: Body) => b.again > 0 || !b.steered || b.vel.y > 6 || b.pad.push < 0.3 && b.speed < 1 ? undefined : barAt(b, 'bar', meetsBar)
/** Is the jump already carrying the hands towards a bar? A short projection lets
 * both arms rise in time, even if he leaves the ground on his back foot.
 * Only the pose uses this. Taking hold still waits for barBefore. */
export function barAhead(b: Body) {
  if (b.again > 0 || !b.steered || b.pad.push < 0.3 && b.speed < 1 || b.busy || b.load) return false
  const { pos, vel, m } = b, reach = barReach(b), height = armsOf(b, 0.68), steps = 12
  for (const r of gearOf(b.e.g).bars) {
    if (!r.e.alive) continue
    // His arms are up when he gets there, and big helmets have to turn under the first rung on the way up.
    if (r.kind === 'bars' && (b.flows || b.e._reach < 0.85 && b.e.skills.swing)) {
      _a.copy(pos).sub(r.e.pos).applyQuaternion(_q.copy(r.e.quat).invert())
      _b.copy(vel).applyQuaternion(_q)
      if (Math.abs(_a.x) > r.half + 0.15 + Math.abs(_b.x) * 0.25) continue
      let y = _a.y, v = vel.y
      for (let i = 0; i <= 15; i++) {
        if ((b.flows || v <= 4) && belowBars(b, r, _a.x + i * STEP * _b.x, y, _a.z + i * STEP * _b.z, v)) return true
        v -= m.pull(v, b.held) * STEP; y += v * STEP
      }
      continue
    }
    if (r.kind !== 'bar' || r === b.bar && !b.once('high_bar')) continue
    _a.copy(pos).sub(r.e.pos).applyQuaternion(_q.copy(r.e.quat).invert())
    _b.copy(vel).applyQuaternion(_q)
    if (Math.abs(_a.z) > reach + Math.abs(_b.z) * steps * STEP || Math.abs(_a.x) > r.half + Math.abs(_b.x) * steps * STEP) continue
    let y = -_a.y - height, v = vel.y
    for (let i = 0; i <= steps; i++) {
      const x = _a.x + i * STEP * _b.x, z = -_a.z - i * STEP * _b.z
      if (v <= 6 && Math.abs(x) <= r.half - 0.1 && y >= -armsOf(b, 0.155) && y * y + z * z <= reach * reach && (y <= 0.1 || z * Math.sign(_b.z) >= -0.25)) return true
      v -= m.pull(v, b.held) * STEP; y -= v * STEP
    }
  }
  return false
}
function meetsBar(b: Body, r: Bar) {
  const { pos: p, vel: v, pad } = b; _a.copy(p).sub(r.e.pos).applyQuaternion(_q.copy(r.e.quat).invert()); const y = -_a.y - armsOf(b, 0.68), z = -_a.z; if (Math.abs(_a.x) > r.half - 0.1 || Math.hypot(y, z) > barReach(b) || y < -armsOf(b, 0.155)) return false; _b.set(0, 0, 1).applyQuaternion(r.e.quat)
  const to = v.x * _b.x + v.z * _b.z, s = Math.abs(to) > 0.5 ? Math.sign(to) : Math.sign(pad.way.x * _b.x + pad.way.z * _b.z) || 1; if (z * s < -0.25 && y > 0.1) return false; b.credit = s; b.stick = _a.x; return true
}
/** Metres from the bar to his middle, and what he swings by: nobody swings faster because his arms are short. */
const armOf = (b: Body) => b.h * (b.e._reach - 0.075 - MID), SWING = 0.55
const placeAbout = (b: Body, r: Bar) => { const l = armOf(b), to = _a.set(b.stick, 0, 0).applyQuaternion(r.e.quat).add(r.e.pos).addScaledVector(b.along, Math.sin(b.mark) * l); to.y -= Math.cos(b.mark) * l + MID * b.h; return to }
/** Round it like a pendulum: the stick pushes with the swing, never much against it, and whoever keeps it there goes all the way round after a while. b.mark: radians from hanging straight down, ahead of him above 0; b.span: how fast. */
function goesRound(b: Body): string | void {
  const { e, pad, pos: p, along: d, bar } = b, r = bar!; if (!r.e.alive || !rides(b)) return ''; const L = Math.max(armOf(b), SWING * b.h); let push = pad.push > 0.3 ? pad.way.x * d.x + pad.way.z * d.z : 0; if (b.flows && !pad.blind && Math.abs(push) < 0.3 && Math.abs(pad.y) > 0.5) push = pad.y /* seen from the side, up is ahead */; let w = b.span, a = b.mark
  w += (-e.g.physics.gravity / L * Math.sin(a) + push * (push * w >= -0.3 ? 9.5 : 1.5) * Math.max(0.25, Math.cos(a))) * STEP; w = clamp(w * Math.exp(-(push ? 0.16 : 0.6) * STEP), -10.4, 10.4); a += w * STEP; b.span = w; b.mark = a
  const x = p.x, y = p.y, z = p.z; b.stick *= Math.exp(-3 * STEP); p.copy(comes(b, placeAbout(b, r)))
  const g = b.grip!.out; g.y = -Math.cos(a); g.z = Math.sin(a) * b.grasp.way /* his hands take it from where he is */; e.vel.set(p.x - x, p.y - y, p.z - z).divideScalar(STEP); b.clings(); b.m.lift *= Math.exp(-14 * STEP); b.yaw = yawOf(d.x, d.z); if (b.flows) ripens(b, RIPE.bar, Math.atan2(Math.sin(a), Math.cos(a)) * Math.sign(w), Math.abs(w) * L); if (Math.floor((a / Math.PI + 1) / 2) !== Math.floor(((a - w * STEP) / Math.PI + 1) / 2)) e.g.sfx?.('whoosh', { at: e, volume: 0.3 })
}

// ---- marked walls ----
/** Metres from his middle to a wall that he climbs. */
const farOf = (b: Body) => b.r * 0.92
const marked = (o: Entity | undefined) => !!o?.data.climb
/** A wall that one can climb, before him, that he pushes against. */
function climbable(b: Body) {
  const { pos: p, pad, m, around: a } = b; if (b.again > 0 || pad.push < 0.4) return false; const x = pad.way.x, z = pad.way.z, h = a.cast(p.x, p.y + b.h * 0.6, p.z, x, 0, z, b.r + (m.grounded ? 0.1 : 0.3)); if (!h || Math.abs(h.normal.y) > 0.5 || !marked(a.owner(h))) return false
  const l = Math.hypot(h.normal.x, h.normal.z); if (x * h.normal.x + z * h.normal.z > (m.grounded ? -0.75 : -0.5) * l) return false; b.found = a.owner(h); _a.set(h.normal.x / l, 0, h.normal.z / l); _b.set(p.x + x * h.timeOfImpact, p.y + b.h * 0.6, p.z + z * h.timeOfImpact); return true
}
const rock: Holds = (b, n, at) => { const h = b.around.cast(at.x, at.y + b.h * 0.6, at.z, -n.x, 0, -n.z, farOf(b) + 0.3); return !!h && Math.abs(h.normal.y) < 0.5 && marked(b.around.owner(h)) }
/** Does it go on so high over his feet? */
const goesOn = (b: Body, y: number) => { const { pos: p, out: n } = b, h = b.around.cast(p.x, p.y + y, p.z, -n.x, 0, -n.z, farOf(b) + 0.35); return !!h && marked(b.around.owner(h)) }
/** Its top is before him: he goes over it. */
function toTop(b: Body, top: number) { const { pos: p, out: n } = b, far = farOf(b); overAt(b, top, p.x - n.x * far, p.z - n.z * far, b.r + 0.16, clamp((top - p.y) * 0.24, 0.2, 0.42)); return 'pull_up' }
/** Hands and feet on it, with holds a hand's width apart. */
function onRock(b: Body, all: boolean) { const G = b.grasp; if (!G.hands) G.hands = G.feet = b.grip = wallAt(b, b.host, 'hook', _b.set(G.edge.x, b.pos.y, G.edge.z), 0.11); takes(b, all) }
/** Up, down and aside by the stick, as one sees it on the wall; round corners; over the top. */
function climbsRock(b: Body): string | void {
  const { e, pad, out: n, pos: p, grasp: G, around: a } = b; if (!rides(b)) return ''; if ((b.toil += STEP) > b.n.breath && b.since('grip_slip') > 1) { b.found = b.since('grip_slip') < 3; return 'grip_slip' } follows(b); const x = p.x, y = p.y, z = p.z, { lift: up, side } = asks(b)
  if (pad.waits('jump') && !G.all && (up > 0.3 || Math.abs(side) > 0.5)) { pad.eat('jump'); b.along.set(Math.abs(side) > 0.5 ? Math.sign(side) : 0, Math.abs(side) > 0.5 && up < 0.3 ? 0 : 1, 0); return 'climb_leap' }
  if (side) { const went = goAlong(b, side * 1.7 * STEP, farOf(b), p.y + b.h * 0.6, rock); if (went === TURNS) onRock(b, false); if (went === STAYS) G.way = 0 }
  if (up > 0) {
    const top = G.all ? undefined : a.top(n, b.h * 1.02, 0.75); if (top !== undefined && top - p.y < b.h * 0.92) return toTop(b, top)
    if ((top !== undefined || goesOn(b, b.h * 0.98)) && !a.cast(p.x, p.y + b.h * 0.8, p.z, 0, 1, 0, b.h * 0.3)) p.y += 1.9 * up * STEP
  } else if (up < 0) { if (a.floor(p.x, p.y - 0.06, p.z) !== undefined && b.t > 0.2) return ''; if (goesOn(b, b.h * 0.3)) p.y += 2.4 * up * STEP; else return 'let_go' }
  const vx = (p.x - x) / STEP, vy = (p.y - y) / STEP, vz = (p.z - z) / STEP; e.skills.rate = vy; b.stay(p); e.vel.set(vx, vy, vz); b.face(-n.x, -n.z, G.all ? 40 : 14)
}

// ---- rails and lines ----
/** One under his feet, or a line over his head. */
function meets(b: Body, hang: boolean): Track | undefined {
  const e = b.e, list = gearOf(e.g).rails, p = e.pos; if (!list.length || b.again > 0 || !(e.player || e.skills.wall)) return
  for (const r of list) {
    if (r.hang !== hang || !r.e.alive) continue; const y = p.y + (hang ? b.h * (e._strap ?? e._reach) : 0); if (p.x < r.lo.x - 1 || p.x > r.hi.x + 1 || p.z < r.lo.z - 1 || p.z > r.hi.z + 1 || y < r.lo.y - 1 || p.y > r.hi.y + 1 || !hang && e.vel.y > 1) continue
    let best = 0.75, k = -1; const near = 0.42 + b.r * 0.5; for (let i = 0; i < r.points.length; i++) { const q = r.points[i], dy = hang ? q.y - clamp(q.y, p.y + b.h * 0.4, y) : q.y - y, d = Math.hypot(q.x - p.x, q.z - p.z); if (d < near + r.step && Math.abs(dy) < 0.5 + Math.max(0, -e.vel.y / 60) && d + Math.abs(dy) < best + r.step) { best = d + Math.abs(dy) - r.step; k = i } }
    if (k < 0) continue; const s = k * r.step; r.along(s, _t); let v = e.vel.x * _t.x + e.vel.z * _t.z; if (Math.abs(v) < 1) v = (e.wish.x * _t.x + e.wish.z * _t.z || Math.sin(e.yaw) * _t.x + Math.cos(e.yaw) * _t.z) >= 0 ? 1 : -1
    // Nobody means to leave by the end they have just come on at, or to ride back whence they came.
    if (!r.closed && (v < 0 ? s < 2.5 : s > r.length - 2.5) && r.length > 5) { if (Math.abs(v) > r.speed * 1.2 || b.flows && b.since(hang ? 'zip' : 'rail') < 2) continue; v = -v }
    b.mark = s; b.span = v; return b.found = r
  }
}
/** A line for hands is a little over them: there runs the wheel of the handle that he holds. */
const under = (b: Body, r: Track) => r.hang ? b.h * (b.e._strap ?? b.e._reach) : 0
/** Each foot stays on the line as it curves, or on the board that slides on it. Lead with the knee that was up during the jump. */
function stands(b: Body, r: Track) {
  const { pos: p, yaw } = b, deck = b.toy ? b.toy.deck : 0, s = Math.sin(yaw), c = Math.cos(yaw), way = b.e.skills.rate < 0 ? -1 : 1, front = b.body.side ? 'footL' : 'footR'; for (const l of FEET) {
    const h = b.holds[l]; if (!h) continue; const at = h.grip.at, k = b.mark + way * armsOf(b, l === front ? 0.19 : -0.17); r.at(r.closed ? (k % r.length + r.length) % r.length : clamp(k, 0, r.length), _b).sub(p); at.x = _b.x * c - _b.z * s; at.y = _b.y + deck; at.z = _b.x * s + _b.z * c
  }
}
const ride = (hang: boolean): Pick<HeroMove, 'starts' | 'when' | 'begin' | 'step' | 'end' | 'cut' | 'on'> => ({
  on: 'hold', starts: { world: 'air' }, cut: { dash: 0, jump: 0, crouch: 0.21, world: false }, when: (b: Body) => meets(b, hang) ? undefined : hang ? 'no line over his head' : 'no rail under his feet',
  begin: (b: Body) => {
    const { e, m } = b, r = b.rail = b.found as Track, v = b.span, k = Math.round(b.mark / r.step); if (hang) m.lift = clamp(e.pos.y - (r.points[k].y - b.h * (e._strap ?? e._reach)), -0.7, 0.7)
    e.skills.rate = Math.sign(v) * Math.max(Math.abs(v), r.speed * 0.75); r.along(b.mark, _t); b.along.copy(_t).multiplyScalar(e.skills.rate); holds(b); e.g.sfx?.('clank', { at: e, volume: 0.35 }); b.moved = true
    if (!hang) { for (const l of FEET) b.hold(l, own(b, 'flat', 0, 0, 0, UP), 0.105); stands(b, r) } else if (e._strap === undefined) for (const s of [1, -1]) b.hold(s > 0 ? 'handL' : 'handR', own(b, 'bar', 0.2 * s, under(b, r) - HANGS, 0), 0.15)
  },
  step: (b: Body) => {
    const { e, m } = b, S = e.skills, v = e.vel, r = b.rail!, high = r.hang ? b.h * (e._strap ?? e._reach) : 0; if (!r.e.alive) return ''; r.along(b.mark, _t); let a = S.rate; const G = e.g.physics.gravity; a -= G * 0.75 * _t.y * STEP
    const base = r.speed, d = Math.sign(a) || 1; if (Math.abs(a) < base) a += d * 9 * STEP; else if (Math.abs(a) > base * 1.05) a -= d * (Math.abs(a) - base) * 0.35 * STEP; if (_t.y * d > 0.1 && Math.abs(a) < base * 0.6) a = d * base * 0.6; a = clamp(a, -26, 26); b.mark += a * STEP
    if (r.closed) b.mark = (b.mark % r.length + r.length) % r.length
    else if (b.mark >= r.length || b.mark <= 0) { v.copy(_t).multiplyScalar(a); if (v.y > -1) v.y += 2.5; m.free = 0.1; m.grounded = false; b.credit = 0.1; return '' }
    S.rate = a; r.at(b.mark, _a); b.along.copy(_t).multiplyScalar(a); v.copy(b.along); const y = _a.y - high, k = 1 - Math.exp(-26 * STEP); e.pos.x = _a.x + (e.pos.x + v.x * STEP - _a.x) * (1 - k); e.pos.z = b.plane === 'x' ? e.pos.z : _a.z + (e.pos.z + v.z * STEP - _a.z) * (1 - k); e.pos.y = y + (e.pos.y + v.y * STEP - y) * (1 - k); b.clings(); m.lift *= Math.exp(-14 * STEP)
    if (r.hang) { const f = b.around.cast(e.pos.x, e.pos.y + b.h * 0.6, e.pos.z, 0, -1, 0, b.h * 0.6 + 0.02); if (f && b.t > 0.2) { e.pos.y += b.h * 0.6 - f.timeOfImpact; b.moved = false; return '' } }
    S.tilt += (clamp(e.wish.x * v.z - e.wish.z * v.x, -1, 1) - S.tilt) * 0.15; b.face(v.x, v.z, 20); if (!r.hang) stands(b, r); if (!r.hang && e.g.clock.tick % 3 === 0) e.g.fx?.('sparks', e.pos, { scale: 0.5, amount: 0.35, sfx: false, light: false })
  },
  end: (b: Body) => { b.rail = undefined; b.again = 0.3 + b.credit; b.credit = 0 },
})

/** In flight he looks where he flies to, wherever the stick points: from y on, so many radians a second. */
const looks = (b: Body, y: number, quick: number) => { if (b.speed > 0.4 * b.run && !b.e.strafe) b.yaw = y + clamp(angleTo(y, b.course), -quick * STEP, quick * STEP) }

// ---- under a cloth ----
/** Seconds until he is down on what is right under him: where a wall, or somebody's side, is in the way of his flight. */
const drops = (b: Body) => { const v = Math.max(0, -b.vel.y), g = b.m.pull(-9, false); return (Math.sqrt(v * v + 2 * g * b.around.deep()) - v) / g }
/** Sails for so long. In no time at all, as he opens the cloth, he only looks about: is there a floor, an edge? */
function sails(b: Body, dt: number): string | undefined {
  const { e, m } = b, S = e.skills, v = e.vel, w = e.wish, s = e.speed * 1.1, x = w.x * s - v.x, z = w.z * s - v.z, l = Math.hypot(x, z), a = Math.min(l, (w.lengthSq() > 0.05 ? 16 : 7) * dt); if (l > 1e-5) { v.x += x / l * a; v.z += z / l * a }
  const want = S.lift || -1.9; v.y += clamp(want - v.y, -26 * dt, (S.lift ? 40 : 55) * dt); S.lift = 0; if (dt) b.shift(); else m.move(0)
  if (!m.grounded && S.ledge && b.again <= 0 && v.y <= 2 && b.around.lip()) return 'hang'; if (w.lengthSq() > 0.02) e.skills.turn(w.x, w.z, dt, 7); return m.grounded ? '' : undefined
}

// ---- off again ----
/** What he holds on to, for whoever leaps from it. */
const heldBy = (b: Body): Climbable | Bar | Track | undefined => b.climbs ?? b.rail ?? (/^(pole|pole_top|bars|high_bar)$/.test(b.body.name) ? b.bar : undefined)
/** Off where the stick points, with what the swing or the ride gives him; without the stick backwards. */
function leaps(b: Body) {
  const { e, vel: v, pad, out: o } = b, w = e.wish, x = b.found as Climbable | Bar | Track, side = pad.push > 0.3, run = b.run, swung = 'kind' in x && (x.kind === 'rope' || x.kind === 'bar') && perfect(b), [on, up] = swung ? GAIN : [1, 0]; b.lock = 0.12; b.how = b.clung === 'zip' ? 'rail' : b.clung === 'climb' ? 'ladder' : b.clung === 'hang' ? 'rope' : b.clung
  if ('hang' in x) { const up = b.along.y; b.leap(1); v.set(b.along.x, v.y + Math.max(0, up), b.along.z); b.lock = 0.3 }
  else if (x.kind === 'rope') { const s = x.swing!, top = run * 1.7, vx = clamp(s.vx * b.mark, -top, top), vz = clamp(s.vz * b.mark, -top, top); b.leap(0.75 + up)
    // On the way up some of what he has goes upwards.
    const a = b.flows && s.x * s.vx + s.z * s.vz > 0 ? Math.min(1.2, Math.hypot(s.x, s.z)) : 0, c = Math.cos(a); v.y += Math.sin(a) * Math.hypot(vx, vz) * 0.9; v.x = vx * on * c + w.x * 2; v.z = vz * on * c + w.z * 2; b.lock = 0.45
  }
  else if (x.kind === 'bar') { const d = b.along, a = b.mark, s = b.span * Math.max(armOf(b), SWING * b.h) * 1.3, far = clamp(Math.cos(a) * s, -run * 2, run * 2) * on; b.leap(0.5); v.set(d.x * far, clamp(Math.sin(a) * s + 3.4, 1, 13) * (1 + up / 3), d.z * far); b.lock = 0.4; e.skills.flips++ }
  else if (x.kind === 'bars') {
    // His head is right below them: he goes on and down, or out to the side, and high only where they end.
    const d = _t.set(0, 0, 1).applyQuaternion(x.e.quat), on = side ? w.x * d.x + w.z * d.z : b.flows ? Math.sin(b.yaw) * d.x + Math.cos(b.yaw) * d.z : 1, s = Math.sign(on) || 1, past = b.flows && Math.abs(on) < 0.5
    b.leap(!b.flows || !past && (s < 0 ? b.mark : x.long - b.mark) < 0.3 ? 0.6 : 0.06); if (past) d.set(w.x, 0, w.z).normalize(); else d.multiplyScalar(s); v.x = d.x * run * 0.95; v.z = d.z * run * 0.95; b.lock = 0.3
  }
  else if (x.kind === 'pole') {
    // The pole is in his way: he swings round it first.
    const top = b.since('pole_top') < STEP / 2, way = side ? _t.set(pad.way.x, 0, pad.way.z) : top ? _t.set(Math.sin(b.yaw), 0, Math.cos(b.yaw)) : _t.copy(o), s = way.x * o.z - way.z * o.x < 0 ? -1 : 1; if (!top && way.dot(o) < 0) { const m = middle(x, b.mark + b.h * CHEST, _a); b.pos.x = m.x + way.z * s * round(b, x); b.pos.z = m.z - way.x * s * round(b, x) } b.leap(top ? 1.2 : 1); const f = run * (top && !side ? 0.35 : 1); v.x = way.x * f; v.z = way.z * f
  } else { const d = side ? w : (x as Climbable).out; b.leap(side ? 0.8 : 0.6); v.x = d.x * run * 0.95; v.z = d.z * run * 0.95 }
}
const flown = (b: Body) => { const y = b.yaw; b.fly(1); looks(b, y, 9) }
/** In a curve all of it leans, the bar in his hands as well. aside: m/s² to his right. */
function banks(b: Body, aside: number) {
  const S = b.e.skills, { handL: l, handR: r } = b.holds, a = S.tilt += (clamp(aside / 26, -0.5, 0.5) - S.tilt) * 0.09, x = 0.14 * b.h, y = b.h * (b.e._reach - GLIDES), c = x * Math.cos(a), s = x * Math.sin(a); if (l) { l.grip.at.x = c; l.grip.at.y = y + s } if (r) { r.grip.at.x = -c; r.grip.at.y = y - s }
}

/** Off a ladder, a rope or a rail by the numbers of before. A swing and a ride throw him on. */
function leapt(b: Body) {
  const { e, plane } = b, v = e.vel, w = e.wish, side = w.lengthSq() > 0.1
  if (b.clung === 'rail' || b.clung === 'zip') { const up = b.along.y; v.copy(b.along); b.how = 'rail'; b.leap(1); v.y += Math.max(0, up) }
  else if (b.clung === 'rope') { const s = (b.found as Climbable).swing!, top = e.speed * 1.7, x = clamp(s.vx * b.mark, -top, top), z = clamp(s.vz * b.mark, -top, top); b.how = 'rope'; b.leap(0.75); v.x = x + w.x * 2; v.z = z + w.z * 2; if (plane) v[plane === 'x' ? 'z' : 'x'] = 0; b.lock = 0.45 }
  else { const o = (b.found as Climbable).out; b.how = 'ladder'; b.leap(side ? 0.75 : 0.55); const x = side ? w.x : plane ? 0 : o.x, z = side ? w.z : plane ? 0 : o.z; v.x = x * e.speed * 0.9; v.z = z * e.speed * 0.9; if (side || !plane) e.yaw = yawOf(x, z); b.lock = 0.15 }
}

export const climb: MoveSet = {
  ladder: { of: 'go', like: 'climb', on: 'hold', say: text`Walk up to a ladder, and on. With [sprint] you slide down.`, hands: 1, starts: { world: ['ground', 'air', 'water'] }, cut: { dash: 0, jump: 0, crouch: 0.21, world: false },
    when: (b: Body) => grabs(b, 'climb') ? undefined : 'no ladder that he pushes against',
    begin: (b: Body) => {
      // From above he goes down over the edge first, and comes to the rungs from there.
      const c = (b.clung === 'pull' ? b.climbs : b.found) as Climbable, up = b.clung === 'pull' ? b.pos.y - c.e.pos.y : b.mark, top = up > c.h - 0.4 && b.m.grounded; if (b.flows && !b.plane && top && !brink(b)) { b.becomes('lower'); return }
      // In the water his pos is at the surface: on the rungs it is under his feet again, and his chest is where the water was.
      const swam = b.ways.dives && b.e.swimming, low = swam ? clamp(up - 0.6 * b.h, 0, c.h) : up; if (swam) { b.e.swimming = false; b.m.lift += up - low; b.dry = 0.4 }
      b.mark = top ? c.h - 0.35 : clamp(low, 0, c.h - 0.05); takesHold(b, c); b.dust = 0; b.grasp.clear(); onRungs(b, c); if (b.clung === 'pull') means(b, -1); else if (b.since('swim') < 2 * STEP) means(b, 1) /* whoever swims at it wants to get out */; else leadsOn(b, c.out)
    },
    step: (b: Body) => {
      if (b.flows && !b.plane) return climbsRungs(b); const { e, m, plane } = b, c = b.climbs!, o = c.out, S = e.skills, p = e.pos, my = b.pad.y; if (!c.e.alive) return ''; let go = Math.abs(my) > 0.3 ? my : plane ? 0 : -e.wish.dot(o); if (Math.abs(go) < 0.25) go = 0; const rate = go * (go > 0 ? 3.4 : 4.6); S.rate = rate; b.mark += rate * STEP
      if (b.mark >= c.h) { // over the top: on to what is there, or he stays on the last rung
        const up = b.to.set(c.e.pos.x, c.e.pos.y + c.h, c.e.pos.z); if (plane) up.set(p.x, up.y, p.z); else up.addScaledVector(o, -(b.r + 0.3)); const f = b.around.floor(up.x, up.y, up.z)
        if (f !== undefined) { b.to.y = f; b.moved = true; return over(b, plane ? 0.14 : 0.3) } b.mark = c.h; if (!plane && goesOver(b, c, o)) { b.moved = true; return over(b, 0.3) } S.rate = 0 /* and no step is heard */
      }
      if (plane && b.t > 0.15 && Math.abs(my) < 0.4 && e.wish.lengthSq() > 0.2) { // a floor beside it, at about this height
        const k = c.w / 2 + b.r + 0.35, x = p.x + e.wish.x * k, z = p.z + e.wish.z * k, f = b.around.floor(x, p.y, z); if (f !== undefined && !b.around.cast(x, f + 0.1, z, 0, 1, 0, b.h * 0.9)) { b.to.set(x, f, z); S.turn(e.wish.x, e.wish.z, 1); b.moved = true; return over(b, 0.2) }
      }
      if (b.mark <= 0 && go < 0) return ''; b.mark = Math.max(0, b.mark)
      const k = 1 - Math.exp(-18 * STEP), tx = c.e.pos.x + (plane ? 0 : o.x * (b.r * 0.9 + 0.05)), tz = c.e.pos.z + (plane ? 0 : o.z * (b.r * 0.9 + 0.05)); if (plane !== 'z') p.x += (tx - p.x) * k; if (plane !== 'x') p.z += (tz - p.z) * k; p.y = c.e.pos.y + b.mark; e.vel.set(0, rate, 0); b.clings(); m.lift *= Math.exp(-14 * STEP)
      b.face(-o.x, -o.z, 16); if (Math.abs(S.rate) > 0.5 && Math.floor(b.mark / 0.55) !== Math.floor((b.mark - rate * STEP) / 0.55)) e.g.sfx?.('footstep_' + (c.e.data.surface ?? 'wood'), { at: e, volume: 0.22 })
    },
    end: leaves, look: { clip: 'climb_idle', stance: 'climbs', palm: 'bar', feet: 'free' } },
  rope: { of: 'go', like: 'rope', on: 'hold', say: text`Jump at a rope, push with the swing, [jump] off.`, hands: 2, starts: { world: ['ground', 'air'] }, cut: { dash: 0, jump: 0, crouch: 0.21, world: false },
    when: (b: Body) => grabs(b, 'rope') ? undefined : 'no rope within reach',
    begin: (b: Body) => { const c = b.found as Climbable, s = b.mark, w = b.e.skills.rope = c.swing!, v = b.vel; w.rider = b.e; b.mark = w.held = clamp(c.h > s ? s : c.h, 0.4, c.h - 0.1); w.vx += v.x / Math.max(1.5, b.mark) * 0.85; w.vz += v.z / Math.max(1.5, b.mark) * 0.85; if (b.speed > 1) b.yaw = b.flows ? yawOf(v.x, v.z) : b.yaw; b.grasp.clear(); takesHere(b, placeBefore(b, c), 16); takesHold(b, c); b.grip = undefined; onRope(b, c, false) },
    step: (b: Body) => {
      if (b.flows && !b.plane) return swings(b); const { e, m, plane } = b, S = e.skills, v = e.vel, c = b.climbs!, w = c.swing!, my = b.pad.y; if (!c.e.alive) return ''; S.rate = Math.abs(my) > 0.4 ? my * 2.6 : 0; b.mark = w.held = clamp(b.mark - S.rate * STEP, 0.5, c.h - 0.1); w.pushX = e.wish.x; w.pushZ = e.wish.z; const p = c.at(b.mark, _a), k = 1 - Math.exp(-22 * STEP), y = p.y - b.h * 0.62
      _b.copy(e.pos); e.pos.x += (p.x - e.pos.x) * k; e.pos.y += (y - e.pos.y) * k; e.pos.z += (p.z - e.pos.z) * k; if (plane === 'x') e.pos.z = _b.z; else if (plane) e.pos.x = _b.x; v.copy(e.pos).sub(_b).divideScalar(STEP); S.tilt = clamp(plane === 'z' ? w.z : w.x, -1, 1); b.clings(); m.lift *= Math.exp(-14 * STEP); if (Math.hypot(w.vx, w.vz) * b.mark > 1.2) b.face(w.vx, w.vz, 6)
    },
    end: leaves, look: { clip: 'rope_hang', stance: 'swings', about: MID, palm: 'bar', feet: 'free' } },
  // An upright pole: up it, round it, down it, and on its top he stands.
  pole: { of: 'climb', like: 'climb', on: 'hold', say: text`Jump at a pole or a tree. Up and down, round it to either side, [jump] off where the stick points.`, hands: 2, starts: { world: 'air' }, cut: { dash: 0, jump: 0.05, crouch: 0.15, world: false },
    when: (b: Body) => { b.found = poleAt(b); return b.found ? undefined : 'no pole before him' },
    begin: (b: Body) => {
      const { e, m } = b, r = b.bar = b.found as Bar, p = e.pos, was = p.y; middle(r, was + b.h * CHEST - r.e.pos.y, _a); b.out.set(p.x - _a.x, 0, p.z - _a.z); if (b.out.lengthSq() < 1e-4) b.out.set(-Math.sin(e.yaw), 0, -Math.cos(e.yaw)); b.out.normalize(); b.mark = clamp(was - r.e.pos.y, 0.05, r.long - b.h * 0.72); m.lift = clamp(was - r.e.pos.y - b.mark, -0.7, 0.7); e.vel.set(0, 0, 0); holds(b); rideOn(b, r.e); b.grasp.clear(); if (b.clung) means(b, 0); else leadsOn(b); b.dust = 0; onPole(b, r); if (r.trunk) rustles(b, r, 0.6); if (!r.trunk?.leaf) e.g.sfx?.('clank', { at: e, volume: 0.25 })
    },
    step: climbsPole, then: { gone: 'fall' }, end: (b: Body) => { b.again = 0.35 }, look: { clip: 'climb_idle', stance: 'climbs', palm: 'bar', feet: 'free' } },
  // On the top of it, on the balls of his feet. The stick turns him, a jump carries him on.
  pole_top: { of: 'climb', like: 'climb', on: 'hold', say: text`Climb up a pole to its top.`, hands: 0, cut: { dash: 0, jump: 0.2, crouch: false, world: false }, then: { gone: 'fall' }, beats: { up: 0.34, stands: Infinity },
    begin: (b: Body) => { const r = b.bar!; b.from.copy(b.pos); middle(r, r.long, b.to); b.to.y = r.e.pos.y + r.long; if (r.trunk) rustles(b, r, 1); rideOn(b, r.e); holds(b); b.hold('hands', topOf(r, 0), 0.06) },
    step: (b: Body) => {
      const { from: a, to: z, pos: p, pad, e } = b, r = b.bar!; if (!r.e.alive || !rides(b)) return ''; const k = clamp(b.t / 0.34), y = 1 - (1 - clamp(k / 0.8)) ** 2, f = smooth(0.45, 1, k); p.set(a.x + (z.x - a.x) * f, a.y + (z.y - a.y) * y, a.z + (z.z - a.z) * f); e.vel.set(0, 0, 0); b.clings(); if (k > 0.35) b.drop('hands')
      if (k > 0.55 && !b.holds.footL) { b.hold('footL', topOf(r, 0.035), 0.12); b.hold('footR', topOf(r, -0.035), 0.14) } if (k < 1) return; if (pad.push > 0.3) b.face(pad.way.x, pad.way.z, 12)
      if (pad.waits('crouch')) { pad.eat('crouch'); b.out.set(-Math.sin(b.yaw), 0, -Math.cos(b.yaw)); b.mark = r.long - b.h * 0.72; b.found = r; return 'pole' }
    },
    end: (b: Body) => { b.again = 0.35 }, look: { stance: 'perch', palm: 'loose', feet: 'free' } },
  // Hand over hand under bars.
  bars: { of: 'swing', like: 'hang', on: 'hold', say: text`Jump up to bars overhead, and go along them.`, hands: 2, starts: { world: 'air' }, cut: { dash: 0, jump: 0.08, crouch: 0.1, world: false }, then: { gone: 'fall' },
    when: (b: Body) => { b.found = barsOver(b); return b.found ? undefined : 'no bars over his hands' },
    begin: (b: Body) => {
      const { e, m } = b, r = b.bar = b.found as Bar, way = _t.set(0, 0, 1).applyQuaternion(r.e.quat), v = e.vel.dot(way); b.span = clamp(v * 0.6, -2.4, 2.4); b.credit = Math.sign(v) || Math.sign(Math.sin(e.yaw) * way.x + Math.cos(e.yaw) * way.z) || 1; m.lift = 0; holds(b); rideOn(b, r.e); b.grasp.clear(); e.g.sfx?.('clank', { at: e, volume: 0.25 }); const l = Math.hypot(r.long, r.rise)
      const g: Rungs = { host: r.e, kind: 'line', palm: 'bar', at: xyz(), out: xyz(0, -1, 0), along: xyz(0, r.rise / l, r.long / l), every: r.every * l / r.long, aside: Math.min(b.e._reach < 0.85 ? 0.148 * b.h : 0.2, r.half - 0.1), drop: b.h * (b.e._reach - UNDER), ends: [0, l] }; b.grip = g
      // He takes hold on the way up, however fast that goes, and what is left of it he takes with his arms. Just off the ground they have further to go.
      const up = b.flows ? clamp(e.vel.y / 7) : 0; b.hold('handL', g, 0.05 + 0.07 * up); b.hold('handR', g, 0.07 + 0.07 * up); placeUnder(b, r); takesHere(b, _a, 25 - 9 * up); b.moved = true
    },
    step: goesUnder, end: (b: Body) => { b.again = 0.3; b.credit = 0 }, look: { clip: 'ledge_hang', stance: 'under_bars', palm: 'bar', feet: 'free' } },
  // Round one bar like a pendulum, all the way if he pushes with the swing.
  high_bar: { of: 'swing', like: 'rope', on: 'hold', say: text`Jump at a bar, push with the swing, and [jump] off on the way up.`, hands: 2, starts: { world: 'air' }, cut: { dash: 0, jump: 0.08, crouch: 0.1, world: false }, then: { gone: 'fall' },
    when: (b: Body) => { b.found = barBefore(b); return b.found ? undefined : 'no bar before his hands' },
    begin: (b: Body) => {
      const { e } = b, r = b.bar = b.found as Bar, v = e.vel, p = e.pos, d = b.along.set(0, 0, b.credit).applyQuaternion(r.e.quat).setY(0).normalize(), L = Math.max(armOf(b), SWING * b.h), z = (p.x - r.e.pos.x) * d.x + (p.z - r.e.pos.z) * d.z, y = r.e.pos.y - p.y - MID * b.h
      b.mark = Math.atan2(z, Math.max(0.2, y)); b.span = clamp((v.x * d.x + v.z * d.z) * Math.cos(b.mark) / L + v.y * Math.sin(b.mark) / L, -7, 7); holds(b); rideOn(b, r.e); b.grasp.clear(); b.grasp.way = b.credit; b.credit = 0; b.yaw = yawOf(d.x, d.z); e.g.sfx?.('clank', { at: e, volume: 0.3 }); b.moved = true
      const g: Rungs = { host: r.e, kind: 'line', palm: 'bar', at: xyz(), out: xyz(0, -1, 0), along: xyz(1), ends: [0.08 - r.half, r.half - 0.08] }; b.grip = g; b.hold('handL', g, 0.08); b.hold('handR', g, 0.1); takesHere(b, placeAbout(b, r), Math.hypot(z, y) > armOf(b) ? 25 : 15)
    },
    step: goesRound, end: (b: Body) => { b.again = 0.3 }, look: { clip: 'ledge_hang', stance: 'round_bar', about: MID, palm: 'bar', feet: 'free' } },
  // Any wall that is marked for it, wherever he wants to go on it.
  climb: { of: 'climb', like: 'climb', on: 'hold', say: text`Jump at a wall that looks like it: ivy, a net, rough rock.`, hands: 2, starts: { world: ['ground', 'air'] }, cut: { dash: 0, jump: 0.05, crouch: 0.1, world: 0.1 }, then: { gone: 'fall' }, nums: { breath: Infinity /* seconds that he can climb without a rest */ },
    when: (b: Body) => { if (b.m.grounded && !(b.m.wall && b.pad.push > 0.7)) return 'he does not push against it'; if (!climbable(b)) return 'no wall before him that is made for it'; return undefined },
    begin: (b: Body) => {
      const { e, m, grasp: G } = b, p = e.pos, was = p.y; b.moved = true; e.g.sfx?.('footstep_' + (b.host?.data.surface ?? 'stone'), { at: e, volume: 0.3 }); if (b.clung === 'hang') { takes(b, true); return } // a hand that had slipped is back
      if (b.clung !== 'climb' || climbable(b)) { b.out.copy(_a); p.x = _b.x + _a.x * farOf(b); p.z = _b.z + _a.z * farOf(b); rideOn(b, b.found as Entity | undefined) } if (m.grounded) p.y += 0.12; m.lift = was - p.y; m.grounded = false; caught(b); G.clear(); leadsOn(b); G.edge.copy(p).addScaledVector(b.out, -farOf(b)); onRock(b, true)
    },
    step: climbsRock, end: (b: Body) => { b.again = 0.3 }, look: { clip: 'climb_idle', stance: 'climbs', palm: 'hook', feet: 'free' } },
  // Lets go for a moment and catches the wall again further up or aside.
  climb_leap: { of: 'climb', like: 'climb', on: 'hold', say: text`[jump] on such a wall, with the stick up or to a side.`, hands: 2, cut: { dash: 0, crouch: 0.1, jump: false, world: false }, then: { gone: 'fall', time: 'climb' }, beats: { off: 0.12, up: 0.24 },
    begin: (b: Body) => { b.mark = 0; b.jolt('jump', 0.4); b.e.g.sfx?.('whoosh', { at: b.e, volume: 0.2 }) },
    step: (b: Body) => {
      const { e, pos: p, out: n, along: d, around: a, grasp: G } = b; if (!rides(b)) return ''; const x = p.x, y = p.y, z = p.z, v = (1 - clamp(b.t / 0.36)) * (b.t < 0.05 ? 0.4 : 1); if (b.t > 0.05) b.drop()
      if (d.x && goAlong(b, d.x * 6.6 * v * STEP, farOf(b), p.y + b.h * 0.6, rock) === TURNS) onRock(b, false); const rise = d.y ? 6 * v : 2.2 * v - 1.1; if (rise < 0 || goesOn(b, b.h * 0.98)) p.y += rise * STEP; else { const top = G.all ? undefined : a.top(n, b.h * 1.02, 0.75); if (top !== undefined) return toTop(b, top) }
      const vx = (p.x - x) / STEP, vy = (p.y - y) / STEP, vz = (p.z - z) / STEP; b.stay(p); e.vel.set(vx, vy, vz); b.face(-n.x, -n.z, G.all ? 40 : 14)
    },
    look: { effort: 'hup', face: 'effort', stance: 'climb_leap', palm: 'loose', feet: 'free' } },
  // A blow, or no breath left: one hand is off, he drops a little and swings like a door, and slaps it back.
  grip_slip: { of: 'climb', like: 'hang', on: 'hold', say: text`Take a blow while you hang.`, hands: 1, starts: { world: 'hold' }, cut: { dash: 0, jump: 0.2, crouch: 0.1, world: false }, then: { gone: 'fall' }, beats: { off: 0.45 },
    when: (b: Body) => { b.found = b.since('grip_slip') < 3 /* the second time soon after the first */; return b.e.g.time - b.hitAt > 0.1 ? 'nothing shakes him' : b.body.name === 'climb' || b.body.name === 'hang' ? undefined : 'he does not hang by his hands' },
    begin: (b: Body) => { b.hitAt = -9; if (b.found) { b.becomes('let_go'); return } b.phase = (b.phase + 0.5) % 1; if (b.grasp.hands) b.hold(b.phase < 0.5 ? 'handL' : 'handR', b.grip = b.grasp.hands, 0.05); b.e.g.sfx?.('skid', { at: b.e, volume: 0.2 }) },
    step: (b: Body) => { if (!rides(b)) return ''; b.stay(b.pos); if (b.t >= 0.45) return b.clung === 'climb' ? 'climb' : 'hang' },
    look: { clip: 'ledge_hang', stance: 'slips', palm: 'hook', feet: 'free' } },
  // Lands on a rail under his feet, or catches a line over his head.
  rail: { ...ride(false), of: 'go', like: 'rail', say: text`Land on a rail.`, look: { stance: 'rail_stand', side: 'foot', feet: 'free' } }, zip: { ...ride(true), of: 'go', like: 'zip', say: text`Jump at a line.`, hands: 2, look: { clip: 'glide', stance: 'under_bars', palm: 'bar', feet: 'free' } },
  // Off a ladder, a rope, a pole, a bar or a rail with a jump. A swing and a ride throw him on.
  leap_off: { of: 'go', like: 'jump', say: text`[jump] off a ladder, a rope or a rail.`, starts: { jump: 'hold' }, tap: true, air: 1,
    when: (b: Body) => { const x = heldBy(b); b.found = x; return !x ? 'he holds on to nothing that he could leap from' : 'kind' in x && x.kind === 'climb' && b.mark < last(b, x) - 0.01 /* from its last rungs he leaps on over it */ && (b.flows ? rungs(b, x.out) > 0.3 : b.e.wish.dot(x.out) < -0.3) ? 'the stick points at the ladder: he goes up it faster' : undefined },
    begin: leaps, step: flown, look: { effort: 'hah', face: strains, stance: 'flies_off', instead: 'jump', by: 'rise', side: 'foot', hips: 'level' } },
  glide: { of: 'glide', like: 'glide', on: 'air', say: text`[jump] again in the air, and hold it.`, hands: 2, starts: { jump: 'air' }, cut: { dash: 0, jump: false, roll: 0, crouch: 0, world: false }, nums: { most: Infinity },
    when: (b: Body) => !b.armed || !b.pad.down('jump') ? 'jump is not held' : b.flows && wallSoon(b) ? 'a wall is near' : b.flows && (b.around.landing()?.t ?? drops(b)) < 0.45 /* else a press for the next jump that comes too early would open it */ ? 'the ground is near' : b.e.rooted > 0.3 ? 'he is held' : !(b.vel.y < 0.4 || b.e.skills.lift) ? 'still rising' : b.sailed < b.n.most ? undefined : 'the cloth has carried him long enough',
    begin: (b: Body) => { b.e.g.sfx?.('whoosh', { at: b.e, volume: 0.3 }); b.moved = true; if (b.flows) b.e.skills.tilt = 0; const next = sails(b, 0); if (next !== undefined) { b.becomes(next); return } if (b.e.skills.glider !== false) { takesBar(b, 1, 0, 0.1); takesBar(b, -1, 0, 0.1) } },
    step: (b: Body) => {
      if (b.pad.waits('crouch')) { b.pad.eat('crouch'); return '' } b.sailed += STEP; if (b.m.grounded || b.sailed > b.n.most) return ''; const { vel: v, e } = b, x = v.x, z = v.z, y = b.yaw, next = sails(b, STEP); if (!b.flows) return next; looks(b, y, 7); banks(b, ((v.z - z) * Math.sin(e.yaw) - (v.x - x) * Math.cos(e.yaw)) / STEP)
      // Now and then a hand takes the bar anew.
      const n = Math.floor(b.t / 1.3 + 0.3); if (n !== Math.floor((b.t - STEP) / 1.3 + 0.3) && b.holds.handL) takesBar(b, n % 2 ? 1 : -1, (n >> 1) % 2 ? 0 : 0.035, 0.2)
      // His legs come forward for the ground in time.
      const d = b.around.deep(); b.due = v.y < -0.5 && d < 1 ? Math.max(1e-3, d / -v.y) : 0; b.brim = e.pos.y - d; return next
    },
    end: (b: Body) => { b.tell('glide', false); if (b.m.grounded && b.moved) b.tell('land', 2) }, look: { face: 'smile', clip: 'glide', stance: 'sails', palm: 'bar', feet: 'free' } },
}
/** A hand on the bar under his cloth, so many of his heights further out than usual. */
const takesBar = (b: Body, side: number, out: number, seconds: number) => b.hold(side > 0 ? 'handL' : 'handR', own(b, 'bar', (0.14 + out) * side * b.h, b.h * (b.e._reach - GLIDES), 0.08 * b.h), seconds)
/** By the numbers of before. */
export const TODAY: Record<string, HeroMove | null> = { glide: { ...climb.glide as HeroMove, cut: { ...(climb.glide as HeroMove).cut, roll: false } }, leap_off: { ...climb.leap_off as HeroMove, step: undefined, begin: leapt, when: (b: Body) => { b.found = b.climbs; return b.climbs || b.rail ? undefined : 'he holds on to nothing that he could leap from' } } }
/** On to a floor at the end of what he climbs, by the numbers of before. */
const over = (b: Body, seconds: number) => { b.from.copy(b.pos); b.host = undefined; b.span = seconds; return 'pull_up' }
