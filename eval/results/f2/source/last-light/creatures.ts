import { THREE, type Game, type Character, type Level } from 'geco'
import { N, TIPS } from './data'

export type Light = { at: THREE.Vector3; e: any }
export type World = {
  g: Game; l: Level; hero: Character; torch?: ReturnType<Character['torch']>
  flares: Light[]; cell: (p: number[]) => THREE.Vector3
  /** Does a lamp of the station, a flare or the fire shine on this place? */ lit: (at: THREE.Vector3) => boolean
  foes: { listener?: Character; stills: Character[]; moths: Character[] }
}
const eye = (p: THREE.Vector3, h = 1.4) => new THREE.Vector3(p.x, p.y + h, p.z)
const open = (w: World, a: THREE.Vector3, b: THREE.Vector3) => w.g.physics.clear(eye(a), eye(b))
const hidden = (w: World) => !!w.hero.hiding
const hard = (g: Game) => ({ Easy: 0.8, Normal: 1, Hard: 1.2 })[g.option('difficulty') as string] ?? 1

/** Is it held in place: seen by the player, with light on it? */
export function held(w: World, e: Character) {
  const { hero } = w, d = hero.dist(e); if (d > 26) return true
  for (const f of w.flares) if (f.at.distanceTo(e.pos) < 5.5) return true
  const a = hero.aim, to = hero.dirTo(e), len = Math.hypot(a.x, a.z) || 1, off = Math.acos(Math.min(1, Math.max(-1, (a.x * to.x + a.z * to.z) / len)))
  if (off > (d < 1.6 ? 1.15 : 0.86) || !open(w, hero.pos, e.pos)) return false
  return w.lit(e.pos) || !!w.torch?.on && w.torch.charge > 0 && d < N.still.light && off < 0.62
}

/** Darker than the library has them: people under ice, not plaster. The material is shared, so once is enough. */
function frost(e: Character) { e.object.traverse((o: any) => { for (const m of [o.material].flat()) if (m?.color && !m.userData.frost) { m.userData.frost = true; m.color.multiplyScalar(0.42) } }) }

/** One of the crew, iced over. Moves only while no light falls on it, or nobody looks. */
export function still(w: World, cell: number[], pose: number, o: { id?: string; awake?: boolean; range?: number; yaw?: number } = {}) {
  const { g, hero } = w, k = hard(g)
  const e = g.character('real_frozen', { pos: w.cell(cell), rot: o.yaw ?? g.range(0, 6), hp: N.still.hp, speed: N.still.speed, team: 'foe', tag: ['enemy', 'still'], name: 'the Still' })
  frost(e); e.rest = 'freeze_' + pose; e.data.awake = o.awake ?? false; e.data.held = true; e.weight = 0.15; let ready = 0.6, creak = 0, shape = pose; const home = e.data.home = w.cell(cell)
  e.update = (dt: number) => {
    if (!e.alive || g.over || !hero.alive) return
    const d = hero.dist(e), near = d < (o.range ?? N.still.range) + (e.data.met ? 4 : 0), away = home.distanceTo(hero.pos) > 13
    // Each keeps to its own part of the station, and no more than two stand round you: nobody is ever walled in.
    const crowd = d > 3.4 && w.foes.stills.filter((x) => x !== e && x.alive && hero.dist(x) < 3.4).length > 1
    const seen = !e.data.awake || held(w, e), back = !seen && away && home.distanceTo(e.pos) > 1.5
    if (back) { e.data.held = true; if (g.clock.tick % 20 === 0) e.goTo(home, { near: 0.6, speed: 1.6 }); return }
    if (seen || !near || away || crowd || hidden(w) || (hero as any).steers === false) {
      if (!e.data.held || !e.data.set) { e.data.set = e.data.held = true; e.stop(); e.vel.set(0, 0, 0); shape = d < 3 ? [1, 9, 2][shape % 3] : 1 + (shape + 2) % 10; e.rest = 'freeze_' + shape; if (d < 7 && e.data.met) g.sfx('ice_crack', { at: e, volume: 0.7 }) }
      if (d > 1.1) e.rooted = Math.max(e.rooted, 0.05); ready = Math.max(ready, 0.3); return
    }
    e.data.held = e.data.set = false; ready -= dt; creak -= dt; if (ready > 0) return
    e.data.met = true; if (creak <= 0) { creak = g.range(0.7, 1.3); g.sfx(g.pick(['ice_crack_1', 'ice_crack_2', 'metal_scrape_1']), { at: e, volume: 0.75, pitch: 0.8 }) }
    if (d > 1.25) { if (g.clock.tick % 10 === 0) e.goTo(hero, { near: 0.8, speed: N.still.speed * k }) }
    else { ready = 3.2; e.stop(); e.rest = 'freeze_1'; g.sfx('ice_crack_3', { at: e }); hero.hurt(N.still.damage * k, { from: e, push: 5 }); w.g.lastTip = TIPS.still }
  }
  e.on('death', () => { if (o.id) g.state.dead[o.id] = true; g.sfx('magic_ice_shatter', { at: e }); g.fx('wound_ice', e.center, { scale: 2 }); g.fx('debris', e.center, { color: '#cfe8f2' }) })
  w.foes.stills.push(e); return e
}

