import { test } from 'geco/test'
const skip = async (t: any, g: any) => { await t.until(() => !g.filming, 60); await t.wait(0.3) }
const strong = (t: any) => { t.hero.maxHp = 1e5; t.hero.hp = 1e5 }
const clear = async (t: any, g: any, tag: string, most = 120) => { const end = g.time + most; while (g.all(tag).length && g.time < end) { t.hero.hp = t.hero.maxHp; await t.fight(tag).catch(() => {}) } }
const light = async (t: any, g: any, id: string, gift: string) => { const b = g.all('beacon').find((x: any) => x.data.id === id); for (let i = 0; i < 4 && !g.state.lit[id]; i++) await t.use(b); await t.until(() => g.state.lit[id] && !g.filming, 40); await t.wait(0.5); await t.click(gift); await t.wait(0.5) }

test('the hearth starts the quest, and the forge sells', async (t, g) => {
  await skip(t, g); await t.use('brazier'); await t.wait(1); t.expect(g.state.started, 'started'); g.state.cinders = 60; t.use('brazier'); await t.wait(1.5); await t.shot('forge'); await t.click('Blade I'); await t.wait(0.5); t.equal(g.state.up.blade, 1); t.equal(g.state.cinders, 40); await t.click('Back')
})
test('mire: three lanterns wake its beacon', async (t, g) => {
  await skip(t, g); strong(t); g.state.started = true; t.hero.pos.set(54, g.groundAt(54, -34) + 0.1, -34); await t.wait(0.5)
  for (const l of g.all('lantern')) { t.log('lantern', l.data.i); await t.goTo(l); await t.use(l); await t.wait(1.2); await clear(t, g, 'woken', 40) }
  t.expect(g.state.ready.mire, 'ready'); await light(t, g, 'mire', 'Flamewake'); t.expect(g.state.lit.mire, 'lit')
})
test('cinderwood: the pack comes in three waves', async (t, g) => {
  await skip(t, g); strong(t); g.state.started = true; t.hero.pos.set(-70, g.groundAt(-70, -18) + 0.1, -18); await t.wait(1)
  const end = g.time + 150; while (!g.state.ready.cinder && g.time < end) { if (g.all('pack').length) await clear(t, g, 'pack', 30); await t.wait(0.5) }
  t.expect(g.state.ready.cinder, 'ready'); await light(t, g, 'cinder', 'Kindled Edge'); t.expect(g.state.lit.cinder, 'lit')
})
test('ridge: Ser Aldric falls', async (t, g) => {
  await skip(t, g); strong(t); g.state.started = true; await t.goTo([54, 50]); t.hero.pos.set(58, g.groundAt(58, 52) + 0.1, 52); await clear(t, g, 'knight', 150); t.expect(g.state.ready.ridge, 'ready'); await clear(t, g, 'brute', 60); t.log('at', t.hero.pos.toArray().map((v: number) => v.toFixed(1)).join()); await t.goTo([62, 52]); await light(t, g, 'ridge', 'Sunguard'); t.expect(g.state.lit.ridge, 'lit')
})
const crown = async (t: any, g: any) => { await skip(t, g); g.state.started = true; for (const i of ['mire', 'cinder', 'ridge']) { g.state.ready[i] = true; g.state.lit[i] = true }; t.hero.pos.set(0, 5.2, 90); await t.until(() => g.state.boss === 'on', 5); await t.until(() => !g.filming, 40); await t.wait(1) }
test('the guardian has three phases and can be beaten', async (t, g) => {
  await crown(t, g); strong(t); const end = g.time + 330; while (g.state.boss === 'on' && g.time < end) { t.hero.hp = t.hero.maxHp; await t.fight('boss').catch(() => {}) }
  t.equal(g.state.boss, 'dead'); await t.until(() => g.over, 60); t.expect(g.won, 'won'); await t.wait(5); await t.shot('won')
})
test('death at the guardian: try again starts his fight anew', async (t, g) => {
  await crown(t, g); g.all('boss')[0].hurt(300, {}); await t.wait(1); t.hero.hurt(1e5, {}); await t.until(() => g.over, 10); t.expect(!g.won); await t.wait(4); await t.shot('lost'); await t.click('Try again'); await t.wait(2)
  t.expect(t.hero.alive, 'alive'); t.equal(g.state.deaths, 1); const b = g.all('boss')[0]; t.expect(b.hp === b.maxHp || g.state.boss === 'on', 'boss anew'); t.equal(g.all('boss').length, 1); await t.shot('again'); t.hero.pos.set(0, 5.2, 91); await t.until(() => g.state.boss === 'on', 8); await t.until(() => !g.filming, 40); t.equal(g.state.boss, 'on')
})
test('relics and sparks', async (t, g) => {
  await skip(t, g); g.state.started = true; t.hero.safe = 1e9; for (const [x, z, name] of [[22, -52, "Keeper's Flask"], [-68, 66, 'Oathlight'], [84, 74, "Warden's Heart"]] as any) { t.hero.pos.set(x + 1.4, g.groundAt(x + 1.4, z) + 0.1, z); await t.wait(0.3); await t.use(g.all('chest').sort((a: any, b: any) => a.dist(t.hero) - b.dist(t.hero))[0]); await t.wait(1.5); await t.click(name); await t.wait(0.3) }
  t.equal(Object.keys(g.state.relics).length, 3); t.equal(t.hero.maxHp, 130); t.hero.pos.set(-12, g.groundAt(-12, -96) + 0.1, -96); await t.wait(1); t.equal(g.state.sparks.length, 1)
})

