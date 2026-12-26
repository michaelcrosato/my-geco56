// Rules must come out the same on every machine: they look at no camera, picture quality, screen, clock or page, nor at things as they are drawn.
// tools/rules.mjs walks through the engine's own code for it. ./geco net finds the same while games run.
import test from './part.mjs'
import assert from 'node:assert/strict'
import { scan, strange } from '../tools/rules.mjs'

test('no rule of the engine looks at what differs between machines', async () => {
  const { places, stale } = strange(await scan())
  assert.deepEqual(places.map((r) => `${r.file}:${r.line} in ${r.in}() reads ${r.what} (${r.way}). A rule has p.input.yaw, pitch and view, g.time, e.pos and e._true(). If it is only for the picture, say so in MAY of tools/rules.mjs.`), [])
  assert.deepEqual(stale, [], 'entries of MAY that nothing leads to any more')
})
test('it sees the faults that were there: a camera asked by fairness, by the button for use, by still figures; rock by quality; a thing measured as it is drawn; waves by the wind of the last picture', async () => {
  const back = [['engine/kit/fair.ts', "p.input.view === 'first'", "p.camera.mode === 'first'", 'camera.mode'], ['engine/kit/combat.ts', "p.input.view === 'first' ? aside", "p.camera.mode === 'first' ? aside", 'camera.mode'], ['engine/kit/deeds.ts', 'angleTo(p.input.yaw', 'angleTo(p.camera.yaw', 'camera.yaw'], ['engine/world/level/level.ts', "=== 'low' && !g.net?.enabled ? 0.65", "=== 'low' ? 0.65", 'quality'], ['engine/kit/combat.ts', 'u.e._true()', 'u.e._ob', 'drawn:setFromObject'], ['engine/ai/space.ts', "p.input.view !== 'first'", "p.camera.mode !== 'first'", 'camera.mode'], ['engine/world/water.ts', 'this.g.sky?.now.windYaw ?? 0.93', 'GLOBALS.gWind.value.x', 'GLOBALS.gWind']], hit = new Set()
  const { places } = strange(await scan((file, text) => { for (const x of back) if (x[0] === file) { assert.ok(text.includes(x[1]), `${file}: ${x[1]}`); hit.add(x); text = text.replace(x[1], x[2]) } return text })); assert.equal(hit.size, back.length)
  for (const [file, , , what] of back) assert.ok(places.some((r) => r.file === file && r.what === what), `${file}: ${what}`)
})
