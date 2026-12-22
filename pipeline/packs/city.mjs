// Quaternius Downtown City MegaKit: New York brick. Walls are 2 m wide and mostly 3 m high, streets come in 6 m lengths.
import sharp from 'sharp'
import { hex } from '../lib/flat.mjs'
import * as M from '../lib/mesh.mjs'
import { table } from '../lib/names.mjs'
const SRC = decodeURIComponent(new URL('../../.cache/src/quaternius/downtown-city-megakit/Textures/', import.meta.url).pathname)
const T = table(`
Building_Large_2 building_brick_large apartment office block
Building_Medium_2_001 building_brick_medium apartment office block
Building_Small_1 building_brick_small apartment shop
Brick_Plain_3 wall_brick role=wall
Brick_Plain_3_noWear wall_brick_clean role=wall
Brick_Plain_1 wall_brick_1m role=wall
Brick_Plain_4 wall_brick_4m role=wall
Brick_BottomTrim wall_brick_base role=wall
Brick_HalfTrim wall_brick_band role=wall
Brick_TopTrim wall_brick_top role=wall
Brick_Inset wall_brick_panel role=wall
Brick_InteriorWall_1 wall_brick_thin_1m role=wall
Brick_InteriorWall_3 wall_brick_thin role=wall
Brick_InteriorWall_4 wall_brick_thin_4m role=wall
Brick_Inset_Window wall_brick_panel_window role=window
Brick_Inset_Window_Curved wall_brick_panel_window_arched role=window
Brick_Inset_Window_Curved_Small wall_brick_panel_window_small role=window
Brick_RedWhite_DoubleWindow wall_brick_window_double role=window
Brick_Window_CurvedDouble wall_brick_window_arched_wide role=window
Brick_Window_Square_Single wall_brick_window role=window
Brick_Window_Trim wall_brick_window_tall role=window
Brick_Window_Trim_Single wall_brick_window_ornate role=window
Brick_Corner_Plain wall_brick_corner role=corner
Brick_TopTrim_Corner wall_brick_top_corner role=corner
Brick_90Angle_L wall_brick_step_left role=corner
Brick_90Angle_R wall_brick_step_right role=corner
Brick_TopTrim_90Angle_L wall_brick_top_step_left role=corner
Brick_TopTrim_90Angle_R wall_brick_top_step_right role=corner
Brick_Column_RedBricks column_brick role=pillar
Brick_Column_Small column_brick_thin role=pillar
Brick_Column_TrimBricks column_brick_quoins role=pillar
Brick_CornerColumn_Bottom column_corner_brick_base role=pillar
Brick_CornerColumn_Center column_corner_brick role=pillar
Brick_CornerColumn_Center_Half column_corner_brick_short role=pillar
Brick_CornerColumn_Top column_corner_brick_top role=pillar
Brick_CornerColumn_Cap column_corner_brick_cap role=pillar
Brick_CornerColumn_CapShort column_corner_brick_cap_flat role=pillar
Brick_HalfColumn_Bottom column_flat_brick_base role=pillar
Brick_HalfColumn_Center column_flat_brick role=pillar
Brick_HalfColumn_Top column_flat_brick_top role=pillar
Brick_Ornament_Horizontal ornament_brick role=trim
Trim_Plain_3 wall_limestone role=wall
Trim_FirstFloor_Wall wall_limestone_base role=wall
Trim_FirstFloor_Window_001 wall_limestone_shop role=window
Trim_FirstFloor_Window_Columns wall_limestone_shop_columns role=trim
Trim_Window wall_limestone_window role=window
Trim_Wall_Guard wall_limestone_guard role=trim
Trim_Corner wall_limestone_corner role=corner
Trim_90Angle_TopCover wall_limestone_ledge role=trim
Trim_Column_Bottom column_limestone_base role=pillar
Trim_Column_Center column_limestone role=pillar
Trim_Column_Top column_limestone_top role=pillar
Metal_Plain_3 wall_shopfront role=wall
Metal_Plain_1 wall_shopfront_1m role=wall
Metal_FirstFloor_Wall wall_shopfront_base role=wall
Metal_FirstFloor_Wall_1 wall_shopfront_base_1m role=wall
Metal_FirstFloor_Window wall_shopfront_window_base role=window
Metal_FullWindow wall_shopfront_window role=window
Metal_Window wall_shopfront_window_wide role=window
Metal_Window_Half wall_shopfront_window_half role=window
Metal_Column_Bottom column_iron_base role=pillar
Metal_Column_Center column_iron role=pillar
Metal_Column_Top column_iron_top role=pillar
Metal_Column_Small_Bottom column_iron_thin_base role=pillar
Metal_Column_Small_Center column_iron_thin role=pillar
Metal_Column_Small_Top column_iron_thin_top role=pillar
Cornice_Brick_Center cornice_brick role=cornice
Cornice_Brick_L cornice_brick_left role=cornice
Cornice_Brick_R cornice_brick_right role=cornice
Cornice_Brick_90Angle_L cornice_brick_step_left role=cornice
Cornice_Brick_90Angle_R cornice_brick_step_right role=cornice
Cornice_Metal_Center cornice_metal role=cornice
Cornice_Metal_L cornice_metal_left role=cornice
Cornice_Metal_R cornice_metal_right role=cornice
Cornice_Metal_90Angle_L cornice_metal_step_left role=cornice
Cornice_Metal_90Angle_R cornice_metal_step_right role=cornice
Cornice_Trim_Center cornice_stone role=cornice
Cornice_Trim_L cornice_stone_left role=cornice
Cornice_Trim_R cornice_stone_right role=cornice
Cornice_Trim_90Angle_L cornice_stone_step_left role=cornice
Cornice_Trim_90Angle_R cornice_stone_step_right role=cornice
Door_1 door_city_1 role=leaf
Door_2 door_city_2 role=leaf glass
Door_3 door_city_3 role=leaf glass
DoorFrame_Metal_Single wall_shopfront_door role=door
DoorFrame_Trim wall_limestone_door role=door
DoorFrame_Wooden door_frame_city_wood role=frame
Entrance_Concrete_2x1 plinth_concrete_2x1 role=foundation
Entrance_Concrete_2x2 plinth_concrete_2x2 role=foundation
Floor_2x2 floor_city_2x2 role=floor
Floor_4x4 floor_city_4x4 role=floor
Floor_Inset floor_city_inset role=floor
Roof_2x2 roof_flat_2x2 role=roof
Roof_4x4 roof_flat_4x4 role=roof
Roof_2x2_90Angle_Center roof_flat_step role=roof
Roof_2x2_90Angle_L roof_flat_step_left role=roof
Roof_2x2_90Angle_R roof_flat_step_right role=roof
Roof_Slate_Center roof_slate role=roof
Roof_Slate_Corner roof_slate_corner role=roof
Roof_Slate_InnerCorner roof_slate_corner_inner role=roof
Roof_Slate_Window_1 roof_slate_window role=roof
Roof_SlateCornice_Center roof_slate_cornice role=roof
Roof_SlateCornice_Corner roof_slate_cornice_corner role=roof
Roof_SlateCornice_InnerCorner roof_slate_cornice_corner_inner role=roof
Roof_SlateCornice_Window_1 roof_slate_cornice_window role=roof
Prop_ACUnit air_conditioner
Prop_Bollard bollard
Prop_Drain drain_cover
Prop_ManholeCover manhole_cover
Prop_Planter_Single planter_concrete
Sidewalk_Planter planter_railed tree
Stairs_Entrance_Concrete stairs_concrete role=stairs
Stairs_Rails_Metal stairs_concrete_rails role=railing
Stairs_Rails_Metal_Straight_1 railing_city_1m role=railing
Stairs_Rails_Metal_Straight_2 railing_city role=railing
Sidewalk_Straight_3m sidewalk role=street
Sidewalk_NoCurb_3m sidewalk_plain role=street
Sidewalk_Corner_Flat_3m sidewalk_corner role=street
Sidewalk_Corner_Round_3m sidewalk_corner_round role=street
Street_2Lane street_2_lanes role=street
Street_2Lane_noSidewalk street_2_lanes_bare role=street
Street_4Lane street_4_lanes role=street
Street_4Lane_noSidewalk street_4_lanes_bare role=street
Street_4WayIntersection street_crossing role=street
Street_TIntersection street_tee role=street
Street_Asphalt_6x6 asphalt_6x6 role=street
Street_Asphalt_9x9 asphalt_9x9 role=street
Street_Asphalt_Curve_2Lane asphalt_curve_2_lanes role=street
Street_Asphalt_Curve_4Lane_Short asphalt_curve_4_lanes role=street
Street_Curve_2Lane street_curve_2_lanes role=street
Street_Curve_2Lane_Curb curb_curve_2_lanes role=street
Street_Curve_4LaneShort street_curve_4_lanes role=street
Street_Curve_4Lane_Short_Curb curb_curve_4_lanes role=street
Sidewalk_Straight_3m_Stripe road_mark_edge
Sidewalk_Corner_Flat_3m_Stripe road_mark_edge_corner
Sidewalk_Corner_Round_3m_Stripe road_mark_edge_corner_round
Decal_ArrowForwardLeft road_mark_arrow_forward_left
Decal_ArrowForwardRight road_mark_arrow_forward_right
Decal_ArrowStraight road_mark_arrow_forward
Decal_ArrowTurnLeft road_mark_arrow_left
Decal_ArrowTurnRight road_mark_arrow_right
Decal_Bikelane road_mark_bike
Decal_BrokenLine_Straight road_mark_dashes
Decal_Crosswalk road_mark_crosswalk zebra
Decal_Crosswalk_Wide road_mark_crosswalk_wide zebra
Decal_Curve_2Lane_Stripe road_mark_curve_2_lanes
Decal_Curve_4LaneShort road_mark_curve_4_lanes
Decal_Curve_4LaneShort_DoubleYellow road_mark_curve_4_lanes_yellow
Decal_Curve_4LaneShort_Stripe road_mark_curve_4_lanes_edge
Decal_DoubleYellow_Straight road_mark_yellow
Decal_Only road_mark_only
Decal_Slow road_mark_slow
Decal_Stop road_mark_stop
`), PALE = [1, 0.96, 0.92], RED = [0.68, 0.57, 0.54], DARK = [0.1, 0.105, 0.115], GREEN = [0.1, 0.24, 0.17], ASPHALT = [0.18, 0.18, 0.19]
/** Long thin lines become plain painted strips: as pictures with holes they would vanish in the distance. */
function lines(pack, geos) {
  const out = []; for (const g of geos) {
    if (g.mat !== 'city/road_marks') { out.push(g); continue }
    const p = M.pieces(g, 1e-4), of = (t) => { let s = 0; for (let k = 0; k < 3; k++) s += g.uv[g.idx[t * 3 + k] * 2 + 1] / 3; return s < 0.075 ? 'white' : s < 0.143 ? 'dash' : s > 0.46 && s < 0.55 ? 'yellow' : 'picture' }, kind = {}, V = (h) => (i) => h.uv[i * 2 + 1], add = (h, c) => { if (h.idx.length) out.push(pack.paint({ ...h, mat: 'flat', uv: h.uv.slice() }, hex(c), 'matte')) }
    void p; for (let t = 0; t < g.idx.length / 3; t++) (kind[of(t)] ??= new Set()).add(t); const part = (k) => M.subset(g, (t) => kind[k].has(t))
    if (kind.picture) out.push(part('picture')); if (kind.white) { const h = part('white'); add(M.between(h, V(h), 0.008, 0.062), '#d9d8d0') } if (kind.yellow) { const h = part('yellow'); add(M.between(h, V(h), 0.468, 0.495), '#d9a01f'); add(M.between(h, V(h), 0.513, 0.54), '#d9a01f') }
    if (kind.dash) { const h = part('dash'), w = M.between(h, V(h), 0.085, 0.1375), us = Array.from({ length: M.count(w) }, (_, i) => w.uv[i * 2]); for (let k = Math.floor(Math.min(...us)); k < Math.max(...us); k++) add(M.between(w, (i) => w.uv[i * 2], k + 0.335, k + 0.665), '#d9d8d0') }
  } return out
}
let rooms // four rooms seen through windows, on one picture: lit, lit, dark, dark
const interiors = () => rooms ??= (async () => { const cell = (f) => sharp(SRC + f).removeAlpha().resize(512, 512).png().toBuffer(), a = await cell('T_lit_interior_1.png'), b = await cell('T_lit_interior_2.png'), d = await cell('T_dark_interior.png'), at = (input, left, top) => ({ input, left, top }), base = () => sharp({ create: { width: 1024, height: 1024, channels: 3, background: '#000' } }).png()
  return { map: await base().composite([at(a, 0, 0), at(b, 512, 0), at(d, 0, 512), at(await sharp(d).flop().png().toBuffer(), 512, 512)]).toBuffer(), glow: await base().composite([at(a, 0, 0), at(b, 512, 0)]).toBuffer() } })()
