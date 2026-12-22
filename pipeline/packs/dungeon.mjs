// KayKit Dungeon Pack: a stone dungeon on a 4 m grid, with everything that stands in it.
const COLOURS = 'blue|brown|green|red|white|yellow'
const RENAME = [
  [/^banner_pattern([ABC])_/, (_, p) => `banner_${{ A: 'quartered', B: 'halved_low', C: 'halved' }[p]}_`], [/^box_stacked$/, 'crate_stack_2'], [/^crates_stacked$/, 'crate_stack_1'], [/^box_/, 'crate_'],
  [/^barrier_colum_half$/, 'barrier_column_half'], [/^bottle_([ABC])(_labeled)?_(brown|green)$/, (_, k, l, c) => `bottle_${{ A: 'tall', B: 'round', C: 'wide' }[k]}${l ? '_label' : ''}_${c}`],
  [/^coin_stack_/, 'coins_'], [/^floor_tile_/, 'floor_stone_'], [/^plate_food_([AB])$/, (_, k) => `plate_food_${k === 'A' ? 1 : 2}`], [/^trunk_(large|medium|small)_([ABC])$/, (_, s, k) => `trunk_${s}_${{ A: 'red', B: 'dark', C: 'light' }[k]}`],
  [/archedwindow/, 'window_arched'], [/Tsplit/, 'tee'], [/crossing/, 'cross'], [/^sword_shield/, 'wall_swords_shield'], [/^table_long/, 'table_large'], [/_([A-D])$/, (_, k) => `_${' ABCD'.indexOf(k)}`], [/^bed_frame$/, 'bed'], [/^column$/, 'column_short'],
]
const ROLE = [[/^wall_corner/, 'corner'], [/^wall_tee|^wall_doorway_tee/, 'tee'], [/^wall_cross$/, 'cross'], [/^wall_(.*endcap|sloped)/, 'end'], [/^wall_doorway/, 'door'], [/^wall_(window|gated)/, 'window'], [/^wall/, 'wall'], [/^floor_foundation/, 'foundation'], [/^floor/, 'floor'], [/^ceiling/, 'ceiling'], [/^stairs/, 'stairs'], [/^pillar/, 'pillar'], [/^barrier/, 'railing']]
export default {
  family: 'toy', credit: 'dungeon', files: 'kaykit/dungeon/**/Assets/gltf/*.gltf', tags: 'dungeon castle crypt medieval fantasy', kit: { name: 'dungeon', grid: [4, 4, 4] },
  rename: () => 'dungeon', texture: () => ({ exact: true, size: 512, rough: 0.55 }),
  part: (node, src) => node === src ? null : /_lid$/.test(node) ? 'lid' : /_door$/.test(node) ? 'door' : node === 'spikes' ? 'spikes' : null,
  model(src) {
    let n = src; for (const [a, b] of RENAME) n = n.replace(a, b)
    if (/^banner/.test(n) && !/red|blue|green|yellow/.test(n) && /(quartered|halved|shield|thin|triple)_(brown|white)/.test(n)) return null
    const role = ROLE.find(([r]) => r.test(n))?.[1] ?? null, o = { name: n, role, kit: role ? undefined : false, origin: role ? 'keep' : 'drop' }
    if (/^chest/.test(n)) o.hinge = { part: 'lid', axis: 'x', open: -1.9 }
    if (role === 'door' && /doorway$|doorway_scaffold$/.test(src)) o.hinge = { part: 'door', axis: 'y', open: 1.75 }
    if (/^banner|^shelf|^shelves|^wall_swords|^torch_mounted/.test(n)) { o.mount = 'wall'; o.origin = 'keep' }
    if (/^keyring_hanging/.test(n)) { o.mount = 'ceiling'; o.origin = 'keep' }
    if (/lit$|torch/.test(n)) o.light = undefined
    void COLOURS; return o
  },
}
