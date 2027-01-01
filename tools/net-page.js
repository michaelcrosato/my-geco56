// Runs inside the page while ./geco net tests a game. It writes down what every step changed, so that two machines can be compared
// afterwards, and catches the usual reasons for differences in the act: rules that read a clock, the screen or the camera, and
// drawing code that changes the game.
(() => {
  const FIELDS = ['pos.x', 'pos.y', 'pos.z', 'vel.x', 'vel.y', 'vel.z', 'quat.x', 'quat.y', 'quat.z', 'quat.w', 'hp', 'alive', 'team', 'body', 'model', 'tags', 'scale.x', 'scale.y', 'scale.z', 'mass', 'volume of its body']
  const T = window.__geco_net = { steps: new Map(), sums: new Map(), suspects: new Map(), names: new Map() }
  const num = new Float64Array(1), int = new Int32Array(num.buffer)
  const mix = (h, v) => { num[0] = v === 0 ? 0 : v; h = Math.imul(h ^ int[0], 0x85ebca6b); h = h << 13 | h >>> 19; h = Math.imul(h ^ int[1], 0xc2b2ae35); return h ^ h >>> 16 }
  const word = (s) => { let h = 7; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193); return h >>> 0 }
  const volumes = new WeakMap(), volume = (b) => { if (!b) return 0; let v = volumes.get(b); if (v === undefined) volumes.set(b, v = b.colliders.reduce((n, c) => n + c.volume(), 0)); return v }
  const read = (e) => [e.pos.x, e.pos.y, e.pos.z, e.vel.x, e.vel.y, e.vel.z, e.quat.x, e.quat.y, e.quat.z, e.quat.w, e.hp, e.alive, e.team ?? '', !!e.body, e.modelName ?? '', [...e.tags].join(' '), e.scale.x, e.scale.y, e.scale.z, e.body?.mass ?? 0, volume(e.body)]
  let g, prev = new Map(), prevState = new Map(), prevRng = '', inside = false, quiet = 0, bytes = 0, scene = -1, setup = false
  /** Notes a likely reason once per place in the code. */
  const suspect = (kind, stack = new Error().stack, soft = setup) => {
    if (soft) kind = kind.replace('in a rule', 'while the scene was built')
    const own = String(stack).split('\n').slice(1).filter((l) => !/net-page|__geco_net|initScript|<anonymous>:\d+:\d+\)?$/.test(l)), key = kind + own.slice(0, 4).join('|')
    if (T.suspects.size < 150 && !T.suspects.has(key)) T.suspects.set(key, { kind, soft, stack: own.join('\n'), step: g?.net.session?.step ?? 0 })
  }
  /** Plain values in g.state and g.session, by path. */
  const flatten = (o, path, out, depth) => {
    if (out.size > 500) return
    if (o === null || typeof o === 'number' || typeof o === 'string' || typeof o === 'boolean') { out.set(path, o); return }
    if (typeof o !== 'object' || depth > 3) return
    if (o.isVector3 || o.isQuaternion) { out.set(path, `${o.x}, ${o.y}, ${o.z}`); return }
    const p = Object.getPrototypeOf(o); if (Array.isArray(o)) { out.set(path + '.length', o.length); o.slice(0, 60).forEach((x, i) => flatten(x, `${path}[${i}]`, out, depth + 1)) } else if (p === Object.prototype || p === null) for (const k of Object.keys(o)) flatten(o[k], `${path}.${k}`, out, depth + 1)
  }
  /** Compares the world with what it was, and gives the changes. */
  const changes = (keep) => {
    const ents = [], state = []; let sum = 0; const seen = new Set()
    for (const e of g.entities) {
      const now = read(e), was = prev.get(e.id); seen.add(e.id)
      if (!was || now.some((v, i) => !Object.is(v, was[i]) && !(v === 0 && was[i] === 0))) { if (keep) { prev.set(e.id, now); if (!was || !T.names.has(e.id)) T.names.set(e.id, e.label) } ents.push([e.id, now, was]) }
    }
    for (const id of prev.keys()) if (!seen.has(id)) { ents.push([id, null, prev.get(id)]); if (keep) prev.delete(id) }
    const flat = new Map(); flatten(g.state, 'g.state', flat, 0); flatten(g.session, 'g.session', flat, 0); g.players.forEach((p, i) => { flat.set(`g.players[${i}].score`, p.score); flatten(p.data, `g.players[${i}].data`, flat, 0) }); flat.set('g.over', g.over); flat.set('number of entities', g.entities.length)
    for (const [k, v] of flat) if (!Object.is(prevState.get(k), v)) state.push([k, v, prevState.get(k)])
    const rng = g.rng.save().join(); if (keep) { prevState = flat }
    for (const [id, now] of ents) { sum = mix(sum, id); if (now) for (const v of now) sum = mix(sum, typeof v === 'string' ? word(v) : +v) }
    for (const [k, v] of state) { sum = mix(sum, word(k)); sum = mix(sum, typeof v === 'number' ? v : word(String(v))) }
    for (const n of g.rng.save()) sum = mix(sum, n)
    return { ents, state, rng, sum: sum >>> 0 }
  }
  /** Everything solid as the scene was built: ground, scenery, bodies. What it is, where, and a sum of its form. */
  const solids = () => {
    const out = []; g.physics.world.forEachCollider((c) => {
      const s = c.shape, t = c.translation(), v = s.vertices ?? s.heights, e = g.physics.owners?.get(c.handle), k = s.halfExtents; let sum = mix(s.type, v?.length ?? 0); if (v) for (let i = 0, d = Math.max(1, v.length >> 11); i < v.length; i += d) sum = mix(sum, v[i])
      for (const x of [t.x, t.y, t.z, k?.x ?? 0, k?.y ?? 0, k?.z ?? 0, s.radius ?? 0, s.halfHeight ?? 0]) sum = mix(sum, x); const w = v && s.vertices && Math.abs(t.x) + Math.abs(t.z) < 1e-6 ? [v[0], v[2]] : [t.x, t.z]
      out.push([e ? e.label : s.heights ? 'the ground' : 'something solid', `at ${w.map((n) => n.toFixed(1)).join(', ')}`, sum])
    }); return out
  }
  /** What changed the game between two steps? Next time, catch it at it. */
  const trap = (e, i) => {
    const [a, b] = FIELDS[i].split('.'); if (!b || e.pos.__trap) return
    const v = e[a]; Object.defineProperty(e.pos, '__trap', { value: 1 }); for (const k of a === 'quat' ? ['_x', '_y', '_z', '_w'] : ['x', 'y', 'z']) { let val = v[k]; Object.defineProperty(v, k, { get: () => val, set: (n) => { if (!inside && n !== val && !quiet) suspect(`${a} of ${e.label} was changed outside a step`); val = n }, configurable: true, enumerable: true }) }
  }
  T.install = () => {
    g = window.__geco.g; const tick = g._tick.bind(g), enter = g._enter.bind(g)
    const note = (step) => { const c = changes(true); bytes += c.ents.length * 260 + c.state.length * 60 + 120; T.steps.set(step, c); T.sums.set(step, c.sum) }
    // A new scene: writes down all there is, as the step before its first one, on machines that built it at a restart and on those that joined.
    const begin = (s) => { scene = s.scene.at; prev = new Map(); prevState = new Map(); T.names = new Map(); T.steps.clear(); T.sums.clear(); bytes = 0; note(scene - 1); const first = T.steps.get(scene - 1); first.solids = solids(); T.sums.set(scene - 1, first.solids.reduce((h, x) => mix(h, x[2]), first.sum) >>> 0) }
    g._tick = async () => {
      const s = g.net.session
      if (s?.on && s.scene && scene !== s.scene.at && !s.starting) begin(s)
      else if (s?.on && scene === s.scene?.at) for (const [id, now, was] of changes(false).ents) { const e = g.entities.find((x) => x.id === id), name = T.names.get(id) ?? e?.label ?? '#' + id; if (!was) suspect(`${name} was made outside a step`, ''); else if (!now) suspect(`${name} was removed outside a step`, ''); else { const i = now.findIndex((v, k) => v !== was[k]); suspect(`${FIELDS[i]} of ${name} was changed outside a step`, ''); if (e) trap(e, i) } }
      devices(); inside = true; try { await tick() } finally { inside = false }
      if (!s?.on) return
      if (scene !== s.scene.at) begin(s); else note(s.step)
      while (bytes > 9e7 && T.steps.size > 200) { const k = T.steps.keys().next().value; bytes -= T.steps.get(k).ents.length * 260; T.steps.delete(k) }
    }
    g._enter = async (...a) => { setup = true; const was = inside; inside = true; scene = -1; try { await enter(...a) } finally { inside = was; setup = false; scene = -1 /* also when it is the same one once more, for whoever plays it again to get back in */ } }
    // The engine's own parts may look at the clock.
    for (const [o, k] of [[g.physics, 'step'], [g.physics, 'flush'], [g.net, '_tick'], [g.inputs, 'source'], [g.inputs.devices, 'sample']]) { const f = o[k]; o[k] = function (...a) { quiet++; try { return f.apply(this, a) } finally { quiet-- } } }
    // Clocks, chance and the screen, read by a rule.
    const rule = () => inside && !quiet && g._inTick && g.net.session?.on
    const now = Date.now, perf = performance.now.bind(performance), D = Date; Date.now = () => { if (rule()) suspect('Date.now() in a rule'); return now() }
    window.Date = new Proxy(D, { construct: (t, a) => { if (!a.length && rule()) suspect('new Date() in a rule'); return Reflect.construct(t, a) } })
    performance.now = () => { if (rule()) suspect('performance.now() in a rule'); return perf() }
    for (const f of ['setTimeout', 'setInterval', 'requestAnimationFrame', 'fetch']) { const was = window[f]; window[f] = function (...a) { if (rule() && !/later|makeSave/.test(new Error().stack)) suspect(`${f}() in a rule`); return was.apply(window, a) } }
    const next = g.rng.next; g.rng.next = () => { if (!inside && g.net.session?.on && !quiet) suspect('the game\'s dice (g.range, g.int, g.chance, g.pick, g.rng) used outside a step'); return next() }
    // Which player is "the" player is different on every machine.
    const several = () => rule() && g.players.filter((p) => !p.bot).length > 1
    for (const [k, what] of [['player', 'g.player'], ['input', 'g.input']]) { const d = Object.getOwnPropertyDescriptor(g, k); if (d?.configurable) Object.defineProperty(g, k, { ...d, get() { if (several()) suspect(`${what} read in a rule`); quiet++; try { return d.get.call(g) } finally { quiet-- } } }) }
    const proto = Object.getPrototypeOf(g.players[0]), cam = Object.getOwnPropertyDescriptor(proto, 'camera'); Object.defineProperty(proto, 'camera', { ...cam, get() { quiet++; try { return cam.get.call(this) } finally { quiet-- } } })
    // Picture quality, the size of the picture and where somebody's camera looks differ as well. What they play with does not: it travels with their input.
    const watch = (o, k, what) => { let p = o, d; while (p && !(d = Object.getOwnPropertyDescriptor(p, k))) p = Object.getPrototypeOf(p); if (!d) return; let v = d.value; Object.defineProperty(o, k, { configurable: true, enumerable: true, get() { if (rule()) suspect(`${what} read in a rule`); return d.get ? d.get.call(o) : v }, set(x) { d.set ? d.set.call(o, x) : v = x } }) }
    for (const k of ['quality', 'width', 'height']) watch(g.render, k, `g.render.${k}`)
    const devices = () => { for (const r of g.render.rigs) if (!Object.hasOwn(r, '__seen')) { Object.defineProperty(r, '__seen', { value: 1 }); for (const k of ['yaw', 'pitch', 'three']) watch(r, k, `camera.${k}`) } }
    for (const k of ['innerWidth', 'innerHeight', 'devicePixelRatio']) { const d = Object.getOwnPropertyDescriptor(window, k); if (d?.get) Object.defineProperty(window, k, { ...d, get() { if (rule()) suspect(`${k} read in a rule`); return d.get.call(window) } }) }
  }
  /** Lets the people at this device play: the game's own computer player if it has one, or random input. */
  T.drive = (seed, hand) => {
    let r = seed; const dice = () => (r = Math.imul(r ^ r >>> 15, r | 1) + 0x6d2b79f5 | 0, ((r ^ r >>> 14) >>> 0) / 4294967296), names = g.inputs.actions.map((a) => a.name), plan = new Map()
    // The computer player thinks for every person on every machine, because thinking may leave traces: it asks for ways, remembers enemies.
    const tick = g.net._tick; g.net._tick = function () {
      tick.call(this); if (g.net.session?.on) for (const p of g.players) if (!p.bot && p.think) { const s = g.rng.save(); quiet++; try { p.think(p, 1 / 60) } catch { /* it is only a stand-in */ } quiet--; g.rng.load(s) }
    }
    // Only at the device of that person what it wants is pressed, and now and then something else.
    const sample = g.inputs.devices.sample.bind(g.inputs.devices)
    // Where a game is played by pointing: at things, beside them, with a drag now and then, each on a screen of its own.
    const goal = { x: 0.5, y: 0.5 }, point = (q) => {
      if (dice() < 0.04) { const l = g.entities.filter((e) => e.alive && e.tags.size), e = dice() < 0.7 && l[Math.floor(dice() * l.length)], at = e && g.render.toScreen(e.pos); goal.x = at ? Math.min(0.98, Math.max(0.02, at.x / g.render.width)) : 0.05 + dice() * 0.9; goal.y = at ? Math.min(0.98, Math.max(0.02, at.y / g.render.height)) : 0.05 + dice() * 0.9 }
      q.move(q.x + (goal.x - q.x) * 0.3, q.y + (goal.y - q.y) * 0.3); if (q.down ? dice() < 0.1 : dice() < 0.02) q.down ? q.release(false) : q.press(q.x, q.y); else if (!q.down && dice() < 0.03) q.tap(goal.x, goal.y); else if (dice() < 0.01) q.zoom += dice() - 0.5
    }
    g.inputs.devices.sample = (p, v) => {
      let m = plan.get(p); if (!m || --m.left < 0) plan.set(p, m = { left: 10 + dice() * 80, think: dice() < 0.6, x: dice() < 0.2 ? 0 : dice() * 2 - 1, y: dice() < 0.2 ? 0 : dice() * 2 - 0.6, turn: dice() < 0.4 ? (dice() - 0.5) * 0.08 : 0, hold: names.filter(() => dice() < 0.12) })
      if (!m.think || !p.think) p.input.set({ move: [m.x, m.y], yaw: p.input.yaw + m.turn, hold: m.hold, press: names.filter(() => dice() < 0.02) })
      // The view of a mouse or a thumb is known on this machine only, and so is what they play with.
      quiet++; const d = g.inputs.devices; if (d.view.turns(p)) p.camera.turn((dice() - 0.45) * 0.06, (dice() - 0.5) * 0.01); if (hand) d.heard(p, hand); if (g.inputs.usesPointer) point(d.seat(p).point); quiet--
      sample(p, v)
    }
    // Whoever is asked or reads something takes their time, like a person, and not on the machines of the others.
    let seen, since = 0; setInterval(() => {
      const n = g.ui?.nav, l = n?.top; if (l !== seen) { seen = l; since = 0 } if (!g.net.session?.on || !l || l.own || g.over || g.demo || ++since < 8 || dice() < 0.8) return
      n.press(dice() < 0.4 ? ['up', 'down', 'left', 'right'][Math.floor(dice() * 4)] : 'ok', { hand: 'keyboard', id: 'keys' }, false, l.player)
    }, 100)
  }
  /** First step of the scene, and a sum for each step; the one before the first stands for the scene as it was built. */
  T.digest = () => { const s = g.net.session; return { scene: s?.stale || s?.starting ? -1 : scene, term: s?.reign /* whose steps these are: a count says less, and two hosts may have the same */, sums: [...T.sums] } }
  T.step = (n) => { const c = T.steps.get(n); return c && { ents: c.ents.map(([id, now]) => [id, T.names.get(id) ?? '#' + id, now]), state: c.state.map(([k, v]) => [k, v]), rng: c.rng, solids: c.solids } }
  T.fields = FIELDS
  T.status = () => { const n = g.net, s = n.session, l = [...(n.room?.lines.values() ?? [])]; return { status: n.status, why: n.why, code: n.code, host: n.host, term: s?.reign ?? 0, back: !!(s?.stale || s?.starting || s?.entering), step: s?.step ?? 0, last: s?.log.last ?? 0, scene: s?.scene?.at ?? 0, name: g.sceneName, delay: n.delay, ping: n.ping, dry: s?.pace.dry ?? 0, differ: s?.differ, checks: s?.prints?.size ?? 0, progress: n.progress, sent: l.reduce((k, x) => k + x.sent, 0), lines: l.length, players: g.players.map((p) => ({ name: p.name, bot: p.bot, local: p.local, still: p.bot && !!p.entity && !p.think })), over: g.over, late: s ? [...s.guests.values()].reduce((k, x) => k + x.feed.late, 0) : 0, time: g.time } }
})()
