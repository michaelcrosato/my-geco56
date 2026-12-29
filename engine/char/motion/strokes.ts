// A blow, as the rules have it. Its numbers stand in kit/combat.ts and are the same whatever is in his hand: when it lands, how far it reaches, what it does. Here
// stands what he makes of it: a cut or a jab, and which one [attack] is out of a sprint, a dash, a slide or a leap. The moves are in sets/blade.ts and fists.ts;
// steel.ts, a look, brings blade and foe together.
import type { Entity } from '../../core/entity'
import type { Character } from '../character'
import { moveNamed, type HeroMove, type V3 } from './move'

/** What he strikes with: nothing, or something. Shields, bows and guns are no blades: with one of those in his hand he goes by his fists. */
export type Arms = 'fists' | 'blade'
export interface Stroke {
  /** What the game calls it, such as 'attack', and the recording that shows it. */ readonly name: string; readonly clip: string
  /** Seconds from its beginning until it lands, until he may do something else, and until he stands as before. */ readonly lands: number; readonly free: number; readonly ends: number
  /** Whom it is meant for. */ readonly foe?: Entity
  /** Where he will stand as it lands, if nothing holds him up; left out: he is on his way, and nobody has said how far. */ readonly to?: V3
  /** Which way it goes as it lands, to his left and up, -1..1, if its move says so. */ way?: readonly [aside: number, up: number]
  /** What it has met, and whether that has stopped it, as a shield does. */ met?: Entity; stopped?: boolean
}

/** The moves that stand for a blow of the game. What is not named here shows its own recording. */
const SHOWS: Record<Arms, Record<string, string | undefined>> = {
  blade: { attack: 'cut', attack2: 'backhand', attack3: 'cleave', heavy: 'smash', stab: 'thrust' },
  fists: { attack: 'jab', attack2: 'cross', attack3: 'boot', heavy: 'roundhouse', punch: 'jab', punch2: 'cross', kick: 'boot', hook: 'haymaker' },
}
/** Recordings of blows that he strikes from where he stands, beside those above: what a brain announces and then lands by itself is shown as a blow too. */
const OTHERS = /^(attack\d?|heavy2?|slash|stab|dagger|spin|hook|punch2?|kick(_side|_round|_spin)?|zombie_attack|combo(_heavy)?|dual(_cross)?)$/
export const isBlow = (name: string) => OTHERS.test(name) || !!moveNamed(name)?.look.strikes
/** And of those that a sprint, a leap or a charge makes of it: what empty hands show in place of the blade. */
const BARE: Record<string, string | undefined> = { dash_cut: 'kick_side', thrust: 'kick_side', rising_cut: 'hook', air_cut: 'kick', plunge_hit: 'hook', finish: 'hook', whirlwind: 'kick_spin' }

export function armsOf(c: Character): Arms { const item = c.holding('right'), how = item?.userData.how as string | undefined; return !item || how === 'gun' || how === 'long' || how === 'bow' || how === 'shield' ? 'fists' : 'blade' }
/** The recording of a blow that is a move of its own, by its name. */
const clipOf = (c: Character, name: string, m: HeroMove) => armsOf(c) === 'fists' && BARE[name] || (typeof m.look.clip === 'string' ? m.look.clip : name)
/** The recording whose marks say when a blow of this name lands: hero.strike({ move }) names one, or a move. */
export function timedBy(c: Character, name: string) { const m = moveNamed(name); return m?.look.strikes ? clipOf(c, name, m) : name }
/** The move that shows this blow, and its recording. A game or a model that has chosen another recording for it keeps that, and so does a body for which there is none: toys do not kick. */
export function shownAs(c: Character, name: string, own = !!c._chosen(name)): readonly [move: string, clip: string] {
  const as = own ? undefined : moveNamed(name)?.look.strikes ? name : SHOWS[armsOf(c)][name], m = as ? moveNamed(as) : undefined, clip = m && clipOf(c, as!, m); return clip && c.can(clip) ? [as!, clip] : ['strikes', timedBy(c, name)]
}
