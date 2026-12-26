// Writes down what every page of a command cost: when it opened, was ready and closed, and what its marks say. NODE_OPTIONS="--import $PWD/.github/look-spy.mjs" ./geco check arena
import { chromium } from 'playwright-core'
import { execSync } from 'node:child_process'
const t0 = performance.now(), s = (t) => ((t - t0) / 1000).toFixed(1).padStart(6), real = chromium.launch.bind(chromium), out = [], spent = []; let n = 0
chromium.launch = async (...a) => {
  const t = performance.now(), b = await real(...a), open = b.newContext.bind(b); out.push(`${s(t)} the browser starts, there after ${((performance.now() - t) / 1000).toFixed(1)} s`)
  b.newContext = async (o) => {
    const at = performance.now(), ctx = await open(o), close = ctx.close.bind(ctx), pages = [], id = ++n; ctx.on('page', (p) => { pages.push(p); for (const k of ['evaluate', 'screenshot', 'waitForFunction', 'goto', 'pdf']) { const was = p[k].bind(p); p[k] = async (...x) => { const t = performance.now(), what = `${k} ${typeof x[0] === 'object' && x[0] ? '' : String(x[0]).replace(/\s+/g, ' ').replace(/^.*?(__geco[\w.]+|finished|blind)/, '$1').slice(0, 46)}${typeof x[1] === 'string' ? ' ' + x[1].replace(/\s+/g, ' ').slice(0, 60) : x[1]?.src || Array.isArray(x[1]) ? ' ' + JSON.stringify(x[1]).slice(0, 60) : ''}`; if (what.startsWith('evaluate finished')) { const q = performance.now(); await was(async () => { await window.__geco?.g?.render?.gpu?.device?.queue?.onSubmittedWorkDone?.() }).catch(() => {}); spent.push([id, q, performance.now(), 'the card finishes what it was given, before a picture']) } try { return await was(...x) } finally { spent.push([id, t, performance.now(), what]) } } } })
    ctx.close = async (...x) => {
      const p = pages[0], w = performance.now(), i = p && await Promise.race([p.evaluate(() => ({ marks: performance.getEntriesByType('mark').filter((m) => /^geco/.test(m.name)).map((m) => [m.name.slice(5), Math.round(m.startTime)]), scene: window.__geco?.g?.sceneName, params: window.__geco?.g?.params, tick: window.__geco?.g?.clock?.tick, drawn: window.__geco?.g?.render?.gpu?.frame, blind: !!window.__blind, tool: window.__GECO_TOOL?.quality })).catch(() => null), new Promise((r) => setTimeout(() => r(null), 3000))])
      const c = p && await p.context().newCDPSession(p).then(async (k) => { await k.send('Performance.enable'); const m = (await k.send('Performance.getMetrics')).metrics, v = (q) => m.find((y) => y.name === q)?.value; return `thread ${v('ThreadTime')?.toFixed(1)} s, script ${v('ScriptDuration')?.toFixed(1)} s, heap ${(v('JSHeapUsedSize') / 1e6).toFixed(0)} MB` }).catch(() => '')
      try { const l = execSync('ps -eo time,args', { encoding: 'utf8' }).split('\n').filter((l) => /--type=(gpu-process|renderer)/.test(l)).map((l) => `${/--type=([\w-]+)/.exec(l)[1]} ${l.trim().split(' ')[0]}`); out.push(`${s(w)}  processor time so far: ${l.join(', ')}`) } catch { /* no ps */ }
      out.push(`${s(at)} -${s(w)} page ${String(id).padStart(2)} ${o?.viewport?.width}x${o?.viewport?.height}${i?.blind ? ' unseen' : ' DRAWN '} ${i?.tool ?? ''} ${i?.scene} ${JSON.stringify(i?.params ?? {}).slice(0, 60)}, ${i?.drawn} pictures; ${c}; ${(i?.marks ?? []).map(([k, v]) => `${k} ${(v / 1000).toFixed(1)}`).join(', ')}`); return close(...x)
    }; return ctx
  }; return b
}
process.on('exit', () => {
  if (!out.length) return; console.log('SPY\n' + out.sort().join('\n')); if (!process.env.GECO_SPENT) return
  for (const id of [...new Set(spent.map((x) => x[0]))].slice(0, 6)) { const sum = new Map(); for (const [i, a, b, w] of spent) if (i === id) { const e = sum.get(w) ?? [0, 0]; e[0]++; e[1] += b - a; sum.set(w, e) } console.log(`SPENT on page ${id}`); for (const [w, [k, ms]] of [...sum].sort((a, b) => b[1][1] - a[1][1]).slice(0, 14)) console.log(`   ${(ms / 1000).toFixed(1).padStart(6)} s  ${String(k).padStart(3)} times  ${w}`) }
})
