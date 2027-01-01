// Random stops: somebody seen from behind is put somewhere, runs a random way for a moment, lets go, and waits. How much of her is to be seen then?
//   node pipeline/handoff/tools/seen/stops.mjs playground --n 1000 --seed 1 --jobs 6 --list [--mouse] [--out before.json]     about a minute, without pictures
//   node ... stops.mjs playground --jobs 6 --again 439      plays what led to one of them once more, and tells four times a second what one sees of her
// Before and after: WT=<worktree with the old state> node ... . Another number of jobs gives every stop another past (doors, rafts), so leave it.
// Games: playground dungeon haunted cab (games.mjs). What hides her is what is drawn (drawn.mjs), not what the physics knows of.
import { fork } from 'node:child_process'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
const args = process.argv.slice(2), name = args[0], opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : args[i + 1] }, N = +opt('n', 1000), SEED = +opt('seed', 1), JOBS = +opt('jobs', 6), AGAIN = opt('again') === undefined ? undefined : +opt('again'), MOUSE = args.includes('--mouse')
const F = (v, n = 2) => +v.toFixed(n), V = (v, n = 1) => v.toArray().map((x) => F(x, n)).join(' '), turned = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a)), TAU = Math.PI * 2
/** The way of a stop: which directions, how long. Known before she is put down, so that it is the same whatever the engine does. */
const plan = (rnd) => Array.from({ length: 1 + Math.floor(rnd() * 3) }, () => ({ way: Math.floor(rnd() * 8) * Math.PI / 4, push: rnd() < 0.15 ? 0.4 : 1, sprint: rnd() < 0.25, jump: rnd() < 0.08, steps: Math.round((0.3 + rnd() * 0.9) * 60) }))

