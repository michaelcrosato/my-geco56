// For a while only: now and then the first picture of a game is dark on a real card. This repeats that moment and keeps what it finds.
import fs from 'node:fs'
import sharp from 'sharp'
const { play } = await import('../tests/harness.mjs'), text = fs.readFileSync('tests/rooms.test.mjs', 'utf8'), MAP = /const MAP = `([^`]*)`/.exec(text)[1], rooms = ['boilers', 'controls', 'pumps', 'roofyard']
fs.mkdirSync('out', { recursive: true }); const mean = async (png) => { const { data } = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true }); return data.reduce((a, b) => a + b, 0) / data.length }
const code = `const l = g.state.l = g.level(\`${MAP}\`, { style: 'plant', seed: 5, legend: { S: 'mark' }, rooms: { ${rooms.map((r, i) => `${'ABCDEF'[i]}: '${r}'`).join(', ')} } })`
const once = async (i, more) => {
  const s = await play(code, { config: "look: 'horror'", sees: true, page: { width: 320, height: 180 }, tool: { quality: more ? 'ultra' : 'low' } }); await s.run(0.3)
  await s.eval((g) => { const r = g.state.l.rooms.find((r) => r.theme === 'roofyard') ?? g.state.l.rooms[0]; g.camera.look([r.center.x, 4.6, r.center.z], [r.center.x + 1, 6.4, r.center.z], 50); g.render.pipeline.cut?.() }); await s.run(0.5)
  const a = await s.page.screenshot(), m = await mean(a); let r = `${i} ${more ? 'ultra' : 'low'}: ${m.toFixed(1)}`
  if (m < 12) {
    const state = await s.page.evaluate(async () => { const g = __geco.g, R = g.render, px = await (async () => { const { data } = await R.pixels(); let n = 0; for (let i = 0; i < data.length; i += 4) n += data[i] + data[i + 1] + data[i + 2]; return n / data.length * 4 / 3 })()
      return { canvas: px, gone: R.gone, time: g.time, info: R.info, meter: 0, over: [...document.querySelectorAll('#geco > *, .ui-root > *')].map((e) => { const c = getComputedStyle(e); return `${e.nodeName}.${e.className} op ${c.opacity} bg ${c.backgroundColor} ${c.visibility} ${c.display}` }).slice(0, 40), animations: document.getAnimations().map((a) => `${a.effect?.target?.className} ${a.playState} ${a.currentTime}`).slice(0, 20), reports: __geco.reports.map((x) => x.text).slice(0, 4) } })
    const b = await s.page.screenshot(), again = await mean(b); fs.writeFileSync(`out/dark-${i}-a.png`, a); fs.writeFileSync(`out/dark-${i}-b.png`, b); r += ` DARK, a moment later ${again.toFixed(1)}\n${JSON.stringify(state, null, 1)}`
  }
  console.log(r); await s.close(); return m
}
const until = Date.now() + 20 * 60e3; let i = 0, dark = 0; while (Date.now() < until && dark < 6) { const l = await Promise.all([once(i++, false), once(i++, i % 6 === 0), once(i++, false)].slice(0, i % 2 ? 3 : 1)); dark += l.filter((m) => m < 12).length } console.log(`${i} starts, ${dark} dark`); process.exit(0)
