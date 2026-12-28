// Finished files in another browser than Chrome, played as a player would, for people who work on the engine: node tools/others.mjs firefox shapes kart --out folder
// Firefox translates our shaders with a compiler of its own and checks more strictly than Chrome what is handed to the card. safari needs a Mac (and once: sudo safaridriver --enable).
// Says of every game when it was ready, what its card is, how many pictures a second it draws and what it complains about, and keeps pictures of its title and of play. Ends with 1 if one does not start, complains or shows nothing.
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { execFileSync, spawn } from 'node:child_process'
import sharp from 'sharp'
import { buildGame, findGame, ROOT } from './build.mjs'
const given = process.argv.slice(2), i = given.indexOf('--out'), out = path.resolve(i < 0 ? path.join(ROOT, '.cache', 'others') : given.splice(i, 2)[1]), [which = 'firefox', ...names] = given, FOX = which === 'firefox', PORT = FOX ? 4444 : 4445, wait = (ms) => new Promise((r) => setTimeout(r, ms)); fs.mkdirSync(out, { recursive: true })
if (!FOX && which !== 'safari' || !names.length) { console.log('node tools/others.mjs firefox|safari <examples …> [--out folder]'); process.exit(1) }
const version = (bin) => { try { return execFileSync(bin, ['--version'], { timeout: 60000, stdio: 'pipe' }).toString().trim().split('\n')[0] } catch { return '' } }, driver = FOX ? 'geckodriver' : 'safaridriver', fox = ['/Applications/Firefox.app/Contents/MacOS/firefox', 'firefox'].find(version)
if (!version(driver) || FOX && !fox) { console.log(`This machine has no ${version(driver) ? 'Firefox' : driver}.${FOX ? ' On a Mac: brew install geckodriver && brew install --cask firefox' : ' Safari can only be driven on a Mac.'}`); process.exit(1) } console.log(version(driver), FOX ? `· ${version(fox)}` : '')
const files = new Map(); for (const n of names) files.set(`/${n}.html`, (await buildGame(findGame(path.join(ROOT, 'examples', n)))).file)
const server = http.createServer((q, r) => { const f = files.get(q.url); if (!f) { r.writeHead(404); r.end(); return } r.writeHead(200, { 'content-type': 'text/html' }); fs.createReadStream(f).pipe(r) }).listen(8123)
const hand = spawn(driver, FOX ? ['--port', `${PORT}`, '--log', 'fatal'] : ['-p', `${PORT}`], { stdio: 'ignore' }), ask = async (method, at, body) => { const r = await fetch(`http://localhost:${PORT}${at}`, { method, body: body && JSON.stringify(body), headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(150000) }), { value } = await r.json(); if (value?.error) throw new Error(`${value.error}: ${value.message}`.slice(0, 500)); return value }
for (let n = 0; ; n++) try { await ask('GET', '/status'); break } catch (e) { if (n > 40) throw e; await wait(300) }
const wants = FOX ? { browserName: 'firefox', 'moz:firefoxOptions': { ...(fox.startsWith('/') ? { binary: fox } : {}), prefs: { 'dom.webgpu.enabled': true, 'gfx.webgpu.ignore-blocklist': true, 'media.autoplay.default': 0 } } } : { browserName: 'safari' }
const { sessionId } = await ask('POST', '/session', { capabilities: { alwaysMatch: wants } }), at = `/session/${sessionId}`, js = (script, ...args) => ask('POST', `${at}/execute/sync`, { script, args }), later = (script) => ask('POST', `${at}/execute/async`, { script, args: [] })
await ask('POST', `${at}/timeouts`, { script: 60000, pageLoad: 120000 }); await ask('POST', `${at}/window/rect`, { width: 1300, height: 800 }).catch(() => {})
/** A picture of the page, and whether there is anything on the canvas itself: how far its brightness spreads. A card that is behind leaves a picture out, and then there is nothing to read: so it looks a few times. */
const shot = async (name) => {
  fs.writeFileSync(path.join(out, name + '.png'), Buffer.from(await ask('GET', `${at}/screenshot`), 'base64')); let spread = 0
  for (let k = 0; k < 12 && spread < 4; k++) { if (k) await wait(250); const data = await js("const { canvas } = window.__geco.g.render; window.__geco.draw(); return canvas.toDataURL('image/png')"), raw = Buffer.from(data.split(',')[1] ?? '', 'base64'); spread = raw.length ? (await sharp(raw).greyscale().stats()).channels[0].stdev : 0 } return spread
}
let bad = 0; for (const n of names) {
  const t0 = Date.now(), wrong = []; try {
    await ask('POST', `${at}/url`, { url: `http://localhost:8123/${n}.html` }); let s; const said = () => js("const g = window.__geco, f = document.querySelector('.geco-failed'); return { ready: !!(g && g.ready), failed: f ? f.innerText : '', kind: g && g.g && g.g.render ? g.g.render.gpu.card.kind : '', reports: g ? g.reports.filter((r) => r.level === 'error').map((r) => r.text) : [] }")
    for (let k = 0; k < 120; k++) { s = await said(); if (s.ready || s.failed) break; await wait(1000) } const ready = (Date.now() - t0) / 1000; if (!s.ready) throw new Error(s.failed || 'It was not ready after two minutes.')
    await wait(3000); const title = await shot(`${n}-title`); await js("document.querySelector('.ui-home .ui-btn').click()"); await wait(3000); await js("const b = [...document.querySelectorAll('.ui-btn')].find((b) => /^\\s*start\\s*$/i.test(b.innerText)); if (b) b.click()"); await wait(12000)
    const fps = await later('const done = arguments[arguments.length - 1], t = performance.now(); let n = 0; const f = () => { n++; if (performance.now() - t < 4000) requestAnimationFrame(f); else done(Math.round(n / 4)) }; requestAnimationFrame(f)'), play = await shot(`${n}-play`); s = await said(); if (s.kind !== 'webgpu') wrong.push(`it draws with ${s.kind}`); if (Math.min(title, play) < 4) wrong.push(`there is no picture (${title.toFixed(1)} on the title, ${play.toFixed(1)} in play)`); wrong.push(...s.reports)
    console.log(`${wrong.length ? 'FAIL' : 'ok  '} ${n}: ready after ${ready.toFixed(1)} s, ${s.kind}, ${fps} pictures a second`)
  } catch (e) { wrong.push(String(e.message ?? e)); console.log(`FAIL ${n}`) } for (const w of wrong) console.log(`     ${w.slice(0, 900).replace(/\n/g, '\n     ')}`); if (wrong.length) bad++
}
await ask('DELETE', at).catch(() => {}); hand.kill(); server.close(); console.log(`${names.length - bad} of ${names.length} games play in ${which}. Pictures: ${path.relative(process.cwd(), out)}`); process.exit(bad ? 1 : 0)
