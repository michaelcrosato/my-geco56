#!/usr/bin/env node
// Plays any single-file web game in real time, step by step. Used by judges and by people comparing games.
//   node eval/arcade.mjs open a path/to/game.html [--device desktop|phone|portrait|tablet]
//   node eval/arcade.mjs do a 'key Enter; wait 2; shot title; hold KeyW 2; shot; click 640 360; sound 4'
//   node eval/arcade.mjs close a
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
const [cmd, name, ...rest] = process.argv.slice(2), dir = path.join(os.tmpdir(), 'arcade'), info = (n) => path.join(dir, `${n}.json`)
const HELP = `Steps, separated by ; (times in seconds, places in page pixels):
  key Enter            press and release a key (codes: KeyW ArrowUp Space Enter Escape Digit1 ShiftLeft …)
  hold KeyW 2          hold keys for some seconds; several with +: hold KeyW+ShiftLeft 2
  down KeyW / up KeyW  keep a key down across steps
  click 640 360        mouse click;  rclick x y;  mdown / mup;  move x y [seconds];  look dx dy  (mouse movement, for pointer lock)
  tap 200 300          finger tap;  drag x0 y0 x1 y1 [seconds]  finger or mouse drag;  touch x0 y0 x1 y1 seconds  hold a finger moved to x1 y1
  pad a 0.1            hold a controller button (a b x y lb rb lt rt back start up down left right);  stick l|r x y seconds
  text Play            click the element with this text
  wait 2               let the game run
  shot [label]         picture; all pictures of one command come back on one sheet
  sound 4              listen for 4 seconds and describe what is heard
  size 844 390         change the window;  reload;  js <expression>  evaluate and print`
if (cmd === 'serve') await serve(); else if (cmd === 'open') {
  const file = path.resolve(rest[0] ?? ''); if (!name || !fs.existsSync(file)) { console.error('usage: arcade.mjs open <name> <file.html> [--device phone]\n' + HELP); process.exit(2) }
  fs.mkdirSync(dir, { recursive: true }); if (fs.existsSync(info(name))) { console.error(`"${name}" is open already: close it first.`); process.exit(2) }
  const out = fs.openSync(path.join(dir, `${name}.log`), 'w'), p = spawn(process.execPath, [import.meta.filename, 'serve', name, file, ...rest.slice(1)], { detached: true, stdio: ['ignore', out, out] }); p.unref()
  for (let i = 0; i < 900 && !fs.existsSync(info(name)) && p.exitCode === null; i++) await new Promise((r) => setTimeout(r, 200)); console.log(fs.existsSync(info(name)) ? await call(name, 'wait 3; shot after 3 s') + '\n' + HELP : 'It did not open:\n' + fs.readFileSync(path.join(dir, `${name}.log`), 'utf8').slice(-800))
} else if (cmd === 'do') console.log(await call(name, rest.join(' '))); else if (cmd === 'close') { console.log(await call(name, 'quit').catch(() => 'closed')); fs.rmSync(info(name), { force: true }) } else console.log(fs.readFileSync(import.meta.filename, 'utf8').split('\n').slice(1, 6).join('\n') + '\n' + HELP)

function call(n, script) { if (!fs.existsSync(info(n))) throw new Error(`"${n}" is not open. Open it first.`); const { port } = JSON.parse(fs.readFileSync(info(n))); return new Promise((res, rej) => { const q = http.request({ port, method: 'POST', host: '127.0.0.1' }, (r) => { let s = ''; r.on('data', (d) => { s += d }); r.on('end', () => res(s)) }); q.on('error', rej); q.end(script) }) }

