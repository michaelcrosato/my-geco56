// Set pieces that play with the board itself: a storm that moves the road, something huge that reaches in, a train that crosses, a tower that a player takes over. Each is one call on a siege.
import { InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, Object3D, Quaternion, RingGeometry, Vector3 } from 'three'
import type { Game } from '../game'
import type { Player } from '../input/input'
import type { Siege } from './siege'
import type { Built } from './builder'
import type { RecipeOptions } from '../audio/dsp'
import { Entity } from '../core/entity'
import { check, fail, pickNamed, warn } from '../core/errors'
import { clamp, dampAngle, fxRng, toVec, yawOf, type Place } from '../core/math'
import { Sculpture, type Maker } from '../render/sculpt'
import { lean, shade } from '../world/hamlet'
import { Route } from './defense'
import { num, t as text } from '../ui/lines'
import { esc } from '../ui/ui'

export interface StormOptions {
  /** Waves with which it comes: 4, or [3, 6]. Default a third and two thirds of the way. [] for only when you call now(). */ waves?: number | number[]
  /** What it looks and sounds like. Default what suits the biome. */ look?: 'rain' | 'sand' | 'snow' | 'quake' | 'magic'
  /** Shown when it comes. Default by its look. */ title?: string
  text?: string
  /** Where the road goes, from its beginning to its end, instead of a bend it finds by itself. */ to?: Place[]
  /** Metres the road may move. Default 3.4. */ far?: number
  /** Seconds the road takes. Default 3. */ seconds?: number
  /** Which road, counted from 0. Default: by turns, whichever has room. */ road?: number
  color?: string
}
export interface GiantOptions {
  /** 'foe' grabs your best tower until it is driven off by taps or lets go by itself; 'friend' smashes the thickest crowd of foes. Default 'foe'. */ side?: 'foe' | 'friend'
  /** Waves with which it comes. Default every third from the second for a foe, none for a friend: call now(). */ waves?: number | number[]
  /** What reaches in. Default 'hand'. */ look?: 'hand' | 'claw' | 'tentacle' | 'foot'
  /** Your own: a g.model, a library name or a function that gives an object. It reaches down with its origin, its arm goes up and towards +Z. */ model?: string | Sculpture | (() => any)
  /** Colour of its skin. */ color?: string
  /** Colour of its sleeve or ring. */ cloth?: string
  label?: string
  /** Presses or shots it takes to drive it off. Default 4. */ taps?: number
  /** Seconds a tower stays in its grip. Default 7. */ seconds?: number
  /** Health a friend's blow takes in the middle. Default 90. */ damage?: number
  /** Radius of the blow in metres. Default 2. */ r?: number
  /** Coins for driving it off. Default 15. */ pay?: number
}
export interface TrainOptions {
  /** Where it goes: two places at the edge, or more. Default: straight across the roads, where there is room. */ line?: Place[]
  /** Seconds between two of them while a wave is on. Default 32. 0: only when you call now(). */ every?: number
  /** What crosses. Default 'train'. */ look?: 'train' | 'carts' | 'boulder' | 'herd'
  /** Your own cars, one or a list: g.model, library name or function. The first one leads. */ model?: any
  /** How many follow the first. Default 3. */ cars?: number
  color?: string
  /** Metres per second. Default 7. */ speed?: number
  /** Health it takes from whoever stands on the line. Bosses take a third. Default 140. */ damage?: number
  label?: string
}
export interface RideOptions {
  /** Seconds a player keeps the tower. Default 14. */ seconds?: number
  /** Seconds until somebody may do it again. Default 35. */ every?: number
  /** Times as fast as by itself. Default 2.4. */ rate?: number
  /** Times its reach. Default 1.8. */ reach?: number
  /** In the ring of a tower. Default 'Ride'. */ label?: string
  icon?: string
}
/** What a set piece gives back. */
export interface Wonder { /** Starts it at once. False if it cannot come now. */ now(): boolean; /** No more of them. */ stop(): void; /** Is it going on? */ readonly on: boolean }

const list = (w: number | number[] | undefined, def: number[]) => w === undefined ? def : Array.isArray(w) ? w : [w]
/** Runs with some waves, a moment after they begin. */
function withWaves(s: Siege, waves: number[], wait: number, run: () => void) { return s.g.on('wave', (n: number) => { if (waves.includes(n) && !s.g.demo) s.g.after(wait, () => { if (!s.g.over) run() }) }) }
const say = (g: Game, r: RecipeOptions, at?: Place | Entity, volume = 1) => { g.sfx(r, { ...(at ? { at, range: 200 } : {}), volume, priority: 8 }); if (!g.demo) g.audio.duck(1.2, 0.6) }
const thing = (g: Game, m: any, where: string): Object3D => { const o = m instanceof Sculpture ? m.copy() : typeof m === 'string' ? g.assets.model(m, where).root.clone(true) : typeof m === 'function' ? thing(g, m(), where) : m?.object ?? m; if (!o?.isObject3D) fail(`${where} is no model.`, 'Give a library name, a g.model, or a function that gives a three.js object.'); o.traverse((x: any) => { if (x.isMesh) x.castShadow = true }); return o }
/** Things that are only seen: they go with the scene. */
const show = (g: Game, o: Object3D) => { o.userData.noCollide = true; g.scene.add(o); return o }

