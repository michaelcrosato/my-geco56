// late.mjs <game folder or example> [--quality low] [--device desktop] [--scene play] [--params json] [--seconds 10] [--night 1] [--eval js]: plays, draws twice a second, and says which shaders were first needed in play
import path from 'node:path'
import fs from 'node:fs'
const [name, ...a] = process.argv.slice(2), o = {}; for (let i = 0; i < a.length; i += 2) o[a[i].slice(2)] = a[i + 1]
const root = process.env.WT ?? process.cwd(), { buildGame, findGame } = await import(root + '/tools/build.mjs'), { openGame, closeBrowser } = await import(root + '/tools/browser.mjs')
const dir = [name, `${root}/examples/${name}`, `${root}/games/${name}`].find((d) => fs.existsSync(path.join(d, 'main.ts'))), built = await buildGame(findGame(dir)), t0 = Date.now()
const patient = async (f) => { for (let i = 0; ; i++) try { return await f() } catch (e) { if (i > 11 || !/no room/.test(String(e?.message))) throw e; await new Promise((r) => setTimeout(r, 20000)) } }
const s = await patient(() => openGame(built, { device: o.device ?? 'desktop', page: { width: +(o.w ?? 480), height: +(o.h ?? 270) }, tool: { quality: o.quality ?? 'low', scene: o.scene ?? 'play', ...(o.params ? { params: JSON.parse(o.params) } : {}), ...(o.webgl ? { webgl: true } : {}) } }))
console.log(name, 'state', s.state, Math.round((Date.now() - t0) / 1000) + ' s'); const n = Math.round((+(o.seconds ?? 10)) * 2)
for (let i = 0; i < n; i++) { await s.page.evaluate(async ([night, first, js, i]) => { const a = window.__geco; if (night && first) a.g.sky?.set?.({ time: 'night' }, 0.01); if (js) await (0, eval)(js)(a.g, i); await a.run(0.5) }, [!!o.night, i === 0, o.eval, i]).catch((e) => console.log(String(e).slice(0, 300))) }
console.log(name, JSON.stringify(await s.page.evaluate(() => { const r = window.__geco.g.render; return { scene: window.__geco.g.sceneName, late: [...r.gpu.late].map(([k, t]) => `${k} ${t.toFixed(1)}`), calls: r.info.calls, tris: r.info.triangles, shaders: r.info.shaders, mb: r.info.mb } }))); if (o.shot) { await new Promise((r) => setTimeout(r, 500)); await s.page.screenshot({ path: o.shot }) }
for (const r of await s.problems()) if (!/ShaderMaterial\) cannot be drawn|only WebGL knew/.test(r.text)) console.log(`${r.count}x ${r.text.slice(0, 500)}`)
await s.close(); await closeBrowser(true)
