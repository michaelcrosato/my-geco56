import { test } from 'geco/test'
// The computer drives as one of many: it stops at lights, gives way, and pulls up where somebody waves.
test('the first fare gets in, is driven to the park, pays and walks off', async (t, g) => {
  t.expect(await t.mission('Aunt Wilma', 240), 'Aunt Wilma'); t.expect(g.state.money >= 25, `she paid ${g.state.money}`); t.expect(g.state.hero.vehicle.damage < 0.2, 'without an accident'); t.expect(!g.state.law.level(), 'and nobody was run over')
}, { limit: 260 })
test('all nine fares pay the rent', async (t, g) => {
  // Every fare as it is, only that the cab stands before them, and before the place they want to go to.
  const hero = g.state.hero, put = (e) => { const v = hero.parent, p = e.pos ?? e; v.reset([p.x, p.z], v.yaw); v.vel.set(0, 0, 0) }
  for (let i = 0; i < 9; i++) {
    const n = g.state.fares, end = g.time + 150; while (g.state.fares === n && g.time < end) {
      const run = g.missions.now, v = hero.parent, who = g.all('fare')[0]; if (!run || !v) { await t.wait(0.5); continue }
      if (run.name === 'The wardrobe' && who?.visible && v.rig.motor.name !== 'real_pickup') { v.leave(); g.vehicle('car', { body: 'real_pickup', pos: [v.pos.x, v.pos.z + 6], breaks: true }).enter(hero) }
      if (run.name === 'Not a scratch' && who?.visible) hero.parent.mend(); if (run.name === 'Realism' && !who?.visible) hero.parent._damage.total = 0.6; if (g.state.law.level()) g.state.law.pardon()
      const to = g.guide.of(g.player)?.at(g.player); if (to && hero.parent.dist(to) > 8) put(to); await t.wait(1)
    } t.expect(g.state.fares > n, `fare ${i + 1}: ${g.missions.now?.name}`)
  } await t.wait(3); t.expect(g.won, `the rent is paid with $${g.state.money}`)
}, { limit: 400 })
