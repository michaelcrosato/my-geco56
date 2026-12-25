// What stands on a battlefield, what the ground can be, and what can happen to somebody.
import type { BattleState } from './rules'
import { t } from '../../ui/lines'

export interface Thing { name: string; /** 0 none, 1 half, 2 full. */ cover: number; /** Above 90 it cannot be broken. */ hp: number; /** Nobody sees over it. */ tall?: boolean; burns?: boolean; boom?: boolean; /** Comes down over two squares. */ falls?: boolean; rolls?: boolean; slides?: boolean; text: string }
export const THINGS: Record<string, Thing> = { /* a thing on a battlefield, or what it does */
  tree: { name: t`Tree`, cover: 2, hp: 4, tall: true, burns: true, falls: true, text: t`Falls away from the blow. Over a gap it is a bridge.` },
  pillar: { name: t`Pillar`, cover: 2, hp: 5, tall: true, falls: true, text: t`Falls away from the blow, on whoever stands there.` },
  rock: { name: t`Rock`, cover: 2, hp: 99, tall: true, text: t`Full cover.` },
  stones: { name: t`Stones`, cover: 1, hp: 99, text: t`Half cover.` },
  crate: { name: t`Crate`, cover: 1, hp: 3, burns: true, text: t`Half cover. Burns.` },
  fence: { name: t`Barricade`, cover: 1, hp: 4, burns: true, text: t`Half cover. Burns.` },
  log: { name: t`Fallen trunk`, cover: 1, hp: 4, burns: true, text: t`Half cover. Burns.` },
  hay: { name: t`Hay`, cover: 1, hp: 2, burns: true, text: t`Half cover. Burns like nothing else.` },
  barrel: { name: t`Powder barrel`, cover: 1, hp: 1, boom: true, rolls: true, burns: true, text: t`Goes off when struck: 3 damage all round.` },
  boulder: { name: t`Loose boulder`, cover: 2, hp: 99, tall: true, rolls: true, text: t`A blow sets it rolling: 4 damage.` },
  wall: { name: t`Wall`, cover: 2, hp: 99, tall: true, text: t`Full cover.` },
  door: { name: t`Door`, cover: 2, hp: 5, tall: true, burns: true, text: t`Opens for whoever walks through.` },
  snow: { name: t`Hanging snow`, cover: 2, hp: 1, tall: true, slides: true, text: t`A blow brings it down the slope: 2 damage, and it carries people along.` },
  brazier: { name: t`Fire basket`, cover: 1, hp: 99, text: t`A blow tips its fire out.` },
  heart: { name: t`Beacon`, cover: 1, hp: 8, tall: false, text: t`What this battle is about.` },
}
export const STATES: Record<BattleState, { name: string; icon: string; color: string; good?: boolean; text: string }> = { /* what has happened to a fighter for a few turns, or what that means */
  burn: { name: t`Burning`, icon: 'fire', color: '#ff8a3c', text: t`1 damage a turn. Water ends it.` }, poison: { name: t`Poisoned`, icon: 'poison', color: '#9ddc4a', text: t`1 damage a turn.` }, freeze: { name: t`Frozen`, icon: 'snowflake', color: '#8fdcff', text: t`Loses a turn, or until struck. Always hit.` },
  sleep: { name: t`Asleep`, icon: 'sleep', color: '#b9a5ff', text: t`Until struck. Always hit.` }, stun: { name: t`Stunned`, icon: 'stun', color: '#ffe066', text: t`Loses a turn. Always hit.` }, root: { name: t`Held`, icon: 'trap', color: '#c79a62', text: t`Cannot walk.` },
  slow: { name: t`Slowed`, icon: 'snail', color: '#9fb4c8', text: t`Walks 2 squares less.` }, mark: { name: t`Marked`, icon: 'target', color: '#ff6a5a', text: t`Always hit, for 1 more.` }, blind: { name: t`Blinded`, icon: 'eye_off', color: '#9aa0a8', text: t`Hits 40% less.` }, taunt: { name: t`Provoked`, icon: 'angry', color: '#ff7a5a', text: t`Goes for whoever provoked it.` },
  guard: { name: t`On guard`, icon: 'shield', color: '#7fc4ff', good: true, text: t`2 damage less.` }, strong: { name: t`Fired up`, icon: 'strong', color: '#ffc24a', good: true, text: t`1 damage more.` }, haste: { name: t`Quick`, icon: 'speed', color: '#7ff0c0', good: true, text: t`Walks 2 squares further.` }, hidden: { name: t`Hidden`, icon: 'eye_slash', color: '#c0c8d8', good: true, text: t`Seen only from beside. Ends with a blow.` },
}
/** Letters on a map: ground, things and places. */
export const GROUND: Record<string, string> = { '.': '.', ',': ',', _: ',', g: 'g', '"': 'g', '~': '~', '-': '-', i: 'i', '=': '=', '#': '#', o: 'o', s: 's', '/': '/' }
export const LETTERS: Record<string, string> = { T: 'tree', O: 'pillar', R: 'rock', r: 'stones', C: 'crate', F: 'fence', l: 'log', h: 'hay', b: 'barrel', B: 'boulder', W: 'wall', D: 'door', S: 'snow', L: 'brazier', K: 'heart' }
export const GROUNDS: Record<string, { name: string; text: string }> = { /* ground on a battlefield, or what it means */ g: { name: t`Tall grass`, text: t`Harder to hit from afar. Burns.` }, '~': { name: t`Deep water`, text: t`Whoever is thrown in is gone.` }, '-': { name: t`Shallow water`, text: t`Slow going. Puts out flames, carries lightning.` }, i: { name: t`Ice`, text: t`Whoever is thrown slides on. Fire breaks it.` }, '=': { name: t`Bridge`, text: t`Burns away.` }, '#': { name: t`A drop`, text: t`Whoever is thrown in is gone.` }, o: { name: t`Oil`, text: t`One spark is enough.` }, s: { name: t`Deep snow`, text: t`Slow going.` }, a: { name: t`Ashes`, text: '' }, '/': { name: t`Slope`, text: t`Easy up, easy down.` } }