/** Every so manyth stop, one after the other in one game. */
async function share(k, last = N) {
  const { GAMES, dice, opens } = await import('./games.mjs'), { drawn } = await import('./drawn.mjs'), G = GAMES[name], s = await G.start(), { g } = s, h = g.player.entity, rig = g.player.camera, cam = rig.three, I = g.player.input, D = drawn(g), out = [], jumps = g.inputs.index.has('jump')
  g.inputs.devices.keys.movedAt = MOUSE ? 1e15 : -1e15; const show = opens(g, rig), step = async (o = { dir: { x: 0, z: 0 }, hold: [] }) => { I.set(o); await s.tick(1); s.frame(); show() }, rel = () => cam.position.clone().sub(h.drawnAt), pitch = rig.o.pitch !== undefined ? 0.15 : rig.pitch
  for (let i = k; i < last; i += JOBS) {
    const rnd = dice(SEED * 100003 + i * 7919), ways = plan(rnd), at = G.place(g, h, rnd); if (!at) continue; const yaw = rnd() * TAU - Math.PI, [x, y, z, kind] = at, tells = i === AGAIN
    if (h.sits) h.sits = undefined; h.pos.set(x, y + 0.02, z); h.vel.set(0, 0, 0); h.yaw = yaw; h._snap(); if (h.hp !== undefined) h.hp = h.maxHp ?? h.hp; rig.yaw = yaw; rig.pitch = pitch; rig.cut(); for (let q = 0; q < 24; q++) await step()
    for (const w of ways) for (let q = 0; q < w.steps; q++) { const leaps = w.jump && jumps; await step({ dir: { x: Math.sin(yaw + w.way) * w.push, z: Math.cos(yaw + w.way) * w.push }, hold: [...(w.sprint && w.push === 1 ? ['sprint'] : []), ...(leaps && q < 12 ? ['jump'] : [])], press: leaps && !q ? ['jump'] : [] }) }
    const seen = [], signs = []; let was = rel(), wasYaw = rig.yaw, moves = 0, still = 0, goes = false, late = 0, turns = 0, stopped, swung = 0, fast = 0, looks
    for (let q = 1; q <= 240; q++) {
      await step(); const p = rel(), v = p.distanceTo(was) * 60, r = turned(wasYaw, rig.yaw) * 60; was = p; wasYaw = rig.yaw; turns += r / 60; if (Math.abs(r) > 0.15 && signs.at(-1) !== Math.sign(r)) signs.push(Math.sign(r)); if (q > 150) late = Math.max(late, v, Math.abs(r) * 1.7)
      if (q >= 30 && q % 6 === 0) { const d = cam.getWorldDirection(h.pos.clone()), now = [Math.atan2(d.x, d.z), Math.asin(d.y)]; if (looks) { const a = Math.abs(turned(looks[0], now[0])); swung += a; fast = Math.max(fast, Math.hypot(a, now[1] - looks[1]) * 10) } looks = now }
      if (q > 30) if (v > 0.25 || Math.abs(r) > 0.12) { if (!goes && still > 12) moves++; still = 0; goes = true } else if (++still > 12) goes = false
      if (tells ? q % 15 === 0 : [30, 60, 90, 120, 150, 240].includes(q)) { const S = p.length() > 12 ? { share: 1, by: 'through a door', tall: 0 } : D.seen(h, cam); seen.push([q / 60, F(S.share), S.by]); if (tells) console.log(`${(q / 60).toFixed(2)} s ${h.doing}, shows ${F(S.share)} ${S.by}, ${F(S.tall)} of the picture high, eye ${V(cam.position)}, ${F(p.length(), 1)} m, yaw ${F(rig.yaw)} over ${F(rig.behind.over.x)}; she ${V(h.drawnAt)}`) }
      if (q === 150) stopped = { eye: V(cam.position, 2), far: F(p.length(), 1), pitch: F(-Math.asin(cam.getWorldDirection(h.pos.clone()).y)) }
    }
    out.push({ i, kind, at: V(h.pos, 2), doing: h.doing, seen, moves, turns: signs.length, turned: F(turns), swung: F(swung), fast: F(fast), late: F(late), ...stopped })
  }
  return { out, errors: s.errors().slice(0, 5) }
}
const at = (r, t) => r.seen.find((s) => s[0] === t)
/** What became of them, in numbers. */
function sum(l) {
  const swings = l.filter((r) => r.swung > 0.44 || r.fast > 1.57), hid = (t, k = 0.25) => l.filter((r) => at(r, t)[1] < k).length, part = (f) => F(100 * l.filter(f).length / l.length, 1)
  return { stops: l.length, 'hidden (under a quarter shows) after 1 s': hid(1), '1.5 s': hid(1.5), '2.5 s': hid(2.5), '4 s': hid(4), 'less than half after 2.5 s': hid(2.5, 0.5), 'nearer than 1.6 m': l.filter((r) => r.far < 1.6).length, 'seen from above (over 1 rad)': l.filter((r) => r.pitch > 1).length, 'picture still moves after 2.5 s, of 100': part((r) => r.late > 0.1), 'sets out more than once, of 100': part((r) => r.moves > 1), 'turns to and fro, of 100': part((r) => r.turns > 1), 'swings after 0.5 s: over 25 degrees, or faster than 90 a second': swings.length, 'of these she was in sight (six tenths of her)': swings.filter((r) => at(r, 0.5)[1] >= 0.6).length, 'turned by itself after the stop, rad': F(l.reduce((a, r) => a + Math.abs(r.turned), 0) / l.length) }
}
if (process.send) process.on('message', async (k) => { try { process.send(await share(k)) } catch (e) { process.send({ out: [], errors: [String(e.stack)] }) } setTimeout(() => process.exit(0), 50) })
else if (AGAIN !== undefined) { await share(AGAIN % JOBS, AGAIN + 1); process.exit(0) }
else {
  const t = performance.now(), all = await Promise.all(Array.from({ length: JOBS }, (_, k) => new Promise((done) => { const c = fork(fileURLToPath(import.meta.url), args); c.on('message', done); c.on('exit', () => done({ out: [], errors: ['A share of them ended without a word.'] })); c.send(k) }))), l = all.flatMap((r) => r.out).sort((a, b) => a.i - b.i), errors = [...new Set(all.flatMap((r) => r.errors))], bad = l.filter((r) => at(r, 2.5)[1] < 0.25)
  if (opt('out')) fs.writeFileSync(opt('out'), JSON.stringify(l)); if (errors.length) console.log('ERRORS', errors.join('\n').slice(0, 2000)); console.log(name, JSON.stringify(sum(l), null, 1), `${((performance.now() - t) / 1000).toFixed(0)} s`)
  if (args.includes('--list')) for (const r of l) if (r.swung > 0.44 || r.fast > 1.57) console.log(`${r.i}: swings by ${r.swung} rad, at most ${r.fast} rad/s: ${r.kind}, ${r.doing} at ${r.at}, shows ${r.seen.map((s) => s[1]).join(' ')}`)
  if (args.includes('--list')) for (const r of bad) console.log(`${r.i}: ${r.kind}, ${r.doing} at ${r.at}, shows ${r.seen.map((s) => s[1]).join(' ')}, hidden by ${at(r, 2.5)[2]}, eye ${r.eye}`)
}
