// Toys: a board, skates and a sledge to ride on, a guitar and a drum to play. g.toy('board', { pos: [2, 0] }) lies there until somebody uses it.
// How one goes on them stands in char/toys.ts, the moves in char/motion/sets/toys.ts.
import type { Game, Plugin } from '../game'
import { check, fail, pickNamed } from '../core/errors'
import { toColor, type Tint } from '../core/math'
import type { Entity } from '../core/entity'
import { toys, Toy, type Plays, type Ride } from '../char/toys'
import { Sculpture, type Maker } from '../render/sculpt'
import { t } from '../ui/lines'
import type { Prop, PropOptions } from '../world/props'

export type ToyKind = Ride | Plays
export interface ToyOptions extends PropOptions {
  /** Its paint. Default red for what rolls, honey for a guitar. */
  color?: Tint
  /** Said on the prompt. Default 'Ride' or 'Play'. */
  label?: string
  /** A model of your own in its place: the way it goes is +Z, and it stands on y = 0. A guitar's neck points up, its strings to +Z. */
  model?: Sculpture
  /** What a guitar or a drum plays, a note on every half beat, over and over: ['C4', 'E4', 'G4', '']. false: it is silent. */
  tune?: readonly string[] | false
}
declare module '../game' {
  interface Game {
    /** Something to play with: 'board', 'skates' or 'sledge' to ride on, 'guitar' or 'drum' to make music. It lies there until somebody uses it: g.toy('board', { pos: [2, 0] }). By code: hero.do('ride', board), hero.do('gets_off'), hero.do('guitar', guitar). */
    toy(kind: ToyKind, o?: ToyOptions): Prop
  }
}
const KINDS: Record<ToyKind, 1> = { board: 1, skates: 1, sledge: 1, guitar: 1, drum: 1 }
const MAKES: Record<ToyKind, (m: Maker, color: string) => void> = {
  board: (m, color) => {
    m.paint(color, 'wood'); m.box(0.21, 0.018, 0.56, 0.008).at(0, 0.1); m.box(0.21, 0.018, 0.15, 0.008).turn(-0.32).at(0, 0.122, 0.335); m.box(0.21, 0.018, 0.15, 0.008).turn(0.32).at(0, 0.122, -0.335); m.paint('#26262b', 'rubber'); m.box(0.195, 0.005, 0.56, 0.002).at(0, 0.111)
    for (const z of [0.2, -0.2]) { m.paint('metal'); m.box(0.12, 0.035, 0.05, 0.01).at(0, 0.07, z); m.cylinder(0.008, 0.2).turn(0, 0, Math.PI / 2).at(0, 0.03, z); m.paint('#f3e6c4', 'plastic'); for (const x of [0.085, -0.085]) m.cylinder(0.03, 0.036).turn(0, 0, Math.PI / 2).at(x, 0.03, z) }
  },
  skates: (m, color) => {
    for (const [name, x] of [['left', 0.11], ['right', -0.11]] as const) m.part(name, [x, 0, 0], () => {
      m.paint('metal'); m.box(0.075, 0.012, 0.25, 0.004).at(x, 0.067, 0); m.paint(color, 'gloss'); m.box(0.09, 0.04, 0.05, 0.012).at(x, 0.09, -0.105); m.box(0.092, 0.03, 0.035, 0.01).at(x, 0.09, 0.1)
      for (const z of [0.085, -0.085]) for (const d of [0.036, -0.036]) { m.paint('#f3e6c4', 'plastic'); m.cylinder(0.027, 0.024).turn(0, 0, Math.PI / 2).at(x + d, 0.027, z) } m.paint(color, 'gloss'); m.ball(0.018).at(x, 0.045, 0.135)
    })
  },
  sledge: (m, color) => {
    m.paint(color, 'gloss'); m.both(() => { m.pipe([[0.2, 0.012, -0.5], [0.2, 0.012, 0.42], [0.2, 0.2, 0.62], [0.2, 0.3, 0.56]], 0.013, 0.12); for (const z of [-0.32, 0.02, 0.34]) m.cylinder(0.011, 0.16).at(0.2, 0.09, z) }); m.cylinder(0.012, 0.42).turn(0, 0, Math.PI / 2).at(0, 0.3, 0.56)
    m.paint('wood'); for (const x of [-0.17, -0.085, 0, 0.085, 0.17]) m.box(0.072, 0.02, 0.98, 0.006).at(x, 0.18, -0.02)
  },
  // Its neck up, its strings ahead, the place where it is plucked at the origin.
  guitar: (m, color) => {
    const body = [[0, 0.17, 0.0], [-0.115, 0.14], [-0.128, 0.07], [-0.1, 0.0], [-0.135, -0.09], [-0.165, -0.17], [-0.13, -0.25], [0, -0.28], [0.13, -0.25], [0.165, -0.17], [0.135, -0.09], [0.1, 0.0], [0.128, 0.07], [0.115, 0.14]].map(([x, y]) => [x, y] as [number, number])
    m.paint(color, 'gloss'); m.plate(body, 0.085).at(0, 0, -0.045); m.paint('#2b1a12'); m.cylinder(0.045, 0.004).turn(Math.PI / 2).at(0, 0, 0.0); m.box(0.12, 0.022, 0.012, 0.004).at(0, -0.15, 0.004); m.paint('#4a2d1c', 'wood'); m.box(0.052, 0.52, 0.03, 0.008).at(0, 0.38, -0.012); m.box(0.075, 0.14, 0.022, 0.008).turn(-0.15).at(0, 0.7, -0.022)
    m.paint('metal'); for (const x of [-0.018, -0.006, 0.006, 0.018]) m.box(0.0022, 0.79, 0.0022, 0.0005).at(x, 0.245, 0.012); for (const y of [0.66, 0.7, 0.74]) m.both(() => m.cylinder(0.007, 0.03).turn(0, 0, Math.PI / 2).at(0.05, y, -0.022))
  },
  drum: (m, color) => {
    m.paint(color, 'gloss'); m.cylinder(0.2, 0.24, { sides: 24 }).at(0, -0.12); m.paint('#f5efe0'); m.cylinder(0.192, 0.012, { sides: 24 }).at(0, 0.004); m.paint('gold'); for (const y of [-0.005, -0.235]) m.ring(0.203, 0.011).at(0, y); m.around(8, 0.206, () => m.box(0.012, 0.22, 0.008, 0.002).at(0, -0.12))
    // Two sticks, held at their origin, that lie on it until somebody plays.
    m.paint('wood'); for (const [name, x] of [['left', 0.05], ['right', -0.05]] as const) m.part(name, [x, 0.022, -0.16], () => { m.cylinder(0.007, 0.34, { sides: 8 }).turn(Math.PI / 2).at(x, 0.022, 0.01); m.ball(0.012).at(x, 0.022, 0.18) })
  },
}
const COLOR: Record<ToyKind, string> = { board: '#d8412f', skates: '#e24a5c', sledge: '#c8302c', guitar: '#d9913c', drum: '#2f62b5' }
/** Four chords, broken, two bars to each round of the clip. */
const TUNE = ['C3', 'G3', 'C4', 'E4', 'G3', 'C4', 'E4', 'G4', 'G2', 'D3', 'G3', 'B3', 'D3', 'G3', 'B3', 'D4', 'A2', 'E3', 'A3', 'C4', 'E3', 'A3', 'C4', 'E4', 'F2', 'C3', 'F3', 'A3', 'C3', 'F3', 'A3', 'C4']
/** A stroke in the middle of the skin, and one at the rim. */
const BEATS = [{ volume: 0.7, layers: [{ wave: 'sine', freq: 150, to: 74, seconds: 0.22, fade: 3 }, { wave: 'noise', seconds: 0.05, filter: 'band', cutoff: 1300, q: 0.7, fade: 4, volume: 0.35 }] }, { volume: 0.4, layers: [{ wave: 'noise', seconds: 0.11, filter: 'band', cutoff: 2400, q: 0.6, fade: 4 }, { wave: 'tri', freq: 260, to: 190, seconds: 0.08, fade: 4, volume: 0.6 }] }] as const, ROUND = 'x.o.x.o.x.oox.o.'

