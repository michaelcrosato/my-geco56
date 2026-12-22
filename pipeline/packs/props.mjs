// Quaternius Fantasy Props MegaKit: painted wood, iron and cloth for taverns, smithies, markets and wizards' towers.
import { held } from '../lib/held.mjs'
import { table } from '../lib/names.mjs'
const T = table(`
Anvil anvil
Anvil_Log anvil_log stand
Axe_Bronze axe_bronze
Bag sack
Banner_1 banner_red_arm mount=wall
Banner_1_Cloth banner_red mount=wall
Banner_2 banner_blue_arm mount=wall
Banner_2_Cloth banner_blue mount=wall
Barrel barrel
Barrel_Apples barrel_apples fruit
Barrel_Holder barrel_rack keg beer
Bed_Twin1 bed_1
Bed_Twin2 bed_2
Bench bench
Book_5 book_1
Book_7 book_2
Book_Simplified_Single book_3
Book_Stack_1 books_stack_1
Book_Stack_2 books_stack_2
BookGroup_Medium_1 books_row_1
BookGroup_Medium_2 books_row_2
BookGroup_Medium_3 books_row_3
BookGroup_Small_1 books_few_1
BookGroup_Small_2 books_few_2
BookGroup_Small_3 books_few_3
BookStand lectern book stand podium
Bookcase_2 bookcase
Bottle_1 bottle
Bucket_Metal bucket_metal
Bucket_Wooden_1 bucket_wood
Cabinet cabinet sideboard
Cage_Small cage prison animal
Candle_1 candle_1
Candle_2 candle_2
CandleStick candlestick
CandleStick_Stand candelabra_floor
CandleStick_Triple candelabra
Carrot carrot vegetable
Cauldron cauldron
Chain_Coil chain_coil
Chair_1 chair
Chalice chalice goblet cup
Chandelier chandelier mount=ceiling
Chest_Wood chest
Coin coin
Coin_Pile coins_1
Coin_Pile_2 coins_2
Crate_Metal crate_metal
Crate_Wooden crate_wood
Dummy dummy_training
FarmCrate_Apple crate_apples market fruit
FarmCrate_Carrot crate_carrots market vegetable
FarmCrate_Empty crate_open market
Key_Gold key_gold
Key_Metal key_iron
Lantern_Wall lantern_wall mount=wall
Mug mug
Nightstand_Shelf shelf_ladder
Peg_Rack peg_rack mount=wall coat hooks
Pickaxe_Bronze pickaxe_bronze
Pot_1 cooking_pot
Pot_1_Lid cooking_pot_lid
Potion_1 potion_green
Potion_2 potion_red
Potion_4 potion_purple
Pouch_Large pouch
Rope_1 rope_coil_1
Rope_2 rope_coil_2
Rope_3 rope_coil_3
Scroll_1 scroll_green
Scroll_2 scroll_red
Shelf_Arch shelf_arch mount=wall
Shelf_Simple shelf_wall mount=wall
Shelf_Small_Bottles shelf_bottles
Shield_Wooden shield_wood
SmallBottle bottle_small
SmallBottles_1 bottles_small
Stall_Cart_Empty market_cart stall vendor
Stall_Empty market_stall vendor
Stool stool
Sword_Bronze sword_bronze
Table_Fork fork
Table_Knife knife_table
Table_Large table_large
Table_Plate plate
Table_Spoon spoon
Torch_Metal torch_wall mount=wall
Vase_2 vase_1
Vase_4 vase_2
Vase_Rubble_Medium vase_broken
WeaponStand weapon_rack
Whetstone grindstone
Workbench workbench
Workbench_Drawers workbench_drawers
`)
const LIGHT = { candle_1: [0, 0.14, 0], candle_2: [0, 0.27, 0], candelabra: [0, 0.48, 0], candelabra_floor: [0, 1.35, 0], chandelier: [0, -1, 0], lantern_wall: [0, 0.35, 0.95], torch_wall: [0, 0.4, 0.25] }
export default {
  family: 'hero', credit: 'fantasy-props-megakit', files: 'quaternius/fantasy-props-megakit/Exports/glTF/*.gltf', tags: 'medieval fantasy rpg',
  rename: (b) => b.replace(/^t_(trim_)?/, '').replace('page_noise', 'paper'), texture: (b) => b === 'paper' ? { size: 512 } : { size: 1024, normalSize: 1024, ormSize: 512 },
  part: (n) => n === 'Chest_Top' ? 'lid' : null,
  model(src) {
    const t = T.get(src); if (!t) { console.log('   ? props', src); return null }
    const o = { ...t, origin: t.mount || /^banner/.test(t.name) ? 'keep' : 'drop', light: LIGHT[t.name] }
    if (/^(axe|pickaxe|sword|shield)_/.test(t.name)) Object.assign(o, held(t.name, 'x')); if (t.name === 'shield_wood') o.turn = []
    if (t.name === 'chest') o.hinge = { part: 'lid', axis: 'x', open: -1.7 }; if (/^banner/.test(t.name)) { o.col = 'none'; o.sway = undefined }
    if (/^(market|bed|bookcase|cabinet|table_large|workbench|bench)/.test(t.name)) o.col = 'box'; if (/^cauldron|^barrel(_apples)?$|^cooking_pot/.test(t.name)) o.col = 'cylinder'; if (/chandelier|lantern_wall|peg_rack|torch_wall/.test(t.name)) o.col = 'none'
    return o
  },
}
