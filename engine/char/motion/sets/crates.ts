// Crates that he pushes with both hands, and pulls; sacks that he drags. Rows 33 of the plan. The crate goes by its own weight, straight along
// the side that he is at, and he goes with it: whatever stops it stops him.
import { Vector3 } from 'three'
import type { Entity } from '../../../core/entity'
import { clamp } from '../../../core/math'
import { STEP } from '../../../core/time'
import { t as text } from '../../../ui/lines'
import type { Body } from '../body'
import { asMade, lieOf } from '../knobs'
import type { Grip, MoveSet } from '../move'
import { FREE } from './go'

const _d = new Vector3(), _p = new Vector3()
/** What can be pushed about: loose, no ball, neither light enough to kick nor too heavy to move, in kilograms. Seconds that he leans on it before he takes hold; metres a second at which it goes, for each push; metres from his middle to it, in body heights, and as he pulls it. */
const WEIGHT = [9, 900], LEAN = 0.22, PACE = 1.4, ARM = 0.31, NEAR = 0.21, /** Seconds until his hands are on it: before that it does not move. */ REACH = 0.14, /** m/s with which he leans on what stands: more than its friction takes from it in a step. */ STRAIN = 0.35
const mass = (e: Entity) => e.body!.rb.mass()
export function crate(e: Entity | undefined): e is Entity { const c = e?.alive && !e.actor && e.body?.kind === 'dynamic' ? e.body.colliders[0] : undefined; return !!c && c.isEnabled() && c.shapeType() !== 0 /* a ball */ && mass(e!) > WEIGHT[0] && mass(e!) < WEIGHT[1] && lieOf(e!).level }
/** Which side of it he is at: writes the way in there to _d, and gives how far it is from his middle to that side. */
function side(b: Body, e: Entity): number {
  const { box: { min, max }, yaw: y } = lieOf(e), c = Math.cos(y), s = Math.sin(y), x = b.pos.x - e.pos.x, z = b.pos.z - e.pos.z, u = x * c - z * s, v = x * s + z * c, a = u < min.x ? min.x - u : u > max.x ? u - max.x : 0, d = v < min.z ? min.z - v : v > max.z ? v - max.z : 0
  if (a > d) { const k = u < min.x ? 1 : -1; _d.set(k * c, 0, -k * s); return a } const k = v < min.z ? 1 : -1; _d.set(k * s, 0, k * c); return d
}
/** Hands flat on it, before his shoulders; on what is low, and on what he pulls, over its upper edge. */
function lays(b: Body, e: Entity, pulls: boolean) {
  const { box, yaw: y } = lieOf(e), c = Math.cos(y), s = Math.sin(y), n = _d, lx = Math.round(n.x * c - n.z * s), lz = Math.round(n.x * s + n.z * c), top = e.pos.y + box.max.y - b.pos.y, high = Math.min(0.78 * b.shoulder, top - 0.1), edge = pulls ? top < 1.05 * b.shoulder : low(b, e)
  const at = (k: number): Grip => { _p.set(b.pos.x + n.z * 0.1 * k * b.h - e.pos.x, 0, b.pos.z - n.x * 0.1 * k * b.h - e.pos.z); const x = _p.x * c - _p.z * s, z = _p.x * s + _p.z * c; return asMade({ host: e, kind: 'point', palm: edge ? 'hook' : 'flat', at: { x: lx ? (lx > 0 ? box.min.x : box.max.x) : clamp(x, box.min.x + 0.07, box.max.x - 0.07), y: edge ? box.max.y - 0.03 : b.pos.y + high - e.pos.y, z: lz ? (lz > 0 ? box.min.z : box.max.z) : clamp(z, box.min.z + 0.07, box.max.z - 0.07) }, out: { x: -lx, y: edge ? 0.6 : 0, z: -lz }, along: { x: lz, y: 0, z: -lx } }) }
  b.hold('handL', at(1), REACH); b.hold('handR', at(-1), REACH)
}
/** Metres from his middle to it as he goes with it. */
const farOf = (b: Body) => b.body.name === 'pull' ? Math.max(NEAR * b.h, b.r + 0.015) : ARM * b.h
/** Seconds that his hands have had it, below 0 not yet. They reach for it as soon as he is near enough, and before they are there it does not move. */
function has(b: Body, e: Entity, gap: number) {
  const h = b.holds.handL; if (h) return (b.e.g.clock.tick - h.from) * STEP - REACH; if (gap < farOf(b) + 0.12) lays(b, e, b.body.name === 'pull'); return -REACH
}
/** One step with it: how much he pushes, 1 with all he has, below 0 he pulls. */
function shoves(b: Body, share: number): string | void {
  const e = b.host!, v = e.vel, gap = side(b, e), n = _d, m = mass(e), top = PACE * clamp(70 / m, 0.4, 1.25) * b.e.speed / 5.5 * (share < 0 ? 0.8 : 1); if (v.y < -1.5 || gap > Math.max((ARM + 0.3) * b.h, b.r + 0.8) || Math.abs(e.pos.y - b.pos.y) > 1.2 * b.h) return ''
  // How fast it really went: something may stand in its way. Then he only leans on it, just hard enough to get it going if that gives way.
  const went = clamp(((e.pos.x - b.hostAt.x) * n.x + (e.pos.z - b.hostAt.z) * n.z) / STEP, -4, 4), held = has(b, e, gap), on = held >= 0, want = on ? share * top : 0, now = b.mark + clamp(want - b.mark, -9 * STEP, 5 * STEP); b.hostAt.copy(e.pos); b.mark = Math.abs(went) < Math.abs(b.mark) * 0.5 ? Math.sign(now) * Math.min(Math.abs(now), Math.max(Math.abs(went), STRAIN)) : now
  v.x = n.x * now; v.z = n.z * now; e.body!.rb.wakeUp(); const quick = on ? 1.6 : 3, back = clamp((gap - farOf(b)) * (on ? 9 : 16), -quick, quick), go = went + back; b.vel.x = n.x * go; b.vel.z = n.z * go; b.face(n.x, n.z, 16); b.glide(0)
  if (Math.abs(went) > 0.25 && (b.dust -= STEP) < 0) { b.dust = 0.42; const g = b.e.g, { box } = lieOf(e); g.sfx?.('skid', { at: e, volume: 0.22, pitch: 0.42 + 0.08 * Math.abs(went) }); g.fx?.('step', [e.pos.x - n.x * box.max.x, e.pos.y + box.min.y, e.pos.z - n.z * box.max.z], { amount: 0.7 }) }
}
/** The stick, along the way into it. */
const along = (b: Body) => b.pad.push * (b.pad.way.x * _d.x + b.pad.way.z * _d.z)
const begins = (b: Body, e: Entity) => { b.host = e; b.hostAt.copy(e.pos); b.mark = b.stick = b.dust = 0; has(b, e, side(b, e)); b.jolt('press', 0.7); e.body!.rb.lockRotations(true, true) /* it slides, and does not topple */ }
const ends = (b: Body) => { b.leans = 0; if (b.host?.alive) b.host.body?.rb.lockRotations(false, true) }
/** A crate before him that his hands reach. */
export function before(b: Body): Entity | undefined {
  const p = b.pos, y = b.yaw; for (const k of [0.62, 0.24]) { const h = b.around.cast(p.x, p.y + k * b.shoulder, p.z, Math.sin(y), 0, Math.cos(y), b.r + 0.75, true), e = h ? b.around.owner(h) : undefined; if (crate(e)) return e } return undefined
}

