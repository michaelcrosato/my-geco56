// Every screen of the menu, opened once in the built game: what breaks there is found by ./geco check and ./geco tour, not by a player.
/** Opens one, gives it a moment, closes what it opened. A failure becomes an error of the game that names the screen. */
const OPEN = `const g = window.__geco.g, S = g.ui.shell, nav = g.ui.nav, soon = () => new Promise((r) => setTimeout(r, 40)), shut = (n) => { for (let i = 0; i < 9 && nav.layers.length > n; i++) { const l = nav.top; if (l.back) l.back(); else nav.close(l) } }
  const open = async (name, fn) => { const n = nav.layers.length; try { await fn(); for (let i = 0; i < 3; i++) { g._frame(0.1, 1, false); await soon() } if (g.$judged) await window.__gecoLook(name); if (/undefined|\\[object|NaN/.test(nav.layers.length > n ? nav.top.el.textContent : '')) throw new Error('it says "' + /.{0,24}(undefined|\\[object|NaN).{0,12}/.exec(nav.top.el.textContent)[0] + '"') } catch (e) { window.__geco.reports.push({ level: 'error', text: 'The screen "' + name + '" of the menu does not open as it should: ' + e.message, stack: e.stack }) } if (!g._leaving && !S.leaving) shut(n) }`
/** From the title. What the game added to it comes last: it may lead into another scene. */
export const TITLE_SCREENS = `async (t) => { ${OPEN}
  if (g.sceneName !== 'title' || !S.home) return
  await open('how to play', () => S.howto()); await open('settings', () => S.settings()); if (g.inputs.actions.length) await open('buttons', () => S.rebind()); await open('credits', () => S.credits())
  const m = S.o.modes, first = m.find((x) => S.levelsOf(x).length); if (m.length > 3 || first) await open('modes', () => S.play()); if (first || S.o.levels.length) await open('levels', () => S.begin(first))
  if (g.challenges?.list.length) await open('challenges', () => { void g.challenges.open() })
  for (const i of S.o.items ?? []) { if (S.leaving || g.sceneName !== 'title') break; const b = S.home?.querySelector('[data-id="' + CSS.escape(String(i.id)) + '"]'); if (b) await open(i.label, () => b.click()) } }`
/** While somebody plays. */
export const PLAY_SCREENS = `async (t) => { ${OPEN}
  if (g.over || g.demo || g.config.menu === false || g.ui.busy || g.filming) return
  await open('pause', async () => { S.pause(); await soon(); await open('credits', () => S.credits()); await open('settings', () => S.settings())
    for (const r of S.o.pause ?? []) { const b = S.pausing && [...S.pausing.el.querySelectorAll('[data-f]')].find((x) => x.textContent.trim().startsWith(r.label)); if (b && r.run) await open(r.label, () => b.click()) } }); if (S.pausing) S.resume(); if (g.dev?.offered) await open('developer', () => g.dev.open()); if (g.inputs.index.has('journal')) await open('journal', () => g.journal()); if (g.inputs.index.has('map')) await open('map', () => g.map()) }`
