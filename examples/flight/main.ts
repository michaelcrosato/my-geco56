// The Halcyon Run: hold off three waves in front of a carrier, then take a dreadnought apart. Everything that flies, thinks, aims and shows itself comes from the engine.
import { game, flightControls } from 'geco'
import { gallows, halcyon, JETS, kestrel, maul, thorn } from './models'

const WAVES = [
  { say: 'Drones on the scope. Keep them off our hull!', drone: 5, fighter: 1 },
  { say: 'Thorns, coming out of the light. Mauls behind them: they carry torpedoes.', fighter: 4, bomber: 2 },
  { say: 'They are not leaving. Watch for the thin red line, it means a sniper has you.', fighter: 4, sniper: 2, bomber: 1 },
]
game({
  title: 'The Halcyon Run', tagline: 'One carrier. One wing. No second jump.', look: 'scifi',
  theme: { accent: '#ff9a3d' },
  controls: flightControls('ship', { order: true }),
  menu: { options: { difficulty: ['Easy', 'Normal', 'Hard'] }, howto: 'Put the sight on the circle ahead of a ship: that is where your shots will meet it. Hold *Drift* to slide on while your nose turns. *Roll* shakes off a missile.' },
  cast: { Halcyon: { voice: 'george', as: 'radio' }, Juno: { voice: 'nova', as: 'radio' } },
  play(g) {
    g.sky({ space: { name: 'dusk', star: { size: 0.11, yaw: 0.75, pitch: 0.2 } }, planets: [{ kind: 'gas', rings: true, size: 0.8, yaw: -0.75, pitch: 0.1, color: '#c9a27c' }] })
    g.asteroids({ count: 130, pos: [0, -20, 500], size: [650, 130, 520], clear: [[0, 0, 0, 170], [0, 40, 900, 200]] })
    g.music({ style: 'ambient' })
    const s = g.state; s.wave = 0

    const home = g.vehicle(halcyon(g), { kind: 'ship', name: 'Halcyon', pos: [-70, -26, 40], team: 'wing', hp: 1400, speed: 5, brain: 'cruiser', jets: [[6.2, 0, -71], [-6.2, 0, -71]] })
    for (const at of [[0, 17, 8], [0, 17, -12], [13, -9, 20], [-13, -9, 20]] as [number, number, number][]) g.mount(home, { at, damage: 3, hp: 80, range: 300, color: '#7fd4ff' })
    const me = g.vehicle(kestrel(g, '#e0712c'), { kind: 'ship', control: true, team: 'wing', hp: 120, shield: 90, jets: JETS, arms: ['pulse', { kind: 'cannon', color: '#ffb84a' }, 'missile'], color: '#fff', accent: '#8fd8ff' })
    for (const [i, name] of ['Juno', 'Brick'].entries()) g.vehicle(kestrel(g, i ? '#3fae7a' : '#3a8fe0'), { kind: 'ship', pos: [i ? -26 : 26, 3, -20], team: 'wing', name, brain: 'wingman', jets: JETS })

    const MAKE = { fighter: () => thorn(g), drone: () => thorn(g), sniper: () => thorn(g), bomber: () => maul(g) }, NAME = { fighter: 'Thorn', drone: 'Drone', sniper: 'Needle', bomber: 'Maul' }
    const spawn = (kind: keyof typeof MAKE, i: number) => {
      const far = g.range(520, 640), a = g.range(-0.6, 0.6), at: [number, number, number] = [home.pos.x + Math.sin(a) * far + i * 22, g.range(-30, 90), home.pos.z + Math.cos(a) * far], big = kind === 'bomber'
      const v = g.vehicle(MAKE[kind](), { kind: 'ship', name: NAME[kind], pos: at, rot: Math.PI + a, team: 'enemy', tag: 'enemy', hp: big ? 90 : kind === 'drone' ? 18 : 42, speed: big ? 42 : kind === 'drone' ? 74 : 64, scale: kind === 'drone' ? 0.6 : 1, brain: big ? { kind, foe: (e: any) => e === home || (!home.alive && e === me) } : kind, jets: big ? [[1.1, 0.1, -4.8], [-1.1, 0.1, -4.8]] : [[0, 0, -2.4]] })
      g.fx('teleport', v.pos, { scale: 3 }); return v
    }
    const say = (who: string, text: string) => g.speak(who, text)
    const left = () => g.count('enemy')
    const run = async () => {
      say('Halcyon', 'Halcyon to wing. Nine minutes until we can jump. Buy them for us.'); g.hud.goal('Protect the *Halcyon*', () => `${Math.ceil(home.hp / home.maxHp * 100)} %`); await g.wait(4)
      for (const w of WAVES) {
        s.wave++; g.hud.banner(`Wave ${s.wave}`); say('Halcyon', w.say); for (const kind of ['drone', 'fighter', 'sniper', 'bomber'] as const) for (let i = 0; i < ((w as any)[kind] ?? 0); i++) spawn(kind, i)
        await g.until(() => left() === 0); g.music.mood(0.2); say('Juno', g.pick(['Clear. For now.', 'Nice shooting, lead.', 'That was the last one.'])); me.heal(35); await g.wait(4)
      }
      // The finale: strip its guns or go straight for the hearts in its flanks.
      const boss = g.vehicle(gallows(g), { kind: 'ship', name: 'Gallows', pos: [40, 30, home.pos.z + 850], rot: Math.PI, team: 'enemy', hp: 1500, speed: 9, brain: 'cruiser', jets: [[8, 0, -96], [-8, 0, -96]] })
      for (const at of [[0, 19.5, 20], [0, 30, -14], [11, 9, 50], [-11, 9, 50], [15, 12, -30], [-15, 12, -30], [0, -13, 10], [0, -13, -40]] as [number, number, number][]) g.mount(boss, { at, r: 2.4, hp: 60, range: 460, pays: 0.03 })
      for (const x of [19, -19]) g.mount(boss, { kind: 'weak', name: 'Reactor', at: [x, 0, -52], r: 4.6, hp: 220, pays: 0.42 })
      g.hud.banner('Gallows', 'Its reactors glow on both flanks'); g.hud.boss(boss, 'Dreadnought Gallows'); g.hud.goal('Destroy the *Gallows*'); say('Halcyon', 'Dreadnought! Go for the reactors, one on each side.')
      boss.on('lost', (m) => { if (m.kind === 'weak' && boss.alive) say('Juno', 'Reactor down! One more like that.') })
      const more = g.every(24, () => { if (boss.alive && left() < 4) for (let i = 0; i < 2; i++) spawn('fighter', i) })
      await g.until(() => !boss.alive); more.cancel(); for (const e of g.all('enemy')) e.die(); say('Halcyon', 'She is breaking up! Jump drive is hot. Come home, wing.'); await g.wait(5)
      g.win({ text: 'The Halcyon jumps with everyone aboard.', stats: { Time: `${Math.round(g.time)} s`, Hull: `${Math.round(home.hp / home.maxHp * 100)} %` }, stars: home.hp > home.maxHp * 0.7 ? 3 : home.hp > home.maxHp * 0.35 ? 2 : 1 })
    }
    void run()
    g.update(() => { if (left()) g.music.mood(0.9) })
    me.on('death', () => g.after(2.2, () => g.lose({ text: 'The wing flies on without its lead.' })))
    home.on('death', () => g.after(3.5, () => g.lose({ text: 'The Halcyon is gone.' })))
    s.me = me; s.home = home
  },
})
