// one.mjs <checkout> <game folder> <out.png> <options as json>: one moment of a game, drawn by the engine of that checkout, and what it complains about. compare.mjs calls it.
import fs from 'node:fs'
process.env.GECO_ROOM = 'off'; const [root, dir, png, given] = process.argv.slice(2), { at, params, quality, device, scene } = JSON.parse(given), { buildGame, findGame } = await import(root + '/tools/build.mjs'), { openGame, closeBrowser } = await import(root + '/tools/browser.mjs')
const s = await openGame(await buildGame(findGame(dir)), { device, sees: true, tool: { quality, scene, params } }); if (s.state === 'ready') { await s.page.evaluate((t) => __geco.run(t), at); fs.writeFileSync(png, await s.page.screenshot()) } else console.log(s.state)
for (const p of await s.problems()) console.log(`${p.count ?? 1}x ${p.text.slice(0, 900)}`); await s.close(); await closeBrowser(true); process.exit(0)
