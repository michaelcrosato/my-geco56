// Five whole games that agents made with nothing but the guide and the docs (eval/results/f2). They ask far more of the engine than any example, and in the way in which games do: they have to go on working.
import test from './part.mjs'
import assert from 'node:assert/strict'
import path from 'node:path'
import { after } from 'node:test'
import { buildGame, findGame, ROOT } from '../tools/build.mjs'
import { closeBrowser, openGame } from '../tools/browser.mjs'
import { typecheck } from '../tools/typecheck.mjs'

process.env.GECO_VOICE = 'off' // their hundreds of spoken lines are not what is tried here
after(closeBrowser)
for (const name of ['turbo-tides', 'emberfall', 'little-kingdoms', 'sumo', 'last-light']) test(`${name} still has no wrong types, starts, plays and draws without a complaint`, async () => {
  const game = findGame(path.join(ROOT, 'eval/results/f2/source', name)), wrong = await typecheck(game); assert.deepEqual(wrong, [])
  const s = await openGame(await buildGame(game), { sees: false, blind: true, tool: { quality: 'medium', scene: 'play', mute: true } }); assert.equal(s.state, 'ready', JSON.stringify(await s.problems()))
  await s.page.evaluate(async () => { await __geco.run(1.5) }); assert.deepEqual((await s.problems()).filter((p) => p.level === 'error').map((p) => p.text), []); assert.ok(await s.page.evaluate(() => __geco.g.render.info.calls) > 20); await s.close()
})
