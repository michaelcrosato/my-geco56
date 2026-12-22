// KayKit RPG Tools Bits: things to hold and to work with. Turned so that heads and edges face +Z.
import { lower, numbered, rules } from '../lib/names.mjs'
import { held } from '../lib/held.mjs'
const NAMES = [[/^axe$/, 'axe_tool'], [/^bucket_metal/, 'bucket_metal'], [/^compass_base/, 'compass'], [/^handdrill/, 'hand_drill'], [/^handplane/, 'hand_plane'], [/^hammer$/, 'hammer_tool'], [/^journal_/, 'journal_'], [/^knife$/, 'knife_tool'], [/^lantern$/, 'lantern_hand'], [/^map_empty/, 'map_blank'], [/^rope_bundle/, 'rope_coil'], [/^torch$/, 'torch_hand'], [/^torch_burnt/, 'torch_hand_burnt'], [/_long_color/, '_color'], [/_short_color/, '_short_color'], [/_long$/, '']]
const HELD = /^(axe_tool|chisel|file|hammer_tool|hand_drill|knife_tool|magnifying_glass|mallet|pencil|pickaxe|saw|screwdriver|shovel|torch_hand|trowel|wrench|tongs|scissors)/
export default {
  family: 'toy', credit: 'rpg-tools-bits', files: 'kaykit/rpg-tools-bits/**/Assets/gltf/*.gltf', tags: 'tool crafting workshop',
  rename: (b) => /blueprint|map/.test(b) ? b.replace('tools_bits_', '') : 'tools', texture: (b) => b === 'tools' ? { exact: true, size: 512, rough: 0.45 } : { size: 512 },
  part: (node, src) => node === src ? null : /_handle$/.test(node) ? 'handle' : /_lid$/.test(node) ? 'lid' : /_needle$/.test(node) ? 'needle' : /_wheel$/.test(node) ? 'wheel' : null,
  model(src) {
    const n = lower(numbered(rules(src, NAMES))), o = { name: n, col: /^nail|^screw_/.test(n) ? 'none' : undefined }
    if (HELD.test(n)) Object.assign(o, held(n, 'x'))
    if (n === 'lantern_hand') o.light = [0, 0.45, 0]; if (n === 'grindstone') o.spin = { part: 'wheel', axis: 'x' }; if (/^torch_hand$/.test(n)) o.light = [0, 0.95, 0]
    return o
  },
}
