import { test } from 'geco/test'
test('all three errands can be done, one after the other, and then the fair opens', async (t, g) => {
  for (const name of ['The bells', 'The sheep', 'The flour']) { await t.use(g.entities.find((e) => e.name === 'Mira')); await t.read(); t.expect(await t.mission(name, 200), name) }
  await t.read(); await t.wait(2); t.expect(g.won, 'the fair is open')
}, { limit: 240 })
