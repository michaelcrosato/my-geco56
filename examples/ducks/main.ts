// Giant toy ducks have got loose, and nobody may touch them: only the wake of your boat brings them home. A bay, a ferry whose waves one can jump, a lock, and a spring tide that floods the village.
import { game, vec, type Entity, type Game, type Player, type Prop, type Vehicle, type Water } from 'geco'

type XZ = [number, number]
type Door = { at: XZ; r: number; by?: XZ }
export const LEVELS = [
  { name: 'The bay', text: 'Wake them up', need: 4, time: 17.3 },
  { name: 'The ferry', text: 'Big ship, big waves', need: 3, time: 11 },
  { name: 'The mill lock', text: 'Up we go', need: 3, time: 9 },
  { name: 'Spring tide', text: 'The sea comes to town', need: 3, time: 17.9 },
]

// ---- things ----
const duck = (g: Game, crown = false) => g.model((m) => {
  m.paint('#ffc927', 'gloss'); m.blob([[0, 0.05, -0.38, 0.52], [0, 0.03, 0.05, 0.58], [0, 0.42, 0.34, 0.34], [0, 0.8, 0.38, 0.42], [0, 0.4, -0.86, 0.17]], 0.22)
  m.both(() => { m.ball(0.3, 14).scale(0.35, 0.6, 1).at(0.6, 0.16, -0.16); m.paint('#17130f', 'gloss'); m.ball(0.075, 12).at(0.2, 0.92, 0.72); m.paint('#ffffff'); m.ball(0.025, 8).at(0.215, 0.95, 0.785); m.paint('#ffc927', 'gloss') })
  m.paint('#f0701e', 'gloss'); m.ball(0.2, 14).scale(1, 0.36, 1).at(0, 0.74, 0.84); if (crown) { m.paint('#ffe27a', 'gold'); m.lathe([[0.2, 0], [0.24, 0.18], [0.2, 0.18], [0.16, 0]], 14).at(0, 1.15, 0.36); m.around(6, 0.22, () => m.ball(0.05, 8).at(0, 1.36, 0.36)) }
})
const buoy = (g: Game, color: string) => g.model((m) => { m.paint(color, 'gloss'); m.lathe([[0, -0.55], [0.42, -0.2], [0.42, 0.2], [0.12, 0.42], [0.08, 1.5]], 14); m.paint('#fff3c0', 'glow'); m.ball(0.12).at(0, 1.6) })
const ferry = (g: Game) => g.model((m) => {
  m.paint('#1f3f5c', 'gloss'); m.lathe([[0.1, -1.2], [2.6, -0.9], [3.2, 0.6], [3.3, 1.4], [0, 1.4]], 22).scale(1, 1, 2.9); m.paint('#f4efe2'); m.box(5, 1.7, 11, 0.3).at(0, 2.3, -0.6); m.box(4, 1.5, 7, 0.3).at(0, 3.9, 0); m.paint('#223344', 'gloss'); for (let z = -5; z <= 4; z += 1.5) m.box(5.1, 0.7, 0.9, 0.1).at(0, 2.5, z - 0.4)
  m.box(4.1, 0.6, 5.6, 0.1).at(0, 4.1, 0.4); m.paint('#d8452e'); m.cylinder(0.7, 2, { top: 0.6 }).at(0, 5.4, -1.8); m.paint('#1a1a1a'); m.cylinder(0.72, 0.4).at(0, 6.3, -1.8)
})
const bell = (g: Game) => g.model((m) => { m.paint('#ffcf52', 'gold'); m.lathe([[0.02, 0.7], [0.2, 0.62], [0.3, 0.2], [0.48, 0], [0.42, 0], [0, 0.5]], 18); m.ball(0.12).at(0, 0.02) })

