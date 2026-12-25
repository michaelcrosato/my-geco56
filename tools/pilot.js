// Runs inside the page: lets a script or a test play the game. t is the pilot, g is the game.
(() => {
  const G = () => window.__geco.g, run = (s, draw = true) => window.__geco.run(s, draw), sleep = (ms) => new Promise((r) => setTimeout(r, ms)), port = new MessageChannel(), waits = []; port.port1.onmessage = () => waits.shift()?.()
  /** Lets everything that is ready to run go first. */
  const soon = () => new Promise((r) => { waits.push(r); port.port2.postMessage(0) })
  const words = (v) => { try { return typeof v === 'string' ? v : v?.isVector3 ? `(${v.toArray().map((x) => +x.toFixed(2)).join(', ')})` : JSON.stringify(v, (k, x) => x?.isVector3 ? x.toArray().map((n) => +n.toFixed(2)) : typeof x === 'number' ? +x.toFixed(3) : x && typeof x === 'object' && x.constructor?.name !== 'Object' && !Array.isArray(x) && k ? `<${x.label ?? x.constructor?.name}>` : x) } catch { return String(v) } }
  class Pilot {
    lines = []; held = new Set(); /** @internal Cutscenes are watched, not skipped. */ films = false
    /** Which player the script steers: 1 is the second. */ who = 0
    /** What --each gave this run. */ arg = {}
    get g() { return G() }
    get p() { const all = G().players; return all[this.who] ?? (() => { throw new Error(`t.who = ${this.who}: ${all.length === 1 ? 'only one person plays' : `there are ${all.length} players, counted from 0`}. Seat more: await t.start('play', { players: 2 })`) })() }
    get hero() { return this.p.entity }
    /** Enters a scene at once, as if chosen from the menu: params.level and params.mode name entries of menu.levels and menu.modes, a name from menu.options sets that option, players: 2 seats a second person. */
    async start(scene = 'play', params = {}) { await window.__gecoStart(scene, params); this.held.clear(); this.who = 0; await run(1 / 60) }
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
    /** Fights the nearest thing with a tag that can be reached. True when it is gone, false when the hero died first. Fails at once with the reason when none can be reached. */
async fight(tag = 'enemy', o = {}) {
      const g = G(), a = g.autopilot(this.p), h = this.hero, foe = typeof tag === 'string' ? a.reach(tag) ?? g.nearest(h.pos, tag) : tag; if (!foe) throw new Error(`fight('${tag}'): nothing has that tag. Tags in use: ${[...new Set(g.entities.flatMap((e) => [...e.tags]))].join(', ')}`); let done = false, bad
      a.attack(foe, o).then(() => { done = true }, (e) => { bad = e }); const over = () => done || !foe.alive || !h.alive || G().over || g.time < from, from = g.time
      try { await this.until(() => { if (over()) return true; if (bad) throw bad }, o.timeout ?? 60, `beat ${foe.label}, which has ${Math.ceil(foe.hp)} of ${foe.maxHp} health left`) } finally { if (h.alive) a.stop(); this.release(); this.move(0, 0) } return !foe.alive
    }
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
    /**
     * Plays by itself: fights what it can reach, takes what lies about, uses each thing once, answers menus and dialogues, visits the rooms, looks for the way on. Stops with a reason.
     * until: a scene, an event or a tag it should get to, or a test. seconds: game time, default 300.
     * Gives { end: 'won' | 'lost' | 'stuck' | 'time' | until, seconds, killedBy, stuckAt, foes: { kind: { met, beaten, seconds, dealt, taken } } }.
     */
    async explore(o = {}) {
      const odd = Object.keys(o).find((k) => k !== 'until' && k !== 'seconds'); if (odd) throw new Error(`explore() has no option "${odd}". It takes until (a scene, an event, a tag or a test) and seconds.`)
      if (!this.hero && this.builds) return this.command(o)
      const { until, seconds: most = 300 } = o, STEP = 0.2, foes = {}, met = new Set(), menus = new Map(); let spent = 0, first = true, heard = false, lastHit, dead = 0, goal = null, seen, tries, dull = 0, idle = 0, round = 0, news = 0
      const kind = (e) => e.name || e.data?.kind || e.modelName || [...e.tags].find((x) => x !== 'enemy') || [...e.tags][0] || 'something', row = (e) => { const r = foes[kind(e)] ??= { met: 0, beaten: 0, seconds: 0, dealt: 0, taken: 0 }; if (!met.has(e)) { met.add(e); r.met++ } return r }
      const mine = (e) => e && G().players.some((p) => p.entity === e), rival = (e) => e.alive && e.maxHp > 0 && !mine(e) && (e.is('enemy') || (e.team && e.team !== (this.hero.team ?? 'heroes') && !e.is('neutral')))
      const listen = () => { const g = G(); seen = new Set(); tries = new Map(); goal = null; round = 0
        g.on('hurt', (e, i) => { if (mine(e)) { lastHit = i.from ? kind(i.from) : i.kind || 'the world'; if (i.from && !mine(i.from)) row(i.from).taken += i.amount } else if (rival(e) || met.has(e)) row(e).dealt += i.amount })
        g.on('death', (e) => { if (met.has(e)) { row(e).beaten++; news++ } }); if (typeof until === 'string') g.on(until, () => { heard = true }) }
      const out = (end, more = {}) => { try { G().autopilot(this.p).stop() } catch { /* nobody to steer */ } this.release(); for (const r of Object.values(foes)) for (const k in r) r[k] = Math.round(r[k] * 10) / 10; return { end, seconds: Math.round(spent), ...more, foes } }
      const start = G().sceneName; let was = G().time
      for (;;) {
        const g = G(), h = this.hero; if (first || g.time < was - 0.001) { first = false; listen() } was = g.time
        if (g.over) return g.won ? out('won') : out('lost', { killedBy: lastHit })
        if (until && (typeof until === 'function' ? until() : heard || (g.sceneName === until && start !== until) || (h && g.all(until).some((e) => e !== h && e.dist(h) < 2)))) return out(typeof until === 'function' ? 'until' : until)
        if (spent >= most) return out('time', { stuckAt: goal?.name })
        await run(STEP, false); spent += STEP
        // Menus and conversations: something new each time, and out again after a while.
        if (g.ui?.busy) {
          goal = null; const l = g.ui.nav.top; if (l) { if (l.ears) l.ears(); else if (l.solve) l.solve() /* a code: whoever plays has read it */; else { const key = l.el.textContent.slice(0, 60), n = menus.get(key) ?? 0; menus.set(key, n + 1); const items = [...l.el.querySelectorAll('[data-f]')].filter((x) => !x.disabled && x.getAttribute('aria-disabled') !== 'true' && x.getClientRects().length); if (n < 3 && items.length) items[n % items.length].click(); else g.ui.nav.press('back', { hand: 'key', id: 'keys' }); if (n > 12) items[items.length - 1]?.click() } } await sleep(5); await run(0.1, false); spent += 0.1; continue
        }
        if (g.rhythm?.now && !g.demo) { const R = g.rhythm.now; if (this.beats !== R) { this.beats = R; R.tracks.forEach((T, i) => { if (!g.players[i]?.bot) R.play(0.85, i) }) } continue } // a song is played through by somebody who is good, not perfect
        if (g.filming || !h) { if (g.filming && !this.films) this.press(g.inputs.index.has('interact') ? 'interact' : g.inputs.actions[0]?.name ?? 'confirm'); if ((dead += STEP) > 60) return out('stuck', { stuckAt: h ? 'a cutscene that does not end' : 'the player has no character' }); continue }
        if (h.hiding) { this.press('interact'); await run(1.2, false); spent += 1.2; continue }
        if (!h.alive) { goal = null; if ((dead += STEP) > 12) return out('stuck', { killedBy: lastHit, stuckAt: `${h.label} died, but the round goes on and nobody comes back` }); continue } dead = 0
        const a = g.autopilot(this.p), near = (e) => e.dist(h) + Math.abs(e.pos.y - h.pos.y) * 2, tried = (x) => tries.get(x) ?? 0, L = g._levels?.() ?? [], use = g._usable ?? []
        for (const e of g.entities) if (rival(e) && !met.has(e) && near(e) < 11 && g.physics.clear([h.pos.x, h.pos.y + 1.4, h.pos.z], [e.pos.x, e.pos.y + (e.height ?? 1) * 0.7, e.pos.z])) row(e)
        for (const l of L) { const r = l.roomAt(h.pos); if (r) seen.add(r) }
        if (goal) {
          idle = 0; if (goal.foe) row(goal.foe).seconds += STEP; goal.t += STEP; const urgent = !goal.foe && (h.gun || g.inputs.index.has('attack')) && goal.t > 0.5 && g.entities.some((e) => rival(e) && near(e) < 6 && tried(e) < 3 && e.brain?.level === 'alert')
          if (!goal.done && !(goal.t > goal.most) && !(goal.foe && !goal.foe.alive) && !(goal.thing && !goal.thing.alive)) { if (!urgent || goal.fights) continue }
          if (goal.bad || goal.t > goal.most) tries.set(goal.what, tried(goal.what) + (goal.foe && goal.foe.hp > goal.foe.maxHp * 0.9 && !goal.bad ? 9 : 1)); // a straw man never falls
          else if (goal.arrive) { await goal.arrive(); if (G() !== g) continue } a.stop(); goal = null; continue
        }
        const to = (what, name, at, most, more = {}) => { const q = goal = { what, name, t: 0, most, fights: true, ...more }; a.goTo(at, { near: more.near ?? 0.7, fight: true, timeout: most + 5 }).then(() => { q.done = true }, (e) => { q.done = true; q.bad = e.message }) }
        const list = (l, n) => l.filter((e) => tried(e) < n).sort((x, y) => near(x) - near(y)), pick = (l, n, far = Infinity) => list(l, n).filter((e) => near(e) < far).slice(0, 12).find((e) => { if (a.can(e)) return true; tries.set(e, tried(e) + 0.25); return false })
        const low = h.maxHp > 0 && h.hp < h.maxHp * 0.5; const items = g.entities.filter((e) => e.alive && e.visible && (e.is('pickup') || e.is('key') || e.data.pickup || e.data.key)), quick = low && pick(items, 2, 9); if (quick) { to(quick, quick.label, quick, 8, { near: 0.15, thing: quick, fights: false, arrive: async () => { tries.set(quick, tried(quick) + 1) } }); continue }
        const meek = !h.gun && !g.inputs.index.has('attack'), enemies = meek ? [] /* nothing to fight with: it goes about its errands */ : g.entities.filter(rival), foe = pick(enemies, 3, 12); if (foe) { const q = goal = { what: foe, foe, name: kind(foe), t: 0, most: 45 }; a.attack(foe, { timeout: 60 }).then(() => { q.done = true }, (e) => { q.done = true; q.bad = e.message }); continue }
        const item = pick(items, 2, 16) ?? pick(items.filter((e) => e.is('key') || e.data.key), 3); if (item) { const hand = use.some((u) => u.e === item); to(item, item.label, item, 14, { near: hand ? 1.4 : 0.15, thing: item, arrive: async () => { if (hand) { this.look(item); await run(0.1, false); this.press('interact'); await run(0.3, false) } tries.set(item, tried(item) + 1); news++ } }); continue }
        const ready = use.filter((u) => !u.done && u.e.alive && !u.$used && (!u.o.when || u.o.when(h)) && !u.o.needs?.(h) && !u.e.is('hideout') && !u.e.data.$inside), byE = new Map(ready.map((u) => [u.e, u])), thing = pick([...byE.keys()], 2); if (thing) {
          const u = byE.get(thing); to(thing, `${u.o.label ?? 'Use'} (${thing.label})`, thing, 30, { near: Math.min(1.5, (u.o.r ?? 2.2) * 0.7), arrive: async () => { this.look(thing); const act = u.o.action ?? 'interact'; if (u.o.hold) { this.hold(act); await run(u.o.hold + 0.3, false); this.release(act); spent += u.o.hold } else { this.press(act); await run(0.25, false) } u.$used = round + 1; news++; tries.set(thing, tried(thing) + 0.5) } }); continue
        }
        const zones = g.entities.filter((e) => e.alive && e.data.$zone && h.is(e.data.$zone)), zone = pick(zones.filter((z) => !seen.has(z)), 1); const rooms = L.flatMap((l) => l.rooms).filter((r) => !seen.has(r) && tried(r) < 2).map((r) => ({ r, pos: r.center, dist: (e) => Math.hypot(r.center.x - e.pos.x, r.center.z - e.pos.z) })).sort((x, y) => near(x) - near(y)), room = rooms.slice(0, 14).find((q) => { if (g.nav.reachable(h, q.pos, { as: h })) return true; tries.set(q.r, tried(q.r) + 0.2); return false })
        if (room) { to(room.r, `the room at ${words(room.pos)}`, room.pos, 30, { near: 1.2, arrive: async () => { seen.add(room.r) } }); continue }
        const other = pick(enemies, 4); if (other) { to(other, kind(other), other, 40, { near: 5, foeOf: other }); tries.set(other, tried(other) + 0.5); continue }
        if (zone) { seen.add(zone); to(zone, zone.label, zone, 30, { near: 0.3 }); continue }
        const door = pick(g.entities.filter((e) => ['exit', 'stairs', 'portal', 'goal', 'door_exit'].some((x) => e.is(x)) && !e.is('level')), 2); if (door) { tries.set(door, tried(door) + 1); to(door, door.label, door, 40, { near: 0.4 }); continue }
        // Everything has been seen: use things again if something has changed since, or stroll about in open country.
        if (news && round < 4) { round++; news = 0; for (const u of use) u.$used = 0; for (const [k, v] of tries) tries.set(k, v > 2 ? 1 : 0); for (const z of zones) seen.delete(z); continue }
        if (!L.length && dull < 14) { dull++; const p = g.nav.random(h, 34); if (p) { to(p, 'somewhere else', p, 20, { near: 2 }); continue } }
        // The end of a round, a door that opens or a wave may take a moment.
        if ((idle += STEP) < 5) continue
        const left = [...enemies, ...use.filter((u) => !u.done && !u.$used && u.e.alive).map((u) => u.e), ...items].filter((e, i, l) => l.indexOf(e) === i).slice(0, 4), locked = use.filter((u) => u.e.alive && !u.done && u.o.when && !u.o.when(h)).slice(0, 3).map((u) => `"${u.o.label ?? 'Use'}" at ${words(u.e.pos)} cannot be used yet`)
        return out('stuck', { stuckAt: [`at ${words(h.pos)}, with nothing left to do`, ...left.map((e) => `${e.label}: ${a.why(e)}`), ...locked].join('; ') })
      }
    }
    /** Is this a game of building and choosing on a board, with nobody to walk about? */
    get builds() { const g = G(); return !!(g.towns?.length || g.sieges?.length || g.builders?.length || g._pickers?.length || g.battles?.length || g.campaigns?.length) }
    /**
     * Plays a game of building seen from above: spends the money on what does most for it at the places that see most of the road, and lets the waves come.
     * casual: builds what it can pay near the road without much thought, and raises something now and then. clumsy: builds at random, slowly, and seldom upgrades. Gives { end, seconds, clumsy, casual, wave, waves, lives, of, built, gold, foes }.
     */
    async command(o = {}) {
      const odd = Object.keys(o).find((k) => !['until', 'seconds', 'clumsy', 'casual'].includes(k)); if (odd) throw new Error(`command() has no option "${odd}". It takes seconds, clumsy, casual and until.`)
      if (G().towns?.length) return this.mayor(o)
      const { seconds: most = 900, clumsy = false, casual = false, until } = o; { const g = G(), b = g.campaigns?.[0] ?? g.battles?.[0]; if (b) { const missions = b.trial(clumsy); return { end: missions.every((m) => m.won >= 0.5) ? 'won' : 'lost', seconds: Math.round(missions.reduce((a, m) => a + m.turns * 25, 0)), clumsy, stage: g.sceneParams?.level, level: g.config.menu?.options?.difficulty ? String(g.option('difficulty')).toLowerCase() : 'normal', missions } } } let spent = 0, luck = 7919 + Math.abs(Math.round(Number(G().seed) || 1)) % 1e6, wait = 0, was = 0, menus = 0; const rnd = () => (luck = Math.imul(luck, 48271) % 2147483647, Math.abs(luck) / 2147483647), any = (l) => l[Math.floor(rnd() * l.length)]
      const out = (end) => { const g = G(), S = g.sieges?.[0], left = g.state.lives; return { end, seconds: Math.round(spent), clumsy, ...(casual ? { casual } : {}), stage: g.sceneParams?.level, ...(S ? { level: S.level, wave: S.n, waves: S.waves.length, lives: left, of: S.most, foes: Object.fromEntries(Object.entries(S.tally).map(([k, x]) => [S.kinds[k].label, { met: x.met, beaten: x.beaten, seconds: 0, dealt: 0, taken: x.leaked * S.kinds[k].harm }])) } : {}), ...(g.builders?.[0] ? { built: g.builders[0].built.length, gold: Math.round(g.state[g.builders[0].purse]) } : {}), ...(end === 'lost' && S ? { killedBy: Object.entries(S.tally).map(([k, x]) => [S.kinds[k].label, x.leaked * S.kinds[k].harm]).sort((a, b) => b[1] - a[1])[0]?.[0] } : {}) } }
      const roads = () => G().sieges?.[0]?.roads ?? G().boards?.[0]?.routes ?? [], sees = new Map(), cover = (p, r) => { const key = `${p.x.toFixed(1)}/${p.z.toFixed(1)}/${r}`; let n = sees.get(key); if (n === undefined) { n = 0; for (const w of roads()) for (let d = 0; d < w.length; d += 0.4) { const q = w.at(d).pos; if (Math.hypot(q.x - p.x, q.z - p.z) <= r) n += 0.4 } sees.set(key, n) } return n }
      for (;;) {
        const g = G(); if (g.time < was - 0.001) sees.clear(); was = g.time; if (g.over) return out(g.won ? 'won' : 'lost'); if (until && (typeof until === 'function' ? until() : g.sceneName === until)) return out(typeof until === 'function' ? 'until' : until); if (spent >= most) return out('time'); await run(0.25, false); spent += 0.25
        if (g.ui?.busy) { const l = g.ui.nav.top; if (l?.ears) l.ears(); else if (l) { const items = [...l.el.querySelectorAll('[data-f]')].filter((x) => !x.classList.contains('ui-off') && x.getClientRects().length); if (menus++ % 4 < 3 && items.length) any(items).click(); else g.ui.nav.press('back', { hand: 'key', id: 'keys' }) } await sleep(4); continue }
        if ((wait -= 0.25) > 0) continue; wait = clumsy ? 8 + rnd() * 9 : casual ? 3 + rnd() * 5 : 1; const B = g.builders?.[0]; if (!clumsy) B?.built.find((b) => b.data.$held)?.data.$held() // something huge holds a tower: push it off
        if (!B) { const P = g._pickers?.[0], l = P?.list() ?? []; if (l.length) P.choose(this.p, any(l)); continue } if (!B.enabled) continue
        const on = B.o.on ?? 'plot', sites = (typeof on === 'string' ? g.all(on) : on.cells ?? on).filter((s) => !B.on(s) && (!on.o?.can || on.o.can(s))), gold = g.state[B.purse], kinds = Object.values(B.kinds), S = g.sieges?.[0], ahead = S ? S.waves.slice(S.n ? S.n - 1 : 0, S.n + 3).flatMap((w) => w.foes.map(([k, n]) => [S.kinds[k], n])) : [], air = ahead.some(([f]) => f.fly), hard = ahead.some(([f]) => f.armour >= 0.4)
        if (clumsy) { const up = B.built.filter((b) => B.next(b) !== undefined && B.next(b) <= gold); if (up.length && rnd() < 0.2) { B.upgrade(any(up), this.p); continue } const can = kinds.filter((k) => k.stages[0].cost <= gold); if (can.length && sites.length) B.build(any(sites), any(can).id, this.p); else if (up.length) B.upgrade(any(up), this.p); continue }
        if (casual) { const up = B.built.filter((b) => b.ready && B.next(b) !== undefined && B.next(b) <= gold), can = kinds.filter((k) => k.stages[0].cost <= gold), near = sites.map((s) => [s, cover(s.pos, 4.2)]).sort((a, b) => b[1] - a[1]).slice(0, Math.max(2, Math.ceil(sites.length * 0.6))).map((x) => x[0]); if (up.length && (!sites.length || rnd() < 0.4)) B.upgrade(any(up), this.p); else if (can.length && near.length) B.build(any(near), any(can).id, this.p); continue }
        // What a step is worth: harm a second along the road it sees, for its price; what the next waves call for counts more.
        const crowd = { cannon: 2.2, mortar: 2.4, tesla: 2, fire: 2.2 }, magic = ['mage', 'tesla', 'fire', 'frost'], ground = ['cannon', 'mortar', 'fire'], has = (names) => B.built.filter((b) => names.includes(B.kinds[b.kind].like)).length, hit = (k, s, p) => { const t = s.turret; if (!t) return s.earns ? S && S.n < S.waves.length * 0.35 ? s.earns[0] / s.earns[1] * 26 : 0 : 0; let v = (t.damage ?? 10) * (t.rate ?? 1) * (crowd[k.like] ?? 1) * cover(p, t.range); if (k.like === 'frost') v = has(['frost']) ? v : v * 2.5; v /= 1 + has([k.like]) * 0.25; if (air && !ground.includes(k.like) && !B.built.some((b) => !ground.includes(B.kinds[b.kind].like) && b.gun)) v *= 3; if (hard && magic.includes(k.like) && k.like !== 'frost' && !has(['mage', 'tesla', 'fire'])) v *= 2.5; return v }
        let best, top = 0, now, high = 0; const see = (value, cost, act) => { const q = value / cost; if (q > top) { top = q; best = { cost, act } } if (cost <= gold && q > high) { high = q; now = { cost, act } } }; for (const k of kinds) for (const p of sites) if (!B.refuses(p, k.id, this.p)) see(hit(k, k.stages[0], p.pos), k.stages[0].cost, () => B.build(p, k.id, this.p)); for (const b of B.built) { const k = B.kinds[b.kind], c = B.next(b); if (c !== undefined && b.ready) see((hit(k, k.stages[b.stage], b.pos) - hit(k, k.stages[b.stage - 1], b.pos)) * (sites.length && B.built.length < 6 ? 0.55 : 1.05), c, () => B.upgrade(b, this.p)) } // Saving for the best step is fine while nobody comes; under attack the best one that can be paid is better than none.
        if (best && best.cost > gold && now && high > top * (S?.foes.length ? 0.45 : 0.8)) best = now; if (best && best.cost <= gold) { best.act(); wait = 0.5 }
      }
    }
    /** A town (g.town) is run by a careful mayor, or by a careless one, eight times as fast. Gives { end, seconds, clumsy, days, people, joy, money, goal, goals, homes, killedBy }; seconds are those of the town at normal speed. */
    async mayor({ seconds: most = 5400, clumsy = false, until } = {}) {
      const T = G().towns[0], t0 = T.sim.days; T.mayor(clumsy ? 'careless' : 'careful'); const out = (end) => ({ end, clumsy, stage: G().sceneParams?.level, level: String(G().sceneParams?.difficulty ?? 'normal').toLowerCase(), seconds: Math.round((T.sim.days - t0) * T.sim.o.day), town: T.report(), killedBy: T.report().killedBy })
      for (;;) { const g = G(); if (g.over) return out(g.won ? 'won' : 'lost'); if (until && (typeof until === 'function' ? until() : g.sceneName === until)) return out(typeof until === 'function' ? 'until' : until); if ((T.sim.days - t0) * T.sim.o.day >= most) return out('time'); await run(0.5, false); if (g.ui?.busy) { const l = g.ui.nav.top, b = l?.el.querySelector('[data-f]:not(.ui-off)'); if (l?.ears) l.ears(); else if (b) b.click(); await sleep(4) } }
    }
    /** Walks to a thing and uses it. */
    /** Enters the right code into the safe or keypad that asks for one. */
    async solve() { await run(0.3, false); const l = G().ui?.nav.top; if (!l?.solve) throw new Error('solve(): nothing asks for a code. First: await t.use("safe").'); l.solve(); await run(1.2) }
    async use(tag, action = 'interact') { const g = G(), e = typeof tag === 'string' ? g.nearest(this.hero.pos, tag) : tag; await this.goTo(e, { near: 1.4 }); this.look(e); const o = (g._usable ?? []).find((u) => u.e === e && (!u.o.when || u.o.when(this.hero)))?.o; if (o?.hold) { await run(0.1); const act = o.action ?? action; this.hold(act); await run(o.hold + 0.4); this.release(act) } else this.press(action); await run(0.3) }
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
    const g = G(), acts = g.inputs.actions.map((a) => a.name), p = g.player; let s = seed, held = 0; const costs = []; const rnd = () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff, nav = g.ui?.nav
    const leave = () => { const l = nav?.top; if (!l) g.paused = false; else if (l.back) l.back(); else nav.press('ok', { hand: nav.hand, id: 'keys' }, false, l.player); if (nav?.top === l && l && held > 5) { nav.close(l); l.el.remove(); g.paused = false } }
    for (let t = 0, i = 0; t < seconds; t += 0.4, i++) {
      if (g.paused || (nav?.top && !nav.top.loose)) { if ((held += 0.4) > 2) leave() } else held = 0
      const a = rnd() * 6.28, fwd = rnd() < 0.65; p.input.set({ move: !fwd ? [Math.sin(a), Math.cos(a)] : i % 12 < 6 ? [Math.sin(a) * 0.4, 1] : [1, Math.sin(a) * 0.4], hold: acts.filter((n) => rnd() < (/gas|sprint/.test(n) ? 0.8 : 0.12)), press: acts.length ? [acts[Math.floor(rnd() * acts.length)]] : [] })
      if (g.inputs.usesPointer) await window.__gecoPointer('tap', 0.15 + rnd() * 0.7, 0.15 + rnd() * 0.7)
      const t0 = performance.now(), n = window.__geco.played; if (g.paused) g._frame(0.4, 1, false); else await run(0.4, false); const steps = (window.__geco.played - n) * 60; if (steps > 1) costs.push((performance.now() - t0) / steps)
    }
    p.input.free(); for (let i = 0; i < 4 && held > 0 && !g.over && (g.paused || (nav?.top && !nav.top.loose)); i++) { held = 9; leave(); await run(0.1, false) } await run(1 / 60); return costs.sort((a, b) => a - b)[costs.length >> 1] ?? 0
  }
})()
