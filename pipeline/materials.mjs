// Surfaces and light: PBR materials, environment pictures, flipbooks and utility textures, from .cache/src to assets/.
//   node pipeline/materials.mjs                    everything, then the catalogue
//   node pipeline/materials.mjs materials [name…]  one part, or only some of it (also: hdris, flipbooks, textures, catalog)
//   node pipeline/materials.mjs sheets [part]      labelled pictures of the results in .cache/sheets/
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { Worker } from 'node:worker_threads'
import { all } from './surfaces/recipes.mjs'

const ROOT = path.resolve(import.meta.dirname, '..'), SRC = path.join(ROOT, '.cache/src'), A = path.join(ROOT, 'assets'), DONE = path.join(ROOT, '.cache/build/surfaces')
const PARTS = {
  materials: { src: `${SRC}/materials`, out: `${A}/textures/materials`, jobs: async () => all() },
  hdris: { src: `${SRC}/materials`, out: `${A}/hdris`, jobs: async () => (await import('./surfaces/light.mjs')).LIGHTS },
  flipbooks: { src: SRC, out: `${A}/flipbooks`, jobs: async () => (await import('./surfaces/flipbook.mjs')).FLIPBOOKS },
  textures: { src: SRC, out: `${A}/textures/util`, jobs: async () => (await import('./surfaces/noise.mjs')).TEXTURES },
}
const [cmd = 'all', ...names] = process.argv.slice(2)
const read = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')) } catch { return {} } }

async function make(part, only) {
  const P = PARTS[part], every = await P.jobs(), asked = every.filter((j) => !only.length || only.includes(j.name)), jobs = asked.filter((j) => !j.sim), file = `${DONE}/${part}.json`; fs.mkdirSync(DONE, { recursive: true }); fs.mkdirSync(P.out, { recursive: true })
  for (const n of only) if (!every.some((j) => j.name === n)) throw new Error(`There is no ${part} called "${n}".`)
  const got = {}, bad = [], t0 = performance.now(); let next = 0
  await Promise.all(Array.from({ length: Math.min(jobs.length, Number(process.env.JOBS) || Math.max(2, Math.min(8, os.cpus().length >> 1))) }, async () => {
    const w = new Worker(new URL('./surfaces/worker.mjs', import.meta.url)); let done; w.on('message', (m) => done(m)); w.on('error', (e) => done({ error: e.stack }))
    while (next < jobs.length) { const job = jobs[next++], r = await new Promise((ok) => { done = ok; w.postMessage({ part, job, src: P.src, out: P.out }) }); if (r.error) { bad.push(r.error); console.error(r.error) } else got[r.ok.name] = r.ok }
    await w.terminate()
  }))
  // Simulations share one browser page, one after the other.
  const sims = asked.filter((j) => j.sim); if (sims.length) try { const { makeFluids } = await import('./surfaces/flipbook.mjs'); for (const r of await makeFluids(sims, P.out)) got[r.name] = r } catch (e) { bad.push(e.stack); console.error(e.stack) }
  const before = read(file), merged = { ...(only.length ? before : {}), ...got }, order = Object.fromEntries(every.filter((j) => merged[j.name]).map((j) => [j.name, merged[j.name]])), files = (l) => Object.values(l).flatMap((r) => r.files ?? [r.name]), now = new Set(files(order))
  fs.writeFileSync(file, JSON.stringify(order, null, 1)); for (const f of files(before)) if (!now.has(f)) fs.rmSync(path.join(P.out, f), { recursive: true, force: true }) // what no recipe makes any more
  console.log(`${part}: ${Object.keys(got).length} made in ${((performance.now() - t0) / 1000).toFixed(0)} s${bad.length ? `, ${bad.length} failed` : ''}`); if (bad.length) process.exitCode = 1
}

