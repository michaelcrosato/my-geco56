// Rules must come out the same on every machine: they look at no camera, picture quality, screen, clock or page, nor at things as they are drawn.
// tools/rules.mjs walks through the engine's own code for it. ./geco net finds the same while games run.
import test from './part.mjs'
import assert from 'node:assert/strict'
import { said, scan, strange } from '../tools/rules.mjs'

test('no rule of the engine looks at what differs between machines', async () => {
  const { places, stale } = strange(await scan())
  assert.deepEqual(places.map((r) => `${r.file}:${r.line} in ${r.in}() (${r.way}): ${said(r)}. If it does no harm, say why in MAY of tools/rules.mjs.`), [])
  assert.deepEqual(stale, [], 'entries of MAY that nothing leads to any more')
})
// Faults put back into the code, all in one walk: where, what stands there, what stood there or could, and what must be found.
const WERE = [['engine/kit/fair.ts', "p.input.view === 'first'", "p.camera.mode === 'first'", 'camera.mode'], ['engine/kit/combat.ts', "p.input.view === 'first' ? aside", "p.camera.mode === 'first' ? aside", 'camera.mode'], ['engine/kit/deeds.ts', 'angleTo(p.input.yaw', 'angleTo(p.camera.yaw', 'camera.yaw'], ['engine/world/level/level.ts', "=== 'low' && !g.net?.enabled ? 0.65", "=== 'low' ? 0.65", 'quality'], ['engine/kit/combat.ts', 'u.e._true()', 'u.e._ob', 'drawn:setFromObject'], ['engine/ai/space.ts', "p.input.view !== 'first'", "p.camera.mode !== 'first'", 'camera.mode']]
const BORDER = [['engine/char/motion/runner.ts', "import type { Note } from './cue'", "import type { Note } from './cue'\nimport { GAITS } from './gaits'", 'look:gaits'], ['engine/char/motion/sets/go.ts', 'b.pad.push ? 0', '(b.e as any).pivot.position.y ? 0', 'drawn:pivot'], ['engine/char/motion/sets/tricks.ts', "b.pad.since('crouch') > 0.3", 'b.e.player!.camera.yaw > 0.3', 'camera.yaw'], ['engine/char/motion/runner.ts', 'fresh() {}', 'fresh() { this.c._look.snap?.() }', 'look:snap'],
  ['engine/char/motion/show-today.ts', 'c.nerves?.place(dt)', "c.nerves?.place(dt); c.vel.y = 0; c.pos.add(c.vel); c.emit('step')", 'writes:vel'], ['engine/char/motion/show-today.ts', '', '', 'writes:pos'], ['engine/char/motion/show-today.ts', '', '', 'does:emit']]
let walked; const faulty = () => walked ??= (async () => {
  const back = [...WERE, ...BORDER].filter((x) => x[1]), hit = new Set(), { places } = strange(await scan((file, text) => { for (const x of back) if (x[0] === file) { assert.ok(text.includes(x[1]), `${file}: ${x[1]}`); hit.add(x); text = text.replace(x[1], x[2]) } return text })); assert.equal(hit.size, back.length); return places
})()
const found = async (list) => { const places = await faulty(); for (const [file, , , what] of list) assert.ok(places.some((r) => r.file === file && r.what === what), `${file}: ${what}`) }
test('it sees the faults that were there: a camera asked by fairness, by the button for use, by still figures; rock by quality; a thing measured as it is drawn', () => found(WERE))
test('it guards the border of the motion system: no rule and no move of a set asks the picture or the camera, no look moves anybody or says anything a game hears', () => found(BORDER))
