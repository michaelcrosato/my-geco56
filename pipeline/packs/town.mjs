// KayKit City Builder Bits, made life size: a tile is 10 m, a car 4.7 m.
import { lower, numbered, rules, wheel } from '../lib/names.mjs'
const NAMES = [[/^base$/, 'pavement'], [/^bench$/, 'bench_park'], [/^box_/, 'cardboard_box_'], [/^bush$/, 'bush_potted'], [/_withoutBase$/, ''], [/^car_stationwagon/, 'car_wagon'], [/^firehydrant/, 'fire_hydrant'], [/^road_tsplit/, 'road_tee'], [/^road_junction/, 'road_cross'], [/^road_straight_crossing/, 'road_crosswalk'], [/^road_corner_curved/, 'road_curve'], [/^road_corner/, 'road_corner'], [/^trafficlight/, 'traffic_light'], [/^trash_/, 'trash_bag_'], [/^watertower/, 'water_tower']]
export default {
  family: 'toy', credit: 'city-builder-bits', files: 'kaykit/city-builder-bits/**/Assets/gltf/*.gltf', tags: 'city town street urban modern', scale: 5, kit: { name: 'town', grid: [10, 3.25, 10] },
  rename: () => 'town', texture: () => ({ exact: true, size: 512, rough: 0.5 }), part: (node, src) => node === src ? null : wheel(node),
  model(src) {
    const base = /^building_[A-H]$/.test(src), n = lower(numbered(rules(src, NAMES))) + (base ? '_tile' : ''), role = /^road|^pavement/.test(n) ? 'floor' : base ? 'building' : null
    const o = { name: n, role, kit: role ? undefined : false, origin: role ? 'keep' : 'drop' }
    if (/^road|^pavement/.test(n)) { o.col = 'box'; o.shift = [0, -0.5, 0]; o.tags = 'tile' }
    if (base) { o.shift = [0, -0.5, 0]; o.tags = 'house shop apartment' } if (/^building/.test(n)) { o.col = base ? 'mesh' : 'box'; o.tags = 'house shop apartment' }
    if (/^car_/.test(n)) Object.assign(o, { type: 'vehicle', col: 'box', tags: 'traffic driving' })
    if (/^streetlight/.test(n)) o.light = [0, 4.5, 1.2]
    return o
  },
}
