// When does the sea vanish while a device gives up its finer waves, and what does the water wear then? node look-sea.mjs [times]
process.env.GECO_ROOM = 'off'; const { openGame, closeBrowser } = await import('../tools/browser.mjs'), { buildGame, findGame } = await import('../tools/build.mjs')
const b = await buildGame(findGame('examples/sea'))
for (let k = 0; k < +(process.argv[2] ?? 6); k++) {
  const s = await openGame(b, { sees: false, blind: true, live: true, tool: { quality: 'high', mute: true, slow: 200 } })
  const out = await s.page.evaluate(async () => {
    const { drawn, asked } = window.__blind, next = () => new Promise(requestAnimationFrame), { g } = window.__geco, { render } = g, { gpu, pipeline: P } = render, w = g.water.all[0], m = w.material, lines = []; let was = ''
    const began = performance.now(), busy = () => asked.some((x) => x.done > performance.now() - 300), state = (gone) => {
      const d = gpu.wear(m), recs = [...P.drawer.things].filter((t) => t.o.material === m).flatMap((t) => t.recs.map((r) => `${r.way}/${r.on}/${r.ds}${r.dress !== d ? `(wears ${r.dress.stamp})` : ''}/${r.pipe.made ? 'made' : r.pipe.dead ? 'DEAD' : r.pipe.start ? 'in line' : 'coming'}`)), olds = d.olds.map((o) => `${o.stamp}${o.within === d.common ? '' : ' OTHER SCENE'}${o.pics.filter((p) => gpu.picture(p.u.value, p.type).stamp !== p.stamp).map((p) => ' LOST ' + p.name).join('')}`)
      return `${gone ? 'GONE' : 'seen'} scene ${g.sceneName} lean ${render.lean} turned ${gpu.turned} turning ${P.turning ? `${JSON.stringify(P.turning.next)} calm ${P.turning.calm} there ${P.turning.there} rounds ${P.turning.rounds}` : 'no'} SWELL ${m.flags.SWELL} COPY ${m.flags.COPY} MIRROR ${m.flags.MIRROR} stamp ${d.stamp} on late ${P.drawer.ons.size} olds [${olds.join(' | ')}] recs [${recs.join('  ')}]` }
    for (const lean of [1, 2, 0]) { const t0 = performance.now(); render.lean = lean; render.afford(); lines.push(`${Math.round(t0 - began)} ms: lean is set to ${lean}`); while (performance.now() < t0 + 1000 || busy() && performance.now() < t0 + 15000) { drawn.clear(); await next(); const gone = ![...drawn].some((x) => /^water ocean/.test(x)), now = state(gone); if (now !== was) { was = now; lines.push(`${Math.round(performance.now() - began)} ms, picture ${gpu.frame}: ${now}`) } } }
    return lines
  }); const i = out.findIndex((l) => /: GONE/.test(l)); console.log(`--- ${k}: ${out.length} changes, ${out.filter((l) => /: GONE/.test(l)).length} of them without the sea`); if (i >= 0) console.log(out.slice(Math.max(0, i - 6), i + 8).join('\n')); await s.close()
}
await closeBrowser(true); process.exit(0)
