import { game } from 'geco'
// Every style on the same map. Pick one with --params '{"style":"crypt"}'.
const STYLES = ['dungeon', 'castle', 'crypt', 'cave', 'temple', 'sewer', 'mine', 'house', 'barn', 'tavern', 'office', 'warehouse', 'school', 'hospital', 'scifi', 'station', 'spaceship', 'lab', 'toy', 'blocks', 'platformer', 'village', 'city'] as const
const MAP = `
  ##############
  #....#.......#
  #....#.......#
  #....+.......#
  #....#..~~...#
  ##+###..~~...#
  #....#.......#
  #....###+#####
  #....+.......#
  #....#.......#
  ##############`
game({
  title: 'Levels', look: 'cinematic',
  play(g, p) {
    if (p.show || ['blocks', 'platformer', 'village', 'city'].includes(p.style) || p.o?.ceiling === false) g.sky({ time: p.time ?? 15 })
    // Whole places: --params '{"show":"village"}', 'building', 'arena' or 'city'.
    if (p.show === 'village') { g.plane({ size: [400, 0, 400], mat: 'grass_meadow' }); (g as any).lv = g.village({ houses: 12, seed: p.seed ?? 1, ...p.o }); g.camera.look([22, 9, 30], [0, 2, 0], 60); return }
    if (p.show === 'building') { g.plane({ size: [400, 0, 400], mat: 'grass_meadow' }); (g as any).lv = g.building({ style: 'village', enterable: true, floors: 2, size: [16, 12], seed: p.seed ?? 1, ...p.o }); g.camera.look([12, 6, 18], [0, 3, 0], 60); return }
    if (p.show === 'arena') { g.plane({ size: [400, 0, 400], mat: 'sand_desert' }); (g as any).lv = g.arena({ r: 14, style: 'dungeon', cover: 5, gates: 3, ...p.o }); g.camera.look([0, 14, 20], [0, 0, 0], 60); return }
    if (p.show === 'city') { const c = g.city({ blocks: [3, 3], seed: p.seed ?? 1, ...p.o }); (g as any).lv = c; g.camera.look(c.streets[4].clone().setY(1.7), c.streets[6].clone().setY(4), 70); return }
    const l = g.level(p.map ?? MAP, { style: p.style ?? STYLES[0], ...p.o }); (g as any).lv = l
    console.log(p.style, JSON.stringify(l.ms), l.stills.calls + ' meshes', (l.stills.tris / 1000).toFixed(0) + 'k tris', l.lamps.length + ' lamps', l.rooms.map((r) => r.theme).join(' '))
    g.camera.look(l.at(1, 1).setY(1.7), l.at(4, 4).setY(1.5), 74)
  },
})
