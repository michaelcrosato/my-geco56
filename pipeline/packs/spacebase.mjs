// KayKit Space Base Bits, made life size (5 times): domes, tunnels, landers and rovers on a 10 m grid.
import { lower, numbered, rules, wheel } from '../lib/names.mjs'
const NAMES = [[/^basemodule_garage/, 'base_garage'], [/^basemodule_/, 'base_module_'], [/^roofmodule_/, 'base_roof_'], [/^tunnel_diagonal_long/, 'base_tunnel_diagonal'], [/^tunnel_diagonal_short/, 'base_tunnel_short'], [/^tunnel_straight/, 'base_tunnel'], [/^cargodepot/, 'base_depot'], [/^containers_/, 'canisters_'], [/^landingpad/, 'landing_pad'], [/^lights$/, 'floodlight'], [/^rocks?_/, (m) => m === 'rocks_' ? 'rocks_mars_' : 'rock_mars_'], [/^solarpanel$/, 'solar_panel'], [/solarpanels/, 'solar'], [/^spacetruck/, 'rover'], [/^structure_/, 'gantry_'], [/^drill_structure/, 'drill_rig'], [/^terrain_/, 'cliff_mars_'], [/^windturbine/, 'wind_turbine']]
export default {
  family: 'toy', credit: 'space-base-bits', files: 'kaykit/space-base-bits/**/Assets/gltf/*.gltf', tags: 'space scifi mars moon colony planet', scale: 5, kit: { name: 'spacebase', grid: [10, 5, 10], scheme: 'tile' },
  rename: () => 'spacebase', texture: () => ({ exact: true, size: 512, rough: 0.55 }), part: (node, src) => node === src ? null : wheel(node) ?? (/_door$/.test(node) ? 'door' : /_fan$/.test(node) ? 'blades' : /drill_module/.test(node) ? 'drill' : null),
  model(src) {
    const n = lower(numbered(rules(src, NAMES))), role = /^base_(module|garage|depot)/.test(n) ? 'building' : /^base_tunnel/.test(n) ? 'corridor' : /^base_roof/.test(n) ? 'roof' : /^cliff/.test(n) ? 'floor' : null, o = { name: n, role, kit: role ? undefined : false, origin: role ? 'keep' : 'drop' }
    if (/^rover/.test(n)) Object.assign(o, { type: 'vehicle', col: 'box' }); if (/^base_|^lander|^landing|^gantry|^drill/.test(n)) o.col = 'mesh'
    if (/^wind_turbine/.test(n)) o.spin = { part: 'blades', axis: 'z' }; if (/^floodlight/.test(n)) o.light = [0, 4.6, 0]
    return o
  },
}
