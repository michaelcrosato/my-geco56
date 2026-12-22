// Runs a built game in a real, invisible browser: finds one, uses the graphics card when there is one, and collects every problem.
import { chromium } from 'playwright-core'
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { ROOT, UsageError } from './build.mjs'
import { loadCatalog } from './catalog.mjs'

export const DEVICES = {
  desktop: { width: 1280, height: 720 },
  phone: { width: 844, height: 390, touch: true, dpr: 2, ua: 'Mozilla/5.0 (Linux; Android 16; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36' },
  portrait: { width: 390, height: 844, touch: true, dpr: 2, ua: 'Mozilla/5.0 (Linux; Android 16; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36' },
  tablet: { width: 1024, height: 768, touch: true, dpr: 1 },
  tv: { width: 1920, height: 1080, ua: 'Mozilla/5.0 (SMART-TV; LINUX; Tizen 8.0) AppleWebKit/537.36 (KHTML, like Gecko) Version/8.0 TV Safari/537.36' },
}
const cacheFile = path.join(ROOT, '.cache', 'browser.json')
function candidates() {
  const list = []
  if (process.env.GECO_BROWSER) list.push(process.env.GECO_BROWSER)
  try { list.push(chromium.executablePath()) } catch { /* not installed */ }
  const pw = [process.env.PLAYWRIGHT_BROWSERS_PATH, path.join(ROOT, '.tools', 'browsers'), path.join(process.env.HOME ?? '', '.cache/ms-playwright'), path.join(process.env.HOME ?? '', 'Library/Caches/ms-playwright'), path.join(process.env.LOCALAPPDATA ?? '', 'ms-playwright')].filter(Boolean)
  for (const d of pw) if (fs.existsSync(d)) for (const v of fs.readdirSync(d).filter((x) => /^chromium(_headless_shell)?-\d+$/.test(x)).sort().reverse()) for (const e of ['chrome-linux64/chrome', 'chrome-linux/chrome', 'chrome-headless-shell-linux64/chrome-headless-shell', 'chrome-linux/headless_shell', 'chrome-mac/Chromium.app/Contents/MacOS/Chromium', 'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing', 'chrome-win64/chrome.exe', 'chrome-win/chrome.exe']) list.push(path.join(d, v, e))
  list.push('/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/snap/bin/chromium', '/usr/bin/microsoft-edge', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', 'C:/Program Files/Google/Chrome/Application/chrome.exe')
  return [...new Set(list)].filter((f) => f && fs.existsSync(f))
}
const BASE = ['--autoplay-policy=no-user-gesture-required', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--hide-scrollbars', '--mute-audio', '--allow-file-access-from-files', '--force-color-profile=srgb', '--disable-threaded-animation']
const GPU = process.platform === 'linux' ? [['--use-angle=gl-egl', '--ignore-gpu-blocklist'], ['--use-angle=vulkan', '--enable-features=Vulkan', '--disable-vulkan-surface', '--ignore-gpu-blocklist'], ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']] : [['--ignore-gpu-blocklist'], ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']]

let shared
/** Starts (once) the best browser on this machine. */
export const browser = () => shared ??= launch()
async function launch() {
  let saved; try { saved = JSON.parse(fs.readFileSync(cacheFile, 'utf8')) } catch { /* first run */ }
  if (saved && fs.existsSync(saved.exe) && !process.env.GECO_BROWSER) try { const b = await chromium.launch({ executablePath: saved.exe, args: [...BASE, ...saved.args], headless: true }); b.gpu = saved.gpu; return b } catch { /* look again */ }
  let last = '', software
  const exes = candidates()
  for (const exe of exes) for (const args of GPU) {
    if (software && args[0].includes('swiftshader')) continue
    try {
      const b = await chromium.launch({ executablePath: exe, args: [...BASE, ...args], headless: true }), p = await b.newPage()
      const name = await p.evaluate(() => { const gl = document.createElement('canvas').getContext('webgl2'); if (!gl) return ''; const e = gl.getExtension('WEBGL_debug_renderer_info'); return String(gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER)) })
      await p.close(); await b.close()
      if (!name) continue
      const soft = /swiftshader|llvmpipe|software/i.test(name), found = { exe, args, gpu: soft ? 'software' : name.replace(/^ANGLE \(|\)$/g, '') }
      if (!soft) { fs.mkdirSync(path.dirname(cacheFile), { recursive: true }); fs.writeFileSync(cacheFile, JSON.stringify(found)); return launch() }
      software ??= found
    } catch (e) { last = String(e).split('\n')[0] }
  }
  if (software) { fs.mkdirSync(path.dirname(cacheFile), { recursive: true }); fs.writeFileSync(cacheFile, JSON.stringify(software)); return launch() }
  throw new UsageError(exes.length ? `A browser was found but did not start: ${last}` : 'No browser was found.', 'Run ./setup once; it installs one.')
}
let over = false
export async function closeBrowser(end) { if (end) over = true; const b = shared; shared = undefined; await (await b?.catch(() => null))?.close() }

