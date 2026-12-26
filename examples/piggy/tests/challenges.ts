import { test } from 'geco/test'
// The computer player presses the buttons of the person, by the mind that the game gives its thieves.
test('the red bomb is passed on in time', async (t, g) => { await t.start('challenge', 'pass-it-on'); await t.goTo(g.players[1].entity!, { near: 1 }); await t.until(() => g.over, 8); t.expect(g.challenge!.cleared) })
test('a good round makes a dozen coins', async (t, g) => { await t.start('challenge', 'gold-rush'); g.state.auto(g.player, 0.95); await t.until(() => g.over, 47); const gold = g.state.bank.gold(g.player); t.log(gold, 'coins'); t.expect(g.challenge!.cleared, `${gold} coins`) })
test('cool paws stay cool', async (t, g) => { await t.start('challenge', 'cool-paws'); g.state.auto(g.player, 0.75); await t.until(() => g.over, 42); t.log(g.challenge!.time.toFixed(1), 's'); t.expect(g.challenge!.cleared) })
test('whoever stands still is caught', async (t, g) => { await t.start('challenge', 'cool-paws'); await t.until(() => g.over, 42); t.expect(!g.challenge!.cleared) })
