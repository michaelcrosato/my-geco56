// Runs a built game in a real, invisible browser: finds one, uses the graphics card when there is one, and collects every problem.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { ROOT, UsageError } from './build.mjs'
import { loadCatalog } from './catalog.mjs'
import { answer } from './instead.mjs'
import { memory, room } from './room.mjs'
import { drivers, mesa, proof } from './soft.mjs'
import { mistake } from './wgsl.mjs'

export const DEVICES = {
  desktop: { width: 1280, height: 720 },
  phone: { width: 844, height: 390, touch: true, dpr: 2, ua: 'Mozilla/5.0 (Linux; Android 16; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36' },
  portrait: { width: 390, height: 844, touch: true, dpr: 2, ua: 'Mozilla/5.0 (Linux; Android 16; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36' },
  tablet: { width: 1024, height: 768, touch: true, dpr: 1 },
}
// GECO_GPU=software draws with the processor even where there is a graphics card, to see what a machine without one sees; GECO_GPU=card takes nothing less than a card.
const FORCED = process.env.GECO_GPU === 'software', cacheFile = path.join(ROOT, '.cache', FORCED ? 'browser4-software.json' : 'browser4.json')
/** The program in a folder of Playwright's, which is called after system and processor: chrome-linux64, chrome-linux-arm64, chrome-mac-x64, chrome-headless-shell-win64 … */
const PROGRAMS = ['chrome', 'chrome-headless-shell', 'headless_shell', 'chrome.exe', 'chrome-headless-shell.exe', ...['Chromium', 'Google Chrome for Testing'].map((n) => `${n}.app/Contents/MacOS/${n}`)]
/** What drives a browser: read when the first one is wanted, for most commands want none, and it takes a tenth of a second. */
let chromium; const driver = async () => { chromium ??= (await import('playwright-core')).chromium }
export function candidates() {
  const list = []
  if (process.env.GECO_BROWSER) list.push(process.env.GECO_BROWSER)
  try { list.push(chromium.executablePath()) } catch { /* not installed */ }
  const pw = [process.env.PLAYWRIGHT_BROWSERS_PATH, path.join(ROOT, '.tools', 'browsers'), path.join(process.env.HOME ?? '', '.cache/ms-playwright'), path.join(process.env.HOME ?? '', 'Library/Caches/ms-playwright'), path.join(process.env.LOCALAPPDATA ?? '', 'ms-playwright')].filter(Boolean), inside = (d) => { try { return fs.readdirSync(d) } catch { return [] } }
  for (const d of pw) for (const v of inside(d).filter((x) => /^chromium(_headless_shell)?-\d+$/.test(x)).sort().reverse()) for (const at of inside(path.join(d, v)).filter((x) => x.startsWith('chrome-'))) for (const e of PROGRAMS) list.push(path.join(d, v, at, e))
  list.push('/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/snap/bin/chromium', '/usr/bin/microsoft-edge', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', 'C:/Program Files/Google/Chrome/Application/chrome.exe')
  return [...new Set(list)].filter((f) => f && fs.existsSync(f))
}
// Pages that play together find each other by plain addresses: hidden behind names, as in a browser of a player, not every machine finds itself (a Mac in a data centre does not). The rest is what Playwright switches off, for the last such list counts:
// nothing asks the network for anything by itself, and nothing is held back while a page loads.
const OFF = ['WebRtcHideLocalIpsWithMdns', 'AvoidUnnecessaryBeforeUnloadCheckSync', 'DestroyProfileOnBrowserClose', 'HttpsUpgrades', 'HttpsFirstBalancedModeAutoEnable', 'MediaRouter', 'PaintHolding', 'ThirdPartyStoragePartitioning', 'OptimizationHints', 'NetworkTimeServiceQuerying', 'AimEnabled', 'PreconnectToSearch', 'TcpPortRandomizationWin']
// The browser ends a graphics process that does not answer for some seconds. Here it is only busy: several games at once have all their shaders translated, and none of them wants to begin without.
// After two crashes of a driver it gives no page a card for two minutes, which protects players from bad pages; here every game after that would fail for the fault of one.
const BASE = [`--disable-features=${OFF}`, '--disable-gpu-watchdog', '--disable-domain-blocking-for-3d-apis', '--disable-gpu-process-crash-limit', '--autoplay-policy=no-user-gesture-required', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--hide-scrollbars', '--mute-audio', '--allow-file-access-from-files', '--force-color-profile=srgb', '--disable-threaded-animation']
/** Is there a graphics card to look for? Linux has a file for each. */
const card = () => { if (FORCED || process.platform !== 'linux') return !FORCED; try { return ['/dev/nvidia0', '/dev/dxg', '/dev/mali0', '/dev/kgsl-3d0'].some((f) => fs.existsSync(f)) || fs.readdirSync('/dev/dri').some((f) => f.startsWith('renderD')) } catch { return false } }
const CARD = process.platform === 'linux' ? [['--enable-unsafe-webgpu', '--enable-features=Vulkan', '--use-angle=vulkan', '--disable-vulkan-surface', '--ignore-gpu-blocklist'], ['--enable-unsafe-webgpu', '--enable-features=Vulkan', '--ignore-gpu-blocklist']] : [['--enable-unsafe-webgpu', '--ignore-gpu-blocklist']]
// Every Chromium brings SwiftShader along, which draws with the processor. The page and the canvases that textures are painted on are left to the browser's own painter: it is seven times as fast as
// drawing them by way of such a driver, and one of them gives a whole triangle a single colour wherever something is laid over something else by multiply, overlay or soft light.
const SOFT = ['--disable-gpu-rasterization', '--disable-accelerated-2d-canvas', '--enable-unsafe-webgpu', '--enable-features=Vulkan', '--use-webgpu-adapter=swiftshader', '--use-vulkan=swiftshader', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']

// The last and slowest step of Chrome's compiler makes code that runs for minutes a little faster. Pages of tools live for seconds: without it one opens with a fifth less work, and a minute of play costs no more.
let brief = ['--js-flags=--no-turbofan']
/** For whoever measures how fast a game is: pages run as they do for players. more: other words for the browser, before it starts. */ export const asForPlayers = (more = []) => { brief = more }
let shared
/** Starts (once) the best browser on this machine. Its gpu is the name of the graphics card, or 'software'; keeps: its shaders are kept for the next start. */
export const browser = () => shared ??= launch()
/** On Linux with systemd the browser gets a memory group of its own (boxed.sh). */
let boxed = process.platform === 'linux' && process.env.GECO_ROOM !== 'off' && !!process.env.XDG_RUNTIME_DIR && fs.existsSync(path.join(process.env.XDG_RUNTIME_DIR, 'systemd', 'private')) && ['/usr/bin/systemd-run', '/bin/systemd-run'].some((f) => fs.existsSync(f))
async function start(x) {
  await driver(); const env = { ...process.env, ...x.env }, o = { args: [...BASE, ...brief, ...x.args], headless: true, env }, own = async (b) => { b.gpu = x.gpu; b.keeps = x.keeps; b.how = { exe: x.exe, args: x.args, env: x.env }; patient(b, x.flat); try { const c = await b.newBrowserCDPSession(); b.pid = (await c.send('SystemInfo.getProcessInfo')).processInfo.find((p) => p.type === 'browser')?.id; await c.detach() } catch { /* then it cannot be ended by force */ } return b }
  if (boxed) try { return await own(await chromium.launch({ ...o, executablePath: path.join(import.meta.dirname, 'boxed.sh'), env: { ...env, GECO_BOXED: x.exe } })) } catch { boxed = false }
  return own(await chromium.launch({ ...o, executablePath: x.exe }))
}
/** A screenshot waits until the last picture is finished and on the page: a busy card is seconds behind, and what it has not drawn yet would come out black. flat: the pictures of some drivers have to be laid onto the page by hand, which flat.js does. */
function patient(b, flat) {
  const was = b.newContext.bind(b); b.newContext = async (o) => {
    const ctx = await was(o); if (flat) await ctx.addInitScript({ path: path.join(import.meta.dirname, 'flat.js') })
    ctx.on('page', (p) => { p.on('console', (m) => { const t = m.text(); if (!/The graphics card was lost/.test(t)) return; process.stderr.write(`# ${t.split('\n')[0]}\n`); if (!/was destroyed|browser took/.test(t)) globalThis.crashes = (globalThis.crashes ?? 0) + 1 /* tests ask */ }); const shot = p.screenshot.bind(p); p.screenshot = async (o) => { await p.evaluate(finished).catch(() => { /* a page without a game, or on its way to another */ }); return shot(o) } }); return ctx
  }
}
async function finished() {
  // A driver that crashed is asked for again by the game itself. A picture of the notice about it helps nobody.
  const wait = (ms) => new Promise((r) => setTimeout(r, ms)), first = (p, ms) => Promise.race([p.catch(() => {}), wait(ms)]), R = window.__geco?.g?.render
  for (let tries = 0; tries < 4; tries++) {
    for (let i = 0; R?.gone && i < 1500; i++) await wait(100) // the game draws on the new card by itself, also when nobody has seen that the old one was gone
    await window.__geco?.g?.ui?.studio?.stills.done(); if (window.__flat) return window.__flat(); const device = R?.gpu?.device, queue = device?.queue; if (!queue?.onSubmittedWorkDone) return
    // The very first picture on a machine that has never seen the engine's shaders can take half a minute. A card may be lost over it, and that is told a moment later: only one that still hands something out has drawn it.
    await first(queue.onSubmittedWorkDone(), 120000); const slip = device.createBuffer({ size: 4, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST }), here = await slip.mapAsync(GPUMapMode.READ).then(() => true, () => false); slip.destroy()
    await first(new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))), 3000); for (let i = 0; !here && !R.gone && R.gpu.device === device && i < 100; i++) await wait(100); if (!R.gone && R.gpu.device === device) return
  }
}
/** GB of free memory below which the driver that keeps its shaders is not used: it takes a third of a gigabyte more for each game, and a system without memory stops whole games. */
const SHORT = 2.5
async function launch() {
  const own = !!process.env.GECO_BROWSER; let saved, last = ''; try { saved = JSON.parse(fs.readFileSync(cacheFile, 'utf8')) } catch { /* first run */ }
  if (saved && fs.existsSync(saved.exe) && !own && !(saved.gpu === 'software' && (process.env.GECO_GPU === 'card' || saved.mesa !== mesa()))) try { return await start(saved.lean && ((await memory()).ram ?? 99) < SHORT ? { ...saved, exe: saved.lean, flat: false, keeps: false, env: {} } : saved) } catch { /* look again */ }
  await driver(); const exes = candidates()
  for (const ways of [card() ? CARD : [], process.env.GECO_GPU === 'card' ? [] : [SOFT]]) for (const exe of exes) for (const args of ways) for (const [i, x] of (args !== SOFT || own ? [{ exe }] : drivers(exe)).entries()) { let b; try {
    b = await start({ ...x, args }); const p = await b.newPage(); await p.goto(pathToFileURL(path.join(import.meta.dirname, 'blind.js')).href) // only a page of its own sees WebGPU, not an empty one
    const name = await p.evaluate(async () => { const a = await navigator.gpu?.requestAdapter({ powerPreference: 'high-performance' }).catch(() => null), i = a?.info; return i ? i.isFallbackAdapter ? 'software' : [i.vendor, i.architecture, i.description].filter(Boolean).join(' ') || 'graphics card' : '' }), soft = /software|swiftshader|llvmpipe/i.test(name)
    const good = name && !(soft && args !== SOFT) && (!x.flat || await Promise.race([p.evaluate(proof).catch(() => false), new Promise((r) => setTimeout(() => r(false), 20000 * busy()).unref())])); await p.close(); if (!good) { await b.close(); continue }
    b.gpu = soft ? 'software' : name; if (!own) { fs.mkdirSync(path.dirname(cacheFile), { recursive: true }); fs.writeFileSync(cacheFile, JSON.stringify({ ...x, args, gpu: b.gpu, mesa: soft ? mesa() : undefined, lean: x.keeps ? drivers(exe)[i + 1]?.exe : undefined })) } return b
  } catch (e) { last = /shared libraries/.test(last) ? last : String(e?.message ?? e); await b?.close().catch(() => {}) } }
  if (exes.length && !last && process.env.GECO_GPU === 'card') throw new UsageError('No browser here reaches a graphics card.', 'Leave out GECO_GPU=card: then the processor draws.')
  throw exes.length ? new UsageError(...unwilling(last)) : new UsageError('No browser was found.', 'Run ./setup once; it installs one.')
}
/** Why a browser did not start, and what helps. The first line of what Playwright tells never says it; what the program said on its way out does. */
export function unwilling(text) {
  const lib = /loading shared libraries: ([^:\s]+)/.exec(text)?.[1], said = /^\[pid=\d+\]\[err\] (.*)/m.exec(text)?.[1] ?? text.split('\n')[0]
  return lib ? [`A browser is here, but this system lacks what it needs: ${lib} and perhaps more.`, `As root: node ${path.relative(process.cwd(), path.join(ROOT, 'node_modules/playwright-core/cli.js'))} install-deps chromium. Then ./setup again.`] : [`A browser was found but did not start: ${said.slice(0, 300)}`, 'Run ./setup once; it installs one that fits this system. GECO_BROWSER=/path/to/chrome takes another one.']
}
let over = false
/** A browser that has not closed after a while hangs in its driver, and would keep whoever waits for it for ever: it is ended. */
export async function closeBrowser(end) {
  if (end) over = true; const was = shared; shared = undefined; const b = await was?.catch(() => null); if (!b) return; let late
  await Promise.race([b.close(), new Promise((r) => { late = setTimeout(() => { try { if (b.pid) process.kill(b.pid, 'SIGKILL') } catch { /* gone in the meantime */ } r() }, 20000 * busy()) })]).finally(() => clearTimeout(late))
}

