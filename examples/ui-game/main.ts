// Magpies: a whole small game around the interface. One to four birds, a yard full of shiny things, a cat, forty seconds.
import { game, clamp, THREE, type Game, type Player } from 'geco'

const BIRDS = {
  magpie: { label: 'Magpie', text: 'Born thief', body: '#22262f', belly: '#f7f4ec', beak: '#3a3a40', speed: 1, grip: 0.6 },
  robin: { label: 'Robin', text: 'Small and quick', body: '#7a5a40', belly: '#e8643c', beak: '#5a4630', speed: 1.15, grip: 0.35 },
  parrot: { label: 'Parrot', text: 'Never lets go', body: '#2fa35b', belly: '#f5c93a', beak: '#f0a030', speed: 0.92, grip: 0.95 },
  gull: { label: 'Gull', text: 'Strong wings', body: '#dfe5ea', belly: '#ffffff', beak: '#f2b32c', speed: 1.05, grip: 0.5 },
}
type Bird = keyof typeof BIRDS
const YARD = 13, noise = (g: Game, name: string, at: any) => (g as any).sfx?.(name, { at })

function bird(kind: Bird) {
  const b = BIRDS[kind], o = new THREE.Group(), ball = new THREE.SphereGeometry(1, 24, 18), put = (geo: THREE.BufferGeometry, color: string, p: number[], s: number[], r = 0) => { const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, roughness: 0.7 })); m.position.set(p[0], p[1], p[2]); m.scale.set(s[0], s[1], s[2]); m.rotation.x = r; m.castShadow = true; o.add(m); return m }
  put(ball, b.body, [0, 0.62, 0], [0.42, 0.42, 0.52]); put(ball, b.belly, [0, 0.55, 0.12], [0.35, 0.36, 0.44]); put(ball, b.body, [0, 1.12, 0.22], [0.3, 0.3, 0.3]); put(new THREE.ConeGeometry(0.1, 0.34, 12), b.beak, [0, 1.08, 0.62], [1, 1, 1], Math.PI / 2)
  for (const x of [-0.14, 0.14]) { put(ball, '#ffffff', [x, 1.2, 0.44], [0.08, 0.09, 0.05]); put(ball, '#15151a', [x, 1.2, 0.485], [0.045, 0.055, 0.03]) }
  for (const x of [-1, 1]) { const w = put(ball, b.body, [x * 0.42, 0.68, -0.05], [0.09, 0.27, 0.42]); w.name = 'wing'; w.userData.side = x; put(new THREE.CylinderGeometry(0.025, 0.025, 0.3, 6), b.beak, [x * 0.15, 0.14, 0.05], [1, 1, 1]) }
  put(new THREE.BoxGeometry(0.3, 0.06, 0.6), b.body, [0, 0.62, -0.68], [1, 1, 1], 0.25); return o
}

game({
  title: 'Magpies', tagline: 'Everything shiny is yours', look: 'storybook', theme: 'craft', controls: { dash: { pad: 'a', key: ['Space', 'ShiftRight'], label: 'Swoop', icon: 'feather', touch: 'big' } }, players: { min: 1, max: 4, bots: true },
  menu: {
    picks: { bird: { label: 'Choose your bird', items: Object.entries(BIRDS).map(([id, b]) => ({ id, label: b.label, text: b.text, model: () => bird(id as Bird), stats: { Speed: b.speed - 0.3, Grip: b.grip } })) } },
    options: { cat: { label: 'The cat', choices: ['Asleep', 'Awake', 'Hungry'], value: 'Awake' } },
    howto: ['Carry the most *shiny things* when the clock runs out.', 'Press [dash] to swoop. The cat makes you drop half of what you hold.'],
  },
  play(g) {
    yard(g)
    const birds = g.players.map((p, i) => join(g, p, i))
    g.camera.follow(birds, { mode: 'group', pitch: 0.85, distance: 17, zoom: g.ui.tall ? [26, 42] : [15, 24] })
    for (let i = 0; i < 14; i++) shiny(g)
    g.every(0.7, () => { if (g.count('shiny') < 22) shiny(g) })
    if (g.option('cat') !== 'Asleep') cat(g, g.option('cat') === 'Hungry' ? 5.6 : 4.4)
    g.hud.timer('time', { from: 40, icon: 'clock', done: () => finish(g) }); g.hud.banner('Go!', 'Grab what glitters')
  },
})

