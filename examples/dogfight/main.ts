// Kingfisher Mail: a seaplane base, islands, sky pirates in propeller planes and the airship they come from.
import { flightControls, fbm, game, type Game } from 'geco'

const ISLES = [[0, 0, 120, 34], [260, 190, 95, 62], [-280, 240, 130, 78], [120, 470, 150, 54], [-160, -280, 110, 46], [340, -160, 80, 70], [-430, -40, 90, 40]]
const land = (x: number, z: number) => { let h = -14; for (const [cx, cz, r, top] of ISLES) { const d = Math.hypot(x - cx, z - cz) / r; if (d < 1.5) h = Math.max(h, -14 + (top + 14) * Math.max(0, 1 - d * d * 0.62) ** 1.7 * (0.72 + 0.6 * fbm(x * 0.016 + cx, z * 0.016, 4))) } return h }

/** The pirates' airship: a hundred metres of patched canvas, a gondola, four engines on outriggers. */
const airship = (g: Game) => g.model((m) => {
  const bag = [[-52, 3, 3], [-42, 14, 14], [-20, 24, 24], [8, 26, 26], [34, 18, 18], [50, 5, 5]]
  m.paint('#a8432f', 'cloth'); m.loft(bag, { square: 2, cap: [1, 3], sides: 40 }); m.paint('#e8d9b0', 'cloth'); for (const [a, b] of [[0.2, 0.26], [0.5, 0.56], [0.76, 0.8]]) m.loft(bag, { square: 2, part: [a, b], grow: 0.12, sides: 40 })
  m.paint('#5b3b22', 'wood'); for (const t of [0.02, 0.27, 0.48, 0.73]) m.loft(bag, { square: 2, arc: [t, t + 0.012], grow: 0.25, sides: 40 })
  for (const a of [0, 1, 2, 3]) { m.paint('#7c2f22', 'cloth'); m.wing(15, 13, 7, { sweep: 5, thick: 1 }).at(3, 0, -41).turn(0, 0, a * Math.PI / 2 + Math.PI / 4) }
  m.paint('#6b4526', 'wood'); m.loft([[-18, 5, 4], [-8, 7, 5.4], [12, 6, 5], [20, 2, 3, 0.6]], { square: 4, belly: 2.4, cap: [0, 1] }).at(0, -16.4); m.paint('#d9b36a', 'gold'); m.loft([[-18, 5, 4], [-8, 7, 5.4], [12, 6, 5], [20, 2, 3, 0.6]], { square: 4, belly: 2.4, arc: [0.99, 1.0], grow: 0.1 }).at(0, -16.4)
  m.paint('lamp'); m.both(() => m.row(8, 3, () => m.box(0.1, 1.1, 1.2, 0), 'z').at(3.4, -15.6, 0)); m.paint('#3b2b20', 'wood'); m.both(() => { m.pipe([[2.4, -14, 8], [3.6, -11, 8]], 0.16); m.pipe([[2.4, -14, -8], [3.6, -10.6, -8]], 0.16); for (const z of [18, -18]) { m.paint('#4a4d52', 'metal'); m.pipe([[8, -8, z], [16, -9, z]], 0.4); m.loft([[-3.4, 1.4, 1.4], [0, 2.8, 2.8], [3, 2.2, 2.2]], { square: 2, cap: 0.3 }).at(17, -9, z); m.paint('#caa25a', 'wood'); m.around(3, 0, () => m.box(0.5, 3.4, 0.16).at(0, 1.8, 0)).turn(Math.PI / 2).at(17, -9, z + 3.6) } })
}, { fade: 0.35 })

