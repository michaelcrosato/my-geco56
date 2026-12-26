import test from './part.mjs'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import { play } from './harness.mjs'

const HOURS = [0, 3, 4.7, 5.9, 8.5, 12.3, 15, 17.6, 18.5, 19.4, 19.8, 22], WEATHERS = ['clear', 'fair', 'cloudy', 'overcast', 'fog', 'rain', 'storm', 'snow', 'blizzard', 'dust', 'ash']
const LOOKS = ['natural', 'storybook', 'cinematic', 'toon', 'candy', 'diorama', 'neon', 'horror', 'noir', 'dusty', 'frost', 'scifi', 'dream', 'clay', 'retro', 'blueprint']
// A plain, grey and white things, and a black wall all around where the air closes.
const SCENE = `
  g.plane({ size: [900, 0, 900], mat: '#7f8f5a' }); for (let i = 0; i < 6; i++) g.ball({ pos: [i * 2.4 - 6, 1, 4], r: 1, mat: [{ color: '#fff', metal: 1, rough: 0.05 }, '#f2f2f2', '#808080', { color: '#c33', rough: 0.2, coat: 1 }, '#222', 'gold'][i] })
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(1155, 1155, 80, 64, 1, true), new THREE.MeshStandardMaterial({ color: '#000', side: THREE.BackSide })); wall.position.y = -20; g.scene.add(wall)
  g.camera.look([0, 2, -8], [0, 1.6, 4], 58)
  const w = window as any; w.look = (yaw: number, pitch = 0) => { g.camera.look([0, 2, 0], [Math.sin(yaw) * 10, 2 + Math.tan(pitch) * 10, Math.cos(yaw) * 10], 40) }
  // Counts numbers that are no numbers in the picture before it is graded.
  w.broken = async () => { const t = [...(g.render.pipeline as any).sets.values()].pop().color, b = new Uint16Array((await g.render.gpu.pictures.read(t.tex)).buffer); let n = 0; for (let i = 0; i < b.length; i++) if (i % 4 < 3 && ((b[i] & 0x7c00) === 0x7c00 || b[i] & 0x8000 && b[i] & 0x7fff)) n++; return n }`
const shoot = async (s) => { const { data, info } = await sharp(await s.page.screenshot()).removeAlpha().raw().toBuffer({ resolveWithObject: true }); return { w: info.width, h: info.height, at: (x, y) => { const i = (Math.round(y) * info.width + Math.round(x)) * 3; return [data[i] / 255, data[i + 1] / 255, data[i + 2] / 255] }, mean() { let t = 0; for (const v of data) t += v; return t / data.length / 255 } } }
const sky = (s, o, look) => s.page.evaluate(async ([o, look]) => { const g = __geco.g; if (look) g.look(look); g.sky(o); g.render.pipeline.cut(); await __geco.run(0.2); return window.broken() }, [o, look])
const small = { width: 480, height: 270 }
/** A game whose pictures are looked at. Without a graphics card nearly all the time a sky takes goes into painting its clouds; small ones measure the same. */
const see = (code, o = {}) => play(code, { sees: true, page: small, before: `import { BAKES } from 'geco/world/sky/bake'\nBAKES.sketch.clouds = 128`, ...o })

