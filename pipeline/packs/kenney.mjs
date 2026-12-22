// Kenney's starter kits: a sandy arena, a small platformer, city tiles and a race track with trucks.
import { held } from '../lib/held.mjs'
import { table, wheel } from '../lib/names.mjs'
const SETS = [
  ['mini-arena', 4, 'mini-arena', 'arena colosseum gladiator roman', { name: 'arena', grid: [4, 4, 4], scheme: 'cell' }, table(`
banner banner_arena
block arena_block role=block
border-corner arena_border_corner role=corner
border-straight arena_border role=railing
bricks arena_bricks rubble
column column_sandstone role=pillar
column-damaged column_sandstone_broken role=pillar ruin
floor floor_sand role=floor col=box
floor-detail floor_sand_detail role=floor col=box
stairs stairs_sandstone role=stairs
stairs-corner stairs_sandstone_corner role=stairs
stairs-corner-inner stairs_sandstone_corner_inner role=stairs
statue statue_soldier
tree tree_cypress
trophy trophy scale=0.3
wall wall_arena role=wall
wall-corner wall_arena_corner role=corner col=mesh
wall-gate wall_arena_gate role=door col=mesh
weapon-rack weapon_rack
weapon-spear spear_arena scale=0.8
weapon-sword sword_short scale=0.8 gladius`)],
  ['starter-kit-3d-platformer', 2, 'starter-kit-3d-platformer', 'platformer jump', { name: 'deck', grid: [4, 1, 4], scheme: 'tile' }, table(`
block-coin block_coin pickup question
brick block_brick breakable
cloud cloud_cube sky
coin coin_chunky pickup
flag flag_checkpoint
grass grass_tuft
grass-small grass_tuft_small
platform deck_small role=floor
platform-medium deck_medium role=floor
platform-large deck_large role=floor
platform-falling deck_falling role=floor
platform-grass-large-round deck_round_grass role=floor`)],
  ['starter-kit-fps', 2, 'starter-kit-fps', 'arena shooter', { name: 'deck', grid: [4, 1, 4], scheme: 'tile' }, table(`
blaster blaster_chunky scale=0.42
blaster-repeater blaster_twin scale=0.42 repeater
platform-large-grass deck_large_grass role=floor
wall-high cover_high wall
wall-low cover_low wall`)],
  ['starter-kit-city-builder', 10, 'starter-kit-city-builder', 'city town tile urban', { name: 'citytiles', grid: [10, 5, 10], scheme: 'tile' }, table(`
building-garage plot_garage role=building
building-small-a plot_house_1 role=building
building-small-b plot_house_2 role=building
building-small-c plot_house_3 role=building
building-small-d plot_shop role=building
grass plot_grass role=floor
grass-trees plot_trees role=floor park
grass-trees-tall plot_trees_tall role=floor park
pavement plot_pavement role=floor
pavement-fountain plot_fountain role=floor square park
road-corner plot_road_corner role=floor street
road-intersection plot_road_cross role=floor street
road-split plot_road_tee role=floor street
road-straight plot_road role=floor street
road-straight-lightposts plot_road_lamps role=floor street`)],
  ['starter-kit-racing', 1.5, 'starter-kit-racing', 'racing race track', { name: 'track', grid: [15, 1, 15], scheme: 'tile' }, table(`
decoration-empty track_grass role=floor
decoration-forest track_forest role=floor
track-bump track_bump
track-corner track_corner role=floor
track-finish track_finish role=floor
track-straight track_straight role=floor
track-tents track_tents role=floor
vehicle-motorcycle motorcycle
vehicle-truck-green truck_green pickup jeep
vehicle-truck-purple truck_purple pickup jeep
vehicle-truck-red truck_red pickup jeep
vehicle-truck-yellow truck_yellow pickup jeep`)],
]
/** The sides by which a road leaves its tile: n is -Z, e is +X, s is +Z, w is -X. */
const EDGES = { plot_road: 'n s', plot_road_lamps: 'n s', plot_road_corner: 's w', plot_road_cross: 'n e s w', plot_road_tee: 'e s w', track_straight: 'n s', track_finish: 'n s', track_corner: 's w' }
export default {
  family: 'toy', credit: 'mini-arena', tags: '',
  rename: (_, file) => /mini-arena/.test(file) ? 'arena' : /racing/.test(file) ? 'racing' : /fps/.test(file) ? 'fps' : 'city', texture: () => ({ exact: true, size: 512, rough: 0.6 }),
  async build(pack, plain) {
    for (const [dir, scale, credit, tags, kit, T] of SETS) {
      pack.def = { ...this, credit, tags, scale, kit }
      await plain(pack, { ...pack.def, files: `kenney/${dir}/**/*.glb`, part: (n) => wheel(n) ?? (n === 'gate' ? 'gate' : n === 'fork' ? 'fork' : null), model(src) {
        const t = T.get(src); if (!t) return null; const o = { ...t, kit: t.role ? undefined : false, origin: t.role ? 'keep' : 'drop', role: t.role ?? null }
        if (/^vehicle/.test(src)) Object.assign(o, { type: 'vehicle', col: 'box' }); if (/^blaster/.test(src)) Object.assign(o, held('blaster', '')); if (/^weapon-(spear|sword)/.test(src)) Object.assign(o, held(t.name, ''), src === 'weapon-sword' ? { turn: [['x', 180]] } : {})
        if (/^track-(corner|straight|finish|tents)|^building|^decoration|fountain|trees/.test(src)) o.col = 'mesh'; if (/^tree/.test(src)) { o.col = 'trunk'; o.trunk = [0.5, 1.2] }
        if (/^plot/.test(t.name)) { o.shift = [0, 0.012, 0]; if (/road/.test(t.name)) o.col = 'mesh' } if (EDGES[t.name]) o.edges = EDGES[t.name]
        if (/^wall-gate/.test(src)) o.press = { part: 'gate', down: -2 }; return o
      } })
    }
  },
}
