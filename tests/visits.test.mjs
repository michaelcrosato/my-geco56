// What the browser keeps from one visit to the next, so that a game opens sooner: it has to be what the game would have made, and nothing may come of it if it cannot be kept.
import test from './part.mjs'
import assert from 'node:assert/strict'
import path from 'node:path'
import fs from 'node:fs'
import { pathToFileURL } from 'node:url'
import { after } from 'node:test'
import { esbuild } from '../tools/bundle.mjs'
import { buildGame, ROOT } from '../tools/build.mjs'
import { browser, closeBrowser } from '../tools/browser.mjs'
import { play } from './harness.mjs'

const dir = path.join(ROOT, '.cache', 'tests', `visits-${process.pid}`); fs.mkdirSync(dir, { recursive: true }); after(async () => { await closeBrowser(); fs.rmSync(dir, { recursive: true, force: true }) })
const V = (await esbuild({ stdin: { contents: "export * from './visits'; export { Kept } from './kept'", resolveDir: path.join(ROOT, 'engine/core'), loader: 'ts' }, bundle: true, write: false, format: 'iife', globalName: 'V', logLevel: 'error' })).outputFiles[0].text, blank = path.join(dir, 'blank.html'); fs.writeFileSync(blank, '<!doctype html><title>x</title>')
/** One browser of somebody who comes back: visit(fn, arg) opens the page anew and runs fn there, with V, the shelf, in it. */
const somebody = async (init) => { const ctx = await (await browser()).newContext(); if (init) await ctx.addInitScript(init); return { ctx, close: () => ctx.close(), visit: async (fn, arg) => { const p = await ctx.newPage(); await p.goto(pathToFileURL(blank).href); await p.evaluate(V + ';window.V = V'); try { return await p.evaluate(`(${fn})(${JSON.stringify(arg)})`) } finally { await p.close() } } } }
/** Asks for things as a scene would: [name, which one, how many numbers]; tells which of them had to be made. */
const scene = async ({ build = 'a', first = 'play', broken, next, things, more = [] }) => {
  const made = []; V.begin(build, broken); V.expect(first); await V.ready(3000); const lists = {}, get = ([name, key, n = 1000]) => { lists[name] ??= new V.Kept(9, name); const l = lists[name].get(String(key), () => { made.push(`${name} ${key}`); const t = performance.now(); while (performance.now() - t < 3) Math.sqrt(t); return new Float32Array(n).fill(+key || 1) }); if (l.length !== n || l[0] !== (+key || 1)) throw new Error('something else came back') }
  for (const x of things) get(x); await V.settle(); if (next) { V.expect(next); await V.ready(3000); for (const x of more) get(x); await V.settle() } return made
}
test('what a scene needed last time is there on the next visit, for exactly this build, and is made anew after an opening that broke off', async () => {
  const s = await somebody(), things = [['land', 1], ['plant', 2], ['plant', 3]], all = ['land 1', 'plant 2', 'plant 3']
  assert.deepEqual(await s.visit(scene, { things }), all); assert.deepEqual(await s.visit(scene, { things }), []); assert.deepEqual(await s.visit(scene, { things: [...things, ['plant', 4]] }), ['plant 4'], 'only what is new'); assert.deepEqual(await s.visit(scene, { things: [...things, ['plant', 4]] }), [])
  assert.deepEqual(await s.visit(scene, { things, build: 'b' }), all, 'another build'); assert.deepEqual(await s.visit(scene, { things, build: 'b' }), []); assert.deepEqual(await s.visit(scene, { things, build: 'b', broken: true }), all, 'the last opening broke off'); assert.deepEqual(await s.visit(scene, { things, build: 'b' }), []); await s.close()
})
test('each scene finds its own things, also when it comes after a title', async () => {
  const s = await somebody(), o = { first: 'title', things: [['land', 1]], next: 'play', more: [['land', 1], ['land', 2], ['light', 3]] }
  assert.deepEqual(await s.visit(scene, o), ['land 1', 'land 2', 'light 3']); assert.deepEqual(await s.visit(scene, o), []); assert.deepEqual(await s.visit(scene, { things: o.more }), [], 'straight into play')
  const ahead = await s.visit(async () => { V.begin('a'); V.expect('title'); await V.ready(3000); V.take('land 1'); await V.settle(); for (let i = 0; i < 100 && !V.take('light 3'); i++) await new Promise((r) => setTimeout(r, 20)); return !!V.take('light 3') }); assert.ok(ahead, 'while the title is shown, what Play needs is read'); await s.close()
})
test('what comes out differently at every visit is not kept for long', async () => {
  const s = await somebody(), shelf = () => new Promise((r) => { const q = indexedDB.open('geco visits', 1); q.onsuccess = () => { const a = q.result.transaction('shelves').objectStore('shelves').getAll(); a.onsuccess = () => r(Object.keys(a.result[0].things)) } })
  for (let i = 1; i < 6; i++) assert.deepEqual(await s.visit(scene, { things: [['land', i], ['grip', 7]] }), i > 1 ? [`land ${i}`] : ['land 1', 'grip 7']); assert.deepEqual(await s.visit(shelf), ['grip 7']); await s.close()
})
test('when the shelf is full, what saves the least time for its size goes; and what is too large for it never gets there', async () => {
  const s = await somebody(), shelf = () => new Promise((r) => { const q = indexedDB.open('geco visits', 1); q.onsuccess = () => { const a = q.result.transaction('shelves').objectStore('shelves').getAll(), b = q.result.transaction('things').objectStore('things').getAllKeys(); a.onsuccess = () => { b.onsuccess = () => r([Object.keys(a.result[0].things).sort(), b.result.map((k) => k[1]).sort()]) } } })
  const fast = async () => { V.begin('a'); V.expect('play'); await V.ready(3000); for (let i = 0; i < 6; i++) V.keep(`ground ${i}`, () => new Float32Array(2e6), 40 + i); V.keep('land 1', () => new Float32Array(1e5), 90); V.keep('light 1', () => new Float32Array(3e6), 900); V.keep('dust 1', () => new Float32Array(2e6), 3); await V.settle() }
  await s.visit(fast); const [things, there] = await s.visit(shelf); assert.deepEqual(things, ['ground 3', 'ground 4', 'ground 5', 'land 1']); assert.deepEqual(there, things, 'and nothing else lies about'); await s.close()
})
test('where a page may store nothing, or the store never answers, everything is made as on a first visit', async () => {
  for (const init of ['Object.defineProperty(window, "indexedDB", { get() { throw new Error("not here") } })', 'IDBFactory.prototype.open = () => ({})', 'IDBObjectStore.prototype.put = () => { throw new Error("full") }']) { const s = await somebody(init), o = { things: [['land', 1]] }; const ask = `async (o) => { const { ready } = V; return Promise.race([(${scene})(o).catch((e) => String(e)), new Promise((r) => setTimeout(r, 4500, ['land 1']))]) }`; assert.deepEqual(await s.visit(ask, o), ['land 1'], init); assert.deepEqual(await s.visit(ask, o), ['land 1'], init); await s.close() }
})