test('whole game on foot, from the hearth to the morning', async (t, g) => {
  await skip(t, g); strong(t); const S = g.state, go = async (p: any) => { for (let i = 0; i < 4; i++) { if (await t.goTo(p).then(() => true, () => false)) return; for (const e of g.near(t.hero, 14, 'enemy') as any[]) { t.hero.hp = t.hero.maxHp; await t.fight(e.tags.has('husk') ? 'husk' : 'enemy').catch(() => {}) } } }
  const fire = async (id: string) => { const b = g.all('brazier').find((x: any) => x.data.id === id); await go(b); await t.use(b).catch(() => {}); await t.wait(0.6); t.expect(S.fires[id], 'fire ' + id) }
  await fire('hearth'); await fire('village'); await t.shot('village')
  await fire('mire'); for (const l of g.all('lantern')) { await go(l); await t.use(l); await t.wait(1.2); await clear(t, g, 'woken', 90) } await t.shot('mire'); await light(t, g, 'mire', 'Flamewake'); await t.shot('mire lit')
  await fire('cinder'); await go([-72, -18]); const end = g.time + 200; while (!S.ready.cinder && g.time < end) { if (g.all('pack').length) await clear(t, g, 'pack', 60); await t.wait(0.5) } await light(t, g, 'cinder', 'Kindled Edge'); await t.shot('wood lit')
  await fire('ridge'); await go([54, 50]); await clear(t, g, 'knight', 200); await t.wait(1); await clear(t, g, 'brute', 1); await light(t, g, 'ridge', 'Sunguard'); await t.shot('ridge lit')
  await fire('gate'); await t.shot('gate'); await t.goTo([0, 90]).catch(() => {}); await t.until(() => S.boss === 'on', 20); await t.until(() => !g.filming, 40); await t.shot('boss')
  const stop = g.time + 330; while (S.boss === 'on' && g.time < stop) { t.hero.hp = t.hero.maxHp; await t.fight('boss').catch(() => {}) } await t.until(() => g.over, 60); t.expect(g.won, 'won'); t.log('time', Math.round(S.clock), 'cinders', S.cinders, 'freed', S.kills); await t.wait(5); await t.shot('won')
}, { limit: 100 })
test('continue from the title keeps what was done', async (t, g) => {
  await skip(t, g); g.state.started = true; g.state.ready.mire = true; g.state.lit.mire = true; g.state.cinders = 33; t.hero.pos.set(0, g.groundAt(0, -49.5) + 0.1, -49.5); await t.wait(0.4); await t.use('brazier'); await t.wait(1.5)
  const n = g.all('enemy').length; await t.start('title'); await t.wait(1); await t.shot('title'); await t.click('Continue'); await t.wait(2.5); t.equal(g.state.cinders, 33); t.expect(g.state.lit.mire && g.state.fires.village, 'fires'); t.near(t.hero.pos.z, -49, 4); t.equal(g.all('enemy').length, n); t.expect(!g.filming, 'no intro'); await t.shot('continued')
})
