import { test } from 'geco/test'
import { defend } from './bot'
const lk = (g: any) => g.lk
/** A spot on the road, as part of the screen. */
const spot = (g: any, k: number) => { const S = g.sieges[0], p = S.roads[0].at(S.roads[0].length * k).pos, s = g.render.toScreen(p); return [s.x / g.render.width, s.y / g.render.height, p] as const }

test('a tower is built with the ring, raised and sent down one of two paths by hand', async (t, g: any) => {
  await t.start('play', { level: 'vale', difficulty: 'Normal' }); await t.wait(1); g.state.gold = 600; await t.tap(g.boards[0].plots[2]); await t.wait(0.4); await t.click('Archers'); await t.wait(1.2)
  const b = g.builders[0].built[0]; t.equal(b?.kind, 'archer'); await t.tap(b); await t.wait(0.4); await t.click('Upgrade'); await t.wait(1.2); t.equal(b.stage, 2)
  await t.tap(b); await t.wait(0.4); await t.click('Volley'); await t.wait(1.2); t.equal(b.kind, 'volley'); t.equal(b.stage, 3); const gold = g.state.gold; g.builders[0].sell(b); t.near(g.state.gold - gold, 168, 1); t.equal(g.builders[0].built.length, 0)
})
test('Bramble is aimed with the mouse', async (t, g: any) => {
  await t.start('play', { level: 'vale' }); await t.wait(1); g.sieges[0].call(); await t.wait(5); const H = lk(g).H; await t.press('hero'); await t.wait(0.2); t.expect(H.aiming, 'aiming'); t.near(g.speed, 0.4, 0.01)
  const [x, y, p] = spot(g, 0.3); await t.tap(x, y); await t.wait(1.2); t.expect(!H.aiming, 'launched'); t.equal(H.state, 'fight'); t.expect(H.who.pos.distanceTo(p) < 1.2, `lands where the mouse was: ${H.who.pos.distanceTo(p)}`); await t.wait(14); t.equal(H.state, 'home'); t.equal(g.speed, 1)
})
test('Bramble is aimed with a finger that slides', async (t, g: any) => {
  await t.start('play', { level: 'vale' }); await t.wait(1); g.sieges[0].call(); await t.wait(5); const H = lk(g).H; await t.click('Bramble'); await t.wait(0.2); t.expect(H.aiming, 'aiming')
  await t.wait(0.6); const far = [0.35, 0.3, 0.25].find((k) => spot(g, k)[1] < 0.85) ?? 0.22 /* on a phone the view comes near those who march */, [x0, y0] = spot(g, 0.15), [x, y, p] = spot(g, far); await t.drag(x0, y0, x, y); await t.wait(1.5); t.equal(H.state, 'fight'); t.expect(H.who.pos.distanceTo(p) < 1.4, `lands where the finger let go: ${H.who.pos.distanceTo(p)}`)
}, { device: 'phone' })
test('Bramble is aimed with a stick, and cancelled', async (t, g: any) => {
  await t.start('play', { level: 'vale' }); await t.wait(1); g.sieges[0].call(); await t.wait(5); const H = lk(g).H; await t.press('hero'); await t.wait(0.2); await t.press('cancel'); await t.wait(0.1); t.expect(!H.aiming, 'cancelled'); t.equal(H.rest, 0)
  await t.press('hero'); await t.wait(0.1); t.move(1, 0); await t.wait(0.15); t.move(0, 0); await t.press('confirm'); await t.wait(1.3); t.equal(H.state, 'fight')
}, { device: 'desktop' })
test('the train runs when it is signalled, and hurts', async (t, g: any) => {
  await t.start('play', { level: 'vale' }); await t.wait(1); const S = g.sieges[0]; S.call(); await t.wait(3); for (let i = 0; i < 40 && lk(g).rail.rest <= 0; i++) { await t.wait(0.5); if (S.foes.some((e: any) => e.along > 11.5)) await t.press('train') } await t.wait(8); t.expect(S.beaten > 0, 'somebody was run over')
})
test('a sandstorm moves the road, and nobody is lost', async (t, g: any) => { await t.start('play', { level: 'dunes' }); await t.wait(1); const S = g.sieges[0], was = S.roads[0].pts.map((p: any) => p.clone()); S.n = 3; g.state.lives = 200; S.call(); await t.wait(9); t.expect(S.roads[0].pts.some((p: any, i: number) => p.distanceTo(was[i]) > 1), 'the road has moved'); await t.shot('after the storm') })
test('the cold freezes only towers without a fire, and taps free them', async (t, g: any) => {
  await t.start('play', { level: 'frost' }); await t.wait(1); const B = g.builders[0], P = g.boards[0].plots, near = [...P].sort((a: any, b: any) => a.dist(P[0]) - b.dist(P[0])); B.build(P[0], 'fire', undefined, true); B.build(near[1], 'archer', undefined, true); B.build(near[near.length - 1], 'archer', undefined, true); await t.wait(1.2); lk(g).chill.snap(9); await t.wait(5)
  const L = lk(g).L.list; t.equal(L.length, 1); t.equal(L[0], B.on(near[near.length - 1])); t.expect(L[0].gun.paused); const b = L[0]; await t.tap(b); await t.wait(0.3); await t.tap(b); await t.wait(0.3); t.equal(lk(g).L.list.length, 0); t.expect(!b.gun.paused)
})
test('whoever builds nothing loses the Vale', async (t, g: any) => { await t.start('play', { level: 'vale', difficulty: 'Normal' }); await t.until(() => g.over, 500); t.expect(!g.won); await t.wait(2); await t.shot('lost') })
for (const [level, skill, difficulty] of [['vale', 'casual', 'Normal'], ['dunes', 'careful', 'Normal'], ['frost', 'careful', 'Normal'], ['frost', 'casual', 'Easy']] as const) test(`${level} is held from the first wave to the last by a ${skill} player on ${difficulty}`, async (t, g: any) => {
  await t.start('play', { level, difficulty }); await t.wait(0.5); const r = await defend(t, g, skill); t.expect(r.won, JSON.stringify(r))
}, { limit: 200 } as any)
test('winning opens the next kingdom', async (t, g: any) => { await t.start('play', { level: 'vale' }); await t.wait(0.5); g.win({ stars: 3 }); await t.wait(3); await t.click('Next'); await t.wait(1.5); t.equal((g as any).lk.K.id, 'dunes'); await t.start('title'); await t.click('Play'); await t.wait(0.5); await t.shot('kingdoms') })
test('a wave called early pays, and the speed can be changed', async (t, g: any) => { await t.start('play', { level: 'vale' }); await t.wait(0.5); const S = g.sieges[0]; await t.press('wave'); await t.wait(0.1); t.equal(S.n, 1); await t.press('fast'); await t.wait(0.1); t.equal(g.speed, 2); await t.press('fast'); await t.wait(0.1); t.equal(g.speed, 1); S.todo = []; for (const e of [...S.foes]) e.hurt(1e6); await t.wait(1); const gold = g.state.gold; await t.press('wave'); await t.wait(0.2); t.equal(S.n, 2); t.expect(g.state.gold > gold, 'paid') })
