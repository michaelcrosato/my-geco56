// Trees, bushes, flowers, mushrooms and stones: Quaternius' Stylized Nature MegaKit and Textured Stylized Trees, painted anew.
// All leaves share one picture of white shapes; their colours are in the vertices, so one forest in many colours needs few textures.
import path from 'node:path'
import sharp from 'sharp'
import { hex } from '../lib/flat.mjs'
import { crown, leafPicture, ramp, rng, toCell } from '../lib/leaves.mjs'
import * as M from '../lib/mesh.mjs'
const SRC = new URL('../../.cache/src/quaternius/', import.meta.url).pathname, KIT = SRC + 'stylized-nature-megakit/Textures/', OLD = SRC + 'stylized-trees/Textured Stylized Trees - May 2020/Textures/', MEGA = 'quaternius/stylized-nature-megakit/glTF/', TREES = '../models/fbx/stylized-trees/'
const CELLS = { oak: 0, maple: 1, pine: 2, round: 3, birch: 4, leafy: 5, spruce: 6 }
const GREEN = ['#2a5a22', '#54902c', '#8ec040', '#cfe562'], SPRING = ['#2c5e22', '#5a9a2c', '#93c43c', '#cfe465'], DEEP = ['#24562e', '#408a3e', '#70b34a', '#b4da66'], AUTUMN = ['#93381a', '#d4661f', '#f5a034', '#ffd968'], RED = ['#7d1f1a', '#c93c24', '#f06a32', '#ffb060'], PINK = ['#c9708f', '#ef9fbc', '#fccadb', '#fff2f6'], YELLOW = ['#8a5a12', '#cf9a1e', '#f2c93a', '#fff08a'], PINE = ['#183f33', '#286644', '#4a9150', '#93c268'], FROST = ['#24505a', '#4a8a8e', '#8fc4bd', '#dcf3ea'], VIOLET = ['#3a1f6b', '#6a3fb0', '#a274e0', '#dcbcff'], CYAN = ['#0d4a5c', '#14899a', '#3fd0cf', '#b8fff0'], BLUE = ['#18285e', '#2f58b0', '#5f96ea', '#bfe0ff']
const LOD = [[0.42, 1.5], [0.13, 2.5]]
const far = (cap, stem) => Math.hypot(cap.b.mid[0] - stem.b.mid[0], (cap.b.mid[1] - stem.b.hi[1]) * 1.5, cap.b.mid[2] - stem.b.mid[2])
export default {
  family: 'hero', credit: 'stylized-nature-megakit', tags: 'nature outdoor', fbx: 'quaternius/stylized-trees/**/*.fbx',
  async build(pack, plain) {
    const tone = async (file, o) => sharp(await sharp(file).removeAlpha().png().toBuffer()).modulate(o).png().toBuffer()
    const cells = []; for (const [k, f] of Object.entries({ oak: KIT + 'Leaves_NormalTree.png', maple: KIT + 'Leaves_TwistedTree.png', pine: KIT + 'Leaf_Pine.png', round: KIT + 'Leaves_GiantPine_C.png', birch: OLD + 'Birch_Leaves_Green.png', leafy: OLD + 'Tree_Leaves.png', spruce: OLD + 'Pine_Leaves.png' })) cells[CELLS[k]] = { file: f, painted: /birch|leafy|spruce/.test(k), rim: k === 'pine' ? 90 : 14 }
    await pack.textured('leaves', { map: await leafPicture(cells), size: 1536, quality: 74, alphaQuality: 60, alpha: true, cutoff: 0.28, rough: 0.85 })
    const bark = (id, map, normal, o = {}) => pack.textured(id, { map, normal, size: 512, rough: 0.92, ...o })
    await bark('bark_oak', await tone(KIT + 'Bark_NormalTree.png', { brightness: 1.02, saturation: 0.72 }), KIT + 'Bark_NormalTree_Normal.png', { flip: true }); await bark('bark_grey', await tone(KIT + 'Bark_TwistedTree.png', { brightness: 1.5 }), KIT + 'Bark_TwistedTree_Normal.png', { flip: true }); await bark('bark_birch', OLD + 'Birch_Bark.png'); await bark('bark_brown', OLD + 'Tree_Bark.jpg')
    // flowers, broad leaves and grass blades on one picture: left the leaves, right the flowers above plain white
    const plants = await sharp({ create: { width: 2048, height: 1024, channels: 4, background: { r: 255, g: 255, b: 255, alpha: 0 } } }).composite([{ input: await sharp(KIT + 'Leaves.png').resize(1024, 1024).png().toBuffer(), left: 0, top: 0 }, { input: await sharp(KIT + 'Flowers.png').resize(768, 768, { fit: 'fill' }).png().toBuffer(), left: 1024, top: 0 }, { input: { create: { width: 240, height: 1024, channels: 4, background: '#ffffff' } }, left: 1808, top: 0 }]).png().toBuffer()
    await pack.textured('plants', { map: plants, size: 1024, quality: 84, alphaQuality: 70, alpha: true, cutoff: 0.28, rough: 0.8 })
    await pack.textured('rocks', { map: KIT + 'Rocks_Diffuse.png', size: 1024, rough: 0.9 }); await pack.textured('rocks_desert', { map: KIT + 'Rocks_Desert_Diffuse.png', size: 1024, rough: 0.9 }); await pack.textured('stones', { map: KIT + 'PathRocks_Diffuse.png', size: 512, rough: 0.9 }); await pack.textured('mushrooms', { map: KIT + 'Mushrooms.png', size: 512, rough: 0.7 })

    // ---- trees ----
    const wood = (g, id, dark = 0.4) => { g.mat = `nature/${id}`; const b = M.bounds([g]), c = g.col; g.col = new Float32Array(g.pos.length); for (let v = 0; v < M.count(g); v++) { const y = g.pos[v * 3 + 1], k = Math.min(c ? dark + (1 - dark) * c[v * 3] : 1, 0.62 + 0.38 * Math.min(1, Math.max(0, y) / 1.2)); for (let a = 0; a < 3; a++) g.col[v * 3 + a] = k } void b; return g }
    const tree = async (file, name, { cell, colors, scale = 1, barkId, blobs = 5, tags, seed = name, snow, woodMax, grow }) => {
      const { geos } = await pack.load(path.join(SRC, '..', file)), out = geos.map((g) => {
        if (/bark/i.test(g.src.getName())) return wood(g, barkId)
        g.mat = 'nature/leaves'; const to = toCell(CELLS[cell]); for (let i = 0; i < g.uv.length; i += 2) g.uv.set(to(g.uv[i], g.uv[i + 1]), i); return crown(g, { colors, blobs, seed, snow })
      })
      const stem = out.find((g) => g.mat !== 'nature/leaves') ?? out[0], leaves = out.filter((g) => g.mat === 'nature/leaves'), base = leaves.length ? M.bounds(leaves).lo[1] * scale : M.bounds(out).size[1] * scale * 0.6
      const near = []; for (let i = 0; i < stem.pos.length; i += 3) if (stem.pos[i + 1] * scale > 0.6 && stem.pos[i + 1] * scale < 1.7) near.push(Math.hypot(stem.pos[i], stem.pos[i + 2]) * scale); near.sort((a, b) => a - b)
      await pack.add(name, out, { scale, origin: 'keep', col: 'trunk', trunk: [+(near[Math.floor(near.length * 0.7)] ?? 0.3).toFixed(2), +Math.max(1.6, base + 0.4).toFixed(2)], sway: true, foliage: grow ?? LOD, woodMax, tags, col2: undefined })
    }
    pack.def = { ...this, material: () => 'nature/leaves' }
    for (let i = 1; i <= 5; i++) {
      const oak = `quaternius/stylized-nature-megakit/glTF/CommonTree_${i}.gltf`, twist = oak.replace('Common', 'Twisted'), pine = oak.replace('CommonTree', 'Pine'), dead = oak.replace('Common', 'Dead')
      await tree(oak, `tree_oak_${i}`, { cell: 'oak', colors: GREEN, barkId: 'bark_oak', blobs: 4, tags: 'forest meadow summer' })
      await tree(oak, `tree_oak_autumn_${i}`, { cell: 'oak', colors: AUTUMN, barkId: 'bark_oak', blobs: 4, tags: 'forest' })
      await tree(twist, `tree_maple_${i}`, { cell: 'maple', colors: RED, barkId: 'bark_grey', scale: 0.78, blobs: 9, tags: 'forest autumn fall' })
      await tree(twist, `tree_elm_${i}`, { cell: 'round', colors: DEEP, barkId: 'bark_grey', scale: 0.85, blobs: 9, tags: 'forest jungle tall big' })
      if (i < 5) await tree(twist, `tree_cherry_${i}`, { cell: 'maple', colors: PINK, barkId: 'bark_oak', scale: 0.52, blobs: 9, tags: 'garden romantic' })
      await tree(pine, `tree_pine_${i}`, { cell: 'pine', colors: PINE, barkId: 'bark_oak', scale: 1.15, blobs: 1, tags: 'forest mountain taiga', grow: [[0.6, 1.25], [0.34, 1.6]] })
      await tree(pine, `tree_pine_snow_${i}`, { cell: 'pine', colors: PINE, snow: 1, barkId: 'bark_oak', scale: 1.15, blobs: 1, tags: 'forest mountain', grow: [[0.6, 1.25], [0.34, 1.6]] })
      await tree(dead, `tree_dead_${i}`, { barkId: 'bark_grey', scale: 0.8, tags: 'swamp graveyard wasteland horror', woodMax: 1500 })
    }
    pack.def = { ...pack.def, credit: 'stylized-trees' }
    for (let i = 1; i <= 10; i++) {
      await tree(TREES + `Birch_${i}.glb`, `tree_birch_${i}`, { cell: 'birch', colors: SPRING, barkId: 'bark_birch', blobs: 6, tags: 'forest meadow' })
      if (i <= 5) await tree(TREES + `Birch_${i}.glb`, `tree_birch_autumn_${i}`, { cell: 'birch', colors: YELLOW, barkId: 'bark_birch', blobs: 6, tags: 'forest golden' })
      if (i <= 5) await tree(TREES + `DeadBirch_${i}.glb`, `tree_birch_dead_${i}`, { barkId: 'bark_birch', tags: 'forest winter', woodMax: 1000 })
      await tree(TREES + `Tree_${i}.glb`, `tree_beech_${i}`, { cell: 'leafy', colors: SPRING, barkId: 'bark_brown', blobs: 4, scale: 1.25, tags: 'park garden orchard round' })
      if (i <= 3) for (const [c, list] of Object.entries({ violet: VIOLET, cyan: CYAN, blue: BLUE })) await tree(TREES + `Tree_${i + 3}.glb`, `tree_alien_${c}_${i}`, { cell: 'leafy', colors: list, barkId: 'bark_brown', blobs: 4, scale: 1.4, tags: 'fantasy magic planet scifi strange' })
      if (i <= 5) { await tree(TREES + `Pine_${i}.glb`, `tree_spruce_${i}`, { cell: 'spruce', colors: DEEP, barkId: 'bark_brown', blobs: 1, tags: 'forest mountain' }); await tree(TREES + `Pine_${i}.glb`, `tree_spruce_blue_${i}`, { cell: 'spruce', colors: FROST, barkId: 'bark_brown', blobs: 1, tags: 'forest winter frost ice' }) }
      if (i <= 6) await tree(TREES + `DeadTree_${i}.glb`, `tree_bare_${i}`, { barkId: 'bark_brown', scale: 1.25, tags: 'winter swamp wasteland', woodMax: 1000 })
    }
    pack.def = { ...pack.def, credit: 'stylized-nature-megakit' }

    // ---- bushes: the crowns of trees, set on the ground ----
    const bush = async (file, name, { cell, colors, tall, cut = 0.16, share = 0.5, tags }) => {
      const { geos } = await pack.load(path.join(SRC, '..', file)), g = geos.find((x) => /Leaves/.test(x.src.getName())), b = M.bounds([g]), k = tall / (b.size[1] * (1 - cut)), r = rng(name); M.transform(g, M.multiply(M.scaling(k * 1.12, k, k * 1.12), M.translation(-b.mid[0], -b.lo[1] - b.size[1] * cut, -b.mid[2])))
      const p = M.pieces(g, 1e-6), low = new Float32Array(p.n).fill(Infinity), pick = Array.from({ length: p.n }, () => r() < share); for (let t = 0; t < p.of.length; t++) for (let j = 0; j < 3; j++) low[p.of[t]] = Math.min(low[p.of[t]], g.pos[g.idx[t * 3 + j] * 3 + 1]); const h = M.subset(g, (t) => pick[p.of[t]] && low[p.of[t]] > -0.12 * tall)
      h.mat = 'nature/leaves'; const to = toCell(CELLS[cell]); for (let i = 0; i < h.uv.length; i += 2) h.uv.set(to(h.uv[i], h.uv[i + 1]), i); crown(h, { colors, blobs: 3, seed: name }); return pack.add(name, [h], { origin: 'keep', col: 'none', sway: 0.3, foliage: LOD, tags })
    }
    for (const [i, [f, tall]] of [['Bush_Common', 1.35], ['CommonTree_1', 1.7], ['CommonTree_5', 1.1], ['CommonTree_2', 2.1]].entries()) for (const [suffix, colors, tags] of [['', GREEN, 'garden hedge'], ['_autumn', AUTUMN, 'fall'], ['_red', RED, 'garden']]) await bush(MEGA + f + '.gltf', `bush${suffix}_${i + 1}`, { cell: i % 2 ? 'oak' : 'maple', colors, tall, share: i ? 0.42 : 0.7, tags })

    // ---- small plants ----
    const strip = { grass: ['#1c3d14', '#3f7a22', '#86b838', '#cfe060'], dry: ['#4a3812', '#8a6a20', '#c9a23a', '#f0d878'], lush: ['#123a1c', '#1f6a2e', '#4aa03e', '#a0d860'] }
    /** Flower heads on the picture: middle and half width, 0..1 of the flower part. */
    const HEAD = { cream: [0.235, 0.215, 0.225], violet: [0.745, 0.215, 0.23], pink: [0.52, 0.52, 0.19], red: [0.215, 0.76, 0.22], yellow: [0.81, 0.79, 0.19] }
    const plant = async (src, name, { scale = 1, head, colors, tags, tint, max }) => {
      const { geos } = await pack.load(path.join(SRC, '..', MEGA + src + '.gltf'))
      for (const g of geos) {
        const m = g.src.getName(), c = g.col, b = M.bounds([g]); g.mat = 'nature/plants'; g.col = new Float32Array(g.pos.length).fill(1)
        for (let v = 0; v < M.count(g); v++) {
          const w = c ? c[v * 3] : 1, shade = 0.42 + 0.58 * w; let u = g.uv[v * 2], t = g.uv[v * 2 + 1]
          if (m === 'Grass') { g.uv.set([0.94, 0.5], v * 2); g.col.set(ramp(strip[colors ?? 'grass'].map(hex), w), v * 3); continue }
          if (m === 'Flowers') { if (head) { const [x, y, r] = HEAD.pink, [a, d, s] = HEAD[head]; u = a + (u - x) / r * s; t = d + (t - y) / r * s } g.uv.set([0.5 + u * 0.375, t * 0.75], v * 2); continue }
          if (/^Leaves_/.test(m)) { g.mat = 'nature/leaves'; g.uv.set(toCell(CELLS[/Normal/.test(m) ? 'oak' : 'maple'])(u, t), v * 2); continue }
          g.uv.set([u * 0.5, t], v * 2); const k = tint ? hex(tint) : [1, 1, 1]; g.col.set([shade * k[0], shade * k[1], shade * k[2]], v * 3)
        }
        if (/^Leaves_/.test(m)) crown(g, { colors: GREEN, blobs: 3, seed: name })
        else if (m !== 'Flowers') for (let v = 0; v < M.count(g); v++) { const n = [g.nor[v * 3], g.nor[v * 3 + 1] + 1.1, g.nor[v * 3 + 2]], l = Math.hypot(...n) || 1; g.nor.set(n.map((x) => x / l), v * 3) } // lit like the ground they stand on
        void b
      }
      await pack.add(name, geos, { scale, origin: 'drop', col: 'none', sway: true, tags, max: max ?? 900, keepError: 0.006, double: true })
    }
    for (const [src, name, o] of [
      ['Grass_Common_Short', 'grass_short', { scale: 0.42 }], ['Grass_Common_Tall', 'grass_tall', { scale: 0.45 }], ['Grass_Common_Short', 'grass_lush_short', { scale: 0.45, colors: 'lush' }], ['Grass_Common_Tall', 'grass_lush_tall', { scale: 0.55, colors: 'lush', tags: 'jungle reed' }], ['Grass_Wispy_Short', 'grass_dry_short', { scale: 0.5, colors: 'dry', tags: 'savanna desert autumn' }], ['Grass_Wispy_Tall', 'grass_dry_tall', { scale: 0.55, colors: 'dry', tags: 'savanna desert autumn' }], ['Grass_Wispy_Tall', 'grass_wispy', { scale: 0.5 }],
      ['Fern_1', 'fern_1', { scale: 0.5 }], ['Fern_1', 'fern_large', { scale: 0.85, tags: 'jungle' }], ['Plant_1', 'plant_broad_1', { scale: 0.55, tags: 'jungle tropical garden' }], ['Plant_1_Big', 'plant_broad_2', { scale: 0.55, tags: 'jungle tropical garden' }], ['Plant_1_Big', 'plant_broad_large', { scale: 1.1, tags: 'jungle tropical' }],
      ['Plant_7', 'flower_violet_patch_1', { scale: 0.55, tags: 'ground cover' }], ['Plant_7_Big', 'flower_violet_patch_2', { scale: 0.55, tags: 'ground cover' }], ['Clover_1', 'clover_1', { scale: 0.22 }], ['Clover_2', 'clover_2', { scale: 0.22 }], ['Bush_Common_Flowers', 'bush_flowers', { tags: 'garden blossom', max: 1400 }],
      ['Flower_4_Single', 'flower_foxglove', { scale: 0.42, tags: 'bell spike yellow' }], ['Flower_4_Group', 'flower_foxglove_group', { scale: 0.42, tags: 'bell spike yellow', max: 1200 }],
    ]) await plant(src, name, o)
    for (const h of Object.keys(HEAD)) { await plant('Flower_3_Single', `flower_${h}`, { scale: 0.36, head: h, tags: 'garden' }); await plant('Flower_3_Group', `flower_${h}_group`, { scale: 0.36, head: h, tags: 'garden' }) }

    // ---- mushrooms and stones ----
    const simple = async (src, name, mat, o = {}) => { const { geos } = await pack.load(path.join(SRC, '..', MEGA + src + '.gltf')); for (const g of geos) { g.mat = `nature/${mat}`; g.col = null } return pack.add(name, o.part ? o.part(geos) : geos, { origin: 'drop', ...o, part: undefined }) }
    await simple('Mushroom_Common', 'mushroom_group', 'mushrooms', { scale: 0.55, col: 'none' }); await simple('Mushroom_Laetiporus', 'mushroom_shelf', 'mushrooms', { scale: 0.45, col: 'none', tags: 'on trunk bracket' })
    for (let i = 0; i < 3; i++) { const one = (geos) => { // a stem and the cap that sits on its top
      const g = geos[0], p = M.pieces(g), all = Array.from({ length: p.n }, (_, k) => ({ k, b: M.bounds([M.subset(g, (t) => p.of[t] === k)]) })), slim = (b) => b.size[1] > Math.max(b.size[0], b.size[2]), stems = all.filter((x) => slim(x.b)).sort((a, b) => b.b.hi[1] - a.b.hi[1]), s = stems[i % stems.length], cap = all.filter((x) => !slim(x.b)).sort((a, b) => far(a, s) - far(b, s))[0]; return [M.subset(g, (t) => p.of[t] === s.k || p.of[t] === cap.k)]
    }; await simple('Mushroom_Common', `mushroom_${i + 1}`, 'mushrooms', { part: one, origin: 'ground', scale: 0.6, col: 'none' }); await simple('Mushroom_Common', `mushroom_giant_${i + 1}`, 'mushrooms', { part: one, origin: 'ground', scale: 9 + i, col: 'mesh', tags: 'huge fantasy cave' }) }
    for (let i = 1; i <= 5; i++) await simple(`Pebble_Round_${i}`, `pebble_${i}`, 'stones', { col: 'none', origin: 'keep' }); for (let i = 1; i <= 6; i++) await simple(`Pebble_Square_${i}`, `pebble_${i + 5}`, 'stones', { col: 'none', origin: 'keep' })
    for (const [a, b] of [['Small_1', 'small_1'], ['Small_2', 'small_2'], ['Small_3', 'small_3'], ['Thin', 'thin'], ['Wide', 'wide']]) { await simple(`RockPath_Round_${a}`, `path_round_${b}`, 'stones', { origin: 'keep', col: 'none' }); await simple(`RockPath_Square_${a}`, `path_square_${b}`, 'stones', { origin: 'keep', col: 'none' }) }
    const rocks = []; for (let i = 1; i <= 3; i++) rocks.push((await pack.load(path.join(SRC, '..', MEGA + `Rock_Medium_${i}.gltf`))).geos[0])
    for (const [set, mat, tags] of [['', 'rocks', 'boulder mossy forest'], ['desert_', 'rocks_desert', 'boulder canyon sandstone']]) {
      for (const [size, scale, max] of [['large_', 1, 700], ['', 0.45, 340], ['small_', 0.18, 120]]) for (let i = 0; i < 3; i++) await pack.add(`rock_${set}${size}${i + 1}`, [{ ...M.clone(rocks[i]), mat: `nature/${mat}`, col: null }], { scale, max, origin: 'keep', col: size === 'small_' ? 'none' : 'hull', tags })
      // formations: a few of the stones leaning on each other
      for (const [n, [seed, count, wide, high]] of Object.entries({ pile_1: ['a', 6, 2.4, 1], pile_2: ['c', 9, 3.4, 1.15], cliff_1: ['e', 8, 4.6, 2.9], cliff_2: ['k', 11, 6.5, 3.6], cliff_3: ['p', 9, 3.2, 4.4] })) {
        const r = rng(seed + n), out = []; for (let k = 0; k < count; k++) { const g = { ...M.clone(rocks[Math.floor(r() * 3)]), mat: `nature/${mat}`, col: null }, a = k * 2.4 + r(), d = wide * Math.sqrt(k / count), s = high * (1.15 - 0.6 * (d / wide)) * (0.75 + r() * 0.5), y = /cliff/.test(n) && k < count / 3 ? high * 0.9 * k : 0; M.transform(g, M.multiply(M.translation(Math.cos(a) * d, y - 0.15 * s, Math.sin(a) * d * 0.75), M.multiply(M.rotation('y', r() * 360), M.multiply(M.rotation('x', (r() - 0.5) * 34), M.scaling(s, s * (0.85 + r() * 0.45), s))))); out.push(g) }
        await pack.add(`rock_${set}${n}`, out, { origin: 'keep', col: 'mesh', tags: tags + ' formation outcrop', max: 3200 })
      }
    }
  },
}
