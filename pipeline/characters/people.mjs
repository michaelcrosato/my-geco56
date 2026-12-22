// The 'universal' people: every body part, outfit piece and hairstyle with its place in the shared pictures.
import path from 'node:path'
import fs from 'node:fs'
import { F, UB, UO, UNI, OUT, low } from './src.mjs'
import { readRig } from './rig.mjs'
import { Geo, readParts } from './geo.mjs'
import { Pic, eachPixel, pack, lum, LIN } from './paint.mjs'

/** Colour regions, in the order the _REGION attribute counts them. 0 keeps its painted colour. */
export const REGIONS = ['paint', 'skin', 'hair', 'top', 'legs', 'sleeves', 'trim', 'leather', 'boots', 'metal', 'cloak', 'hat', 'glow']
export const R = Object.fromEntries(REGIONS.map((n, i) => [n, i]))
/** Average brightness that every region has in the pictures; colours are multiplied back by the vertices. */
export const MID = 0.62
export const boneSet = (...names) => new Set(names.flatMap((n) => n instanceof RegExp ? UNI.bones.map((b, i) => [b, i]).filter(([b]) => n.test(b.name)).map(([, i]) => i) : [UNI.index.get(n)]))
/** Colour factor of the inside of the mouth. */
export const DARK = [0.16, 0.035, 0.03]
const HEAD = boneSet('head', 'neck_01'), HAND = boneSet(/^(hand|index|middle|ring|pinky|thumb|lowerarm)/)
const TEX = (n) => `${UB}Base Characters/Textures/${n}.png`, NRM = (n) => `${UB}Base Characters/Textures/Normals Unity - Godot/${n}.png`, REG = (n) => `${UO}Textures/Base/${n}.png`
/** Source pictures: colour, normal, roughness. */
const PICS = {
  bodyM: { color: TEX('T_Superhero_Male_Dark'), normal: NRM('T_Superhero_Male_Normal'), rough: TEX('T_Superhero_Male_Roughness') }, bodyF: { color: TEX('T_Superhero_Female_Dark_BaseColor'), normal: NRM('T_Superhero_Female_Normal'), rough: TEX('T_Superhero_Female_Roughness') },
  regM: { color: REG('T_Regular_Male_Dark_BaseColor'), normal: REG('T_Regular_Male_Normal'), rough: REG('T_Regular_Male_Roughness') }, regF: { color: REG('T_Regular_Female_Dark_BaseColor'), normal: REG('T_Regular_Female_Normal'), rough: REG('T_Regular_Female_Roughness') },
  hair1: { color: TEX('T_Hair_1_BaseColor'), normal: NRM('T_Hair_1_Normal') }, hair2: { color: TEX('T_Hair_2_BaseColor'), normal: NRM('T_Hair_2_Normal') }, eye: { color: TEX('T_Eye_Brown'), normal: NRM('T_Eye_Normal') },
}
const src = async (file, node, mat) => { const l = (await readParts(file, UNI, { rename: low })).filter((p) => (!node || p.name === node) && (!mat || p.mat === mat)); if (!l.length) throw new Error(`${path.basename(file)} has no ${node} ${mat ?? ''}`); return Geo.merge(l.map((p) => { const g = p.geo.clone(); g.col.fill(1); return g })) }
const keep = (g, set, min) => g.filter((t, a, b, c) => g.weight(a, set) >= min && g.weight(b, set) >= min && g.weight(c, set) >= min)

