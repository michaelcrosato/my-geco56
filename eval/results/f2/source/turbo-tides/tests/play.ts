import { test } from 'geco/test'
import { COURSES, medals } from '../data'
import { pilot } from './pilot'

const run = async (t: any, g: any) => { await t.until(() => g.state.race?.state === 'run', 60); return g.state.race }
for (const c of COURSES) {
  test(`time trial: a medal on ${c.name}`, async (t, g) => { await t.start('play', { mode: 'trial', level: c.id }); await t.until(() => (g.state as any).race, 20); const me = pilot(t, g, { skill: 1 }), race = (g.state as any).race; await t.until(() => me.done, 200); t.log(c.id, 'pilot', me.time.toFixed(1), me.laps.map((x: number) => x.toFixed(1)).join(' '), 'gold', c.gold); t.expect(me.time < medals(c)[2], `bronze is ${medals(c)[2]}, it took ${me.time}`); await t.until(() => g.over, 60); t.expect(g.won); void race })
  test(`a good driver on ${c.name}`, async (t, g) => { await t.start('play', { mode: 'race', level: c.id, difficulty: 'Normal' }); await t.until(() => (g.state as any).race, 20); const me = pilot(t, g, { skill: 0.95 }), race = (g.state as any).race; await t.until(() => race.state === 'over', 260); t.log(c.id, 'place', me.place, 'time', me.time.toFixed(1), race.order.map((r: any) => `${r.name} ${r.time.toFixed(0)}`).join(', ')); t.expect(me.place <= 5, `place ${me.place}`) })
}
test('whoever does nothing comes last, and the race ends', async (t, g) => { const race = await run(t, g); await t.until(() => g.over, 300); t.expect(!g.won); t.equal(race.of().place, 8) }, { params: { mode: 'race', level: 'coral' }, limit: 120 })
test('the tide closes the shortcut, floods it, and brings the surf', async (t, g) => {
  await run(t, g); const s = g.state as any, tide = s.tide, pads = s.race.track.pads.length; t.expect(tide.open); await t.until(() => tide.to === 'high', 40); await t.wait(4); t.expect(!tide.open); t.equal(s.race.track.pads.length, pads + 9)
  const at = s.race.track.cutAt(0, 0.5).pos; t.expect(g.water.height(at.x, at.z) > at.y + 0.15, 'water stands over the sandbar'); await t.until(() => tide.to === 'low', 40); await t.wait(4); t.expect(tide.open); t.expect(g.water.height(at.x, at.z) < at.y); t.equal(s.race.track.pads.length, pads)
}, { params: { mode: 'race', level: 'coral' } })
test('a moon pearl turns the tide, a wave sweeps the road', async (t, g) => {
  const race = await run(t, g), tide = (g.state as any).tide, me = race.of(); await t.wait(4); race.items.give(me, 'pearl'); await t.wait(0.2); t.press('item'); await t.wait(0.3); t.equal(tide.to, 'high')
  let hit = 0; g.on('strike' as any, (_: any, by: any, kind: string) => { if (kind === 'wave' && by === me) hit++ }); [0, 1, 2].forEach((i) => { const o = race.order[i].vehicle, a = race.track.along(me.vehicle.near.t * race.track.length + 16 + i * 7, (i - 1) * 3); o.pos.copy(a.pos); o.yaw = Math.atan2(a.dir.x, a.dir.z); o.vel.copy(a.dir).multiplyScalar(10); o._snap(); o.safe = 0 /* moving somebody protects them for a moment */ }); race.items.give(me, 'wave'); await t.wait(0.2); t.press('item'); await t.wait(1); await t.shot('wave'); await t.wait(1.5); t.expect(hit > 0, 'the wave hits somebody')
}, { params: { mode: 'race', level: 'coral' } })
test('two players race each other', async (t, g) => { await t.start('play', { players: 2, mode: 'race', level: 'neon' }); const race = await run(t, g); const a = pilot(t, g, { who: 0 }), b = pilot(t, g, { who: 1, skill: 0.8 }); await t.wait(20); await t.shot('split'); t.expect(a.progress > 0.3 && b.progress > 0.3); t.expect(a.vehicle !== b.vehicle); race.laps = 1 })
