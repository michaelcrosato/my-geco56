// Writes engine/needs/runner.json: the sounds, music and icons that each style of g.runner must have packed. Run it after changing engine/kit/runner/styles.ts:  node tools/runner-needs.mjs
import { esbuild as build } from './bundle.mjs'
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { ROOT } from './build.mjs'
import { loadCatalog } from './catalog.mjs'

const FILE = path.join(ROOT, 'engine/needs/runner.json'), ICONS = ['magnet', 'shield', 'boots', 'coins', 'coin', 'wings', 'heart', 'target', 'check']
export async function runnerNeeds() {
  const out = path.join(ROOT, '.cache', 'runner-needs.mjs'), cat = loadCatalog(), words = {}
  await build({ stdin: { contents: "export { STYLES } from './styles'", resolveDir: path.join(ROOT, 'engine/kit/runner'), loader: 'ts' }, bundle: true, platform: 'node', format: 'esm', outfile: out, logLevel: 'error', external: ['three'] })
  const { STYLES } = await import(`${pathToFileURL(out).href}?${fs.statSync(out).mtimeMs}`), of = (s) => [...(s.music ? cat.needs.words[s.music] ?? [] : []).filter((k) => !k.startsWith('music:')), ...(s.ambience && cat.has('ambience', s.ambience) ? [`ambience:${s.ambience}`] : [])]
  for (const [name, s] of Object.entries(STYLES)) words[`.runner+${name}`] = of(s); words['.runner+'] = of(STYLES.city); words['.runner'] = ICONS.map((i) => `icon:${i}`); return { words }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) { const n = await runnerNeeds(); fs.writeFileSync(FILE, JSON.stringify(n, null, 1) + '\n'); console.log(`runner.json: ${Object.keys(n.words).length} keys`) }
