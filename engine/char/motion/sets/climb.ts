// Up, along and down on things that are made for it: ladders, ropes, poles, bars, rails, lines, marked walls, a cloth. Ladder, rope, rail,
// line and cloth with today's numbers; package 6 goes on from here; rows 21 to 25.
import { Vector3 } from 'three'
import { clamp, yawOf } from '../../../core/math'
import { STEP } from '../../../core/time'
import { gearOf, type Climbable, type Track } from '../../skills'
import { t as text } from '../../../ui/lines'
import type { Body } from '../body'
import { later, type HeroMove, type MoveSet } from '../move'
import { wallSoon } from './wall'

const _a = new Vector3(), _b = new Vector3(), _t = new Vector3()

/** Has all his jumps again, and stands nowhere: he holds on to something. */
function holds(b: Body) { const e = b.e; e._fresh(); b.dashes = e.skills.dashes; b.sailed = 0; b.armed = false; b.same.set(0, 0, 0) }

// ---- ladders and ropes ----
/** One of them that he is at, and that he means to climb. */
function grabs(b: Body, kind: Climbable['kind']): Climbable | undefined {
  const { e, m, pad, plane } = b, my = pad.y, list = gearOf(e.g).climb; if (!list.length || !e.player || b.locked || b.still > 0 || m.grounded && Math.abs(my) <= 0.5 || e.vel.y > 7 && !my) return
  for (const c of list) {
    if (c.kind !== kind || !c.e.alive) continue; const mid = e.pos.y + b.h * 0.62, p = c.e.pos
    if (kind === 'rope') {
      const s = clamp(p.y - mid, 0.3, c.h), at = c.at(s, _a); if (Math.abs(p.y - mid - s) > 0.75 || m.grounded && my < 0.5) continue; const dx = e.pos.x - at.x, dz = e.pos.z - at.z; if (dx * dx + dz * dz > (b.r + 0.4) ** 2 || c.swing!.rider?.alive) continue; b.mark = s
    } else {
      const up = e.pos.y - p.y; if (up < -0.6 || up > c.h + 0.12) continue; const dx = e.pos.x - p.x, dz = e.pos.z - p.z, o = c.out, d = dx * o.x + dz * o.z, side = Math.abs(dx * o.z - dz * o.x); if (side > c.w / 2 + b.r * 0.6 || Math.abs(d) > b.r + 0.75) continue
      const into = -(pad.way.x * o.x + pad.way.z * o.z) * pad.push, top = up > c.h - 0.4; if (!plane && !m.grounded && d < -0.1) continue
      if (m.grounded ? !(top ? my < -0.5 && (!!plane || into < -0.4) : plane ? my > 0.5 : into > 0.5 && d > 0) : !(plane ? my > 0.4 || my < -0.4 && up > 0.8 : into > 0.3 || top && e.vel.y < 0 && up > 0.5)) continue; b.mark = up
    }
    return b.found = c
  }
}
function takes(b: Body, c: Climbable) { const { e, m } = b; b.climbs = c; e.vel.set(0, 0, 0); e.wish.copy(b.pad.plain); m.free = 0.1; m.grounded = false; holds(b); e.g.sfx?.('land', { at: e, volume: 0.2 }) }
function leaves(b: Body) { const w = b.climbs?.swing; if (w?.rider === b.e) w.rider = undefined; b.climbs = undefined; b.e.skills.rope = undefined; b.again = 0.35 }
/** On to a floor at the end of what he climbs. */
const over = (b: Body, seconds: number) => { b.from.copy(b.pos); b.host = undefined; b.span = seconds; return 'pull_up' }

