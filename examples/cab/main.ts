// One evening at the wheel. Nine fares, and each has a wish of its own: haste, a steady hand, a pick-up, no police, or a car that looks like an accident.
// Any car will do, and there are plenty of them; but whoever borrows one is looked for, and dents are paid for. The rent is due at midnight.
import { cityControls, game, THREE, tune, type Entity, type Game, type Mission, type Vehicle } from 'geco'

/** What it costs, in dollars: the room, a car's worth of dents, being caught. */
const N = tune({ rent: 420, dents: 120, fine: 40, tip: 4 })
/** What one of them knows about the drive: the car just now, and where somebody waits. */
interface Drive { g: Game; m: Mission; car: () => Vehicle | undefined; stands: (at: Entity | number[], r: number) => boolean }
interface Fare {
  who: string; model: string; title: string; /** What is said on getting in, and out. */ hi: string; bye: string; /** Dollars and seconds. */ pay: number; seconds: number; /** Where from and to: numbers of streets. */ from: number; to: number; place: string; hour: number; rain?: number
  /** Not in this car: why not, and what would do. */ no?: (v: Vehicle) => string | undefined; look?: string
  /** What is special about it. Gives back what the tip is, once they are there. */ wish?: (d: Drive) => Promise<() => number> | (() => number)
}
const FARES: Fare[] = [
  { who: 'Wilma', model: 'casual_f_2', title: 'Aunt Wilma', hi: 'To the *park*, dear. And mind the pigeons.', bye: 'You drive like my late husband. Keep the change.', pay: 25, seconds: 130, from: 9, to: 22, place: 'the park', hour: 17.4 },
  { who: 'Kit', model: 'agent_m', title: 'Late for a wedding', hi: 'My own wedding! *Two minutes ago!* Every car you nearly hit is worth four dollars to me.', bye: 'Wish me luck!', pay: 30, seconds: 62, from: 23, to: 4, place: 'the chapel', hour: 18.2, wish: close },
  { who: 'Professor Oolong', model: 'scientist_m', title: 'A pot of soup', hi: 'Forty litres of *onion soup*, no lid. Gently now.', bye: 'Hardly a drop! Remarkable.', pay: 40, seconds: 130, from: 5, to: 30, place: 'the institute', hour: 18.9, wish: soup },
  { who: 'Olga', model: 'mechanic_f', title: 'The wardrobe', hi: 'Four men could not carry it, but I could.', bye: 'Left a bit … perfect.', pay: 45, seconds: 120, from: 31, to: 12, place: 'the third floor', hour: 19.6, no: (v) => /pickup|truck/.test(v.rig.motor?.name ?? '') ? undefined : 'This is a handbag. I have a *wardrobe*. Find me a *pickup*!', look: 'real_pickup' },
  { who: 'Mona', model: 'casual_f_3', title: 'A bag that rings', hi: 'Drive. No, I did not hear an alarm. *Lose them* and I will double it.', bye: 'We never met.', pay: 70, seconds: 200, from: 13, to: 36, place: 'the harbour road', hour: 20.4, rain: 0.5, wish: chased },
  { who: 'Bo and the baby', model: 'farmer_m', title: 'She has just fallen asleep', hi: 'Shh. *Not over forty.* If she wakes, we all pay.', bye: 'Still asleep. You are an angel.', pay: 45, seconds: 170, from: 35, to: 16, place: 'home', hour: 21.1, rain: 1, wish: asleep },
  { who: 'Director Vance', model: 'detective', title: 'Realism', hi: 'I need a car that looks like *an accident*. This one is far too clean. Do something!', bye: 'The dented wing … I am in tears.', pay: 60, seconds: 120, from: 17, to: 2, place: 'the set', hour: 21.8, rain: 1, wish: wreck },
  { who: 'Inspector Pym', model: 'doctor_f', title: 'Not a scratch', hi: 'Clean seats. No dents. I shall take *notes*.', bye: 'Acceptable. I have never written that before.', pay: 60, seconds: 140, from: 3, to: 28, place: 'the ministry', hour: 22.5, rain: 0.6, no: (v) => v.damage > 0.03 ? 'I do not sit in *scrap*. Fetch a car without a dent!' : undefined, look: 'real_sedan', wish: spotless },
  { who: 'Kit', model: 'agent_m', title: 'The last train', hi: 'Married! She is on the *23:40* and I am not. The police? I may have borrowed the cake.', bye: 'You are the best man. I mean it!', pay: 90, seconds: 95, from: 29, to: 0, place: 'the station', hour: 23.4, rain: 1, wish: (d) => { d.g.state.law.crime(d.g.player, 2); return close(d) } },
]

