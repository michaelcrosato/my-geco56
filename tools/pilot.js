// Runs inside the page: lets a script or a test play the game. t is the pilot, g is the game.
(() => {
  const G = () => window.__geco.g, H = () => window.__gecoHands, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), port = new MessageChannel(), waits = []; port.port1.onmessage = () => waits.shift()?.()
  /** The page runs by itself, as for a player (--real): time cannot be made there, only waited for. */ const REAL = !window.__GECO_TOOL?.hold
  const frame = () => new Promise((r) => requestAnimationFrame(r))
  /** So long on the clock on the wall, and until the game has come as far: a slow machine takes longer. A game that stands still holds nobody up. */
  const pass = async (s) => { const t0 = performance.now(), from = window.__geco.played, gone = () => (performance.now() - t0) / 1000; while (gone() < s || !G().paused && window.__geco.played - from < s * 0.95 && gone() < s * 40) { if (window.__geco.halt) throw new Error(window.__geco.halt); await frame() } }
  const run = (s, draw = true) => REAL ? pass(s) : window.__geco.run(s, draw); window.__gecoRun = (s) => run(s, false)
  if (REAL && window.__geco?.g) { const g = G(), tick = g._tick.bind(g); g._tick = async () => { await tick(); window.__geco.played += 1 / 60 } }
  /** How evenly pictures come while the page runs by itself: { fps, slow: how many took over 50 ms, worst: { ms, at, scene } }. */
  let last = 0; const gaps = [], beat = (t) => { requestAnimationFrame(beat); if (last) gaps.push({ ms: t - last, at: G().time, scene: G().sceneName }); last = t }; if (REAL) requestAnimationFrame(beat)
  window.__gecoPace = () => gaps.length ? { fps: 1000 * gaps.length / gaps.reduce((a, x) => a + x.ms, 0), slow: gaps.filter((x) => x.ms > 50).length, worst: gaps.reduce((a, x) => x.ms > a.ms ? x : a) } : null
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
    get bot() { const p = this.p; let b = this.bots.get(p); if (!b) { b = new window.__gecoBot.Bot(G(), p, async (s) => { if (G().ui?.busy) await sleep(5); if (!this.roams) this.stuck(); await run(s, false) }); b.quick = true; this.bots.set(p, b) } b.films = this.films; return b }
    /** Fails when a menu or a paper has held the game still for a while: whoever walks or waits would do so for ever. */
    stuck() {
      const g = G(), top = g.ui?.nav?.top, el = top?.el; if (REAL || !g.paused || !top || top.loose || g._leaving) { this.still = undefined; return } if (this.still?.el !== el) this.still = { el, n: 0 }; if (++this.still.n < 60) return
      const head = (el.querySelector('h2')?.textContent ?? el.querySelector('.ui-words')?.textContent ?? el.textContent).trim().replace(/\s+/g, ' ').slice(0, 50), paper = el.classList.contains('ui-paper'); this.still = undefined
      throw new Error(`${paper ? 'The paper' : 'The screen'} "${head}" is open and holds the game: nothing goes on before it is ${paper ? 'read: await t.read()' : `answered: ${el.classList.contains('ui-talk') || g.ui.talk?.now ? 'await t.read()' : "await t.click('…')"}`}.`)
    }
    /** Enters a scene at once, as if chosen from the menu, or a challenge by its id, whose clock then runs: start('challenge', 'three-coins'). params.level and params.mode name entries of menu.levels and menu.modes, a name from menu.options sets that option, players: 2 seats a second person. */
    async start(scene = 'play', params = {}, more) { if (scene === 'challenge' && typeof params === 'string') await window.__gecoStart(G().challenges.get(params).scene, { ...more, challenge: params }); else await window.__gecoStart(scene !== 'play' ? scene : G().ui?.shell?.o.levels?.find?.((l) => String(l.id) === String(params?.level))?.scene ?? scene /* a level may be a scene of its own */, { ...params, ...more /* players: 2 is meant the same wherever it stands */ }); this.bots.clear(); this.who = 0; await run(1 / 60) }
    // ---- what a person has in the hands: real events, for menus and controls of the game's own ----
    /** @internal Whoever takes the keys, a controller or the screen in his hands steers from there on: after an errand (t.goTo, t.use, t.look) the controls would still be with the script. What it holds stays held, and nobody hears the real ones: that is said. */
    hands(who) {
      const g = G(); for (const p of g.players ?? []) {
        const { input: i } = p, f = p.bot ? null : i.forced; if (!f || f.press.size || f.down /* pressed, and not heard yet */) continue
        if (f.hold.size || f.dir?.lengthSq?.() > 0 || f.move?.some((v) => v)) { if (!this.toldHands) this.log(`${who}: this script holds ${[...f.hold].map((k) => `'${k}'`).join(', ') || 'the stick'} (t.hold, t.move), and while it does nobody hears a real key or finger. Let go first: await t.release().`); this.toldHands = true } else if (p.entity) g.autopilot(p).free(); else i.free()
      }
    }
    /** Presses a key of the real keyboard by its place: 'KeyJ', 'Space', 'Escape', 'ShiftLeft+KeyW'. For so many seconds of the game; true leaves it down, false lets it go. */
    async key(code, seconds) { if (seconds !== false) this.hands('t.key()'); await H().key(code, seconds) }
    /** A controller, 0 to 3, there from the first time it is named: await t.pad(0).press('cross'); t.pad(1).move(0, 1). make: 'xbox', 'playstation' or 'nintendo'. */
    pad(n = 0, make) { this.hands('t.pad()'); return new (H().Pad)(this, n, make) }
    /** A finger on the screen at x, y in 0..1, for some seconds. true leaves it there: const f = await t.touch(0.2, 0.8, true); await f.to(0.3, 0.7, 0.5); await f.up(). */
    async touch(x, y, seconds) { this.hands('t.touch()'); return H().touch(this, x, y, seconds) }
    /** The mouse goes to x, y in 0..1, and with seconds it presses there; true leaves the button down, false lets it go. button: 'left', 'right', 'middle'. */
    async mouse(x, y, seconds, button) { if (seconds !== false) this.hands('t.mouse()'); await H().mouse(x, y, seconds, button) }
    /** Rolls the mouse wheel by some notches. */
    async wheel(notches) { await H().wheel(notches) }
    /** Lets real time pass, as in a browser: for what the page does by the clock on the wall, such as loading, setTimeout or a loop of its own. The game goes on meanwhile. */
    async real(seconds = 1) { if (REAL) return pass(seconds); let last = performance.now(), owed = 0; const end = last + seconds * 1000; while (last < end) { await frame(); const t = performance.now(); owed += Math.min(0.1, (t - last) / 1000); last = t; const n = Math.floor(owed * 60); if (n) { owed -= n / 60; await run(n / 60, false) } } }
    /** Goes through every menu once with mouse or finger, pressing everything: { pressed, screens, starts, left, bad: [{ text, error }] }. seconds: of real time at most. */
    async menus(o) { return window.__gecoThrough(o) }
    // What a script awaits is either one of these methods, or something of the game itself (await g.camera.portrait(boss)). In the second case nobody would let time pass: then it passes by itself, step by step.
    busy = 0; on() { this.busy++ } off() { if (!--this.busy) this.wake?.() }
    /** Some steps, also while a menu or a conversation holds the game still. */
    async beat(n = 1) { for (let i = 0; i < n; i++) { if (window.__geco.halt) throw new Error(window.__geco.halt); if (REAL) { await frame(); continue } const g = G(); if (!g.paused) await window.__geco.tick(1); this.beats = (this.beats ?? 0) + 1; if (g.paused || this.beats % 2 === 0) g._frame(1 / 30, 1, false); await soon() } }
    async alongside() {
      let shut = 0
      for (;;) {
        if (this.busy) { await new Promise((r) => { this.wake = r }); await soon(); continue } if (this.naps) { await sleep(5); continue }
        await this.beat(); if (this.busy) continue; const g = G(), l = g.ui?.talk?.now, top = g.ui?.nav?.top, asks = l?.box.classList.contains('ui-asks')
        if (l && !asks) { if (++shut > 40) { shut = 0; l.read() } } else if (!window.__gecoMonkey?.on /* random play finds its own way out */ && (asks || (g.paused && top))) { if (++shut > 120) throw new Error(`${asks ? `The question "${l.box.querySelector('.ui-words')?.textContent.trim()}"` : 'A menu'} is open, and the script waits for it to be answered. Start it without await, then answer: ${asks ? 'await t.read(0)' : "await t.click('…')"}.`) } else shut = 0
      }
    }
    /** Lets some seconds of game time pass. */
    async wait(seconds = 1) { await run(seconds, false) }
    /** Presses everything at random, like an impatient player; the same way every time, and another way for every seed. */
    async mash(seconds = 20, seed) { await window.__gecoMonkey(seconds, seed) }
    /** Lets time pass until fn() is true; fails after timeout seconds of game time. */
    async until(fn, timeout = 30, what = String(fn)) {
      const t0 = performance.now(); for (let t = 0; t < timeout; t += 0.1) { let v = fn(); if (typeof v?.then === 'function') { this.off(); try { v = await v } finally { this.on() } } if (v) return true; this.stuck(); await run(0.1, false) } await run(0)
      const took = (performance.now() - t0) / 1000; throw new Error(`Waited ${timeout} s of game time, but this never happened: ${what}${took < timeout / 2 && window.__gecoByClock ? `\n  On the clock that took only ${took.toFixed(0)} s. What the page does by that clock (loading, setTimeout) needs real time: await t.real(5).` : ''}`)
    }
    /** Reads a conversation to its end, or a paper that is open, and gives what was said, a list of lines. Every answer (its number from 0, or its text) is for one question; it stops at the first question without one. */
    async read(...answers) {
      const said = [], now = () => G().ui?.talk?.now, plain = (e) => (e?.textContent ?? '').replace(/\s+/g, ' ').trim(); let last, quiet = 0
      for (let i = 0; i < 3000; i++) {
        const l = now(); if (!l) { const top = G().ui?.nav?.top; if (top?.el.classList.contains('ui-paper')) { said.push(plain(top.el.querySelector('.ui-leaf') ?? top.el)); top.back(); quiet = 0.7; await this.beat(6); continue } if (top && !top.loose) break; if ((quiet += 0.1) > (G().filming ? 20 : 1)) break; await run(0.1, false); continue } quiet = 0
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
    /** Clicks a button, or anything else on the page with that text. What the game has made itself is clicked with the real mouse or finger, where it is. */
    async click(text) {
      const all = [...document.querySelectorAll('button,[role=button],[data-f],[data-focus],a,label,summary,[onclick],[tabindex]')].filter((e) => e.offsetParent !== null || e.getClientRects().length), t = String(text).toLowerCase().trim(), says = (x) => x.textContent.trim().replace(/\s+/g, ' ').toLowerCase(), said = (x) => (x.getAttribute('aria-label') ?? '').toLowerCase(), find = (l) => l.find((x) => says(x) === t) ?? l.find((x) => said(x) === t) ?? l.find((x) => says(x).includes(t)) ?? l.find((x) => said(x).includes(t))
      const e = find(all) ?? find(H().pressable().map((b) => b.e)) ?? [...document.body.querySelectorAll('*')].reverse().find((x) => !x.childElementCount && says(x) === t && x.getClientRects().length && !x.closest('script,style'))
      if (!e) throw new Error(`click('${text}'): no such button. Buttons on screen: ${H().pressable().map((b) => b.text.slice(0, 30)).filter((x, i, l) => l.indexOf(x) === i).join(' | ') || 'none'}. This is the scene "${G().sceneName}"${G().sceneName !== 'title' && G().sceneTable().title ? `; the title is one step away: await t.start('title')` : ''}.${(() => { const T = this.tapped; if (!T || G().time - T.time > 4 || G().time < T.time) return ''; const n = G().render.toScreen(T.v); return ` The tap before it went to ${T.x.toFixed(0)}, ${T.y.toFixed(0)}${T.on && !/canvas/.test(T.on) ? ` onto "${T.on}"` : ''}, and that place is at ${n.x.toFixed(0)}, ${n.y.toFixed(0)} now.` })()}`)
      const ours = /(^|\s)(ui|geco)-/; if (ours.test(e.getAttribute('class') ?? '') || e.parentElement?.closest('.ui-btn,.ui-card,.ui-row')) { e.click(); await sleep(30); await run(0.05); return }
      if (!H().hit(e)) { e.scrollIntoView({ block: 'center', inline: 'center' }); await sleep(30) } const at = H().hit(e); if (!at) { const r = e.getBoundingClientRect(), over = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); throw new Error(`click('${text}'): it is there, but no player can press it: ${getComputedStyle(e).visibility === 'hidden' ? 'it is hidden (visibility)' : over ? `"${H().said(over).slice(0, 40)}" lies over it` : 'it is off the screen'}.`) }
      await H().press(at); await sleep(30); await run(0.05)
    }
    /** Taps or clicks the 3D world at a place, or the screen at x, y in 0..1. */
    async tap(x, y) { const g = G(), said = x; if (typeof x === 'string') { x = g.nearest(this.hero?.pos ?? [0, 0], x) ?? g.entities.find((e) => e.name === said); if (!x) throw new Error(`tap('${said}'): nothing has that tag or name.`) } if (typeof x === 'object') { const at = x.pos ?? x, v = new (g.camera.three.position.constructor)(at.x ?? at[0], at.y ?? (at.length === 3 ? at[1] : g.groundAt(at[0], at[1])), at.z ?? at.at(-1)); if (x.height) v.y += x.height / 2; let s = g.render.toScreen(v); for (let i = 0; i < 90; i++) { const [a, b] = [s.x, s.y]; await run(1 / 60); s = g.render.toScreen(v); if (Math.hypot(s.x - a, s.y - b) < 0.5) break /* a view that still glides would take the place away from under the finger */ } this.tapped = { v, x: s.x, y: s.y, time: g.time, on: String(document.elementFromPoint(s.x, s.y)?.className ?? '').slice(0, 40) }; x = s.x / g.render.width; y = s.y / g.render.height; if (!s.inside) throw new Error(`tap(): ${typeof said === 'string' ? `the nearest '${said}'` : 'that place'} is outside the picture. Walk nearer first.`) } await H().press(H().spot(x, y, 't.tap')); await run(0.12) }
    /** Drags with the finger or the mouse from one point of the screen to another, all in 0..1. */
    async drag(x0, y0, x1, y1) { await H().drag(x0, y0, x1, y1); await run(0.1) }
    /** Puts the camera somewhere for the next pictures. view() gives it back, looking the way it did. */
    view(from, at, fov) { const g = G(), c = g.camera; if (!from) { c.held = false; c.plays = undefined; if (this.saved) { Object.assign(c, this.saved); c.fresh = true; this.saved = null } return } this.saved ??= { mode: c.mode, target: c.target, o: c.o, yaw: c.yaw, pitch: c.pitch }; c.plays = this.saved.mode; c.held = false; c.look(from, at ?? [0, 1, 0], fov); c.held = true }
    /** Takes a picture; all pictures of a run come back on one sheet. */
    async shot(label = '') { if (!REAL) { await G().assets.settled() /* a map that the card has painted only now is drawn into the HUD in the frame that follows */; G().render?.pipeline?.cut() /* the eye has got used to the light, as it would have in play */; G()._frame(1 / 60, 1); if (G().assets.rough.size) { await G().assets.settled(); G()._frame(1e-3, 1) } /* the map is as fine as somebody sees it who looks for a moment */ } await window.__gecoShot(String(label || `${G().time.toFixed(1)} s`)); last = 0 }
    /** Films somebody as the player sees them: a picture every so many steps, cut out round them, with the time, the move and the speed. Stick and buttons stay as they are meanwhile. tall: how many of their heights a picture shows. */
    async film(seconds = 1, label = '', { every = 3, tall = 2.2, of = this.hero } = {}) {
      if (!of?.pos) throw new Error("film(): there is nobody to film. Say whom: await t.film(1, 'the boss', { of: boss })"); const g = G(), R = g.render, V = of.pos.constructor, eye = Math.max(0, R.rigs.findIndex((r) => r.player === this.p)), h = (of.height ?? 1.7) * tall
      // Somebody else than the hero is not where the player looks: a camera of its own goes along with him, on the side on which that of the player is, or on the nearest from which nothing hides him.
      const cam = g.camera, own = !cam.held && of !== this.hero, far = h / 2 / Math.tan((cam.three?.fov ?? 60) * Math.PI / 360) * 1.15, mid = () => { const at = of._ob?.position ?? of.pos; return new V(at.x, at.y + h / tall / 2, at.z) }; let side
      const from = (a) => { const c = mid(); return new V(c.x + Math.sin(a) * far, c.y + far * 0.22, c.z + Math.cos(a) * far) }, follow = () => { if (!own) return; if (side === undefined) { const c = mid(), e = (R.rigs[eye] ?? cam).three.position, a = Math.atan2(e.x - c.x, e.z - c.z); side = [0, 0.6, -0.6, 1.2, -1.2, 1.9, -1.9, 2.5, -2.5, Math.PI].map((d) => a + d).find((d) => g.physics.clear(c, from(d), [of, ...(of.parent ? [of.parent] : [])])) ?? a } this.view(from(side), mid()) }
      for (let i = 1; i <= Math.max(1, Math.round(seconds * 60 / every)); i++) {
        if (REAL) { await pass(every / 60); follow() } else for (let k = every; k--;) { if (window.__geco.halt) throw new Error(window.__geco.halt); if (!g.paused) await window.__geco.tick(1); if (!k) await g.assets.settled(); follow(); g._frame(1 / 60, 1, !k) }
        const at = of._ob?.position ?? of.pos, up = (y) => R.toScreen(new V(at.x, at.y + y, at.z), eye), m = up(h / tall / 2), px = Math.hypot(up(h).x - up(0).x, up(h).y - up(0).y), v = of.vel, name = of.motion?.name ?? of.doing ?? ''
        await window.__gecoRoll([m.x, m.y, Math.max(40, px)], `${(i * every / 60).toFixed(2)} ${name}${v ? ` ${Math.hypot(v.x, v.z).toFixed(1)}` : ''}`)
      } if (own) this.view()
      await window.__gecoRoll(null, String(label || `${g.time.toFixed(1)} s`))
    }
    /** Saves the picture without the display into the game's own assets, for level cards and menus: then image: 'name'. */
    async picture(name, o = {}) {
      if (!/^[a-z0-9_]+$/.test(name ?? '')) throw new Error(`picture('${name}'): give it a name of small letters, digits and _, such as 'card_1'.`)
      const css = document.head.appendChild(document.createElement('style')); css.textContent = '#geco > :not(canvas), #geco > :not(canvas) * { visibility: hidden !important }'
      const size = o.size ?? [512, 288] // where much else runs the page hears late of its new size, and a canvas that changes after the picture is black
      try { await window.__gecoPicture('size', size); for (let i = 0; i < 200 && innerWidth !== size[0]; i++) await sleep(25); G().render.resize(); await sleep(60); G()._frame(1 / 60, 1); G()._frame(1 / 60, 1); this.lines.push(await window.__gecoPicture('save', name)) } finally { css.remove(); await window.__gecoPicture('size'); await sleep(60); G()._frame(1 / 60, 1) }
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
  // Buttons and errands: press, hold, release, move, look, jump, goTo, drive, fight, cast, hook, use, explore, mission, command.
  for (const k of ['press', 'hold', 'release', 'move', 'look', 'jump', 'goTo', 'drive', 'fight', 'cast', 'hook', 'use', 'explore', 'mission', 'command']) Pilot.prototype[k] = function (...a) { return this.bot[k](...a) }
  // Remembers where in the script the last call was made: an error that comes from the game's own code later does not know.
  const METHODS = Object.getOwnPropertyNames(Pilot.prototype).filter((k) => !['constructor', 'on', 'off', 'beat', 'alongside', 'stuck', 'hands'].includes(k) && typeof Object.getOwnPropertyDescriptor(Pilot.prototype, k).value === 'function')
  // Whoever plays by themselves answers menus on the way.
  // A siege that nobody looks at gets a picture every four seconds of play instead of thirty a second: rules never ask a frame, and most of the time went into them.
  for (const k of ['explore', 'command']) { const f = Pilot.prototype[k]; Pilot.prototype[k] = async function (...a) { const geco = window.__geco, was = geco.stride; this.roams = true; if (k === 'command' && window.__blind && G().sieges?.length) geco.stride = 240; try { return await f.apply(this, a) } finally { this.roams = false; geco.stride = was } } }
  // No game has an action called pause: it is asked for as with Escape or Start.
  const { press } = Pilot.prototype; Pilot.prototype.press = function (...a) { const g = G(), stop = a.includes('pause') && !g.inputs.index.has('pause'); if (stop) { if (g.ui?.shell?.pausing) g.resume(); else if (g.pause) g.pause(this.p) } const rest = stop ? a.filter((x) => x !== 'pause') : a; if (rest.length || !stop) return press.apply(this, rest) }
  const told = (P, names, of) => { for (const k of names) { const f = P[k]; P[k] = function (...a) { const t = of(this); if (!t || t.inside) return f.apply(this, a); const e = {}; Error.captureStackTrace?.(e); t.at = e; t.inside = true; try { const r = f.apply(this, a); if (typeof r?.then !== 'function') return r; t.on(); return r.finally(() => t.off()) } finally { t.inside = false } } } }
  told(Pilot.prototype, METHODS, (t) => t); told(H().Pad.prototype, ['press', 'hold', 'release', 'move', 'look', 'unplug'], (p) => p.t); told(H().Finger.prototype, ['to', 'up'], (f) => f.t)
  /** How many people the last start of a script has seated: whoever starts without saying a number has one again. */ let seated = 0
  window.__gecoStart = async (scene, params = {}) => {
    const g = G(), S = g.ui?.shell; g.net?.leave?.() /* a room for others that is still open */; g.paused = false; for (const p of g.players) if (!p.bot) p.input.free()
    if (scene === 'title' && !g.sceneTable().title) scene = 'play' // a game with menus of its own begins there
    if (seated > 1 && params.players === undefined) params = { ...params, players: Math.max(1, g.inputs.least) }; seated = params.players ?? 0; const what = params.challenge === undefined ? S?.chosen?.(scene, params) ?? params : params
    if (!REAL) await g._enter(scene, what); else { const { state } = g; g.go(scene, what, { fade: 0 }); while (g.state === state || g._leaving || !(g.time > 0)) { if (window.__geco.halt) throw new Error(window.__geco.halt); await frame() } }
    document.querySelector('.ui-wipe')?.replaceChildren() /* pictures do not wait for the curtain */
  }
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
  /** Where the controls under the thumbs are, while they can be seen: a replay and a table of results take them away. */
  const thumbs = () => [...G().root.querySelectorAll('.geco-touch')].some((e) => +getComputedStyle(e).opacity > 0.05) ? G().inputs?.touchRects?.() ?? [] : []
  /** Letters as high as they are drawn, in pixels. offsetWidth is a whole number: only what it cannot explain is a scale. */
  const tall = (e) => { const w = e.getBoundingClientRect().width, o = e.offsetWidth; return parseFloat(getComputedStyle(e).fontSize) * (!w || !o || Math.abs(w - o) < 0.6 ? 1 : w / o) }
  /** The lines of words that an element has itself. Many fonts ask for much more height than their letters fill: that is left out. */
  const inked = (e) => { const range = document.createRange(), f = tall(e); return [...e.childNodes].filter((n) => n.nodeType === 3 && n.textContent.trim()).flatMap((n) => { range.selectNodeContents(n); return [...range.getClientRects()] }).filter((r) => r.width > 0).map((r) => { const d = Math.max(0, (r.height - f) / 2); return { left: r.left, right: r.right, top: r.top + d, bottom: r.bottom - d } }) }
  /** Where the words of an element stand, not the box that holds them: a number in the middle of a large button leaves the rest of it free. */
  const ink = (e) => { const l = inked(e), all = (f, k) => f(...l.map((r) => r[k])); return l.length ? { left: all(Math.min, 'left'), top: all(Math.min, 'top'), right: all(Math.max, 'right'), bottom: all(Math.max, 'bottom') } : null }
  /** What a list that scrolls leaves visible of the words of an element, or of its box if it has none; or null. cut: it goes on outside. */
  const visible = (e) => { const words = ink(e); let { left, top, right, bottom } = words ?? e.getBoundingClientRect(), cut = false; for (let p = words ? e : e.parentElement; p && p.id !== 'geco'; p = p.parentElement) { const s = getComputedStyle(p); if (!/auto|scroll|hidden|clip/.test(s.overflow)) continue; const b = p.getBoundingClientRect(); if (left < b.left - 1 || top < b.top - 1 || right > b.right + 1 || bottom > b.bottom + 1) cut = true; left = Math.max(left, b.left); top = Math.max(top, b.top); right = Math.min(right, b.right); bottom = Math.min(bottom, b.bottom) } return right - left < 2 || bottom - top < 2 ? null : { left, top, right, bottom, width: right - left, height: bottom - top, cut } }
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
    if (!g.root.classList.contains('ui-boarded') /* under the standings they are hidden */) for (const [i, t] of (g.inputs?.touchRects?.() ?? []).entries()) all.push({ k: 'touch', e: null, l: t.x + root.left, t: t.y + root.top, r: t.x + t.w + root.left, b: t.y + t.h + root.top, name: 'a touch control', i })
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
      const a = all[i], b = all[j]; if (a.k === 'touch' && b.k === 'touch' || a.e && b.e && (a.e.contains(b.e) || b.e.contains(a.e)) || a.k === 'ui-mark' && b.k === 'ui-mark') continue; const w = Math.min(a.r, b.r) - Math.max(a.l, b.l), h = Math.min(a.b, b.b) - Math.max(a.t, b.t); if (w < 6 || h < 5 || w * h < 0.07 * Math.min((a.r - a.l) * (a.b - a.t), (b.r - b.l) * (b.b - b.t))) continue
      const own = [a, b].filter((x) => x.own), bare = own.find((x) => !x.solid && x.k === 'own'); out.push(`${a.name[0].toUpperCase()}${a.name.slice(1)} lies on ${b.name}.|${bare ? own.length > 1 ? 'Both are yours: give them different places.' : `Write data-solid on your element: <div data-solid …>. Then the display keeps clear of it. Or let g.hud.html() find it a place.` : own.length ? 'Move your element: the display cannot go any further, and touch controls stay where they are.' : 'Say it shorter, or give one of them another place (at: …).'}`)
    }
    // Letters that are cut by the box they stand in; words that stand above each other one by one. Round fonts call themselves half as tall again as their letters are, which fill one size in the middle.
    for (const { e, t, f } of texts()) {
      if (e.closest('.ui-screen,[data-off],.ui-rest')) continue; const range = document.createRange(); range.selectNodeContents(e); const lines = [...range.getClientRects()].filter((r) => r.width > 2 && r.height > 2); let cut = false
      for (let p = e; p && p !== g.root && !cut; p = p.parentElement) { const s = getComputedStyle(p); if (/auto|scroll/.test(s.overflowY + s.overflowX) || !/hidden|clip/.test(s.overflowY + s.overflowX)) continue; const b = p.getBoundingClientRect(); cut = lines.some((r) => { const mid = (r.top + r.bottom) / 2, half = Math.min(r.height, f) / 2, share = (Math.min(mid + half, b.bottom) - Math.max(mid - half, b.top)) / half / 2; return share < 0.75 && share > 0.04 || r.right > b.right + 4 && r.left < b.right && s.textOverflow !== 'ellipsis' }) }
      if (cut) out.push(`The text "${t}" is cut: its box is too small.|Give the box more room, or take overflow: hidden off it.`)
      const rows = new Set(lines.map((r) => Math.round(r.top / 4))).size, words = e.textContent.trim().split(/\s+/).length; if (rows > 3 && words / rows < 1.7 && words >= rows && !e.closest('table')) out.push(`The text "${t}" stands in a column of single words.|Give it more width, or say it shorter.`)
    } return [...new Set(out)]
  }
  /** Puts everything on the display that may stand there at once, over what is there already: a goal, a clock, the bar of a boss, a lesson, news, somebody who speaks, words over the hero, a button to press. It stays: for the end of a look. */
  let full = Infinity; const CROWD = ['goal', 'timer', 'boss', 'hint', 'toast', 'say', 'prompt', 'popup'], crowd = async (kinds = CROWD) => {
    const g = G(), h = g.hud, me = g.player?.entity, does = (k) => kinds.includes(k); if (!h || g.demo || g.over || g.ui?.busy || g.filming) return false; const act = g.inputs.actions.find((a) => a.name !== 'confirm')?.name, had = (id) => g.ui.huds.some((d) => d.items.has(id) || [...d.items.values()].some((i) => i.el.classList.contains('ui-' + id)))
    const say = (s) => g.ui.told?.as(s) ?? s /* in a test language it is tried with that as well */; h.calm = false; if (does('goal') && !had('goal')) h.goal(say('Bring the *four bells* to the gate before the night is over'), () => '1 / 4'); if (does('timer') && !had('timer')) h.timer('$timer', { from: 95 }); if (does('boss') && me && !had('boss')) h.boss(me, say('The Guardian of the Gate'))
    if (does('hint')) void h.hint(act ? say(`Press [${act}] just before a blow lands to turn it aside`) : say('Stand still until the watchman has gone by'), { done: () => false }); if (does('toast')) h.toast(say('The bridge is down'), { kind: 'warn', seconds: 30 }); if (does('say')) void g.say('Ann Finch', say('Did you hear that? Something moved behind the mill, and it was not the wind.'), { seconds: 30, voice: false })
    if (does('prompt') && act) for (const d of h.each()) d.prompt(say('Open the chest'), act); if (does('popup') && me) { h.popup(me, '-20'); h.popup(me, say('Perfect catch! +12'), { crit: true }); h.popup(me, '+5') } await run(0.4); full = g.time; G()._frame(1 / 60, 1, false); await soon()
    for (const a of document.getAnimations()) try { a.finish() } catch { /* one without an end */ } return true // all that jumped up has come to rest
  }
  window.__gecoCrowd = crowd
  window.__gecoAudit = () => {
    const g = G(), out = [], W = innerWidth, H = innerHeight, leaves = texts(), menu = g.ui?.nav?.top && !g.ui.nav.top.loose
    if (!menu && !g.demo && !g.over && !g.filming) { out.push(...overlaps().slice(0, 6)); const left = [...new Set((g.ui?.huds ?? []).flatMap((h) => h.left))]; if (left.length && g.time < full /* filled to the brim, a small screen has to do without something */) out.push(`The display has no room for ${left.map((x) => `"${x}"`).join(', ')} on this screen, and leaves it out.|Show less at once, make it smaller, or spread it over other places (at: …).`) }
    for (const x of leaves) {
      if (/undefined|NaN|\[object|null\b/.test(x.t)) out.push(`The screen says "${x.t}".|A value shown to the player is missing or wrong.`)
      if (!x.r.cut && (x.r.right > W + 4 || x.r.left < -4 || x.r.bottom > H + 4 || x.r.top < -4)) { if (!x.e.closest('[data-off]')) out.push(`The text "${x.t}" runs off the screen.|Use a shorter text, or place it with g.hud, which keeps clear of the edges.`) }
      if (tall(x.e) < (W < 1000 ? 10.2 : 11.2) && !x.e.closest('[data-touch]')) out.push(`The text "${x.t}" is only ${tall(x.e).toFixed(1)} px high.|Players will not be able to read it; use the hud's own sizes.`)
    }
    // A button of the game's own that is cut off by the edge together with what it stands in. Whatever slides in from beside the screen is moved with a transform.
    for (const { e, text, ours } of window.__gecoHands?.pressable?.() ?? []) {
      if (ours || e.closest('[data-off],[data-world],[data-touch]')) continue; const r = e.getBoundingClientRect(), inside = (r) => Math.max(0, Math.min(r.right, W) - Math.max(r.left, 0)) * Math.max(0, Math.min(r.bottom, H) - Math.max(r.top, 0)) / Math.max(1, r.width * r.height); if (inside(r) > 0.5) continue
      let cut = inside(r) > 0.05, slides = false; for (let p = e; p && p !== g.root && p !== document.body; p = p.parentElement) { const c = getComputedStyle(p), k = p === e ? 0 : inside(p.getBoundingClientRect()); if (c.transform !== 'none' || c.translate !== 'none' || /auto|scroll/.test(c.overflowX + c.overflowY)) slides = true; if (k > 0.1 && k < 0.98) cut = true }
      if (cut && !slides) out.push(`The button "${text}" lies outside of the screen.|Let its line wrap (flex-wrap: wrap), make the others narrower, or place it from the other edge.`)
    }
    const top = g.ui?.nav?.top, sheet = top && !top.loose ? top.el : null // what is open covers what lies behind it
    for (let i = 0; i < leaves.length; i++) for (let j = i + 1; j < leaves.length; j++) { const a = leaves[i], b = leaves[j]; if (sheet && sheet.contains(a.e) !== sheet.contains(b.e) || a.e.contains(b.e) || b.e.contains(a.e) || a.e.parentElement === b.e.parentElement && [a, b].every((x) => getComputedStyle(x.e).display === 'inline') /* words that flow on over several lines */ || a.e.closest('[data-world]') || b.e.closest('[data-world]')) continue; const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left), h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top); if (w > 6 && h > 5 && w * h > 0.25 * Math.min(a.r.width * a.r.height, b.r.width * b.r.height)) { const za = a.e.closest('[data-layer]'), zb = b.e.closest('[data-layer]'); if (za === zb) out.push(`The texts "${a.t}" and "${b.t}" lie on top of each other.|Give them different places (at: 'top-left', …) or let g.hud stack them.`) } }
    const touch = thumbs(); const big = [...g.root.querySelectorAll('.ui-tl')].filter(seen).map((e) => ({ e, r: e.getBoundingClientRect(), t: e.getAttribute('aria-label') ?? '' })) // large lettering, letter by letter
    for (const r of touch) for (const x of [...leaves, ...big]) if (!x.e.closest('[data-touch],.ui-screen') && x.r.left < r.x + r.w && x.r.right > r.x && x.r.top < r.y + r.h && x.r.bottom > r.y && x.r.width < W * 0.8) out.push(`The text "${x.t}" lies under a touch control.|Move it to another corner.`)
    // The buttons under the thumb show the first word of a long name.
    const wide = (el) => { const r = document.createRange(); r.selectNodeContents(el); return r.getBoundingClientRect().width } // the words, not the box they stand in
    for (const b of g.inputs?.devices?.touch?.shown ? g.inputs.devices.touch.buttons : []) { const own = b.look.label ?? b.a.label, all = (g.ui.told?.texts.find((x) => x[1] === own)?.[0] ?? own).replace(/[\u2060\u2066-\u2069]/g, ''), el = b.el.querySelector('span,em'), says = el?.textContent.replace(/\s+/g, ' ').replace(/[\u2060\u2066-\u2069]/g, '') ?? ''; if (own === b.a.label && says && says !== all && b.look.show !== false) out.push(`The touch button "${all}" only says "${says}".|Give the action ${b.a.name} a label of up to nine letters, or one whose first word is enough.`); else if (el && !b.none && b.look.show !== false && (!b.fold || b.el.classList.contains('ui-there')) && wide(el) > b.el.getBoundingClientRect().width * 1.35) out.push(`The name "${says}" is wider than its touch button.|Give the action ${b.a.name} a shorter label.`) }
    const h = g.player?.entity; if (h) { if (h.pos.y < -30 && !h.flies && h.alive && !g.physics?.ray?.(h.pos, h.pos.clone().set(0, -1, 0), { max: 600, ignore: h }) /* the bottom of a sea is no hole */) out.push(`The player's character has fallen out of the world (y = ${h.pos.y.toFixed(0)}).|Put ground under the start, or catch falls with a zone or g.respawn().`); if (h.alive && g.sceneName === 'play' && h.visible) { const s = g.render.toScreen(h.center ?? h.pos); if (!s.inside && g.camera.mode !== 'first' && !g.camera.inShot && !g.filming) out.push(`The player's character is not on the screen.|Let the camera follow it: g.camera.follow(hero, 'third').`) } }
    const i = g.render.info; return { out: [...new Set(out)].slice(0, 12), calls: i.calls - i.views.calls + i.views.most /* while a game runs they take turns */, views: i.views, tris: i.triangles, textures: i.pictures, programs: i.shaders, entities: g.entities.length, sounds: g.audio?.log?.length ?? null, music: g.audio?.playing ?? null, time: g.time, scene: g.sceneName, over: g.over, hero: h ? h.pos.toArray().map((v) => +v.toFixed(1)) : null }
  }
  /** For the check of contrast: every text with its colours, and a way to take the texts away for a moment, so that what is behind them can be seen. */
  window.__gecoInk = (on) => {
    const id = 'geco-no-ink'; document.getElementById(id)?.remove(); if (!on) return
    const rgb = (c) => (c.match(/[\d.]+/g) ?? []).map(Number), whole = new Set(), top = G().ui?.nav?.top, over = top && !top.loose ? top.el : document.querySelector('.ui-cue:not(.ui-out)') /* a challenge says what to do, and all else waits behind it */, list = texts().filter((x) => (!over || over.contains(x.e)) && !x.e.closest('.ui-tl,.ui-off,.ui-wait,.ui-out,[disabled],[data-world]')).map((x) => {
      const p = x.e.parentElement; if (x.t.length > 1 || p.childElementCount < 3) return x // typed out letter by letter: what counts is the word
      const r = visible(p); if (whole.has(p) || !r) return null; whole.add(p); return { ...x, r, t: p.textContent.trim().replace(/\s+/g, ' ').slice(0, 40) }
    }).filter(Boolean).map((x) => {
      const s = getComputedStyle(x.e), c = rgb(s.webkitTextFillColor || s.color); let alpha = c[3] ?? 1; for (let e = x.e; e && e.id !== 'geco'; e = e.parentElement) alpha *= +getComputedStyle(e).opacity
      const drawn = /text/.test(s.webkitBackgroundClip) || parseFloat(s.webkitTextStrokeWidth) > 0 || x.e.getAnimations?.({ subtree: false }).some((a) => a.playState === 'running'), halo = s.textShadow === 'none' ? [] : [...s.textShadow.matchAll(/rgba?\([^)]*\)/g)].map((m) => rgb(m[0])).filter((h) => (h[3] ?? 1) > 0.3)
      return { t: x.t, r: x.r, c, alpha, drawn, halo }
    }).filter((x) => !x.drawn && x.alpha > 0.3)
    const css = document.head.appendChild(document.createElement('style')); css.id = id; css.textContent = '#geco * { color: transparent !important; -webkit-text-fill-color: transparent !important; text-shadow: none !important; transition: none !important }'; return list
  }
  /** The same small sum every time: how long it takes says how much of the machine is left for the game while others work on it as well. */
  const sum = () => { const t = performance.now(); let x = 0; for (let i = 0; i < 3e5; i++) x += Math.sqrt(i ^ x); return performance.now() - t + (x < 0 ? 1 : 0) }
  /** Every seed of the command (--seeds 1-4) presses other buttons, and the same ones every time. */
  const luck = (seed) => 12345 + (typeof seed === 'number' ? seed - 7 : [...String(seed)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 1e5, 0)) * 7919
  /** Mashes buttons like an impatient player, repeatably. Whatever menu opens is left again after two seconds. Returns the milliseconds an ordinary step took, on a machine that has nothing else to do: a world that is built in between does not count. */
  window.__gecoMonkey = async (seconds, seed = luck(window.__GECO_TOOL?.seed ?? 7)) => {
    const g = G(), acts = g.inputs.actions.map((a) => a.name), p = g.player; let s = seed, held = 0; window.__gecoMonkey.on = true; const costs = []; const rnd = () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff, nav = g.ui?.nav, middle = (l) => l.sort((a, b) => a - b)[l.length >> 1] ?? 0
    // Who judges the game looks at its words every second or so, in whatever state it is.
    const sums = [], judge = async () => { if (g.$judged && sums.push(sum()) % 3 === 0) await window.__gecoLook(`${g.time.toFixed(0)} s into play`) }, took = (l) => middle(l) / (sums.length ? sums.reduce((a, x) => a + x, 0) / sums.length / Math.min(...sums) : 1); if (window.__gecoOwn) { const l = await H().mash(seconds, rnd, [...window.__gecoOwn.codes, ...g.inputs.actions.flatMap((a) => a.keys)], judge); window.__gecoMonkey.on = false; return took(l) }
    const leave = () => { const l = nav?.top; if (!l) g.paused = false; else if (l.back) l.back(); else nav.press('ok', { hand: nav.hand, id: 'keys' }, false, l.player); if (nav?.top === l && l && held > 5) { nav.close(l); l.el.remove(); g.paused = false } }
    for (let t = 0, i = 0; t < seconds; t += 0.4, i++) {
      if (g.paused || (nav?.top && !nav.top.loose)) { if ((held += 0.4) > 2) leave() } else held = 0
      const a = rnd() * 6.28, fwd = rnd() < 0.65; p.input.set({ move: !fwd ? [Math.sin(a), Math.cos(a)] : i % 12 < 6 ? [Math.sin(a) * 0.4, 1] : [1, Math.sin(a) * 0.4], hold: acts.filter((n) => rnd() < (/gas|sprint/.test(n) ? 0.8 : 0.12)), press: acts.length ? [acts[Math.floor(rnd() * acts.length)]] : [] })
      if (g.inputs.usesPointer) await H().press(H().spot(0.15 + rnd() * 0.7, 0.15 + rnd() * 0.7))
      const t0 = performance.now(), n = window.__geco.played; if (g.paused) g._frame(0.4, 1, false); else await run(0.4, false); const steps = (window.__geco.played - n) * 60; if (steps > 1) costs.push((performance.now() - t0) / steps); await judge()
    }
    p.input.free(); for (let i = 0; i < 4 && held > 0 && !g.over && (g.paused || (nav?.top && !nav.top.loose)); i++) { held = 9; leave(); await run(0.1, false) } await run(1 / 60); window.__gecoMonkey.on = false; return took(costs)
  }
})()
