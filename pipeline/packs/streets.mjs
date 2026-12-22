// Quaternius Modular Streets, life size: 10 m tiles with bridges and ramps, street lamps, lights and signs.
import { table } from '../lib/names.mjs'
const T = table(`
Sign_NoParking sign_no_parking
Sign_Stop sign_stop
Sign_Triangle sign_warning
Street_3Way road_tee role=floor
Street_3Way_2 road_tee_plain role=floor
Street_4Way road_cross role=floor
Street_4Way_2 road_cross_plain role=floor
Street_Bridge road_bridge role=floor
Street_Bridge_Ramp road_bridge_ramp role=floor
Street_Bridge_Underpass road_bridge_underpass role=floor
Street_Bridge_Water road_bridge_water role=floor
Street_Bridge_WaterRamp road_bridge_water_ramp role=floor
Street_Curve road_curve role=floor
Street_Deadend road_end role=floor
Street_Elevated road_raised role=floor
Street_Elevated_Ramp road_raised_ramp role=floor
Street_Empty pavement role=floor
Street_Empty_Water canal_water role=floor
Street_Straight road_straight role=floor
Streetlight_Double streetlight_double
Streetlight_Single streetlight_single
Streetlight_Triple streetlight_triple
TrafficLight traffic_light
TrafficLight_2 traffic_light_arm
`)
/** The sides by which a road leaves its tile: n is -Z, e is +X, s is +Z, w is -X. Ramps rise towards the last one. */
const EDGES = { road_straight: 'e w', road_curve: 'e s', road_end: 'w', road_tee: 'n s w', road_tee_plain: 'n s w', road_cross: 'n e s w', road_cross_plain: 'n e s w', road_raised: 'e w', road_raised_ramp: 'n s', road_bridge: 'n s', road_bridge_water: 'n s', road_bridge_underpass: 'n s', road_bridge_ramp: 'e w', road_bridge_water_ramp: 's n' }
export default {
  family: 'low', credit: 'modular-streets', fbx: 'quaternius/modular-streets/FBX/*.fbx', files: '../models/fbx/streets/*.glb', tags: 'city street urban traffic', scale: 5, kit: { name: 'streets', grid: [10, 2.5, 10], scheme: 'tile' },
  model(src) { const t = T.get(src); return t && { ...t, role: t.role ?? null, kit: t.role ? undefined : false, origin: t.role ? 'keep' : 'drop', shift: t.role ? [0, -0.48, 0] : undefined, col: t.role && t.name !== 'pavement' ? 'mesh' : 'box', edges: EDGES[t.name], light: /^streetlight/.test(t.name) ? [0, 5, 0] : undefined } },
}
