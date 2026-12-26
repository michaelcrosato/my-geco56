import { test } from 'geco/test'
import { pilot } from '../pilot'
import type { Tray } from '../tray'
import { VALLEYS } from '../valleys'

for (const v of VALLEYS) test(`${v.id}: the sun can be brought home before the rooster`, async (t, g) => {
  await t.start('play', { valley: v.id, pilot: true })
  t.expect(await t.until(() => g.state.home, 100))
  t.expect(g.state.time < v.rooster, `${g.state.time.toFixed(1)} s, the rooster crows at ${v.rooster}`)
})

test('a real mouse carries the sun through the first valley, and the morning is kept', async (t, g) => {
  await t.start('play', { valley: 'dell' })
  const tray = g.state.tray as Tray, hand = pilot(tray, { speed: 2.4 }), r = Math.min(innerWidth, innerHeight) * 0.36
  for (let i = 0; i < 500 && !g.state.home; i++) { const [x, z] = hand(); await t.mouse(0.5 + x * r / innerWidth, 0.5 + z * r / innerHeight); await t.wait(0.1) }
  t.expect(g.state.home); await t.wait(4); t.equal(g.save.suns.dell & 1, 1); await t.shot('morning'); await t.click('Next valley'); await t.wait(1); t.equal(g.sceneParams.valley, 'pond')
})

test('two people carry it with two controllers', async (t, g) => {
  await t.start('title'); await t.wait(0.5); await t.click('Carry it together')
  await t.pad(0).press('cross'); await t.wait(0.2); await t.pad(1).press('cross'); await t.wait(0.3); await t.shot('both are here')
  await t.click('Lift it'); await t.wait(1); t.equal(g.sceneParams.two, true)
  const tray = g.state.tray as Tray, { x, z } = tray.sun
  t.pad(0).move(1, 1); await t.wait(0.5); t.pad(0).move(0, 0); t.expect(tray.sun.x > x + 0.1); t.near(tray.sun.z, z, 0.05)
  t.pad(1).move(1, -1); await t.wait(0.6); t.pad(1).move(0, 0); t.expect(tray.sun.z > z + 0.1)
})

test('water puts the sun out, and it comes back at the last door', async (t, g) => {
  await t.start('play', { valley: 'pond' })
  const tray = g.state.tray as Tray; tray.sun.x = tray.cells.find((c) => c.kind === 'o')!.x; tray.sun.z = tray.cells.find((c) => c.kind === 'o')!.z
  await t.wait(0.2); t.equal(g.state.dips, 1); await t.wait(1.5); t.equal(tray.sun.under, 0); t.near(tray.sun.x, -5.5, 0.2)
})

for (const id of ['wake-the-street', 'into-the-bowl', 'over-thin-ice', 'through-the-ice', 'hold-it-level', 'green-fields']) test(`the small carry ${id} can be done`, async (t, g) => {
  await t.start('challenge', id, { pilot: true }); await t.until(() => g.over, 60); t.expect(g.challenge!.cleared, `score ${g.challenge!.score}`)
})
