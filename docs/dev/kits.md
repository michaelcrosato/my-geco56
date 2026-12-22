# Models: how they stand, how held things point, how kits fit together

Every rule here is true for all models in `assets/models` except characters and creatures. The pictures are drawn from the library by `node pipeline/kits.mjs`, which is also the shortest working code for each kit.

## Everything
Metres. +Y is up, the front faces +Z. `rot` turns from +Z towards +X, so a piece that faces +Z faces +X after 90 degrees, -Z after 180, -X after 270.
The origin is where the thing stands on the ground, in its middle, except:
- `mount: 'wall'`: the origin is on its flat back (z = 0) and it sticks out towards +Z. `mount: 'ceiling'`: the origin is where it hangs from.
- kit pieces keep the origin that makes them snap (below). `low` in the catalogue is the height of a model's lowest point when that is not the ground.
- held things: the origin is the grip.

Floors and roads lie 1 to 2 cm above y 0, so they never flicker on level ground. Pavements are a kerb higher.

## What the catalogue says
| field | meaning |
|---|---|
| `size` `tris` `style` `tags` | width, height, depth in metres; triangles; hero toy low real; search words |
| `best: true` | one of the names to know first |
| `col` | collision: box ball cylinder hull mesh none, or `trunk` with `trunk: [radius, height]` for trees |
| `lod: [a, b]` | how far, in metres, the `_lod1` and `_lod2` meshes are from the original; also `off` in the extras of those nodes. Draw one when that is about a pixel |
| `kit` `role` `grid` `scheme` | the kit, what the piece is in it, its cell in metres, how pieces are placed (below) |
| `edges: 'n e s w'` | the sides by which a road or river leaves a tile: n is -Z, e +X, s +Z, w -X; hexagons use e se sw w nw ne |
| `rise: 'n'` | the side that stairs or a slope climb to. Nearly all climb to -Z |
| `parts` | nodes you may move: lid door door_left door_right wheel_fl wheel_fr wheel_bl wheel_br turret blades lever button |
| `hinge: { part, axis, open }` | turn that part (or, without `part`, the whole model) about its own origin by `open` radians. With door_left, turn door_right by minus as much |
| `slide: { axis, by }` `press: { part, down }` `spin: { part, axis }` | doors that slide, buttons and gates that sink, blades that turn |
| `light: [x, y, z]` | where its light belongs |
| `muzzle` `tip` | end of the barrel; far end of the blade |
| `hold` | one two bow gun long shield book back |
| `human: 8` | pieces of a map: a person is 8 times smaller than usual |

## Held things
As a person who looks along +Z would hold them out in front, with the fist at the origin.
- Blades, axes, hammers, staffs, tools: the shaft runs along +Y, the cutting edge or the head faces +Z.
- Guns and crossbows: the barrel points along +Z, up is +Y.
- Bows: limbs along Y, the string on the -Z side, the arrow leaves along +Z. Arrows and bolts point along +Z.
- Shields: the front faces +Z, the strap is at the origin.

## Schemes
- **edge-out**: walls stand on the edges of the cells and face outwards. A wall's origin is the middle of its foot.
- **edge-in**: the same, but they face the room.
- **cell**: a wall fills a whole cell of the map and runs through its middle to the neighbours it joins.
- **tile**: every piece is a whole tile with its origin in the middle. **hex**: the same with hexagons.

For a room of w by d with its middle at 0, walls that face out go to: front `[x, z = +d/2]` turned 0, right `[x = +w/2, z]` turned 90, back turned 180, left turned 270. Walls that face in: the back wall `z = -d/2` turned 0, the left wall `x = -w/2` turned 90, the front wall turned 180, the right wall turned 270.

## village (hero, edge-out, 2 x 3 x 2 m)
![village](kits/village.jpg)
- Walls `wall_plaster*` and `wall_stone*` are 2 m wide; storeys stand at y 0, 3, 6. Put `corner_stone` or `corner_wood_wide` on each corner: turned 0 at (+x, +z), 90 at (+x, -z), 180 at (-x, -z), 270 at (-x, +z).
- Openings: `window_wood` goes with `*_window` and `*_window_framed`, `window_wood_round` with `*_window_round`, `window_wood_thin` with `*_window_thin`, `shutters*` over them: all at the same place and turn as the wall. A door is `door_frame_stone` or `door_frame_wood` at the wall's place and a leaf `door_wood_1..4` at x -0.51, z -0.08 of the wall; the hinge is its origin. Round walls take the `_round` ones.
- `roof_tile_4x6` covers 4 m across and 6 m along; its ridge runs along Z and it stands at the top of the walls (y 3 x storeys) in the middle of the house. `roof_gable_4` closes both ends: at z +3 turned 0, at z -3 turned 180. Turn all by 90 for a ridge along X. `roof_tile_6x4` is an extension that starts at z 0. `roof_tower` covers a 4 x 4 m tower. `roof_dormer` faces +X.
- `overhang_*` replaces a wall of an upper storey that stands 1 m further out (`_deep`: 2 m). `balcony*` rails stand on `floor_wood` tiles one cell in front of the wall. `stairs_wood` starts at its origin and climbs 3 m within 4.5 m. `stairs_stone*` climb 1 m per cell; `stairs_stone_platform*` are the landings.
- Ready-made: `house_small_1..3 house_1..4 tavern smithy chapel windmill stable warehouse tower_watch gatehouse`.