export default {
  family: 'hero', credit: 'downtown-city-megakit', files: 'quaternius/downtown-city-megakit/Exports/glTF (Godot)/*.gltf', tags: 'city street urban modern new york downtown', kit: { name: 'city', grid: [2, 3, 2], scheme: 'edge-out' }, colors: false, max: 3000, origin: 'keep',
  async material(pack, name, g, file) {
    const whole = /Building_/.test(file), t = async (id, base, tint, o = {}) => ({ mat: await pack.textured(id, { map: `${SRC}T_${base}_BaseColor.png`, normal: `${SRC}T_${o.n ?? base}_Normal.png`, orm: `${SRC}T_${o.n ?? base}_ORM.png`, ...o }), color: false, ...(tint ? { tint } : {}) })
    if (/^MI_FakeInterior/.test(name)) { const r = await interiors(), k = +(/_(\d)$/.exec(name)?.[1] ?? 0), cell = k ? [0, 1, 2, 3][k - 1] : [...file].reduce((s, c) => (s * 31 + c.charCodeAt(0)) >>> 0, 7) % 4; return { mat: await pack.textured('rooms', { map: r.map, glow: r.glow, glowSize: 512, glowPower: 0.7, rough: 0.12, quality: 78 }), color: false, uv: (u, v) => [(Math.min(0.995, Math.max(0.005, u)) + (cell & 1)) / 2, (Math.min(0.995, Math.max(0.005, v)) + (cell >> 1)) / 2] } }
    if (name === 'MI_Glass') return whole || /Inset_Window|DoubleWindow|CurvedDouble|Window_Square|Window_Trim|Metal_(FullWindow|Window)|Trim_(FirstFloor_)?Window|FirstFloor_Window|Roof_Slate.*Window/.test(file) ? 'drop' : pack.material('glass_dark', { pbrMetallicRoughness: { baseColorFactor: [0.05, 0.06, 0.07, 0.55], metallicFactor: 0, roughnessFactor: 0.08 }, alphaMode: 'BLEND' })
    if (name === 'MI_InteriorWall') return whole ? 'drop' : t('brick', 'RedBrick', [0.86, 0.82, 0.8], { tint: [1.32, 1.3, 1.3] })
    if (/^MI_RedBrick/.test(name)) return t('brick', 'RedBrick', /Pale/.test(name) ? PALE : RED, { tint: [1.32, 1.3, 1.3] })
    if (name === 'MI_InteriorFloor') return whole ? 'drop' : t('marble', 'MarbleFloor')
    if (/^MI_(Concrete|InteriorRoof|Asphalt)$/.test(name)) return t('concrete', 'Concrete', name === 'MI_Asphalt' ? ASPHALT : [0.97, 0.97, 0.97])
    if (/^MI_Trim(_Dark|_Green)?$/.test(name)) return t('limestone', 'Trim', /Dark/.test(name) ? DARK : /Green/.test(name) ? GREEN : [0.97, 0.97, 0.97], { tint: [1.08, 1.08, 1.1] })
    if (name === 'MI_Trim_MetalConcrete') return t('metal', 'MetalConcrete', null, { metalScale: 0.6 })
    if (name === 'MI_Ornaments') return t('ornaments', 'Ornaments'); if (name === 'MI_Dirt') return t('dirt', 'Dirt', null, { size: 512 }); if (name === 'MI_Roof_Slate') return t('slate', 'RoofSlate')
    if (name === 'MI_StreetDecals') return { mat: await pack.textured('road_marks', { map: SRC + 'T_Street_Decals.png', alpha: true, alphaQuality: 30, quality: 70, cutoff: 0.35, rough: 0.75 }), color: false }
    pack.note(`material ${name}?`)
  },
  async build(pack, plain) { await pack.useFlat(); await plain(pack, { ...this, model: (src) => this.model(src, pack) }) },
  model(src, pack) {
    const t = T.get(src); if (!t) { console.log('   ? city', src); return null }
    const o = { ...t, role: t.role ?? null, kit: t.role ? undefined : false, origin: t.role || /^road_mark/.test(t.name) ? 'keep' : 'drop' }, r = t.role
    o.col = r === 'wall' || r === 'floor' || r === 'pillar' || r === 'foundation' || r === 'leaf' ? 'box' : /^(trim|cornice)$/.test(r) || /^road_mark|cover$/.test(t.name) ? 'none' : r || /^building/.test(t.name) ? 'mesh' : undefined
    if (/^road_mark/.test(t.name)) { o.edit = (geos) => { const y = 0.04 - M.bounds(geos).hi[1]; geos.forEach((g) => M.transform(g, M.translation(0, y, 0))); return lines(pack, geos) }; o.tags = 'road marking paint decal asphalt' } if (/^building/.test(t.name)) { o.max = /large/.test(t.name) ? 16000 : 11000; o.keepError = 0.004 }
    // roads just above the ground, pavements a kerb higher
    if (r === 'street') { o.grid = [6, 0.15, 6]; o.max = 700; o.shift = [0, 0.17, 0]; o.edit = (geos) => { geos = lines(pack, geos); for (const g of geos) if (g.mat === 'flat' || g.mat === 'city/road_marks') M.transform(g, M.translation(0, 0.012, 0)); return geos }; o.kit = { name: 'street', grid: [6, 0.15, 6], scheme: 'tile' }; o.edges = /crossing/.test(t.name) ? 'n e s w' : /tee/.test(t.name) ? 'n e w' : /curve/.test(t.name) ? 'n w' : /lanes/.test(t.name) ? 'e w' : undefined }
    if (/^railing_city/.test(t.name)) o.origin = 'drop'; if (r === 'leaf') o.hinge = { axis: 'y', open: 1.7 }
    return o
  },
}
