import test from './part.mjs'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { play } from './harness.mjs'
const cat = JSON.parse(fs.readFileSync(new URL('../assets/catalog/characters-real.json', import.meta.url))), sounds = JSON.parse(fs.readFileSync(new URL('../assets/catalog/audio.json', import.meta.url))), old = JSON.parse(fs.readFileSync(new URL('../assets/catalog/characters.json', import.meta.url)))
const who = Object.keys(cat.assets).filter((k) => k.startsWith('model:')).map((k) => k.slice(6)), DREAD = who.filter((n) => /monster/.test(cat.assets['model:' + n].tags))

test('realistic people and creatures keep to their budget and to names of their own', () => {
  assert.ok(who.length - DREAD.length >= 12 && DREAD.length >= 8, `${who}`)
  for (const n of who) {
    const m = cat.assets['model:' + n]; assert.ok(!old.assets['model:' + n], `${n} is taken`); assert.equal(m.rig, 'universal'); assert.equal(m.style, 'real'); const two = m.twin ? 1.12 : 1; assert.ok(m.tris <= 17000 * two && m.lods[1] <= 5100 * two && m.lods[2] <= 1330 * two, `${n}: ${m.lods}`); assert.ok(m.falls?.length > 1 && m.falls.every((f) => m.needs.includes('clip:universal/' + f)), `${n} falls in more than one way`)
    let kb = m.b / 1024; for (const k of m.needs) { const a = cat.assets[k] ?? old.assets[k] ?? sounds.assets[k]; assert.ok(a && fs.existsSync(new URL('../assets/' + a.f, import.meta.url)), `${n} needs ${k}`); if (k.startsWith('texture:')) kb += a.b / 1024 } assert.ok(kb < 1250, `${n} weighs ${kb | 0} KB`)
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
  const s = await play(`g.plane({ size: [200, 0, 200], mat: 'olive' }); const hero = g.character('real_survivor_f', { pos: [0, 0], control: true, hp: 100, hold: 'pistol_1' }); for (const [i, n] of ['real_crawler', 'real_gaunt', 'real_brute', 'real_stilt', 'real_pall', 'real_yoke'].entries()) g.character(n, { pos: [i * 2.4 - 6, 7], hp: 30, tag: 'enemy', team: 'foe', brain: { kind: 'melee', damage: 9, sight: 30 } }); hero.on('hurt', () => { g.state.hurt = (g.state.hurt ?? 0) + 1 })`)
  await s.run(6); assert.ok(await s.eval((g) => g.state.hurt > 0), 'nobody was hurt'); assert.ok(await s.eval((g) => ['idle', 'walk', 'run', 'attack', 'scream', 'listen'].every((m) => g.all('enemy').every((e) => e.can(m)))))
  await s.eval((g) => { for (const e of g.all('enemy')) e.hurt(500) }); await s.run(1); assert.equal(await s.eval((g) => g.all('enemy').length), 0); assert.deepEqual(await s.errors(), []); await s.close()
})
test('the chase of the horror page works: it listens, screams when somebody comes near, then hunts', async () => {
  const page = fs.readFileSync(new URL('../docs/horror.md', import.meta.url), 'utf8'), [, rest, then] = /A chase you stage: `([^`]+)`, then `([^`]+)`/.exec(page)
  const s = await play(`g.plane({ size: [200, 0, 200], mat: 'olive' }); const hero = g.character('real_guard_m', { pos: [0, 0], control: true, hp: 100 }), it = g.character('real_screamer', { pos: [0, 18], hp: 60, team: 'foe', tag: 'enemy', speed: 4.6 }); ${rest}
    let seen = false; g.update(async () => { if (seen || hero.dist(it) > 9) return; seen = true; it.look(hero); ${then} }); g.state.it = () => it`)
  await s.run(1); const z = await s.eval((g) => g.state.it().pos.z); assert.ok(z > 17); await s.eval((g) => { g.player.entity.pos.z = 11 }); await s.run(7); assert.ok(await s.eval((g) => g.player.entity.hp < 100), 'it never struck'); assert.deepEqual(await s.errors(), []); await s.close()
})
test('those who are taller than a door stoop and go through', async () => { const s = await play(`const l = g.level('#####\\n#A.B#\\n##+##\\n#...#\\n#.C.#\\n#####', { style: 'asylum', legend: { A: 'mark', B: 'mark', C: 'mark' } }); const e = g.character('real_gaunt', { pos: l.find('A')[0], hp: 50 }); g.state.e = e; void e.goTo(l.find('C')[0]).then((ok: boolean) => { g.state.ok = ok })`); await s.run(14); const r = await s.eval((g) => [g.state.ok, g.state.e.pos.toArray().map((x) => +x.toFixed(1)), g.state.e.height]); assert.equal(r[0], true, JSON.stringify(r)); assert.deepEqual(await s.errors(), []); await s.close() })
test('their feet stay where they step, slowly and fast, and they turn by stepping', async () => {
  const s = await play(`g.plane({ size: [200, 0, 200], mat: 'olive' }); g.state.make = (n: any, x: number) => { const c = g.character(n, { pos: [x, 0], hp: 100, tag: 'one' }) as any; c.yaw = 0; return c }`, { config: `assets: ['real_*']` })
  const slid = await s.eval(async (g, who) => {
    const out = {}; for (const n of who) for (const [k, v] of [['walk', 1], ['fast', 0.45]]) {
      const c = g.state.make(n, 0); let on = true; const h = g.update(() => { if (on) c.move({ x: 0, z: v }, k === 'fast') }); g.camera.look([3, 1.5, 3], [0, 1, 3]); await __geco.run(1.2); const T = { ball_l: [], ball_r: [] }
      for (let i = 0; i < 60; i++) { g.camera.look([3, 1.5, c.pos.z], [0, 1, c.pos.z]); await __geco.run(1 / 60); for (const b in T) { const o = c.model.getObjectByName(b); o.updateWorldMatrix(true, false); T[b].push([o.matrixWorld.elements[13], o.matrixWorld.elements[14]]) } }
      const slip = Object.values(T).map((t) => { const low = Math.min(...t.map((p) => p[0])), v = []; for (let i = 1; i < t.length; i++) if (t[i][0] < low + 0.025 && t[i - 1][0] < low + 0.025) v.push(Math.abs(t[i][1] - t[i - 1][1]) * 60); v.sort((a, b) => a - b); return v[v.length >> 1] ?? 0 }); if (Math.max(...slip) > 0.35) out[`${n} ${k}`] = slip.map((x) => +x.toFixed(2)); on = false; c.remove(); void h
    } return out
  }, DREAD.filter((n) => !/mannequin|brute/.test(n)))
  assert.deepEqual(slid, {}); assert.deepEqual(await s.errors(), []); await s.close()
})
test('those on all fours are hit and fall on all fours; two bodies move on one pair of legs whoever came first', async () => {
  const s = await play(`g.plane({ size: [200, 0, 200], mat: 'olive' }); g.camera.look([0, 2, -8], [0, 1, 0]); g.character('real_guard_m', { pos: [-3, 0] }); for (const [i, n] of ['real_crawler', 'real_hound', 'real_stilt'].entries()) g.character(n, { pos: [i * 2 - 1, 0], hp: 100, tag: 'low' }); g.state.y = g.character('real_yoke', { pos: [5, 0], rot: 1, hp: 100 }); g.state.low = g.all('low')`)
  await s.run(0.6); const y = (n) => s.eval((g, n) => { const o = g.state.y.model.getObjectByName(n); o.updateWorldMatrix(true, false); return o.matrixWorld.elements[13] }, n); for (const k of ['l', 'r']) assert.ok(await y('twin_hand_' + k) < await y('twin_upperarm_' + k), 'an arm of the second body stands in the air')
  const top = () => s.eval((g) => g.state.low.map((c) => { const o = c.model.getObjectByName('head'); o.updateWorldMatrix(true, false); return +(o.matrixWorld.elements[13] / c.height).toFixed(2) }))
  await s.eval((g) => { for (const c of g.state.low) c.hurt(10) }); let most = 0; for (let i = 0; i < 5; i++) { await s.run(0.1); most = Math.max(most, ...await top()) } assert.ok(most < 1.15, `hit, one of them stands up like a person: head at ${most} of its height`)
  await s.eval((g) => { for (const c of g.state.low) c.hurt(500, { dir: { x: 0, y: 0, z: -1 } }) }); await s.run(2.2); for (const h of await top()) assert.ok(h < 0.5, `dead, but its head is at ${h}`); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('it.statue() comes only while nobody looks; a pose by name holds; it.cling() hunts under the ceiling and drops', async () => {
  const s = await play(`g.box({ pos: [0, -0.5, 0], size: [40, 1, 40] }); g.box({ pos: [0, 3, 0], size: [40, 0.4, 40] }); const h = g.character('real_engineer_m', { pos: [0, 0], control: true, camera: 'first', hp: 1000 }); g.state.h = h; g.state.yaw = 0; g.update(() => { g.player.input.yaw = g.state.yaw }); g.state.a = g.character('real_frozen', { pos: [0, 9] }).statue(); g.state.b = g.character('real_mannequin', { pos: [3, 9], rot: 1 }); g.state.b.rest = 'freeze_4'; g.state.c = g.character('real_crawler', { pos: [-6, 4], hp: 50 }).cling()`)
  const z = () => s.eval((g) => g.state.a.pos.z); await s.run(2); assert.ok(await z() > 8.9, 'it moved while the player looked'); assert.ok(await s.eval((g) => g.state.a.rest.startsWith('freeze_') && g.state.b.anim.base[0].clip.name.endsWith('freeze_4') && g.state.b.anim.actions.length === 0 && g.state.c.clinging))
  await s.eval((g) => { g.state.yaw = Math.PI }); await s.run(1.5); assert.ok(await z() < 6, `it did not come: ${await z()}`); await s.run(2.5); assert.ok(await s.eval((g) => g.state.h.hp < 1000), 'it never reached the player'); await s.eval((g) => { g.state.c.cling(false) }); await s.run(1.5); assert.equal(await s.eval((g) => g.state.c.nerves.clung), 0); assert.deepEqual(await s.errors(), []); await s.close()
})
test('who is shot from the front goes down backwards, who is shot from behind forwards, and no two in a row alike', async () => {
  const s = await play(`g.plane({ size: 80 }); g.camera.look([0, 6, -10], [0, 0, 0]); const h = g.character('real_guard_m', { pos: [0, 0], control: true, hp: 100 }); g.state.go = (yaw: number, n: number) => { const c = g.character('real_gaunt', { pos: [n * 2, 5], hp: 50, team: 'foe', tag: 'foe' }) as any; c.yaw = yaw; g.after(0.3, () => g.shoot({ from: h, at: c, damage: 90, speed: Infinity })); return c }; g.state.f = [Math.PI, Math.PI, Math.PI].map((y, i) => g.state.go(y, i - 1)); g.state.b = [0, 0].map((y, i) => g.state.go(y, i * 2 + 2))`)
  await s.run(3.5); const names = (k) => s.eval((g, k) => g.state[k].map((c) => c.alive ? 'alive' : c.anim.actions.at(-1)?.clip.name.split('/')[1]), k), f = await names('f'), b = await names('b')
  assert.ok(f.every((n) => ['fall_back', 'fall_side', 'fall_sit'].includes(n)), `${f}`); assert.ok(b.every((n) => ['fall_face', 'fall_knees', 'fall_heap', 'fall_side'].includes(n)), `${b}`); assert.notEqual(f[0], f[1]); assert.notEqual(f[1], f[2])
  const high = await s.eval((g) => { g.camera.look([0, 5, -3], [0, 0, 5]); __geco.draw(); __geco.draw(); return g.state.f.map((c) => { const o = c.model.getObjectByName('spine_03'); o.updateWorldMatrix(true, false); return +o.matrixWorld.elements[13].toFixed(2) }) }); assert.ok(high.every((y) => y < 0.3), `the chest of a dead one hangs at ${high}`); assert.deepEqual(await s.errors(), []); await s.close()
})
test('one shot person brings along every sound and move that a death needs', async () => { const s = await play(`g.plane({ size: 40 }); const c = g.character('real_doctor_f', { pos: [0, 4], hp: 30, team: 'x' }); g.after(0.3, () => c.hurt(5)); g.after(1, () => c.hurt(90))`); await s.run(4); assert.deepEqual(await s.errors(true), []); await s.close() })
