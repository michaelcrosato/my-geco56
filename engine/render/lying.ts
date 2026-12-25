// Marks that lie flat on the ground: rings under people, squares of a field.
import type { Material } from 'three'
import { hook, type Hook } from '../gpu/shader'

const LYING: Hook = { name: 'lying', defs: '#include behind', surface: 's.alpha *= smoothstep(0.1, 0.05, standsOut(v.clip, v.at, spot.flat));' }
/** Makes a material one for such a mark. It never flickers against the ground, and whatever stands there covers it: feet, walls, things. */
export function lying<M extends Material>(m: M): M { m.transparent = true; m.depthTest = m.depthWrite = false; return hook(m, LYING) }
