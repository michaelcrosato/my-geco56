import type { Game } from 'geco'

/** The things a player holds or looks at most: all of them worn steel, frost and one warm colour. */
export function models(g: Game) {
  const fuse = g.model((m) => {
    m.paint('#d9d2c0', 'gloss'); m.cylinder(0.045, 0.2).at(0, 0.16); m.paint('#b0793a', 'copper'); m.cylinder(0.052, 0.06).at(0, 0.04); m.cylinder(0.052, 0.06).at(0, 0.28); m.box(0.02, 0.05, 0.07).at(0, -0.01); m.box(0.02, 0.05, 0.07).at(0, 0.33)
    m.paint('#c4402a', 'paint'); m.cylinder(0.047, 0.04).at(0, 0.17)
  })
  const cell = g.model((m) => {
    m.paint('#1d2024', 'plastic'); m.cylinder(0.034, 0.12).at(0, 0.06); m.paint('#f0a63c', 'paint'); m.cylinder(0.0355, 0.045).at(0, 0.09); m.paint('#c9ccd0', 'metal'); m.cylinder(0.014, 0.014).at(0, 0.127)
    m.paint('#1d2024', 'plastic'); m.cylinder(0.034, 0.12).at(0.075, 0.06, 0.01); m.paint('#f0a63c', 'paint'); m.cylinder(0.0355, 0.045).at(0.075, 0.09, 0.01); m.paint('#c9ccd0', 'metal'); m.cylinder(0.014, 0.014).at(0.075, 0.127, 0.01)
  })
  const flare = g.model((m) => { m.paint('#b5301e', 'paint'); m.cylinder(0.022, 0.24).turn(0, 0, Math.PI / 2).at(0, 0.024); m.paint('#e9dfc8'); m.cylinder(0.024, 0.05).turn(0, 0, Math.PI / 2).at(0.1, 0.024); m.paint('#b5301e', 'paint'); m.cylinder(0.022, 0.24).turn(0, 0.5, Math.PI / 2).at(0, 0.024, 0.07) })
  const accu = g.model((m) => {
    m.paint('#23282c', 'plastic'); m.box(0.46, 0.26, 0.24, 0.02).at(0, 0.13); m.paint('#f0a63c', 'paint'); m.box(0.465, 0.07, 0.245).at(0, 0.17); m.paint('#8e2a1e', 'copper'); m.cylinder(0.022, 0.05).at(-0.16, 0.285); m.paint('#4a4f55', 'iron'); m.cylinder(0.022, 0.05).at(0.16, 0.285)
    m.paint('#15181a', 'rubber'); m.pipe([[-0.2, 0.26, 0], [-0.2, 0.36, 0], [0.2, 0.36, 0], [0.2, 0.26, 0]], 0.014)
  })
  const phone = g.model((m) => {
    m.paint('#2a1a14', 'plastic'); m.box(0.2, 0.09, 0.2, 0.02).taper(0.8).at(0, 0.045); m.paint('#cfc7b4'); m.cylinder(0.055, 0.012).turn(0.5).at(0, 0.1, 0.03)
    m.part('handset', [0, 0.12, -0.05], () => { m.paint('#2a1a14', 'plastic'); m.capsule(0.017, 0.16).turn(0, 0, Math.PI / 2).at(0, 0.13, -0.05); m.ball(0.032).at(-0.09, 0.115, -0.05); m.ball(0.032).at(0.09, 0.115, -0.05) })
  })
  const charger = g.model((m) => {
    m.paint('#3d4a45', 'paint'); m.box(0.5, 0.7, 0.16, 0.02).at(0, 1.25); m.paint('#1b1e20', 'rubber'); m.pipe([[-0.12, 0.95, 0.05], [-0.12, 0.6, 0.12], [0.1, 0.62, 0.14], [0.12, 0.92, 0.08]], 0.015)
    m.paint('#f0a63c', 'neon'); m.box(0.2, 0.05, 0.02).at(0, 1.45, 0.085); m.paint('#c9ccd0', 'metal'); m.ring(0.05, 0.012).turn(Math.PI / 2).at(-0.12, 1.2, 0.09); m.ring(0.05, 0.012).turn(Math.PI / 2).at(0.12, 1.2, 0.09)
  }, { shape: 'none' })
  // Ice cores, 562 metres of them, in racks: old air, faintly blue.
  const cores = g.model((m) => {
    m.paint('#5a6268', 'metal'); for (const x of [-0.95, 0.95]) { m.box(0.06, 1.9, 0.06).at(x, 0.95, -0.2); m.box(0.06, 1.9, 0.06).at(x, 0.95, 0.2) }
    for (let r = 0; r < 4; r++) {
      m.paint('#5a6268', 'metal'); m.box(1.96, 0.04, 0.48).at(0, 0.3 + r * 0.45)
      for (let k = 0; k < 3; k++) { if (m.rng.next() < 0.16) continue; m.paint(['#a8d4e6', '#bfe3ef', '#8fc0d8', '#d3ecf3'][Math.floor(m.rng.next() * 4)], 'gloss'); m.cylinder(0.062, 1.3 + m.rng.next() * 0.45).turn(0, 0, Math.PI / 2).at(0, 0.39 + r * 0.45, -0.15 + k * 0.15) }
    }
  }, { shape: 'box' })
  const beam = g.model((m) => {   // the roof that comes down in the north corridor
    m.paint('#17130f', 'wood'); m.box(0.13, 2.9, 0.15).turn(0, 0, 0.85).noise(0.03, 3).at(0.1, 1.05, 0.1); m.box(0.12, 2.6, 0.13).turn(0.35, 0, -0.7).noise(0.03, 3).at(-0.1, 1, -0.25); m.box(0.1, 2.3, 0.1).turn(-0.5, 0.4, 0.3).at(0.3, 0.9, 0.3)
    m.paint('#2b2926', 'iron'); for (let i = 0; i < 7; i++) m.box(0.35 + m.rng.next() * 0.45, 0.025, 0.3 + m.rng.next() * 0.3).turn(m.rng.next() * 1.2, m.rng.next() * 3, m.rng.next() * 1.2).noise(0.05, 4).at((m.rng.next() - 0.5) * 1.3, 0.15 + m.rng.next() * 0.6, (m.rng.next() - 0.5) * 1)
    m.paint('#211d19', 'stone'); for (let i = 0; i < 9; i++) m.rock(0.2 + m.rng.next() * 0.22, 0.22).at((m.rng.next() - 0.5) * 1.5, 0.08, (m.rng.next() - 0.5) * 1.2)
  }, { shape: 'none' })
  return { fuse, cell, flare, accu, phone, charger, cores, beam }
}
