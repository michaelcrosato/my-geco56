// What somebody who sees through his own eyes has in his hand when it is no gun: a tool, a bag of seeds, a loaf.
import { Box3, Object3D, Vector3 } from 'three'
import type { Character } from '../../char/character'
import type { Player } from '../../input/input'
import { Sculpture } from '../../render/sculpt'

const _b = new Box3()
/** Does he see through his own eyes, at this device? */
export const eyes = (p?: Player) => !!p?.local && p.input.view === 'first'
/** How far it reaches up from the hand. */
const topOf = (o: Object3D) => { o.updateMatrixWorld(true); return _b.setFromObject(o).max.y }
/** Puts a thing before them, or takes it away. rot: as a body holds it that others see. */
export function before(e: Character, what?: Object3D | Sculpture, rot?: readonly number[]) {
  e._shows = undefined; if (what) {
    const m = what instanceof Sculpture ? what.copy() : what, o = new Object3D(); if (rot) m.rotation.set(rot[0] + Math.PI / 2, rot[1], rot[2]); m.position.y += Math.max(0, 0.2 - topOf(m)) /* what hangs from the hand is held up, or he would not see it */; o.add(m)
    e._shows = { object: o, way: 'tool', sight: 0, muzzle: new Vector3(0, 0, 0.3), kind: 'thing' }
  } e._carry()
}
