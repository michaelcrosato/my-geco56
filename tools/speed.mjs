// What a player feels, for people who work on the engine: node tools/speed.mjs kart town eval/results/f2/source/sumo
// How long a game takes to build. How long it takes from opening its file to the first picture, on a card that has never seen its shaders (cold) and on the next visit (warm), and from Play into the game.
// How evenly pictures come while the computer plays it in real time, on a display that shows 60 a second: on average, the slowest hundredth of them, the slowest of all, and how many were missed.
// room: how many there could be a second if no display held them back, by what script and card work on each, again on average, for the slowest hundredth and for the slowest.
// --seconds 15  --size 1920x1080  --quality high  --device phone  --slow 4 (a processor so many times slower)  --free (as many pictures as there can be)  --net 50 (from a server, so many megabits a second)
// --only build,start,play  --visit cold,warm  --top 25 (where the time of the page's own thread goes in play; with --at start while it opens, with --at go from Play into the game; --by file: file by file)  --worst 6 (the slowest pictures: when each came, and what the page's own thread did just then)  --json file.json  --against file.json (an earlier one: shows both)
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright-core'
import { asForPlayers, browser, closeBrowser, DEVICES, findPlace, line, readMap } from './browser.mjs'
import { buildGame, findGame, ROOT } from './build.mjs'
import { openPlay } from './session.mjs'

