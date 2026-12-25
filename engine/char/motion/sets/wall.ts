// Down walls, off them, along them and up them. Today's two with today's numbers; package 6 goes on from here; rows 15 and 20.
import { yawOf } from '../../../core/math'
import { STEP } from '../../../core/time'
import { t as text } from '../../../ui/lines'
import { Vector3 } from 'three'
import type { Body } from '../body'
import { HELP } from '../law'
import { later, type MoveSet } from '../move'

const _a = new Vector3(), TWO = [1, -1]
/** Is there a wall to jump off beside him? One that he has just left counts for a moment. Its direction goes to b.out. */
function wallBeside(b: Body): boolean {
  const e = b.e, k = b.plane, w = e.wish; if (e.g.time - b.besideAt < HELP.wall[1]) { b.out.copy(b.beside); return true }
  const y = e.pos.y + b.h * 0.45, r = b.r + 0.22, some = w.lengthSq() > 0.1
  for (const s of TWO) {
    const x = k === 'z' ? 0 : k ? s : some ? w.x * s : Math.sin(e.yaw), z = k === 'z' ? s : k ? 0 : some ? w.z * s : Math.cos(e.yaw), l = Math.hypot(x, z), h = b.around.cast(e.pos.x, y, e.pos.z, x / l, 0, z / l, r)
    if (h && Math.abs(h.normal.y) < 0.3) { b.out.set(h.normal.x, 0, h.normal.z).normalize(); return true } if (!k && !some) return false
  } return false
}
/** Is he about to touch a wall that he can kick off? A press waits for it. */
export function wallSoon(b: Body) { const [early] = HELP.wall; if (!b.e.skills.wall || b.pad.since('jump') > early - STEP) return false; const w = b.around.ahead(early); return !!w && w.gap < b.r + 0.22 + b.speed * early && w.top > b.h * 0.8 }
/** Off the wall that b.out points away from. The same one again throws him only half as high. */
export function kick(b: Body) {
  const e = b.e, n = b.out, again = b.same.dot(n) > 0.9; b.same.copy(n); e._fresh(); b.dashes = e.skills.dashes; b.sailed = 0
  b.how = 'wall'; b.leap(again ? 0.5 : 0.95); const v = Math.max(6, e.speed * 1.12); e.vel.x = n.x * v; e.vel.z = n.z * v; if (!e.strafe) e.yaw = yawOf(n.x, n.z); b.lock = 0.25; b.again = 0.1; b.besideAt = -9
  e.g.fx?.('step', _a.set(e.pos.x - n.x * b.r, e.pos.y + b.h * 0.2, e.pos.z - n.z * b.r), { amount: 1.5 })
}
export const wall: MoveSet = {
  wall_slide: { of: 'wall', like: 'wall', on: 'air', say: text`Push into a wall while you fall.`, hands: 1, starts: { world: 'air' }, cut: { dash: 0, jump: 0, roll: false, crouch: false, world: false },
    when: (b: Body) => {
      const m = b.m, n = m.wallNormal, e = b.e, a = b.around, p = e.pos, r = b.r + 0.25; if (b.again > 0 || !m.wall || e.wish.dot(n) >= -0.3) return 'he does not push into a wall'; if (b.vel.y >= 0.5 || m.air <= 0.12) return 'he does not fall yet'
      const h = a.cast(p.x, p.y + b.h * 0.75, p.z, -n.x, 0, -n.z, r), l = a.cast(p.x, p.y + b.h * 0.25, p.z, -n.x, 0, -n.z, r); return !h || !l ? 'the wall is too small' : a.owner(h)?.is('slippery') ? 'the wall is slippery' : undefined
    },
    begin: (b: Body) => { b.out.copy(b.m.wallNormal); b.beside.copy(b.out); b.stick = 0; b.armed = false; b.vel.y = Math.max(b.vel.y, -4); b.moved = true },
    step: (b: Body) => {
      const { e, m, out: n } = b, v = e.vel, p = e.pos, h = b.around.cast(p.x, p.y + b.h * 0.5, p.z, -n.x, 0, -n.z, b.r + 0.3); b.stick = e.wish.dot(n) < -0.2 ? 0 : b.stick + STEP
      if (b.pad.waits('crouch')) { b.pad.eat('crouch'); b.again = 0.3; return '' }
      if (!h || b.stick > 0.14 || m.grounded) { b.besideAt = e.g.time; b.beside.copy(n); return '' } if (e.skills.ledge && b.again <= 0 && v.y <= 2 && b.around.lip()) return 'hang'
      n.set(h.normal.x, 0, h.normal.z).normalize(); const top = b.pad.y < -0.5 ? 8 : 2.7; v.x = -n.x * 1.5; v.z = -n.z * 1.5; v.y = v.y > 0 ? v.y - e.g.physics.gravity * m.heavy * STEP : Math.max(-top, v.y - 14 * STEP); if (v.y < -top) v.y = Math.min(-top, v.y + 60 * STEP)
      e.skills.rate = -v.y; m.free = 0; b.shift(); b.face(-n.x, -n.z); if ((b.dust -= STEP) < 0 && v.y < -1) { b.dust = 0.1; e.g.fx?.('step', _a.set(p.x - n.x * b.r, p.y + b.h * 0.75, p.z - n.z * b.r), { amount: 0.5, scale: 0.6 }) } b.beside.copy(n); b.besideAt = e.g.time
    },
    look: { stance: 'wall_slide', side: 'wall', palm: 'flat' } },
  wall_kick: { of: 'wall', like: 'jump', say: text`[jump] at a wall.`, starts: { jump: 'air' }, tap: true, air: 1, when: (b: Body) => b.again > 0 || b.m.air <= 0.1 ? 'he has only just left the ground' : wallBeside(b) ? undefined : 'no wall within reach', begin: kick, look: { clip: 'jump', by: 'rise', side: 'wall', hips: 'level' } },
  wall_run: later, two_steps: later,
}
