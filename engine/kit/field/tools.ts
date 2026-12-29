// Garden tools made by code: a spade, a hoe, a can, a sickle, a trowel, a bag of seeds and a basket. Their grip is at the origin, their head up.
import { Vector3 } from 'three'
import type { Game } from '../../game'
import type { HeldOptions } from '../../char/held'
import type { Maker, Sculpture } from '../../render/sculpt'

const ash = (m: Maker) => m.paint('#b98a54', 'wood'), steel = (m: Maker) => m.paint('#8d969e', 'metal')
/** The hoop of a grip: half a ring of a bent bar. */
const hoop = (m: Maker, r: number, y: number, thick: number) => m.tube(Array.from({ length: 9 }, (_, i) => { const a = i / 8 * Math.PI; return [Math.cos(a) * r, y - Math.sin(a) * r * 0.9, 0] as [number, number, number] }), thick)
const MADE = {
  spade: (m: Maker) => {
    ash(m); m.cylinder(0.019, 0.86, { sides: 8 }).at(0, 0.06); m.paint('#c8452f', 'paint'); m.cylinder(0.023, 0.1, { sides: 8 }).at(0, 0.44); ash(m); hoop(m, 0.055, -0.33, 0.014); m.cylinder(0.014, 0.11, { sides: 8 }).turn(0, 0, Math.PI / 2).at(0, -0.38)
    steel(m); m.loft([[-0.02, 0.05, 0.03], [0.05, 0.17, 0.02], [0.2, 0.19, 0.014], [0.27, 0.13, 0.01], [0.31, 0.03, 0.006]], { square: 4 }).turn(-Math.PI / 2, 0, 0).at(0, 0.49)
  },
  hoe: (m: Maker) => { ash(m); m.cylinder(0.018, 1.2, { sides: 8 }).at(0, 0.22); steel(m); m.pipe([[0, 0.8, 0], [0, 0.88, 0.01], [0, 0.9, 0.07]], 0.014); m.box(0.17, 0.012, 0.13, 0.004).turn(0.5, 0, 0).at(0, 0.87, 0.13); m.paint('#3f7fa8', 'paint'); m.cylinder(0.022, 0.09, { sides: 8 }).at(0, 0.76) },
  // It hangs from its bow: whoever holds it has the bow in his hand and the spout before him.
  can: (m: Maker) => {
    m.paint('#4f9aa8', 'paint'); m.lathe([[0.02, -0.36], [0.115, -0.36], [0.125, -0.34], [0.12, -0.2], [0.105, -0.14], [0.085, -0.125]]); m.pipe([[0, -0.32, 0.1], [0, -0.26, 0.19], [0, -0.13, 0.31]], 0.021); m.cone(0.055, 0.06, 14).turn(Math.PI + 0.72, 0, 0).at(0, -0.11, 0.335)
    m.paint('#2f6470', 'metal'); m.ring(0.128, 0.009).at(0, -0.33); m.ring(0.112, 0.008).at(0, -0.15); m.tube([[0, -0.15, 0.09], [0, -0.03, 0.07], [0, 0.012, 0], [0, -0.03, -0.09], [0, -0.17, -0.125]], 0.012)
  },
  sickle: (m: Maker) => { ash(m); m.cylinder(0.018, 0.17, { sides: 8 }).at(0, 0); m.paint('#c8452f', 'paint'); m.cylinder(0.021, 0.03, { sides: 8 }).at(0, 0.09); steel(m); m.tube(Array.from({ length: 12 }, (_, i) => { const a = -0.5 + i / 11 * 3.4; return [0, 0.25 - Math.cos(a) * 0.15, 0.06 + Math.sin(a) * 0.15] as [number, number, number] }), (t) => 0.013 * (1 - t * 0.8)) },
  trowel: (m: Maker) => { ash(m); m.cylinder(0.017, 0.11, { sides: 8 }).at(0, 0); steel(m); m.cylinder(0.008, 0.07).at(0, 0.09); m.loft([[0, 0.035, 0.016], [0.06, 0.075, 0.012], [0.13, 0.05, 0.008], [0.17, 0.008, 0.004]], { square: 3 }).turn(-Math.PI / 2, 0, 0).at(0, 0.11) },
  seeds: (m: Maker) => { m.paint('#e4cfa0', 'cloth'); m.lathe([[0.02, -0.11], [0.07, -0.105], [0.085, -0.04], [0.07, 0.03], [0.045, 0.055], [0.062, 0.09]]); m.paint('#b0402c', 'cloth'); m.ring(0.047, 0.008).at(0, 0.055); m.paint('#6fae3c', 'cloth'); m.ball(0.03).scale(1, 1, 0.3).at(0, -0.03, 0.078) },
  basket: (m: Maker) => { m.paint('#b88a4c', 'wood'); m.lathe([[0.02, -0.3], [0.15, -0.3], [0.17, -0.22], [0.2, -0.12], [0.205, -0.1], [0.19, -0.11], [0.14, -0.27]]); for (const y of [-0.27, -0.21, -0.15]) m.ring(0.17 + (y + 0.27) * 0.28, 0.008).at(0, y); m.tube([[0.2, -0.12, 0], [0.16, -0.02, 0], [0, 0.012, 0], [-0.16, -0.02, 0], [-0.2, -0.12, 0]], 0.011) },
} satisfies Record<string, (m: Maker) => void>
export type GardenTool = keyof typeof MADE
export const GARDEN_TOOLS = Object.keys(MADE) as GardenTool[]
const kept = new WeakMap<Game, Map<GardenTool, Sculpture>>()
/** One of the garden tools: hero.hold('right', gardenTool(g, 'can')). */
export function gardenTool(g: Game, name: GardenTool): Sculpture { let all = kept.get(g); if (!all) kept.set(g, all = new Map()); let s = all.get(name); if (!s) all.set(name, s = g.model(MADE[name])); return s }
/** What hangs from its bow instead of standing up out of a fist. */
export const HANGS: Partial<Record<GardenTool, HeldOptions>> = { can: { rot: [-Math.PI / 2, 0, 0] }, basket: { rot: [-Math.PI / 2, 0, 0] }, seeds: { rot: [-Math.PI / 2, 0, 0], pos: [0, -0.02, -0.04] } }
/** Where water leaves the can, seen from its grip. */
export const ROSE = new Vector3(0, -0.1, 0.36)
