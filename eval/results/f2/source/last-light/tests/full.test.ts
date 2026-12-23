import { test } from 'geco/test'

type T = any
/** Puts away whatever sheet is open. */
async function away(t: T) { for (let i = 0; i < 16; i++) { const b = [...document.querySelectorAll('button')].find((x) => /Put away|Read on/.test(x.textContent ?? '') && x.offsetParent); if (!b) return; await t.click(/Put away/.test(b.textContent!) ? 'Put away' : 'Read on'); await t.wait(0.4) } }
/** Uses a thing by its tag; things that are picked up in passing are gone by then. */
async function use(t: T, g: any, tag: string) { await away(t); if (!g.all(tag).length) return; try { await t.use(tag) } catch (e) { if (g.all(tag).length && /reach|way/.test(String(e))) throw e } await t.wait(0.3); await away(t) }
const go = async (t: T, g: any, c: number[]) => (await away(t), t.goTo(g.session.cell(c)))
const flash = (t: T, w: any, on: boolean) => { if (!!w.torch?.on !== on) t.press('light') }

/** From the bed to the lights coming on, on foot. */
async function toPower(t: T, g: any) {
  await t.wait(3); await use(t, g, 'torch'); await t.wait(1); t.expect(g.state.torch, 'has the torch')
  await use(t, g, 'fuse'); await t.wait(0.5); t.expect(g.state.fuse, 'has the fuse')
  await away(t); await t.goTo('locker'); t.press('interact'); await t.wait(24); t.expect(t.hero.hiding, 'in the locker'); t.press('interact'); await t.wait(1)
  await use(t, g, 'generator'); await t.wait(5); t.expect(g.state.power, 'the power is on')
}

test('the whole game on foot: power, three parts, fire, first light', async (t: T, g: any) => {
  t.hero.hp = 1e4; const s = g.state, w = g.session.w; await toPower(t, g)
  await use(t, g, 'gun'); t.expect(s.gun, 'gun')
  await use(t, g, 'accu'); t.expect(s.battery, 'battery'); await t.wait(1)
  await away(t); await t.goTo('safe'); t.press('interact'); await t.wait(0.6); await t.solve(); await t.wait(1); await use(t, g, 'key'); t.expect(s.key, 'key'); await t.wait(2); await use(t, g, 'phone')
  for (let i = 0; i < 5 && !s.breaker; i++) { await away(t); flash(t, w, false); await use(t, g, 'breaker'); await t.wait(1); t.log(`breaker, try ${i + 1}: torch ${w.torch.on}, moth ${g.all('moth').map((m: any) => m.data.mood + ' ' + Math.round(t.hero.dist(m)))}, harm ${Math.round(1e4 - t.hero.hp)}`) } t.expect(s.breaker, 'breaker')
  await go(t, g, [10, 5]); await t.wait(1); t.expect(s.yard, 'yard'); await use(t, g, 'fuel'); t.expect(s.fuel, 'fuel')
  for (let i = 0; i < 3; i++) await use(t, g, 'cab'); t.expect(s.fitKey && s.fitBattery && s.fitFuel, 'snowcat is ready')
  const ready = g.time; await use(t, g, 'paper_anders'); await t.wait(0.5); await away(t); await t.wait(0.5); t.expect(s.truth, 'knows what it is')
  await use(t, g, 'valve'); await use(t, g, 'hole'); await t.wait(2.5); t.expect(s.burn, 'burning'); const fire = g.time
  t.hold('sprint'); await go(t, g, [10, 5]); const harm = Math.round(1e4 - t.hero.hp), took = Math.round(g.time - fire); await use(t, g, 'drive'); t.release()
  t.log(`power to snowcat ready at ${Math.round(ready)} s, run ${took} s, harm ${harm}`)
  await t.until(() => g.over, 60); t.expect(g.won); t.expect(g.save.endings.first, 'first light is kept')
})

for (const [id, what] of [['headlights', 'drive'], ['company', 'lever'], ['last', 'hole']] as const) test(`ending: ${id}`, async (t: T, g: any) => {
  const s = g.state, J = (c: number[]) => t.hero.pos.copy(g.session.cell(c)); t.hero.hp = 1e4; await t.wait(1); J([2.4, 20.4]); await use(t, g, 'torch'); s.fuse = true; J([12.8, 20.9]); await use(t, g, 'generator'); await t.wait(4)
  for (const e of g.all('enemy')) e.remove(); Object.assign(s, { key: true, battery: true, fuel: true, truth: true }); J([25, 8.4]); await use(t, g, 'breaker'); J([10, 5]); await t.wait(1); for (let i = 0; i < 3; i++) await use(t, g, 'cab')
  if (what === 'lever') J([20.8, 3.8]); if (what === 'hole') { J([19.6, 2.4]); await use(t, g, 'valve') } await use(t, g, what); await t.until(() => g.over, 110); t.expect(g.won); t.expect(g.save.endings[id], id)
})

