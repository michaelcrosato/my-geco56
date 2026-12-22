// The ships of the battle: slices through a hull, wings, pipes, and two surfaces that bring plates, wear and lit windows with them.
import type { Game, Maker } from 'geco'

const burner = (m: Maker, x: number, y: number, z: number, r: number, glow: string) => { m.paint('#4a4e56', 'metal'); m.lathe([[r * 0.8, 0], [r, r * 0.5], [r * 1.1, r * 2.4], [r * 0.9, r * 2.6]], 18).turn(Math.PI / 2).at(x, y, z - r * 0.2); m.paint(glow, 'neon'); m.cylinder(r * 0.78, 0.06).turn(Math.PI / 2).at(x, y, z) }

/** Kestrel: the ship of the player and the wing. */
export const kestrel = (g: Game, stripe: string) => g.model((m) => {
  const body = [[-3.2, 1.2, 0.8], [-1.8, 1.7, 1.15], [0.2, 1.5, 1.05], [2, 0.95, 0.66, -0.05], [4.3, 0.24, 0.18, -0.16]]
  m.paint('#d4d7db', 'hull'); m.loft(body, { square: 3.2, cap: [0, 0.2] })
  m.paint(stripe, 'hull'); for (const part of [[0.22, 0.27], [0.8, 0.96]] as const) m.loft(body, { square: 3.2, part: [...part], grow: 0.012 })
  m.paint('#0e1a28', 'gloss'); m.loft([[-0.6, 0.5, 0.3], [0.3, 0.86, 0.86], [1.1, 0.72, 0.66], [2.1, 0.4, 0.1]], { square: 2.2 }).at(0, 0.45)
  m.both(() => {
    m.paint('#c3c7cc', 'hull'); m.wing(3.9, 2.7, 1, { sweep: 1.5, rise: -0.7, thick: 0.26 }).at(0.7, 0.05, -0.7); m.wing(1.4, 1.5, 0.7, { sweep: 1 }).turn(0, 0, 1.15).at(0.6, 0.45, -2.1)
    m.paint(stripe, 'hull'); m.wing(1.0, 1.32, 1.02, { sweep: 0.4, rise: -0.19, thick: 0.2 }).at(3.62, -0.48, -1.82)
    m.paint('#8c9199', 'hull'); m.loft([[-2.8, 0.8, 0.8], [-0.6, 0.95, 0.95], [0.9, 0.7, 0.75]], { square: 3, cap: 0.1 }).at(1.15, -0.1); m.paint('#1a1d22'); m.box(0.5, 0.52, 0.06).at(1.15, -0.1, 0.98)
    m.paint('#3c4048', 'metal'); m.cylinder(0.09, 2.6, { sides: 10 }).turn(Math.PI / 2).at(4.65, -0.66, -0.9); m.cylinder(0.14, 0.9, { sides: 10 }).turn(Math.PI / 2).at(4.65, -0.66, -1.9); m.pipe([[0.62, 0.42, 0.9], [0.62, 0.42, -0.6], [0.8, 0.3, -1], [0.8, 0.3, -2.4]], 0.045)
    burner(m, 1.15, -0.1, -3.1, 0.36, '#7fd4ff')
  })
}, { plates: 0.55, wear: 0.45 })
export const JETS: [number, number, number][] = [[1.15, -0.1, -3.2], [-1.15, -0.1, -3.2]]

/** Thorn: a claw with a red eye. */
export const thorn = (g: Game) => g.model((m) => {
  m.paint('#4b4048', 'hull'); m.loft([[-2.2, 1, 0.7], [-0.8, 1.7, 1.2], [1, 1.2, 0.9], [2.4, 0.5, 0.4]], { square: 2.6, belly: 4, cap: [0.1, 0.3] }); m.paint('#ff3346', 'neon'); m.loft([[0.9, 0.7, 0.16], [2.2, 0.4, 0.12]], { square: 4 }).at(0, 0.38)
  m.both(() => { m.paint('#5d4a50', 'hull'); m.wing(2.6, 2.6, 1.1, { sweep: -1.6, rise: 1.1, thick: 0.3 }).at(0.5, 0, -0.8); m.wing(2.2, 2.2, 0.8, { sweep: -1.4, rise: -1, thick: 0.26 }).at(0.5, -0.1, -0.9); m.paint('#2a2529', 'metal'); m.cone(0.16, 1.7, 8).turn(Math.PI / 2).at(3.0, 1.05, 1.6); m.cone(0.14, 1.4, 8).turn(Math.PI / 2).at(2.6, -1.05, 1.2) })
  burner(m, 0, 0, -2.25, 0.42, '#ff6a4a')
}, { plates: 0.6, wear: 0.8 })