/** Every near miss is a tip. */
function close({ g, m, car }: Drive) { let n = 0; const v = car()!; m.own(v.on('nearmiss', () => { n++; g.hud.popup(v, `+$${N.tip}`, { color: '#ffd23e' }); g.sfx('coin', { volume: 0.5 }) })); return () => n * N.tip }
/** Whatever sways spills: starts, stops, bends, bumps. */
function soup({ g, m, car }: Drive) {
  let left = 1, slosh = 0; const was = new THREE.Vector3(), now = new THREE.Vector3(); g.hud.bar('soup', { value: () => left, icon: 'soup', color: '#e8a33d', label: 'Soup' }); m.fail(() => left <= 0.02, 'Onion soup, everywhere.')
  g.update((dt) => { const v = car(); if (!v) return; now.copy(v.vel).sub(was).divideScalar(dt); was.copy(v.vel); slosh += (Math.min(40, now.length()) - slosh) * 0.12; if (slosh > 6.5) { left = Math.max(0, left - (slosh - 6.5) * dt * 0.035); if (g.clock.tick % 20 === 0) g.fx('splash', v, { scale: 0.4, color: '#d99a3a' }) } }); return () => Math.round(left * 30)
}
/** First the police have to be gone. */
async function chased({ g, m }: Drive) { g.state.law.crime(g.player, 2); g.hud.hint('Corners, back streets, or *another car* that they do not know', { seconds: 6 }); m.goal('Lose the *police*', { at: null }); await m.until(() => !g.state.law.level()); g.speak('Mona', 'Told you. Now drive like a nun.'); return () => 70 }
/** Fast, hard or loud, and she wakes up. */
function asleep({ g, m, car }: Drive) { let calm = 1; g.hud.bar('sleep', { value: () => calm, icon: 'bed', color: '#9ec5ff', label: 'Asleep' }); m.fail(() => calm <= 0, 'She is awake. The whole street is awake.'); g.update((dt) => { const v = car(), loud = v ? Math.max(0, v.kmh - 42) * 0.02 : 0; calm = Math.min(1, calm + (loud ? -loud : 0.06) * dt) }); const v = car()!; m.own(v.on('dent', () => { calm -= 0.5 })); return () => 15 }
/** It has to look the part before they get there. */
async function wreck({ g, m, car }: Drive) { m.goal('Make it look like *an accident*', { at: null, value: () => `${Math.min(100, Math.round((car()?.damage ?? 0) * 200))} %` }); await m.until(() => (car()?.damage ?? 0) >= 0.5); g.speak('Director Vance', 'Yes! *That* is cinema. To the set!'); return () => 20 }
function spotless({ g, m, car }: Drive) { m.fail(() => (car()?.damage ?? 0) > 0.06, 'He has written it down.'); m.fail(() => g.state.law.level() > 0, 'With a siren behind you? He gets out.'); return () => 25 }

