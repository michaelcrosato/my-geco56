// Racing: tracks, races with computer drivers and items, cups and the podium.
import { Vector3 } from 'three'
import type { Game, Plugin } from '../game'
import { check, fail } from '../core/errors'
import { Rng, yawOf } from '../core/math'
import { forgetTrack, installTrack } from '../world/track'
import { Furniture, scrap } from '../world/track/furniture'
import { landmark, type LandmarkKind } from '../world/track/landmarks'
import { STYLES } from '../world/track/style'
import { plate, rbox } from './garage/bodyshop'
import { Cup, Race, type CupOptions, type RaceOptions, type Standing } from './race/race'
import { inPlace } from './race/hud'
import { t as text } from '../ui/lines'
import { esc } from '../ui/ui'

export * from '../world/track'
export { Race, Racer, Cup } from './race/race'
export type { CupOptions, Difficulty, RaceOptions, RaceResult, RacerOptions, Standing } from './race/race'
export type { ItemOptions, ItemsOptions } from './race/items'
export { ITEMS } from './race/items'
export { Driver } from './race/driver'

declare module '../game' {
  interface Game {
    /** Starts a race: g.race({ track }) puts eight karts on the grid, counts down and runs it to the results. People take the last places of the grid. */
    race(o?: RaceOptions): Race
    /** Several races for points: const cup = g.cup({ races: ['beach', 'snow'] }), then g.race({ track: g.track({ style: cup.now }), cup }). Tables, the next race and the podium follow by themselves. */
    cup(o: CupOptions): Cup
  }
}
const races = new WeakMap<Game, Race[]>(), cups = new WeakMap<Game, { cup?: Cup; from: string; now: string; /** Pictures drawn of this scene. */ drawn: number }>()
export const racingPlugin: Plugin = {
  name: 'racing', order: 4,
  install(g) {
    installTrack(g); cups.set(g, { from: '', now: '', drawn: 0 })
    g.race = (o = {}) => { check(o, 'RaceOptions', 'g.race'); const r = new Race(g, o); races.get(g)!.push(r); return r }
    g.cup = (o) => {
      check(o, 'CupOptions', 'g.cup'); if (!o?.races?.length) fail('g.cup() needs a list of races.', "Example: g.cup({ races: ['asphalt', 'beach', 'neon'] }).")
      // Coming from another race or a restart it goes on; from the title it begins anew.
      const c = cups.get(g)!; if (c.cup && c.from === g.sceneName && c.cup.o.races.length === o.races.length) { c.cup.o = o; return c.cup } return c.cup = new Cup(g, o)
    }
    g.builtin.podium = podium
  },
  sceneStart(g) { races.set(g, []); const c = cups.get(g)!; c.drawn = 0; c.from = c.now; c.now = g.sceneName },
  tick(g, dt) { for (const r of races.get(g) ?? []) r.tick(dt) },
  frame(g, dt) {
    const c = cups.get(g)!, e = c.cup?.cover; if (e && ++c.drawn > 2) { c.cup!.cover = undefined; e.classList.add('ui-out'); setTimeout(() => e.remove(), 450) }
    for (const r of races.get(g) ?? []) r.frame(dt)
  },
  sceneEnd(g) { races.set(g, []); forgetTrack(g) },
}

