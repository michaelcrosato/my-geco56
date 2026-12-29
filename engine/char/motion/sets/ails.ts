// Asleep, down and waiting for help, scared out of his wits. What only weighs on whoever goes on with all he does, a poison, wine, a blow on the
// head, is no move: see ills.ts. Package 14.
import { t as text } from '../../../ui/lines'
import type { Body } from '../body'
import type { HeroJob, HeroMove, MoveSet } from '../move'

/** Nothing begins while he lies there. */
const HELD = { stick: false, world: false, jump: false, roll: false, dash: false, crouch: false, use: false, attack: false } as const
/** Any button gets him up, and is used up by that; so does the stick, pushed anew. */
const ANY = ['jump', 'roll', 'dash', 'crouch', 'use', 'attack'] as const
export const stirs = (b: Body) => { if (!b.steered) return false; for (const a of ANY) if (b.pad.waits(a)) { b.pad.eat(a); return true } return b.pad.push > 0.3 && b.pad.fresh }
/** Lies there until something gets him up: his own player, a blow, a friend. */
const lies = (say: string, down: number, more: Partial<HeroMove> & Pick<HeroMove, 'look'>): HeroMove => ({ of: 'go', like: 'stand', on: 'down', tall: 0.4, middle: [0.4, 0.12, down], say, beats: { down, rest: Infinity }, cut: { ...HELD, hit: 0 }, then: { time: 'comes_to', left: 'fall' },
  begin: (b: Body) => { b.body.side = 1 /* but for somebody who is laid down on his other side: see borne.ts */ }, end: (b: Body) => { if (!b.rider) b.e._woke?.() /* in somebody's arms he sleeps on */ }, step: (b: Body) => { b.glide(16); if (b.beat === 'rest' && stirs(b)) return 'comes_to' }, button: (b: Body) => b.beat === 'rest' ? text`Get up` /* button: somebody who sits or lies there, max 14 */ : undefined, ...more })

/** Lies over his legs and his hands, and is over after so many seconds. */
const ails = (say: string, seconds: number): HeroJob => ({ of: 'go', like: 'stand', say, legs: 1, beats: { on: seconds }, cut: { world: 0 }, look: {} })

export const ailing: MoveSet = {
  asleep: lies(text`Falls asleep where he stands, until he is woken: hero.do('asleep').`, 1.25, { look: { stance: 'asleep', side: 'foot', feet: 'free', face: 'asleep', join: 0.3 } }),
  downed: lies(text`Too hurt to stand: waits for a friend who helps him up. hero.do('downed').`, 0.9, { look: { stance: 'downed', side: 'foot', feet: 'free', face: 'pain', effort: 'uff', join: 0.25 } }),
  comes_to: { of: 'go', like: 'crouch', on: 'down', tall: 0.6, middle: [0.12, 0.45, 0.6], say: text`Asleep, or down: push the stick, or press a button.`, beats: { rise: 0.55, stand: 0.3 }, cut: { jump: 'stand', roll: 'stand', dash: 'stand', world: false, hit: 0 }, then: { left: 'fall' }, step: (b) => { b.glide(16) },
    look: { clip: 'get_up', cut: { rise: [0.3, 0.8], stand: [0.8, 1.15] }, feet: 'free', join: 0.3 } },
  cower: { of: 'go', like: 'crouch', say: text`Scared out of his wits: hero.do('cower').`, tall: 0.7, beats: { down: 0.28, rest: 2.2, up: 0.4 }, open: 'up', cut: { world: false, hit: 0 }, then: { left: 'fall' }, step: (b: Body) => { b.glide(24); if (b.beat === 'rest' && stirs(b)) return '' }, look: { stance: 'cowers', palm: 'loose', face: 'shock' } },
  // His way sways and all of him with it, whatever he does: see ills.ts. After a blow or a drink the game says e.afflict('dizzy').
  dizzy: ails(text`Everything turns round him: hero.do('dizzy').`, 5), drunk: ails(text`Too much wine: hero.do('drunk').`, 12), sick: ails(text`Bent over a stomach that aches: hero.do('sick').`, 6),
}
