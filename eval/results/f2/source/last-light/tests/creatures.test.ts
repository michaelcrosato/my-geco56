import { test } from 'geco/test'
type T = any
async function lights(t: T, g: any) { const s = g.state; await t.wait(1); t.hero.pos.copy(g.session.cell([2.4, 20.4])); await t.wait(0.3); if (g.all('torch').length) await t.use('torch').catch(() => 0); s.fuse = true; t.hero.pos.copy(g.session.cell([12.8, 20.9])); await t.use('generator'); await t.wait(4) }
const at = (t: T, g: any, c: number[]) => t.hero.pos.copy(g.session.cell(c))

test('a Still stands while the torch is on it and comes when it is off', async (t: T, g: any) => {
  await lights(t, g); const [a, ...rest] = g.all('still'); rest.forEach((e: any) => e.remove()); g.all('listener').forEach((e: any) => e.remove())
  a.pos.copy(g.session.cell([5.5, 18])); at(t, g, [9, 18]); g.session.w.l.power = 0; t.look(a); await t.wait(0.3); t.look(a); const d0 = t.hero.dist(a); await t.wait(3); t.near(t.hero.dist(a), d0, 0.15)
  t.press('light'); await t.wait(1.6); t.expect(t.hero.dist(a) < d0 - 1, `it came: ${d0} to ${t.hero.dist(a)}`)
})
test('the Moth hunts a lit torch, loses a dark one and prefers a flare', async (t: T, g: any) => {
  await lights(t, g); const m = g.all('moth')[0], w = g.session.w; t.hero.hp = 1e4; at(t, g, [18, 10]); m.pos.copy(g.session.cell([23, 10])); t.look(m); await t.wait(0.2); t.look(m); w.torch.toggle(true); await t.wait(2); t.expect(m.data.mood === 'hunt', m.data.mood)
  w.torch.toggle(false); await t.wait(8); t.expect(m.data.mood === 'drift', m.data.mood); g.state.flares = 1; t.press('flare'); await t.wait(1.5); t.expect(m.data.mood === 'lured', m.data.mood)
})
test('one bullet breaks a Still, and the revolver is short of them', async (t: T, g: any) => {
  await lights(t, g); at(t, g, [10.7, 12]); await t.use('gun').catch(() => 0); await t.wait(1); t.equal(t.hero.gun.loaded, 4); const a = g.all('still')[0]; a.hurt(60, { from: t.hero }); await t.wait(0.5); t.expect(!a.alive)
})
test('a battery is changed by itself, and the charger fills it', async (t: T, g: any) => {
  await lights(t, g); const w = g.session.w; g.state.cells = 1; w.torch.toggle(true); w.torch.charge = 0.005; await t.wait(5); t.equal(g.state.cells, 0); t.expect(w.torch.charge > 0.9 && w.torch.on, 'new battery'); w.torch.charge = 0.2; for (const e of g.all('enemy')) e.remove(); await t.goTo('charger'); t.hold('interact'); await t.wait(4); t.release(); t.expect(w.torch.charge > 0.9, 'charged')
})
test('who runs about and shoots with the lights on does not live long', async (t: T, g: any) => {
  await lights(t, g); t.hero.arm({ kind: 'revolver', ammo: 99 }); const T0 = g.time; t.hold('sprint')
  for (let i = 0; i < 40 && !g.over; i++) { t.press('fire'); await t.goTo(g.session.cell([[1, 12], [8, 18], [16, 12], [8, 7]][i % 4])).catch(() => 0) }
  t.log(`alive for ${Math.round(g.time - T0)} s, ${Math.round(t.hero.hp)} left`); t.expect(g.over || t.hero.hp < 60, `${t.hero.hp} left`)
})
test('a bottle leads the Listener away from somebody who stands still', async (t: T, g: any) => {
  await lights(t, g); for (const e of g.all('still')) e.remove(); const L = g.all('listener')[0], c = g.session.cell; at(t, g, [16, 16]); g.state.bottles = 1; t.look(c([16, 8, 2])); await t.wait(0.3); t.look(c([16, 8, 2])); await t.wait(0.2)
  L.pos.copy(c([13.5, 9.5])); L.data.hunt(false); await t.wait(0.3); t.press('throw'); await t.wait(1.4); t.equal(g.state.bottles, 0); let near = 99; for (let i = 0; i < 12; i++) { await t.wait(0.5); near = Math.min(near, L.dist(c([16, 9]))) }
  t.log(`${near} m from where it broke, ${t.hero.dist(L)} m from you, ${L.brain.state}`); t.expect(near < 4.5, `${near} m`); t.equal(t.hero.hp, 100)
})
test('in a locker the Listener walks past', async (t: T, g: any) => {
  await lights(t, g); for (const e of g.all('still')) e.remove(); const L = g.all('listener')[0], c = g.session.cell; at(t, g, [5, 15]); await t.goTo('locker'); t.press('interact'); await t.wait(1); t.expect(t.hero.hiding, 'hidden')
  L.pos.copy(c([3.4, 15])); L.data.hunt(false); await t.wait(10); t.equal(t.hero.hp, 100)
})
