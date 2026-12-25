// A game's own colours reach every part of every theme, and everything stays readable.
import test from './part.mjs'
import assert from 'node:assert/strict'
import { esbuild as build } from '../tools/bundle.mjs'
import { ROOT } from '../tools/build.mjs'
import { play } from './harness.mjs'

const load = async () => { const r = await build({ stdin: { contents: "export * from './engine/ui/themes'\nexport * from './engine/ui/tint'", resolveDir: ROOT, loader: 'ts' }, bundle: true, write: false, format: 'esm', logLevel: 'silent' }); return import('data:text/javascript;base64,' + Buffer.from(r.outputFiles[0].contents).toString('base64')) }
const OWN = [['#ff5a2e', '#2a0f12'], ['#2f8f6b', '#f1ead6'], ['#7b4dff', '#e9f0fb'], ['#ffc94a', '#10231f'], ['#d61f69', '#fff0f3'], ['#e8ff4a', '#1b1b22'], ['#12b5a6']]

test('own accent and paper: text can be read, and nothing of the old colours is left behind', async () => {
  const { THEMES, recolour, contrast, legible, rgbOf, hex } = await load(), bad = [], need = (what, a, b, least) => { const k = contrast(a, b); if (k < least) bad.push(`${what}: ${k.toFixed(1)}`) }
  const hue = (c) => { const [r, g, b] = rgbOf(c), m = Math.max(r, g, b), d = m - Math.min(r, g, b); return d < 40 ? -1 : ((m === r ? (g - b) / d : m === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60 + 360) % 360 }
  for (const [name, t] of Object.entries(THEMES)) for (const [accent, paper] of OWN) {
    const c = recolour(t, { accent, ...(paper ? { paper } : {}) }), at = `${name} ${accent} on ${paper ?? 'its own paper'}`, p = hex(rgbOf(c.paper)); need(`${at}, text`, c.ink, p, 4.5); need(`${at}, text on the accent`, c.accentInk, accent, 3); need(`${at}, strong words`, legible(accent, p), p, 4.4)
    const css = c.css(c); assert.ok(!/NaN|undefined/.test(css), at); assert.equal(css.length > 1000, true)
    // The shades of the theme's own accent followed.
    const old = hue(t.accent), now = hue(accent); if (old >= 0 && Math.abs((now - old + 540) % 360 - 180) > 40) { const left = [...t.css(t).matchAll(/#[\da-f]{6}\b/gi)].filter((m) => contrast(m[0], t.accent) < 1.05 && Math.abs((hue(m[0]) - old + 540) % 360 - 180) < 4 && css.includes(m[0])); if (left.length) bad.push(`${at}: ${left[0][0]} stayed`) }
  }
  for (const [name, t] of Object.entries(THEMES)) { const same = recolour(t, {}); assert.equal(same.css(same), t.css(t), `${name} changed by itself`) }
  assert.deepEqual(bad, [])
})
test('words that stand out can be read in every theme, in messages and in boxes', async () => {
  const { THEMES, contrast } = await load(), s = await play(`g.box({ pos: [0, 0, 0] })`, { config: `assets: ['font:*']` })
  for (const name of Object.keys(THEMES)) for (const o of [{}, { accent: '#2f8f6b', paper: '#f1ead6' }, { accent: '#ff5a2e', paper: '#2a0f12' }]) {
    const [em, ink, paper] = await s.eval((g, o) => { g.ui.theme(o); g.hud.toast('Hold *this* now'); const e = document.querySelector('.ui-toast:last-child em'), c = (x) => getComputedStyle(x).color, out = [c(e), c(e.parentElement), g.ui.current.paper]; for (const t of document.querySelectorAll('.ui-toast')) t.remove(); return out }, { base: name, ...o })
    assert.ok(contrast(em, paper) >= 3, `${name} ${JSON.stringify(o)}: *words* have a contrast of ${contrast(em, paper).toFixed(1)}`); assert.ok(contrast(ink, paper) >= 4.5, name)
  }
  assert.deepEqual(await s.errors(), []); await s.close()
})
