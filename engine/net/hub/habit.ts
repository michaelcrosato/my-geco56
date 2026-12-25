// How somebody whom the game moves by itself answers to the stick, found out by watching: on every step their speed gains a share of the stick and loses a share of itself. Most code that
// moves things comes down to that, whether it sets a speed, leads it there, or pushes against a drag. With it the engine knows where a push will bring them, without running the game's code.
// Of a loose body it looks at what the code asks for; what the ground and others make of that is the business of ahead.ts.
import { Vector3 } from 'three'
import type { Entity } from '../../core/entity'
import { HZ, STEP } from '../../core/time'

const loose = (e: Entity) => e.body?.kind === 'dynamic'
export class Habit {
  /** Metres per second gained for a whole push, and the share that is lost. */ private gain = 0; private loss = 1
  /** How often that was right lately, 0 to 1. */ sure = 0
  /** Where they are and how fast as the world has it, their speed further on, and that which the game's code has just given to a loose body. */ private at?: Vector3; private readonly now = new Vector3(); private readonly then = new Vector3(); readonly asked = new Vector3()
  /** Sums over the last second or so: push by push, push by speed, speed by speed, gain by push, gain by speed. */ private s = [0, 0, 0, 0, 0]

  /** After a step of the world, made with that stick. */
  see(e: Entity, dir: Vector3) {
    const { now, s, at } = this, body = loose(e), v = body ? this.asked : now, bx = now.x, bz = now.z; if (body) now.copy(e.vel); else if (at) now.subVectors(e.pos, at).multiplyScalar(HZ); this.at = (at ?? new Vector3()).copy(e.pos); if (!at) return // the first look
    const ax = v.x - bx, az = v.z - bz, push = dir.x * dir.x + dir.z * dir.z, was = bx * bx + bz * bz; if (push < 0.01 && was < 0.01) return // nothing is learned from those who stand
    const miss = Math.hypot(ax - this.gain * dir.x + this.loss * bx, az - this.gain * dir.z + this.loss * bz), right = miss < 0.25 + Math.hypot(v.x, v.z) * 0.05; this.sure += (+right - this.sure) * 0.05; if (!right && this.sure > 0.5 && miss > 2) return // a blow is no habit
    const more = [push, dir.x * bx + dir.z * bz, was, ax * dir.x + az * dir.z, ax * bx + az * bz]; for (let i = 0; i < 5; i++) s[i] = s[i] * 0.985 + more[i]
    // The two numbers with which all of that is met best. Who has only gone one way so far, at one speed, has not told them apart yet.
    const [pp, pv, vv, gp, gv] = s, det = pp * vv - pv * pv; if (det > pp * vv * 0.002 + 1e-6) { this.gain = (gp * vv - gv * pv) / det; this.loss = Math.min(1, Math.max(0, (gp * pv - gv * pp) / det)) } else if (vv < 1e-3 && pp > 0.1) this.gain = gp / pp
  }
  /** From where the world has them. */ begin() { this.then.copy(this.now) }
  /** One step further, with that stick. A loose body only gets its speed: it still has to fall, to rub and to meet what is in its way. */
  go(e: Entity, dir: Vector3) { const v = loose(e) ? e.vel : this.then, keep = 1 - this.loss; v.x = v.x * keep + dir.x * this.gain; v.z = v.z * keep + dir.z * this.gain; if (v === this.then) { e.pos.x += v.x * STEP; e.pos.z += v.z * STEP } }
}
