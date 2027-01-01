// What keeps one test from taking the whole computer down.
import test from './part.mjs'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { ROOT } from '../tools/build.mjs'

test('a process that only grows is ended, though its loop lets no timer come to its turn, and says what to look for; one that ends by itself is let be', () => {
  const run = (code) => spawnSync(process.execPath, ['--input-type=module', '-e', `import { guard } from ${JSON.stringify(path.join(ROOT, 'tools', 'guard.mjs'))}; guard(0.6)\n${code}`], { encoding: 'utf8', timeout: 60000 })
  const bad = run('const kept = []; for (;;) { kept.push(new Float64Array(1e6).fill(1)); await null }'); assert.equal(bad.signal, 'SIGKILL', bad.stderr); assert.match(bad.stderr, /Stopped: this process has taken [\d.]+ GB/); assert.match(bad.stderr, /something in it never ends/)
  const good = run('await new Promise((r) => setTimeout(r, 900)); console.log("done")'); assert.deepEqual([good.status, good.stdout.trim(), good.stderr], [0, 'done', ''])
})
