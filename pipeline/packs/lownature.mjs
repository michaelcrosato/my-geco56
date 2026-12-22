// Quaternius Ultimate Nature: flat-shaded trees and plants in four seasons.
import { lower } from '../lib/names.mjs'
import { trunk } from './forest.mjs'
const TREE = { BirchTree: 'birch', CommonTree: 'oak', PineTree: 'pine', Willow: 'willow', PalmTree: 'palm' }
export default {
  family: 'low', credit: 'ultimate-nature', fbx: 'quaternius/ultimate-nature/FBX/*.fbx', files: '../models/fbx/lownature/*.glb', tags: 'nature outdoor', origin: 'keep',
  model(src) {
    let m = /^(BirchTree|CommonTree|PineTree|Willow|PalmTree)(_Autumn|_Dead|_Snow|_Dead_Snow)?_(\d)$/.exec(src)
    if (m) return { name: `tree_${TREE[m[1]]}${(m[2] ?? '').toLowerCase()}_${m[3]}`, scale: m[1] === 'PalmTree' ? 1.6 : 2.3, col: 'trunk', trunk, sway: !/Dead/.test(m[2] ?? ''), tags: /Snow/.test(m[2] ?? '') ? 'winter' : 'forest' }
    m = /^(Rock|Rock_Moss|Rock_Snow)_(\d)$/.exec(src); if (m) return { name: `${lower(m[1])}_${m[2]}`, scale: 1.7, col: 'hull' }
    const scale = /^Cactus/.test(src) ? 1.6 : /^Corn/.test(src) ? 1.1 : /^(Grass|Flowers)/.test(src) ? 0.6 : /^Wheat/.test(src) ? 0.95 : /^Lilypad/.test(src) ? 0.7 : 1
    const name = lower(src).replace(/^cactus_flowers?_/, 'cactus_flower_').replace('bush_berries', 'bush_berries').replace('tree_stump', 'stump').replace('wood_log', 'log').replace('lilypad', 'lily_pad').replace(/^grass$/, 'grass_1').replace(/^plant_(\d)/, 'plant_$1')
    return { name, scale, col: /^(Cactus_|Cactus)/.test(src) ? 'cylinder' : /^(TreeStump|WoodLog)/.test(src) ? 'hull' : 'none', sway: /Grass|Flowers|Corn|Wheat|Plant/.test(src), tags: /^Corn|^Wheat/.test(src) ? 'harvest' : undefined }
  },
}
