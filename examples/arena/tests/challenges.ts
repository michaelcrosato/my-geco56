import { test, type Pilot } from 'geco/test'
/** Everybody who plays runs at the computer player who is nearest, winds up on the way, and shoves; but nobody runs over the edge after them. */
async function shove(t: Pilot, id: string, params?: object) {
  await t.start('challenge', id, params); const { g } = t
  for (; !g.over; await t.wait(0.1)) for (const { bot, entity: me, input } of g.players) {
    if (bot || !me?.alive) continue; const [foe] = g.players.filter((q) => q.bot && q.entity?.alive).map((q) => q.entity!).sort((a, b) => a.dist(me) - b.dist(me))
    if (foe) input.set({ dir: Math.hypot(me.pos.x, me.pos.z) > 5 ? me.dirTo([0, 0]) : me.dirTo(foe), hold: me.dist(foe) < 3.4 && g.abilities.of(me).shove.charge < 0.9 ? ['shove'] : [] })
  }
  t.log(id, g.challenge!.score, 'of', g.challenge!.target, 'after', g.challenge!.time.toFixed(1), 's'); return g.challenge!.cleared
}
test('somebody is shoved off in time', async (t) => t.expect(await shove(t, 'one-off')))
test('the last one on the cake', async (t) => t.expect(await shove(t, 'last-one')))
test('two at one machine shove the others off together', async (t, g) => { const made = await shove(t, 'together', { players: 2 }); t.equal(g.players.map((p) => p.bot), [false, false, true, true]); t.expect(made) })
test('whoever keeps moving stays on the cake', async (t, g) => { await t.start('challenge', 'stay-on'); for (let i = 0; !g.over; i++) { const me = t.hero; g.player.input.set({ dir: { x: -me.pos.z / 4 - me.pos.x * 0.12, z: me.pos.x / 4 - me.pos.z * 0.12 } }); await t.wait(0.05) } t.expect(g.challenge!.cleared, `${g.challenge!.score} seconds`) })
