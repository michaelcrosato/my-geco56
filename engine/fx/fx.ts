// Effects: particles, trails, beams, marks, after-images, shockwaves, and what the whole screen feels.
import { Vector3, type Object3D, type Texture } from 'three'
import type { Game, Plugin } from '../game'
import type { Entity } from '../core/entity'
import { check, pickNamed } from '../core/errors'
import { toVec, type Place, type Tint } from '../core/math'
import { PICTURES } from '../gpu/globals'
import { face } from '../render/pipeline'
import type { CameraRig } from '../render/camera'
import { Atlas, LAYERS, type Book } from './atlas'
import { Beacons, type Beacon, type BeaconOptions } from './beacon'
import { Bends } from './bend'
import { Clear } from './clear'
import { Decals, type Decal, type DecalName, type DecalOptions, type Telegraph, type TelegraphOptions } from './decals'
import { Effects, type Effect, type FxOptions } from './effects'
import { Ghosts, type GhostOptions } from './ghosts'
import { fxUniforms } from './particles'
import { AIRS, PAST, POOL, PRESETS, RUSH } from './presets'
import type { BookInfo, FxRecipeOptions } from './recipe'
import { Ribbons, type Beam, type BeamOptions, type Trail, type TrailOptions } from './ribbons'
import { explode, Screen, type ExplodeOptions } from './screen'
import { Ring } from '../kit/ring'

export type FxName = keyof typeof PRESETS
export { Effect } from './effects'
export { Decal, Telegraph } from './decals'
export { Beam, Trail } from './ribbons'
export { Beacon } from './beacon'
export type { BeaconOptions } from './beacon'
export type { FxOptions } from './effects'
export type { DecalName, DecalOptions, TelegraphOptions } from './decals'
export type { BeamOptions, TrailOptions } from './ribbons'
export type { GhostOptions } from './ghosts'
export type { ExplodeOptions } from './screen'
export type { FxCurve, FxLayerOptions, FxLightOptions, FxRange, FxRecipeOptions } from './recipe'

export interface ShockwaveOptions {
  /** How far it reaches, in metres. Default 5. */
  r?: number
  color?: Tint
  /** Seconds it takes. Default 0.5. */
  seconds?: number
  /** How strongly it bends the picture, 0..2. Default 1. */
  bend?: number
  /** Kicks up dust along the ground. Default true. */
  dust?: boolean
  /** Throws whoever it reaches, this hard, from 0 to 1 as in g.blow: then it is part of the rules, runs at 9 metres per second, and one can jump over it. Without power it is only for looks. */
  power?: number
  /** Health it takes. */
  damage?: number
  /** With power: false for one that cannot be jumped over. */
  jump?: boolean
  /** With power: who caused it. Neither they nor their team are thrown. */
  from?: Entity
  /** With power: whom it throws, by tag. Default 'player'. */
  by?: string
  /** With power: runs for each it reaches. If it returns false, they are not thrown. */
  hit?: (who: any) => any
}
declare module '../game' {
  interface Game {
    /** Plays an effect at a place or on an entity: g.fx('explosion', pos, { scale: 2 }). Lasting ones run until stop(). All names: ./geco docs fx. g.fx.define(name, recipe) makes your own, g.fx.recipe(name) gives a copy of one to change, g.fx.names() lists them. g.fx.beacon(place, { color, tall }) sets up a pillar of light that is seen from far away, until stop(). */
    fx: ((name: FxName | (string & {}), at: Place | Entity, o?: FxOptions) => Effect) & { define(name: string, recipe: FxRecipeOptions): void; recipe(name: string): FxRecipeOptions; names(): string[]; beacon(at: Place | Entity, o?: BeaconOptions): Beacon; system: Effects }
    /** A tail behind something that moves: a projectile, a dash, tyres, or a blade (give from and to). */
    trail(what: Entity | Object3D | (() => Place), o?: TrailOptions): Trail
    /** A laser, a lightning bolt or a stream between two places or entities. */
    beam(from: Place | Entity, to: Place | Entity, o?: BeamOptions): Beam
    /** Leaves a mark on the ground or a wall: scorch, crack, splat, foot, circle, target …, or any library texture. */
    decal(name: DecalName | (string & {}) | Texture, at: Place | Entity, o?: DecalOptions): Decal
    /** Warns of an attack on the ground: const t = g.telegraph({ shape: 'circle', at, size: 3, seconds: 1 }); await t; for (const p of t.inside('player')) p.hurt(20) */
    telegraph(o: TelegraphOptions): Telegraph
    /** Leaves pale copies of a thing behind it, for dashes and blinks: g.ghost(hero, { color: 'cyan', count: 5 }). */
    ghost(e: Entity, o?: GhostOptions): void
    /** A growing ring that bends the air and sweeps the ground: g.shockwave(pos, { r: 6 }). With power it throws whoever does not jump over it: g.shockwave(ogre, { r: 9, power: 0.6, from: ogre }). */
    shockwave(at: Place | Entity, o?: ShockwaveOptions): void
    /** An explosion with everything: effect, sound, shake, damage that falls off, and a push. Returns what it hit. */
    explode(at: Place, o?: ExplodeOptions): Entity[]
    /** Shakes the camera: 0.2 a step, 0.5 a hit, 1 a disaster. Give a place to make it weaker from far away. */
    shake(amount?: number, at?: Place): void
    /** Fills the screen with a colour that fades: g.flash('white', 0.6, 0.3). */
    flash(color?: Tint, amount?: number, seconds?: number): void
    /** Slow motion, eased in and out: g.slowmo(0.3, 1) runs at a third of the speed for one real second. */
    slowmo(scale?: number, seconds?: number): void
    /** Freezes the game for an instant, so that a hit lands: 0.05 light, 0.12 heavy. */
    hitstop(seconds?: number): void
    /** The feeling of speed: the picture streaks at its edges. 0..1, until you change it, or for some seconds. */
    rush(amount?: number, seconds?: number): void
  }
}

