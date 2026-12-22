import { game } from 'geco'
// A small crawl: find the key, open the gate, reach the last room.
game({
  title: 'The Sunken Keep', look: 'cinematic',
  play(g, p) {
    const d = g.dungeon({ style: p.style ?? 'dungeon', rooms: p.rooms ?? 9, seed: p.seed ?? 3, level: p.level ?? {} }); (g as any).lv = d
    console.log(d.map.map((r) => r).join('\n')); console.log(d.order.map((r) => r.theme).join(' > '), JSON.stringify(d.ms), d.stills.calls, 'meshes', d.lamps.length, 'lamps', d.keys.map((k) => k.name).join())
    g.camera.look(d.start.clone().setY(1.7), d.order[1].center.clone().setY(1.5), 74)
  },
})
