// What is near him and ahead: probes that are cast when the first move asks, once a step. Written in package 4; until then the world is empty.
import type { Around, Knob, Lip, Side, Wall } from './move'

export class Senses implements Around {
  ahead(_seconds?: number): Wall | null { return null }
  side(_s: Side): Wall | null { return null }
  lip(_seconds?: number): Lip | null { return null }
  roof() { return Infinity }
  drop(): ReturnType<Around['drop']> { return null }
  width() { return Infinity }
  landing(): ReturnType<Around['landing']> { return null }
  water(): ReturnType<Around['water']> { return null }
  thing(_kind: string): Knob | null { return null }
}