game({
  title: 'Kingfisher Mail', tagline: 'The post goes through. Whoever is in the way.', look: 'storybook',
  controls: flightControls('plane', { order: true, missile: false }),
  menu: { options: { difficulty: ['Easy', 'Normal', 'Hard'] }, howto: 'Fly where you look. Aim at the ring ahead of a plane, not at the plane. *Hard turn* swings the nose round, *Roll* throws off whoever sits behind you.' },
  cast: { Tower: { voice: 'george', as: 'radio' }, Wren: { voice: 'nova', as: 'radio' } },
  play(g) {
    g.world({ biome: 'island', size: 700, height: land, time: 'golden', weather: 'fair', landmarks: false, trees: 0.7, paths: false })
    g.music({ style: 'orchestral' })
    const s = g.state; s.sacks = 0
    const me = g.vehicle('plane', { style: 'prop', control: true, pos: [-30, 95, -330], rot: 0.1, team: 'mail', hp: 120, color: '#1fa3a8', accent: '#ffd23f', number: 7, driver: 'ace', arms: ['cannon', { kind: 'rocket', ammo: 8, refill: 5 }] })
    const wren = g.vehicle('plane', { style: 'prop', pos: [-8, 98, -350], rot: 0.1, team: 'mail', name: 'Wren', brain: 'wingman', color: '#f2efe4', accent: '#1fa3a8', number: 3, driver: 'fox' })
    const pirate = (i: number, ace = false) => { const a = g.range(-0.8, 0.8), far = g.range(380, 470); return g.vehicle('plane', { style: 'prop', name: ace ? 'Red Marrow' : 'Pirate', pos: [me.pos.x + Math.sin(a) * far + i * 20, g.range(100, 150), me.pos.z + Math.cos(a) * far], rot: Math.PI + a, team: 'enemy', tag: 'enemy', hp: ace ? 110 : 38, speed: ace ? 56 : 48, brain: { kind: 'fighter', damage: ace ? 7 : 4.5 }, color: ace ? '#b01c22' : '#54323a', accent: ace ? '#111' : '#e8573f', driver: ace ? 'skull' : 'bear', seed: i }) }
    const say = (w: string, x: string) => g.speak(w, x), left = () => g.count('enemy')

    // The mail: rings of light over the islands, to be flown through.
    const drop = (i: number) => new Promise<void>((done) => { const [x, z, , top] = ISLES[i], y = top + 34, ring = g.model((m) => { m.paint('#ffd23f', 'glow'); m.ring(9, 0.5).turn(Math.PI / 2) }).put({ pos: [x, y, z], body: 'none' }), mark = g.hud.marker(ring, { icon: 'envelope', label: 'Drop', distance: true, height: 0 }), stop = g.update(() => { ring.yaw += 0.02; if (me.center.distanceTo(ring.pos) < 13) { stop(); mark.remove(); g.fx('levelup', ring.pos, { scale: 4 }); g.sfx('checkpoint'); ring.remove(); s.sacks++; me.nitro = 1; done() } }) })
    const run = async () => {
      say('Tower', 'Good evening, Seven. Three sacks for the outer islands, and the sky looks clean.'); g.hud.goal('Fly the *mail*', () => `${s.sacks} / 3`); await drop(0); await drop(1)
      say('Wren', 'Bandits! Two of them, coming down from the sun.'); g.hud.goal('Chase off the *pirates*', () => left()); for (let i = 0; i < 2; i++) pirate(i); await g.until(() => !left()); me.heal(40)
      say('Tower', 'One more sack, Seven. Mind the peak.'); g.hud.goal('Fly the *mail*', () => `${s.sacks} / 3`); await drop(2); say('Wren', 'More of them. And look at the size of that one!'); g.hud.banner('Red Marrow', 'The terror of the postal service'); g.hud.goal('Chase off the *pirates*', () => left()); for (let i = 0; i < 3; i++) pirate(i, i === 0); await g.until(() => !left()); me.heal(60)
      const ship = g.vehicle(airship(g), { kind: 'ship', name: 'Leviathan', pos: [60, 170, 620], rot: Math.PI, team: 'enemy', hp: 900, speed: 7, brain: { kind: 'cruiser', patrol: [[60, 170, 200], [-260, 180, 0], [60, 170, -200], [300, 170, 100]] }, effects: true })
      for (const at of [[0, -19.6, 12], [0, -19.4, -12], [0, 13.2, 10], [0, 12, -16]] as [number, number, number][]) g.mount(ship, { at, r: 1.5, hp: 40, range: 300, damage: 2.2, speed: 210, color: '#ffb84a' })
      for (const x of [17, -17]) for (const z of [18, -18]) g.mount(ship, { kind: 'weak', name: 'Engine', at: [x, -9, z], r: 2.8, hp: 70, pays: 0.22, color: '#ff8a3a' })
      g.hud.banner('The Leviathan', 'Shoot its engines'); g.hud.boss(ship, 'The Leviathan'); g.hud.goal('Bring down the *Leviathan*'); say('Tower', 'So that is where they come from. Go for the engines, Seven.')
      const more = g.every(26, () => { if (left() < 2) pirate(1) }); await g.until(() => !ship.alive); more.cancel(); say('Wren', 'She is going down! Tea is on me.'); await g.wait(4.5)
      g.win({ text: 'The post went through.', stats: { Time: `${Math.round(g.time)} s`, Hull: Math.round(me.hp) }, stars: me.hp > 60 ? 3 : me.hp > 30 ? 2 : 1 })
    }
    void run(); s.me = me; s.wren = wren
    g.update(() => g.music.mood(left() ? 0.9 : 0.35)); me.on('death', () => g.after(4, () => g.lose({ text: 'The post is late today.' })))
  },
})
