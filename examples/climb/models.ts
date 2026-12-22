import type { Game } from 'geco'
/** Everything of its own that this world is made of. */
export function models(g: Game) {
  const red = '#e0483e', cream = '#fff1d6', navy = '#2b3d63', wood = '#a8744a', stone = '#b9b2a6'
  return {
    /** Pip, the postman: round, quick, with a cap, a satchel and a long scarf. */
    pip: g.model((m) => {
      m.paint(red, 'cloth'); m.ball(0.34).scale(1, 0.98, 0.9).at(0, 0.52, 0); m.paint(cream); m.ball(0.29).scale(1, 0.95, 0.92).at(0, 0.86, 0.02)
      m.paint('#ffd0b0'); m.ball(0.05).at(0, 0.84, 0.29); m.paint(navy, 'cloth'); m.cylinder(0.3, 0.16, { top: 0.27, bevel: 0.05 }).at(0, 1.05, 0); m.box(0.4, 0.04, 0.22, 0.02).at(0, 0.985, 0.27); m.paint('#ffd23f', 'gold'); m.ball(0.05).at(0, 1.06, 0.28)
      m.paint('#8a5a36', 'cloth'); m.box(0.16, 0.3, 0.34, 0.05).at(-0.36, 0.45, -0.04); m.box(0.18, 0.14, 0.36, 0.04).at(-0.365, 0.54, -0.04); m.ring(0.325, 0.025).scale(1, 1.05, 1).turn(0, Math.PI / 2, 0).turn(0, 0, 0.75).at(0, 0.54, 0); m.paint(cream); m.box(0.03, 0.12, 0.2, 0.01).at(-0.37, 0.64, -0.04)
      m.paint('#20283a'); m.part('eye_l', [0.11, 0.88, 0.28], () => m.ball(0.048).scale(1, 1.4, 0.6).at(0.11, 0.88, 0.275)); m.part('eye_r', [-0.11, 0.88, 0.28], () => m.ball(0.048).scale(1, 1.4, 0.6).at(-0.11, 0.88, 0.275))
      for (const [n, s] of [['l', 1], ['r', -1]] as const) {
        m.part('leg_' + n, [s * 0.14, 0.3, 0], () => { m.paint(navy, 'cloth'); m.cylinder(0.085, 0.24).at(s * 0.14, 0.2, 0); m.paint('#6b3f2a'); m.box(0.17, 0.12, 0.28, 0.05).at(s * 0.14, 0.06, 0.04) })
        m.part('arm_' + n, [s * 0.31, 0.66, 0], () => { m.paint(red, 'cloth'); m.capsule(0.08, 0.32).turn(0, 0, s * 0.35).at(s * 0.36, 0.54, 0); m.paint(cream); m.ball(0.085).at(s * 0.41, 0.38, 0.01) })
      }
      m.paint('#ffc23d', 'cloth'); m.ring(0.25, 0.07).turn(Math.PI / 2, 0, 0).at(0, 0.71, 0); m.part('scarf', [0.06, 0.71, -0.24], () => { m.box(0.15, 0.5, 0.045, 0.02).turn(0.5, 0, 0).at(0.06, 0.5, -0.36); m.box(0.13, 0.36, 0.04, 0.02).turn(0.75, 0, 0.12).at(-0.04, 0.57, -0.36) })
    }),
    letter: g.model((m) => { m.paint(cream); m.box(0.62, 0.42, 0.05, 0.02); m.paint('#e9d3a8'); for (const s of [1, -1]) m.plate([[-0.3, 0.2], [0.3, 0.2], [0, -0.03]], 0.02).at(0, 0, s * 0.03); m.paint(red, 'gloss'); for (const s of [1, -1]) m.cylinder(0.075, 0.03).turn(Math.PI / 2, 0, 0).at(0, 0, s * 0.045) }),
    postbox: g.model((m) => {
      m.paint(red, 'gloss'); m.cylinder(0.34, 1.25, { bevel: 0.04 }).at(0, 0.72, 0); m.cylinder(0.41, 0.12, { bevel: 0.04 }).at(0, 1.38, 0); m.ball(0.34).scale(1, 0.42, 1).at(0, 1.42, 0); m.paint('#23262e'); m.cylinder(0.4, 0.14).at(0, 0.07, 0); m.box(0.34, 0.06, 0.05).at(0, 1.12, 0.33); m.paint(cream); m.box(0.3, 0.3, 0.03, 0.01).at(0, 0.8, 0.335)
      m.part('flag', [0.36, 1.1, 0], () => { m.paint('#ffd23f'); m.box(0.05, 0.5, 0.05).at(0.38, 0.9, 0); m.box(0.05, 0.2, 0.32, 0.02).at(0.38, 0.72, 0.14) })
    }),
    mill: g.model((m) => {
      m.paint('#e9dcc3', 'stone'); m.cylinder(2.6, 8, { top: 1.75, sides: 12, bevel: 0.1 }).at(0, 4, 0); m.paint(stone, 'stone'); m.cylinder(2.85, 0.8, { sides: 12 }).at(0, 0.4, 0); m.paint(wood, 'wood'); m.cylinder(2.35, 0.22, { sides: 12 }).at(0, 7.95, 0); m.paint('#c4553a', 'wood'); m.cone(2.25, 2.6, 12).at(0, 9.3, 0).to('#f0835a')
      m.paint('#5a3a28', 'wood'); m.box(1.1, 1.9, 0.2, 0.08).at(0, 1.6, 2.5); m.paint('lamp'); for (const [x, y] of [[0.9, 4.2], [-0.9, 5.6]]) m.box(0.55, 0.75, 0.2, 0.06).at(x, y, 2.05)
      m.part('sails', [0, 7.6, 2.5], () => { m.paint('#5a3a28', 'wood'); m.cylinder(0.32, 0.9).turn(Math.PI / 2, 0, 0).at(0, 7.6, 2.3); for (let i = 0; i < 4; i++) m.group(() => { m.paint(wood, 'wood'); m.box(0.16, 4.6, 0.12).at(0, 2.5, 0); for (let k = 0; k < 6; k++) m.box(1.1, 0.07, 0.06).at(0.5, 1.2 + k * 0.66, 0); m.paint(cream, 'cloth'); m.box(0.95, 3.5, 0.03).at(0.52, 2.85, -0.03) }).turn(0, 0, i * Math.PI / 2 + 0.3).at(0, 7.6, 2.72) })
    }),
    /** A block of old masonry with a grassy top: w wide, h high, d deep, top at 0. */
    block: (w: number, h: number, d = 3.4, round = false) => g.model((m) => {
      m.paint(stone, 'stone'); m.box(w - 0.12, h - 0.2, d - 0.12, 0.08).at(0, -h / 2 - 0.1, 0); const rows = Math.max(1, Math.round(h / (round ? 1.6 : 0.8))); for (const side of round ? [0, 1, 2, 3] : [0]) m.group(() => { const W = side % 2 ? d : w, D = side % 2 ? w : d; for (let i = 0; i < rows; i++) for (let k = 0, n = Math.max(1, Math.round(W / (round ? 2.4 : 1.3))); k < n; k++) if (m.rng.next() < 0.75) { m.paint(m.rng.pick(['#c9c1b3', '#aaa396', '#bdb09b', '#a5a7a4']), 'stone'); m.box(W / n * 0.92, h / rows * 0.84, 0.16, 0.05).at((k + 0.5 + (i % 2 ? 0.2 : -0.2) * (n > 1 ? 1 : 0)) * W / n - W / 2, -0.2 - (i + 0.5) * (h - 0.2) / rows, D / 2 - 0.05) } }).turn(0, side * Math.PI / 2, 0)
      m.paint('#4f8f3c', 'cloth'); m.box(w + 0.1, 0.3, d + 0.1, 0.12).at(0, -0.15, 0).to('#74b04a'); m.paint('#4a8636', 'cloth'); for (const side of round ? [0, 1, 2, 3] : [0]) m.group(() => { const W = side % 2 ? d : w, D = side % 2 ? w : d; for (let x = -W / 2 + 0.2; x < W / 2; x += round ? 0.6 : 0.34) m.ball((round ? 0.27 : 0.17) + m.rng.next() * 0.07, 7).scale(1, 0.9 + m.rng.next() * 0.4, 0.6).at(x, round ? -0.48 : -0.38, D / 2 + 0.02) }).turn(0, side * Math.PI / 2, 0)
      // Tufts and flowers: all over wide rocks, behind the way and at its edge on narrow ones.
      for (let i = 0; i < w * d * (round ? 0.9 : 0.9); i++) {
        const x = (m.rng.next() - 0.5) * (w - 0.5), z = round ? (m.rng.next() - 0.5) * (d - 0.5) : m.rng.next() < 0.75 ? -d / 2 + 0.25 + m.rng.next() * 0.7 : d / 2 - 0.2; m.paint(m.rng.pick(['#8fce58', '#a5dc68', '#78b84a']), 'cloth')
        for (let k = 0; k < 4; k++) m.cone(0.055, 0.2 + m.rng.next() * 0.2, 4).turn((m.rng.next() - 0.5) * 0.7, 0, (m.rng.next() - 0.5) * 0.9).at(x + (k - 1.5) * 0.07, 0.13, z + (m.rng.next() - 0.5) * 0.12)
        if (m.rng.next() < 0.3) { m.paint(m.rng.pick(['#fff4dc', '#ffd23f', '#ff9db5'])); m.ball(0.065, 6).scale(1, 0.6, 1).at(x, 0.36, z); m.paint('#5e9a3f'); m.cylinder(0.012, 0.36, { sides: 4, bevel: 0 }).at(x, 0.18, z) }
      }
      if (h > 3 && !round) { m.paint('#4f8a36', 'cloth'); for (let i = 0; i < w * 1.5; i++) { const x = (m.rng.next() - 0.5) * (w - 0.4), l = 0.8 + m.rng.next() * Math.min(2, h * 0.3); for (let k = 0; k < l * 5; k++) m.ball(0.09, 5).scale(1.2, 0.8, 0.6).at(x + Math.sin(k * 1.3 + i) * 0.06, -0.35 - k * 0.2, d / 2 + 0.06) } }
    }, { shape: 'none', fade: 0.4 }),
    /** A heavy timber beam across the way, to slide under. */
    gate: g.model((m) => { m.paint(wood, 'wood'); m.box(1.1, 1.5, 3, 0.08).at(0, 1.6, 0); m.paint('#7c5234', 'wood'); for (const z of [1.55, -1.55]) m.box(0.34, 3.3, 0.3, 0.05).at(0, 1.65, z); m.paint('#ffd23f'); for (const y of [1.05, 1.65]) m.box(1.14, 0.16, 3.02, 0.02).at(0, y, 0); m.paint('#6a7078', 'iron'); for (const x of [-0.35, 0.35]) for (const y of [1.35, 2.1]) m.ball(0.07, 7).at(x, y, 1.52) }, { shape: 'none' }),
    arrow: g.model((m) => { m.paint('#7c5234', 'wood'); m.box(0.14, 1.5, 0.14).at(0, 0.75, 0); m.paint(cream, 'wood'); m.plate([[-0.55, -0.2], [0.4, -0.2], [0.68, 0], [0.4, 0.2], [-0.55, 0.2]], 0.1).at(0, 1.35, 0.1); m.paint(red); m.plate([[-0.35, -0.05], [0.2, -0.05], [0.2, -0.12], [0.42, 0], [0.2, 0.12], [0.2, 0.05], [-0.35, 0.05]], 0.03).at(0, 1.35, 0.17) }),
    lighthouse: g.model((m) => {
      for (let i = 0; i < 6; i++) { m.paint(i % 2 ? red : cream, 'stone'); m.cylinder(2.1 - i * 0.17, 1.8, { top: 1.96 - i * 0.17, sides: 20, bevel: 0.02 }).at(0, 0.9 + i * 1.8, 0) } m.paint(navy, 'iron'); m.cylinder(1.7, 0.2, { sides: 20 }).at(0, 10.9, 0); m.around(14, 1.6, () => m.cylinder(0.035, 0.8).at(0, 11.35, 0)); m.ring(1.6, 0.045).turn(Math.PI / 2, 0, 0).at(0, 11.75, 0)
      m.paint('lamp'); m.cylinder(0.72, 1.5, { sides: 14 }).at(0, 11.75, 0); m.paint(navy, 'iron'); m.around(7, 0.78, () => m.cylinder(0.04, 1.5).at(0, 11.75, 0)); m.cone(1.15, 1, 14).at(0, 13, 0); m.ball(0.16).at(0, 13.6, 0); m.paint('#5a3a28', 'wood'); m.box(1, 1.8, 0.3, 0.1).at(0, 0.95, 2)
    }),
    button: g.model((m) => { m.paint(stone, 'stone'); m.cylinder(1.5, 0.3, { sides: 16 }).at(0, 0.15, 0); m.part('plate', [0, 0.3, 0], () => { m.paint('#ffd23f'); m.cylinder(1.15, 0.3, { sides: 16 }).at(0, 0.42, 0); m.paint(red); m.ring(0.6, 0.08).turn(Math.PI / 2, 0, 0).at(0, 0.57, 0); m.ball(0.2).scale(1, 0.4, 1).at(0, 0.57, 0) }) }, { shape: 'none' }),
  }
}
export type Models = ReturnType<typeof models>
