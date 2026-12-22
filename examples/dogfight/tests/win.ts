import { test } from 'geco/test'
test('the post goes through', async (t, g) => {
  g.autopilot().skill = 0.9; const drops = [[0, 68, 0], [260, 96, 190], [-280, 112, 240]] as const
  while (!g.over && g.time < 400) {
    const foe = g.all('weak')[0] ?? g.nearest(t.hero.pos, 'enemy')
    if (foe) await t.fight(foe, { timeout: 200 }); else if (g.state.sacks < 3) await t.goTo([...drops[g.state.sacks]], { near: 4, timeout: 90 }); await t.wait(0.5)
  }
  t.expect(g.won, `lost after ${g.time.toFixed(0)} s`)
})
