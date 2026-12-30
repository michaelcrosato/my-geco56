// Whole kits that a game never names stay out of its page: less to load, and less for a phone to read before the first picture.
// Only those stand here that nothing else in the engine needs: tests/kits.test.mjs watches over that, and over the names.
import fs from 'node:fs'
import path from 'node:path'

/**
 * puts: what a kit puts on g. lists: those of them that are lists, which others look into: they are there, and empty. plugins: their names and orders, as engine/index.ts takes them. from: its file, if that is not kit/<name>.
 * also: words that bring it as well. A name that games often use for something else has a pattern of its own in named.
 */
/** Words that games use for other things as well count only where they are called, or taken from g. */
const called = (...names) => Object.fromEntries(names.map((n) => [n, new RegExp(`\\.\\s*${n}\\s*(?:\\?\\.)?\\s*\\(|\\b[gG]\\s*\\??\\.\\s*${n}\\b|\\{[^{}]*\\b${n}\\b[^{}]*\\}\\s*=\\s*[\\w.]*\\b(?:g|G|game)\\b`)]))
export const KITS = {
  runner: { plugins: { runner: 7 }, puts: ['runner'] },
  town: { plugins: { town: 5 }, puts: ['town'], lists: ['towns'] },
  battle: { plugins: { battle: 4 }, puts: ['battle', 'campaign', 'encounter', 'turns', 'battleRules', 'trialOnce'], lists: ['battles', 'campaigns', 'encounters'] },
  rhythm: { plugins: { pulse: -60, rhythm: -40 }, puts: ['rhythm', 'song', 'dance', 'onBeat'], also: ['beat'] },
  field: { plugins: { field: 6 }, puts: ['field'], also: ['gardener', 'days'] /* its clock goes with the field */ },
  level: { plugins: { level: 0 }, puts: ['level', 'dungeon', 'city', 'village', 'building', 'arena'], from: ['world/level'], named: called('level', 'dungeon', 'city', 'village', 'building', 'arena') } /* whoever looks for rooms asks g._levels?.() */,
  course: { plugins: { course: 0, perils: -6 }, puts: ['door', 'fence', 'stairs', 'bridge', 'platform', 'island', 'spring', 'hazard'], from: ['world/course', 'kit/perils'], named: called('door', 'fence', 'stairs', 'bridge', 'platform', 'island', 'spring', 'hazard') },
  flesh: { plugins: { flesh: 4 }, puts: ['body'], also: ['bodies'], from: ['char/flesh', 'char/flesh/maker'], named: { body: /(?<!\.\s*body\s*)\bbody\b(?!\s*(?:[:.!]|\?\.))/ } /* body: 'none' is an option, and e.body.kind the physics of a thing */ },
}
const fileOf = (k) => KITS[k].from ?? [`kit/${k}`]
const shown = new Map()
/** The names that a kit exports, which a game may import. */
export function exportsOf(root, kit) {
  if (shown.has(kit)) return shown.get(kit)
  const out = new Set(), read = (f) => { for (const m of fs.readFileSync(f, 'utf8').matchAll(/^export (?:abstract )?(?:class|const|let|function|async function|interface|type|enum) (\w+)|^export (?:type )?\{([^}]*)\}|^export \* from '(\.[^']+)'/gm)) { if (m[1]) out.add(m[1]); if (m[2]) for (const x of m[2].split(',')) { const n = x.trim().split(/\s+/).at(-1); if (n) out.add(n) } if (m[3]) read(path.resolve(path.dirname(f), m[3] + '.ts')) } }
  for (const f of fileOf(kit)) read(path.join(root, 'engine', f + '.ts')); shown.set(kit, out); return out
}
/** Kits that none of these files names in any way, not even in a comment. A game that takes things of g by names it works out gets all of them. */
export function unnamed(root, files) {
  const code = files.map((f) => fs.readFileSync(f, 'utf8')).join('\n'); if (/\b(?:g|G|game)\b(?:\s+as\s+[\w<>, ]+\))?\s*(?:\?\.)?\[/.test(code) || /\bReflect\b/.test(code)) return []
  const words = new Set(code.match(/[A-Za-z_$][\w$]*/g)); return Object.keys(KITS).filter((k) => { const { puts, lists = [], also = [], named = {} } = KITS[k]; return ![...puts, ...lists, ...also, ...exportsOf(root, k)].some((n) => words.has(n) && (!named[n] || named[n].test(code))) })
}
/** For esbuild: takes these kits out of engine/index.ts. In their place stands what says so to whoever asks for one all the same, as a script of a tool may. */
export const without = (root, kits) => ({
  name: 'kits', setup(b) {
    if (!kits.length) return; const dir = path.join(root, 'engine'), of = new Map(kits.flatMap((k) => fileOf(k).map((f) => ['./' + f, k])))
    b.onResolve({ filter: /^\.\/(kit|char|world)\// }, (a) => of.has(a.path) && path.resolve(a.importer) === path.join(dir, 'index.ts') ? { path: of.get(a.path), namespace: 'left-out' } : undefined)
    b.onLoad({ filter: /.*/, namespace: 'left-out' }, ({ path: k }) => { const K = KITS[k]; return { resolveDir: dir, loader: 'js', contents: `import { fail } from './core/errors'
${Object.entries(K.plugins).map(([name, order], i) => `export const ${name}Plugin = { name: '${name}', order: ${order}${i ? '' : `, install(g) { ${(K.lists ?? []).map((n) => `g.${n} = [];`).join(' ')} for (const n of ${JSON.stringify(K.puts)}) g[n] = () => fail(\`g.\${n}() is not in this page: no file of the game names it, so it was left out.\`, \`Call g.\${n}(…) in the game's own code, or write its name there in a comment.\`) }`} }`).join('\n')}` } })
  },
})