/** Opens a built game, held still so the tools decide when time passes. Tries again once if the browser itself fails. */
export async function openGame(built, o = {}) { try { return await open(built, o) } catch (e) { if (over || !/closed|crashed|disconnected/i.test(String(e?.message))) throw e; await closeBrowser().catch(() => {}); return open(built, o) } }
async function open(built, { device = 'desktop', tool = {}, page: size, query = '', live = false } = {}) {
  const b = await browser(), d = DEVICES[device]; if (!d) throw new UsageError(`There is no device "${device}".`, `Use one of: ${Object.keys(DEVICES).join(', ')}.`)
  const ctx = await b.newContext({ viewport: size ?? { width: d.width, height: d.height }, deviceScaleFactor: d.dpr ?? 1, hasTouch: !!d.touch, isMobile: !!d.touch, userAgent: d.ua, reducedMotion: 'no-preference' })
  const page = await ctx.newPage(), log = []
  page.on('console', (m) => { if (m.type() === 'log' || m.type() === 'info') log.push(m.text()) }); page.on('pageerror', (e) => log.push('PAGE ERROR ' + (e.stack ?? e.message)))
  const cat = loadCatalog(), catalog = { ...Object.fromEntries(cat.kinds.map((k) => [k, cat.names(k)])), icon: Object.keys(cat.icons) }
  await page.addInitScript((t) => { window.__GECO_TOOL = t }, { hold: !live, seed: 7, mute: true, device, quality: b.gpu === 'software' ? 'low' : device === 'desktop' || device === 'tv' ? 'high' : 'medium', catalog, ...tool })
  await page.goto(pathToFileURL(built.file).href + query, { waitUntil: 'commit' })
  const state = await page.waitForFunction(() => window.__geco && (window.__geco.ready || window.__geco.failed) ? (window.__geco.failed ? 'failed' : 'ready') : 0, null, { timeout: 120000 }).then((h) => h.jsonValue()).catch((e) => { if (/closed|crashed/i.test(e.message)) throw e; return `no start: ${log.join('\n') || e.message}` })
  const session = { page, ctx, log, state, gpu: b.gpu, async problems() { const r = await page.evaluate(() => (window.__geco?.reports ?? []).map((x) => ({ ...x }))).catch(() => []); for (const x of r) x.text = mapStack(built, x); return [...r, ...log.filter((l) => l.startsWith('PAGE ERROR')).map((text) => ({ level: 'error', text: mapStack(built, { text: text.split('\n')[0], stack: text }), count: 1 }))] }, close: () => ctx.close() }
  return session
}

// ---- turning positions in the built file back into lines of the game's own code ----
const maps = new Map()
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
function decodeMap(file) {
  if (maps.has(file)) return maps.get(file)
  const j = JSON.parse(fs.readFileSync(file, 'utf8')), lines = []; let src = 0, sl = 0, sc = 0
  for (const l of j.mappings.split(';')) { let col = 0; const row = []; for (const seg of l.split(',')) { if (!seg) continue; const v = []; let shift = 0, x = 0; for (const ch of seg) { const d = B64.indexOf(ch); x |= (d & 31) << shift; if (d & 32) shift += 5; else { v.push(x & 1 ? -(x >> 1) : x >> 1); shift = x = 0 } } col += v[0]; if (v.length > 3) { src += v[1]; sl += v[2]; sc += v[3]; row.push([col, src, sl, sc]) } } lines.push(row) }
  const m = { sources: j.sources, lines }; maps.set(file, m); return m
}
/** Adds "main.ts:42:7" to an error that came from the game's code. */
export function mapStack(built, r) {
  if (!r.stack || !built.map) return r.text
  const m = decodeMap(built.map), found = []
  for (const at of r.stack.matchAll(/:(\d+):(\d+)\)?$/gm)) {
    const row = m.lines[+at[1] - 1 - built.lineOffset]; if (!row) continue
    let hit; for (const s of row) { if (s[0] > +at[2] - 1) break; hit = s }
    if (hit) found.push([path.resolve(built.cwd, m.sources[hit[1]]), hit[2] + 1, hit[3] + 1])
  }
  const own = found.filter(([f]) => f.startsWith(built.game.dir)), show = own.length ? own.slice(0, 3) : found.slice(0, 2)
  return show.length ? `${r.text}\n  At: ${show.map(([f, l, c]) => `${path.relative(process.cwd(), f)}:${l}:${c}`).join('  <  ')}` : r.text
}
