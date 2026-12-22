// A yard to try the controls in: walk, look, jump, dash, knock crates about, use the lamps. Plays on every device without a word about any.
import { game, vec, clamp } from 'geco'
game({
  title: 'Training yard', look: 'storybook',
  controls: { attack: { label: 'Push', icon: 'push' }, jump: true, dash: true, interact: true, sprint: true },
  play(g) {
    g.sky({ time: 16.4 })
    g.plane({ size: [120, 0, 120], mat: '#8fb465', tag: 'ground' })
    g.cylinder({ pos: [0, 0.02, 0], r: 13, h: 0.12, mat: '#d8c39a' })
    for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2, p = vec(Math.sin(a) * 14, 1.6, Math.cos(a) * 14); g.cylinder({ pos: [p.x, p.y, p.z], r: 0.45, h: 3.2, mat: '#cfc6b4' }); g.box({ pos: [p.x, 3.35, p.z], size: [1.2, 0.3, 1.2], rot: a, mat: '#b9ae98' }) }
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4 - y; x++) g.box({ pos: [(x - (3 - y) / 2) * 1.15, 0.6 + y * 1.05, 7], size: 1, mat: g.pick(['#c98a4b', '#d79a58', '#b87a40']), body: 'dynamic', tag: 'crate' })
    for (const x of [-6, 6]) {
      const post = g.cylinder({ pos: [x, 0.7, 3], r: 0.22, h: 1.4, mat: '#5b4a3c', tag: 'lamp' }), glass = g.ball({ pos: [x, 1.62, 3], r: 0.3, mat: { color: '#ffe2a0', glow: '#ffb648', power: 0.2 } })
      const light = g.light({ pos: [x, 1.7, 3], color: '#ffb35c', power: 0, range: 11 }); post.data.use = () => { light.power = light.power ? 0 : 1.6; glass.flash(light.power ? '#fff2c8' : null, 1, Infinity) }
    }

    const hero = g.capsule({ pos: [0, 0.85, -4], r: 0.42, h: 1.6, mat: '#3f7fd0', body: 'kinematic', tag: 'hero' })
    hero.attach(g.box({ size: [0.5, 0.2, 0.2], mat: '#f3efe6', body: 'none' }), [0, 0.42, 0.34])
    g.player.entity = hero; g.camera.follow(hero, { mode: 'third', zoom: [3, 10] })
    const speed = vec(); let rest = 0

    g.update((dt) => {
      const i = g.input, ground = hero.pos.y <= 0.86, run = i.down('sprint') ? 9 : 5.5
      // dir is the stick already turned by the camera, so this is all it takes to walk where the player looks.
      speed.x += (i.dir.x * run - speed.x) * Math.min(1, dt * (ground ? 12 : 4)); speed.z += (i.dir.z * run - speed.z) * Math.min(1, dt * (ground ? 12 : 4)); speed.y -= 24 * dt
      // Pressed up to 0.12 seconds before landing still jumps.
      if (ground && i.pressed('jump', 0.12)) { speed.y = 9; i.rumble(0.2, 0.08) }
      rest = Math.max(0, rest - dt); if (rest <= 0 && i.pressed('dash')) { rest = 1.2; speed.addScaledVector(i.dir.lengthSq() ? i.dir : hero.forward, 16); i.rumble(0.5, 0.15) }
      hero.pos.addScaledVector(speed, dt); if (hero.pos.y < 0.85) { hero.pos.y = 0.85; speed.y = Math.max(0, speed.y) }
      const out = Math.hypot(hero.pos.x, hero.pos.z); if (out > 12.6) { hero.pos.x *= 12.6 / out; hero.pos.z *= 12.6 / out }
      if (i.dir.lengthSq() > 0.01) hero.face(hero.pos.clone().add(i.dir), 14, dt)
      if (i.pressed('attack')) for (const c of g.near(hero, 3, 'crate')) c.body!.impulse(hero.dirTo(c).multiplyScalar(c.body!.mass * 9).setY(c.body!.mass * 3))
      const lamp = g.nearest(hero, 'lamp', 2.4); if (lamp && i.pressed('interact')) lamp.data.use()
      // The touch buttons say what can be done now.
      g.inputs.button('interact', { show: !!lamp, label: 'Light' }); g.inputs.button('dash', { ready: clamp(1 - rest / 1.2) })
    })
  },
})