const given = process.argv.slice(2), take = (name, or) => { const i = given.indexOf(name); return i < 0 ? or : given.splice(i, 2)[1] }, flag = (name) => { const i = given.indexOf(name); return i >= 0 && !!given.splice(i, 1) }
const seconds = +take('--seconds', 15), size = take('--size'), device = take('--device', 'desktop'), quality = take('--quality', device === 'desktop' ? 'high' : 'medium'), slow = +take('--slow', 1), free = flag('--free'), net = +take('--net', 0), only = take('--only', 'build,start,play').split(','), ways = take('--visit', 'cold,warm').split(','), top = +take('--top', 0), at = take('--at', 'play'), by = take('--by', 'function'), worst = +take('--worst', 0), json = take('--json'), against = take('--against'), names = given
const d = DEVICES[device], [width, height] = size ? size.split('x').map(Number) : device === 'desktop' ? [1920, 1080] : [d.width, d.height], FREE = !free ? [] : ['--disable-frame-rate-limit', '--disable-gpu-vsync'], wait = (ms) => new Promise((r) => setTimeout(r, ms))
asForPlayers(FREE)
/** A display that is asleep may say again and again that it was plugged in. The desktop then asks all of them, and for a tenth of a second every program waits for the graphics card. Linux tells when; pictures of such a moment do not count. */
const shakes = [], ear = process.platform === 'linux' ? spawn('stdbuf', ['-oL', 'udevadm', 'monitor', '--kernel', '--subsystem-match=drm'], { stdio: ['ignore', 'pipe', 'ignore'] }) : undefined; ear?.on('error', () => {}); ear?.stdout.on('data', (d) => { if (/^KERNEL\[/m.test(d)) shakes.push(Date.now()) })
const calm = (end, ms) => !shakes.some((x) => end > x - 60 && end - ms < x + 400)

/** The page's own thread, function by function: milliseconds in each, without what it calls. */
const listen = async (cdp, every = 200) => { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: every }); await cdp.send('Profiler.start') }, heard = async (cdp) => (await cdp.send('Profiler.stop')).profile
/** Gives every node of a profile its name: the function and its line in the engine or the game. */
function namer(profile, built) {
  const map = built.map && readMap(built.map, true), byId = new Map(profile.nodes.map((x) => [x.id, x])), above = new Map(profile.nodes.flatMap((x) => (x.children ?? []).map((c) => [c, x]))), named = new Map()
  const ours = (c) => /^game\.html/.test(c.url), at = (c) => map && ours(c) && c.functionName !== 'Math.pow' ? findPlace(map, c.lineNumber - built.lineOffset, c.columnNumber + 1) : null
  /** What the browser or a detour of the build does counts for whoever asks for it. */
  const name = (x) => { let k = named.get(x); if (k !== undefined) return k; const c = x.callFrame, p = at(c), file = p && path.relative(ROOT, path.resolve(built.cwd, p[0])), up = above.get(x.id); k = !p ? /^(file|http)/.test(c.url) ? 'the page itself: its first screen, unpacking and reading the program' : `${c.functionName || c.url}${up && !/^\(/.test(up.callFrame.functionName) && !/^\(/.test(c.functionName) ? ` ← ${name(up)}` : ''}` : by === 'file' ? file : `${c.functionName || 'a function'}  ${file}:${p[1]}`; named.set(x, k); return k }
  return { name, byId, above }
}
function where(profile, built, n) {
  const { name, byId } = namer(profile, built), own = new Map(); let all = 0
  profile.samples.forEach((id, i) => { const ms = (profile.timeDeltas[i] ?? 0) / 1000, x = byId.get(id); if (/^\((idle|program|root)\)$/.test(x.callFrame.functionName)) return; all += ms; const k = name(x); own.set(k, (own.get(k) ?? 0) + ms) })
  return { all, list: [...own].sort((a, b) => b[1] - a[1]).slice(0, n) }
}
/** What went on in single pictures: [end, milliseconds] of each by the page's clock. The way down to where most of the time went, and the functions that took it. */
function when(profile, built, pictures) {
  const { name, byId, above } = namer(profile, built), mark = new Set(profile.nodes.filter((x) => x.callFrame.functionName === '__gecoClock').map((x) => x.id)), at = []; let t = 0; for (const d of profile.timeDeltas) at.push((t += d) / 1000)
  const first = profile.samples.findIndex((id) => mark.has(id)); if (first < 0) return pictures.map(() => undefined); const off = at[first] - built.clock
  return pictures.map(([end, ms]) => {
    const own = new Map(), whole = new Map(), quiet = { idle: 0, garbage: 0, browser: 0 }; let all = 0
    for (let i = 0; i < at.length; i++) {
      const now = at[i] - off; if (now <= end - ms || now > end) continue; const d = Math.min((profile.timeDeltas[i + 1] ?? 0) / 1000, end - now), x = byId.get(profile.samples[i]), f = x.callFrame.functionName; if (f === '(idle)') { quiet.idle += d; continue } all += d
      if (f === '(program)') { quiet.browser += d; continue } if (f === '(garbage collector)') quiet.garbage += d; own.set(name(x), (own.get(name(x)) ?? 0) + d); for (let y = x; y; y = above.get(y.id)) whole.set(y.id, (whole.get(y.id) ?? 0) + d)
    }
    const way = []; let here = profile.nodes[0]; for (;;) { const next = (here.children ?? []).map((c) => [whole.get(c) ?? 0, c]).sort((a, b) => b[0] - a[0])[0]; if (!next || next[0] < Math.max(2, all * 0.3)) break; here = byId.get(next[1]); const n = name(here); if (way.at(-1)?.[0] !== n) way.push([n, next[0]]) }
    return { all, ...quiet, way, own: [...own].sort((a, b) => b[1] - a[1]).slice(0, 7) }
  })
}
/** Opens a file as a player does, in a browser that keeps what it learns in dir. Gives the milliseconds from opening it to each step of the start. */
async function visit(dir, built, play) {
  const how = (await browser()).how, env = { ...process.env, ...how.env, __GL_SHADER_DISK_CACHE_PATH: dir }; fs.mkdirSync(dir, { recursive: true })
  const ctx = await chromium.launchPersistentContext(path.join(dir, 'profile'), { executablePath: how.exe, headless: true, env, args: [...how.args, '--autoplay-policy=no-user-gesture-required', '--mute-audio', '--hide-scrollbars', '--force-color-profile=srgb'], viewport: { width, height }, deviceScaleFactor: size ? 1 : d.dpr ?? 1, hasTouch: !!d.touch, isMobile: !!d.touch, userAgent: d.ua }); let server
  try {
    const page = ctx.pages()[0] ?? await ctx.newPage(), cdp = await line(page); page.setDefaultTimeout(180000); if (slow > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: slow })
    await page.addInitScript((quality) => { window.__GECO_TOOL = { seed: 7, mute: true, quality }; const w = setInterval(() => { const r = document.getElementById('geco'); if (!r) return; clearInterval(w); r.addEventListener('geco-ready', () => { window.__ready = performance.now() }) }, 1) }, quality)
    let url = pathToFileURL(built.file).href; if (net) { const data = fs.readFileSync(built.file), bit = net * 1e6 / 8 / 50; server = http.createServer(async (q, r) => { if (q.url !== '/') { r.statusCode = 404; return r.end() } r.setHeader('content-type', 'text/html; charset=utf-8'); const t = performance.now(); for (let at = 0; at < data.length && !r.destroyed;) { const to = Math.min(data.length, Math.ceil((performance.now() - t) / 20 + 1) * bit); if (to > at) { r.write(data.subarray(at, to)); at = to } await wait(20) } r.end() }).listen(0); await new Promise((r) => server.once('listening', r)); url = `http://localhost:${server.address().port}/` }
    if (top && at === 'start') await listen(cdp)
    await wait(800) /* the browser itself has started by then */; await page.goto(url, { waitUntil: 'commit' }); await page.waitForFunction(() => window.__ready || window.__geco?.failed); let profile = top && at === 'start' ? await heard(cdp) : undefined
    const r = await page.evaluate(() => ({ ready: window.__ready, scene: __geco.g.sceneName, marks: performance.getEntriesByType('mark').filter((m) => m.name.startsWith('geco ')).map((m) => [m.name.slice(5), m.startTime]), paint: performance.getEntriesByName('first-contentful-paint')[0]?.startTime }))
    // From the title into the game, as a click on Play does it: there when the curtain begins to open. From that very moment on the pictures are timed.
    if (play && r.scene !== 'play') { await wait(1200); if (top && at === 'go') await listen(cdp); r.play = await page.evaluate(async () => {
        const g = __geco.g, { gpu } = g.render, { emit } = g, { sent } = gpu, t = performance.now(), n = performance.getEntriesByType('mark').length, S = window.__opened = { at: 0, late: 0, there: 0, gaps: [] }; let drew = false, last = 0
        gpu.sent = function () { drew = true; return sent.call(this) }; g.emit = function (k, way, ...a) { if (k === 'fade' && way === 'in' && g.sceneName === 'play' && !S.at) { S.at = last = performance.now(); S.late = gpu.pending(true).length; drew = false } return emit.call(this, k, way, ...a) }
        requestAnimationFrame(function beat(at) { if (S.at && at - S.at > 5000) { gpu.sent = sent; g.emit = emit; S.done = true; return } requestAnimationFrame(beat); if (!S.at || at <= last) return; if (!S.there && !gpu.pending(true).length) S.there = at - S.at; if (drew) { drew = false; S.gaps.push([performance.timeOrigin + at, at - last]); last = at } })
        ;(g.ui?.shell?.go ? g.ui.shell : g).go('play', g.ui?.shell?.chosen?.('play', {}) ?? {}); while (!S.at) { if (performance.now() - t > 120000) throw new Error('The curtain never opened.'); await new Promise((r) => requestAnimationFrame(r)) }
        return { ms: S.at - t, marks: performance.getEntriesByType('mark').slice(n).map((m) => [m.name.replace('geco ', ''), m.startTime - t]) } }); if (top && at === 'go') profile = await heard(cdp)
      Object.assign(r.play, await page.evaluate(async () => { const S = window.__opened; while (!S.done) await new Promise((r) => setTimeout(r, 50)); return { late: S.late, there: S.there, gaps: S.gaps } })); const l = r.play.gaps.filter((x) => calm(...x)).map((x) => x[1]); delete r.play.gaps; r.play.missed = l.reduce((n, x) => n + Math.max(0, Math.round(x * 0.06) - 1), 0); r.play.worst = Math.max(...l) }
    r.shaders = await page.evaluate(() => __geco.g.render.info.shaders); if (profile) r.where = where(profile, built, top); return r
  } finally { await ctx.close(); server?.close() }
}
/** The computer plays in real time, and every picture is timed. Pictures of a change of scene do not count: something else is on the screen then. */
const PLAY = (seconds) => `async (t, g) => {
  const S = window.__speed = { ms: [], script: [], card: [], wall: [], game: [], turns: 0 }, gpu = g.render.gpu, sent = gpu.sent; let last = 0, drew = false, thinks = 0; const end = performance.now() + ${seconds * 1000 + 1500}, on = () => performance.now() < end
  gpu.sent = function () { drew = true; return sent.call(this) } // the engine leaves a picture out while the card is behind: only those that are drawn count
  const beat = (t) => { if (!on()) return; requestAnimationFrame(beat); const now = ${free} ? performance.now() : t /* when the display wanted it */, still = g._leaving || !(g.time > 0.2) || g.hurry > 1 /* a film is wound on */ || thinks > 0 && thinks-- > 0; if (still) { last = 0; return } S.turns++; if (!drew) return; drew = false; if (last && performance.now() > end - ${seconds * 1000}) { S.ms.push(now - last); S.wall.push(performance.timeOrigin + now); S.script.push(g.work ?? 0); S.card.push(g.render.info.ms ?? 0); S.game.push(g.time) } last = now }; requestAnimationFrame(beat)
  const board = !g.players[0]?.entity && (g.towns?.length || g.sieges?.length || g.builders?.length || g._pickers?.length || g.battles?.length || g.campaigns?.length), town = g.towns?.[0], hands = async () => { t.bot.quick = false /* no battles tried out without pictures, nothing answered before it could be read: somebody watches */; while (town && on()) { await new Promise((r) => setTimeout(r, 1500)); last = 0 /* to think about it is not the game's work */; town.mayor('careful'); town.rule(99); town.mayor(false) /* else time would run twenty times as fast */ } while (on()) { const a = g.player?.entity && g.autopilot(g.player); if (a && !a.$timed) { const { can } = a; a.$timed = true; a.can = (x) => { thinks = 2 /* which way leads to what it sees somebody who plays knows by looking: this is not the game's work either, and it may hold up the next picture as well */; return can.call(a, x) } } await (g.race?.now?.people ? t.drive({ skill: 1 }) : board ? t.command({ seconds: 900 }) : t.explore({ seconds: ${seconds * 3} })); if (g.over) { g.restart(); while (g._leaving || !(g.time > 0)) await new Promise((r) => setTimeout(r, 50)) } else await new Promise((r) => setTimeout(r, 200)) } }
  void hands().catch((e) => { S.note = String(e?.message ?? e).split('\\n')[0] }); while (on()) await new Promise((r) => setTimeout(r, 50)); S.late = g.render.info.late ?? []; S.quality = g.render.quality.name; S.w = g.render.canvas.width; S.h = g.render.canvas.height; S.calls = g.render.info.calls; S.triangles = g.render.info.triangles; S.at = g.time }`