function yard(g: Game) {
  g.sky({ time: 15.5 }); g.plane({ size: [120, 0, 120], mat: '#7fae4c' }); g.cylinder({ pos: [0, 0.01, 0], r: YARD + 1.5, h: 0.04, mat: '#98bf5c', body: 'none' })
  for (let i = 0; i < 44; i++) { const a = i / 44 * 6.283, r = YARD + 1.7; g.box({ pos: [Math.cos(a) * r, 0.6, Math.sin(a) * r], size: [1.5, 1.2, 0.16], mat: i % 2 ? '#f0e2c4' : '#e6d4b0', rot: -a + Math.PI / 2 }) }
  for (let i = 0; i < 60; i++) { const a = g.range(0, 6.28), r = g.range(YARD + 5, 48), s = g.range(0.9, 1.9), x = Math.cos(a) * r, z = Math.sin(a) * r; g.cylinder({ pos: [x, 0.8 * s, z], r: 0.2 * s, h: 1.6 * s, mat: '#6e4c33', body: 'none' }); g.ball({ pos: [x, 2.5 * s, z], r: 1.35 * s, mat: g.pick(['#5d9440', '#79a94a', '#d9983c']), body: 'none' }) }
}

function join(g: Game, p: Player, i: number) {
  const kind = p.data.bird as Bird, stats = BIRDS[kind], a = i / g.players.length * 6.283, model = bird(kind); let rest = 0, rush = 0
  model.add(new THREE.Mesh(new THREE.RingGeometry(0.62, 0.8, 32).rotateX(-Math.PI / 2).translate(0, 0.05, 0), new THREE.MeshBasicMaterial({ color: p.color })))
  const e = g.add(model, { pos: [Math.cos(a) * 6, 0, Math.sin(a) * 6], tag: 'bird', name: p.name, data: { p }, update(dt) {
    if (g.over) return
    if (p.input.pressed('dash') && rest <= 0) { rush = 0.28; rest = 1.4; noise(g, 'whoosh', e) }
    rest -= dt; rush -= dt; const v = e.vel, want = p.input.dir, top = 6.2 * stats.speed * (rush > 0 ? 2.5 : 1), k = 1 - Math.exp(-(rush > 0 ? 20 : 7) * dt); v.x += (want.x * top - v.x) * k; v.z += (want.z * top - v.z) * k
    if (want.lengthSq() > 0.01) e.face([e.pos.x + v.x, 0, e.pos.z + v.z], 12, dt)
    const far = Math.hypot(e.pos.x, e.pos.z); if (far > YARD) { e.pos.x *= YARD / far; e.pos.z *= YARD / far }
    for (const s of g.near(e, 1.1, 'shiny')) { s.remove(); p.score++; noise(g, 'coin', e); g.hud.popup(e, '+1', { color: p.color }) }
  } })
  Object.assign(e, { tall: 1.4 }); p.entity = e; p.score = 0; p.hud.count('shiny', { value: () => p.score, icon: 'gem', color: p.color, label: p.name, at: 'top-left' })
  if (p.bot) { let goal: any; p.think = () => { if (!goal?.alive || g.chance(0.01)) goal = g.pick(g.near(e, 9, 'shiny').slice(0, 3).concat(g.all('shiny').slice(0, 1))) ; const c = g.find('cat'), away = c && c.dist(e) < 3.2; p.input.set({ dir: away ? e.dirTo(c).multiplyScalar(-1) : goal ? e.dirTo(goal).multiplyScalar(0.86) : null, press: away && g.chance(0.05) ? ['dash'] : [] }) } }
  g.frame(() => { const beat = Math.sin(g.time * (rush > 0 ? 40 : 16)) * clamp(e.vel.length() / 6), hop = Math.abs(Math.sin(g.time * 9 + i)) * clamp(e.vel.length() / 8); for (const c of model.children) if (c.name === 'wing') c.rotation.z = c.userData.side * (0.25 + (rush > 0 ? 1 : 0.35) * (beat + 1) * 0.6); model.position.y = hop * 0.35 })
  return e
}

