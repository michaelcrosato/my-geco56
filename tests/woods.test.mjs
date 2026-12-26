import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import sharp from 'sharp'
import { play } from './harness.mjs'
import { worldNeeds } from '../tools/world-needs.mjs'

const catalog = Object.assign({}, ...fs.readdirSync('assets/catalog').map((f) => JSON.parse(fs.readFileSync('assets/catalog/' + f, 'utf8')).assets))
test('the list of what a real landscape needs is up to date, and all of it exists', () => {
  const now = JSON.parse(fs.readFileSync('engine/needs/world.json', 'utf8')); assert.deepEqual(now, worldNeeds(), 'run: node tools/world-needs.mjs')
  for (const [k, l] of Object.entries(now.words)) for (const n of l) assert.ok(catalog[n], `${k} asks for ${n}`)
})
test('trees: three levels, light enough, leaves that know they are leaves', () => {
  const trees = Object.entries(catalog).filter(([, m]) => /^models\/woods\//.test(m.f ?? '')); assert.ok(trees.length >= 39)
  for (const [n, m] of trees) { assert.ok(m.tris <= 9000, `${n} has ${m.tris} triangles`); assert.equal(m.lod?.length, 2, `${n} has no simpler versions`); for (const t of m.needs) assert.ok(catalog[t], `${n} needs ${t}`) }
})
test('a real forest stands, with trees one cannot walk through, and stays within its budget', async () => {
  const p = await play(`g.world({ biome: 'forest', style: 'real', seed: 'a' })`, { tool: { quality: 'high' } }); await p.run(0.4)
  const v = await p.eval((g) => { const w = g.land, near = w.plants.taken.filter((t) => t.tree && Math.hypot(t.x, t.z) < 60); let seen = 0; for (const { stand: { copies: C } } of w.plants.crowd.groups.values()) for (const c of C.choices) if (!c.shadow) C.grades[0].steps.forEach((s, v) => { for (const x of s) seen += (x?.tris ?? 0) * c.about[v] }); return { real: w.real, trees: near.length, solid: near.filter((t) => t.body).length, names: [...w.plants.crowd.groups.keys()], seen } })
  assert.deepEqual(await p.errors(true), []); await p.close(); assert.equal(v.real, true); assert.ok(v.trees > 40, `${v.trees} trees`); assert.equal(v.solid, v.trees); assert.ok(v.names.every((n) => /^real_/.test(n)), v.names.join()); assert.ok(v.seen > 1000 && v.seen < 350000, `${v.seen} triangles`)
})
test('places and roads', async () => {
  const p = await play(`const w = g.world({ biome: 'pinewood', style: 'real', seed: 'a', paths: false }); w.road([[0, -50], [2, 0], [0, 50]], { fence: true }); w.place('cabin', [20, 10]); w.place('camp', [-18, 10])`); await p.run(0.1)
  const v = await p.eval((g) => ({ marks: g.land.landmarks.map((l) => l.name), on: g.land.surface(2, 0), poles: g.entities.filter((e) => e.name === 'real_power_pole_2').length, flat: g.land.slope(20, 10) })); assert.deepEqual(await p.errors(true), []); await p.close()
  assert.deepEqual(v.marks.sort(), ['cabin', 'camp']); assert.equal(v.on, 'path'); assert.ok(v.poles >= 3, `${v.poles} poles`); assert.ok(v.flat < 0.05)
})
test('crowns that make way find their shaders there, far trees as well, which are flat pictures', async () => {
  const p = await play(`g.world({ biome: 'pinewood', style: 'real', size: 120, seed: 'a' }); g.camera.look([0, 40, -50], [0, 0, 10], 50)`); await p.run(1.5)
  const v = await p.eval(async (g) => { const C = g.land.plants.crowd; Object.assign(C.veil, { hides: () => 1, near: () => true }); await window.__geco.run(0.4); return { late: g.render.info.late, flat: Math.max(...[...C.groups.values()].map((q) => q.stand.aside[1]?.meshes[0].count ?? 0)) } })
  assert.ok(v.flat > 5, `${v.flat} flat pictures make way`); assert.deepEqual(v.late, []); assert.deepEqual(await p.errors(true), []); await p.close()
})
test('the same trees whatever the picture quality', async () => {
  const at = []; for (const quality of ['low', 'high']) { const p = await play(`g.world({ biome: 'snow', style: 'real', seed: 'a' })`, { tool: { quality } }); at.push(await p.eval((g) => g.land.plants.taken.filter((t) => t.body).map((t) => [t.x, t.z, t.r].join()).join(' '))); await p.close() } assert.ok(at[0].length > 1000); assert.equal(at[0], at[1])
})
test('mistakes: a biome without a real version, and scanned people in a painted wood', async () => {
  const p = await play(`g.world({ biome: 'moon', style: 'real' })`), e = (await p.errors()).join(); await p.close(); assert.match(e, /no 'real' moon/); assert.match(e, /pinewood/)
  const q = await play(`g.world({ biome: 'forest' }); g.character('real_gaunt', { pos: [0, 9] })`, { config: "look: 'horror'" }); await q.run(1); const w = (await q.errors(true)).join(); await q.close(); assert.match(w, /photo-scanned/)
})
test('leaves, far trees and scanned ground are really drawn, and night is never black', async () => {
  const p = await play(`g.world({ biome: 'pinewood', style: 'real', seed: 'a', time: 'night', weather: 'clear' }); g.character('real_casual_m', { pos: [0, 0], control: true, camera: 'first' })`, { sees: true, page: { width: 320, height: 180 } }); await p.run(0.3); const s = await sharp(await p.page.screenshot()).stats(), e = await p.errors(); await p.close()
  assert.deepEqual(e, []); const mean = s.channels.slice(0, 3).map((c) => c.mean); assert.ok(Math.max(...mean) > 14, `too dark: ${mean.map(Math.round)}`)
})
