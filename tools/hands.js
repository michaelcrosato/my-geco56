// Runs inside the page: the hands of a person, for games that read their devices themselves and for menus of their own. Keys, mouse and fingers are real ones of
// the browser, which session.mjs moves (window.__gecoHand); controllers are made here. Whatever is held is held for seconds of the game (window.__gecoRun).
(() => {
  const hand = (...a) => window.__gecoHand(...a), run = (s) => window.__gecoRun(s), STEP = 1 / 60, bad = (what, fix) => { throw new Error(`${what}\n  Fix: ${fix}`) }
  /** Two steps: whatever looks once a step or once a picture has seen it by then. */ const seenIt = () => run(2 * STEP)

  // ---- controllers ----
  const IDS = { xbox: 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)', playstation: 'DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)', nintendo: 'Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)' }
  /** The buttons by their place, in the order of browsers: a is the lowest of the four. And what other makes call them. */
  const BUTTONS = 'a b x y lb rb lt rt select start l3 r3 up down left right home touchpad'.split(' ')
  const ALSO = { cross: 'a', circle: 'b', square: 'x', triangle: 'y', l1: 'lb', r1: 'rb', l2: 'lt', r2: 'rt', create: 'select', share: 'select', view: 'select', minus: 'select', options: 'start', menu: 'start', plus: 'start', ps: 'home', guide: 'home' }
  const pads = [null, null, null, null], own = navigator.getGamepads?.bind(navigator)
  // As in Chrome every look gives what is true at that moment: whoever keeps one sees nothing change.
  const now = (p) => p && { ...p, axes: [...p.axes], buttons: p.buttons.map((b) => ({ ...b })) }
  navigator.getGamepads = () => pads.some(Boolean) ? pads.map(now) : own?.() ?? [...pads]
  const tell = (type, p) => { const e = new Event(type); e.gamepad = now(p); dispatchEvent(e) }
  const pull = (i) => { const p = pads[i]; pads[i] = null; tell('gamepaddisconnected', { ...p, connected: false }) }
  const plug = (i, kind) => {
    if (![0, 1, 2, 3].includes(i)) bad(`t.pad(${i}): there are four controllers, counted from 0.`, "t.pad(0) is the first, t.pad(1) the second: await t.pad(1).press('cross').")
    if (kind && !IDS[kind]) bad(`t.pad(${i}, '${kind}'): there is no such make.`, `Makes: ${Object.keys(IDS).join(', ')}.`); if (pads[i] && (!kind || pads[i].id === IDS[kind])) return; if (pads[i]) pull(i)
    const p = pads[i] = { id: IDS[kind ?? 'xbox'], index: i, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: BUTTONS.slice(0, kind === 'playstation' ? 18 : 17).map(() => ({ pressed: false, touched: false, value: 0 })), timestamp: performance.now(), vibrationActuator: { type: 'dual-rumble', effects: ['dual-rumble'], playEffect: async () => 'complete', reset: async () => 'complete' } }
    tell('gamepadconnected', p)
  }
  /** One controller in a script: t.pad(0). It is there from the first time somebody asks for it. */
  class Pad {
    constructor(t, i, kind) { this.t = t; this.i = i; plug(i, kind) }
    /** @internal Who plays alone and takes the controller steers with it from then on. */ takes(on) { if (on && window.__geco?.g.players.length === 1) this.t?.hands('t.pad()') /* ./geco build has a controller and no script */ }
    /** @internal */ set(button, v) {
      this.takes(v > 0)
      const name = String(button).toLowerCase(), k = BUTTONS.indexOf(ALSO[name] ?? name), p = pads[this.i]; if (!p) bad(`t.pad(${this.i}) is not plugged in any more.`, `t.pad(${this.i}) plugs it in again.`)
      if (k < 0 || !p.buttons[k]) bad(`t.pad(${this.i}): there is no button '${button}'.`, `Buttons: ${BUTTONS.join(' ')}; or ${Object.keys(ALSO).join(' ')}. The sticks are move(x, y) and look(x, y).`)
      p.buttons[k] = { pressed: v > 0.1, touched: v > 0, value: v }; p.timestamp = performance.now()
    }
    /** Presses a button for some seconds, by its name on any make: 'a' or 'cross', 'rt' or 'r2', 'start' or 'options', 'up'. */
    async press(button, seconds = 0.1) { this.set(button, 1); await run(Math.max(2 * STEP, seconds)); this.set(button, 0); await seenIt() }
    /** Holds a button, a trigger also part of the way: hold('r2', 0.5). */
    hold(button, value = 1) { this.set(button, value) }
    /** Lets go of these, or of everything, the sticks as well. */
    release(...buttons) { if (buttons.length) for (const b of buttons) this.set(b, 0); else { for (const b of BUTTONS.slice(0, pads[this.i]?.buttons.length)) this.set(b, 0); this.move(); this.look() } }
    /** Pushes the left stick: x to the right, y forward, and leaves it there. */
    move(x = 0, y = 0) { this.stick(0, x, y) }
    /** Pushes the right stick: x to the right, y up, and leaves it there. */
    look(x = 0, y = 0) { this.stick(2, x, y) }
    /** @internal */ stick(at, x, y) { this.takes(x || y); if (![x, y].every((v) => v >= -1 && v <= 1)) bad(`t.pad(${this.i}): a stick goes from -1 to 1, not to ${x}, ${y}.`, 'move(0, 1) pushes the left one forward, look(1, 0) the right one to the right.'); const p = pads[this.i]; if (!p) return; p.axes[at] = x; p.axes[at + 1] = -y || 0; p.timestamp = performance.now() }
    /** Pulls it out. */
    async unplug() { if (pads[this.i]) pull(this.i); await seenIt() }
  }

  // ---- keys ----
  const CODE = /^(Key[A-Z]|Digit\d|F\d\d?|Arrow(Up|Down|Left|Right)|Numpad(\d|Add|Subtract|Multiply|Divide|Decimal|Enter)|(Shift|Control|Alt|Meta)(Left|Right)|Space|Enter|Escape|Tab|Backspace|Delete|Insert|Home|End|Page(Up|Down)|CapsLock|Comma|Period|Slash|Semicolon|Quote|Bracket(Left|Right)|Backslash|Minus|Equal|Backquote)$/
  const KEYS = { esc: 'Escape', spacebar: 'Space', shift: 'ShiftLeft', ctrl: 'ControlLeft', control: 'ControlLeft', alt: 'AltLeft', return: 'Enter', up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' }
  const codeOf = (k) => {
    const s = k === ' ' ? 'Space' : k.trim(), low = s.toLowerCase(), code = CODE.test(s) ? s : /^[a-z]$/.test(low) ? 'Key' + low.toUpperCase() : /^\d$/.test(s) ? 'Digit' + s : KEYS[low] ?? [low[0]?.toUpperCase() + low.slice(1)].find((x) => CODE.test(x)); if (code) return code
    const acts = window.__geco?.g?.inputs?.index, act = acts?.has(low); bad(`t.key('${k}'): there is no such key.`, act ? `'${low}' is an action of the game: t.press('${low}').` : 'Keys are named by their place: KeyJ, Digit1, Space, Escape, ArrowUp, ShiftLeft. Several at once: ShiftLeft+KeyW.')
  }
  const down = new Set()
  /** A key of the real keyboard, or several: held for some seconds, left down (true) or let go (false). */
  async function key(what, hold = 0.1) {
    const all = String(what) === '+' ? ['Equal'] : String(what).split('+').map(codeOf), up = async () => { for (const c of [...all].reverse()) if (down.delete(c)) await hand('key', 'up', c); await seenIt() }; if (hold === false) return up()
    for (const c of all) { down.add(c); await hand('key', 'down', c) } if (hold === true) return seenIt()
    // After half a second a key that is held repeats, as the system makes it.
    for (let t = 0; t < hold - 1e-6;) { const dt = Math.min(hold - t, t ? 0.1 : 0.5); await run(Math.max(2 * STEP, dt)); t += dt; if (t < hold - 1e-6) await hand('key', 'down', all.at(-1)) } await up()
  }

  // ---- mouse and fingers ----
  const spot = (x, y, who) => { if (![x, y].every((v) => typeof v === 'number' && v >= 0 && v <= 1)) bad(`${who}(${x}, ${y}): that is no place on the screen.`, 'x and y go from 0 to 1 across it: 0.5, 0.5 is the middle, 0, 0 the upper left corner.'); return [x * innerWidth, y * innerHeight] }
  /** The mouse goes there, and presses a button for some seconds, leaves it down (true) or lets it go (false). */
  async function mouse(x, y, hold, button = 'left') {
    if (!['left', 'right', 'middle'].includes(button)) bad(`t.mouse(…, '${button}'): there is no such button.`, "Buttons: 'left', 'right', 'middle'."); await hand('mouse', 'move', ...spot(x, y, 't.mouse'))
    if (typeof hold === 'number' || hold === true) await hand('mouse', 'down', button); if (typeof hold === 'number') await run(Math.max(2 * STEP, hold)); if (typeof hold === 'number' || hold === false) await hand('mouse', 'up', button); await seenIt()
  }
  /** Rolls the wheel: 1 is one notch away from oneself. */
  async function wheel(notches = 1) { await hand('mouse', 'wheel', -100 * notches); await seenIt() }
  const fingers = new Map(); let count = 0
  const points = () => [...fingers].map(([id, [x, y]]) => ({ id, x, y }))
  /** A finger that stays on the screen until up(). */
  class Finger {
    constructor(t, id) { this.t = t; this.id = id }
    /** Moves over the screen to x, y within some seconds. */
    async to(x, y, seconds = 0.2) { const from = fingers.get(this.id), [X, Y] = spot(x, y, 'to'), n = Math.max(1, Math.round(seconds * 20)); if (!from) bad('This finger has left the screen.', 'const f = await t.touch(0.2, 0.8, true) puts one there.'); for (let i = 1; i <= n; i++) { fingers.set(this.id, [from[0] + (X - from[0]) * i / n, from[1] + (Y - from[1]) * i / n]); await hand('touch', 'touchMove', points()); await run(Math.max(STEP, seconds / n)) } }
    /** Leaves the screen. */
    async up() { const at = fingers.get(this.id); if (at) { fingers.delete(this.id); await hand('touch', 'touchEnd', [{ id: this.id, x: at[0], y: at[1] }]) /* named: one that is only left out of the next list stays down */ } await seenIt() }
  }
  /** A finger touches the screen, for some seconds or (true) until it is taken away. */
  async function touch(t, x, y, hold = 3 * STEP) {
    if (!navigator.maxTouchPoints) bad('t.touch(): a computer has no touch screen.', 'Run it with --device phone, portrait or tablet. A click of the mouse: await t.mouse(0.5, 0.5, 0.1).')
    const id = ++count, f = new Finger(t, id); fingers.set(id, spot(x, y, 't.touch')); await hand('touch', 'touchStart', points()); if (hold === true) { await seenIt(); return f } await run(Math.max(2 * STEP, hold)); await f.up()
  }

  /** A tap of the finger, or a click of the mouse, at this point of the page. */
  const press = async (at) => { if (navigator.maxTouchPoints) await touch(null, at[0] / innerWidth, at[1] / innerHeight, 2 * STEP); else await mouse(at[0] / innerWidth, at[1] / innerHeight, 2 * STEP) }
  /** The finger or the mouse goes from one place to another and holds on meanwhile. */
  const drag = async (x0, y0, x1, y1) => { if (navigator.maxTouchPoints) { const f = await touch(null, x0, y0, true); await f.to(x1, y1, 0.27); return f.up() } await mouse(x0, y0, true); for (let i = 1; i <= 8; i++) { await hand('mouse', 'move', ...spot(x0 + (x1 - x0) * i / 8, y0 + (y1 - y0) * i / 8, 't.drag')); await run(2 * STEP) } await mouse(x1, y1, false) }

  // ---- what there is to press ----
  const PRESS = 'button,[role=button],[data-f],[data-focus],a[href],label,summary,input,select,[onclick],[tabindex]:not([tabindex="-1"])', OURS = /(^|\s)(ui|geco)-/
  const shown = (e) => { const r = e.getBoundingClientRect(); if (r.width < 4 || r.height < 4 || getComputedStyle(e).visibility === 'hidden') return false; for (let p = e; p; p = p.parentElement) if (+getComputedStyle(p).opacity < 0.05) return false; return true }
  /** Where a hand hits it: its middle, or the nearest other point of it that nothing covers. Nothing where it cannot be hit at all. */
  const hit = (e) => { const r = e.getBoundingClientRect(); for (const [u, v] of [[0.5, 0.5], [0.5, 0.25], [0.5, 0.75], [0.2, 0.5], [0.8, 0.5], [0.12, 0.2], [0.88, 0.8]]) { const x = r.left + r.width * u, y = r.top + r.height * v, h = x >= 0 && y >= 0 && x < innerWidth && y < innerHeight && document.elementFromPoint(x, y); if (h && (e === h || e.contains(h))) return [x, y] } }
  const said = (e) => { const t = ((/\p{L}/u.test(e.textContent) ? e.textContent : e.getAttribute('aria-label') || e.title || e.value || e.textContent || e.placeholder || '') + '').replace(/\s+/g, ' ').trim(); return t || (e.id ? '#' + e.id : e.className ? '.' + String(e.className).split(' ')[0] : e.localName) }
  /** Everything visible that can be pressed: buttons, links, fields, and what shows the hand of the mouse. ours: it belongs to a screen of the engine. */
  const pressable = () => {
    const all = new Set([...document.querySelectorAll(PRESS)].filter((e) => !e.disabled)); for (const e of document.querySelectorAll('body *')) if (!e.closest('svg,canvas') && getComputedStyle(e).cursor === 'pointer' && getComputedStyle(e.parentElement).cursor !== 'pointer' && !e.closest(PRESS) && !e.querySelector(PRESS)) all.add(e)
    return [...all].filter((e) => shown(e) && !(e.localName === 'label' && e.control && all.has(e.control))).map((e) => ({ e, text: said(e), ours: OURS.test(e.getAttribute('class') ?? ''), at: hit(e) }))
  }

  /**
   * An impatient player at a real keyboard, mouse or screen, for games that listen themselves; the same way every time. codes: the keys that the game's code names, and those of its actions. Menus of the game's
   * own are gone through as they come, always what was pressed least. judge runs after every moment. Gives the milliseconds of each step.
   */
  const mash = async (seconds, rnd, codes = [], judge = async () => {}) => {
    const WAYS = [['KeyW', 'ArrowUp'], ['KeyS', 'ArrowDown'], ['KeyA', 'ArrowLeft'], ['KeyD', 'ArrowRight']], arrows = !codes.some((c) => /^Key[WASD]$/.test(c)) && codes.some((c) => c.startsWith('Arrow')), keys = [...new Set([...codes, 'Space', 'Enter', 'KeyE'])].filter((c) => !WAYS.flat().includes(c) && /^(Key|Digit|Numpad|Arrow|Space|Enter|Shift)/.test(c))
    const tried = new Map(), pick = (l) => l[Math.floor(rnd() * l.length)], LEAVES = /quit|exit|leave|back|close|cancel|reset|delete|^[×x✕]$/i, finger = !!navigator.maxTouchPoints, costs = []; let way, thumb
    for (let t = 0; t < seconds - 1e-6; t += 0.4) {
      const list = pressable().filter((b) => b.at && !/^(input|select)$/.test(b.e.localName)), least = Math.min(...list.map((b) => (tried.get(b.text) ?? 0) + (LEAVES.test(b.text) ? 2.5 : 0)))
      if (list.length && rnd() < (least < 1 ? 0.8 : 0.25)) { const b = list.find((x) => (tried.get(x.text) ?? 0) + (LEAVES.test(x.text) ? 2.5 : 0) === least); tried.set(b.text, (tried.get(b.text) ?? 0) + 1); await press(b.at) } else if (finger) {
        // One thumb walks, the other taps on the right.
        if (!thumb) thumb = await touch(null, 0.18, 0.75, true); await thumb.to(0.18 + (rnd() - 0.5) * 0.16, 0.75 - rnd() * 0.12, 0.05); await touch(null, 0.62 + rnd() * 0.33, 0.45 + rnd() * 0.45)
      } else {
        const next = rnd() < 0.6 ? way : pick(WAYS)[arrows ? 1 : 0]; if (next !== way) { if (way) await key(way, false); if (next) await key(next, true); way = next }
        if (keys.length) await key(pick(keys), 0.07); if (rnd() < 0.5) await mouse(0.15 + rnd() * 0.7, 0.15 + rnd() * 0.7, 0.05)
      }
      const from = performance.now(), n = window.__geco.played; await run(0.4); const steps = (window.__geco.played - n) * 60; if (steps > 1) costs.push((performance.now() - from) / steps); await judge()
    }
    if (way) await key(way, false); await thumb?.up(); return costs
  }
  window.__gecoHands = { Pad, Finger, plug, pads, key, mouse, wheel, touch, drag, spot, pressable, press, hit, said, mash, /** Everything is let go. */ async free() { for (const c of [...down]) await key(c, false); if (fingers.size) { fingers.clear(); await hand('touch', 'touchEnd', []) } } }
})()