let sys: Effects, atlas: Atlas, decals: Decals, ribbons: Ribbons, ghosts: Ghosts, bends: Bends, beacons: Beacons, clear: Clear, screen: Screen, opening = true
/** What all of them share, and how hard cartoon looks draw their edges. */
const shared = fxUniforms(), CRISP: Record<string, number> = { toon: 1, retro: 0.6, blueprint: 1, candy: 0.55, clay: 0.75 }

/** Library flipbooks named in the game's code join the built-in pictures: what they are, and where each lies. */
async function flipbooks(g: Game) {
  const books: Book[] = [], places: [string, BookInfo][] = []; let at = LAYERS
  for (const name of g.assets.names('flipbook')) {
    const m = g.assets.meta('flipbook', name)!, frames = Math.min(m.frames, 250 - at), kind = m.heat ? 1 : m.grey ? 0 : 2; if (frames < 1 || !m.cols) continue
    books.push({ map: await g.assets.decodeTexture('flipbook', name), cols: m.cols, rows: m.rows, frames, kind }); places.push([name, { layer: at, layers: frames, kind, loops: m.loop ? (m.fps ?? 16) / m.frames : 0, tall: 1 / (m.aspect ?? 1), foot: !!m.foot }]); at += frames
  }
  return { books, places }
}

