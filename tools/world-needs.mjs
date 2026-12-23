// Writes engine/needs/world.json: what g.world({ biome, style: 'real' }) must have packed. Run it after changing engine/world/real.ts:  node tools/world-needs.mjs
import fs from 'node:fs'
import path from 'node:path'
import { REAL } from '../engine/world/real.ts'
export function worldNeeds() {
  const words = {}; for (const [name, r] of Object.entries(REAL)) words[`.world+real+${name}`] = [...new Set([...Object.values(r.ground.layers).map((l) => 'material:' + l.mat), ...[...r.plants.filter((p) => p.per > 0).flatMap((p) => p.what), ...r.frame ?? []].filter((n) => /^real_/.test(n)).map((n) => 'model:' + n), ...(r.sky.hdri ? ['hdri:' + r.sky.hdri] : [])])]
  return { words }
}
if (process.argv[1] === import.meta.filename) fs.writeFileSync(path.resolve(import.meta.dirname, '../engine/needs/world.json'), JSON.stringify(worldNeeds(), null, 1) + '\n')
