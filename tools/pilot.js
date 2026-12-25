// Runs inside the page: lets a script or a test play the game. t is the pilot, g is the game.
(() => {
  const G = () => window.__geco.g, run = (s, draw = true) => window.__geco.run(s, draw), sleep = (ms) => new Promise((r) => setTimeout(r, ms)), port = new MessageChannel(), waits = []; port.port1.onmessage = () => waits.shift()?.()
  /** Lets everything that is ready to run go first. */
  const soon = () => new Promise((r) => { waits.push(r); port.port2.postMessage(0) })
  const words = (v) => { try { return typeof v === 'string' ? v : v?.isVector3 ? `(${v.toArray().map((x) => +x.toFixed(2)).join(', ')})` : JSON.stringify(v, (k, x) => x?.isVector3 ? x.toArray().map((n) => +n.toFixed(2)) : typeof x === 'number' ? +x.toFixed(3) : x && typeof x === 'object' && x.constructor?.name !== 'Object' && !Array.isArray(x) && k ? `<${x.label ?? x.constructor?.name}>` : x) } catch { return String(v) } }
  class Pilot {
    lines = []; bots = new Map(); /** @internal Cutscenes are watched, not skipped. */ films = false
    /** Which player the script steers: 1 is the second. */ who = 0
    /** What --each gave this run. */ arg = {}
    get g() { return G() }
    get p() { const all = G().players; return all[this.who] ?? (() => { throw new Error(`t.who = ${this.who}: ${all.length === 1 ? 'only one person plays' : `there are ${all.length} players, counted from 0`}. Seat more: await t.start('play', { players: 2 })`) })() }
    get hero() { return this.p.entity }
    /** The hands that play: those of engine/play/bot.ts, which clips of attract mode play with as well. Here every wait lets the game run, and the view turns at once. */
    get bot() { const p = this.p; let b = this.bots.get(p); if (!b) { b = new window.__gecoBot.Bot(G(), p, async (s) => { if (G().ui?.busy) await sleep(5); await run(s, false) }); b.quick = true; this.bots.set(p, b) } b.films = this.films; return b }
    /** Enters a scene at once, as if chosen from the menu: params.level and params.mode name entries of menu.levels and menu.modes, a name from menu.options sets that option, players: 2 seats a second person. */
    async start(scene = 'play', params = {}) { await window.__gecoStart(scene, params); this.bots.clear(); this.who = 0; await run(1 / 60) }
    // What a script awaits is either one of these methods, or something of the game itself (await g.camera.portrait(boss)). In the second case nobody would let time pass: then it passes by itself, step by step.
    busy = 0; on() { this.busy++ } off() { if (!--this.busy) this.free?.() }
    /** Some steps, also while a menu or a conversation holds the game still. */
    async beat(n = 1) { for (let i = 0; i < n; i++) { if (window.__geco.halt) throw new Error(window.__geco.halt); const g = G(); if (!g.paused) await window.__geco.tick(1); this.beats = (this.beats ?? 0) + 1; if (g.paused || this.beats % 2 === 0) g._frame(1 / 30, 1, false); await soon() } }
    async alongside() {
      let shut = 0
      for (;;) {
        if (this.busy) { await new Promise((r) => { this.free = r }); await soon(); continue } if (this.naps) { await sleep(5); continue }
        await this.beat(); if (this.busy) continue; const g = G(), l = g.ui?.talk?.now, top = g.ui?.nav?.top, asks = l?.box.classList.contains('ui-asks')
        if (l && !asks) { if (++shut > 40) { shut = 0; l.read() } } else if (asks || (g.paused && top)) { if (++shut > 120) throw new Error(`${asks ? `The question "${l.box.querySelector('.ui-words')?.textContent.trim()}"` : 'A menu'} is open, and the script waits for it to be answered. Start it without await, then answer: ${asks ? 'await t.read(0)' : "await t.click('…')"}.`) } else shut = 0
      }
    }
    /** Lets some seconds of game time pass. */
    async wait(seconds = 1) { await run(seconds, false) }
    /** Presses everything at random, like an impatient player; the same way every time. */
    async mash(seconds = 20, seed) { await window.__gecoMonkey(seconds, seed) }
    /** Lets time pass until fn() is true; fails after timeout seconds of game time. */
    async until(fn, timeout = 30, what = String(fn)) { for (let t = 0; t < timeout; t += 0.1) { let v = fn(); if (typeof v?.then === 'function') { this.off(); try { v = await v } finally { this.on() } } if (v) return true; await run(0.1, false) } await run(0); throw new Error(`Waited ${timeout} s of game time, but this never happened: ${what}`) }
    /** Reads a conversation to its end and gives what was said, a list of lines. Every answer (its number from 0, or its text) is for one question; it stops at the first question without one. */
    async read(...answers) {
      const said = [], now = () => G().ui?.talk?.now, plain = (e) => (e?.textContent ?? '').replace(/\s+/g, ' ').trim(); let last, quiet = 0
      for (let i = 0; i < 3000; i++) {
        const l = now(); if (!l) { const top = G().ui?.nav?.top; if (top && !top.loose) break; if ((quiet += 0.1) > (G().filming ? 20 : 1)) break; await run(0.1, false); continue } quiet = 0
        if (l !== last) { last = l; const who = plain(l.box.querySelector('.ui-who,b')), text = plain(l.box.querySelector('.ui-words')); said.push(who ? `${who}: ${text}` : text) }
        if (l.box.classList.contains('ui-asks')) {
          const all = [...l.box.querySelectorAll('.ui-choices > *')], answer = answers.shift(); if (answer === undefined) return said
          const e = typeof answer === 'number' ? all[answer] : all.find((x) => plain(x).toLowerCase().includes(String(answer).toLowerCase())); if (!e) throw new Error(`read(${JSON.stringify(answer)}): the question "${plain(l.box.querySelector('.ui-words'))}" has no such answer. Answers: ${all.map(plain).join(' | ')}`); e.click()
        } else l.read()
        await this.beat(6)
      }
      if (!said.length) throw new Error(`read(): nobody says anything. ${G().ui?.nav?.top ? 'A menu is open: use click().' : 'Start the conversation first, for example with await t.use(somebody).'}`); return said
    }
    /** Enters the right code into the safe or keypad that asks for one. */
    async solve() { await run(0.3, false); const l = G().ui?.nav.top; if (!l?.solve) throw new Error('solve(): nothing asks for a code. First: await t.use("safe").'); l.solve(); await run(1.2) }
    /** Clicks a button or any text on the screen. */
    async click(text) { const all = [...document.querySelectorAll('#geco button, #geco [role=button], #geco [data-focus], #geco a, #geco label, #geco [tabindex]')].filter((e) => e.offsetParent !== null || e.getClientRects().length), t = String(text).toLowerCase(), said = (x) => (x.getAttribute('aria-label') ?? '').toLowerCase(), e = all.find((x) => x.textContent.trim().toLowerCase() === t) ?? all.find((x) => said(x) === t) ?? all.find((x) => x.textContent.toLowerCase().includes(t)) ?? all.find((x) => said(x).includes(t)); if (!e) throw new Error(`click('${text}'): no such button. Buttons on screen: ${all.map((x) => (/[a-z]/i.test(x.textContent) ? x.textContent : x.getAttribute('aria-label') ?? x.textContent).trim().replace(/\s+/g, ' ').slice(0, 30)).filter(Boolean).join(' | ') || 'none'}. This is the scene "${G().sceneName}"${G().sceneName !== 'title' && G().sceneTable().title ? `; the title is one step away: await t.start('title')` : ''}.`); e.click(); await sleep(30); await run(0.05) }
    /** Taps or clicks the 3D world at a place, or the screen at x, y in 0..1. */
    async tap(x, y) { const g = G(), said = x; if (typeof x === 'string') { x = g.nearest(this.hero?.pos ?? [0, 0], x); if (!x) throw new Error(`tap('${said}'): nothing has that tag.`) } if (typeof x === 'object') { const at = x.pos ?? x, v = new (g.camera.three.position.constructor)(at.x ?? at[0], at.y ?? (at.length === 3 ? at[1] : g.groundAt(at[0], at[1])), at.z ?? at.at(-1)); if (x.height) v.y += x.height / 2; const s = g.render.toScreen(v); x = s.x / g.render.width; y = s.y / g.render.height; if (!s.inside) throw new Error(`tap(): ${typeof said === 'string' ? `the nearest '${said}'` : 'that place'} is outside the picture. Walk nearer first.`) } await window.__gecoPointer('tap', x, y); await run(0.12) }
    async drag(x0, y0, x1, y1) { await window.__gecoPointer('drag', x0, y0, x1, y1); await run(0.1) }
    /** Puts the camera somewhere for the next pictures. view() gives it back. */
    view(from, at, fov) { const g = G(), c = g.camera; if (!from) { c.held = false; if (this.saved) { Object.assign(c, this.saved); c.fresh = true; this.saved = null } return } this.saved ??= { mode: c.mode, target: c.target, o: c.o }; c.held = false; c.look(from, at ?? [0, 1, 0], fov); c.held = true }
    /** Takes a picture; all pictures of a run come back on one sheet. */
    async shot(label = '') { G().render?.pipeline?.cut() /* the eye has got used to the light, as it would have in play */; G()._frame(1 / 60, 1); await window.__gecoShot(String(label || `${G().time.toFixed(1)} s`)) }
    /** Saves the picture without the display into the game's own assets, for level cards and menus: then image: 'name'. */
    async picture(name, o = {}) {
      if (!/^[a-z0-9_]+$/.test(name ?? '')) throw new Error(`picture('${name}'): give it a name of small letters, digits and _, such as 'card_1'.`)
      const css = document.head.appendChild(document.createElement('style')); css.textContent = '#geco > :not(canvas), #geco > :not(canvas) * { visibility: hidden !important }'
      try { await window.__gecoPicture('size', o.size ?? [512, 288]); await sleep(60); G()._frame(1 / 60, 1); G()._frame(1 / 60, 1); this.lines.push(await window.__gecoPicture('save', name)) } finally { css.remove(); await window.__gecoPicture('size'); await sleep(60); G()._frame(1 / 60, 1) }
    }
    /** Puts on the display what may stand there at once: goal, timer, boss, hint, toast, say, prompt, popup, or those that are named. */
    async crowd(...kinds) { const no = kinds.find((k) => !CROWD.includes(k)); if (no) throw new Error(`crowd('${no}'): there is no such thing. Kinds: ${CROWD.join(', ')}.`); return crowd(kinds.length ? kinds : CROWD) }
    /** What lies on what, on the display and among your own HTML, and letters that are cut: a list of sentences. Empty when all is well. */
    overlaps() { return overlaps().map((x) => x.split('|')[0]) }
    log(...a) { this.lines.push(a.map(words).join(' ')) }
    /** Fails the test when the value is not truthy. */
    expect(value, message) { if (!value) throw new Error(message ?? `Expected something truthy, got ${words(value)}.`) }
    equal(a, b, message) { if (words(a) !== words(b)) throw new Error(`${message ? message + ': ' : ''}expected ${words(b)}, got ${words(a)}.`) }
    near(a, b, by = 0.1, message) { if (!(Math.abs(a - b) <= by)) throw new Error(`${message ? message + ': ' : ''}expected about ${b} (± ${by}), got ${a}.`) }
  }
  // Buttons and errands: press, hold, release, move, look, jump, goTo, drive, fight, use, explore, mission, command.
  for (const k of ['press', 'hold', 'release', 'move', 'look', 'jump', 'goTo', 'drive', 'fight', 'use', 'explore', 'mission', 'command']) Pilot.prototype[k] = function (...a) { return this.bot[k](...a) }
  // Remembers where in the script the last call was made: an error that comes from the game's own code later does not know.
  const METHODS = Object.getOwnPropertyNames(Pilot.prototype).filter((k) => !['constructor', 'on', 'off', 'beat', 'alongside'].includes(k) && typeof Object.getOwnPropertyDescriptor(Pilot.prototype, k).value === 'function')
  for (const k of METHODS) { const f = Pilot.prototype[k]; Pilot.prototype[k] = function (...a) { if (!this.inside) { const e = {}; Error.captureStackTrace?.(e); this.at = e; this.inside = true; try { const r = f.apply(this, a); if (typeof r?.then !== 'function') return r; this.on(); return r.finally(() => this.off()) } finally { this.inside = false } } return f.apply(this, a) } }
  window.__gecoStart = async (scene, params = {}) => { const g = G(); g.paused = false; for (const p of g.players) if (!p.bot) p.input.free(); await g._enter(scene, g.ui?.shell?.chosen?.(scene, params) ?? params); document.querySelector('.ui-wipe')?.replaceChildren() /* pictures do not wait for the curtain */ }
  window.__gecoPilot = async (body, arg) => {
    const t = new Pilot(); if (arg !== undefined) t.arg = arg
    // The script's own pauses in real time: nothing happens in the game meanwhile, so that it plays out the same way every time.
    const later = window.setTimeout; t.naps = 0; window.setTimeout = (fn, ms, ...a) => { if (t.busy || (G()._inTick && !/geco-script-/.test(new Error().stack))) return later(fn, ms, ...a); t.naps++; return later(() => { try { fn(...a) } finally { t.naps-- } }, ms) }
    let watch; const stop = new Promise((_, no) => { watch = setInterval(() => { if (window.__geco.halt) no(new Error(window.__geco.halt)) }, 200) }), work = (async () => { await body(t, window.__geco.g) })(); work.catch(() => {})
    try { await Promise.race([work, stop, t.alongside()]); t.busy++; await run(0); await sleep(0); await sleep(0); return { lines: t.lines } } catch (e) {
      window.__geco.halt = ''; G()._frame(1 / 60, 1); const no = /\bt\.(\w+) is not a function/.exec(e?.message)
      return { lines: t.lines, error: { message: no && !(no[1] in t) ? `t.${no[1]}(): there is no such method. t has: ${METHODS.join(', ')}.` : `${!e?.name || e.name === 'Error' || e.name === 'GecoError' ? '' : e.name + ': '}${e?.message ?? e}`, stack: e?.stack, at: t.at?.stack } }
    } finally { t.busy = 1; clearInterval(watch); window.setTimeout = later }
  }

  // ---- looking for things a player would complain about ----
  const seen = (e) => { const s = getComputedStyle(e); return s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > 0.05 && e.getClientRects().length > 0 }
  /** What a list that scrolls leaves visible of an element, or null. cut: it goes on outside. */
  const visible = (e) => { const r = e.getBoundingClientRect(); let { left, top, right, bottom } = r, cut = false; for (let p = e.parentElement; p && p.id !== 'geco'; p = p.parentElement) { const s = getComputedStyle(p); if (!/auto|scroll|hidden|clip/.test(s.overflow)) continue; const b = p.getBoundingClientRect(); if (left < b.left - 1 || top < b.top - 1 || right > b.right + 1 || bottom > b.bottom + 1) cut = true; left = Math.max(left, b.left); top = Math.max(top, b.top); right = Math.min(right, b.right); bottom = Math.min(bottom, b.bottom) } return right - left < 2 || bottom - top < 2 ? null : { left, top, right, bottom, width: right - left, height: bottom - top, cut } }
  const texts = () => [...G().root.querySelectorAll('*')].filter((e) => !e.closest('canvas,svg,style,script,.ui-tl') && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && seen(e)).map((e) => ({ e, r: visible(e), t: e.textContent.trim().replace(/\s+/g, ' ').slice(0, 40), f: parseFloat(getComputedStyle(e).fontSize) * (e.getBoundingClientRect().width / (e.offsetWidth || 1) || 1) })).filter((x) => x.r)
  /** What a person would call a part of the display. */
  const NAMES = { 'ui-goal': 'the goal', 'ui-timer': 'the clock', 'ui-boss': 'the bar of the boss', 'ui-hint': 'the lesson', 'ui-toast': 'the message', 'ui-strip': 'the line', 'ui-tl': 'the big lettering', 'ui-alarm': 'the warning', 'ui-sub': 'the words of', 'ui-box': 'the talk', 'ui-prompt': 'the button to press', 'ui-map': 'the map', 'ui-slots': 'the slots', 'ui-bar': 'the bar', 'ui-count': 'the counter', 'ui-text': 'the text', 'ui-html': 'your HTML', 'ui-pop': 'the popup', 'ui-mark': 'the sign', 'ui-board': 'the standings', 'ui-pause': 'the pause button', 'ui-rc-word': 'the big word' }
  const PIECES = Object.keys(NAMES).map((c) => (c === 'ui-tl' ? '.ui-banner>.ui-tl,.ui-mt-card>.ui-tl' : c === 'ui-rc-word' ? '.ui-rc-word' : `.ui-hud .${c},.ui-talk.ui-pass .${c}`)).join(), OURS = /(^|\s)(ui|geco)-/, said = (e) => (e.getAttribute('aria-label') ?? e.textContent).trim().replace(/\s+/g, ' ').slice(0, 34)
  /** The largest piece of a game's own HTML that something visible belongs to, but not the sheet that holds all of it. */
  const owns = () => {
    const root = G().root, most = innerWidth * innerHeight * 0.45, out = new Set(); for (const e of root.querySelectorAll('*')) {
      if (e.matches('style,script,br,canvas#geco-canvas') || !(e.matches('img,canvas,svg,button,input') || [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) || !seen(e)) continue
      let top = null, ours = false; for (let p = e; p && p !== root; p = p.parentElement) { if (p.matches('.ui-root')) break; if (OURS.test(p.getAttribute('class') ?? '') || p.id?.startsWith('geco')) { ours = true; break } const r = p.getBoundingClientRect(); if (r.width * r.height < most) top = p } if (!ours && top && !top.closest('canvas')) out.add(top)
    } return [...out]
  }
  /** What lies on what among the parts of the display, the buttons under the thumbs and a game's own HTML; and letters that are cut. Each as 'what is wrong|how to correct it'. */
  const overlaps = () => {
    const g = G(), out = [], root = g.root.getBoundingClientRect(), box = (r) => ({ l: r.left, t: r.top, r: r.right, b: r.bottom }), id = (e) => e.id ? '#' + e.id : e.classList[0] ? '.' + e.classList[0] : `<${e.localName}>`
    const all = [...g.root.querySelectorAll(PIECES)].filter((e) => seen(e) && !e.closest('.ui-rest,.ui-out,.ui-lost,.ui-hud.ui-away') && !e.parentElement.closest(PIECES)).map((e) => { const c = [...e.classList].find((x) => NAMES[x]), words = c === 'ui-goal' ? e.querySelector('span:last-child') : c === 'ui-mark' ? e.querySelector('.ui-dot') : c === 'ui-pop' ? e.firstElementChild : e, own = c === 'ui-html' && !e.querySelector('[class^=ui-],[class^=geco-]'); return { k: c, e, own, ...box(words.getBoundingClientRect()), name: c === 'ui-html' ? own ? `your HTML "${said(e)}"` : `"${said(e)}"` : c === 'ui-sub' ? `the words "${said(e)}"` : c === 'ui-pause' || c === 'ui-map' ? NAMES[c] : `${NAMES[c]} "${said(e)}"` } })
    for (const e of g.root.querySelectorAll('[data-solid]:not([data-solid=false])')) if (seen(e) && !e.closest('.ui-at')) { const own = !OURS.test(e.getAttribute('class') ?? ''); all.push({ k: 'solid', own, solid: true, e, ...box(e.getBoundingClientRect()), name: own ? `your HTML ${id(e)} "${said(e)}"` : `the panel "${said(e)}"` }) }
    for (const e of owns()) if (!e.closest('[data-solid],.ui-at,.ui-screen')) all.push({ k: 'own', own: true, e, ...box(e.getBoundingClientRect()), name: `your HTML ${id(e)} "${said(e)}"` })
    for (const [i, t] of (g.inputs?.touchRects?.() ?? []).entries()) all.push({ k: 'touch', e: null, l: t.x + root.left, t: t.y + root.top, r: t.x + t.w + root.left, b: t.y + t.h + root.top, name: 'a touch control', i })
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
      const a = all[i], b = all[j]; if (a.k === 'touch' && b.k === 'touch' || a.e && b.e && (a.e.contains(b.e) || b.e.contains(a.e)) || a.k === 'ui-mark' && b.k === 'ui-mark') continue; const w = Math.min(a.r, b.r) - Math.max(a.l, b.l), h = Math.min(a.b, b.b) - Math.max(a.t, b.t); if (w < 6 || h < 5 || w * h < 0.07 * Math.min((a.r - a.l) * (a.b - a.t), (b.r - b.l) * (b.b - b.t))) continue
      const own = [a, b].filter((x) => x.own), bare = own.find((x) => !x.solid && x.k === 'own'); out.push(`${a.name[0].toUpperCase()}${a.name.slice(1)} lies on ${b.name}.|${bare ? own.length > 1 ? 'Both are yours: give them different places.' : `Write data-solid on your element: <div data-solid …>. Then the display keeps clear of it. Or let g.hud.html() find it a place.` : own.length ? 'Move your element: the display cannot go any further, and touch controls stay where they are.' : 'Say it shorter, or give one of them another place (at: …).'}`)
    }
    // Letters that are cut by the box they stand in; words that stand above each other one by one.
    for (const { e, t } of texts()) {
      if (e.closest('.ui-screen,[data-off],.ui-rest')) continue; const range = document.createRange(); range.selectNodeContents(e); const lines = [...range.getClientRects()].filter((r) => r.width > 2 && r.height > 2); let cut = false
      for (let p = e; p && p !== g.root && !cut; p = p.parentElement) { const s = getComputedStyle(p); if (/auto|scroll/.test(s.overflowY + s.overflowX) || !/hidden|clip/.test(s.overflowY + s.overflowX)) continue; const b = p.getBoundingClientRect(); cut = lines.some((r) => { const share = (Math.min(r.bottom, b.bottom) - Math.max(r.top, b.top)) / r.height; return share < 0.7 && share > 0.04 || r.right > b.right + 4 && r.left < b.right && s.textOverflow !== 'ellipsis' }) }
      if (cut) out.push(`The text "${t}" is cut: its box is too small.|Give the box more room, or take overflow: hidden off it.`)
      const rows = new Set(lines.map((r) => Math.round(r.top / 4))).size, words = e.textContent.trim().split(/\s+/).length; if (rows > 3 && words / rows < 1.7 && words >= rows && !e.closest('table')) out.push(`The text "${t}" stands in a column of single words.|Give it more width, or say it shorter.`)
    } return [...new Set(out)]
  }
  /** Puts everything on the display that may stand there at once, over what is there already: a goal, a clock, the bar of a boss, a lesson, news, somebody who speaks, words over the hero, a button to press. It stays: for the end of a look. */
  let full = Infinity; const CROWD = ['goal', 'timer', 'boss', 'hint', 'toast', 'say', 'prompt', 'popup'], crowd = async (kinds = CROWD) => {
    const g = G(), h = g.hud, me = g.player?.entity, does = (k) => kinds.includes(k); if (!h || g.demo || g.over || g.ui?.busy || g.filming) return false; const act = g.inputs.actions.find((a) => a.name !== 'confirm')?.name, had = (id) => g.ui.huds.some((d) => d.items.has(id) || [...d.items.values()].some((i) => i.el.classList.contains('ui-' + id)))
    h.calm = false; if (does('goal') && !had('goal')) h.goal('Bring the *four bells* to the gate before the night is over', () => '1 / 4'); if (does('timer') && !had('timer')) h.timer('$timer', { from: 95 }); if (does('boss') && me && !had('boss')) h.boss(me, 'The Guardian of the Gate')
    if (does('hint')) void h.hint(act ? `Press [${act}] just before a blow lands to turn it aside` : 'Stand still until the watchman has gone by', { done: () => false }); if (does('toast')) h.toast('The bridge is down', { kind: 'warn', seconds: 30 }); if (does('say')) void g.say('Ann Finch', 'Did you hear that? Something moved behind the mill, and it was not the wind.', { seconds: 30, voice: false })
    if (does('prompt') && act) for (const d of h.each()) d.prompt('Open the chest', act); if (does('popup') && me) { h.popup(me, '-20'); h.popup(me, 'Perfect catch! +12', { crit: true }); h.popup(me, '+5') } await run(0.4); full = g.time; G()._frame(1 / 60, 1, false); await soon()
    for (const a of document.getAnimations()) try { a.finish() } catch { /* one without an end */ } return true // all that jumped up has come to rest
  }
  window.__gecoCrowd = crowd
  window.__gecoAudit = () => {
    const g = G(), out = [], W = innerWidth, H = innerHeight, leaves = texts(), menu = g.ui?.nav?.top && !g.ui.nav.top.loose
    if (!menu && !g.demo && !g.over && !g.filming) { out.push(...overlaps().slice(0, 6)); const left = [...new Set((g.ui?.huds ?? []).flatMap((h) => h.left))]; if (left.length && g.time < full /* filled to the brim, a small screen has to do without something */) out.push(`The display has no room for ${left.map((x) => `"${x}"`).join(', ')} on this screen, and leaves it out.|Show less at once, make it smaller, or spread it over other places (at: …).`) }
    for (const x of leaves) {
      if (/undefined|NaN|\[object|null\b/.test(x.t)) out.push(`The screen says "${x.t}".|A value shown to the player is missing or wrong.`)
      if (!x.r.cut && (x.r.right > W + 4 || x.r.left < -4 || x.r.bottom > H + 4 || x.r.top < -4)) { if (!x.e.closest('[data-off]')) out.push(`The text "${x.t}" runs off the screen.|Use a shorter text, or place it with g.hud, which keeps clear of the edges.`) }
      if (x.f < (W < 1000 ? 10.5 : 11.5) && !x.e.closest('[data-touch]')) out.push(`The text "${x.t}" is only ${x.f.toFixed(0)} px high.|Players will not be able to read it; use the hud's own sizes.`)
    }
    for (let i = 0; i < leaves.length; i++) for (let j = i + 1; j < leaves.length; j++) { const a = leaves[i], b = leaves[j]; if (a.e.contains(b.e) || b.e.contains(a.e) || a.e.parentElement === b.e.parentElement && [a, b].every((x) => getComputedStyle(x.e).display === 'inline') /* words that flow on over several lines */ || a.e.closest('[data-world]') || b.e.closest('[data-world]')) continue; const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left), h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top); if (w > 6 && h > 5 && w * h > 0.25 * Math.min(a.r.width * a.r.height, b.r.width * b.r.height)) { const za = a.e.closest('[data-layer]'), zb = b.e.closest('[data-layer]'); if (za === zb) out.push(`The texts "${a.t}" and "${b.t}" lie on top of each other.|Give them different places (at: 'top-left', …) or let g.hud stack them.`) } }
    const touch = g.inputs?.touchRects?.() ?? []; const big = [...g.root.querySelectorAll('.ui-tl')].filter(seen).map((e) => ({ e, r: e.getBoundingClientRect(), t: e.getAttribute('aria-label') ?? '' })) // large lettering, letter by letter
    for (const r of touch) for (const x of [...leaves, ...big]) if (!x.e.closest('[data-touch],.ui-screen') && x.r.left < r.x + r.w && x.r.right > r.x && x.r.top < r.y + r.h && x.r.bottom > r.y && x.r.width < W * 0.8) out.push(`The text "${x.t}" lies under a touch control.|Move it to another corner.`)
    // The buttons under the thumb show the first word of a long name.
    const wide = (el) => { const r = document.createRange(); r.selectNodeContents(el); return r.getBoundingClientRect().width } // the words, not the box they stand in
    for (const b of g.inputs?.devices?.touch?.shown ? g.inputs.devices.touch.buttons : []) { const all = b.look.label ?? b.a.label, el = b.el.querySelector('span,em'), says = el?.textContent.replace(/\s+/g, ' ') ?? ''; if (all === b.a.label && says && says !== all && b.look.show !== false) out.push(`The touch button "${all}" only says "${says}".|Give the action ${b.a.name} a label of up to nine letters, or one whose first word is enough.`); else if (el && !b.none && b.look.show !== false && (!b.fold || b.el.classList.contains('ui-there')) && wide(el) > b.el.getBoundingClientRect().width * 1.35) out.push(`The name "${says}" is wider than its touch button.|Give the action ${b.a.name} a shorter label.`) }
    const h = g.player?.entity; if (h) { if (h.pos.y < -30 && !h.flies) out.push(`The player's character has fallen out of the world (y = ${h.pos.y.toFixed(0)}).|Put ground under the start, or catch falls with a zone or g.respawn().`); if (h.alive && g.sceneName === 'play' && h.visible) { const s = g.render.toScreen(h.center ?? h.pos); if (!s.inside && g.camera.mode !== 'first' && !g.camera.inShot && !g.filming) out.push(`The player's character is not on the screen.|Let the camera follow it: g.camera.follow(hero, 'third').`) } }
    const i = g.render.info; return { out: [...new Set(out)].slice(0, 12), calls: i.calls, tris: i.triangles, textures: i.pictures, programs: i.shaders, entities: g.entities.length, sounds: g.audio?.log?.length ?? null, music: g.audio?.playing ?? null, time: g.time, scene: g.sceneName, over: g.over, hero: h ? h.pos.toArray().map((v) => +v.toFixed(1)) : null }
  }
  /** For the check of contrast: every text with its colours, and a way to take the texts away for a moment, so that what is behind them can be seen. */
  window.__gecoInk = (on) => {
    const id = 'geco-no-ink'; document.getElementById(id)?.remove(); if (!on) return
    const rgb = (c) => (c.match(/[\d.]+/g) ?? []).map(Number), whole = new Set(), top = G().ui?.nav?.top, over = top && !top.loose ? top.el : null, list = texts().filter((x) => (!over || over.contains(x.e)) && !x.e.closest('.ui-tl,.ui-off,.ui-wait,.ui-out,[disabled],[data-world]')).map((x) => {
      const p = x.e.parentElement; if (x.t.length > 1 || p.childElementCount < 3) return x // typed out letter by letter: what counts is the word
      const r = visible(p); if (whole.has(p) || !r) return null; whole.add(p); return { ...x, r, t: p.textContent.trim().replace(/\s+/g, ' ').slice(0, 40) }
    }).filter(Boolean).map((x) => {
      const s = getComputedStyle(x.e), c = rgb(s.webkitTextFillColor || s.color); let alpha = c[3] ?? 1; for (let e = x.e; e && e.id !== 'geco'; e = e.parentElement) alpha *= +getComputedStyle(e).opacity
      const drawn = /text/.test(s.webkitBackgroundClip) || parseFloat(s.webkitTextStrokeWidth) > 0 || x.e.getAnimations?.({ subtree: false }).some((a) => a.playState === 'running'), halo = s.textShadow === 'none' ? [] : [...s.textShadow.matchAll(/rgba?\([^)]*\)/g)].map((m) => rgb(m[0])).filter((h) => (h[3] ?? 1) > 0.3)
      return { t: x.t, r: x.r, c, alpha, drawn, halo }
    }).filter((x) => !x.drawn && x.alpha > 0.3)
    const css = document.head.appendChild(document.createElement('style')); css.id = id; css.textContent = '#geco * { color: transparent !important; -webkit-text-fill-color: transparent !important; text-shadow: none !important; transition: none !important }'; return list
  }
  /** Mashes buttons like an impatient player, repeatably. Whatever menu opens is left again after two seconds. Returns the milliseconds an ordinary step took: a world that is built in between does not count. */
  window.__gecoMonkey = async (seconds, seed = 12345) => {
    const g = G(), acts = g.inputs.actions.map((a) => a.name), p = g.player; let s = seed, held = 0; window.__gecoMonkey.on = true; const costs = []; const rnd = () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff, nav = g.ui?.nav
    const leave = () => { const l = nav?.top; if (!l) g.paused = false; else if (l.back) l.back(); else nav.press('ok', { hand: nav.hand, id: 'keys' }, false, l.player); if (nav?.top === l && l && held > 5) { nav.close(l); l.el.remove(); g.paused = false } }
    for (let t = 0, i = 0; t < seconds; t += 0.4, i++) {
      if (g.paused || (nav?.top && !nav.top.loose)) { if ((held += 0.4) > 2) leave() } else held = 0
      const a = rnd() * 6.28, fwd = rnd() < 0.65; p.input.set({ move: !fwd ? [Math.sin(a), Math.cos(a)] : i % 12 < 6 ? [Math.sin(a) * 0.4, 1] : [1, Math.sin(a) * 0.4], hold: acts.filter((n) => rnd() < (/gas|sprint/.test(n) ? 0.8 : 0.12)), press: acts.length ? [acts[Math.floor(rnd() * acts.length)]] : [] })
      if (g.inputs.usesPointer) await window.__gecoPointer('tap', 0.15 + rnd() * 0.7, 0.15 + rnd() * 0.7)
      const t0 = performance.now(), n = window.__geco.played; if (g.paused) g._frame(0.4, 1, false); else await run(0.4, false); const steps = (window.__geco.played - n) * 60; if (steps > 1) costs.push((performance.now() - t0) / steps)
    }
    p.input.free(); for (let i = 0; i < 4 && held > 0 && !g.over && (g.paused || (nav?.top && !nav.top.loose)); i++) { held = 9; leave(); await run(0.1, false) } await run(1 / 60); window.__gecoMonkey.on = false; return costs.sort((a, b) => a - b)[costs.length >> 1] ?? 0
  }
})()
