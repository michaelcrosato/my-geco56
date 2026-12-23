import { test } from 'geco/test'
test('a town of twenty wins', async (t, g) => {
  const T = g.builders[0], q = T.o.on as any; await t.wait(0.5); t.expect(!T.build(q.at(0, 0), 'mill'), 'a mill needs a farm'); t.expect(!!T.build(q.at(1, 1), 'home')); T.build(q.at(2, 1), 'farm'); t.equal(g.state.people, 1)
  const before = g.state.coins; await t.wait(4.5); t.expect(g.state.coins > before, 'homes earn')
  for (let i = 0; i < 400 && !g.over; i++) { const c = q.cells.find((c: any) => !c.piece); const up = T.built.find((b) => b.kind === 'home' && T.next(b) !== undefined && T.afford(T.next(b)!)); if (up) T.upgrade(up); else if (c && T.afford(40)) T.build(c, i % 4 === 3 ? 'farm' : 'home'); await t.wait(1) }
  t.expect(g.won)
})
