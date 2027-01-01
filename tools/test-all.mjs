// Everything that must hold before the engine is committed: npm test. Words choose groups (npm test -- sky fx), --log shows all that
// the tests say, and --shard 2/10 does the second of ten equal shares of the work, for machines that divide it between them.
import { execFileSync, spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { browser, closeBrowser } from './browser.mjs'
import { fits } from './room.mjs'
import { closest } from './words.mjs'
const ROOT = path.resolve(import.meta.dirname, '..'), t0 = Date.now(), given = process.argv.slice(2), take = (name, n) => { const i = given.indexOf(name); return i < 0 ? [] : given.splice(i, n) }
const [part, parts] = (take('--shard', 2)[1] ?? '1/1').split('/').map(Number), log = take('--log', 1).length > 0, only = given
const all = fs.readdirSync(path.join(ROOT, 'tests')).filter((f) => f.endsWith('.test.mjs')).sort(), files = all.filter((f) => !only.length || only.some((o) => f.includes(o)))
{ // nothing tested is not everything passed
  const names = all.map((f) => f.slice(0, -9)), o = only.find((o) => !all.some((f) => f.includes(o))), near = o && closest(o, names)
  if (o || !(part >= 1 && part <= parts)) { console.error(o ? `There are no tests called "${o}".\n  Fix: ${near.length ? `Did you mean ${near.join(' or ')}?` : `Use ${names.join(', ')}, or --log and --shard 2/10.`}` : 'Nobody knows which share of the tests that is.\n  Fix: --shard 2/10 does the second of ten.'); process.exit(1) }
}
{ // What Node has read of the programs of earlier runs, 100 MB for each run: they had names of their own, so nobody asks for them again.
  const at = path.join(ROOT, '.cache', 'node'); if (fs.existsSync(at)) for (const f of fs.readdirSync(at, { recursive: true })) try { const x = path.join(at, f), s = fs.statSync(x); if (s.isFile() && t0 - s.mtimeMs > 7.2e6) fs.rmSync(x) } catch { /* another run was quicker */ }
}
/** Seconds each group takes on four cores without a graphics card; anything else counts as five. */
const COST = { runs: 305, handover: 80, runner: 100, hub: 200, sky: 245, critic: 240, commands: 130, light: 240, draw: 230, tools: 210, net: 190, rooms: 155, level: 150, fx: 135, challenge: 130, dark: 130, strategy: 125, look: 115, town: 110, deeds: 100, 'motion-face': 190, 'motion-body': 100, 'motion-scenes': 180, 'motion-rules': 150, 'motion-yard': 110, playground: 45, attract: 90, input: 85, hero: 80, creature: 80, hands: 80, pace: 75, vehicle: 70, world: 70, race: 70, combat: 65, ui: 65, panels: 60, crowd: 60, rhythm: 50, docs: 50, aside: 15, fair: 45, rounds: 45, mission: 45, guide: 45, flight: 40, ai: 50, eyes: 35, audio: 35, versus: 35, screens: 35, notes: 35, flesh: 30, battle: 30, aims: 30, woods: 25, 'motion-seam': 90, 'motion-life': 45, 'motion-weight': 40, 'motion-air': 60, 'motion-aloft': 40, water: 25, character: 20, lessons: 20, story: 19, voice: 19, core: 16, motors: 14, point: 14, cast: 13, 'engine-page': 8 }
/** The same on GitHub's Mac, which draws every picture (GECO_GPU=card), as measured on 31 December 2026; anything else counts as thirty. Its groups go by this table alone, or two of the longest come together and run into the time limit. */
const CARD = { draw: 625, handover: 110, net: 595, 'motion-walls': 550, docs: 545, level: 530, runner: 490, 'motion-yard': 475, traffic: 460, runs: 455, tools: 435, strategy: 420, light: 405, critic: 380, world: 370, rooms: 365, 'motion-scenes': 345, 'motion-face': 340, sky: 315, 'motion-scale': 315, gpu: 305, challenge: 305, commands: 305, race: 295, 'motion-life': 295, pace: 290, 'motion-camera': 335, far: 285, 'motion-habits': 255, 'motion-rules': 250, town: 250, rounds: 250, hub: 240, 'motion-hands': 220, siege: 210, wakes: 200, dark: 195, look: 190, vehicle: 185, fair: 185, page: 180, panels: 180, 'motion-body': 175, 'motion-aloft': 170, hands: 165, playground: 160, water: 160, 'motion-ground': 155, sea: 155, creature: 150, combat: 150, deeds: 150, ui: 140, views: 140, hero: 140, input: 135, 'motion-air': 135, attract: 135, versus: 135, ai: 145, fx: 115, 'motion-seam': 115, gates: 115, render: 110, 'motion-two': 110, visits: 105, gardens: 105, menus: 100, 'motion-world': 100, screens: 100, flight: 95, character: 95, core: 95, regions: 95, stealth: 95, crowd: 90, audio: 90, rhythm: 90, ability: 85, words: 85, 'docs-command': 85, rules: 80, stills: 80, arenas: 75, seen: 75, bodies: 75, party: 75, eyes: 75, under: 70, dev: 70, flesh: 65, air: 65, woods: 65, houses: 65, shipped: 65, swarm: 65, guide: 60 }
/** Groups that play in real time. With few cores to go round they run by themselves, after the others. */
const QUIET = /^(net|audio|input)$/
/** Seconds a group counts for when all are shared out: what runs by itself keeps the other lane waiting. */
const costOf = (group) => process.env.GECO_GPU === 'card' ? (CARD[group] ?? 30) * (QUIET.test(group) ? 2 : 1) : COST[group] ?? 5

const gpu = await browser().then((b) => b.gpu, (e) => { console.error(e.message); process.exit(1) }); await closeBrowser() // found once, before several groups look for it at the same time
const cores = os.availableParallelism(), idle = Math.max(0, cores - os.loadavg()[0]) /* what others leave free */, lanes = await fits(gpu === 'software' ? Math.max(1, Math.min(6, Math.floor(cores / 4))) : Math.max(2, Math.min(9, Math.floor(idle / 3))), 6)
if (gpu === 'software') console.log('No graphics card here: the processor draws for the tests that look at pictures, and nothing is drawn for the others.')
const running = new Set(), stop = (p) => { try { process.kill(process.platform === 'win32' ? p.pid : -p.pid, 'SIGKILL') } catch { p.kill('SIGKILL') } }
for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => { for (const p of running) stop(p); process.exit(130) })
/** A group that says nothing for so many seconds waits for something that never comes: every test tells when it is over. It is stopped then, with all that belongs to it, and shows what it had said. How long it takes in all says nothing: some machines are slow. */
const SILENCE = 600
/** All that belongs to a group, with how long each has been there and how much of that it has worked: whoever has done nothing is what the others wait for. */
const family = (p) => { try { return execFileSync('ps', process.platform === 'darwin' ? ['-g', String(p.pid), '-o', 'pid,ppid,etime,time,stat,command'] : ['--forest', '-g', String(p.pid), '-o', 'pid,ppid,etime,time,stat,args'], { encoding: 'utf8', timeout: 5000 }).split('\n').map((l) => l.slice(0, 230)).join('\n') } catch { return '' } }
const run = ({ name, args, env }) => new Promise((res) => {
  const t = Date.now(), p = spawn(process.execPath, args, { cwd: ROOT, detached: process.platform !== 'win32', env: { NODE_COMPILE_CACHE: path.join(ROOT, '.cache', 'node'), ...process.env, ...env, FORCE_COLOR: '0' } }); let out = '', end
  const hear = (d) => { out += d; clearTimeout(end); end = setTimeout(() => { out += `\n✖ stopped: it had said nothing for ${SILENCE} seconds, so something it waits for never happens. These were there:\n${family(p)}\n`; stop(p) }, SILENCE * 1000) }; hear(''); running.add(p); p.stdout.on('data', hear); p.stderr.on('data', hear)
  p.on('close', (code) => { clearTimeout(end); running.delete(p); const ok = code === 0; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}  (${((Date.now() - t) / 1000).toFixed(1)} s)`); if (log || !ok) console.log(out.split('\n').filter((l) => l && !(log ? /^ℹ/ : /^ℹ|^✔/).test(l)).slice(0, log ? undefined : 60).map((l) => '     ' + l).join('\n')); res(ok) })
})
/** No more parts than tests: one without any would open its browser and never end. */
const count = (f) => fs.readFileSync(path.join(ROOT, 'tests', f), 'utf8').match(/^test\(/gm)?.length ?? 1
const every = [...(only.length ? [] : [{ name: 'generated files', args: ['tools/gen-schemas.mjs', '--check'] }, { name: 'types', args: ['node_modules/typescript/bin/tsc', '-p', 'tsconfig.json'] }]), ...files.flatMap((f) => { const group = f.slice(0, -9), n = cores >= 12 ? Math.min(5, count(f), Math.ceil((COST[group] ?? 5) / 45)) : 1; return Array.from({ length: n }, (_, i) => ({ name: `tests/${f}${n > 1 ? ` ${i + 1}/${n}` : ''}`, group, share: n, args: ['--test', `tests/${f}`], env: { PART: `${i + 1}/${n}` } })) })]
// The dearest first, each to the part with the least to do.
const load = Array(parts).fill(0), jobs = every.map((j) => ({ ...j, cost: costOf(j.group) / (j.share ?? 1) })).sort((a, b) => b.cost - a.cost).filter((j) => { const p = load.indexOf(Math.min(...load)); load[p] += j.cost; return p === part - 1 })
const results = [], work = async (list, n) => { let next = 0; await Promise.all(Array.from({ length: n }, async () => { while (next < list.length) results.push(await run(list[next++])) })) }, alone = (j) => cores < 12 && QUIET.test(j.group)
await work(jobs.filter((j) => !alone(j)), lanes); await work(jobs.filter(alone), 1)
const bad = results.filter((r) => !r).length; console.log(`${results.length - bad} of ${results.length} passed in ${((Date.now() - t0) / 1000).toFixed(0)} s`); process.exit(bad ? 1 : 0)
