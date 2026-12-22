// Quaternius Ultimate Platformer Pack: round, bright things for a 3D platformer, on 2 m cubes with their origin in the middle.
import { rules, lower, table } from '../lib/names.mjs'
const T = table(`
Arrow arrow_flat direction
Arrow_Side sign_arrow_side direction
Arrow_Up sign_arrow_up direction
Bomb bomb_skull
Bouncer bouncer spring jump
Bridge_Modular bridge_plank_end role=floor
Bridge_Modular_Center bridge_plank_middle role=floor
Bridge_Small bridge_plank_small
Bush bush_leafy
Bush_Fruit bush_apple
Cannon cannon_cartoon
Cannonball cannonball
Chest chest_star treasure
Cloud_1 cloud_1
Cloud_2 cloud_2
Cloud_3 cloud_3
Coin coin_star pickup collectible
Door door_cartoon
Fence_1 fence_picket_single
Fence_Corner fence_picket_corner
Fence_Middle fence_picket
Fruit apple pickup food
Gem_Blue gem_blue pickup collectible
Gem_Green gem_green pickup collectible
Gem_Pink gem_pink pickup collectible
Goal_Flag flag_goal finish
Grass_1 grass_clump_1
Grass_2 grass_clump_2
Grass_3 grass_clump_3
Hazard_Cylinder spike_cylinder hazard trap
Hazard_Saw saw_blade hazard trap
Hazard_SpikeTrap spike_trap hazard trap
Heart heart pickup life
Heart_Half heart_half pickup life
Heart_Outline heart_outline
Key key_star pickup
Lever lever switch
Pipe_90 pipe_rivet_bend role=pipe
Pipe_End pipe_rivet_end role=pipe
Pipe_Straight pipe_rivet role=pipe
Pipe_T pipe_rivet_tee role=pipe
Plant_Large plant_large
Plant_Small plant_small
Rock_1 rock_grey_1
Rock_2 rock_grey_2
RockPlatforms_1 rock_platform_1
RockPlatforms_2 rock_platform_2
RockPlatforms_3 rock_platform_3
RockPlatforms_Large rock_platform_large
RockPlatforms_Medium rock_platform_medium
RockPlatform_Tall rock_platform_tall
Spikes spikes_tall hazard
SpikyBall spike_ball hazard mace
Stairs ladder_plank
Stairs_Modular_End stairs_plank_end role=stairs
Stairs_Modular_Middle stairs_plank_middle role=stairs
Stairs_Modular_Start stairs_plank_start role=stairs
Stairs_Small stairs_plank_small
Star star pickup collectible
Star_Outline star_outline
Thunder lightning pickup power
Tower tower_cartoon castle
Tree tree_leafy
Tree_Fruit tree_apple
`)
export default {
  family: 'toy', credit: 'platformer-game-kit', files: 'quaternius/platformer-game-kit/**/*.gltf', tags: 'platformer jump cartoon', kit: { name: 'playground', grid: [2, 2, 2], scheme: 'tile' },
  finish: (n) => /metal|gold|gem|heart|red$|pipe|black/i.test(n) ? 'satin' : 'matte',
  model(src, file) {
    if (/^(Character|Bee|Crab|Enemy|Skull)/.test(src) || /(2D|3D)\//.test(file) || /Single Cube\/.*_Single/.test(file)) return null
    let o; const num = /^Numbers_(\d)/.exec(src); if (num) return { name: `number_${num[1]}`, tags: 'digit score', col: 'none' }
    if (/^Cube_(Bricks|Crate|Default|Exclamation|Question|Spikes)/.test(src)) return { name: lower(rules(src, [[/Default/, 'Metal']])), origin: 'keep', shift: [0, 1, 0], role: 'block', col: 'box', tags: 'block box' }
    const m = /^Cube_(Grass|Dirt)_(.+)$/.exec(src); if (m) { return { name: lower(`cube_${m[1]}_${m[2]}`).replace('_single', '').replace('1x1_center', 'row').replace('1x1_end', 'row_end').replace('1x1center', 'row').replace('1x1end', 'row_end'), origin: 'keep', shift: [0, 1, 0], role: /Corner/.test(m[2]) ? 'corner' : 'floor', col: 'box', tags: 'terrain ground block', double: false } }
    const t = T.get(src); if (!t) { console.log('   ? playground', src); return null }
    o = { ...t, role: t.role ?? null, kit: t.role ? undefined : false, origin: t.role ? 'keep' : 'drop' }; if (t.role === 'pipe') o.shift = [0, 1, 0]
    if (/^(tree)/.test(t.name)) Object.assign(o, { col: 'trunk', trunk: [0.45, 3.2] }); if (/^(coin|gem|heart|star|lightning|apple|key)/.test(t.name)) o.col = 'none'; if (/^bush|^grass|^plant|^cloud/.test(t.name)) o.col = 'none'; if (/^rock_platform|^bridge|^stairs|^tower/.test(t.name)) o.col = 'mesh'
    return o
  },
  part: (node, src) => /^Chest_?(Top|Lid|Up)/i.test(node) ? 'lid' : src === 'Lever' && /lever/i.test(node) && node !== 'Lever' ? 'lever' : null,
}
