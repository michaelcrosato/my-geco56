// Quaternius Medieval Village MegaKit: timber-framed houses on a 2 m grid, storeys 3 m high.
import { table } from '../lib/names.mjs'
const T = table(`
Balcony_Cross_Corner balcony_cross_corner role=railing
Balcony_Cross_Straight balcony_cross role=railing
Balcony_Simple_Corner balcony_corner role=railing
Balcony_Simple_Straight balcony role=railing
Corner_Exterior_Brick corner_stone role=corner
Corner_ExteriorWide_Brick corner_stone_wide role=corner
Corner_Exterior_Wood corner_wood role=corner
Corner_ExteriorWide_Wood corner_wood_wide role=corner
Corner_Exterior_TopDown corner_wood_top_bottom role=corner
Corner_Exterior_TopOnly corner_wood_top role=corner
Corner_Interior_Big corner_wood_inside_wide role=corner
Corner_Interior_Small corner_wood_inside role=corner
Door_1_Flat door_wood_1 role=leaf
Door_1_Round door_wood_1_round role=leaf
Door_2_Flat door_wood_2 role=leaf
Door_2_Round door_wood_2_round role=leaf
Door_4_Flat door_wood_3 role=leaf
Door_4_Round door_wood_3_round role=leaf
Door_8_Flat door_wood_4 role=leaf
Door_8_Round door_wood_4_round role=leaf
DoorFrame_Flat_Brick door_frame_stone role=frame
DoorFrame_Flat_WoodDark door_frame_wood role=frame
DoorFrame_Round_Brick door_frame_stone_round role=frame
DoorFrame_Round_WoodDark door_frame_wood_round role=frame
Floor_Brick floor_brick role=floor
Floor_RedBrick floor_brick_red role=floor
Floor_UnevenBrick floor_cobble role=floor
Floor_WoodDark floor_wood_dark role=floor
Floor_WoodDark_Half1 floor_wood_dark_half_1 role=floor
Floor_WoodDark_Half2 floor_wood_dark_half_2 role=floor
Floor_WoodDark_Half3 floor_wood_dark_half_3 role=floor
Floor_WoodDark_OverhangCorner floor_wood_dark_angled_1 role=floor
Floor_WoodDark_OverhangCorner2 floor_wood_dark_angled_2 role=floor
Floor_WoodLight floor_wood role=floor
Floor_WoodLight_OverhangCorner floor_wood_angled_1 role=floor
Floor_WoodLight_OverhangCorner2 floor_wood_angled_2 role=floor
HoleCover_90Angle floor_beam_corner role=trim
HoleCover_90Half floor_beam_corner_short role=trim
HoleCover_90Stairs floor_beam_stairs role=trim
HoleCover_Straight floor_beam role=trim
HoleCover_StraightHalf floor_beam_short role=trim
Overhang_Plaster_Corner overhang_plaster_corner role=overhang
Overhang_Plaster_Corner_Front overhang_plaster_corner_square role=overhang
Overhang_Plaster_Long overhang_plaster_deep role=overhang
Overhang_Plaster_Short overhang_plaster role=overhang
Overhang_RoofIncline_Plaster overhang_plaster_ceiling_slope role=overhang
Overhang_RoofIncline_UnevenBricks overhang_stone_ceiling_slope role=overhang
Overhang_Roof_Plaster overhang_plaster_ceiling role=overhang
Overhang_Roof_UnevenBricks overhang_stone_ceiling role=overhang
Overhang_Side_Plaster_Long_L overhang_plaster_side_deep_left role=overhang
Overhang_Side_Plaster_Long_R overhang_plaster_side_deep_right role=overhang
Overhang_Side_Plaster_Short_L overhang_plaster_side_left role=overhang
Overhang_Side_Plaster_Short_R overhang_plaster_side_right role=overhang
Overhang_Side_UnevenBrick_Long_L overhang_stone_side_deep_left role=overhang
Overhang_Side_UnevenBrick_Long_R overhang_stone_side_deep_right role=overhang
Overhang_Side_UnevenBrick_Short_L overhang_stone_side_left role=overhang
Overhang_Side_UnevenBrick_Short_R overhang_stone_side_right role=overhang
Overhang_UnevenBrick_Corner overhang_stone_corner role=overhang
Overhang_UnevenBrick_Corner_Front overhang_stone_corner_square role=overhang
Overhang_UnevenBrick_Long overhang_stone_deep role=overhang
Overhang_UnevenBrick_Short overhang_stone role=overhang
Prop_Brick1 stone_block_1 brick rubble
Prop_Brick2 stone_block_2 brick rubble
Prop_Brick3 stone_block_3 brick rubble
Prop_Brick4 stone_block_4 brick rubble
Prop_Chimney chimney_stone role=chimney
Prop_Chimney2 chimney_cobble role=chimney
Prop_Crate crate_large
Prop_ExteriorBorder_Corner curb_stone_corner role=trim
Prop_ExteriorBorder_Straight1 curb_stone_1 role=trim
Prop_ExteriorBorder_Straight2 curb_stone_2 role=trim
Prop_MetalFence_Ornament fence_iron_ornate role=fence
Prop_MetalFence_Simple fence_iron role=fence
Prop_Support beam_brace role=trim
Prop_Vine1 vine_1 mount=wall
Prop_Vine2 vine_2 mount=wall
Prop_Vine4 vine_3 mount=wall
Prop_Vine5 vine_4 mount=wall
Prop_Vine6 vine_5 mount=wall
Prop_Vine9 vine_6 mount=wall
Prop_Wagon cart
Prop_WoodenFence_Extension1 fence_wood_2 role=fence
Prop_WoodenFence_Extension2 fence_wood_3 role=fence
Prop_WoodenFence_Single fence_wood role=fence
Roof_2x4_RoundTile roof_tile_2x4 role=roof
Roof_Dormer_RoundTile roof_dormer role=roof
Roof_Front_Brick2 roof_gable_2 role=gable
Roof_Front_Brick4 roof_gable_4 role=gable
Roof_Front_Brick4_Half_L roof_gable_4_left role=gable
Roof_Front_Brick4_Half_R roof_gable_4_right role=gable
Roof_Front_Brick6 roof_gable_6 role=gable
Roof_Front_Brick6_Half_L roof_gable_6_left role=gable
Roof_Front_Brick6_Half_R roof_gable_6_right role=gable
Roof_Front_Brick8 roof_gable_8 role=gable
Roof_Front_Brick8_Half_L roof_gable_8_left role=gable
Roof_Front_Brick8_Half_R roof_gable_8_right role=gable
Roof_FrontSupports roof_rafters role=trim
Roof_Log roof_ridge_beam role=trim
Roof_Modular_RoundTiles roof_tile_single role=trim
Roof_RoundTile_2x1 roof_tile_2x1 role=roof
Roof_RoundTile_2x1_Long roof_tile_2x1_long role=roof
Roof_RoundTiles_4x4 roof_tile_4x4 role=roof
Roof_RoundTiles_4x6 roof_tile_4x6 role=roof
Roof_RoundTiles_4x8 roof_tile_4x8 role=roof
Roof_RoundTiles_6x4 roof_tile_6x4 role=roof
Roof_RoundTiles_6x6 roof_tile_6x6 role=roof
Roof_RoundTiles_6x8 roof_tile_6x8 role=roof
Roof_RoundTiles_6x10 roof_tile_6x10 role=roof
Roof_RoundTiles_6x12 roof_tile_6x12 role=roof
Roof_RoundTiles_6x14 roof_tile_6x14 role=roof
Roof_RoundTiles_8x8 roof_tile_8x8 role=roof
Roof_RoundTiles_8x10 roof_tile_8x10 role=roof
Roof_RoundTiles_8x12 roof_tile_8x12 role=roof
Roof_RoundTiles_8x14 roof_tile_8x14 role=roof
Roof_Support2 roof_bracket role=trim
Roof_Tower_RoundTiles roof_tower role=roof
Roof_Wooden_2x1 roof_wood role=roof
Roof_Wooden_2x1_Center roof_wood_middle role=roof
Roof_Wooden_2x1_Center_Mirror roof_wood_middle_mirror role=roof
Roof_Wooden_2x1_Corner roof_wood_corner role=roof
Roof_Wooden_2x1_L roof_wood_left role=roof
Roof_Wooden_2x1_Middle roof_wood_flat role=roof
Roof_Wooden_2x1_R roof_wood_right role=roof
Stair_Interior_Rails stairs_wood_rails role=railing
Stair_Interior_Simple stairs_wood role=stairs
Stair_Interior_Solid stairs_wood_solid role=stairs
Stair_Interior_SolidExtended stairs_wood_solid_long role=stairs
Stairs_Exterior_NoFirstStep stairs_stone_upper role=stairs
Stairs_Exterior_Platform stairs_stone_platform role=stairs
Stairs_Exterior_Platform45 stairs_stone_platform_corner role=stairs
Stairs_Exterior_Platform45Clean stairs_stone_platform_corner_plain role=stairs
Stairs_Exterior_PlatformU stairs_stone_platform_end role=stairs
Stairs_Exterior_SidePlatform stairs_stone_platform_side role=stairs
Stairs_Exterior_Sides stairs_stone_walls role=stairs
Stairs_Exterior_Sides45 stairs_stone_walls_corner role=stairs
Stairs_Exterior_SidesU stairs_stone_walls_end role=stairs
Stairs_Exterior_SingleSide stairs_stone_wall role=stairs
Stairs_Exterior_SingleSideThick stairs_stone_wall_thick role=stairs
Stairs_Exterior_Straight stairs_stone role=stairs
Stairs_Exterior_Straight_Center stairs_stone_middle role=stairs
Stairs_Exterior_Straight_L stairs_stone_left role=stairs
Stairs_Exterior_Straight_R stairs_stone_right role=stairs
Wall_Arch wall_wood_arch role=door
Wall_BottomCover wall_beam_bottom role=trim
Wall_Plaster_Door_Flat wall_plaster_door role=door
Wall_Plaster_Door_Round wall_plaster_door_round role=door
Wall_Plaster_Door_RoundInset wall_plaster_door_inset role=door
Wall_Plaster_Straight wall_plaster role=wall
Wall_Plaster_Straight_Base wall_plaster_plain role=wall
Wall_Plaster_Straight_L wall_plaster_brace_left role=wall
Wall_Plaster_Straight_R wall_plaster_brace_right role=wall
Wall_Plaster_Window_Thin_Round wall_plaster_window_thin role=window
Wall_Plaster_Window_Wide_Flat wall_plaster_window role=window
Wall_Plaster_Window_Wide_Flat2 wall_plaster_window_framed role=window
Wall_Plaster_Window_Wide_Round wall_plaster_window_round role=window
Wall_Plaster_WoodGrid wall_plaster_lattice role=window
Wall_UnevenBrick_Door_Flat wall_stone_door role=door
Wall_UnevenBrick_Door_Round wall_stone_door_round role=door
Wall_UnevenBrick_Straight wall_stone role=wall
Wall_UnevenBrick_Window_Thin_Round wall_stone_window_thin role=window
Wall_UnevenBrick_Window_Wide_Flat wall_stone_window role=window
Wall_UnevenBrick_Window_Wide_Round wall_stone_window_round role=window
Window_Roof_Thin awning_wood_thin role=trim
Window_Roof_Wide awning_wood role=trim
WindowShutters_Thin_Flat_Closed shutters_thin_flat_closed role=shutters
WindowShutters_Thin_Flat_Open shutters_thin_flat role=shutters
WindowShutters_Thin_Round_Closed shutters_thin_closed role=shutters
WindowShutters_Thin_Round_Open shutters_thin role=shutters
WindowShutters_Wide_Flat_Closed shutters_closed role=shutters
WindowShutters_Wide_Flat_Open shutters role=shutters
WindowShutters_Wide_Round_Closed shutters_round_closed role=shutters
WindowShutters_Wide_Round_Open shutters_round role=shutters
Window_Thin_Flat1 window_wood_thin_flat role=glazing
Window_Thin_Round1 window_wood_thin role=glazing
Window_Wide_Flat1 window_wood role=glazing
Window_Wide_Round1 window_wood_round role=glazing
`), DIR = 'quaternius/medieval-village-megakit/Medieval Village MegaKit?Standard?/', NORMALS = new URL('../../.cache/src/quaternius/medieval-village-megakit/Medieval Village MegaKit[Standard]/Textures/Normals Godot-Unity/', import.meta.url)
export default {
  family: 'hero', credit: 'medieval-village-megakit', files: DIR + 'glTF/*.gltf', tags: 'medieval village house fantasy town', kit: { name: 'village', grid: [2, 3, 2], scheme: 'edge-out' }, colors: false, max: 3200, origin: 'keep',
  rename: (b) => ({ t_wood_trim: 'wood', t_uneven_brick: 'cobble', t_brick: 'brick', t_red_brick: 'brick_red', t_rock_trim: 'stone', t_round_tiles: 'roof_tiles', t_plaster: 'plaster', t_metal_ornaments: 'iron', t_vine_leaf: 'vine_leaf' })[b] ?? b,
  texture(b) { const own = { wood: 'T_WoodTrim_Normal.png', cobble: 'T_UnevenBrick_Normal.png', brick: 'T_Brick_Normal.png', brick_red: 'T_Brick_Normal.png', stone: 'T_RockTrim_Normal.png', plaster: 'T_Plaster_Normal.png' }[b]; return { size: 1024, normalSize: 1024, ormSize: 512, ...(b === 'wood' ? { orm: decodeURIComponent(new URL('../T_WoodTrim_ORM.png', NORMALS).pathname) } : {}), ...(own ? { normal: decodeURIComponent(new URL(own, NORMALS).pathname) } : {}) } },
  uvSet: (name, file) => /8x14/.test(file) && /Wood/.test(name) ? 0 : undefined,
  model(src) {
    const t = T.get(src); if (!t) { console.log('   ? village', src); return null }
    const o = { ...t, role: t.role ?? null, kit: t.role ? undefined : false, origin: t.role || t.mount ? 'keep' : 'drop' }, r = t.role
    o.col = r === 'wall' || r === 'floor' || r === 'fence' || r === 'leaf' ? 'box' : /^(trim|railing|shutters|glazing)$/.test(r) ? (r === 'railing' ? 'mesh' : 'none') : r ? 'mesh' : /^vine/.test(t.name) ? 'none' : /^cart/.test(t.name) ? 'box' : undefined
    if (r === 'leaf') o.hinge = { axis: 'y', open: 1.7 }; if (/^vine/.test(t.name)) o.double = true
    return o
  },
}
