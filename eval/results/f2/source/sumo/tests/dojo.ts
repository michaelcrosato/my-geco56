import { test } from 'geco/test'
test('the dojo can be finished', async (t, g) => {
  const me = () => g.player.entity as any, dir = (x: number, z: number) => { const p = me().pos, dx = x - p.x, dz = z - p.z, l = Math.hypot(dx, dz); g.input.set({ dir: l > 0.4 ? { x: dx / l, z: dz / l } : { x: 0, z: 0 } }); return l }
  const to = async (x: number, z: number, near = 0.9) => { await t.until(() => dir(x, z) < near, 8); g.input.set({ dir: { x: 0, z: 0 } }) }
  const goal = async (step: number) => { await t.until(() => g.state.step >= step, 15); await t.wait(0.3) }
  await goal(1); for (const [x, z] of [[4, 2], [-4, 2], [0, -4]]) await to(x, z); await goal(2); for (let i = 0; i < 3; i++) { g.input.set({ press: ['jump'] }); await t.wait(1.1) }
  await goal(3); await to(0, 0); for (let i = 0; i < 3; i++) { g.input.set({ dir: { x: i % 2 ? -1 : 1, z: 0 } }); g.input.set({ press: ['dash'] }); await t.wait(0.9); await to(0, 0) }
  await goal(4); await t.wait(1.2); await to(2.5, 0, 0.5); await to(-2.5, 0, 0.5); await t.shot('fat')
  await goal(5); for (let i = 0; i < 6; i++) { const d = g.nearest(me(), 'sumo', 30, me())!; await t.until(() => dir(d.pos.x, d.pos.z) < 1.9, 5); g.input.set({ press: ['bump'] }); await t.wait(0.8) }
  await goal(6); for (let i = 0; i < 12 && g.state.step < 7; i++) { const d = g.nearest(me(), 'sumo', 30, me()); if (!d) { await t.wait(0.5); continue } await to(d.pos.x * 0.6, d.pos.z * 0.55, 0.6); g.input.set({ hold: ['bump'] }); await t.until(() => !d.alive || dir(d.pos.x, d.pos.z) < 1.9, 4); await t.wait(0.5); g.input.set({ hold: [] }); await t.wait(1); if (i === 0) await t.shot('push') }
  await goal(7); await to(0, 0); for (let i = 0; i < 3; i++) { g.input.set({ press: ['jump'] }); await t.wait(0.3); g.input.set({ press: ['bump'] }); await t.wait(1.4) }
  await t.until(() => g.over, 12); await t.shot('done'); t.expect(g.won, 'the dojo is won')
}, { scene: 'dojo', quality: 'low', limit: 50 } as any)
