import { test } from 'geco/test'
import type { Brawl } from '../brawl'
const ready = async (t: any, g: any) => { await t.until(() => g.state.match.running, 12); return g.state.brawl as Brawl }
/** Nobody thinks, nobody moves. */
const calm = (B: Brawl) => { for (const f of B.list) { f.spare = 0; f.p!.think = () => f.p!.input.set({ dir: { x: 0, z: 0 }, hold: [], press: [] }) } B.food = 1e-6; B.next = 1e9 }

test('a whole match is played over several islands and won', async (t, g) => {
  g.state.auto(0.95); const seen = new Set<string>(); await t.until(() => { seen.add(g.state.brawl.island?.id); return g.over }, 400); t.expect(g.over, 'the match ends'); t.expect(seen.size > 1, 'more than one island: ' + [...seen].join()); t.expect(!!g.state.match.winner, 'somebody won')
})
test('whoever does nothing loses the match', async (t, g) => { await t.until(() => g.over, 400); t.expect(g.over && !g.won, 'lost') })
test('again starts a fresh match', async (t, g) => { await t.until(() => g.over, 400); await t.wait(3); await t.click('Try again'); await t.wait(5); t.equal(g.state.match.n, 1) })
test('two against two ends with a team', async (t, g) => { await t.start('play', { teams: 'pairs' }); await ready(t, g); const B = g.state.brawl as Brawl; t.expect(B.friends(B.list[0], B.list[2]) && !B.friends(B.list[0], B.list[1]), 'partners'); await t.until(() => g.state.match.n > 1, 120) })
for (const island of ['drum', 'whale']) test(`leaning ${island} throws nobody out who still stands on it`, async (t, g) => {
  const B = await ready(t, g); calm(B); const l = B.list; let low = 0; for (let i = 0; i < 60; i++) { l.forEach((f, k) => { f.c.pos.x = 5 + (k % 2); f.c.pos.z = 3 + Math.floor(k / 2) * 1.4; f.c.vel.x = f.c.vel.z = 0; low = Math.min(low, f.c.pos.y) }); await t.wait(0.1) }
  t.expect(low < -0.4, 'it leaned: ' + low.toFixed(2)); t.equal(g.state.match.left.length, 4)
}, { params: { island } })
test('every pick-up does what it says', async (t, g) => {
  const B = await ready(t, g); calm(B); const [a, b, c] = B.list, put = async () => { a.c.pos.set(0, 0.1, 0); b.c.pos.set(2, 0.1, 0); c.c.pos.set(-2, 0.1, 2.5); for (const f of [a, b, c]) f.c.vel.set(0, 0, 0); await t.wait(0.3) }
  await put(); const w = B.weight(a), s = a.c.speed; B.take(a, 'dumpling'); t.expect(B.weight(a) > w && a.c.speed < s, 'dumpling: heavier and slower')
  B.take(a, 'chili'); t.expect(a.c.speed > s && B.power(a) === 1, 'chili: faster, full shoves'); await t.wait(7.3); t.expect(!a.item, 'chili wears off')
  await put(); b.c.pos.set(5, 0.1, 0); a.c.yaw = Math.PI / 2; await t.wait(0.2); B.take(a, 'fan'); const x = b.c.pos.x; B.shove(a, 1); await t.wait(0.5); t.expect(b.c.pos.x > x + 1, 'fan: a gust from afar')
  await put(); B.take(a, 'snow'); a.c.yaw = Math.PI / 2; B.shove(a, 0.3); await t.wait(0.1); t.expect(b.frozen > 0, 'snow: frozen')
  await put(); B.take(c, 'cloud'); c.c.pos.set(0, -1.5, -10); await t.wait(1.9); t.expect(c.c.alive && c.c.pos.y > -0.5 && !c.item, 'cloud: back on the island')
  await put(); B.take(a, 'potato'); await t.wait(0.5); B.pass(a, b); t.expect(B.potato!.by === b, 'potato: handed over'); await t.wait(7); t.expect(!B.potato, 'potato: gone off')
}, { params: { island: 'meadow' } })
