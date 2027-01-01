// Edges: hanging, along, up, off, down, and over low things. Rows 16 to 19 of the plan.
import { Vector3 } from 'three'
import type { Entity } from '../../../core/entity'
import { clamp, smooth, yawOf } from '../../../core/math'
import { STEP } from '../../../core/time'
import { t as text } from '../../../ui/lines'
import { strains } from '../airs'
import type { Body } from '../body'
import type { Cue } from '../cue'
import { asks, edgeAt, faceOf, follows, goAlong, leadsOn, means, rideOn, rides, STAYS, takes, TURNS, wallAt, within, type Holds } from '../holding'
import { gripOn } from '../knobs'
import { HELP } from '../law'
import type { HeroMove, MoveSet, Wall } from '../move'
import { ladderAt } from './climb'
import { kick, pushed, TODAY as KICKS } from './wall'

const _a = new Vector3(), _b = new Vector3(), UP = { x: 0, y: 1, z: 0 }, DEPTHS = [0.4, 1.1]
/** How far the stick points away from the wall he hangs on: 1 is straight away. */
const away = (b: Body) => b.e.wish.dot(b.out)
/** He holds on, and has all his jumps again. */
export function caught(b: Body) { const e = b.e; e.vel.set(0, 0, 0); e._fresh(); b.dashes = e.skills.dashes; b.sailed = 0; b.armed = false; b.same.set(0, 0, 0) }

// ---- hanging ----
/** Metres that his feet are under the edge: nobody hangs from arms that are quite straight. */
const underOf = (b: Body) => b.h * (b.flows ? b.e._reach - 0.085 : b.e._reach)
/** Metres from his middle to the wall he hangs on. */
const farOf = (b: Body) => b.r * 0.96
/** Hands on the edge, and feet against the wall under it if there is one. all: both hands at once, else first the one that goes ahead round a corner. */
function clings(b: Body, all: boolean) {
  const G = b.grasp; if (!G.hands || all) {
    const n = faceOf(b), far = farOf(b), y = b.pos.y + b.h * 0.2, k = G.bent ? 0 : G.lead ? 0.3 : -0.3, x = G.edge.x + n.x * far + n.z * k, z = G.edge.z + n.z * far - n.x * k; if (!G.hands) { G.hands = edgeAt(b, 'hook', b.brim); if (all) G.comes = within(b, b.pos as Vector3, n, edge, G.hands) } b.grip = G.hands; const h = b.around.cast(x, y, z, -n.x, 0, -n.z, far + 0.14)
    G.feet = h && Math.abs(h.normal.y) < 0.3 ? wallAt(b, b.around.owner(h), 'flat', _b.set(x - n.x * h.timeOfImpact, y, z - n.z * h.timeOfImpact)) : undefined
  } takes(b, all)
}
const edgeOf = (top: (b: Body) => number): Holds => (b, n, at) => { const y = b.around.top(n, b.h * (b.e._reach + 0.25), 0, at); return y !== undefined && Math.abs(y - top(b)) < 0.05 }, edge = edgeOf((b) => b.brim), next = edgeOf(() => high); let high = 0
/** Moves a place under an edge, and with it its place on that edge, so far to the right of whoever hangs there. */
const aside = (n: Vector3, by: number, ...places: Vector3[]) => { for (const p of places) { p.x += n.z * by; p.z -= n.x * by } }
/** Does the stick ask for up, and not rather for along? */
const lifts = (b: Body) => { const { lift, side } = asks(b); return lift > 0.35 && lift >= 0.8 * Math.abs(side) }
/** One step of it: up with the stick, off with the stick held down, along the edge and round its corners. */
function hangs(b: Body): string | void {
  const { e, out: n, pos: p, grasp: G } = b, x = p.x, z = p.z; if (!rides(b)) return ''; follows(b)
  const { lift, side: along } = asks(b), up = !G.all && (lifts(b) || !!b.sent && b.pad.push < 0.2 /* a friend has thrown him up here, and he goes on by himself */), side = up ? 0 : along, off = !G.all && !side && lift < -0.7; b.stick = up ? Math.max(0, b.stick) + STEP : off ? Math.min(0, b.stick) - STEP : 0
  // Whoever pulls away means to drop, or to kick off with a jump: that is given a moment.
  if (b.stick > b.n.wait) return 'pull_up'; if (b.stick < -0.22) return 'let_go'
  // Half way round a corner nobody stays: he goes on to the nearer side of it.
  // And from the very end of an edge he comes in a little, so that both his hands have room.
  const step = b.n.along * STEP, way = side ? clamp(side * 1.25, -1, 1) : G.all ? (G.done > G.all / 2) === G.lead > 0 ? 0.8 : -0.8 : clamp(G.comes / step, -1, 1); let went = STAYS; if (way && b.t > 0.15) { G.comes = side || G.all ? 0 : G.comes - way * step; went = goAlong(b, way * step, farOf(b), b.brim - 0.12, edge); if (went === TURNS) clings(b, false) }
  e.skills.rate = went === STAYS ? 0 : Math.sign(way); const vx = (p.x - x) / STEP, vz = (p.z - z) / STEP; b.stay(p); b.face(-n.x, -n.z, G.all ? 40 : 14); e.vel.x = vx; e.vel.z = vz
}
/** The same by the numbers of before: he goes with what he hangs on, but does not turn with it, and stops at corners. */
function hung(b: Body): string | void {
  const { e, pad, out: n } = b, p = e.pos, w = e.wish; b.stick = away(b) < -0.4 || pad.y > 0.6 && Math.abs(pad.x) < 0.6 ? b.stick + STEP : 0; if (pad.y < -0.7 && b.t > 0.27) return 'let_go'; if (b.stick > b.n.wait) return 'pull_up'
  if (!along(b)) return ''; e.vel.set(0, 0, 0); const S = e.skills, way = b.plane ? 0 : w.x * n.z - w.z * n.x; S.rate = 0
  if (Math.abs(way) > 0.4 && b.t > 0.15) {
    const d = Math.sign(way) * b.n.along * STEP, x = n.z * d, z = -n.x * d; p.x += x * 14; p.z += z * 14; const t = b.around.top(n, b.h * (e._reach + 0.25), 0); p.x -= x * 13; p.z -= z * 13
    if (t === undefined || Math.abs(t - b.mark) > 0.12) { p.x -= x; p.z -= z } else S.rate = Math.sign(way)
  }
  b.stay(p); b.face(-n.x, -n.z, 30)
}
function along(b: Body): boolean {
  const h = b.host; if (!h) return true; if (!h.alive) return false
  _a.copy(h.pos).sub(b.hostAt); b.pos.add(_a); b.from.add(_a); b.to.add(_a); b.mark += _a.y; b.hostAt.copy(h.pos); return true
}

