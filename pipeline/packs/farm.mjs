// Quaternius Farm Buildings.
import { table } from '../lib/names.mjs'
const T = table(`
Barn barn
BigBarn barn_big
SmallBarn barn_small
OpenBarn barn_open shed
ChickenCoop chicken_coop hen house animals
Fence fence_rail
Fence2 fence_picket
Silo silo
Silo_House silo_house
TowerWindmill windmill_tower
Windmill windmill_farm wind pump
WaterTower water_tower
Well well
`)
export default {
  family: 'low', credit: 'farm-buildings', fbx: 'quaternius/farm-buildings/FBX/*.fbx', files: '../models/fbx/farm/*.glb', tags: 'farm countryside rural village', scale: 1.2, max: 7000,
  part: (n, src) => /Blades/.test(n) ? 'blades' : /Door2$/.test(n) ? 'door_2' : /Door$/.test(n) ? 'door' : null,
  model(src) { const t = T.get(src); return t && { ...t, col: /fence/.test(t.name) ? 'box' : /silo$|water_tower/.test(t.name) ? 'cylinder' : 'mesh', spin: /windmill/.test(t.name) ? { part: 'blades', axis: 'z' } : undefined } },
}
