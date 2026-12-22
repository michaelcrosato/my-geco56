// KayKit Mixed Bags: a bit of everything.
import { lower, numbered, rules } from '../lib/names.mjs'
const NAMES = [[/^autumn_wreath/, 'wreath_autumn'], [/^beartrap_A/, 'bear_trap'], [/^beartrap_B/, 'bear_trap_rusty'], [/^book_mimic/, 'mimic_book'], [/^cat_headphones_([A-D])/, (_, k) => `headphones_cat_${{ A: 'pink', B: 'black', C: 'yellow', D: 'green' }[k]}`], [/^chain_hanging/, 'chain_hanging'], [/^chainlinks/, 'chain_links'], [/^chainlink$/, 'chain_link'], [/^chicken_plushie/, 'plush_chicken'], [/^circus_tent/, 'tent_circus'], [/^comicbook_A/, 'comic_book'], [/^comicbooks_stacked/, 'comic_books'], [/^comicbox_/, 'comic_box_'], [/^fire_hydrant/, 'hydrant_classic'], [/^flax_flower/, 'flower_flax'], [/^gamer_chair_A/, 'chair_gaming_blue'], [/^gamer_chair_B/, 'chair_gaming_pink'], [/^frame_C/, 'painting_manor'], [/^ghost_tote/, 'bag_ghost'], [/^guitar_A/, 'guitar_blue'], [/^guitar_B/, 'guitar_pink'], [/^guitarcase/, 'guitar_case'], [/^handheld_console/, 'game_console'], [/^haunted_manor/, 'haunted_house_mini'], [/^instantcamera_picture_B/, 'photo_instant'], [/^instantcamera/, 'camera_instant'], [/^mining_helmet/, 'helmet_mining'], [/^bicycle_helmet/, 'helmet_bike'], [/^ornate_mirror/, 'mirror_gothic'], [/^puzzlecube_complete/, 'puzzle_cube'], [/^puzzlecube_incomplete/, 'puzzle_cube_mixed'], [/^rollerskate_pair/, 'roller_skates'], [/^rollerskate_/, 'roller_skate_'], [/^waterbottle/, 'water_bottle'], [/^woodstove/, 'wood_stove']]
export default {
  family: 'toy', credit: 'mixed-bag-1', files: ['kaykit/mixed-bag-1/**/Assets/gltf/*.gltf', 'kaykit/mixed-bag-2/**/Assets/gltf/*.gltf'], tags: '',
  rename: (b) => b === 'glass_a' ? 'mirror' : 'oddments', texture: (b) => b === 'mirror' ? { size: 256, rough: 0.05, metal: 0.9 } : { exact: true, size: 512, rough: 0.45, glowSize: 512 },
  part: (node, src) => node === src ? null : /_lid$/.test(node) ? 'lid' : /claw_\w_left/.test(node) ? 'jaw_left' : /claw_\w_right/.test(node) ? 'jaw_right' : /mimic_top/.test(node) ? 'lid' : /tongue/.test(node) ? 'tongue' : node === 'chain' ? 'chain' : /^chair_top/.test(node) ? 'seat' : node === 'pointer' ? 'pointer' : null,
  model(src) {
    if (/^comicbox_open_B|^instantcamera_picture_A|^frame_[AB]|^puzzlecube_center/.test(src)) return null // they show an advertisement, or are duplicates
    const n = lower(numbered(rules(src, NAMES))), o = { name: n }
    if (/^chain_hanging|^cobweb_[34]/.test(n)) { o.mount = 'ceiling'; o.origin = 'keep' } if (/^painting|^wreath/.test(n)) { o.mount = 'wall'; o.origin = 'keep'; o.col = 'none' }
    if (/^bear_trap/.test(n)) o.tags = 'trap hazard hunting'; if (/^haunted/.test(n)) o.tags = 'manor mansion horror building miniature'; if (/^tent_circus/.test(n)) o.tags = 'miniature carnival fair'; if (/cobweb/.test(n)) o.col = 'none'
    return o
  },
}
