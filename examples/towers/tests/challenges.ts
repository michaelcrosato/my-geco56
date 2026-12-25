import { test } from 'geco/test'
test('three towers stand in time, chosen by hand', async (t, g) => {
  await t.start('challenge', 'three-towers'); await t.wait(1); for (const i of [3, 1, 2]) { await t.tap(g.boards[0].plots[i]); await t.wait(0.4); await t.click('Archers'); await t.wait(1) } await t.until(() => g.over, 16); t.expect(g.challenge!.cleared, `${g.challenge!.score} towers`)
})
test('two waves are held out in time', async (t, g) => { await t.start('challenge', 'first-waves'); await t.command({ seconds: 150 }); await t.until(() => g.over, 20); t.log(g.challenge!.time.toFixed(0), 's'); t.expect(g.challenge!.cleared) })
test('the king is stopped at the castle', async (t, g) => { await t.start('challenge', 'king'); await t.command({ seconds: 600 }); await t.until(() => g.over, 60); t.expect(g.challenge!.cleared) })
test('whoever builds nothing loses the castle or the time', async (t, g) => { await t.start('challenge', 'first-waves'); await t.until(() => g.over, 160); t.expect(!g.challenge!.cleared) })