/** Reads everything once. Pieces keep their own texture coordinates until an atlas moves them. */
export async function loadPieces() {
  const P = {}, add = (key, geo, pic, region, density, set = 'people') => { P[key] = { key, geo: geo.region(R[region]), pic, region, density, set } }
  const bm = await src(F.bodyM, 'SuperHero_Male'), bf = await src(F.bodyF, 'Superhero_Female')
  // the inside of the mouth is a small island of its own: dark, so that an open mouth reads
  const mouthDark = (g) => { const gr = g.groups(), n = new Map(); for (let t = 0; t < g.tris; t++) for (let k = 0; k < 3; k++) { const v = g.idx[t * 3 + k], b = n.get(gr.of[t]) ?? n.set(gr.of[t], [9, -9, 0]).get(gr.of[t]); b[0] = Math.min(b[0], g.pos[v * 3 + 1]); b[1] = Math.max(b[1], g.pos[v * 3 + 1]); b[2]++ } g.dark = new Uint8Array(g.n); for (let t = 0; t < g.tris; t++) { const b = n.get(gr.of[t]); if (b[1] - b[0] < 0.012 && b[0] > 1.5) for (let k = 0; k < 3; k++) g.dark[g.idx[t * 3 + k]] = 1 } return g }
  const headOf = (b) => { const g = mouthDark(b), h = keep(g, HEAD, 0.35), all = new Set(); for (let i = 0; i < g.n; i++) if (g.dark[i]) all.add(`${g.pos[i * 3].toFixed(5)},${g.pos[i * 3 + 1].toFixed(5)},${g.uv[i * 2].toFixed(5)}`); for (let i = 0; i < h.n; i++) if (all.has(`${h.pos[i * 3].toFixed(5)},${h.pos[i * 3 + 1].toFixed(5)},${h.uv[i * 2].toFixed(5)}`)) h.col.set(DARK, i * 3); return h }
  add('m.head', headOf(bm), 'bodyM', 'skin', 0.46); add('f.head', headOf(bf), 'bodyF', 'skin', 0.46)
  const front = (g) => { const ok = (v) => Math.hypot(g.uv[v * 2] - 0.5, g.uv[v * 2 + 1] - 0.5) < 0.34; return g.filter((t, a, b, c) => ok(a) && ok(b) && ok(c)) } // the back of the eyeball is never seen
  add('m.eyes', front(await src(F.bodyM, 'Eyes')), 'eye', 'paint', 0.5); add('f.eyes', front(await src(F.bodyF, 'Eyes')), 'eye', 'paint', 0.5)
  add('m.brows', await src(F.bodyM, 'Eyebrows'), 'hair1', 'hair', 0.22); add('f.brows', await src(F.bodyF, 'Eyebrows'), 'hair2', 'hair', 0.22)
  for (const [k, n, t] of [['m.hair_parted', 'Hair_SimpleParted', 'hair1'], ['m.hair_buzzed', 'Hair_Buzzed', 'hair1'], ['m.beard', 'Hair_Beard', 'hair1'], ['f.hair_buzzed', 'Hair_BuzzedFemale', 'hair1'], ['f.hair_long', 'Hair_Long', 'hair2'], ['f.hair_buns', 'Hair_Buns', 'hair2']]) add(k, await src(F.hair(n)), t, 'hair', 0.24)
  add('m.hands', await src(F.outfit('Male_Peasant'), 'Male_Peasant_Arms', 'MI_Regular_Male'), 'regM', 'skin', 0.27); add('m.fingers', await src(F.outfit('Male_Ranger'), 'Male_Ranger_Arms', 'MI_Regular_Male'), 'regM', 'skin', 0.27)
  add('f.fingers', await src(F.outfit('Female_Ranger'), 'Female_Ranger_Arms', 'MI_Regular_Female'), 'regF', 'skin', 0.24)
  const LIMB = (re) => boneSet(re), arms = LIMB(/^(upperarm|lowerarm|hand|index|middle|ring|pinky|thumb)/), shins = LIMB(/^(thigh|calf|foot|ball)/)
  add('m.arms', keep(bm, arms, 0.5), 'bodyM', 'skin', 0.24); add('f.arms', keep(bf, arms, 0.5), 'bodyF', 'skin', 0.24); add('m.shins', keep(bm, shins, 0.5), 'bodyM', 'skin', 0.13); add('f.shins', keep(bf, shins, 0.5), 'bodyF', 'skin', 0.13)
  const chest = (g, y) => g.filter((t, a, b, c) => [a, b, c].every((v) => g.pos[v * 3 + 1] > y && Math.abs(g.pos[v * 3]) < 0.235 && g.weight(v, HEAD) < 0.9)); add('m.chest', chest(bm, 1.3), 'bodyM', 'skin', 0.15); add('f.chest', chest(bf, 1.3), 'bodyF', 'skin', 0.15)
  add('m.body', bm.clone(), 'bodyM', 'skin', 1, 'body_m'); add('f.body', bf.clone(), 'bodyF', 'skin', 1, 'body_f')
  for (const [g, G] of [['m', 'Male'], ['f', 'Female']]) {
    const r = F.outfit(G + '_Ranger'), p = F.outfit(G + '_Peasant'), o = async (k, file, node, mat, set) => add(`${g}.${k}`, await src(file, `${G}_${node}`, mat), set, 'top', 1, set)
    await o('ranger_arms', r, 'Ranger_Arms', 'MI_Ranger', 'ranger'); await o('ranger_bracers', r, 'Ranger_Arms_Bracer', null, 'ranger'); await o('ranger_top', r, 'Ranger_Body', null, 'ranger'); await o('ranger_belt1', r, 'Ranger_Body_Belt_1', null, 'ranger'); await o('ranger_belt2', r, 'Ranger_Body_Belt_2', null, 'ranger')
    await o('ranger_boots', r, g === 'm' ? 'Ranger_Feet_Boots' : 'Ranger_Feet', null, 'ranger'); await o('ranger_hood', r, 'Ranger_Head_Hood', null, 'ranger'); await o('ranger_legs', r, 'Ranger_Legs', null, 'ranger'); await o('ranger_pauldron', r, g === 'm' ? 'Ranger_Acc_Pauldron' : 'Ranger_Acc_Pauldrons', null, 'ranger')
    await o('peasant_arms', p, 'Peasant_Arms', 'MI_Peasant', 'peasant'); await o('peasant_top', p, 'Peasant_Body', null, 'peasant'); await o('peasant_boots', p, 'Peasant_Feet', null, 'peasant'); await o('peasant_legs', p, 'Peasant_Legs', null, 'peasant')
  }
  return P
}
/** Skeletons with each body's own proportions: 'm' and 'f' for dressed people, 'mb' for the bare hero. */
export const BODY = { m: await readRig(F.outfit('Male_Ranger'), 'm', { drop: /leaf/, rename: low }), f: await readRig(F.outfit('Female_Ranger'), 'f', { drop: /leaf/, rename: low }), mb: await readRig(F.bodyM, 'mb', { drop: /leaf/, rename: low }) }

