// Quaternius Medieval Weapons, life size.
import { held } from '../lib/held.mjs'
import { table } from '../lib/names.mjs'
const T = table(`
Arrow arrow ammo
Axe axe_battle
Axe_Double axe_double
Axe_Small axe_small
Bow_Evil bow_evil demon
Bow_Golden bow_gold
Bow_Wooden bow_wood_1
Bow_Wooden2 bow_wood_2
Claymore claymore_red greatsword
Dagger dagger_1
Dagger_2 dagger_2
Hammer_Double hammer_double warhammer
Hammer_Small hammer_war
Scythe scythe reaper
Shield_Celtic_Golden shield_celtic_gold
Shield_Heater shield_heater_1
Shield_Heater_2 shield_heater_2
Shield_Round shield_round_1
Shield_Round_2 shield_round_2
Spear spear
Sword sword_1
Sword_2 sword_2
Sword_Big sword_long
Sword_Golden sword_gold
`)
export default {
  family: 'low', credit: 'modular-weapons', fbx: 'quaternius/modular-weapons/FBX/*.fbx', files: '../models/fbx/blades/*.glb', tags: 'weapon medieval fantasy rpg equipment', scale: 0.2,
  finish: (n) => /wood|leather|brown|handle/i.test(n) ? 'matte' : /gold|metal|steel|grey|gray|white|blade/i.test(n) ? 'metal' : 'satin',
  model(src) { const t = T.get(src); if (!t) return null; const o = { ...t, ...held(t.name, 'x') }; if (/^arrow/.test(t.name)) Object.assign(o, { turn: [], tip: undefined, type: 'prop', col: 'none', long: 0.75, scale: 5 }); if (/^bow/.test(t.name)) o.turn = [['y', 90]]; if (/^shield/.test(t.name)) o.turn = []; return o },
}