/** Maul: slow, broad, two torpedoes under the wings. */
export const maul = (g: Game) => g.model((m) => {
  m.paint('#57484c', 'hull'); m.loft([[-4.5, 2.4, 1.6], [-1, 3.4, 2.2], [2.5, 2.6, 1.6], [4.6, 1.4, 0.8]], { square: 4, cap: [0, 0.4] }); m.paint('#ff3346', 'neon'); m.box(1.5, 0.14, 0.2).at(0, 0.55, 4.6); m.paint('#6b5558', 'hull'); m.box(1.4, 1, 2.4, 0.2).at(0, 1.3, -0.4)
  m.both(() => { m.paint('#4d4045', 'hull'); m.wing(5, 4.4, 2.8, { sweep: 0.6, thick: 0.7 }).at(1.4, 0, -0.8); m.paint('#8a2f38', 'hull'); m.capsule(0.42, 3.6).turn(Math.PI / 2).at(3.4, -0.75, 0.2); burner(m, 1.1, 0.1, -4.6, 0.6, '#ff6a4a') })
}, { plates: 0.9, wear: 0.8 })

/** Halcyon: the last carrier, 150 metres, lights on. */
export const halcyon = (g: Game) => g.model((m) => {
  m.paint('#a7adb5', 'windows'); m.loft([[-70, 20, 16], [-40, 27, 20], [10, 24, 17], [52, 13, 9], [74, 5, 4]], { square: 4.5, belly: 3, cap: [0, 3] }); m.paint('#e0712c', 'hull'); m.loft([[-70, 20, 16], [-40, 27, 20], [10, 24, 17], [52, 13, 9], [74, 5, 4]], { square: 4.5, belly: 3, part: [0.7, 0.74], grow: 0.15 })
  m.paint('#c2c7cd', 'hull'); m.loft([[-58, 13, 9], [-20, 12, 8], [6, 6, 3]], { square: 5 }).at(0, 12); m.box(9, 9, 12, 1).at(0, 20, -44); m.paint('#a7adb5', 'windows'); m.box(12, 4, 7, 0.8).at(0, 26, -43); m.paint('#3a3f47', 'metal'); m.cylinder(0.3, 16).at(2, 34, -45); m.cylinder(0.2, 11).at(-2.5, 32, -45)
  m.both(() => { m.paint('#b4bac2', 'hull'); m.wing(24, 34, 17, { sweep: 12, rise: -3, thick: 4 }).at(10, -2, -38); m.paint('#8f959d', 'windows'); m.box(6, 7, 44, 1.2).at(17, 1, -6); m.paint('#7a8088', 'hull'); m.row(6, 7, () => m.box(1.4, 8, 2.4, 0.3), 'z').at(20.4, 1, -6); m.paint('#ffc46a', 'neon'); m.row(9, 4.6, () => m.box(0.2, 0.4, 1.6, 0), 'z').at(20.2, -2.6, -6); burner(m, 6.2, 0, -70.5, 4.4, '#8fd8ff') })
}, { plates: 3.4, wear: 0.35 })

/** Dreadnought Gallows: 190 metres of iron, with its heart showing on both flanks. */
export const gallows = (g: Game) => g.model((m) => {
  m.paint('#4a4148', 'windows'); m.loft([[-95, 24, 20], [-50, 36, 26], [20, 26, 22], [70, 12, 14], [98, 3, 9]], { square: 5, belly: 2.6, cap: [0, 4] }); m.paint('#5e4c52', 'hull'); m.loft([[-80, 18, 14], [-30, 20, 14], [24, 8, 6]], { square: 5 }).at(0, 15); m.box(12, 16, 16, 1.5).at(0, 27, -58); m.paint('#ff3346', 'neon'); m.box(12.6, 1, 10, 0).at(0, 31, -57)
  m.row(9, 11, (i) => { m.paint('#6a565c', 'hull'); m.box(3, 5 + i % 3 * 2, 2.4, 0.4) }, 'z').at(0, 23, -14)
  m.both(() => { m.paint('#52454b', 'hull'); m.wing(34, 52, 20, { sweep: 34, rise: -10, thick: 7 }).at(13, 0, -40); m.wing(20, 30, 8, { sweep: -20, rise: 12, thick: 4 }).at(11, 2, 14); m.paint('#2b272b', 'metal'); m.cylinder(5.4, 3, { sides: 16 }).turn(0, 0, Math.PI / 2).at(17.2, 0, -52); m.pipe([[16, 6, -20], [18, 6, -30], [18, 2, -44], [17, 0, -50]], 0.9); m.pipe([[15, -6, 0], [17.5, -6, -20], [17.5, -3, -46]], 0.8); burner(m, 8, 0, -95.5, 5.6, '#ff6a4a') })
}, { plates: 4, wear: 0.9 })
