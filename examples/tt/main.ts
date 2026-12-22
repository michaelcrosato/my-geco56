import { game } from 'geco'
game({ title: 'tt', controls: ['attack', 'block', 'interact'], play(g: any) {
 const l = g.level(['#########', '#...#...#', '#...G...#', '#...#...#', '#########'], { style: 'dungeon', dress: 0, legend: { G: { door: 'gold' } } }); g.L = l
 g.character('knight_m', { pos: l.at(1, 2), control: true, hp: 300, fight: true })
 g.box({ pos: [l.at(1, 1).x, 0.5, l.at(1, 1).z], hp: 10, tag: 'enemy', name: 'near' }); g.box({ pos: [l.at(3, 1).x, 0.4, l.at(3, 1).z], size: 0.8, hp: 10, tag: 'b', name: 'near' }); g.box({ pos: [l.at(3, 3).x, 0.5, l.at(3, 3).z], body: 'static', hp: 10, tag: 'c', name: 'near' })
} })
