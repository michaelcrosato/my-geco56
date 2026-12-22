import { game } from 'geco'
const TOWERS = {
  archer: { label: 'Archers', icon: 'bow_arrow', cost: 50, text: 'Quick, hits fliers', model: 'toy_mini_tower_1_blue', range: 5, rate: 1.6, damage: 8, color: '#ffe08a' },
  cannon: { label: 'Cannon', icon: 'cannon', cost: 80, text: 'Slow, hits a crowd', model: 'toy_mini_tower_2_red', range: 4.4, rate: 0.6, damage: 22, color: '#ff8a4a' },
}
game({
  title: 'Little Towers', look: 'diorama', controls: { pointer: true, confirm: true, cancel: true },
  play(g) {
    const s = g.state = { gold: 200, lives: 10, wave: 0 }
    g.sky({ time: 15.5 }); g.box({ pos: [0, -0.5, 0], size: [22, 1, 15], mat: '#86b957', round: 0.25 }); g.plane({ size: [120, 0, 120], pos: [0, -1, 0], mat: 'planks_old' })
    const way = g.route([[-11, -4], [-5, -4], [-3, 0], [-6, 4], [0, 5], [3, 1], [1, -4], [6, -5], [8, 0], [11, 2]]); way.road({ width: 1.5, mat: '#d9b47c', edge: '#b98d54' })
    for (const [x, z] of [[-6, -1.6], [-2, -4.4], [-1, 2], [1, -1], [4.5, -2.4], [5.4, 2.6], [-8, 1.6], [8.6, -3]]) g.cylinder({ pos: [x, z], r: 0.75, h: 0.16, mat: '#c9b48f', tag: 'pad' })
    g.scatter?.(['toy_tree_1'], { count: 20 })
    const pads = g.picker({ from: 'pad', pick: async (pad) => {
      if (pad.data.tower) return
      const id = await g.wheel(pad, Object.entries(TOWERS).map(([id, t]) => ({ id, ...pickKeys(t), off: s.gold < t.cost })), { title: 'Build' }) as keyof typeof TOWERS | null
      if (!id) return
      const t = TOWERS[id]; s.gold -= t.cost; const e = g.prop(t.model, { pos: pad.pos.toArray() as any, scale: 1.1 }); pad.data.tower = e; e.turret({ range: t.range, rate: t.rate, damage: t.damage, turns: false, muzzle: [0, 2, 0], shot: { color: t.color, blast: id === 'cannon' ? 1.2 : undefined } })
    } })
    g.every(1.1, () => { const e = g.character('toy_barbarian', { hp: 30, tag: 'enemy', team: 'foe', tall: 1 }); e.follow(way, { speed: 1.5, side: g.range(-0.3, 0.3), done: () => { s.lives--; e.remove() } }) })
    g.camera.look([0, 15, 15.5], [0, 0, 0.6], 38); void pads
  },
})
const pickKeys = (t: any) => ({ label: t.label, icon: t.icon, cost: t.cost, text: t.text })
