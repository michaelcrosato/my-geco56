// Everything that must hold before the engine is committed: npm test
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
const ROOT = path.resolve(import.meta.dirname, '..'), t0 = Date.now(), given = process.argv.slice(2), si = given.indexOf('--shard'), [part, parts] = si >= 0 ? given.splice(si, 2)[1].split('/').map(Number) : [1, 1], only = given // --shard 2/8: every eighth group, for machines that share the work
const run = (name, cmd, args) => new Promise((res) => { const t = Date.now(), p = spawn(cmd, args, { cwd: ROOT, env: { ...process.env, FORCE_COLOR: '0' } }); let out = ''; p.stdout.on('data', (d) => { out += d }); p.stderr.on('data', (d) => { out += d }); p.on('close', (code) => { const ok = code === 0; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}  (${((Date.now() - t) / 1000).toFixed(1)} s)`); if (!ok) console.log(out.split('\n').filter((l) => !/^ℹ|^✔/.test(l)).slice(0, 60).map((l) => '     ' + l).join('\n')); res(ok) }) })
const files = fs.readdirSync(path.join(ROOT, 'tests')).filter((f) => f.endsWith('.test.mjs') && (!only.length || only.some((o) => f.includes(o)))).sort()
const every = [...(only.length ? [] : [['generated files', process.execPath, ['tools/gen-schemas.mjs', '--check']], ['types', process.execPath, ['node_modules/typescript/bin/tsc', '-p', 'tsconfig.json']]]), ...files.map((f) => [`tests/${f}`, process.execPath, ['--test', `tests/${f}`]])]
const jobs = every.filter((_, i) => i % parts === part - 1)
const results = [], lanes = Math.max(2, Math.min(6, Math.floor(os.cpus().length / 4))); let next = 0
await Promise.all(Array.from({ length: lanes }, async () => { while (next < jobs.length) { const j = jobs[next++]; results.push(await run(...j)) } }))
const bad = results.filter((r) => !r).length; console.log(`${results.length - bad} of ${results.length} passed in ${((Date.now() - t0) / 1000).toFixed(0)} s`); process.exit(bad ? 1 : 0)