// ---- a storm that moves the road ----
const STORMS = {
  rain: { title: text`Storm!`, text: text`The road is washed to another place.`, color: '#9fc4ff', fx: 'splash' }, sand: { title: text`Sandstorm!`, text: text`The road is blown to another place.`, color: '#e8c684', fx: 'dust' }, snow: { title: text`Blizzard!`, text: text`The road is buried and trodden anew.`, color: '#eaf6ff', fx: 'dust' },
  quake: { title: text`Earthquake!`, text: text`The ground moves, and the road with it.`, color: '#b08a6a', fx: 'debris' }, magic: { title: text`The land wakes`, text: text`The road goes where it likes.`, color: '#c08aff', fx: 'sparkle' },
}
const GUST: RecipeOptions = { volume: 0.9, seconds: 3.4, wave: 'noise', filter: 'band', cutoff: 320, cutoffTo: 900, q: 0.8, attack: 0.9, hold: 0.8, gust: [5, 0.6], wide: 0.8 }, RUMBLE: RecipeOptions = { volume: 1, seconds: 3, layers: [{ wave: 'brown', seconds: 3, attack: 0.3, hold: 1.4, filter: 'low', cutoff: 220 }, { body: 'stone', freq: 140, seconds: 0.4, repeat: { count: 9, every: 0.28, random: 0.7, pitch: 4 }, volume: 0.5 }] }
export function storm(s: Siege, o: StormOptions = {}): Wonder {
  const g = s.g, board = g.boards[0]; check(o, 'StormOptions', 'siege.storm'); if (!board) fail('siege.storm() needs a board whose road can move.', 'Make the land with g.board({ paths: […] }).')
  const by = { desert: 'sand', snow: 'snow', volcano: 'quake', graveyard: 'magic', swamp: 'magic' } as Record<string, keyof typeof STORMS>, L = pickNamed(STORMS as Record<string, typeof STORMS.rain>, o.look ?? by[board.biome] ?? 'rain', 'look', 'siege.storm'), quake = L === STORMS.quake, N = s.waves.length; let turn = 0, on = false, off = false
  const now = () => {
    if (on || off || g.over) return false; const roads = o.road !== undefined ? [s.roads[o.road]] : s.roads.map((_, i) => s.roads[(i + turn) % s.roads.length]); turn++; let road: Route | undefined, way2: ReturnType<typeof board.detour>; const free = (j: number) => !!board.plots[j] && !g.builders.some((b) => b.on(board.plots[j])); for (const r of roads) if (r && board.routes.includes(r) && (way2 = o.to ? { line: like(g, r, o.to), plots: [] } : board.detour(r, o.far ?? 3.4, free))) { road = r; break }
    if (!road || !way2) { warn('siege.storm(): no road has room to move.', 'Leave more free ground beside a bend: fewer plots, or a larger board.'); return false }
    on = true; const from = road.pts.map((p) => p.clone()), goal = way2.line, plots = way2.plots.map(([j, to]) => ({ j, to, from: board.plots[j].pos.clone() })), seconds = o.seconds ?? 3, start = g.time + 1.1, way = road, mix = from.map((p) => p.clone()); let x0 = 99, x1 = -99, z0 = 99, z1 = -99, mid = new Vector3(), n = 0, late = 0, done = false; from.forEach((p, i) => { if (p.distanceTo(goal[i]) < 0.05) return; for (const q of [p, goal[i]]) { x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); z0 = Math.min(z0, q.z); z1 = Math.max(z1, q.z) } mid.add(goal[i]); n++ }); mid.divideScalar(n || 1); const m = board.width / 2 + 0.9; x0 -= m; x1 += m; z0 -= m; z1 += m
    if (!g.demo) g.hud.banner(o.title ?? L.title, o.text ?? L.text); g.emit('storm', way); s.gaze(mid, seconds + 1.4); say(g, quake ? RUMBLE : GUST); g.camera.shake(quake ? 0.5 : 0.25); const color = o.color ?? L.color
    // The rules move it step by step, so that everybody on it is carried along; the ground is drawn after it.
    const step = g.update(() => { const k = clamp((g.time - start) / seconds); if (k <= 0) return; const e = k * k * (3 - 2 * k); for (let i = 0; i < mix.length; i++) mix[i].lerpVectors(from[i], goal[i], e); for (const p of plots) board.movePlot(p.j, p.from.x + (p.to.x - p.from.x) * e, p.from.z + (p.to.z - p.from.z) * e); s.moved(way, board.reroute(way, mix)); if (k < 1) return; step(); done = true; g.after(0.1, () => { on = false }) }) as any
    const draw = g.frame((dt) => { if (g.time < start) { if (fxRng.next() < 0.3) g.fx('wind' as any, [fxRng.range(x0, x1), 0.8, fxRng.range(z0, z1)], { color, seconds: 0.5, sfx: false }); return } late += dt; const p = mix[Math.floor(fxRng.range(0, mix.length))]; if (p.x > x0 && p.x < x1 && p.z > z0 && p.z < z1) g.fx(L.fx as any, [p.x + fxRng.range(-0.7, 0.7), 0.1, p.z + fxRng.range(-0.7, 0.7)], { color, scale: 0.7, sfx: false, shake: false, light: false }); if (quake) g.camera.shake(0.02); if (late > (g.render.quality.name === 'low' ? 0.1 : 0.033) || done) { late = 0; board.paint(x0, z0, x1, z1, done) } if (done) { draw(); g.camera.shake(0.3); say(g, { like: 'impact_stone', volume: 0.7 }, mid) } }) as any; return true
  }
  const stop = withWaves(s, list(o.waves, N > 5 ? [Math.max(2, Math.round(N / 3)), Math.max(3, Math.round(N * 2 / 3))] : [Math.max(2, N - 1)]), 1.5, now); return { now, stop: () => { off = true; stop() }, get on() { return on } }
}

