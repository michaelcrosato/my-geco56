// Temporary: what is this machine, and what does a game cost on it?
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { execSync } from 'node:child_process'
import { chromium } from 'playwright-core'
import { buildGame, ROOT } from '../../tools/build.mjs'
const sh = (c) => { try { return execSync(c, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim() } catch (e) { return 'failed: ' + String(e.stderr || e.message).trim().split('\n')[0] } }
for (const c of ['lscpu | grep -E "Model name|^CPU\\(s\\)|Thread|Core|MHz|L2|L3"', 'free -m | head -2', 'ls -la /dev/dri /dev/nvidia* /dev/dxg 2>&1 | head', 'ls /usr/share/glvnd/egl_vendor.d /usr/share/vulkan/icd.d 2>&1', 'ls /usr/bin | grep -iE "chrom|edge"', 'cat .cache/browser.json']) console.log(`$ ${c}\n${sh(c)}\n`)
console.log('cpus', os.cpus().length, 'parallel', os.availableParallelism(), 'load', os.loadavg())
{ const t = performance.now(); let h = 0; for (let i = 0; i < 3e8; i++) h = Math.imul(h ^ i, 0x9e3779b1); console.log('node loop', (performance.now() - t).toFixed(0), 'ms', h) }
const BASE = ['--autoplay-policy=no-user-gesture-required', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--hide-scrollbars', '--mute-audio', '--allow-file-access-from-files', '--force-color-profile=srgb', '--disable-threaded-animation']
const SW = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'], EGL = ['--use-angle=gl-egl', '--ignore-gpu-blocklist']
const dir = path.join(ROOT, '.cache', 'lab'); fs.mkdirSync(dir, { recursive: true })
const GAMES = { small: `g.plane({ size: 40, mat: 'olive' }); g.box({ pos: [0, 1, 0] })`, land: `g.sky(); g.world({ biome: 'meadow', size: 120 }); g.character('knight_m')` }
for (const [name, body] of Object.entries(GAMES)) {
  let t = performance.now(); fs.writeFileSync(path.join(dir, 'main.ts'), `import { game, vec, deg, THREE, Entity } from 'geco'\ngame({ title: 'T', play(g) {\n${body}\n} })\nvoid vec; void deg; void THREE; void Entity\n`)
  const built = await buildGame({ dir, entry: path.join(dir, 'main.ts'), name: 'test' }); console.log(`\n== ${name}: built in ${(performance.now() - t).toFixed(0)} ms`)
  for (const [what, exe, args, blind] of [['chrome swiftshader', '/usr/bin/google-chrome', SW], ['chrome gl-egl', '/usr/bin/google-chrome', EGL], ['chrome blind', '/usr/bin/google-chrome', SW, true], ['chromium swiftshader', '/usr/bin/chromium', SW], ['edge swiftshader', '/usr/bin/microsoft-edge', SW]]) {
    if (!fs.existsSync(exe)) { console.log(what, 'not here'); continue }
    const log = [], T = (l) => log.push(`${l} ${((performance.now() - t) / 1000).toFixed(1)}`); t = performance.now()
    try {
      const b = await chromium.launch({ executablePath: exe, args: [...BASE, ...args], headless: true }); T('launched'); const page = await (await b.newContext({ viewport: { width: 480, height: 270 } })).newPage(); T('page')
      if (blind) await page.addInitScript({ path: path.join(ROOT, '.github/lab/blind.js') })
      await page.addInitScript((t) => { window.__GECO_TOOL = t }, { hold: true, seed: 7, mute: true, device: 'desktop', quality: 'low', scene: 'play' }); await page.goto(pathToFileURL(built.file).href, { waitUntil: 'commit' })
      await page.waitForFunction(() => window.__geco?.ready, null, { timeout: 200000 }); T('ready'); for (let i = 0; i < 3; i++) { await page.evaluate(() => window.__geco.run(1)); T('run'); await page.screenshot(); T('shot') }
      const name = await page.evaluate(() => { const gl = document.createElement('canvas').getContext('webgl2'), e = gl.getExtension('WEBGL_debug_renderer_info'); return String(gl.getParameter(e.UNMASKED_RENDERER_WEBGL)) }); T('asked'); await b.close(); T('closed'); console.log(`${what}: ${log.join(', ')}\n    ${name}`)
    } catch (e) { console.log(`${what}: ${log.join(', ')} FAILED ${String(e.message).split('\n')[0]}`) }
  }
}
process.exit()
