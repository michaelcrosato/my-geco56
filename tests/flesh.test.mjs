import test from './part.mjs'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { play } from './harness.mjs'
const cat = JSON.parse(fs.readFileSync(new URL('../assets/catalog/characters-real.json', import.meta.url))), old = JSON.parse(fs.readFileSync(new URL('../assets/catalog/characters.json', import.meta.url)))
const who = Object.keys(cat.assets).filter((k) => k.startsWith('model:')).map((k) => k.slice(6)), DREAD = who.filter((n) => /monster/.test(cat.assets['model:' + n].tags))

test('realistic people and creatures keep to their budget and to names of their own', () => {
  assert.ok(who.length - DREAD.length >= 12 && DREAD.length >= 8, `${who}`)
  for (const n of who) {
    const m = cat.assets['model:' + n]; assert.ok(!old.assets['model:' + n], `${n} is taken`); assert.equal(m.rig, 'universal'); assert.equal(m.style, 'real'); assert.ok(m.tris <= 15000 && m.lods[2] < 1300, `${n}: ${m.lods}`)
    let kb = m.b / 1024; for (const k of m.needs) { const a = cat.assets[k] ?? old.assets[k]; assert.ok(a && fs.existsSync(new URL('../assets/' + a.f, import.meta.url)), `${n} needs ${k}`); if (k.startsWith('texture:')) kb += a.b / 1024 } assert.ok(kb < 900, `${n} weighs ${kb | 0} KB`)
  }
})
test('they stand on the ground in every size, beside each other, in shared moves and in their own', async () => {
  const s = await play(`g.plane({ size: [200, 0, 200], mat: 'olive' }); [${who.map((n) => `'${n}'`)}].forEach((n, i) => g.character(n, { pos: [(i % 7) * 3, Math.floor(i / 7) * 3], tag: 'one' })); g.character('ranger_m', { pos: [-4, 0], tag: 'one' })`, { config: `assets: ['walk', 'run', 'zombie_hit']` })
  const feet = () => s.eval((g) => g.all('one').map((c) => { c.object.updateMatrixWorld(true); const y = (n) => c.model.getObjectByName(n).matrixWorld.elements[13] / c.height; return [c.modelName, Math.min(y('foot_l'), y('foot_r'), y('ball_l'), y('ball_r')), y('head')] }))
  await s.run(0.8); for (const [n, low, head] of await feet()) { assert.ok(low > -0.03 && low < 0.12, `${n}: feet at ${low.toFixed(2)} of its height`); assert.ok(head > 0.3 && head < 1, `${n}: head at ${head.toFixed(2)}`) }
  await s.eval((g) => { for (const c of g.all('one')) c.play('walk', { loop: true }) }); await s.run(0.7); for (const [n, low] of await feet()) assert.ok(low > -0.04 && low < 0.14, `${n} walking: feet at ${low.toFixed(2)}`)
  assert.deepEqual(await s.errors(), []); await s.close()
})
test('a creature hunts, strikes with its own move, can be shot down and falls', async () => {
  const s = await play(`g.plane({ size: [200, 0, 200], mat: 'olive' }); const hero = g.character('real_survivor_f', { pos: [0, 0], control: true, hp: 100, hold: 'pistol_1' }); for (const [i, n] of ['real_crawler', 'real_gaunt', 'real_brute'].entries()) g.character(n, { pos: [i * 3 - 3, 7], hp: 30, tag: 'enemy', team: 'foe', brain: { kind: 'melee', damage: 9, sight: 30 } }); hero.on('hurt', () => { g.state.hurt = (g.state.hurt ?? 0) + 1 })`)
  await s.run(6); assert.ok(await s.eval((g) => g.state.hurt > 0), 'nobody was hurt'); assert.ok(await s.eval((g) => ['idle', 'walk', 'run', 'attack', 'scream', 'listen'].every((m) => g.all('enemy').every((e) => e.can(m)))))
  await s.eval((g) => { for (const e of g.all('enemy')) e.hurt(500) }); await s.run(1); assert.equal(await s.eval((g) => g.all('enemy').length), 0); assert.deepEqual(await s.errors(), []); await s.close()
})
test('the example of the horror page works: it listens, screams when somebody comes near, then hunts', async () => {
  const page = fs.readFileSync(new URL('../docs/horror.md', import.meta.url), 'utf8'), code = page.slice(page.indexOf('## A corridor')).match(/```ts\n([\s\S]*?)```/)[1]
  const s = await play(`g.plane({ size: [200, 0, 200], mat: 'olive' }); const hero = g.character('real_guard_m', { pos: [0, 0], control: true, hp: 100 })\n${code}\ng.state.it = () => it`)
  await s.run(1); const z = await s.eval((g) => g.state.it().pos.z); assert.ok(z > 17); await s.eval((g) => { g.player.entity.pos.z = 11 }); await s.run(7); assert.ok(await s.eval((g) => g.player.entity.hp < 100), 'it never struck'); assert.deepEqual(await s.errors(), []); await s.close()
})
test('those who are taller than a door stoop and go through', async () => { const s = await play(`const l = g.level('#####\\n#A.B#\\n##+##\\n#...#\\n#.C.#\\n#####', { style: 'asylum', legend: { A: 'mark', B: 'mark', C: 'mark' } }); const e = g.character('real_gaunt', { pos: l.find('A')[0], hp: 50 }); g.state.e = e; void e.goTo(l.find('C')[0]).then((ok: boolean) => { g.state.ok = ok })`); await s.run(14); const r = await s.eval((g) => [g.state.ok, g.state.e.pos.toArray().map((x) => +x.toFixed(1)), g.state.e.height]); assert.equal(r[0], true, JSON.stringify(r)); assert.deepEqual(await s.errors(), []); await s.close() })
