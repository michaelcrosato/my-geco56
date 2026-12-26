import { test } from 'geco/test'

test('four computer thieves play a match to its end', async (t, g) => {
  await t.start('play', { players: 0 }); await t.until(() => g.over, 400); t.expect(Math.max(...g.players.map((p) => p.score)) === 2, 'somebody has won two rounds')
}, { limit: 240 })
test('whoever is blown up pays, and the others can take it', async (t, g) => {
  await t.start('play', { players: 0 }); const { bank, bank: { bombs } } = g.state, [p] = g.players
  await t.until(() => bombs.length && !bombs[0].who, 12); bank.give(bombs[0], p); await t.wait(3.5); const had = g._match!.points(p); t.expect(had >= 6, `${had} in three seconds`)
  bank.boom(); await t.wait(0.1); t.expect(g._match!.points(p) <= Math.ceil(had / 2)); t.expect(g.count('gold') > 0, 'coins on the floor')
})