export function pace(ms) {
  const l = [...ms].sort((a, b) => b - a), sum = (a) => a.reduce((n, x) => n + x, 0), worst = (share) => { const n = Math.max(1, Math.round(l.length * share)); return 1000 * n / sum(l.slice(0, n)) }
  return { pictures: l.length, avg: 1000 * l.length / sum(l), low: worst(0.01), lowest: worst(0.001), min: 1000 / l[0], mid: l[l.length >> 1], p99: l[Math.floor(l.length * 0.01)], worst: l[0], missed: l.reduce((n, x) => n + Math.max(0, Math.round(x * 0.06) - 1), 0) }
}
function slowest(S, profile, built) {
  const list = S.ms.map((ms, i) => [ms, i]).sort((a, b) => b[0] - a[0]).slice(0, worst).filter(([ms]) => ms > 20), all = when(profile, built, list.map(([ms, i]) => [S.wall[i] - S.from, ms]))
  return list.map(([ms, i], k) => ({ ms, at: S.game[i], script: S.script[i], card: S.card[i], ...all[k] }))
}
async function play(built) {
  const s = await openPlay(built, { live: true, device, ...(size || device === 'desktop' ? { page: { width, height } } : {}), tool: { scene: 'play', quality } })
  try {
    if (s.state !== 'ready') throw new Error(s.state); const cdp = await line(s.page); if (slow > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: slow })
    if (top && at === 'play' || worst) await listen(cdp, 250); if (worst) built.clock = await s.page.evaluate(() => { const t = performance.now(); function __gecoClock() { while (performance.now() - t < 12) Math.sqrt(t) } __gecoClock(); return t })
    const r = await s.pilot(PLAY(seconds), { limit: seconds * 3 + 30 }), profile = top && at === 'play' || worst ? await heard(cdp) : undefined; if (r.error) throw new Error(r.error.message); const S = await s.page.evaluate(() => ({ ...window.__speed, from: performance.timeOrigin })), all = S.ms.length; for (let i = all; i--;) if (!calm(S.wall[i], S.ms[i])) for (const l of [S.ms, S.wall, S.script, S.card, S.game]) l.splice(i, 1); const mean = (l) => l.reduce((a, x) => a + x, 0) / l.length
    return { ...pace(S.ms), room: pace(S.script.map((x, i) => Math.max(x, S.card[i], 0.1))), script: mean(S.script), script99: [...S.script].sort((a, b) => b - a)[Math.floor(S.script.length * 0.01)], card: mean(S.card), late: S.late, shaken: all - S.ms.length, note: S.note, quality: S.quality, w: S.w, h: S.h, calls: S.calls, triangles: S.triangles, at: S.at, problems: (await s.problems()).map((p) => p.text.split('\n')[0]).slice(0, 3), ...(profile && top ? { where: where(profile, built, top) } : {}), ...(worst ? { slowest: slowest(S, profile, built) } : {}) }
  } finally { await s.close() }
}