/** Another line with as many points as a road has. */
const like = (g: Game, r: Route, places: Place[]) => { const w = new Route(g, places); return r.pts.map((_, i) => w.at(i / (r.pts.length - 1) * w.length).pos.clone()) }

// ---- something huge that reaches in ----
/** Arms about 9 m long; what grips is at the origin, the rest goes up and back. */
const ARMS: Record<string, (m: Maker, skin: string, cloth: string) => void> = {
  hand: (m, skin, cloth) => { m.paint(skin); m.blob([[0, 0.75, 0.5, 0.62], [0.32, 0.62, 0.2, 0.42], [-0.32, 0.62, 0.2, 0.42], [0, 0.95, 1, 0.5]], 0.35, 30); [-0.46, -0.16, 0.15, 0.44].forEach((x, i) => m.tube([[x * 0.9, 0.75, 0.1], [x * 1.2, 0.85, -0.45], [x * 1.25, 0.45, -0.85 + Math.abs(x) * 0.3], [x * 1.1, 0.02, -0.8 + Math.abs(x) * 0.4]], (t) => 0.21 - t * 0.05 - (i === 3 ? 0.03 : 0), 12)); m.tube([[0.5, 0.6, 0.6], [0.95, 0.5, 0.2], [0.85, 0.05, -0.15]], (t) => 0.23 - t * 0.06, 12); m.paint(shade(skin, 1.2)); [-0.46, -0.16, 0.15, 0.44].forEach((x) => m.ball(0.1, 10).scale(1, 0.5, 1).at(x * 1.18, 0.2, -0.98 + Math.abs(x) * 0.4)); m.paint(skin); m.tube([[0, 0.95, 0.9], [0, 1.7, 2], [0, 2.4, 3.2]], (t) => 0.42 + t * 0.12, 16); m.paint(cloth, 'cloth'); m.tube([[0, 2.1, 2.7], [0, 4, 5], [0, 7, 9]], (t) => 0.74 + t * 0.9, 20); m.paint(shade(cloth, 1.35), 'cloth'); m.tube([[0, 2, 2.55], [0, 2.3, 3]], () => 0.86, 20) },
  claw: (m, skin, cloth) => { m.paint(skin); m.blob([[0, 0.9, 0.5, 0.7], [0, 1.2, 1.1, 0.6]], 0.35, 26); for (const x of [-0.5, 0, 0.5]) { m.paint(skin); m.tube([[x * 0.7, 0.85, 0.1], [x * 1.4, 1, -0.5], [x * 1.5, 0.55, -0.9]], (t) => 0.26 - t * 0.06, 12); m.paint(shade(cloth, 1.5)); m.tube([[x * 1.5, 0.6, -0.88], [x * 1.5, 0.3, -1.05], [x * 1.35, -0.05, -0.8]], (t) => 0.16 * (1 - t * 0.92), 10) } m.paint(skin); m.tube([[0, 1.1, 0.8], [0, 2.2, 2.4], [0, 4.4, 5.4], [0, 7, 9]], (t) => 0.5 + t * 0.8, 18); m.paint(cloth); for (let i = 0; i < 7; i++) m.cone(0.2 + i * 0.03, 0.5, 5).turn(-0.4).at(0, 1.9 + i * 0.85, 1.5 + i * 1.02) },
  tentacle: (m, skin, cloth) => { m.paint(skin); m.tube([[0.5, 0.15, -0.5], [-0.2, 0.12, -0.75], [-0.75, 0.25, 0], [0, 0.45, 0.65], [0.75, 0.9, 0.3], [0.3, 1.7, 0.6], [0, 3, 2.2], [0, 5, 5], [0, 7, 9]], (t) => 0.13 + t * 1, 18); m.paint(cloth); for (let i = 0; i < 9; i++) { const a = i * 0.62; m.ball(0.12, 10).scale(1, 0.6, 1).at(Math.sin(a) * 0.55, 0.12 + i * 0.03, -0.5 + Math.cos(a) * 0.4) } },
  foot: (m, skin, cloth) => { m.paint(skin); m.blob([[0, 0.42, -0.3, 0.6], [0, 0.5, 0.4, 0.62], [0, 0.9, 0.9, 0.6]], 0.35, 28); [-0.45, -0.2, 0.05, 0.3, 0.52].forEach((x, i) => m.ball(0.2 - i * 0.012 + (i === 0 ? 0.07 : 0), 14).at(x, 0.24, -0.95 + i * 0.05)); m.tube([[0, 0.9, 0.9], [0, 2.4, 1.6], [0, 4.4, 3]], (t) => 0.55 + t * 0.2, 18); m.paint(cloth, 'cloth'); m.tube([[0, 3, 1.9], [0, 5.5, 4.4], [0, 8, 8]], (t) => 0.95 + t * 0.8, 20) },
}
const THUD: RecipeOptions = { volume: 1.1, drive: 0.2, layers: [{ wave: 'sine', freq: 90, to: 30, seconds: 0.55, curve: 4 }, { wave: 'noise', seconds: 0.4, filter: 'low', cutoff: 1400, cutoffTo: 160 }] }, COMES: RecipeOptions = { volume: 0.7, room: 0.3, layers: [{ wave: 'saw', freq: 62, to: 88, seconds: 1.4, attack: 0.5, fm: [0.5, 2], filter: 'low', cutoff: 700 }, { wave: 'noise', seconds: 1.4, attack: 0.7, filter: 'band', cutoff: 300, cutoffTo: 800, volume: 0.5 }] }
export function giant(s: Siege, o: GiantOptions = {}): Wonder {
  const g = s.g, foe = (o.side ?? 'foe') === 'foe', N = s.waves.length; check(o, 'GiantOptions', 'siege.giant'); const make = pickNamed(ARMS, o.look ?? 'hand', 'look', 'siege.giant'), model = o.model ?? g.model((m) => make(m, o.color ?? (o.look === 'tentacle' ? '#8a5fc0' : o.look === 'claw' ? '#5f8a4a' : '#e8b48a'), o.cloth ?? (o.look === 'tentacle' ? '#f0b8d8' : o.look === 'claw' ? '#d8c48a' : foe ? '#7a3ab0' : '#3f7fc8')), { shape: 'none' }), need = o.taps ?? 4, name = o.label ?? (foe ? text`A giant reaches in` : text`Help from above`); let on = false, off = false
  const now = () => {
    if (on || off || g.over) return false; const at = new Vector3(); let tower: Built | undefined
    if (foe) { const T = g.builders.flatMap((b) => b.built.filter((x) => x.ready && x.gun && !x.gun.paused)); tower = T.sort((a, b) => b.gun!.total - a.gun!.total || b.spent - a.spent || a.id - b.id)[0]; if (!tower) return false; at.copy(tower.pos) }
    else { let best: Entity | undefined, most = 0; for (const e of s.foes) { if (!e.alive) continue; const n = s.foes.reduce((k, x) => k + (x.alive && x.dist(e) < (o.r ?? 2) ? x.hp ** 0.5 : 0), 0); if (n > most) { most = n; best = e } } if (!best) return false; const f = (best as any)._route; at.copy(best.pos); if (f) at.copy(f.r.at(best.along + (f.o.speed ?? 1) * best.haste * best._slow * 1.3).pos); at.y = g.groundAt(at.x, at.z) }
    on = true; const top = tower ? tower.tallNow * 0.72 : 0, start = g.time, lands = start + (foe ? 2 : 1.3), arm = new Entity(g, { pos: [at.x, at.y + 16, at.z], tag: foe ? ['gate', 'giant'] : ['giant'], name } as any, new Object3D()), body = thing(g, model, 'siege.giant model'); arm._ob.add(body); arm.data.radius = 1.2; let left = need, grip = false, goes = Infinity, hit = 0, struck = false
    // From behind the board, or from the side that is nearer when the picture is turned.
    const side = g.boards[0] ? clamp(at.x / g.boards[0].size[0] * 1.6, -0.7, 0.7) : 0; arm.yaw = side
    if (!g.demo) { g.hud.banner(name, foe ? g.ui.touch ? text`Tap it until it lets go` : text`Press it until it lets go` : ''); say(g, COMES, at) } g.emit('giant', arm); if (foe) s.gaze(at, 3.4); void g.telegraph({ shape: 'circle', at: [at.x, g.groundAt(at.x, at.z), at.z], size: foe ? 1.2 : o.r ?? 2, seconds: lands - start, color: foe ? '#ff5a4a' : '#ffd84a' })
    const free = (won: boolean) => { if (!grip) return; grip = false; goes = g.time; if (tower) tower.data.$held = undefined; if (tower?.alive && tower.gun) tower.gun.paused = !!tower.data.$ridden; if (won) { g.builders[0]?.earn(o.pay ?? 15, at); g.hud.popup([at.x, at.y + 2.4, at.z], text`Driven off! +${o.pay ?? 15}` /* a giant hand has let go; so many coins */, { color: '#ffd84a', crit: true }); say(g, { like: 'roar', volume: 0.8, freq: 300 } as any, at); g.fx('stars', [at.x, at.y + 1.6, at.z], { scale: 1.1 }) } g.emit('giant_gone', won) }
    arm.data.$can = () => grip; arm.data.$run = () => { if (!grip) return; left--; hit = 1; g.fx('hit_blunt', [at.x, at.y + top + 0.8, at.z], { scale: 1 }); say(g, { body: 'skin', freq: 130, seconds: 0.25, hit: 0.003, volume: 0.8 }, at); g.camera.shake(0.12); if (left <= 0) free(true); else g.hud.popup([at.x, at.y + top + 2, at.z], num(left), { size: 1.2 }) }
    if (foe) arm.data.top = -(top + 0.2)
    const step = g.update(() => {
      const t = g.time, down = clamp((t - lands + 0.32) / 0.32), up = goes < Infinity ? clamp((t - goes) / 0.9) : 0, hang = foe ? 5.5 : 7, y = up > 0 ? top + up * up * 16 : t < lands - 0.32 ? hang + (1 - clamp((t - start) / 0.9)) ** 2 * 10 : hang + (top - hang) * down * down; arm.pos.set(at.x, at.y + y, at.z)
      if (!struck && t >= lands) { struck = true; say(g, THUD, at); g.camera.shake(foe ? 0.4 : 0.7); g.fx('dust', at, { scale: 1.8, sfx: false }); if (foe) { if (tower!.alive) { grip = true; tower!.data.$held = arm.data.$run; if (tower!.gun) tower!.gun.paused = true } else goes = t } else { g.fx('slam', at, { scale: 1.3, sfx: false }); g.explode(at, { r: o.r ?? 2, damage: o.damage ?? 90, push: 0, tag: 'enemy', fx: false, sfx: false } as any); goes = t + 0.45 } }
      if (grip && (t > lands + (o.seconds ?? 7) || !tower!.alive)) free(false); if (goes < Infinity && t > goes + 0.95) { step(); draw(); on = false; arm.remove() }
    }) as any
    const draw = g.frame((dt) => { hit = Math.max(0, hit - dt * 5); body.rotation.z = Math.sin(g.time * (grip ? 9 : 1.6)) * (grip ? 0.05 : 0.03) + hit * 0.16; body.scale.setScalar(1 + hit * 0.06); if (grip && tower?.body3) tower.body3.rotation.z = Math.sin(g.time * 23) * 0.03; else if (tower?.body3 && tower.body3.rotation.z) tower.body3.rotation.z = 0 }) as any; return true
  }
  const stop = withWaves(s, list(o.waves, foe ? Array.from({ length: N }, (_, i) => i + 1).filter((n) => n % 3 === 2 && n > 1) : []), foe ? 6 : 4, now); return { now, stop: () => { off = true; stop() }, get on() { return on } }
}

