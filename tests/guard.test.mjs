// What keeps one test from taking the whole computer down.
import test from './part.mjs'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { bare } from '../tools/bare.mjs'
import { ROOT } from '../tools/build.mjs'

test('a process that only grows is ended, though its loop lets no timer come to its turn, and says what to look for; one that ends by itself is let be', () => {
  const run = (code) => spawnSync(process.execPath, ['--input-type=module', '-e', `import { guard } from ${JSON.stringify(path.join(ROOT, 'tools', 'guard.mjs'))}; guard(0.6)\n${code}`], { encoding: 'utf8', timeout: 60000 })
  const bad = run('const kept = []; for (;;) { kept.push(new Float64Array(1e6).fill(1)); await null }'); assert.equal(bad.signal, 'SIGKILL', bad.stderr); assert.match(bad.stderr, /Stopped: this process has taken [\d.]+ GB/); assert.match(bad.stderr, /something in it never ends/)
  const good = run('await new Promise((r) => setTimeout(r, 900)); console.log("done")'); assert.deepEqual([good.status, good.stdout.trim(), good.stderr], [0, 'done', ''])
})
test('two things of the engine that are not the same are told by their names, and not written out with all that hangs on them', async () => {
  const s = await bare(`g.state.a = g.box({ pos: [0, 1, 0], name: 'crate' }); g.state.b = g.character('knight_m', { pos: [2, 0], name: 'Sir Tom' })`), { a, b } = s.g.state, said = (f) => { try { f(); return 'nothing' } catch (e) { return e.message } }
  assert.match(said(() => assert.equal(a, b, 'who holds it')), /^who holds it: it is <.*crate.*>, and should be <.*Sir Tom.*>$/); assert.match(said(() => assert.deepEqual([a, 1], [b, 1])), /^it is \[<.*crate.*>, 1\], and should be/); assert.match(said(() => assert.equal(a, undefined)), /should be undefined$/); assert.ok(said(() => assert.equal(s.g, a)).length < 200)
  assert.equal(said(() => { assert.equal(a, a); assert.deepEqual([a, b], [a, b]); assert.equal(1, 1) }), 'nothing'); assert.match(said(() => assert.deepEqual({ x: 1 }, { x: 2 })), /x: 2/); await s.close()
})
