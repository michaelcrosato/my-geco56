import { game, type BiomeName } from 'geco'
// Every landscape, one line each. ./geco shot biomes --eval picks: __GECO_TOOL.biome and .view ('eye', 'hill', 'top', 'sight', 'shore').
const BIOMES: BiomeName[] = ['meadow', 'forest', 'pinewood', 'autumn', 'jungle', 'swamp', 'desert', 'canyon', 'savanna', 'beach', 'island', 'snow', 'tundra', 'volcano', 'alien', 'moon', 'farmland', 'graveyard', 'wasteland', 'mushroom', 'crystal', 'cherry']
game({
  title: 'Biomes', controls: ['next', 'prev'],
  play(g, { biome = g.tool.biome ?? 'meadow', view = g.tool.view ?? 'eye' }) {
    const w = g.world({ biome, ...g.tool.world }), y = g.groundAt(0, 0), half = w.size / 2, go = (d: number) => g.go('play', { biome: BIOMES[(BIOMES.indexOf(biome) + d + BIOMES.length) % BIOMES.length], view })
    g.state.w = w
    const s = w.landmarks.find((l) => l.name === g.tool.mark) ?? w.landmarks[0], a = g.tool.yaw ?? 0, at = (d: number, h: number): [number, number, number] => [Math.sin(a) * d, h, Math.cos(a) * d]
    if (view === 'eye') g.camera.look(at(-2, y + 1.8), at(30, y + 2.2), 60)
    else if (view === 'hill') g.camera.look([-half * 0.6, y + 26, -half * 0.6], [10, y - 2, 10], 55)
    else if (view === 'top') g.camera.look([0, half * 2.1, -half * 1.5], [0, 0, 10], 50)
    else if (view === 'sight' && s) { const d = Math.hypot(s.x, s.z), k = (d - (g.tool.far ?? s.r * 2.1 + 5)) / d; g.camera.look([s.x * k, g.groundAt(s.x * k, s.z * k) + 2.2, s.z * k], [s.x, g.groundAt(s.x, s.z) + 3.4, s.z], 62) }
    else if (view === 'shore') { // from the bank across the widest water nearby
      const wet = (x: number, z: number) => w.sea && g.water.depth(x, z) > 0.4; let best = [0, 0, 0, -1]
      for (const p of w.spots(24, { shore: true, r: half * 0.9, apart: 6 })) for (let q = 0; q < 16; q++) { const c = Math.sin(q * 0.3927), d = Math.cos(q * 0.3927); let n = 0; while (n < 30 && wet(p.x + c * (2 + n), p.z + d * (2 + n))) n++; if (n > best[3]) best = [p.x, p.z, q * 0.3927, n] }
      const [x, z, q] = best, c = Math.sin(q), d = Math.cos(q); g.camera.look([x - c * 3, g.groundAt(x - c * 3, z - d * 3) + 1.9, z - d * 3], [x + c * 20, 0.6, z + d * 20], 60)
    }
    else g.camera.follow([0, y + 1, 0], { mode: 'orbit', distance: 26, pitch: 0.3 })
    return () => { if (g.input.pressed('next')) go(1); if (g.input.pressed('prev')) go(-1) }
  },
})