/** assets/catalog/materials.json from what has been made. */
function catalog() {
  const assets = {}, size = (f) => fs.statSync(path.join(A, f)).size, clean = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined))
  const from = (src) => src === 'built' ? 'geco_surfaces' : /^(asphalt|tiles|.*\d{3}[a-z]?s?$)/.test(src) && !/_/.test(src) ? 'ambientcg' : 'polyhaven'
  for (const r of Object.values(read(`${DONE}/materials.json`))) {
    const needs = []
    for (const k of Object.keys(r.sizes)) { const f = `textures/materials/${r.name}/${k}.webp`; assets[`texture:${r.name}/${k}`] = clean({ f, t: 'webp', b: size(f), src: from(r.src), linear: k === 'normal' || k === 'orm' ? true : undefined, aniso: 8 }); needs.push(`texture:${r.name}/${k}`) }
    assets[`material:${r.name}`] = clean({ use: r.use, style: r.style, tags: r.tags, src: from(r.src), needs, ...r.meta })
  }
  for (const part of ['hdris', 'flipbooks', 'textures']) for (const r of Object.values(read(`${DONE}/${part}.json`))) for (const [key, m] of Object.entries(r.assets)) assets[key] = clean({ ...m, b: size(m.f) })
  const sources = {
    polyhaven: { name: 'Poly Haven', author: 'Poly Haven contributors', licence: 'CC0-1.0', url: 'https://polyhaven.com' },
    ambientcg: { name: 'ambientCG', author: 'Lennart Demes', licence: 'CC0-1.0', url: 'https://ambientcg.com' },
    unity_flipbooks: { name: 'VFX Image Sequences & Flipbooks', author: 'Unity Labs Paris', licence: 'CC0-1.0', url: 'https://unity.com/blog/engine-platform/free-vfx-image-sequences-flipbooks' },
    geco_surfaces: { name: 'geco56 surfaces', author: 'Made by this engine’s pipeline', licence: 'CC0-1.0', url: '' },
  }
  const used = new Set(Object.values(assets).map((m) => m.src)); for (const k of Object.keys(sources)) if (!used.has(k)) delete sources[k]
  fs.mkdirSync(`${A}/catalog`, { recursive: true })
  const lines = Object.entries(assets).map(([k, m]) => ` ${JSON.stringify(k)}: ${JSON.stringify(m)}`); fs.writeFileSync(`${A}/catalog/materials.json`, `{ "sources": ${JSON.stringify(sources)}, "assets": {\n${lines.join(',\n')}\n} }\n`)
  const total = {}; for (const [k, m] of Object.entries(assets)) if (m.b) { const kind = k.split(':')[0] + (m.f.includes('/materials/') ? ' (materials)' : ''); total[kind] = (total[kind] ?? 0) + m.b }
  console.log('catalogue:', Object.entries(total).map(([k, b]) => `${k} ${(b / 1048576).toFixed(1)} MB`).join(', '), '· total', (Object.values(total).reduce((a, b) => a + b, 0) / 1048576).toFixed(1), 'MB')
}

async function sheets(what) {
  const S = await import('./surfaces/sheet.mjs'), dir = path.join(ROOT, '.cache/sheets')
  if (!what.length || what[0] === 'materials') {
    const only = what.slice(1), list = Object.values(read(`${DONE}/materials.json`)).filter((r) => !only.length || only.includes(r.name) || only.includes(r.use)).map((r) => ({ name: r.name, dir: `/assets/textures/materials/${r.name}`, kb: Math.round(Object.values(r.sizes).reduce((a, b) => a + b, 0) / 1024), ...r.meta }))
    for (const f of await S.materialSheets(list, dir, { name: only.length ? 'materials-some' : 'materials' })) console.log(f)
  }
  if (!what.length || what[0] === 'hdris') {
    const only = what.slice(1), list = Object.values(read(`${DONE}/hdris.json`)).filter((r) => !only.length || only.includes(r.name)).map((r) => { const m = r.assets[`hdri:${r.name}`], b = r.assets[`hdri:${r.name}/backdrop`]; return { name: r.name, ...m, url: `/assets/${m.f}`, back: b && `/assets/${b.f}`, backHdr: b?.hdr, kb: Math.round(r.files.reduce((a, f) => a + fs.statSync(path.join(A, 'hdris', f)).size, 0) / 1024) } })
    for (const f of await S.lightSheets(list, dir, { name: only.length ? 'lights-some' : 'lights' })) console.log(f)
  }
  if (!what.length || what[0] === 'flipbooks') {
    const only = what.slice(1), list = Object.values(read(`${DONE}/flipbooks.json`)).filter((r) => !only.length || only.includes(r.name)).map((r) => ({ name: r.name, ...r.assets[`flipbook:${r.name}`], kb: Math.round(fs.statSync(path.join(A, 'flipbooks', r.files[0])).size / 1024) }))
    for (const f of await S.flipbookSheets(list, dir, { name: only.length ? 'flipbooks-some' : 'flipbooks' })) console.log(f)
  }
  if (!what.length || what[0] === 'textures') {
    const only = what.slice(1), all = read(`${DONE}/textures.json`), list = Object.values(all).filter((r) => !only.length || only.includes(r.name)).map((r) => { const m = Object.values(r.assets)[0]; return { name: r.name, f: m.f, planet: /equirect/.test(m.tags), normal: r.files.some((f) => /_normal/.test(f)), glow: r.files.some((f) => /_glow/.test(f)), kb: Math.round(fs.statSync(path.join(A, m.f)).size / 1024) } })
    for (const f of await S.textureSheets(list, dir, { name: only.length ? 'textures-some' : 'textures' })) console.log(f)
  }
}

if (cmd === 'all') { for (const p of Object.keys(PARTS)) await make(p, []); catalog(); await sheets([]) }
else if (PARTS[cmd]) { await make(cmd, names); catalog() }
else if (cmd === 'catalog') catalog()
else if (cmd === 'sheets') await sheets(names)
else { console.error(`Unknown part "${cmd}". Use one of: ${Object.keys(PARTS).join(', ')}, catalog, sheets.`); process.exitCode = 1 }
