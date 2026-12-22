import { game } from 'geco'
game({
  title: 'Biomes',
  play(g) {
    const [biome, view] = [g.tool.biome ?? 'meadow', g.tool.view ?? 'eye']
    g.world({ biome })
    const h = g.groundAt(0, 0)
    if (view === 'eye') g.camera.look([0, h + 1.8, -2], [0, h + 2.2, 30], 60)
    else if (view === 'hill') g.camera.look([-60, h + 26, -60], [10, h - 2, 10], 55)
    else g.camera.look([0, 210, -150], [0, 0, 10], 50)
  },
})
