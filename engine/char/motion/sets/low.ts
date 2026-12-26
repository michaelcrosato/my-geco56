// Where it is low or narrow. The slide with today's numbers; package 8 goes on from here; rows 26 and 27.
import { clamp } from '../../../core/math'
import { STEP } from '../../../core/time'
import { t as text } from '../../../ui/lines'
import type { Body } from '../body'
import { DRIVE } from '../drive'
import { later, type HeroMove, type MoveSet } from '../move'

export const low: MoveSet = {
  slide: { of: 'slide', like: 'slide', say: text`Run, and hold [crouch].`, starts: { crouch: 'ground' }, cut: { dash: 0, jump: 0, roll: false, crouch: false, world: false }, tall: 0.52, nums: { grip: 6.5 },
    when: (b: Body) => b.speed <= b.e.speed * 0.7 ? 'too slow for it' : b.plane && b.m.ground?.data.through !== undefined && !b.e.g.inputs.index.has('crouch') ? 'down means through here' : undefined,
    begin: (b: Body) => { const e = b.e, s = b.speed, k = Math.max(s, Math.min(s * 1.45, e.sprintSpeed * (b.flows ? DRIVE.cap[0] : 1.25))) / s; e.vel.x *= k; e.vel.z *= k; e.g.sfx?.('skid', { at: e, volume: 0.3 }) },
    step: (b: Body) => {
      const { e, m } = b, v = e.vel; b.duck(0.52); const roof = b.around.low(), s = b.speed, hill = (m.normal.x * v.x + m.normal.z * v.z) / Math.max(s, 0.1), k = clamp(s + (hill * 24 - b.n.grip) * STEP, 0, e.sprintSpeed * 1.7); if (s > 0.01) { v.x *= k / s; v.z *= k / s }
      if (roof && s < 3 && (s > 0.1 || e.wish.lengthSq() > 0.1)) { const x = s > 0.1 ? v.x / s : Math.sin(e.yaw), z = s > 0.1 ? v.z / s : Math.cos(e.yaw); v.x = x * 3; v.z = z * 3 }
      if (!m.grounded) m.fall(STEP); b.shift(); if (e.g.clock.tick % 5 === 0 && m.grounded) e.g.fx?.('step', e.pos, { amount: 0.7 })
      if (!roof && (k < e.walkSpeed * 1.1 || b.t > 0.75 && hill < 0.1 || !b.pad.down('crouch') && b.t > 0.18 || m.air > 0.12)) { if (!b.flows) b.stand(); return '' }
    },
    look: { clip: 'slide_loop', feet: 'free' } },
  squeeze: later, sidle: later,
}
/** Out of a slide on into a long jump: what a jump is there for whoever has no tricks, and where today's numbers rule. */
export const LEAP: HeroMove = { of: 'slide', like: 'jump', say: text`[jump] while he slides.`, starts: { jump: 'ground' }, tap: true, air: 1, when: (b: Body) => b.body.name !== 'slide' ? 'he does not slide' : b.around.low() ? 'there is something above him' : undefined,
  begin: (b: Body) => { const e = b.e, x = e.vel.x, z = e.vel.z, k = Math.max(1, Math.min(1.35, b.speed / e.speed)); b.stand(); b.how = 'slide'; b.leap(0.9); e.vel.x = x * k; e.vel.z = z * k; b.lock = 0.35 }, look: { clip: 'jump_run', by: 'rise', side: 'foot', hips: 'level' } }
