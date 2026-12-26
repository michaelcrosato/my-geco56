// Characters, creatures and every move, from the raw packs in .cache/src to assets/.
// node pipeline/characters.mjs [people|moves|toons|toy|low|creatures …] [--only name,name]     no names: everything
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { OUT, WORK } from './characters/src.mjs'
const args = process.argv.slice(2), oi = args.indexOf('--only'), only = oi >= 0 ? args[oi + 1].split(',') : undefined, steps = args.filter((a, i) => !a.startsWith('--') && (oi < 0 || i !== oi + 1)), all = !steps.length, want = (s) => all || steps.includes(s), file = path.join(OUT, 'catalog/characters.json'), part = (n) => path.join(WORK, `part-${n}.json`)
fs.mkdirSync(WORK, { recursive: true }); fs.mkdirSync(path.dirname(file), { recursive: true })
const save = (n, data) => { if (only && fs.existsSync(part(n))) { const old = JSON.parse(fs.readFileSync(part(n))); data = { ...old, ...data, assets: { ...old.assets, ...data.assets } } } fs.writeFileSync(part(n), JSON.stringify(data)) }
const t0 = Date.now()
if (all || want('low') || want('creatures')) { const n = (await import('./characters/convert.mjs')).convert(); if (n) console.log(`${n} old files converted with Blender`) }
if (want('people') || want('moves')) { const u = await import('./characters/universal.mjs'); if (want('people')) save('people', { assets: (await u.people({ only })).assets, sources: u.SOURCES }); if (want('moves')) save('moves', { assets: await u.moves({ only }), rigs: { universal: u.RIG } }) }
for (const s of ['toons', 'toy', 'low', 'creatures']) if (want(s) && fs.existsSync(path.join(import.meta.dirname, 'characters', s + '.mjs'))) save(s, await (await import(`./characters/${s}.mjs`)).build({ only }))
// one catalogue from all parts
const cat = { sources: {}, rigs: {}, assets: {} }; for (const n of ['people', 'moves', 'toons', 'toy', 'low', 'creatures']) if (fs.existsSync(part(n))) { const p = JSON.parse(fs.readFileSync(part(n))); Object.assign(cat.sources, p.sources); Object.assign(cat.rigs, p.rigs); Object.assign(cat.assets, p.assets) }
const M = path.join(OUT, 'models/characters'), keep = new Set(Object.values(cat.assets).map((a) => a.f)); if (all) for (const [d, sub] of [[M, 'models/characters'], [path.join(OUT, 'textures/characters'), 'textures/characters']]) for (const f of fs.existsSync(d) ? fs.readdirSync(d) : []) if (!keep.has(`${sub}/${f}`)) fs.rmSync(path.join(d, f))
fs.writeFileSync(file, '{\n"sources": ' + JSON.stringify(cat.sources) + ',\n"rigs": ' + JSON.stringify(cat.rigs) + ',\n"assets": {\n' + Object.entries(cat.assets).map(([k, v]) => `${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n') + '\n}\n}\n')
const bytes = Object.values(cat.assets).reduce((s, a) => s + (a.b ?? 0), 0); console.log(`${Object.keys(cat.assets).length} assets, ${(bytes / 1048576).toFixed(1)} MB, ${((Date.now() - t0) / 1000).toFixed(0)} s`)
// What is measured on the finished clips, and the packs from which games get them.
if (want('moves') || want('toy')) for (const f of ['marks', 'pack']) execFileSync(process.execPath, [path.join(import.meta.dirname, 'characters', f + '.mjs')], { stdio: 'inherit' })
