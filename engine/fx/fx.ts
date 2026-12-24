// Effects: particles, trails, beams, marks, after-images, shockwaves, and what the whole screen feels.
import { DepthTexture, NearestFilter, OrthographicCamera, Scene, UnsignedIntType, Vector3, WebGLRenderTarget, type Camera, type Object3D, type Texture } from 'three'
import type { Game, Plugin } from '../game'
import type { Entity } from '../core/entity'
import { check, pickNamed } from '../core/errors'
import { toVec, type Place, type Tint } from '../core/math'
import { GLOBALS, setColor } from '../render/chunks'
import { drawAtlas, LAYERS, type Book } from './atlas'
import { Bends } from './bend'
import { Decals, type Decal, type DecalName, type DecalOptions, type Telegraph, type TelegraphOptions } from './decals'
import { Effects, type Effect, type FxOptions } from './effects'
import { Ghosts, type GhostOptions } from './ghosts'
import { lightUniforms, MAX_LAMPS } from './particles'
import { PRESETS, RUSH } from './presets'
import type { FxRecipeOptions } from './recipe'
import { Ribbons, type Beam, type BeamOptions, type Trail, type TrailOptions } from './ribbons'
import { explode, Screen, type ExplodeOptions } from './screen'

export type FxName = keyof typeof PRESETS
export { Effect } from './effects'
export { Decal, Telegraph } from './decals'
export { Beam, Trail } from './ribbons'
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
}
declare module '../game' {
  interface Game {
    /** Plays an effect at a place or on an entity: g.fx('explosion', pos, { scale: 2 }). Lasting ones run until stop(). All names: ./geco docs fx. g.fx.define(name, recipe) makes your own, g.fx.recipe(name) gives a copy of one to change, g.fx.names() lists them. */
    fx: ((name: FxName | (string & {}), at: Place | Entity, o?: FxOptions) => Effect) & { define(name: string, recipe: FxRecipeOptions): void; recipe(name: string): FxRecipeOptions; names(): string[]; system: Effects }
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
    /** A growing ring that bends the air and sweeps the ground. Only for looks. */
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

let shared: Record<string, { value: any }>, sys: Effects, decals: Decals, ribbons: Ribbons, ghosts: Ghosts, bends: Bends, screen: Screen, ready = false, opening = true
const _v = new Vector3()
/** Sun, sky and lamps as they are now, for everything drawn by hand in the late pass. */
function lightUp(g: Game, cam: Camera) {
  const r = g.render, U = shared, env = g.scene.environment as any, mv = cam.matrixWorldInverse
  U.uEnv.value = env; U.uEnvK.value.set(env ? g.scene.environmentIntensity : 0, env ? Math.max(0, (env.mipmaps?.length ?? 1) - 1) : 0, 0, 0)
  const h = r.hemi.intensity / Math.PI; setColor(U.uHemiUp, r.hemi.color, h); setColor(U.uHemiDown, r.hemi.groundColor, h); if (!env && h === 0) { U.uHemiUp.value.setScalar(0.25); U.uHemiDown.value.setScalar(0.12) }
  const s = r.sun.shadow as any, on = r.sun.castShadow && r.sun.intensity > 0 && !!s.map?.depthTexture; U.uSunOn.value = on ? 1 : 0; U.uSunMap.value = on ? s.map.depthTexture : null
  if (on) for (let i = 0; i < 2; i++) { U.uSunMat.value[i].copy(s.getMatrix(i)); U.uSunCas.value[i].copy(s._cascadeData[i]) }
  U.uSunV.value.copy(GLOBALS.gSunDir.value).transformDirection(mv); U.uUpV.value.set(0, 1, 0).transformDirection(mv)
  const eye = _v.setFromMatrixPosition(cam.matrixWorld), list = r.lamps.filter((l) => l.alive && l.enabled && l.power > 0.002).map((l) => [l._w.distanceTo(eye) - l.range - l.power, l] as const).sort((a, b) => a[0] - b[0])
  for (let i = 0; i < MAX_LAMPS; i++) {
    const l = list[i]?.[1]; if (!l) { U.uLampP.value[i].set(0, -1e4, 0, 0); continue }
    U.uLampP.value[i].set(l._w.x, l._w.y, l._w.z, l.range); const k = l.power * l._f * (l.cone ? 60 : 14 * l._level); U.uLampC.value[i].set(l.color.r * k, l.color.g * k, l.color.b * k, 0)
    if (l.cone) U.uLampD.value[i].set(l.dir.x, l.dir.y, l.dir.z, Math.cos(l.cone / 2)); else U.uLampD.value[i].set(0, 0, 0, -2)
  }
  U.uToon.value.set({ toon: 1, retro: 0.6, blueprint: 1, candy: 0.55, clay: 0.75 }[r.lookName as string] ?? 0, 0, r.lookName === 'toon' ? 1 : 0, 0); const ink = r.pipeline.post.inkColor; U.uInk.value.set(ink[0] ** 2.2, ink[1] ** 2.2, ink[2] ** 2.2)
}

let spare: WebGLRenderTarget | undefined
/** Without MSAA the scene may be drawn straight into the depth texture, which may then not be read. In that case this makes a copy. */
function safeDepth(g: Game) {
  const gl = g.render.gl, L = g.render.pipeline.lateUniforms.tDepth, t = gl.getRenderTarget(); if (!t || t.samples || t.depthTexture !== L.value) return
  if (!spare || spare.width !== t.width || spare.height !== t.height) { spare?.depthTexture?.dispose(); spare?.dispose(); spare = new WebGLRenderTarget(t.width, t.height); const d = spare.depthTexture = new DepthTexture(t.width, t.height, UnsignedIntType); d.minFilter = d.magFilter = NearestFilter; gl.initRenderTarget(spare) }
  const c = gl.getContext() as WebGL2RenderingContext, frame = (x: WebGLRenderTarget) => (gl.properties.get(x) as any).__webglFramebuffer, w = t.width, h = t.height
  gl.state.bindFramebuffer(c.READ_FRAMEBUFFER, frame(t)); gl.state.bindFramebuffer(c.DRAW_FRAMEBUFFER, frame(spare)); c.blitFramebuffer(0, 0, w, h, 0, 0, w, h, c.DEPTH_BUFFER_BIT, c.NEAREST)
  gl.state.bindFramebuffer(c.READ_FRAMEBUFFER, null); gl.setRenderTarget(t); L.value = spare.depthTexture
}

export const fxPlugin: Plugin = {
  name: 'fx', order: 20,
  async install(g) {
    const pipe = g.render.pipeline, q = g.render.quality.name, L = pipe.lateUniforms, gl = g.render.gl
    shared = { ...lightUniforms(), uAtlas: { value: null }, uNoise: { value: null }, tDepth: L.tDepth, uNearFar: L.uNearFar, uRes: L.uRes }
    const floor = (p: Vector3, up?: number) => sys.floorAt(p, up)
    sys = new Effects(g, shared, { low: 1500, medium: 3500, high: 7000, ultra: 10000 }[q] ?? 7000); decals = sys.decals = new Decals(g, shared, floor); ribbons = sys.ribbons = new Ribbons(g, shared, floor); bends = sys.bends = new Bends(g, shared); ghosts = new Ghosts(g, pipe.late); screen = new Screen(g)
    for (const k in PRESETS) sys.define(k, (PRESETS as any)[k], true); sys.define('_rush', RUSH, true)
    // Library flipbooks named in the game's code join the built-in pictures.
    const books: Book[] = []; let at = LAYERS
    for (const name of g.assets.names('flipbook')) {
      const m = g.assets.meta('flipbook', name)!, frames = Math.min(m.frames, 250 - at), kind = m.heat ? 1 : m.grey ? 0 : 2; if (frames < 1 || !m.cols) continue
      books.push({ map: await g.assets.decodeTexture('flipbook', name), cols: m.cols, rows: m.rows, frames, kind }); sys.books.set(name, { layer: at, layers: frames, kind, loops: m.loop ? (m.fps ?? 16) / m.frames : 0, tall: 1 / (m.aspect ?? 1), foot: !!m.foot }); at += frames
    }
    // Shaders are compiled ahead, in the background, so the first explosion does not stutter.
    const all = new Scene(); all.add(sys.particles.mesh, ribbons.mesh, bends.mesh, ...[...decals.groups.values()].map((x) => x.mesh)); const cam = new OrthographicCamera(); void gl.compileAsync(all, cam).then(() => all.clear())
    if ((globalThis as any).__portFx) drawAtlas(gl, q === 'low' ? 96 : q === 'medium' ? 128 : 256, books, (a, n) => { shared.uAtlas.value = a; shared.uNoise.value = n; ready = true }, g.tool.hold ? undefined : (draw) => g.render.due.push(draw))
    g.fx = Object.assign((name: string, at: Place | Entity, o?: FxOptions) => sys.play(name, at, o), { define: (n: string, r: FxRecipeOptions) => sys.define(n, r), names: () => [...sys.recipes.keys()].filter((k) => k[0] !== '_'), recipe: (n: string) => structuredClone(pickNamed(Object.fromEntries(sys.recipes), n, 'effect', 'g.fx.recipe')), system: sys }) as Game['fx']
    g.trail = (what, o) => ribbons.trail(what, o); g.beam = (from, to, o) => ribbons.beam(from, to, o); g.decal = (name, at, o) => decals.add(name, at, o); g.telegraph = (o) => decals.telegraph(o ?? {}); g.ghost = (e, o) => ghosts.ask(e, o)
    g.shockwave = (at, o = {}) => { check(o, 'ShockwaveOptions', 'g.shockwave'); const p = toVec(at as Place, new Vector3(), (x, z) => g.groundAt(x, z), 'g.shockwave'), r = o.r ?? 5; g.fx(o.dust === false ? 'pulse' : 'shockwave', p, { scale: r / 5, color: o.color }); if (o.bend !== 0) bends.add(p, r, o.seconds ?? 0.5, o.bend ?? 1) }
    g.explode = (at, o) => explode(g, at, o)
    g.shake = (amount = 0.5, at) => sys.shake(amount, at ? toVec(at) : undefined); g.flash = (c, a, s) => screen.flash(c, a, s); g.slowmo = (k, s) => screen.slowmo(k, s); g.hitstop = (s) => screen.hitstop(s); g.rush = (a, s) => screen.speed(a, s)
    const late = pipe.late, before = late.onBeforeRender
    late.onBeforeRender = function (this: any, ...a: any[]) { (before as any)?.apply(this, a); const cam = a[2] as Camera; if ((globalThis as any).__portFx && late.children.length) { safeDepth(g); lightUp(g, cam); sys.particles.view(cam); decals.view(cam) } } as any
  },
  sceneStart() { screen.reset(); opening = true },
  sceneReady() { sys.bits.ready() },
  tick() { screen.tick() },
  frame(g, dt) {
    const late = g.render.pipeline.late, show = (m: Object3D, on: boolean) => { if (on !== (m.parent === late)) { if (on) late.add(m); else late.remove(m) } }
    if (opening) { opening = false; sys.warmUp() }
    const rush = screen.frame(dt); if (rush > 0.25 && !g.paused) sys.streaks(dt, rush)
    const step = sys.frame(dt, screen.stopped); decals.frame(step); ribbons.frame(step); ghosts.frame(step); bends.frame(step)
    show(sys.particles.mesh, ready && sys.particles.n > 0); show(ribbons.mesh, ready && ribbons.busy); show(bends.mesh, bends.busy)
    const marks = decals.list; for (const [k, x] of decals.groups) show(x.mesh, ready && marks.some((d) => k === (d._tex ? `${d._glow ? 'glow' : 'paint'}${d._tex.uuid}` : d._glow ? 'glow' : 'paint')))
  },
  sceneEnd() { sys.clear(); decals.clear(); ribbons.clear(); ghosts.clear(); bends.clear() },
}
