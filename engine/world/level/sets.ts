// What belongs together: a generator and its cans, a bed with boots beside it and a suitcase under it, a desk with its lamp and chair.
// And what lies on tables, desks and shelves of each kind of place. Rooms (grim.ts, themes.ts) name these like furniture.
import type { Names } from './grim'

export interface Group {
  /** What the group is about: it stands at a wall, in a corner or free. */ main: Names
  /** Beside it, one after the other: what, on which side (1 right, -1 left, 0 either), how far it stands out from the wall. */ by?: [Names, number, number?][]
  /** On the floor before it, nobody stumbles over it: what, how far out, how far to the side. */ before?: [Names, number, number?][]
  /** Before it, turned to it. */ seat?: Names; /** All round it: what, how many. */ round?: [Names, number]; /** Under it, lying. */ under?: Names
  /** On it for certain, in the middle of its back edge; and what else may lie there, how many. */ bears?: string[]; top?: string[]; n?: number
  /** On the wall over it, and how high. */ over?: [Names, number]
  /** A lamp on it: kind, how far to its side (-1 to 1). */ lamp?: [kind: string, side: number, power?: number, color?: string]
}
const CANS = 'real_jerrycan', SEAT = ['real_stool_metal_2', 'stool_round'], TINS = ['real_food_cans', 'real_food_packs', 'real_thermos', 'real_food_packs']
export const SETS: Record<string, Group> = {
  // ---- power and work ----
  set_generator: { main: 'real_generator', by: [[CANS, 1, 0.05], [CANS, 1, 0.12], ['real_oil_can', -1, 0.25]], over: ['real_fuse_box', 1.55] },
  set_fuel: { main: 'real_drum_blue', by: [['real_drum_blue', 1], [CANS, 1, 0.1], ['real_oil_tin', -1, 0.2]] },
  set_gas: { main: ['real_gas_tank', 'gas_bottles'], by: [['real_gas_tank', 1, 0.03], ['bucket', -1, 0.05]] },
  set_compressor: { main: 'real_compressor', by: [['real_toolbox', 1, 0.4], ['real_oil_can', -1, 0.5]] },
  set_welding: { main: 'real_welding_cart', by: [['real_gas_tank', 1, 0.05], ['real_cement_bag', -1, 0.02]] },
  set_bench: { main: 'workbench_steel', by: [['ladder', 0, 0.02]], top: ['real_oil_can', 'real_spray_cans', 'real_multimeter', 'real_oil_tin', 'real_toolbox'], n: 3, over: ['wall_plan', 1.8] },
  set_drill: { main: 'real_table_industrial', bears: ['real_drill_press'], by: [['real_toolbox', 1, 0.15], ['real_stool_metal_2', -1, 0.1]] },
  set_toolcart: { main: 'real_tool_cart', top: ['real_toolbox', 'real_wrench', 'real_oil_can', 'real_oil_tin', 'real_spray_cans', 'real_multimeter'], n: 6 },
  set_rack: { main: 'real_shelf_steel_1', by: [['real_shelf_steel_1', 1], [['real_cardboard_box', 'real_crate_plastic_2'], -1, 0.05]] },
  set_stock: { main: ['real_shelf_steel_1', 'shelf_stores'], by: [[['real_cardboard_box', 'real_crate_plastic_2'], 0, 0.08]] },
  // ---- what happened here ----
  set_searched: { main: 'cabinet_files', by: [['cabinet_files', 1, 0], ['real_cardboard_box', -1, 0.1]], before: [['papers', 0.75], ['papers_pile', 0.35, -0.35], ['books_fallen', 0.6, 0.6]] },
  set_repair: { main: 'panel_open', by: [['real_toolbox', 1, 0.35], ['cable_reel', -1, 0.05]], before: [['cables_floor', 0.8, 0.2], ['real_wrench', 0.55, 0.3], ['real_multimeter', 0.4, -0.25]] },
  set_dropped: { main: 'trolley_tools', before: [['tray_fallen', 0.55, 0.2], ['papers', 0.9, -0.4]], by: [['real_stool_metal_2', 0, 0.2]] },
  set_mattress: { main: 'mattresses', before: [['papers', 0.7, 0.4]], by: [['bucket', 0, 0.1]] },
  set_cargo: { main: 'pallet_boxes', by: [['real_cardboard_box', 0, 0.3]], before: [['debris', 0.6, 0.3]] },
  set_cable: { main: 'cable_reel', by: [['real_toolbox', 1, 0.2], ['real_jerrycan', -1, 0.1]] },
  // ---- crates ----
  set_boxes: { main: 'real_cardboard_box', by: [['real_cardboard_box', 1, 0.05], [['real_cardboard_box', 'real_crate_plastic_2'], -1, 0.12]] },
  set_crates: { main: ['real_crate_military', 'real_ammo_crate'], by: [['real_ammo_crate', 1, 0.05], [['real_jerrycan_steel', 'real_cardboard_box'], -1, 0.05]] },
  isle_crates: { main: ['real_crate_military', 'real_ammo_crate'], by: [['real_ammo_crate', 1, -0.1], [['real_ammo_crate_open', 'real_ammo_crate'], -1, 0.25]] },
  isle_boxes: { main: ['real_cardboard_box', 'real_crate_plastic_2'], by: [['real_cardboard_box', 1, 0.1], ['real_cardboard_box', -1, -0.08], ['real_crate_plastic_2', 1, 0]] },
  isle_cargo: { main: 'real_hand_truck', by: [['real_cardboard_box', 1, 0.2], ['real_cardboard_box', -1, 0.1], ['real_cardboard_box', 1, 0.05]] },
  isle_ward: { main: 'gurney', by: [['trolley_tools', 1, 0.3], ['real_stool_metal_2', -1, 0.6]] },
  isle_desk: { main: ['real_desk_metal', 'desk_old'], seat: SEAT, lamp: ['pipe', 0.75], top: ['papers_pile', 'real_clipboard', 'real_binder', 'real_thermos', 'typewriter'], n: 4, by: [['real_cardboard_box', 0, 0.1]] },
  isle_table: { main: ['real_table_plain', 'real_table_wood'], by: [['real_stool_metal_2', 1, 0.1], ['real_stool_metal_2', -1, 0.2]] },
  isle_sofa: { main: 'real_sofa_antique', by: [['real_table_side_2', 1, 0.1], ['real_suitcase_1', -1, 0.1]] },
  isle_chairs: { main: 'real_table_side_2', bears: ['real_lamp_oil'], n: 1, by: [['real_chair_green', 1, -0.2], [['real_chair_green', 'real_armchair'], -1, -0.1]] },
  isle_work: { main: 'real_tool_cart', top: ['real_toolbox', 'real_wrench', 'real_oil_can', 'real_oil_tin', 'real_spray_cans', 'real_multimeter'], n: 6, by: [['real_stool_metal_2', 1, 0.1]] },
  isle_meal: { main: ['real_table_wood', 'real_table_plain'], round: [['real_chair_white', 'real_stool_metal_2'], 4] },
  isle_bench: { main: 'bench_waiting', by: [['bucket', 0, 0.1]] },
  // ---- free in the wide rooms of our time and of the next ----
  isle_round: { main: 'table_round', round: [['chair_dining', 'stool_round'], 3] },
  isle_waiting: { main: 'bench_waiting', by: [['plant_tall', 1, 0.05], [['bin', 'real_trash_bag'], -1, 0.1]], before: [['rug', 0.9]] },
  isle_lounge: { main: ['real_table_coffee_round', 'table_coffee'], round: [['real_armchair_modern', 'armchair'], 3] },
  isle_printer: { main: 'printer', by: [['cabinet_files', 1, 0], ['bin', -1, 0.1]] },
  isle_bed: { main: 'bed_hospital', by: [['monitor_cart', 1, 0.15], ['iv_stand', -1, 0.1]] },
  isle_plants: { main: 'plant_tall', by: [['plant_tall', 1, 0], ['bench_waiting', -1, 0]] },
  isle_crew: { main: 'table_round', round: ['stool_round', 4] },
  isle_console: { main: 'console', seat: 'chair_scifi', by: [['terminal_scifi', 1, 0]] },
  isle_arms: { main: 'desk_scifi_wide', bears: ['rifle_scifi_1'], top: ['ammo_box_small', 'pistol_scifi_1', 'magazine_rifle', 'grenade', 'health_pack'], n: 5, by: [['crate_scifi_frame', 1, 0], ['ammo_box_closed', -1, 0.1]] },
  isle_chests: { main: 'chest_scifi', by: [['chest_scifi', 1, 0], [['barrel_scifi', 'canister_steel'], -1, 0.05]] },
  isle_freight: { main: 'crate_scifi_block', by: [['crate_scifi_frame', 1, 0], [['barrel_scifi', 'canister_steel'], -1, 0.05], ['ammo_box', 1, 0.1]] },
  isle_racks: { main: 'server_rack', by: [['server_rack', 1, 0], ['server_rack', -1, 0]] },
  // ---- to sleep and to live ----
  set_bed: { main: ['bed_iron', 'bed_iron', 'real_bed_iron'], under: ['real_suitcase_1'], by: [['real_stool_metal_2', 1, 0.02], ['real_rubber_boots', -1, 0.9]] },
  set_bunk: { main: 'bunk_army', under: ['real_suitcase_1', 'real_crate_military'], by: [['real_rubber_boots', 1, 1.1], [['real_crate_military', 'real_stool_metal_2'], -1, 0.05]] },
  set_leader: { main: 'bed_iron', under: 'real_suitcase_1', by: [['cabinet_files', 1, 0], ['real_rubber_boots', -1, 1]] },
  set_tv: { main: ['real_cabinet_painted_1'], bears: ['real_television'], by: [[['real_stool_metal_2'], 0, 0.1]] },
  set_stove: { main: ['real_stove_barrel', 'stove_iron'], by: [['bucket', 1, 0.05], ['real_stool_metal_2', -1, 0.15]], top: ['real_kettle'], n: 1 },
  set_cook: { main: ['real_stove_electric', 'stove'], by: [['real_table_plain', 1, 0], ['gas_bottles', -1, 0.05]], bears: ['real_pot_enamel'], n: 0 },
  set_pantry: { main: ['real_shelf_steel_1', 'shelf_stores'], top: TINS, by: [['real_crate_plastic_2', 0, 0.05]] },
  // ---- to write, to listen, to look into things ----
  set_radio: { main: ['real_desk_metal', 'desk_old'], bears: ['real_radio_field'], top: ['real_notepads', 'real_clipboard', 'real_thermos', 'papers_pile'], n: 3, seat: SEAT, lamp: ['pipe', 0.78], over: [['wall_plan', 'wall_board'], 1.75] },
  set_office: { main: ['real_desk_metal', 'desk_old'], seat: SEAT, lamp: ['pipe', -0.75], top: ['typewriter', 'real_clipboard', 'papers_pile', 'real_binder', 'real_notepads', 'real_thermos'], n: 4, over: ['wall_board', 1.8] },
  set_laptop: { main: ['real_table_plain', 'desk_old'], bears: ['real_laptop_old'], top: ['real_notepads', 'real_thermos'], n: 2, seat: SEAT },
  set_microscope: { main: ['real_table_plain', 'desk_old'], bears: ['real_microscope'], top: ['real_clipboard', 'real_notepads'], n: 2, seat: SEAT, lamp: ['pipe', 0.7, 0.8] },
  set_chemistry: { main: ['real_table_plain', 'trolley_tools'], bears: ['real_chemistry_set'], n: 0, by: [['gas_bottles', 0, 0.02]] },
  // ---- wards ----
  set_wheelchair: { main: 'real_wheelchair', by: [['real_crutches', 0, 0]] },
  set_medicine: { main: ['real_cabinet_painted_1', 'cabinet_glass'], bears: ['real_first_aid_box'], top: ['real_bottle_bleach', 'real_bottle_cleaner', 'real_vase_3'], n: 3, by: [['real_stool_metal_2', 0, 0.1]] },
  set_larder: { main: 'real_cabinet_old', top: ['real_pot_brass_1', 'real_pan_brass', 'real_jug_clay', 'real_bottle_wine_1', 'real_vase_2'] },
  set_clean: { main: 'bucket', by: [['real_bottle_bleach', 1, 0.05], ['real_bottle_cleaner', 1, 0.12], ['real_rubber_boots', -1, 0.05]] },
  // ---- an old house ----
  set_mantel: { main: 'real_commode_gothic', bears: ['real_clock_mantel'], top: ['real_vase_brass_2', 'real_photo_1', 'real_vase_2'], n: 3, over: ['real_mirror_ornate', 1.95] },
  set_tea: { main: 'real_table_round_2', bears: ['real_tea_set'], top: ['real_lamp_oil'], n: 1, by: [['real_chair_green', 1, 0], ['real_chair_green', -1, 0]] },
  set_lounge: { main: ['real_sofa_antique', 'real_sofa_leather'], by: [['real_table_side_2', 1, 0.05]], over: [['real_picture_2', 'real_picture_1'], 1.95] },
  set_nook: { main: 'real_chair_green', by: [['real_table_side_2', 0, 0.05]] },
  set_trunk: { main: 'real_suitcase_1', by: [['real_cardboard_box', 0, 0.05], ['books_fallen', 0, 0.2]] },
  // ---- made in our time ----
  home_tv: { main: 'real_sideboard_modern', bears: ['real_television_2'], top: ['real_photo_1', 'real_vase_3', 'real_boombox'], n: 2 },
  home_books: { main: 'real_bookshelf_empty' },
  home_pantry: { main: 'real_shelves_painted', by: [['real_trash_bag', 0, 0.05]] },
  office_side: { main: ['real_sideboard_modern', 'cabinet_files'], bears: ['real_kettle'], top: ['real_binder', 'real_thermos', 'real_photo_1'], n: 3 },
  office_boxes: { main: 'real_cardboard_box', by: [['real_cardboard_box', 1, 0.04], ['real_trash_bag', -1, 0]] },
  school_side: { main: 'real_cabinet_painted_1', top: ['real_books_encyclopedia', 'real_microscope_brass', 'real_football', 'real_photo_1'], n: 3 },
}

