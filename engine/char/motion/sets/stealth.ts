// From behind and out of sight: somebody taken down before he knows of it, and an ear for what is behind a wall.
import { t as text } from '../../../ui/lines'
import type { Character } from '../../character'
import type { Body } from '../body'
import type { MoveSet } from '../move'
import { Flesh, leaves, on } from '../pairs'
import { BOTH, halves, sound } from './two'

export const stealth: MoveSet = {
  // His arm goes round the neck of the other one, who is held until he gives way, and let down to the ground without a sound. When it takes effect says ai/watch.ts.
  ...halves(text`[use] behind somebody who does not know that you are there.`, {
    takes_down: { hands: 2, open: 'up', look: { stance: 'takes_down', palm: 'fist', face: 'effort', feet: 'hold', join: 0.12 } },
    taken_down: { cut: { ...BOTH, hit: false, dash: false, jump: false, roll: false, crouch: false, use: false, attack: false }, look: { stance: 'taken_down', palm: 'loose', face: 'shock', feet: 'free', join: 0.1 } },
  }, { grab: 0.2, hold: 0.22, lower: 0.55, up: 0.3 }, (b, lead) => {
    const P = b.pair!, { way: w, lead: a, mate: m } = P; if (b.at('grab') && lead) w.set(Math.sin(m.yaw), 0, Math.cos(m.yaw)); if (!lead) { b.glide(60); return }
    // Close behind him by the time his arm is round him, wherever he came from; and from there with him.
    const d = 0.17 * (a.full + m.full) * 0.62, left = Math.max(0.05, 0.17 - b.t), x = m.pos.x - w.x * d - b.pos.x, z = m.pos.z - w.z * d - b.pos.z; b.vel.x = x / left; b.vel.z = z / left; if (b.beat !== 'grab') { b.vel.x = x * 12; b.vel.z = z * 12 } b.yaw = Math.atan2(w.x, w.z); b.glide(0)
    if (b.at('grab')) b.hold('handL', on(new Flesh(m.e, 'neck', { x: -0.3, y: 0, z: 1 }), 'fist'), 0.16); if (b.at('hold')) sound(b, 'whoosh', 0.2, 0.6); if (b.at('lower')) b.drop()
    if (b.at('up')) leaves(P)
  }),
  /** Still, his head turned, a hand behind his ear; at a wall that hand is on it. */
  listen: { of: 'go', like: 'stand', say: text`By name, hero.do('listen'): stands still and listens until you move.`, beats: { turns: 0.35, on: Infinity }, open: 'on', cut: { stick: 0, hit: 0 }, then: { left: 'fall' }, when: (b: Body) => b.e.blocking ? 'his guard is up' : undefined, begin: (b: Body) => { b.tell('listen', b.e as Character) }, step: (b) => b.glide(40), look: { stance: 'listens', side: 'wall', palm: 'flat', join: 0.25 } },
}
