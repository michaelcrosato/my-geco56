import { game } from 'geco'
// Seen from above: walls in front are cut low, rooms nobody is in step back.
const STYLES = ['dungeon', 'castle', 'crypt', 'temple', 'cave', 'mine', 'sewer', 'tavern', 'house', 'office', 'school', 'hospital', 'warehouse', 'scifi', 'station', 'spaceship', 'lab', 'toy']
game({ title: 'From above', look: 'cinematic', controls: ['attack', 'roll'], play(g, p) {
  const style = p.style ?? 'dungeon'; void STYLES
  const l = g.level(['###############', '#....#.....#..#', '#....+.....:..#', '#....#..*..#..#', '#....#.....#..#', '##+#####+######', '#......#......#', '#..A...:......#', '#......#......#', '###############'], { style: style as any, legend: { A: 'mark' }, seed: 3, cut: p.cut })
  const hero = g.character('knight_m', { pos: l.at(3, 7), control: true, camera: { mode: p.mode ?? 'top' }, hp: 100, fight: true, hold: { right: 'sword_long' } }); void hero
  for (const [c, r] of [[5, 8], [10, 7], [3, 3]]) g.character('orc', { pos: l.at(c, r), hp: 30, tag: 'enemy', brain: { kind: 'melee', sight: 0 } }); (g as any).L = l
  g.telegraph({ shape: 'circle', at: l.at(4, 8), size: 1.6, seconds: 60 })
} })
