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
const WERE = [['engine/kit/fair.ts', "p.input.view === 'first'", "p.camera.mode === 'first'", 'camera.mode'], ['engine/kit/combat.ts', "p.input.view === 'first' ? aside", "p.camera.mode === 'first' ? aside", 'camera.mode'], ['engine/kit/deeds.ts', 'angleTo(p.input.yaw', 'angleTo(p.camera.yaw', 'camera.yaw'], ['engine/world/level/level.ts', "=== 'low' && !g.net?.enabled ? 0.65", "=== 'low' ? 0.65", 'quality'], ['engine/kit/combat.ts', 'u.e._true((ob) => x.setFromObject(ob))', 'x.setFromObject(u.e._ob)', 'drawn:setFromObject'], ['engine/kit/match/arena.ts', 'e._true(() => _b.expandByObject(ob))', '_b.expandByObject(ob)', 'drawn:expandByObject'], ['engine/ai/space.ts', "p.input.view !== 'first'", "p.camera.mode !== 'first'", 'camera.mode'], ['engine/world/water.ts', 'this.g.sky?.now.windYaw ?? 0.93', 'GLOBALS.gWind.value.x', 'GLOBALS.gWind']]
// Faults for the motion system stand behind what is in a file, whatever that is: those who write the file need not know of them.
const BORDER = {
  'engine/char/motion/runner.ts': ["import { GAITS } from './gaits'\nexport const fault = (c: import('../character').Character, dt: number) => { c._look.snap?.(); c.vel.x += c.g.alpha * fxRng.next() * dt; void GAITS }", 'look:gaits', 'look:snap', 'drawn:alpha', 'fxRng'],
  'engine/char/motion/sets/go.ts': ["export const fault = (b: import('../move').Moving) => (b.e as any).pivot.position.y + b.e.player!.camera.yaw", 'drawn:pivot', 'camera.yaw'],
  'engine/char/motion/poser.ts': ["export const fault = (c: import('../character').Character) => { c.vel.y = c.g.range(0, 1); c.pos.add(c.vel); c.emit('step', c.g.rng.next()) }", 'writes:vel', 'writes:pos', 'does:emit', 'does:range', 'does:rng'],
}
let walked; const faulty = () => walked ??= (async () => {
  const hit = new Set(), { places } = strange(await scan((file, text) => { for (const x of WERE) if (x[0] === file) { assert.ok(text.includes(x[1]), `${file}: ${x[1]}`); hit.add(x); text = text.replace(x[1], x[2]) } if (BORDER[file]) { hit.add(file); text += '\n' + BORDER[file][0] } return text })); assert.equal(hit.size, WERE.length + Object.keys(BORDER).length); return places
})()
const found = async (list) => { const places = await faulty(); for (const [file, what] of list) assert.ok(places.some((r) => r.file === file && r.what === what), `${file}: ${what}`) }
test('it sees the faults that were there: a camera asked by fairness, by the button for use, by still figures; rock by quality; a thing measured as it is drawn; waves by the wind of the last picture', () => found(WERE.map(([file, , , what]) => [file, what])))
test('it guards the border of the motion system: no rule and no move of a set asks the picture or the camera, no look moves anybody, throws the dice of the game or says anything that a game hears', () => found(Object.entries(BORDER).flatMap(([file, [, ...what]]) => what.map((x) => [file, x]))))
