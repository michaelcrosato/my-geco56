// For a while only: now and then a game hangs on a real card when several start side by side. This repeats that moment, says how far each came, and when one stands still it asks the system what its processes are doing.
import fs from 'node:fs'
import { execFileSync } from 'node:child_process'
const { play } = await import('../tests/harness.mjs'), text = fs.readFileSync('tests/rooms.test.mjs', 'utf8'), { KINDS, level } = new Function(text.slice(text.indexOf('const MAP'), text.indexOf('\n', text.indexOf('const level = '))) + '\nreturn { KINDS, level }')()
fs.mkdirSync('out', { recursive: true }); const t0 = Date.now(), at = new Map(), say = (i, what) => { at.set(i, [what, Date.now()]); console.log(`${((Date.now() - t0) / 1000).toFixed(1).padStart(7)} s  ${i}: ${what}`) }
const code = level('plant', KINDS.plant), sh = (c, ...a) => { try { return execFileSync(c, a, { encoding: 'utf8', timeout: 60000, maxBuffer: 5e7 }) } catch (e) { return String(e.stdout || e.message) } }
const once = async (i) => {
  say(i, 'opens'); const s = await play(code, { config: "look: 'horror'", sees: true, page: { width: 320, height: 180 }, tool: { quality: 'low' } }); say(i, 'is there'); await s.run(0.3); say(i, 'has played')
  await s.eval((g) => { const r = g.state.l.rooms.find((r) => r.theme === 'roofyard'); g.camera.look([r.center.x, 4.6, r.center.z], [r.center.x + 1, 6.4, r.center.z], 50); g.render.pipeline.cut?.() }); await s.run(0.5); say(i, 'has looked'); await s.page.screenshot(); say(i, 'has its picture'); await s.close(); say(i, 'done')
}
let seen = 0; const watch = setInterval(() => {
  const stuck = [...at].filter(([, [w, t]]) => w !== 'done' && Date.now() - t > 75000); if (!stuck.length || seen > 1) return; seen++; console.log(`== still for 75 s: ${stuck.map(([i, [w]]) => `${i} after "${w}"`).join(', ')}`)
  const ps = sh('ps', '-axo', 'pid,ppid,%cpu,etime,command').split('\n').filter((l) => /chrome|MTLCompiler/i.test(l) && !/ps -axo/.test(l)); console.log(ps.map((l) => l.slice(0, 200)).join('\n'))
  for (const l of ps.filter((l) => /type=gpu-process|type=renderer|MTLCompiler/.test(l)).slice(0, 6)) { const pid = l.trim().split(/\s+/)[0], out = `out/sample-${seen}-${pid}.txt`; sh('sudo', 'sample', pid, '3', '-file', `${process.cwd()}/${out}`); sh('sudo', 'chmod', '644', out) }
  if (seen > 1) setTimeout(() => process.exit(0), 5000)
}, 5000)
const until = Date.now() + 12 * 60e3; let i = 0; while (Date.now() < until) { const many = i % 2 ? 3 : 1; await Promise.all(Array.from({ length: many }, () => once(i++))) } clearInterval(watch); console.log(`${i} starts, none hung`); process.exit(0)
