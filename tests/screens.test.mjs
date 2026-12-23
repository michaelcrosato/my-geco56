// Screens over screens, seats, faces, messages: what stands on the screen and what lies on top.
import test from 'node:test'
import assert from 'node:assert/strict'
import { play } from './harness.mjs'

const BOX = `g.plane({ size: 40, mat: 'olive' }); const e = g.box({ pos: [0, 1], tag: 'hero' }); g.player.entity = e; e.hp = e.maxHp = 100`
const KINDS = `const KINDS = ['panda', 'pig', 'penguin', 'frog', 'fox'].map((id, i) => ({ id, label: ['Bao', 'Truffle', 'Pip', 'Moss', 'Ember'][i], text: 'One line.', model: id, stats: { Speed: i / 5 } }))`
/** What lies on top in the middle of an element, and whether that element is it. */
const onTop = (q) => { const e = [...document.querySelectorAll(q)].filter((x) => !x.closest('.out')).pop(); if (!e) return `no ${q}`; const r = e.getBoundingClientRect(), t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return e.contains(t) ? true : `${t?.className} over ${q}` }

test('the pause menu and all that is opened from it lie over whatever the game shows, and give it back', async () => {
  const s = await play(BOX); await s.run(0.3)
  const SHOWS = {
    report: `void g.report({ title: 'Day 3', rows: [{ label: 'Sold', value: 3 }] })`, scores: `void g.report({ title: 'Round 2', scores: [{ name: 'A', score: 3 }, { name: 'B', score: 1 }] })`, banner: `void g.hud.banner('Gorm', 'He wakes', { hold: true })`, strip: `void g.hud.banner('Wave 3')`,
    say: `void g.say('Tam', 'Hello there, friend.')`, ask: `void g.ask('Sure?', ['Yes', 'No'])`, menu: `void g.menu({ title: 'Shop', items: [{ id: 'a', icon: 'coin' }, { id: 'b', icon: 'star' }] })`, live: `void g.menu({ title: 'Shop', live: true, items: ['a', 'b'] })`, panel: `void g.ui.panel('<p>Own</p>', { title: 'Own' })`,
    standings: `g.hud.standings('Round 1', [{ name: 'A', score: 3 }, { name: 'B', score: 1 }], { seconds: 0 })`, own: `g.ui.el.insertAdjacentHTML('beforeend', '<div class="mine" style="position:absolute;inset:0;z-index:99;background:red;pointer-events:auto">Score</div>')`, root: `g.root.insertAdjacentHTML('beforeend', '<div class="mine" style="position:absolute;inset:0;z-index:99;background:red">Score</div>')`,
  }
  const bad = await s.eval(async (g, [SHOWS, top]) => {
    const onTop = eval(`(${top})`), S = g.ui.shell, out = [], nap = (ms = 40) => new Promise((r) => setTimeout(r, ms)), look = (what, q) => { const r = onTop(q); if (r !== true) out.push(`${what}: ${r}`) }, step = async () => { g._frame(0.3, 1, false); await nap() }
    const through = async (what) => {
      look(what, '.ui-pausescreen .ui-btn.main'); for (const [open, q] of [['settings', '.ui-settings .ui-row'], ['howto', '.ui-howto h2']]) { S[open](); await step(); look(`${what}, ${open}`, q); g.ui.nav.press('back', { hand: 'keyboard', id: 'keys' }); await step(); look(`${what}, after ${open}`, '.ui-pausescreen .ui-btn.main') }
      S.past = 99; S.sure('quit', () => {}); await step(); look(`${what}, quit`, '.ui-sure footer .ui-btn'); g.ui.nav.press('back', { hand: 'keyboard', id: 'keys' }); await step(); g.ui.nav.press('back', { hand: 'keyboard', id: 'keys' }); await step(); if (S.pausing) out.push(`${what}: still paused`)
    }
    for (const [name, code] of Object.entries(SHOWS)) for (const first of [true, false]) {
      const n = g.ui.nav.layers.length, run = () => new Function('g', code)(g), what = `${name} ${first ? 'before' : 'after'} the pause`; if (first) run(); await step(); S.pause(); await step(); if (!first) run(); await step(); await through(what)
      // What was there is there again, and has the buttons.
      const l = g.ui.nav.top; if (['report', 'scores', 'menu', 'panel'].includes(name)) { if (!l || g.ui.nav.layers.length !== n + 1) out.push(`${what}: it is gone`); else look(`${what}, given back`, '.ui-screen:not(.out) h2,.ui-screen:not(.out) .ui-panel') }
      for (const x of [...g.ui.nav.layers]) { x.el.remove(); g.ui.nav.close(x) } g.ui.talk.clear(); document.querySelectorAll('.mine,.ui-screen,.ui-banner').forEach((e) => e.remove()); g.hud.standings(null); g.ui.holds.clear(); g.paused = false; await step()
    } return out
  }, [SHOWS, String(onTop)]); assert.deepEqual(bad, []); assert.deepEqual(await s.errors(), []); await s.close()
})