game({
  title: 'Meter Running', tagline: 'Nine fares. One cab. Mind the soup.', theme: { accent: '#ffc21a' }, controls: cityControls({ boost: false }),
  menu: { options: { difficulty: ['Easy', 'Normal', 'Hard'] }, howto: 'Stop beside whoever waves. Any car will do: walk up to its door. Dents cost money, and whoever takes a car is looked for.' },
  play(g) {
    const s = g.state; Object.assign(s, { money: 0, fares: 0, stolen: 0 }); g.sky({ time: 17 }); g.music({ style: 'jazz', mood: 0.35 })
    const city = g.city({ blocks: [5, 4], seed: 12, parks: 0.2, take: true }), law = s.law = g.wanted({ most: 3, busted: () => { s.money = Math.max(0, s.money - N.fine); void hero.vehicle?.alight(); g.hud.toast(`The police let you go for $${N.fine}`, { icon: 'police_badge', kind: 'bad' }) } })
    // Streets lie on two sides of every block: those with even numbers above it, the others to its left. The pavement of the block is seven metres from the middle.
    const kerb = (i: number): [number, number] => { const p = city.streets[i % city.streets.length]; return i % 2 ? [p.x + 7.3, p.z] : [p.x, p.z + 7.3] }, a = city.streets[8]
    const cab = g.vehicle('car', { body: 'real_sedan', color: '#f2b01e', pos: [a.x - 4, a.z + 0.4], rot: Math.PI / 2, breaks: true, lights: true, name: 'Cab' }), hero = g.character('casual_m_3', { control: true, pos: [a.x, a.z + 7], hp: 100, name: 'You' }); cab.enter(hero); s.hero = hero
    const car = () => hero.vehicle, stands = (at: Entity | number[], r: number) => { const v = car(); return !!v && v.dist(at as Entity) < r && Math.abs(v.speed) < 1.2 }, ease = [1.4, 1, 0.8][['Easy', 'Normal', 'Hard'].indexOf(g.option('difficulty'))] ?? 1
    hero.on('death', () => g.lose({ text: 'The cab stands at the kerb, and nobody comes back to it.' })); g.on('theft', () => { s.stolen++ }); g.update(() => { const v = car(); if (v && v.damage >= 1 && v.tune.speed > 6) { v.tune.speed = 6; g.hud.hint('This one is *finished*. Take another', { seconds: 5 }) } g.music.mood(law.level() ? 1 : 0.35) })
    g.hud.count('money', { value: () => s.money, icon: 'coin', format: (n) => `$${n}` }); let last = cab; g.hud.bar('car', { value: () => 1 - (last = car() ?? last).damage, icon: 'car', label: 'Car' }); g.hud.minimap({ range: 75, icons: { police: '#5aa0ff', fare: { color: '#ffc21a', edge: true } } })

    /** One fare from the first wave to the last word. */
    const run = async (m: Mission, f: Fare) => {
      const at = kerb(f.from), to = kerb(f.to), who = m.own(g.character(f.model, { pos: at, name: f.who, tag: 'fare', rot: f.from % 2 ? -Math.PI / 2 : Math.PI })); who.play('wave', { loop: true }); m.goal(`Pick up *${f.who}*`, { at: who }); await m.until(() => stands(who, 9))
      for (let no = f.no?.(car()!); no; no = f.no?.(car()!)) { void m.say(who, no); m.goal('Come back in *another car*', { at: () => { const v = car(); return v && !f.no!(v) ? who : city.traffic.nearest(hero, f.look) } }); await m.until(() => stands(who, 9) && !f.no!(car()!)) }
      const v = car()!, was = v.damage, side = v.local(-v.half.x - 0.6, 0, -0.9); void m.say(who, f.hi); await m.wait(who.goTo([side.x, side.z], { seconds: 4, near: 0.5 })); const door = ['door_br', 'door_r'].find((n) => v.rig.motor?.names.includes(n)); if (door) { void v.open(door); await m.wait(0.35) } who.visible = false; if (door) void v.open(door, false)
      const drive: Drive = { g, m, car, stands }, tip = await f.wish?.(drive) ?? (() => 5); m.goal(`To *${f.place}*`, { at: to }); m.limit(Math.round(f.seconds * ease), 'Too late.'); await m.until(() => stands(to, 10))
      const c = car()!, off = c.local(-c.half.x - 0.8, 0, -0.9), dents = f.title === 'Realism' ? 0 : Math.round(Math.max(0, c.damage - (c === v ? was : 0)) * N.dents), extra = tip(), pay = Math.max(0, f.pay + extra - dents); who.pos.set(off.x, off.y + 0.05, off.z); who.visible = true; void m.say(who, f.bye); s.money += pay; s.fares++
      g.sfx('coins_jingle_1'); g.hud.toast(`$${f.pay} and $${extra} on top${dents ? `, less $${dents} for dents` : ''}`, { icon: 'coin', kind: 'good' }); await m.wait(1.6); void who.goTo(to, { walk: true }); await m.wait(1.4)
    }
    void g.prepare(() => g.character(FARES[0].model)) // she waves half a second into the game: whoever is the first of their kind takes longest to make
    const night = async () => {
      await g.wait(0.6); for (const f of FARES) { g.sky.set({ time: f.hour, weather: f.rain ? 'rain' : 'fair', amount: f.rain ?? 1 }, 8); cab.lights(f.hour > 18); await g.mission(f.title, (m) => run(m, f), { retry: true }) }
      const stats = { Fares: `${s.fares} / ${FARES.length}`, Earned: `$${s.money}`, Borrowed: `${s.stolen} cars` }; if (s.money >= N.rent) g.win({ title: 'Rent paid', text: s.stolen > 3 ? 'The landlord counts the money, then the cars outside.' : 'The landlord counts it twice.', stats, stars: s.money >= N.rent * 1.4 ? 3 : s.money >= N.rent * 1.2 ? 2 : 1, best: { Money: s.money } }); else g.lose({ text: `$${N.rent} was the rent. There is always the cab to sleep in.`, stats })
    }
    void night()
  },
})