// ---- over the top ----
/** Seconds of the recording in which he is over the top; and which of them shows him, who began close under it, when it is still so many heights of his hips over his feet. */
const PULL = 1.55, UNDER = [[0, 0.95], [0.06, 0.87], [0.21, 0.76], [0.44, 0.6], [1.18, 0.52], [1.66, 0.29], [2.25, 0]] as const
/** Whoever hangs goes through the recording evenly. Whoever comes from a ladder, or jumps at a low wall, has the top before his chest already and begins in the middle of it. */
function pulled(c: Cue, b: { readonly hip: number }) {
  const L = c.landing; if (!L) return 0; const left = (L.y - c.pos.y) / b.hip, even = c.body.t / Math.max(0.01, c.body.t + L.t); if (left / (1 - Math.min(0.8, even / 0.72)) ** 2 > 1.9) return even
  let i = 1; while (i < UNDER.length - 1 && left > UNDER[i][0]) i++; const [x, a] = UNDER[i - 1], [y, z] = UNDER[i]; return Math.max(even, (a + (z - a) * clamp((left - x) / (y - x))) / PULL)
}
/** He goes over the edge at x, z that is so high, on the face before him (b.out), and comes to stand so many metres behind it after so many seconds. */
export function overAt(b: Body, top: number, x: number, z: number, deep: number, seconds: number) {
  const n = b.out, G = b.grasp
  // At the outside corner of a tower his middle can be over thin air.
  // Find the nearest place on the same top with room for both feet.
  if (b.clung === 'hang') {
    const width = 0.92 * b.r
    const on = (side: number) => {
      const y = b.around.floor(x - n.x * deep + n.z * side, top, z - n.z * deep - n.x * side)
      return y !== undefined && Math.abs(y - top) < 0.07
    }
    const left = on(-width), right = on(width)
    if (left !== right) for (let i = 1; i <= 4; i++) {
      const side = (right ? i : -i) * 0.25 * b.r
      if (!on(side - width) || !on(side + width)) continue
      const u = x + n.z * side, v = z - n.x * side
      if (!b.around.cast(u - n.x * deep, top + 0.04, v - n.z * deep, 0, 1, 0, b.h)) { x = u; z = v }
      break
    }
  }
  b.from.copy(b.pos); b.brim = top; G.edge.set(x, top, z); let y = b.around.behind(b.host, x - n.x * deep, top, z - n.z * deep)
  // Before a wall close behind the edge he stands, and not in it.
  const wall = b.around.cast(x, y + 0.5 * b.h, z, -n.x, 0, -n.z, deep + b.r); if (wall && wall.timeOfImpact > 1e-3 && Math.abs(wall.normal.y) < 0.6) { deep = Math.max(0.05, Math.min(deep, wall.timeOfImpact + (wall.normal.x * n.x + wall.normal.z * n.z > 0.3 ? -b.r / (wall.normal.x * n.x + wall.normal.z * n.z) : -b.r) - 0.01)); y = b.around.behind(b.host, x - n.x * deep, top, z - n.z * deep) }
  b.to.set(x - n.x * deep, y + 0.01, z - n.z * deep); b.span = b.due = seconds; G.s = b.pad.push > 0.3 && (away(b) < 0.3 || lifts(b)) ? 1 : 0
}
/** A place for a foot on that top: so many metres behind the edge, and to his right. */
const onTop = (b: Body, deep: number, right: number) => { const { out: n, grasp: { edge: q } } = b; _a.set(q.x - n.x * deep + n.z * right, 0, q.z - n.z * deep - n.x * right); _a.y = b.around.behind(b.host, _a.x, b.brim, _a.z); return gripOn(b.host, 'point', 'flat', _a, UP) }
/** One step of the way: up first, then in over the edge. With the stick held he comes out of it at a run. */
function rises(b: Body): string | void {
  const { e, m, from: a, to: z, grasp: G } = b; if (!rides(b)) return ''; b.due = Math.max(1e-3, b.span - b.t); const k = clamp(b.t / b.span), y = 1 - (1 - clamp(k / 0.72)) ** 2, u = clamp((k - 0.4) / 0.6), runs = b.pad.push > 0.3 && (away(b) < 0.3 || lifts(b))
  G.s += clamp(+runs - G.s, -0.12, 0.12); const f = u * u * (3 - 2 * u - G.s * (1 - u)); e.pos.set(a.x + (z.x - a.x) * f, a.y + (z.y - a.y) * y, a.z + (z.z - a.z) * f); e.vel.set(0, 0, 0); b.moved = true; m.air = 0; m.grounded = k >= 1
  // First the right knee comes over it, and that foot stays beside his hands while he gets up over it. The other one goes on ahead.
  if (Math.hypot(a.x - G.edge.x, a.z - G.edge.z) < 0.48 * b.h) {
    const short = b.shortArms
    if (b.at('knee')) {
      // On a small body the palms can only reach for the first part of a
      // running step up. Bring the leading boot down before they have to let go.
      const quick = b.h < 1.4 && b.body.name === 'scramble'
      const seconds = quick ? Math.max(0.051, 0.23 * b.span) : Math.max(0.068, 0.28 * b.span)
      b.hold('footR', onTop(b, Math.min(0.2, 0.58 * b.r), (short ? 0.5 : 0.88) * b.r), seconds)
    }
    // It goes a step ahead of the first one, if there is room: he gets up out of a step and not out of a squat.
    if (k > 0.4 && !b.holds.footL) { const n = b.out, far = short ? 0.54 : 0.62, y = b.around.floor(G.edge.x - n.x * (far + 0.1), b.brim, G.edge.z - n.z * (far + 0.1)), room = !short && y !== undefined && Math.abs(y - b.brim) < 0.07; b.hold('footL', onTop(b, room ? far : short ? far : 0.44, room ? 0 : -0.1), (short ? 0.4 : 0.55) * b.span) }
    if (short && k > 0.8) b.drop('footR')
  }
  if (b.at('stand')) b.drop('hands'); if (k < 1) return
  // Up on the stick has brought him here from wherever one looks at him: held on, it leads on over the edge, and not back into the depth.
  m.free = 0; if (runs) { if (away(b) > -0.5 && !b.pad.blind) b.pad.bends(-b.out.x, -b.out.z); e.vel.copy(e.wish).multiplyScalar(b.top * 0.65) } return ''
}
/** The same by the numbers of before. */
function rose(b: Body): string | void {
  const { e, m, from: a, to: z } = b; along(b); b.due = Math.max(1e-3, b.span - b.t); const k = clamp(b.t / b.span), y = clamp(k / 0.72), f = clamp((k - 0.4) / 0.6); if (k > 0.6) b.drop('hands')
  e.pos.set(a.x + (z.x - a.x) * f * f, a.y + (z.y - a.y) * (1 - (1 - y) ** 2), a.z + (z.z - a.z) * f * f); e.vel.set(0, 0, 0); b.moved = true; m.air = 0; m.grounded = k >= 1; if (k < 1) return
  m.free = 0; e.pos.copy(z); e.vel.copy(e.wish).multiplyScalar(e.speed * 0.5); return ''
}
/** In the air at a wall that he pushes against, with its top before his chest: higher than his toes come, lower than one hangs, or than there is room to hang above the ground. That place goes to _b, its owner to b.found. */
export function lowTop(b: Body): number | undefined {
  const { m, vel: v, pos: p, r } = b, w = b.e.wish; if (b.again > 0 || v.y > 2) return; if (m.wall) _a.copy(m.wallNormal); else if (w.lengthSq() > 0.1) _a.copy(w).normalize().negate(); else return; if (w.dot(_a) > -0.3) return
  // Whoever would have to drop to hang there, still has the rise of his leap in him, and the stick at the wall, goes on up with it.
  const top = b.around.top(_a, b.h * 1.02), up = top === undefined ? 0 : top - p.y, on = b.flows && v.y > -1 && b.pad.push > 0.5 && w.dot(_a) < -0.7; if (top === undefined || up > Math.max(b.h * HELP.lip[0], 0.71 * underOf(b)) && (up > b.h * 0.95 || (!on || up > underOf(b) - 0.12) && up + b.around.deep() > underOf(b) + 0.03) || up - Math.max(0, v.y) ** 2 / (2 * m.pull(1, false)) < HELP.toes[0] + b.h * HELP.toes[1]) return
  const h = b.around.cast(p.x, top - 0.1, p.z, -_a.x, 0, -_a.z, r + 0.35); if (!h || Math.abs(h.normal.y) > 0.3) return; _b.set(p.x - _a.x * h.timeOfImpact, top, p.z - _a.z * h.timeOfImpact); _a.set(h.normal.x, 0, h.normal.z).normalize(); b.found = b.around.owner(h); return top
}

