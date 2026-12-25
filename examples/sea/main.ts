// The sea from everywhere: at the wheel of a boat, from the beach, from a cliff and from a plane, in four kinds of weather. V changes the view, N the weather. ./geco shot sea --params '{"view":"plane","sky":"storm"}'
import { game } from 'geco'

const VIEWS = ['boat', 'beach', 'cliff', 'plane'] as const, SKIES = { noon: { time: 12, weather: 'fair', waves: 0.5 }, golden: { time: 18.1, weather: 'fair', waves: 0.35, sunYaw: 0.15 }, moon: { time: 22, weather: 'clear', waves: 0.25, sunYaw: 0.15 }, storm: { time: 15, weather: 'storm', waves: 1.5 } } as const
const next = <T>(list: readonly T[], now: T) => list[(list.indexOf(now) + 1) % list.length]

game({
  title: 'The Sea', controls: { gas: true, brake: true, view: { key: 'KeyV', pad: 'y', label: 'View' }, sky: { key: 'KeyN', pad: 'x', label: 'Weather' } },
  play(g, { view = 'boat', sky = 'noon' }: { view?: typeof VIEWS[number]; sky?: keyof typeof SKIES }) {
    const { waves, ...air } = SKIES[sky], w = g.world({ biome: 'beach', waves: 1.5, time: air.time, weather: air.weather, height: (x, z, y) => z < -30 && x > 20 ? y + 34 * Math.min(1, (x - 20) / 12, (-30 - z) / 10) : y }), sea = w.sea!; sea.waves = waves; if ('sunYaw' in air) g.sky.set(air)
    let shore = 0; while (g.water.depth(0, shore) < 0.4) shore += 1
    g.vehicle('boat', { control: view === 'boat', pos: [0, 0, shore + 60], rot: 0.4 })
    for (const [x, z, color] of [[-14, 34, '#c8452f'], [11, 41, '#2f6fb0'], [24, 30, '#e0b030']] as const) { // moored in the bay
      const hull = g.model((m) => { m.paint(color, 'gloss'); m.lathe([[0.02, -0.5], [0.5, -0.4], [0.8, 0.1], [0.86, 0.35], [0.76, 0.35], [0.6, 0], [0, -0.1]], 20).scale(1, 1, 2.4); m.paint('wood'); m.box(1.3, 0.06, 0.3).at(0, 0.14, 0.4); m.box(1.3, 0.06, 0.3).at(0, 0.14, -0.7) }).put({ pos: [x, 0, shore + z], rot: x * 0.1, body: 'none' })
      g.frame(() => { hull.pos.y = g.water.height(hull.pos.x, hull.pos.z) })
    }
    if (view === 'beach') g.camera.look([-6, g.groundAt(-6, shore - 5) + 1.8, shore - 5], [4, 0.4, shore + 12], 60)
    else if (view === 'cliff') g.camera.look([40, g.groundAt(40, -44) + 1.8, -44], [-10, 0, shore + 30], 60)
    else if (view === 'plane') g.camera.look([-60, 400, -300], [40, 0, 420], 60)
    g.update(() => { if (g.input.pressed('view')) g.go('play', { view: next(VIEWS, view), sky }); if (g.input.pressed('sky')) g.go('play', { view, sky: next(Object.keys(SKIES) as (keyof typeof SKIES)[], sky) }) })
  },
})
