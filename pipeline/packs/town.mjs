// KayKit City Builder Bits, made life size: a tile is 10 m, a car 4.7 m.
import { lower, numbered, rules, wheel } from '../lib/names.mjs'
const NAMES = [[/^base$/, 'pavement'], [/^bench$/, 'bench_park'], [/^box_/, 'cardboard_box_'], [/^bush$/, 'bush_potted'], [/_withoutBase$/, ''], [/^car_stationwagon/, 'car_wagon'], [/^firehydrant/, 'fire_hydrant'], [/^road_tsplit/, 'road_tee'], [/^road_junction/, 'road_cross'], [/^road_straight_crossing/, 'road_crosswalk'], [/^road_corner_curved/, 'road_curve'], [/^road_corner/, 'road_corner'], [/^trafficlight/, 'traffic_light'], [/^trash_/, 'trash_bag_'], [/^watertower/, 'water_tower']]
/** The sides by which a road leaves its tile: n is -Z, e is +X, s is +Z, w is -X. */
const EDGES = { road_corner: 'e s', road_curve: 'e s', road_cross: 'n e s w', road_crosswalk: 'n s', road_straight: 'n s', road_tee: 'n e s' }
export default {
  family: 'toy', credit: 'city-builder-bits', files: 'kaykit/city-builder-bits/**/Assets/gltf/*.gltf', tags: 'city town street urban modern', scale: 5, kit: { name: 'town', grid: [10, 3.25, 10], scheme: 'tile' },
  rename: () => 'town', texture: () => ({ exact: true, size: 512, rough: 0.5 }), part: (node, src) => node === src ? null : wheel(node),
  model(src) {
    const base = /^building_[A-H]$/.test(src), n = lower(numbered(rules(src, NAMES))) + (base ? '_tile' : ''), role = /^road|^pavement/.test(n) ? 'floor' : base ? 'building' : null
    const o = { name: n, role, kit: role ? undefined : false, origin: role ? 'keep' : 'drop' }
    if (/^road|^pavement/.test(n)) { o.col = n === 'pavement' ? 'box' : 'mesh'; o.shift = [0, -0.34, 0]; o.tags = 'tile'; o.edges = EDGES[n] } // the road lies just above level ground, the pavement a kerb higher
    if (base) { o.shift = [0, -0.34, 0]; o.tags = 'house shop apartment' } if (/^building/.test(n)) { o.col = base ? 'mesh' : 'box'; o.tags = 'house shop apartment' }
    if (/^car_/.test(n)) Object.assign(o, { type: 'vehicle', col: 'box', tags: 'traffic driving' })
    if (/^streetlight/.test(n)) o.light = [0, 4.5, 1.2]
    return o
  },
}
