// Ordinary running: somebody seen from behind goes from place to place by the ways that the path finder knows, the same in the world whatever
// the view does. How much does the view turn, rise and move by itself meanwhile, how near and how steep is it, and for how long is she hidden?
//   node pipeline/handoff/tools/seen/ways.mjs playground --minutes 3 --seeds 1-6 [--walk] [--mouse]      one process for each seed, a minute or two
// Before and after: WT=<worktree with the old state> node ... . Games: playground dungeon haunted cab (games.mjs).
import { fork } from 'node:child_process'
import { fileURLToPath } from 'node:url'
const args = process.argv.slice(2), name = args[0], opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : args[i + 1] }, STEPS = +opt('minutes', 3) * 3600, [A, B = A] = opt('seeds', '1-4').split('-').map(Number), F = (v, n = 2) => +v.toFixed(n), WALK = args.includes('--walk')
async function one(seed) {
  const { GAMES, dice, opens } = await import('./games.mjs'), { drawn } = await import('./drawn.mjs'), G = GAMES[name], s = await G.start(), { g } = s, h = g.player.entity, rig = g.player.camera, cam = rig.three, I = g.player.input, D = drawn(g), rnd = dice(seed * 77777), show = opens(g, rig); g.inputs.devices.keys.movedAt = args.includes('--mouse') ? 1e15 : -1e15
  const spot = () => { for (let i = 0; i < 50; i++) { const p = G.place(g, h, rnd); if (p && !/water|top/.test(p[3])) return p } }, [x, y, z] = spot(); h.pos.set(x, y + 0.05, z); h._snap(); rig.yaw = h.yaw; rig.cut(); for (let i = 0; i < 30; i++) { I.set({ dir: { x: 0, z: 0 } }); await s.tick(1); s.frame() }
  let n = 0, turn = 0, turns = 0, spins = false, quiet = 0, nods = 0, near = 0, steep = 0, looks = 0, hid = 0, lost = 0, was = null; const speeds = []
  while (n < STEPS) {
    const to = spot(), way = to && g.path(h.pos, to.slice(0, 3)); if (!way?.length) { if (++lost > 60) break; continue } const sprint = !WALK && rnd() < 0.25, push = WALK ? 0.35 : 1, last = h.pos.clone(); let i = 0, still = 0
    while (i < way.length && n < STEPS) {
      const p = way[i], dx = p.x - h.pos.x, dz = p.z - h.pos.z, l = Math.hypot(dx, dz); if (l < (i === way.length - 1 ? 0.4 : 0.8)) { i++; continue } I.set({ dir: { x: dx / l * push, z: dz / l * push }, hold: sprint ? ['sprint'] : [] }); await s.tick(1); s.frame(); show(); n++
      const r = cam.position.clone().sub(h.drawnAt), q = { r, yaw: rig.yaw, pitch: -Math.asin(cam.getWorldDirection(h.pos.clone()).y) }; near += r.length() < 2.2; steep += q.pitch > 1
      if (was) { const w = Math.abs(Math.atan2(Math.sin(q.yaw - was.yaw), Math.cos(q.yaw - was.yaw))); turn += w; nods += Math.abs(q.pitch - was.pitch); speeds.push(r.distanceTo(was.r) * 60); if (w * 60 > 0.12) { if (!spins) turns++; spins = true; quiet = 0 } else if (++quiet > 15) spins = false } was = q
      if (n % 12 === 0 && r.length() < 12) { looks++; hid += D.seen(h, cam).share < 0.25 } still = h.pos.distanceTo(last) < 0.01 ? still + 1 : Math.max(0, still - 2); last.copy(h.pos); if (still > 90) break /* she runs against something */
    }
  }
  speeds.sort((a, b) => a - b); const m = n / 3600
  return { seed, 'turned by itself, rad a minute': turn / m, 'sets out to turn, a minute': turns / m, 'nods, rad a minute': nods / m, 'eye against her, m/s: fastest of 100': speeds[Math.floor(speeds.length * 0.99)] ?? 0, 'near (2.2 m), of 100': 100 * near / n, 'steep (over 1 rad), of 100': 100 * steep / n, 'hidden, of 100': 100 * hid / Math.max(1, looks), errors: s.errors().slice(0, 2) }
}
if (process.send) process.on('message', async (k) => { try { process.send(await one(k)) } catch (e) { process.send({ seed: k, errors: [String(e.stack)] }) } setTimeout(() => process.exit(0), 50) })
else {
  const all = await Promise.all(Array.from({ length: B - A + 1 }, (_, k) => new Promise((done) => { const c = fork(fileURLToPath(import.meta.url), args); c.on('message', done); c.on('exit', () => done({ seed: A + k, errors: ['Ended without a word.'] })); c.send(A + k) }))), E = all.flatMap((r) => r.errors), good = all.filter((r) => Object.keys(r).length > 2); if (E.length) console.log('ERRORS', E.join('\n').slice(0, 1500))
  if (good.length) console.log(name, JSON.stringify(Object.fromEntries(Object.keys(good[0]).filter((k) => !/seed|errors/.test(k)).map((k) => [k, F(good.reduce((a, r) => a + r[k], 0) / good.length)])), null, 1))
}
