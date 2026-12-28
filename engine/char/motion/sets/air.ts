// Down on the ground, and on heads. Package 5; row 14.
import { Vector3 } from 'three'
import { clamp, lerp } from '../../../core/math'
import { t as text } from '../../../ui/lines'
import { push, sound } from '../airs'
import type { Body } from '../body'
import { HELP } from '../law'
import type { MoveSet } from '../move'

const _a = new Vector3()
/** Somebody under his feet that he may tread on. */
function headUnder(b: Body): any {
  const e = b.e; for (const o of e.g.entities as any[]) {
    if (o === e || o.parent || !o.alive || !(o.maxHp > 0) || o.safe > 0 || e.team && o.team === e.team || o.is('player') && !o.team || o.is('spiky')) continue
    const h = o.height ?? 1, r = (o.radius ?? 0.4) + b.r * 0.75, y = e.pos.y - o.pos.y; if (y < h * 0.5 || y > h + Math.max(0.12 - e.vel.y / 60, b.flows ? 0.06 - e.vel.y / 30 : 0) /* on a hard head he would stand at the end of this step */ || Math.hypot(o.pos.x - e.pos.x, o.pos.z - e.pos.z) > r) continue
    return o
  }
}
/** Whoever is on his way at a run and nearly down means the ground when he crouches: a slide there, or the next long leap. The faster he is, the sooner; out of a long leap nobody means to crash so late. That press waits for the ground. Without the stick he does mean to crash. */
function meansGround(b: Body): boolean {
  if (!b.flows || b.pad.willing || b.vel.y >= 0 || b.speed < 0.7 * b.run || b.pad.push < 0.3 || Math.abs(b.pad.turn) > 1.2) return false; const [run, sprint, long] = HELP.slides
  if ((b.around.landing()?.t ?? 9) > (b.body.name === 'long' ? long : lerp(run, sprint, clamp((b.speed - b.run) / (b.sprint - b.run))))) return false; b.pad.shuts('crouch'); b.pad.shuts('jump') /* and the leap that comes with it */; return true
}
export const air: MoveSet = {
  pound: { of: 'pound', like: 'pound', on: 'air', say: text`[crouch] in the air.`, starts: { crouch: 'air' }, cut: { dash: false, jump: false, crouch: false, world: false }, beats: { turn: 0.2, down: Infinity }, nums: { harm: 20 },
    // Today letting go of the cloth takes a step of its own.
    when: (b: Body) => b.m.air <= 0.08 ? 'he has only just left the ground' : !b.flows && b.body.name === 'glide' && !b.pad.down('jump') ? 'he lets go of the cloth' : meansGround(b) ? 'the ground is near' : undefined, begin: (b: Body) => { b.e.skills.span = 0.2; b.e.skills.flips++; b.vel.x = b.vel.y = b.vel.z = 0; b.e.g.sfx?.('whoosh', { at: b.e, volume: 0.5 }) },
    step: (b: Body) => {
      const { e, m } = b, v = e.vel; if (b.t < 0.2) {
        // While he turns he may still think better of it. Later a press waits for the ground.
        if (b.flows && b.jumps > 0 && b.pad.waits('jump')) { b.pad.eat('jump'); return 'air_jump' }
        v.set(0, 1.2, 0); m.free = 0.03; b.shift(); return
      }
      v.x = v.z = 0; v.y = -30; m.free = 0; b.shift(); if (b.t > 3 || m.grounded) return b.flows && m.grounded ? 'land_hard' : ''
    },
    end: (b: Body) => {
      const { e, m } = b, g = e.g; if (!m.grounded || !b.moved) return; const r = 2.6 * Math.max(1, b.h / 1.6), harm = b.n.harm, on = m.ground; if (!b.flows) e.rooted = Math.max(e.rooted, 0.16); b.tell('land', 30); on?.emit('pounded', e); 
      // The ground stops the body a little before the picture gets there. Scatter the stones on contact.
      if (g.fx) {
        const at = e.pos.clone(), delay = Math.min(0.04, (e._p0.y - at.y) / 30)
        const strike = () => g.fx('slam', at, { scale: 0.7, sfx: false })
        if (delay > 0) g.clock.after(delay, strike)
        else strike()
      }
      g.sfx?.('impact_stone', { at: e, volume: 0.8 }); e.player?.camera.shake(0.45); e.player?.input.rumble(0.8, 0.15)
      if (harm) for (const o of [...g.entities]) if (o !== e && o.alive && o.maxHp > 0 && !o.parent && !(e.team && o.team === e.team) && !(o.is('player') && !o.team) && Math.abs(o.pos.y - e.pos.y) < 1.2 && e.dist(o) < r + ((o as any).radius ?? 0.4)) o.hurt(harm, { from: e, push: 6, lift: 5, kind: 'pound' })
      b.ways.slam?.(b)
    },
    look: { stance: 'pound', turn: { axis: 'x', rounds: 1, by: 1 } } },
  pound_jump: { of: 'pound', like: 'jump', say: text`[jump] right after a pound.`, starts: { jump: 'ground' }, after: { pound: [0, 0.32] }, rise: 1.4, tap: true, air: 0.6, when: (b: Body) => b.e.jumpHeight > 0 ? undefined : 'he cannot jump', begin: (b: Body) => { b.jumps = b.e.jumps - 1; if (b.flows) { push(b, 1.6); sound(b, 'soar') } }, look: { stance: 'soar', side: 'foot', turn: { axis: 'y', rounds: -1, from: 0.05, by: 0.57 } } },
  stomp: { of: 'stomp', like: 'jump', say: text`Fall on somebody's head. Hold [jump] to go higher.`, starts: { world: 'air' }, air: 1, nums: { harm: 20 },
    when: (b: Body) => { if (b.vel.y >= -1) return 'he does not fall'; b.found = headUnder(b); return b.found ? undefined : 'nobody is under his feet' },
    begin: (b: Body) => {
      const e = b.e, g = e.g as any, o = b.found as any, h = o.height ?? 1; e.pos.y = Math.max(e.pos.y, o.pos.y + h); o.hurt(b.n.harm, { from: e, push: 1, kind: 'stomp' }); e._fresh(); b.dashes = e.skills.dashes; b.sailed = 0; b.how = 'stomp'; b.leap(b.pad.down('jump') ? 1 : 0.55); b.safe(0.12)
      // From head to head the sound climbs, until he stands again.
      sound(b, 'bounce', 0.4, 1 + 0.12 * Math.min(b.trod++, 7)); g.fx?.('hit_blunt', _a.set(o.pos.x, o.pos.y + h, o.pos.z), { scale: 0.8 }); g.hitstop?.(0.05); e.player?.camera.shake(0.15); e.emit('stomp', o)
    },
    // From one head to the next.
    step: (b: Body) => { if (b.vel.y < -1 && (b.found = headUnder(b))) return 'stomp'; b.fly(1) },
    look: { stance: 'tread', instead: 'jump', by: 'rise', side: 'foot', hips: 'level' } },
}
