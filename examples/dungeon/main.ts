import { game, type Place } from 'geco'
// A small crawl: find the keys, open the gates, beat what waits in the last room. The whole place comes from one call.
const FOES = [['goblin', 24, 6, 1.5], ['zombie_m', 40, 9, 1.9], ['orc', 70, 13, 2.1]] as const
game({
  title: 'The Sunken Keep', tagline: 'Three gates. One king.', look: 'cinematic', controls: ['attack', 'block', 'roll', 'jump', 'sprint', 'interact'],
  play(g, p) {
    const s = g.state; s.gold = 0
    const foe = (at: Place, kind: number, scale = 1) => { const [model, hp, damage, tall] = FOES[kind]; return g.character(model, { pos: at, rot: g.range(0, 6), hp: hp * scale, tall: tall * (scale > 1 ? 1.25 : 1), tag: 'enemy', team: 'foe', brain: { kind: 'melee', damage, roam: 3, signs: true } }) }
    const d = g.dungeon({
      style: p.style ?? 'dungeon', rooms: p.rooms ?? 9, seed: p.seed ?? 5, keys: 2, secrets: 1,
      enemy: (at, depth) => foe(at, Math.min(2, Math.floor(depth * 2.2 + g.range(0, 0.9)))),
      treasure: (at, value) => {
        const chest = g.prop('chest', { pos: at, rot: g.range(0, 6), body: 'static' })
        g.use(chest, { label: 'Open', once: true, run: () => { g.fx('sparkle', chest); for (let i = 0; i < 4 + value * 6; i++) g.pickup({ shape: i % 5 ? 'coin' : 'gem', pos: [at.x + g.range(-1.3, 1.3), at.y, at.z + g.range(-1.3, 1.3)], magnet: 4, get: () => { s.gold += i % 5 ? 5 : 25 } }) } })
      },
      exit: (at) => {
        const king = foe(at, 2, 5); g.brain(king, 'boss', { damage: 16, phases: [{ below: 1, pattern: ['combo', 'slam', 'rest'] }, { below: 0.5, pace: 1.2, pattern: ['charge', 'spin', 'slam', 'rest'] }] })
        king.on('alert', () => g.hud.boss(king, 'The Drowned King')); king.on('death', () => g.after(1.5, () => g.win({ text: 'The keep is yours.', stats: { Gold: s.gold, Time: `${Math.round(g.time)} s` }, stars: hero.hp > 60 ? 3 : hero.hp > 25 ? 2 : 1 })))
      },
    })
    const hero = g.character('knight_m', { pos: d.start, control: true, hp: 100, hold: { right: 'sword_long', left: 'shield_round' }, fight: true, team: 'hero' }); hero.face(d.order[1].center)
    g.hud.bar('health', hero); g.hud.count('gold', { value: () => s.gold, icon: 'coin' }); g.hud.goal(d.keys.length ? 'Find the *keys*' : 'Find the *king*', { at: null }) // to find them is the game: nothing shows where
    let left = d.keys.length; g.on('key', (name: string) => { if (--left) g.hud.goal(`The ${name} gate is open`, { at: null }); else g.hud.goal('Face the *Drowned King*', { at: d.end }) })
    g.on('death', 'enemy', (e) => { if (g.chance(0.4)) g.pickup({ shape: 'heart', pos: e.pos, magnet: 3, life: 15, get: () => hero.heal(20) }) })
    hero.on('death', () => g.lose({ text: 'The water closes over you.' }))
  },
})
