// Modern guns with their attachments (Quaternius Ultimate Guns), and rounder ones from Mesh2Motion. Life size.
import { held } from '../lib/held.mjs'
import { lower, table } from '../lib/names.mjs'
const T = table(`
Bayonet bayonet_1 long=0.3
Bayonet_2 bayonet_2 long=0.3
Bipod bipod scale=0.17
Flashlight flashlight_rail scale=0.17 torch
Grip foregrip scale=0.17
Scope_1 scope_1 scale=0.16
Scope_2 scope_2 scale=0.16
Scope_3 scope_3 scale=0.16
Silencer_1 silencer_1 scale=0.13
Silencer_2 silencer_2 scale=0.13
Silencer_3 silencer_3 scale=0.13
Silencer_Short silencer_short scale=0.13
Silencer_long silencer_long scale=0.13
Stock gun_stock scale=0.17
Tripod tripod scale=0.35
`), M2M = table(`
AK rifle_round long=0.86
GrenadeLauncher grenade_launcher long=0.7
Knife_1 knife_combat_1 long=0.3
Knife_2 knife_combat_2 long=0.3
Pistol pistol_round long=0.24
Revolver revolver_round long=0.32
Revolver_Small revolver_round_small long=0.24
RocketLauncher rocket_launcher long=1.05 bazooka
SMG smg_round long=0.55
ShortCannon shotgun_double_round long=0.8
Shotgun shotgun_round long=0.95
Shovel shovel long=1.35
Sniper sniper_round_1 long=1.15
Sniper_2 sniper_round_2 long=1.15
`)
const LONG = { AssaultRifle: 0.17, AssaultRifle2: 0.172, Bullpup: 0.15, SniperRifle: 0.162, SubmachineGun: 0.15, Shotgun: 0.178, Pistol: 0.115, Revolver: 0.128 }
export default {
  family: 'hero', credit: 'ultimate-guns', tags: 'modern military shooter fps', colors: false, fbx: 'quaternius/ultimate-guns/FBX/**/*.fbx', max: 2400,
  tone: (c, n) => /wood|skin|red|green/i.test(n) ? c.map((x) => x * 1.25) : c.map((x) => 0.02 + x * 1.9),
  finish: (n) => /wood|skin|leather/i.test(n) ? 'matte' : /metal|grey|gray|black|steel|light/i.test(n) ? 'metal' : 'satin',
  async build(pack, plain) {
    await plain(pack, { ...this, files: '../models/fbx/guns/*.glb', model(src) {
      const t = T.get(src); if (t) return /bayonet/.test(t.name) ? { ...t, ...held('bayonet', '', {}), turn: [['z', 90], ['y', 90]] } : { ...t, turn: [['y', -90]], origin: 'keep', col: 'none', tags: 'attachment weapon part' }
      const m = /^(AssaultRifle2?|Bullpup|SniperRifle|SubmachineGun|Shotgun|Pistol|Revolver)_?(\w+)$/.exec(src); if (!m) return null
      const kind = { AssaultRifle: 'rifle', AssaultRifle2: 'rifle', Bullpup: 'rifle_bullpup', SniperRifle: 'sniper', SubmachineGun: 'smg', Shotgun: 'shotgun', Pistol: 'pistol', Revolver: 'revolver' }[m[1]], n = `${kind}_${m[1] === 'AssaultRifle2' ? +m[2] + 5 : lower(m[2])}`.replace('sawed_off', 'sawn_off')
      return { name: n, scale: LONG[m[1]], ...held(n, '', { along: '+x' }), tags: kind === 'rifle' ? 'assault' : undefined }
    } })
    await plain(pack, { ...this, credit: 'mesh2motion', files: 'misc/mesh2motion/props/*.glb', model(src) {
      const t = M2M.get(src); if (!t) return null; return { ...t, ...held(t.name, /knife|shovel/.test(t.name) ? 'x' : '', { along: '+x' }), col: 'box' }
    } })
  },
}
