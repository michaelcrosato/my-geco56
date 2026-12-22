import { test } from 'geco/test'
test('the wing brings the Halcyon home', async (t, g) => {
  g.autopilot().skill = 0.9
  while (!g.over && g.time < 500) { const foe = g.all('weak')[0] ?? g.nearest(t.hero.pos, 'enemy'); if (foe) await t.fight(foe, { timeout: 300 }); await t.wait(0.5) }
  t.expect(g.won, `lost after ${g.time.toFixed(0)} s`)
})
