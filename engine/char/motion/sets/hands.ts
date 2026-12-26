// Things that hands do, most of them while the legs go on. Package 7; rows 28 to 36.
import { t as text } from '../../../ui/lines'
import { later, type Grip, type Knob, type MoveSet } from '../move'

/** The latch of a door leaf, in the space of the leaf. */
const latch = (d: Knob): Grip => ({ host: d, kind: 'point', at: { x: 0, y: 0, z: 0 }, out: { x: 0, y: 0, z: 1 }, palm: 'bar' })

export const hands: MoveSet = {
  use: later, set_down: later, push: later, burst: later,
  // A door that does not open by itself: a press, and still no lost step.
  door: { of: 'hands', like: 'run', say: text`[use] at a door.`, starts: { use: 'ground' }, hands: 1, legs: 1,
    when: (b) => b.around.thing('door') ? undefined : 'no door within reach', beats: { reach: 0.16, push: Infinity }, open: 'push',
    begin: (b) => { b.grip = latch(b.around.thing('door')!); b.hold('near', b.grip, 0.16) },
    step: (b) => { const d = (b.grip!.host as Knob).e as any; if (b.beat === 'push') d.pushedBy(b.e); return b.beat === 'push' && (d.behind(b.e) || !d.want) ? '' : undefined },
    look: { part: 'arm', side: 'hand', stance: 'push_one', palm: 'bar' } },
}
