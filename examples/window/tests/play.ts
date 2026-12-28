import { test } from 'geco/test'
test('the wall opens only for whoever has put out the lamps and looked back', async (t, g) => {
  const wall = g.find('secret') as any, { x, z } = t.hero!.pos.clone(), out = new Set(); t.expect(wall.locked, 'shut at first')
  for (let i = 0; i < 3; i++) { const next = g.all('candle').filter((c) => !out.has(c)).sort((a, b) => a.pos.distanceTo(t.hero!.pos) - b.pos.distanceTo(t.hero!.pos))[0]; out.add(next); await t.goTo(next); await t.use(next) }
  t.equal(g.state.left, 0); await t.shot('all dark'); await t.goTo([x, z + 14]); await t.wait(6); t.expect(!wall.locked, 'open now'); t.view([x + 1, g.groundAt(x + 1, z + 7) + 2.2, z + 7], [x + 6, g.groundAt(x, z) + 2, z - 9]); await t.wait(0.4); await t.shot('one still burns')
  await t.goTo(wall); void t.goTo('cat').catch(() => {}); await t.wait(4); t.expect(g.won, 'the cat is found')
}, { limit: 120 })
