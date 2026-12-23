// Writes engine/needs/world.json: what g.world({ biome, style: 'real' }) must have packed. Run it after changing engine/world/real.ts:  node tools/world-needs.mjs
import fs from 'node:fs'
import path from 'node:path'
import { REAL } from '../engine/world/real.ts'
export function worldNeeds() {
  const words = {}; for (const [name, r] of Object.entries(REAL)) words[`.world+real+${name}`] = [...new Set([...Object.values(r.ground.layers).map((l) => 'material:' + l.mat), ...[...r.plants.filter((p) => p.per > 0).flatMap((p) => p.what), ...r.frame ?? []].filter((n) => /^real_/.test(n)).map((n) => 'model:' + n), ...(r.sky.hdri ? ['hdri:' + r.sky.hdri] : [])])]
  const wood = ['material:planks_old'], common = ['model:real_bucket_wood_1', 'model:real_lantern_oil', 'model:real_axe_wood']
  words['.world+cabin'] = [...wood, 'material:log_wall', 'material:concrete_worn', 'material:metal_corrugated_rusty', ...common, ...['stove_barrel', 'bed_iron', 'table_wood'].map((n) => 'model:real_' + n)]
  words['.world+camp+real'] = ['material:fabric_canvas', 'material:burlap', ...common, ...['fire_pit', 'log_dead_1', 'log_dead_2', 'kettle', 'crate_military'].map((n) => 'model:real_' + n)]
  words['.world+pier'] = [...wood, 'material:wood_dark', 'model:real_bucket_wood_1']; words['.road'] = ['model:real_power_pole_2', 'material:wood_dark']
  return { words }
}
if (process.argv[1] === import.meta.filename) fs.writeFileSync(path.resolve(import.meta.dirname, '../engine/needs/world.json'), JSON.stringify(worldNeeds(), null, 1) + '\n')
