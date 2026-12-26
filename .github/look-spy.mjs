// Writes down what every page of a command cost: when it opened, was ready and closed, and what its marks say. NODE_OPTIONS="--import $PWD/.github/look-spy.mjs" ./geco check arena
import { chromium } from 'playwright-core'
const t0 = performance.now(), s = (t) => ((t - t0) / 1000).toFixed(1).padStart(6), real = chromium.launch.bind(chromium), out = []; let n = 0
chromium.launch = async (...a) => {
  const t = performance.now(), b = await real(...a), open = b.newContext.bind(b); out.push(`${s(t)} the browser starts, there after ${((performance.now() - t) / 1000).toFixed(1)} s`)
  b.newContext = async (o) => {
    const at = performance.now(), ctx = await open(o), close = ctx.close.bind(ctx), pages = [], id = ++n; ctx.on('page', (p) => pages.push(p))
    ctx.close = async (...x) => {
      const p = pages[0], w = performance.now(), i = p && await Promise.race([p.evaluate(() => ({ marks: performance.getEntriesByType('mark').filter((m) => /^geco/.test(m.name)).map((m) => [m.name.slice(5), Math.round(m.startTime)]), scene: window.__geco?.g?.sceneName, params: window.__geco?.g?.params, tick: window.__geco?.g?.clock?.tick, drawn: window.__geco?.g?.render?.gpu?.frame, blind: !!window.__blind, tool: window.__GECO_TOOL?.quality })).catch(() => null), new Promise((r) => setTimeout(() => r(null), 3000))])
      const c = p && await p.context().newCDPSession(p).then(async (k) => { await k.send('Performance.enable'); const m = (await k.send('Performance.getMetrics')).metrics, v = (q) => m.find((y) => y.name === q)?.value; return `thread ${v('ThreadTime')?.toFixed(1)} s, script ${v('ScriptDuration')?.toFixed(1)} s, heap ${(v('JSHeapUsedSize') / 1e6).toFixed(0)} MB` }).catch(() => '')
      out.push(`${s(at)} -${s(w)} page ${String(id).padStart(2)} ${o?.viewport?.width}x${o?.viewport?.height}${i?.blind ? ' unseen' : ' DRAWN '} ${i?.tool ?? ''} ${i?.scene} ${JSON.stringify(i?.params ?? {}).slice(0, 60)}, ${i?.drawn} pictures; ${c}; ${(i?.marks ?? []).map(([k, v]) => `${k} ${(v / 1000).toFixed(1)}`).join(', ')}`); return close(...x)
    }; return ctx
  }; return b
}
process.on('exit', () => { if (out.length) console.log('SPY\n' + out.sort().join('\n')) })
