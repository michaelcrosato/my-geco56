// Things to set down that are ready to use, made by code in one hand: fences, lamps, paths, tables and what stands on them.
import type { Game } from '../../game'
import type { Maker, Sculpture } from '../../render/sculpt'
import { texts } from '../../ui/lines'
import type { PlaceKindOptions } from '../placing'

const WOOD = '#a57848', DARK = '#7a5432', IRON = '#3b4148', LINEN = '#f1ebdf', BLANKET = '#5f8fb4'
const wood = (m: Maker, c = WOOD) => m.paint(c, 'wood'), legs = (m: Maker, w: number, d: number, h: number, r = 0.035) => { for (const x of [-1, 1]) for (const z of [-1, 1]) m.cylinder(r, h, { top: r * 1.15, sides: 7 }).at(x * w, h / 2, z * d) }
/** Glass with a flame behind it: one of the two is seen, by night and by day. */
const shines = (m: Maker, y: number, r: number, h: number) => { for (const [name, c, how] of [['lamp', '#ffd08a', 'lamp'], ['unlit', '#dcd6c4', 'gloss']]) m.part(name, [0, y, 0], () => { m.paint(c, how); m.cylinder(r, h, { sides: 8 }).at(0, y) }) }
const MADE = {
  fence: (m: Maker) => { for (const x of [-1, 1]) { wood(m, DARK); m.box(0.12, 1, 0.12, 0.02).at(x * 0.94, 0.5); wood(m); m.cone(0.095, 0.1, 4).turn(0, Math.PI / 4, 0).at(x * 0.94, 1.04) } wood(m); for (const [y, t] of [[0.34, 0.015], [0.74, -0.012]]) m.box(1.94, 0.12, 0.05, 0.015).turn(0, 0, t).at(0, y, 0.02) },
  gate: (m: Maker) => { for (const x of [-1, 1]) { wood(m, DARK); m.box(0.14, 1.15, 0.14, 0.02).at(x * 0.93, 0.57) } m.part('gate', [-0.85, 0, 0], () => { wood(m); for (let i = 0; i < 6; i++) m.box(0.2, 0.78, 0.04, 0.012).at(-0.7 + i * 0.28, 0.52); for (const y of [0.3, 0.74]) m.box(1.62, 0.09, 0.05, 0.012).at(0, y, 0.035) }) },
  lamp: (m: Maker) => { m.paint(IRON, 'metal'); m.lathe([[0.17, 0], [0.15, 0.08], [0.06, 0.2], [0.042, 0.5], [0.042, 1.9], [0.09, 1.95]]); m.around(4, 0.11, () => m.box(0.02, 0.32, 0.02).at(0, 2.12)); m.lathe([[0.2, 2.28], [0.16, 2.36], [0.03, 2.5], [0.02, 2.56]]); shines(m, 2.12, 0.085, 0.24) },
  lantern: (m: Maker) => { m.paint(IRON, 'metal'); m.cylinder(0.09, 0.03, { sides: 8 }).at(0, 0.015); m.around(4, 0.075, () => m.box(0.012, 0.18, 0.012).at(0, 0.12)); m.lathe([[0.1, 0.21], [0.07, 0.26], [0.015, 0.3]]); m.ring(0.045, 0.007).turn(Math.PI / 2, 0, 0).at(0, 0.34); shines(m, 0.11, 0.045, 0.13) },
  path: (m: Maker) => { m.paint('#6f6a60', 'stone'); m.box(0.98, 0.03, 0.98, 0.01).at(0, 0.005); for (const [x, z, w, d, c] of [[-0.24, -0.25, 0.44, 0.42, 0], [0.23, -0.27, 0.42, 0.38, 1], [-0.26, 0.2, 0.4, 0.42, 2], [0.2, 0.2, 0.46, 0.46, 0]] as const) { m.paint(['#b3aa98', '#a19a8a', '#bdb4a2'][c], 'stone'); m.box(w, 0.055, d, 0.022).turn(0, 0.05 - c * 0.05, 0).at(x, 0.02, z) } },
  bench: (m: Maker) => { wood(m, DARK); legs(m, 0.62, 0.17, 0.44, 0.04); wood(m); for (const z of [-0.14, 0, 0.14]) m.box(1.5, 0.05, 0.125, 0.014).at(0, 0.46, z); wood(m, DARK); for (const x of [-0.62, 0.62]) m.box(0.06, 0.5, 0.05).turn(-0.16, 0, 0).at(x, 0.68, -0.24); wood(m); for (const y of [0.68, 0.84]) m.box(1.5, 0.11, 0.035, 0.012).turn(-0.16, 0, 0).at(0, y, -0.2 - (y - 0.6) * 0.17) },
  table: (m: Maker) => { wood(m, DARK); legs(m, 0.6, 0.34, 0.7, 0.045); wood(m); for (let i = 0; i < 5; i++) m.box(1.45, 0.055, 0.178, 0.014).at(0, 0.73, -0.36 + i * 0.18) },
  stool: (m: Maker) => { wood(m, DARK); m.around(3, 0.13, () => m.cylinder(0.024, 0.42, { sides: 7 }).turn(0, 0, 0.16).at(0.02, 0.2)); wood(m); m.cylinder(0.2, 0.055, { sides: 16 }).at(0, 0.43) },
  // Its frame is two boards and nothing between them: whoever lies down takes the largest level thing for the bed.
  bed: (m: Maker) => {
    wood(m); for (const x of [-1, 1]) m.box(0.06, 0.31, 2.2, 0.02).at(x * 0.5, 0.295); legs(m, 0.46, 1.02, 0.16, 0.05); wood(m, DARK); m.box(1.12, 0.62, 0.09, 0.03).at(0, 0.62, -1.1); m.box(1.12, 0.3, 0.09, 0.03).at(0, 0.44, 1.1)
    m.paint(LINEN, 'cloth'); m.box(0.98, 0.16, 2.08, 0.07).at(0, 0.45); m.box(0.66, 0.13, 0.36, 0.06).at(0, 0.57, -0.82); m.part('blanket', [0, 0.5, 0.36], () => { m.paint(BLANKET, 'cloth'); m.box(1.04, 0.1, 1.33, 0.05).at(0, 0.53, 0.36) })
  },
  chest: (m: Maker) => { wood(m); m.box(0.86, 0.4, 0.54, 0.025).at(0, 0.22); m.paint(IRON, 'metal'); for (const x of [-0.31, 0.31]) m.box(0.06, 0.42, 0.56, 0.01).at(x, 0.22); m.part('lid', [0, 0.42, -0.27], () => { wood(m); m.box(0.88, 0.15, 0.56, 0.05).at(0, 0.5); m.paint(IRON, 'metal'); for (const x of [-0.31, 0.31]) m.box(0.06, 0.165, 0.575, 0.03).at(x, 0.5); m.box(0.11, 0.13, 0.04, 0.01).at(0, 0.42, 0.29) }) },
  shelf: (m: Maker) => { wood(m); m.box(0.95, 0.045, 0.24, 0.012).at(0, 0, 0.13); m.paint(IRON, 'metal'); for (const x of [-0.34, 0.34]) { m.box(0.03, 0.17, 0.025).at(x, -0.09, 0.02); m.box(0.025, 0.025, 0.2).turn(0.72, 0, 0).at(x, -0.09, 0.09) } },
  picture: (m: Maker) => { wood(m, DARK); m.box(0.68, 0.52, 0.045, 0.016).at(0, 0, 0.025); m.paint('#8fc0d8', 'paint'); m.box(0.56, 0.2, 0.012).at(0, 0.1, 0.05); m.paint('#e8c260', 'paint'); m.box(0.56, 0.12, 0.012).at(0, -0.05, 0.05); m.paint('#5f9348', 'paint'); m.box(0.56, 0.1, 0.012).at(0, -0.15, 0.051); m.paint('#f4ead0', 'paint'); m.cylinder(0.05, 0.012, { sides: 14 }).turn(Math.PI / 2, 0, 0).at(0.14, 0.12, 0.053) },
  rug: (m: Maker) => { m.paint('#a8483a', 'cloth'); m.cylinder(0.95, 0.02, { sides: 36 }).at(0, 0.01); m.paint('#e8cf96', 'cloth'); m.ring(0.74, 0.03).scale(1, 0.4, 1).at(0, 0.018); m.ring(0.42, 0.024).scale(1, 0.4, 1).at(0, 0.018) },
  pot: (m: Maker) => { m.paint('#b8623c', 'clay'); m.lathe([[0.02, 0], [0.13, 0], [0.17, 0.2], [0.2, 0.21], [0.2, 0.27], [0.165, 0.275], [0.15, 0.24], [0.01, 0.235]]); m.paint('#4f8a34', 'cloth'); m.around(7, 0.08, () => m.capsule(0.022, 0.17).turn(0.5, 0, 0.15).at(0, 0.32, 0.03)); for (const [x, z, c] of [[0, 0, '#f0c23a'], [0.1, 0.05, '#e86a7a'], [-0.09, 0.06, '#f4f0e4'], [0.02, -0.11, '#e86a7a']] as const) { m.paint(c, 'cloth'); m.ball(0.052).scale(1, 0.7, 1).at(x, 0.45 + x * 0.2, z) } },
  scarecrow: (m: Maker) => { wood(m, DARK); m.box(0.08, 1.7, 0.08, 0.015).at(0, 0.85); m.box(1.3, 0.07, 0.07, 0.015).at(0, 1.22); m.paint('#4f6f9c', 'cloth'); m.lathe([[0.3, 0.62], [0.24, 0.9], [0.2, 1.24], [0.08, 1.34]]); for (const x of [-1, 1]) m.box(0.5, 0.17, 0.17, 0.06).at(x * 0.34, 1.21); m.paint('#d8b05c', 'cloth'); for (const x of [-1, 1]) m.cone(0.1, 0.2, 8).turn(0, 0, x * Math.PI / 2).at(x * 0.62, 1.21); m.paint('#e6cf98', 'cloth'); m.ball(0.19).at(0, 1.52); m.paint('#3a2a1c'); for (const x of [-0.07, 0.07]) m.ball(0.022).at(x, 1.55, 0.175); m.box(0.12, 0.014, 0.012).at(0, 1.46, 0.183); m.paint('#8a5a30', 'cloth'); m.cylinder(0.34, 0.025, { sides: 18 }).at(0, 1.65); m.cone(0.19, 0.26, 14).at(0, 1.78) },
  // Boards on two beams, and logs under them that lie half in the water.
  deck: (m: Maker) => { m.paint('#8a6440', 'wood'); m.both(() => m.cylinder(0.18, 2, { sides: 10 }).turn(Math.PI / 2, 0, 0).at(0.62, 0.05, 0)); m.cylinder(0.18, 1.94, { sides: 10 }).turn(Math.PI / 2, 0, 0).at(0, 0.03, 0); wood(m, DARK); for (const z of [-0.65, 0.65]) m.box(1.96, 0.08, 0.13, 0.014).at(0, 0.25, z); for (let i = 0; i < 6; i++) { wood(m, ['#b0855a', '#a57848', '#b98f62', '#9c7044', '#ad8052', '#a87c4e'][i]); m.box(1.99, 0.055, 0.32, 0.012).at(0, 0.315, (i - 2.5) / 3) } },
} satisfies Record<string, (m: Maker) => void>
export type ReadyThing = keyof typeof MADE
export const READY_NAMES = Object.keys(MADE) as ReadyThing[]
const NAMES = texts({ /* something one sets up in a garden or a room, on a card, max 14 */ fence: 'Fence', gate: 'Gate', lamp: 'Lamp', lantern: 'Lantern', path: 'Paving', bench: 'Bench', table: 'Table', stool: 'Stool', bed: 'Bed', chest: 'Chest', shelf: 'Shelf', picture: 'Picture', rug: 'Rug', pot: 'Flower pot', scarecrow: 'Scarecrow', deck: 'Deck' })
/** How each behaves, and what it costs. */
const HOW: Record<ReadyThing, Omit<PlaceKindOptions, 'model' | 'like'>> = {
  fence: { cost: 8, joins: 2, solid: true }, gate: { cost: 25, joins: 2, opens: 'gate' }, lamp: { cost: 45, lamp: '#ffc27a' }, lantern: { cost: 30, on: ['floor', 'table'], lamp: '#ffb868' }, path: { cost: 3, snap: 1, flat: true, again: true }, bench: { cost: 40, seat: true }, table: { cost: 45, top: true }, stool: { cost: 15, seat: true }, bed: { cost: 120, bed: true }, chest: { cost: 60, slots: 16 },
  shelf: { cost: 25, on: 'wall', top: true }, picture: { cost: 35, on: 'wall' }, rug: { cost: 50, flat: true }, pot: { cost: 18, on: ['floor', 'table'] }, scarecrow: { cost: 30 }, deck: { cost: 10, on: 'water', snap: 2, flat: true, again: true },
}
const kept = new WeakMap<Game, Map<ReadyThing, Sculpture>>()
export function readyModel(g: Game, name: ReadyThing): Sculpture { let all = kept.get(g); if (!all) kept.set(g, all = new Map()); let s = all.get(name); if (!s) all.set(name, s = g.model(MADE[name], { shape: name === 'rug' || name === 'path' ? 'none' : 'box' })); return s }
const covers = new WeakMap<Game, Sculpture>()
/** The blanket of the bed over somebody who sleeps there: from his chest to his toes, seen from the top of the mattress. */
export function coverModel(g: Game): Sculpture {
  let s = covers.get(g); if (!s) covers.set(g, s = g.model((m) => {
    const body = [[-0.4, 0.68, 0.76], [-0.24, 0.74, 0.74], [-0.06, 0.76, 0.7], [0.1, 0.78, 0.68], [0.3, 0.84, 0.73], [0.52, 0.84, 0.69], [0.72, 0.88, 0.8], [0.88, 0.9, 0.93], [1.01, 0.74, 0.74]]
    m.paint(BLANKET, 'cloth'); m.box(1.04, 0.1, 1.42, 0.05).at(0, 0.03, 0.32); m.loft(body, { square: 2.8, cap: [0.02, 0.05] }); m.paint(LINEN, 'cloth'); m.box(1.05, 0.105, 0.14, 0.04).at(0, 0.034, -0.32); m.loft(body, { square: 2.8, cap: [0.02, 0], part: [0, 0.1], grow: 0.012 })
  }, { shape: 'none' })); return s
}
export const readyOf = (name: ReadyThing) => ({ ...HOW[name], label: NAMES[name] })
