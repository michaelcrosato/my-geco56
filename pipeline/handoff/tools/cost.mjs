// cost.mjs <game> <params> <quality> <WxH> <pictures> [out.png]: processor seconds of the drawing process per picture, with GECO_BROWSER or the usual one
import fs from 'node:fs'
import { execSync } from 'node:child_process'
process.env.GECO_ROOM = 'off'
const WT = process.env.WT ?? process.cwd(), { buildGame, findGame } = await import(WT + '/tools/build.mjs'), { openGame, closeBrowser, browser } = await import(WT + '/tools/browser.mjs')
const [dir, params, quality, size, n, out] = process.argv.slice(2), [width, height] = size.split('x').map(Number), built = await buildGame(findGame(dir)), t0 = Date.now()
const kids = () => { const all = execSync('ps -eo pid,ppid,args').toString().split('\n').map((l) => /^\s*(\d+)\s+(\d+)\s+(.*)$/.exec(l)).filter(Boolean).map((m) => [+m[1], +m[2], m[3]]), mine = new Set([process.pid]); for (let i = 0; i < 6; i++) for (const [p, q] of all) if (mine.has(q)) mine.add(p); return all.filter(([p, , a]) => mine.has(p) && /type=gpu-process/.test(a)).map(([p]) => p) }
const cpu = () => kids().reduce((s, p) => { try { const f = fs.readFileSync(`/proc/${p}/stat`, 'utf8'); const x = f.slice(f.lastIndexOf(')') + 2).split(' '); return s + (+x[11] + +x[12]) / 100 } catch { return s } }, 0)
const s = await openGame(built, { page: { width, height }, tool: { quality, scene: 'play', params: JSON.parse(params), webgl: !!process.env.GL } }); console.log('state', s.state, 'gpu', s.gpu, 'start', ((Date.now() - t0) / 1000).toFixed(1), 's; processor for the start', cpu().toFixed(1), 's')
const done = () => s.page.evaluate(() => __geco.g.render.gpu.device.queue.onSubmittedWorkDone()); await s.page.evaluate(() => __geco.run(0.2)); await done(); console.log('processor until the first picture is there', cpu().toFixed(1), 's', ((Date.now() - t0) / 1000).toFixed(1), 's on the clock'); const a = cpu(), t = Date.now()
for (let i = 0; i < +n; i++) { await s.page.evaluate(() => __geco.draw(1 / 60)); await done() } console.log(`${n} pictures: ${((cpu() - a) / +n).toFixed(2)} s of processor each, ${((Date.now() - t) / +n / 1000).toFixed(2)} s on the clock`)
if (out) await s.page.screenshot({ path: out }); for (const p of (await s.problems()).slice(0, 3)) console.log(p.text.slice(0, 400)); await s.close(); await closeBrowser(true); process.exit(0)
