// One to four people at one machine: controllers, both halves of the keyboard, the screen. Press any button to join; the rest are computer players.
import { game, vec, type Entity } from 'geco'
game({
  title: 'Couch', look: 'candy',
  controls: { jump: true, dash: true },
  players: { min: 1, max: 4, bots: true },
  play(g) {
    g.sky({ time: 13 })
    g.cylinder({ pos: [0, -1, 0], r: 11, h: 2, mat: '#f2d9b8' }); g.cylinder({ pos: [0, -4, 0], r: 8, h: 4, mat: '#c98d6a' })
    const balls = g.players.map((p, i) => { const a = i * Math.PI / 2, e = p.entity = g.ball({ pos: [Math.sin(a) * 5, 1, Math.cos(a) * 5], r: 0.9, mat: p.color, body: 'dynamic', mass: 20, bounce: 0.7, drag: 0.6, tag: 'ball', data: { rest: 0 } }); return e })
    g.camera.follow(balls, { mode: 'group', distance: 26, zoom: [20, 34], pitch: 0.85 })

    // Anyone may take a computer player's place at any time.
    g.inputs.joining((device) => { const p = g.inputs.join(device); if (p) { p.entity!.tint('#ffffff', 0.6); g.after(0.4, () => p.entity!.tint(null)); p.input.rumble(0.6, 0.2) } })
    for (const p of g.players) if (p.bot) p.think = () => {
      const me = p.entity!, foe = g.nearest(me, 'ball', 30, me), edge = me.dist([0, 0]) > 7, to = edge || !foe ? me.dirTo([0, 0]) : me.dirTo(foe)
      p.input.set({ dir: to, press: !edge && foe && me.dist(foe) < 3 && g.chance(0.05) ? ['dash'] : [] })
    }
    g.update((dt) => {
      for (const p of g.players) {
        const e = p.entity as Entity, i = p.input; e.data.rest -= dt
        e.body!.force(vec(i.dir.x, 0, i.dir.z).multiplyScalar(420))
        if (i.pressed('jump', 0.1) && Math.abs(e.vel.y) < 0.5 && e.pos.y < 1.1) e.vel.y = 9
        if (e.data.rest <= 0 && i.pressed('dash')) { e.data.rest = 1; e.push(i.dir.clone().multiplyScalar(11)); i.rumble(0.7, 0.15) }
        if (e.pos.y < -8) { e.pos.set(0, 6, 0); e.vel.set(0, 0, 0); p.score++ }
      }
    })
  },
})
