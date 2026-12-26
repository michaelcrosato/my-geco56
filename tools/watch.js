// Runs inside the page beside the pilot: watches the game while it is played, for what a critic would notice and a script would not.
(() => {
  const G = () => window.__geco.g, r1 = (n) => +n.toFixed(1), place = (p) => `(${[p.x, p.y, p.z].map(r1).join(', ')})`, called = (e) => e.name || e.modelName || [...e.tags].find((t) => t !== 'enemy') || [...e.tags][0] || e.label
  const seen = { floats: new Map(), wins: [], dares: [], films: new Set(), first: null }
  /** Moves with the feet on the ground. */
  const FEET = /^(idle|walk|run|sprint|back|strafe|guard|stand|talk|crouch_?walk|turn)/, OFF = /hang|climb|swim|fly|fall|jump|sit|lie|sleep|ride|drive|float|glide|dead|die/
  /** What a person or creature is doing, if its feet should be on something. */
  const standing = (e) => {
    if (!e.alive || !e.actor || e.parent || e.swimming || e.flies || e._legs?.floating || e.walker?.o?.hover > 0 || /fly|float|swim/.test(e.made?.look?.plan) || e.vehicle || e.riding) return ''
    if (e.doing && !/^(stand|run|walk)$/.test(e.doing)) return ''; const clip = (c) => String(c?.name ?? '').split('/').pop()
    if (e.anim) { const top = e.anim.actions?.filter((a) => !a.ending && a.upper < 0.5).at(-1), base = [...e.anim.base ?? []].sort((a, b) => b.w - a.w)[0], name = (top ? clip(top.clip) : clip(base?.clip)).toLowerCase(); return OFF.test(name) || OFF.test(e.rest ?? '') ? '' : FEET.test(name) ? name : '' }
    if (e.made) { if (OFF.test(e.rest ?? '') || e.acts?.some((a) => !a.over && OFF.test(a.play?.move?.name ?? ''))) return ''; return e.pacing > 0.4 ? 'walk' : 'idle' } return ''
  }
  const spots = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]
  /** Is there anything to stand on, solid or only drawn? */
  const footing = (e) => {
    const g = G(), p = e.pos, far = Math.max(0.35, (e.height ?? 1) * 0.16), r = Math.max(0.2, (e.radius ?? 0.3) * 0.9); if (g.terrainHeight && p.y - g.terrainHeight(p.x, p.z) < far) return true
    for (const [x, z] of spots) if (g.physics.ray([p.x + x * r, p.y + 0.5, p.z + z * r], [0, -1, 0], { max: 0.5 + far, ignore: [e] })) return true
    for (const [x, z] of spots) if (window.__geco.drawn([p.x + x * r, p.y + 0.5, p.z + z * r], [0, -1, 0], 0.5 + far, e._ob)) return true
    return false
  }
  /** Is a player told where to go? By the words of each goal the seconds it stood there and nothing showed where; and for each place that was led to, how the player moved meanwhile. */
  const ways = { bare: new Map(), led: [] }
  const way = (g) => {
    const p = g.player, me = p?.entity, H = p?.hud?.given ? p.hud : g.hud; if (!me?.alive || !H?.marks || g.over || g.filming || /^(free|fixed)$/.test(g.camera.mode) || (g.ui?.nav?.top && !g.ui.nav.top.loose)) return
    const dt = EVERY / 60, text = H.given?.text; if (text && !H.leads && !me.flies /* the instruments of a pilot show who is where */) ways.bare.set(text, (ways.bare.get(text) ?? 0) + dt); if (window.__gecoMonkey?.on) { ways.now = undefined; return } // whoever mashes buttons goes nowhere in particular
    const here = me.place, sign = H.marks.filter((m) => m.alive && m.to && m.o.edge !== false).sort((a, b) => a.at.distanceTo(here) - b.at.distanceTo(here))[0], to = g.guide?.of(p)?.at(p), at = to ? to.place ?? to : sign?.at; if (!at) { ways.now = undefined; return }
    const thing = to?.place ? to : sign?.to?.place ? sign.to : undefined, key = thing ? `#${thing.id}` : place(at), dx = at.x - here.x, dz = at.z - here.z, d = Math.hypot(dx, dz), v = me.vel, fast = Math.hypot(v.x, v.z)
    let w = ways.now; if (w?.key !== key) { const f = thing ? called(thing) : place(at), look = p.input.yaw; w = ways.now = { key, name: f, first: d, min: d, last: d, run: 0, back: 0, began: g.time, away: d > 6 && (dx * Math.sin(look) + dz * Math.cos(look)) / d < -0.35 }; ways.led.push(w) }
    w.min = Math.min(w.min, d); w.last = d; if (fast > 1 && d > 3) { w.run += dt; if ((dx * v.x + dz * v.z) / (d * fast) < -0.25) w.back += dt }
  }
  /** What the menu says about the level being played. */
  const card = (g) => { const o = g.ui?.shell?.o, l = [...o?.levels ?? [], ...(o?.modes ?? []).flatMap((m) => m.levels || [])].find((x) => String(x.id) === String(g.sceneParams?.level)); return l ? [l.text, l.note].map((x) => { try { return typeof x === 'function' ? x(g.save) : x ?? '' } catch { return '' } }).join(' · ') : '' }
  /** Too far away for anybody to look at its feet. */
  const small = (g, e) => { const c = g.camera.three; return (e.height ?? 1) / (2 * Math.tan(c.fov * Math.PI / 360) * e.pos.distanceTo(c.position)) < 0.02 }
  const EVERY = 12, hero = (g) => g.player?.entity ?? g.find('player') ?? g.find('hero')
  /** The camera goes along with something, and the player has nothing: whoever moves it by hand has told nobody. */
  const alone = (g) => {
    const p = g.player, t = p?.entity || g.filming ? undefined : p?.camera.target, at = t?.pos ?? t; if (!at?.isVector3) { seen.trail = undefined; return } const T = seen.trail ??= { from: at.clone(), what: t.pos ? called(t) : 'a place', far: 0 }; T.far = Math.max(T.far, T.from.distanceTo(at)); if (T.far > 3) seen.alone = T.what
  }
  const look = (g) => {
    alone(g); for (const e of g.entities) {
      if (!e.actor) continue; const w = e.$hang ??= { t: 0, y: 0 }, move = e.age > 1 && e.visible && e._ob.visible && standing(e); if (!move || Math.abs(e.pos.y - w.y) > 0.03) { w.t = 0; w.y = e.pos.y; continue }
      const s = g.render.toScreen(e.center ?? e.pos); if (!s.inside || small(g, e) || footing(e)) { w.t = 0; continue }
      w.t += EVERY / 60; if (w.t < 1 || seen.floats.has(called(e))) continue; const from = [e.pos.x, e.pos.y + 0.2, e.pos.z], down = Math.min(...[window.__geco.drawn(from, [0, -1, 0], 60, e._ob), g.physics.ray(from, [0, -1, 0], { max: 60, ignore: [e] })?.dist].filter((x) => x !== undefined), 99)
      seen.floats.set(called(e), { move, at: place(e.pos), time: r1(g.time), gap: down < 99 ? r1(down - 0.2) : 0 })
    }
  }
  /** What becomes of somebody who does nothing. */
  const idle = (g) => {
    const f = seen.first = { hurt: null, over: g.over && !g.won ? r1(g.time) : null, won: g.over && g.won ? r1(g.time) : undefined /* it was over before anybody looked */, bad: [] }; g.on('hurt', (e, i) => { if (!f.hurt && g.players.some((p) => p.entity === e)) f.hurt = { time: r1(g.time), by: i.from ? called(i.from) : i.kind || '' } })
    const toast = g.hud?.toast; if (toast) g.hud.toast = function (t, o) { if (/^(bad|warn)$/.test(o?.kind) && f.bad.length < 3) f.bad.push({ time: r1(g.time), text: String(t).replace(/[*_]/g, '').slice(0, 70) }); return toast.apply(this, arguments) }
  }
  /** Pictures from a cutscene: at 1, 2, 4, 8 … seconds; the one nearest to its middle is kept. */
  let film = null
  const roll = async (g) => {
    if (!g.filming) { if (film) { await window.__gecoFilm('end', film.t, film.id); film = null } return }
    film ??= { id: g.$film, t: 0, next: 1, skip: seen.films.has(g.$film) }; seen.films.add(g.$film); if (film.skip) return; film.t += 1 / 60; if (film.t < film.next) return; film.next *= 1.6
    g._frame(1 / 60, 1); await window.__gecoFilm('shot', film.t)
  }
  window.__gecoWatch = (o = {}) => {
    const g = G(); if (o.idle) idle(g); if (g.$watched) { Object.assign(g.$watched, o); return } g.$watched = o; const tick = g._tick.bind(g); let n = 0, was, stood
    g._tick = async () => {
      const h = hero(g); if (h && h === was && h.pos.distanceTo(stood) > 3) h.$put = true // by the script: nobody can run that fast
      await tick(); was = hero(g); if (was) stood = was.pos.clone(); if (!g.demo && ++n % EVERY === 0) { look(g); way(g) } if (g.$watched.films) await roll(g)
    }
    const { win, lose, cutscene } = g; g.win = (x = {}) => { if (!g.over && seen.first && !(x.stars <= 0)) seen.first.won ??= r1(g.time); if (!g.over && !hero(g)?.$put) seen.wins.push({ card: card(g), params: { level: g.sceneParams?.level, mode: g.sceneParams?.mode }, time: r1(g.time), stars: x.stars, facts: Object.fromEntries([...Object.entries(x.best ?? {}), ...Object.entries(x.stats ?? {})].map(([k, v]) => [k, typeof v === 'object' ? JSON.stringify(v) : String(v)])) }); return win.call(g, x) }
    g.lose = (x) => { if (!g.over && seen.first) seen.first.over ??= r1(g.time); return lose.call(g, x) }
    const { emit } = g; g.emit = (what, ...x) => { if (what === 'challenge' && x[0]?.cleared && !hero(g)?.$put) seen.dares.push(x[0].id); return emit.call(g, what, ...x) }
    if (cutscene) g.cutscene = (fn, x) => { if (!g.filming) g.$film = String(fn); return cutscene.call(g, fn, x) }
  }
  /** Things that would hang in the air once something breakable below them is gone. */
  const resting = () => {
    const g = G(), P = g.physics, w = P.world, out = [], breaks = (e) => e && !e.actor && e.maxHp > 0 && !e.vehicle, W = { x: 0, y: 0, z: 0 }; if (!g.entities.some((e) => breaks(e) && e.body)) return out; P.flush?.()
    for (const e of g.entities) {
      if (e.actor || breaks(e) || e.body?.kind !== 'static' || e.parent || !e.alive || !e.visible || e.data?.$zone) continue; const on = new Set(); let held = false
      for (const c of e.body.colliders) for (const y of [-0.08, 0]) { Object.assign(W, c.translation()); W.y += y; w.intersectionsWithShape(W, c.rotation(), c.shape, (o) => { const b = P.owners.get(o.handle); if (b === e || o.isSensor()) return true; if (breaks(b)) on.add(b); else if (!b || !b.actor && b.body?.kind !== 'dynamic') held = true; return !held }); if (held) break }
      if (g.terrainHeight && e.pos.y - g.terrainHeight(e.pos.x, e.pos.z) < 0.15) held = true
      if (on.size && !held && out.length < 3) out.push({ what: called(e), at: place(e.pos), on: called([...on][0]) })
    }
    return out
  }
  /** Places along a level that is much longer than wide, seen as the hero would see them: [[eye, at], …]. Empty for all others. */
  window.__gecoAlong = (n = 3) => {
    const g = G(), h = hero(g), c = g.camera.three, V = c.position.constructor, spots = [], v = new V(); if (!g.camera || g.camera.mode === 'first') return []
    // Boxes, props and plants are drawn in batches, which are switched off where nobody looks.
    const walk = (o, fn) => { const batch = /^batch:/.test(o.name); if (!o.visible && !batch) return; if (o.isMesh && !o.isSkinnedMesh && o.geometry && (batch || !o.userData.noCollide)) fn(o); for (const c of o.children) walk(c, fn) }
    walk(g.scene, (o) => { const G0 = o.geometry; if (!G0.boundingSphere) G0.computeBoundingSphere(); const each = (m) => { v.copy(G0.boundingSphere.center).applyMatrix4(m); if (G0.boundingSphere.radius * m.getMaxScaleOnAxis() < 40) spots.push([v.x, v.y, v.z]) }; if (o.isInstancedMesh) { const m = o.matrixWorld.clone(); for (let i = 0; i < Math.min(o.count, 400); i++) { o.getMatrixAt(i, m); each(m.premultiply(o.matrixWorld)) } } else if (o.isThrong) { const { n, sizes, balls: B } = o.copies; for (let i = 0; i < Math.min(n, 400); i++) if (sizes[i] && B[i * 4 + 3] < 40) spots.push([B[i * 4], B[i * 4 + 1], B[i * 4 + 2]]) } else each(o.matrixWorld) })
    if (spots.length < 12) return []; const cut = (k) => { const l = spots.map((s) => s[k]).sort((a, b) => a - b); return [l[Math.floor(l.length * 0.04)], l[Math.floor(l.length * 0.96)]] }, X = cut(0), Z = cut(2), wide = X[1] - X[0], deep = Z[1] - Z[0], k = wide > deep ? 0 : 2, [a, b] = k ? Z : X; if (Math.max(wide, deep) < 90 || Math.max(wide, deep) < 4 * Math.min(wide, deep)) return []
    const eye = c.position, look = new V(0, 0, -1).applyQuaternion(c.quaternion), far = h ? h.pos.distanceTo(eye) : 15, at = eye.clone().addScaledVector(look, far), from = h ? h.pos : at
    return Array.from({ length: n }, (_, i) => { const about = (p) => ({ p, near: spots.filter((s) => Math.abs(s[k] - p) < 8 && Math.abs(s[2 - k] - from.getComponent(2 - k)) < 6).map((s) => s[1]).sort((x, y) => x - y) }), share = (i + 0.8) / (n + 0.4), { p, near } = [0, -0.04, 0.04, -0.08, 0.08].map((d) => about(a + (b - a) * (share + d))).reduce((m, x) => x.near.length > m.near.length * 1.3 ? x : m) /* not the gap between two islands */, y = near.length ? near[near.length >> 1] - from.y : 0, d = p - from.getComponent(k), move = (q) => [q.x + (k ? 0 : d), q.y + Math.max(-20, Math.min(30, Math.abs(y) < 3 ? 0 : y)), q.z + (k ? d : 0)]; return [move(eye), move(at), Math.round((p - a) / (b - a) * 100)] })
  }
  /** How large the hero stands in the picture, 0..1 of its height; and the middle of its body, in page pixels, for a look at its colours. */
  const body = () => {
    const g = G(), h = hero(g); if (!h?.actor || !h.alive || !h.visible || g.filming || g.over || g.demo || g.sceneName === 'title' || g.camera.mode === 'first' || h.parent || h.vehicle || h.riding || g.render.rigs.length > 1 || (g.ui?.nav?.top && !g.ui.nav.top.loose)) return null
    const V = h.pos.constructor, R = g.render, H = R.height, c = g.camera.three, tall = h.height ?? 1.7, foot = R.toScreen(new V(h.pos.x, h.pos.y, h.pos.z)), a = { ...foot }, b = { ...R.toScreen(new V(h.pos.x, h.pos.y + tall, h.pos.z)) }; if (!a.inside || !b.front) return null
    // From above a body is short, but one also sees its shoulders and what it stretches out in front.
    const px = H / (2 * Math.tan(c.fov * Math.PI / 360) * Math.max(0.1, h.pos.distanceTo(c.position))), up = Math.min(1, Math.hypot(a.x - b.x, a.y - b.y) / (tall * px)), long = tall * px * (up + 0.4 * Math.sqrt(1 - up * up)), wide = tall * px * 0.3, box = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 - long * 0.35, w: wide * 1.1, h: Math.max(wide, long * 0.7) }
    return { size: long / H, tall: r1(tall), away: r1(h.pos.distanceTo(c.position)), mode: g.camera.mode, box, name: called(h) }
  }
  /** Takes the hero out of the picture; or puts it back, for the next one that is drawn. */
  window.__gecoHide = (on) => { const g = G(), h = hero(g); if (!h) return; if (on) { h.$was = h.visible; h.visible = false; g._frame(0, 1) } else h.visible = h.$was ?? true }
  window.__gecoBody = body
  window.__gecoSeen = () => ({ floats: [...seen.floats].map(([who, x]) => ({ who, ...x })), wins: seen.wins, dares: seen.dares, first: seen.first, alone: seen.alone, resting: resting(), ways: { bare: [...ways.bare], led: ways.led } })
})()
