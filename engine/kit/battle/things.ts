// What stands on a battlefield, what the ground can be, and what can happen to somebody.
import type { BattleState } from './rules'

export interface Thing { name: string; /** 0 none, 1 half, 2 full. */ cover: number; /** Above 90 it cannot be broken. */ hp: number; /** Nobody sees over it. */ tall?: boolean; burns?: boolean; boom?: boolean; /** Comes down over two squares. */ falls?: boolean; rolls?: boolean; slides?: boolean; text: string }
export const THINGS: Record<string, Thing> = {
  tree: { name: 'Tree', cover: 2, hp: 4, tall: true, burns: true, falls: true, text: 'Falls away from the blow. Over a gap it is a bridge.' },
  pillar: { name: 'Pillar', cover: 2, hp: 5, tall: true, falls: true, text: 'Falls away from the blow, on whoever stands there.' },
  rock: { name: 'Rock', cover: 2, hp: 99, tall: true, text: 'Full cover.' },
  stones: { name: 'Stones', cover: 1, hp: 99, text: 'Half cover.' },
  crate: { name: 'Crate', cover: 1, hp: 3, burns: true, text: 'Half cover. Burns.' },
  fence: { name: 'Barricade', cover: 1, hp: 4, burns: true, text: 'Half cover. Burns.' },
  log: { name: 'Fallen trunk', cover: 1, hp: 4, burns: true, text: 'Half cover. Burns.' },
  hay: { name: 'Hay', cover: 1, hp: 2, burns: true, text: 'Half cover. Burns like nothing else.' },
  barrel: { name: 'Powder barrel', cover: 1, hp: 1, boom: true, rolls: true, burns: true, text: 'Goes off when struck: 3 damage all round.' },
  boulder: { name: 'Loose boulder', cover: 2, hp: 99, tall: true, rolls: true, text: 'A blow sets it rolling: 4 damage.' },
  wall: { name: 'Wall', cover: 2, hp: 99, tall: true, text: 'Full cover.' },
  door: { name: 'Door', cover: 2, hp: 5, tall: true, burns: true, text: 'Opens for whoever walks through.' },
  snow: { name: 'Hanging snow', cover: 2, hp: 1, tall: true, slides: true, text: 'A blow brings it down the slope: 2 damage, and it carries people along.' },
  brazier: { name: 'Fire basket', cover: 1, hp: 99, text: 'A blow tips its fire out.' },
  heart: { name: 'Beacon', cover: 1, hp: 8, tall: false, text: 'What this battle is about.' },
}
export const STATES: Record<BattleState, { name: string; icon: string; color: string; good?: boolean; text: string }> = {
  burn: { name: 'Burning', icon: 'fire', color: '#ff8a3c', text: '1 damage a turn. Water ends it.' }, poison: { name: 'Poisoned', icon: 'poison', color: '#9ddc4a', text: '1 damage a turn.' }, freeze: { name: 'Frozen', icon: 'snowflake', color: '#8fdcff', text: 'Loses a turn, or until struck. Always hit.' },
  sleep: { name: 'Asleep', icon: 'sleep', color: '#b9a5ff', text: 'Until struck. Always hit.' }, stun: { name: 'Stunned', icon: 'stun', color: '#ffe066', text: 'Loses a turn. Always hit.' }, root: { name: 'Held', icon: 'trap', color: '#c79a62', text: 'Cannot walk.' },
  slow: { name: 'Slowed', icon: 'snail', color: '#9fb4c8', text: 'Walks 2 squares less.' }, mark: { name: 'Marked', icon: 'target', color: '#ff6a5a', text: 'Always hit, for 1 more.' }, blind: { name: 'Blinded', icon: 'eye_off', color: '#9aa0a8', text: 'Hits 40% less.' }, taunt: { name: 'Provoked', icon: 'angry', color: '#ff7a5a', text: 'Goes for whoever provoked it.' },
  guard: { name: 'On guard', icon: 'shield', color: '#7fc4ff', good: true, text: '2 damage less.' }, strong: { name: 'Fired up', icon: 'strong', color: '#ffc24a', good: true, text: '1 damage more.' }, haste: { name: 'Quick', icon: 'speed', color: '#7ff0c0', good: true, text: 'Walks 2 squares further.' }, hidden: { name: 'Hidden', icon: 'eye_slash', color: '#c0c8d8', good: true, text: 'Seen only from beside. Ends with a blow.' },
}
/** Letters on a map: ground, things and places. */
export const GROUND: Record<string, string> = { '.': '.', ',': ',', _: ',', g: 'g', '"': 'g', '~': '~', '-': '-', i: 'i', '=': '=', '#': '#', o: 'o', s: 's', '/': '/' }
export const LETTERS: Record<string, string> = { T: 'tree', O: 'pillar', R: 'rock', r: 'stones', C: 'crate', F: 'fence', l: 'log', h: 'hay', b: 'barrel', B: 'boulder', W: 'wall', D: 'door', S: 'snow', L: 'brazier', K: 'heart' }
export const GROUNDS: Record<string, { name: string; text: string }> = { g: { name: 'Tall grass', text: 'Harder to hit from afar. Burns.' }, '~': { name: 'Deep water', text: 'Whoever is thrown in is gone.' }, '-': { name: 'Shallow water', text: 'Slow going. Puts out flames, carries lightning.' }, i: { name: 'Ice', text: 'Whoever is thrown slides on. Fire breaks it.' }, '=': { name: 'Bridge', text: 'Burns away.' }, '#': { name: 'A drop', text: 'Whoever is thrown in is gone.' }, o: { name: 'Oil', text: 'One spark is enough.' }, s: { name: 'Deep snow', text: 'Slow going.' }, a: { name: 'Ashes', text: '' }, '/': { name: 'Slope', text: 'Easy up, easy down.' } }
