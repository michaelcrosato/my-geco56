import { test } from 'geco/test'

test('four computer thieves play a match to its end', async (t, g) => {
  await t.start('play', { players: 0 }); await t.until(() => g.over, 400); t.expect(Math.max(...g.players.map((p) => p.score)) === 2, 'somebody has won two rounds')
}, { limit: 240 })
test('whoever is blown up pays, and the others can take it', async (t, g) => {
  await t.start('play', { players: 0 }); const { bank } = g.state, [p] = g.players
  await t.until(() => bank.bombs.length && !bank.bombs[0].who, 12); bank.give(bank.bombs[0], p); bank.pay(p, 20); const had = bank.gold(p); t.expect(had >= 20)
  bank.boom(); await t.wait(0.1); t.near(bank.gold(p), had / 2, 1); t.expect(g.count('gold') > 0, 'coins on the floor')
})
