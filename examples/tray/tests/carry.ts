import { test } from 'geco/test'
import type { Tray } from '../tray'
import { VALLEYS } from '../valleys'

test('in every valley the sun can be brought home before the rooster', async (t, g) => {
  for (const v of VALLEYS) {
    await t.start('play', { valley: v.id, pilot: true }); await t.until(() => g.state.home, 100, `the sun is home in ${v.id}`)
    t.expect(g.state.time < v.rooster, `${v.id}: ${g.state.time.toFixed(1)} s, the rooster crows at ${v.rooster}`)
  }
})

test('a real mouse tips the tray, on its side of the screen', async (t, g) => {
  await t.start('play', { valley: 'dell' }); const { sun } = g.state.tray as Tray, { x, z } = sun
  await t.mouse(0.5, 0.75); await t.wait(1.2); t.expect(sun.z > z + 0.5, 'below the middle: it rolls towards us'); t.near(sun.x, x, 0.05); await t.mouse(0.8, 0.5); await t.wait(1); t.expect(sun.x > x + 0.5, 'right of it: to the right')
})

test('the morning is kept, and the last page leads on', async (t, g) => {
  await t.start('play', { valley: 'dell', pilot: true }); await t.until(() => g.state.home, 60); await t.wait(4); t.equal(g.save.suns.dell & 3, 3)
  await t.click('Next valley'); await t.wait(1); t.equal(g.sceneParams.valley, 'pond')
})

test('whoever comes with a controller reads about its stick', async (t, g) => {
  await t.start('title'); await t.wait(0.5); await t.pad(0).press('cross'); await t.wait(1); t.equal(g.sceneName, 'play')
  t.expect(/left stick/.test(document.querySelector('.cm-hint')!.textContent!), document.querySelector('.cm-hint')!.textContent!)
})

test('two people carry it with two controllers', async (t, g) => {
  await t.start('title'); await t.wait(0.5); await t.click('Carry it together')
  await t.pad(0).press('cross'); await t.wait(0.2); await t.pad(1).press('cross'); await t.wait(0.3)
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

test('every small carry can be done', async (t, g) => {
  for (const { id } of g.challenges.list) { await t.start('challenge', id, { pilot: true }); await t.until(() => g.over, 60); t.expect(g.challenge!.cleared, `${id}: ${g.challenge!.score}`) }
})
