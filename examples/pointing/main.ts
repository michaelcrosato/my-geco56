// Pointing: drag the table, zoom, tap a pad to build, tap a tower to raise it, drag the red pawn. Mouse, fingers, a controller or a TV remote.
import { game, type Entity } from 'geco'
game({
  title: 'Pointing', look: 'diorama',
  controls: { pointer: true, speed: { label: 'Fast' } },
  play(g) {
    g.sky({ time: 14 })
    g.cylinder({ pos: [0, -0.5, 0], r: 21, h: 1, mat: '#8a5f3c' }); g.cylinder({ pos: [0, 0.02, 0], r: 20, h: 0.1, mat: '#93b86c', tag: 'table' })
    for (let i = 0; i < 40; i++) { const a = g.range(0, 6.28), r = g.range(12, 18.5); g.cone({ pos: [Math.sin(a) * r, 1, Math.cos(a) * r], r: g.range(0.6, 1), h: 2, mat: g.pick(['#4f7f4b', '#5d8f50', '#3f6f47']) }) }
    for (const [x, z] of [[-6, -4], [0, -6], [6, -3], [-5, 4], [2, 1], [7, 5]]) g.cylinder({ pos: [x, 0.12, z], r: 1.3, h: 0.16, mat: '#d9cba6', tag: 'pad' })
    const pawn = g.capsule({ pos: [0, 0.95, 7], r: 0.55, h: 1.7, mat: '#d6473c', body: 'kinematic', tag: 'pawn' })
    g.camera.follow([0, 0, 0], { mode: 'iso', distance: 46, pan: true, zoom: [20, 70], bounds: [-14, -14, 14, 14] })

    let held: Entity | undefined
    g.update((dt) => {
      const p = g.input.pointer, time = g.input.down('speed') ? 3 : 1
      if (p.pressed && p.over === pawn) { held = pawn; p.taken = true } // this drag is ours: the table stays still
      if (p.released) held = undefined
      if (held) { held.pos.x = p.ground.x; held.pos.z = p.ground.z }
      if (p.tap && p.over?.is('pad') && !p.over.data.tower) {
        const pad = p.over, tower = pad.data.tower = g.cylinder({ pos: [pad.pos.x, 1.2, pad.pos.z], r: 0.75, h: 2, mat: '#e6e0d2', tag: 'tower' })
        tower.attach(g.cone({ r: 1.05, h: 1.1, mat: '#c9563f', body: 'none' }), [0, 1.55, 0]); tower.scale.setScalar(0.2); g.tween(tower.scale, { x: 1, y: 1, z: 1 }, 0.35, { ease: 'back' }); g.input.rumble(0.3, 0.05)
      }
      for (const t of g.all('tower')) t.yaw += dt * time * 0.4
    })
    g.on('click', 'tower', (t: Entity) => g.tween(t.scale, { y: Math.min(2, t.scale.y + 0.25) }, 0.25, { ease: 'back' }))
  },
})
