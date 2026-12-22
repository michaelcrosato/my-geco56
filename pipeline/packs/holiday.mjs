// KayKit Holiday Bits: Christmas things and a toy train.
import { lower, numbered, rules } from '../lib/names.mjs'
const NAMES = [[/^candycane_small/, 'candy_cane'], [/^carpet_round/, 'rug_round'], [/^chair_large/, 'armchair_wing'], [/^christmas_tree_withoutLights/, 'christmas_tree_unlit'], [/^christmas_tree_base/, 'christmas_tree_pot'], [/^lantern_decorated/, 'lamp_post_snow'], [/^lantern_mini/, 'lamp_post_mini'], [/^lantern$/, 'lamp_post'], [/^present_sphere_A/, 'present_ball_small'], [/^present_sphere_B/, 'present_ball'], [/^plate_decorated_A/, 'plate_gingerbread'], [/^plate_decorated_B/, 'plate_milk_cookies'], [/^plate_white$/, 'plate_white_deep'], [/^stool$/, 'stool_round'], [/^tracks_/, 'train_track_'], [/^train_tender_presents/, 'train_tender_presents'], [/^train_locomotive/, 'train_engine'], [/^snowball_pile/, 'snowballs'], [/^football/, 'soccer_ball'], [/^milk$/, 'glass_milk']]
export default {
  family: 'toy', credit: 'holiday-bits', files: 'kaykit/holiday-bits/**/Assets/gltf/*.gltf', tags: 'christmas winter holiday festive',
  rename: () => 'holiday', texture: () => ({ exact: true, size: 512, rough: 0.5, glowSize: 512 }),
  part: (node, src) => node === src ? null : /_clapper$/.test(node) ? 'clapper' : /_part$/.test(node) ? 'switch' : null,
  model(src) {
    const n = lower(numbered(rules(src, NAMES))), o = { name: n, origin: /^train_track/.test(n) ? 'keep' : 'drop' }
    if (/^train_track/.test(n)) Object.assign(o, { kit: { name: 'toytrain', grid: [1, 1, 1], scheme: 'tile' }, role: 'floor', col: 'none', tags: 'railway rails' })
    if (/^lamp_post(_snow)?$/.test(n)) o.light = [0, 3.2, 0]; if (/ball$/.test(n)) o.col = 'ball'
    if (/^mistletoe|^wreath|^bell/.test(n)) { o.col = 'none'; if (/^wreath/.test(n)) o.mount = 'wall' }
    if (/^christmas_tree/.test(n)) { o.max = 6000; o.col = 'cylinder' } if (/^gingerbread_house/.test(n)) o.col = 'box'
    return o
  },
}
