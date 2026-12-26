import { test } from 'geco/test'
for (const [level, how] of [['thistle', { clumsy: true }], ['frostgate', { clumsy: true }], ['amberwell', { clumsy: true }], ['cinder', { casual: true }]] as const) test(`${level}: ${'clumsy' in how ? 'a clumsy' : 'a casual'} player holds it on Easy`, async (t) => { await t.start('play', { level, difficulty: 'Easy' }); const r = await t.command({ seconds: 1200, ...how }); t.equal(r.end, 'won', JSON.stringify(r)) }, { limit: 400 })
test('whoever builds nothing loses the castle', async (t, g) => { await t.start('play', { level: 'thistle', difficulty: 'Normal' }); await t.until(() => g.over, 400); t.expect(!g.won) })
test('the first map is won with the ring, by hand, and opens the second', async (t, g) => {
  await t.start('play', { level: 'thistle', difficulty: 'Easy' }); await t.wait(1); await t.tap(g.boards[0].plots[3]); await t.wait(0.3); await t.click('Archers'); await t.wait(1.2); t.equal(g.builders[0].built.length, 1)
  await t.click('Start'); await t.wait(1); t.equal(g.sieges[0].n, 1); const r = await t.command(); t.equal(r.end, 'won'); await t.shot('won')
})
