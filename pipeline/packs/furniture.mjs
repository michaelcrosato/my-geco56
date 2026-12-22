// KayKit Furniture Bits: a cosy home.
import { lower, numbered, rules } from '../lib/names.mjs'
const NAMES = [[/^book_set/, 'books_row'], [/^book_single/, 'book'], [/^cactus_/, 'cactus_potted_'], [/^chair_stool/, 'stool'], [/^lamp_standing/, 'lamp_floor'], [/^pictureframe/, 'picture_frame'], [/^rug_rectangle/, 'rug'], [/^shelf_A_big/, 'shelf_plain_large'], [/^shelf_A_small/, 'shelf_plain_small'], [/^shelf_B_/, 'shelf_edged_'], [/^table_low/, 'table_coffee'], [/^table_medium_long/, 'table_dining_long'], [/^table_medium/, 'table_dining'], [/^table_small/, 'table_side']]
export default {
  family: 'toy', credit: 'furniture-bits', files: 'kaykit/furniture-bits/**/Assets/gltf/*.gltf', tags: 'home house interior room furniture living',
  rename: () => 'furniture', texture: () => ({ exact: true, size: 512, rough: 0.55 }),
  model(src) {
    const n = lower(numbered(rules(src, NAMES))), wall = /^shelf|^picture_frame_(large|medium|small)/.test(n), o = { name: n, origin: wall ? 'keep' : 'drop' }
    if (wall) { o.mount = 'wall'; o.col = 'none' } if (n === 'lamp_floor') o.light = [0, 2.1, 0]; if (n === 'lamp_table') o.light = [0, 0.7, 0]
    return o
  },
}
