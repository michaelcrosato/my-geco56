// Being somebody: a torch in one hand, a pistol in the other, something in the next room.
import { game } from 'geco'
game({
  title: 'Ward 6', tagline: 'The night shift never signed out.', look: 'horror', controls: ['fire', 'aim', 'reload', 'light', 'interact', 'sprint', 'crouch', 'next', 'journal'],
  menu: { howto: 'Hold [sprint] in the locker to hold your breath.' },
  play(g) {
    const wall = (x: number, z: number, w: number, d: number) => { g.box({ pos: [x, 0.65, z], size: [w, 1.3, d], mat: 'tiles_bathroom' }); g.box({ pos: [x, 2.25, z], size: [w, 1.9, d], mat: 'plaster_peeling' }); g.box({ pos: [x, 1.32, z], size: [w + 0.05, 0.09, d + 0.05], mat: '#2c2420' }) }
    g.plane({ size: [30, 0, 30], mat: 'concrete_worn' }); g.box({ pos: [0, 3.25, 6], size: [9, 0.1, 21], mat: '#3b3833' }); g.sky({ time: 0 }); g.render.sunPower = 0; g.render.ambient = 0.1
    wall(-4, 6, 0.3, 20); wall(4, 6, 0.3, 20); wall(0, -4, 8, 0.3); wall(0, 16, 8, 0.3); wall(-2.5, 5, 3, 0.3); wall(2.5, 5, 3, 0.3)
    g.light({ pos: [2.8, 2.8, 12], color: '#ff3a24', power: 1.1, range: 7, flicker: 0.5 }); g.light({ pos: [-2.6, 2.7, -1.5], color: '#ffd9a0', power: 0.8, range: 5, flicker: 0.15 })
    const hero = g.character('soldier_m', { pos: [0, -2.4], control: true, camera: 'first', speed: 3.4, hp: 100 })
    hero.torch({ battery: 240 }); hero.arm({ kind: 'pistol', ammo: 24, arms: { sleeve: '#4a5560', glove: g.tool.params?.glove ? '#3a2f26' : false } })
    if (g.tool.params?.gun) hero.arm(g.tool.params.gun as any)
    const locker = g.hide({ at: [-3.4, 2.4], rot: Math.PI / 2 }); g.hide({ at: [3, 1], look: 'bed' })
    const file = g.box({ pos: [2.2, 0.95, -3.2], size: [0.22, 0.01, 0.3], mat: '#d9ccaa', tag: 'file' }); g.box({ pos: [2.2, 0.47, -3.2], size: [1.3, 0.94, 0.7], mat: 'planks_old' })
    g.use(file, { label: 'Read', run: () => g.read({ title: 'Ward 6, night of the 14th', look: 'report', date: '14 March 1987, 02:40', stamp: 'CONFIDENTIAL', stained: true, by: 'Dr. E. Harrow', text: 'The patient in bed four stopped breathing at 01:10. At 01:25 he asked for *water*.\n\nHe does not see well. He hears everything. The lockers hold, if you keep still.' }) })
    const it = g.character('zombie_m', { pos: [0, 13], hp: 90, tag: 'enemy', name: 'Bed Four', brain: { kind: 'melee', damage: 34, roam: 3 } })
    g.update(() => g.dread(Math.max(0, 1 - hero.dist(it) / 9) * (it.alive ? 0.8 : 0)))
    it.on('death', () => g.win({ text: 'The ward is quiet.' })); hero.on('death', () => g.lose({ tip: 'He hears better than he sees. Hide, and hold your breath.' })); (g.state as any).test = { hero, it, locker }
  },
})