// ---- a train that crosses ----
const TRAINS: Record<string, { cars: number; label: string; rails: boolean; lead: (m: Maker, c: string) => void; car: (m: Maker, c: string) => void }> = {
  train: { cars: 3, label: text`Mind the train`, rails: true, lead: (m, c) => { wheels(m, 1.5); m.paint(shade(c, 0.6), 'iron'); m.box(0.84, 0.16, 1.7, 0.04).at(0, 0.36); m.paint(c, 'gloss'); m.cylinder(0.36, 1, { sides: 20 }).turn(Math.PI / 2).at(0, 0.8, 0.32); m.box(0.86, 0.95, 0.62, 0.06).at(0, 0.9, -0.52); m.paint('gold'); m.ring(0.365, 0.03).at(0, 0.8, 0.5); m.ring(0.365, 0.03).at(0, 0.8, 0.1); m.ball(0.12, 12).at(0, 1.17, 0.1); m.paint('#2e3036', 'iron'); m.cylinder(0.12, 0.42, { top: 0.19 }).at(0, 1.28, 0.6); m.box(1, 0.1, 0.8, 0.04).at(0, 1.42, -0.52); m.cone(0.44, 0.4, 4).turn(Math.PI / 2, 0, Math.PI / 4).at(0, 0.34, 1.02); m.paint('#fff3c0', 'lamp'); m.ball(0.12, 12).at(0, 0.98, 0.86) }, car: (m, c) => { wheels(m, 1.2); m.paint(shade(c, 0.6), 'iron'); m.box(0.8, 0.14, 1.4, 0.03).at(0, 0.36); m.paint('#8a5a34', 'wood'); m.box(0.86, 0.52, 1.3, 0.05).at(0, 0.68); m.paint(c); m.box(0.9, 0.09, 1.34, 0.03).at(0, 0.92); m.paint('#3b3f48', 'stone'); for (let i = 0; i < 7; i++) m.rock(0.24, 0.2).at((i % 3 - 1) * 0.24, 0.98, (i / 7 - 0.42) * 1.1) } },
  carts: { cars: 4, label: text`Runaway carts`, rails: true, lead: (m, c) => cart(m, c, true), car: (m, c) => cart(m, c, false) },
  boulder: { cars: 0, label: text`Rolling stone`, rails: false, lead: (m, c) => { m.paint(c, 'stone'); m.rock(1.5, 1.4, 1.5).at(0, 0); m.paint(shade(c, 0.7), 'stone'); m.around(5, 0.62, (i) => m.rock(0.3, 0.26).at(0, (i % 3 - 1) * 0.3)) }, car: () => {} },
  herd: { cars: 6, label: text`Stampede`, rails: false, lead: (m, c) => beast(m, c, 1.15), car: (m, c) => beast(m, c, 0.95) },
}
function wheels(m: Maker, l: number) { m.paint('#2e3036', 'iron'); for (const z of [-l * 0.33, 0, l * 0.33]) m.both(() => m.cylinder(0.17, 0.07, { sides: 16 }).turn(0, 0, Math.PI / 2).at(0.36, 0.17, z)) }
function cart(m: Maker, c: string, first: boolean) { wheels(m, 0.9); m.paint('#4a4f58', 'iron'); m.box(0.72, 0.5, 0.9, 0.08).at(0, 0.55); m.paint(c); m.box(0.78, 0.08, 0.96, 0.03).at(0, 0.78); m.paint(first ? '#ffcf4a' : '#8a6a4a', first ? 'gold' : 'stone'); for (let i = 0; i < 6; i++) m.rock(0.24, 0.2).at((i % 3 - 1) * 0.2, 0.84, (i / 6 - 0.4) * 0.7) }
function beast(m: Maker, c: string, k: number) { m.group(() => { m.paint(c); m.ball(0.42, 18).scale(0.85, 0.85, 1.25).at(0, 0.68); m.paint(shade(c, 0.7)); m.ball(0.34, 16).at(0, 0.86, 0.3); m.ball(0.25, 14).at(0, 0.62, 0.66); for (const z of [-0.3, 0.3]) m.both(() => m.cylinder(0.075, 0.42).at(0.2, 0.21, z)); m.paint('#f0e4c8'); m.both(() => m.tube([[0.16, 0.8, 0.66], [0.38, 0.86, 0.68], [0.42, 1.06, 0.74]], (t) => 0.055 * (1 - t * 0.8), 6)) }).scale(k) }
const WHISTLE: RecipeOptions = { volume: 0.75, room: 0.25, layers: [{ wave: 'tri', freq: 523, seconds: 1, attack: 0.05, hold: 0.7, fade: 2, vibrato: [5, 0.15] }, { wave: 'tri', freq: 659, seconds: 1, attack: 0.05, hold: 0.7, fade: 2, vibrato: [5, 0.15] }, { wave: 'noise', seconds: 1, attack: 0.04, hold: 0.7, filter: 'high', cutoff: 4000, volume: 0.25 }] }, CHUG: RecipeOptions = { volume: 0.5, layers: [{ wave: 'noise', seconds: 0.12, filter: 'band', cutoff: 700, q: 0.8 }, { wave: 'sine', freq: 95, to: 50, seconds: 0.1 }] }, GALLOP: RecipeOptions = { volume: 0.6, body: 'wood', freq: 170, seconds: 0.1, hit: 0.003, repeat: { count: 3, every: 0.07, random: 0.3, pitch: 2 } }
export function train(s: Siege, o: TrainOptions = {}): Wonder {
  const g = s.g, board = g.boards[0]; check(o, 'TrainOptions', 'siege.train'); const T = pickNamed(TRAINS, o.look ?? 'train', 'look', 'siege.train'), color = o.color ?? (o.look === 'boulder' ? '#8f8a84' : o.look === 'herd' ? '#8a5a3a' : '#c8402f')
  const line = o.line ?? across(s); if (!line) { warn('siege.train(): there is no straight way across the board.', 'Give one that keeps clear of plots and houses: train({ line: [[-13, 3], [13, 5]] }).'); return { now: () => false, stop() {}, on: false } }
  const way = new Route(g, line), len = way.length, y = (d: number) => way.at(d).pos.y + (T.rails ? 0.1 : 0); if (board) board.clearWay(line.map((p) => { const v = toVec(p, new Vector3()); return [v.x, v.z] as [number, number] }), 0.75); if (T.rails) rails(g, way)
  const cars = o.model !== undefined ? [o.model].flat() : undefined, lead = cars?.[0] ?? g.model((m) => T.lead(lean(m, g.render.quality.name === 'low'), color), { shape: 'none' }), tail = cars ? cars[1] ?? cars[0] : T.cars ? g.model((m) => T.car(m, color), { shape: 'none' }) : undefined, n = 1 + (o.cars ?? T.cars), gap = o.look === 'herd' ? 1.1 : 1.65, bodies = Array.from({ length: n }, (_, i) => { const b = show(g, thing(g, i ? tail ?? lead : lead, 'siege.train model')); b.visible = false; return b }), speed = o.speed ?? 7, long = n * gap
  let at = -1e9, on = false, off = false, rest = (o.every ?? 32) * 0.6, chug = 0, start = 0; const met = new Set<Entity>(), _p = { pos: new Vector3(), dir: new Vector3() }
  const now = () => { if (on || off || g.over) return false; on = true; start = g.time + 1.9; at = -1; met.clear(); rest = o.every ?? 32; if (!g.demo) g.hud.toast(o.label ?? T.label, { icon: 'warning', seconds: 1.8 }); say(g, o.look === 'herd' || o.look === 'boulder' ? RUMBLE : WHISTLE); g.emit('train', way); for (const r of s.roads) for (let d = 0; d < r.length; d += 0.5) { const p = r.at(d).pos, q = way.near(p); if (q.dist < 0.3) { void g.telegraph({ shape: 'circle', at: [p.x, p.y, p.z], size: 1.1, seconds: 1.9 + q.d / speed, color: '#ffb83a' }); d += 2.5 } } return true }
  g.update((dt) => {
    if (!on) { if (!off && (o.every ?? 32) > 0 && s.foes.length > 2 && !g.demo && (rest -= dt) <= 0) now(); return } if (g.time < start) return; at += speed * dt
    for (const e of s.foes) { if (!e.alive || met.has(e) || e.is('flying')) continue; const q = way.near(e.pos); if (q.dist > 0.95 || q.d > at + 0.8 || q.d < at - long) continue; met.add(e); const dir = way.at(q.d, _p).dir.clone(); e.hurt((o.damage ?? 140) * (e.is('boss') ? 1 / 3 : 1), { from: { pos: e.pos.clone().sub(dir) } as any, dir, kind: 'blast', crit: true } as any); say(g, { like: 'impact_metal', volume: 0.8 }, e); g.fx('hit_blunt', e, { scale: 1.1, sfx: false }); g.camera.shake(0.1) }
    if (at > len + long + 1) { on = false }
  })
  g.frame((dt) => {
    const go = on && g.time >= start; for (const [i, b] of bodies.entries()) { const d = at + g.alpha / 60 * speed - i * gap; if (!go || d < 0 || d > len) { b.visible = false; continue } way.at(d, _p); b.visible = true; const side = o.look === 'herd' ? Math.sin(i * 2.4) * 0.35 : 0; b.position.set(_p.pos.x + _p.dir.z * side, y(d) + (o.look === 'herd' ? Math.abs(Math.sin(d * 2.2 + i)) * 0.16 : o.look === 'boulder' ? 0.62 : Math.sin(d * 9) * 0.012), _p.pos.z - _p.dir.x * side); b.rotation.set(o.look === 'boulder' ? d / 0.7 : 0, yawOf(_p.dir.x, _p.dir.z), 0, 'YXZ'); b.scale.setScalar(clamp(Math.min(d, len - d) / 0.8, 0.05, 1)) }
    if (!go) return; if ((chug -= dt * speed) <= 0) { chug = 1.5; const d = clamp(at, 0, len), p = way.at(d, _p).pos; if (at < len) { say(g, o.look === 'herd' ? GALLOP : o.look === 'boulder' ? { ...CHUG, volume: 0.4 } : CHUG, p); if (T.rails && (o.look ?? 'train') === 'train') g.fx('smoke' as any, [p.x, p.y + 1.7, p.z], { scale: 0.35, seconds: 0.25, sfx: false }); else g.fx('dust', p, { scale: 0.8, sfx: false }) } }
  }); g.onEnd(() => { for (const b of bodies) b.removeFromParent() }); return { now, stop: () => { off = true }, get on() { return on } }
}
/** The straight line across the board that meets the roads most often and touches neither plots nor houses. */
function across(s: Siege): Place[] | undefined {
  const b = s.g.boards[0]; if (!b) return; const [w, d] = b.size; let best: Place[] | undefined, top = -1e9
  const edge = (x: number, z: number, dx: number, dz: number): [number, number] => { let t = 0; while (b.toEdge(x + dx * t, z + dz * t) > 0.1 && t < 200) t += 0.2; return [x + dx * t, z + dz * t] }
  for (let a = 0; a < 24; a++) for (let c = -9; c <= 9; c++) { const yaw = a / 24 * Math.PI, dx = Math.cos(yaw), dz = Math.sin(yaw), ox = -dz * c * w / 24, oz = dx * c * d / 18; if (b.toEdge(ox, oz) < 1) continue; const p = edge(ox, oz, -dx, -dz), q = edge(ox, oz, dx, dz), len = Math.hypot(q[0] - p[0], q[1] - p[1]); if (len < Math.min(w, d) * 0.8) continue; let v = 0, on = false, ok = true, along = 0
    for (let t = 0; t <= len && ok; t += 0.3) { const x = p[0] + (q[0] - p[0]) * t / len, z = p[1] + (q[1] - p[1]) * t / len, road = b.toRoad(x, z) < 0; if (b.blocked(x, z, 0.62)) ok = false; if (road && !on) v += 3; if (road) along += 0.3; if (b.toWater(x, z) < 0) v -= 0.12; on = road } if (!ok || v < 3) continue; v -= Math.max(0, along - v * 0.8) * 1.2 /* it crosses roads, it does not run along them */; if (v > top) { top = v; best = [p, q] } }
  return best
}
function rails(g: Game, way: Route) {
  const low = g.render.quality.name === 'low', n = Math.floor(way.length / 0.42), tie = g.model((m) => { lean(m, low); m.paint('#6b4a30', 'wood'); m.box(0.98, 0.07, 0.17, 0.015).at(0, 0.03) }, { shape: 'none' }).copy(), rail = g.model((m) => { lean(m, low); m.paint('#b9c0ca', 'metal'); m.both(() => m.box(0.06, 0.08, 0.44, 0.01).at(0.35, 0.1)) }, { shape: 'none' }).copy(), up = new Vector3(0, 1, 0), M = new Matrix4(), q = new Quaternion(), one = new Vector3(1, 1, 1)
  for (const part of [tie, rail]) part.updateMatrixWorld(true), part.traverse((o) => { const m = o as Mesh; if (!m.isMesh) return; const I = new InstancedMesh(m.geometry, m.material as any, n); I.receiveShadow = true; I.castShadow = !low; I.name = 'rails'; I.frustumCulled = false; I.userData.noCollide = I.userData.noRoof = true; for (let i = 0; i < n; i++) { const a = way.at((i + 0.5) / n * way.length); q.setFromAxisAngle(up, yawOf(a.dir.x, a.dir.z)); I.setMatrixAt(i, M.compose(a.pos.clone().setY(Math.max(a.pos.y, -0.1) + 0.02), q, one).multiply(m.matrixWorld)) } g.scene.add(I); g.onEnd(() => I.dispose()) })
}

