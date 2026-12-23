import { test } from 'geco/test'
test('a careful mayor brings Larkhaven into the air', async (t, g) => { const r = await t.command({ seconds: 6000 }); t.log(JSON.stringify(r)); t.equal(r.end, 'won') }, { limit: 200 })
test('the title has a town behind it and a finger can build', async (t, g) => { await t.start('title'); await t.wait(3); t.expect(g.towns[0].sim.houses.length > 8); await t.start('play', { mode: 'free' }); await t.wait(0.5); await t.click('Homes'); await t.wait(0.3); await t.click('Homes'); await t.tap(0.62, 0.42); await t.wait(0.3); await t.shot('phone') }, { device: 'phone' })
