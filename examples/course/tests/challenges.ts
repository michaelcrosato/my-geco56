import { test, type Pilot } from 'geco/test'
// Each challenge is made once with the player's own buttons, from where it begins.
const made = (t: Pilot, id: string, play: () => Promise<unknown>) => async () => { await t.start('challenge', id); await play(); await t.until(() => t.g.over, 65); t.expect(t.g.challenge!.cleared, `${id}: ${t.g.challenge!.score} of ${t.g.challenge!.target}`) }
/** Steers to a place until something holds. */
async function steer(t: Pilot, x: number, z: number, till: (far: number) => boolean) {
  for (let i = 0; i < 100 && !t.g.over; i++) { const dx = x - t.hero.pos.x, dz = z - t.hero.pos.z, far = Math.hypot(dx, dz); t.look(Math.atan2(dx, dz)); t.move(0, far > 0.3 ? 1 : 0); if (till(far)) return; await t.wait(0.05) }
}
/** Runs to places one after the other, jumps when the next is so near, and lands on it. Without a leap it stays on the ground. */
async function hop(t: Pilot, way: [number, number][], leap = 3.4) {
  for (const [x, z] of way) { if (leap) { await steer(t, x, z, (far) => far < leap); await t.jump(0.15) } await steer(t, x, z, (far) => far < 1 && t.hero.grounded) } t.move(0, 0)
}
/** Onto the spring, and up to the stone block. */
async function spring(t: Pilot) { await steer(t, 32, 24.8, (far) => far < 1.4); await t.jump(0.05); await steer(t, 32, 24.8, () => t.hero.vel.y > 8); await hop(t, [[33, 29.2]], 0) }
/** From the meadow to the star: steps and a ride, round the spikes, past the blade, up with the spring, over the planks, saw, laser and roller. */
async function whole(t: Pilot) {
  const { g } = t, till = (f: () => boolean, s: number) => t.until(() => g.over || f(), s)
  t.hold('sprint'); await hop(t, [[0, 8.6], [0, 12.6]]); await till(() => g.all('platform').some(({ pos }) => pos.z > 16 && pos.z < 16.9 && pos.x < 0.2), 14); await hop(t, [[0, 16.6]]); await till(() => t.hero.pos.x > 5, 9)
  await hop(t, [[9, 22.8]]); await hop(t, [[12, 25.6], [15.4, 23.6], [16.4, 22]], 0); await till(() => g.time % 1.3 < 0.2, 2); await hop(t, [[29.6, 22]], 0)
  t.release('sprint'); await hop(t, [[30, 23]], 0); await spring(t); await hop(t, [[31.4, 30.4]], 0); t.hold('sprint'); await hop(t, [[27.2, 29], [20, 29], [12.4, 29.6]])
  await hop(t, [[6.4, 29]], 5.6); await hop(t, [[-1.4, 29]], 0); await hop(t, [[-6, 29]], 3.6); await hop(t, [[-8, 29]], 0)
}
test('three coins in time', (t) => made(t, 'three-coins', async () => { t.hold('sprint'); await hop(t, [[0, 8.6], [0, 12.6]]); await t.until(() => t.g.over || t.g.all('platform').some((p) => p.pos.z < 17.2 && p.pos.z > 16), 6); await hop(t, [[2, 18]]) })())
test('past three blades in one swing', (t) => made(t, 'three-blades', async () => { await t.wait(1.1); t.move(0, 1); t.hold('sprint') })())
test('whoever runs into them without a look is hit', async (t, g) => { await t.start('challenge', 'three-blades'); t.move(0, 1); t.hold('sprint'); await t.until(() => g.over, 9); t.expect(!g.challenge!.cleared) })
test('thrown up by the spring', (t) => made(t, 'spring', () => spring(t))())
test('across the planks', (t) => made(t, 'planks', async () => { t.hold('sprint'); await hop(t, [[27.2, 29], [20, 29], [12, 29]]) })())
test('ten seconds on planks that fall', (t) => made(t, 'every-plank-falls', async () => { while (!t.g.over) await hop(t, [[33, 0], [36, 0], [36, 3], [36, 6], [33, 6], [30, 6], [30, 3], [30, 0]]) })())
test('the whole way in time', (t) => made(t, 'whole-way', () => whole(t))())
test('seven coins on the way', (t) => made(t, 'coin-run', () => whole(t))())
test('whoever does nothing makes none of them', async (t, g) => { for (const { id } of g.challenges.list.filter((c) => c.seconds < 20)) { await t.start('challenge', id); await t.until(() => g.over, 20); t.expect(!g.challenge!.cleared, id) } })
