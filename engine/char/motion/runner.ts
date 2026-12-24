// The runner: the only place that eats a press and that starts, cuts and ends moves, by the law (law.ts). Written in package 4; until then
// whoever is given to it stands still.
import type { Vector3 } from 'three'
import type { Hurt } from '../../core/entity'
import type { Character } from '../character'
import type { Note } from './cue'
import type { Dash, Rules } from './halves'

export class Runner implements Rules {
  constructor(readonly c: Character) {}
  step(_dt: number) {}
  tell(_q: Note) {}
  move(_dir: { x: number; z: number }, _run: boolean) {}
  leap(_height: number, _how: string) { return false }
  dash(_o: Dash) { return false }
  thrown(_v: Vector3) {}
  struck(_info: Hurt) {}
  fresh() {}
}