// ---- rails and lines ----
/** One under his feet, or a line over his head. */
function meets(b: Body, hang: boolean): Track | undefined {
  const e = b.e, list = gearOf(e.g).rails, p = e.pos; if (!list.length || b.again > 0 || !(e.player || e.skills.wall)) return
  for (const r of list) {
    if (r.hang !== hang || !r.e.alive) continue; const y = p.y + (hang ? b.h * (e._strap ?? e._reach) : 0); if (p.x < r.lo.x - 1 || p.x > r.hi.x + 1 || p.z < r.lo.z - 1 || p.z > r.hi.z + 1 || y < r.lo.y - 1 || p.y > r.hi.y + 1 || !hang && e.vel.y > 1) continue
    let best = 0.75, k = -1; const near = 0.42 + b.r * 0.5; for (let i = 0; i < r.points.length; i++) { const q = r.points[i], dy = hang ? q.y - clamp(q.y, p.y + b.h * 0.4, y) : q.y - y, d = Math.hypot(q.x - p.x, q.z - p.z); if (d < near + r.step && Math.abs(dy) < 0.5 + Math.max(0, -e.vel.y / 60) && d + Math.abs(dy) < best + r.step) { best = d + Math.abs(dy) - r.step; k = i } }
    if (k < 0) continue; const s = k * r.step; r.along(s, _t); let v = e.vel.x * _t.x + e.vel.z * _t.z; if (Math.abs(v) < 1) v = (e.wish.x * _t.x + e.wish.z * _t.z || Math.sin(e.yaw) * _t.x + Math.cos(e.yaw) * _t.z) >= 0 ? 1 : -1
    // Nobody means to leave by the end they have just come on at.
    if (!r.closed && (v < 0 ? s < 2.5 : s > r.length - 2.5) && r.length > 5) { if (Math.abs(v) > r.speed * 1.2) continue; v = -v }
    b.mark = s; b.span = v; return b.found = r
  }
}
const ride = (hang: boolean): Pick<HeroMove, 'starts' | 'when' | 'begin' | 'step' | 'end' | 'cut' | 'on'> => ({
  on: 'hold', starts: { world: 'air' }, cut: { dash: 0, jump: 0, crouch: 0.21, world: false }, when: (b: Body) => meets(b, hang) ? undefined : hang ? 'no line over his head' : 'no rail under his feet',
  begin: (b: Body) => {
    const { e, m } = b, r = b.rail = b.found as Track, v = b.span, k = Math.round(b.mark / r.step); if (hang) m.lift = clamp(e.pos.y - (r.points[k].y - b.h * (e._strap ?? e._reach)), -0.7, 0.7)
    e.skills.rate = Math.sign(v) * Math.max(Math.abs(v), r.speed * 0.75); r.along(b.mark, _t); b.along.copy(_t).multiplyScalar(e.skills.rate); holds(b); e.g.sfx?.('clank', { at: e, volume: 0.35 }); b.moved = true
  },
  step: (b: Body) => {
    const { e, m } = b, S = e.skills, v = e.vel, r = b.rail!, high = r.hang ? b.h * (e._strap ?? e._reach) : 0; if (!r.e.alive) return ''; r.along(b.mark, _t); let a = S.rate; const G = e.g.physics.gravity; a -= G * 0.75 * _t.y * STEP
    const base = r.speed, d = Math.sign(a) || 1; if (Math.abs(a) < base) a += d * 9 * STEP; else if (Math.abs(a) > base * 1.05) a -= d * (Math.abs(a) - base) * 0.35 * STEP; if (_t.y * d > 0.1 && Math.abs(a) < base * 0.6) a = d * base * 0.6; a = clamp(a, -26, 26); b.mark += a * STEP
    if (r.closed) b.mark = (b.mark % r.length + r.length) % r.length
    else if (b.mark >= r.length || b.mark <= 0) { v.copy(_t).multiplyScalar(a); if (v.y > -1) v.y += 2.5; m.free = 0.1; m.grounded = false; b.credit = 0.1; return '' }
    S.rate = a; r.at(b.mark, _a); b.along.copy(_t).multiplyScalar(a); v.copy(b.along); const y = _a.y - high, k = 1 - Math.exp(-26 * STEP); e.pos.x = _a.x + (e.pos.x + v.x * STEP - _a.x) * (1 - k); e.pos.z = b.plane === 'x' ? e.pos.z : _a.z + (e.pos.z + v.z * STEP - _a.z) * (1 - k); e.pos.y = y + (e.pos.y + v.y * STEP - y) * (1 - k); b.clings(); m.lift *= Math.exp(-14 * STEP)
    if (r.hang) { const f = b.around.cast(e.pos.x, e.pos.y + b.h * 0.6, e.pos.z, 0, -1, 0, b.h * 0.6 + 0.02); if (f && b.t > 0.2) { e.pos.y += b.h * 0.6 - f.timeOfImpact; b.moved = false; return '' } }
    S.tilt += (clamp(e.wish.x * v.z - e.wish.z * v.x, -1, 1) - S.tilt) * 0.15; b.face(v.x, v.z, 20); if (!r.hang && e.g.clock.tick % 3 === 0) e.g.fx?.('sparks', e.pos, { scale: 0.5, amount: 0.35, sfx: false, light: false })
  },
  end: (b: Body) => { b.rail = undefined; b.again = 0.3 + b.credit; b.credit = 0 },
})