export const fxPlugin: Plugin = {
  name: 'fx', order: 20,
  async install(g) {
    const pipe = g.render.pipeline, q = g.render.quality.name, floor = (p: Vector3, up?: number) => sys.floorAt(p, up)
    sys = new Effects(g, shared, { low: 1500, medium: 3500, high: 7000, ultra: 10000 }[q] ?? 7000); decals = sys.decals = new Decals(g, shared, floor); ribbons = sys.ribbons = new Ribbons(g, shared, floor); bends = sys.bends = new Bends(g); ghosts = new Ghosts(g, pipe.late); beacons = new Beacons(g, shared, sys, decals); clear = sys.sight = new Clear(g, sys); screen = new Screen(g); for (const m of [sys.particles.mesh, sys.swarm.mesh, ribbons.mesh]) m.userData.effect = true // heroes and foes are seen through them: see clear.ts
    // Swarms move when everything solid is drawn: what is seen then is what they bounce off. Nobody waits for their shaders: until they are there the processor shows a few.
    pipe.stages.solid.push(Object.assign((p: typeof pipe) => sys.swarm.run(p, g.entities, (g.render.whole ? g.render.rigs.slice(0, 1) : g.render.rigs).map((r) => r.three)), { stays: true })); pipe.later(() => { sys.swarm.waits = false; if (!g.tool.hold) sys.swarm.make() })
    for (const k in PRESETS) sys.define(k, (PRESETS as any)[k], true); for (const k in AIRS) sys.define(k, AIRS[k], true); sys.define('_rush', RUSH, true); sys.define('_past', PAST, true); sys.define('_pool', POOL, true)
    const { books, places } = await flipbooks(g); for (const [k, x] of places) sys.books.set(k, x)
    // The pictures are painted as soon as the shaders for that are there; until then they are empty, and nobody waits: the first picture of a game needs none of them.
    atlas = new Atlas(pipe, q === 'low' ? 96 : q === 'medium' ? 128 : 256, books); shared.atlas.value = atlas.pictures; shared.noisy.value = atlas.noise
    pipe.later(() => g.render.soon(atlas.shaders.map((x) => [x, face(atlas.pictures)]), () => atlas.paint(books)))
    g.fx = Object.assign((name: string, at: Place | Entity, o?: FxOptions) => sys.play(name, at, o), { define: (n: string, r: FxRecipeOptions) => sys.define(n, r), names: () => [...sys.recipes.keys()].filter((k) => k[0] !== '_'), recipe: (n: string) => structuredClone(pickNamed(Object.fromEntries(sys.recipes), n, 'effect', 'g.fx.recipe')), beacon: (at: Place | Entity, o?: BeaconOptions) => beacons.add(at, o), system: sys }) as Game['fx']
    g.trail = (what, o) => ribbons.trail(what, o); g.beam = (from, to, o) => ribbons.beam(from, to, o); g.decal = (name, at, o) => decals.add(name, at, o); g.telegraph = (o) => decals.telegraph(o ?? {}); g.ghost = ((e: Entity, o?: GhostOptions) => ghosts.ask(e, o)) as Game['ghost']
    g.shockwave = (at, o = {}) => { check(o, 'ShockwaveOptions', 'g.shockwave'); const p = toVec(at as Place, new Vector3(), (x, z) => g.groundAt(x, z), 'g.shockwave'), r = o.r ?? 5; sys.swarm.blast(p, r); if (o.power !== undefined || o.damage) { const seconds = o.seconds ?? r / 9; new Ring(g, p, { r, speed: r / seconds, power: o.power ?? 0.4, damage: o.damage, jump: o.jump !== false, from: o.from, by: o.by ?? 'player', color: o.color ?? '#ffb347', hit: o.hit }); g.fx('land', p, { scale: 1.6 }); if (o.bend !== 0) bends.add(p, r, seconds, (o.bend ?? 1) * 0.6); return } g.fx(o.dust === false ? 'pulse' : 'shockwave', p, { scale: r / 5, color: o.color }); if (o.bend !== 0) bends.add(p, r, o.seconds ?? 0.5, o.bend ?? 1) }
    g.explode = (at, o) => explode(g, at, o)
    g.shake = (amount = 0.5, at) => sys.shake(amount, at ? toVec(at) : undefined); g.flash = (c, a, s) => screen.flash(c, a, s); g.slowmo = (k, s) => screen.slowmo(k, s); g.hitstop = (s) => screen.hitstop(s); g._lag = (k) => screen.lag(k); g.rush = (a, s) => screen.speed(a, s)
  },
  sceneStart(g) {
    screen.reset(); opening = true
    // Every eye sees the particles from far to near, and only the marks before it.
    g.on('view', (rig: CameraRig) => { const cam = rig.three; cam.updateMatrixWorld(); sys.particles.view(cam); sys.swarm.mesh.visible = sys.swarm.busy; decals.view(cam); ribbons.mesh.visible = ribbons.busy; bends.mesh.visible = bends.busy })
  },
  /** All of them take their places, seen or not, while the scene is made ready: so their shaders are there before the first shot. */
  sceneReady(g) { ghosts.ready(); const P = g.render.pipeline, all = [bends.mesh, ...[...decals.groups.values()].flatMap((x) => x.meshes), ribbons.mesh, beacons.mesh, sys.particles.mesh, ...(sys.swarm.able ? [sys.swarm.mesh] : [])]; P.late.add(...all); void P.foresee([...all, ...sys.bits.ready()], g.camera.three) },
  tick() { screen.tick() },
  frame(g, dt) {
    if (opening) { opening = false; sys.warmUp() }
    const r = g.render, ink = r.pipeline.post.inkColor; shared.crisp.value = CRISP[r.lookName] ?? 0; shared.ink.value.set(ink[0] ** 2.2, ink[1] ** 2.2, ink[2] ** 2.2, r.lookName === 'toon' ? 1 : 0); shared.bare.value = PICTURES.envMap.value || r.hemi.intensity > 0 ? 0 : 1
    const rush = screen.frame(dt); if (rush > 0.25 && !g.paused) sys.streaks(dt, rush)
    const step = sys.frame(dt, screen.stopped); decals.frame(step); ribbons.frame(step); ghosts.frame(step); bends.frame(step); beacons.frame(step); clear.frame(dt)
  },
  /** Another graphics card has taken the place of a lost one: it has none of the pictures. */
  async card(g) { sys?.swarm.renew(); atlas?.paint((await flipbooks(g)).books) /* it may be lost before there is any */ },
  sceneEnd() { sys.clear(); decals.clear(); ribbons.clear(); ghosts.clear(); bends.clear(); beacons.clear(); clear.clear() },
}
