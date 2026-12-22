import { game, deg } from 'geco'
game({
  title: 'Shapes',
  look: 'natural',
  play(g) {
    g.sky({ time: 16.5 })
    g.plane({ size: [80, 0, 80], mat: '#8fb56b', pos: [0, 0, 0], tag: 'ground' })
    g.box({ pos: [-4, 1], size: [2, 2, 2], mat: '#d9694a' })
    g.ball({ pos: [0, 1], r: 1, mat: { color: '#f2f2f2', metal: 1, rough: 0.15 } })
    g.cylinder({ pos: [4, 1], r: 0.8, h: 2.4, mat: 'gold' })
    g.cone({ pos: [2, 5], r: 1, h: 2, mat: 'teal' })
    g.ramp({ pos: [-6, 6], size: [3, 1.5, 5], mat: '#777' })
    g.ring({ pos: [0, 1.5, 6], r: 1.3, mat: { color: '#222', glow: '#ff6a1a', power: 5 } })
    for (let i = 0; i < 40; i++) g.box({ pos: [-2 + (i % 5) * 0.8, 1 + Math.floor(i / 5) * 1.1, -5], size: 0.7, mat: g.pick(['tomato', 'skyblue', 'khaki']), body: 'dynamic' })
    g.camera.follow([0, 1, 0], { mode: 'orbit', distance: 17, pitch: 0.35, yaw: deg(200) })
  },
})