// ---- from edge to edge ----
/** Metres that he leaps along a wall, the nearest first; how much lower and higher than his the next edge may be, and how far up he leaps, in his heights; metres behind an edge at which a wall leaves no room to stand on it. */
const LEAPS = [1.5, 1.9, 2.3, 2.7], ACROSS = [-0.55, 0.42], UP_TO = 0.95, STANDS = 0.5
/** To which side he would leap along the wall: 1 is his right, 0 is up. */
const aims = (b: Body) => { const { side, lift } = asks(b); return b.plane || b.pad.blind && away(b) > 0.4 || Math.abs(side) <= 0.5 || Math.abs(lift) >= 0.8 * Math.abs(side) ? 0 : Math.sign(side) }
/** The next edge: to one side of him, 1 is his right, over a gap or further along his own; or over him, 0, if he could not stand on his. His place under it goes to _a, out of its face to _b, its owner to b.found. */
function nextEdge(b: Body, way: number): number | undefined {
  const { pos: p, out: n, around: a, grasp: { edge: q } } = b, x = n.z * way, z = -n.x * way, y = p.y + 0.5 * b.h; if (!way && !a.cast(q.x + n.x * 0.05, b.brim + 0.4, q.z + n.z * 0.05, -n.x, 0, -n.z, STANDS)) return
  for (const d of way ? LEAPS : [0]) {
    if (d && a.cast(p.x, y, p.z, x, 0, z, d + b.r)) return; _a.set(p.x + x * d, p.y, p.z + z * d); const top = a.top(n, underOf(b) + (way ? ACROSS[1] : UP_TO) * b.h, 0.75, _a); if (top === undefined || (way ? top < b.brim + ACROSS[0] * b.h : top < b.brim + 0.3 * b.h)) continue
    const f = a.cast(_a.x, top - 0.12, _a.z, -n.x, 0, -n.z, farOf(b) + 0.6); if (!f || Math.abs(f.normal.y) > 0.3) continue; _b.set(f.normal.x, 0, f.normal.z).normalize(); if (_b.dot(n) < 0.9) continue
    _a.addScaledVector(n, -f.timeOfImpact).addScaledVector(_b, farOf(b)); _a.y = top - underOf(b); high = top; aside(_b, within(b, _a, _b, next), _a) /* with room for both his hands on it */; const floor = a.floor(_a.x, _a.y + 0.4, _a.z); if (floor !== undefined && floor > _a.y - 0.03) continue; b.found = a.owner(f); return top
  }
}