/** Too low for flat hands: he takes it by its upper edge. */
const low = (b: Body, e: Entity) => e.pos.y + lieOf(e).box.max.y - b.pos.y < 0.55 * b.shoulder
const HOLDS = { of: 'hands', like: 'walk', hands: 2, cut: { ...FREE, world: false, use: false }, then: { left: 'fall' }, when: (b: Body) => { if (b.load) return 'his hands are full'; const e = b.target ?? before(b); b.found = e; return crate(e) ? undefined : 'there is no crate before him' }, end: ends,
  step: (b: Body) => {
    const e = b.host; if (!crate(e) || !b.pad.down('use') && b.t > 0.15) return ''; side(b, e); const k = clamp(along(b), -1, low(b, e) ? 0 : 1)
    // Whoever pushes takes his hands from the edge and leans into it.
    b.stick = k > 0.3 ? b.stick + STEP : 0; if (b.stick > 0.08) { b.found = e; return 'push' } return shoves(b, Math.min(k, 0))
  } } as const

export const crates: MoveSet = {
  push: { of: 'hands', like: 'walk', say: text`Run against a crate.`, starts: { world: 'ground' }, hands: 2, cut: { ...FREE, world: false, use: false }, then: { left: 'fall' },
    when: (b: Body) => {
      const e = b.flows ? b.m.loose : undefined; if (!crate(e) || b.load || b.work || b.pad.push < 0.5) { b.leans = 0; return 'he leans on no crate' } const gap = side(b, e); if (along(b) < 0.8 * b.pad.push || gap > b.r + 0.2 || low(b, e)) { b.leans = 0; return 'not straight at it' }
      b.found = e; return (b.leans += STEP) > LEAN ? undefined : 'he has not leant on it for long'
    },
    begin: (b: Body) => begins(b, b.found as Entity), end: ends,
    step: (b: Body) => { const e = b.host; if (!crate(e)) return ''; side(b, e); const k = along(b); b.stick = k < 0.3 ? b.stick + STEP : 0; if (b.stick <= 0.08) return shoves(b, Math.max(0, k)); if (!b.pad.down('use')) return ''; b.found = e; return 'pull' },
    look: { clip: 'push', by: 'way', palm: 'flat', feet: 'hold' } },
  // With the button held he has hold of it, and it comes along wherever he goes, forward and back. What is low he drags after him, bent over it.
  pull: { ...HOLDS, say: text`Hold [use] at a crate, and pull back.`, begin: (b: Body) => { if (low(b, b.found as Entity)) b.becomes('drag'); else begins(b, b.found as Entity) }, look: { clip: 'push', by: 'way', stance: 'hauls', palm: 'hook', feet: 'hold' } },
  drag: { ...HOLDS, say: text`Hold [use] at a sack, and go backwards.`, tall: 0.8, begin: (b: Body) => begins(b, b.found as Entity), look: { clip: 'crouch_walk', by: 'way', palm: 'hook', feet: 'hold' } },
}
