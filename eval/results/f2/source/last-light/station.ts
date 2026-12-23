import { THREE, type Character, type Entity, type Game } from 'geco'
import { LOOT, MAP, N, PAPERS, ROOM, TIPS } from './data'
import { listener, moth, still, type World } from './creatures'
import { models } from './models'
import { ending } from './dawn'

/** What Marit says in passing. Some of it she says twice, word for word, with the same breath in the same place. */
export const SAID = {
  wake: [['Marit', 'Vik? … Vik, if you’re awake, don’t shout.'], ['Marit', 'It’s Marit. I’m on the intercom. The power has been off for two days.'], ['Marit', 'There’s a torch by your bed. Find it.']],
  torch: [['Marit', 'There you are. I can see your light under the door.'], ['Marit', 'The generator shed is at the end of the south corridor. Walk. Don’t run.']],
  petra: [['Marit', 'That’s Petra. She has been standing there since Sunday. Just go round her.']],
  fuse: [['Marit', 'Jonas took the main fuse for the heater. Try the bunkroom, in the west corridor.']],
  stop: [['Marit', 'Stop. Stop moving. It’s in the corridor.'], ['Marit', 'It can’t see you. It can hear you. Get in the locker, or get down and stay down.']],
  gone: [['Marit', 'Good. It has gone by. Fit the fuse, Vik. I don’t like the dark.']],
  power: [['Marit', 'Oh. That’s light. Well done, Vik.'], ['Marit', 'The snowcat is in the yard. It needs its key, its battery, and fuel.'], ['Marit', 'The key is in Anders’s safe. The battery is on charge in the workshop. The fuel is in the garage.'], ['Marit', 'And Vik. The heating is coming back on. Don’t turn your back on Petra.']],
  gun: [['Marit', 'Anders left the bear gun in the mess. Take it. Please.']],
  still: [['Marit', 'They only move when there’s no light on them. Keep looking at them.']],
  yard: [['Marit', 'The yard door is dead. It shares a circuit with the greenhouse. Throw the breaker in there.']],
  moth: [['Marit', 'There’s one in there with the lamps. It likes the light. It isn’t fussy whose.']],
  breaker: [['Marit', 'Torch off. Now. Let it lose you.']],
  cold: [['Marit', 'There’s nothing in the cold store, Vik. Leave it.']],
  tag: [['Marit', 'You went in the cold store.'], ['Marit', 'She was cold for such a long time. I only borrowed her voice.']],
  out: [['Marit', 'The drill hall is across the yard. I’ve unlocked it for you.']],
  ready: [['Marit', 'It’s ready. You’re going to leave.'], ['Marit', 'I’m in the core lab, Vik. Open the door. Don’t leave me in the dark.']],
  near: [['Marit', 'I’m right here. The lever, by the door.']],
  valve: [['Marit', 'That smell. Vik, what are you doing?']],
  blaze: [['Marit', 'No. No, no, no. Too bright. Too bright.']],
  run1: [['Marit', 'There’s a torch by your bed. Find it.']], run2: [['Marit', 'Walk. Don’t run.']], run3: [['Marit', 'Vik? … Vik, if you’re awake, don’t shout.']],
}
const TAPE = 'Kvitholm field tape, twelfth of January. Vik, if this is you listening again: there’s a torch by your bed. Find it. And come and look at the northern lights, you idiot.'

