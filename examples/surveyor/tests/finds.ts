import { test } from 'geco/test'
import type { Game, MapPlace, Vehicle } from 'geco'

const found = (g: Game) => (g.state.places as MapPlace[]).filter((p) => p.found).length
test('one takes off, sees the fire in the mountain, and it is on the map', async (t, g) => {
  await t.start('play'); const plane = g.state.planes[0] as Vehicle; await t.use(plane); t.hold('gas'); await t.wait(2.6); t.move(0, 0.7); await t.until(() => !plane.grounded, 5); await t.wait(2); t.move(0, 0)
  await t.goTo([420, 430, -300], { near: 120, timeout: 60 }); await t.shot('towards the mountain'); await t.goTo([560, 440, -620], { near: 60, timeout: 30 }); await t.shot('over the crater'); await t.until(() => found(g) === 1, 5); g.map(); await t.wait(0.5); await t.shot('on the map')
}, { limit: 60 })
test('all five are found on foot, the plane comes when it is called, and the map is finished', async (t, g) => {
  await t.start('play'); const hero = g.player.entity!, plane = g.state.planes[0] as Vehicle
  for (const p of g.state.places as MapPlace[]) { const y = g.state.world.height(p.at.x + 14, p.at.z + 14); hero.pos = [p.at.x + 14, Math.max(y, 0.5), p.at.z + 14]; await t.until(() => p.found, 4); t.view([p.at.x + 26, y + 13, p.at.z + 32], [p.at.x, y + 4, p.at.z]); await t.wait(0.3); await t.shot(p.name); t.view() }
  t.equal(found(g), 5); hero.pos = [-900, -240]; await t.wait(0.5); await t.press('call'); await t.wait(0.5); t.expect(plane.dist(hero) < 60, `the plane stands ${Math.round(plane.dist(hero))} m off`); await t.until(() => g.over, 8); await t.shot('finished')
})
