// Realistic vehicles, drawn by ../motors: bodies from smooth shells, one shared picture. Nothing is copied from any maker.
import path from 'node:path'
import { MACHINES, build } from '../motors/index.mjs'
import { draw } from '../motors/atlas.mjs'
import { LAMP } from '../motors/fit.mjs'
const ROOT = path.resolve(import.meta.dirname, '../..'), r3 = (a) => a.map((x) => +x.toFixed(3))
export default {
  family: 'real', credit: ['motors', 'ambientcg', 'polyhaven'], tags: 'vehicle realistic',
  async build(pack) {
    const only = process.argv.includes('--only') ? new RegExp('^' + process.argv[process.argv.indexOf('--only') + 1].replace(/^real_/, '').replace(/\*/g, '.*') + '$') : null
    const f = await draw(path.join(ROOT, '.cache/src/materials'), path.join(ROOT, '.cache/models/motors')), map = await pack.tex.color('machines', f.color, { quality: 84 }), normalMap = await pack.tex.normal('machines_n', f.normal, { quality: 82 }), ormMap = await pack.tex.orm('machines_pack', { orm: f.pack, size: 1024, quality: 84 })
    pack.material('motors/solid', { pbrMetallicRoughness: { metallicFactor: 1, roughnessFactor: 1 }, extras: { map, normalMap, ormMap } }); pack.material('motors/glass', { pbrMetallicRoughness: { baseColorFactor: [0.62, 0.7, 0.7, 0.24], metallicFactor: 0, roughnessFactor: 0.04 }, alphaMode: 'BLEND' })
    for (const [name, m] of Object.entries(MACHINES)) {
      if (only && !only.test(name)) continue
      const { geos, pivots, info, steer } = build(name), at = (id) => { const p = []; for (const g of geos) if (!g.level) for (let i = 0; i < g.col.length; i += 3) if (Math.round((g.col[i + 1] * 255 - 8) / 16) === id) p.push([g.pos[i], g.pos[i + 1], g.pos[i + 2]]); return p }, middle = (p) => p.length && r3(p.reduce((a, q) => [a[0] + q[0] / p.length, a[1] + q[1] / p.length, a[2] + q[2] / p.length], [0, 0, 0]))
      const lamps = {}; for (const [k, id] of Object.entries(LAMP)) { const p = at(id); if (!p.length || k === 'dash') continue; const l = p.filter((q) => q[0] > 0.05), r = p.filter((q) => q[0] < -0.05), f = (q) => q.filter((x) => x[2] > 0), g = (q) => q.filter((x) => x[2] <= 0); lamps[k] = (k === 'left' || k === 'right' ? [f(p), g(p)] : [l, r, p.filter((q) => Math.abs(q[0]) <= 0.05)]).filter((q) => q.length > 2).map(middle) }
      await pack.add(name, geos, { origin: 'keep', max: 1e9, type: 'vehicle', col: 'hull', tags: m.tags, pivots, kit: false, fine: true, motor: { kind: m.kind, sound: m.sound, tune: m.tune, lamps, steer: steer && { at: r3(steer.at), tilt: steer.tilt }, seat: info.seats && r3(info.seats.drive), eye: info.seats && r3(info.seats.eye), pose: info.pose, hinges: Object.fromEntries(Object.entries(info.hinges ?? {}).filter(([k]) => pivots[k])), exhaust: info.exhaust, boxes: info.boxes, spin: info.spin, tread: info.tread, wash: info.wash, alarm: info.alarm } })
    }
  },
}