/** Three steps, three karts, a crowd and confetti. */
function podium(g: Game, p: { standings: Standing[]; name: string; again: string; params: any }) {
  const G = g as any, list = p.standings ?? [], F = new Furniture(g, { ...STYLES.asphalt, trim: ['#7a2fb0', '#f6ecd6', '#ffc23d'] }), rng = new Rng('podium'); g.scene.add(F.root); g.onEnd(() => scrap(F.root))
  try { G.sky?.({ time: 'golden' }) } catch { G.sky?.({ time: 17.2 }) } g.cylinder({ r: 170, h: 1, pos: [0, -0.5, 0], mat: '#7fae58' }); g.cylinder({ r: 11, h: 0.24, pos: [0, 0.12, 0], mat: { color: '#d8cfe2', rough: 0.7 } })
  const steps: [number, number, string][] = [[0, 1.5, '#ffc83d'], [3.5, 1.0, '#cfd6e2'], [-3.5, 0.65, '#d98b52']], entries = list.slice(0, 3).map((s, i) => {
    const [x, h, c] = steps[i], R = g.physics.R; g.physics.addWorld(R.ColliderDesc.cuboid(1.55, h / 2, 1.7).setTranslation(x, 0.24 + h / 2, 0)); F.one(F.shape((s2) => { s2.put(rbox(3.1, h, 3.4, 0.12, 2), { c, r: 0.35, m: i === 0 ? 0.4 : 0.2, k: 0.6 }, { at: [0, h / 2, 0] }); const d = [[[-0.12, 0.3], [0.08, 0.45], [0.08, -0.45], [-0.08, -0.45], [-0.08, 0.2], [-0.16, 0.16]], [[-0.26, 0.24], [-0.1, 0.45], [0.16, 0.42], [0.27, 0.2], [0.0, -0.28], [0.28, -0.28], [0.28, -0.45], [-0.28, -0.45], [-0.28, -0.32], [0.08, 0.16], [0.02, 0.28], [-0.1, 0.22]], [[-0.24, 0.45], [0.26, 0.45], [0.26, 0.32], [0.06, 0.08], [0.28, -0.1], [0.2, -0.4], [-0.1, -0.46], [-0.27, -0.28], [-0.12, -0.2], [0.08, -0.28], [0.1, -0.1], [-0.1, -0.02], [0.04, 0.3], [-0.24, 0.3]]][i] as [number, number][]; s2.put(plate(d.map(([a, b]) => [a * h * 0.9, b * h * 0.9]), 0.08, 0.02), 'white', { at: [0, h / 2, 1.72] }) }, 1), { x, y: 0.24, z: 0, yaw: 0 })
    const v = g.vehicle((s.kind in { kart: 1, car: 1, racer: 1, truck: 1, buggy: 1, bike: 1, hover: 1 } ? s.kind : 'kart') as any, { pos: [x, h + 9, 0], rot: 0.35 - x * 0.09, color: s.color, accent: s.accent, style: s.style || undefined, driver: s.driver || 'racer', number: i + 1 }); v.held = true; v._ob.visible = false; return { v, s, x, y: h + 0.26 }
  })
  const crowd = Array.from({ length: 150 }, () => { const a = rng.range(-2.6, 2.6), r = rng.range(8.6, 13.5); return { x: Math.sin(a) * r, y: 0.0, z: -Math.cos(a) * r, yaw: yawOf(-Math.sin(a), Math.cos(a)), s: rng.range(0.95, 1.2), color: rng.pick(['#e5262b', '#1f6fe5', '#ffc814', '#1fa850', '#ff7ab8', '#ffffff', '#7a35f0']) } }); 
  // Behind them a half circle of stands, and the sights of a race track further off.
  const stands = Array.from({ length: 7 }, (_, k) => { const a = -1.5 + k * 0.5; return { x: Math.sin(a) * 21, y: 0, z: -Math.cos(a) * 21, yaw: yawOf(-Math.sin(a), Math.cos(a)) } }); for (const s of stands) { const X = Math.sin(s.yaw), Z = Math.cos(s.yaw); for (let r = 0; r < 5; r++) for (let k = 0; k < 12; k++) if (rng.chance(0.8)) { const a = (k - 5.5) * 0.7, b = -r * 0.92 - 0.1; crowd.push({ x: s.x + X * b + Z * a, y: 0.62 + r * 0.62, z: s.z + Z * b - X * a, yaw: s.yaw + rng.range(-0.3, 0.3), s: rng.range(0.95, 1.15), color: rng.pick(['#e5262b', '#1f6fe5', '#ffc814', '#1fa850', '#ff7ab8', '#ffffff', '#7a35f0']) }) } }
  F.many(F.stand(), stands); F.many(F.person(), crowd, { mat: 'crowd', shadow: false }); const turns = [['wheel', -40, -58, '#e5262b'], ['balloon', 30, -62, '#1f8fe5'], ['cup', 4, -72, '#7a2fb0'], ['balloon', -66, -34, '#ffc814'], ['mill', 62, -40, '#1fa850']].map(([kind, x, z, c]) => landmark(F, kind as LandmarkKind, { x: x as number, y: 0, z: z as number, yaw: Math.atan2(-(x as number), -(z as number)) }, c as string)).filter(Boolean); g.frame((dt) => { for (const m of turns) m!.rotateZ(dt * 0.25) })
  F.many(F.flag(), Array.from({ length: 11 }, (_, k) => { const a = -2.4 + k * 0.48; return { x: Math.sin(a) * 15, y: 0, z: -Math.cos(a) * 15, yaw: 0.5, color: ['#7a2fb0', '#ffc23d', '#f6ecd6'][k % 3] } }), { mat: 'flag' })
  const cheer = () => { for (const x of [-5.5, 5.5]) if (G.fx) G.fx('confetti', new Vector3(x, 3, 1), { scale: 1.8 }); else (g as any)._wheelFx.burst('charge', new Vector3(x, 3, 1.5), { color: rng.pick(['#ffd23f', '#ff5fa2', '#4fc3ff']), n: 26, size: 1.4 }) }
  // Third, second, first: each drops in with a word and a view of its own, then all of them hop about.
  const d = document.createElement('div'); d.className = 'ui-rc ui-rc-show'; g.root.appendChild(d); g.onEnd(() => d.remove()); const first = entries.length - 1; let shown = -1, t = 0
  g.update((dt) => {
    t += dt; const n = Math.min(first, Math.floor((t - 0.3) / 1.7)); entries.forEach((e, i) => { if (first - i > shown) { e.v.pos.set(e.x, e.y + 2.6, 0); e.v.vel.set(0, 0, 0) } })
    if (n > shown && n >= 0) { shown = n; const e = entries[first - n], at = first - n + 1; e.v._ob.visible = true; e.v.vel.y = -3; g.camera.look([e.x * 1.25 - 1.6, e.y + 1.5, 6.4], [e.x, e.y + 0.6, 0], 46); d.innerHTML = `<div class="ui-rc-title"><small>${esc(inPlace(at))} · ${esc(text.n(e.s.points, { one: '{count} point', other: '{count} points' }))}</small><b>${esc(e.s.name)}</b></div>`; G.sfx?.(at === 1 ? 'cheer' : 'applause', { volume: at === 1 ? 0.9 : 0.5 }); if (at === 1) { cheer(); G.music?.stinger?.('win'); G.fx?.('fireworks', [0, 7, -6]) } }
  })
  const total = 0.3 + (first + 1) * 1.7; g.after(total, () => { d.innerHTML = `<div class="ui-rc-title"><small>${esc(p.name)}</small><b>${esc(text`${list[0]?.name ?? ''} wins!`)}</b></div>`; g.camera.follow([0, 1.7, 0], { mode: 'orbit', distance: 11, pitch: 0.12, yaw: Math.PI - 0.55, spin: 0.11, fov: 46 }); cheer(); g.every(1.3, cheer); g.every(3.4, () => G.fx?.('fireworks', [g.range(-6, 6), 8, -8])); entries.forEach((e, i) => g.after(i * 0.28, () => g.every(i ? 1.7 : 1.15, () => { e.v.jump(i ? 2.6 : 3.4); if (g.chance(0.3)) e.v.emit('honk') }))) })
  const people = list.filter((s) => s.player), me = people[0], scores = list.map((s) => ({ name: s.name, color: s.color, place: s.place, score: s.points, me: s.player })); g.after(total + 3.6, () => { if (!me) return; d.remove(); g.sceneName = p.again; g.sceneParams = p.params // so that the panel's button starts the cup again, not this scene
    if (people.length > 1) return G.win?.({ title: text`${me.name} wins!`, text: p.name, scores })
    if (me.place <= 3) G.win?.({ title: me.place === 1 ? text`Champion!` /* won the cup */ : text`${inPlace(me.place)} in the ${p.name}` /* came 3rd in the Sunny Cup */, scores, stars: 4 - me.place }); else G.lose?.({ title: text`${inPlace(me.place)} in the ${p.name}`, text: text`The top three stand on the podium.`, scores }) })
}
