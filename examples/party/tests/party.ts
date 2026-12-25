import { test } from 'geco/test'
test('four rounds, arenas and races in turn, end on the podium', async (t, g) => {
  const kinds: string[] = []; g.on('round', () => kinds.push(g.race.now ? 'race' : 'arena'))
  while (g.sceneName === 'play') { if (g.race.now?.state === 'run' && !g.race.now.of()?.done) await t.drive({ skill: 0.8 }); await t.wait(0.5); t.expect(g.clock.time < 600, 'it comes to an end') }
  t.equal(kinds, ['arena', 'race', 'arena', 'race']); await t.wait(6); await t.shot('podium')
}, { limit: 300 })
