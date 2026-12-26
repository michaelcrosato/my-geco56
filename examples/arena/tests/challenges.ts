import { test, type Pilot } from 'geco/test'
/** Everybody who plays runs at the computer player who is nearest, and shoves. On a floor that crumbles that takes luck too: whoever loses tries again, as people do, and starts a moment later. */
async function shove(t: Pilot, id: string, params?: object) {
  const { g } = t
  for (let tries = 0; tries < 3; tries++) {
    await t.start('challenge', id, params); if (tries) await t.wait(tries * 0.05)
    for (; !g.over; await t.wait(0.1)) for (const { bot, entity: me, input } of g.players) {
      if (bot || !me?.alive) continue; const [foe] = g.players.filter((q) => q.bot && q.entity?.alive).map((q) => q.entity!).sort((a, b) => a.dist(me) - b.dist(me))
      if (foe) input.set({ dir: me.dirTo(foe), press: me.dist(foe) < 3 ? ['dash'] : [] })
    }
    t.log(id, g.challenge!.score, 'of', g.challenge!.target, 'after', g.challenge!.time.toFixed(1), 's'); if (g.challenge!.cleared) return true
  }
  return false
}
test('somebody is shoved off in time', async (t) => t.expect(await shove(t, 'one-off')))
test('a duel is won', async (t) => t.expect(await shove(t, 'duel')))
test('two at one machine shove the others off together', async (t, g) => { const made = await shove(t, 'together', { players: 2 }); t.equal(g.players.map((p) => p.bot), [false, false, true, true]); t.expect(made) })
test('whoever keeps moving, and away from the others, stays on the cake', async (t, g) => {
  await t.start('challenge', 'stay-on')
  while (!g.over) {
    const me = t.hero.pos, near = g.players.map((p) => p.entity!).filter((e) => e !== t.hero && e.alive).sort((a, b) => a.pos.distanceTo(me) - b.pos.distanceTo(me))[0], d = near?.pos.distanceTo(me) ?? 9, flee = d < 4 ? (4 - d) / 2 / d : 0
    g.player.input.set({ dir: { x: -me.z / 4 - me.x * 0.13 + (near ? me.x - near.pos.x : 0) * flee, z: me.x / 4 - me.z * 0.13 + (near ? me.z - near.pos.z : 0) * flee } }); await t.wait(0.05)
  } t.expect(g.challenge!.cleared, `${g.challenge!.score} seconds`)
})
