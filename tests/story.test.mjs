import test from 'node:test'
import assert from 'node:assert/strict'
import { play } from './harness.mjs'
test('a cutscene takes the controls, films, and gives them back; a crate shatters', async () => {
  const s = await play(`g.plane({ size: 60, mat: 'olive' }); const c = g.box({ pos: [0, 0.5, 5], size: 1, mat: 'peru', tag: 'crate' }); const log: string[] = (g.state.log = [])
    g.camera.follow(c, 'orbit'); (async () => { await g.wait(0.2); await g.cutscene(async () => { log.push('start'); await g.camera.shot([0, 3, -4], [3, 2, 0], c, c, 1); log.push('cut'); await g.camera.shot([5, 2, 5], [5, 4, 5], c, c, 1) }); log.push('end ' + g.time.toFixed(1)); g.shatter(c) })()`)
  await s.run(1); assert.equal(await s.eval((g) => g.filming), true); await s.run(2); assert.deepEqual(await s.eval((g) => g.state.log), ['start', 'cut', 'end 2.2']); assert.equal(await s.eval((g) => g.filming), false); assert.ok(await s.eval((g) => g.count('debris')) >= 8); await s.run(3.5); assert.equal(await s.eval((g) => g.count('debris')), 0); assert.deepEqual(await s.errors(), []); await s.close()
})
