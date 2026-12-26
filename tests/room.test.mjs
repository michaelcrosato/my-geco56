// Several runs at once share the memory of one machine: they wait for one another, and nobody keeps a place after its end.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from './part.mjs'
import { boxFree, fits, memory, open, room } from '../tools/room.mjs'

test('a place is kept while a game is open, given back once, and never outlives its process', async () => {
  const mine = () => open().filter((p) => p.pid === process.pid).length, was = mine(), free = await room({ mb: 1 }); assert.equal(mine(), was + 1); free(); free(); assert.equal(mine(), was)
  const at = path.join(import.meta.dirname, '..', 'tools', 'room.mjs'), p = spawn(process.execPath, ['--input-type=module', '-e', `import { room } from ${JSON.stringify('file://' + at)}; await room({ mb: 1 }); console.log('in'); setInterval(() => {}, 1000)`], { stdio: ['ignore', 'pipe', 'inherit'] })
  await new Promise((r) => p.stdout.once('data', r)); assert.equal(open().filter((x) => x.pid === p.pid).length, 1); p.kill('SIGKILL'); await new Promise((r) => p.once('close', r)); assert.equal(open().filter((x) => x.pid === p.pid).length, 0, 'even when it was killed')
})

test('a game that cannot fit waits, says so, and in the end tells what to do', async () => {
  const m = await memory(); if (m.ram === null) return
  const free = await room({ mb: 1 }), said = [], t = Date.now(); try { await assert.rejects(room({ games: 1000, mb: 50, most: 4, say: (x) => said.push(x) }), /no room for another game[\s\S]*Fix: Close games/); assert.ok(Date.now() - t >= 5500); assert.match(said.join(), /^Waiting for room: 1 game of this run( and \d+ games? of others)? (is|are) open/) } finally { free() }
  assert.equal(await fits(3, 1e6), 1, 'one always may'); assert.equal(await fits(1, 1), 1)
})

test('where the processor draws, only as many games go at once as it has cores for', async () => {
  const most = Math.max(2, Math.round(os.availableParallelism() * 0.75)), a = await room({ mb: 1, games: most }), t = Date.now(); let told = 0
  try { const b = await room({ mb: 1, hands: true, most: 6, say: () => told++ }); assert.ok(Date.now() - t >= 5500 && told === 1, 'it waited, said so, and went on in the end'); b(); const c = Date.now(), d = await room({ mb: 1 }); assert.ok(Date.now() - c < 3000, 'a card draws them: nobody waits'); d() } finally { a() }
})
test('in a container the files that were read count as free memory, and the tightest group decides', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'geco-box-')), put = (at, files) => { fs.mkdirSync(path.join(root, at), { recursive: true }); for (const [k, v] of Object.entries(files)) fs.writeFileSync(path.join(root, at, k), v) }, GB = 2 ** 30
  try {
    put('.', { 'memory.stat': 'inactive_file 0\n' }); put('box', { 'memory.max': 'max\n', 'memory.current': `${9 * GB}`, 'memory.stat': '' }); put('box/one', { 'memory.max': `${10 * GB}\n`, 'memory.current': `${9 * GB}\n`, 'memory.stat': `anon ${4 * GB}\ninactive_file ${3 * GB}\nactive_file ${2 * GB}\n` })
    assert.equal(boxFree(root, '0::/box/one\n'), 6); assert.equal(boxFree(root, '0::/box\n'), Infinity); put('box', { 'memory.max': `${12 * GB}` }); assert.equal(boxFree(root, '0::/box/one\n'), 3)
    put('memory/run', { 'memory.limit_in_bytes': `${8 * GB}`, 'memory.usage_in_bytes': `${7 * GB}`, 'memory.stat': `inactive_file 5\ntotal_inactive_file ${GB}\ntotal_active_file ${GB}\n` }); assert.equal(boxFree(root, '9:name=systemd:/\n4:memory:/run\n0::/\n'), 3)
  } finally { fs.rmSync(root, { recursive: true, force: true }) }
})