/** For pages whose pictures nobody looks at. Where there is no graphics card nothing is drawn in them, and a game starts ten times faster; elsewhere this changes nothing. */
export async function unseen(page, always = false) {
  if (!always && (await browser()).gpu !== 'software') return; await page.addInitScript({ path: path.join(import.meta.dirname, 'blind.js') })
  page.screenshot = async () => { throw new UsageError('Nothing is drawn on this page, because nobody said that they would look at it.', 'In a test: play(code, { sees: true }).') }
}
/** Where nothing is drawn, the shaders that the game has put together are checked here all the same. */
async function untranslated(page) {
  const all = await page.evaluate(() => window.__blind?.shaders() ?? []).catch(() => []), out = []
  for (const code of all) { const bad = await mistake(code); if (bad) out.push({ level: 'error', count: 1, text: `A shader has a mistake: ${bad.why}\n    line ${bad.line}: ${bad.text.slice(0, 200)}\n  Fix: correct the WGSL of that line. ./geco docs shaders shows how it differs from GLSL.` }) } return out
}
/** Games that are open, with the moment they were opened. */
const opened = new Map()
const note = (ctx) => { if (!opened.has(ctx)) { opened.set(ctx, performance.now()); ctx.on('close', () => opened.delete(ctx)) } }
let turn = Promise.resolve()
/** Opens a page in a window of its own, for pages that play together: of the tabs in one window, Chrome lets only the front one draw as often as it likes. */
export function newWindow(ctx) {
  note(ctx)
  const next = async () => {
    const [first] = ctx.pages(); if (!first) return ctx.newPage()
    const page = await ctx.newCDPSession(first), { targetInfo } = await page.send('Target.getTargetInfo'), all = await ctx.browser().newBrowserCDPSession()
    try { return (await Promise.all([ctx.waitForEvent('page'), all.send('Target.createTarget', { url: 'about:blank', browserContextId: targetInfo.browserContextId, newWindow: true })]))[0] } finally { await page.detach().catch(() => {}); await all.detach() }
  }
  const made = turn.then(next); turn = made.catch(() => {}); return made // one after another, to know which is which
}
/** How long to wait for something on this machine: three times as long where the processor draws, and longer when others keep it busy. */
export const patience = async (time) => time * ((await browser()).gpu === 'software' ? 3 : 1) * busy()
const busy = () => Math.min(3, Math.max(1, os.loadavg()[0] / os.availableParallelism()))

