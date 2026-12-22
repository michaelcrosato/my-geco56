import { game } from 'geco'
// Every piece of a playground in one course: reach the flag on the far island.
game({
  title: 'Skyline Dash', look: 'candy', controls: ['jump', 'dash'],
  play(g) {
    g.sky({ time: 16 })
    g.island({ at: [0, 0, 0], r: 6 })
    g.platform({ at: [0, 0.5, 8.5], size: [3, 3] }); g.platform({ at: [0, 1.2, 12.5], size: [3, 3], color: '#4a90e2' })
    g.platform({ move: [[0, 1.6, 16.5], [6, 3, 20]], size: [3, 3], color: '#f2b233' })
    g.island({ at: [12, 3, 22], r: 5, style: 'stone' }); g.hazard('spikes', { at: [10, 3, 22] }); g.hazard('spikes', { at: [12.4, 3, 22], phase: 0.5 })
    g.bridge([16.6, 3, 22], [28, 3, 22], { style: 'rope' }); g.hazard('blade', { at: [22, 2.5, 22], rot: Math.PI / 2, size: 5 })
    g.island({ at: [32, 3, 22], r: 4.6 }); g.spring({ at: [32, 3, 24.6], height: 7 })
    g.platform({ at: [32, 9, 29], size: [4, 4], style: 'stone' }); g.hazard('crusher', { at: [32, 9, 29] })
    for (let i = 0; i < 4; i++) g.platform({ at: [27.5 - i * 3.6, 9, 29], size: [2.4, 2.4], style: 'wood', falls: true })
    g.platform({ at: [11, 9, 29], size: [5, 5], style: 'metal' }); g.hazard('saw', { at: [11, 9, 27.4], move: [[11, 9, 30.6]], seconds: 1.6 }); g.hazard('laser', { at: [8.6, 9, 29], rot: Math.PI / 2, size: 4.6 })
    g.stairs({ from: [5.6, 9, 29], to: [-1, 12, 29], width: 3, style: 'wood', rails: true })
    g.island({ at: [-6, 12, 29], r: 5.4 }); g.hazard('roller', { at: [-3.4, 12, 29], rot: Math.PI / 2, size: 4 }); g.hazard('fire', { at: [-7, 12, 26.5] }); g.fence([[-9, 12, 25], [-10.6, 12, 29], [-9, 12, 33]], 'picket')
    const hero = g.capsule({ pos: [0, 0, -3], h: 1.6, r: 0.35, mat: '#ff7a4a', body: 'none' }); void hero
    g.camera.look([-6, 6, -9], [6, 3, 16], 60)
  },
})