export function station(g: Game) {
  const s = g.state
  Object.assign(s, { step: 'wake', torch: false, fuse: false, power: false, gun: false, key: false, battery: false, fuel: false, breaker: false, yard: false, fitted: 0, fitKey: false, fitBattery: false, fitFuel: false, truth: false, valve: false, burn: false, bottles: 0, flares: 0, cells: 0, read: 0, dead: {} as Record<string, boolean>, said: {} as Record<string, boolean> })
  const l = g.level(MAP, {
    style: 'outpost', wear: 0.62, night: true, seed: 3, blood: 0.12, rooms: {
      G: { theme: 'garage', sign: 'GARAGE' }, Y: 'snowyard', D: { theme: 'shaft', sign: 'DRILL HALL' }, K: { theme: 'wetlab', sign: 'CORE LAB' }, W: { theme: 'greenhouse', sign: 'GREENHOUSE' }, L: { theme: 'leader', sign: 'STATION LEADER' }, M: { theme: 'messhut', sign: 'MESS' },
      C: { theme: 'coldstore', sign: 'COLD STORE' }, B: { theme: 'bunkroom', sign: 'BUNKROOM' }, R: { theme: 'comms', sign: 'RADIO' }, I: { theme: 'infirmary', sign: 'INFIRMARY' }, T: { theme: 'coldshop', sign: 'WORKSHOP' }, P: { theme: 'genshed', sign: 'GENERATOR' }, S: { theme: 'stores', sign: 'DRY STORE' },
    },
  })
  const M = models(g), O = l.at(0, 0)
  const cell = (p: number[]) => new THREE.Vector3(O.x + p[0] * l.cell, p[2] ?? 0, O.z + p[1] * l.cell)
  /** A place for something small: on the table, bench or trolley that stands there, else on the floor. */
  const lay = (p: number[]) => {
    const at = cell([p[0], p[1]]); let y = 0
    for (const t of l.things) { if (t.top < 0.35 || t.top > 1.05 || t.size[0] * t.size[2] < 0.12 || /lamp|chair|stool|bed|bunk|bucket|drum|coats/.test(t.name)) continue
      const c = Math.cos(t.yaw), k = Math.sin(t.yaw), dx = at.x - t.pos.x, dz = at.z - t.pos.z, u = Math.abs(dx * c - dz * k), v = Math.abs(dx * k + dz * c); if (u < t.size[0] / 2 - 0.02 && v < t.size[2] / 2 - 0.02) y = Math.max(y, t.top) }
    at.y = y + 0.01; return at
  }
  /** The engine clears the wall for a device or a locker, but looks through walls when it does: hide the other rooms from it. */
  const at1 = <T,>(at: THREE.Vector3, make: (at: THREE.Vector3) => T): T => {
    const r = l.roomAt(at), away = l.things.filter((t) => t.here && t.room !== r); for (const t of away) t.here = false
    try { return make(at) } finally { for (const t of away) t.here = true }
  }
  const device = (kind: Parameters<Game['device']>[0], o: Parameters<Game['device']>[1]) => at1(o.at as THREE.Vector3, () => g.device(kind, o))
  const hide = (c: number[], look: 'locker' | 'closet' | 'crate') => at1(cell(c), (at) => g.hide({ at, look }))
  const room = (c: string) => l.roomAt(cell(ROOM[c]))!, R = Object.fromEntries(Object.keys(ROOM).map((k) => [k, room(k)])), hall = l.roomAt(cell([8, 18]))!
  const door = (c: number, r: number) => { const at = cell([c, r]); return l.doors.reduce((a, b) => (b.pos.distanceTo(at) < a.pos.distanceTo(at) ? b : a)) }
  const doors = { yard: door(10, 6), drill: door(15, 3), bolt: door(19, 6), lab: door(22, 3) }
  const lampsOf = (r: unknown) => l.lamps.filter((x: any) => x.room === (r as any).id && !x.backup)

  g.session.cell = cell; g.session.l = l
  // ── The yard as the title: the snowcat under the northern lights, one lamp on ──────────────────
  if (g.demo) {
    l.power = 0.75; g.ambience('blizzard', { volume: 0.7 }); const c = cell([10.2, 3])
    g.frame(() => { const a = g.time * 0.05; g.camera.look([c.x + 5.6 + Math.sin(a) * 0.9, 1.15, c.z + 4.1 + Math.cos(a) * 0.5], [c.x - 1.2, 2.35 + Math.sin(a * 1.3) * 0.12, c.z - 1.2], 58) }); return
  }

  const hero = g.character('real_engineer_m', { pos: cell([3.35, 22.35]), rot: Math.PI * 1.27, control: true, camera: 'first', speed: N.walk, sprint: N.sprint, hp: 100, name: 'Vik' })
  hero.sleeves({ sleeve: '#4a3a28', glove: '#26231f' })
  const flares: World['flares'] = []
  const w: World = { g, l, hero, flares, cell, foes: { stills: [], moths: [] }, lit: (at) => {
    if (s.burn && Math.hypot(at.x - cell([12, 7]).x, at.z - cell([12, 7]).z) < 5) return true
    if (l.power < 0.12) return false; const r = l.roomAt(at)
    return l.lamps.some((x) => !(x as any).backup && x.on && x.power > 0.05 && (x as any).room === r?.id && Math.hypot((x as any).pos.x - at.x, (x as any).pos.z - at.z) < 5.4)
  } }

  /** Something to use where the station already has a thing of its own. */
  const spot = (at: THREE.Vector3, tag = 'spot') => { const e = g.box({ pos: [at.x, 1.1, at.z], size: 0.05, body: 'none', tag }); e.visible = false; return e }

  g.session.w = w
  // ── Words from the intercom, one after the other ────────────────────────────────────────────────
  let line = 0
  /** Says it once. Whatever is newer cuts off what is older: she never talks about yesterday. */
  const tell = async (id: keyof typeof SAID, again = false) => {
    if (s.said[id] && !again || s.end) return; s.said[id] = true; const mine = ++line
    for (const [, t] of SAID[id]) { if (mine !== line || g.over || s.end) return; await g.say('Marit', t, { seconds: Math.max(2.6, t.length * 0.062), portrait: 'radio', live: true }); await g.wait(0.35) }
  }
  const hush = () => { line++ }

  /** A lesson that does not outstay its welcome. */
  const teach = (text: string, seconds = 9) => { const t0 = g.time; void g.hud.hint(text, { done: () => g.time - t0 > seconds }) }

  // ── Aims ───────────────────────────────────────────────────────────────────────────────────────
  const parts = () => [s.fitKey, s.fitBattery, s.fitFuel].filter(Boolean).length
  const missing = () => [!s.key && 'key', !s.battery && 'battery', !s.fuel && 'fuel'].filter(Boolean).join(' · ')
  const aim = () => {
    if (s.burn) return g.hud.goal('Get to the *snowcat*')
    if (!s.torch) return g.hud.goal('Find a *light*')
    if (!s.power) return g.hud.goal(s.fuse ? 'Put the *fuse* into the generator' : s.said.fuse ? 'Find the *fuse* in the bunkroom' : 'Restore the *power* in the generator shed')
    if (parts() === 3) return g.hud.goal('Drive away · or open the *core lab*')
    if (s.key && s.battery && s.fuel) return g.hud.goal('Get the *snowcat* running', () => `${parts()} / 3`)
    return g.hud.goal('Get the snowcat ready: *key*, *battery*, *fuel*', () => `${[s.key, s.battery, s.fuel].filter(Boolean).length} / 3`)
  }

  // ── Light ──────────────────────────────────────────────────────────────────────────────────────
  l.power = 0; 
  // With the power on, some lamps are dead for good: dark stretches where the torch counts.
  const dead = [...lampsOf(R.B), ...lampsOf(R.S), ...lampsOf(R.C).slice(1), ...lampsOf(hall).filter((x: any) => [[1, 13], [9, 7], [16, 14], [5, 18]].some(([c, r]) => Math.hypot(x.pos.x - cell([c, r]).x, x.pos.z - cell([c, r]).z) < 4))]
  const lamps = () => { for (const x of dead) x.on = false; for (const x of lampsOf(R.W)) x.on = !s.breaker; if (s.battery) for (const x of lampsOf(R.T)) x.on = false }
  const wobble = async (deep = 0.1, back = N.power, times = 5) => { for (let i = 0; i < times; i++) { l.power = i % 2 ? back : deep; g.sfx('electric_sparks', { volume: 0.25 }); await g.wait(g.range(0.05, 0.22)) } l.power = back }

  const lightUp = () => { w.torch = hero.torch({ battery: N.torch, power: 1.05, range: 30, dust: 0.7 }); hero.on('torch_empty', () => {
    if (s.cells > 0) { s.cells--; g.sfx('switch_click_small'); g.hud.toast('Changing the battery', { icon: 'battery' }); g.after(1.5, () => { if (!w.torch) return; w.torch.charge = 1; w.torch.toggle(true); g.sfx('switch_click_small');  }) }
    else g.hud.toast('The torch is dead. Find a battery, or a lit room.', { icon: 'battery', kind: 'bad' })
  }) }
  const lampbed = lay([1.75, 20.9])
  const glint = g.light({ pos: [lampbed.x, lampbed.y + 0.35, lampbed.z], color: '#ffb35c', power: 0.35, range: 2.6, flicker: 0.25 })
  g.pickup({ model: 'real_flashlight_big', pos: lampbed, r: 1.4, tag: 'torch', get: () => { s.torch = true; glint.remove(); lightUp(); hush(); tell('torch'); aim(); teach('[light] switches the torch. Its battery does not last.') } })

  // ── Small things to find ───────────────────────────────────────────────────────────────────────
  for (const p of LOOT.battery) g.pickup({ model: M.cell.copy(), pos: lay(p), tag: 'cell', r: 1.3, get: () => { if (w.torch && w.torch.charge < 0.12) { w.torch.charge = 1; w.torch.toggle(true) } else s.cells++; g.sfx('pickup'); g.hud.toast('Torch battery', { icon: 'battery', kind: 'good' }) } })
  for (const p of LOOT.bottle) g.pickup({ model: 'real_bottle_wine_2', pos: lay(p), tag: 'bottle', r: 1.3, get: () => { s.bottles++; g.sfx('glass_bottle_floor', { volume: 0.3, pitch: 1.3 }); if (s.bottles === 1) teach('[throw] throws a bottle. *It* will go where it breaks.') } })
  for (const p of LOOT.flare) g.pickup({ model: M.flare.copy(), pos: lay(p), tag: 'flare', r: 1.3, get: () => { s.flares++; g.sfx('pickup'); g.hud.toast('Flare', { icon: 'flame', kind: 'good' }); if (!s.said.flare) { s.said.flare = true; teach('[flare] throws a flare. Light holds the Still, and draws the Moth.') } } })
  for (const p of LOOT.medkit) g.pickup({ shape: 'medkit', pos: lay(p), tag: 'medkit' })
  for (const p of LOOT.ammo) g.pickup({ shape: 'ammo', amount: 2, pos: lay(p), tag: 'ammo' })
  for (const p of PAPERS) g.paper({ at: p.rot !== undefined ? cell(p.at!) : lay(p.at ?? [0, 0]), rot: p.rot, wall: p.rot !== undefined, title: p.title, text: p.text, by: p.by, date: p.date, look: p.look ?? 'note', stamp: p.stamp, stained: p.stained, tag: ['paper', 'paper_' + p.id], then: () => {
    s.read++; if (p.id === 'fuse' && !s.fuse) { tell('fuse'); aim(); teach('[map] shows the rooms you have seen.') }
    if (p.id === 'tag') { s.truth = true; hush(); g.sfx('digital_static'); w.foes.stills.forEach((x) => (x.data.met = true)); g.after(3.5, () => tell('tag')) }
    if (p.id === 'anders') { s.truth = true; if (parts() < 3) g.hud.toast('Not before the snowcat is ready.', { icon: 'flame' }) }
  } })

  // The tape in the leader's office: the real Marit, in January.
  const tapeAt = lay([5.0, 11.75])
  const tape = g.prop('real_tape_player', { pos: tapeAt, body: 'none', scale: 1.4, tag: 'tape' })
  g.use(tape, { label: 'Play the tape', once: true, r: 1.7, run: async () => { g.sfx('switch_click_small'); hush(); s.read++; g.noise(tape, 7); await g.say('Marit', TAPE, { seconds: 9, live: true, portrait: 'cassette_tape' }); g.sfx('switch_click_small') } })

  // ── Generator, fuse, the first visit ──────────────────────────────────────────────────────────
  const fuseAt = cell([4.2, 13.9]); fuseAt.y = 0.02; const stove = l.thing('stove_barrel', { room: R.B }); fuseAt.set(stove.front.x, 0.02, stove.front.z)
  g.pickup({ model: M.fuse.copy(), pos: fuseAt, scale: 1.25, r: 1.4, tag: 'fuse', get: () => { s.fuse = true; g.sfx('metal_drop_1', { volume: 0.4 }); g.hud.toast('Main fuse', { icon: 'fuse', kind: 'good' }); s.said.fuse = true; aim(); void firstVisit() } })
  const locker = hide([6.2, 14.95], 'locker'); locker.entity.addTag('locker')
  hide([3, 9.2], 'closet').entity.addTag('closet'); hide([13.8, 11], 'locker'); hide([15.8, 21.9], 'locker').entity.addTag('shedlocker'); hide([20.8, 14], 'locker'); hide([9.6, 22], 'crate')
  async function firstVisit() {
    if (s.said.visit) return; s.said.visit = true; hush()
    const it = listener(w, [1, 17.6]); g.brain(it, { kind: 'hunter', patrol: [cell([1, 14.5]), cell([1, 8.2]), cell([8, 7])], hunts: false, damage: 12, speed: 3.6, sight: 0.8, hearing: 1.2 })
    g.sfx('door_metal_1', { at: cell([1, 17.6]), range: 40 }); g.sfx('monster_growl_2', { at: it, range: 30 }); g.music.stinger('danger'); tell('stop'); g.hud.hint('[crouch] keeps you quiet. [interact] at a locker to hide.', { done: () => hero.crouching || !!hero.hiding })
    await g.until(() => !it.alive || it.dist(cell([8, 7])) < 2.5 || it.age > 26); await g.until(() => !it.alive || it.dist(hero) > 9 || it.age > 40)
    if (it.alive) it.remove(); w.foes.listener = undefined; tell('gone')
  }

  const generator = device('generator', { at: cell([12.4, 20.2]), tag: 'generator', hold: 1.6, label: 'Start the generator', needs: () => { if (!s.fuse) { tell('fuse'); aim(); return 'The main *fuse* is gone.' } return false }, run: () => { void powerOn() } })
  async function powerOn() {
    s.power = true; hush(); g.sfx('car_start', { at: generator, pitch: 0.6 }); g.noise(generator, 30); g.shake(0.25, generator.pos); await g.wait(0.9)
    lamps(); await wobble(0, 0.35, 7); g.tween(l, { power: N.power }, 2.5); hum(); g.sfx('power_up'); g.music.stinger('discovery'); await g.wait(1.4)
    tell('power'); wake(); aim(); await g.wait(5); g.sfx('monster_scream_2', { at: cell([3, 8]), range: 80 }); g.dread(0.5); await g.wait(9); tell('gun'); g.checkpoint('The lights are on')
  }
  let humming = false; const hum = () => { humming = true; g.sfx('generator_loop', { at: cell(ROOM.P), loop: true, range: 17, volume: 0.8 }) }
  const charger = M.charger.put({ pos: cell([13.6, 18.62]), rot: 0, body: 'none', tag: 'charger' })
  charger.pos.copy(cell([16.42, 20.1])); charger.yaw = -Math.PI / 2
  g.use(charger, { label: 'Charge the torch', hold: 3, r: 1.8, when: () => !!w.torch, needs: () => !s.power && 'No *power*.', run: () => { w.torch!.charge = 1; g.sfx('power_up', { at: charger, volume: 0.6 }) } })

  // ── Those who are there ────────────────────────────────────────────────────────────────────────
  // They come one step after the station itself: whoever was killed before a checkpoint is not made again on another day.
  let petra: Character | undefined, night: Character | undefined, lampfly: Character | undefined, crew: (Character | undefined)[] = [], there = false, awake = false
  const unless = (id: string, make: () => Character) => (s.dead[id] ? undefined : make())
  g.after(0.05, () => {
    petra = unless('petra', () => still(w, [1.25, 12.1], 4, { id: 'petra', yaw: 0 }))
    crew = ([[[6.7, 20.1], 2], [[9.7, 21.6], 6], [[7, 21.9], 8], [[12.6, 10.6], 3, { yaw: 2, range: 8 }], [[16, 9.4], 5, { range: 9 }]] as [number[], number, object?][]).map(([at, pose, o], i) => unless('crew' + i, () => still(w, at, pose, { ...o, id: 'crew' + i })))
    crew.slice(0, 3).forEach((e) => e?.addTag('shop')); for (const e of crew.slice(3)) if (e) e.visible = false
    lampfly = unless('lampfly', () => moth(w, s.breaker ? [18.4, 9] : [23, 8.5], { id: 'lampfly' })); night = unless('night', () => moth(w, [13.2, 4.4], { id: 'night', awake: s.yard }))
    there = true; if (s.power) wake(); if (s.burn) burn()
  })
  function wake() {
    awake = true
    // While the lights flickered, Petra left.
    if (petra?.alive) { petra.pos.copy(cell([8.8, 18])); petra.data.home.copy(petra.pos); petra.yaw = -Math.PI / 2; petra.data.awake = true; petra.rest = 'freeze_7' }
    for (const e of crew) if (e?.alive) { e.data.awake = true; e.visible = true }
    if (!w.foes.listener) prowl([6, 7])
  }
  /** Three bullets put it down. It gets up again somewhere else. */
  function prowl(at: number[]) {
    const it = listener(w, at); it.data.hunt()
    it.on('death', () => g.after(100, () => { if (s.burn || w.foes.listener) return; const far = [[6, 7], [1, 17.6], [16, 16]].sort((a, b) => hero.dist(cell(b)) - hero.dist(cell(a)))[0]; g.sfx('monster_scream_1', { at: cell(far), range: 90 }); prowl(far) }))
  }

  // ── The bear gun ───────────────────────────────────────────────────────────────────────────────
  const gunAt = lay([10.85, 11.15])
  g.pickup({ model: 'revolver_1', pos: gunAt, r: 1.4, scale: 1.2, tag: 'gun', get: () => { s.gun = true; arm(); g.sfx('revolver_cylinder_close'); g.hud.toast('The bear gun', { icon: 'revolver', kind: 'good' }); teach('[aim] and [fire]. Every shot is heard in the whole station.') } })
  function arm() {
    hero.arm({ kind: 'revolver', name: 'Bear gun', damage: N.gun.damage, ammo: 0, mag: 6, rate: 1.1, reload: 2.9, recoil: 3.2, spread: 0.02, push: 5 }); hero.gun!.loaded = N.gun.loaded
  }

  // ── Workshop: the battery, and the lights that go with it ─────────────────────────────────────
  const accuAt = lay([5.4, 22])
  const accuLamp = g.light({ pos: [accuAt.x + 0.25, accuAt.y + 0.5, accuAt.z], color: '#ffb35c', power: 0.4, range: 2.4 })
  g.pickup({ model: M.accu.copy(), pos: accuAt, r: 1.6, tag: 'accu', get: async () => {
    s.battery = true; accuLamp.remove(); g.hud.toast('Snowcat battery', { icon: 'battery', kind: 'good' }); g.sfx('metal_clang_2', { volume: 0.5 }); aim(); if (!s.power) return
    g.sfx('electric_shock_buzz', { at: accuAt }); await g.wait(0.7); for (const x of lampsOf(R.T)) x.on = false; g.sfx('power_switch_off', { at: accuAt }); tell('still')
  } })

  // ── The leader's safe, and the telephone ──────────────────────────────────────────────────────
  const phoneAt = lay([4.75, 10.7])
  const phone = M.phone.put({ pos: phoneAt, rot: 1.9, body: 'none', tag: 'phone' }); let ringing = false
  device('safe', { at: cell([5.9, 9.4]), code: '2410', tag: 'safe', run: (_, self) => {
    g.pickup({ shape: 'key', color: '#e0a04a', pos: self.shelf, r: 1.8, tag: 'key', get: () => { s.key = true; aim(); g.hud.toast('Snowcat key', { icon: 'key', kind: 'good' }); void ring() } })
  } })
  async function ring() {
    if (ringing) return; ringing = true; await g.wait(1.6); const L = w.foes.listener
    if (L?.alive && s.power) { if (L.dist(hero) > 16 || L.dist(hero) < 6) L.pos.copy(cell(hero.pos.z < cell([0, 13]).z ? [1, 17.6] : [9, 7])); L.data.hunt(false); g.after(38, () => { if (L.alive && !s.burn) L.data.hunt() }) }
    for (let i = 0; i < 9 && ringing && !g.over; i++) { g.sfx('phone_ring_classic', { at: phone, range: 40 }); g.noise(phone, 26); if (i === 1) g.hud.hint('The telephone! [interact] picks it up. Or hide.', { done: () => !ringing }); await g.wait(2.8) }
    ringing = false
  }
  g.use(phone, { label: 'Pick up', r: 1.7, when: () => ringing, run: async () => { ringing = false; g.sfx('switch_click_small'); await g.wait(0.6); g.speak(phone, 'Vik? … Vik, if you’re awake, don’t shout.', { voice: { voice: 'heart', as: 'radio', pace: 0.92 } }) } })

  // ── Radio ──────────────────────────────────────────────────────────────────────────────────────
  const radio = l.thing('radio_field', { room: R.R })
  g.use(radio, { label: 'Call the coast', hold: 1.2, once: true, r: 2.6, needs: () => !s.power && 'No *power*.', run: async () => {
    g.sfx('radio_tuning'); hush(); await g.wait(1.2)
    await g.say('Longyear Air', 'Kvitholm, this is Longyear Air. Good to hear a new voice.', { live: true, seconds: 4.5 })
    await g.say('Longyear Air', 'We spoke to your Doctor Solheim an hour ago. She says everybody is well.', { live: true, seconds: 5 })
    await g.say('Longyear Air', 'She asked us to send more people.', { live: true, seconds: 4 }); s.radio = true; g.sfx('digital_static'); await wobble(0.05)
  } })

  // ── Greenhouse breaker, yard door ─────────────────────────────────────────────────────────────
  doors.yard.lock('yard'); doors.drill.lock('drill'); doors.bolt.lock('bolt'); doors.lab.lock('sealed')
  const says = (d: { pos: THREE.Vector3 }, text: string, when: () => boolean, then?: () => void) => g.use(spot(d.pos), { label: 'Try the door', r: 1.7, when, needs: () => { then?.(); return text }, run: () => {} })
  says(doors.yard, 'The yard door has no *power*.', () => doors.yard.locked && !s.burn, () => { if (s.power) tell('yard') }); says(doors.drill, 'Locked. The bolt is *electric*.', () => doors.drill.locked && !s.burn); says(doors.lab, 'It opens with the *lever*.', () => doors.lab.locked && !s.burn)
  g.use(spot(doors.bolt.pos, 'bolt'), { label: 'Draw the bolt', hold: 0.8, r: 1.9, when: () => doors.bolt.locked, needs: (who) => who.pos.z > doors.bolt.pos.z && 'Bolted from the *other side*.', run: () => { doors.bolt.unlock(); doors.bolt.open(); g.sfx('door_lock') } })
  device('fusebox', { at: cell([26, 8.4]), tag: 'breaker', label: 'Throw the breaker', hold: 1, needs: () => !s.power && 'Dead. The *generator* comes first.', run: async () => {
    s.breaker = true; g.sfx('power_down'); for (const x of lampsOf(R.W)) x.on = false; doors.yard.unlock(); if (lampfly) lampfly.data.home = cell([18.4, 9]); tell('breaker'); g.music.stinger('danger'); g.hud.toast('The yard door has power', { icon: 'door', kind: 'good' })
  } })

  // ── Fuel, snowcat ─────────────────────────────────────────────────────────────────────────────
  const fuelAt = cell([4.1, 1.15]); fuelAt.y = 0.02
  g.pickup({ model: 'real_jerrycan_steel', pos: fuelAt, r: 1.5, tag: 'fuel', get: () => { s.fuel = true; aim(); g.sfx('metal_drop_2'); g.hud.toast('A full can of diesel', { icon: 'jerrycan', kind: 'good' }) } })
  g.light({ pos: [fuelAt.x, 0.9, fuelAt.z + 0.2], color: '#ffb35c', power: 0.35, range: 2.4 })
  const side = cell([10.2, 4.55, 1])
  g.use(spot(side, 'cab'), { label: 'Work on the snowcat', hold: 2, r: 2.6, when: () => parts() < 3,
    needs: () => !((s.key && !s.fitKey) || (s.battery && !s.fitBattery) || (s.fuel && !s.fitFuel)) && `Still missing: *${missing()}*.`,
    run: () => {
      const [k, name, snd] = s.battery && !s.fitBattery ? ['fitBattery', 'Battery fitted', 'metal_clang_3'] : s.fuel && !s.fitFuel ? ['fitFuel', 'Tank full', 'pour_liquid'] : ['fitKey', 'The key fits', 'switch_lever_1']
      s[k] = true; g.sfx(snd, { at: side }); g.hud.toast(name, { icon: 'check', kind: 'good' }); aim(); g.noise(side, 9)
      if (parts() === 3) { g.sfx('car_start', { at: side, pitch: 0.7 }); g.music.stinger('discovery'); tell('ready'); g.checkpoint('The snowcat is ready') }
    } })
  g.use(spot(side, 'drive'), { label: 'Drive away', hold: 1.4, r: 2.6, when: () => parts() === 3, run: () => leave(s.burn ? 'first' : 'headlights') })
  const run = () => ({ time: g.time, papers: s.read, of: PAPERS.length + 1 })
  function leave(id: 'first' | 'headlights') { if (s.end) return; s.end = id; g.hud.remove('burn'); hush(); hero.safe = 99; g.sfx('truck_engine_idle_loop', { loop: true }); g.flash('black', 1, 0.8); g.after(0.7, () => g.go('dawn', { id, ...run() })) }

  // ── Drill hall ─────────────────────────────────────────────────────────────────────────────────
  const hoist = l.thing('shaft_hoist', { room: R.D }), hole = new THREE.Vector3(hoist.pos.x, 0.4, hoist.pos.z)
  const breath = g.light({ pos: [hole.x, 0.2, hole.z], color: '#58ffb0', power: 0.5, range: 6 }); g.frame(() => { if (!s.burn) breath.power = 0.32 + 0.3 * Math.sin(g.time * 0.9) ** 2 })
  const song = g.sfx('singing_ice_lake', { at: hole, loop: true, range: 14, volume: 0.8 })
  M.cores.put({ pos: cell([17, 5.3]), rot: 0 }); M.cores.put({ pos: cell([25.2, 0.55]), rot: 0 }); M.cores.put({ pos: cell([7.2, 1.7]), rot: Math.PI / 2 })
  const marit = g.character('real_scientist_f', { pos: cell([25.45, 3.4]), rot: Math.PI / 2, tag: 'marit', name: 'Marit', hp: 0 }); marit.rest = 'freeze_4'
  device('lever', { at: cell([21.4, 4.4]), tag: 'lever', label: 'Open the core lab', hold: 2.2, when: () => !s.burn, run: () => { void company() } })
  device('valve', { at: cell([20.2, 0.6]), tag: 'valve', label: 'Open the drilling fluid', hold: 2, when: () => s.truth, needs: () => parts() < 3 && 'Not before the *snowcat* is ready.', run: () => {
    s.valve = true; hush(); tell('valve'); g.sfx('pour_liquid', { at: hole }); g.hud.goal('Drop a *light* down the borehole'); g.fx('drip', hole)
  } })
  g.use(spot(cell([18.5, 3.35]), 'hole'), { label: 'Drop a flare', hold: 0.8, r: 2.2, when: () => s.valve && !s.burn, run: () => { void fire() } })
  async function company() {
    s.end = 'company'; hush(); hero.safe = 99; const face = marit.pos.clone().setY(1.22)
    for (const e of [...w.foes.stills, ...w.foes.moths, w.foes.listener]) e?.remove()
    doors.lab.unlock(); doors.lab.auto = false; doors.lab.open(); g.sfx('door_metal_2', { at: doors.lab }); song.stop(2); g.music(null, { fade: 1 }); w.torch?.toggle(false); await g.wait(1)
    await g.cutscene(async () => {
      await g.camera.shot(cell([22.75, 3.05, 1.62]), cell([23.6, 3.2, 1.6]), face, face, 5)
      g.sfx('power_down_huge'); l.power = 0.1; await g.wait(0.2)
      const turn = g.after(2.6, () => { marit.yaw = -Math.PI / 2; marit.rest = 'freeze_1'; g.sfx('ice_crack_2'); g.shake(0.12); void g.say('Marit', 'Thank you. Thank you. Thank you.', { seconds: 4.4, voice: { voice: 'heart', pace: 0.86 } }) })
      await g.camera.shot(cell([23.6, 3.2, 1.6]), cell([24.62, 3.34, 1.42]), face, face, 7); turn.cancel()
    })
    l.power = 0; g.sfx('gasp'); g.camera.look(cell([24.62, 3.34, 1.42]), face, 50)
    ending(g, 'company', 'At noon the sun came up over Kvitholm. A plane landed. Two people waved to it from the door, side by side, at exactly the same time.', 'bleak', run())
  }

  // ── The fire, and eighty seconds ───────────────────────────────────────────────────────────────
  async function fire() {
    s.burn = true; hush(); g.sfx('fuse_burn_loop', { at: hole }); await g.wait(1.1); doors.bolt.unlock(); doors.bolt.open(); blaze(); g.fx('explosion', hole, { scale: 1.6 }); g.shake(0.9); g.sfx('monster_scream_3', { volume: 1.2 }); g.flash('white', 0.7, 0.4); tell('blaze')
    g.checkpoint('The fire'); burn()
  }
  let blazed = false, booms: { cancel(): void } | undefined
  /** What burns: the borehole, the way back to the yard, and a piece of roof in the north corridor. */
  function blaze() {
    if (blazed) return; blazed = true; doors.drill.lock('sealed'); song.stop(1); breath.color.set('#ff8a3c'); breath.power = 6; breath.range = 15; breath.flicker = 0.6
    g.fx('bonfire', hole, { scale: 2.2 }); g.fx('fire', cell([15.6, 3]), { scale: 1.6 }); g.fx('fire', cell([15.8, 2.2]), { scale: 1.1 })
    const block = cell([12, 7]); for (const [dz, r, k] of [[-0.75, 0.3, 1.1], [0.7, 2.6, 1.15], [0, 4.4, 0.9]]) M.beam.put({ pos: [block.x + dz * 0.3, 0, block.z + dz], rot: r, scale: k, body: 'none' }); g.box({ pos: [block.x, 1.3, block.z], size: [1.5, 2.6, 4.4], body: 'static' }).visible = false
    g.fx('fire', [block.x, 0.3, block.z - 0.7], { scale: 1.2 }); g.fx('fire', [block.x, 0.3, block.z + 0.8], { scale: 1 }); g.light({ pos: [block.x, 1.3, block.z], color: '#ff8a3c', power: 1.6, range: 7, flicker: 0.6 })
  }
  function burn() {
    aim(); g.tween(l, { power: 0 }, 2.2); g.after(2, () => g.sfx('power_down_huge')); g.sfx('klaxon', { loop: true, volume: 0.25 }); g.music.mood(1)
    g.hud.timer('burn', { from: N.fire, warn: 20, icon: 'flame', done: () => { void last() } })
    if (night) night.data.awake = true; if (petra?.alive) { petra.pos.copy(cell([6, 18])); petra.data.home.copy(petra.pos) } const last5 = crew[4]; if (last5?.alive) { last5.pos.copy(cell([16, 15.5])); last5.data.home.copy(last5.pos) }
    if (!booms) for (const [c, r, p] of [[1, 12.2, 3], [2.6, 7, 5], [11.4, 18, 10]]) still(w, [c, r], p, { awake: true, range: 9 })
    if (w.foes.listener?.alive) w.foes.listener.pos.copy(cell([3, 18])); else prowl([3, 18])
    let i = 0; booms?.cancel(); booms = g.every(9, () => { if (!s.burn || s.end || !hero.alive) return; g.shake(0.35); g.sfx('explosion_distant'); g.fx('dust', hero.pos.clone().setY(2.4), { scale: 1.6 }); const k = (['run1', 'run2', 'run3'] as const)[i++ % 3]; if (i % 2) tell(k, true) })
  }
  async function last() {
    if (s.end) return; s.end = 'last'; hush(); hero.safe = 99; g.hud.remove('burn'); g.shake(1); g.sfx('explosion_big_1'); g.flash('white', 1, 2.5); g.fx('explosion_huge', hero.pos.clone().add(hero.forward.multiplyScalar(5))); await g.wait(1.6)
    ending(g, 'last', 'They saw it from the coast, ninety kilometres away, an hour before the sun: one light on the ice, very bright, and then none.', 'calm', run())
  }

  // ── On the screen ──────────────────────────────────────────────────────────────────────────────
  g.hud.bar('health', hero)
  /** Counted from the moment one has the first of them. */
  const COUNT = { cells: ['battery', undefined], bottles: ['bottle', undefined], flares: ['flame', '#ffb35c'] } as const, shown = new Set<string>()
  const counts = () => { for (const k of ['cells', 'bottles', 'flares'] as const) if (s[k] > 0 && !shown.has(k)) { shown.add(k); g.hud.count(k, { value: () => s[k], icon: COUNT[k][0], color: COUNT[k][1] }) } }

  // ── Where one is: air, sound, first meetings ──────────────────────────────────────────────────
  let place = '', fear = 0
  const enter = (k: string) => {
    if (k === 'Y') g.ambience('blizzard'); else if (k === 'D') g.ambience('horror_eerie_bass', { volume: 0.8 }); else g.ambience(s.power ? ['wind', 'fluorescent_hum'] : ['wind', 'horror_drone_rumble'], { volume: 0.55 })
    if (!s.power || s.burn) return
    if (k === 'W' && !s.breaker) tell('moth')
    if (k === 'Y') { if (!s.yard) { s.yard = true; doors.drill.unlock(); tell('out'); if (night) night.data.awake = true; g.checkpoint('The yard') } }
    if (k === 'D' && !s.truth) tell('near')
  }
  g.every(0.25, () => {
    const r = l.roomAt(hero.pos), k = Object.keys(R).find((x) => R[x] === r) ?? 'H'; if (k !== place) { place = k; enter(k) }
    if (s.torch && !s.power && petra && hero.dist(petra) < 6.5 && w.torch?.on && hero.sees(petra, 8, 1)) tell('petra')
    if (s.power && !s.truth && !s.said.cold && (hero.dist(cell([10, 13.4])) < 2.2)) tell('cold')
  })
  g.update((dt) => {
    const i = g.input; counts()
    for (let k = flares.length - 1; k >= 0; k--) { if (!flares[k].e.alive || flares[k].e.age > N.flare) flares.splice(k, 1); else flares[k].at.copy(flares[k].e.pos) }
    if (!hero.hiding && hero.alive && !g.over) {
      // Noise without a name: credited to whoever threw it, it would lead the Listener straight back.
      if (i.pressed('throw')) { if (s.bottles > 0) { s.bottles--; g.toss(hero, { look: 'bottle', noise: 0.1, land: (at) => { g.noise(at, 20) } }) } else g.sfx('empty', { volume: 0.4 }) }
      if (i.pressed('flare')) { if (s.flares > 0) { s.flares--; const e = g.toss(hero, { look: 'flare', seconds: N.flare, speed: 10, noise: 0.1, land: (at) => { g.noise(at, 7) } }); flares.push({ e, at: e.pos.clone() }) } else g.sfx('empty', { volume: 0.4 }) }
    }
    g.inputs.button('throw', { show: s.bottles > 0, count: s.bottles }); g.inputs.button('flare', { show: s.flares > 0, count: s.flares })
    // Fear: how near it is, who is coming, and the dark itself.
    let f = 0; const L = w.foes.listener; if (L?.alive) f = Math.max(f, 0.85 - hero.dist(L) / 13)
    for (const m of w.foes.moths) if (m.alive && m.data.awake) f = Math.max(f, (m.data.mood === 'hunt' ? 1 : 0.55) - hero.dist(m) / 16)
    for (const e of w.foes.stills) if (e.alive && !e.data.held) f = Math.max(f, 0.95 - hero.dist(e) / 9)
    const dark = s.torch && !w.lit(hero.pos) && !(w.torch?.on && w.torch.charge > 0); if (dark) f = Math.max(f, 0.22); if (s.burn) f = Math.max(f, 0.4)
    fear += (Math.max(0, Math.min(1, f)) - fear) * Math.min(1, dt * 1.6)
    if (g.clock.tick % 6 === 0) { g.dread(fear * 0.8); g.music.mood(s.burn ? 1 : Math.min(1, fear * 1.15)) }
  })
  g.on('hunt', (what: string, it: Entity) => { if (what === 'sign') g.sfx('monster_growl_3', { at: it, range: 60 }) })

  // ── After a fall, or another day ──────────────────────────────────────────────────────────────
  g.on('resume', () => {
    if (s.torch && !w.torch) { lightUp(); glint.remove() }
    if (s.gun && !hero.guns.length) arm()
    if (s.power) { lamps(); l.power = N.power; if (!humming) hum(); if (there && !awake) wake(); else if (there && !w.foes.listener) prowl([6, 7]) }
    if (s.breaker) doors.yard.unlock(); if (s.yard) { doors.drill.unlock(); if (night) night.data.awake = true }
    if (s.burn) { doors.bolt.unlock(); blaze(); if (there) burn() }
    place = ''; aim()
  })
  hero.on('death', (i: { from?: Entity } | undefined) => {
    hush(); g.hud.remove('burn'); const by = i?.from, tip = by?.is('listener') ? TIPS.listener : by?.is('moth') ? TIPS.moth : by?.is('still') ? TIPS.still : g.lastTip ?? 'Go slowly, and save the battery for the dark.'
    g.lose({ title: 'The light went out', tip })
  })
  hero.on('found', () => { g.lastTip = 'It heard you breathe. Hold your breath with the run button while it stands outside.' })

  // ── Waking ─────────────────────────────────────────────────────────────────────────────────────
  s.of = PAPERS.length + 1; g.ambience(['wind', 'horror_drone_rumble'], { volume: 0.55 }); g.music.mood(0.1)
  g.flash('black', 1, 3.2); g.sfx('breath_heavy_loop', { volume: 0.5 }); g.after(4, () => g.audio && g.sfx('gasp', { volume: 0.4 }))
  g.after(2.2, () => { if (!s.torch) tell('wake'); aim() })
}