/** A context for some games at once, as soon as this machine has room for them (room.mjs); closing it makes the room free again. unseen: nothing is drawn, so they need memory but no hands. waited: the milliseconds they stood in line, which say nothing about the game. */
export async function roomy(b, games, file, o, unseen = false) {
  const t0 = Date.now(), free = await room({ games, mb: fs.statSync(file).size / 1e6, hands: b.gpu === 'software' && !unseen, more: b.keeps && !unseen ? 0.35 : 0 }); const waited = Date.now() - t0; try { const ctx = await b.newContext(o); ctx.on('close', free); return Object.assign(ctx, { waited }) } catch (e) { free(); throw e }
}
/** Closes the games opened since a moment (performance.now()): a test that fails leaves its games behind, and all others wait for their places. */
export const closeSince = (t) => Promise.all([...opened].filter(([, at]) => at >= t).map(([ctx]) => ctx.close().catch(() => {})))
const deaths = new WeakMap(), /** Refused when the page dies. */ death = (page) => { if (!deaths.has(page)) { const p = new Promise((_, no) => page.once('crash', () => no(new Error('The page crashed.')))); p.catch(() => {}); deaths.set(page, p) } return deaths.get(page) }
/** A line of one's own to the browser about a page. Playwright's never answers when the page has died, and whoever waits for it waits for ever. */
export async function line(page) { const dead = death(page), c = await page.context().newCDPSession(page); return { on: (what, fn) => c.on(what, fn), send: (...a) => Promise.race([c.send(...a), dead]) } }
/** What a page asks for that is not in its file, by its address. file: the page itself. */
export const elsewhere = (page, file, heard) => { const home = pathToFileURL(file).href; page.on('request', (r) => { const u = r.url(); if (!/^(data|blob|about):/.test(u) && u.split(/[?#]/)[0] !== home) heard(u) }) }
/** How a game takes a file of its own. */
const TAKES = [[/^(png|jpe?g|webp)$/, (n) => `g.assets.texture('${n}')`], [/^(mp3|ogg|wav|m4a)$/, (n) => `g.sfx('${n}')`], [/^(glb|gltf)$/, (n) => `g.prop('${n}')`], [/^json$/, (n) => `await g.assets.json('data', '${n}')`], [/^(woff2|ttf)$/, (n) => `the font '${n}'`]]
/** In play a file beside the page may be there. Wherever the finished file is opened it is not. */
function missed(url) {
  const file = url.startsWith('file:'), name = decodeURIComponent(url.split(/[?#]/)[0].split('/').pop()), ext = path.extname(name).slice(1).toLowerCase(), by = TAKES.find(([k]) => k.test(ext))?.[1](path.basename(name, path.extname(name)))
  return { level: file ? 'error' : 'warn', count: 1, text: `The game loads ${file ? `${name} from beside its page: a finished game is one file, and nothing lies beside it` : `${url.slice(0, 120)}: without a network, and on sites that forbid it, that part is missing`}.\n  Fix: put ${ext ? 'the file' : 'what it needs'} into the folder assets of the game, which is packed${by ? `, and take it by its name: ${by}` : ''}. See: ./geco docs engine` }
}
/** Opens a built game, held still so the tools decide when time passes. A page that dies at its start is opened once more, in another browser only if that is gone as well: the others in it play on. */
export async function openGame(built, o = {}) {
  for (let n = 0; ; n++) { const mine = {}; try { return await open(built, o, mine) } catch (e) {
    await mine.ctx?.close().catch(() => {}); if (over || !/closed|crashed|disconnected/i.test(String(e?.message))) throw e; if (n) throw died(); if (!(await browser().catch(() => undefined))?.isConnected()) await closeBrowser().catch(() => {})
  } }
}
/** What to say when a page has died, mostly after it was tried once more: either the machine or the game is to blame, and nobody can tell which. */
export const died = (fix = 'Close other games and run the command again. If the page dies once more, look for a loop that fills a list, or for something large that is made in every step.', what = 'The page died twice') => new UsageError(`${what}: this machine has run out of memory, or the game takes more and more of it.`, fix)
async function open(built, { device = 'desktop', tool = {}, page: size, query = '', live = false, sees = true, blind = false }, mine) {
  const d = DEVICES[device]; if (!d) throw new UsageError(`There is no device "${device}".`, `Use one of: ${Object.keys(DEVICES).join(', ')}.`)
  const b = await browser(), ctx = await roomy(b, 1, built.file, { viewport: { width: size?.width ?? d.width, height: size?.height ?? d.height }, deviceScaleFactor: size?.dpr ?? d.dpr ?? 1, hasTouch: !!d.touch, isMobile: !!d.touch, userAgent: d.ua, reducedMotion: 'no-preference' }, blind || !sees)
  mine.ctx = ctx; opened.set(ctx, performance.now()); ctx.on('close', () => opened.delete(ctx)); const page = await ctx.newPage(), log = [], complaints = []; death(page); page.setDefaultTimeout(await patience(30000)); if (blind || !sees) await unseen(page, blind)
  const spy = live ? null : await line(page), files = new Map(); spy?.on('Debugger.scriptParsed', (e) => { files.set(e.scriptId, e.url) }); await spy?.send('Debugger.enable', { maxScriptsCacheSize: 0 }) // so that an endless loop can be stopped and found
  page.on('console', (m) => { const t = m.type(); if (t === 'log' || t === 'info') log.push(m.text()); else if ((t === 'error' || t === 'warning') && !/GL Driver Message \(OpenGL, Performance|extension not supported/.test(m.text())) complaints.push(m.text().slice(0, 600)) }); page.on('pageerror', (e) => log.push('PAGE ERROR ' + (e.stack ?? e.message))); const loads = new Set(); elsewhere(page, built.file, (u) => loads.add(u))
  const cat = loadCatalog(), catalog = { ...Object.fromEntries(cat.kinds.map((k) => [k, cat.names(k)])), icon: Object.keys(cat.icons) }
  await page.addInitScript((t) => { window.__GECO_TOOL = t; if (t.hub) window.AIHubSettings = { music: 1, effects: 1, vibration: 1, mic: false, addEventListener() {}, openMicrophone: async () => null } /* as if 52in1 had opened it */ }, { hold: !live, seed: 7, mute: true, device, quality: b.gpu === 'software' ? 'low' : device === 'desktop' ? 'high' : 'medium', catalog, ...tool })
  await page.goto(pathToFileURL(built.file).href + query, { waitUntil: 'commit' })
  /** Where the game's code is just now: 'main.ts:42  while (true) {'. Empty if it is not in the game's code. stop: ends what is running. */
  let asks; spy?.on('Debugger.paused', (at) => { if (asks) asks(at); else spy.send('Debugger.resume').catch(() => {}) }) // a pause that comes late, after a long piece of drawing: nobody waits for it, and the game must go on
  /** Is it the game's own code that runs, and not the engine's on its behalf? */ let ownTurn = false
  /** What lay open as it was stopped: a map or a menu may be at work, and not the game. */ let open = ''
  const whereStuck = async (also, stop = true) => {
    const long = await patience(4000) /* where the processor draws, a page may be deep in a picture for seconds before it says where it is */, at = await new Promise((r) => { asks = r; setTimeout(() => r(null), long).unref(); spy.send('Debugger.pause').catch(() => {}) }), go = () => { if (stop) spy.send('Runtime.terminateExecution').catch(() => {}); spy.send('Debugger.resume').catch(() => {}) }; asks = undefined; if (!at) { go(); return null } // it is stopped also where nobody can say in time what it does
    open = (await Promise.race([spy.send('Debugger.evaluateOnCallFrame', { callFrameId: at.callFrames[0]?.callFrameId, returnByValue: true, expression: `document.querySelector('.ui-atlas') ? 'the map was open' : document.querySelector('.ui-screen:not(.ui-out)') ? 'a menu was open' : ''` }).then((r) => r.result?.value).catch(() => ''), new Promise((r) => setTimeout(r, 1000).unref())])) ?? ''
    const other = also && at.callFrames.map((c) => also(files.get(c.location.scriptId) ?? '', c.location)).find(Boolean), m = built.map && readMap(built.map, true), frames = m ? at.callFrames.map((c) => findPlace(m, c.location.lineNumber - built.lineOffset, c.location.columnNumber + 1)).filter(Boolean).map(([file, line]) => [path.resolve(built.cwd, file), line]) : [], own = frames.find(([file]) => built.mine(file)); ownTurn = own ? frames[0] === own : !!other && !!also(files.get(at.callFrames[0].location.scriptId) ?? '', at.callFrames[0].location)
    go(); return own ? `${path.relative(process.cwd(), own[0])}:${own[1]}  ${fs.readFileSync(own[0], 'utf8').split('\n')[own[1] - 1]?.trim().slice(0, 140)}` : other ?? ''
  }
  const started = page.waitForFunction((most) => {
    const a = window.__geco, L = window.__gecoLoad; if (a?.ready || a?.failed) return a.failed ? 'failed' : 'ready'; if (document.querySelector('#geco-load.geco-failed')) return 'failed' // a mistake before game() was reached
    if (a || !L || L.told || !('told' in L) || document.readyState !== 'complete' || document.getElementById('geco-code')) return 0; window.__read ??= performance.now(); return performance.now() - window.__read > most ? 'never' : 0 // all is read, the program has run, and it has not called game()
  }, await patience(10000), { timeout: await patience(120000) }).then((h) => h.jsonValue()).then((x) => x === 'never' ? 'Nobody has called game(): the files of the game have run, and nothing has begun.\n  Fix: call it as soon as the first file is read: game({ title: \'My game\', play(g) { … } }). What has to be fetched or awaited before belongs into play, which may be async.' : x).catch((e) => { if (/closed|crashed/i.test(e.message)) throw e; return '' })
  const nap = (ms) => new Promise((r) => setTimeout(r, ms).unref())
  /** Finds the page in the same line of the game's own code again and again: it will never get past it. Gives that line; nothing as soon as on() is false. */
  const caught = async (on, first, also) => { let was = '', same = 0; for (let i = 0; spy && on(); i++) { await nap((i ? 5000 : first) * busy()); if (!on()) break; const at = await whereStuck(also, false); same = at && at === was ? same + (ownTurn ? 1 : 1 / 6 /* the engine at work for that line, on a large world say, comes to an end */) : 0; was = at; if (same > 1) return at } }
  let done = false; const loop = async () => { const at = await caught(() => !done, 15000); return at ? `An endless loop: the game does not get past ${await whereStuck() || at}` : started }
  const state = await Promise.race([started, loop()]).finally(() => { done = true }) || log.join('\n') || 'The browser did not load the game in time. Is this machine very busy? Run it again; if that does not help, something the game waits for before it starts never happens.'
  /** The same while a script plays: a page that has not answered for ten seconds is in one single step, and either at work or caught in it. */
  const loops = async (on, also) => { while (spy && on()) { let back = false; const pong = page.evaluate('1').catch(() => {}).then(() => { back = true }); await Promise.race([pong, nap(10000 * busy())]); if (back) { await nap(3000); continue } const at = await caught(() => on() && !back, 0, also); if (at) return at } }
  const soon = (p) => Promise.race([p, new Promise((r) => setTimeout(() => r([]), 10000).unref())]); let meter
  const session = { page, ctx, log, /** What the browser itself found wrong: shaders that do not translate, illegal draws. */ complaints, state, gpu: b.gpu, whereStuck, wasOpen: () => open, loops, /** Seconds that the page's own thread has worked so far: on a busy machine the clock on the wall says nothing about a game. */ async worked() { meter ??= line(page).then(async (c) => { await c.send('Performance.enable'); return c }); return (await (await meter).send('Performance.getMetrics')).metrics.find((m) => m.name === 'ThreadTime')?.value ?? NaN }, async problems() { const r = await soon(page.evaluate(() => (window.__geco?.reports ?? []).map((x) => ({ ...x }))).catch(() => [])); for (const x of r) x.text = mapStack(built, x); return [...r, ...await soon(untranslated(page)), ...[...loads].map(missed), ...log.filter((l) => l.startsWith('PAGE ERROR')).map((text) => ({ level: 'error', text: mapStack(built, { text: text.split('\n')[0].replace(/^PAGE ERROR (Error: )?/, ''), stack: text }), stack: text, count: 1 }))] }, close: () => soon(ctx.close().catch(() => {})) }
  return session
}

// ---- turning positions in the built file back into lines of the game's own code ----
const B64 = new Uint8Array(128); [...'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'].forEach((c, i) => { B64[c.charCodeAt(0)] = i })
/** The last map from a file: a group of tests opens dozens of games, and nobody asks twice for one of the first. */
let last
/** Reads a source map: its text, or a file. Its lines are read only when somebody asks for one: all of them would fill more than a hundred megabytes. */
export function readMap(given, file = false) {
  if (file && last?.file === given) return last
  const { sources, mappings, parts } = JSON.parse(file ? fs.readFileSync(given, 'utf8') : given); if (parts) return last = { file: given, parts: parts.map(([row, f]) => ({ row, f })) } /* one behind the other, each with a map of its own: see buildGame, quick */; const m = { file: file && given, sources, text: mappings, /** Where every 256th line begins, and what has been counted up to there. */ marks: [[0, 0, 0, 0]] }; if (file) last = m; return m
}
function lineOf(m, row) {
  const t = m.text, k = Math.min(m.marks.length - 1, row >> 8); let [at, src, sl, sc] = m.marks[k]
  for (let r = k << 8; ; r++) {
    if (!(r & 255) && r >> 8 === m.marks.length) m.marks.push([at, src, sl, sc])
    const out = []; let col = 0, x = 0, shift = 0, n = 0; const v = [0, 0, 0, 0, 0]
    for (; at < t.length; at++) {
      const c = t.charCodeAt(at); if (c === 59 || c === 44) { col += v[0]; if (n > 3) { src += v[1]; sl += v[2]; sc += v[3]; if (r === row) out.push([col, src, sl, sc]) } n = 0; v.fill(0); if (c === 59) break; continue }
      const d = B64[c]; x |= (d & 31) << shift; if (d & 32) shift += 5; else { v[n++] = x & 1 ? -(x >> 1) : x >> 1; x = shift = 0 }
    }
    if (at >= t.length) { if (n > 3 && r === row) out.push([col + v[0], src + v[1], sl + v[2], sc + v[3]]); return r === row ? out : [] }
    if (r === row) return out; at++
  }
}
/** [source, line, column] of a place in the generated code; row counts from 0, column from 1. */
export function findPlace(m, row, column) { if (m.parts) { const p = m.parts.findLast((x) => x.row <= row); return p && findPlace(p.map ??= readMap(fs.readFileSync(p.f, 'utf8')), row - p.row, column) } let hit; for (const s of row < 0 ? [] : lineOf(m, row)) { if (s[0] > column - 1) break; hit = s } return hit && [m.sources[hit[1]], hit[2] + 1, hit[3] + 1] }
/** Adds "main.ts:42:7" to an error that came from the game's code. */
/** What to call instead of something that is not a function, unless the message says so itself. */
const cured = (text) => { const m = !/\n\s*Fix: /.test(text) && /\b([\w$]+)\.(\w+) is not a function/.exec(text); return m ? `${text}\n  Fix: ${answer(text) ?? `./geco docs ${m[1]}.${m[2]} tells what there is.`}` : text }
export function mapStack(built, r) {
  if (!r.stack || !built.map) return cured(r.text)
  const m = readMap(built.map, true), found = []
  for (const at of r.stack.matchAll(/\.html[^:\s]*:(\d+):(\d+)\)?$/gm)) { const p = findPlace(m, +at[1] - 1 - built.lineOffset, +at[2]); if (p) found.push([path.resolve(built.cwd, p[0]), p[1], p[2]]) }
  const own = found.filter(([f]) => built.mine(f)), show = own.length ? own.slice(0, 3) : found.slice(0, 2)
  return show.length ? `${cured(r.text)}\n  At: ${show.map(([f, l, c]) => `${path.relative(process.cwd(), f)}:${l}:${c}`).join('  <  ')}` : cured(r.text)
}
