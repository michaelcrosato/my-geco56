// The asset library's index: assets/catalog/*.json, one file per source, and engine/needs/*.json.
import fs from 'node:fs'
import path from 'node:path'
const ROOT = path.resolve(import.meta.dirname, '..')
export const ASSETS = process.env.GECO_ASSETS ? path.resolve(process.env.GECO_ASSETS) : path.join(ROOT, 'assets')
let cached
export function loadCatalog() {
  if (cached) return cached
  const map = new Map(), byKind = new Map(), rigs = {}, sources = {}, dir = path.join(ASSETS, 'catalog')
  for (const f of fs.existsSync(dir) ? fs.readdirSync(dir).filter((x) => x.endsWith('.json')).sort() : []) {
    const j = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'))
    Object.assign(rigs, j.rigs ?? {}); Object.assign(sources, j.sources ?? {})
    for (const [key, m] of Object.entries(j.assets ?? {})) { map.set(key, m); const kind = key.slice(0, key.indexOf(':')); if (!byKind.has(kind)) byKind.set(kind, new Set()); byKind.get(kind).add(key.slice(kind.length + 1)) }
  }
  const nd = path.join(ROOT, 'engine', 'needs'), needs = { always: [], words: Object.create(null), /* a method the game calls → icons its display shows */ iconsOf: Object.create(null), /* a behaviour or a gun → the character moves it plays */ moves: Object.create(null), /* what sort of character → what is heard of one like that, by sex */ voices: Object.create(null), /* what of g never makes anything solid */ air: new Set(), icons: (fs.existsSync(nd) ? fs.readdirSync(nd) : []).filter((x) => x.endsWith('.json')).flatMap((f) => JSON.parse(fs.readFileSync(path.join(nd, f), 'utf8')).icons ?? []) }
  for (const f of fs.existsSync(nd) ? fs.readdirSync(nd).filter((x) => x.endsWith('.json')).sort() : []) { const j = JSON.parse(fs.readFileSync(path.join(nd, f), 'utf8')); needs.always.push(...j.always ?? []); for (const [w, l] of Object.entries(j.words ?? {})) (needs.words[w] ??= []).push(...l); Object.assign(needs.iconsOf, j.iconsOf ?? {}); for (const [w, l] of Object.entries(j.moves ?? {})) (needs.moves[w] ??= []).push(...l); Object.assign(needs.voices, j.voices ?? {}); for (const k of j.air ?? []) needs.air.add(k) }
  const iconFile = path.join(ASSETS, 'icons.json'), icons = fs.existsSync(iconFile) ? JSON.parse(fs.readFileSync(iconFile, 'utf8')) : {}
  return cached = {
    map, rigs, sources, needs, icons, kinds: [...byKind.keys()],
    get: (k) => map.get(k), has: (kind, n) => byKind.get(kind)?.has(n) ?? false, names: (kind) => [...byKind.get(kind) ?? []],
    iconsFor(words, calls) { const out = {}; for (const w of [...words, ...(needs.icons ?? []), ...[...calls ?? []].flatMap((c) => needs.iconsOf[c] ?? [])]) if (Object.hasOwn(icons, w)) out[w] = icons[w]; return Object.keys(out).length ? out : null },
  }
}
