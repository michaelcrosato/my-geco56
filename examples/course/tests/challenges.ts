import { test, type Pilot } from 'geco/test'
// Each challenge is made once with the player's own buttons, from where it begins.
const made = (t: Pilot, id: string, play: () => Promise<unknown>) => async () => { await t.start('challenge', id); await play(); await t.until(() => t.g.over, 20); t.expect(t.g.challenge!.cleared, `${id}: ${t.g.challenge!.score} of ${t.g.challenge!.target}`) }
/** Runs to places one after the other, jumps when the next is so near, and lands on it. */
async function hop(t: Pilot, way: [number, number][], leap = 3.4) {
  for (const [x, z] of way) {
    let up = false; const far = () => Math.hypot(x - t.hero.pos.x, z - t.hero.pos.z)
    for (let i = 0; i < 80 && !t.g.over && !(up && t.hero.grounded && far() < 1); i++) { t.look(Math.atan2(x - t.hero.pos.x, z - t.hero.pos.z)); t.move(0, far() > 0.3 ? 1 : 0); if (!up && far() < leap) { up = true; await t.jump(0.15) } else await t.wait(0.05) }
  } t.move(0, 0)
}
test('three coins in time', (t) => made(t, 'three-coins', async () => { t.hold('sprint'); await hop(t, [[0, 8.6], [0, 12.6]]); await t.until(() => t.g.over || t.g.all('platform').some((p) => p.pos.z < 17.2 && p.pos.z > 16), 6); await hop(t, [[2, 18]]) })())
test('past three blades in one swing', (t) => made(t, 'three-blades', async () => { await t.wait(1.1); t.move(0, 1); t.hold('sprint') })())
test('whoever runs into them without a look is hit', async (t, g) => { await t.start('challenge', 'three-blades'); t.move(0, 1); t.hold('sprint'); await t.until(() => g.over, 9); t.expect(!g.challenge!.cleared) })
test('thrown up by the spring', (t) => made(t, 'spring', async () => { t.move(0, 1); await t.until(() => Math.hypot(32 - t.hero.pos.x, 24.8 - t.hero.pos.z) < 1.4, 4); await t.jump(0.05); await t.until(() => t.hero.vel.y > 8 || t.g.over, 3); await hop(t, [[32, 29.2]], 0) })())
test('across the planks', (t) => made(t, 'planks', async () => { t.hold('sprint'); await hop(t, [[27.2, 29], [20, 29], [12, 29]]) })())
test('ten seconds on planks that fall', (t) => made(t, 'every-plank-falls', async () => { while (!t.g.over) await hop(t, [[33, 0], [36, 0], [36, 3], [36, 6], [33, 6], [30, 6], [30, 3], [30, 0]]) })())
test('whoever does nothing makes none of them', async (t, g) => { for (const { id } of g.challenges.list.filter((c) => c.seconds < 20)) { await t.start('challenge', id); await t.until(() => g.over, 20); t.expect(!g.challenge!.cleared, id) } })