const f = (x, n = 0) => typeof x === 'number' && Number.isFinite(x) ? x.toFixed(n) : '-', was = against ? JSON.parse(fs.readFileSync(against, 'utf8')) : {}, out = {}, tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'geco-speed-')), show = (w, all) => { console.log(`  ${f(all, 0)} ms of the page's own thread:`); for (const [k, ms] of w) console.log(`  ${f(ms, 1).padStart(8)} ms ${f(ms / all * 100, 1).padStart(5)}%  ${k}`) }
const then = (n, k, now, digits) => { const x = k.split('.').reduce((o, i) => o?.[i], was[n]); return typeof x === 'number' ? `${f(x, digits)}→${f(now, digits)}` : f(now, digits) }
try {
  for (const name of names) {
    const game = findGame(name), id = game.name, r = out[id] = {}; let built
    { const t = performance.now(); built = await buildGame(game); r.build = performance.now() - t; r.mb = fs.statSync(built.file).size / 1e6 }
    if (only.includes('build')) { const t = performance.now(); await buildGame(game); r.again = performance.now() - t; console.log(`${id.padEnd(16)} build ${then(id, 'build', r.build)} ms, again ${then(id, 'again', r.again)} ms, ${then(id, 'mb', r.mb, 1)} MB`) }
    if (only.includes('start') && !ways.includes('cold')) await visit(path.join(tmp, id), built, true) // a next visit needs one before it
    if (only.includes('start')) for (const way of ways) try {
      const x = r[way] = await visit(path.join(tmp, id), built, true), steps = (l) => l.map(([k, t], i) => `${k} ${f(t - (l[i - 1]?.[1] ?? 0))}`).join(', ')
      console.log(`${id.padEnd(16)} ${way}: first words ${f(x.paint)}, ready after ${then(id, `${way}.ready`, x.ready)} ms (${steps(x.marks)})${x.play ? `; Play ${then(id, `${way}.play.ms`, x.play.ms)} ms (${steps(x.play.marks)}), then in 5 s ${then(id, `${way}.play.missed`, x.play.missed)} pictures missed, longest ${then(id, `${way}.play.worst`, x.play.worst)} ms${x.play.late ? `, ${x.play.late} shaders were still on their way for ${f(x.play.there)} ms` : ''}` : ''}`)
      if (x.where) show(x.where.list, x.where.all)
    } catch (e) { console.log(`${id}: ${way}: ${String(e.message ?? e).split('\n')[0].slice(0, 200)}`) }
    if (only.includes('play')) try {
      const p = r.play = await play(built); console.log(`${id.padEnd(16)} fps ${then(id, 'play.avg', p.avg)}, slowest hundredth ${then(id, 'play.low', p.low)}, slowest ${then(id, 'play.min', p.min)}${free ? '' : `, missed ${then(id, 'play.missed', p.missed)} of ${p.pictures}`} | room ${then(id, 'play.room.avg', p.room.avg)}, ${then(id, 'play.room.low', p.room.low)}, ${then(id, 'play.room.min', p.room.min)} | script ${then(id, 'play.script', p.script, 2)} ms, 99% ${then(id, 'play.script99', p.script99, 1)} | card ${then(id, 'play.card', p.card, 2)} ms${p.late.length ? ` | late: ${p.late.join(', ').slice(0, 200)}` : ''}${p.shaken ? ` | ${p.shaken} left out: a display said that it was plugged in` : ''}${p.note ? ` | ${p.note.slice(0, 160)}` : ''}${p.problems.length ? ` | ${p.problems.join(' / ').slice(0, 240)}` : ''}`)
      if (p.where) show(p.where.list, p.where.all)
      for (const x of p.slowest ?? []) { console.log(`  ${f(x.ms)} ms at ${f(x.at, 1)} s of the game: ${f(x.all)} ms of work${x.garbage > 1 ? `, ${f(x.garbage)} of them the garbage collector` : ''}${x.browser > 3 ? `, ${f(x.browser)} the browser itself` : ''}${x.idle > 3 ? `; ${f(x.idle)} ms idle` : ''}`); console.log(`    ${(x.way ?? []).map(([n, ms]) => `${n} ${f(ms)}`).join(' > ')}`); console.log(`    ${(x.own ?? []).map(([n, ms]) => `${f(ms, 1)} ${n}`).join(' | ')}`) }
    } catch (e) { console.log(`${id}: play: ${String(e.message ?? e).split('\n')[0].slice(0, 300)}`) }
  }
  console.log(`${(await browser()).gpu}, ${width} by ${height}, ${device}, ${quality}${slow > 1 ? `, processor ${slow} times slower` : ''}${free ? ', no display holds it back' : ''}${net ? `, ${net} Mbit/s` : ''}`)
} finally { ear?.kill(); await closeBrowser(true); await wait(200); fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5 }); if (json) fs.writeFileSync(json, JSON.stringify(out)) }