// ---- down from the edge ----
/** He stands near an edge that he looks at, over nothing for more than his own height, and there is room to hang under it: its face goes to _a, a place on the edge to _b. near: metres from his toes to it. */
export function brink(b: Body, near = 0.42): string | undefined {
  const { pos: p, r, h, pad, around: a } = b, y = pad.push > 0.3 ? Math.atan2(pad.way.x, pad.way.z) : b.yaw, x = Math.sin(y), z = Math.cos(y), k = r + near, floor = a.cast(p.x + x * k, p.y + 0.3, p.z + z * k, 0, -1, 0, h * 1.12 + 0.3, true); if (floor) return 'it is not deep enough before him'
  // The eaves of a roof are lower than his feet.
  const on = b.m.ground; if (on?.data.steep !== undefined && b.m.normal.y < 0.97) { const top = a.rim(b.m.normal, p.x, p.y, p.z, k), { down: d, end } = a; if (top === undefined || d.x * x + d.z * z < 0.5) return 'no edge before him'; b.found = on; _a.set(d.x, 0, d.z); _b.set(p.x + d.x * end, top, p.z + d.z * end); return }
  const f = a.cast(p.x + x * k, p.y - 0.12, p.z + z * k, -x, 0, -z, k + 0.1); if (!f || f.timeOfImpact < 1e-3 || Math.abs(f.normal.y) > 0.3) return 'no edge before him'; b.found = a.owner(f); _a.set(f.normal.x, 0, f.normal.z).normalize(); if (_a.x * x + _a.z * z < 0.5) return 'he does not look over the edge'
  _b.set(p.x + x * (k - f.timeOfImpact), p.y, p.z + z * (k - f.timeOfImpact)); for (const s of DEPTHS) if (a.cast(_b.x + _a.x * 0.02, p.y - s, _b.z + _a.z * 0.02, _a.x, 0, _a.z, r * 2)) return 'there is no room under the edge'
}

