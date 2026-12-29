// On a board, on skates, on a sledge (char/toys.ts): push off, roll, lean, brake, jump, and off again. Package 14.
import { STEP } from '../../../core/time'
import { t as text } from '../../../ui/lines'
import { toys as all, type Toy } from '../../toys'
import type { Body } from '../body'
import type { HeroJob, MoveSet } from '../move'
import { runOf, Work } from '../work'

export const toyOf = (b: Body, e = b.target) => all.get(b.e.g)?.find((t) => t.e === e)
export const riding: MoveSet = {
  ride: { of: 'go', like: 'stand', say: text`[use] beside a board, skates or a sledge.`, legs: 1, beats: { come: 1.4 }, cut: { world: 0, hit: 0, dash: 0, jump: 0, roll: 0, crouch: 0, use: 0, attack: 0, stick: 0 },
    when: (b: Body) => { const e = b.found instanceof Work ? b.found.e : b.target, t = toyOf(b, e); return !t?.n ? 'that is nothing to ride on' : t.rider ? 'somebody is on it' : b.on !== 'ground' ? 'he does not stand' : undefined },
    begin: (b: Body) => { const w = b.work = b.found instanceof Work ? b.found : new Work(b.target!, { how: 'touch', run: runOf(b, b.target!) }), p = w.e.pos; b.lead = { x: p.x, z: p.z, yaw: w.e.yaw, t: 1.3, sure: true } },
    step: (b: Body) => { const w = b.work!, t = toyOf(b, w.e); if (!t || t.rider || w.called) return ''; if (b.lead && Math.hypot(w.e.pos.x - b.pos.x, w.e.pos.z - b.pos.z) > 0.16 + 0.05 * b.speed) return; b.lead = undefined; t.takes(b); w.does(); return '' }, end: (b: Body) => { b.work = undefined; b.lead = undefined }, look: {} } as HeroJob,
  // Whenever he comes back to the ground with it under his feet he rolls on.
  rides: { of: 'go', like: 'run', say: text`On a board, on skates, on a sledge: push the stick to push off and to steer, pull it back to brake, [jump] to jump, [crouch] to go low, [use] to get off.`, starts: { world: 'ground' }, tall: 0.92, beats: { push: 0.55, roll: Infinity }, cut: { world: false, jump: 0, hit: 0, dash: false, roll: false, crouch: false, attack: 0 }, then: { left: 'fall' },
    when: (b: Body) => b.toy?.n ? undefined : 'he has nothing to ride on', begin: (b: Body) => { const { toy } = b; b.body.stretch = toy!.n!.every / 0.55; if (!toy!.slow) b.body.t = 9; b.stick = 0; b.dust = 0 },
    step: (b: Body) => {
      const t = b.toy; if (!t?.n) return ''; if (t.rolls(b)) { if ((b.dust -= STEP) < 0) { b.dust = 0.09; b.e.g.fx?.('step', b.pos, { amount: 0.7 }); b.e.g.sfx?.('skid', { at: b.e, volume: 0.12 }) } }
      // One foot after the other on skates, the same one on a board.
      const { every } = t.n; if (b.body.t > every * 1.04 && t.slow) { b.body.t = 0; b.steps++; if (t.kind === 'skates') b.stick = 1 - b.stick; scrape(b, t) } b.body.side = t.kind === 'skates' && b.stick ? 0 : 1
      // Straight into a wall: it stays there, and he does not.
      if (b.m.wall && b.met > 1.05 * b.run) { t.leaves(); return 'bonk' }
      if (b.steered && b.pad.waits('use') && !(b.e.player?.data as { $use?: unknown } | undefined)?.$use) { b.pad.eat('use'); return 'gets_off' }
    },
    look: { stance: 'rides', side: 'foot', palm: 'loose', feet: 'free', join: 0.22, about: 0 } },
  gets_off: { of: 'go', like: 'stand', say: text`Steps off what he rides on: [use], or hero.do('gets_off').`, beats: { off: 0.3 }, open: 'off', cut: { world: false }, when: (b: Body) => b.toy?.n ? undefined : 'he rides on nothing', begin: (b: Body) => { b.toy?.leaves() }, step: (b: Body) => { b.glide(14) }, look: {} },
}
/** A sole pushes off, wheels take it up. */
const scrape = (b: Body, t: Toy) => b.e.g.sfx?.({ volume: 0.22, layers: [{ wave: 'noise', seconds: 0.22, attack: 0.04, filter: 'band', cutoff: t.kind === 'sledge' ? 900 : 1700, cutoffTo: 600, q: 0.6, fade: 3, volume: 1 }] }, { at: b.e, vary: 0.1 })