/** The Moth: follows light and nothing else. In the dark it goes back to its lamp. */
export function moth(w: World, home: number[], o: { id?: string; awake?: boolean } = {}) {
  const { g, hero } = w, k = hard(g), lair = w.cell(home)
  const e = g.character('real_pall', { pos: lair.clone(), hp: N.moth.hp, speed: 2, team: 'foe', tag: ['enemy', 'moth'], name: 'the Moth' })
  const glow = g.light({ on: e, pos: [0, 1.7, 0.2], color: '#cfe4ff', power: 0.32, range: 4.5, flicker: 0.35 }), M = e.data; Object.assign(M, { mood: 'drift', awake: o.awake ?? true, home: lair, last: lair.clone(), t: 0, cool: 0 })
  g.sfx('cloth_flap', { at: e, loop: true, range: 11, volume: 0.5, pitch: 0.6 })
  let cry = 0, blow = 0, think = 0
  const say = (n: string, p = 1) => { if (cry <= 0) { cry = 5; g.sfx(n, { at: e, pitch: p }) } }
  const turn = (m: string) => { if (M.mood === m) return; M.mood = m; M.t = 0; if (m === 'hunt') { say('monster_scream', 1.35); e.play('pall_open'); g.emit('spotted', e) } }
  e.on('hurt', () => { if (hero.alive) { M.last.copy(hero.pos); M.t = 0; M.mood = 'seek' } })
  e.on('death', () => { if (o.id) g.state.dead[o.id] = true; glow.remove(); g.fx('wound_ash', e.center, { scale: 2 }) })
  e.update = (dt: number) => {
    glow.power = e.alive ? (M.mood === 'hunt' ? 0.6 : 0.32) : 0
    if (!e.alive || g.over || !M.awake || !hero.alive) return
    cry -= dt; M.cool -= dt; M.t += dt; think -= dt
    if (blow > 0) { blow -= dt; e.face(hero, 9, dt); if (blow <= 0 && hero.dist(e) < 1.95 && !hidden(w)) { hero.hurt(N.moth.damage * k, { from: e, push: 6 }); g.lastTip = TIPS.moth } return }
    const d = hero.dist(e), lit = !!w.torch?.on && w.torch.charge > 0 && !hidden(w) && (hero as any).steers !== false
    if (think <= 0) {
      think = 0.2
      // The brighter thing first: a flare, then your torch, then its lamp.
      const f = w.flares.filter((x) => x.at.distanceTo(e.pos) < 24).sort((a, b) => a.at.distanceTo(e.pos) - b.at.distanceTo(e.pos))[0]
      if (f) { turn('lured'); if (f.at.distanceTo(e.pos) > 1.6) e.goTo(f.at, { near: 1.2, speed: N.moth.speed * 0.9 }); else e.stop(); M.last.copy(f.at); return }
      if (lit && d < N.moth.sight && (d < 3 || open(w, e.pos, hero.pos))) { if (M.mood !== 'hunt' && M.mood !== 'eye') { turn('eye'); e.stop(); say('monster_growl', 1.4) } M.last.copy(hero.pos) }
      else if (M.mood === 'hunt' || M.mood === 'eye' || M.mood === 'lured') { turn('seek') }
      if (M.mood === 'hunt') e.goTo(hero, { near: 0.9, speed: N.moth.speed * k })
      if (M.mood === 'seek') { if (e.dist(M.last) > 1) e.goTo(M.last, { near: 0.6, speed: 2.4 }); else e.stop(); if (M.t > 4.5) turn('drift') }
      if (M.mood === 'drift') { if (e.dist(M.home) > 3.2) e.goTo(M.home, { near: 1, speed: 1.7 }); else if (g.chance(0.05)) e.goTo([M.home.x + g.range(-2.4, 2.4), M.home.z + g.range(-2.4, 2.4)], { speed: 1.1 }) }
    }
    if (M.mood === 'eye') { e.face(hero, 5, dt); if (M.t > 1.1) turn('hunt') }
    if (d < 1.7 && M.cool <= 0 && !hidden(w) && (M.mood === 'hunt' || M.mood === 'eye' || M.mood === 'seek' && d < 1.2)) { M.cool = 2; blow = 0.5; e.stop(); e.play('lunge'); say('monster_growl', 1.2) }
  }
  w.foes.moths.push(e); return e
}

/** The Listener: blind, and hears everything. The engine paces its visits. */
export function listener(w: World, cell: number[]) {
  const { g } = w, k = hard(g)
  const e = g.character('real_gaunt', { pos: w.cell(cell), hp: N.listener.hp, team: 'foe', tag: ['enemy', 'listener'], name: 'the Listener' })
  g.sfx('breath_mask_loop', { at: e, loop: true, range: 12, volume: 0.7, pitch: 0.62 })
  e.on('attack', () => { g.lastTip = TIPS.listener })
  e.on('death', () => { w.foes.listener = undefined })
  /** Calm visits, as the engine paces them, or with false straight after every noise. */ e.data.hunt = (hunts = true) => g.brain(e, { kind: 'hunter', hunts, damage: N.listener.damage * k, speed: N.listener.speed * (0.9 + 0.1 * k), roam: 12 })
  w.foes.listener = e; return e
}
declare module 'geco' { interface Game { lastTip?: string } }
