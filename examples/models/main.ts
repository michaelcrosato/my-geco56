import { game } from 'geco'
game({
  title: 'Models', look: 'diorama',
  play(g) {
    g.sky({ time: 15 }); g.plane({ size: [60, 0, 60], mat: '#7fae5c' })
    const tower = g.model((m) => {
      m.paint('#b7a68c', 'stone'); m.cylinder(1.1, 2.6, { top: 0.92, sides: 12 }).at(0, 1.3)
      m.around(16, 1.0, (i) => { m.box(0.34, 0.2, 0.14, 0.03).at(0, 0.4 + (i % 4) * 0.55).color(i % 3 ? '#a3937a' : '#c6b69c') })
      m.paint('#8a5a33', 'wood'); m.cylinder(1.35, 0.22, { sides: 12 }).at(0, 2.7); m.around(12, 1.22, () => m.box(0.3, 0.42, 0.16).at(0, 2.98))
      m.around(6, 0.95, () => m.box(0.12, 1.1, 0.12, 0.02).at(0, 3.4))
      m.paint('#c8452f'); m.cylinder(1.5, 1.25, { top: 0.03, sides: 12 }).at(0, 4.5).to('#ff7a4d'); m.paint('gold'); m.ball(0.13).at(0, 5.2)
      m.paint('#4a2d18', 'wood'); m.plate([[-0.32, 0], [0.32, 0], [0.32, 0.7], [0.2, 0.95], [0, 1.05], [-0.2, 0.95], [-0.32, 0.7]], 0.12).at(0, 0, 1.08)
    })
    tower.put({ pos: [0, 0] }); tower.put({ pos: [-9, -8], scale: 0.8 })
    const tree = g.model((m) => { m.paint('#7a4f2e', 'wood'); m.tube([[0, 0, 0], [0.05, 0.7, 0], [-0.05, 1.5, 0.05]], (t) => 0.2 - t * 0.1); m.paint('#5fa83a'); m.blob([[0, 2.1, 0, 0.75], [0.55, 1.9, 0.2, 0.5], [-0.5, 1.85, 0.25, 0.52], [0.1, 1.95, -0.55, 0.5], [0, 2.65, 0, 0.5]], 0.25).noise(0.08, 3).to('#a5d84e') })
    for (let i = 0; i < 14; i++) { const a = i / 14 * 6.28; tree.put({ pos: [Math.cos(a) * (6 + (i % 3)), Math.sin(a) * (6 + (i * 7 % 4))], rot: i, scale: 0.8 + (i % 4) * 0.15 }) }
    const cart = g.model((m) => {
      m.paint('#a8703d', 'wood'); m.box(1.5, 0.12, 2.2).at(0, 0.62); m.both(() => m.row(5, 0.44, () => m.box(0.08, 0.5, 0.36, 0.02), 'z').at(0.72, 0.9)); m.row(3, 0.48, () => m.box(0.42, 0.46, 0.08, 0.02)).at(0, 0.9, -1.06)
      for (const s of [-1, 1]) for (const z of [-0.65, 0.65]) m.part(`wheel${s}${z}`, [s * 0.88, 0.42, z], () => { m.paint('#5b3a20', 'wood'); m.ring(0.36, 0.06).turn(0, 0, Math.PI / 2).at(s * 0.88, 0.42, z); m.around(6, 0, () => m.box(0.05, 0.05, 0.36, 0.01).at(0, 0, 0.18)).turn(0, 0, Math.PI / 2).at(s * 0.88, 0.42, z); m.paint('iron'); m.cylinder(0.09, 0.16).turn(0, 0, Math.PI / 2).at(s * 0.88, 0.42, z) })
      m.paint('#e8b23a'); for (let i = 0; i < 9; i++) m.ball(0.2).at(m.rng.range(-0.5, 0.5), 0.82 + m.rng.range(0, 0.25), m.rng.range(-0.8, 0.8)).color(m.rng.pick(['#f08a2c', '#d7452f', '#e8c13a']))
    }, { wobble: 0.02 })
    cart.put({ pos: [3.4, 2.6], rot: 0.7 })
    g.model((m) => { m.paint('#8f8b84'); for (let i = 0; i < 5; i++) m.rock(m.rng.range(0.7, 1.5), m.rng.range(0.5, 1.1)).at(m.rng.range(-1.2, 1.2), 0, m.rng.range(-0.9, 0.9)) }).put({ pos: [-3.6, 2.4] })
    g.model((m) => { m.paint('iron'); m.cylinder(0.16, 0.2).at(0, 0.1); m.tube([[0, 0, 0], [0, 1.9, 0], [0.1, 2.35, 0], [0.5, 2.45, 0]], 0.05); m.paint('lamp'); m.ball(0.17).at(0.5, 2.22); m.paint('iron'); m.cone(0.26, 0.2, 8).at(0.5, 2.42) }).put({ pos: [-1.9, 3.6] })
    g.light({ pos: [-1.4, 2.2, 3.6], power: 1.2, range: 7 })
    g.camera.look([5.5, 5.2, 10.5], [0, 1.7, 0], 34)
  },
})