// ---- over low things ----
/** Does he walk up there step by step? A riser further up of some stairs stands as high as a fence. A wall with a foot does so too, but from that nobody steps onto it. */
function stepped(b: Body, x: number, z: number, gap: number, top: number): boolean {
  const { around: a, pos: p, h } = b; let up = 0
  for (let i = 0; i < 4; i++) {
    const foot = a.cast(p.x, p.y + up + 0.11 * h, p.z, x, 0, z, gap); if (!foot || foot.timeOfImpact > gap - 0.12 || Math.abs(foot.normal.y) > 0.3) return false
    const k = foot.timeOfImpact + 0.06, on = a.cast(p.x + x * k, p.y + top - 0.02, p.z + z * k, 0, -1, 0, top); if (!on || on.timeOfImpact < 1e-3) return false
    up = top - 0.02 - on.timeOfImpact; if (top - up <= b.m.s.step) return true
  } return false
}
const fence = { top: 0, x: 0, z: 0, speed: 0, up: 0, over: 0, deep: false }
/** Something low before him, straight ahead and near enough, that he can go over with a hand on it. */
function low(b: Body, sprints: boolean): string | undefined {
  const { h, r, pos: p, vel: v, around: a } = b, s = b.speed, w = a.ahead(); if (w?.host?.data.climb === false) return 'it says climb: false'; if (!w || w.top < h * 0.27 || w.top > h * 0.57) return !w ? 'nothing low before him' : w.top > h ? `the wall is ${Math.min(w.top, 9).toFixed(1)} m` : `it is ${w.top.toFixed(1)} m high, not ${(h * 0.27).toFixed(1)} to ${(h * 0.57).toFixed(1)}`
  const x = s > 0.5 ? v.x / s : b.pad.way.x, z = s > 0.5 ? v.z / s : b.pad.way.z, into = -(x * w.out.x + z * w.out.z); if (into < 0.86 || b.pad.way.x * x + b.pad.way.z * z < 0.8) return 'he does not go straight at it'
  if (stepped(b, x, z, w.gap, w.top)) return 'these are stairs'
  const go = Math.max(s, 0.75 * b.run); if (w.gap > r + go * (sprints ? 0.17 : 0.24)) return 'it is not near enough yet'; if (w.room < h * 0.6) return 'there is no room over it'
  // How thick it is, and that nothing stands behind it.
  const y = p.y + w.top, far = a.cast(p.x + x * (w.gap + 1.1), y - 0.1, p.z + z * (w.gap + 1.1), -x, 0, -z, 1.2), deep = !far || far.timeOfImpact < 1e-3, thick = deep ? 1.1 : 1.1 - far!.timeOfImpact, on = w.gap + thick + r + 0.5; if (a.cast(p.x, y + 0.35, p.z, x, 0, z, on) || a.cast(p.x, y + h * 0.5, p.z, x, 0, z, on)) return 'something stands behind it'
  fence.top = y; fence.x = x; fence.z = z; fence.speed = go; fence.up = Math.max(0.12, w.gap - r * 0.4); fence.over = deep ? r * 0.4 + 0.35 : thick + r * 1.42; fence.deep = deep; b.found = w; return
}

