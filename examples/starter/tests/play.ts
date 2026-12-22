import { test } from 'geco/test'
test('the beacon can be lit', async (t, g) => {
  t.hero.hp = t.hero.maxHp = 1e4
  while (g.state.embers < 5) { await t.goTo('pickup'); await t.wait(0.3) }
  await t.goTo('beacon'); t.look(g.find('beacon')); t.hold('interact'); await t.until(() => g.over, 20); t.expect(g.won, 'lighting the beacon wins')
})
