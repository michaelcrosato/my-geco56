// Writes engine/needs/battle.json: which models, moves, music and icons a battle needs, read from its own tables.
// Run it after changing engine/kit/battle/roster.ts, things.ts, hud.ts or look.ts: node tools/battle-needs.mjs
import { esbuild as build } from './bundle.mjs'
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { ROOT } from './build.mjs'
import { loadCatalog } from './catalog.mjs'
const out = path.join(ROOT, '.cache', 'battle-needs.mjs'), dir = path.join(ROOT, 'engine/kit/battle'), cat = loadCatalog()
await build({ stdin: { contents: "export * from './roster'; export { LOOKS } from './look'; export { THINGS, STATES } from './things'", resolveDir: dir, loader: 'ts' }, bundle: true, platform: 'node', format: 'esm', outfile: out, logLevel: 'error' })
const { ABILITIES, FIGHTERS, CASTS, LOOKS } = await import(pathToFileURL(out).href), CALL = '.battle|.campaign|.encounter', words = {}, missing = []
const of = (look) => { const l = [], m = look.model; if (!m.includes(':')) cat.has('model', m) ? l.push(`model:${m}`) : missing.push(m); for (const h of Object.values(look.hold ?? {})) cat.has('model', h) ? l.push(`model:${h}`) : missing.push(h); return l }
// Whoever is called by an ability comes along with whoever has it.
const calls = (k) => { const f = FIGHTERS[k]; return [...(f.abilities ?? []), ...(f.rage ?? [])].map((a) => ABILITIES[a]?.summon).filter(Boolean) }
for (const [cast, looks] of Object.entries(CASTS)) for (const k of Object.keys(FIGHTERS)) words[`${CALL}${cast === 'fantasy' ? '' : `+${cast}`}+${k}`] = [...new Set([k, ...calls(k)].flatMap((x) => of(looks[x])))].filter((x) => x)
words[`${CALL}+escort`] = of(CASTS.fantasy.villager)
for (const k of ['knight', 'archer', 'mage', 'raider', 'bowman', 'wolf', 'brute']) (words[`${CALL}+`] ??= []).push(...of(CASTS.fantasy[k]))
for (const [p, l] of Object.entries(LOOKS)) { const music = cat.needs.words[l.music.style] ?? []; words[`${CALL}+${p}`] = [...music.filter((x) => !x.startsWith('music:')), ...l.ambience.filter((a) => cat.has('ambience', a)).map((a) => `ambience:${a}`)] }
words['.campaign'] = [...(cat.needs.words.calm ?? []).filter((x) => !x.startsWith('music:')), 'ambience:campfire', 'ambience:night'].filter((x) => cat.get(x)); words['.encounter'] = (cat.needs.words.battle ?? []).filter((x) => !x.startsWith('music:'))
const icons = new Set(['campfire', 'backpack', 'check', 'lock', 'coin', 'gem', 'map', 'road']); for (const f of fs.readdirSync(dir)) for (const m of fs.readFileSync(path.join(dir, f), 'utf8').matchAll(/['"]([a-z][a-z0-9_]+)['"]/g)) if (Object.hasOwn(cat.icons, m[1])) icons.add(m[1])
for (const c of CALL.split('|')) (words[c] ??= []).push(...[...icons].sort().map((i) => `icon:${i}`))
const moves = [...new Set([...Object.values(ABILITIES).map((a) => a.move).filter(Boolean), 'attack', 'cast', 'shoot', 'rifle_shoot', 'bow_shoot', 'throw', 'dodge', 'cheer', 'get_up', 'roar', 'block', 'jump', 'sit_idle', 'talk', 'win', 'bow', 'drink'])]
if (missing.length) { console.error('Not in the library:', [...new Set(missing)].join(' ')); process.exitCode = 1 }
fs.writeFileSync(path.join(ROOT, 'engine/needs/battle.json'), JSON.stringify({ words, moves: Object.fromEntries(CALL.split('|').map((c) => [c, moves])) }, null, 1) + '\n'); console.log(`battle.json: ${Object.keys(words).length} keys, ${icons.size} icons, ${moves.length} moves`)
