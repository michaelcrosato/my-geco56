// Things that a game's own code moves, and what is written down of anybody: actors, recordings, ghosts, replays.
import assert from 'node:assert/strict'
import { test } from './part.mjs'
import { play } from './harness.mjs'

const small = { page: { width: 320, height: 180 } }, clean = async (s) => { assert.deepEqual(await s.errors(true), []); await s.close() }
const SLED = `const model = g.model((m) => { m.paint('#c33'); m.box(1.2, 0.5, 2.4).at(0, 0.25); m.part('flap', [0, 0.5, -1], () => m.box(1, 0.05, 0.4).at(0, 0.5, -1.2)) });`

test('a recording is small as text and comes back as it was', async () => {
  const s = await play(`const e = g.state.e = g.add(new THREE.Object3D(), { data: { charge: 0 } }), go = (a) => { e.pos.set(Math.sin(a * 0.8) * 40, Math.sin(a * 3) * 0.6, a * 20); e.setRot([-Math.cos(a * 3) * 0.2, a * 1.9, Math.sin(a) * 0.4]); e.data.charge = Math.round(a * 37) / 100 }
    go(0); g.state.run = g.record(e, { numbers: ['charge'] }); g.state.log = []; let t = 0
    g.update(() => { const a = ++t / 60; if (a < 9) go(a); else e.pos.set(-300, 5, 12); g.state.log.push([e.pos.x, e.pos.y, e.pos.z, e.quat.x, e.quat.y, e.quat.z, e.quat.w, e.data.charge]) })`, small)
  await s.run(12)
  const r = await s.eval((g) => {
    const { run, log } = g.state, text = run.text(), back = g.record.read(text); let far = 0, turn = 0, own = 0, jump = 0
    log.forEach((l, i) => { const t = (i + 1) / 60, m = back.at(t); if (t > back.seconds) return; const d = Math.hypot(m.pos.x - l[0], m.pos.y - l[1], m.pos.z - l[2]); if (Math.abs(t - 9) > 0.1) { far = Math.max(far, d); turn = Math.max(turn, 2 * Math.acos(Math.min(1, Math.abs(m.quat.x * l[3] + m.quat.y * l[4] + m.quat.z * l[5] + m.quat.w * l[6])))); own = Math.max(own, Math.abs(m.n.charge - l[7])) } else jump = Math.max(jump, Math.min(d, Math.hypot(m.pos.x + 300, m.pos.z - 12))) })
    return { far, turn, own, jump, size: text.length / back.seconds, seconds: back.seconds, same: back.text() === text, json: JSON.parse(JSON.stringify({ run })).run === text, plain: !/["'<&\\\\`]/.test(text), speed: back.at(4).vel.length() }
  })
  assert.ok(r.far < 0.04, `places are right to ${r.far} m`); assert.ok(r.turn < 0.02, `turns to ${r.turn} rad`); assert.ok(r.own < 0.02, `numbers to ${r.own}`); assert.ok(r.jump < 2.5, `nobody flies to where they are put: ${r.jump} m`)
  assert.ok(r.size < 130, `${r.size.toFixed(0)} letters a second`); assert.ok(r.same && r.json && r.plain, JSON.stringify(r)); assert.ok(Math.abs(r.seconds - 12) < 0.06); assert.ok(Math.abs(r.speed - 37.9) < 1, `speed ${r.speed}`); await clean(s)
})
