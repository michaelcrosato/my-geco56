// Everything that must hold before the engine is committed: npm test. Words choose groups (npm test -- sky fx), --log shows all that
// the tests say, and --shard 2/10 does the second of ten equal shares of the work, for machines that divide it between them.
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { browser, closeBrowser } from './browser.mjs'
import { fits } from './room.mjs'
const ROOT = path.resolve(import.meta.dirname, '..'), t0 = Date.now(), given = process.argv.slice(2), take = (name, n) => { const i = given.indexOf(name); return i < 0 ? [] : given.splice(i, n) }
const [part, parts] = (take('--shard', 2)[1] ?? '1/1').split('/').map(Number), log = take('--log', 1).length > 0, only = given
/** Seconds each group takes on four cores without a graphics card; anything else counts as five. */
const COST = { sky: 180, rounds: 45, critic: 250, strategy: 90, town: 60, battle: 60, screens: 60, dark: 60, net: 140, draw: 330, rooms: 110, deeds: 90, eyes: 80, motors: 60, woods: 70, rhythm: 60, flesh: 60, look: 120, fx: 110, level: 95, runs: 300, tools: 200, world: 80, input: 70, panels: 70, hero: 70, creature: 65, ui: 60, vehicle: 60, combat: 57, ai: 46, audio: 40, flight: 35, docs: 27, voice: 27, water: 24, story: 20, character: 19, cast: 12, core: 10, 'engine-page': 8 }
/** Groups that play in real time. With few cores to go round they run by themselves, after the others. */
const QUIET = /^(net|audio|input)$/

const gpu = await browser().then((b) => b.gpu, (e) => { console.error(e.message); process.exit(1) }); await closeBrowser() // found once, before several groups look for it at the same time
const cores = os.availableParallelism(), idle = Math.max(0, cores - os.loadavg()[0]) /* what others leave free */, lanes = await fits(gpu === 'software' ? Math.max(1, Math.min(6, Math.floor(cores / 4))) : Math.max(2, Math.min(9, Math.floor(idle / 3))), 6)
if (gpu === 'software') console.log('No graphics card here: the processor draws for the tests that look at pictures, and nothing is drawn for the others.')
const running = new Set(), stop = (p) => { try { process.kill(process.platform === 'win32' ? p.pid : -p.pid, 'SIGKILL') } catch { p.kill('SIGKILL') } }
for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => { for (const p of running) stop(p); process.exit(130) })
/** A group that takes much longer than it should waits for something that never comes: it is stopped, with all that belongs to it, and shows what it had said. */
const run = ({ name, args, env, cost = 60 }) => new Promise((res) => { const t = Date.now(), p = spawn(process.execPath, args, { cwd: ROOT, detached: process.platform !== 'win32', env: { ...process.env, ...env, FORCE_COLOR: '0' } }), limit = Math.max(480, cost * 3), end = setTimeout(() => { out += `\n✖ stopped after ${limit.toFixed(0)} seconds: something it waits for never happens\n`; stop(p) }, limit * 1000); let out = ''; running.add(p); p.stdout.on('data', (d) => { out += d }); p.stderr.on('data', (d) => { out += d }); p.on('close', (code) => { clearTimeout(end); running.delete(p); const ok = code === 0; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}  (${((Date.now() - t) / 1000).toFixed(1)} s)`); if (log || !ok) console.log(out.split('\n').filter((l) => l && !(log ? /^ℹ/ : /^ℹ|^✔/).test(l)).slice(0, log ? undefined : 60).map((l) => '     ' + l).join('\n')); res(ok) }) })
const files = fs.readdirSync(path.join(ROOT, 'tests')).filter((f) => f.endsWith('.test.mjs') && (!only.length || only.some((o) => f.includes(o)))).sort()
const every = [...(only.length ? [] : [{ name: 'generated files', args: ['tools/gen-schemas.mjs', '--check'] }, { name: 'types', args: ['node_modules/typescript/bin/tsc', '-p', 'tsconfig.json'] }]), ...files.flatMap((f) => { const group = f.slice(0, -9), n = cores >= 12 ? Math.min(5, Math.ceil((COST[group] ?? 5) / 45)) : 1; return Array.from({ length: n }, (_, i) => ({ name: `tests/${f}${n > 1 ? ` ${i + 1}/${n}` : ''}`, group, share: n, args: ['--test', `tests/${f}`], env: { PART: `${i + 1}/${n}` } })) })]
// The dearest first, each to the part with the least to do.
const load = Array(parts).fill(0), jobs = every.map((j) => ({ ...j, cost: (COST[j.group] ?? 5) / (j.share ?? 1) })).sort((a, b) => b.cost - a.cost).filter((j) => { const p = load.indexOf(Math.min(...load)); load[p] += j.cost; return p === part - 1 })
const results = [], work = async (list, n) => { let next = 0; await Promise.all(Array.from({ length: n }, async () => { while (next < list.length) results.push(await run(list[next++])) })) }, alone = (j) => cores < 12 && QUIET.test(j.group)
await work(jobs.filter((j) => !alone(j)), lanes); await work(jobs.filter(alone), 1)
const bad = results.filter((r) => !r).length; console.log(`${results.length - bad} of ${results.length} passed in ${((Date.now() - t0) / 1000).toFixed(0)} s`); process.exit(bad ? 1 : 0)
