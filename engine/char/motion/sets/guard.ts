// Out of the way of a blow, and back into his own. The guard itself is no move: [block] is held while he goes about (fights() in kit/combat.ts), and shows as fighting.ts has it.
import type { Entity } from '../../../core/entity'
import { t as text } from '../../../ui/lines'
import { sound } from '../airs'
import type { Body } from '../body'
import type { MoveSet } from '../move'

const guards = (b: Body) => !b.e.blocking ? 'his guard is down' : !b.flows ? 'he goes by other numbers' : undefined
/** Whoever is before him, within a few metres: he keeps his eyes on him while he steps aside. */
const facing = (b: Body) => { const e = b.e as { target?: Entity; watching?: unknown }; return e.target ?? (e.watching as Entity | undefined) }

export const guard: MoveSet = {
  /** One long step, his front to the other one all the way. */
  quick_step: { of: 'attack', like: 'dash', say: text`[dash] with your guard up: one quick step to where the stick points, or back.`, starts: { dash: 'ground' }, beats: { go: 0.2, up: 0.08 }, open: 'up', cut: { attack: 'up', roll: 'up', jump: 'up' }, nums: { speed: 7.6, safe: 0.17 }, then: { left: 'fall' },
    when: (b: Body) => guards(b) ?? (b.cool > 0 ? 'he has just dashed' : undefined),
    begin: (b: Body) => {
      const { way, push } = b.pad, back = push < 0.3, s = b.n.speed * b.run / 5.5, x = back ? -Math.sin(b.yaw) : way.x, z = back ? -Math.cos(b.yaw) : way.z; b.vel.x = x * s; b.vel.z = z * s; b.safe(b.n.safe); b.cool = 0.3
      const at = facing(b); if (at?.pos) b.e.face(at.pos); sound(b, 'dash', 0.35, 1.3); b.e.g.fx?.('step', b.pos, { amount: 1 })
    },
    step: (b) => b.glide(b.beat === 'go' ? 9 : 40), look: { stance: 'steps_aside', palm: 'bar', effort: 'hup' } },
  /** Back out of a blow from his hips up, under it, and up again. What follows at once is a thrust. */
  sway: { of: 'attack', like: 'stand', say: text`[roll] with your guard up and the stick at rest: lean out of a blow, and strike back at once.`, starts: { roll: 'ground' }, beats: { back: 0.13, under: 0.17, up: 0.12 }, open: 'up', cut: { attack: 'under', dash: 'up', roll: 'up' }, nums: { safe: 0.32 }, then: { left: 'fall' },
    when: (b: Body) => guards(b) ?? (b.pad.push > 0.3 ? 'the stick says where to: he rolls' : undefined), begin: (b: Body) => { b.safe(b.n.safe); sound(b, 'whoosh', 0.25, 1.4) }, step: (b) => b.glide(40), look: { stance: 'sways', palm: 'bar' } },
}
