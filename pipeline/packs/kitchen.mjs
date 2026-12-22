// KayKit Restaurant Bits: a diner and its kitchen on a 4 m grid, with food in every state.
import { lower, numbered, rules } from '../lib/names.mjs'
const NAMES = [[/^wall_orderwindow/, 'wall_diner_hatch'], [/^wall/, 'wall_diner'], [/^door_/, 'door_diner_'], [/^floor_kitchen/, 'floor_checker'], [/^pillar_/, 'pillar_diner_'], [/^kitchencounter_straight_A/, 'counter_drawers'], [/^kitchencounter_straight_B/, 'counter_doors'], [/^kitchencounter_straight_decorated/, 'counter_doors_decorated'], [/^kitchencounter_innercorner/, 'counter_corner_inner'], [/^kitchencounter_outercorner/, 'counter_corner_outer'], [/^kitchencounter_/, 'counter_'], [/^kitchencabinet/, 'cabinet_kitchen'], [/^kitchentable_A/, 'table_steel'], [/^kitchentable_B/, 'table_steel_green'], [/^kitchentable_/, 'table_steel_'],
  [/^food_ingredient_vegetableburger_cooked/, 'patty_veggie_cooked'], [/^food_ingredient_vegetableburger_uncooked/, 'patty_veggie'], [/^food_ingredient_burger_cooked/, 'patty_cooked'], [/^food_ingredient_burger_uncooked/, 'patty'], [/^food_ingredient_burger_trash/, 'patty_burnt'], [/^food_ingredient_ham_trash/, 'ham_burnt'], [/^food_ingredient_/, ''], [/^food_vegetableburger/, 'burger_veggie'], [/^food_/, ''], [/^chair_stool/, 'stool_diner'], [/^chair_/, 'chair_diner_'], [/^crate$/, 'crate_open'], [/^cuttingboard/, 'cutting_board'], [/^dishrack/, 'dish_rack'], [/^extractorhood/, 'extractor_hood'], [/^pan_006/, 'saucepan'], [/^papertowel/, 'paper_towel'], [/^plate/, 'plate_white'], [/^shelf_papertowel/, 'shelf_kitchen'], [/^stew_/, 'stew_'], [/^stove_multi/, 'stove'], [/^towelrail/, 'towel_rail'], [/^knife$/, 'knife_kitchen'], [/^menu$/, 'menu_stand']]
export default {
  family: 'toy', credit: 'restaurant-bits', files: 'kaykit/restaurant-bits/**/Assets/gltf/*.gltf', tags: 'kitchen restaurant cooking diner', kit: { name: 'diner', grid: [4, 4, 4], scheme: 'edge-in' },
  rename: () => 'kitchen', texture: () => ({ exact: true, size: 512, rough: 0.45 }),
  part: (node, src) => node === src ? null : /door_top/.test(node) ? 'door_top' : /door_bottom|_door$/.test(node) ? 'door' : null,
  model(src, file) {
    const n = lower(numbered(rules(src, NAMES))), role = /^wall_diner_doorway/.test(n) ? 'door' : /^wall_diner_(window|hatch)/.test(n) ? 'window' : /^wall_/.test(n) ? 'wall' : /^floor_/.test(n) ? 'floor' : /^pillar/.test(n) ? 'pillar' : /^counter_corner|^cabinet_kitchen_corner/.test(n) ? 'corner' : /^counter|^cabinet_kitchen|^stove/.test(n) ? 'counter' : null
    const o = { name: n, role, kit: role ? undefined : false, origin: role ? 'keep' : 'drop', grid: /counter|corner/.test(role ?? '') && !/^wall/.test(n) ? [2, 1, 2] : undefined }
    if (/^food_/.test(src)) Object.assign(o, { col: 'none', tags: 'food ingredient' })
    if (role === 'floor') { o.shift = [0, -0.5, 0]; o.col = 'box' }
    if (/^fridge|^oven/.test(n)) o.hinge = { part: 'door', axis: /^oven/.test(n) ? 'x' : 'y', open: /^oven/.test(n) ? 1.4 : 1.7 }
    if (/^extractor|^cabinet_kitchen/.test(n)) o.origin = 'keep'
    if (/^towel_rail|^shelf_kitchen/.test(n)) { o.mount = 'wall'; o.origin = 'keep' }
    void file; return o
  },
}
