// Runs inside the page: goes through every menu of a game once, with a real mouse or finger, as somebody who presses everything: the title and what it opens, the
// cards behind it, the pause menu, the panels of winning and losing, and whatever menus a game has made itself. window.__gecoThrough().
(() => {
  const G = () => window.__geco.g, H = () => window.__gecoHands, run = (s) => window.__gecoRun(s), sleep = (ms) => new Promise((r) => setTimeout(r, ms))
  const LEAVE = /^(back|close|cancel|resume|continue|done|ok|zurück|[×x✕←])$/i, bare = (t) => t.replace(/[\d.,:%/]+/g, '#').replace(/\s+/g, ' ').trim(), brief = (t) => t.length > 34 ? t.slice(0, 33) + '…' : t
  /** Rows of the engine's own settings do what they do in every game; only those that a game has added are pressed. */
  const mine = () => { const o = G().ui?.shell?.o; return new Set([...o?.settings ?? [], ...o?.pause ?? []].map((r) => r.label).filter(Boolean)) }
  /** What is open: a name for it, what can be pressed on it, and a mark by which it is known again: a screen of the engine by its title, whatever is chosen on it, any other by its buttons. */
  const screen = () => {
    const g = G(), nav = g.ui?.nav, top = nav?.top && !nav.top.loose ? nav.top : undefined, own = mine(), wide = top && !top.any && top.el.closest('.ui-screen') ? top.el : undefined, page = wide ?? (top?.any ? top.el : undefined) /* what lies below it cannot be pressed */
    const all = H().pressable().filter((b) => (page ? page.contains(b.e) : !b.e.closest('.geco-touch,.ui-pause')) && !b.e.matches('.ui-off,.ui-off *,.ui-row button,input,select,.ui-seat,.ui-seat *' /* places that people take with the device in their hands */)), back = all.filter((b) => b.e.dataset.f === 'back'), room = !!g.net?.room // a round over the network goes by the clock on the wall: ./geco net plays it, not this
    const built = !!wide?.matches('.ui-settings,.ui-dev'), row = (e) => { const r = e.closest('.ui-row,.ui-tab'); return !r || !r.matches('.ui-slides') && !r.querySelector('.ui-k') && (!built || own.has(r.querySelector('b')?.textContent.trim())) }, list = all.filter((b) => b.e.dataset.f !== 'back' && row(b.e) && !(room && b.e.matches('.ui-main,.ui-lead')))
    const head = (page ?? document.body).querySelector(wide ? 'h2,.ui-headline [aria-label],.ui-logo [aria-label]' : 'h1,h2,h3'), name = wide?.classList.contains('ui-home') ? 'the title' : wide?.classList.contains('ui-pausescreen') ? 'the pause menu' : wide?.classList.contains('ui-end') ? 'the end of a round' : (head?.getAttribute('aria-label') ?? head?.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 30)
    return { list, back, top, name: name || (list.length ? 'a screen of its own' : 'the game'), mark: `${g.sceneName} ${wide ? `${wide.className.replace(/\b(ui|geco)-(under|on|in)\b/g, '')} ${name} ${list.length}` : list.map((b) => bare(b.text)).join('|')}` }
  }
  /** What a button may ask of the browser, though nothing on the page shows it: the whole screen, a link in the clipboard, another page. */
  let asked = 0; for (const [o, k] of [[Element.prototype, 'requestFullscreen'], [navigator.clipboard, 'writeText'], [navigator, 'share'], [window, 'open']]) { const f = o?.[k]; if (f) o[k] = function (...a) { asked++; return f.apply(this, a) } }
  /** The last sound that is not the click of a button. */ const heard = () => { const s = G().audio?.log?.findLast((x) => !/^ui_/.test(x.name)); return s ? s.name + s.time : '' }
  /** What a game keeps between rounds may hold anything, itself as well. */ const kept = (o) => { try { return JSON.stringify(o) } catch { return Object.keys(o).join() } }
  /** All that somebody could notice: words, what is marked, what is kept, what is heard. */
  const look = () => { const g = G(); return `${g.sceneName} ${g.ui?.nav?.layers.length} ${document.body.innerText} ${[...document.querySelectorAll('input,select')].map((e) => e.value + e.checked)} ${[...document.querySelectorAll('[aria-checked],[aria-pressed],[aria-selected],[class]')].filter((e) => !e.closest('svg,.ui-hints')).map((e) => (e.getAttribute('aria-checked') ?? e.getAttribute('aria-pressed') ?? e.getAttribute('aria-selected') ?? '') + String(e.className).replace(/\bui-(on|in|out)\b/g, '')).join()} ${kept(g.save)} ${kept(g.session)} ${asked} ${heard()}` }

  /**
   * seconds: of real time at most; cards: how many of a long list are tried; each: runs on every screen when it is first seen, with its name. Gives { pressed, screens: [names], starts, left: [what there was no time for], bad: [{ text, error }] }.
   */
  window.__gecoThrough = async ({ seconds = 60, cards = 6, each } = {}) => {
    const out = { pressed: 0, screens: [], starts: 0, left: [], bad: [] }, t0 = performance.now(), late = () => performance.now() - t0 > seconds * 1000 || !!window.__geco.halt, done = new Map(), R = () => window.__geco.reports, titled = !!G().sceneTable?.().title
    let told = R().length; const fault = (text, error = false) => { if (!out.bad.some((b) => b.text === text)) out.bad.push({ text, error }) }
    /** Errors of the game since the last time belong to what was pressed. */
    const errors = (way) => { const l = R().slice(told).filter((r) => r.level === 'error'); for (const r of l) fault(`${way}: ${r.text.split('\n')[0]}`, true); told = R().length; return l.length > 0 }
    /** Lets the page answer, and a new scene come. */
    const calm = async (was) => { await run(0.35); await sleep(30); const g = G(); for (let i = 0; i < 20 && (g._leaving || g.ui?.shell?.leaving); i++) await run(0.2); if (was !== undefined) for (let i = 0; i < 6 && look() === was; i++) { await sleep(90); await run(0.1) } }
    const home = async () => { await window.__gecoStart(titled ? 'title' : 'play', {}); await calm() }
    const back = async (to) => {
      for (let i = 0; i < 3 && screen().mark !== to; i++) { const s = screen(), b = s.back.find((x) => x.at) ?? (i ? s.list.find((x) => x.at && LEAVE.test(x.text)) : undefined); if (b) await H().press(b.at); else await H().key('Escape', 0.05); await calm() } return screen().mark === to
    }
    /** Points at a button and presses it. Did anything happen that somebody could notice? What lights up under the mouse does not count, but on some screens the mouse chooses by going there. */
    const press = async (b, path) => {
      const words = document.body.innerText; if (!navigator.maxTouchPoints) { await H().mouse(b.at[0] / innerWidth, b.at[1] / innerHeight); await run(0.1) } const chose = document.body.innerText !== words, was = look()
      await H().press(b.at); out.pressed++; await calm(was); return errors(path) || chose || look() !== was
    }
    /** Presses all there is on the open screen, and on what that opens. way: how one gets here. again: comes here once more from the beginning. name: what it is called, if it is no menu. */
    const visit = async (way, again, deep, name) => {
      const here = screen(); if (name) here.name = name; if (done.has(here.mark)) return; const tried = new Set(); done.set(here.mark, tried); if (here.list.length || here.top) { out.screens.push(here.name); await each?.(here.name) }
      const some = here.list.length > cards * 2 ? new Set([...here.list.slice(0, cards - 1), here.list.at(-1)].map((b) => b.text)) : undefined, doubt = [], stays = []
      /** A button as it is now: itself, one with its words, or the one in its place, whose words have changed. */
      const find = ({ e, text }) => { const l = screen().list; return l.find((x) => x.e === e) ?? l.find((x) => x.text === text) ?? l.find((x) => bare(x.text) === bare(text)) ?? (l.length === here.list.length ? l[here.list.findIndex((x) => x.text === text)] : undefined) }
      for (const one of here.list) {
        const { text } = one, name = brief(text), key = bare(text) + text; if (tried.has(key)) continue; tried.add(key); if (some && !some.has(text)) continue; if (late()) { out.left.push(`"${name}" on ${here.name}`); continue }
        if (screen().mark !== here.mark && !await again()) { out.left.push(`"${name}" on ${here.name}`); continue }
        let b = find(one); if (!b) continue
        if (!b.at) { b.e.scrollIntoView({ block: 'center', inline: 'center' }); await sleep(20); b = { ...b, at: H().hit(b.e) } } if (!b.at) { const r = b.e.getBoundingClientRect(), over = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); fault(`"${name}" on ${here.name} cannot be pressed: ${over ? `"${brief(H().said(over))}" lies over it` : 'it is off the screen'}.`); continue }
        const at = [...way, name], path = at.join(' → '), scene = G().sceneName, n = G().clock.tick, row = b.e.parentElement, did = await press(b, path)
        const next = screen(), g = G(), gone = g.sceneName !== scene || g.clock.tick < n; if (gone) { if (!g.demo) out.starts++; await run(0.6); errors(path) } else if (!did) { doubt.push({ one, name, row }); continue } else if (next.mark === here.mark) stays.push({ one, row })
        /* a menu of the game's own that is gone: the round has begun */ if (!gone && !next.top && !next.list.length && next.mark !== here.mark) out.starts++
        if (next.mark !== here.mark && !gone && deep < 3) await visit(at, async () => { if (!await again()) return false; const x = find(one); if (!x?.at) return false; await H().press(x.at); await calm(); return screen().mark === next.mark }, deep + 1, next.list.length === here.list.length && next.list.every((x, i) => x.e === here.list[i].e) ? here.name /* the same buttons with other words */ : undefined)
        if (screen().mark !== here.mark && (gone || !await back(here.mark)) && !late()) { if (!gone && next.top && next.mark !== here.mark && !next.list.length && !next.back.length) fault(`${path}: there is no way back; Escape does nothing there, and no button.`); await again() }
      }
      // Of several to choose from, the one that is chosen already does nothing: it does once another is.
      for (const { one, name, row } of doubt) {
        const other = stays.find((x) => x.row === row || x.row.className === row.className)?.one, is = async (x) => { const b = (screen().mark === here.mark || await again()) && find(x); return !!b?.at && await press(b, name) }
        if (late()) { out.left.push(`"${name}" on ${here.name}`); continue } if (!other || !await is(other) || !await is(one)) fault(`"${name}" on ${here.name} does nothing that one could see.`)
      }
      // In play of a game with menus of its own: Escape opens its pause, if it has one, also where the display has buttons.
      if (here.top || deep > (here.list.length ? 1 : 2) || late() || screen().mark !== here.mark && !await again()) return
      const pause = async () => { await H().key('Escape', 0.05); await calm() }; await pause(); const { list, mark } = screen(); if (list.length && mark !== here.mark) await visit([...way, 'Escape'], async () => { if (!await again()) return false; await pause(); return screen().mark === mark }, deep + 1)
    }
    await home(); const first = screen().mark; await visit([titled ? 'Title' : 'Start'], async () => { await home(); return screen().mark === first }, 0)
    // In a round: the pause menu, and what stands at its end.
    const g0 = G(), engine = g0.config.menu !== false; if (engine && !late()) for (const [name, go] of [['Pause', async () => { await run(0.5); await H().key('Escape', 0.05) }], ['Won', async () => { G().win({ stars: 2 }); await run(5) }], ['Lost', async () => { G().lose(); await run(5) }]]) {
      const open = async () => { await window.__gecoStart('play', {}); await calm(); await go(); await calm(); const { top } = screen(); return !!top }; if (late()) { out.left.push(name); continue } if (!await open()) { errors(name); continue } errors(name); const { mark } = screen(); await visit([name], async () => await open() && screen().mark === mark, 1)
    }
    // With menus of its own that begin on a title of its own: the buttons of its display, and its pause.
    if (!engine && titled) if (late()) out.left.push('the display and the pause of a round'); else { const begin = async () => { await window.__gecoStart('play', {}); await calm() }; await begin(); const { mark } = screen(); await visit(['Play'], async () => { await begin(); return screen().mark === mark }, 1, 'the display') }
    await H().free(); return { ...out, screens: [...new Set(out.screens)], left: [...new Set(out.left)], bad: out.bad.sort((a, b) => +b.error - +a.error), seconds: (performance.now() - t0) / 1000 }
  }
})()
