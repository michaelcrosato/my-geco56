// One moment of some examples, drawn at several settings while time stands still. node look-sets.mjs <engine folder> <out folder> <example[@seconds]…>; the settings stand in look-sets.json: [[name, script], …]
import fs from 'node:fs'
import path from 'node:path'
const [root, out, ...list] = process.argv.slice(2), WT = path.resolve(root), { openGame, closeBrowser } = await import(WT + '/tools/browser.mjs'), { buildGame, findGame } = await import(WT + '/tools/build.mjs'), old = path.basename(WT) === 'old', sets = old ? [['old', '']] : JSON.parse(fs.readFileSync(new URL('./look-sets.json', import.meta.url), 'utf8')); fs.mkdirSync(out, { recursive: true }); const to = path.resolve(out); process.chdir(WT)
for (const x of list) {
  const [all, at = '2'] = x.split('@'), [who, q = ''] = all.split('?'), [name, biome] = who.split(':'), params = Object.fromEntries(new URLSearchParams(q)), kind = [biome, ...Object.values(params)].filter(Boolean).map((k) => '_' + k).join(''); try {
    const s = await openGame(await buildGame(findGame('examples/' + name)), { page: { width: 1280, height: 720 }, tool: { quality: 'high', scene: 'play', lenient: true, ...(biome ? { biome } : {}), ...(q ? { params } : {}) } }); if (s.state !== 'ready') { console.log(name, s.state); await s.close(); continue }
    await s.page.evaluate((t) => window.__geco.run(t), +at)
    for (const [k, js] of sets) {
      if (js) await s.page.evaluate(js); for (let i = 0; i < 12; i++) await s.page.evaluate(() => { window.__geco.draw() }); await new Promise((r) => setTimeout(r, 400))
      fs.writeFileSync(path.join(to, `${name}${kind}-${at}-${k}.jpg`), await s.page.screenshot({ type: 'jpeg', quality: 93 }))
    }
    const p = (await s.problems()).filter((q) => q.level === 'error'); console.log(all, at, 'done', p.map((q) => q.text.slice(0, 300)).join('\n')); await s.close()
  } catch (e) { console.log(name, String(e.stack ?? e).slice(0, 900)) }
}
await closeBrowser(true); process.exit(0)
