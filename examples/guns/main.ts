import { game } from 'geco'
game({
  title: 'Guns', look: 'horror', controls: ['fire', 'aim', 'reload', 'light', 'jump', 'sprint', 'crouch', 'next', 'prev'],
  play(g) {
    g.plane({ size: [40, 0, 40], mat: '#6d6a64' }); g.box({ pos: [0, 3.4, 0], size: [12, 0.2, 40], mat: '#55534e' })
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { g.box({ pos: [s * 3, 1.6, i * 4 - 8], size: [0.4, 3.4, 3.9], mat: '#7a6f62' }); g.box({ pos: [s * 2.7, 0.2, i * 4 - 8], size: [0.2, 0.4, 3.9], mat: '#3c3a36' }) }
    g.box({ pos: [0, 1.6, 14], size: [6, 3.4, 0.4], mat: '#8a5a48' }); g.box({ pos: [1.6, 0.5, 6], size: 1, mat: '#8d6b3f', body: 'dynamic' }); g.box({ pos: [-1.5, 0.4, 9], size: 0.8, mat: '#8d6b3f', body: 'dynamic' })
    g.light({ pos: [0, 2.9, 10], color: '#ff5a3c', power: 0.7, range: 8, flicker: 0.6 })
    const hero = g.character('toy_knight', { pos: [0, 0], tall: 1.8, control: true, camera: 'first', speed: 4, hp: 100 })
    hero.torch({ battery: 120 }); g.sky({ time: 14 }); g.render.sunPower = 0; g.render.ambient = 0.25; const kind = (g.tool.params?.gun ?? 'pistol') as any; hero.arm(kind)
    g.character('toy_barbarian', { pos: [0.6, 9.5], rot: Math.PI, hp: 60, tag: 'enemy', team: 'foe' })
  },
})