function shiny(g: Game, at?: [number, number]) {
  const a = g.range(0, 6.28), r = Math.sqrt(g.range(0, 1)) * (YARD - 1), [x, z] = at ?? [Math.cos(a) * r, Math.sin(a) * r], s = g.ring({ pos: [x, 0.5, z], r: 0.24, h: 0.07, mat: { color: g.pick(['#ffd23f', '#ffd23f', '#cfe6ff', '#ff9ac0']), metal: 1, rough: 0.2 }, tag: 'shiny', body: 'none' })
  s.update = () => { s.yaw = g.time * 2.4 + a; s.pos.y = 0.5 + Math.sin(g.time * 3 + a) * 0.1 }
}

function cat(g: Game, speed: number) {
  const o = new THREE.Group(), m = (geo: THREE.BufferGeometry, c: string, p: number[], s: number[]) => { const x = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: c, roughness: 0.8 })); x.position.set(p[0], p[1], p[2]); x.scale.set(s[0], s[1], s[2]); x.castShadow = true; o.add(x) }, ball = new THREE.SphereGeometry(1, 22, 16), ear = new THREE.ConeGeometry(0.16, 0.3, 4)
  m(ball, '#e0913d', [0, 0.72, 0], [0.5, 0.5, 0.95]); m(ball, '#e0913d', [0, 1.2, 0.85], [0.48, 0.44, 0.42]); for (const x of [-0.27, 0.27]) { m(ear, '#e0913d', [x, 1.68, 0.8], [1, 1, 1]); m(ball, '#f8f2a0', [x * 0.62, 1.28, 1.22], [0.09, 0.1, 0.05]); m(ball, '#1a1a1a', [x * 0.62, 1.28, 1.265], [0.035, 0.08, 0.03]); for (const z of [-0.5, 0.5]) m(new THREE.CapsuleGeometry(0.12, 0.4, 4, 10), '#c97c2f', [x, 0.3, z], [1, 1, 1]) } m(new THREE.CapsuleGeometry(0.1, 0.9, 4, 10), '#c97c2f', [0, 1.15, -1.0], [1, 1, 1])
  let prey: any, nap = 3
  const e = g.add(o, { pos: [0, 0, -9], tag: 'cat', update(dt) {
    if (g.over || (nap -= dt) > 0) { e.vel.multiplyScalar(0.9); return }
    if (!prey || g.chance(0.006)) prey = g.pick(g.all('bird')); e.face(prey, 5, dt); e.vel.copy(e.forward).multiplyScalar(speed)
    if (e.dist(prey) < 1.3) { const p = prey.data.p as Player, drop = Math.min(5, Math.floor(p.score * 0.5 * (1.3 - BIRDS[p.data.bird as Bird].grip * 0.5))); p.score -= drop; for (let i = 0; i < drop; i++) shiny(g, [clamp(prey.pos.x + g.range(-2.5, 2.5), -9, 9), clamp(prey.pos.z + g.range(-2.5, 2.5), -9, 9)]); prey.vel.copy(e.forward).multiplyScalar(22); g.hud.popup(prey, drop ? `-${drop}` : 'Eek!', { color: '#ff5a4a', crit: true }); noise(g, 'growl', e); g.camera.shake(0.3); nap = 1.6; prey = null }
  } }); Object.assign(e, { tall: 1.6 }); g.hud.marker(e, { icon: 'cat', color: '#e0713d', edge: false })
}

function finish(g: Game) {
  const best = [...g.players].sort((a, b) => b.score - a.score), result = { title: `${best[0].name} wins!`, scores: best }
  if (best[0].bot) g.lose(result); else g.win(g.players.filter((p) => !p.bot).length > 1 ? result : { ...result, title: 'Finest thief!' })
}
