// A round that is a race: g.race, called while a round of g.match is set up, sends everybody who plays over the course. The match says when its lights count down, its places
// are the places of the round, and it goes when the next round begins.
import { Object3D } from 'three'
import type { Game } from '../../game'
import { Entity } from '../../core/entity'
import { Sculpture } from '../../render/sculpt'
import type { Player } from '../../input/input'
import { fail } from '../../core/errors'
import { KINDS, type CreatureLookOptions } from '../../char/creature-kinds'
import { figure, type Figure } from '../figure'
import type { RaceOptions, RacerOptions } from '../race/race'

/** What somebody looks like, to seat them in a boat or to put them on a podium. */
export const likeness = (e: any): Figure | undefined => e?.look0 ? { ...e.look0 as CreatureLookOptions } : e?._source?.name

/** Makes the body of somebody for an arena, ready to shove: creatures as balls, people on their feet, and a model of the game's own as a hero that hops along. */
export function fighter(g: Game, p: Player, who: Figure | undefined, at: any) {
  const o = { pos: at, control: p, camera: false as const }, x = typeof who === 'function' ? (who as () => Figure)() : who ?? fail('m.place() does not know whom to make.', "Give it a function: m.place(spots, (p, at) => g.creature('panda', { pos: at, control: p, camera: false })), or tell the match who plays: who: (p) => p.data.animal.")
  if (x instanceof Sculpture) return x.put(o); if (x instanceof Entity || x instanceof Object3D) return figure(g, x, 'g.match → who', { pos: at })
  return typeof x === 'string' && !(x in KINDS) ? g.character(x, o) : g.creature(x as CreatureLookOptions, { ...o, physics: 'ball', mass: 60 })
}

/** The field for everybody who plays, with whom the game has named: whoever is behind in the match starts in front. call: what they are called, score: what they have so far. */
export function field(g: Game, o: RaceOptions, who: (p: Player) => Figure | undefined, call: (p: Player) => string, score: (p: Player) => number): RacerOptions[] {
  if (o.cup) fail('g.race in a round of g.match: this race belongs to a cup as well.', 'Leave out cup: the match counts, with places: [5, 3, 2, 1] by the places of every round.')
  const own = Array.isArray(o.racers), list: RacerOptions[] = own ? (o.racers as RacerOptions[]).map((r) => ({ ...r, player: r.player === true ? g.player : r.player })) : Array.from({ length: Math.max(0, (o.racers as number | undefined ?? 0) - g.players.length) }, () => ({}))
  const rest = g.players.filter((p) => !list.some((r) => r.player === p)).sort((a, b) => score(a) - score(b) || +b.bot - +a.bot || a.index - b.index), empty = own ? list.filter((r) => !r.player) : []; for (const p of rest) { const r = empty.shift() ?? {}; r.player = p; if (!list.includes(r)) list.push(r) }
  for (const r of list) { const p = r.player as Player | undefined; if (!p) continue; r.name ??= call(p); r.color ??= p.color; r.driver ??= who(p); r.skill ??= 0.65 } return list
}