async function serve() {
  const { browser } = await import('../tools/browser.mjs'), { sheet } = await import('../tools/sheet.mjs'), { DEVICES } = await import('../tools/browser.mjs')
  const { roomy } = await import('../tools/browser.mjs'), file = rest[0], di = rest.indexOf('--device'), device = di >= 0 ? rest[di + 1] : 'desktop', d = DEVICES[device], b = await browser(), ctx = await roomy(b, 1, file, { viewport: { width: d.width, height: d.height }, deviceScaleFactor: 1, hasTouch: !!d.touch, isMobile: !!d.touch, userAgent: d.ua }), page = await ctx.newPage(), errors = [], shots = []; let n = 0
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) }); page.on('crash', () => errors.push('THE PAGE CRASHED'))
  await page.addInitScript(() => {
    // A controller that the script can press, and a tap on everything sent to the speakers.
    const B = ['a', 'b', 'x', 'y', 'lb', 'rb', 'lt', 'rt', 'back', 'start', 'l3', 'r3', 'up', 'down', 'left', 'right'], pad = { id: 'Xbox Wireless Controller (STANDARD GAMEPAD)', index: 0, connected: false, mapping: 'standard', axes: [0, 0, 0, 0], buttons: B.map(() => ({ pressed: false, touched: false, value: 0 })), timestamp: 0, vibrationActuator: { playEffect: async () => 'complete', reset: async () => 'complete' } }
    navigator.getGamepads = () => { pad.timestamp = performance.now(); return pad.connected ? [pad, null, null, null] : [null, null, null, null] }
    window.__pad = { on() { if (!pad.connected) { pad.connected = true; const e = new Event('gamepadconnected'); e.gamepad = pad; dispatchEvent(e) } }, set(k, v) { this.on(); const i = B.indexOf(k); pad.buttons[i] = { pressed: !!v, touched: !!v, value: v ? 1 : 0 } }, stick(s, x, y) { this.on(); const o = s === 'r' ? 2 : 0; pad.axes[o] = x; pad.axes[o + 1] = y } }
    const taps = window.__taps = [], connect = AudioNode.prototype.connect; AudioNode.prototype.connect = function (to, ...a) { if (to instanceof AudioDestinationNode && !(this.context instanceof OfflineAudioContext)) { let t = taps.find((x) => x.ctx === this.context); if (!t) { const an = this.context.createAnalyser(); an.fftSize = 2048; an.smoothingTimeConstant = 0; taps.push(t = { ctx: this.context, an }) } connect.call(this, t.an) } return connect.call(this, to, ...a) }
    window.__listen = async (sec) => { const f = [], t0 = performance.now(); while (performance.now() - t0 < sec * 1000) { let rms = 0, cent = 0, low = 0, high = 0, sum = 0; for (const { an } of taps) { const w = new Float32Array(2048), s = new Float32Array(1024); an.getFloatTimeDomainData(w); an.getFloatFrequencyData(s); let e = 0; for (const v of w) e += v * v; rms += e / 2048; const hz = an.context.sampleRate / 2048; s.forEach((db, i) => { const p = 10 ** (Math.max(-120, db) / 10); sum += p; cent += p * i * hz; if (i * hz < 250) low += p; if (i * hz > 4000) high += p }) } f.push([Math.sqrt(rms), sum ? cent / sum : 0, sum ? low / sum : 0, sum ? high / sum : 0]); await new Promise((r) => setTimeout(r, 23)) } const L = f.map((x) => x[0]), mean = L.reduce((a, x) => a + x, 0) / L.length, peak = Math.max(...L); let on = 0; for (let i = 2; i < L.length; i++) if (L[i] > L[i - 1] * 1.45 && L[i] > mean * 1.1 && L[i] > 0.004) on++; const loud = f.filter((x) => x[0] > 0.002), av = (k) => loud.length ? loud.reduce((a, x) => a + x[k], 0) / loud.length : 0; return taps.length ? `level ${mean > 0 ? (20 * Math.log10(mean)).toFixed(0) : '-inf'} dB, peak ${peak > 0 ? (20 * Math.log10(peak)).toFixed(0) : '-inf'} dB, sounding ${(loud.length / L.length * 100).toFixed(0)}% of the time, ${on} onsets, average pitch centre ${av(1).toFixed(0)} Hz, bass ${(av(2) * 100).toFixed(0)}%, treble ${(av(3) * 100).toFixed(0)}%` : 'no sound output has been made yet' }
  })
  await page.goto(pathToFileURL(file).href, { waitUntil: 'commit', timeout: 60000 })
  const run = async (script) => {
    const out = [], num = (v, f = 0) => (Number.isFinite(+v) ? +v : f), sleep = (s) => page.waitForTimeout(s * 1000), seen = errors.length; shots.length = 0
    for (const raw of script.split(';')) {
      const [op, ...a] = raw.trim().split(/\s+/); if (!op) continue
      const act = async () => {
        if (op === 'key') await page.keyboard.press(a[0], { delay: 60 }); else if (op === 'hold') { for (const k of a[0].split('+')) await page.keyboard.down(k); await sleep(num(a[1], 1)); for (const k of a[0].split('+')) await page.keyboard.up(k) }
        else if (op === 'down') await page.keyboard.down(a[0]); else if (op === 'up') await page.keyboard.up(a[0]); else if (op === 'click') await page.mouse.click(num(a[0]), num(a[1]), { delay: 50 }); else if (op === 'rclick') await page.mouse.click(num(a[0]), num(a[1]), { button: 'right' }); else if (op === 'mdown') await page.mouse.down(); else if (op === 'mup') await page.mouse.up()
        else if (op === 'move') await page.mouse.move(num(a[0]), num(a[1]), { steps: Math.max(1, Math.round(num(a[2], 0) * 30)) }); else if (op === 'look') { for (let i = 0; i < 12; i++) { await page.evaluate(([x, y]) => { const t = document.pointerLockElement ?? document.body; t.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, movementX: x, movementY: y })); t.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, movementX: x, movementY: y, pointerType: 'mouse' })) }, [num(a[0]) / 12, num(a[1]) / 12]); await sleep(0.016) } }
        else if (op === 'tap') { if (d.touch) await page.touchscreen.tap(num(a[0]), num(a[1])); else await page.mouse.click(num(a[0]), num(a[1]), { delay: 50 }) }
        else if (op === 'drag' || op === 'touch') { const [x0, y0, x1, y1] = a.map(Number), s = num(a[4], 0.4), hold = op === 'touch'; if (d.touch) { const c = await ctx.newCDPSession(page), at = (x, y) => [{ x, y, id: 1 }]; await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(x0, y0) }); const m = hold ? 6 : 14; for (let i = 1; i <= m; i++) { await c.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(x0 + (x1 - x0) * i / m, y0 + (y1 - y0) * i / m) }); await sleep(hold ? 0.02 : s / m) } if (hold) await sleep(s); await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await c.detach() } else { await page.mouse.move(x0, y0); await page.mouse.down(); await page.mouse.move(x1, y1, { steps: 14 }); await sleep(hold ? s : 0.05); await page.mouse.up() } }
        else if (op === 'pad') { await page.evaluate((k) => window.__pad.set(k, 1), a[0]); await sleep(num(a[1], 0.12)); await page.evaluate((k) => window.__pad.set(k, 0), a[0]) } else if (op === 'stick') { await page.evaluate(([s, x, y]) => window.__pad.stick(s, x, y), [a[0], num(a[1]), num(a[2])]); await sleep(num(a[3], 1)); await page.evaluate((s) => window.__pad.stick(s, 0, 0), a[0]) }
        else if (op === 'text') await page.getByText(a.join(' ')).first().click({ timeout: 3000 }); else if (op === 'wait') await sleep(Math.min(60, num(a[0], 1))); else if (op === 'shot') shots.push({ png: await page.screenshot(), label: a.join(' ') || `${++n}` })
        else if (op === 'sound') out.push('sound: ' + await page.evaluate((s) => window.__listen(s), Math.min(20, num(a[0], 3)))); else if (op === 'size') await page.setViewportSize({ width: num(a[0]), height: num(a[1]) }); else if (op === 'reload') await page.reload({ waitUntil: 'commit' }); else if (op === 'js') out.push(String(await page.evaluate(raw.trim().slice(3)))); else if (op === 'quit') { setTimeout(async () => { await b.close(); process.exit(0) }, 50); return 'closed' } else out.push(`unknown step "${op}"`)
      }
      // A page that hangs must not hold up whoever plays it.
      const most = 45 + (/^(wait|hold|pad|stick|sound|drag|touch|move)$/.test(op) ? Math.min(60, Math.max(...a.map((v) => num(v)), 0)) : 0); let late
      try { const r = await Promise.race([act(), new Promise((_, no) => { late = setTimeout(() => no(new Error('the page has not answered for a long time')), most * 1000) })]); if (r) return r } catch (e) { out.push(`${raw.trim()}: ${String(e.message).split('\n')[0]}`) } finally { clearTimeout(late) }
    }
    const fresh = [...new Set(errors.slice(seen))]; if (fresh.length) out.push('errors in the game: ' + fresh.slice(0, 5).join(' | ').slice(0, 600)); if (shots.length) out.push(await sheet(shots, path.join(dir, `${name}-${Date.now()}.jpg`))); return out.join('\n') || 'done'
  }
  let used = Date.now(); const end = () => { fs.rmSync(info(name), { force: true }); setTimeout(() => process.exit(0), 4000); b.close().catch(() => {}).then(() => process.exit(0)) }; b.on('disconnected', end)
  setInterval(() => { if (Date.now() - used > 20 * 60e3) end() }, 30e3) // forgotten: it would keep a gigabyte or more
  let queue = Promise.resolve(); http.createServer((q, r) => { used = Date.now()
    let s = ''; q.on('data', (c) => { s += c }); q.on('end', () => { if (s.trim() === 'quit') { r.end('closed'); setTimeout(() => process.exit(0), 4000); b.close().catch(() => {}).then(() => process.exit(0)); return } queue = queue.then(async () => r.end(await run(s).catch((e) => 'failed: ' + e.message))) }) }).listen(0, '127.0.0.1', function () { fs.writeFileSync(info(name), JSON.stringify({ port: this.address().port, pid: process.pid, file })) })
  setTimeout(end, 3 * 3600e3)
}
