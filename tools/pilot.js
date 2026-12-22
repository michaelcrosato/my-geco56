// Runs inside the page: lets a script or a test play the game. t is the pilot, g is the game.
(() => {
  const G = () => window.__geco.g, run = (s, draw = true) => window.__geco.run(s, draw), sleep = (ms) => new Promise((r) => setTimeout(r, ms))
  const words = (v) => { try { return typeof v === 'string' ? v : v?.isVector3 ? `(${v.toArray().map((x) => +x.toFixed(2)).join(', ')})` : JSON.stringify(v, (k, x) => x?.isVector3 ? x.toArray().map((n) => +n.toFixed(2)) : typeof x === 'number' ? +x.toFixed(3) : x && typeof x === 'object' && x.constructor?.name !== 'Object' && !Array.isArray(x) && k ? `<${x.label ?? x.constructor?.name}>` : x) } catch { return String(v) } }
  window.__gecoStart = async (scene, params) => { const g = G(); g.paused = false; for (const p of g.players) if (!p.bot) p.input.free(); await g._enter(scene, params) }
  class Pilot {
    lines = []; who = 0; held = new Set()
    get g() { return G() }
    get p() { return G().players[this.who] }
    get hero() { return this.p?.entity }
    /** Enters a scene at once, as if chosen from the menu. */
    async start(scene = 'play', params = {}) { await window.__gecoStart(scene, params); this.held.clear(); await run(1 / 60) }
    /** Lets some seconds of game time pass. */
    async wait(seconds = 1) { await run(seconds) }
    /** Lets time pass until fn() is true; fails after timeout seconds of game time. */
    async until(fn, timeout = 30, what = String(fn)) { for (let t = 0; t < timeout; t += 0.1) { if (await fn()) return true; await run(0.1, false) } await run(0); throw new Error(`Waited ${timeout} s of game time, but this never happened: ${what}`) }
    send(o) { this.p.input.set(o) }
    /** Presses an action for one step. */
    press(...a) { this.send({ press: a }) }
    /** Holds actions down until release(). */
    hold(...a) { for (const x of a) this.held.add(x); this.send({ hold: [...this.held] }) }
    release(...a) { if (a.length) for (const x of a) this.held.delete(x); else this.held.clear(); this.send({ hold: [...this.held] }) }
    /** Pushes the move stick: x right, y forward, relative to the camera. */
    move(x = 0, y = 0) { this.send({ move: [x, y] }) }
    /** Turns the player's view: yaw and pitch in radians, or a place or entity to look at. */
    look(yaw, pitch) { const c = this.p.camera; if (yaw && typeof yaw === 'object') { const at = yaw.pos ?? yaw, h = this.hero, dx = (at.x ?? at[0]) - h.pos.x, dz = (at.z ?? at.at(-1)) - h.pos.z, dy = (at.y ?? 0) + (yaw.height ?? 0) * 0.6 - (h.pos.y + (h.eye ?? 1.6)); yaw = Math.atan2(dx, dz); pitch = pitch ?? -Math.atan2(dy, Math.hypot(dx, dz)) } c.yaw = yaw; if (pitch !== undefined) c.pitch = pitch; this.send({ yaw, ...(pitch !== undefined ? { pitch } : {}) }) }
    /** Walks the player's character to a place, an entity or the nearest thing with a tag, around obstacles. */
    async goTo(to, o = {}) { const g = G(), at = typeof to === 'string' ? g.nearest(this.hero.pos, to) : to; if (!at) throw new Error(`goTo('${to}'): nothing has that tag. Tags in use: ${[...new Set(g.entities.flatMap((e) => [...e.tags]))].join(', ')}`); const a = g.autopilot?.(this.p); if (!a) throw new Error('goTo needs the ai module.'); let done = false, bad; a.goTo(at, o).then(() => { done = true }, (e) => { bad = e }); await this.until(() => { if (bad) throw bad; return done }, o.timeout ?? 60, `reach ${typeof to === 'string' ? to : words(at.pos ?? at)}`); this.move(0, 0) }
    /** Fights the nearest thing with a tag until it is gone. */
    async fight(tag = 'enemy', o = {}) { const g = G(), foe = typeof tag === 'string' ? g.nearest(this.hero.pos, tag) : tag; if (!foe) throw new Error(`fight('${tag}'): nothing has that tag.`); const a = g.autopilot(this.p); let done = false; a.attack(foe, o).then(() => { done = true }); await this.until(() => done || !foe.alive || !this.hero.alive, o.timeout ?? 60, `beat ${foe.label}`); this.move(0, 0) }
    /** Walks to a thing and uses it. */
    async use(tag, action = 'interact') { const g = G(), e = typeof tag === 'string' ? g.nearest(this.hero.pos, tag) : tag; await this.goTo(e, { near: 1.4 }); this.look(e); this.press(action); await run(0.3) }
    /** Clicks a button or any text on the screen. */
    async click(text) { const all = [...document.querySelectorAll('#geco button, #geco [role=button], #geco [data-focus], #geco a, #geco label, #geco [tabindex]')].filter((e) => e.offsetParent !== null || e.getClientRects().length), t = String(text).toLowerCase(), e = all.find((x) => x.textContent.trim().toLowerCase() === t) ?? all.find((x) => x.textContent.toLowerCase().includes(t)); if (!e) throw new Error(`click('${text}'): no such button. Buttons on screen: ${all.map((x) => x.textContent.trim().replace(/\s+/g, ' ').slice(0, 30)).filter(Boolean).join(' | ') || 'none'}`); e.click(); await sleep(30); await run(0.05) }
    /** Taps or clicks the 3D world at a place, or the screen at x, y in 0..1. */
    async tap(x, y) { const g = G(); if (typeof x === 'object') { const at = x.pos ?? x, v = new (g.camera.three.position.constructor)(at.x ?? at[0], at.y ?? (at.length === 3 ? at[1] : g.groundAt(at[0], at[1])), at.z ?? at.at(-1)); if (x.height) v.y += x.height / 2; const s = g.render.toScreen(v); x = s.x / g.render.width; y = s.y / g.render.height } await window.__gecoPointer('tap', x, y); await run(0.12) }
    async drag(x0, y0, x1, y1) { await window.__gecoPointer('drag', x0, y0, x1, y1); await run(0.1) }
    /** Puts the camera somewhere for the next pictures. view() gives it back. */
    view(from, at, fov) { const g = G(), c = g.camera; if (!from) { c.held = false; if (this.saved) { Object.assign(c, this.saved); c.fresh = true; this.saved = null } return } this.saved ??= { mode: c.mode, target: c.target, o: c.o }; c.held = false; c.look(from, at ?? [0, 1, 0], fov); c.held = true }
    /** Takes a picture; all pictures of a run come back on one sheet. */
    async shot(label = '') { G()._frame(1 / 60, 1); await window.__gecoShot(String(label || `${G().time.toFixed(1)} s`)) }
    log(...a) { this.lines.push(a.map(words).join(' ')) }
    /** Fails the test when the value is not truthy. */
    expect(value, message) { if (!value) throw new Error(message ?? `Expected something truthy, got ${words(value)}.`) }
    equal(a, b, message) { if (words(a) !== words(b)) throw new Error(`${message ? message + ': ' : ''}expected ${words(b)}, got ${words(a)}.`) }
    near(a, b, by = 0.1, message) { if (!(Math.abs(a - b) <= by)) throw new Error(`${message ? message + ': ' : ''}expected about ${b} (± ${by}), got ${a}.`) }
  }
  window.__gecoPilot = async (body, args) => { const t = new Pilot(); try { await body(t, window.__geco.g, args); await run(0); return { lines: t.lines } } catch (e) { window.__geco.halt = ''; return { lines: t.lines, error: { message: `${e.name === 'Error' ? '' : e.name + ': '}${e.message}`, stack: e.stack } } } }

  // ---- looking for things a player would complain about ----
  window.__gecoAudit = () => {
    const g = G(), out = [], root = g.root, W = innerWidth, H = innerHeight, seen = (e) => { const s = getComputedStyle(e); return s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > 0.05 && e.getClientRects().length > 0 }
    const leaves = [...root.querySelectorAll('*')].filter((e) => !e.closest('canvas,svg,style,script') && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && seen(e)).map((e) => ({ e, r: e.getBoundingClientRect(), t: e.textContent.trim().replace(/\s+/g, ' ').slice(0, 40), f: parseFloat(getComputedStyle(e).fontSize) * (e.getBoundingClientRect().width / (e.offsetWidth || 1) || 1) })).filter((x) => x.r.width > 1)
    for (const x of leaves) {
      if (/undefined|NaN|\[object|null\b/.test(x.t)) out.push(`The screen says "${x.t}".|A value shown to the player is missing or wrong.`)
      if (x.r.right > W + 4 || x.r.left < -4 || x.r.bottom > H + 4 || x.r.top < -4) { if (!x.e.closest('[data-off]')) out.push(`The text "${x.t}" runs off the screen.|Use a shorter text, or place it with g.hud, which keeps clear of the edges.`) }
      if (x.f < (W < 1000 ? 10.5 : 11.5)) out.push(`The text "${x.t}" is only ${x.f.toFixed(0)} px high.|Players will not be able to read it; use the hud's own sizes.`)
    }
    for (let i = 0; i < leaves.length; i++) for (let j = i + 1; j < leaves.length; j++) { const a = leaves[i], b = leaves[j]; if (a.e.contains(b.e) || b.e.contains(a.e) || a.e.closest('[data-world]') || b.e.closest('[data-world]')) continue; const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left), h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top); if (w > 6 && h > 5 && w * h > 0.25 * Math.min(a.r.width * a.r.height, b.r.width * b.r.height)) { const za = a.e.closest('[data-layer]'), zb = b.e.closest('[data-layer]'); if (za === zb) out.push(`The texts "${a.t}" and "${b.t}" lie on top of each other.|Give them different places (at: 'top-left', …) or let g.hud stack them.`) } }
    const touch = g.inputs?.touchRects?.() ?? []; for (const r of touch) for (const x of leaves) if (!x.e.closest('[data-touch]') && x.r.left < r.x + r.w && x.r.right > r.x && x.r.top < r.y + r.h && x.r.bottom > r.y && x.r.width < W * 0.8) out.push(`The text "${x.t}" lies under a touch control.|Move it to another corner.`)
    const h = g.player?.entity; if (h) { if (h.pos.y < -30) out.push(`The player's character has fallen out of the world (y = ${h.pos.y.toFixed(0)}).|Put ground under the start, or catch falls with a zone or g.respawn().`); if (h.alive && g.sceneName === 'play' && h.visible) { const s = g.render.toScreen(h.center ?? h.pos); if (!s.inside && g.camera.mode !== 'first') out.push(`The player's character is not on the screen.|Let the camera follow it: g.camera.follow(hero, 'third').`) } }
    const i = g.render.gl.info; return { out: [...new Set(out)].slice(0, 12), calls: i.render.calls, tris: i.render.triangles, textures: i.memory.textures, programs: i.programs.length, entities: g.entities.length, sounds: g.audio?.log?.length ?? null, music: g.audio?.playing ?? null, time: g.time, scene: g.sceneName, over: g.over, hero: h ? h.pos.toArray().map((v) => +v.toFixed(1)) : null }
  }
  /** Mashes buttons like an impatient player, repeatably. Returns the milliseconds one step of the game took, drawing not counted. */
  window.__gecoMonkey = (seconds) => {
    const g = G(), acts = g.inputs.actions.map((a) => a.name), p = g.player; let s = 12345; const rnd = () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff; let ms = 0, steps = 0
    return (async () => { for (let t = 0; t < seconds; t += 0.4) { if (g.paused) g.paused = false; const a = rnd() * 6.28, fwd = rnd() < 0.65; p.input.set({ move: fwd ? [Math.sin(a) * 0.4, 1] : [Math.sin(a), Math.cos(a)], hold: acts.filter((n) => rnd() < (/gas|sprint/.test(n) ? 0.8 : 0.12)), press: acts.length ? [acts[Math.floor(rnd() * acts.length)]] : [] }); if (g.inputs.usesPointer) await window.__gecoPointer('tap', 0.15 + rnd() * 0.7, 0.15 + rnd() * 0.7); const t0 = performance.now(), from = g.clock.tick; await run(0.4, false); if (g.clock.tick > from) { steps += g.clock.tick - from; ms += performance.now() - t0 } } p.input.free(); await run(1 / 60); return ms / Math.max(1, steps) })()
  }
})()