for (const quality of ['low', 'high']) test(`every hour and weather gives a sound picture of a sensible brightness (${quality})`, async () => {
  const s = await see(SCENE, { tool: { quality } }), bad = []
  const list = quality === 'low' ? [...HOURS.map((time) => ({ time })), ...WEATHERS.map((weather) => ({ weather, time: 14 })), ...WEATHERS.map((weather) => ({ weather, time: 22 })), { indoor: true }, { indoor: '#1c1822' }, { space: true }, { time: 10, tint: '#ff70a0' }] : [{ time: 6 }, { time: 12 }, { time: 18.5 }, { time: 22 }, { weather: 'storm' }, { weather: 'snow' }, { space: true }]
  for (const o of list) { const broken = await sky(s, o), m = (await shoot(s)).mean(), [lo, hi] = o.space ? [0.03, 0.6] : o.indoor === '#1c1822' ? [0.03, 0.4] : o.time > 19 || o.time < 5 ? [0.07, 0.6] : [0.2, 0.86]; if (broken || m < lo || m > hi) bad.push({ ...o, broken, m: +m.toFixed(3) }) }
  assert.deepEqual(bad, []); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('closed skies have no holes, fair ones leave room for the blue', async () => {
  const s = await see(SCENE)
  const open = await s.page.evaluate(async (weathers) => { const g = __geco.g, out = {}
    for (const weather of weathers) for (const seed of [1, 7, 42]) { g.seed = seed; const k = g.sky({ weather }); await __geco.run(0.05); const t = k.bakery.clouds[k.slot], n = t.w, b = new Uint16Array((await g.render.gpu.pictures.read(t.tex)).buffer)
      let holes = 0, all = 0; for (let y = 0; y < n; y += 6) for (let x = 0; x < n; x += 6) if (Math.hypot(x / n - 0.5, y / n - 0.5) < 0.4) { all++; if (b[(y * n + x) * 4 + 3] < 0x3666) holes++ } out[weather] = Math.max(out[weather] ?? 0, holes / all) } // 0x3666 is 0.4
    return out }, ['overcast', 'fog', 'rain', 'storm', 'snow', 'blizzard', 'ash', 'fair', 'clear'])
  for (const [w, k] of Object.entries(open)) if (w === 'fair' || w === 'clear') assert.ok(k > 0.35, `${w} is ${(k * 100).toFixed()}% open`); else assert.ok(k < 0.08, `${w} has holes: ${(k * 100).toFixed()}%`)
  await s.close()
})
test('a stormy night is dark, but never too dark to play in', async () => {
  const s = await see(SCENE), bad = [], land = (p) => { let n = 0; for (let y = 0.72; y < 0.96; y += 0.06) for (let x = 0.05; x < 1; x += 0.1) n += p.at(p.w * x, p.h * y).reduce((a, b) => a + b) / 3 / 40; return n }
  for (const time of [19.8, 20.3, 21, 22, 0, 3.5]) { const seen = {}; for (const weather of ['fair', 'overcast', 'rain', 'storm']) { await sky(s, { time, weather }); seen[weather] = land(await shoot(s)) } for (const w of ['overcast', 'rain', 'storm']) { const k = seen[w] / seen.fair; if (k < 0.7 || k > 1.5) bad.push(`${w} at ${time}: ${k.toFixed(2)}`) } }
  assert.deepEqual(bad, []); await s.close()
})
test('every look keeps the picture readable by day and by night', async () => {
  const s = await see(SCENE), bad = []
  for (const look of LOOKS) for (const time of [14, 22]) { const broken = await sky(s, { time }, look), m = (await shoot(s)).mean(), lo = time === 22 ? (look === 'horror' ? 0.02 : 0.05) : look === 'horror' ? 0.1 : 0.22; if (broken || m < lo || m > 0.88) bad.push({ look, time, broken, m: +m.toFixed(3) }) }
  assert.deepEqual(bad, []); await s.close()
})
test('the sun lights the day, the moon the night, and lamps the rooms', async () => {
  const s = await play(SCENE, { page: small }), get = (o) => s.page.evaluate(async (o) => { const g = __geco.g; g.sky(o); await __geco.run(0.1); return [g.render.sun.intensity, g.render.sun.position.y, g.render.ambient] }, o)
  for (const [o, least, most] of [[{ time: 12 }, 3, 6], [{ time: 17.6 }, 3, 8], [{ time: 18.5 }, 2, 7], [{ time: 22 }, 0.8, 3], [{ time: 12, weather: 'overcast' }, 0.4, 2], [{ indoor: true }, 1.5, 4], [{ indoor: '#1c1822' }, 0.1, 1], [{ space: true }, 3, 7]]) { const [sun, y, sky] = await get(o); assert.ok(sun >= least && sun <= most && y > 0.1 && sky > 0.2, `${JSON.stringify(o)}: sun ${sun}, height ${y}, sky ${sky}`) }
  await s.close()
})
test('far land melts into the sky behind it, in every direction', async () => {
  const s = await see(SCENE), bad = []
  for (const o of [{ time: 12 }, { time: 18.5 }, { time: 22 }, { time: 6 }, { weather: 'overcast' }, { weather: 'storm' }, { weather: 'fog' }, { weather: 'dust' }, { time: 16, tint: '#60ffb0' }]) {
    await sky(s, o)
    for (let i = 0; i < 6; i++) {
      await s.page.evaluate((y) => { window.look(y, 0.02); __geco.draw() }, i * 1.047); const p = await shoot(s), level = p.h / 2 + 1.146 / 40 * p.h, x = p.w * 0.5, above = p.at(x, level - 1.15 / 40 * p.h), below = p.at(x, level - 0.6 / 40 * p.h), d = Math.max(...above.map((v, k) => Math.abs(v - below[k]))); if (d > 0.12) bad.push({ ...o, side: i, d: +d.toFixed(3), above: above.map((v) => +v.toFixed(2)), below: below.map((v) => +v.toFixed(2)) })
    }
  }
  assert.deepEqual(bad, []); await s.close()
})
test('low mist stays low, also when seen from high above', async () => {
  const s = await see(SCENE); await s.page.evaluate(async () => { const g = __geco.g; g.sky({ time: 12, clouds: 0 }); g.camera.look([0, 160, -60], [0, 0, 4], 40); await __geco.run(0.1) })
  const p = await shoot(s), [r, gr, b] = p.at(p.w * 0.3, p.h * 0.5); assert.ok(gr > r && gr > b + 0.1, `the meadow is still green from above: ${[r, gr, b].map((v) => v.toFixed(2))}`); await s.close()
})
test('the day, the weather and lightning are the same for everyone, however often the picture is drawn', async () => {
  const run = async (draws) => {
    const s = await play(`g.sky({ time: 17, cycle: 2 }); const log: any[] = (g.state.log = []); g.on('lightning', (p: any) => log.push([+g.time.toFixed(3), p.x, p.z])); g.after(1, () => g.sky.set({ weather: 'storm' }, 3)); g.every(1, () => log.push({ ...g.sky.now }))`)
    await s.page.evaluate(async (draws) => { for (let i = 0; i < 60 * 24; i++) { await __geco.g._tick(); if (draws && i % draws === 0) __geco.draw(0.03) } }, draws); const log = await s.eval((g) => g.state.log); await s.close(); return log
  }
  const [a, b] = [await run(0), await run(7)]; assert.deepEqual(a, b); assert.ok(a.filter(Array.isArray).length >= 1, 'a storm brings lightning'); const last = a.filter((x) => !Array.isArray(x)).pop()
  assert.ok(last.rain > 0.9 && last.wet > 0.9 && last.wind > 2 && last.weather === 'storm'); assert.ok(Math.abs(last.hour - (17 + 24 / 60 / 2 * 24)) < 0.05, `hour ${last.hour}`)
})
test('changes of the sky do not get in each other\'s way: night falls through a storm, the wind turns the short way, rooms are left, and no scene begins with the sky of the last', async () => {
  const s = await play(`import { game } from 'geco'
game({ title: 'Sky', play(g: any) { g.sky.set({ time: 'night', windYaw: 3 }) }, scenes: { next(g: any) { g.state.seen = { ...g.sky.now }; g.sky({ time: 'noon', weather: 'rain', amount: 0.2, clouds: 0.1 }) } } })`, { blind: true })
  const now = () => s.eval((g) => ({ ...g.sky.now })), set = (o, sec = 0) => s.eval((g, [o, sec]) => { g.sky.set(o, sec) }, [o, sec]), start = (o) => s.eval((g, o) => { g.sky(o) }, o)
  await s.run(0.1); assert.equal((await now()).hour, 22, 'what play() sets as its only word about the sky holds'); assert.equal((await now()).windYaw, 3)
  await set({ windYaw: -3 }, 4); let was = 3; for (let i = 0; i < 4; i++) { await s.run(1); const { windYaw: w } = await now(); assert.ok(Math.cos(w) < -0.98 && w !== was, `the wind turns through ${w}`); was = w } assert.ok(Math.abs(was + 3) < 1e-9)
  // Weather that changes while it gets dark, at once or slowly, does not stop the sun.
  await start({ time: 'noon' }); await set({ time: 'night' }, 4); await s.run(1); await set({ weather: 'storm' }, 1); await s.run(1.5); await set({ weather: 'clear' }); await s.run(1.6); const dark = await now(); assert.ok(Math.abs(dark.hour - 22) < 1e-9, `it is ${dark.hour} o'clock`); assert.equal(dark.weather, 'clear')
  await start({ time: 'noon' }); await set({ weather: 'storm' }, 6); await set({ time: 'dusk' }, 1); await s.run(1.5); const soon = await now(); assert.ok(Math.abs(soon.hour - 19.4) < 1e-9 && soon.wind < 1.6, `a storm that takes its time blows ${soon.wind} already`); await s.run(5); assert.ok((await now()).wind > 2)
  await start({ time: 12, cycle: 0.5 }); await set({ weather: 'rain' }, 2); await s.run(3); assert.ok(Math.abs((await now()).hour - 14.4) < 0.02, 'a day that runs goes on under new weather')
  // The sun stands where it was asked to, also when the hour lies beyond midnight.
  await start({ time: 22, sunYaw: 1 }); await set({ time: 7 }, 1); await s.run(1.1); assert.ok(Math.abs(await s.eval((g) => { const v = g.camera.three.position.clone(); g.sky.falls(v); return Math.atan2(v.x, v.z) }) - 1) < 1e-3)
  // At once is the same as slowly: new weather brings its own clouds and strength, and whoever names an hour stands under the sky again.
  await s.eval(async (g) => { g.go('next', {}, 0); await __geco.run(0.2) }); const seen = await s.eval((g) => g.state.seen); assert.deepEqual(seen, { hour: 15, dark: 0, weather: 'fair', rain: 0, snow: 0, wind: 1, windYaw: 0.93, wet: 0, white: 0 })
  await set({ weather: 'storm' }); const storm = await now(); await start({ weather: 'storm' }); assert.deepEqual([storm.rain, storm.wind], [(await now()).rain, (await now()).wind]); await start({ indoor: true }); assert.equal((await now()).dark, 0); await set({ time: 'night' }); assert.equal((await now()).dark, 1)
  assert.deepEqual(await s.errors(true), []); await s.close()
})
test('a game may keep a clock of its own: small steps of the hour, of haze and of wind go on with the sky that is there, also in the middle of a storm that comes up', async () => {
  const s = await play(`g.sky({ time: 12, motes: 'pollen' }); g.plane({ size: 40 }); g.state.told = 0; g.on('weather', () => g.state.told++)`, { blind: true })
  const by = (n, f) => s.eval(async (g, [n, f]) => { const P = g.render.pipeline, { cut } = P, step = (0, eval)(f); let cuts = 0; P.cut = function () { cuts++; cut.call(this) }; g.state.told = 0; for (let i = 1; i <= n; i++) { step(g, i); await g._tick(); __geco.draw(1 / 60) } P.cut = cut; return { cuts, told: g.state.told, ...g.sky.now } }, [n, String(f)]), sun = () => s.eval((g) => { const v = g.camera.three.position.clone(); g.sky.falls(v); return Math.atan2(v.x, v.z) })
  await s.run(0.2); let x = await by(120, (g, i) => g.sky.set({ time: 12 + i / 60 })); assert.deepEqual([x.cuts, x.told, +x.hour.toFixed(6)], [0, 0, 14]); x = await by(120, (g, i) => g.sky({ time: 14 - i / 60, motes: 'pollen' })); assert.deepEqual([x.cuts, x.told, +x.hour.toFixed(6)], [0, 0, 12])
  await s.eval((g) => g.sky.set({ weather: 'storm' }, 2)); x = await by(60, (g, i) => g.sky.set({ time: 12 + i / 60 })); assert.ok(x.cuts === 0 && x.wind > 1.1 && x.wind < 3 && x.rain < 0.6, `half a storm: ${JSON.stringify(x)}`); x = await by(75, (g, i) => g.sky.set({ time: 13 + i / 60 })); assert.ok(x.rain > 0.9, 'and then all of it')
  x = await by(60, (g, i) => g.sky.set({ haze: 1 + i / 20, wind: i / 60, windYaw: i / 60, tint: [1, 1 - i / 100, 1] })); assert.deepEqual([x.cuts, +x.wind.toFixed(6), +x.windYaw.toFixed(6), x.weather], [0, 1, 1, 'storm']); const thick = await s.eval((g) => { const v = g.camera.three.position.clone(); return g.sky.falls(v).clear }); assert.ok(thick < 0.5, `one sees ${thick} as far`)
  await s.eval((g) => g.sky({ time: 9, sunYaw: 1 })); x = await by(30, (g, i) => g.sky.set({ time: 9 + i / 30 })); assert.equal(x.cuts, 1, 'the new one'); assert.ok(Math.abs(await sun() - 1) < 1e-3, 'the sun stays where it was asked to')
  // A leap is a new sky, and other weather with every step is worth a word.
  x = await by(1, (g) => g.sky.set({ time: 22 })); assert.ok(x.cuts === 1 && x.hour === 22 && x.dark === 1); assert.deepEqual(await s.errors(true), []); await by(40, (g, i) => g.sky.set({ clouds: i / 40 })); const said = await s.errors(true); assert.equal(said.length, 1); assert.match(said[0], /with every step[^]*g\.sky\.set\(\{ weather: 'storm' \}, 20\)/); await s.close()
})
test('the sky a game asks for holds, whichever comes first, the sky or the land', async () => {
  const s = await play(`import { game } from 'geco'
game({ title: 'Order', play(g: any) { g.sky({ time: 'night' }); g.world({ biome: 'desert', size: 60, landmarks: false, trees: 0 }) }, scenes: { set(g: any) { g.sky.set({ weather: 'rain' }); g.world({ biome: 'volcano', size: 60, landmarks: false, trees: 0 }) }, given(g: any) { g.sky({ time: 'night' }); g.world({ biome: 'beach', size: 60, time: 'dawn', landmarks: false, trees: 0 }) }, none(g: any) { g.world({ biome: 'desert', size: 60, landmarks: false, trees: 0 }) }, track(g: any) { g.sky({ time: 'night' }); g.track({ style: 'city', seed: 1, generate: { length: 300 } }) } } })`, { blind: true })
  const at = async (name) => { if (name) await s.eval((g, name) => { g.go(name, {}, 0) }, name); await s.run(0.1); return s.eval((g) => ({ hour: +g.sky.now.hour.toFixed(2), weather: g.sky.now.weather })) }
  assert.equal((await at()).hour, 22); assert.equal((await at('set')).weather, 'rain'); assert.equal((await at('given')).hour, 5.9); assert.notEqual((await at('none')).hour, 22); assert.equal((await at('track')).hour, 22); assert.deepEqual(await s.errors(), []); await s.close()
})
test('a game may put a sky of its own in the place of this one: land, sea, rooms, shadows to hide in and tracks do without what it does not say', async () => {
  const s = await play(`import { game } from 'geco'
const own = { name: 'sky', install(g: any) { g.sky = Object.assign(() => undefined, { now: { hour: 22, dark: 1, weather: 'clear', rain: 0, snow: 0, wind: 0.4, windYaw: 1.2, wet: 0, white: 0 }, set() {}, strike() {} }) } }
game({ title: 'Own', plugins: [own], play(g: any) { g.world({ biome: 'meadow', size: 60, landmarks: false, trees: 0 }); g.water({ level: -2, kind: 'ocean' }); g.level(['####', '#..#', '#..+', '####'], { style: 'dungeon', at: [16, 0] }).remove(); g.arena({ at: [-14, 0], r: 5 }); g.state.lit = [g.lit([0, 0]), g.water.height(20, 20)] }, scenes: { room(g: any) { const l = g.level(['####', '#..#', '#..+', '####'], { style: 'dungeon' }); g.state.lit = [g.lit(l.at(1, 1))] }, track(g: any) { g.track({ style: 'neon', seed: 1, generate: { length: 300 } }); g.state.lit = [g.lit([0, 0])] } } })`, { blind: true })
  await s.run(0.3); for (const name of ['', 'room', 'track']) { if (name) { await s.eval((g, name) => { g.go(name, {}, 0) }, name); await s.run(0.3) } assert.ok((await s.eval((g) => g.state.lit)).every(Number.isFinite), name) } assert.deepEqual([...await s.errors(), ...s.complaints], []); await s.close()
})
test('changes are smooth: no jump in brightness from one frame to the next', async () => {
  const s = await see(SCENE, { page: { width: 160, height: 90 } })
  const jumps = await s.page.evaluate(async () => {
    const g = __geco.g, out = []; g.tool.hold = false; g.sky({ time: 14 }); g.camera.look([0, 2, -8], [0, 4, 4], 58); let last = -1
    const see = async () => { const p = g.render.pixels(); __geco.draw(1 / 30); const { data } = await p; let t = 0; for (let i = 0; i < data.length; i++) if (i % 4 < 3) t += data[i]; return t / (data.length * 0.75 * 255) }
    for (const [o, sec] of [[{ weather: 'overcast' }, 3], [{ weather: 'clear', time: 21 }, 4], [{ indoor: true }, 2], [{ time: 8 }, 3]]) { g.sky.set(o, sec); for (let i = 0; i < (sec + 1) * 30; i++) { await g._tick(); await g._tick(); const v = await see(); if (last >= 0 && Math.abs(v - last) > 0.06) out.push([o, i, +last.toFixed(3), +v.toFixed(3)]); last = v } }
    return out
  })
  assert.deepEqual(jumps, []); assert.deepEqual(await s.errors(), []); await s.close()
})
test('roofs keep the ground dry and the height map knows how high they are', async () => {
  const s = await see(`g.sky({ weather: 'rain' }); g.plane({ size: 60 }); g.box({ pos: [0, 4, 6], size: [6, 0.4, 6] }); g.camera.look([0, 2, -4], [0, 1, 6]); Object.assign(window, { roofs: PICTURES.roofMap, box: GLOBALS.gRoofBox.value })`, { imports: 'PICTURES, GLOBALS' }); await s.run(1)
  const [open, roof] = await s.page.evaluate(async () => { const g = __geco.g, G = window.box, t = window.roofs.value, at = async (x, z) => { const u = Math.floor(((x - G.x) * G.z + 0.5) * t.w), v = Math.floor(((z - G.y) * G.z + 0.5) * t.h), b = new Uint16Array((await g.render.gpu.pictures.read(t.tex, u, v, 1, 1)).buffer), e = (b[2] >> 10) & 31, f = b[2] & 1023, h = (b[2] & 0x8000 ? -1 : 1) * 2 ** (e - 15) * (1 + f / 1024); return h + G.w }; return [await at(8, 6), await at(0, 6)] })
  assert.ok(Math.abs(open) < 0.3, `open ground at ${open}`); assert.ok(Math.abs(roof - 4.2) < 0.3, `roof at ${roof}`)
  assert.ok(await s.eval((g) => g.sky.now.wet) > 0.8); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('in split screen each eye looks into a map of the roofs around itself, and it is the first one again when only one is left', async () => {
  const s = await play(`g.sky({ weather: 'rain' }); g.plane({ size: 400 }); Object.assign(window, { GLOBALS, PICTURES })`, { blind: true, imports: 'GLOBALS, PICTURES', config: `controls: ['jump'], players: { min: 1, max: 2, split: true }` }), look = (...z) => s.eval(async (g, z) => { z.forEach((z, i) => g.players[i].camera.look([0, 2, z - 4], [0, 1, z + 6])); await __geco.run(1); __geco.draw(); const P = g.render.pipeline, { render } = P, out = []; P.render = function (...a) { const G = GLOBALS; out.push([Math.round(G.gRoofBox.value.y / 60), G.gShade.value.x, PICTURES.roofMap.value]); return render.apply(this, a) }; __geco.draw(); delete P.render; return [out.map((x) => x.slice(0, 2)), new Set(out.map((x) => x[2])).size] }, z)
  await s.eval((g) => { g.inputs.setPlayers(2); return g.restart(0) }); await s.run(0.2); assert.deepEqual(await look(0, 120), [[[0, 1], [2, 1]], 2]); assert.deepEqual(await look(240, 0), [[[4, 1], [0, 1]], 2])
  await s.eval((g) => { g.inputs.setPlayers(1); return g.restart(0) }); await s.run(0.2); assert.deepEqual(await look(60), [[[1, 1]], 1]); assert.deepEqual([...await s.errors(true), ...s.complaints], []); await s.close()
})
test('snow settles on every lit material, and stays off where a material says so', async () => {
  const s = await see(`g.box({ pos: [0, -0.5, 0], size: [60, 1, 60], mat: '#a02020' }); const own: any = new THREE.MeshLambertMaterial({ color: '#a02020' }); hook(own, { name: 'dry', flags: { NO_COVER: 1 } })
    const kinds = [new THREE.MeshStandardMaterial({ color: '#a02020' }), new THREE.MeshLambertMaterial({ color: '#a02020' }), new THREE.MeshPhongMaterial({ color: '#a02020' }), new THREE.MeshToonMaterial({ color: '#a02020' }), own]
    kinds.forEach((m, i) => { const b = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1, 1.6), m); b.position.set((i - 2) * 2, 0.5, 0); g.scene.add(b) }); g.camera.look([0, 11, -0.1], [0, 0, 0], 55)`, { imports: 'hook' })
  const reds = async () => { const p = await shoot(s); return [2, 1, 0, -1, -2].map((i) => { const [r, , b] = p.at(p.w * (0.5 + i * 0.105), p.h * 0.5); return r - b }) }
  await s.page.evaluate(async () => { __geco.g.sky({ time: 12, weather: 'overcast' }); await __geco.run(0.2) }); const before = await reds(); assert.ok(before.every((d) => d > 0.2), `red without snow: ${before.map((d) => d.toFixed(2))}`)
  await s.page.evaluate(async () => { __geco.g.sky({ time: 12, weather: 'snow' }); await __geco.run(0.2) }); const after = await reds()
  assert.ok(after.slice(0, 4).every((d) => d < 0.05), `white under snow: ${after.map((d) => d.toFixed(2))}`); assert.ok(after[4] > 0.15, `this one stays red: ${after[4].toFixed(2)}`); assert.deepEqual(await s.errors(), []); await s.close()
})
test('a planet lies behind everything, also when a part of it is behind the eye', async () => {
  const s = await see(`g.sky({ space: true, planets: [{ kind: 'gas', rings: true, size: 0.8, yaw: -0.75, pitch: 0.1 }] }); g.camera.look([0, 0, 0], [0, 0, 10], 60)
    const at = (yaw: number, y: number) => new THREE.Vector3(Math.sin(yaw) * 200, y, Math.cos(yaw) * 200), m = new THREE.Mesh(new THREE.BoxGeometry(24, 24, 24), new THREE.MeshBasicMaterial({ color: '#ff0000' })); m.position.copy(at(-0.55, 20)); g.scene.add(m); g.state.at = [m.position, at(-0.5, 60)]`)
  await s.run(0.2); const p = await shoot(s), [box, planet] = (await s.eval((g) => g.state.at.map((v) => { const q = g.render.toScreen(v); return [q.x, q.y] }))).map(([x, y]) => p.at(x, y))
  assert.ok(box[0] > 0.6 && box[1] < 0.35, `the box: ${box}`); assert.ok(planet[0] + planet[1] + planet[2] > 0.6, `the planet: ${planet}`); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('the night and the rays of the sun have their shaders before anybody sees them', async () => {
  const s = await play(`g.sky({ time: 14, weather: 'overcast' }); g.plane({ size: 60 }); g.ball({ pos: [0, 1, 4] }); g.camera.look([0, 2, -6], [0, 1, 4])`, { tool: { quality: 'high' } })
  await s.run(1.5); await s.eval((g) => g.sky.set({ time: 'sunset', weather: 'clear' }, 0.5)); await s.run(1); await s.eval((g) => { const to = g.camera.three.position.clone().add(g.sky.now && g.render.sun.position.clone().multiplyScalar(50)); g.camera.look([0, 2, -6], to.toArray()) }); await s.run(0.2)
  assert.deepEqual(await s.eval((g) => g.render.info.late), [], 'the sun'); await s.eval((g) => g.sky.set({ time: 'midnight' }, 1)); await s.run(1.5); assert.deepEqual(await s.eval((g) => g.render.info.late), [], 'the night'); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('a player gets a first draft of the clouds at once and the real picture in the first seconds; a tool gets that at once', async () => {
  const code = `g.state.k = g.sky({ time: 14, weather: 'fair' }); g.plane({ size: 60 }); g.camera.look([0, 2, -6], [0, 1, 4])`, seen = (g) => { const k = g.state.k; return { draft: !!k.shown.draft, wide: k.bakery.clouds[k.slot].w, coming: !!k.coming } }, o = { blind: true, tool: { quality: 'high' } }
  const t = await play(code, o); await t.run(0.1); assert.deepEqual(await t.eval(seen), { draft: false, wide: 2048, coming: false }); await t.close()
  const s = await play(code, { ...o, live: true }); await s.page.waitForFunction(() => window.__geco?.ready); const at = await s.eval(seen); assert.deepEqual([at.draft, at.wide], [true, 1024])
  await s.page.waitForFunction(() => { const k = __geco.g.state.k; return !k.shown.draft && !k.coming }, null, { timeout: 60000 }); assert.equal((await s.eval(seen)).wide, 2048); assert.deepEqual(await s.errors(), []); await s.close()
})
test('scenes come and go without leaving anything on the graphics card', async () => {
  const s = await see(`const n = (g.session.n = (g.session.n ?? 0) + 1); g.sky({ weather: (['rain', 'snow', 'fair'] as const)[n % 3], motes: 'pollen', planets: [{ kind: 'ice' }] }); g.light({ pos: [0, 2, 2], glow: true })`)
  const count = async () => { for (let i = 0; i < 3; i++) await s.page.evaluate(async () => { __geco.g.restart(0); await __geco.run(0.6) }); return s.eval((g) => ({ geometries: g.render.info.shapes, textures: g.render.info.pictures, late: g.render.pipeline.late.children.length })) }
  const a = await count(); await count(); const b = await count(); assert.deepEqual(b, a); assert.deepEqual(await s.errors(), []); await s.close()
})
test('mistakes say how to fix them', async () => {
  const s = await play(`const t = (f: () => void) => { try { f(); return 'no error' } catch (e: any) { return e.message } }
    g.state.m = [t(() => g.sky({ time: 'evening' } as any)), t(() => g.sky({ weather: 'rainy' } as any)), t(() => g.sky({ cloud: 1 } as any)), t(() => g.sky.set({ weather: 'rain' }, '5' as any)), t(() => g.sky({ hdri: 'nowhere' })), t(() => g.sky({ planets: [{ kind: 'mars' }] } as any)), t(() => g.sky({ motes: 'firefly' } as any))]`)
  const m = await s.eval((g) => g.state.m); assert.match(m[0], /time/); assert.match(m[1], /rain/); assert.match(m[2], /clouds/); assert.match(m[3], /seconds/); assert.match(m[4], /hdri/); assert.match(m[5], /kind|planets/); assert.match(m[6], /fireflies/); for (const x of m) assert.match(x, /Fix:/); await s.close()
})
test('a scene that never mentions the sky still has light', async () => {
  const s = await see(`g.box({ pos: [0, 1, 0] }); g.camera.look([0, 3, -8], [0, 1, 0])`); await s.run(0.2); assert.ok((await shoot(s)).mean() > 0.25); assert.equal(await s.eval((g) => g.sky.now.hour), 15); await s.close()
})
test('evening light leaves grey things grey: no magenta ground seen from above, no orange rooms', async () => {
  const sharp = (await import('sharp')).default, mean = async (s) => (await sharp(await s.page.screenshot()).extract({ left: 340, top: 160, width: 600, height: 400 }).stats()).channels.slice(0, 3).map((c) => c.mean)
  for (const look of ['natural', 'storybook', 'cinematic']) {
    const s = await play(`g.sky({ time: g.sceneParams.time ?? 'dusk', weather: 'clear' }); g.plane({ size: 200, mat: '#8a8a8a' }); g.camera.look([0, 14, -9], [0, 0, 0])`, { config: `look: '${look}'`, tool: { quality: 'medium' }, page: { width: 1280, height: 720 }, sees: true })
    for (const time of ['sunset', 'dusk']) { await s.eval(async (g, time) => { await g._enter('play', { time }); await __geco.run(1.5) }, time); const [r, gr, b] = await mean(s); assert.ok(gr > (time === 'dusk' ? 0.9 : 0.66) * r && b > 0.7 * r, `${look} at ${time}: ${[r, gr, b].map(Math.round)}`) }
    await s.close()
  }
  const room = await play(`g.sky({ indoor: '#2a2a30' }); g.plane({ size: 30, mat: '#8a8a8a' }); g.light({ pos: [0, 3, 0], color: '#ff9b4a', power: 2 }); g.camera.look([0, 9, -6], [0, 0, 0])`, { config: `look: 'storybook'`, tool: { quality: 'medium' }, page: { width: 1280, height: 720 }, sees: true }); await room.run(1.5)
  const [r, , b] = await mean(room); assert.ok(b > 0.36 * r, `a storybook room by lamplight: ${await mean(room)}`); await room.close()
})

test('space has skies of its own, keeps the colours it is given, and takes a panorama of the game', async () => {
  const W = 512, svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${W / 2}"><rect width="${W}" height="${W / 2}" fill="#203a80"/><rect y="${W / 4}" width="${W}" height="${W / 4}" fill="#101010"/><circle cx="${W * 0.5}" cy="${W * 0.18}" r="14" fill="#fff"/><rect x="${W * 0.62}" width="${W * 0.1}" height="${W / 4}" fill="#e02020"/></svg>`
  const s = await play(SCENE + `; g.camera.look([0, 90, 0], [0, 94, 10], 60)`, { page: small, tool: { quality: 'low' }, files: { 'assets/my_sky.png': await sharp(Buffer.from(svg)).png().toBuffer() } , sees: true })
  // Hues of what is bright: red gas stays red, wherever one looks.
  const hue = async (o) => { await sky(s, o); const p = await shoot(s); let r = 0, g = 0, b = 0; for (let y = 4; y < p.h; y += 6) for (let x = 4; x < p.w; x += 6) { const c = p.at(x, y); if (Math.max(...c) - Math.min(...c) > 0.12) { r += c[0]; g += c[1]; b += c[2] } } return [r, g, b] }
  const red = await hue({ space: { gas: '#ff3018', density: 0.9 } }), green = await hue({ space: { gas: ['#10c040', '#20ff60'], density: 0.9 } }), blue = await hue({ space: { gas: '#2050ff', density: 0.9 } })
  assert.ok(red[0] > red[1] * 1.6 && red[0] > red[2] * 1.6, `red gas gave ${red}`); assert.ok(green[1] > green[0] * 1.5 && green[1] > green[2] * 1.3, `green gas gave ${green}`); assert.ok(blue[2] > blue[0] * 1.6, `blue gas gave ${blue}`)
  for (const name of ['ember', 'lagoon', 'orchid', 'abyss', 'aurora', 'forge', 'frost', 'dusk']) assert.equal(await sky(s, { space: { name, star: true, hole: true, belt: true } }), 0, name)
  assert.equal(await sky(s, { picture: 'my_sky' }), 0); const p = await shoot(s), at = (x) => p.at(p.w * x, p.h * 0.3), mid = at(0.42); assert.ok(mid[2] > mid[0] * 1.3, `ahead is the middle of the picture: ${mid}`); const right = p.at(p.w * 0.95, p.h * 0.3); assert.ok(right[0] > right[2] * 1.5, `its right half is to the right: ${right}`)
  const sun = await s.eval((g) => g.render.sun.position.toArray()); assert.ok(sun[2] > 0.5 && Math.abs(sun[0]) < 0.25 && sun[1] > 0.2, `light comes from the bright spot: ${sun}`); assert.deepEqual(await s.errors(true), []); await s.close()
})
