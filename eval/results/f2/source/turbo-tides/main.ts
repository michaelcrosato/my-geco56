// Turbo Tides: kart races on roads the sea wants back.
import { THREE, game, vehicleControls, type Game } from 'geco'
import { HEROES, COURSES, TIDE, course, hero, medals, type Hero } from './data'
import { Tide, gauge, TIDE_CSS } from './tide'
import { crabs, kraken, rocks, type Danger } from './hazards'
import { seaItems } from './items'
import { clearing, sights } from './scenery'
import { ceremony, STAGE_CSS } from './ceremony'

const clock = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toFixed(2).padStart(5, '0')}`
const MUSIC: Record<string, any> = { coral: { style: 'funk', seed: 3, tempo: 122 }, cinder: { style: 'heavymetal', seed: 2, tempo: 140 }, neon: { style: 'synthwave', seed: 5, tempo: 128 } }
const cards = COURSES.map((c) => ({ id: c.id, label: c.name, text: c.text, image: c.image }))
const KRAKEN: [number, number, number] = [-3, -4, 50]
const PLACES = ['', 'Gold', 'Silver', 'Bronze']

function kart(g: Game, h: Hero, n: number) {
  const v: any = g.vehicle('kart', { color: h.color, accent: h.accent, style: h.kart, driver: false, number: n, camera: false, seed: h.id } as any), t = h.tune
  v.tune.speed *= t.speed; v.tune.accel *= t.accel; v.tune.turn *= t.turn; v.tune.weight *= t.weight; v.tune.drift *= t.drift
  const e = g.creature(h.kind, { pos: [0, 0], physics: 'none', tall: h.tall, name: h.name, color: h.color, ...(h.hat ? { hat: h.hat } : {}) } as any); v.enter(e, false); return v
}

function play(g: Game, p: any) {
  const demo = !!(g as any).demo, mode: string = demo ? 'race' : p.mode ?? 'race', trial = mode === 'trial'
  const cup = mode === 'cup' ? g.cup({ name: 'Tide Cup', races: COURSES.map((c) => ({ id: c.id, name: c.name })), done: (standings) => g.go('ceremony', { standings, name: 'Tide Cup', again: 'play', params: g.sceneParams }) }) : undefined
  const c = course(cup ? cup.now.id : p.level), s = g.state as any; s.course = c.id
  g.music(MUSIC[c.id])

  // ---- the place ----
  if (c.id === 'cinder') g.world({ biome: 'volcano', size: 400, hills: 0.8, seed: 5, paths: false, time: 18.6, height: (x: number, z: number, y: number) => { const d = Math.hypot(x + 78, z - 32), k = Math.min(1, Math.max(0, (d - 23) / 11)), rim = d < 46 ? Math.max(y, 2.2) : y; return rim * k + -3.2 * (1 - k) } } as any)
  const track: any = g.track({ ...c.track, scenery: 1 })
  if (c.id === 'cinder') g.sky.set({ time: 20.2, tint: '#ffa488', haze: 0.3 } as any, 0)
  const water: any = c.id === 'cinder' ? g.water({ kind: 'lava', area: { at: [-78, 32], r: 34 }, level: c.high, dig: false, plants: false } as any) : c.id === 'neon' ? g.water({ kind: 'ocean', level: c.low, waves: 0.18, color: '#1b2f7a', deep: '#0a0c2a' } as any) : g.water.all.find((w: any) => w.kind === 'ocean') ?? g.water.all[0]
  if (c.id === 'neon') { clearing(g, 2, 50, 26); clearing(g, 40, 58, 14); for (let u = 0.12; u < 0.95; u += 0.06) { const q = track.cutAt(0, u).pos; clearing(g, q.x, q.z, 6, true) } }
  const tide = s.tide = new Tide(g, track, c, water); sights(g, track, c.id)

  // ---- the field: people last on the grid ----
  const people = demo ? [] : g.players.filter((q) => !q.bot).slice(0, 2), taken = people.map((q, i) => hero((i ? undefined : p.racer) ?? (q.data as any).racer ?? HEROES[i].id)); if (taken[1] === taken[0] && taken[1]) taken[1] = HEROES.find((h) => h !== taken[0])!
  const others = trial ? [] : g.shuffle(HEROES.filter((h) => !taken.includes(h))), field = [...others.slice(0, 8 - taken.length).map((h) => ({ h, q: undefined as any })), ...taken.map((h, i) => ({ h, q: people[i] as any }))]
  const racers = field.map(({ h, q }, i) => ({ name: q && people.length > 1 ? `P${people.indexOf(q) + 1} ${h.name}` : h.name, color: h.color, accent: h.accent, style: h.kart, vehicle: kart(g, h, i + 1), player: q, skill: h.skill, nerve: h.nerve }))
  const race: any = s.race = g.race({ track, racers, name: c.name, laps: 3, items: trial ? false : seaItems(g, () => tide), cup, ...(trial ? { ghost: c.id, done: (r: any[]) => medal(r[0]) } : {}) } as any)
  const heroOf = (r: any): Hero => field[r.index].h

  // ---- what the place does ----
  const danger: Danger[] = []; if (!trial) { if (c.id === 'coral') danger.push(crabs(g, race, [0.3, 0.56])); if (c.id === 'cinder') danger.push(rocks(g, race)); if (c.id === 'neon') danger.push(kraken(g, race, tide, KRAKEN, 0.435, 0.495)) }
  g.update((dt: number) => { tide.running = race.state === 'run'; tide.tick(dt, race); if (race.state === 'run') for (const d of danger) d.tick(dt); if (c.id === 'cinder') hotSeat(dt) })
  g.frame(() => tide.frame())
  // Whoever is caught on the causeway by the lava hops, smoking, to the other side.
  const hot = new Map<any, number>(), hotSeat = (dt: number) => { for (const r of race.racers) { const v = r.vehicle, left = (hot.get(r) ?? 0) - dt; hot.set(r, left); if (left > 0 || v.near.cut < 0 || v.pos.y > tide.level - 0.05 || Math.hypot(v.pos.x + 78, v.pos.z - 32) > 34) continue; hot.set(r, 0.9); v.jump(7); g.fx('fire', v.pos.clone(), { scale: 1.2, seconds: 0.5, sfx: false } as any); g.sfx('flame', { at: v } as any); if (r.player) r.vehicle.rider?.expression?.('surprised', 1) } }

  if (demo) {
    // Behind the title: the pack, seen from a camera that runs ahead of it.
    const eye = new THREE.Vector3(), at = new THREE.Vector3(); let who: any, next = 0
    g.frame((dt: number) => { if (g.time > next || !who) { next = g.time + 9; who = race.order[g.int(0, 3)]; eye.set(0, 0, 0) } const v = who.vehicle, s0 = v.near.t * track.length, a = track.along(s0 + 8.5, -2.6), k = eye.lengthSq() ? 1 - Math.exp(-5 * dt) : 1; eye.lerp(a.pos.clone().setY(a.pos.y + 1.7), k); at.lerp(v.pos.clone().setY(v.pos.y + 1.5), k); g.camera.look(eye, at, 58) })
    return
  }
  // ---- what is said and shown ----
  const say = (text: string) => { void g.speak('Announcer', text) }, local = race.racers.filter((r: any) => r.player?.local), hudOf = (r: any): any => r.player.hud ?? g.hud
  for (const r of local) gauge(g, hudOf(r), tide)
  g.after(0.8, () => say(c.hello))
  g.on('tidewarn', (to: string) => { g.sfx('bell', { pitch: to === 'high' ? 0.8 : 1.15 } as any); for (const r of local) if (!r.done) hudOf(r).toast(to === 'high' ? 'The tide is coming in' : 'The tide is going out', { icon: 'water', kind: to === 'high' ? 'warn' : 'good' }) })
  g.on('tide', (to: string) => {
    if (race.state !== 'run') return; g.sfx(c.id === 'cinder' ? 'flame' : 'splash', { pitch: 0.6 } as any); say(to === 'high' ? 'High tide!' : 'Low tide!')
    for (const r of local) if (!r.done) hudOf(r).toast(to === 'high' ? `${c.surfName}! Ride it for speed` : `${c.cutName} open: take the shortcut`, { icon: to === 'high' ? 'water' : 'arrow_up', kind: 'good' })
  })
  g.on('kraken', () => { for (const r of local) if (!r.done) hudOf(r).toast('The Kraken wakes!', { icon: 'skull', kind: 'bad' }) })
  g.on('pearl', (me: any) => { for (const r of local) if (r !== me) hudOf(r).toast(`${me.name} turned the tide!`, { icon: 'moon', kind: 'warn' }) })
  g.on('lap', (r: any, lap: number) => { if (r.player?.local && lap === race.laps) { say('Final lap!'); if (local.length === 1) g.music({ ...MUSIC[c.id], tempo: Math.round(MUSIC[c.id].tempo * 1.12) }) } })
  g.on('go', () => say('Go!'))
  let quiet = 0; const bark = (r: any, lines: string[]) => { if (g.time < quiet) return; quiet = g.time + 3; void g.speak(r.vehicle.rider, g.pick(lines)) }
  g.on('strike', (r: any, by: any) => { if (!r?.vehicle) return; r.vehicle.rider?.expression?.('dizzy', 1.6); if (by && by !== r) by.vehicle.rider?.expression?.('smug', 1.6); if (r.player?.local && by && !by.player) bark(by, heroOf(by).hit); else if (by?.player?.local && by !== r) bark(r, heroOf(r).ow); else if (r.player?.local) bark(r, heroOf(r).ow) })
  g.on('finish', (r: any, at: number) => { r.vehicle.rider?.expression?.(at <= 3 ? 'joy' : 'sad', 6); if (r.player?.local) { if (at <= 3) g.after(1, () => { void g.speak(r.vehicle.rider, heroOf(r).win) }); say(at === 1 ? 'First place!' : at <= 3 ? 'On the podium!' : 'Finished!') } })
  g.update(() => { const me = race.of(); if (me && race.state === 'run') g.music.mood(Math.min(1, 0.35 + (me.lap - 1) * 0.2 + (me.place <= 3 ? 0.25 : 0) + (me.vehicle.boosting > 0 ? 0.1 : 0))) })
  if (!g.save.tide) { g.save.tide = 1; g.after(9, () => { for (const r of local) hudOf(r).hint(`Low tide opens the *${c.cutName.toLowerCase()}*. High tide brings *${c.surfName.toLowerCase()}* to ride`, { seconds: 7 }) }) }

  async function medal(r: any) {
    const goal = medals(c), stars = goal.filter((x) => r.time <= x).length, names = ['', 'Bronze', 'Silver', 'Gold'], stats = { Time: clock(r.time), 'Best lap': clock(r.best), Gold: clock(goal[0]), Bronze: clock(goal[2]) }
    if (stars) g.win({ title: `${names[stars]} medal!`, stars, stats, best: { Time: r.time } } as any); else g.lose({ title: 'No medal yet', text: `Bronze is ${clock(goal[2])}. Drift, ride the ${c.surfName.toLowerCase()} and watch the tide.`, stats } as any)
  }
}

game({
  title: 'Turbo Tides', tagline: 'The sea has joined the race', look: 'storybook',
  theme: { base: 'candy', accent: '#ff6a3d', css: TIDE_CSS + STAGE_CSS },
  controls: vehicleControls('kart', { item: true, honk: true }),
  players: { min: 1, max: 2, split: true },
  assets: ['racer_*'],
  save: { cups: {}, tide: 0 },
  music: { title: { style: 'funk', seed: 8, tempo: 108 } },
  cast: {
    Announcer: { voice: 'fenrir', as: 'hall', pace: 1.08, lines: ['Welcome to Coral Cove!', 'Welcome to Cinder Caldera!', 'Welcome to Neon Harbour!', 'High tide!', 'Low tide!', 'Final lap!', 'Go!', 'First place!', 'On the podium!', 'Finished!', 'We have a champion!'] },
    Pinch: { voice: 'puck', as: 'small', lines: ['Pinched you!', 'Snip, snip!', 'My claws!', 'Oh, crab!', 'Sideways to victory!'] },
    Inka: { voice: 'bella', lines: ['Eight times sorry!', 'Got you, darling!', 'How rude!', 'Mind the arms!', 'Eight arms up, everybody!'] },
    Chomp: { voice: 'onyx', lines: ['Out of my water!', 'Crunch time!', 'You will regret that!', 'Watch the fin!', 'Dinner is served!'] },
    Nils: { voice: 'george', lines: ['Chill out!', 'Pardon me.', 'Most uncivil!', 'Brr!', 'Precisely on schedule.'] },
    Shelby: { voice: 'isabella', pace: 0.92, lines: ['Slow down, dear!', 'Youngsters, honestly!', 'Not my shell!', 'Goodness me!', 'Slow and steady, my foot!'] },
    Skip: { voice: 'echo', as: 'small', pace: 1.12, lines: ['Leapfrog!', 'Hop it!', 'Whoa, whoa, whoa!', 'Not cool!', 'Best jump ever!'] },
    'Admiral Quack': { voice: 'daniel', lines: ['Fire at will!', 'Make way for the Admiral!', 'Mutiny!', 'Man overboard!', 'The fleet is victorious!'] },
    Bubbles: { voice: 'sky', as: 'small', lines: ['Oops! Was that me?', 'Hello again!', 'Blub!', 'What happened?', 'Wait, did I win?'] },
  } as any,
  menu: {
    modes: [
      { id: 'cup', label: 'Tide Cup', icon: 'trophy', text: 'Three races, points and a podium', levels: false, note: (save: any) => { const b = Object.values(save.cups ?? {}) as number[]; return b.length ? `${PLACES[Math.min(...b)] || 'No'} trophy` : '' } },
      { id: 'race', label: 'Single race', icon: 'flag', text: 'One track, eight karts', levels: cards },
      { id: 'trial', label: 'Time trial', icon: 'stopwatch', text: 'You, the tide and your own ghost', alone: true, levels: COURSES.map((c) => ({ id: c.id, label: c.name, image: c.image, facts: { Best: '–', Gold: clock(medals(c)[0]) } })) },
    ],
    words: { levels: 'Choose a track' },
    options: { difficulty: { label: 'Rivals', choices: ['Easy', 'Normal', 'Hard'], value: 'Normal' } },
    picks: { racer: { label: 'Choose your racer', items: HEROES.map((h) => ({ id: h.id, label: h.name, text: h.bio, image: `racer_${h.id}`, stats: h.stats })) as any } },
    howto: [
      { title: 'The tide', icon: 'water', text: `It turns every ${TIDE.hold} seconds. *Low tide* opens a shortcut. *High tide* floods it, and sends surf over the road that carries you.` },
      { title: 'Drift', icon: 'tornado', text: 'Hold [drift] in a bend and steer. Sparks turn *blue*, *orange*, *violet*. Let go for a boost.' },
      { title: 'Flying start', icon: 'flag', text: 'Press [gas] when the countdown shows *1*.' },
      { title: 'Tricks', icon: 'star', text: 'Press [drift] as you leave a ramp. Sit behind a rival for a tow.' },
    ] as any,
  },
  scenes: { play, ceremony },
})
