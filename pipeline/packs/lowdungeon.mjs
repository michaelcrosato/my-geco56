// Quaternius Modular Dungeon: 2 m walls and floors with their origin in the middle, and things to fill the rooms.
import { table } from '../lib/names.mjs'
const T = table(`
Arch arch_stone role=door col=mesh
Arch_bars gate_bars portcullis
Arch_Door_bottompivot door_arched_wood
Bag_Coins bag_coins scale=2.2 loot treasure
Bag_Standing bag_standing scale=2.2 loot
Banner banner_stand
Banner_wall banner_wall mount=ceiling
Barrel barrel_1
Barrel2 barrel_2
Brick brick
Bucket bucket
Chair chair_throne
Chest chest treasure
Chest_Gold chest_gold treasure max=2600 keepError=0.03
Cobweb cobweb_1 spider
Cobweb2 cobweb_2 spider
Coin_Pile coins_pile scale=3 money max=900 keepError=0.03
Column column_1 role=pillar
Column2 column_2 role=pillar
Crate crate
Decorative_Wall wall_stone_loose role=wall
Fence_90_Modular railing_stone_corner role=corner
Fence_End_Modular railing_stone_end role=railing
Fence_Straight_Modular railing_stone role=railing
Floor_BricksSeparate floor_bricks_loose_1
Floor_BricksSeparate2 floor_bricks_loose_2
Floor_Modular floor_stone role=floor
Pedestal pedestal_1
Pedestal2 pedestal_2
Skull skull_human scale=0.45
Spikes spikes trap
Stairs_Modular stairs_stone role=stairs col=mesh
Stairs_SideCover stairs_stone_side role=stairs
Stairs_SideCoverWall stairs_stone_side_wall role=stairs
Statue_Horse statue_horse
Sword_WallMount sword_rack_wall mount=wall
Table_Big table_large
Table_Small table_small
Torch torch scale=0.75
Trapdoor trapdoor
Trapdoor_open trapdoor_open
Trap_empty trap_spikes_down trap
Trap_spikes trap_spikes trap
Vase vase scale=1.6
WallCover_Modular wall_stone_top role=wall
Wall_Modular wall_stone role=wall
Woodfire campfire
`)
export default {
  family: 'low', credit: 'modular-dungeons', fbx: 'quaternius/modular-dungeons/**/*.fbx', files: '../models/fbx/lowdungeon/*.glb', tags: 'dungeon castle medieval fantasy', tone: (c) => c.map((x) => 0.012 + x * 1.25), kit: { name: 'lowdungeon', grid: [2, 2, 2], scheme: 'edge-in' },
  finish: (n, c) => /fire|flame/i.test(n) ? 'glow' : /gold|metal|iron|steel/i.test(n) ? 'metal' : 'matte',
  model(src) { const t = T.get(src); if (!t) return null; return { ...t, role: t.role ?? null, kit: t.role ? undefined : false, origin: t.mount || t.role === 'floor' ? 'keep' : 'drop', col: t.col ?? (/cobweb/.test(t.name) ? 'none' : undefined), light: t.name === 'torch' ? [0, 0.75, 0] : t.name === 'campfire' ? [0, 0.5, 0] : undefined } },
}
