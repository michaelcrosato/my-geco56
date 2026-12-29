// Blows with something in his hand. When one lands, and what it does, says whoever strikes it (strike() in kit/combat.ts); these are the moves that show it.
// Those with a start of their own are what [attack] makes of a sprint, a dash, a slide or a leap: their numbers are those of a strike, tuned as any others.
import type { Entity } from '../../../core/entity'
import { t as text } from '../../../ui/lines'
import type { Character } from '../../character'
import type { Body } from '../body'
import type { HeroJob, HeroMove, MoveLook, MoveSet } from '../move'
import type { Stroke } from '../strokes'

/** Nothing cuts in before he may do something else; whoever holds the stick then walks out of it. Once it has landed, a roll, a dash or a leap does. */
const WHOLE = { world: 'back', jump: 'after', roll: 'after', dash: 'after', crouch: 'back', use: 'back', attack: 'back', stick: 'back' } as const
/** A blow by its look. He draws back, strikes, lets it go through, and stands again: the seconds of that come with the blow (Stroke). */
export const blow = (say: string, strikes: readonly [aside: number, up: number], look: MoveLook, more: Partial<HeroMove> = {}): HeroMove => ({
  of: 'attack', like: 'stand', say, beats: { wind: 0.15, swing: 0.07, after: 0.26, back: 0.48 }, open: 'back', cut: WHOLE, then: { left: 'fall' },
  begin: (b: Body) => { const s = b.stroke = b.found as Stroke, snap = Math.min(0.08, 0.4 * s.lands); b.now.times = [s.lands - snap, s.lands, s.free, b.now === b.body ? Math.max(s.free + 0.05, s.ends) : s.free + 0.12] },
  step: (b: Body) => { if (b.now === b.body) b.go() }, end: (b: Body) => { b.stroke = undefined }, ...more, look: { palm: 'clip', face: 'effort', ...look, strikes } })

/** Somebody before him who cannot lift a hand: he has just been parried, or his guard is broken. */
function dazed(b: Body): Entity | undefined {
  const { e } = b, { time } = e.g, c = e as Character, s = Math.sin(b.yaw), k = Math.cos(b.yaw)
  for (const o of e.g.entities as (Entity & Partial<Character>)[]) { const T = o._fightT; if (!T || o === e || !o.alive || T.next - time < 0.3 || !((o.rooted ?? 0) > 0.3) || T.stroke && T.stroke.free > T.next - time || c.team && o.team === c.team) continue; const x = o.pos.x - e.pos.x, z = o.pos.z - e.pos.z, d = Math.hypot(x, z); if (d < 2.6 + (o.radius ?? 0.35) && Math.abs(o.pos.y - e.pos.y) < 1.2 && (x * s + z * k) / (d || 1) > 0.5) return o }
}
/** A move that ends in a blow: he strikes on the next step, when it is over. */
const soon = (b: Body, move: string, o?: Record<string, number>) => { const e = b.e as Character; if (o) e.g.clock.after(0, () => { if (!e.alive) return; e.rooted = 0; e._fightT.next = 0; e.strike({ ...o, move }) }) }
const played = (b: Body) => b.flows && b.steered ? undefined : 'he goes by other numbers'

