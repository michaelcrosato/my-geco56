// KayKit Platformer Pack: blocks, slopes, pipes, hoops, pickups and signs in four colours.
import { lower, numbered, rules } from '../lib/names.mjs'
const NAMES = [[/^button_base_/, 'button_'], [/^lever_floor_base_/, 'lever_floor_'], [/^lever_wall_base_/, 'lever_wall_'], [/^signage_finish/, 'finish_gate'], [/^signage_/, 'sign_'], [/^sign$/, 'sign_warning'], [/^power_/, 'lightning_'], [/^barrier_/, 'block_soft_'], [/^bracing_/, 'plate_bolted_'], [/_decorative_/, '_bolt_'], [/^floor_wood_/, 'deck_wood_'], [/^platform_wood_/, 'crate_wood_'], [/^structure_/, 'frame_metal_'], [/^strut_/, 'pole_metal_'], [/^cone/, 'traffic_cone'], [/^ball/, 'beach_ball'], [/railing_straight_/, 'railing_'], [/^pipe_straight_A/, 'pipe'], [/^pipe_straight_B/, 'pipe_ring'], [/^pipe_90_A/, 'pipe_bend'], [/^pipe_90_B/, 'pipe_bend_ring'], [/^pipe_180_A/, 'pipe_u'], [/^pipe_180_B/, 'pipe_u_ring']]
const PART = [[/^button_(blue|green|red|yellow)$/, 'button'], [/^lever_/, 'lever'], [/_board$/, 'board']]
export default {
  family: 'toy', credit: 'platformer', files: 'kaykit/platformer/**/Assets/gltf/**/*.gltf', tags: 'platformer jump obstacle course party', kit: { name: 'platformer', grid: [2, 1, 2], scheme: 'tile' },
  rename: () => 'platformer', texture: () => ({ exact: true, size: 512, rough: 0.35 }),
  part: (node, src) => node === src || /_base_/.test(node) ? null : PART.find(([r]) => r.test(node))?.[1] ?? null,
  model(src) {
    const n = lower(numbered(rules(src, NAMES))), role = /^platform_slope/.test(n) ? 'slope' : /^platform|^deck/.test(n) ? 'floor' : /^block_soft/.test(n) ? 'wall' : /^pillar/.test(n) ? 'pillar' : /^railing_corner/.test(n) ? 'corner' : /^railing/.test(n) ? 'railing' : /^pipe/.test(n) ? 'pipe' : null
    const o = { name: n, role, kit: role ? undefined : false, origin: role ? 'keep' : 'drop' }
    if (/^platform_slope|_hole_|^arch|^hoop|^pipe|^finish/.test(n)) o.col = 'mesh'; if (/^beach_ball/.test(n)) o.col = 'ball'
    if (/^(heart|star|diamond|lightning)_/.test(n)) { o.tags = 'pickup collectible power'; o.col = 'none' }
    if (/^lever_wall|^plate_bolted|^sign_arrow_wall/.test(n)) { o.mount = 'wall'; o.origin = 'keep' }
    if (/^button/.test(n)) o.press = { part: 'button', down: 0.14 }
    if (/^lever/.test(n)) o.hinge = { part: 'lever', axis: 'x', open: 0.9 }
    return o
  },
}