// ---- colour regions of the two outfits, found by comparing the three colourings their maker painted ----
const CLUSTERS = {
  ranger: { file: 'Ranger', kinds: ['metal', 'trim', 'legs', 'top', 'leather', 'leather', 'top', 'leather', 'leather', 'trim'], at: [[-0.07, 0.12, -0.05, -0.08, 0.13, -0.05, -0.08, 0.13, -0.05, -0.55, -0.55], [0.88, -0.01, -0.87, 0.08, 0.03, -0.11, 0.98, 0.6, -1.58, -0.43, -0.2], [-0.38, 0.55, -0.17, 0.01, 0.03, -0.04, 0.3, 0.06, -0.36, -0.02, 1.79], [-0.04, 0.84, -0.8, 0.12, -0.05, -0.08, 0.61, 0.15, -0.77, -0.88, -0.82], [0.9, -0.05, -0.85, 0.29, -0.03, -0.26, 0.11, -0.01, -0.09, -0.58, -1.18], [0.91, 0.05, -0.96, 0.46, 0.04, -0.5, 0.67, 0.06, -0.73, -0.49, -0.54], [-0.37, 0.61, -0.24, 0.07, 0.04, -0.11, 0.39, -0.05, -0.34, -0.02, -0.23], [0.79, -0.04, -0.74, 0.19, -0.01, -0.18, 0.36, 0.02, -0.38, -0.42, -0.5], [0.88, -0.01, -0.87, 0.33, -0.03, -0.31, 0.58, -0.02, -0.56, -0.63, -0.68], [0.82, -0.04, -0.79, 0.01, 0.01, -0.03, 0.89, 0.54, -1.43, -0.43, -0.18]] },
  peasant: { file: 'Peasant', kinds: ['sleeves', 'legs', 'leather', 'metal', 'top', 'sleeves', 'leather', 'top', 'leather', 'trim'], at: [[0.39, -0.05, -0.33, 0.36, -0.03, -0.33, 0.44, -0.08, -0.36, -0.86, -0.96], [0.55, 0.01, -0.55, 0.28, -0.01, -0.27, 0.54, 0.02, -0.55, -0.02, 1.8], [0.78, 0.12, -0.89, 0.38, 0.09, -0.48, 1, -0.04, -0.96, -0.01, -0.16], [-0.05, 0.08, -0.03, -0.06, 0.08, -0.03, -0.11, 0.08, 0.03, -0.04, -0.9], [0.96, 0.17, -1.12, 0.28, 0.22, -0.5, -0.31, 0.1, 0.2, -0.04, -0.27], [0.26, 0.13, -0.39, 0.26, 0.14, -0.4, 1.04, 0.02, -1.06, -0.05, -1.85], [0.64, 0, -0.65, 0.4, 0, -0.39, 0.37, 0, -0.37, 0.04, -0.02], [0.25, 0.12, -0.38, 0.46, 0.03, -0.49, -0.25, 0.12, 0.13, -1.71, -1.63], [0.68, 0.26, -0.94, 0.4, 0.12, -0.52, 0.39, 0.11, -0.5, -0.58, -0.67], [0.54, -0.04, -0.49, 0.27, -0.03, -0.24, 0.94, -0.05, -0.89, 0.03, 0.41]] },
}
const SPOTS = [[1 / 3, 1 / 3], [0.6, 0.2], [0.2, 0.6], [0.2, 0.2], [0.45, 0.1], [0.1, 0.45], [0.45, 0.45]]
function splitByRegion(g, of) { // vertices shared by triangles of two regions become two
  const map = new Map(), order = [], idx = new Uint32Array(g.idx.length); for (let i = 0; i < idx.length; i++) { const v = g.idx[i], k = v * 16 + of[(i / 3) | 0]; let n = map.get(k); if (n === undefined) { map.set(k, n = order.length); order.push([v, of[(i / 3) | 0]]) } idx[i] = n }
  const big = g.clone(); big.n = order.length; for (const k of ['pos', 'nrm', 'uv', 'jnt', 'wgt', 'col']) { const s = g[k].length / g.n, a = new g[k].constructor(order.length * s); order.forEach(([v], i) => { for (let c = 0; c < s; c++) a[i * s + c] = g[k][v * s + c] }); big[k] = a } big.reg = Uint8Array.from(order, ([, r]) => r); big.idx = idx; return big
}
async function findRegions(P, set) {
  const def = CLUSTERS[set], N = 1024, img = []; for (const s of ['', '_2', '_3']) img.push(await Pic.load(`${UO}Textures/${def.file}/T_${def.file}${s}_BaseColor.png`, N))
  const o = [0, 0, 0]
  for (const p of Object.values(P)) if (p.set === set) {
    const g = p.geo, gr = g.groups(), lab = new Uint8Array(g.tris), area = new Float32Array(g.tris), vote = Array.from({ length: gr.count }, () => new Float64Array(10))
    for (let t = 0; t < g.tris; t++) {
      const [a, b, c] = [0, 1, 2].map((k) => [g.uv[g.idx[t * 3 + k] * 2], g.uv[g.idx[t * 3 + k] * 2 + 1]]), s = new Float64Array(9); for (const [u, v] of SPOTS) for (let i = 0; i < 3; i++) { img[i].at(a[0] * (1 - u - v) + b[0] * u + c[0] * v, a[1] * (1 - u - v) + b[1] * u + c[1] * v, o); for (let q = 0; q < 3; q++) s[i * 3 + q] += o[q] / SPOTS.length }
      const l = [...s].map((v) => Math.log(v + 0.004)), lu = [0, 1, 2].map((i) => (l[i * 3] + l[i * 3 + 1] + l[i * 3 + 2]) / 3), f = [...l.map((v, i) => v - lu[(i / 3) | 0]), (lu[1] - lu[0]) * 0.8, (lu[2] - lu[0]) * 0.8]
      let best = 0, bv = 1e9; def.at.forEach((k, i) => { const d = k.reduce((q, v, j) => q + (v - f[j]) ** 2, 0); if (d < bv) { bv = d; best = i } }); lab[t] = best; area[t] = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) + 1e-9; vote[gr.of[t]][best] += area[t]
    }
    const win = vote.map((v) => v.indexOf(Math.max(...v))), of = new Uint8Array(g.tris), boots = /boots/.test(p.key), arms = /_arms/.test(p.key)
    for (let t = 0; t < g.tris; t++) { let k = win[gr.of[t]]; if (p.key === 'm.peasant_top' && k === 7 && lab[t] === 9) k = 9; let r = def.kinds[k]; if (boots && r !== 'metal') r = 'boots'; if (arms && set === 'ranger' && r === 'legs') r = 'sleeves'; of[t] = R[r] }
    p.geo = splitByRegion(g, of)
  }
}