## city (hero, edge-out, 2 x 3 x 2 m) and street (hero, tile, 6 m)
![city](kits/city.jpg)
- Walls are flat at z 0 and 0.2 m thick towards the inside; sides simply meet at the corner. Most are 2 m wide; `wall_brick_panel*`, `wall_brick_window_double`, `wall_brick_window_arched_wide` and `wall_shopfront_window_wide` are 4 m. `_1m` and `_4m` are other heights.
- Hide corners with `column_brick_quoins` or `column_brick` (at the left end of each side, same turn as the side), or `column_corner_brick_base`, `column_corner_brick`, `_top` (origin on the corner, turned 0 at (+x, +z)). `column_iron*` and `column_limestone*` stand free.
- On top: a `cornice_*` row 1 m high, `_left` first and `_right` last as seen from outside. `roof_flat_*` goes to the height of the cornice's top and lies 0.2 m lower. Or `roof_slate_cornice*`: 3.2 m high, leaning back over 2 m; `_corner` takes the first cell of every side, then a flat roof one cell smaller.
- `wall_limestone_door` takes `door_city_1`, `wall_shopfront_door` takes `door_city_2` or `_3`: at x +0.5, z -0.12 of the wall. `wall_*_step_*`, `cornice_*_step_*` and `roof_flat_step*` make recesses.
- `street_2_lanes` (12 m wide) and `street_4_lanes` (18 m) are 6 m long and run along X. `street_crossing` and `street_tee` (closed at +Z) fit the 18 m street: centre the first piece 12 m from the middle. `street_curve_*` and `road_mark_curve_*` turn about their origin; their middle line is 6 m (2 lanes) or 9 m (4 lanes) from it. `road_mark_*` lie on any road at y 0. Pavements are at y 0.17: stand things there.
- Ready-made: `building_shop_1..2 building_corner building_flats_1..2 building_office_1..2 building_bank building_depot building_brick_small building_brick_medium building_brick_large`.

## scifi (hero, edge-in, 4 x 5 x 4 m)
![scifi](kits/scifi.jpg)
- `wall_scifi*` (white), `wall_scifi_dark*` and `wall_scifi_glass*` are 3 m high; `wall_top_scifi_*` goes to the same place and turn and reaches from 3 to 5 m. `wall_low_scifi_*` are 1 or 2 m high, for steps between levels. `floor_edge_scifi*` covers the foot of a wall.
- Corners have their origin in the middle of the tile and cover its -Z and +X sides: turned 0 they are the back right corner of a room, 90 back left, 180 front left, 270 front right. `_inner` is seen from inside a room, `_outer` from outside a block. `_round` ones take a curved floor (`floor_scifi*_curve`).
- `door_frame_scifi*` stands in place of a wall and its top. The leaves `door_scifi_*` are half doors: put one at the frame's place and one turned by 180; each slides by `slide`.
- `stairs_scifi*` and `ramp_scifi*` have their top edge at the origin and their foot at +Z (2 m high within 4 m; `_short` 1 m, `_wide_tall` 3 m); `stairs_rails_scifi*` fit them. `railing_scifi` is 4 m wide, `_3` and `_2` are 3 and 2 m.

## dungeon (toy, cell, 4 x 4 x 4 m)
![dungeon](kits/dungeon.jpg)
Draw a map; every wall cell takes the piece that joins its neighbours. Unturned they join: `toy_wall`, `toy_wall_doorway`, `toy_wall_window_*`, `toy_wall_gated`: w e. `toy_wall_corner`: w s. `toy_wall_tee`: w e s. `toy_wall_cross`: all. `toy_wall_half` runs from the middle to e, `toy_wall_half_endcap` from w to the middle. Turning by 90 makes n into w, w into s, s into e, e into n.
Floors `toy_floor_*_large` fill a cell, `_small` a quarter. `toy_stairs*` start at +Z and climb 4 m to the origin's edge (`_long` within 8 m). `toy_foundation_stone_*` are 2 m blocks for raised ground.