export const blade: MoveSet = {
  /** Any other blow, by the recording that the game names. */
  strikes: blow(text`Strikes: hero.strike({ move: 'golf' }).`, [0, 0], { clip: 'attack' }),
  cut: blow(text`[attack].`, [0.9, 0.5], { clip: 'attack' }),
  backhand: blow(text`[attack] again.`, [-0.9, 0.3], { clip: 'attack2' }),
  cleave: blow(text`[attack] a third time.`, [0.2, -1], { clip: 'attack3' }),
  smash: blow(text`[heavy].`, [0, -1], { clip: 'heavy' }),
  finish: blow(text`[attack] on somebody who is dazed.`, [0, 0.3], { clip: 'stab', effort: 'yah' }, { starts: { attack: 'ground' }, nums: { damage: 30, push: 6, lift: 1.5, lunge: 1.8, range: 2.6, arc: 1.6, recover: 0.52 }, when: (b: Body) => played(b) ?? (dazed(b) ? undefined : 'nobody before him is dazed') }),
  dash_cut: blow(text`Sprint and press [attack].`, [-0.8, 0.2], { clip: 'dash_attack', effort: 'hah' }, { starts: { attack: 'ground' }, nums: { damage: 14, push: 8, lunge: 2.1, range: 2.3, arc: 2.2, recover: 0.42 }, when: (b: Body) => played(b) ?? (b.speed > 1.08 * b.run && b.body.name === 'go' ? undefined : 'he does not sprint') }),
  thrust: blow(text`[attack] right after a dash, a quick step or a sway.`, [0, 0.1], { clip: 'stab', effort: 'hah' }, { starts: { attack: 'ground' }, after: { dash: [0, 0.3], quick_step: [0.3, 0.3], sway: [0.5, 0.35] }, nums: { damage: 14, push: 6, lunge: 1.5, range: 2.6, arc: 1.2, speed: 1.6 }, when: played }),
  rising_cut: blow(text`[attack] out of a slide, or while he crouches: it throws them up.`, [0.4, 1], { clip: 'attack', effort: 'hah' }, { starts: { attack: 'ground' }, after: { slide: [0, 0.3], crouch: [1e9, 0.15] }, nums: { damage: 12, push: 2, lift: 7, lunge: 1, range: 2.2, arc: 2 }, when: played }),
  whirlwind: blow(text`Hold [attack] after a blow, and let go: once round himself.`, [-0.9, 0], { clip: 'attack2', feet: 'free', effort: 'yah', turn: { axis: 'y', rounds: -1, from: 0.1, by: 0.95 } }, { nums: { damage: 18, push: 9, lunge: 0, range: 2.6, arc: 6.3, at: 0.24, recover: 0.6, cost: 20 } }),
  /** He holds it over his head, falls like a stone, and strikes as he lands. */
  plunge: { of: 'attack', like: 'pound', on: 'air', say: text`[crouch] and [attack] in the air: down on them with the blade first.`, starts: { attack: 'air' }, cut: { dash: false, jump: false, roll: false, crouch: false, world: false }, beats: { lifts: 0.16, down: Infinity }, nums: { damage: 24, push: 7, lift: 4, lunge: 0, range: 2.4, arc: 6.3, at: 0.04, recover: 0.42 },
    when: (b: Body) => played(b) ?? (b.body.name !== 'pound' && !(b.e.g.inputs.index.has('crouch') && b.e.player!.input._does('crouch')) ? 'he does not crouch' : b.off < 0.1 || b.around.deep() < 0.9 ? 'the ground is too near' : undefined),
    step: (b: Body) => {
      const { m, vel: v } = b; if (b.t < 0.16) { v.x *= 0.9; v.z *= 0.9; v.y = 1.6; m.free = 0.03; b.shift(); return } v.x = v.z = 0; v.y = Math.max(-26, v.y - 2.6); m.free = 0; b.shift(); if (!m.grounded && b.t < 3) return
      if (m.grounded) { const e = b.e as Character; b.tell('land', 20); b.jolt('pound', 0.9, { x: 0, y: 20, z: 0 }); e.g.fx?.('slam', b.pos, { scale: 0.55, sfx: false }); e.g.sfx?.('impact_stone', { at: e, volume: 0.6 }); e.player?.camera.shake(0.35); soon(b, 'plunge_hit', { ...b.n }) } return ''
    },
    look: { clip: 'jump_attack', cut: { lifts: [0.3, 0.55], down: [0.55, 0.56] }, as: [0.7, 1.67], palm: 'clip', face: 'effort', effort: 'yah', feet: 'free' } },
  plunge_hit: blow(text`Comes of a plunge.`, [0, -1], { clip: 'jump_attack' }),
  /** Held after a blow: he draws back and goes on slowly, until he lets go. */
  charge: { of: 'attack', like: 'stand', say: text`Hold [attack] after a blow.`, legs: 0.45, hands: 1, beats: { gathers: 0.5, full: Infinity }, cut: { hit: 0 },
    step: (b: Body) => {
      const e = b.e as Character; if (b.at('full')) { e.g.sfx?.('ui_ok', { volume: 0.25, pitch: 1.5 }); e.flash('#fff2c4', 0.25) } if (b.pad.down('attack') && !(e.rooted > 0.1) && !e.blocking) return
      if (b.now.beat === 'full' && !b.pad.down('attack')) soon(b, 'whirlwind', b.numbers('whirlwind')); return ''
    },
    look: { clip: 'attack2', cut: { gathers: [0.02, 0.17], full: [0.17, 0.171] }, as: [0.27, 1.37], part: 'upper', palm: 'clip', face: 'effort' } } as HeroJob,
  air_cut: blow(text`[attack] in the air.`, [-0.9, 0.1], { clip: 'attack2', part: 'upper' }, { starts: { attack: 'air' }, nums: { damage: 10, push: 4, lunge: 0, range: 2.2, arc: 2.2, hang: 1.2 }, when: (b: Body) => played(b) ?? (b.off < 0.06 ? 'he has only just left the ground' : undefined) }),
}