/** Has anybody sounded it? */
const horn = (g: Game) => g.players.some((p) => p.input.pressed('horn'))
/** One round: a boat for each player, ducks that must not be touched, and a pen of floating logs in which they are home. */
function herd(g: Game, level: typeof LEVELS[number], o: { boats: XZ; yaw: number; ducks: XZ[]; pen: { at: XZ; yaw: number; r?: number }; /** Where ducks swim to by themselves from close by: by way of a place before it, unless they are in line with it. */ door?: Door }) {
  const S = g.state, { need } = level, r = o.pen.r ?? 7, top = (x: number, z: number) => g.water.height(x, z), [px, pz] = o.pen.at, turn = (x: number, z: number) => vec(px, 0, pz).add(vec(x, 0, z).applyAxisAngle(vec(0, 1, 0), o.pen.yaw)); S.home = 0; S.squeaks = 0; S.door = o.door ?? { at: o.pen.at, r: r + 15 }
  const boats = S.boats = g.players.map((p: Player, i: number) => { const b = g.vehicle('boat', { style: 'speed', auto: false /* on a phone it waits for a thumb: herding is a matter of patience */, control: p, color: ['#e5402e', '#2f7fd0'][i % 2], pos: [o.boats[0] + Math.cos(o.yaw) * i * 4, top(...o.boats), o.boats[1] - Math.sin(o.yaw) * i * 4], rot: o.yaw }); return b }) as Vehicle[]
  // Three sides of floating logs, which lie on the ground where there is no water yet; the fourth is open, with a wing to each side.
  for (const x of [-1, 1]) for (let i = 0; i < 3; i++) g.capsule({ r: 0.3, h: 2.6, pos: turn(x * (r + 1 + i * 1.9), r + 1 + i * 1.9), rot: [Math.PI / 2, o.pen.yaw + x * Math.PI / 4, 0], mat: i % 2 ? '#f3ead6' : '#d8452e' }).float()
  for (const [x, z, a] of [[-r, 0, 0], [r, 0, 0], [0, -r, Math.PI / 2]] as const) for (let i = 0, n = Math.round(r / 1.2); i < n; i++) { const d = (i + 0.5) / n * r * 2 - r; g.capsule({ r: 0.3, h: r * 2 / n - 0.1, pos: a ? turn(d, z) : turn(x, d), rot: [Math.PI / 2, o.pen.yaw + a, 0], mat: i % 2 ? '#f3ead6' : '#d8452e' }).float() }
  for (const x of [-r - 6, r + 6]) buoy(g, '#2fae66').put({ pos: turn(x, r + 6.4) }).float({ drift: 0.6 })
  const flag = S.pen = g.zone({ pos: turn(0, 0).setY(top(px, pz)), r: 1, tag: 'pen' })
  const mid = vec() /* of those that are not home yet */; g.update(() => { const l = flock.filter((d) => !d.data.home); if (l.length) { mid.set(0, 0, 0); for (const d of l) mid.addScaledVector(d.pos, 1 / l.length) } })
  const flock = S.flock = o.ducks.map((at, i) => {
    const d = duck(g, i === 0).put({ pos: [at[0], Math.max(top(at[0], at[1]), g.groundAt(at[0], at[1])) + 0.4, at[1]], rot: g.range(0, 6), body: 'dynamic', mass: 12, tag: 'duck' }).float({ draught: 0.42 }); d.data.shy = 0; const start = d.pos.clone()
    d.on('touch', (who: Entity) => { // a hull makes it squeak, and that costs a star
      if (!boats.includes(who as Vehicle) || d.data.shy > g.time || d.data.home || who.vel.length() < 2.5) return; d.data.shy = g.time + 1.5; S.squeaks++; g.sfx('toy_squeak', { at: d, volume: 0.9, pitch: 1.2 }); g.water.splash(d.pos, 1); g.fx('feathers', d.pos); d.vel.y += 5; g.hud.toast('Do not *touch* them!', { icon: 'warning', kind: 'bad' })
    })
    d.update = () => { // it looks where it swims, and is home once it is well inside: there it stays
      if (d.data.home) { if (d.dist(flag) > 3 && g.water.depth(d.pos.x, d.pos.z) > 0.4) d.vel.addScaledVector(d.dirTo(flag), 1.5 / 60); return } if (S.home >= need) return; const v = Math.hypot(d.vel.x, d.vel.z); if (v > 0.6 && d.body) d.body.twist(0, Math.max(-0.06, Math.min(0.06, Math.sin(Math.atan2(d.vel.x, d.vel.z) - d.yaw) * 0.08)), 0)
      // A duck that sees its pen swims there by itself, one that has missed it comes back round, one that was driven far off returns to where it was, and all like to keep together.
      const q = d.pos.clone().sub(flag.pos).applyAxisAngle(vec(0, 1, 0), -o.pen.yaw), door = S.door as Door, by = door.by && Math.abs(d.pos.x - door.by[0]) > 2.2 && Math.abs(d.pos.z - door.at[1]) > 11, missed = !o.door && q.z < r + 2 && (Math.abs(q.x) > r || q.z < -r), lost = d.dist(start) > 16 && d.dist(flag) > 24
      const to = missed ? turn(q.x, r + 20) : lost ? start : d.dist(door.at) < door.r ? by ? vec(door.by![0], 0, door.by![1]) : vec(door.at[0], 0, door.at[1]) : d.dist(mid) > 5 ? mid : null; if (to && g.water.depth(d.pos.x, d.pos.z) > 0.4) d.vel.addScaledVector(d.dirTo(to), (to === mid ? 0.9 : 2.2) / 60)
      if (Math.abs(q.x) > r - 0.6 || Math.abs(q.z) > r - 0.9 || g.water.depth(d.pos.x, d.pos.z) < 0.4) return
      d.data.home = true; S.home++; g.fx('hearts', d); g.sfx('duck_quack_1', { at: d }); g.sfx('collect_1'); g.hud.toast(`${S.home} of ${need} ducks home`, { icon: 'check', kind: 'good' }); if (S.home >= need) done()
    }
    return d
  }) as Prop[]
  const done = () => { for (const b of boats) b.held = true; g.fx('confetti', flag.pos.clone().setY(flag.pos.y + 3)); g.after(2.2, () => g.win({ stars: S.squeaks < 2 ? 3 : S.squeaks < 6 ? 2 : 1, stats: { Time: `${Math.round(g.time)} s`, Squeaks: S.squeaks }, best: { Time: g.time } })) }
  g.hud.goal('Drive *past* the ducks: your wake carries them home', { value: () => `${S.home} / ${need}`, at: flag })
  g.hud.count('ducks', { value: () => S.home, max: need, icon: 'duck' }); g.hud.minimap({ range: 60, icons: { duck: '#ffc927', pen: '#2fae66' } }); return { boats, flock, flag }
}