/** Sails for so long. In no time at all, as he opens the cloth, he only looks about: is there a floor, an edge? */
function sails(b: Body, dt: number): string | undefined {
  const { e, m } = b, S = e.skills, v = e.vel, w = e.wish, s = e.speed * 1.1, x = w.x * s - v.x, z = w.z * s - v.z, l = Math.hypot(x, z), a = Math.min(l, (w.lengthSq() > 0.05 ? 16 : 7) * dt); if (l > 1e-5) { v.x += x / l * a; v.z += z / l * a }
  const want = S.lift || -1.9; v.y += clamp(want - v.y, -26 * dt, (S.lift ? 40 : 55) * dt); S.lift = 0; if (dt) b.shift(); else m.move(0)
  if (!m.grounded && S.ledge && b.again <= 0 && v.y <= 2 && b.around.lip()) return 'hang'; if (w.lengthSq() > 0.02) e.skills.turn(w.x, w.z, dt, 7); return m.grounded ? '' : undefined
}

export const climb: MoveSet = {
  ladder: { of: 'go', like: 'climb', on: 'hold', say: text`Walk up to a ladder, and on.`, hands: 1, starts: { world: ['ground', 'air'] }, cut: { dash: 0, jump: 0, crouch: 0.21, world: false },
    when: (b: Body) => grabs(b, 'climb') ? undefined : 'no ladder that he pushes against',
    begin: (b: Body) => { const c = b.found as Climbable, up = b.mark; b.mark = up > c.h - 0.4 && b.m.grounded ? c.h - 0.35 : clamp(up, 0, c.h - 0.05); takes(b, c) },
    step: (b: Body) => {
      const { e, m, plane } = b, c = b.climbs!, o = c.out, S = e.skills, p = e.pos, my = b.pad.y; if (!c.e.alive) return ''; let go = Math.abs(my) > 0.3 ? my : plane ? 0 : -e.wish.dot(o); if (Math.abs(go) < 0.25) go = 0; const rate = go * (go > 0 ? 3.4 : 4.6); S.rate = rate; b.mark += rate * STEP
      if (b.mark >= c.h) { // over the top: on to what is there, or he stays on the last rung
        const up = b.to.set(c.e.pos.x, c.e.pos.y + c.h, c.e.pos.z); if (plane) up.set(p.x, up.y, p.z); else up.addScaledVector(o, -(b.r + 0.3)); const f = b.around.floor(up.x, up.y, up.z)
        if (f !== undefined) { b.to.y = f; b.moved = true; return over(b, plane ? 0.14 : 0.3) } b.mark = c.h; S.rate = 0
      }
      if (plane && b.t > 0.15 && Math.abs(my) < 0.4 && e.wish.lengthSq() > 0.2) { // a floor beside it, at about this height
        const k = c.w / 2 + b.r + 0.35, x = p.x + e.wish.x * k, z = p.z + e.wish.z * k, f = b.around.floor(x, p.y, z); if (f !== undefined && !b.around.cast(x, f + 0.1, z, 0, 1, 0, b.h * 0.9)) { b.to.set(x, f, z); S.turn(e.wish.x, e.wish.z, 1); b.moved = true; return over(b, 0.2) }
      }
      if (b.mark <= 0 && go < 0) return ''; b.mark = Math.max(0, b.mark)
      const k = 1 - Math.exp(-18 * STEP), tx = c.e.pos.x + (plane ? 0 : o.x * (b.r * 0.9 + 0.05)), tz = c.e.pos.z + (plane ? 0 : o.z * (b.r * 0.9 + 0.05)); if (plane !== 'z') p.x += (tx - p.x) * k; if (plane !== 'x') p.z += (tz - p.z) * k; p.y = c.e.pos.y + b.mark; e.vel.set(0, rate, 0); b.clings(); m.lift *= Math.exp(-14 * STEP)
      b.face(-o.x, -o.z, 16); if (Math.abs(rate) > 0.5 && Math.floor(b.mark / 0.55) !== Math.floor((b.mark - rate * STEP) / 0.55)) e.g.sfx?.('footstep_' + (c.e.data.surface ?? 'wood'), { at: e, volume: 0.22 })
    },
    end: leaves, look: { clip: 'climb', by: 'way', palm: 'bar' } },
  rope: { of: 'go', like: 'rope', on: 'hold', say: text`Jump at a rope, push with the swing, [jump] off.`, hands: 2, starts: { world: ['ground', 'air'] }, cut: { dash: 0, jump: 0, crouch: 0.21, world: false },
    when: (b: Body) => grabs(b, 'rope') ? undefined : 'no rope within reach',
    begin: (b: Body) => { const c = b.found as Climbable, s = b.mark, w = b.e.skills.rope = c.swing!, v = b.vel; w.rider = b.e; b.mark = clamp(c.h > s ? s : c.h, 0.4, c.h - 0.1); w.vx += v.x / Math.max(1.5, b.mark) * 0.85; w.vz += v.z / Math.max(1.5, b.mark) * 0.85; takes(b, c) },
    step: (b: Body) => {
      const { e, m, plane } = b, S = e.skills, v = e.vel, c = b.climbs!, w = c.swing!, my = b.pad.y; if (!c.e.alive) return ''; S.rate = Math.abs(my) > 0.4 ? my * 2.6 : 0; b.mark = clamp(b.mark - S.rate * STEP, 0.5, c.h - 0.1); w.pushX = e.wish.x; w.pushZ = e.wish.z; const p = c.at(b.mark, _a), k = 1 - Math.exp(-22 * STEP), y = p.y - b.h * 0.62
      _b.copy(e.pos); e.pos.x += (p.x - e.pos.x) * k; e.pos.y += (y - e.pos.y) * k; e.pos.z += (p.z - e.pos.z) * k; if (plane === 'x') e.pos.z = _b.z; else if (plane) e.pos.x = _b.x; v.copy(e.pos).sub(_b).divideScalar(STEP); S.tilt = clamp(plane === 'z' ? w.z : w.x, -1, 1); b.clings(); m.lift *= Math.exp(-14 * STEP); if (Math.hypot(w.vx, w.vz) * b.mark > 1.2) b.face(w.vx, w.vz, 6)
    },
    end: leaves, look: { clip: 'rope_hang', palm: 'bar' } },
  // Lands on a rail under his feet, or catches a line over his head.
  rail: { ...ride(false), of: 'go', like: 'rail', say: text`Land on a rail.`, look: { stance: 'rail_stand' } }, zip: { ...ride(true), of: 'go', like: 'zip', say: text`Jump at a line.`, hands: 2, look: { clip: 'glide', palm: 'bar' } },
  // Off a ladder, a rope or a rail with a jump. A swing and a ride throw him on.
  leap_off: { of: 'go', like: 'jump', say: text`[jump] off a ladder, a rope or a rail.`, starts: { jump: 'hold' }, tap: true, air: 1, when: (b: Body) => { b.found = b.climbs; return b.climbs || b.rail ? undefined : 'he holds on to nothing that he could leap from' },
    begin: (b: Body) => {
      const { e, plane } = b, v = e.vel, w = e.wish, side = w.lengthSq() > 0.1
      if (b.clung === 'rail' || b.clung === 'zip') { const up = b.along.y; v.copy(b.along); b.how = 'rail'; b.leap(1); v.y += Math.max(0, up) }
      else if (b.clung === 'rope') { const s = (b.found as Climbable).swing!, top = e.speed * 1.7, x = clamp(s.vx * b.mark, -top, top), z = clamp(s.vz * b.mark, -top, top); b.how = 'rope'; b.leap(0.75); v.x = x + w.x * 2; v.z = z + w.z * 2; if (plane) v[plane === 'x' ? 'z' : 'x'] = 0; b.lock = 0.45 }
      else { const o = (b.found as Climbable).out; b.how = 'ladder'; b.leap(side ? 0.75 : 0.55); const x = side ? w.x : plane ? 0 : o.x, z = side ? w.z : plane ? 0 : o.z; v.x = x * e.speed * 0.9; v.z = z * e.speed * 0.9; if (side || !plane) e.yaw = yawOf(x, z); b.lock = 0.15 }
    },
    look: { clip: 'jump', by: 'rise', hips: 'level' } },
  glide: { of: 'glide', like: 'glide', on: 'air', say: text`[jump] again in the air, and hold it.`, hands: 2, starts: { jump: 'air' }, cut: { dash: 0, jump: false, roll: false, crouch: 0, world: false }, nums: { most: Infinity },
    when: (b: Body) => !b.armed || !b.pad.down('jump') ? 'jump is not held' : b.flows && wallSoon(b) ? 'a wall is near' : b.flows && (b.around.landing()?.t ?? 9) < 0.45 /* else a press for the next jump that comes too early would open it */ ? 'the ground is near' : b.e.rooted > 0.3 ? 'he is held' : !(b.vel.y < 0.4 || b.e.skills.lift) ? 'still rising' : b.sailed < b.n.most ? undefined : 'the cloth has carried him long enough',
    begin: (b: Body) => { b.e.g.sfx?.('whoosh', { at: b.e, volume: 0.3 }); b.moved = true; const next = sails(b, 0); if (next !== undefined) b.becomes(next) },
    step: (b: Body) => { if (b.pad.waits('crouch')) { b.pad.eat('crouch'); return '' } b.sailed += STEP; return b.m.grounded || b.sailed > b.n.most ? '' : sails(b, STEP) },
    end: (b: Body) => { b.tell('glide', false); if (b.m.grounded && b.moved) b.tell('land', 2) }, look: { clip: 'glide', palm: 'bar' } },
  pole: later, bars: later, high_bar: later, climb: later, grip_slip: later,
}
