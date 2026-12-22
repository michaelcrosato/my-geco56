// KayKit weapons and shields, for characters with large hands (they are about twice life size).
import { held } from '../lib/held.mjs'
import { table } from '../lib/names.mjs'
const T = table(`
# Fantasy Weapons Bits
arrow_A arrow_1 ammo
arrow_B arrow_2 ammo
axe_A axe_double_small
axe_B axe_double
axe_C axe_cleaver butcher
bow_A bow_short_unstrung
bow_A_withString bow_short
bow_B bow_long_unstrung
bow_B_withString bow_long
dagger_A dagger_leaf
dagger_B dagger_trident sai
fistweapon_A knuckles_spiked brass
fistweapon_B claws_fist
halberd halberd
hammer_A hammer_war warhammer maul
hammer_B mace_spiked morningstar
hammer_C club_spiked
shield_A shield_wood
shield_B shield_kite heater knight
shield_C shield_spiked tower
spear_A spear
staff_A staff_wood quarterstaff bo
staff_B staff_crystal
sword_A sword_wood training
sword_B sword_steel
sword_C katana samurai
sword_D rapier fencing
sword_E greatsword two-handed
wand_A wand_crystal
# Adventurers
arrow_bow arrow_3 ammo
arrow_bow_bundle arrows_bundle ammo
arrow_crossbow bolt_crossbow ammo
arrow_crossbow_bundle bolts_bundle ammo
axe_1handed axe_hand
axe_2handed axe_great
bow bow_hunter_unstrung ranger
bow_withString bow_hunter ranger
crossbow_1handed crossbow_hand
crossbow_2handed crossbow_heavy
dagger dagger_curved rogue assassin
mug_empty mug_wood drink tavern
mug_full mug_beer ale tavern
quiver quiver_green
shield_badge shield_heater
shield_badge_color shield_heater_red
shield_round shield_round
shield_round_barbarian shield_round_blue viking
shield_round_color shield_round_red
shield_spikes shield_cross
shield_spikes_color shield_cross_red
shield_square shield_square
shield_square_color shield_square_red
smokebomb smoke_bomb ninja
spellbook_closed spellbook magic grimoire
spellbook_open spellbook_open magic grimoire
staff staff_druid nature green
sword_1handed sword_knight
sword_2handed greatsword_knight claymore
sword_2handed_color greatsword_gold claymore
wand wand_wood
# Skeletons
Skeleton_Arrow arrow_bone ammo
Skeleton_Arrow_Broken arrow_broken debris
Skeleton_Axe axe_bone double undead
Skeleton_Blade sword_bone cutlass undead
Skeleton_Crossbow crossbow_bone undead
Skeleton_Quiver quiver_bone
Skeleton_Shield_Large_A shield_skull undead
Skeleton_Shield_Large_B shield_bone undead
Skeleton_Shield_Small_A shield_bone_small undead
Skeleton_Shield_Small_B shield_bone_arrows undead
Skeleton_Staff staff_skull necromancer undead
# from Mesh2Motion, half as large
sword_F greatsword_bronze
Sickle sickle farm druid
odache nodachi katana samurai long
`)
export default {
  family: 'toy', credit: 'fantasy-weapons-bits', tags: 'weapon fantasy medieval rpg equipment', files: ['kaykit/fantasy-weapons-bits/**/Assets/gltf/*.gltf', 'kaykit/adventurers/**/Assets/gltf/*.gltf', 'kaykit/skeletons/**/*.gltf'],
  texture: () => ({ exact: true, size: 512, rough: 0.42 }), rename: (b) => b.replace(/_bits$|_texture$/, ''),
  async build(pack, plain) { await plain(pack, this); await plain(pack, { ...this, credit: 'mesh2motion', scale: 2, files: ['misc/mesh2motion/props/sword_F.glb', 'misc/mesh2motion/props/Sickle.glb', 'misc/mesh2motion/props/odache.glb'] }) },
  model(src, file) {
    const t = T.get(src); if (!t) return null; const n = t.name, o = { ...t, ...held(n, 'x') }
    if (/^arrow|^bolt/.test(n)) Object.assign(o, { hold: 'one', turn: /bone|broken/.test(n) ? [['x', -90]] : /bundle/.test(n) ? [['x', -90]] : [], tip: undefined, type: 'prop', col: 'none' })
    if (/^bow/.test(n)) o.turn = /adventurers/.test(file) ? [['x', 90], ['y', -90]] : [['z', 90]] // limbs up, string behind
    if (/^crossbow/.test(n)) o.turn = []; if (/^(shield|quiver|mug|smoke|spellbook)/.test(n)) Object.assign(o, { turn: [], tip: undefined, hold: /^shield/.test(n) ? 'shield' : /^spellbook/.test(n) ? 'book' : /^quiver/.test(n) ? 'back' : 'one' })
    if (/^claws|^knuckles/.test(n)) Object.assign(o, { turn: [], tip: undefined }); return o
  },
}
