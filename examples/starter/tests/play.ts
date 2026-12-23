import { test } from 'geco/test'
test('the soup can be cooked', async (t, g) => {
  t.hero.hp = t.hero.maxHp = 1e4
  while (g.state.found < 5) { await t.goTo('pickup'); await t.wait(0.3) }
  await t.goTo('kettle'); t.look(g.find('kettle')); t.hold('interact'); await t.until(() => g.over, 20); t.expect(g.won, 'cooking the soup wins')
})