type Kit = Partial<Record<'desk' | 'table' | 'shelf' | 'bench' | 'stand', string[]>> & { /** What the names used in rooms stand for here. */ swap: Record<string, Names>; /** What hangs on walls that are still empty, beside the signs and boards. */ wall: string[]; /** Groups for the empty middle of a large room. */ isle: string[]; /** Groups and things for walls that are still bare. */ side?: string[] }
const PAPER = ['papers_pile', 'real_clipboard', 'real_binder', 'real_notepads'], TOOLS = ['real_toolbox', 'real_oil_can', 'real_oil_tin', 'real_wrench', 'real_spray_cans', 'real_multimeter']
const WORN = { clock: 'real_clock_wall', fuse_box: 'real_fuse_box', stool_round: 'real_stool_metal_2', stove_iron: 'set_stove' }
const NEW = { clock: 'real_clock_wall', stool_round: 'real_stool_metal_2', stool: 'real_stool_metal_2', plant_pot: 'real_plant_potted', lockers: 'lockers_new', cabinet_files: 'cabinet_files_new' }
/** By style: the small things that lie about there, and which scanned thing takes the place of one made in code. */
export const KITS: Record<string, Kit> = {
  asylum: {
    desk: [...PAPER, 'typewriter', 'real_photo_1', 'real_clock_alarm'], table: ['real_tea_set', 'real_vase_3', 'papers_pile', 'real_notepads', 'real_clock_alarm', 'books_fallen'], shelf: ['real_cardboard_box', 'real_binder', 'papers_pile', 'real_bottle_bleach', 'real_bottle_cleaner', 'real_first_aid_box', 'real_suitcase_1'], bench: ['real_microscope_brass', 'real_bottle_bleach', 'real_clipboard'], stand: ['real_clock_alarm', 'real_photo_1', 'real_vase_3', 'papers_pile'],
    swap: { ...WORN, bed_iron: 'set_bed', bed_frame: 'real_bed_iron', desk_old: 'real_desk_metal', wheelchair: 'real_wheelchair', real_microscope: 'real_microscope_brass', real_crate_plastic_2: 'real_cardboard_box', portrait: ['real_picture_4', 'real_picture_5'] }, wall: ['real_payphone', 'real_first_aid_box', 'real_picture_5', 'real_clock_wall', 'real_picture_4'], isle: ['set_wheelchair', 'isle_boxes', 'isle_ward', 'isle_desk', 'isle_table', 'isle_meal'], side: ['set_searched', 'set_dropped', 'set_mattress', 'set_trunk', 'set_clean', 'set_boxes', 'set_gas', 'real_chair_white', 'real_fire_extinguisher', 'real_bookshelf_empty', 'real_armchair'],
  },
  bunker: {
    desk: [...PAPER, 'real_thermos', 'real_flashlight_old'], table: ['real_thermos', 'real_food_cans', 'real_notepads', 'real_lantern_oil', 'papers_pile', 'real_flashlight_old', 'real_food_packs'], shelf: ['real_food_packs', 'real_food_cans', 'real_cardboard_box', 'real_jerrycan_steel', 'real_toolbox', 'real_ammo_box', 'real_first_aid_box', 'real_oil_tin', 'real_ammo_box'], bench: ['real_ammo_box', 'real_toolbox', 'real_oil_tin', 'real_multimeter'], stand: ['real_flashlight_old', 'real_thermos', 'real_lantern_oil'],
    swap: { ...WORN, bed_iron: 'set_bed', bed_frame: 'real_bed_iron', bunk_army: 'set_bunk', desk_old: 'real_desk_metal', real_jerrycan: 'real_jerrycan_steel', real_crate_plastic_2: 'real_cardboard_box' }, wall: ['real_payphone', 'real_gas_mask', 'real_first_aid_box', 'real_clock_wall', 'real_fuse_box'], isle: ['isle_crates', 'isle_boxes', 'isle_desk', 'isle_table', 'isle_meal'], side: ['set_repair', 'set_cargo', 'set_mattress', 'set_cable', 'set_searched', 'set_crates', 'set_fuel', 'set_boxes', 'real_fire_extinguisher', 'real_chair_white', 'set_stock', 'set_trunk'],
  },
  outpost: {
    desk: [...PAPER, 'real_thermos'], table: ['real_thermos', 'real_food_cans', 'real_notepads', 'real_lantern_oil', 'real_pot_enamel', 'real_kettle', 'real_food_packs'], shelf: ['real_food_packs', 'real_food_cans', 'real_cardboard_box', 'real_crate_plastic_2', 'real_toolbox', 'real_first_aid_box', 'real_thermos', 'real_jerrycan_plastic'], bench: ['real_microscope', 'real_clipboard', 'real_thermos'], stand: ['real_thermos', 'real_lantern_oil'],
    swap: { ...WORN, bunk_army: 'set_bunk', desk_old: 'real_desk_metal', stove: 'real_stove_electric', real_jerrycan: 'real_jerrycan_plastic', real_crate_military: 'real_cardboard_box' }, wall: ['real_postcards', 'real_first_aid_box', 'real_clock_wall', 'real_fuse_box'], isle: ['isle_boxes', 'isle_desk', 'isle_table', 'isle_meal'], side: ['set_repair', 'set_cargo', 'set_searched', 'set_cable', 'set_mattress', 'set_boxes', 'set_fuel', 'real_fire_extinguisher', 'set_stock', 'set_trunk', 'real_chair_white'],
  },
  metro: {
    desk: [...PAPER, 'real_thermos', 'real_flashlight_old'], table: [...TOOLS, 'real_thermos', 'papers_pile'], shelf: ['real_cardboard_box', 'real_toolbox', 'real_oil_tin', 'real_first_aid_box', 'real_binder'], bench: TOOLS, stand: ['real_thermos', 'real_binder'],
    swap: { ...WORN, desk_old: 'real_desk_metal', ladder: 'real_ladder_step' }, wall: ['real_payphone', 'real_first_aid_box', 'real_fuse_box', 'real_camera_security_2'], isle: ['isle_boxes', 'isle_work', 'isle_desk', 'isle_bench'], side: ['set_repair', 'set_cable', 'set_searched', 'set_boxes', 'real_fire_extinguisher', 'ladder', 'set_cargo', 'real_utility_box', 'bag_rubbish'],
  },
  plant: {
    desk: [...PAPER, 'real_thermos'], table: [...TOOLS, 'real_thermos', 'papers_pile'], shelf: ['real_cardboard_box', 'real_toolbox', 'real_oil_tin', 'real_oil_can', 'real_spray_cans', 'real_multimeter'], bench: TOOLS, stand: ['real_thermos', 'real_oil_can'],
    swap: { ...WORN, desk_old: 'real_desk_metal', ladder: 'real_ladder_step' }, wall: ['real_payphone', 'real_first_aid_box', 'real_fuse_box', 'real_clock_wall', 'real_camera_security_2'], isle: ['isle_work', 'isle_boxes', 'set_compressor', 'isle_cargo', 'isle_desk', 'isle_bench'], side: ['set_repair', 'set_cable', 'set_cargo', 'set_searched', 'set_fuel', 'set_gas', 'set_boxes', 'real_fire_extinguisher', 'ladder', 'set_stock', 'real_utility_box', 'real_tool_chest', 'set_welding', 'real_stool_metal_2'],
  },
  manor: {
    desk: ['typewriter', 'papers_pile', 'real_photo_1', 'books_fallen', 'real_vase_2'], table: ['real_tea_set', 'real_vase_2', 'real_candelabra_3', 'books_fallen', 'real_lamp_oil'], shelf: ['real_pot_brass_1', 'real_pan_brass', 'real_jug_clay', 'real_vase_2', 'real_books_encyclopedia', 'real_suitcase_1', 'real_bottle_wine_1'], bench: ['real_jug_clay', 'real_pot_brass_1'], stand: ['real_lamp_oil', 'real_photo_1', 'real_vase_2', 'real_books_encyclopedia', 'real_vase_brass_2'],
    swap: { clock_tall: 'real_clock_grandfather', portrait: ['real_picture_2', 'real_picture_5', 'portrait', 'real_picture_1'], stove_iron: 'set_stove', bucket: 'real_bucket_wood_1' }, wall: ['real_picture_1', 'real_picture_5', 'real_mirror_ornate', 'real_picture_2'], isle: ['set_tea', 'isle_sofa', 'isle_chairs', 'isle_meal'], side: ['set_nook', 'set_trunk', 'real_commode_gothic', 'real_chair_white', 'real_chest_sea', 'real_table_side_2', 'sheeted', 'real_armchair'],
  },
  office: {
    desk: [...PAPER, 'real_thermos', 'real_photo_1'], table: ['real_clipboard', 'real_notepads', 'real_thermos', 'real_binder'], shelf: ['real_binder', 'real_cardboard_box', 'real_books_encyclopedia', 'real_photo_1'], stand: ['real_binder', 'real_plant_potted', 'papers_pile', 'real_photo_1'],
    swap: { ...NEW, sofa: 'real_sofa_leather', armchair: 'real_armchair_modern', table_coffee: 'real_table_coffee_round', desk_teacher: 'real_desk_metal', shelf_files: 'real_shelf_steel_1', box_card_1: 'real_cardboard_box' }, wall: ['real_picture_4', 'real_clock_wall', 'real_camera_security_1', 'real_first_aid_box'], isle: ['office_boxes', 'isle_round', 'isle_lounge', 'isle_printer', 'isle_plants', 'isle_waiting'],
  },
  hospital: {
    desk: PAPER, table: ['real_clipboard', 'real_notepads', 'real_vase_3'], shelf: ['real_cardboard_box', 'real_first_aid_box', 'real_bottle_cleaner', 'real_binder'], bench: ['real_microscope', 'real_clipboard'], stand: ['real_vase_3', 'real_clipboard', 'real_first_aid_box', 'real_binder'],
    swap: { ...NEW, box_card_1: 'real_cardboard_box' }, wall: ['real_first_aid_box', 'real_clock_wall', 'real_payphone', 'real_picture_4', 'real_camera_security_1'], isle: ['set_wheelchair', 'isle_bed', 'isle_waiting', 'isle_plants'],
  },
  school: {
    desk: [...PAPER, 'real_books_encyclopedia', 'real_clock_alarm'], table: ['real_notepads', 'real_clipboard', 'real_food_packs'], shelf: ['real_books_encyclopedia', 'real_binder', 'real_cardboard_box', 'real_football', 'real_photo_1'], bench: ['real_microscope_brass', 'real_clipboard'], stand: ['real_binder', 'real_football', 'real_photo_1', 'real_plant_potted'],
    swap: { ...NEW, real_microscope: 'real_microscope_brass', chair_dining: 'real_chair_school', desk_teacher: 'real_desk_metal', sofa: 'real_sofa_leather', armchair: 'real_armchair_modern', table_coffee: 'real_table_coffee_round', box_card_1: 'real_cardboard_box' }, wall: ['real_clock_wall', 'real_picture_4', 'real_first_aid_box', 'real_postcards'], isle: ['school_side', 'isle_round', 'isle_lounge', 'isle_plants'],
  },
  house: {
    desk: ['real_notepads', 'real_photo_1', 'real_binder'], table: ['real_vase_3', 'real_bananas', 'real_notepads', 'real_bowl_wood_1', 'real_tea_set'], shelf: ['real_books_encyclopedia', 'real_vase_3', 'real_photo_1', 'real_clock_alarm', 'real_boombox', 'real_bowl_wood_1'], stand: ['real_clock_alarm', 'real_photo_1', 'real_vase_3', 'real_notepads'],
    swap: { ...NEW, sofa: 'real_sofa_long', armchair: 'real_armchair_modern', table_coffee: 'real_table_coffee_2', chair_dining: 'real_chair_dining', tv_stand: 'home_tv', stove: 'real_stove_electric' }, wall: ['real_picture_4', 'real_clock_wall', 'real_postcards'], isle: [], side: ['real_table_console', 'real_cabinet_drawers', 'real_cabinet_painted_1', 'real_armchair', 'real_chair_white', 'real_shelves_painted'],
  },
  warehouse: {
    desk: PAPER, table: TOOLS, shelf: ['real_cardboard_box', 'real_toolbox', 'real_spray_cans', 'real_crate_plastic_2'], bench: TOOLS, stand: ['real_thermos', 'real_clipboard'],
    swap: { ...NEW, box_card_1: 'real_cardboard_box', drum: 'real_drum_blue', ladder: 'real_ladder_step' }, wall: ['real_fuse_box', 'real_first_aid_box', 'real_clock_wall', 'real_camera_security_1'], isle: ['isle_boxes', 'isle_cargo', 'isle_work', 'set_compressor'], side: ['set_boxes', 'set_stock', 'set_fuel', 'ladder', 'real_hand_truck'],
  },
  lab: {
    desk: PAPER, table: ['real_clipboard', 'real_notepads'], shelf: ['real_cardboard_box', 'real_binder', 'real_first_aid_box'], bench: ['real_microscope', 'real_clipboard', 'real_multimeter'], stand: ['real_clipboard', 'real_binder'],
    swap: NEW, wall: ['real_clock_wall', 'real_first_aid_box', 'real_camera_security_1'], isle: ['set_microscope', 'isle_bed', 'isle_round', 'isle_printer', 'isle_plants'],
  },
}
/** What a room is like, and so what fills its bare walls and its empty middle, as far as the style has it. */
export const LIKE: { rooms: RegExp; side: string[]; isle: string[] }[] = [
  { rooms: /^(boilers|pumps|valves|partstore|switchroom|coldshop|genshed|generators|garage|shaft|workshop|stores|arsenal|loading|racks|coldstore|plant_hall|bunker_hall|archive|medstore|shed)$/, side: ['set_repair', 'set_cable', 'set_cargo', 'set_fuel', 'set_gas', 'set_boxes', 'real_fire_extinguisher', 'ladder', 'set_stock', 'real_utility_box', 'real_tool_chest', 'set_crates', 'real_hand_truck', 'set_welding'], isle: ['isle_work', 'isle_crates', 'isle_cargo', 'isle_boxes', 'set_compressor'] },
  { rooms: /^(washroom)$/, side: ['lockers', 'set_clean', 'bench_waiting', 'radiator', 'set_boxes', 'set_repair', 'set_gas', 'real_fire_extinguisher'], isle: ['isle_bench', 'isle_boxes'] },
  { rooms: /^(scullery|nursery|attic)$/, side: ['set_nook', 'set_trunk', 'real_chest_sea', 'real_table_side_2', 'sheeted', 'real_bookshelf_empty', 'real_chair_white', 'set_boxes'], isle: ['set_tea', 'isle_meal'] },
  { rooms: /^(bathroom)$/, side: ['set_clean', 'real_cabinet_painted_1', 'plant_pot', 'real_stool_metal_2', 'radiator'], isle: [] },
  { rooms: /^(waiting|reception|canteen|lounge|staff|office_hall|ward_hall|lockerhall)$/, side: ['plant_tall', 'cabinet_files', 'bench_waiting', 'set_wheelchair', 'office_boxes', 'real_fire_extinguisher', 'real_cabinet_painted_1', 'real_bookshelf_empty', 'printer', 'vending', 'cooler'], isle: ['isle_waiting', 'isle_lounge', 'isle_round', 'isle_plants'] },
  { rooms: /^(waiting|reception|ward|surgery|canteen|lounge|staff|meeting|desks|boss)$/, side: ['plant_tall', 'cabinet_files', 'bench_waiting', 'set_wheelchair', 'office_boxes', 'real_fire_extinguisher', 'real_cabinet_painted_1', 'real_bookshelf_empty', 'printer', 'cooler'], isle: ['isle_bed', 'isle_round', 'isle_printer', 'isle_plants'] },
  { rooms: /^(old_ward|operating|infirmary|morgue|dispensary|bathhall|laundry|asylum_hall|ward|surgery|waiting|reception)$/, side: ['set_dropped', 'set_mattress', 'cabinet_glass', 'radiator', 'set_boxes', 'set_clean', 'set_wheelchair', 'real_chair_white', 'real_stool_metal_2', 'trolley_tools', 'screen_folding', 'set_gas', 'real_fire_extinguisher'], isle: ['isle_ward', 'set_wheelchair'] },
  { rooms: /^(command|radio|records|controls|foreman|comms|leader|wetlab|outpost_hall|desks|servers|staff|science|biolab)$/, side: ['set_searched', 'set_repair', 'cabinet_glass', 'set_cable', 'cabinet_files', 'set_boxes', 'real_fire_extinguisher', 'real_chair_white', 'real_bookshelf_empty', 'set_trunk', 'bag_rubbish'], isle: ['isle_desk', 'isle_boxes'] },
  { rooms: /^(dayroom|barracks|bunkroom|messhut|living|dining|bedroom|study|kitchen|lounge|canteen)$/, side: ['set_mattress', 'lockers', 'radiator', 'set_searched', 'set_clean', 'set_trunk', 'real_chair_white', 'real_armchair', 'set_boxes', 'real_cabinet_painted_1', 'real_fire_extinguisher'], isle: ['isle_meal', 'isle_table'] },
  { rooms: /^(drawing|banquet|master|library_old|music|manor_hall)$/, side: ['set_nook', 'set_trunk', 'real_commode_gothic', 'real_chair_white', 'real_chest_sea', 'real_table_side_2', 'sheeted', 'real_armchair', 'real_bookshelf_empty'], isle: ['set_tea', 'isle_sofa', 'isle_chairs'] },
]
/** The same for a home, where nobody keeps lockers, printers or wheelchairs. */
export const HOME: typeof LIKE = [
  { rooms: /^hallway$/, side: ['real_table_console', 'plant_tall', 'real_cabinet_painted_1', 'shelf_books', 'real_chair_white', 'real_armchair', 'wardrobe'], isle: [] },
  { rooms: /^(living|study|dining)$/, side: ['shelf_books', 'plant_tall', 'real_cabinet_drawers', 'real_table_console', 'real_armchair', 'real_chair_white', 'radiator', 'real_cabinet_painted_1'], isle: ['isle_meal'] },
  { rooms: /^bedroom$/, side: ['wardrobe', 'real_cabinet_drawers', 'real_cabinet_painted_1', 'real_armchair', 'real_chair_white', 'radiator', 'shelf_books', 'plant_tall'], isle: [] },
  { rooms: /^kitchen$/, side: ['real_cabinet_painted_1', 'real_shelves_painted', 'radiator', 'set_clean', 'real_chair_white', 'plant_tall'], isle: [] },
  { rooms: /^bathroom$/, side: ['set_clean', 'real_cabinet_painted_1', 'plant_pot', 'real_stool_metal_2', 'radiator'], isle: [] },
]
/** What stands in the middle of the wide rooms of the future, which have no kit. */
export const NEXT: Record<string, string[]> = { crew: ['isle_crew', 'isle_lounge', 'isle_chests'], armory: ['isle_arms', 'isle_freight', 'isle_chests'], medbay: ['isle_bed', 'isle_console'], mess: ['isle_crew', 'isle_plants'], bridge: ['isle_console'], cargo: ['isle_freight', 'isle_chests'], core: ['isle_console', 'isle_freight'], servers: ['isle_racks'], biolab: ['isle_console', 'isle_freight'] }
/** Rooms that every style can have bring their own. */
export const ROOM_KIT: Record<string, string> = { greenhouse: 'plant', shaft: 'plant', garage: 'plant', laundry: 'asylum', oratory: 'manor', cinema: 'none', grotto: 'none', snowyard: 'none', courtyard: 'none', roofyard: 'none', stable: 'none', haybarn: 'none', hayloft: 'none' }
/** Groups that rooms of the modern styles get beside what their recipe stands there. */
export const MORE_SETS: Record<string, [string, number][]> = {
  old_ward: [['set_wheelchair', 1], ['set_dropped', 1]], operating: [['set_dropped', 1], ['set_medicine', 1], ['set_gas', 1]], bathhall: [['set_mattress', 1], ['set_clean', 1], ['set_wheelchair', 1]], records: [['set_searched', 1], ['set_office', 1]], dispensary: [['set_dropped', 1], ['set_medicine', 1], ['set_chemistry', 1], ['set_microscope', 1]], dayroom: [['radiator', 2], ['set_tv', 1]], morgue: [['set_dropped', 1], ['set_clean', 1], ['set_medicine', 1]], asylum_hall: [['radiator', 2], ['set_dropped', 1], ['set_wheelchair', 1]],
  command: [['set_searched', 1], ['set_radio', 1], ['set_office', 1]], radio: [['set_radio', 1], ['set_repair', 1]], arsenal: [['set_crates', 1]], generators: [['set_repair', 1], ['set_generator', 1], ['set_fuel', 1]], stores: [['set_cargo', 2], ['set_pantry', 1], ['set_crates', 1]], infirmary: [['set_medicine', 1], ['set_dropped', 1], ['set_mattress', 1]], bunker_hall: [['set_crates', 1], ['set_repair', 1], ['set_cargo', 1]],
  messhut: [['set_cook', 1], ['set_pantry', 1]], wetlab: [['set_microscope', 1], ['set_chemistry', 1]], comms: [['set_repair', 1], ['set_radio', 1], ['set_laptop', 1]], coldshop: [['set_bench', 1], ['set_generator', 1]], coldstore: [['set_stock', 1], ['set_cargo', 1]], genshed: [['set_repair', 1], ['set_generator', 1], ['set_fuel', 1]], outpost_hall: [['set_repair', 1], ['set_boxes', 1]], leader: [['set_leader', 1], ['set_searched', 1], ['set_radio', 1]],
  boilers: [['set_repair', 1], ['set_gas', 1], ['set_toolcart', 1]], controls: [['set_office', 1], ['set_repair', 1]], pumps: [['set_compressor', 1], ['set_toolcart', 1]], switchroom: [['set_repair', 2], ['set_toolcart', 1]], washroom: [['set_clean', 1]], foreman: [['set_office', 1], ['set_searched', 1]], valves: [['set_welding', 1], ['set_gas', 1]], partstore: [['set_cargo', 1], ['set_stock', 1], ['set_drill', 1]], plant_hall: [['set_gas', 1], ['set_repair', 1], ['set_cable', 1]],
  drawing: [['set_lounge', 1], ['set_mantel', 1], ['set_nook', 1]], banquet: [['set_mantel', 1]], master: [['set_mantel', 1], ['set_trunk', 1]], nursery: [['set_trunk', 1], ['set_nook', 1]], library_old: [['set_nook', 1]], scullery: [['set_larder', 1], ['set_clean', 1]], attic: [['set_trunk', 2]], music: [['set_lounge', 1], ['set_nook', 1]], manor_hall: [['set_mantel', 1]],
  garage: [['set_bench', 1], ['set_fuel', 1]], shaft: [['set_fuel', 1]], laundry: [['set_clean', 1]], greenhouse: [['set_clean', 1]],
  desks: [['office_side', 1]], boss: [['home_books', 1]], archive: [['office_boxes', 1], ['set_rack', 1]], lounge: [['office_side', 1]], servers: [['office_boxes', 1]], meeting: [['office_side', 1]],
  ward: [['set_wheelchair', 1]], medstore: [['set_rack', 1]], waiting: [['set_wheelchair', 1]], surgery: [['set_medicine', 1]], classroom: [['school_side', 1]], science: [['set_microscope', 1], ['set_chemistry', 1]], staff: [['office_side', 1]],
  living: [['home_books', 1]], study: [['home_books', 1]], kitchen: [['home_pantry', 1]], loading: [['set_generator', 1], ['set_stock', 1]], workshop: [['set_compressor', 1], ['set_toolcart', 1], ['set_drill', 1]], racks: [['set_toolcart', 1]], biolab: [['set_microscope', 1], ['set_chemistry', 1]],
}