// ---- pictures ----
/** Bakes pieces with their own islands into one square, keeping direction so that normal maps stay right. */
async function bakeAtlas(P, set, size, { eyes = [], over = 2 } = {}) {
  const list = Object.values(P).filter((p) => p.set === set), isl = [], byPic = new Map()
  for (const p of list) { const { w } = await Pic.load(PICS[p.pic].color, 8).then(async () => ({ w: p.pic === 'eye' ? 256 : 2048 })), gr = p.geo.groups(), box = Array.from({ length: gr.count }, () => [9, 9, -9, -9]); for (let t = 0; t < p.geo.idx.length; t++) { const b = box[gr.of[(t / 3) | 0]], v = p.geo.idx[t]; b[0] = Math.min(b[0], p.geo.uv[v * 2]); b[1] = Math.min(b[1], p.geo.uv[v * 2 + 1]); b[2] = Math.max(b[2], p.geo.uv[v * 2]); b[3] = Math.max(b[3], p.geo.uv[v * 2 + 1]) } p.gr = gr; p.place = box.map((b) => { // the same patch of a picture is baked once
      const known = byPic.get(p.pic) ?? byPic.set(p.pic, []).get(p.pic); let i = known.find((k) => b[0] >= k.b[0] - 0.004 && b[1] >= k.b[1] - 0.004 && b[2] <= k.b[2] + 0.004 && b[3] <= k.b[3] + 0.004); if (!i) { i = { b, pic: p.pic, px: w * p.density, region: p.region, key: p.key }; known.push(i); isl.push(i) } return i }) }
  // back and neck of the head need less than the face
  for (const i of isl) if (/head/.test(i.key) && i.b[0] > 0.2) i.px *= i.b[1] < 0.3 && i.b[0] > 0.6 ? 0.5 : 0.62
  const copies = []; for (const i of isl.filter((x) => x.pic === 'eye' && x.b[0] < 0.42 && x.b[2] > 0.58)) // only the ones with an iris
    for (let k = 1; k < eyes.length; k++) copies.push({ ...i, eye: k, of: i }); isl.push(...copies); for (const i of isl) if (i.pic === 'eye') i.eye ??= 0
  const pad = 3; let lo = 0.3, hi = 2.2; const tryPack = (k) => { const r = isl.map((i) => ({ i, w: Math.ceil((i.b[2] - i.b[0]) * i.px * k) + pad * 2, h: Math.ceil((i.b[3] - i.b[1]) * i.px * k) + pad * 2 })); r.push({ flat: true, w: 24, h: 24 }); return pack(r, size) && r }
  let done; for (let n = 0; n < 14; n++) { const k = (lo + hi) / 2, r = tryPack(k); if (r) { lo = k; done = { r, k } } else hi = k } if (!done) throw new Error('atlas too small')
  const flat = done.r.find((x) => x.flat); for (const x of done.r) if (x.i) { x.i.x = x.x + pad; x.i.y = x.y + pad; x.i.k = x.i.px * done.k }
  const S = size * over, out = { color: new Pic(S, S), normal: new Pic(S, S, [0.5, 0.5, 1]), orm: new Pic(S, S) }, label = new Uint8Array(S * S), cache = new Map(), o = [0, 0, 0]
  const get = async (pic, kind, px) => { const f = PICS[pic][kind]; if (!f) return null; const full = pic === 'eye' ? 256 : 2048; let s = full; while (s / 2 >= px * over && s > 64) s /= 2; const key = f + s; if (!cache.has(key)) cache.set(key, await Pic.load(f, s, kind !== 'color')); return cache.get(key) }
  for (const p of list) for (const e of p.pic === 'eye' ? eyes.map((_, k) => k) : [0]) {
    const g = p.geo, pics = { color: await get(p.pic, 'color', p.place[0].k), normal: await get(p.pic, 'normal', p.place[0].k), rough: await get(p.pic, 'rough', p.place[0].k) }
    for (let t = 0; t < g.tris; t++) {
      let i = p.place[p.gr.of[t]]; if (e) { i = copies.find((c) => c.of === i && c.eye === e); if (!i) continue } const q = [0, 1, 2].map((c) => { const v = g.idx[t * 3 + c]; return [g.uv[v * 2], g.uv[v * 2 + 1]] }), m = q.map(([u, v]) => [((u - i.b[0]) * i.k + i.x) * over, ((v - i.b[1]) * i.k + i.y) * over])
      eachPixel(...m[0], ...m[1], ...m[2], S, S, (x, y, a, b, c, inside) => {
        const j = y * S + x; if (out.color.on[j] === 2 || (out.color.on[j] && !inside)) return; const u = q[0][0] * a + q[1][0] * b + q[2][0] * c, v = q[0][1] * a + q[1][1] * b + q[2][1] * c
        pics.color.at(u, v, o); if (/chest|arms|shins/.test(p.key) && o[0] < 0.2 && Math.abs(o[0] - o[2]) < 0.05) { o[0] = 0.4; o[1] = 0.19; o[2] = 0.09 } if (p.pic === 'eye') eyes[e](o, Math.hypot(u - 0.5, v - 0.5)); out.color.d.set(o, j * 3); if (pics.normal) { pics.normal.at(u, v, o); out.normal.d.set(o, j * 3) } else out.normal.d.set([0.5, 0.5, 1], j * 3)
        let rough = p.region === 'hair' ? 0.52 : 0.6; if (pics.rough) { pics.rough.at(u, v, o); rough = o[0] } if (p.pic === 'eye') rough = 0.12; out.orm.d.set([1, rough, 0], j * 3); label[j] = R[p.region]; for (const k of ['color', 'normal', 'orm']) out[k].on[j] = inside ? 2 : 1
      }, 1.5)
    }
  }
  // move the texture coordinates
  for (const p of list) { const g = p.geo, uv = new Float32Array(g.uv.length), seen = new Uint8Array(g.n); for (let t = 0; t < g.idx.length; t++) { const v = g.idx[t]; if (seen[v]) continue; seen[v] = 1; const i = p.place[p.gr.of[(t / 3) | 0]]; uv[v * 2] = ((g.uv[v * 2] - i.b[0]) * i.k + i.x) / size; uv[v * 2 + 1] = ((g.uv[v * 2 + 1] - i.b[1]) * i.k + i.y) / size } g.uv = uv; if (p.pic === 'eye') p.eyeShift = [0, ...eyes.slice(1).map((_, k) => k + 1)].map((k) => p.place.map((i) => { const c = (k && copies.find((z) => z.of === i && z.eye === k)) || i; return [(c.x - i.x) / size, (c.y - i.y) / size] })) }
  const fl = [(flat.x + 12) / size, (flat.y + 12) / size]; for (let y = flat.y * over; y < (flat.y + 24) * over; y++) for (let x = flat.x * over; x < (flat.x + 24) * over; x++) { const j = y * S + x; out.color.d.set([MID, MID, MID], j * 3); out.normal.d.set([0.5, 0.5, 1], j * 3); out.orm.d.set([1, 0.75, 0], j * 3); for (const k of ['color', 'normal', 'orm']) out[k].on[j] = 2 }
  return { out, label, S, over, flat: fl, k: done.k }
}
/** Takes the average colour of each region out of a picture. hue keeps that much of the painted hue variation. Returns the averages. */
function neutral(pic, label, hue = {}) {
  const sum = REGIONS.map(() => [0, 0, 0, 0]); for (let i = 0; i < label.length; i++) if (pic.on[i] === 2 && label[i]) { const s = sum[label[i]]; for (let c = 0; c < 3; c++) s[c] += pic.d[i * 3 + c]; s[3]++ }
  const mean = sum.map((s) => s[3] ? s.slice(0, 3).map((v) => v / s[3]) : null)
  for (let i = 0; i < label.length; i++) { const m = mean[label[i]]; if (!label[i] || !m || !pic.on[i]) continue; const r = pic.d[i * 3] / m[0], g = pic.d[i * 3 + 1] / m[1], b = pic.d[i * 3 + 2] / m[2], l = lum(pic.d[i * 3], pic.d[i * 3 + 1], pic.d[i * 3 + 2]) / lum(...m), k = hue[REGIONS[label[i]]] ?? 0.45, soft = (v) => { v *= MID; return v < 0.8 ? v : 0.8 + 0.2 * (1 - Math.exp(-(v - 0.8) / 0.2)) }; for (const [c, q] of [[0, r], [1, g], [2, b]]) pic.d[i * 3 + c] = soft(l * (q / Math.max(l, 1e-4)) ** k) }
  return Object.fromEntries(mean.map((m, i) => [REGIONS[i], m]).filter(([, m]) => m))
}
const iris = (r, g, b) => (o, d) => { if (d > 0.115 || d < 0.03) return; const l = lum(o[0], o[1], o[2]) * 3.2; if (l > 1.6) return; const e = Math.min(1, (0.115 - d) / 0.02); o[0] += (l * r - o[0]) * e; o[1] += (l * g - o[1]) * e; o[2] += (l * b - o[2]) * e }
export const EYES = { brown: () => {}, blue: iris(0.32, 0.62, 1.25), green: iris(0.5, 0.95, 0.35), grey: iris(0.75, 0.9, 1), amber: iris(1.7, 0.75, 0.12), red: iris(2.2, 0.12, 0.06) }

