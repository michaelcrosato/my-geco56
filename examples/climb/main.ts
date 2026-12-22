import { clockText, game } from 'geco'
import { bot } from './bot'
import { models } from './models'
import { peak } from './peak'
import { ridge } from './ridge'

game({
  title: 'Featherpost', tagline: 'Every letter gets there. Even up there.', look: 'storybook', controls: { jump: true, dash: true, crouch: { label: 'Slide' } }, music: { style: 'orchestral' },
  menu: { levels: [{ id: 'ridge', label: 'Mill Ridge' }, { id: 'peak', label: 'Lantern Peak' }], howto: 'Press [jump] again in the air and hold it to sail. [crouch] slides while you run and crashes down from a jump. Lean on a wall and press [jump] to kick off.' },
  play(g, { level = 1, auto }) {
    const s = g.state, m = models(g), c = (level === 2 ? peak : ridge)(g, m)
    const hero = m.pip.put({ pos: c.start, rot: c.yaw, control: true, camera: c.camera, speed: 7, jump: 2.2, hp: 4, skills: ['wall', 'ledge', 'glide', 'pound', 'slide', 'stomp'], name: 'Pip' })
    hero.skills.glider = '#e0483e'; g.checkpoint(c.start, c.yaw); const run = s.run = g.run(hero, { name: `featherpost/${level}` })
    const back = () => { g.respawn(hero); g.emit('respawned') }
    g.update(() => { if (hero.alive && hero.pos.y < c.floor) { g.fx('splash', [hero.pos.x, 0.2, hero.pos.z], { scale: 1.2 }); g.sfx('splash', { at: hero }); hero.hurt(1, { force: true }); if (hero.alive) back() } })
    hero.on('death', () => g.after(1, () => { hero.revive(); back() }))
    g.zone({ pos: c.at, r: 2.4, once: true, enter: async () => {
      const r = run.finish(); hero.steers = false; hero.move(null); g.player.input.set({ move: [0, 0], hold: [] }); g.sfx('win'); g.fx('confetti', [c.at[0], c.at[1] + 2, c.at[2]], { scale: 1.6 }); hero.bump(5); await g.wait(1.4)
      g.win({ title: r.record && r.before ? 'New record!' : 'Delivered!', text: level === 2 ? 'The keeper reads by his own light.' : 'The mountain post is in.', stats: { Time: clockText(r.time), Letters: `${s.letters} of ${s.all}` }, stars: s.letters >= s.all * 0.9 ? 3 : s.letters >= s.all * 0.6 ? 2 : 1 })
    } })
    const sails = g.find('mill')?.part('sails'); if (sails) g.frame((dt) => { sails.rotation.z -= dt * 0.7 })
    g.hud.bar('health', { value: () => hero.hp, max: 4, icon: 'heart', segments: 4 }); g.hud.count('letters', { value: () => s.letters, max: s.all, icon: 'mail' })
    if (g.demo || auto) bot(g, hero, c.legs)
    s.hero = hero
  },
})
