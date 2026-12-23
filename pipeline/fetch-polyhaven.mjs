// Fetches the photo-scanned models named in packs/real.mjs from Poly Haven's public interface (CC0; its robots.txt sends programs there).
//   node pipeline/fetch-polyhaven.mjs [id …]      everything lands in .cache/src/materials/prop-<id>/, what is there already stays
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'
import { ids } from './packs/real.mjs'

const OUT = path.resolve(import.meta.dirname, '../.cache/src/materials'), API = 'https://api.polyhaven.com', HEAD = { 'user-agent': 'asset-fetcher/1.0' }
const get = async (url) => { for (let i = 0; ; i++) { const r = await fetch(url, { headers: HEAD }).catch((e) => ({ ok: false, status: e.message })); if (r.ok) return r; if (i > 3) throw new Error(`${url}: ${r.status}`); await new Promise((ok) => setTimeout(ok, 1500 * 2 ** i)) } }
const all = Object.fromEntries(Object.keys(await (await get(`${API}/assets?t=models`)).json()).map((k) => [k.toLowerCase(), k])), wanted = (process.argv.length > 2 ? process.argv.slice(2) : await ids()).filter((id) => !fs.existsSync(path.join(OUT, 'prop-' + id)))
let bytes = 0; const failed = []
/** One file, only from their own server, only to a plain place inside the model's folder, and only if it is what they said it is. */
async function take(dir, name, f) {
  const u = new URL(f.url); if (u.protocol !== 'https:' || !/(^|\.)polyhaven\.(org|com)$/.test(u.hostname) || !/^[\w.-]+(\/[\w.-]+)*$/.test(name) || name.includes('..')) throw new Error(`not from Poly Haven, or an odd name: ${f.url} ${name}`)
  const b = Buffer.from(await (await get(f.url)).arrayBuffer()); if (f.md5 && createHash('md5').update(b).digest('hex') !== f.md5) throw new Error(`${name} arrived damaged`)
  const to = path.join(dir, name); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.writeFileSync(to, b); bytes += b.length
}
async function one(id) {
  const slug = all[id]; if (!slug) throw new Error('Poly Haven has no such model')
  const j = await (await get(`${API}/files/${slug}`)).json(), f = j.gltf?.['1k']?.gltf; if (!f) throw new Error('no 1k glTF')
  const dir = path.join(OUT, `prop-${id}`), tmp = dir + '.part', main = `${slug}_1k.gltf`; await take(tmp, main, f); for (const [name, x] of Object.entries(f.include ?? {})) await take(tmp, name, x)
  // Their "arm" picture holds shadows, roughness and metal; the file only says so for the last two.
  const g = JSON.parse(fs.readFileSync(path.join(tmp, main), 'utf8')); for (const m of g.materials ?? []) { const t = m.pbrMetallicRoughness?.metallicRoughnessTexture; if (t && /_arm_/.test(g.images?.[g.textures[t.index].source]?.uri ?? '')) m.occlusionTexture = { index: t.index } }
  // Holes (wire, fringes, bristles) come as a picture of their own, which the file does not mention: they go into the colour's transparency.
  for (const m of g.materials ?? []) {
    const t = m.pbrMetallicRoughness?.baseColorTexture, image = t && g.images[g.textures[t.index].source]; if (!image || !/\.jpg$/.test(image.uri) || !m.alphaMode || m.alphaMode === 'OPAQUE' || /glass|lens/i.test(m.name)) continue
    const own = path.basename(image.uri).replace(/_?diff_1k\.jpg$/, '').replace(new RegExp('^' + slug + '_?', 'i'), ''), map = Object.keys(j).find((k) => [own && `${own}_alpha`, own && `${own}_opacity`, own && `${own}_mask`, ...(own ? [] : ['alpha', 'opacity', 'mask'])].includes(k.toLowerCase())), a = map && (j[map]['1k']?.jpg ?? j[map]['1k']?.png); if (!a) { console.log(`  ${id}: no picture of the holes for ${m.name}`); continue }
    await take(tmp, `textures/${path.basename(new URL(a.url).pathname)}`, a); const file = path.join(tmp, image.uri), { width, height } = await sharp(file).metadata(), holes = await sharp(path.join(tmp, 'textures', path.basename(new URL(a.url).pathname))).resize(width, height, { fit: 'fill' }).extractChannel(0).raw().toBuffer()
    image.uri = image.uri.replace(/_?diff_1k\.jpg$/, '_cut_diff_1k.png'); await sharp(file).joinChannel(holes, { raw: { width, height, channels: 1 } }).png().toFile(path.join(tmp, image.uri)); if (/wire/i.test(m.name)) m.alphaMode = 'BLEND' /* thin wires fade with the distance instead of vanishing */; else { m.alphaMode = 'MASK'; m.alphaCutoff = 0.4 }
  }
  fs.writeFileSync(path.join(tmp, `${slug}_1k_fixed.gltf`), JSON.stringify(g)); fs.renameSync(tmp, dir)
}
const queue = [...wanted]; await Promise.all(Array.from({ length: 4 }, async () => { while (queue.length) { const id = queue.shift(); try { await one(id) } catch (e) { failed.push(`${id}: ${e.message}`) } } }))
console.log(`${wanted.length - failed.length} of ${wanted.length} models, ${(bytes / 1e6).toFixed(0)} MB`); for (const f of failed) console.log('  ! ' + f); process.exitCode = failed.length ? 1 : 0
