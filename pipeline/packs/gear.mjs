// Quaternius Sci-Fi Essentials: guns, crates, desks and medical supplies for ships and stations.
import { held } from '../lib/held.mjs'
import { table } from '../lib/names.mjs'
const T = table(`
Gun_Pistol pistol_scifi_1
Gun_Revolver revolver_scifi_1
Gun_Rifle rifle_scifi_1
Gun_SMG_Ammo magazine_rifle
Gun_Sniper sniper_scifi_1
Gun_Sniper_Ammo magazine_sniper
Prop_Ammo ammo_box
Prop_Ammo_Closed ammo_box_closed
Prop_Ammo_Small ammo_box_small
Prop_Barrel1 canister_steel barrel fuel drum
Prop_Barrel2_Closed reactor_cell barrel energy
Prop_Barrel2_Open reactor_cell_open barrel energy
Prop_Chair chair_scifi pilot office
Prop_Chest chest_scifi_large loot
Prop_Crate crate_scifi
Prop_Crate_Large crate_scifi_large container
Prop_Crate_Tarp crate_scifi_tarp
Prop_Crate_Tarp_Large crate_scifi_tarp_large container
Prop_Desk_L desk_scifi_corner reception
Prop_Desk_Medium desk_scifi_wide
Prop_Desk_Small desk_scifi
Prop_Grenade grenade
Prop_HealthPack health_pack medkit
Prop_HealthPack_Tube health_tube medkit
Prop_KeyCard key_card access pickup
Prop_Locker locker_scifi
Prop_Mine mine_scifi explosive trap
Prop_Mug mug_white coffee
Prop_SatelliteDish satellite_dish antenna radar
Prop_Shelves_ThinShort shelf_metal_low
Prop_Shelves_ThinTall shelf_metal_tall
Prop_Shelves_WideShort shelf_metal_low_wide
Prop_Shelves_WideTall shelf_metal_tall_wide
Prop_Syringe syringe health medical
`), BASE = 'quaternius/scifi-essentials-kit/'
export default {
  family: 'hero', credit: 'scifi-essentials-kit', files: BASE + 'glTF/*.gltf', tags: 'scifi futuristic space station', max: 3600,
  rename: (b) => b.replace(/^t_/, '').replace('props_batch1', 'machines').replace('props_batch2', 'supplies').replace('props_crates', 'crates').replace(/^trim_0(\d)$/, 'trim_$1').replace(/_batch(\d)$/, '_$1'),
  texture(b) { const glow = { guns_1: 'Guns_Batch1', guns_2: 'Guns_Batch2', supplies: 'Props_Batch2' }[b]; return { size: 1024, normalSize: b === 'crates' || /^guns/.test(b) ? 1024 : 768, ormSize: 512, flip: true, metalScale: 0.55, tint: [1.2, 1.2, 1.2], ...(glow ? { glow: new URL(`../../.cache/src/${BASE}Textures/T_${glow}_Emissive.png`, import.meta.url).pathname, glowSize: 512, glowPower: 3 } : {}) } },
  part: (n) => /Chest_?(Top|Lid|Up)/i.test(n) ? 'lid' : null,
  model(src) {
    const t = T.get(src); if (!t) return null; const o = { ...t }
    if (/^Gun_(Pistol|Revolver|Rifle|Sniper)$/.test(src)) Object.assign(o, held(t.name, '', { along: '-x' })); else if (/^magazine/.test(t.name)) Object.assign(o, { turn: [['y', 90]], origin: 'keep', tags: 'ammo reload' })
    if (/^chest/.test(t.name)) o.hinge = { part: 'lid', axis: 'x', open: -1.6 }; if (/^shelf|^desk/.test(t.name)) o.col = 'box'; if (/^satellite/.test(t.name)) o.col = 'hull'; if (/^(health|syringe|grenade)/.test(t.name)) o.tags = `${o.tags ?? ''} pickup`
    return o
  },
}
