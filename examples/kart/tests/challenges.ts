import { test, type Pilot } from 'geco/test'
/** Drives along the road with the buttons of a player until the challenge is over; drift: through every bend. */
async function drive(t: Pilot, id: string, drift = false) {
  await t.start('challenge', id); const { g } = t, race = g.state.race, T = race.track, v = race.of().vehicle; let held = 0, rest = 0
  for (t.hold('gas'); !g.over; await t.wait(0.05)) {
    const to = T.at(v.near.t + (10 + v.speed * 0.45) / T.length).pos, a = Math.atan2(to.x - v.pos.x, to.z - v.pos.z) - v.yaw, turn = Math.atan2(Math.sin(a), Math.cos(a)), bend = Math.abs(T.at(v.near.t + 25 / T.length).dir.dot(T.at(v.near.t).dir)) < 0.94
    t.move(Math.max(-1, Math.min(1, -turn * 2.6)), 1); rest -= 0.05; if (!drift) continue; if (held > 1.3) { t.release('drift'); held = 0; rest = 0.6 } else if (held > 0) held += 0.05; else if (bend && rest <= 0 && v.speed > 9) { t.hold('drift'); held = 0.05 }
  }
  t.log(id, g.challenge!.score, 'of', g.challenge!.target, 'after', g.challenge!.time.toFixed(1), 's'); return g.challenge!.cleared
}
test('drifts give two boosts in time', async (t) => t.expect(await drive(t, 'boost', true)))
test('three karts overtaken in time', async (t) => t.expect(await drive(t, 'pass-three')))
test('fifteen seconds at full speed on the road', async (t) => t.expect(await drive(t, 'on-the-road')))
test('one lap in the first three', async (t) => t.expect(await drive(t, 'one-lap', true)))
test('whoever does nothing makes none of them', async (t, g) => { for (const { id, seconds } of g.challenges.list.filter((c) => c.seconds < 20)) { await t.start('challenge', id); await t.until(() => g.over, seconds + 2); t.expect(!g.challenge!.cleared, id) } })
