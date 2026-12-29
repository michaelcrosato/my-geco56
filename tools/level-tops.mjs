// Writes engine/world/level/tops.json: the flat tops and shelves of furniture and scanned things, on which small things can stand.
// name → [height, middle across, middle forward, width, depth, free height above][]. Run by tools/level-needs.mjs.
import { esbuild as build } from './bundle.mjs'
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { ROOT } from './build.mjs'
import { loadCatalog } from './catalog.mjs'
import { read } from '../pipeline/lib/glb.mjs'

/** Triangles of a thing → its flats. */
function flats(tris) {
  const up = new Map(), down = [], lo = [9, 9, 9], hi = [-9, -9, -9]
  for (const [a, b, c] of tris) { for (const p of [a, b, c]) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[k]); hi[k] = Math.max(hi[k], p[k]) } const u = b.map((v, i) => v - a[i]), v = c.map((q, i) => q - a[i]), nx = u[1] * v[2] - u[2] * v[1], ny = u[2] * v[0] - u[0] * v[2], nz = u[0] * v[1] - u[1] * v[0], l = Math.hypot(nx, ny, nz); if (l < 1e-9) continue; const y = (a[1] + b[1] + c[1]) / 3; if (ny / l > 0.985) { const k = Math.round(y / 0.012); up.set(k, [...up.get(k) ?? [], { y, area: l / 2, p: [a, b, c] }]) } else if (ny / l < -0.9) down.push({ y, p: [a, b, c] }) }
  const out = [], done = new Set()
  for (const k of [...up.keys()].sort((a, b) => b - a)) {
    if (done.has(k)) continue; const l = [k, k - 1, k - 2].flatMap((q) => up.get(q) ?? []), area = l.reduce((m, t) => m + t.area, 0); if (area < 0.03) continue
    // Two shelves side by side at one height stay two: cut where no triangle lies.
    const groups = []; for (const t of l.sort((a, b) => Math.min(...a.p.map((q) => q[0])) - Math.min(...b.p.map((q) => q[0])))) { const x0 = Math.min(...t.p.map((q) => q[0])), x1 = Math.max(...t.p.map((q) => q[0])), g = groups.at(-1); if (g && x0 < g.x1 + 0.012) { g.x1 = Math.max(g.x1, x1); g.l.push(t) } else groups.push({ x0, x1, l: [t] }) }
    for (const g of groups) { const z = g.l.flatMap((t) => t.p.map((q) => q[2])), z0 = Math.min(...z), z1 = Math.max(...z), w = g.x1 - g.x0, d = z1 - z0, A = g.l.reduce((m, t) => m + t.area, 0), y = g.l.reduce((m, t) => m + t.y * t.area, 0) / A; if (A < 0.03 || w < 0.2 || d < 0.14 || A < w * d * 0.62) continue
      // Nothing stands on what something else covers.
      let clear = 2.5; for (const t of down) { const c = [0, 2].map((i) => (t.p[0][i] + t.p[1][i] + t.p[2][i]) / 3); if (t.y > y + 0.01 && c[0] > g.x0 + w * 0.1 && c[0] < g.x1 - w * 0.1 && c[1] > z0 + d * 0.1 && c[1] < z1 - d * 0.1) clear = Math.min(clear, t.y - y) }
      for (const o of out) { const u = Math.min(g.x1, o[1] + o[3] / 2) - Math.max(g.x0, o[1] - o[3] / 2), v = Math.min(z1, o[2] + o[4] / 2) - Math.max(z0, o[2] - o[4] / 2); if (u > 0 && v > 0 && u * v > w * d * 0.4) clear = Math.min(clear, o[0] - y) }
      if (clear > 0.17 && y > 0.05) { out.push([y, (g.x0 + g.x1) / 2, (z0 + z1) / 2, w, d, clear].map((v) => +v.toFixed(3))); for (const q of [k, k - 1, k - 2]) done.add(q) } }
  }
  return out
}
/** Tops with things of their own on them: where there is room left. */
const FREE = { workbench_steel: [[0.935, 0.14, 0, 0.8, 0.7, 2.5]], real_cabinet_old: [[0.915, 0, 0.14, 1.7, 0.3, 0.42]], bench_lab: [[0.9, 0.05, 0.04, 0.85, 0.6, 2.5]] }
export async function writeTops(FURNITURE, Maker) {
  const cat = loadCatalog(), all = {}, skip = /fort|rock|cliff|boulder|stairs|pier|bed|sofa|chair|couch|gurney|sheet|stump|log|grass|flower|lamp|chandelier|wheel|piano|car_|bush|^real_(ship|crane|barrier|fire_|fence|gate|door|roots|statue|buoy|cannon|tower|power_pole)|^low_|toy/
  for (const [name, make] of Object.entries(FURNITURE)) { if (skip.test(name)) continue; const m = new Maker(name.length * 7 + name.charCodeAt(0)); try { make(m) } catch (e) { console.log('no tops for', name, e.message); continue } const t = []; for (const r of m.raws) for (let i = 0; i < r.idx.length; i += 3) t.push([0, 1, 2].map((k) => { const v = r.idx[i + k] * 3; return [r.pos[v], r.pos[v + 1], r.pos[v + 2]] })); const f = flats(t); if (f.length || FREE[name]) all[name] = FREE[name] ?? f }
  for (const key of cat.map.keys()) { const m = cat.get(key), name = key.slice(6); if (!key.startsWith('model:real_') || skip.test(name) || m.mount || m.size[1] < 0.2 || Math.max(...m.size) > 3) continue; const { parts, geos, list } = await read(path.join(ROOT, 'assets', m.f)).then((r) => Array.isArray(r) ? { list: r } : r), t = []; for (const g of list ?? parts ?? geos) { if (/_lod\d/.test(g.path.join('/'))) continue; for (let i = 0; i < g.idx.length; i += 3) t.push([0, 1, 2].map((k) => { const v = g.idx[i + k] * 3; return [g.pos[v], g.pos[v + 1], g.pos[v + 2]] })) } const f = flats(t); if (/crate|suitcase|chest_wood|cardboard|tool_chest|utility_box/.test(name) && !/open|plastic/.test(name)) f.splice(0, 9, [m.size[1] * 0.985, 0, 0, m.size[0] * 0.92, m.size[2] * 0.9, 2.5].map((v) => +v.toFixed(3))); if (f.length || FREE[name]) all[name] = FREE[name] ?? f }
  fs.writeFileSync(path.join(ROOT, 'engine/world/level/tops.json'), '{\n' + Object.entries(all).map(([k, v]) => ` ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n') + '\n}\n'); return all
}
if (process.argv[1]?.endsWith('level-tops.mjs')) {
  const out = path.join(ROOT, '.cache', 'level-tops.mjs'); await build({ stdin: { contents: `export { FURNITURE } from './furniture'; export { Maker } from '../../render/sculpt'`, resolveDir: path.join(ROOT, 'engine/world/level'), loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error', absWorkingDir: ROOT })
  const { FURNITURE, Maker } = await import(pathToFileURL(out).href), all = await writeTops(FURNITURE, Maker); console.log(Object.keys(all).length, 'things with flat tops'); for (const [k, v] of Object.entries(all)) if (process.argv.includes(k) || process.argv.includes('all')) console.log(k, JSON.stringify(v))
}
