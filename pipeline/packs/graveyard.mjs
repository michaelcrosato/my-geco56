// KayKit Halloween Bits: a graveyard on a 4 m grid.
import { lower, numbered, rules } from '../lib/names.mjs'
const NAMES = [[/^arch_gate$/, 'gate_graveyard'], [/^arch$/, 'arch_stone'], [/^bench/, 'bench_plank'], [/^coffin_decorated$/, 'coffin_open'], [/^fence_seperate/, 'fence_iron'], [/^fence/, 'fence_graveyard'], [/^floor_dirt/, 'ground_dirt'], [/^ground_dirt_grave/, 'ground_grave'], [/^grave_A_destroyed/, 'grave_broken'], [/^gravemarker/, 'grave_cross'], [/^path_/, 'path_slabs_'], [/^pillar$/, 'pillar_graveyard'], [/^plaque/, 'plinth_stone'], [/^post$/, 'post_hook'], [/^pumpkin_(orange|yellow)_jackolantern/, 'jackolantern_$1'], [/^tree_dead_large_decorated/, 'tree_dead_lanterns'], [/^tree_pine_(orange|yellow)/, 'tree_pine_$1'], [/^lantern_/, 'lantern_iron_']]
export default {
  family: 'toy', credit: 'halloween-bits', files: 'kaykit/halloween-bits/**/Assets/gltf/*.gltf', tags: 'graveyard cemetery halloween spooky horror', kit: { name: 'graveyard', grid: [4, 2, 4], scheme: 'edge-in' },
  rename: () => 'graveyard', texture: () => ({ exact: true, size: 512, rough: 0.65 }),
  part: (node, src) => node === src ? null : /_left$/.test(node) ? 'door_left' : /_right$/.test(node) ? 'door_right' : /_lid$/.test(node) ? 'lid' : /_lantern_lantern$/.test(node) ? 'lantern' : /_skull$/.test(node) ? 'skull' : null,
  model(src) {
    if (/^candle/.test(src)) return null
    const n = lower(numbered(rules(src, NAMES))), role = /^fence_\w+_pillar/.test(n) ? 'pillar' : /^fence_\w+_gate|^gate_/.test(n) ? 'door' : /^fence/.test(n) ? 'railing' : /^ground/.test(n) ? 'floor' : null, o = { name: n, role, kit: role ? undefined : false, origin: role || /^tree/.test(n) ? 'keep' : 'drop' }
    if (/^lantern_iron_hanging/.test(n)) { o.mount = 'ceiling'; o.origin = 'keep'; o.light = [0, -1, 0] }
    if (/^lantern_iron_standing/.test(n)) o.light = [0, 0.45, 0]; if (/^post_lantern/.test(n)) o.light = [0, 2.1, 1]; if (/^jackolantern/.test(n)) o.light = [0, 0.6, 0]
    if (/gate/.test(n)) o.hinge = { part: 'door_left', axis: 'y', open: 1.6 }; if (n === 'coffin') o.hinge = { part: 'lid', axis: 'z', open: 0.5 }
    if (/^crypt/.test(n)) o.col = 'mesh'; if (role === 'floor') o.col = /grave/.test(n) ? 'mesh' : 'box'
    if (/^tree/.test(n)) { o.col = 'trunk'; o.trunk = (l, b) => [+(b.size[1] * 0.045).toFixed(2), +(b.size[1] * 0.5).toFixed(2)] }
    return o
  },
}
