// Four games in which somebody seen from behind is let loose by stops.mjs and ways.mjs: how each is started in Node, and where she may be put.
// WT=<another checkout> in front of them uses the engine and the examples of that one: so two states are compared.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
export const ROOT = process.env.WT ?? fileURLToPath(new URL('../../../..', import.meta.url))
const { bare } = await import(path.join(ROOT, 'tools/bare.mjs'))
/** What she carries is drawn too (tools/strip.mjs asks for it). */ const GEAR = `import { gearOf } from 'geco/char/skills'\n;(globalThis as any).__gear = gearOf`
async function example(name, tool = {}) {
  const dir = path.join(ROOT, 'examples', name), files = Object.fromEntries(fs.readdirSync(dir, { recursive: true }).filter((f) => f.endsWith('.ts') && f !== 'main.ts' && !/^(tests|dist)\b/.test(f)).map((f) => [f, fs.readFileSync(path.join(dir, f), 'utf8')]))
  const s = await bare(`${GEAR}\n${fs.readFileSync(path.join(dir, 'main.ts'), 'utf8')}`, { files, tool: { quality: 'high', ...tool } }); await s.run(0.4); s.g.lose = s.g.win = () => {} /* nobody loses while somebody measures */; return s
}
/** Room to stand there: nothing over her for her height, nothing beside her. */
const stands = (g, h, x, y, z) => !g.ray([x, y + 0.1, z], [0, 1, 0], { max: h.height ?? 1.8, ignore: h }) && ![0, 1, 2, 3, 4, 5, 6, 7].some((a) => g.ray([x, y + 0.9, z], [Math.sin(a * 0.785), 0, Math.cos(a * 0.785)], { max: 0.45, ignore: h }))
export const GAMES = {
  playground: {
    start: async () => { const s = await example('playground'), { g } = s, Y = g.state.yard; Y.begin(Y.start('ring')); await s.run(0.3); return s },
    // Six in ten in the garden on the ground, one on top of whatever stands there, two in the water, one in the town.
    place(g, h, rnd) {
      const u = rnd(), town = u > 0.9, wet = u > 0.7 && !town, top = u > 0.6 && !wet && !town; for (let i = 0; i < 200; i++) {
        const x = town ? -22 + (rnd() - 0.5) * 38 : wet ? -44 + rnd() * 44 : -43 + rnd() * 86, z = town ? 80 + (rnd() - 0.5) * 34 : wet ? -37 + rnd() * 21 : -37 + rnd() * 74, y = g.groundAt(x, z)
        if (wet) { if (y > -1.4 || !stands(g, h, x, -0.6, z)) continue; return [x, -0.6, z, 'water'] } if (y < -0.3) continue
        if (top) { const hit = g.ray([x, 14, z], [0, -1, 0], { max: 20, ignore: h }); if (!hit || 14 - hit.dist < y + 0.4 || !stands(g, h, x, 14 - hit.dist, z)) continue; return [x, 14 - hit.dist, z, 'top'] }
        if (stands(g, h, x, y, z)) return [x, y, z, town ? 'town' : 'garden']
      }
    },
  },
  dungeon: {
    start: async () => { const s = await example('dungeon'), { g } = s; for (const e of g.all('enemy')) e.remove(); return s },
    place(g, h, rnd) { const l = (g.level_ ??= g._levels()[0]); for (let i = 0; i < 400; i++) { const r = l.rooms[Math.floor(rnd() * l.rooms.length)], x = r.min.x + rnd() * (r.max.x - r.min.x), z = r.min.z + rnd() * (r.max.z - r.min.z), hit = g.ray([x, r.min.y + 1.7, z], [0, -1, 0], { max: 4, ignore: h }); if (!hit) continue; const y = r.min.y + 1.7 - hit.dist; if (stands(g, h, x, y, z)) return [x, y, z, 'room'] } },
  },
  haunted: {
    start: async () => { const s = await example('haunted'), { g } = s, h = g.player.entity; g.camera.follow(h, 'third'); await s.run(0.3); return s },
    place(g, h, rnd) { const all = g._levels(); for (let i = 0; i < 400; i++) { const l = all[rnd() < 0.85 ? 0 : all.length - 1], r = l.rooms[Math.floor(rnd() * l.rooms.length)], x = r.min.x + rnd() * (r.max.x - r.min.x), z = r.min.z + rnd() * (r.max.z - r.min.z), hit = g.ray([x, r.min.y + 1.7, z], [0, -1, 0], { max: 4, ignore: h }); if (!hit) continue; const y = r.min.y + 1.7 - hit.dist; if (stands(g, h, x, y, z)) return [x, y, z, 'room'] } },
  },
  cab: {
    start: async () => { const s = await example('cab'), { g } = s; await s.run(0.5); g.state.hero.vehicle.alight(); await s.run(2); const h = g.player.entity; h.safe = 1e9; if (g.camera.mode !== 'third') g.camera.follow(h, 'third'); return s },
    place(g, h, rnd) { const { streets } = g._levels()[0]; for (let i = 0; i < 400; i++) { const p = streets[Math.floor(rnd() * streets.length)], x = p.x + (rnd() - 0.5) * 50, z = p.z + (rnd() - 0.5) * 50, hit = g.ray([x, 60, z], [0, -1, 0], { max: 70, ignore: h }); if (!hit) continue; const y = 60 - hit.dist; if (y > 1.2 || !stands(g, h, x, y, z)) continue; return [x, y, z, 'street'] } },
  },
}
/** What opens before an eye, such as the roofs of the Playground, is told so just before a view is drawn. Here nobody draws: call it after each picture. */
export const opens = (g, rig) => { const l = (g.listeners.get('view') ?? []).filter((l) => /paint\.there/.test(String(l.fn))), eye = { at: rig.three.position }; return () => { for (const { fn } of l) fn(rig, eye) } }
/** A random number that is the same every time. */
export const dice = (seed) => () => { seed = (seed + 0x6D2B79F5) | 0; let q = Math.imul(seed ^ (seed >>> 15), 1 | seed); q = (q + Math.imul(q ^ (q >>> 7), 61 | q)) ^ q; return ((q ^ (q >>> 14)) >>> 0) / 4294967296 }
