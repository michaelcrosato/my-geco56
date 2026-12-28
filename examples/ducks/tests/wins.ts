import { test, type Pilot } from 'geco/test'
import { vec, type Game, type Prop, type Vehicle } from 'geco'

type XZ = [number, number]
/** Steers to a place at so much gas, slower while it has to turn, and softly where a wake would scare the duck away. Gives up after a while. */
async function sail(t: Pilot, g: Game, to: XZ, gas = 1, near = 4, softly?: Prop, most = 14) {
  const b = g.state.boats[0] as Vehicle, end = g.time + most
  while (g.time < end && b.dist(to) > near && !g.over) {
    const d = Math.atan2(to[0] - b.pos.x, to[1] - b.pos.z) - b.yaw, off = Math.atan2(Math.sin(d), Math.cos(d)), much = Math.min(Math.abs(off) > 0.5 ? 0.35 : gas, softly && b.dist(softly) < 17 ? 0.28 : 1); t.move(Math.max(-1, Math.min(1, -off * 2.5)), 0); if (b.speed < much * 18) t.hold('gas'); else t.release('gas'); await t.wait(0.05)
  } t.release()
}
/** Drives the flock along z, in the direction s: to and fro behind the last of those that count, so that one wake carries all of them. */
async function drive(t: Pilot, g: Game, s: 1 | -1, wide: number, counts: (d: Prop) => boolean, ready: () => boolean, most = 26) {
  const b = g.state.boats[0] as Vehicle; let x = b.pos.x > 0 ? 1 : -1
  for (let i = 0; i < most && !ready(); i++) {
    if (!(g.state.flock as Prop[]).some(counts)) { await t.wait(4); continue } // they come back by themselves
    const z = () => { const l = (g.state.flock as Prop[]).filter(counts).map((d) => d.pos.z * s); return (Math.min(...l) - 4.2) * s }, mid = () => { const l = (g.state.flock as Prop[]).filter(counts); return l.reduce((a, d) => a + d.pos.x, 0) / Math.max(1, l.length) }
    await sail(t, g, [mid() + x * wide, z() - s * 5], 0.7, 6); await sail(t, g, [mid() + x * wide * 0.6, z()], 0.9, 4); await sail(t, g, [mid() - x * wide * 0.75, z()], 1, 5); x = -x
  }
}
const home = (g: Game) => g.state.home as number, away = (d: Prop) => !d.data.home
const LIMIT = { limit: 90 }
test('the bay: wakes bring four ducks home', async (t, g) => {
  await t.start('play', { level: 1 }); await drive(t, g, -1, 34, away, () => home(g) >= 4); await t.shot(`${home(g)} home after ${Math.round(g.time)} s`); t.expect(home(g) >= 4, `only ${home(g)} ducks came home`); await t.until(() => g.over, 10)
}, LIMIT)
test('the ferry comes by, and its waves throw a boat into the air', async (t, g) => {
  await t.start('play', { level: 2 }); const b = g.state.boats[0] as Vehicle, f = g.state.ferry, lane = f.pos.z; let high = 0, air = 0, now = 0; g.update(() => { high = Math.max(high, b.pos.y); now = b.grounded ? 0 : now + 1; air = Math.max(air, now) }); await t.until(() => f.pos.x > -60, 40)
  for (const ahead of [8, 5, 2]) { const x = f.pos.x + ahead; b.reset([x, lane + 30], Math.PI); await sail(t, g, [x, lane - 6], 1, 4) } await t.shot('behind the ferry'); t.expect(high > 0.6 && air > 10, `it leapt ${high.toFixed(1)} m high, for ${air} steps`)
  await drive(t, g, -1, 34, (d) => away(d) && d.pos.z < lane - 12, () => home(g) >= 3); await t.shot(`${home(g)} home after ${Math.round(g.time)} s`); t.expect(home(g) >= 3, `only ${home(g)} ducks came home`)
}, LIMIT)
test('the lock takes ducks and boat up to the pond', async (t, g) => {
  await t.start('play', { level: 3 }); const { chamber, flock } = g.state, b = g.state.boats[0] as Vehicle, inside = (d: Prop) => Math.abs(d.pos.z) < 12 && Math.abs(d.pos.x) < 3.6
  await drive(t, g, 1, 24, (d) => d.pos.z < -13, () => (flock as Prop[]).filter(inside).length >= 3, 20); const n = (flock as Prop[]).filter(inside).length; await t.shot(`${n} in the lock after ${Math.round(g.time)} s`); t.expect(n > 0, 'no duck went into the lock')
  await sail(t, g, [0, -24], 0.4, 4); await sail(t, g, [0, -9], 0.35, 3); await t.press('horn'); await t.wait(6); await t.shot('rising'); await t.until(() => chamber.level > 2.5, 20); await t.wait(4); t.expect(b.pos.y > 2.2 && (flock as Prop[]).some((d) => inside(d) && d.pos.y > 2), 'the lock lifted nobody')
}, LIMIT)
test('the spring tide floats the ducks and floods the street', async (t, g) => {
  await t.start('play', { level: 4 }); const d = g.state.flock[0] as Prop; await t.wait(3); await t.shot('ebb'); t.expect(g.water.depth(0, -12) === 0 && g.water.depth(d.pos.x, d.pos.z) === 0, 'it is wet already'); await t.wait(28); await t.shot('spring tide'); t.expect(g.water.depth(0, -12) > 0.8 && d.pos.y > g.state.sea.level - 0.6, 'the ducks do not float')
  await drive(t, g, -1, 30, away, () => home(g) >= 3); await t.shot(`${home(g)} home after ${Math.round(g.time)} s`); t.expect(home(g) >= 3, `only ${home(g)} ducks came home`)
}, LIMIT)
