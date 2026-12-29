import { test } from 'geco/test'

test('the computer lights all five fires before the lantern goes out', async (t, g) => {
  await t.start('play'); const r = await t.explore({ seconds: 170 }); t.expect(r.end === 'won', `it ended with: ${r.end}, ${g.state.burning.length} fires lit`)
})
test('the hound follows prints over the ice, and the fire at the mere takes the ice from under it', async (t, g) => {
  await t.start('play'); await t.use('fire'); const [hound] = g.all('hound'); t.expect(!!hound, 'it comes with the first fire'); const seen: string[] = []; hound.on('notice', (n) => seen.push(n.what))
  t.hero.pos.set(50, 2, 34); hound.pos.set(20, 3, 18); g.prints.lay([[18, 14], [30, 30], [50, 34]], { who: t.hero }); t.hero.data.oil = 0; t.hero.safe = 60; await t.until(() => seen.includes('print'), 12, 'it has the trail'); await t.until(() => hound.dist([50, 34]) < 9, 20, 'it is on the ice')
  const mere = g.all('fire').find((f) => Math.abs(f.pos.x - 38) < 2)!; t.hero.data.oil = 1; t.hero.hp = 100; t.hero.pos.set(37, 3, 24.6); await t.use(mere); await t.until(() => g.state.sunk === 1 || hound.dist([50, 34]) > 13, 12, 'it sinks, or has run')
})
