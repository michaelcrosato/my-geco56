// Library assets that are used by name in code the needs tool cannot follow. See tools/level-needs.mjs.
const GARDEN = ['tree_oak_1', 'tree_oak_2', 'tree_beech_1', 'bush_1', 'bush_3', 'bush_flowers', 'flower_yellow_group', 'flower_red_group'], HOUSES = ['house_1', 'house_2', 'house_3', 'house_4', 'house_small_1', 'house_small_2', 'house_small_3', 'tavern', 'smithy', 'warehouse'], WOOD = ['planks_worn', 'wood_dark'], STONE = ['stone_blocks', 'concrete_worn'], METAL = ['metal_diamond', 'metal_painted'], SCIFI = ['scifi_floor', 'scifi_wall'], CARS = []
export const NEEDS: { styles: Record<string, string[]>; words: Record<string, string[]> } = {
  styles: {
    outpost: ['snow'], barn: ['thatch'], sewer: ['ambience:river'], metro: ['concrete_worn', 'steel_dark_worn', 'steel_white_chipped'],
    village: [...GARDEN, 'tree_beech_2', 'bush_4', 'flower_cream_group', 'flower_violet_group', 'barrel', 'crate_wood', 'barrel_apples', 'sack', 'bench', 'barrel_rack', 'crate_carrots', 'low_well', 'market_stall', 'market_cart', 'cart', 'chimney_stone'],
    city: [...GARDEN, 'low_streetlight_single', 'planter_concrete', 'bench', 'real_trash_can', 'flower_cream_group', 'flower_violet_group', 'air_conditioner', ...CARS, 'facade_glass', 'facade_brick', 'concrete'],
  },
  words: {
    '.cross': ['sfx:reverse_whoosh_medium_strong'], '.level+hatch': ['sfx:door_wood_1', 'sfx:door_metal_1'],
    '.door+planks': ['planks_dark'], '.door+barn': ['planks_dark'], '.door+stone': ['concrete_worn'], '.door+rusty': ['steel_white_chipped', 'steel_dark_worn'], '.door+blast': ['steel_grey_rusted', 'steel_dark_worn'], '.door+manor': ['wood_dark'], '.door': ['planks_nailed'] /* that of a door that says nothing, also beside others */,
    '.village': [...HOUSES, 'chapel', 'stable', 'windmill', 'village/cobble', 'low_well', 'market_stall', 'market_cart', 'cart', 'barrel', 'crate_wood', 'barrel_rack', 'sack', 'crate_apples'],
    '.building+village': [...HOUSES, 'village/cobble'], '.building+city': ['building_bank', 'building_brick_medium', 'building_brick_small', 'building_corner', 'building_depot', 'building_flats_1', 'building_flats_2', 'building_office_1', 'building_office_2', 'building_shop_1', 'building_shop_2', 'paving_slabs'], '.building+': [...HOUSES, 'village/cobble'],
    '.island+': ['grass_lush', 'rock_cliff', ...GARDEN], '.island+grass': ['grass_lush', 'rock_cliff', ...GARDEN], '.island+sand': ['sand_beach', 'rock_canyon'], '.island+snow': ['snow', 'rock_grey', 'tree_pine_snow_1', 'tree_pine_snow_3'], '.island+stone': ['flagstone', 'rock_grey', 'grass_lush', 'rock_cliff', ...GARDEN], '.island+lava': ['rock_dark', 'lava_crust'], '.island+toy': ['toy_tree_cube_1', 'toy_bush_round_1', 'toy_bush_round_3', 'toy_flower_flax_1', 'grass_lush', 'rock_cliff'],
    '.platform|.stairs|.bridge+wood': WOOD, '.platform|.stairs|.bridge+stone': STONE, '.platform|.stairs|.bridge+metal': METAL, '.platform|.stairs|.bridge+scifi': SCIFI, '.platform+grass': ['grass_lush', 'dirt'], '.platform|.stairs+ice': ['ice'], '.stairs+': STONE, '.bridge+': WOOD, '.bridge+rope': [...WOOD, 'rope'],
    '.fence+': WOOD, '.fence+rails': WOOD, '.fence+palisade': ['log_wall', ...WOOD], '.fence+wire': ['fence_chainlink'], '.fence+stone': STONE, '.fence+hedge': ['hedge'],
  },
}
