import { test } from 'geco/test'

// The computer goes from bowl to bowl by hook, rests first so that its ladle glows, and beats whoever stands there. The Lid opens only to the hook.
test('four hearths wake the mountain', async (t, g) => {
  const s = g.state, hearth = async (name: string) => { await t.use(name); await t.wait(2.4); await t.click('Back'); await t.wait(0.4) }
  await hearth('First Cup'); t.equal(s.lit, 1); t.expect(s.embers > 20, 'embers in the ladle')
  for (const name of ['Bitter Leaf', 'Long Steep']) { await t.goTo(name); while (g.near(t.hero, 14, 'enemy').length) t.expect(await t.fight('enemy'), 'the hero lives'); await hearth(name) }
  t.hero.hp = t.hero.maxHp = 600; await t.goTo(s.lid, { near: 8 }); t.expect(await t.fight(s.lid, { timeout: 150 }), 'the Lid is open'); await t.use('hearth'); await t.until(() => g.won, 30)
}, { limit: 200 })
