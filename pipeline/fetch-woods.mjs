// Fetches what the realistic trees are painted from: scanned leaves and bark of ambientCG, twigs of Poly Haven's fir and pine (both CC0, both welcome programs).
//   node pipeline/fetch-woods.mjs      everything lands in .cache/src/woods/<source>-<id>/, what is there already stays
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'

const OUT = path.resolve(import.meta.dirname, '../.cache/src/woods'), HEAD = { 'user-agent': 'asset-fetcher/1.0' }
const LEAVES = ['LeafSet016', 'LeafSet024', 'LeafSet030', 'LeafSet021', 'LeafSet019', 'LeafSet007'], BARK = ['Bark001', 'Bark005', 'Bark014'], TWIGS = { fir_tree_01: 'fir_tree_01_twig', pine_tree_01: 'pine_tree_01_twig' }
const GROUND = ['snow_03', 'forest_leaves_04', 'muddy_tracks', 'forest_ground_04']
const get = async (url) => { for (let i = 0; ; i++) { const r = await fetch(url, { headers: HEAD }).catch((e) => ({ ok: false, status: e.message })); if (r.ok) return Buffer.from(await r.arrayBuffer()); if (i > 3) throw new Error(`${url}: ${r.status}`); await new Promise((ok) => setTimeout(ok, 1500 * 2 ** i)) } }
const folder = async (name, fill) => { const dir = path.join(OUT, name); if (fs.existsSync(dir)) return; const tmp = dir + '.part'; fs.rmSync(tmp, { recursive: true, force: true }); fs.mkdirSync(tmp, { recursive: true }); await fill(tmp); fs.renameSync(tmp, dir); console.log(name) }

for (const id of [...LEAVES, ...BARK]) await folder(`ambientcg-${id.toLowerCase()}`, async (dir) => {
  const kind = LEAVES.includes(id) ? '1K-PNG' : '1K-JPG', zip = path.join(dir, 'all.zip'); fs.writeFileSync(zip, await get(`https://ambientcg.com/get?file=${id}_${kind}.zip`))
  const names = execFileSync('unzip', ['-Z1', zip], { encoding: 'utf8' }).split('\n').filter((n) => /^\w+_1K-\w+_(Color|NormalGL|Opacity|Roughness|AmbientOcclusion)\.(png|jpg)$/.test(n)); if (!names.some((n) => /Color/.test(n))) throw new Error(`${id}: no colours in the archive`)
  execFileSync('unzip', ['-q', '-j', '-n', zip, ...names, '-d', dir]); fs.rmSync(zip); for (const n of names) fs.renameSync(path.join(dir, n), path.join(dir, n.replace(/^\w+_1K-\w+_/, '').toLowerCase()))
})
const ph = async (dir, id, want) => {
  const j = JSON.parse(await get(`https://api.polyhaven.com/files/${id}`)); for (const [key, to] of Object.entries(want)) {
    const k = Object.keys(j).find((x) => x.toLowerCase() === key.toLowerCase()), f = k && (j[k]['1k'].jpg ?? j[k]['1k'].png); if (!f) throw new Error(`${id} has no ${key}: ${Object.keys(j).join(' ')}`)
    const u = new URL(f.url); if (!/(^|\.)polyhaven\.(org|com)$/.test(u.hostname)) throw new Error(`not from Poly Haven: ${f.url}`)
    const b = await get(f.url); if (f.md5 && createHash('md5').update(b).digest('hex') !== f.md5) throw new Error(`${f.url} arrived damaged`); fs.writeFileSync(path.join(dir, to + path.extname(u.pathname)), b)
  }
}
for (const [id, t] of Object.entries(TWIGS)) { const s = t.replace(id + '_', ''); await folder(`polyhaven-${t}`, (dir) => ph(dir, id, { [`${s}_diff`]: 'color', [`${s}_alpha`]: 'opacity', [`${s}_nor_gl`]: 'normalgl' })) }
for (const id of GROUND) await folder(`polyhaven-${id}`, (dir) => ph(dir, id, { Diffuse: 'color', nor_gl: 'normalgl', arm: 'arm', Displacement: 'height' }))
