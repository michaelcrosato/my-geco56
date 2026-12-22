import { game, KINDS, deg } from 'geco'
game({
  title: 'Creatures', look: 'candy',
  play(g) {
    g.sky({ time: 14.5 }); g.plane({ size: [120, 0, 120], mat: '#a9d08a', pos: [0, 0, 0] })
    const all = Object.keys(KINDS), n = 9
    all.forEach((k, i) => g.creature(k as any, { pos: [((i % n) - (n - 1) / 2) * 1.75, 0, -Math.floor(i / n) * 2.3], rot: 0 }))
    g.camera.look([0, 4.2, 9.5], [0, 0.6, -2.6], 48)
  },
})
