import { test } from 'geco/test'
// As a person plays it: a monitor says in which room she is, the mirror there where she stands, and then one turns round.
test('monitors and mirrors are enough to find her three times', async (t, g) => {
  const { edith, rooms, house } = g.state, me = t.hero; let shots = 0; await t.wait(0.1)
  while (!g.over && shots < 12) {
    const r = rooms.find((x) => x.view.sees(edith)), found = () => r.mirror.sees(me, edith) && g.physics.clear([me.pos.x, me.eye, me.pos.z], [edith.pos.x, 0.9, edith.pos.z], [me, edith]); if (!r) { await t.wait(0.5); continue }
    for (let i = 0; i < 20 && r.view.sees(edith) && !found(); i++) { const to = house.random({ room: r.it }); if (g.nav.reachable(me.pos, to)) await t.goTo(to, { near: 0.6 }).catch(() => {}) /* right beside a chair or the mirror is near enough */; t.look(r.mirror.entity); await t.wait(0.1) }
    if (found()) { shots++; t.look(edith); await t.wait(0.3); await t.press('fire'); await t.wait(1.5) }
  }
  await t.wait(2); t.expect(g.won, `${g.state.taken()} of ${shots} photographs show her, ${rooms.filter((r) => r.lit).length} rooms are lit`)
}, { limit: 240 })
test('the ways between lodge and house are open: a door in the wall, a hatch in the floor', async (t, g) => {
  const { rooms, house, lodge } = g.state, me = t.hero, inside = (i) => house.roomAt(me.pos) === rooms[i].it; await t.wait(0.1); await t.goTo(lodge.find('h')[0], { near: 0.3 }).catch(() => {}); await t.until(() => inside(1) && me.pos.y < 0.1, 6)
  t.expect(inside(1), 'the hatch is under the ceiling of the banquet hall'); await t.goTo(house.find('3')[0], { near: 1 }); t.expect(inside(2), 'and the house is one from there'); await t.goTo([70, 0.8]); t.expect(me.dist([70, 0.8]) < 1.5, 'the way back leads through the door in the library')
})
test('who waits is left in the dark', async (t, g) => { await t.until(() => g.over, 180); t.expect(g.over && !g.won, 'the last lamp goes out') }, { limit: 90 })