export const toysPlugin: Plugin = {
  name: 'toys', order: 4,
  install(g: Game) {
    const made = new Map<string, Sculpture>()
    g.toy = (kind, o = {}) => {
      pickNamed(KINDS, kind, 'toy', 'g.toy'); check(o, 'ToyOptions', `g.toy('${kind}')`); const { color, label, model, tune, ...rest } = o, hex = color === undefined ? COLOR[kind] : `#${toColor(color).getHexString()}`, key = `${kind}|${hex}`
      if (tune && !(kind in SOUNDS)) fail(`g.toy('${kind}'): it plays no tune.`, "Only 'guitar' and 'drum' do.")
      const from = model ?? made.get(key) ?? g.model((m) => MAKES[kind](m, hex), { shape: 'none' }); if (!model) made.set(key, from); const e = from.put({ body: 'none', ...rest }) as Prop; void e.object /* from here on it is drawn by itself */
      const list = toys.get(g) ?? []; if (!list.length) toys.set(g, list); const plays = kind in SOUNDS, T = new Toy(e, kind, tune === false || !plays ? undefined : (by, n) => sounds(g, kind as Plays, by, n, tune || undefined)); list.push(T)
      T.lies(); g.use(e, { label: label ?? (plays ? t`Play` /* button: a guitar or a drum that lies there, max 14 */ : t`Ride` /* button: a board, skates or a sledge, max 14 */), how: plays ? (kind === 'guitar' ? 'guitar' : 'drums') : 'ride', when: () => !T.rider, run: () => {} }); return e
    }
  },
  sceneStart(g: Game) { toys.delete(g) },
}
const SOUNDS: Partial<Record<ToyKind, 1>> = { guitar: 1, drum: 1 }
function sounds(g: Game, kind: Plays, by: Entity, n: number, tune?: readonly string[]) {
  if (kind === 'drum') { const c = ROUND[n % ROUND.length]; if (c !== '.') g.sfx?.(BEATS[c === 'x' ? 0 : 1] as never, { at: by, vary: 0.05 }); return }
  const l = tune ?? TUNE, note = l[n % l.length]; if (note) g.sfx?.(PLUCK as never, { at: by, pitch: 2 ** ((midi(note) - 60) / 12), vary: 0 })
}
/** A string that is plucked, at C4. */
const PLUCK = { volume: 0.32, layers: [{ wave: 'tri', freq: 261.6, seconds: 0.9, attack: 0.002, fade: 4 }, { wave: 'saw', freq: 261.6, seconds: 0.35, attack: 0.001, filter: 'low', cutoff: 2400, cutoffTo: 500, fade: 4, volume: 0.35 }, { wave: 'noise', seconds: 0.02, filter: 'band', cutoff: 2600, q: 0.8, fade: 4, volume: 0.25 }] }
const midi = (s: string) => { const m = /^([A-G])([#b]?)(-?\d)$/.exec(s); if (!m) return fail(`g.toy(): there is no note called "${s}".`, "Write 'C4', 'F#3' or 'Bb2', and '' for a rest."); return 12 * (+m[3] + 1) + { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[m[1]]! + (m[2] === '#' ? 1 : m[2] ? -1 : 0) }