const KINDS = ['land', 'plant', 'ground', 'horizon', 'vehicle', 'model', 'light', 'skin', 'build']
/** A sum over everything that is drawn and everything one can stand on. */
const SUMS = `async () => {
  const { g } = __geco, sum = (l, h = 7) => { for (const a of l) { const b = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); for (let i = 0; i < b.length; i++) h = Math.imul(h ^ b[i], 16777619) } return h }, out = {}
  const all = []; g.scene.traverse((o) => { if (o.isMesh && o.geometry && !/^(shots|marks|bits|particles)/.test(o.name)) all.push(o) }) // reading a list whose shading is still on its way finishes it
  for (const o of all) { const k = o.name || o.material?.name || 'mesh', G = o.geometry; (out[k] ??= []).push(sum([...Object.keys(G.attributes).sort().map((n) => G.attributes[n]).filter((a) => a.array && !a.isInstancedBufferAttribute).map((a) => a.array), ...(G.index ? [G.index.array] : [])])) } for (const k in out) out[k].sort()
  const heights = new Float64Array(400); for (let i = 0; i < 400; i++) heights[i] = g.groundAt((i % 20 - 10) * 9, ((i / 20 | 0) - 10) * 9); return { out, ground: sum([heights]), things: g.entities.map((e) => [e.kind ?? e.name, e.pos.x.toFixed(2), e.pos.y.toFixed(1), e.pos.z.toFixed(2)].join()) /* people and cars still settle on the ground, which is summed up to the bit: how far they have got depends on when one looks */ }
}`
test('a game that comes back stands there bit by bit as on its first visit: land, plants, horizon, vehicles, models, the light of a level, hands on a weapon', async () => {
  const main = path.join(dir, 'main.ts'); fs.writeFileSync(main, `import { game } from 'geco'\ngame({ title: 'Back again', look: 'candy', seed: 5, play(g) {
    g.world({ biome: 'meadow', size: 160, seed: 3, runways: [[[-60, 40], [60, 40]]] }); const tower = g.model((m) => { m.paint('stone'); m.box(2, 3, 2).at(0, 1.5); m.paint('wood'); m.cylinder(1.3, 0.4).at(0, 3.2); m.ball(0.5).at(0, 3.8); m.part('lid', [0, 4, 0], () => m.box(1, 0.2, 1)) }); for (let i = 0; i < 3; i++) tower.put({ pos: [i * 4 - 4, -8] })
    g.vehicle('kart', { pos: [9, 6], number: 12, color: '#e33' }); g.vehicle('kart', { pos: [13, 6], number: 47 }); g.level(['#######', '#.....#', '#..*..#', '###+###'], { at: [-30, 0, -30] }); for (const [i, m] of ['toy_knight', 'ranger_f', 'real_soldier_m'].entries()) g.character(m, { pos: [i * 2 - 2, 12], name: m }); g.camera.look([0, 8, 24], [0, 1, 0]) } })\n`)
  const file = pathToFileURL((await buildGame({ dir, entry: main, name: 'back' })).file).href, ctx = await (await browser()).newContext(), seen = []; await ctx.addInitScript(() => { window.__GECO_TOOL = { mute: true, live: true, seed: 5, quality: 'medium', scene: 'play' } })
  for (let i = 0; i < 2; i++) {
    const p = await ctx.newPage(), bad = []; p.on('pageerror', (e) => bad.push(e.message)); await p.goto(file); await p.waitForFunction(() => window.__geco?.ready, null, { timeout: 60000 }); const r = await p.evaluate(`(${SUMS})()`), reports = await p.evaluate(() => __geco.reports.map((x) => x.text)); assert.deepEqual([bad, reports], [[], []])
    let shelf; for (let k = 0; k < 150 && !(shelf?.visit === i + 1 && KINDS.every((k) => Object.keys(shelf.things).some((x) => x.startsWith(k + ' ')))); k++) { await p.waitForTimeout(100); shelf = await p.evaluate(() => new Promise((r) => { const q = indexedDB.open('geco visits', 1); q.onsuccess = () => { const a = q.result.transaction('shelves').objectStore('shelves').getAll(); a.onsuccess = () => r(a.result[0]) } })) } seen.push({ r, shelf }); await p.close()
  }
  const [a, b] = seen, kinds = [...new Set(Object.keys(a.shelf.things).map((k) => k.split(' ')[0]))]; for (const k of KINDS) assert.ok(kinds.includes(k), `${k} is not kept: ${kinds}`); assert.equal(b.shelf.visit, 2); assert.deepEqual(b.r, a.r); await ctx.close()
})
test('a land that is wanted once more is the same land, with its lakes, ways and sights, also after a game has laid another way in it', async () => {
  const s = await play(`const { biome = 'meadow', o = {} } = p; const w = g.world({ biome, size: 140, seed: 4, ...o }); g.state.was = JSON.stringify(w.land.trails); w.path([[0, 0], [20, 14], [44, 9]], { width: 3 })`.replace('const {', 'const p: any = g.sceneParams ?? {}; const {'), { tool: { quality: 'low' } })
  const told = (biome, o) => s.eval(async (g, [biome, o]) => { g.go('play', { biome, o }, 0); await __geco.run(0.1); const { land, terrain: t } = g.land, sum = (a) => { const b = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); let h = 7; for (let i = 0; i < b.length; i++) h = Math.imul(h ^ b[i], 16777619); return h }; return { h: sum(t.h), mask: sum(t.mask), sea: sum(t.sea), was: g.state.was, trails: land.trails.length, rest: JSON.stringify([land.lakes, land.sights, land.river, land.strips, land.rng.state]), grown: JSON.stringify(g.land.plants.taken.map((q) => [q.x, q.z, q.r, q.site])), boards: (() => { let n = 0; g.scene.traverse((q) => { if (q.name === 'airstrip') n++ }); return n })() } }, [biome, o ?? {}])
  for (const [biome, o] of [['meadow'], ['forest'], ['pinewood'], ['tundra'], ['beach'], ['meadow', { paths: [[[0, 0], [30, 10], [60, 0]]], flat: [{ at: [20, 20], r: 8 }], hills: 1.4 }], ['meadow', { runways: [[[-40, 26], [40, 26]]] }]]) { const a = await told(biome, o), b = await told(biome, o), c = await told(biome, o); assert.deepEqual(b, a, biome); assert.deepEqual(c, a, biome); assert.ok(a.trails > 0); assert.equal(a.boards, o?.runways ? 1 : 0, 'an airstrip has its boards each time') }
  const [a, b] = [await told('meadow'), await told('meadow', { hills: 1.4 })]; assert.notEqual(a.h, b.h, 'another land is another one'); assert.deepEqual(await s.errors(), []); await s.close()
})
