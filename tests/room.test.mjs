// Several runs at once share the memory of one machine: they wait for one another, and nobody keeps a place after its end.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import path from 'node:path'
import { test } from './part.mjs'
import { fits, memory, open, room } from '../tools/room.mjs'

test('a place is kept while a game is open, given back once, and never outlives its process', async () => {
  const mine = () => open().filter((p) => p.pid === process.pid).length, was = mine(), free = await room({ mb: 1 }); assert.equal(mine(), was + 1); free(); free(); assert.equal(mine(), was)
  const at = path.join(import.meta.dirname, '..', 'tools', 'room.mjs'), p = spawn(process.execPath, ['--input-type=module', '-e', `import { room } from ${JSON.stringify('file://' + at)}; await room({ mb: 1 }); console.log('in'); setInterval(() => {}, 1000)`], { stdio: ['ignore', 'pipe', 'inherit'] })
  await new Promise((r) => p.stdout.once('data', r)); assert.equal(open().filter((x) => x.pid === p.pid).length, 1); p.kill('SIGKILL'); await new Promise((r) => p.once('close', r)); assert.equal(open().filter((x) => x.pid === p.pid).length, 0, 'even when it was killed')
})

test('a game that cannot fit waits, says so, and in the end tells what to do', async () => {
  const m = await memory(); if (m.ram === null) return
  const free = await room({ mb: 1 }), said = [], t = Date.now(); try { await assert.rejects(room({ games: 1000, mb: 50, most: 4, say: (x) => said.push(x) }), /no room for another game[\s\S]*Fix: Close games/); assert.ok(Date.now() - t >= 5500); assert.match(said.join(), /Waiting for room: \d+ other game/) } finally { free() }
  assert.equal(await fits(3, 1e6), 1, 'one always may'); assert.equal(await fits(1, 1), 1)
})
