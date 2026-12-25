// Proves the shipped file: opened from disk with the network off, in real time, played with a real mouse, keys, a finger and a controller.
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { browser, DEVICES, mapStack, patience, roomy } from './browser.mjs'
import { sheets } from './sheet.mjs'
import { UsageError } from './build.mjs'
import { rel } from './run.mjs'
import { openPlay } from './session.mjs'

/** What the page shows just now. at: where to press next, in page pixels. film: one runs; skip: the button that ends it. */
const STATE = `(() => {
  const a = window.__geco, g = a?.g; if (!g) return {}; const nav = g.ui?.nav, top = nav?.top, box = (e) => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2] }, seen = (e) => { const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, h = document.elementFromPoint(x, y); return r.width > 0 && !!h && (e === h || e.contains(h)) }
  const talk = [...document.querySelectorAll('.ui-talk:not(.ui-pass):not(.ui-out)')].at(-1), open = top && !top.loose ? [...top.el.querySelectorAll('.ui-btn.ui-main:not(.ui-off)'), ...(top.at && !top.at.matches('.ui-off') ? [top.at] : []), ...top.el.querySelectorAll('[data-f]:not(.ui-off):not([data-f=back])')].find(seen) : undefined, h = g.player?.entity, I = g.inputs, skip = document.querySelector('.geco-bars[data-hint] button')
  if (g.attract?.now) return { scene: g.sceneName, home: true, clip: true, at: [innerWidth / 2, innerHeight / 2] } // it shows itself, since nobody touched it for ten seconds: anything ends that
  return { scene: g.sceneName, home: !!g.demo || g.sceneName === 'title', leaving: !!g.ui?.shell?.leaving, menu: !!top && !top.loose, talk: !!talk, at: open ? box(open) : talk ? box(talk.querySelector('[role=button]') ?? talk) : undefined, over: g.over, time: g.time, film: !!g.filming || !!g.player?.camera?.inShot, skip: g.filming && skip ? box(skip) : undefined, hero: h ? [h.pos.x, h.pos.y, h.pos.z] : null, moves: !!I?.usesMove, stick: I?.touchRects?.()[0], quality: g.render?.quality?.name }
})()`
/** A controller that the script can press, there from the start (hands.js). */
const PAD = "__gecoHands.plug(0); addEventListener('load', () => { const e = new Event('gamepadconnected'); e.gamepad = navigator.getGamepads()[0]; dispatchEvent(e) })"
async function one(built, file, device, gamepad) {
  const b = await browser(), d = DEVICES[device], slow = b.gpu === 'software' ? 3 : 1, ctx = await roomy(b, 1, file, { viewport: { width: d.width, height: d.height }, deviceScaleFactor: d.dpr ?? 1, hasTouch: !!d.touch, isMobile: !!d.touch, userAgent: d.ua, offline: true }), page = await ctx.newPage(), asked = new Set(), broken = [], shots = [], did = []; page.setDefaultTimeout(await patience(30000))
  page.on('request', (r) => { if (!/^(file|data|blob|about):/.test(r.url())) asked.add(r.url().slice(0, 100)) }); page.on('pageerror', (e) => broken.push({ level: 'error', text: e.message, stack: e.stack })); page.on('crash', () => broken.push({ level: 'error', text: 'The page crashed.' }))
  const state = () => page.evaluate(STATE), sleep = (s) => page.waitForTimeout(s * 1000), t0 = Date.now(), finger = d.touch ? await ctx.newCDPSession(page) : undefined, name = gamepad ? 'controller' : device, button = async (i) => { await page.evaluate((i) => window.__pad.hold(i), i); await sleep(0.12); await page.evaluate((i) => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => { window.__pad.release(i); r() }))), i) /* a game looks once per picture, and without a graphics card those are slow */ }, press = ([x, y]) => gamepad ? button('a') : d.touch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y, { delay: 60 })
  if (gamepad) { await page.addInitScript({ path: path.join(import.meta.dirname, 'hands.js') }); await page.addInitScript(PAD + '; window.__pad = new __gecoHands.Pad(null, 0)') }
  try {
    await page.goto(pathToFileURL(file).href, { waitUntil: 'commit' }); const ready = await page.waitForFunction(() => window.__geco?.ready || window.__geco?.failed, null, { timeout: 60000 * slow }).then(() => true, () => false), start = (Date.now() - t0) / 1000
    if (!ready) broken.push({ level: 'error', text: 'It did not start within a minute.' }); await sleep(1.5); shots.push({ png: await page.screenshot(), label: `${name}: ${start.toFixed(1)} s after opening` }); if (!ready) return { start, broken, asked, shots, did }
    let s = await state(), taps = 0; for (; taps < 10 && s.home; taps++) { if (s.at && !s.leaving) await press(s.at); await sleep(0.9 * slow); s = await state() }
    if (s.home) did.push(taps ? 'NOT past the title' : ''); else { did.push(`Play ${gamepad ? 'pressed with the controller' : d.touch ? 'tapped' : 'clicked'}`); await sleep(1); s = await state() }
    // A game may begin with words or with a film: it goes on as a player does, with what the screen offers or a button held down, and watches what cannot be skipped.
    let said = 0, seen = 0; const hold = async () => { if (s.skip) await press(s.skip); else if (gamepad) { await page.evaluate(() => window.__pad.hold('a')); await sleep(1); await page.evaluate(() => window.__pad.release('a')) } else if (!d.touch) { await page.keyboard.down('Space'); await sleep(1); await page.keyboard.up('Space') } else if (s.at) await press(s.at) }
    const most = Date.now() + 60000 * slow, through = async () => { while (!s.home && !s.over && Date.now() < most) { if (s.menu) { if (said >= 24) return; if (s.at) await press(s.at); said++ } else if (s.film) { if (seen++ < 3) await hold() } else return; await sleep(0.35 * slow); s = await state() } }
    await through(); if (said) did.push(s.menu ? 'a dialogue or menu that does not end' : 'the first dialogue continued'); if (seen) did.push(s.film ? 'a film that does not end within a minute' : 'the opening film passed')
    if (!s.home) {
      // Frames are counted by the page itself while something is held for three seconds.
      const count = () => page.evaluate(() => new Promise((done) => { let n = 0; const t = performance.now(), f = () => { const p = performance.now() - t; if (p < 3000) { n++; requestAnimationFrame(f) } else done(n / p * 1000) }; requestAnimationFrame(f) })), frames = count(); let from = s.hero, far = 0
      const watch = async (seconds) => { for (let i = 0; i < seconds * 5; i++) { await sleep(0.2); const n = await state(); if (n.hero && from) far = Math.max(far, Math.hypot(n.hero[0] - from[0], n.hero[1] - from[1], n.hero[2] - from[2])); s = n } }
      const c = s.stick, held = s.moves && (!d.touch || c), to = async (type, x, y) => finger.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] })
      // Many rounds begin with a countdown, a bow or a film of the game's own making: it tries again, now and then with a button held to skip, until something moves or the minute has gone.
      const names = gamepad ? 'the left stick' : d.touch ? 'the stick' : 'W and D'
      if (!held) await watch(3); else for (let tries = 0; !tries || from && far <= 0.4 && !s.over && (tries < 5 || Date.now() < most); tries++) for (const [key, x, y] of [['KeyW', 0, -1], ['KeyD', 1, 0]]) {
        if (far <= 0.4) { if (tries % 3 === 2 && key === 'KeyW') await hold(); if (s.menu || s.film) { await through(); from = s.hero; far = 0 } }
        if (gamepad) { await page.evaluate(([x, y]) => window.__pad.move(x, -y), [x, y]); await watch(1.4); await page.evaluate(() => window.__pad.move()) }
        else if (d.touch) { const cx = c.x + c.w / 2, cy = c.y + c.h / 2, r = c.w * 0.45; await to('touchStart', cx, cy); for (let i = 1; i <= 4; i++) await to('touchMove', cx + x * r * i / 4, cy + y * r * i / 4); await watch(1.4); await to('touchEnd') } else { await page.keyboard.down(key); await watch(1.4); await page.keyboard.up(key) }
      }
      if (held) did.push(!from ? `${names} held` : far > 0.4 ? `${names} moved the player ${far.toFixed(0) === '0' ? far.toFixed(1) : far.toFixed(0)} m` : `${names.toUpperCase()} DID NOT MOVE THE PLAYER within a minute`)
      let fps = await frames; if (fps < 45) fps = Math.max(fps, await count()) // once more: shaders were still being made, or something else was busy
      shots.push({ png: await page.screenshot(), label: `${name}: in play` }); return { start, fps, broken: [...broken, ...await page.evaluate(() => (window.__geco.reports ?? []).map((x) => ({ ...x })))], asked, shots, did, soft: b.gpu === 'software' }
    }
    shots.push({ png: await page.screenshot(), label: `${name}: where it stayed` }); return { start, broken: [...broken, ...await page.evaluate(() => (window.__geco.reports ?? []).map((x) => ({ ...x })))], asked, shots, did }
  } finally { await ctx.close().catch(() => {}) }
}
/** Every menu of the file, clicked through once with the mouse (through.js), while the tools hold the time and nothing is drawn: a minute of clicks in some seconds. */
async function menus(built, file) {
  const s = await openPlay({ ...built, file, parts: undefined }, { sees: false, blind: true, tool: { lenient: true, quality: 'low' } }); if (s.state !== 'ready') { await s.close(); return { error: s.state } }
  const most = Math.round(await patience(40000) / 1000), r = await s.pilot(`async (t) => { window.__went = await t.menus({ seconds: ${most} }) }`, { limit: most + 40 }), went = s.dead ? null : await s.page.evaluate(() => window.__went); await s.close(); return r.error ? { error: r.error.message, crashed: r.crashed } : went
}
/** A page that the system ends for want of memory says nothing about the file: it is opened once more. */
async function twice(fn) { for (let n = 0; ; n++) try { return await fn() } catch (e) { if (!/crashed|has been closed/i.test(e.message)) throw e; if (n) throw new UsageError('The page died twice while the file was proven: this machine has run out of memory.', 'Close other games, then prove the file that is there now: ./geco build <file.html>') } }
/** Opens the file on a computer, on a phone, and on a computer with nothing but a controller, one after the other so that the frame rate is honest, and goes through its menus. Returns whether all is well. */
export async function prove(built, file, picture) {
  const shots = [], told = new Set(); let fine = true
  for (const [device, name, gamepad] of [['desktop', 'computer'], ['phone', 'phone'], ['desktop', 'computer, controller only', true]]) {
    const r = await twice(() => one(built, file, device, gamepad)), errors = [...new Set(r.broken.filter((p) => p.level === 'error').map((p) => mapStack(built, p)))], lost = r.did.some((x) => /NOT|does not end/.test(x)); if (errors.length || r.asked.size || lost) fine = false; shots.push(...r.shots)
    console.log(`Opened offline (${name}): title after ${r.start.toFixed(1)} s, ${r.fps ? r.soft ? 'no graphics card here to measure speed, ' : `${r.fps.toFixed(0)} fps${r.fps < 45 && os.loadavg()[0] > os.cpus().length * 0.6 ? ' (this machine is busy with other things)' : ''}, ` : ''}${errors.length ? `${errors.length} error${errors.length > 1 ? 's' : ''}` : 'no errors'}, ${r.asked.size ? `${r.asked.size} request${r.asked.size > 1 ? 's' : ''} to the network: ${[...r.asked].slice(0, 3).join(' ')}` : 'no requests'}. ${r.did.filter(Boolean).join(', ')}.`)
    for (const e of errors.slice(0, 4)) { const same = e.replace(/^scene "[^"]*": /, ''); if (!told.has(same)) console.log('ERROR: ' + e); told.add(same) }
  }
  let went = await menus(built, file); if (went.crashed) went = await menus(built, file); const some = (l, n) => `${l.slice(0, n).join(', ')}${l.length > n ? ` and ${l.length - n} more` : ''}`; if (went.error) { fine = false; console.log(`ERROR: the menus could not be clicked through: ${went.error}`) } else {
    const bad = went.bad.filter((x) => x.error && ![...told].some((t) => x.text.includes(t.split('\n')[0]))); if (bad.length) fine = false
    console.log(`Clicked through the menus: ${went.pressed} buttons on ${went.screens.length} screens${went.starts ? `, ${went.starts} rounds begun` : ''}${bad.length || went.bad.length ? '' : ', each leads somewhere'}.${went.left.length ? ` No time for ${some(went.left, 4)}.` : ''}`); for (const x of bad.slice(0, 6)) console.log('ERROR: ' + x.text); for (const x of went.bad.filter((x) => !x.error).slice(0, 6)) console.log('note: ' + x.text)
  }
  for (const f of await sheets(shots, picture)) console.log(rel(path.resolve(f))); return fine
}
