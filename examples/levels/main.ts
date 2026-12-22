import { game } from 'geco'
// Every style on the same map. Pick one with --params '{"style":"crypt"}'.
const STYLES = ['dungeon', 'castle', 'crypt', 'cave', 'temple', 'sewer', 'mine', 'house', 'tavern', 'office', 'warehouse', 'school', 'hospital', 'scifi', 'station', 'spaceship', 'lab', 'toy', 'blocks', 'platformer', 'village', 'city'] as const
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
    if (['blocks', 'platformer', 'village', 'city'].includes(p.style) || p.o?.ceiling === false) g.sky({ time: p.time ?? 15 })
    const l = g.level(p.map ?? MAP, { style: p.style ?? STYLES[0], ...p.o }); (g as any).lv = l
    console.log(p.style, JSON.stringify(l.ms), l.stills.calls + ' meshes', (l.stills.tris / 1000).toFixed(0) + 'k tris', l.lamps.length + ' lamps', l.rooms.map((r) => r.theme).join(' '))
    g.camera.look(l.at(1, 1).setY(1.7), l.at(4, 4).setY(1.5), 74)
  },
})
