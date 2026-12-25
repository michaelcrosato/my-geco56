import { test } from 'geco/test'
test('three towers stand in time, chosen by hand', async (t, g) => {
  await t.start('challenge', 'three-towers'); for (const plot of g.boards[0].plots.slice(0, 3)) { await t.tap(plot); await t.wait(0.3); await t.click('Archers'); await t.wait(0.4) } await t.until(() => g.over, 16); t.expect(g.challenge!.cleared, `${g.challenge!.score} towers`)
})
test('two waves are held out in time', async (t, g) => { await t.start('challenge', 'first-waves'); await t.command({ seconds: 150 }); await t.until(() => g.over, 20); t.log(g.challenge!.time.toFixed(0), 's'); t.expect(g.challenge!.cleared) })
test('whoever builds nothing loses the castle or the time', async (t, g) => { await t.start('challenge', 'first-waves'); await t.until(() => g.over, 160); t.expect(!g.challenge!.cleared) })
