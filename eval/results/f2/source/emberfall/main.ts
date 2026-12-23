import { game, type Game } from 'geco'
import { AT, BEACONS, BRAZIERS, COL, FOES, FORGE, IDS, LANTERNS, PACK, RELICS, SKIES, SPARKS, type BeaconId, type P2, type State } from './data'
import { blaze, makeModels, pillar } from './models'
import { land } from './land'
import { ashLand } from './ash'
import { foes, inArena } from './foes'
import { guardian, type Pit } from './boss'

function fresh(s: Partial<State>) {
  s.started ??= false; s.lit ??= {}; s.ready ??= {}; s.fires ??= {}; s.lanterns ??= [false, false, false]; s.relics ??= {}; s.sparks ??= []; s.cinders ??= 0; s.ember ??= 0; s.flasks ??= 3; s.up ??= {}; s.deaths ??= 0; s.kills ??= 0; s.clock ??= 0; s.boss ??= 'no'; s.seen ??= {}
  if (s.boss === 'on') s.boss = 'no'; return s as State
}
const clock = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`

function play(g: Game) {
  const s = fresh(g.state as any), m = makeModels(g), w = land(g, m), F = foes(g, m), ash = ashLand(g), again = !!g.continued; let area = ''
  const ground = (p: P2) => w.height(p[0], p[1]), litCount = () => IDS.filter((i) => s.lit[i]).length, maxFlasks = () => 3 + (s.relics.flask ? 1 : 0), maxHp = () => 100 + 20 * (s.up.heart ?? 0) + (s.relics.heart ? 30 : 0), maxSt = () => 100 + 20 * (s.up.breath ?? 0)

  // ---------------------------------------------------------------- the hero
  const fight = { stamina: 100, regain: 30, damage: 1, block: 0.85, parry: 0.22, assist: 4.5, combo: [{ move: 'attack', damage: 10, cost: 9 }, { move: 'attack2', damage: 11, cost: 9 }, { move: 'attack3', damage: 17, push: 8, cost: 12, kind: 'finish', hit: (t: any) => { if (s.lit.cinder && t.is?.('enemy')) t.afflict('burn', { from: hero, seconds: 4, damage: 4 }) } }], heavy: { move: 'heavy', damage: 28, push: 11, cost: 26, range: 2.7, kind: 'heavy' } }
  const hero: any = g.character('ranger_f', { pos: [0, -117], rot: 0, control: true, name: 'Wren', team: 'light', hp: maxHp(), speed: 5.8, sprint: 8.4, jump: 0, colors: { top: '#b5482a' }, hold: { right: s.relics.sword ? 'sword_gold' : 'sword_long', left: s.relics.shield ? 'shield_celtic_gold' : 'shield_round' }, camera: { mode: 'third', distance: 5.1, height: 1.5, pitch: 0.2 }, fight })
  g.trail(hero, { color: '#ffb35a', at: [0, 1, 0], width: 0.05, seconds: 0.2, power: 0.6 })
  const fit = () => { const up = maxHp() - hero.maxHp; hero.maxHp = maxHp(); if (up > 0) hero.heal(up); hero.maxStamina = maxSt(); fight.regain = s.relics.hound ? 48 : 30; fight.block = s.relics.shield ? 0.95 : 0.85; fight.parry = s.relics.shield ? 0.32 : 0.22; if (hero.fight && typeof hero.fight === 'object') Object.assign(hero.fight, { regain: fight.regain, block: fight.block, parry: fight.parry }) }
  fit()

  // ---------------------------------------------------------------- fires
  /** What a save brings back is lit a moment after the scene opens, just as if it were lit in play. */
  const restore = (fn: () => void) => { g.after(0.3, fn) }
  const fires: { x: number, z: number, r: number, on: () => boolean }[] = []
  const flame = (x: number, y: number, z: number, scale: number, power: number, range: number) => { const f = blaze(g, x, y - 0.12 * scale, z, 2.3 * scale), e = g.fx('embers', [x, y + 0.4, z], { scale: 1 + scale, amount: 0.7, sfx: false }), l = g.light({ pos: [x, y + 0.8, z], color: '#ff9a45', power, range, flicker: 0.3, glow: true }); return { stop() { f.stop(); e.stop(); l.remove() } } }
  const goldRing = (x: number, z: number, r: number) => g.decal('circle', [x, g.groundAt(x, z), z], { size: r * 2, seconds: 0, color: '#ff8a2a', opacity: 0.4, glow: 0.5 })

  for (const b of BRAZIERS) {
    const e: any = m.brazier.put({ pos: b.at, tag: 'brazier', name: b.name, data: { id: b.id } }), y = ground(b.at)
    const show = () => { if (e.data.fire) return; e.data.fire = flame(b.at[0], y + 1.35, b.at[1], 0.62, 1.7, 11); goldRing(b.at[0], b.at[1], 6.5); ash.add(b.at[0], b.at[1], 15, g.time > 1 ? 2.5 : 0) }
    fires.push({ x: b.at[0], z: b.at[1], r: 6.5, on: () => !!s.fires[b.id] }); if (s.fires[b.id]) restore(show)
    g.use(e, { label: 'Kindle', r: 2.6, when: () => !s.fires[b.id], run: () => {
      s.fires[b.id] = true; show(); hero.play('interact', { upper: true }); g.fx('explosion_magic', [b.at[0], y + 1.6, b.at[1]], { color: COL.ember, scale: 0.4, shake: 0.15, light: false }); g.sfx('fire_ignite', { at: e }); g.music.stinger('discovery'); rest(); g.hud.toast(`${b.name}: fire kindled`, { icon: 'flame', kind: 'good' }); g.checkpoint(b.name, { at: [b.at[0], b.at[1] - 2.4] })
      if (!s.started) begin(); lesson('forge', 'Rest at a fire you lit to heal and to spend :ember_shot: *cinders*. Its light *burns the Ashen*.')
    } })
    g.use(e, { label: 'Rest', r: 2.6, when: () => !!s.fires[b.id], run: () => forge(b.name, b.at) })
  }
  function rest() { hero.heal(999); hero.cure(); s.flasks = maxFlasks(); g.fx('heal', hero, { color: COL.gold, scale: 0.8 }) }
  async function forge(name: string, at: P2) {
    rest(); g.checkpoint(name, { at: [at[0], at[1] - 2.4] })
    for (;;) {
      const id = await g.menu({ title: name, text: 'Rested. Flasks are full. Feed cinders to your ember?', money: s.cinders, coin: 'ember_shot', items: FORGE.map((f) => { const n = s.up[f.id] ?? 0; return { id: f.id, label: `${f.label} ${'I'.repeat(Math.min(3, n + 1))}`, icon: f.icon, text: n >= 3 ? 'Fully kindled' : f.text, cost: n >= 3 ? 9999 : f.cost[n] } }) } as any)
      const f = FORGE.find((x) => x.id === id); if (!f) return; const n = s.up[f.id] ?? 0; if (n >= 3 || s.cinders < f.cost[n]) continue
      s.cinders -= f.cost[n]; s.up[f.id] = n + 1; fit(); g.fx('levelup', hero); g.sfx('powerup'); g.hud.toast(`${f.label} kindled: ${f.text}`, { icon: f.icon, kind: 'good' })
    }
  }

  // ---------------------------------------------------------------- beacons
  const B: Record<string, any> = {}, beams: ReturnType<typeof pillar>[] = []
  for (const id of IDS) {
    const d = BEACONS[id], y = ground(d.at), e: any = m.beacon.put({ pos: d.at, rot: id === 'cinder' ? 0.9 : id === 'ridge' ? 0.7 : 0, tag: 'beacon', name: d.name, data: { id } }), beam = pillar(g, d.at[0], y + 10, d.at[1], '#ff9540'); beams.push(beam); B[id] = { e, beam, y }
    const smoke = g.fx('smoke', [d.at[0], y + 11, d.at[1]], { scale: 2.6, amount: 0.6, color: '#2b2a33', sfx: false, light: false } as any)
    const show = (now: boolean) => { smoke.stop(); flame(d.at[0], y + 10.9, d.at[1], 2.5, 5, 34); ash.add(d.at[0], d.at[1], 74, now ? 7 : 0); if (now) { beam.a = 1.6; g.tween(beam, { a: 0.75 }, 3) } else beam.a = 0.75 }; B[id].show = show
    fires.push({ x: d.at[0], z: d.at[1], r: 11, on: () => !!s.lit[id] }); if (s.lit[id]) restore(() => show(false))
    g.use(e, { label: 'Relight the beacon', hold: 1.1, r: 5.6, when: () => !s.lit[id], needs: () => !s.ready[id] && d.wait, run: () => relight(id) })
  }
  async function relight(id: BeaconId) {
    const d = BEACONS[id], [x, z] = d.at, y = B[id].y; if (s.lit[id]) return; s.lit[id] = true; for (const f of g.all('enemy') as any[]) if (f.dist(hero) < 32 && !f.is('boss')) f.die()
    hero.safe = 9; const n = litCount(), out = hero.dirTo(d.at).multiplyScalar(-1)
    await g.cutscene(async () => {
      g.music(null, { fade: 0.6 } as any); hero.face(d.at); hero.play('cast'); g.sfx('fire_ignite'); g.fx('charge', [x, y + 11, z], { scale: 3, seconds: 1.2, color: COL.ember })
      await g.camera.shot([x + out.x * 11 + out.z * 4, y + 2.2, z + out.z * 11 - out.x * 4], [x + out.x * 13 + out.z * 5, y + 3, z + out.z * 13 - out.x * 5], [x, y + 5, z], [x, y + 11, z], 1.3)
      B[id].show(true); g.fx('explosion_huge', [x, y + 12, z], { color: COL.ember, scale: 1.1, shake: 0.5 }); g.sfx('gong'); g.flash('#ffb060', 0.7, 0.5); g.shake(0.6); g.sky.set({ ...SKIES[n] } as any, 5); g.speak('Maren', d.line)
      await g.camera.shot([x + out.x * 24, y + 9, z + out.z * 24], [x + out.x * 42 + 5, y + 22, z + out.z * 42], [x, y + 11, z], [x, y + 17, z], 4.4)
      if (n === 3) { g.speak('Maren', 'All three. Listen… the Ashen Gate is opening.'); await g.camera.shot([0, 9, 56], [0, 8, 60], [0, 12, 79], [0, 11, 79], 1.2); openGate(true); await g.camera.shot([0, 8, 60], [0, 7.4, 63], [0, 11, 79], [0, 10, 79], 3.2) }
    })
    { const o = 8.5; hero.pos.set(x + out.x * o, g.groundAt(x + out.x * o, z + out.z * o) + 0.05, z + out.z * o); const yaw = Math.atan2(out.x, out.z), rig: any = g.players[0].camera; hero.yaw = yaw; if (rig) { rig.yaw = yaw; rig.pitch = 0.12; rig.cut?.() } } rest(); hero.play('cheer'); g.music.stinger('win'); music(); sockets(); goal(); g.checkpoint(d.name, { at: [x + out.x * 6, z + out.z * 6] })
    await g.menu({ title: d.gift, text: `Gift of the ${d.name}`, cancel: false, items: [{ id: 'ok', label: d.gift, icon: d.icon, text: d.text }] } as any)
    g.hud.banner(`${n} of 3 beacons`, n === 3 ? 'The Ashen Gate stands open' : 'The valley grows lighter')
  }

  // ---------------------------------------------------------------- the gate
  const gy = 5, gate = m.gate.put({ pos: [0, gy - 0.1, AT.gate[1]] }), doors = [-1, 1].map((k) => m.door.put({ pos: [k * 2.35, gy, AT.gate[1]], body: 'kinematic' } as any)) as any[]; void gate
  const lamps = [-2.6, 0, 2.6].map((x) => g.ball({ pos: [x, gy + 10.1, AT.gate[1] - 1.25], r: 0.45, mat: { color: '#2a2326' }, body: 'none' } as any)) as any[]
  const sockets = () => IDS.forEach((id, i) => { if (s.lit[id] && !lamps[i].data.on) { lamps[i].data.on = true; g.fx('torch', [lamps[i].pos.x, gy + 10, AT.gate[1] - 1.3], { scale: 1.7, sfx: false }) } }); sockets()
  let wide = false; function openGate(slow: boolean) { if (wide) return; wide = true; g.sfx('door_metal_1', { at: doors[0], range: 90 }); doors.forEach((d) => { if (slow) { g.fx('dust', [d.pos.x, gy, AT.gate[1] - 1], { scale: 3 }); g.shake(0.4); g.tween(d.pos, { y: gy - 9.6 }, 3) } else d.pos.y = gy - 9.6 }) }
  if (litCount() === 3) openGate(false)

  // ---------------------------------------------------------------- the challenges
  const lanterns = LANTERNS.map((l, i) => {
    const e: any = m.lantern.put({ pos: l.at, tag: 'lantern', name: 'Chapel lantern', data: { i } }), y = ground(l.at), show = () => { e.data.lit = true; flame(l.at[0], y + 2.05, l.at[1], 0.42, 1.4, 9) }; if (s.lanterns[i]) restore(show)
    g.use(e, { label: 'Light the lantern', hold: 0.7, r: 2.6, when: () => !s.lanterns[i], run: () => {
      s.lanterns[i] = true; show(); fires.push({ x: l.at[0], z: l.at[1], r: 4.5, on: () => true }); g.sfx('bell', { at: e, pitch: 0.8 + i * 0.12 }); g.fx('magic', [l.at[0], y + 2.3, l.at[1]], { color: COL.ember }); const n = s.lanterns.filter(Boolean).length
      if (n === 3) { s.ready.mire = true; g.hud.toast('The beacon of the Mire can burn again', { icon: 'flame', kind: 'good' }) } else g.hud.toast(`Lantern ${n} of 3`, { icon: 'candle_flame', kind: 'good' }); goal(); g.after(0.7, () => ambush(l.wake, l.at, 5.5, 'woken'))
    } }); return e
  }); void lanterns
  function ambush(kinds: string[], at: P2, r: number, tag: string) { const a0 = g.range(0, 6.28); return kinds.map((k, i) => { const a = a0 + i / kinds.length * 6.28, p: P2 = [at[0] + Math.sin(a) * r, at[1] + Math.cos(a) * r], f = F.spawn(k, p, { tag }); g.fx('summon', f.pos, { color: '#d8561c', scale: 0.55, amount: 0.6 }); g.noise?.(hero.pos, 30, hero); return f }) }
  let pack = -1, packOn: any[] = []
  function hunt() {
    if (s.ready.cinder) return; if (pack < 0) { if (hero.dist(AT.cinder) > 20) return; g.sfx('wolf_howl_1'); g.hud.banner('The pack is here', 'Drive it off'); pack = 0; packOn = ambush(PACK[0], AT.cinder, 13, 'pack'); return }
    if (hero.dist(AT.cinder) > 60) { packOn.forEach((f) => f.alive && f.remove()); packOn = []; pack = -1; return }
    if (packOn.some((f) => f.alive)) return; pack++; if (pack < PACK.length) { g.sfx(pack === 2 ? 'wolf_pack_howl_1' : 'wolf_howl_2'); packOn = ambush(PACK[pack], AT.cinder, 13, 'pack'); if (pack === 2) g.hud.banner('The Pack Mother', 'Dodge as she lands'); return }
    s.ready.cinder = true; g.hud.toast('Cinderwood is quiet. Relight its beacon', { icon: 'flame', kind: 'good' }); goal()
  }
  const knight = F.spawn('knight', [AT.ridge[0] - 5, AT.ridge[1] - 7]); knight.on('death', () => { s.ready.ridge = true; g.slowmo(0.35, 0.8); g.hud.toast('Ser Aldric may rest. Relight his beacon', { icon: 'flame', kind: 'good' }); goal() })
  if (s.ready.ridge) knight.remove()
  for (const f of FOES) F.spawn(f.kind, f.at, { roam: f.roam })

  // ---------------------------------------------------------------- finds
  for (const r of RELICS) {
    const e: any = m.chest.put({ pos: r.at, rot: r.rot, tag: 'chest', name: 'Old chest' }), glow = g.fx('loot', [r.at[0], ground(r.at) + 0.5, r.at[1]], { color: COL.gold, sfx: false }), open = () => { e.part('lid').rotation.x = -1.7; glow.stop(); e.removeTag('chest') }
    if (s.relics[r.id]) open()
    g.use(e, { label: 'Open', hold: 0.4, r: 2.3, when: () => !s.relics[r.id], run: async () => {
      s.relics[r.id] = true; g.sfx('chest_open_1', { at: e }); g.tween(e.part('lid').rotation, { x: -1.7 }, 0.7); g.fx('levelup', e.pos, { color: COL.gold }); g.fx('sparkle', [r.at[0], ground(r.at) + 1, r.at[1]], { scale: 1.6 }); await g.wait(0.7); glow.stop(); e.removeTag('chest')
      if (r.id === 'sword') hero.hold('right', 'sword_gold'); if (r.id === 'shield') hero.hold('left', 'shield_celtic_gold'); if (r.id === 'flask') s.flasks++; fit(); g.sfx('powerup'); g.fx('buff', hero, { color: COL.gold })
      await g.menu({ title: 'Relic found', text: `${Object.keys(s.relics).length} of ${RELICS.length} relics`, cancel: false, items: [{ id: 'ok', label: r.name, icon: r.icon, text: r.text }] } as any)
    } })
  }
  SPARKS.forEach((p, i) => { if (!s.sparks.includes(i)) g.pickup({ shape: 'star', color: '#ffd27a', pos: [p[0], ground(p) + 0.9, p[1]], tag: 'spark', magnet: 3, r: 1.2, get: () => {
    s.sparks.push(i); s.cinders += 8; ember(25); g.fx('stars', hero, { color: COL.gold }); g.hud.toast(`Lost spark ${s.sparks.length} of ${SPARKS.length}`, { icon: 'star', kind: 'good' }); if (s.sparks.length === SPARKS.length) g.hud.toast('All sparks found: your ember fills twice as fast', { icon: 'star', kind: 'good' })
  } }) })
  g.on('death', 'crate', (e: any) => { g.shatter?.(e, { from: hero.pos }); if (g.chance(0.6)) g.loot(e, { orb: 1 }, () => { s.cinders += 1 }) })

  // ---------------------------------------------------------------- Maren
  const maren: any = g.character('monk', { name: 'Maren', pos: [4.2, -109], rot: -2.2, colors: { top: '#7a4a32' }, team: 'light' }); maren.immune = ['burn']; const talk = [
    () => 'The Ashen were people once. Fire does not hurt them, Wren. It lets them go.', () => 'Grey armour of ash turns any blade. Burn it off: with your *ember*, or by the light of a fire.', () => 'Look for what glitters off the path. The old keepers hid their best things well.',
    () => litCount() === 3 ? 'The gate is open. Vaelgrim was my friend. Be kind, and be quick.' : 'The Mire is on the left hand, Cinderwood on the right, Windscar high above. Take them as you please.' ]; let told = 0
  g.use(maren, { label: 'Talk', r: 2.6, run: async () => { if (!s.started) { await g.say(maren, 'You brought the last ember home. Good. Put it in the *brazier*, child, and wake the fire.'); return } const t = litCount() === 3 ? talk[3] : talk[told++ % 4]; await g.say(maren, t()) } })

  // ---------------------------------------------------------------- the ember
  const ember = (n: number) => { if (s.ember >= 100) return; s.ember = Math.min(100, s.ember + n * (s.sparks.length === SPARKS.length ? 2 : 1)); if (s.ember >= 100) { g.sfx('charge', { volume: 0.7 }); g.fx('buff', hero, { color: COL.ember }); lesson('ember', 'Your ember is full: [heavy] unleashes *Emberfall* and burns ash armour away') } }
  g.on('hurt', 'enemy', (_e: any, i: any) => { if (i?.from === hero && !i.soft && i.kind !== 'fire') { ember(i.kind === 'heavy' ? 11 : 6); if (i.kind === 'heavy' || i.kind === 'finish') g.input.rumble(0.5, 0.12) } }); g.on('death', 'enemy', () => ember(10))
  const scorch = (at: any, r: number, dmg: number) => { for (const e of g.all('enemy') as any[]) if (e.dist(at) < r + (e.radius ?? 0.5)) { e.hurt(dmg, { from: hero, push: 9, kind: 'fire' }); if (e.alive) e.afflict('burn', { from: hero, seconds: 4, damage: 4 }) } }
  let glow: any; const aura = () => { const on = s.ember >= 100; if (on && !glow) glow = g.fx('embers', [0, 1, 0], { on: hero, scale: 0.6, sfx: false }); if (!on && glow) { glow.stop(); glow = undefined } }
  function emberfall() {
    s.ember = 0; hero.safe = 0.7; g.sfx('charge'); g.after(0.42, () => { if (!hero.alive) return; const f = hero.forward, p = hero.pos.clone().addScaledVector(f, 2); g.fx('explosion', [p.x, p.y + 0.5, p.z], { scale: 1.5, color: COL.ember, shake: 0.5 }); g.fx('shockwave', p, { scale: 1.5, color: COL.ember }); g.decal('scorch', p, { size: 6, seconds: 12 }); g.hitstop(0.08); g.camera.punch(7); g.input.rumble(1, 0.3); scorch(p, 5, 55) })
  }
  g.on('parry', hero, () => { ember(20); g.slowmo(0.35, 0.35); if (s.lit.ridge) { g.fx('explosion_magic', hero.center, { color: COL.gold, scale: 1.2 }); scorch(hero.pos, 4.2, 22) } })
  let wake = 0, wakeTick = 0; const trail: { x: number, y: number, z: number, t: number }[] = []

  // ---------------------------------------------------------------- the guardian
  const PITS: P2[] = [[-13, 97], [13, 97], [-13, 119], [13, 119]]
  const pits: Pit[] = PITS.map((p) => {
    const e: any = m.brazier.put({ pos: p, scale: 1.35, tag: 'pit', name: 'Arena brazier' }), y = ground(p); let f: any; const pit: Pit = { x: p[0], z: p[1], lit: false, light(on) { if (pit.lit === on) return; pit.lit = on; e.data.lit = on; if (on) { f = flame(p[0], y + 1.8, p[1], 0.85, 2.4, 13); g.sfx('fire_ignite', { at: e }) } else { f?.stop(); g.fx('puff', [p[0], y + 2, p[1]], { scale: 1.6 }) } } }
    fires.push({ x: p[0], z: p[1], r: 7, on: () => pit.lit }); g.use(e, { label: 'Kindle', hold: 0.45, r: 3, when: () => !pit.lit && s.boss === 'on', run: () => { pit.light(true); g.fx('explosion_magic', [p[0], y + 2, p[1]], { color: COL.ember }); ember(15) } }); return pit
  })
  let G = guardian(g, F, pits, m); const watch = () => G.boss.on('beaten', () => void fall()); watch(); let bar: any
  async function meet() {
    s.boss = 'on'; hero.safe = 8; g.checkpoint('The Crown of Ash', { at: [0, 88], yaw: 0 })
    await g.cutscene(async () => {
      g.music(null, { fade: 1 } as any); doors.forEach((d) => g.tween(d.pos, { y: gy }, 1.6)); g.sfx('door_metal_2'); hero.pos.set(0, g.groundAt(0, 92), 92); hero.face(G.boss)
      await g.camera.shot([7, 7, 90], [4.5, 6.6, 101], [0, 7, 117], [0, 8, 117], 2.8); pits.forEach((p) => p.light(true)); G.boss.play('roar'); g.shake(0.6); g.sfx('roar', { pitch: 0.7 })
      await g.say(G.boss, 'I kept these fires for three hundred years. Nobody ever came to say thank you.', { seconds: 4.5 } as any)
      await g.camera.portrait(G.boss, { seconds: 1.6 })
    })
    { const rig: any = g.players[0].camera, y = Math.atan2(G.boss.pos.x - hero.pos.x, G.boss.pos.z - hero.pos.z); hero.yaw = y; if (rig) { rig.yaw = y; rig.pitch = 0.14; rig.cut?.() } }
    g.music({ style: 'battle', mood: 0.8 }); void g.hud.banner('Vaelgrim', 'Warden of Ash'); bar = g.hud.boss(G.boss, 'Vaelgrim, Warden of Ash'); G.wake(); goal()
  }
  async function fall() {
    if (s.boss === 'dead') return; s.boss = 'dead'; hero.safe = 60; const boss = G.boss; boss.brain?.cancel(); boss.brain?.end(); boss.data.shroud = false; (g.all('minion') as any[]).forEach((f) => f.die()); g.slowmo(0.25, 1.2); g.shake(0.8); g.fx('explosion_magic', boss.center, { scale: 2.5, color: COL.gold }); await g.wait(0.5); bar?.remove?.(); g.hud.remove?.('boss')
    await g.cutscene(async () => {
      g.music(null, { fade: 1 } as any); boss.stop?.(); boss.play('die', { hold: true, speed: 0.55 }); pits.forEach((p) => p.light(true)); const p = boss.pos.clone(), h = hero.dirTo(boss); hero.face(boss)
      await g.camera.shot([p.x - h.x * 7 + 2.5, p.y + 2.4, p.z - h.z * 7], [p.x - h.x * 5.4 + 1.6, p.y + 1.7, p.z - h.z * 5.4], [p.x, p.y + 1.4, p.z], [p.x, p.y + 0.9, p.z], 2)
      await g.say(boss, 'Ah… it is warm. I had forgotten.', { seconds: 3.4 } as any); g.fx('holy', p, { scale: 2, color: COL.gold }); g.fx('embers', p, { scale: 3, seconds: 5 }); boss.remove()
      g.sky.set({ time: 7.2, weather: 'fair', haze: 0.5 } as any, 2.2); beams.forEach((b) => g.tween(b, { a: 1.5 }, 3)); ash.add(0, 108, 330, 9); g.music('hopeful_piano_strings'); g.speak('Maren', 'Morning. After all this time… morning. Come home, Wren.')
      await g.camera.shot([20, 34, 78], [6, 46, 60], [0, 8, 20], [0, 0, -40], 4); await g.camera.shot([-8, 9, -10], [4, 24, -78], [0, 14, 22], [0, 12, 60], 6)
    })
    ;(g.all('enemy') as any[]).forEach((e) => e.remove()); g.camera.follow([0, 9, 22], { mode: 'orbit', distance: 62, height: 5, pitch: 0.24, spin: 0.03, yaw: 0.25, blend: 0 } as any)
    const t = s.clock, stars = s.deaths <= 1 && s.sparks.length >= 8 ? 3 : s.deaths <= 3 || s.sparks.length >= 8 ? 2 : 1
    g.win({ title: 'The valley is awake', text: 'Three beacons burn over Emberfall, and one keeper sleeps at last.', stars, stats: { Time: clock(t), 'Lost sparks': `${s.sparks.length} / ${SPARKS.length}`, Relics: `${Object.keys(s.relics).length} / ${RELICS.length}`, Falls: s.deaths }, best: { Time: t }, mood: 'proud', delay: 0.4 })
  }

  // ---------------------------------------------------------------- losing and coming back
  hero.on('death', () => { s.deaths++; g.slowmo(0.4, 1); g.sfx('lose'); g.lose({ title: 'The ember gutters', text: s.boss === 'on' ? 'Vaelgrim still stands between the valley and the morning.' : 'It is not out. Not while one fire remembers you.', tip: s.boss === 'on' ? 'Relight a brazier when his armour turns grey, and fight inside its ring.' : 'A roll passes through any blow. Fires you lit burn the Ashen.', mood: 'bleak', delay: 1.6 }) })
  g.on('resume', () => {
    s.flasks = maxFlasks(); fit(); hero.heal(999); (g.all('minion') as any[]).forEach((f) => f.remove()); packOn.forEach((f) => f.alive && f.remove()); packOn = []; pack = -1
    if (s.boss !== 'dead') { const was = s.boss; s.boss = 'no'; if (was === 'on' || G.boss.hp < G.boss.maxHp) { G.boss.data.shroud = false; G.boss.remove(); bar?.remove?.(); pits.forEach((p) => p.light(false)); G = guardian(g, F, pits, m); watch(); doors.forEach((d) => { d.pos.y = gy - 9.6 }) } }
    g.sky.set({ ...SKIES[litCount()] } as any, 0.1); music(); goal()
  })

  // ---------------------------------------------------------------- display, music, teaching
  g.hud.calm = false
  g.hud.bar('health', { value: () => hero.hp, max: () => hero.maxHp, icon: 'heart', color: '#e8473a', width: 230, keep: true, number: true }); g.hud.bar('stamina', { value: () => hero.stamina, max: () => hero.maxStamina, icon: 'lungs', color: '#7fc46a', width: 200, keep: true, low: 0.15 }); g.hud.bar('ember', { value: () => s.ember, max: 100, icon: 'flame', color: COL.ember, width: 170, keep: true, low: 0 })
  g.hud.count('flasks', { value: () => s.flasks, max: () => maxFlasks(), icon: 'round_bottom_flask', keep: true } as any); g.hud.count('cinders', { value: () => s.cinders, icon: 'ember_shot', keep: true } as any)
  { const M: any = g.worldMap, im = M?.image; if (im?.width) { const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d')!; x.filter = 'saturate(0.28) brightness(0.62) contrast(1.15)'; x.drawImage(im, 0, 0); try { M.image = c } catch { /* the map stays bright */ } } }
  g.hud.minimap({ range: 48, icons: { enemy: '#ff5a4a', beacon: { icon: 'flame', color: '#ffb35a', edge: true }, brazier: { icon: 'campfire', color: '#ffd9a0' }, chest: { icon: 'chest', color: '#ffd24a' }, lantern: '#9fe0ff' } })
  function goal() {
    if (!s.started) return g.hud.goal('Kindle the *Last Hearth*', { of: [g.all('brazier')[0]] as any })
    if (s.boss === 'on') return g.hud.goal('Defeat *Vaelgrim*'); if (s.boss === 'dead') return
    if (litCount() === 3) return g.hud.goal('Enter the *Crown of Ash*', { of: [[0, gy + 2, 90]] as any })
    if (area === 'mire' && !s.lit.mire && !s.ready.mire) return g.hud.goal('Light the *chapel lanterns*', { of: 'lantern', done: (e: any) => e.data.lit })
    if (area === 'cinder' && !s.lit.cinder && !s.ready.cinder && pack >= 0) return g.hud.goal('Drive off the *pack*'); if (area === 'ridge' && !s.lit.ridge && !s.ready.ridge) return g.hud.goal('Defeat *Ser Aldric*', { of: [knight] })
    return g.hud.goal('Relight the three *beacons*', { of: 'beacon', done: (e: any) => s.lit[e.data.id] })
  }
  const music = () => { if (s.boss === 'on') g.music({ style: 'battle', mood: 0.8 }); else g.music({ style: 'orchestral', seed: 3 + litCount() }) }
  const lesson = (id: string, text: string, o?: any) => { if (s.seen[id]) return; s.seen[id] = true; g.hud.hint(text, o) }
  function begin() { s.started = true; goal(); g.hud.banner('Emberfall', 'Relight the three beacons'); g.speak('Maren', 'Three beacons, Wren. Any road you like. I will keep this one warm.') }
  const zones: [string, P2, number, string, string][] = [['mire', AT.mire, 36, 'The Drowned Chapel', 'Where the bells went under'], ['cinder', AT.cinder, 36, 'Cinderwood', 'Still warm after all these years'], ['ridge', AT.ridge, 32, 'Windscar Ridge', 'The high watch'], ['village', AT.village, 20, 'Emberfall', 'Nobody lives here now'], ['giant', AT.giant, 19, "The Giant's Rest", 'It fell looking at the sky'], ['meadow', [0, 22], 17, 'The Oathblade', 'Too heavy for anyone alive'], ['gate', [0, 68], 12, 'The Ashen Gate', 'Three fires open it']]
  const lockOn = (e?: any) => { hero.target = e; g.camera.lock(e); if (e) g.sfx('tick', { volume: 0.5 }) }
  const aimed = (r = 20) => { const y = g.input.yaw; return (g.near(hero, r, 'enemy') as any[]).filter((e) => e.alive && !(e.is('boss') && s.boss !== 'on')).map((e) => { const a = Math.atan2(e.pos.x - hero.pos.x, e.pos.z - hero.pos.z) - y; return { e, v: e.dist(hero) + Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) * 7 } }).sort((a, b) => a.v - b.v)[0]?.e }
  let reticle: any; g.frame(() => { const t = hero.target; if (t?.alive && !g.filming) { if (reticle?.t !== t) { reticle?.m.remove(); reticle = { t, m: g.hud.marker(t, { icon: 'crosshair', color: '#ffb35a', edge: false, height: t.is('boss') ? 1.2 : 0.5 }) } } } else if (reticle) { reticle.m.remove(); reticle = undefined } })
  const danger = () => (g.near(hero, 17, 'enemy') as any[]).filter((e) => e.brain?.level === 'alert').length

  g.update((dt) => {
    if (g.demo) return; if (!g.over && s.boss !== 'dead') s.clock += dt; const i = g.input
    if (hero.alive && !g.over && hero.steers !== false) {
      if (i.pressed('heavy') && s.ember >= 100 && !(hero.rooted > 0.25)) emberfall()
      if (i.pressed('inventory')) { if (s.flasks > 0 && hero.hp < hero.maxHp && !hero.data.sip) { s.flasks--; hero.data.sip = true; hero.play('drink', { upper: true, speed: 1.6 }); g.sfx('bubbles', { volume: 0.7 }); g.after(0.55, () => { hero.data.sip = false; if (hero.alive) { hero.heal(45 + 12 * (s.up.flask ?? 0)); g.fx('heal', hero) } }) } else if (!s.flasks) g.hud.toast('No flask left. Rest at a fire', { icon: 'round_bottom_flask', kind: 'warn' }) }
      if (i.pressed('view')) lockOn(hero.target ? undefined : aimed())
      if (hero.target && (!hero.target.alive || hero.dist(hero.target) > 26)) lockOn(hero.target.alive ? undefined : aimed(11))
      if (i.pressed('roll') && s.lit.mire && hero.stamina > 5) wake = 0.55
    }
    if (s.boss === 'on' && !g.filming) { const [ax, az] = AT.arena, d = Math.hypot(hero.pos.x - ax, hero.pos.z - az); if (d > 21.5) { hero.pos.x = ax + (hero.pos.x - ax) * 21.5 / d; hero.pos.z = az + (hero.pos.z - az) * 21.5 / d } }
    if (wake > 0) { wake -= dt; if ((wakeTick -= dt) <= 0) { wakeTick = 0.11; const p = hero.pos; trail.push({ x: p.x, y: p.y, z: p.z, t: 2.2 }); g.fx('fire', [p.x, p.y + 0.1, p.z], { seconds: 1.9, scale: 0.55, sfx: false, light: false }) } }
    for (let k = trail.length - 1; k >= 0; k--) if ((trail[k].t -= dt) <= 0) trail.splice(k, 1)
  })
  g.every(0.25, () => {
    if (g.demo || g.over) return; aura(); F.firelight(fires.filter((f) => f.on())); for (const t of trail) for (const e of g.all('enemy') as any[]) if (Math.hypot(e.pos.x - t.x, e.pos.z - t.z) < 1.5 && !e.afflicted('burn')) { if (e.data.shroud) F.strip(e, e.is('boss') ? 13 : 0); e.afflict('burn', { from: hero, seconds: 3, damage: 5 }) }
    if (!s.started || !hero.alive) return; hunt(); if (s.boss === 'no' && litCount() === 3 && hero.pos.z > 88 && inArena(hero.pos)) void meet()
    const z = zones.find(([, p, r]) => hero.dist(p) < r)?.[0] ?? ''; if (z !== area) { area = z; goal(); const d = zones.find((q) => q[0] === z); if (d && !s.seen['z' + z]) { s.seen['z' + z] = true; void g.hud.banner(d[3], d[4]) } }
    const n = danger(); g.music.mood(s.boss === 'on' ? 0.7 + 0.1 * G.phase : Math.min(1, 0.15 + n * 0.35)); const near = g.near(hero, 13, 'enemy')[0] as any
    if (near) lesson('hit', '[attack] strikes, three in a row. [view] keeps a foe in view'); if (n && s.seen.hit && s.kills >= 1) lesson('roll', '[roll] passes *through* a blow. [block] just in time *parries* it'); if (hero.hp < 55 && s.flasks) lesson('heal', '[inventory] drinks from your flask'); if (near?.data.shroud) lesson('ash', 'Grey *ash armour* turns your blade. Burn it off: *Emberfall*, or lure it into firelight')
  })
  g.frame(() => { for (const b of beams) b.tick(g.time); const k = 0.8 + Math.sin(g.time * 3) * 0.2; void k })
  g.every(0.4, () => { if (g.filming) return; for (const e of g.all('enemy') as any[]) e.object.visible = e.dist(hero) < 72 })
  ash.paint(); g.frame(() => { if (g.time < 1.5) ash.paint() }); g.after(1, () => { ash.paint(); g.state.$mats = [...ash.names].join() })

  // ---------------------------------------------------------------- the beginning
  if (g.demo) { ash.add(0, 22, 34); g.sky.set({ time: 17.9, weather: 'cloudy', haze: 0.75 } as any, 0.1); g.camera.follow([0, 9, 22], { mode: 'orbit', distance: 44, height: 5, pitch: 0.13, spin: 0.035, yaw: 0.4 } as any); beams.forEach((b) => { b.a = 0.7 }); hero.pos.set(3.5, g.groundAt(3.5, 9), 9); for (const [x, z] of [[-4, 12], [5, 14]]) { m.brazier.put({ pos: [x, z] }); flame(x, g.groundAt(x, z) + 1.35, z, 0.62, 1.7, 11) }; return }
  goal(); music(); g.sky.set(SKIES[litCount()] as any, 0.1); g.ambience('wind')
  if (!again) void (async () => {
    await g.cutscene(async () => {
      g.speak('Maren', 'Three beacons held back the long night. Then their own warden put them out.')
      await g.camera.shot([34, 26, -96], [16, 22, -70], [10, 8, 0], [0, 14, 30], 4.6)
      await g.camera.shot([-16, 9, 34], [-9, 7, 46], [0, 10, 79], [0, 11, 79], 3); g.speak('Maren', 'One ember is left. You carry it, Wren.')
      await g.camera.shot([3, 5, -109], [1.8, 4.3, -112.5], [0, 4, -117], [0, 3.9, -117], 3.2)
    }); lesson('move', '[move] to walk, [sprint] to run. Go to the *brazier* and press [interact]', { done: () => s.started })
  })()
}

game({
  title: 'Emberfall', tagline: 'Three dead beacons. One last ember.', look: 'cinematic', post: { saturation: 1.08, bloom: 0.75, exposure: 1.12 }, theme: { base: 'cinematic', accent: COL.ember, css: '.h-goal{font-size:19t!important;opacity:1!important}.h-goal b{color:#ffb35a!important}' },
  controls: { attack: true, heavy: { touch: 'big' }, roll: { touch: 'big' }, block: { touch: 'big' }, interact: { touch: 'big' }, sprint: { touch: 'stick' }, view: { label: 'Lock on', icon: 'crosshair', key: ['Tab', 'mouse1'], pad: 'r3' }, inventory: { label: 'Flask', icon: 'round_bottom_flask', key: 'Q', pad: 'up' } },
  menu: { options: { difficulty: { label: 'Difficulty', choices: ['Easy', 'Normal', 'Hard'], value: 'Normal' } }, howto: 'Relight three beacons in any order, then face the warden behind the Ashen Gate. Blows fill your ember: when it is full, [heavy] unleashes Emberfall. Grey ash armour yields only to fire: use Emberfall, or fight in the light of a fire you lit. Rest at fires to heal, refill flasks and spend cinders. Three stars: at least 8 lost sparks and no more than one fall.' },
  cast: { Maren: { voice: 'emma', pace: 0.92 }, Vaelgrim: { voice: 'onyx', as: 'giant', pace: 0.9 } }, music: { title: 'epic_rising_title' }, checkpoints: false,
  play,
})
