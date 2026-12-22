// KayKit Block Bits: 2 m cubes that stand on their origin, for voxel worlds.
import { lower, numbered, rules } from '../lib/names.mjs'
const NAMES = [[/^(colored|striped|decorative)_block_/, (_, k) => ({ colored: 'plain', striped: 'striped', decorative: 'fancy' })[k] + '_'], [/_with_/, '_'], [/^stone_dark/, 'basalt'], [/^stone_(copper|gold|silver)/, 'ore_$1'], [/^tree/, 'leaves'], [/^prototype/, 'grid']]
export default {
  family: 'toy', credit: 'block-bits', files: 'kaykit/block-bits/**/Assets/gltf/*.gltf', tags: 'voxel cube minecraft terrain build', kit: { name: 'blocks', grid: [2, 2, 2], scheme: 'tile' }, origin: 'keep', max: 900,
  rename: () => 'blocks', texture: () => ({ exact: true, size: 512, rough: 0.6 }),
  model: (src) => { const n = 'block_' + lower(numbered(rules(src, NAMES))); return { name: n, role: 'block', col: 'box', shift: [0, 1, 0], keepError: 0.006 } },
}
