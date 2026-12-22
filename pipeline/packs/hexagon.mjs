// KayKit Medieval Hexagon Pack. Its tiles are 2 m across, for maps seen from above; everything on them comes twice:
// as toy_mini_… in the scale of the map, and the buildings also as toy_… in life size (8 times larger).
import { lower, numbered, rules } from '../lib/names.mjs'
const LIFE = 8, KIT = { name: 'hexagon', grid: [2, 1, 1.732], scheme: 'hex' }
const EDGES = { a: 'e w', b: 'w ne', c: 'w nw', d: 'se w ne', e: 'e w ne', f: 'e se w', g: 'sw w nw', h: 'e sw w nw', i: 'se sw nw ne', j: 'e se sw w', k: 'se sw w nw ne', l: 'e se sw w nw ne', m: 'w' }, WATER = { a: 'se', b: 'se sw', c: 'e se sw', d: 'ne e se sw', e: '' }
const NAMES = [[/^building_/, ''], [/^home_/, 'house_'], [/^destroyed$/, 'house_ruin'], [/^archeryrange/, 'archery_range'], [/^tower_base/, 'tower_open'], [/^scaffolding$/, 'construction_scaffold'], [/^stage_/, 'construction_'], [/^dirt$/, 'field_dirt'], [/^grain$/, 'field_grain'], [/^projectile_catapult$/, 'catapult_ball'], [/^tree_single/, 'tree'], [/^rock_single/, 'rock'], [/^hill_single/, 'hill'], [/^resource_/, 'pile_'], [/^weaponrack$/, 'weapon_rack'], [/^waterplant/, 'water_plant'], [/^waterlily/, 'water_lily'], [/_big$/, '_large'], [/^wall_corner_A_(inside|outside|gate)/, 'wall_corner_wide_$1'], [/^wall_corner_B_/, 'wall_corner_sharp_'], [/_straight/, ''], [/_big_/, '_large_']]
const PART = [[/_saw_/, 'saw'], [/catapult_arm/, 'arm'], [/catapult_turret/, 'turret'], [/_wheel_/, 'wheel'], [/top_fan/, 'blades'], [/windmill_top/, 'top'], [/door_left/, 'door_left'], [/door_right/, 'door_right'], [/_door$/, 'door']]
const part = (node, src) => node === src ? null : PART.find(([r]) => r.test(node))?.[1] ?? null
const ROLE = [[/^hex_/, 'floor'], [/^wall.*gate/, 'door'], [/^wall_corner/, 'corner'], [/^wall/, 'wall'], [/^fence.*gate/, 'door'], [/^fence/, 'railing']]
export default {
  family: 'toy', credit: 'medieval-hexagon', files: 'kaykit/medieval-hexagon/**/Assets/gltf/**/*.gltf', tags: 'medieval fantasy', kit: KIT, part,
  rename: () => 'hexagon', texture: () => ({ exact: true, size: 512, rough: 0.6 }),
  async build(pack, plain) {
    const spin = (n) => /^windmill/.test(n) ? { part: 'blades', axis: 'z' } : /^watermill/.test(n) ? { part: 'wheel', axis: 'x' } : /^lumbermill/.test(n) ? { part: 'saw', axis: 'x' } : undefined
    const small = (src) => {
      if (/waterless$/.test(src)) return null
      let n = lower(numbered(rules(src, NAMES)))
      if (/^hex_/.test(src)) { // tiles: letters stay letters, they say which edges a road or river leaves by
        n = lower(src).replace('sloped', 'slope'); const m = /^hex_(road|river|coast)_([a-m])\b|^hex_(road|river|coast)_([a-m])_/.exec(n), k = m?.[1] ?? m?.[3], l = m?.[2] ?? m?.[4]
        return { name: n, role: 'floor', origin: 'keep', col: /slope|river|coast/.test(n) ? 'mesh' : 'cylinder', tags: 'map board terrain strategy', edges: k === 'coast' ? WATER[l] : k ? EDGES[l] : /crossing/.test(n) ? 'e w' : undefined }
      }
      const role = ROLE.find(([r]) => r.test(n))?.[1]; if (role) n = 'hex_' + n
      return { name: role ? n : 'mini_' + n, role: role ?? null, kit: role ? undefined : false, origin: 'keep', spin: spin(n), human: role ? undefined : LIFE, tags: 'miniature map board strategy', hinge: role === 'door' && /gate/.test(n) ? { part: /left|wall/.test(n) ? 'door_left' : 'door', axis: 'y', open: 1.6 } : undefined, col: /cloud|lily|water_plant/.test(n) ? 'none' : undefined }
    }
    await plain(pack, { ...this, model: small })
    await plain(pack, { ...this, scale: LIFE, kit: null, files: 'kaykit/medieval-hexagon/**/Assets/gltf/buildings/**/*.gltf', model(src) {
      if (!/^building_/.test(src) || /_(dirt|grain|bridge_[AB])$/.test(src)) return null
      const n = lower(numbered(rules(src, NAMES))); return { name: n, scale: /^well/.test(n) ? 0.55 : 1, origin: 'keep', kit: false, spin: spin(n), tags: 'village town building', col: 'mesh', max: 6000 }
    } })
  },
}
