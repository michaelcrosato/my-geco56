// A small place made of sound: a fire you can find by ear, a kart that passes, a guard who talks, and music that follows danger.
import { game, vec } from 'geco'
game({
  title: 'Sounds', look: 'storybook',
  controls: ['jump', 'interact'],
  sounds: { splashy: { like: 'splash', seconds: 0.5 }, buzz: { wave: 'saw', freq: 90, seconds: 0.4, drive: 0.4, room: 0.2 } },
  play(g) {
    g.sky({ time: 18.5 })
    g.plane({ size: 90, mat: '#7fa35c', tag: 'ground', name: 'meadow grass' })
    const hero = g.capsule({ pos: [0, 0.8, -4], mat: '#e8b04a', body: 'none', tag: 'hero' }), fire = g.cone({ pos: [-7, 0.5, 5], r: 0.8, h: 1, mat: { color: '#ff7a2a', glow: '#ff5a10', power: 3 }, name: 'campfire' }), wolf = g.box({ pos: [16, 0.6, 14], size: [0.7, 1.2, 1.8], mat: '#4a4f5c' }), guard = g.capsule({ pos: [6, 0.9, 4], mat: '#5b7fc7', h: 1.8 }), kart = g.box({ pos: [0, 0.4, 12], size: [1.2, 0.6, 2], mat: '#d9443a', body: 'none' })
    for (let i = 0; i < 5; i++) g.box({ pos: [-3 + i * 0.05, 4 + i * 1.6, 9], size: 0.9, mat: 'peru', body: 'dynamic', name: 'wooden crate' })
    g.camera.follow(hero, { mode: 'third', distance: 8, yaw: 0 })
    g.light({ on: fire, color: '#ff9a4a', power: 2, range: 12, flicker: 0.5 })

    g.music({ style: 'folk', intensity: 0.2 }); g.ambience('meadow')
    g.sfx('campfire', { at: fire, loop: true, range: 16 })
    const motor = g.audio.engine('kart', { at: kart })
    g.every(7, () => { g.audio.voice(g.pick(['Halt! Who goes there?', 'Lovely evening, is it not?', 'I heard a wolf in the hills.']), { kind: 'elder', at: guard }) })
    g.every(9, () => g.sfx('wolf_howl', { at: wolf, range: 90 }))
    g.on('touch', 'hero', 'coin', (_h, c) => { g.sfx('coin', { at: c }); c.remove() })

    let step = 0
    g.update((dt) => {
      const t = g.time * 0.9, dir = vec(Math.sin(g.time * 0.35), 0, Math.cos(g.time * 0.35)); hero.pos.addScaledVector(dir, dt * 3.2); hero.yaw = Math.atan2(dir.x, dir.z)
      if ((step += dt * 3.2) > 1.5) { step = 0; hero.emit('step') }
      const speed = 0.55 + 0.45 * Math.sin(t * 0.7); kart.pos.set(Math.sin(t) * 13, 0.4, 10 + Math.cos(t) * 13); kart.yaw = t + Math.PI / 2; motor.set(speed, speed > 0.5 ? 1 : 0.2)
      g.music.mood(1 - Math.min(1, hero.dist(wolf) / 24))
    })
  },
})
