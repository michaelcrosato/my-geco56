// Quaternius Modular Sci-Fi MegaKit: the inside of a ship or station on a 4 m grid. Turned so that walls stand on the far (-Z) side
// of their tile and face its middle, as in every kit. Walls are 3 m high, the pieces above them reach 5 m.
import path from 'node:path'
import sharp from 'sharp'
import { hex } from '../lib/flat.mjs'
import { table } from '../lib/names.mjs'
const SRC = decodeURIComponent(new URL('../../.cache/src/quaternius/modular-scifi-megakit/Modular SciFi MegaKit[Standard]/Textures/', import.meta.url).pathname), DARK = [0.05, 0.052, 0.058]
const T = table(`
BottomMetal_Straight floor_edge_scifi_metal role=trim
BottomMetal_Corner_Round_Inner floor_edge_scifi_metal_inner_round role=trim
BottomMetal_Corner_Round_Outer floor_edge_scifi_metal_outer_round role=trim
BottomMetal_Corner_Square_Inner floor_edge_scifi_metal_inner role=trim
BottomMetal_Corner_Square_Outer_1 floor_edge_scifi_metal_outer_bevel role=trim
BottomMetal_Corner_Square_Outer_2 floor_edge_scifi_metal_outer role=trim
BottomSimple_Straight floor_edge_scifi role=trim
BottomSimple_Corner_Round_Inner floor_edge_scifi_inner_round role=trim
BottomSimple_Corner_Round_Outer floor_edge_scifi_outer_round role=trim
BottomSimple_Corner_Square_Inner floor_edge_scifi_inner role=trim
BottomSimple_Corner_Square_Outer_1 floor_edge_scifi_outer_bevel role=trim
BottomSimple_Corner_Square_Outer_2 floor_edge_scifi_outer role=trim
Column_Astra column_scifi_white role=pillar
Column_Hollow column_scifi_hollow role=pillar
Column_Large_Straight column_scifi_large role=pillar
Column_MetalSupport truss_scifi role=trim beam
Column_MetalSupport_Curve truss_scifi_curve role=trim beam
Column_Pipes column_scifi_truss role=pillar
Column_Round column_scifi_round role=pillar
Column_Simple column_scifi role=pillar
Door_DarkMetal door_scifi_dark role=leaf sliding
Door_Metal door_scifi_metal role=leaf sliding
Door_Simple door_scifi_white role=leaf sliding
Door_Frame_A door_frame_scifi_wide role=door
Door_Frame_Square door_frame_scifi role=door
Door_Frame_Square_Blocked door_frame_scifi_closed role=wall
Door_Frame_SquareTall door_frame_scifi_tall role=door
Platform_3Plates floor_scifi_plates role=floor
Platform_CenterPlate floor_scifi_strip role=floor
Platform_CenterPlate_Curve floor_scifi_strip_curve role=floor
Platform_DarkPlates floor_scifi_dark role=floor
Platform_DarkPlates_Curves floor_scifi_dark_curve role=floor
Platform_Metal floor_scifi role=floor
Platform_Metal_Curve floor_scifi_curve role=floor
Platform_Metal2 floor_scifi_red role=floor
Platform_Metal2_Curve floor_scifi_red_curve role=floor
Platform_Simple floor_scifi_white role=floor
Platform_Simple_Curve floor_scifi_white_curve role=floor
Platform_Simple2 floor_scifi_white_2 role=floor
Platform_Simple2_Curve floor_scifi_white_2_curve role=floor
Platform_Squares floor_scifi_squares role=floor
Platform_Squares_Curve floor_scifi_squares_curve role=floor
Platform_X floor_scifi_truss role=floor
Platform_Window_Thin floor_scifi_glass role=floor
Platform_Window_Wide floor_scifi_glass_wide role=floor
Platform_Round1 platform_scifi_round
Platform_Ramp_2 ramp_scifi_short role=stairs
Platform_Ramp_2Short ramp_scifi_steep role=stairs
Platform_Ramp_4 ramp_scifi role=stairs
Platform_Ramp_4Wide ramp_scifi_wide role=stairs
Platform_Stairs_2 stairs_scifi_short role=stairs
Platform_Stairs_4 stairs_scifi role=stairs
Platform_Stairs_4Wide stairs_scifi_wide role=stairs
Platform_Stairs_4WideTall stairs_scifi_wide_tall role=stairs
Platform_Rails_2 stairs_rails_scifi_short role=railing
Platform_Rails_4 stairs_rails_scifi role=railing
Platform_Rails_4Wide stairs_rails_scifi_wide role=railing
Platform_Rails_4WideTall stairs_rails_scifi_wide_tall role=railing
Prop_AccessPoint access_panel_scifi mount=wall terminal keypad
Prop_Barrel_Large barrel_scifi canister
Prop_Cable_1 cable_1
Prop_Cable_3 cable_2
Prop_Chest chest_scifi loot
Prop_Clamp clamp_scifi
Prop_Computer terminal_scifi screen kiosk
Prop_Crate3 crate_scifi_block box
Prop_Crate4 crate_scifi_frame box
Prop_Fan_Small fan_scifi vent
Prop_ItemHolder pedestal_scifi holder
Prop_Light_Corner light_scifi_corner role=trim
Prop_Light_Floor light_scifi_floor
Prop_Light_Small light_scifi_small mount=wall
Prop_Light_Wide light_scifi_wide mount=wall
Prop_PipeHolder pipes_rack_scifi cargo
Prop_Rail_2 railing_scifi_2 role=railing
Prop_Rail_3 railing_scifi_3 role=railing
Prop_Rail_4 railing_scifi role=railing
Prop_Rail_Incline_Long_L railing_scifi_slope_left role=railing
Prop_Rail_Incline_Long_R railing_scifi_slope_right role=railing
Prop_Rail_Incline_Short_L railing_scifi_slope_short_left role=railing
Prop_Rail_Incline_Short_R railing_scifi_slope_short_right role=railing
Prop_Rail_Round_Big railing_scifi_curve role=railing
Prop_Rail_Round_Small railing_scifi_curve_small role=railing
Prop_Vent_Big vent_scifi_big grate
Prop_Vent_Small vent_scifi_small grate
Prop_Vent_Wide vent_scifi_wide grate
WallAstra_Straight wall_scifi role=wall
WallAstra_Straight_Broken wall_scifi_broken role=wall
WallAstra_Straight_Divided wall_scifi_divided role=wall
WallAstra_Straight_Flat wall_scifi_plain role=wall
WallAstra_Straight_Flat_Window wall_scifi_window role=window
WallAstra_Straight_Window wall_scifi_window_pillar role=window
WallBand_Straight wall_scifi_dark role=wall
WallBand_Straight_Broken wall_scifi_dark_broken role=wall
WallWindow_Straight wall_scifi_glass role=window
WallWindow_Cap_A hatch_scifi_1 mount=wall
WallWindow_Cap_B hatch_scifi_2 mount=wall
TopAstra_Curve_Round_Outer wall_top_scifi_white_outer_round role=top
TopPlastic_Corner_Outer wall_top_scifi_smooth_outer role=top
`), WALL = { WallAstra: 'wall_scifi', WallBand: 'wall_scifi_dark', WallWindow: 'wall_scifi_glass' }, TOP = { TopAstra: 'white', TopCables: 'cables', TopPlastic: 'smooth', TopSimple: 'plain', TopWindow: 'padded' }
const LOW = { AccentStrip: 'stripe', Band2: 'band', DarkMetal2: 'dark', DarkPlastic: 'plastic', Metal2: 'metal', MetalPlates: 'plates', Simple1: 'white', Simple2: 'grey', Triangles: 'truss', WhitePlate2: 'white_tall' }
const CORNER = { Corner_Round_Inner: '_inner_round', Corner_Round_Outer: '_outer_round', Corner_Square_Inner: '_inner', Corner_Square_Outer: '_outer', Corner_Curve_Inner: '_inner_round', Corner_Curve_Outer: '_outer_round', Corner_Inner: '_inner_round', Corner_Outer: '_outer_round', Straight: '', Straight_Hanging: '_hanging' }
/** The kit marks its little lamps in red, green and blue; here they get the colours of its pictures. */
const lamps = async (file) => { const { data, info } = await sharp(SRC + file).removeAlpha().resize(512, 512).raw().toBuffer({ resolveWithObject: true }), out = Buffer.alloc(data.length); for (let i = 0; i < data.length; i += 3) { const [r, g, b] = [data[i] / 255, data[i + 1] / 255, data[i + 2] / 255], w = [r + g * 0.35 + b, r * 0.32 + g + b * 0.95, r * 0.08 + g * 0.45 + b * 0.85]; for (let k = 0; k < 3; k++) out[i + k] = Math.min(255, w[k] * 255) } return sharp(out, { raw: info }).png().toBuffer() }
const shapes = async (file) => { const { data, info } = await sharp(SRC + file).removeAlpha().greyscale().raw().toBuffer({ resolveWithObject: true }), out = Buffer.alloc(info.width * info.height * 4, 255); for (let i = 0; i < info.width * info.height; i++) out[i * 4 + 3] = data[i * info.channels]; return sharp(out, { raw: { width: info.width, height: info.height, channels: 4 } }).png().toBuffer() }
export default {
  family: 'hero', credit: 'modular-scifi-megakit', files: 'quaternius/modular-scifi-megakit/**/glTF/**/*.gltf', tags: 'scifi spaceship station interior lab futuristic', kit: { name: 'scifi', grid: [4, 5, 4], scheme: 'edge-in' }, max: 3600, origin: 'keep',
  async material(pack, name) {
    const t = (id, base, o = {}) => pack.textured(id, { map: `${SRC}T_${base}.png`, normal: `${SRC}T_${o.n ?? base}_Normal.png`, orm: `${SRC}T_${o.n ?? base}_ORM.png`, flip: true, metalScale: 0.5, tint: [1.3, 1.3, 1.3], ...o })
    if (/^MI_Trim_01/.test(name)) return { mat: await t('metal', 'Trim_01_BaseColor_Red', { n: 'Trim_01', glow: await lamps('T_Trim_01_Emissive.png'), glowPower: 3 }), color: false }
    if (/^MI_Trim_02/.test(name)) return { mat: await t('panel', 'Trim_02_BaseColor_Red', { n: 'Trim_02' }), color: false }
    if (/^MI_Trim_03/.test(name)) return { mat: await t('smooth', 'Trim_03_BaseColor', { n: 'Trim_03', size: 512, tint: [1.34, 1.33, 1.31] }), color: false, ...(/Cables|Dark/.test(name) ? { tint: DARK } : {}) }
    if (/^MI_PaddedWall/.test(name)) return { mat: await t('padded', 'PaddedWall_BaseColor', { n: 'PaddedWall', glow: await lamps('T_PaddingWall_Emissive.png'), glowPower: 3 }), color: false }
    if (/Decal/.test(name)) { if (/Line/.test(name)) { await pack.useFlat(); return { mat: 'flat', flat: hex('#ff9a1f'), finish: 'satin', color: false } } const lit = /Screen/.test(name), map = await shapes('T_Decals.png'); return { mat: await pack.textured(lit ? 'signs_lit' : 'signs', { map, alpha: true, white: true, cutoff: 0.4, rough: 0.6, ...(lit ? { glow: map, glowPower: 1.6, glowSize: 1024 } : {}) }), tint: /Red/.test(name) ? [0.5, 0.02, 0.02] : /Grey/.test(name) ? [0.35, 0.36, 0.38] : [0.85, 0.87, 0.9] } }
    await pack.useFlat(); if (name === 'M_Glass') return { mat: pack.glass(), color: false }
    return { mat: 'flat', color: false, ...(name === 'M_Light' ? { flat: [1, 0.96, 0.9], finish: 'glow' } : name === 'M_LightFade_Red' ? { flat: hex('#ff3a20'), finish: 'glow' } : { flat: [0.012, 0.013, 0.015], finish: 'satin' }) }
  },
  part: (n) => /Chest_Top/.test(n) ? 'lid' : /Propeller/.test(n) ? 'blades' : null,
  model(src, file) {
    if (/^Alien/.test(src)) return null
    if (/^Decal/.test(src)) return { name: src.replace(/^Decal_Line_(.*)/, (_, r) => 'floor_line_' + { '90': 'corner', '90_Round': 'curve', '90_Round_Large': 'curve_large', Bend1_L: 'bend_left', Bend1_R: 'bend_right', Bend2_L: 'shift_left', Bend2_R: 'shift_right', Straight: 'straight' }[r]).replace(/^Decal_(.*)/, (_, r) => 'floor_mark_' + r.toLowerCase().replace('xsign', 'cross').replace('sign', 'warning')), col: 'none', tags: 'marking decal paint number sign', kit: false, shift: [0, 0.02, 0], turn: [['y', -90]], double: false }
    let t = T.get(src); const w = /^(WallAstra|WallBand|WallWindow|TopAstra|TopCables|TopPlastic|TopSimple|TopWindow)_(.+)$/.exec(src), l = /^ShortWall_([A-Za-z0-9]+)_(.+)$/.exec(src)
    if (!t && w) t = { name: (WALL[w[1]] ?? `wall_top_scifi_${TOP[w[1]]}`) + CORNER[w[2]], role: WALL[w[1]] ? (/Corner/.test(w[2]) ? 'corner' : 'wall') : 'top' }
    if (!t && l) t = { name: `wall_low_scifi_${LOW[l[1]]}${CORNER[l[2]]}`, role: /Corner/.test(l[2]) ? 'corner' : 'low' }
    if (!t) { console.log('   ? scifi', src); return null }
    const prop = path.dirname(file).endsWith('Props') && !t.role, o = { ...t, role: t.role ?? null, kit: t.role ? undefined : false, origin: prop && !t.mount ? 'drop' : 'keep' }
    // one rule for every kit: a wall's origin is the middle of the line it stands on and it faces +Z; corners and curves have the middle of their tile
    if (/^(wall|low|top|window|trim)$/.test(t.role) && !/truss|^door/.test(t.name)) Object.assign(o, { turn: [['y', -90]], shift: [0, t.role === 'trim' ? 0.012 : 0, 2] }); if (/^truss|^light|^access|^vent|^column/.test(t.name)) o.turn = [['y', -90]]
    if (/_(inner|outer)(_round|_bevel)?$|scifi_corner$|truss_scifi_curve/.test(t.name)) Object.assign(o, { turn: [['y', -90]], shift: [-2, 0, 2] }); if (/_curve$/.test(t.name) && t.role === 'floor') o.turn = [['y', -90]]
    if (/^railing_scifi(_[23])?$/.test(t.name)) Object.assign(o, { turn: [['y', -90]], shift: [t.name.endsWith('_2') ? -1 : t.name.endsWith('_3') ? -1.5 : -2, 0, 0] }); if (/^railing_scifi_curve/.test(t.name)) Object.assign(o, { turn: [['y', -90]], shift: /small/.test(t.name) ? [-1, 0, -1] : [-2, 0, -2] })
    if (/^hatch/.test(t.name)) o.origin = 'back'; if (t.role === 'leaf') o.slide = { axis: 'x', by: -2 } // the left half of a double door; its twin is the same one turned by 180 degrees
    if (/^(wall|low|top|corner|window)$/.test(t.role)) o.double = false
    o.col = t.role === 'floor' ? 'box' : /^(trim|top)$/.test(t.role) ? 'none' : t.role && t.role !== 'low' && t.role !== 'leaf' ? 'mesh' : /^cable|^vent|^light/.test(t.name) ? 'none' : undefined
    if (t.role === 'floor') o.max = 1500; if (/^chest/.test(t.name)) o.hinge = { part: 'lid', axis: 'x', open: -1.7 }; if (/^fan/.test(t.name)) o.spin = { part: 'blades', axis: 'y' }
    return o
  },
}
