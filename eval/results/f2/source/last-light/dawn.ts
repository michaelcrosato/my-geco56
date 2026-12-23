import { type Game } from 'geco'
import { ENDINGS } from './data'

/** Closes a round: one title, one line on what it cost, and which endings are still out there. */
export function ending(g: Game, id: keyof typeof ENDINGS, text: string, mood: 'calm' | 'bleak' | 'proud', run: { time: number; papers: number; of: number }) {
  g.save.endings = { ...(g.save.endings ?? {}), [id]: true }
  const n = Object.keys(g.save.endings).length, m = Math.floor(run.time / 60), s = Math.floor(run.time % 60)
  g.win({ title: ENDINGS[id].title, text, mood, stars: id === 'first' ? 3 : id === 'last' ? 2 : 1, stats: { Time: `${m}:${String(s).padStart(2, '0')}`, Papers: `${run.papers} / ${run.of}`, Endings: `${n} / 4` }, next: false })
}

/** The way south: a snowcat on the ice, and either the last of the night or the first of the sun. */
export function dawn(g: Game, p: { id?: 'headlights' | 'first'; time?: number; papers?: number; of?: number; }) {
  const first = p.id !== 'headlights', run = { time: p.time ?? 0, papers: p.papers ?? 0, of: p.of ?? 13 }
  const world = g.world({ biome: 'snow', style: 'real', size: 500, hills: 0.12, trees: 0, grass: 0, details: 0, landmarks: false, paths: false, edge: 'none', water: false, ambience: false, time: first ? 6.2 : 'night', weather: first ? 'fair' : 'clear' })
  g.look(first ? 'cinematic' : 'horror'); g.sky.set(first ? { time: 6.2, clouds: 0.3, haze: 0.9, sunYaw: 0.12, motes: 'snowflakes', moteAmount: 0.5 } : { time: 'night', clouds: 0, haze: 0.7, stars: 1.8, moon: 0.4, motes: 'snowflakes' })
  g.ambience(first ? 'snow' : 'blizzard', { volume: first ? 0.7 : 0.9 })
  const y = (x: number, z: number) => world.height(x, z), at = (x: number, h: number, z: number): [number, number, number] => [x, y(x, z) + h, z]
  const cat = g.prop('real_snowcat', { pos: at(0, 0, -60), rot: 0, body: 'none' })
  const drone = g.sfx('truck_engine_idle_loop', { at: cat, loop: true, range: 60 })
  for (const x of [0.7, -0.7]) g.light({ on: cat, pos: [x, 1.5, 2.4], toward: [x * 1.3, 0, 24], color: '#fff0d0', power: first ? 2.5 : 5, range: 46, cone: 0.7 })
  g.light({ on: cat, pos: [0, 2.0, 0.6], color: '#ffb35c', power: 0.6, range: 2.6 })
  if (first) { // Kvitholm, burning, far behind
    const k = at(-22, 0, -165); g.fx('bonfire', k, { scale: 8, sfx: false }); g.fx('smoke', [k[0], k[1] + 7, k[2]], { scale: 12, sfx: false }); g.light({ pos: [k[0], k[1] + 8, k[2] + 3], color: '#ff8a3c', power: 14, range: 80, flicker: 0.5 })
  }
  const vik = g.character('real_engineer_m', { pos: at(0, 0, -60), hp: 0 }); vik.rest = 'sit_idle'; void vik.play('sit_idle', { loop: true }); cat.attach(vik, [0.42, 0.5, 0.35])
  // Tracks behind it, all the way back.
  g.every(0.16, () => { for (const x of [-1.15, 1.15]) g.decal('blob', [x, y(x, cat.pos.z - 2), cat.pos.z - 2.2], { size: 0.85, seconds: 45 }) })
  let puff = 0
  g.update((dt) => { cat.pos.z += 5.2 * dt; puff -= dt; if (puff <= 0) { puff = 0.22; g.fx('dust', at(g.range(-1.3, 1.3), 0.15, cat.pos.z - 2.4), { color: '#e8eef4', sfx: false }) } })
  g.frame(() => { const a = y(0, cat.pos.z - 1.6), b = y(0, cat.pos.z + 1.6); cat.pos.y = (a + b) / 2 + Math.sin(g.time * 7) * 0.015 })
  const Z = () => cat.pos.z
  void g.cutscene(async () => {
    await g.camera.shot(at(6.5, 1.3, Z() + 27), at(5.2, 1.2, Z() + 26), at(0, 1.4, Z() + 8), at(0, 1.5, Z() + 30), 5.2)
    if (first) {
      void g.say('', '11:52.', { seconds: 3, plain: true })
      await g.camera.shot(at(-6.5, 2.6, Z() - 12), at(-3.6, 2.9, Z() + 28), at(0, 2.2, Z() + 12), at(1, 3.6, Z() + 80), 7.5)
      void g.say('', 'It took a hundred and sixteen days.', { seconds: 3.6, plain: true })
      await g.camera.shot(at(3, 4, Z() - 10), at(5, 9.5, Z() + 14), at(0.5, 2.6, Z() + 40), at(2, 6, Z() + 130), 7)
    } else {
      await g.camera.shot(at(-6.5, 2.6, Z() - 12), at(-3.6, 2.4, Z() + 20), at(0, 1.8, Z() + 12), at(0, 1.6, Z() + 60), 6)
      drone.set({ volume: 0.4 }); g.sfx('radio_tuning'); g.after(1.4, () => void g.speak('Marit', 'Vik? … Vik, if you’re awake, don’t shout.'))
      await g.camera.shot(at(1.9, 2.1, Z() + 9), at(1.2, 2, Z() + 38), at(0, 1.9, Z() + 2), at(0, 2, Z() + 32), 6)
    }
  }).then(() => {
    const from = at(first ? 5 : 1.6, first ? 9.5 : 6, Z() - 14); g.frame(() => g.camera.look(from, at(first ? 2 : 0, first ? 5 : 1, Z() + 40), 46))
    if (first) ending(g, 'first', 'Kvitholm burned for two days. They asked what was down there. You told them: nothing that could stand the light.', 'proud', run)
    else ending(g, 'headlights', 'You got out. Three weeks later the station called the coast by itself. It asked, very politely, if somebody would come and open the door.', 'bleak', run)
  })
}
