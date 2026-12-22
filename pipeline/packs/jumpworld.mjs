// What Quaternius' older Modular Platformer has that the newer packs do not: ladders, ropes, traps, signs, moving platforms.
import { table } from '../lib/names.mjs'
const T = table(`
BearTrap_Closed bear_trap_closed scale=0.5 trap hazard
BearTrap_Open bear_trap scale=0.5 trap hazard
Bomb bomb
Cloud1 cloud_1 sky
Cloud2 cloud_2 sky
Cloud3 cloud_3 sky
Cloud4 cloud_4 sky
Cloud5 cloud_5 sky
Coin coin_star pickup
Fence fence_post
Flag flag_goal finish
Heart_Full heart pickup
Key key pickup
Ladder_long ladder_long
Ladder_medium ladder_medium
Ladder_short ladder_short
Lever lever
MovingPlatform platform_moving
MovingPlatform_Long platform_moving_long
Mushroom mushroom_red
Pipe pipe_warp
Rope_Long rope_long mount=ceiling
Rope_Short rope_short mount=ceiling
Sign_Left sign_left
Sign_LeftRight sign_crossroads
Sign_Right sign_right
Spike_Group spikes_group hazard
Spikes_Platform spikes_platform hazard
Star star pickup
Tree1 tree_parasol_1
Tree2 tree_parasol_2
Tree4 tree_parasol_3
YellowBox mystery_box
`)
export default {
  family: 'low', credit: 'modular-platformer-2018', fbx: 'quaternius/modular-platformer-2018/FBX/*.fbx', files: '../models/fbx/jumpworld/*.glb', tags: 'platformer jump',
  model(src) { const t = T.get(src); return t && { ...t, origin: t.mount ? 'keep' : 'drop', col: /cloud|coin|heart|key|star|rope/.test(t.name) ? 'none' : /tree/.test(t.name) ? 'trunk' : /pipe|ladder/.test(t.name) ? 'mesh' : undefined, trunk: /tree/.test(t.name) ? [0.25, 2.8] : undefined } },
}
