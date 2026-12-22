import path from 'node:path'
import fs from 'node:fs'
import { buildGame, findGame, UsageError, ROOT } from './build.mjs'
import { browser, closeBrowser, openGame } from './browser.mjs'
const [cmd, ...rest] = process.argv.slice(2)
const flags = {}, args = []
for (let i = 0; i < rest.length; i++) { if (rest[i].startsWith('--')) { const [k, v] = rest[i].slice(2).split('='); flags[k] = v ?? (rest[i + 1] && !rest[i + 1].startsWith('--') ? rest[++i] : true) } else args.push(rest[i]) }
const kb = (n) => n > 1e6 ? (n / 1048576).toFixed(1) + ' MB' : Math.round(n / 1024) + ' KB'
const commands = {
  async build() { const b = await buildGame(findGame(args[0])); console.log(`${path.relative(process.cwd(), b.file)}  ${kb(b.html.length)}  in ${b.ms} ms`); if (flags.assets) for (const [k, n] of b.sizes) console.log(`  ${kb(n).padStart(8)}  ${k}`); for (const w of b.warnings) console.log('warning:', w) },
  async shot() {
    const b = await buildGame(findGame(args[0])), s = await openGame(b, { device: flags.device ?? 'desktop', tool: { scene: flags.scene, quality: flags.quality ?? undefined } })
    const times = String(flags.at ?? '1').split(',').map(Number), out = path.join(b.game.dir, 'dist', 'shots'); fs.mkdirSync(out, { recursive: true }); let t = 0
    if (s.state === 'ready') for (const at of times) {
      const ms = await s.page.evaluate(async (n) => { const t0 = performance.now(); await window.__geco.run(n); return performance.now() - t0 }, Math.max(0, at - t)); t = at
      if (flags.eval) console.log(JSON.stringify(await s.page.evaluate(String(flags.eval))))
      const f = path.join(out, `${flags.name ?? 'shot'}-${at}.png`); await s.page.screenshot({ path: f }); console.log(f, `${Math.round(ms)} ms`)
    } else { console.log(s.state); await s.page.screenshot({ path: path.join(out, 'failed.png') }) }
    for (const l of s.log) console.log(l)
    for (const p of await s.problems()) console.log(`${p.level}: ${p.text}`)
    console.log(await s.page.evaluate(() => { const i = window.__geco?.g?.render?.gl.info; return i ? `calls ${i.render.calls} tris ${i.render.triangles} programs ${i.programs.length} textures ${i.memory.textures} geometries ${i.memory.geometries}` : '' }), s.gpu)
  },
}
try { if (!commands[cmd]) throw new UsageError(`There is no command "${cmd ?? ''}".`, `Commands: ${Object.keys(commands).join(', ')}.`); await commands[cmd]() } catch (e) { console.error(e.name === 'UsageError' ? e.message : e.stack); process.exitCode = 1 } finally { await closeBrowser() }
void browser; void ROOT