// ---- four places ----
/** Where the water at a beach gets deep enough for a boat. The world has to go on far behind that: at its edge everything stops. */
const deep = (g: Game) => { let z = 0; while (g.water.depth(0, z) < 1.6) z++; return z }
const PLACES = [
  function bay(g: Game, L: typeof LEVELS[number]) {
    g.world({ biome: 'beach', size: 200, time: L.time, waves: 0.12, landmarks: false }); const s = deep(g)
    herd(g, L, { boats: [-22, s + 8], yaw: 0.4, ducks: [[1, s + 38], [-7, s + 37], [8, s + 37], [-12, s + 41], [14, s + 42], [4, s + 46]], pen: { at: [0, s + 12], yaw: 0, r: 9 } })
  },
  function crossing(g: Game, L: typeof LEVELS[number]) {
    g.world({ biome: 'beach', size: 320, time: L.time, waves: 0.15, landmarks: false, seed: 'ferry' }); const s = deep(g), z = s + 62
    const { boats } = herd(g, L, { boats: [20, s + 6], yaw: -0.4, ducks: [[-2, s + 41], [6, s + 43], [-9, s + 42], [12, s + 46], [-14, s + 47]], pen: { at: [0, s + 11], yaw: 0, r: 9 } })
    // The ferry goes to and fro, and rings hang where its waves throw a boat up.
    const ship = g.state.ferry = g.actor(ferry(g), { pos: [-95, 0, z], rot: Math.PI / 2, speed: 10, floats: true, step(dt, _i, me) { const way = me.data.way ?? (me.data.way = 1); if (me.pos.x * way > 95) { me.data.way = -way; g.sfx('ship_horn', { at: me }) } me.settle(dt); me.yaw += Math.atan2(Math.sin(me.data.way * Math.PI / 2 - me.yaw), Math.cos(me.data.way * Math.PI / 2 - me.yaw)) * dt; me.go(me.top, 3) } }); g.state.bells = 0
    for (let i = 0; i < 5; i++) { const at: [number, number, number] = [-44 + i * 22, 2.1, z - 11 - (i % 2) * 4], b = bell(g).put({ pos: at, body: 'none', scale: 1.5, tag: 'bell' }); g.update(() => { b.yaw = g.time * 2 + i; if (b.alive && boats.some((x) => x.dist(b) < 2.4 && x.pos.y > at[1] - 1.5 && !x.grounded)) { b.remove(); g.state.bells++; g.sfx('bell_ding', { at: b, pitch: 1 + g.state.bells * 0.12 }); g.fx('sparkle', at); g.hud.toast(`Bell ${g.state.bells} of 5`, { icon: 'bell' }); if (g.state.bells === 5) g.state.squeaks = Math.max(0, g.state.squeaks - 3) } }) }
    g.after(9, () => g.hud.hint('Jump over the *ferry\'s waves* to ring the bells: five of them forgive three squeaks')); void ship
  },
  function lock(g: Game, L: typeof LEVELS[number]) {
    const UP = 2.6, wide = (z: number) => z > 14 ? 24 : z > -13 ? 3.6 : 27
    g.world({ biome: 'farmland', size: 180, time: L.time, water: false, landmarks: false, paths: false, height: (x, z) => { const out = Math.max(0, Math.abs(x) - wide(z), Math.abs(z) - 62), bank = Math.abs(z) < 14 ? 3 : 8; return 3.6 - Math.max(0, 1 - out / bank) * (z > 14 ? 3.4 : 6) } })
    const DOWN = -13, OVER = 13.4 /* the gates: right under them the waters touch */, low = g.water({ level: 0, area: { at: [0, DOWN - 29], size: [72, 58] }, dig: false }), high = g.water({ level: UP, area: { at: [0, OVER + 29], size: [66, 58] }, dig: false }), chamber: Water = g.state.chamber = g.water({ level: 0, area: { at: [0, (DOWN + OVER) / 2], size: [8, OVER - DOWN] }, dig: false })
    for (const s of [-1, 1]) g.box({ pos: [s * 5.4, 1, 0.5], size: [3.6, 6.4, 28], mat: 'stone_wall' })
    const gate = (z: number, y: number) => g.box({ pos: [0, y, z], size: [7.2, 6.4, 0.5], mat: 'planks_old', body: 'kinematic' }), below = gate(DOWN, -5.4), above = gate(OVER, 1)
    const { boats, flock } = herd(g, L, { boats: [-20, -50], yaw: 0.6, ducks: [[0, -26], [4, -27], [-4, -27], [8, -29], [-8, -29]], pen: { at: [0, 36], yaw: Math.PI, r: 9 }, door: { at: [0, -2], r: 21, by: [0, -19] } })
    const inside = (e: Entity) => Math.abs(e.pos.z) < 12.6 && Math.abs(e.pos.x) < 3.6; let busy = false
    g.state.work = async () => {
      if (busy) return; busy = true; const full = chamber.level > 1; g.sfx('ship_horn', { at: chamber.mesh.position }); if (!full) { g.tween(below.pos, { y: 1 }, 2.5); await g.wait(2.6) } else { g.tween(above.pos, { y: 1 }, 2.5); await g.wait(2.6) }
      g.hud.toast(full ? 'Down we go' : 'Up we go', { icon: 'arrow_up' }); const z = full ? -12 : 12; g.every(0.12, () => { if (chamber.level > 0.05 && chamber.level < UP - 0.05) g.water.press([g.range(-2, 2), chamber.level, z], { r: 1, depth: -0.5, foam: 0.9 }) }); await chamber.rise(full ? low.level : high.level, 8); g.state.door = full ? { at: [0, -2], r: 21, by: [0, -19] } : { at: [0, 36], r: 30 }; g.tween((full ? below : above).pos, { y: -5.4 }, 3); await g.wait(3); busy = false
    }
    g.update(() => { if (!busy && g.state.home < L.need) { const n = flock.filter(inside).length, b = boats.some(inside); if (b && horn(g)) void g.state.work(); if (b && n) g.hud.hint(`[horn] works the lock: ${n} ${n === 1 ? 'duck is' : 'ducks are'} in it`) } })
    g.hud.goal('Bring the ducks into the *lock*, sound your horn, and herd them to the pond', { at: g.state.pen })
  },
  function tide(g: Game, L: typeof LEVELS[number]) {
    // A street of the village runs down to the sea: dry at low water, a canal at spring tide.
    const street = (z: number) => Math.min(1.1, 0.2 + z * 0.018), w = g.world({ biome: 'beach', size: 200, time: L.time, waves: 0.4, landmarks: false, height: (x, z, y) => { const s = Math.max(0, 1 - Math.max(0, Math.abs(x) - 12) / 14); return z < 8 && z > -60 ? y + (street(-z) - y) * s : y } }), sea = g.state.sea = w.sea!; sea.waves = 0.1; const s = deep(g), ebb = sea.level - 1.5, flood = sea.level + 2.4
    g.sky.set({ weather: 'overcast' }, 1); sea.level = ebb
    const homes = ['house_1', 'house_2', 'house_small_1', 'house_3', 'house_small_2', 'house_4']; homes.forEach((n, i) => { const side = i % 2 ? 1 : -1, z = -10 - Math.floor(i / 2) * 15; g.prop(n, { pos: [side * 15.5, z], rot: -side * Math.PI / 2 }); g.prop('real_street_lamp', { pos: [side * 8.6, z + 6], lit: true }) })
    const { boats } = herd(g, L, { boats: [0, s + 26], yaw: Math.PI, ducks: [[0, 21], [-3.5, 23], [3.5, 22], [-7, 25], [7, 24]], pen: { at: [0, -6], yaw: 0, r: 10 } }); g.state.pen.pos.y = flood
    for (const b of boats) b.held = true; g.hud.goal('Low water. Wait for the *spring tide*', { at: g.state.pen }); g.music({ style: 'pirate' })
    g.after(5, async () => { g.sky.set({ weather: 'rain', time: 18.8 }, 25); g.tween(sea, { waves: 0.4 }, 20); g.sfx('ship_horn'); g.hud.toast('The tide has turned!', { icon: 'waves' }); for (const b of boats) b.held = false; await sea.rise(flood, 24); g.hud.goal('The street is a canal. Wake them *home*!', { at: g.state.pen, value: () => `${g.state.home} / ${L.need}` }) })
  },
]

game({
  title: 'Wake Up, Ducks', tagline: 'You may not touch them. Only your wake may.', look: 'storybook', theme: { accent: '#ffb31f' },
  controls: { gas: true, brake: true, boost: { label: 'Boost' }, horn: { key: 'KeyH', pad: 'y', label: 'Horn' } }, players: { max: 2, split: true, online: true },
  menu: { levels: LEVELS.map(({ name, text }, i) => ({ id: i + 1, label: name, text })), howto: 'Drive past a duck at full speed: the wave you leave carries it away from you. Touch one and it squeaks: that costs a star.' },
  music: { play: { style: 'folk' } },
  play(g, { level = 1 }: { level?: number }) {
    const L = LEVELS[level - 1]; PLACES[level - 1](g, L); g.update(() => { if (!g.state.chamber && horn(g)) g.sfx('ship_horn', { at: g.state.boats[0], pitch: 1.4 }) })
  },
})