test('dying goes on from a checkpoint with everything kept', async (t: T, g: any) => {
  await toPower(t, g); await t.wait(12); g.state.bottles = 2; t.hero.safe = 0; t.hero.die({ amount: 0 }); await t.until(() => g.over, 10); await t.wait(4); await t.click('Try again'); await t.wait(2)
  t.expect(!g.over && t.hero.alive, 'alive again'); t.expect(g.state.power && g.session.w.torch, 'power and torch are kept'); t.expect(g.session.w.l.power > 0.4, 'the lamps burn')
})

/** Straight to the yard with the snowcat ready. */
async function toYard(t: T, g: any) {
  const s = g.state, J = (c: number[]) => t.hero.pos.copy(g.session.cell(c)); await t.wait(1); J([2.4, 20.4]); await use(t, g, 'torch'); s.fuse = true; J([12.8, 20.9]); await use(t, g, 'generator'); await t.wait(4)
  for (const e of g.all('enemy')) e.remove(); Object.assign(s, { key: true, battery: true, fuel: true, fitKey: true, fitBattery: true, fitFuel: true, truth: true }); J([25, 8.4]); await use(t, g, 'breaker'); J([10, 5]); await t.wait(2); return J
}
test('dying in the fire: the run begins again, with the clock full and one of everything', async (t: T, g: any) => {
  const J = await toYard(t, g); J([19.6, 2.4]); await use(t, g, 'valve'); await use(t, g, 'hole'); await t.wait(6); const n = g.all('still').length; t.expect(g.state.burn, 'burns')
  t.hero.safe = 0; t.hero.die({ amount: 0 }); await t.until(() => g.over, 10); await t.wait(4); await t.click('Try again'); await t.wait(2); t.expect(!g.over && t.hero.alive && g.state.burn, 'alive in the fire'); t.equal(g.all('still').length, n)
  t.hold('sprint'); await go(t, g, [10, 5]); await use(t, g, 'drive'); await t.until(() => g.over, 60); t.expect(g.won, 'still winnable')
})
test('another day: the title goes on where it was left, and the dead stay dead', async (t: T, g: any) => {
  const S = g.state; await t.wait(1); t.hero.pos.copy(g.session.cell([2.4, 20.4])); await use(t, g, 'torch'); S.fuse = true; t.hero.pos.copy(g.session.cell([12.8, 20.9])); await use(t, g, 'generator'); await t.wait(4)
  for (const e of [...g.all('still').slice(0, 5), ...g.all('moth')]) e.hurt(500, { from: t.hero }); await t.wait(5); g.checkpoint('Dead'); await t.wait(1); await t.start('title'); await t.wait(1); await t.click('Continue'); await t.wait(3); t.equal(g.all('still').length, 1); t.equal(g.all('moth').length, 0); g.state.dead = {}
  await toYard(t, g); g.state.bottles = 3; g.checkpoint('Test'); await t.wait(1); await t.start('title'); await t.wait(1); await t.shot('title with continue'); await t.click('Continue'); await t.wait(3)
  const s = g.state, w = g.session.w; t.expect(s.power && s.breaker && s.bottles === 3, 'state'); t.expect(w.torch && w.l.power > 0.4, 'torch and lamps'); t.expect(w.l.doors.filter((d: any) => d.locked).length <= 2, 'doors'); await use(t, g, 'drive'); await t.until(() => g.over, 60); t.expect(g.won)
})
test('radio, tape and cold store tell the truth', async (t: T, g: any) => {
  const J = await toYard(t, g), s = g.state; s.truth = false; J([18.4, 12.6]); const r = g.session.l.thing('radio_field', { near: t.hero.pos }); await t.goTo(r.front); t.look(r); await t.wait(0.2); t.look(r); t.hold('interact'); await t.wait(2.4); t.release(); await t.shot('radio'); await t.wait(24); t.expect(s.radio, 'radio')
  J([4.6, 11.2]); await use(t, g, 'tape'); await t.wait(1.5); await t.shot('tape'); J([9.5, 14.7]); await use(t, g, 'paper_tag'); await t.wait(1); t.expect(s.truth, 'truth'); await t.wait(3.5); await t.shot('cold store')
})
