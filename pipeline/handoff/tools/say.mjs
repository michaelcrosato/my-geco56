// say.mjs <worktree> <example> <quality> [png]: opens it, draws, prints what went wrong
import fs from 'node:fs'
process.env.GECO_ROOM = 'off'; const [WT, game, quality = 'low', png, params = '{}'] = process.argv.slice(2), { buildGame, findGame } = await import(WT + '/tools/build.mjs'), { openGame, closeBrowser } = await import(WT + '/tools/browser.mjs')
const s = await openGame(await buildGame(findGame(game)), { page: { width: +(process.env.W ?? 480), height: +(process.env.H ?? 270) }, sees: true, tool: { quality, scene: 'play', params: JSON.parse(params) } }); console.log(s.state); await s.page.evaluate(() => __geco.run(0.5)); await s.page.evaluate(() => __geco.g.render.gpu.device.queue.onSubmittedWorkDone())
for (const r of await s.problems()) console.log(`${r.count}x ${r.text.slice(0, 900)}`); if (png) fs.writeFileSync(png, await s.page.screenshot()); await s.close(); await closeBrowser(true); process.exit(0)
