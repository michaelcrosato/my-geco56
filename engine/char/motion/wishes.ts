// What he is asked to do: the stick with its curve, presses and how long they wait, a stick that goes round. Brains, stories and tests
// press the same buttons here. Written in package 4; until then nobody asks him anything.
import type { Act, V3, Wishes } from './move'

export class Pad implements Wishes {
  push = 0; readonly way: V3 = { x: 0, y: 0, z: 0 }; turn = 0; sprint = 0; fresh = false; whirl = 0
  waits(_a: Act) { return false }
  eat(_a: Act) {}
  down(_a: Act) { return false }
  since(_a: Act) { return Infinity }
  press(_a: Act) {}
}
