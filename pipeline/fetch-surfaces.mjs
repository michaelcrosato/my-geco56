// Fetches the scanned surfaces that surfaces/recipes.mjs names from ambientCG and Poly Haven (both CC0, both invite programs).
//   node pipeline/fetch-surfaces.mjs [id …]      everything lands in .cache/src/materials/mat-<id in small letters>/, what is there already stays
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { inflateRawSync } from 'node:zlib'
import { all } from './surfaces/recipes.mjs'

const OUT = path.resolve(import.meta.dirname, '../.cache/src/materials'), HEAD = { 'user-agent': 'asset-fetcher/1.0' }, HOSTS = /(^|\.)(polyhaven\.(org|com)|ambientcg\.com|struffelproductions\.com)$/
const get = async (url) => { const u = new URL(url); if (u.protocol !== 'https:' || !HOSTS.test(u.hostname)) throw new Error(`not from ambientCG or Poly Haven: ${url}`); for (let i = 0; ; i++) { const r = await fetch(u, { headers: HEAD }).catch((e) => ({ ok: false, status: e.message })); if (r.ok) return Buffer.from(await r.arrayBuffer()); if (i > 3) throw new Error(`${url}: ${r.status}`); await new Promise((ok) => setTimeout(ok, 1500 * 2 ** i)) } }
const json = async (url) => JSON.parse(await get(url)), havens = Object.fromEntries(Object.keys(await json('https://api.polyhaven.com/assets?t=textures')).map((k) => [k.toLowerCase(), k]))
/** The pictures in a zip file: only plain names, only pictures. */
function* unzip(b) {
  let p = b.length - 22; while (p >= 0 && b.readUInt32LE(p) !== 0x06054b50) p--; if (p < 0) throw new Error('not a zip file'); const n = b.readUInt16LE(p + 10); p = b.readUInt32LE(p + 16)
  for (let i = 0; i < n; i++) {
    const how = b.readUInt16LE(p + 10), size = b.readUInt32LE(p + 20), full = b.readUInt32LE(p + 24), l = b.readUInt16LE(p + 28), name = b.toString('latin1', p + 46, p + 46 + l), at = b.readUInt32LE(p + 42), from = at + 30 + b.readUInt16LE(at + 26) + b.readUInt16LE(at + 28); p += 46 + l + b.readUInt16LE(p + 30) + b.readUInt16LE(p + 32)
    if (!/^[\w-]+\.(jpg|png)$/.test(name) || full > 1e8) continue; const d = b.subarray(from, from + size); yield [name, how ? inflateRawSync(d, { maxOutputLength: 1e8 }) : d]
  }
}
async function one(id) {
  const dir = path.join(OUT, `mat-${id}`), tmp = dir + '.part', put = (name, b) => { if (!/^[\w.-]+$/.test(name)) throw new Error(`an odd name: ${name}`); fs.mkdirSync(tmp, { recursive: true }); fs.writeFileSync(path.join(tmp, name), b); bytes += b.length }
  const slug = havens[id]
  if (slug) { // colour, relief, roughness, hollows, height, metal: what there is
    const j = await json(`https://api.polyhaven.com/files/${slug}`); for (const [k, m] of Object.entries(j)) { if (!/^(diffuse|nor_gl|rough|ao|displacement|metal)$/i.test(k)) continue; const f = m['1k']?.jpg ?? m['1k']?.png; if (!f) continue; const b = await get(f.url); if (f.md5 && createHash('md5').update(b).digest('hex') !== f.md5) throw new Error(`${id} ${k} arrived damaged`); put(path.basename(new URL(f.url).pathname), b) }
  } else {
    const a = (await json(`https://ambientcg.com/api/v2/full_json?id=${encodeURIComponent(id)}&include=downloadData`)).foundAssets?.[0]; if (!a) throw new Error('neither site has it'); const f = a.downloadFolders.default.downloadFiletypeCategories.zip.downloads.find((d) => d.attribute === '1K-JPG'); for (const [name, b] of unzip(await get(f.downloadLink))) if (/_(Color|NormalGL|Roughness|AmbientOcclusion|Displacement|Metalness|Opacity|Emission)\./.test(name)) put(name, b)
  }
  fs.renameSync(tmp, dir)
}
let bytes = 0; const failed = [], wanted = (process.argv.length > 2 ? process.argv.slice(2).map((s) => s.toLowerCase()) : [...new Set(all().map((r) => r.src).filter(Boolean))]).filter((id) => !fs.existsSync(path.join(OUT, `mat-${id}`))), queue = [...wanted]
await Promise.all(Array.from({ length: 4 }, async () => { while (queue.length) { const id = queue.shift(); try { await one(id) } catch (e) { failed.push(`${id}: ${e.message}`) } } }))
console.log(`${wanted.length - failed.length} of ${wanted.length} surfaces, ${(bytes / 1e6).toFixed(0)} MB`); for (const f of failed) console.log('  ! ' + f); process.exitCode = failed.length ? 1 : 0
