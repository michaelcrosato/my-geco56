// The finished files in the real Safari of this Mac, played as a player would. node look-safari.mjs <out folder> <example…>
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { execFileSync, spawn } from 'node:child_process'
const [out, ...games] = process.argv.slice(2), wait = (ms) => new Promise((r) => setTimeout(r, ms)), dir = path.resolve(out); fs.mkdirSync(dir, { recursive: true })
try { console.log(execFileSync('defaults', ['read', '/Applications/Safari.app/Contents/Info', 'CFBundleShortVersionString']).toString().trim(), execFileSync('sw_vers').toString().replace(/\s+/g, ' ')) } catch (e) { console.log(String(e)) }
for (const g of games) { try { execFileSync('./geco', ['build', 'examples/' + g, '--out', path.join(dir, g + '.html'), '--fast'], { stdio: 'pipe' }) } catch (e) { console.log(g, 'was not built', String(e.stdout ?? e).slice(-600)) } }
const server = http.createServer((q, r) => { const f = path.join(dir, decodeURIComponent(q.url.split('?')[0])); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end(); return } r.writeHead(200, { 'content-type': 'text/html' }); fs.createReadStream(f).pipe(r) }).listen(8123)
try { execFileSync('sudo', ['safaridriver', '--enable'], { stdio: 'pipe', timeout: 20000 }) } catch (e) { console.log('enable:', String(e.stderr ?? e).slice(0, 300)) }
const driver = spawn('safaridriver', ['-p', '4445'], { stdio: 'inherit' }); await wait(3000)
const ask = async (method, at, body) => { const r = await fetch('http://localhost:4445' + at, { method, body: body && JSON.stringify(body), headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(120000) }), j = await r.json(); if (j.value?.error) throw new Error(`${j.value.error}: ${j.value.message}`.slice(0, 500)); return j.value }
let session; try { session = (await ask('POST', '/session', { capabilities: { alwaysMatch: { browserName: 'safari' } } })).sessionId } catch (e) { console.log('no session:', String(e)); driver.kill(); process.exit(0) }
const at = '/session/' + session, js = (script, ...args) => ask('POST', at + '/execute/sync', { script, args }), later = (script, ...args) => ask('POST', at + '/execute/async', { script, args }), shot = async (name) => fs.writeFileSync(path.join(dir, name + '.png'), Buffer.from(await ask('GET', at + '/screenshot'), 'base64'))
await ask('POST', at + '/timeouts', { script: 60000, pageLoad: 120000 }); await ask('POST', at + '/window/rect', { width: 1300, height: 800 }).catch((e) => console.log(String(e)))
for (const g of games) { if (!fs.existsSync(path.join(dir, g + '.html'))) continue; try {
  const t0 = Date.now(); await ask('POST', at + '/url', { url: `http://localhost:8123/${g}.html` }); let s; const said = () => js("const g = window.__geco, f = document.querySelector('.geco-failed'); return { ready: !!(g && g.ready), failed: f && f.innerText, webgpu: !!navigator.gpu, reports: g ? g.reports : null }")
  for (let i = 0; i < 90; i++) { s = await said(); if (s.ready || s.failed) break; await wait(1000) }
  console.log(`== ${g}: ${s.ready ? 'ready' : 'NOT ready'} after ${((Date.now() - t0) / 1000).toFixed(1)} s`, JSON.stringify(s).slice(0, 1500)); if (s.failed) { await shot(g + '-failed'); continue }
  console.log('  ', JSON.stringify(await js("const r = window.__geco.g.render, c = r.gpu.card; return { kind: c.kind, name: String(c.name || c.label || ''), quality: r.pipeline.quality.name, marks: performance.getEntriesByType('mark').map((m) => m.name.replace('geco ', '') + ' ' + (m.startTime / 1000).toFixed(1)).join(', ') }")).slice(0, 900)); await wait(1500); await shot(g + '-title')
  const button = await ask('POST', at + '/element', { using: 'css selector', value: '.ui-home .ui-btn' }).then((e) => Object.values(e)[0]).catch(() => null); if (button) { await ask('POST', `${at}/element/${button}/click`, {}).catch((e) => console.log('click:', String(e))); await wait(5000) }
  await shot(g + '-play'); console.log('  ', JSON.stringify(await later("const done = arguments[arguments.length - 1]; let n = 0; const t = performance.now(), f = () => { n++; if (performance.now() - t < 4000) requestAnimationFrame(f); else done({ fps: Math.round(n / 4), scene: window.__geco.g.sceneName, time: window.__geco.g.time, ms: window.__geco.g.render.info.ms, late: window.__geco.g.render.info.late, reports: window.__geco.reports }) }; requestAnimationFrame(f)")).slice(0, 1800)); await wait(2000); await shot(g + '-later')
} catch (e) { console.log(g, String(e.stack ?? e).slice(0, 900)); await shot(g + '-error').catch(() => {}) } }
await ask('DELETE', at).catch(() => {}); driver.kill(); server.close(); process.exit(0)