export const ledge: MoveSet = {
  hang: { of: 'ledge', like: 'hang', on: 'hold', say: text`Jump at an edge.`, hands: 2, starts: { world: 'air' }, cut: { dash: 0, jump: 0.11, crouch: 0.11, world: 0.11 }, nums: { along: 1.5, wait: 0.2 },
    when: (b: Body) => { if (b.vel.y > 2) return 'still rising'; if (b.again > 0) return 'he has only just let go'; const l = b.around.lip(); return !l ? 'no edge within reach of the hands' : b.flows && l.y - b.pos.y + b.around.deep() < underOf(b) + 0.03 ? 'it is too low to hang from' : undefined },
    begin: (b: Body) => {
      const { m, grasp: G } = b, p = b.pos, was = p.y; b.stick = 0; b.moved = true
      // Whoever has let himself down from it, or slaps his hand back on it, hangs there already.
      if (b.clung !== 'pull' && b.clung !== 'hang') { const l = b.around.lip()!; b.out.copy(l.out); rideOn(b, l.host); p.x -= l.by.x * l.gap; p.z -= l.by.z * l.gap; b.mark = b.brim = l.y; p.y = l.y - underOf(b); m.lift = clamp(was - p.y, -0.7, 0.7); G.clear(); G.edge.copy(p).addScaledVector(b.out, -farOf(b)); b.e.g.sfx?.('land', { at: b.e, volume: 0.25 }) }
      caught(b); clings(b, true); if (b.clung === 'pull') means(b, 0); else if (b.clung !== 'hang') leadsOn(b)
    },
    step: (b: Body) => b.flows ? hangs(b) : hung(b), then: { gone: 'fall' }, end: (b: Body) => { b.again = 0.28 }, look: { clip: 'ledge_hang', stance: 'hang', palm: 'hook', feet: 'free' } },
  pull_up: { of: 'ledge', like: 'pull', on: 'hold', say: text`Hang on an edge: push on, or [jump].`, hands: 2, starts: { jump: 'hold', world: 'air' }, cut: { dash: false, crouch: 0 }, then: { gone: 'fall' }, beats: { press: 0.16, knee: 0.12, stand: 0.14 },
    when: (b: Body) => b.body.name === 'hang' ? b.grasp.all ? 'he is half way round a corner' : undefined : b.on === 'air' && lowTop(b) !== undefined ? undefined : 'he does not hang on an edge',
    // Over the top of a ladder it is the same move: there the way is set already, and how long it takes.
    begin: (b: Body) => {
      const { e, body, out: n, grasp: G } = b, hung = b.clung === 'hang'; if (!hung && !b.clung) { b.becomes('scramble'); return } if (hung) overAt(b, b.brim, e.pos.x - n.x * farOf(b), e.pos.z - n.z * farOf(b), b.r * 2 + 0.12 - farOf(b), clamp((b.brim + 0.01 - e.pos.y) * 0.24, 0.16, 0.42)); b.due = b.span; body.stretch = b.span / 0.42; if (!hung) {
        G.bent = true
        // He may already be above the next lip as he leaves a rope or ladder.
        if (b.brim - b.from.y >= 0.28 * b.h) b.hold('hands', b.grip = edgeAt(b, 'hook', b.brim), 0.12)
        return
      }
      if (G.hands) b.hold('hands', G.hands, 0.05); e.emit('pull'); e.g.sfx?.('footstep_' + (b.host?.data.surface ?? 'stone'), { at: e, volume: 0.3 })
    },
    step: rises, look: { effort: 'hup', face: 'effort', stance: 'clamber', instead: 'ledge_up', join: 0.12, by: pulled, hips: 'way', palm: 'flat' } },
  // Its top is before his chest: he does not hang first, he puts his hands on it and is up.
  scramble: { of: 'ledge', like: 'pull', on: 'hold', say: text`Jump at a wall with its top before your chest.`, hands: 2, cut: { dash: false, crouch: 0 }, then: { gone: 'fall' }, beats: { press: 0.12, knee: 0.08, stand: 0.08 },
    begin: (b: Body) => {
      const top = lowTop(b); if (top === undefined) { b.becomes('fall'); return } const { e, body, grasp: G } = b; b.out.copy(_a); rideOn(b, b.found as Entity | undefined); G.clear(); overAt(b, top, _b.x, _b.z, 0.5, clamp((top - e.pos.y) * 0.16 + 0.12, 0.21, b.flows ? 0.35 : 0.28)); body.stretch = b.span / 0.28; caught(b)
      // A running step up plants the palm beyond the lip as the knee rises.
      const inset = Math.min(0.18, 0.54 * b.r, 0.27 * b.arm)
      G.hands = b.grip = gripOn(b.host, 'line', 'flat', _b.addScaledVector(_a, -inset), UP, { x: _a.z, y: 0, z: -_a.x })
      G.hands.inset = inset
      b.hold('hands', G.hands, b.shortArms ? 0.068 : 0.082); e.yaw = yawOf(-_a.x, -_a.z); e.emit('pull'); e.g.sfx?.('footstep_' + (b.host?.data.surface ?? 'stone'), { at: e, volume: 0.3 })
    },
    step: rises, look: { effort: 'hup', face: 'effort', stance: 'clamber', instead: 'ledge_up', join: 0.12, by: pulled, hips: 'way', palm: 'flat' } },
  kick_off: { of: 'ledge', like: 'jump', say: text`Hang on an edge: pull away and [jump].`, starts: { jump: 'hold' }, tap: true, air: 0.5, when: (b: Body) => b.body.name === 'climb' ? asks(b).lift < 0.3 && Math.abs(b.grasp.side) < 0.5 ? undefined : 'the stick points up or along the wall' : b.body.name !== 'hang' ? 'he does not hang on an edge' : away(b) > 0.4 && !lifts(b) && !aims(b) ? undefined : 'the stick does not point away', begin: kick, step: pushed, look: { effort: 'hah', face: strains, stance: 'kicks_off', instead: 'jump', by: 'rise', side: 'foot', hips: 'level' } },
  // Lets go, flies along the wall and has the next edge.
  edge_leap: { of: 'ledge', like: 'hang', on: 'hold', say: text`Hang on an edge: [jump] with the stick to a side, and he has the next one.`, hands: 2, starts: { jump: 'hold' }, cut: { dash: 0, jump: false, crouch: 0.1, world: false }, then: { gone: 'fall' },
    when: (b: Body) => b.body.name !== 'hang' || b.grasp.all ? 'he does not hang on an edge' : away(b) > 0.4 && !lifts(b) && !aims(b) ? 'the stick points away' : nextEdge(b, aims(b)) === undefined ? 'no edge within a leap' : undefined,
    begin: (b: Body) => {
      const top = nextEdge(b, aims(b))!; b.from.copy(b.pos); b.to.copy(_a); b.along.copy(_b); b.mark = top; rideOn(b, b.found as Entity | undefined); const d = b.from.distanceTo(b.to); b.span = clamp(0.1 + d / 6.4, 0.26, 0.52); b.stick = 0.12 + 0.07 * d; b.body.stretch = 1
      b.jolt('jump', 0.4); b.e.g.sfx?.('whoosh', { at: b.e, volume: 0.25 })
    },
    step: (b: Body) => {
      const { e, pos: p, from: a, to: z, grasp: G } = b; if (!rides(b)) return ''; const u = clamp(b.t / b.span), k = 1 - (1 - u) ** 1.5, x = p.x, y = p.y, Z = p.z; if (b.t > 0.04 && b.t < b.span - 0.13) b.drop(); p.set(a.x + (z.x - a.x) * k, a.y + (z.y - a.y) * k + 4 * b.stick * k * (1 - k), a.z + (z.z - a.z) * k); e.vel.set(p.x - x, p.y - y, p.z - Z).divideScalar(STEP); b.clings(); b.m.lift *= Math.exp(-14 * STEP); b.face(-b.along.x, -b.along.z, 14)
      // His hands are up for it before he is there.
      if (b.t >= b.span - 0.13 && G.edge.distanceToSquared(_a.copy(z).addScaledVector(b.along, -farOf(b))) > 1e-6) { b.out.copy(b.along); b.brim = b.mark; G.clear(); G.edge.copy(_a); G.hands = b.grip = edgeAt(b, 'hook', b.brim); within(b, z, b.out, edge, G.hands); b.hold('handL', G.hands, 0.1); b.hold('handR', G.hands, 0.12) } if (u >= 1) return 'hang'
    },
    look: { effort: 'hup', face: 'effort', stance: 'climb_leap', palm: 'loose', feet: 'free' } },
  // Whatever he holds on to: the press that lets go starts nothing else.
  let_go: { of: 'go', like: 'fall', say: text`[crouch] lets go of whatever he holds.`, starts: { crouch: 'hold' }, air: 1, when: (b: Body) => b.rail && !b.rail.hang ? 'he stands on a rail' : undefined, look: { clip: 'fall' } },
  // Turns about, goes down over the edge backwards and hangs there.
  lower: { of: 'ledge', like: 'pull', on: 'hold', say: text`[crouch] at the edge of something high.`, hands: 2, starts: { crouch: 'ground', world: 'ground' }, cut: { dash: 0, jump: 0.12, crouch: false }, then: { gone: 'fall' }, beats: { turn: 0.16, down: 0.3 },
    // Whoever sneaks over a deep edge, or has pressed it a step too early, does not mean to fall down there.
    when: (b: Body) => { const { pad } = b; return b.speed > 1.3 * b.walk ? 'too fast for it' : pad.waits('crouch') ? brink(b) : b.flows && pad.push > 0.3 && (pad.down('crouch') || pad.since('crouch') < 0.6) ? brink(b, 0.12) : 'he does not crouch' },
    begin: (b: Body) => {
      brink(b); const { e, grasp: G, pos: p } = b, top = _b.y; b.climbs = ladderAt(b, _b.x, top, _b.z); b.out.copy(_a); rideOn(b, b.found as Entity | undefined); b.from.copy(p); b.brim = top; b.to.copy(_b).addScaledVector(_a, farOf(b)); b.to.y = top - underOf(b); b.due = 0.46; G.clear(); G.edge.copy(_b); e.vel.set(0, 0, 0); e.yaw = yawOf(-_a.x, -_a.z); e.emit('lower'); e.g.sfx?.('whoosh', { at: e, volume: 0.12 })
      aside(b.out, within(b, b.to, b.out, edge), b.to, G.edge); G.hands = b.grip = edgeAt(b, 'hook', b.brim); within(b, b.to, b.out, edge, G.hands); b.hold('handL', G.hands, 0.2); b.hold('handR', G.hands, 0.16)
    },
    step: (b: Body) => {
      const { from: a, to: z, pos: p, out: n } = b; if (!rides(b)) return ''; b.due = Math.max(1e-3, 0.46 - b.t); const f = smooth(0, 0.26, b.t), y = smooth(0.12, 0.46, b.t); p.set(a.x + (z.x - a.x) * f, a.y + (z.y - a.y) * y, a.z + (z.z - a.z) * f); b.e.vel.set(0, 0, 0); b.clings(); b.face(-n.x, -n.z); if (b.t >= 0.46) return b.climbs ? 'ladder' : 'hang'
    },
    look: { stance: 'lower', instead: 'ledge_up', cut: [1.5, 0.25], hips: 'way', palm: 'flat', feet: 'free', join: 0.16 } },
  // One hand on the top, his knees drawn up: he goes over it as low as he can, and nothing of his speed is lost.
  vault: { of: 'vault', like: 'jump', on: 'air', say: text`[jump] at something low, or run at it with [sprint].`, hands: 1, starts: { jump: 'ground', world: 'ground' }, tall: 0.6, beats: { up: 0.2, over: 0.15, down: Infinity }, cut: { jump: false, roll: 'down', crouch: false, world: false }, then: { land: 'go' },
    when: (b: Body) => { const asked = b.pad.waits('jump'); return b.pad.push < 0.3 ? 'the stick is at rest' : !asked && b.speed < 1.1 * b.run ? 'without [jump] only at a sprint' : low(b, !asked) },
    begin: (b: Body) => {
      const { e, grasp: G } = b, f = fence, w = b.found as Wall & { out: Vector3 }; b.out.copy(w.out); b.along.set(f.x, 0, f.z); b.from.copy(e.pos); b.brim = f.top; b.mark = f.up; b.span = f.up + f.over; b.stick = f.speed; rideOn(b, w.host); G.clear(); G.bent = f.deep; if (f.deep) b.due = b.span / f.speed; b.body.stretch = b.span / f.speed / 0.35
      // Plant on the side of the supporting arm, when the leading shoulder can reach the fence.
      const s = b.phase < 0.5 ? 1 : -1; b.hold(s > 0 ? 'handR' : 'handL', b.grip = gripOn(w.host, 'point', 'flat', _a.set(w.at.x - w.out.x * 0.09 - f.z * 0.22 * s, f.top, w.at.z - w.out.z * 0.09 + f.x * 0.22 * s), UP), clamp((f.up - 0.43) / f.speed + 0.031, 0.075, 0.24)); e.emit('vault'); e.g.sfx?.('whoosh', { at: e, volume: 0.2 }); e.yaw = yawOf(f.x, f.z)
    },
    step: (b: Body) => {
      const { e, m, from: a, along: d, pos: p } = b, s = b.stick, x = b.t * s, deep = b.grasp.bent, tuck = b.h * 0.2; rides(b)
      if (x >= b.span) { if (!deep) { b.tall(1); b.fly(0.4); return } p.set(a.x + d.x * b.span, b.brim, a.z + d.z * b.span); e.vel.set(d.x * s, 0, d.z * s); b.clings(); m.grounded = true; m.free = 0; return '' }
      const k = clamp(x / b.mark), up = deep ? smooth(b.mark, b.span, x) : 0, was = p.y; p.set(a.x + d.x * x, a.y + (b.brim - a.y - tuck) * (1 - (1 - k) ** 2) + tuck * up, a.z + d.z * x); e.vel.set(d.x * s, x + s * STEP < b.span ? (p.y - was) / STEP : 0, d.z * s); b.clings(); if (x > b.mark + (deep ? 0.17 : 0.25)) b.drop(); if (deep) b.due = Math.max(1e-3, (b.span - x) / s)
    },
    look: { stance: 'vault', instead: 'climb_up', side: 'foot', palm: 'flat', feet: 'free', join: 0.155 } },
  // Down from high up, close to the edge: a small hop, so that he lands on his feet and goes on.
  hop_down: { of: 'vault', like: 'jump', say: text`[jump] at an edge, slowly.`, starts: { jump: 'ground' }, air: 0.6, rise: 0.18, then: { land: 'go' },
    when: (b: Body) => {
      if (b.speed > 0.62 * b.run) return 'at a run he jumps'; if (b.pad.push < 0.3) return 'the stick is at rest'; const d = b.around.drop(); if (!d) return 'no edge before him'; if (d.y < b.h * 1.05 || d.y > b.h * 1.62) return `it is ${d.y.toFixed(1)} m down, not ${(b.h * 1.05).toFixed(1)} to ${(b.h * 1.62).toFixed(1)}`
      // With the stick pushed all the way he means to jump over a gap, if there is something behind it.
      const { pos: p, pad: { way, push }, around: a } = b; if (push < 0.75) return; if (a.cast(p.x, p.y + b.h * 0.4, p.z, way.x, 0, way.z, 4.5)) return 'something stands before him'; for (let k = 1.5; k < 5; k++) if (a.floor(p.x + way.x * k, p.y, p.z + way.z * k) !== undefined) return 'there is ground ahead to jump to'
    },
    begin: (b: Body) => { const a = Math.atan2(b.pad.way.x, b.pad.way.z), s = Math.max(b.speed, 0.42 * b.run); b.vel.x = Math.sin(a) * s; b.vel.z = Math.cos(a) * s }, look: { stance: 'hops', side: 'foot', hips: 'level' } },
}
/** By the numbers of before: what is not there, and what goes as it did. */
export const TODAY: Record<string, HeroMove | null> = {
  scramble: null, lower: null, vault: null, hop_down: null, edge_leap: null, kick_off: { ...ledge.kick_off as HeroMove, air: 1, step: undefined, begin: KICKS.kick, when: (b: Body) => b.body.name !== 'hang' ? 'he does not hang on an edge' : away(b) > 0.4 ? undefined : 'the stick does not point away' },
  pull_up: { ...ledge.pull_up as HeroMove, starts: { jump: 'hold' }, cut: { dash: false }, when: (b: Body) => b.body.name === 'hang' ? undefined : 'he does not hang on an edge', step: rose,
    begin: (b: Body) => {
      const { e, body, out: n } = b, k = b.r * 2 + 0.12; if (b.clung === 'hang') { b.from.copy(e.pos); b.to.set(e.pos.x - n.x * k, b.mark + 0.01, e.pos.z - n.z * k); b.span = clamp((b.to.y - e.pos.y) * 0.24, 0.16, 0.42) } b.brim = b.to.y; b.due = b.span; body.stretch = b.span / 0.42; if (b.clung !== 'hang') return
      if (b.grasp.hands) b.hold('hands', b.grasp.hands, 0.05); e.emit('pull'); e.g.sfx?.('footstep_' + (b.host?.data.surface ?? 'stone'), { at: e, volume: 0.3 })
    } },
}
