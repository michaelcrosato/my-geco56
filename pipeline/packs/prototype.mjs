// KayKit Prototype Bits: plain building blocks for trying out a level, targets and a training dummy.
import { lower, numbered, rules } from '../lib/names.mjs'
const NAMES = [[/^Primitive_Window/, 'Proto_Wall_Window'], [/^Primitive_Doorway/, 'Proto_Wall_Doorway'], [/^Primitive_/, 'Proto_'], [/^Cube_Prototype_Large/, 'Proto_Box_Large'], [/^Cube_Prototype_Small/, 'Proto_Box_Small'], [/^Wall/, 'Wall_Range'], [/^Floor_Prototype/, 'Floor_Grid'], [/^Floor$/, 'Floor_Range'], [/^Floor_Dirt/, 'Floor_Range_Dirt'], [/^Pillar_/, 'Pillar_Range_'], [/^Box_/, 'Parcel_'], [/^Barrel_(\w)$/, (_, k) => 'Barrel_Plastic_' + { A: 'Red', B: 'Yellow', C: 'Blue' }[k]], [/^Can_/, 'Soda_Can_'], [/^Coin_A$/, 'Coin_Big_Gold'], [/^Coin_B$/, 'Coin_Big_Silver'], [/^Coin_C$/, 'Coin_Big_Copper'], [/^Door_A/, 'Door_Panel'], [/^Door_B/, 'Door_Emergency'], [/^Dummy_Base/, 'Dummy_Training'], [/^Pallet_Small_Decorated/, 'Pallet_Barrels'], [/^table_medium/, 'Table_Work'], [/^target_pieces/, 'Target_Piece'], [/^target_wall_large_A/, 'Target_Wall'], [/^target_wall_large_B/, 'Target_Wall_Blank'], [/InnerCorner/, 'Corner_Inner'], [/OuterCorner/, 'Corner_Outer'], [/OpenCorner/, 'Corner_Open']]
export default {
  family: 'toy', credit: 'prototype-bits', files: 'kaykit/prototype-bits/**/Assets/gltf/*.gltf', tags: 'greybox test prototype', kit: { name: 'prototype', grid: [4, 4, 4], scheme: 'edge-in' },
  rename: () => 'prototype', texture: () => ({ exact: true, size: 512, rough: 0.5 }),
  part: (node, src) => node === src ? null : { Dummy_ArmLeft: 'arm_left', Dummy_ArmRight: 'arm_right', Dummy_Head: 'head', Dummy_Target: 'target', Dummy_Body: 'body_part' }[node] ?? null,
  model(src) {
    const n = lower(numbered(rules(src, NAMES))), role = /^proto_stairs/.test(n) ? 'stairs' : /^proto_slope/.test(n) ? 'slope' : /doorway/.test(n) ? 'door' : /_window/.test(n) ? 'window' : /^proto_wall|^wall_range/.test(n) ? 'wall' : /^proto_floor|^floor/.test(n) ? 'floor' : /pillar/.test(n) ? 'pillar' : /^proto_(cube|box|beam)/.test(n) ? 'block' : null
    const o = { name: n, role, kit: role ? undefined : false, origin: role ? 'keep' : 'drop', tags: /target/.test(n) ? 'shooting range aim' : undefined }
    if (/slope|stairs|hole|corner_open/.test(n)) o.col = 'mesh'; if (/^(slope|stairs)$/.test(role)) o.turn = [['y', -90]] // climbs towards -Z like all stairs
    if (/^target_wall/.test(n)) { o.mount = 'wall'; o.origin = 'keep' } if (/^floor/.test(n)) { o.col = 'box'; o.shift = [0, /dirt/.test(n) ? -0.5 : -0.5, 0] }
    if (/^coin_big/.test(n)) o.tags = 'pickup collectible'; if (/^soda|^target_piece/.test(n)) o.col = 'none'
    return o
  },
}
