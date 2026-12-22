// KayKit Dungeon Pack: a stone dungeon on a 4 m grid, with everything that stands in it.
import { rules } from '../lib/names.mjs'
const NAMES = [
  [/^banner_pattern([ABC])_/, (_, p) => `banner_${{ A: 'quartered', B: 'halved_low', C: 'halved' }[p]}_`], [/^box_stacked$/, 'crate_stack_2'], [/^crates_stacked$/, 'crate_stack_1'], [/^box_/, 'crate_'],
  [/^barrier_colum_half$/, 'railing_stone_column_half'], [/^barrier/, 'railing_stone'], [/^bottle_([ABC])(_labeled)?_(brown|green)$/, (_, k, l, c) => `bottle_${{ A: 'tall', B: 'round', C: 'wide' }[k]}${l ? '_label' : ''}_${c}`],
  [/^coin_stack_/, 'coins_'], [/^floor_tile_/, 'floor_stone_'], [/^floor_foundation/, 'foundation_stone'], [/^plate_food_([AB])$/, (_, k) => `plate_food_${k === 'A' ? 1 : 2}`], [/^plate(_small|_stack)?$/, 'plate_clay$1'], [/^trunk_(large|medium|small)_([ABC])$/, (_, s, k) => `trunk_${s}_${{ A: 'red', B: 'dark', C: 'light' }[k]}`],
  [/archedwindow/, 'window_arched'], [/Tsplit/, 'tee'], [/crossing/, 'cross'], [/^sword_shield/, 'wall_swords_shield'], [/^table_long/, 'table_large'], [/^shelf_/, 'shelf_rustic_'], [/^shelves$/, 'shelf_rustic_double'], [/^chair$/, 'chair_rustic'], [/^stool$/, 'stool_rustic'], [/^chest_gold$/, 'chest_full'], [/^bed_frame$/, 'bed_rustic'], [/^bed_decorated$/, 'bed_rustic_decorated'], [/^column$/, 'column_short'],
  [/_([A-D])$/, (_, k) => `_${' ABCD'.indexOf(k)}`],
]
const ROLE = [[/^wall_corner/, 'corner'], [/^wall_doorway_tee|^wall_tee/, 'tee'], [/^wall_cross$/, 'cross'], [/^wall_(.*endcap|sloped)/, 'end'], [/^wall_doorway/, 'door'], [/^wall_(window|gated)/, 'window'], [/^wall_swords/, null], [/^wall/, 'wall'], [/^foundation/, 'foundation'], [/^floor/, 'floor'], [/^ceiling/, 'ceiling'], [/^stairs/, 'stairs'], [/^pillar/, 'pillar'], [/^railing/, 'railing']]
export default {
  family: 'toy', credit: 'dungeon', files: 'kaykit/dungeon/**/Assets/gltf/*.gltf', tags: 'dungeon castle crypt medieval fantasy', kit: { name: 'dungeon', grid: [4, 4, 4], scheme: 'cell' },
  rename: () => 'dungeon', texture: () => ({ exact: true, size: 512, rough: 0.55 }),
  part: (node, src) => node === src ? null : /_lid$/.test(node) ? 'lid' : /_door$/.test(node) ? 'door' : node === 'spikes' ? 'spikes' : null,
  model(src) {
    if (/^candle(_lit|_melted|_thin|_thin_lit|_triple)?$/.test(src)) return { name: src, kit: false, col: 'none', ...(/lit/.test(src) ? { light: [0, 0.98, 0] } : {}) }
    const n = rules(src, NAMES), role = ROLE.find(([r]) => r.test(n))?.[1] ?? null, o = { name: n, role, kit: role ? undefined : false, origin: role ? 'keep' : 'drop' }
    if (/^chest/.test(n)) o.hinge = { part: 'lid', axis: 'x', open: -1.9 }
    if (/doorway(_scaffold)?$/.test(src)) o.hinge = { part: 'door', axis: 'y', open: 1.75 }
    if (/^banner|^shelf|^wall_swords|^torch_mounted/.test(n)) { o.mount = 'wall'; o.origin = 'keep'; if (!/^torch/.test(n)) o.col = 'none' }
    if (/^keyring_hanging/.test(n)) { o.mount = 'ceiling'; o.origin = 'keep' }
    if (n === 'torch_lit') o.light = [0, 0.98, 0]
    if (/^torch/.test(n) && !o.mount) { o.hold = 'one'; o.origin = 'keep' }
    if (/^coin$|^key$/.test(n)) o.tags = 'pickup'
    if (role === 'floor') o.col = 'box'
    return o
  },
}