// ---- a tower to ride ----
interface Rider { b: Built; p: Player; until: number; cool: number; aim: Vector3; yaw: number; foe?: Entity }
export function ride(s: Siege, o: RideOptions = {}): Wonder & { /** Takes over a tower for a player. */ take(tower: Built, player?: Player): boolean } {
  const g = s.g; check(o, 'RideOptions', 'siege.ride'); const seconds = o.seconds ?? 14, every = o.every ?? 35, riders: Rider[] = []; let rest = 0, off = false, blur = 0, home: { target: any; o: any; d: number } | undefined, ring: Mesh | undefined, bar: HTMLElement | undefined
  const mine = (r: Rider) => r.p.local && g.players.filter((p) => p.local && !p.bot).length === 1
  const take = (b: Built, p: Player = g.player) => {
    if (off || rest > 0 || !b?.alive || !b.ready || !b.gun || b.gun.paused || g.over || g.demo || riders.some((r) => r.p === p || r.b === b)) return false; const e = s.foes.filter((x) => x.alive && (!b.gun!.o.can || b.gun!.o.can(x))).sort((x, y) => b.dist(x) - b.dist(y) || x.id - y.id)[0], r: Rider = { b, p, until: g.time + seconds, cool: 0.4, aim: (e ? e.pos : s.roads[0].at(s.roads[0].near(b.pos).d).pos).clone(), yaw: 0 }; r.yaw = yawOf(r.aim.x - b.pos.x, r.aim.z - b.pos.z); b.gun.paused = b.data.$ridden = true; riders.push(r); rest = every + seconds; p.data.$rides = true; g.emit('ride', b, p); g.sfx('powerup', { volume: 0.7 })
    if (mine(r)) { const c = g.camera; const P = g.render.pipeline.post; blur = P.dof; P.dof = 0; if (c.mode === 'top') home = { target: c.target instanceof Vector3 ? c.target.clone() : c.target, o: { ...c.o }, d: c.distance }; ring = show(g, new Mesh(new RingGeometry(0.42, 0.55, 40).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: '#ffd84a', transparent: true, opacity: 0.95, depthTest: false, toneMapped: false }))) as Mesh; ring.renderOrder = 8; bar = g.hud.html('ride', `<div style="display:grid;gap:6px;justify-items:center;font-weight:800"><span>${esc(g.ui.touch ? text`Drag to aim` : text`Point to aim`)}</span><div style="width:calc(180px*var(--g-u));height:calc(10px*var(--g-u));border-radius:99px;background:#0008;overflow:hidden"><i style="display:block;height:100%;background:var(--g-accent,#ffd84a);transform-origin:${text.rtl ? '100%' : '0'} 50%"></i></div></div>`, { at: 'bottom' }) } return true
  }
  const drop = (r: Rider) => { riders.splice(riders.indexOf(r), 1); r.p.data.$rides = r.b.data.$ridden = false; if (r.b.alive && r.b.gun) { r.b.gun.paused = !!r.b.data.$held; r.b.gun.target = undefined } if (mine(r)) { ring?.removeFromParent(); bar?.remove(); ring = bar = undefined; g.render.pipeline.post.dof = blur; if (home) g.camera.follow(home.target, { ...home.o, distance: home.d, blend: 0.9 }); home = undefined } g.emit('ride_end', r.b, r.p) }
  if (!g.builders.length) warn('siege.ride(): there are no towers yet, so nobody can ride one.', 'Call g.builder() before s.ride().')
  for (const b of g.builders) b.extras.push((t) => t.gun && !off ? { item: { id: 'ride', icon: o.icon ?? 'gamepad', label: o.label ?? text`Ride` /* button: the player aims a tower himself, max 14 */, title: o.label ?? text`Take over` /* the player aims a tower himself */, text: text.n(seconds, { one: 'Aim it yourself for {count} second, more than twice as fast.', other: 'Aim it yourself for {count} seconds, more than twice as fast.' }), color: '#ffd84a', off: rest > 0 ? text`Again in ${Math.ceil(rest)} s` /* seconds */ : !t.ready || t.gun.paused ? text`Not now` /* it cannot be chosen at the moment */ : undefined }, run: (p) => { take(t, p) } } : undefined)
  g.update((dt) => {
    rest = Math.max(0, rest - dt); for (const r of [...riders]) {
      const { b, p } = r, gun = b.gun!; if (!b.alive || g.time >= r.until || g.over || (g.inputs.index.has('cancel') && p.input.pressed('cancel'))) { drop(r); continue } const I = p.input, move = I.move, far = gun.o.range * (o.reach ?? 1.8)
      if (Math.abs(move.x) + Math.abs(move.y) > 0.15) { const f = r.yaw, sn = Math.sin(f), c = Math.cos(f); r.aim.x += (-c * move.x + sn * move.y) * 9 * dt; r.aim.z += (sn * move.x + c * move.y) * 9 * dt } else if (I.pointer.active) { const q = I.pointer.ground; if (Number.isFinite(q.x)) r.aim.lerp(q, 1 - Math.exp(-14 * dt)) }
      const dx = r.aim.x - b.pos.x, dz = r.aim.z - b.pos.z, l = Math.hypot(dx, dz); if (l > far) { r.aim.x = b.pos.x + dx / l * far; r.aim.z = b.pos.z + dz / l * far } r.aim.y = g.groundAt(r.aim.x, r.aim.z); r.yaw = dampAngle(r.yaw, yawOf(dx, dz), 1.5, dt)
      let best: Entity | undefined, near = 1.5; for (const e of s.foes) { if (!e.alive || (gun.o.can && !gun.o.can(e))) continue; const d = Math.hypot(e.pos.x - r.aim.x, e.pos.z - r.aim.z); if (d < near) { near = d; best = e } } r.foe = best; gun.target = best
      if ((r.cool -= dt) <= 0 && best) { r.cool = 1 / ((gun.o.rate ?? 1) * gun.boost * (o.rate ?? 2.4)); if (gun.o.fire) gun.o.fire(best, b); else g.shoot({ from: b, at: best, damage: gun.o.damage, tag: 'enemy', homing: 8, speed: 20, ...gun.o.shot } as any); b.emit('fire', best) }
    }
  })
  const _a = new Vector3(), _b = new Vector3(); let eye: Vector3 | undefined, look = new Vector3()
  g.frame((dt) => {
    const r = riders.find(mine); if (!r) { eye = undefined; return } const t = r.b, back = 5.6, h = t.tallNow + 4.2, sn = Math.sin(r.yaw), c = Math.cos(r.yaw), k = 1 - Math.exp(-3.4 * dt); _a.set(t.pos.x - sn * back, t.pos.y + h, t.pos.z - c * back); _b.set(t.pos.x + sn * 4.5, t.pos.y + 0.6, t.pos.z + c * 4.5)
    if (!eye) { eye = g.camera.three.position.clone(); look.copy(g.camera.three.getWorldDirection(look).multiplyScalar(g.camera.focus || 10).add(eye)) } eye.lerp(_a, k); look.lerp(_b, k); g.camera.look(eye, look, 48); if (ring) { ring.position.set(r.aim.x, r.aim.y + 0.14, r.aim.z); const m = ring.material as MeshBasicMaterial; m.color.set(r.foe ? '#ff5a3a' : '#ffd84a'); ring.scale.setScalar(1 + Math.sin(g.time * 8) * 0.05 + (r.foe ? 0.25 : 0)) } const i = bar?.querySelector<HTMLElement>('i'); if (i) i.style.transform = `scaleX(${clamp((r.until - g.time) / seconds).toFixed(3)})`
  })
  return { take, now: () => { const b = g.builders.flatMap((x) => x.built).filter((x) => x.gun).sort((a, c) => c.gun!.total - a.gun!.total)[0]; return !!b && take(b) }, stop: () => { off = true; for (const r of [...riders]) drop(r) }, get on() { return riders.length > 0 } }
}
