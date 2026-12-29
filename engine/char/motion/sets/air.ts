// Down on the ground, and on heads. Package 5; row 14.
import { Vector3 } from 'three'
import type { Entity } from '../../../core/entity'
import { clamp, lerp, smooth } from '../../../core/math'
import { STEP } from '../../../core/time'
import { t as text } from '../../../ui/lines'
import { enjoys, push, sound } from '../airs'
import type { Body } from '../body'
import { gripOn } from '../knobs'
import { HELP } from '../law'
import type { HeroMove, MoveLook, MoveSet } from '../move'
import { wetSoon } from '../people'

const _a = new Vector3(), UP = { x: 0, y: 1, z: 0 }
/** Somebody under him that he may tread on. */
function headUnder(b: Body): any {
  const { e } = b, { pos: p, vel: v } = e; for (const o of e.g.entities as any[]) {
    if (o === e || o.parent || !o.alive || !(o.maxHp > 0) || o.safe > 0 || e.team && o.team === e.team || o.is('player') && !o.team || o.is('spiky')) continue
    // On a hard head he would stand at the end of this step. Whoever comes down on it with both feet sets out for it a little sooner, for where he will be then.
    const h = o.height ?? 1, r = (o.radius ?? 0.4) + b.r * 0.75, y = p.y - o.pos.y, t = b.flows ? Math.max(0, y - h) / -v.y : 0; if (y < h * 0.5 || (b.flows ? t > 4.5 * STEP : y > h + 0.12 - v.y / 60) || Math.hypot(o.pos.x - p.x - v.x * t, o.pos.z - p.z - v.z * t) > r) continue
    // But not of whoever stands below, under a roof or a floor.
    if (t) { const l = v.length(), on = b.around.cast(p.x, p.y + 0.1, p.z, v.x / l, v.y / l, v.z / l, l * t + 0.1, true); if (on && b.around.owner(on) !== o) continue }
    return o
  }
}
/** For whom and when it was looked for last: two moves ask one after the other. */ const sought = { by: undefined as Body | undefined, tick: -1, is: undefined as Entity | undefined }
function overHead(b: Body): string | undefined {
  if (b.vel.y >= -1) return 'he does not fall'; const { tick } = b.e.g.clock; if (!b.flows || sought.by !== b || sought.tick !== tick) { sought.by = b; sought.tick = tick; sought.is = headUnder(b) } b.found = sought.is; return b.found ? undefined : 'nobody is under his feet'
}
/** Whoever is on his way at a run and nearly down means the ground when he crouches: a slide there, or the next long leap. The faster he is, the sooner; out of a long leap nobody means to crash so late. That press waits for the ground. Without the stick he does mean to crash. */
function meansGround(b: Body): boolean {
  if (!b.flows || b.pad.willing || b.vel.y >= 0 || b.speed < 0.7 * b.run || b.pad.push < 0.3 || Math.abs(b.pad.turn) > 1.2) return false; const [run, sprint, long] = HELP.slides
  if ((b.around.landing()?.t ?? 9) > (b.body.name === 'long' ? long : lerp(run, sprint, clamp((b.speed - b.run) / (b.sprint - b.run))))) return false; b.pad.shuts('crouch'); b.pad.shuts('jump') /* and the leap that comes with it */; return true
}
/** Lying on the air, down onto what is before him. */
const HEADLONG: Partial<MoveLook> = { stance: 'dive', palm: 'flat', feet: 'free', tilt: (c, o) => { o.up = -0.68 * (1 - smooth(0, 0.19, c.landing?.t ?? 0)) } }
export const air: MoveSet = {
  pound: { of: 'pound', like: 'pound', on: 'air', say: text`[crouch] in the air.`, starts: { crouch: 'air' }, cut: { dash: false, jump: false, crouch: false, world: false }, beats: { turn: 0.2, down: Infinity }, nums: { harm: 20 },
    // Today letting go of the cloth takes a step of its own.
    when: (b: Body) => b.m.air <= 0.08 ? 'he has only just left the ground' : !b.flows && b.body.name === 'glide' && !b.pad.down('jump') ? 'he lets go of the cloth' : b.flows && wetSoon(b, 0.25) ? 'the water is near' : meansGround(b) ? 'the ground is near' : undefined, begin: (b: Body) => { b.e.skills.span = 0.2; b.e.skills.flips++; b.vel.x = b.vel.y = b.vel.z = 0; b.e.g.sfx?.('whoosh', { at: b.e, volume: 0.5 }) },
    step: (b: Body) => {
      const { e, m } = b, v = e.vel; if (b.t < 0.2) {
        // While he turns he may still think better of it. Later a press waits for the ground.
        if (b.flows && b.jumps > 0 && b.pad.waits('jump')) { b.pad.eat('jump'); return 'air_jump' }
        v.set(0, 1.2, 0); m.free = 0.03; b.shift(); return
      }
      v.x = v.z = 0; v.y = -30; m.free = 0; b.shift(); if (b.t > 3 || m.grounded || m.edge.y > 0 /* he slips off it */) return b.flows && m.grounded ? 'land_hard' : ''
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
    look: { effort: 'hup', face: 'effort', stance: 'pound', turn: { axis: 'x', rounds: 1, by: 1, on: true } } },
  pound_jump: { of: 'pound', like: 'jump', say: text`[jump] right after a pound.`, starts: { jump: 'ground' }, after: { pound: [0, 0.32] }, rise: 1.4, tap: true, air: 0.6, when: (b: Body) => b.e.jumpHeight > 0 ? undefined : 'he cannot jump', begin: (b: Body) => { b.jumps = b.e.jumps - 1; if (b.flows) { push(b, 1.6); sound(b, 'soar') } }, look: { effort: 'yah', face: enjoys, stance: 'soar', side: 'foot', turn: { axis: 'y', rounds: -1, from: 0.05, by: 0.57 } } },
  // He comes down on it with both feet, it gives way under them, and that throws him up: again and again he makes something else of it.
  tread: { of: 'stomp', like: 'fall', on: 'air', say: text`Fall on somebody's head. Hold [jump] to go higher.`, starts: { world: 'air' }, cut: { dash: 0, jump: false, roll: false, crouch: false, use: false, attack: false, world: false }, nums: { harm: 20 },
    when: (b: Body) => !b.flows ? 'he leaps off it at once' : overHead(b),
    begin: (b: Body) => {
      const o = b.host = b.found as Entity, v = b.vel, top = topOf(o), far = Math.max(0, b.pos.y - top) / -v.y, wide = 0.6 * ((o as any).radius ?? 0.4); b.mark = 0; b.stick = -v.y; b.brim = top; b.due = Math.max(1e-3, far); b.safe(0.2)
      // Where his middle will be then, but on the head: a foot to each side of that. Out of a dive his hands meet it, before his chest.
      const dives = b.body.take = isDive(b) ? 1 : 0, w = (dives ? 0.09 : 0.052) * b.h, on = dives * 0.2 * b.h; let x = b.pos.x + v.x * far + Math.sin(b.yaw) * on - o.pos.x, z = b.pos.z + v.z * far + Math.cos(b.yaw) * on - o.pos.z; const off = Math.hypot(x, z), k = off > wide ? wide / off : 1, c = Math.cos(b.yaw) * w, s = Math.sin(b.yaw) * w; x = x * k + o.pos.x; z = z * k + o.pos.z
      for (const i of [1, -1]) b.hold(i > 0 ? dives ? 'handL' : 'footL' : dives ? 'handR' : 'footR', gripOn(o, 'point', 'flat', _a.set(x + c * i, top, z - s * i), UP), Math.max(0.05, far) /* he may come over it from the side, with his feet drawn up */)
    },
    step: (b: Body) => {
      const o = b.host!, { pos: p, vel: v } = b, top = topOf(o), y = b.mark ? top : Math.max(top, p.y - b.stick * STEP); v.y = (y - p.y) / STEP; b.m.free = 0.03; b.shift(); b.brim = top; b.due = 1e-3
      if (b.mark) return b.t - b.mark >= 0.05 && b.t >= 0.08 ? 'stomp' : undefined; if (p.y <= top + 1e-3 || b.t > 0.1) { b.mark = b.t; b.jolt('land', 0.4, { x: v.x, y: b.stick, z: v.z }); treads(b, o) } else b.due = (p.y - top) / b.stick
    },
    look: { stance: 'treads', side: 'foot', palm: 'loose', also: [HEADLONG] } },
  stomp: { of: 'stomp', like: 'jump', say: text`Fall on somebody's head. Hold [jump] to go higher.`, starts: { world: 'air' }, air: 1, nums: { harm: 20 }, when: overHead,
    begin: (b: Body) => {
      const high = b.pad.down('jump') ? 1 : 0.55, { e } = b
      if (b.since('tread') > STEP) { b.becomes('tread'); return } e._fresh(); b.dashes = e.skills.dashes; b.sailed = 0; b.safe(0.12)
      // Who has met it with his hands turns over it.
      if (isDive(b)) { b.becomes('roll_out'); b.vel.y = b.m.rise(e.jumpHeight * high) } else { b.how = 'stomp'; b.leap(high) } b.tell('stomp', b.host)
    },
    // The first time as from the ground; then like a star, once round himself, and head over heels.
    look: { effort: 'hah', face: enjoys, stance: 'leap', instead: 'jump', by: 'rise', side: 'foot', hips: 'level', also: [{ stance: 'star', instead: undefined }, { stance: 'soar', instead: undefined, turn: { axis: 'y', rounds: -1, from: 0.03, by: 0.62 } }, { stance: 'flip', instead: undefined, turn: { axis: 'x', rounds: 1, from: 0.08, by: 0.84 } }] } },
}
/** Does he dive, or did he until he met that head? */
const isDive = (b: Body) => b.since('dive') < 0.18
/** How high the top of somebody's head is. */
const topOf = (o: Entity) => o.pos.y + ((o as any).height ?? 1)
/** What that does to him, and what is seen and heard of it. From head to head the sound climbs, until he stands again. */
function treads(b: Body, o: Entity) {
  const { e } = b, g = e.g; o.hurt(b.n.harm, { from: e, push: 1, kind: 'stomp' }); sound(b, 'bounce', 0.4, 1 + 0.12 * Math.min(b.trod++, 7)); g.fx?.('hit_blunt', _a.set(o.pos.x, topOf(o), o.pos.z), { scale: 0.8 }); g.hitstop?.(b.flows ? 0.03 : 0.05); e.player?.camera.shake(0.15)
}
/** By today's numbers he leaps off it from where he is, on the step on which it is under him. */
export const TODAY: Record<string, HeroMove | null> = {
  tread: null, stomp: { ...air.stomp as HeroMove, look: { stance: 'tread', instead: 'jump', by: 'rise', side: 'foot', hips: 'level' },
    begin: (b: Body) => {
      const { e } = b, o = b.found as Entity; e.pos.y = Math.max(e.pos.y, topOf(o)); treads(b, o); e._fresh(); b.dashes = e.skills.dashes; b.sailed = 0; b.how = 'stomp'; b.leap(b.pad.down('jump') ? 1 : 0.55); b.safe(0.12); b.tell('stomp', o)
    },
    // From one head to the next.
    step: (b: Body) => { if (b.vel.y < -1 && (b.found = headUnder(b))) return 'stomp'; b.fly(1) } },
}
