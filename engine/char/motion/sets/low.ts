// Where it is low or narrow. The slide with today's numbers; package 8 goes on from here; rows 26 and 27.
import { Vector3 } from 'three'
import { clamp, yawOf } from '../../../core/math'
import { STEP } from '../../../core/time'
import { t as text } from '../../../ui/lines'
import type { Body } from '../body'
import { DRIVE } from '../drive'
import { wayOn } from '../knobs'
import { later, type HeroMove, type MoveSet, type V3 } from '../move'
import { scuff } from '../small'

export const low: MoveSet = {
  slide: { of: 'slide', like: 'slide', say: text`Run, and hold [crouch].`, starts: { crouch: 'ground' }, cut: { dash: 0, jump: 0, roll: false, crouch: false, world: false }, tall: 0.52, nums: { grip: 6.5 },
    when: (b: Body) => b.speed <= b.e.speed * 0.7 ? 'too slow for it' : b.plane && b.m.ground?.data.through !== undefined && !b.e.g.inputs.index.has('crouch') ? 'down means through here' : b.flows && b.flight.rise > 0 && b.flight.since < 0.6 ? 'he is on his way up stairs' : undefined,
    begin: (b: Body) => { const e = b.e, s = b.speed, k = Math.max(s, Math.min(s * 1.45, e.sprintSpeed * (b.flows ? DRIVE.cap[0] : 1.25))) / s; e.vel.x *= k; e.vel.z *= k; scuff(b, 0.8, true) },
    step: (b: Body) => {
      const { e, m } = b, v = e.vel; b.duck(0.52); const roof = b.around.low(), s = b.speed, hill = (m.normal.x * v.x + m.normal.z * v.z) / Math.max(s, 0.1), k = clamp(s + (hill * 24 - b.n.grip * (b.linked > 0 ? DRIVE.links[2] : 1)) * STEP, 0, e.sprintSpeed * 1.7); if (s > 0.01) { v.x *= k / s; v.z *= k / s }
      if (roof && s < 3 && (s > 0.1 || e.wish.lengthSq() > 0.1)) { const x = s > 0.1 ? v.x / s : Math.sin(e.yaw), z = s > 0.1 ? v.z / s : Math.cos(e.yaw); v.x = x * 3; v.z = z * 3 }
      if (!m.grounded) m.fall(STEP); const { y } = e.pos, slope = hill * k / Math.max(0.3, m.normal.y) * STEP; b.shift(); if (e.g.clock.tick % 5 === 0 && m.grounded) e.g.fx?.('step', e.pos, { amount: 0.7 })
      // Nobody slides up stairs or onto a kerb: there he is on his feet again, with the speed he has, and the crouch that he still holds has had its slide.
      if (b.flows && !roof && m.grounded && (e.pos.y - y + slope > 0.06 || b.around.steps(0.04))) { b.spent = true; e.crouching = false; return '' }
      if (!roof && (k < e.walkSpeed * 1.1 || b.t > 0.75 && hill < 0.1 || !b.pad.down('crouch') && b.t > 0.18 || m.air > 0.12)) { if (!b.flows) b.stand(); return '' }
    },
    // Down on his seat at once, then it hardly goes on: the recording waits for him.
    look: { clip: 'slide', cut: [0.02, 0.9], by: (c) => { const t = c.body.t; return t < 0.16 ? 0.36 * t / 0.16 : 1 - 0.64 * Math.exp(-1.6 * (t - 0.16)) }, side: 'foot', feet: 'free' } },
  // Sideways between two walls: the stick takes him on and back again, and at either end he is himself.
  squeeze: { of: 'low', like: 'walk', say: text`Push into a gap that is too narrow for your shoulders.`, starts: { world: 'ground' }, tall: 1, hands: 2, stride: 0.27, nums: { pace: 1.5 }, cut: { dash: false, jump: false, roll: false, crouch: false, world: false }, then: { left: 'fall' },
    when: (b: Body) => {
      if (b.plane) return 'seen from the side there is no way round'; if (b.pad.push < 0.3 || !b.m.wall || b.speed > 0.4 * b.e.speed) return 'nothing is in his way'; if (b.since('squeeze') < 0.4) return 'he has just come out'; b.span = b.around.slot(b.pad.way, _a, b.to); return b.span ? undefined : 'there is no gap'
    },
    begin: (b: Body) => { b.along.copy(_a); b.thin(b.span / 2 - 0.03); if (!b.e.strafe) b.yaw = yawOf(_a.x, _a.z) + (b.phase < 0.5 ? -1 : 1) * Math.PI / 2; b.grip = undefined; b.mark = 0 },
    step: (b: Body) => {
      const { along: d, vel: v, pos: p, pad } = b, y = p.y + 0.55 * b.h, x = d.z, z = -d.x, L = b.around.cast(p.x, y, p.z, x, 0, z, 0.9), l = L?.timeOfImpact ?? 9; if (L) b.out.set(L.normal.x, 0, L.normal.z).normalize(); const R = b.around.cast(p.x, y, p.z, -x, 0, -z, 0.9), r = R?.timeOfImpact ?? 9, wide = l + r, a = (pad.way.x * d.x + pad.way.z * d.z) * pad.push; let on = Math.abs(a) > 0.15 ? a * b.n.pace * b.e.speed / 5.5 : 0, off = 0
      const need = b.broad + 0.05, out = !!b.mark && wide > 2 * b.broad + 0.02
      // Out of the gap, but another wall is right before him: he backs off it, for his shoulders need that much room before he can turn.
      if (out) { const F = b.around.cast(p.x, y, p.z, d.x, 0, d.z, need)?.timeOfImpact, K = b.around.cast(p.x, y, p.z, -d.x, 0, -d.z, need)?.timeOfImpact; if (F !== undefined) { on = Math.min(on, 0); off = F - need } else if (K !== undefined) { on = Math.max(on, 0); off = need - K } }
      // Room for his shoulders again: he turns into the way he goes. Else he follows the wall, in the middle of the gap.
      if (wide > 2 * b.broad + 0.02 && (b.mark /* he has been in there */ || on <= 0 || b.t > 0.8) && b.around.wide(b.broad)) { if (on && !b.e.strafe) b.yaw = yawOf(d.x * on, d.z * on); return 'go' }
      if (wide < 2 * b.broad + 0.3) { b.mark = 1; b.thin(wide / 2 - 0.03); const s = Math.sign(-b.out.z * d.x + b.out.x * d.z) || 1; d.x += (-b.out.z * s - d.x) * 0.2; d.z += (b.out.x * s - d.z) * 0.2; d.normalize() } const c = wide < 9 ? (l - r) / 2 : out ? l < need ? l - need : r < need ? need - r : 0 : (b.to.x - p.x) * x + (b.to.z - p.z) * z, back = on + off * 9
      v.x = d.x * back + x * c * 9; v.z = d.z * back + z * c * 9; b.shift()
      // Reach towards the wall in front of the chest, even before both sides of the gap are within reach.
      const left = Math.sin(b.yaw) * x + Math.cos(b.yaw) * z > 0, wall = left ? L : R, face = _a.set(wall?.normal.x ?? 0, 0, wall?.normal.z ?? 0)
      if (face.lengthSq() < 0.01) face.set(left ? -x : x, 0, left ? -z : z)
      b.host = wall ? b.around.owner(wall) : undefined
      feels(b, wide < 9 ? (left ? l : r) - Math.abs(c) : 0.3, 0.7, 0.13, face.normalize())
    },
    look: { face: 'effort', stance: 'squeeze', palm: 'flat', feet: 'free', join: 0.22 } },
  // With his back to the wall along a ledge on which nobody can walk. Pull away from the wall and he steps off it.
  sidle: { of: 'low', like: 'walk', say: text`Along a wall, over a drop, where the ground is too narrow to walk on. [jump], or pull away from the wall, and you are off it.`, starts: { world: 'ground' }, tall: 1, hands: 2, stride: 0.27, nums: { pace: 1.35, wide: 0.5 }, cut: { dash: 0, jump: 0, crouch: 0, roll: false, world: false }, then: { left: 'fall' },
    when: (b: Body) => { if (b.plane) return 'seen from the side there is no way round'; if (b.since('sidle') < 0.5) return 'he has just left it'; const w = b.around.shelf(b.n.wide); return !w ? 'the ground is wide enough' : off(b, w.out) > 0.4 ? 'the stick points away from the wall' : undefined },
    begin: (b: Body) => { const { out } = b.around.shelf(b.n.wide)!, v = b.vel; b.out.set(out.x, 0, out.z); const s = Math.sign(v.x * out.z - v.z * out.x) || 1; b.along.set(out.z * s, 0, -out.x * s); b.thin(0.085 * b.h); if (!b.e.strafe) b.yaw = yawOf(out.x, out.z); b.stick = 0 },
    step: (b: Body) => {
      const { vel: v, pos: p, pad, out: n } = b, w = b.around.shelf(b.n.wide + 0.14); if (!w && b.around.wide(b.broad)) return 'go'; if (w) n.set(w.out.x, 0, w.out.z); b.stick = off(b, n) > 0.55 ? b.stick + STEP : 0; if (b.stick > 0.2) { v.x = n.x * 1.6; v.z = n.z * 1.6; return 'go' }
      const x = n.z, z = -n.x, a = (pad.way.x * x + pad.way.z * z) * pad.push, s = Math.sign(a) || 1, on = Math.abs(a) > 0.15 && b.around.below(x * s * 0.22, z * s * 0.22) < 0.45 ? a * b.n.pace * b.e.speed / 5.5 : 0; if (on) b.along.set(x * s, 0, z * s)
      const h = b.around.cast(p.x, p.y + 0.5 * b.h, p.z, -n.x, 0, -n.z, 0.8), gap = h ? h.timeOfImpact : 0.3, to = w ? Math.min(0.1 * b.h, w.room / 2) : b.broad + 0.05 /* there is room again: off the wall */; b.host = h ? b.around.owner(h) : undefined; v.x = x * on + n.x * (to - gap) * 8; v.z = z * on + n.z * (to - gap) * 8; if (!b.e.strafe) b.yaw = yawOf(n.x, n.z); b.shift(); feels(b, gap, 0.6, 0.3)
    },
    look: { face: 'stern', stance: 'sidle', palm: 'flat', feet: 'free', join: 0.22 } },
}
const _a = new Vector3()
/** How far the stick points away from a wall: 1 is straight away. */
const off = (b: Body, out: V3) => (b.pad.way.x * out.x + b.pad.way.z * out.z) * b.pad.push
/** Both palms lie on the wall that is so far off, and go along with him: so high, in heights of his, so many metres out from his shoulders, and there after so many seconds. */
export function feels(b: Body, gap: number, high: number, out: number, face: V3 = b.out, seconds = 0.22) {
  let g = b.grip; if (!g || g.host !== b.host || g.kind !== 'plane') b.grip = g = { host: b.host, kind: 'plane', palm: 'flat', at: { x: 0, y: 0, z: 0 }, out: { x: 0, y: 0, z: 0 } }
  g.at.x = gap; g.at.y = high * b.h; g.at.z = out; wayOn(b.host, face, g.out); if (b.holds.handL?.grip !== g) b.hold('hands', g, seconds)
}
/** Out of a slide on into a long jump: what a jump is there for whoever has no tricks, and where today's numbers rule. */
export const LEAP: HeroMove = { of: 'slide', like: 'jump', say: text`[jump] while he slides.`, starts: { jump: 'ground' }, tap: true, air: 1, when: (b: Body) => b.body.name !== 'slide' ? 'he does not slide' : b.around.low() ? 'there is something above him' : undefined,
  begin: (b: Body) => { const e = b.e, x = e.vel.x, z = e.vel.z, k = Math.max(1, Math.min(1.35, b.speed / e.speed)); b.stand(); b.how = 'slide'; b.leap(0.9); e.vel.x = x * k; e.vel.z = z * k; b.lock = 0.35 }, look: { clip: 'jump_run', by: 'rise', side: 'foot', hips: 'level' } }