/** Builds all shared pictures of the universal people and returns the pieces ready to combine. */
export async function buildPeople(log = console.log) {
  const P = await loadPieces(), dir = path.join(OUT, 'textures', 'characters'), tex = {}, means = {}
  const save = async (name, kind, pic, o) => { const f = `textures/characters/hero_${name}_${kind}.webp`, b = await pic.save(path.join(OUT, f), o); tex[`hero_${name}/${kind}`] = { f, t: 'webp', b, w: pic.w, ...(o.linear ? { linear: true } : {}) } }
  { // skin, hair and eyes of everyone who wears clothes
    const a = await bakeAtlas(P, 'people', 1024, { eyes: Object.values(EYES) }); means.people = neutral(a.out.color, a.label, { skin: 1, hair: 0.3 }); for (const k of ['color', 'normal', 'orm']) a.out[k].bleed(24)
    await save('people', 'color', a.out.color.half(2), { quality: 84 }); await save('people', 'normal', a.out.normal.half(4).unit(), { linear: true, quality: 84 }); await save('people', 'orm', a.out.orm.half(8), { linear: true, quality: 80 }); P.flat = a.flat; log(`people atlas at ${(a.k * 100).toFixed(0)}%`)
  }
  for (const set of ['ranger', 'peasant']) { // outfits keep their own layout
    await findRegions(P, set); const N = 2048, color = await Pic.load(`${UO}Textures/${CLUSTERS[set].file}/T_${CLUSTERS[set].file}_BaseColor.png`, N), label = new Uint8Array(N * N); color.on.fill(0)
    for (const p of Object.values(P)) if (p.set === set) { const g = p.geo; for (let t = 0; t < g.tris; t++) { const v = [0, 1, 2].map((k) => g.idx[t * 3 + k]), r = g.reg[v[0]]; eachPixel(...v.flatMap((i) => [g.uv[i * 2] * N, g.uv[i * 2 + 1] * N]), N, N, (x, y, a, b, c, inside) => { const j = y * N + x; if (color.on[j] === 2 || (color.on[j] && !inside)) return; color.on[j] = inside ? 2 : 1; label[j] = r }, 1) } }
    means[set] = neutral(color, label); color.bleed(16); const base = `${UO}Textures/${CLUSTERS[set].file}/T_${CLUSTERS[set].file}_`
    await save(set, 'color', color.half(2), { quality: 82 }); await save(set, 'normal', (await Pic.load(base + 'Normal.png', 1024, true)).unit(), { linear: true, quality: 80 }); await save(set, 'orm', await Pic.load(base + 'ORM.png', 512, true), { linear: true, quality: 78 })
  }
  for (const [set, pic] of [['body_m', 'bodyM'], ['body_f', 'bodyF']]) { // the bare bodies keep theirs; underwear is a region of its own
    const p = P[`${set.slice(-1)}.body`], g = p.geo, N = 2048, color = await Pic.load(PICS[pic].color, N), label = new Uint8Array(N * N), o = [0, 0, 0], of = new Uint8Array(g.tris); color.on.fill(0)
    for (let t = 0; t < g.tris; t++) { const v = [0, 1, 2].map((k) => g.idx[t * 3 + k]); let dark = 0; for (const [a, b] of SPOTS) { color.at([0, 1, 2].reduce((s, k) => s + g.uv[v[k] * 2] * [1 - a - b, a, b][k], 0), [0, 1, 2].reduce((s, k) => s + g.uv[v[k] * 2 + 1] * [1 - a - b, a, b][k], 0), o); if (o[0] < 0.09 && Math.abs(o[0] - o[2]) < 0.025) dark++ } of[t] = dark > 3 && g.pos[v[0] * 3 + 1] < 1.5 ? R.legs : R.skin }
    p.geo = splitByRegion(g, of); const G = p.geo; for (let t = 0; t < G.tris; t++) { const v = [0, 1, 2].map((k) => G.idx[t * 3 + k]); eachPixel(...v.flatMap((i) => [G.uv[i * 2] * N, G.uv[i * 2 + 1] * N]), N, N, (x, y, a, b, c, inside) => { const j = y * N + x; if (color.on[j] === 2 || (color.on[j] && !inside)) return; color.on[j] = inside ? 2 : 1; label[j] = G.reg[v[0]] }, 1) }
    // the same skin average as the dressed people, so heads and hands match
    const m = neutral(color, label, { skin: 1 }); means[set] = m; color.bleed(16); await save(set, 'color', color.half(2), { quality: 82 }); await save(set, 'normal', (await Pic.load(PICS[pic].normal, 512, true)).unit(), { linear: true, quality: 80 }); const rough = await Pic.load(PICS[pic].rough, 256, true); for (let i = 0; i < rough.d.length; i += 3) { rough.d[i + 1] = rough.d[i]; rough.d[i] = 1; rough.d[i + 2] = 0 } await save(set, 'orm', rough, { linear: true, quality: 76 })
  }
  { const w = await (await import('./wear.mjs')).buildWear(); await save('wear', 'color', w.color, { quality: 82 }); await save('wear', 'normal', w.normal, { linear: true, quality: 82 }); await save('wear', 'orm', w.orm.half(2), { linear: true, quality: 80 }) }
  void fs; void LIN; void dir; return { P, tex, means }
}