## arena (toy, cell, 4 m)
![arena](kits/arena.jpg)
As the dungeon, but `toy_wall_arena_corner` and `toy_arena_border_corner` join w and n, and the wall corner is an open arch. `toy_wall_arena_gate` sinks by `press`.

## diner (toy, edge-in, 4 m; counters 2 m)
![diner](kits/diner.jpg)
Walls are the same on both sides and stand on the edges of `toy_floor_checker`; `toy_pillar_diner_1` closes the corners. Counters and stoves are 2 m wide and deep and 1 m high, with their back to -Z; `toy_cabinet_*` hang with their back at the origin.

## prototype (toy, edge-in, 4 m)
![prototype](kits/prototype.jpg)
Grey-box pieces `toy_proto_*` and a shooting range `toy_wall_range*`. Walls stand centred on the edges, `toy_floor_grid` has its top at y 0, slopes and stairs climb 4 m to -Z.

## graveyard (toy, edge-in, 4 m)
![graveyard](kits/graveyard.jpg)
Fences and gates are 4 m wide and centred on the edge; `toy_fence_graveyard_pillar` goes on every joint. `toy_ground_grave` is an open grave.

## lowdungeon (low, edge-in, 2 m)
![lowdungeon](kits/lowdungeon.jpg)
`low_wall_stone` is 2 x 2 m: stack a second row at y 2. `low_arch_stone` replaces two by two of them. `low_wall_stone_top` caps a wall. Stairs climb 2 m to -Z.

## fort (real, edge-out)
![fort](kits/fort.jpg)
A chain, not a grid: `real_wall_fort_1` and `_2` are 14.82 m long, `_3`, `_4` and `real_wall_fort_gate_1` 7.41 m, `real_wall_fort_thick_*` 14.56 m, `_end` 4.85 m. The sloping outside is at z 0 and faces +Z, the wall is 2.55 m thick (thick: 4.17 m) and 7.5 m high to the walkway. `real_tower_fort_round` (7.9 m radius) hides every corner. `real_walkway_fort_*` go behind the wall at z -2.55, `real_stairs_fort_1` climbs along +X.

## hexagon (toy, hex, 2 m across)
![hexagon](kits/hexagon.jpg)
Points at +Z and -Z. The middle of column c in row r is x = 2c + (r odd ? 1 : 0), z = 1.732 r. Tiles are 1 m thick with their top at y 0. Turning by 60 degrees moves every edge one step: e, ne, nw, w, sw, se. `toy_mini_*` are the houses, hills and trees for it; the same buildings in life size are `toy_house_*`, `toy_castle_*`, `toy_tavern_*` and so on. `_slope_low` and `_slope_high` climb 0.5 and 1 m to e.

## town and citytiles (toy, tile, 10 m)
![town](kits/town.jpg) ![citytiles](kits/citytiles.jpg)
`toy_road_*` with `toy_building_N_tile` (a house with its pavement) and `toy_plot_*` (another set, rounder). Turn tiles until their `edges` meet.

## streets (low, tile, 10 m)
![streets](kits/streets.jpg)
`low_road_*`. Raised roads are 1.8 m high, bridges 2.7 m; the ramps climb to their `rise`. Bridges cross `low_canal_water`.

## track (toy, tile, 15 m) and toytrain (toy)
![track](kits/track.jpg)
`toy_track_corner` joins s and w, `_straight` and `_finish` n and s. `toy_train_track_straight` is 1 m long along Z; `toy_train_track_curve` turns about its origin with a radius of 2 m.

## spacebase (toy, tile, 10 m)
![spacebase](kits/spacebase.jpg)
Modules in the middle of a tile, `toy_base_tunnel_1` along X in the tile between two of them, `toy_base_roof_*` on a module at y 5. `toy_cliff_mars_*` are ground tiles, 5 m high steps.

## scaffold (toy, tile, 4 m)
![scaffold](kits/scaffold.jpg)
Wooden decks at 0.1 m (`_low`), 2.1 m (`_medium`) and 4.1 m (`_high`); `_narrow` ones are 2 m wide. `_railing` has rails on both long sides (narrow: only on +Z), `_corner_left` on +Z and +X, `_corner_right` on +Z and -X. The stairs climb 2 m to -Z.

## Loose tiles
- **platformer** (toy): `toy_platform_4x2x1_blue` is 4 wide, 2 deep, 1 high, in blue green red yellow; `_slope_` ones climb to -Z. `toy_pipe_*` are 2 m wide.
- **blocks** (toy): 2 m cubes that stand on their origin. **ground** (toy): 2 m tiles 1, 1.5 and 2 m high with slopes. **deck** (toy): floating platforms. **playground** (toy): 2 m cubes, planks and pipes for side-scrollers that run along X. **squares** (toy): 2 m map tiles with roads and shores.
