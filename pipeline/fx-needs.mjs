// Writes engine/needs/fx.json: the library sounds an effect brings along when a game names it, as in g.fx('hit_slash').
// Run it after the sound library or the effects have changed: node pipeline/fx-needs.mjs
import fs from 'node:fs'
import path from 'node:path'
import { loadCatalog } from '../tools/catalog.mjs'
const ROOT = path.resolve(import.meta.dirname, '..'), out = path.join(ROOT, 'engine/needs/fx.json'), catalog = loadCatalog(), words = {}, quiet = []
for (const [, name, sound] of fs.readFileSync(path.join(ROOT, 'engine/fx/presets.ts'), 'utf8').matchAll(/^ {2}(\w+): \{\s+about: '(?:[^'\\]|\\.)*', sfx: '(\w+)'/gm)) {
  if (name === sound) continue // the build finds these by name
  const keys = catalog.has('sfx', sound) ? [`sfx:${sound}`] : (catalog.needs.words[sound] ?? []).filter((k) => k.startsWith('sfx:') && catalog.get(k))
  if (keys.length) words[name] = keys; else quiet.push(`${name} (${sound})`)
}
if (Object.keys(words).length) { fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, JSON.stringify({ words }, null, 1) + '\n'); console.log(`${path.relative(ROOT, out)}: ${Object.keys(words).length} effects bring sounds from the library`) }
if (quiet.length) console.log(`Not in the library, so the synthesiser plays them: ${quiet.join(', ')}`)