/** How a scanned thing stands or lies: what to turn, how large, and whether it looks at whoever stands before it. */
export const SCALE: Record<string, number> = { real_laptop_old: 0.62, real_microwave: 0.6, real_notepads: 0.62, real_tea_set: 0.72, real_chemistry_set: 0.9, real_books_encyclopedia: 0.95 }
/** Lies flat, its thinnest side up. */
export const LIES = /^real_(hammer|wrench|spanner|screwdriver|pliers|saw$|hacksaw|sledgehammer|crowbar|machete|hatchet|axe|pipe_wrench|bolt_cutters|baseball_bat|spade|tape_player|walkman|magnifying)/
export const FACES = /television|laptop|radio|microwave|clock|photo|boombox|typewriter|crt|microscope|chemistry|books_enc|toolbox|first_aid|multimeter|binder|clipboard|desk_lamp|vice|drill|food_|spray|cash|instrument|tea_set/
/** Leans on the wall behind it. */
export const LEANS = /^real_(crutches|broom|spade|sledgehammer|pickaxe|ladder_metal)/
/** Small enough for a table, and yet it stands on the floor. */
export const FLOOR = /jerrycan|gas_(bottle|tank)|crate|boots|suitcase|bucket|cardboard|drum|generator|tool_chest|trash|cement|stool|tyre|fire_ext|bag|lifebuoy|broom|dustpan|watering|garden|hydrant/
/** One stands before these to use them: the floor there stays free. */
export const USED = /radio|generator|fuse_box|desk|bed(?!_wild)|bunk|locker|cabinet|panel_open|phone|television|_tv|switchgear|workbench|set_(bench|office|laptop|microscope|chemistry|medicine|toolcart|drill)|computer|stove|sinks/
/** Its shelves are full as it comes, or nothing may lie on it. */
export const FULL = /^(shelf_|cabinet_glass|desk_office|kitchen|server|vending|pallet|rack_|morgue|bunk|printer|bin|drum|plant|bath|toilet|sandbags|panel_open|cable_reel|mattresses|tray_|boiler|pump|switchgear|desk_control|turbine|generator|lockers|fridge|washers|organ|altar|pew|seats|forklift|reception|bench_waiting|slab|screen|tank|console|sarc|coffin|statue|stove_iron|freezer|crt|radio_set|books|hay|throne|fireplace|cooler|monitor|wardrobe|grow|shaft|ice|plunge|arcade|stal|reactor|table_holo|clock|column|grave|cabinet_medical)|^real_(airduct|aircon|heater|shutter|utility|books_|cardboard|crate|ammo|suitcase|chest|barrel|drum|stool|television|generator|laptop|instrument|planter|trash|drill|ladder|desk_school|ottoman|bench|table_garden|tool_chest|coffee_cart|cart_storage)/
/** What kind of place its top is. */
/** Painted things that shine too brightly in a dark place, and what the years made of them. */
export const DULL: Record<string, string> = { real_chair_white: '#75654f', real_table_wood: '#8f8172', real_table_plain: '#9a8a78', real_crate_plastic_2: '#8a7f78', real_desk_metal: '#a0a49a', real_tool_cart: '#8f9688', real_tool_chest: '#8a7a78', real_drum_blue: '#8d8a84', real_wheelchair: '#9c9a90', real_cardboard_box: '#a69a8a', real_cabinet_painted_1: '#9a948a', real_trash_bag: '#b0b0b0', real_jerrycan_plastic: '#8f8a80', real_stove_electric: '#a5a096', wardrobe: '#5d4a3a', bench_waiting: '#a0887c', real_mirror_ornate: '#55534e', real_thermos: '#5c6468', real_vase_2: '#8d877a', real_vase_3: '#7d796e', real_vase_ceramic: '#8d877a', real_jug_clay: '#a09a90', real_tea_set: '#a8a294' }
export const kindOf = (name: string): 'desk' | 'table' | 'shelf' | 'bench' | 'stand' => /shel|rack|cabinet_(drawers|old|painted_2)/.test(name) ? 'shelf' : /desk/.test(name) ? 'desk' : /workbench|bench|industrial|tool_cart|trolley/.test(name) ? 'bench' : /table_(side|plant)|nightstand|cabinet|commode|console|sideboard|drawers|stove/.test(name) ? 'stand' : 'table'
/** Every name a list of furniture leads to, for the build. */
export function reach(names: Iterable<string>, kit?: Kit, out = new Set<string>()): Set<string> {
  for (const n of names) { if (out.has(n)) continue; out.add(n); const s = SETS[n], w = kit?.swap[n]; if (w) reach([w].flat(), kit, out); if (s) reach([s.main, s.under, s.seat, s.round?.[0], s.over?.[0], ...(s.by ?? []).map((b) => b[0]), ...(s.before ?? []).map((b) => b[0]), s.bears, s.top, s.lamp && s.lamp[0]].flat().filter((x): x is string => typeof x === 'string').flatMap((x) => (x.startsWith('real_') && kit?.swap[x]) || x), kit && { ...kit, swap: {} }, out); if (kit && !s && !FULL.test(n)) { if (/table|desk|shel|rack|cabinet|commode|nightstand|sideboard|cart|console|trolley/.test(n)) reach(kit[kindOf(n)] ?? [], undefined, out) } }
  return out
}
