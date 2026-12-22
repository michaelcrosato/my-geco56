// The asset library's index: assets/catalog/*.json, one file per source, and engine/needs/*.json.
import fs from 'node:fs'
import path from 'node:path'
const ROOT = path.resolve(import.meta.dirname, '..')
let cached
export function loadCatalog() {
  if (cached) return cached
  const map = new Map(), byKind = new Map(), rigs = {}, sources = {}, dir = path.join(ROOT, 'assets', 'catalog')
  for (const f of fs.existsSync(dir) ? fs.readdirSync(dir).filter((x) => x.endsWith('.json')).sort() : []) {
    const j = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'))
    Object.assign(rigs, j.rigs ?? {}); Object.assign(sources, j.sources ?? {})
    for (const [key, m] of Object.entries(j.assets ?? {})) { map.set(key, m); const kind = key.slice(0, key.indexOf(':')); if (!byKind.has(kind)) byKind.set(kind, new Set()); byKind.get(kind).add(key.slice(kind.length + 1)) }
  }
  const needs = { always: [], words: Object.create(null), icons: [], iconWords: Object.create(null) }, nd = path.join(ROOT, 'engine', 'needs')
  for (const f of fs.existsSync(nd) ? fs.readdirSync(nd).filter((x) => x.endsWith('.json')).sort() : []) { const j = JSON.parse(fs.readFileSync(path.join(nd, f), 'utf8')); needs.always.push(...j.always ?? []); needs.icons.push(...j.icons ?? []); Object.assign(needs.iconWords, j.iconWords ?? {}); for (const [w, l] of Object.entries(j.words ?? {})) (needs.words[w] ??= []).push(...l) }
  const iconFile = path.join(ROOT, 'assets', 'icons.json'), icons = fs.existsSync(iconFile) ? JSON.parse(fs.readFileSync(iconFile, 'utf8')) : {}
  return cached = {
    map, rigs, sources, needs, icons, kinds: [...byKind.keys()],
    get: (k) => map.get(k), has: (kind, n) => byKind.get(kind)?.has(n) ?? false, names: (kind) => [...byKind.get(kind) ?? []],
    /** Icons the interface always needs, those named in the code, and those of the actions named in it. */
    iconsFor(words) { const out = {}; for (const w of [...words, ...needs.icons]) for (const n of [w, ...needs.iconWords[w] ?? []]) if (Object.hasOwn(icons, n)) out[n] = icons[n]; return Object.keys(out).length ? out : null },
  }
}
