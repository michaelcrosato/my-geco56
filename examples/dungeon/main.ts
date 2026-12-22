import { game, type Character } from 'geco'
// A small crawl: find the key, open the gate, beat what waits in the last room. The whole place comes from one call.
const STYLES = ['dungeon', 'crypt', 'cave', 'castle'] as const
game({
  title: 'The Sunken Keep', look: 'cinematic', controls: ['attack', 'block', 'roll', 'jump', 'sprint'],
  play(g, p) {
    let hero: Character
    const foe = (at: any, model: string, hp: number, tall?: number) => {
      const e = g.character(model, { pos: at, rot: g.range(0, 6), hp, tall, tag: 'enemy', team: 'foe', speed: 3 })
      e.update = () => { if (!e.alive || !hero.alive || d.roomAt(e.pos) !== d.roomAt(hero.pos)) { e.move({ x: 0, z: 0 }); return } const r = e.dist(hero); e.face(hero, 8); if (r > 1.6) e.move(e.dirTo(hero)); else { e.move({ x: 0, z: 0 }); if (g.chance(0.03)) e.strike({ damage: 6 }) } }
      return e
    }
    const d = g.dungeon({
      style: p.style ?? STYLES[0], rooms: p.rooms ?? 9, seed: p.seed ?? 5, level: p.level ?? {},
      enemy: (at, depth) => foe(at, g.pick(['goblin', 'zombie_m', 'orc']), 16 + depth * 24),
      treasure: (at, value) => { for (let i = 0; i < 3 + value * 2; i++) g.pickup({ shape: i % 4 ? 'coin' : 'gem', pos: [at.x + g.range(-1.2, 1.2), at.y, at.z + g.range(-1.2, 1.2)], magnet: 3, get: () => { g.state.gold = (g.state.gold ?? 0) + 1 } }) },
      exit: (at) => { foe(at, 'orc', 120, 2.5).on('death', () => { g.after(1.5, () => (g as any).win?.('The keep is yours')) }) },
    })
    hero = g.character('knight_m', { pos: d.start, control: true, camera: 'third', hp: 100, fight: true, team: 'hero' }); hero.face(d.order[1].center); (g as any).lv = d
  },
})
