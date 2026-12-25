// For a while only: how long until a player sees the game, the engine as it was against the engine as it is, on a first visit and on a second one.
import { chromium } from 'playwright-core'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { browser, closeBrowser } from '../tools/browser.mjs'
await browser(); await closeBrowser(); const { exe, args } = JSON.parse(fs.readFileSync('.cache/browser3.json', 'utf8')), out = path.resolve('out'); fs.mkdirSync(out, { recursive: true })
const median = (l) => l.sort((a, b) => a - b)[l.length >> 1], names = process.argv.slice(2), rows = []
for (const name of names) {
  const row = [name]; for (const [which, dir] of [['old', 'old'], ['new', '.']]) {
    const file = path.join(out, `${which}-${name}.html`); try { execFileSync('./geco', ['build', name, '--out', file], { cwd: dir, stdio: 'pipe' }) } catch (e) { console.log(`! ${which} ${name}: ${String(e.stdout ?? e).slice(-300)}`); row.push('-', '-', '-'); continue }
    const first = [], second = []; for (let i = 0; i < 3; i++) {
      const home = fs.mkdtempSync(path.join(os.tmpdir(), 'start-')), ctx = await chromium.launchPersistentContext(home, { executablePath: exe, args, headless: true, viewport: { width: 1280, height: 720 } })
      for (const list of [first, second]) { const p = await ctx.newPage(); await p.goto(pathToFileURL(file).href, { waitUntil: 'commit' }); const t = await p.waitForFunction(() => window.__geco?.ready && performance.now(), null, { timeout: 120000, polling: 16 }).then((h) => h.jsonValue(), () => NaN); list.push(t); await p.waitForTimeout(500); await p.close() }
      await ctx.close(); fs.rmSync(home, { recursive: true, force: true })
    }
    row.push(`${(median(first) / 1000).toFixed(2)}`, `${(median(second) / 1000).toFixed(2)}`, `${(fs.statSync(file).size / 1048576).toFixed(1)}`)
  }
  rows.push(row); console.log(row.map((x) => String(x).padEnd(12)).join(''))
}
console.log('\n' + ['game', 'old first s', 'second s', 'MB', 'new first s', 'second s', 'MB'].map((x) => x.padEnd(12)).join('')); for (const r of rows) console.log(r.map((x) => String(x).padEnd(12)).join('')); process.exit(0)
