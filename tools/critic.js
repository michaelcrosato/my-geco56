// Runs inside the page beside the pilot, while ./geco check plays: looks and listens for what is wrong and makes no error. Words over words in every state that is
// reached, sounds that nobody hears, things that appear a moment late, goals without a way to them, what is offered and does nothing. critic.mjs makes sentences of it.
(() => {
  const G = () => window.__geco.g, r1 = (n) => +n.toFixed(1), sleep = (ms) => new Promise((r) => setTimeout(r, ms)), called = (e) => e.name || e.modelName || [...e.tags][0] || e.label
  const found = { sounds: new Map(), late: new Map(), asked: new Set(), options: new Set(), words: new Map(), goals: new Map(), ears: new Set(), strange: new Map(), drawn: new Map(), twice: new Map() }

  // ---- sounds ----
  /** How loud a recording is at its loudest, and how many seconds of silence come before it. swells: it grows, as a howl does, and nobody misses its beginning. */
  const measure = (t) => {
    const b = t.buffer; if (!b) return null; const x = b.getChannelData(0), y = b.numberOfChannels > 1 ? b.getChannelData(1) : x, from = Math.floor(t.from * b.sampleRate), n = Math.max(1, Math.round(b.sampleRate * 0.01)), loud = []
    for (let i = from; i < x.length; i += n) { let s = 0; const end = Math.min(x.length, i + n); for (let k = i; k < end; k++) s += x[k] * x[k] + y[k] * y[k]; loud.push(Math.sqrt(s / (end - i) / 2)) }
    const top = Math.max(...loud), first = (k) => loud.findIndex((v) => v >= top * k) * 0.01, after = first(0.06); return { top, after, long: loud.length * 0.01, swells: first(0.5) - after > 0.12 }
  }
  const listen = (g) => {
    const m = g.audio?.mixer; if (!m) return; const play = m.play.bind(m)
    m.play = (name, o = {}, where) => {
      const n = m.log.length, still = g.paused && !g.ui?.asking, s = play(name, o, where), h = m.log[n] ?? m.log.at(-1); if (where !== undefined && where !== 'g.sfx' || !h || h.name !== s.name) return s
      const it = found.sounds.get(s.name) ?? { n: 0, heard: 0, held: 0, near: 0 }; found.sounds.set(s.name, it); it.n++; it.def = s.def; it.fades ||= !!o.fade || !!o.delay
      // While a menu holds the game the world is silent, and all that belongs to it.
      if (still && s.bus !== 'ui' && s.bus !== 'music' && !h.lost) it.held++; else if (h.volume > 0.03) { it.heard++; it.most = Math.max(it.most ?? 0, h.volume) } else if (h.at && h.lost !== 'busy') { const d = Math.min(...g.players.map((p) => p.entity ? Math.hypot(p.entity.pos.x - h.at[0], p.entity.pos.y - h.at[1], p.entity.pos.z - h.at[2]) : Infinity)); if (d < 6) { it.near++; it.far = r1(d); it.range = o.range ?? s.def?.range ?? 45 } } else if (!h.lost && !(o.loop || /_loop$/.test(name))) it.soft = o.volume
      // Begun without a sound and raised later: the rolling of a ball, a motor, wind.
      if (o.volume !== undefined && o.volume < 0.05 && s.set) { const set = s.set.bind(s); s.set = (x) => { if (x?.volume > 0.05) it.heard++; return set(x) } }
      return s
    }
  }

  // ---- what appears late ----
  /** The newest thing in the scene that wears a material with this name, if it came while the game was played. What stood there from the start and was hidden, and what the engine draws by itself, is the engine's to foresee. */
  const wearer = (g, name) => {
    const of = new Map(g.entities.map((e) => [e._ob, e])); let best; g.scene.traverse((o) => { if (!o.material || ![o.material].flat().some((m) => (m.name || m.type) === name)) return; for (let p = o; p; p = p.parent) { const e = of.get(p); if (e) { if (!best || e.age < best.age) best = e; return } } }); return best && g.time - best.age > 1 ? { of: called(best), at: r1(g.time - best.age) } : { at: 0 }
  }
  const lately = (g) => { const all = g.render?.gpu?.late; if (!all || all.size === found.late.size) return; for (const [what, at] of all) if (!found.late.has(what)) { const name = what.replace(/(, (see-through|mirrored|one sample))+$/, ''); found.late.set(what, { name, first: r1(at), scene: g.sceneName, ...g.demo ? {} : wearer(g, name) }) } }

  // ---- goals ----
  /** A goal that has stood for ten seconds and names something far away, while nothing on the screen points there. In a horror game that may be meant. */
  let goal = { text: '', t: 0 }; const quest = (g) => {
    const q = g.player?.hud?.quest ?? g.hud?.quest, h = g.player?.entity; if (!q?.text || q.of || !h || g.demo || g.over || /horror|noir/.test(g.config.look)) { goal = { text: '', t: 0 }; return } if (q.text !== goal.text) goal = { text: q.text, t: g.time }
    if (g.time - goal.t < 10 || found.goals.has(q.text) || /\b(find|search|look for|explore|discover|where)\b/i.test(q.text) || h.flies || g.root.querySelector('.ui-mark,.ui-map,canvas:not(.geco-canvas)') /* signs, a map, an instrument that a kit draws */) return
    const words = q.text.toLowerCase().replace(/[*_]/g, ''), it = g.entities.find((e) => e !== h && e.alive && [e.name, ...e.tags].some((n) => n && n.length > 3 && new RegExp(`\\b${n.toLowerCase().replace(/[^\p{L}\d]+/gu, '[ _-]')}\\b`, 'u').test(words)) && !g.render.toScreen(e.pos).inside && e.dist(h) > 15)
    if (it) found.goals.set(q.text, { of: [...it.tags].find((t) => t.length > 3 && words.includes(t.toLowerCase())), who: called(it), far: Math.round(it.dist(h)) })
  }

  // ---- drawing that plays ----
  /**
   * Where several machines play one world, each draws at moments of its own: where a thing is, how it turns, how fast it goes and the dice must not change in g.frame. They are looked at before and
   * after a picture; whatever has changed is watched from then on, so that the next picture tells the line that did it. A title is on one machine only, and may do as it likes.
   */
  const drawing = (g) => {
    if (!g.config.players?.online && !g.config.hub?.play?.some((w) => w.startsWith('shared-world'))) return
    const PARTS = { pos: ['x', 'y', 'z'], vel: ['x', 'y', 'z'], quat: ['_x', '_y', '_z', '_w'] }, watched = new WeakSet(), read = (e) => Object.entries(PARTS).map(([k, l]) => l.map((a) => e[k][a])); let now = false, n = 0
    const note = (what, who = '') => { const k = `${what} ${who}`; if (found.drawn.size < 12 && !found.drawn.has(k)) found.drawn.set(k, { what, who, stack: new Error().stack }) }
    const watch = (e, k) => { const v = e[k]; if (watched.has(v)) return; watched.add(v); for (const a of PARTS[k]) { let x = v[a]; Object.defineProperty(v, a, { get: () => x, set: (y) => { if (now && y !== x) note(k, called(e)); x = y }, configurable: true, enumerable: true }) } }
    const frame = g._frame.bind(g), next = g.rng.next; g.rng.next = () => { if (now) note('dice'); return next() }
    g._frame = (...a) => {
      const was = g.sceneName !== 'title' && found.drawn.size < 12 && n++ % 5 === 0 ? g.entities.map((e) => [e, read(e)]) : []; now = g.sceneName !== 'title'; try { frame(...a) } finally { now = false }
      for (const [e, old] of was) read(e).forEach((l, i) => { if (l.some((x, j) => x !== old[i][j])) watch(e, Object.keys(PARTS)[i]) })
    }
  }

  // ---- in another language ----
  /** Texts as they stand on the screen: without what nobody sees, cut where a button or an icon stands in them. */
  const bare = (s) => s.replace(/[\u2060\u2066-\u2069]/g, '').replace(/\*/g, '').replace(/\[\w+\]|:\w+:|\n/g, '\0').replace(/[ \u00a0\t]+/g, ' ').trim(), painted = new Set(), letters = (s) => s.replace(/[\p{P}·]+/gu, '') /* a sign may be left out where a text stands alone */; let named
  /** While the game speaks another language than its source: what is on the screen, or painted into a picture, and has come through no t. No translation would ever reach it. */
  const strangers = window.__gecoStrangers = () => {
    const g = G(), T = window.__gecoTongue, all = g.ui?.told; if (!all || T.code === T.own) return; const known = all.texts.map(([x]) => letters(bare(x))).join('\0'), wordy = (s) => /\p{L}{2}/u.test(s), has = (s) => wordy(s) && !known.includes(letters(s))
    if (!named) { try { named = JSON.parse(document.getElementById('game-lines').textContent).names } catch { named = [] /* the page lists none */ } } const names = [...named, ...g.players.filter((p) => p.data.$named !== p.name).map((p) => p.name) /* a bot is called after its figure, and that is a text */].filter(Boolean).sort((a, b) => b.length - a.length), told = (s, how) => { if (found.strange.has(s)) return; let left = s; for (const n of names) left = left.split(n).join(' '); if (wordy(left)) found.strange.set(s, { text: s, how }) }
    for (const s of all.words) told(bare(s), 'blank'); for (const s of [...painted].map(bare)) if (has(s)) told(s, 'painted')
    const walk = document.createTreeWalker(g.root, NodeFilter.SHOW_TEXT); while (walk.nextNode()) { const n = walk.currentNode, e = n.parentElement, s = bare(n.data); if (has(s) && !e.closest('script,style,svg,.ui-dev,.ui-credits,[translate=no],.ui-tl') && e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden') told(s, 'shown') }
  }
  const paint = () => { for (const C of [window.CanvasRenderingContext2D, window.OffscreenCanvasRenderingContext2D]) for (const k of C ? ['fillText', 'strokeText'] : []) { const f = C.prototype[k]; C.prototype[k] = function (s, ...a) { if (String(s).length > 2) painted.add(String(s)); return f.call(this, s, ...a) } } }

  // ---- one press, two deeds ----
  /**
   * Actions that have a key or a button in common, and somebody listens to both, step after step: then one press does two things. On foot and at the wheel nobody does, but on the step on which he gets
   * out; and what is offered comes before whatever else its button does (Inputs.first). Whoever only looks whether something was done (Input._does), as hints do, is no listener.
   */
  const twice = (g, I) => {
    const heard = new Map(), does = I._does, SPARE = { keys: 'KeyV KeyB KeyG KeyT KeyH KeyX KeyZ KeyR KeyF KeyN KeyU'.split(' '), pads: 'rb lb up right down left r3 l3 y b x'.split(' ') }; let looks = false, list, pairs = []
    I._does = function (name) { looks = true; try { return does.call(this, name) } finally { looks = false } }
    const common = () => { const free = Object.fromEntries(Object.entries(SPARE).map(([k, l]) => [k, l.find((x) => !list.some((a) => a[k].includes(x)))])); return list.flatMap((a, i) => list.slice(i + 1).map((b) => ({ a: a.name, b: b.name, keys: a.keys.filter((k) => b.keys.includes(k)), pads: a.pads.filter((k) => b.pads.includes(k)), free }))).filter((x) => x.keys.length || x.pads.length) }
    return {
      hears(input, name, where) { if (looks || !pairs.length || where === 'when' && /^(interact|attack)$/.test(name) /* a body keeps these for what it has in its hands; g.use and a fight listen for themselves */) return; let l = heard.get(input); if (!l) heard.set(input, l = { names: new Set(), runs: [] }); l.names.add(name) },
      over() {
        if (list !== g.inputs.actions) { list = g.inputs.actions; pairs = common(); heard.clear() }
        for (const [{ player }, { names, runs }] of heard) { const use = player.data.$use, first = use && (use.o?.action ?? 'interact'); pairs.forEach((x, i) => { runs[i] = names.has(x.a) && names.has(x.b) && x.a !== first && x.b !== first ? (runs[i] ?? 0) + 1 : 0; if (runs[i] === 8) found.twice.set(`${x.a} ${x.b}`, x) }); names.clear() }
      },
    }
  }

  /** Events that somebody listens to on g or on a thing. An object of the game's own may have an on() as well: that is none of ours. */
  const hears = (g) => { for (const o of [g, ...g.entities]) for (const k of (o.listeners ?? o.handlers)?.keys() ?? []) found.ears.add(k) }

  // ---- words over words ----
  /** Looks at the words of the page as they are now; a clock that counts is one case, not sixty. What is wrong with them for a moment only, while something slides in or out, does not count. */
  window.__gecoLook = async (state) => {
    strangers(); const same = (x) => x.replace(/\d+/g, '#'), wrong = () => window.__gecoAudit().out.filter((x) => !x.startsWith("The player's character")), first = wrong().filter((x) => !found.words.has(same(x))); if (!first.length) return
    for (const a of document.getAnimations()) try { a.finish() } catch { /* one without an end */ } await sleep(40); await window.__gecoRun(0.3); const again = new Set(wrong()); for (const x of first) if (again.has(x)) found.words.set(same(x), { text: x, state })
  }

  window.__gecoCritic = () => {
    const g = G(); if (g.$judged) return; g.$judged = true; listen(g); paint(); drawing(g); let n = 0; const tick = g._tick.bind(g)
    g._tick = async () => { await tick(); both.over(); if (++n % 12) return; lately(g); if (n % 60 === 0) { quest(g); hears(g); strangers() } }
    // Who asks for an action, and for a choice of the menu? The engine's own parts count as well.
    const I = Object.getPrototypeOf(g.player.input), bit = I.bit, both = twice(g, I); I.bit = function (name, where) { if (where !== 'set') { found.asked.add(name); both.hears(this, name, where) } return bit.call(this, name, where) }
    const option = g.option; if (option) g.option = (id) => { found.options.add(id); return option(id) }
  }
  /** What stands in g.save and does not come back when the page is opened again: texts, numbers, lists and plain objects do. */
  const lost = (o, at = 'g.save', out = []) => {
    for (const [k, v] of Object.entries(o)) {
      if (out.length > 2 || at === 'g.save' && k[0] === '$' || v === null) continue; const here = Array.isArray(o) ? `${at}[${k}]` : `${at}.${k}`, own = typeof v === 'object' && !Array.isArray(v) ? Object.getPrototypeOf(v) : Object.prototype
      if (typeof v === 'function') out.push({ at: here, what: 'a function' }); else if (typeof v === 'number' && !Number.isFinite(v)) out.push({ at: here, what: String(v) }); else if (own !== Object.prototype && own !== null) out.push({ at: here, what: `a ${v.label ?? v.constructor?.name ?? 'thing'}` }); else if (typeof v === 'object' && at.length < 200 /* no circles */) lost(v, here, out)
    } return out
  }
  /** What was found so far, as plain data. */
  window.__gecoFound = () => {
    const g = G(); if (!g.$judged) return null; lately(g); hears(g); strangers(); const S = g.ui?.shell?.o
    return {
      sounds: [...found.sounds].map(([name, { def, ...x }]) => ({ name, ...x, loops: !!def?.loops, takes: (def?.takes ?? []).map((t) => ({ key: t.key, ...measure(t) })).filter((t) => t.top !== undefined) })), late: [...found.late.values()], goals: [...found.goals].map(([text, x]) => ({ text, ...x })),
      actions: g.inputs.actions.map((a) => a.name).filter((a) => !found.asked.has(a)), options: Object.keys(S?.options ?? {}).filter((k) => !found.options.has(k)), picks: Object.keys(S?.picks ?? {}), numbers: g.dev?.unread ?? [], ears: [...found.ears], words: [...found.words.values()], strange: [...found.strange.values()], lost: lost(g.save), drawn: [...found.drawn.values()], twice: [...found.twice.values()],
    }
  }

  // ---- what every round leaves behind ----
  /** Everything on the page by kind, to see what grows. */
  const kinds = () => { const m = {}; for (const e of document.querySelectorAll('body *')) { const k = `<${e.localName}${e.id ? ' id="' + e.id + '"' : e.classList.length ? ' class="' + e.classList[0] + '"' : ''}>`; m[k] = (m[k] ?? 0) + 1 } return m }
  /** From now on: where the page is given listeners and timers that are not taken away again. */
  let ears; const watchEars = () => {
    if (ears) return; ears = new Map(); const P = EventTarget.prototype, { addEventListener: add, removeEventListener: take } = P, ids = new WeakMap(); let n = 0; const id = (o) => { if (!o || typeof o !== 'object' && typeof o !== 'function') return 0; if (!ids.has(o)) ids.set(o, ++n); return ids.get(o) }
    const key = (t, type, fn, o) => `${id(t)} ${type} ${id(fn)} ${!!(typeof o === 'object' ? o?.capture : o)}`, lasting = (t) => t === window || t === document || t === document.body || t === document.documentElement || t === G().root || t === G().render?.canvas
    P.addEventListener = function (type, fn, o) { if (fn && lasting(this ?? window) && !o?.once && !o?.signal) { const k = key(this ?? window, type, fn, o); if (!ears.has(k)) ears.set(k, { what: `a listener for '${type}'`, stack: new Error().stack }) } return add.call(this, type, fn, o) }
    P.removeEventListener = function (type, fn, o) { ears.delete(key(this ?? window, type, fn, o)); return take.call(this, type, fn, o) }
    const { setInterval: every, clearInterval: stop } = window; window.setInterval = (fn, ms, ...a) => { const i = every(fn, ms, ...a); ears.set('every ' + i, { what: 'a setInterval', stack: new Error().stack }); return i }; window.clearInterval = (i) => { ears.delete('every ' + i); stop(i) }
  }
  /** The next round begins, and what is there then is counted. The one before is played at random for a moment and ends, where the engine shows how rounds end. */
  window.__gecoRound = async (scene, params, i) => {
    const g = G(); watchEars(); if (i) { await window.__gecoMonkey(1.6, 7 + i); if (g.config.menu !== false) { if (!g.over) { if (i % 2) g.win({ stars: 3 }); else g.lose() } await window.__gecoRun(4); if (i < 3) await window.__gecoLook(g.won ? 'won' : 'lost') } } await window.__gecoStart(scene, params); await window.__gecoRun(0.5)
    const m = g.render?.info ?? {}; return { shapes: m.shapes, pictures: m.pictures, 'megabytes of pictures': m.mb && Math.round(m.mb), page: kinds(), ears: [...ears.values()], sounds: g.audio?.mixer?.sounds?.size ?? 0 }
  }
})()
