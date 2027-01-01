import { Object3D, Raycaster, Scene, Vector3 } from 'three'
import { Clock, HZ, STEP, type Handle, type TweenOptions } from './core/time'
import { Entity, misheard, unnumbered, type EntityEvent, type EntityOptions, type Shows } from './core/entity'
import { check, fail, guard, report, reports, setReportClock, suggest, warn, legless } from './core/errors'
import { Rng, fxRng, toVec, type Place, type Tint } from './core/math'
import { open as openThreads } from './core/aside'
import { Assets } from './core/assets'
import { makeSave } from './core/save'
import { loading, mark, type SceneChangeOptions } from './core/loading'
import * as visits from './core/visits'
import { giveBack } from './render/spent'
import { openCard } from './gpu/card'
import type { BodyOptions } from './physics/physics'
import type { PropOptions, Steered } from './world/props'
import type { Hero } from './char/hero'
import { shown, sourceOf } from './ui/lines'

/**
 * A part of the engine, or one of your own. Every feature is one of these:
 * install() adds methods to g, the hooks run at the right moments.
 */
export interface Plugin {
  name: string
  /** When its step and frame hooks run compared with the others: lower is earlier. Input is -50, most parts 0, camera 50, sound 70, interface 80. */
  order?: number
  /** As soon as the program runs, while the graphics card is still being opened and the page has little to do: begin here what takes long and needs nobody else, and let install wait for it. */
  early?(g: Game): void
  /** Once, before the first scene. Add methods to g here. */
  install?(g: Game): void | Promise<void>
  /** Before a scene's own function runs. */
  sceneStart?(g: Game): void
  /** After a scene's own function has run. */
  sceneReady?(g: Game): void
  /** After that, before anybody sees the scene: for what takes long and can be done in slices, while the loading screen goes on. */
  sceneBuilt?(g: Game): Promise<void> | void
  /** Every step, before entities. */
  tick?(g: Game, dt: number): void
  /** Every step, after entities and physics. */
  postTick?(g: Game, dt: number): void
  /** Every drawn frame, before drawing. dt is real seconds; alpha is how far we are between two steps. */
  frame?(g: Game, dt: number, alpha: number): void
  /** Draws the frame, when the cameras have moved. The renderer does this; other parts rarely need it. */
  draw?(g: Game, dt: number): void
  /** When a scene ends: clean up everything that belonged to it. */
  sceneEnd?(g: Game): void
  /** The graphics card was lost and another took its place: paint again what only the old one had, and what Sheet.again does not bring back by itself. */
  card?(g: Game): void | Promise<void>
}
export interface SceneHooks { update?: (dt: number) => void; frame?: (dt: number) => void; end?: () => void }
/** What a scene gives back: a function to run on every step, or hooks. */
type SceneRuns = void | ((dt: number) => void) | SceneHooks
/**
 * Builds a scene: a level, a menu, a shop. Return a function to run on every step, or hooks. One that takes long may be a generator: *play(g) { yield 'Carving the island'; … }.
 * Each yield tells the loading screen what comes next, or how far it is (0..1). An async scene is waited for as well, until it waits itself for time or for the player.
 */
export type SceneFn = (g: Game, params: any) => SceneRuns | Promise<SceneRuns> | Generator<string | number | void, any, any> | AsyncGenerator<string | number | void, any, any>

export interface AssetsOptions {
  /** The only library assets to pack, whatever other words your code has: names, with a kind in front if several share it ('model:fox'), and patterns ('sfx:ui_*'). What they need comes along, and your own files always do. */
  only: string[]
}
/** The game's description. Modules add their own options to it (see docs: game). */
export interface GameConfig {
  /** Shown on the title screen and in the browser tab. */
  title: string
  /** One line under the title. */
  tagline?: string
  /** The scenes by name. 'play' starts when the player presses Play. */
  scenes?: Record<string, SceneFn>
  /** Short for scenes: { play }. */
  play?: SceneFn
  /** Runs on every step of every scene. */
  update?: (g: Game, dt: number) => void
  /** Library assets whose names your code puts together while running: 'tree_*'. With ! in front they stay out: '!music:*'. { only: ['fox', 'sfx:ui_*'] } packs nothing but these and what they need. */
  assets?: string[] | AssetsOptions
  /** Extra parts, or replacements for built-in parts with the same name. */
  plugins?: Plugin[]
  /** Starting values for g.save, which is kept between visits. */
  save?: Record<string, any>
  /** Any number or text. The same seed plays out the same way. Default: a new one each time. */
  seed?: number | string
}

/** three.js leaves shadows off, and most who add a thing of their own forget them. Whoever has thought of them is left alone. */
function throwShadows(object: Object3D) { let own = false; const all: any[] = []; object.traverse((x: any) => { own ||= x.castShadow; if (x.isMesh) all.push(x) }); if (!own) for (const x of all) x.castShadow = [x.material].flat().some((m) => m && !m.transparent && !m.isShader && m.type !== 'MeshBasicMaterial') }
/** The whole game, passed to every scene as g. */
export class Game {
  /** The three.js scene. Add anything you like to it; it is emptied when the scene changes. */
  readonly scene = new Scene()
  readonly clock = new Clock()
  readonly rng = new Rng(1)
  readonly assets: Assets
  readonly plugins: Plugin[] = []
  /** The page element everything lives in. */
  readonly root: HTMLElement
  /** Your values for the current scene. Emptied when the scene changes. */
  state: Record<string, any> = {}
  /** Your values for this session. Kept from scene to scene. */
  session: Record<string, any> = {}
  /** Your values kept between visits. Just write to it: g.save.best = 12. */
  save: Record<string, any>
  sceneName = ''
  sceneParams: any = {}
  /** 1 is normal speed, 0.3 is slow motion. */
  speed = 1
  /** @internal how many times faster than real time steps run, for skipping cutscenes */ hurry = 1; /** @internal the same, for whoever tries the game: g.dev.speed */ haste = 1; /** @internal milliseconds that the last picture took to work out, steps and drawing together */ work = 0
  /** True while the game is stopped by the pause menu. */
  paused = false
  /** True once the round has been won or lost, until the next scene. */
  over = false
  /** Was the last round won? */
  won = false
  /** Seconds the drawing is ahead of the last step, 0..1 of a step. */
  alpha = 1
  readonly entities: Entity[] = []
  private byTag = new Map<string, Set<Entity>>()
  private listeners = new Map<string, { a?: string | Entity; b?: string | Entity; fn: (...x: any[]) => void }[]>()
  private updates: ((dt: number) => void)[] = []; private frames: ((dt: number) => void)[] = []; private ends: (() => void)[] = []; /** @internal While plugins are installed: what they listen to stays when a scene ends. */ installing = false; private stays = new Set<unknown>()
  private next: { name: string; params: any; at: number; /** By the clock on the wall: when it comes at the latest, whatever holds the game. */ due: number; still?: boolean; /** See _soon(): so many pictures come first. */ soon?: number } | null = null; /** When the curtain is closed, by the clock on the wall. */ private shut = 0
  private inTick = false
  /** The seed of the current scene. */
  seed: number | string = 1
  readonly tool: ToolOptions = (globalThis as any).__GECO_TOOL ?? {}

  constructor(readonly config: GameConfig, root: HTMLElement) {
    this.root = root
    this.assets = new Assets(this)
    this.save = makeSave(sourceOf(config.title), config.save ?? {})
    setReportClock(() => this.clock.time)
  }

  // ---- time ----
  /** Seconds since the scene started, in game time. */
  get time() { return this.clock.time }
  /** Runs fn once, some seconds from now. */
  after(seconds: number, fn: () => void): Handle { return this.clock.after(seconds, fn, true) }
  /** Runs fn again and again, every so many seconds. */
  every(seconds: number, fn: () => void): Handle { return this.clock.every(seconds, fn, true) }
  /** For async code: await g.wait(1). */
  wait(seconds: number) { return this.clock.wait(seconds) }
  /** For async code: await g.until(() => door.open). */
  until<T>(test: () => T) { return this.clock.until(test) }
  /** Changes numbers, vectors and colours smoothly: g.tween(door.pos, { y: 3 }, 0.5). Can be awaited. */
  tween(obj: any, to: Record<string, any>, seconds: number, o?: TweenOptions) { return this.clock.tween(obj, to, seconds, check(o, 'TweenOptions', 'g.tween') ?? {}) }
  /** Runs fn on every step (60 per second) until the scene ends. Game rules go here. */
  update(fn: (dt: number) => void) { this.updates.push(fn); if (this.installing) this.stays.add(fn); return () => { const i = this.updates.indexOf(fn); if (i >= 0) this.updates.splice(i, 1) } }
  /** Runs fn on every drawn frame until the scene ends. Only for looks: never change the game here. */
  frame(fn: (dt: number) => void) { this.frames.push(fn); if (this.installing) this.stays.add(fn); return () => { const i = this.frames.indexOf(fn); if (i >= 0) this.frames.splice(i, 1) } }
  /** Runs fn when the scene ends, to clean up things you made outside the engine. */
  onEnd(fn: () => void) { this.ends.push(fn); if (this.installing) this.stays.add(fn) }

  // ---- chance ----
  /** A random number from a to b. Same seed, same numbers. */
  range(a: number, b: number) { return this.rng.range(a, b) }
  /** A random whole number from a to b, both included. */
  int(a: number, b: number) { return this.rng.int(a, b) }
  /** True with probability p (0..1). */
  chance(p: number) { return this.rng.chance(p) }
  /** One of a list, at random. */
  pick<T>(list: readonly T[]): T { return this.rng.pick(list) }
  shuffle<T>(list: T[]): T[] { return this.rng.shuffle(list) }

  // ---- things in the world ----
  /**
   * Gets ready what shows up later in the scene, so that it does not come a moment late then: g.prepare(() => { boss([0, 0, 40]); g.prop('chest') }).
   * What the function makes is taken away again at once. Nobody sees or hears it, and dice and timers stand as before; points and notes of your own you must leave alone in it.
   */
  prepare(make: () => unknown): Promise<void> {
    if (typeof make !== 'function') fail('g.prepare() needs a function that makes what comes later.', 'Example: g.prepare(() => { spawnBoss() }).')
    const g = this as any, n = this.entities.length, there = new Set(this.scene.children), dice = this.rng.state, forget = this.clock.mark(), lists = [this.updates, this.frames, this.ends, this.render?.lamps ?? []] as unknown[][], long = lists.map((l) => l.length), { sfx, fx } = g
    if (sfx) g.sfx = () => sfx(false); if (fx) g.fx = Object.assign((name: string, _: unknown, o?: object) => fx(name, [0, -9e3, 0], { ...o, sfx: false, light: false, shake: false }), fx)
    try {
      const given = unnumbered(make), own = [given].flat(3).map((x: any) => x?._ob ?? x).filter((x) => x?.isObject3D) as Object3D[]
      return this.render?.pipeline.foresee([...new Set([...this.entities.slice(n).filter((e) => !e.parent).map((e) => e._ob), ...this.scene.children.filter((o) => !there.has(o)), ...own, ...g.batches?.unseen() ?? [], ...g.herd?.unseen() ?? []])], this.render.rigs[0].three) ?? Promise.resolve()
    } finally {
      for (const e of this.entities.slice(n)) this._remove(e, true); for (const o of [...this.scene.children]) if (!there.has(o)) this.scene.remove(o)
      lists.forEach((l, i) => { l.length = long[i] }); this.rng.state = dice; forget(); g.sfx = sfx; g.fx = fx
    }
  }
  /** Puts your own three.js object in the world as an entity, with a body if you ask for one. What is solid and lit throws a shadow, unless you say shadow: false or have set castShadow on some of it yourself. */
  add(object: Object3D, o: PropOptions & Steered): Hero
  add(object: Object3D, o?: EntityOptions & BodyOptions & { /** Throws a shadow. Default true. 'drop' adds a soft round one straight below. */ shadow?: boolean | 'drop' }): Entity
  add(object: Object3D, o: EntityOptions & BodyOptions = {}): Entity {
    if (!object?.isObject3D) fail('g.add() needs a three.js object.', 'Example: g.add(new THREE.Mesh(geometry, material), { pos: [0, 1, 0], body: "dynamic" }).')
    check(o, 'PropOptions', 'g.add'); if ((o as PropOptions).control !== undefined) return this._hero(o, () => object, 'g.add'); legless(o, 'g.add')
    const { shadow } = o as PropOptions; if (shadow !== false) throwShadows(object); const e = new Entity(this, o, object); if (shadow === 'drop') e.dropShadow = true
    if (o.body && o.body !== 'none') this.physics.add(e, o)
    return e
  }
  /** Every living entity with a tag. */
  all(tag: string): any[] { const s = this.byTag.get(tag); return s ? [...s].filter((e) => e.alive) : [] }
  /** The first living entity with a tag. */
  find(tag: string): any | undefined { const s = this.byTag.get(tag); if (s) for (const e of s) if (e.alive) return e }
  count(tag: string) { return this.all(tag).length }
  /** Living entities with a tag within a distance, nearest first. */
  near(at: Place, radius: number, tag: string, except?: any): any[] {
    const p = toVec(at, new Vector3()), r2 = radius * radius, far = (e: any) => (e.parent ? e.place : e.pos).distanceToSquared(p)
    return this.all(tag).filter((e) => e !== except && far(e) <= r2).sort((a, b) => far(a) - far(b))
  }
  /** The nearest living entity with a tag, within a distance. */
  nearest(at: Place, tag: string, radius = Infinity, except?: any): any | undefined { return this.near(at, radius, tag, except)[0] }

  /**
   * Listens to an event on every entity. Give tags or entities to narrow it:
   * g.on('touch', 'player', 'coin', (player, coin) => …), g.on('death', 'enemy', (enemy) => …).
   */
  on(event: EntityEvent, ...rest: any[]): () => void {
    const fn = rest.pop()
    if (typeof fn !== 'function') fail(`g.on('${event}', …) was given no function.`, `Example: g.on('touch', 'player', 'coin', (player, coin) => …).`)
    if (rest.length) misheard(event, 'g.on', rest.length > 1)
    const l = { a: rest[0], b: rest[1], fn }
    let list = this.listeners.get(event); if (!list) this.listeners.set(event, list = []); list.push(l); if (this.installing) this.stays.add(l)
    return () => { const now = this.listeners.get(event), i = now?.indexOf(l) ?? -1; if (i >= 0) now!.splice(i, 1) }
  }
  /** Sends an event of your own: g.emit('wave', 3). Listen with g.on('wave', (n) => …). */
  emit(event: string, ...data: any[]) { for (const l of [...this.listeners.get(event) ?? []]) this.tell(event, undefined, l.fn, data) }
  private tell(event: string, who: Entity | undefined, fn: (...a: any[]) => void, data: any[]) { const run = () => this.clock.own(() => guard(`g.on('${event}')`, () => fn(...data)), false), { _echo: echo } = this; if (echo) echo(event, who, !!(fn as Shows).shows, run); else run() }
  /** @internal Set while somebody is played on ahead of the world, and while the world comes to what was seen already (net/hub/ahead.ts): decides who hears of an event. */ _echo?: (event: string, who: Entity | undefined, shows: boolean, run: () => void) => void
  /** @internal Somebody is played on ahead of the world: nobody is hurt or healed by it. */ _alone = false
  /** @internal */ _emit(event: string, e: Entity, a: any, more?: any) {
    const list = this.listeners.get(event); if (!list) return
    const fits = (x: any, w: any) => w === undefined || x === w || (typeof w === 'string' && x instanceof Entity && x.is(w))
    for (const l of [...list]) if (fits(e, l.a) && fits(a, l.b)) this.tell(event, e, l.fn, more === undefined ? [e, a] : [e, a, more])
  }

  // ---- scenes ----
  /** Changes to another scene, with a short fade. Pass values the scene can read as its second argument, and as its third what shows on the way: { card: { title: 'The mill', text: 'Mind the third step.' } }. */
  go(name: string, params: any = {}, o: SceneChangeOptions | number = {}) {
    const { fade = 0.35, card } = typeof o === 'number' ? { fade: o } as SceneChangeOptions : check(o, 'SceneChangeOptions', 'g.go') ?? {}
    this.sceneNamed(name, `g.go('${name}'): there`)
    this.next = { name, params, at: this.clock.time + (this.sceneName ? fade : 0), due: performance.now() + fade * 1000 + 250 }
    if (!this.tool.hold) visits.expect(buildKey(name, params)); if (this._opening) { this._opening = false; loading.under(false); return } // there is no picture yet that could fade
    if (this.sceneName && fade > 0) { this.shut = performance.now() + fade * 1000; this.emit('fade', 'out', fade, card); if (!this.tool.hold) loading.expect(this.save.$build?.[buildKey(name, params)], fade) }
  }
  /** @internal The title's menu is there before its picture: see early(). */ _opening = false; /** @internal Only the menu moves just now, nothing else has taken its place: nobody leads the camera round what stands behind it. */ _bare = false
  /** @internal The scene that is left takes no more steps. */
  _freeze() { if (this.next) this.next.still = true }
  /** @internal Nobody needs the scene behind a menu any more: it takes no more steps, and the next one is built while its last picture is still being dimmed, which the browser does by itself. False: that is not possible. */
  _soon(): boolean { const n = this.next; if (!n || this.tool.hold || (this as any).net?.session?.on) return false; n.still = true; n.soon = 1; loading.expect(this.save.$build?.[buildKey(n.name, n.params)]); return true }
  /** @internal A change of scene that has not begun yet is called off. */ _stay() { this.next = null }
  /** @internal Set for one scene: runs once it stands, before anybody sees it. */ _ahead?: () => Promise<void>; private hidden = false
  /** @internal A change of scene that a menu, a pause or slow motion would hold up. */
  get _due() { const n = this.next; return !!n && (n.soon !== undefined ? !n.soon : (n.still || this.paused || performance.now() > n.due) && performance.now() > n.due - 250) }
  /** @internal */ get _leaving() { return !!this.next } /** @internal */ get _next() { return this.next }
  /** @internal For so many steps the world stands, and only the network, the controls and the challenge go on, which waits like that for its start. */ _still = 0
  /** @internal */ get _frozen() { return !!this.next?.still }
  /** @internal */ async _follow() { const n = this.next!; this.next = null; this.paused = false; await this._enter(n.name, n.params) }
  /** Starts the current scene again from the beginning. */
  restart(fade = 0.35) { this.go(this.sceneName, this.sceneParams, { fade }) }
  private sceneNamed(name: string, where = 'There'): SceneFn { const all = this.sceneTable(); return all[name] ?? fail(`${where} is no scene called "${name}".`, suggest(name, Object.keys(all)) || 'Add it to scenes in game({ scenes: { … } }).') }
  /** @internal */ sceneTable(): Record<string, SceneFn> { return { ...this.builtin, ...(this.config.play ? { play: this.config.play } : {}), ...this.config.scenes } }
  /** @internal scenes supplied by plugins, such as the title screen */ builtin: Record<string, SceneFn> = {}
  /** @internal Set while playing online: runs the steps that are due, in time with the other machines, and returns how far the picture is between the last two (0..1), or less than 0 for no picture this time. */ pace?: (real: number) => Promise<number>

  private byOrder?: Plugin[]; /** Those of them that are asked at each of these moments: most parts of the engine have nothing to do at most of them. Whatever a game brings itself may get something to do later. */ private asked = new Map<keyof Plugin, Plugin[]>(); private askedOf?: Plugin[]
  /** @internal Dozens of times for every picture: so what a mistake is to be called is only put together when there is one, here and in the loop below. */ _plugins(name: keyof Plugin, a?: any, b?: any) {
    const all = this.byOrder ??= [...this.plugins].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)); if (this.askedOf !== all) { this.askedOf = all; this.asked.clear() }
    let some = this.asked.get(name); if (!some) this.asked.set(name, some = all.filter((p) => p[name] || this.config.plugins?.includes(p)))
    for (const p of some) { const f = p[name] as any; if (f) try { f.call(p, this, a, b) } catch (e) { report(e, `${p.name} ${name}`) } }
  }
  /** @internal */ async _enter(name: string, params: any) {
    const make = this.sceneNamed(name), first = !this.sceneName; if (!first) this._leave(); else if (!this.tool.hold) visits.expect(buildKey(name, params))
    this.sceneName = name; this.sceneParams = params; this.over = this.won = false; this.speed = 1; this.state = {}
    this.seed = params?.seed ?? this.config.seed ?? this.tool.seed ?? Math.floor(realRandom() * 1e9)
    this.rng.seed(`${this.seed}/${name}`)
    this.inTick = true; const hold = this.tool.hold, round = this.round = {}; loading.begin(name, first)
    this._plugins('sceneStart'); if (visits.awaited()) await visits.ready() /* not before the dice are set: a session lends its own for just as long as this takes to begin */
    try { await this.build(make(this, params ?? {}), round, `scene "${name}"`) } catch (e) { report(e, `scene "${name}"`) }
    this._plugins('sceneReady'); this.physics?.land?.dozes?.() /* only now is it settled where those who play begin: on a land of kilometres whoever is far from them rests before the first picture and the first step */
    this.inTick = false; if (!hold) for (const p of this.byOrder!) if (p.sceneBuilt) await Promise.resolve(p.sceneBuilt(this)).catch((e) => report(e, `${p.name} sceneBuilt`)); if (this.round !== round) return; this.made(); if (!first) giveBack(this.scene)
    if (this.hidden) return // it went on by itself while nobody saw it: whoever began that shows what stands in the end
    if (this._ahead) { const run = this._ahead; this._ahead = undefined; this.hidden = true; await run().catch((e) => report(e, `scene "${name}"`)); this.hidden = false; if (this.next) return }
    mark('built'); if (hold) return first ? undefined : this.emit('fade', 'in', 0.45)
    this.save.$build = { ...typeof this.save.$build === 'object' ? this.save.$build : {}, [first ? '+' : buildKey(name, params)]: loading.built() }
    let on = first; if (first) void this.early(() => on); await this.render?.warm(first); on = this._opening = false; if (first) return // the loading screen has its own way out
    const shut = async () => { const ms = this.shut - performance.now(); if (ms > 0) await new Promise((r) => setTimeout(r, ms)) }; if (!loading.covered) await shut() /* one sees through the curtain until then */
    this._frame(1 / 60, 1); await this._calm(); if (this.round !== round) return; await shut(); await loading.done(); this.emit('fade', 'in', 0.45); visits.tend()
  }
  /**
   * A card that has never seen a game works on the shaders of its first picture for seconds. The menu of the title needs none of them: if it takes longer than a moment, the menu comes before its picture,
   * and one can read, choose and set things up meanwhile. on: the shaders are still on their way.
   */
  private async early(on: () => boolean) {
    await new Promise((r) => setTimeout(r, 500)); const shell = (this as any).ui?.shell; if (!on() || !shell?.home?.isConnected || !loading.under(true)) return
    this._opening = true; mark('menu'); shell.ui.el.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: 400, easing: 'ease-out' }); const live = this.plugins.filter((p) => p.frame && ['input', 'net', 'audio', 'ui'].includes(p.name)); let last = performance.now()
    while (this._opening) { await new Promise((r) => requestAnimationFrame(r)); const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); last = now; if (!this._opening) break; this._bare = true; for (const p of live) guard(`${p.name} frame`, () => p.frame!(this, dt, 1)); this._bare = false }
  }
  /** @internal The first pictures of a scene take longest: textures are on their way to the card, shaders run for the first time. They are drawn while the curtain still hides them: the first is waited for, then more, until three in a row took about the same, or for half a second. The first steps are the dearest too, for everybody thinks for the first time and many a game puts its people down a moment after all else: a tenth of a second of the game passes behind the curtain. Before a title the first picture is enough: nobody plays, and the loading screen leaves slowly. */
  async _calm() {
    const gpu = this.render?.gpu, most = 500, { round } = this, rests = () => !!this.pace || this.paused || this._frozen || !(this.speed > 0); let steps = 6
    // While the card works on the first picture the page has nothing to do: the first step is taken meanwhile, by far the dearest, in which everybody looks round and the ways are found.
    if (this.sceneName !== 'title' && !rests()) { steps--; await this._tick(); if (this.round !== round) return }
    if (gpu && !document.hidden) await Promise.race([gpu.done, new Promise((r) => setTimeout(r, 8000))]); gpu?.anew(); mark('first picture'); if (this.sceneName === 'title') { if (gpu) gpu.hurry = gpu.gentle = false; return }
    let was = 0, good = 0, t = performance.now(); const from = t, all = gpu?.pending(true).length ?? 0
    // All that may show in the next seconds is asked for by now. What the browser has kept from the last visit is there at once; it is waited for as well, unless there is too much of it for this time.
    const more = () => { const n = gpu?.pending(true).length ?? 0; return n > 0 && (t - from < 60 || (t - from) * all < most * (all - n)) }
    while ((good < 3 || steps || more()) && t - from < most && !document.hidden) {
      let n = 0; if (rests()) steps = 0; for (; n < 2 && steps; n++, steps--) { await this._tick(); if (this.round !== round) return /* it has gone on to another scene, which had its own way in */ }
      this._frame(n * STEP || 1e-3, 1); await new Promise((r) => { setTimeout(r, 150); void gpu?.done.then(() => requestAnimationFrame(r)) })
      const now = performance.now(), took = now - t; good = was && took < was * 1.3 + 3 ? good + 1 : 0; was = took; t = now
    }
    if (gpu) { gpu.hurry = false; gpu.gentle = true }
  }
  /** @internal another one for every scene that begins */ private round = {}
  /** Takes what a scene's function gave back. A generator is led to its end, and between its steps the page can draw; an async one is waited for. */
  private async build(out: any, round: object, where: string) {
    const take = (h: any) => { if (typeof h === 'function') this.update(h); else if (h && typeof h === 'object') { const { update, frame, end } = h as SceneHooks; if (update) this.update(update); if (frame) this.frame(frame); if (end) this.onEnd(end) } }
    if (typeof out?.next === 'function') for (;;) {
      const r = await out.next(); if (r.done) return take(r.value)
      if (!this.tool.hold) { this.inTick = false; await loading.step(r.value); this.inTick = true }
    }
    if (typeof out?.then !== 'function') return take(out)
    let over = false; void out.then((h: any) => { over = true; if (this.round === round) take(h) }, (e: any) => { over = true; report(e, where) }); await this.settle(() => over)
  }
  /** Waits for an async scene to be built, but not for one that waits itself: for game time, for the player, or for half a second in which nothing happens. That one is ready to be played. */
  private async settle(over: () => boolean) {
    const ui = (this as any).ui; let t = performance.now(), still = 0; for (let i = 0; i < 24 && !over(); i++) await null
    while (!over() && !this.clock.waiting && !ui?.nav?.top && still < (this.tool.hold ? 1000 : 500)) { await new Promise((r) => setTimeout(r, 4)); const now = performance.now(); still = now - t > 30 || this.assets.busy ? 0 : still + now - t; t = now }
  }
  private _leave() {
    for (const f of this.ends) guard('g.onEnd()', f)
    for (const e of [...this.entities]) this._remove(e, true)
    this._plugins('sceneEnd')
    this.clock.clear(); const keep = <T>(l: T[]) => l.filter((x) => this.stays.has(x)); for (const [k, l] of this.listeners) { const own = keep(l); if (own.length) this.listeners.set(k, own); else this.listeners.delete(k) } this.updates = keep(this.updates); this.frames = keep(this.frames); this.ends = keep(this.ends)
    this.byTag.clear(); this.entities.length = 0
    for (const c of [...this.scene.children]) this.scene.remove(c)
  }

  // ---- the loop ----
  /** @internal one step of the game */
  async _tick() {
    if (this.next?.still) { await this._follow(); return } const dt = STEP
    if (this._still > 0) { await this.stand(); return }
    this.inTick = true
    // Before anything moves: what timers, tweens and g.update() move is drawn between two steps as well.
    for (const e of this.entities) e._keep()
    this._plugins('tick', dt)
    this.clock.advance(dt)
    for (const f of [...this.updates]) try { f(dt) } catch (e) { report(e, 'g.update()') }
    if (this.config.update) guard('update', () => this.config.update!(this, dt))
    for (const e of [...this.entities]) {
      if (!e.alive && !e.tags.has('corpse') || e.asleep) continue
      e._v0.copy(e._vel); e._jump = false; e.age += dt; if (e.safe > 0) e.safe -= dt
      this._step(e, dt)
      if (e.update) try { e.update(dt, e) } catch (x) { report(x, `${e.label} update`) }
      if (e.age >= e.life) e.remove()
    }
    this.physics.step()
    this._plugins('postTick', dt)
    for (const e of this.entities) { const { x, y, z } = e._pos; if (!Number.isNaN(x + y + z)) continue; report(new Error(`${e.label} has a NaN position.\n  Fix: something wrote undefined or 0 / 0 into its pos or vel. It was put back where it was.`)); e.pos.copy(e._p0); if (Number.isNaN(e.pos.x + e.pos.y + e.pos.z)) e.pos.set(0, 5, 0); e.vel.set(0, 0, 0) }
    // Code after an await belongs to this step too.
    if (this.clock.woke) { this.clock.woke = false; for (let i = 0; i < 24; i++) await null }
    this.inTick = false; this.made()
    if (this.next && this.clock.time >= this.next.at) await this._follow()
  }
  /** A step in which the world stands. */
  private async stand() {
    this._still--; this.inTick = true; for (const p of this.byOrder!) if (STANDING.has(p.name) && p.tick) guard(`${p.name} tick`, () => p.tick!(this, STEP))
    for (const e of this.entities) { e._keep(); e._jump = false } this.inTick = false; if (this.next && (this.next.at -= STEP) <= this.clock.time) await this._follow()
  }
  /** @internal movement for entities without their own controller */
  _step(e: Entity, dt: number) { const x = e as any; if (x._route && !x._move) return; if (x._move) { const i = x.player?.input; if (i) i._own = true /* what the engine asks for is no button of the game's own */; try { x._move(dt) } catch (y) { report(y, `${e.label} move`) } if (i) i._own = false } else if (!e.body || e.body.kind === 'kinematic') e._pos.addScaledVector(e._vel, dt) }
  /** @internal */ _frame(dt: number, alpha: number, draw = true) {
    this.alpha = alpha
    for (const e of this.entities) if (!e.parent) e._place(alpha)
    for (const f of this.frames) try { f(dt) } catch (e) { report(e, 'g.frame()') }
    this._plugins('frame', dt, alpha)
    if (draw) this._plugins('draw', dt); if (this.next?.soon) this.next.soon--
  }

  // ---- bookkeeping ----
  /** What has come into the world since the last step. */ private fresh: Entity[] = []
  /** No picture has shown it yet, so it is as it was made: rules may measure it later. */
  private made() { if (!this.fresh.length) return; for (const e of this.fresh) e._whole(); this.fresh.length = 0 }
  /** @internal */ _add(e: Entity) {
    this.entities.push(e); this.fresh.push(e); this._retag(e); this.scene.add(e._ob)
    if (this.entities.length === 3000) warn('There are 3000 entities.', 'Use g.scatter() for scenery, and e.remove() or life for bullets and debris.')
  }
  /** @internal Everything that goes on by itself: loops, listeners, timers, what can be used, each with what ends it and whom it belongs to, if to somebody. Two such lists tell what has begun in between. A loop of the engine's own says for whom it runs: fn.of = e. */
  *_going(): Generator<[object, () => void, Entity?]> {
    for (const l of [this.updates, this.frames, this.ends, ...this.listeners.values(), (this as any)._usable ?? []] as { of?: Entity; e?: Entity }[][]) for (const x of l) yield [x, () => { const i = l.indexOf(x); if (i >= 0) l.splice(i, 1) }, x.of ?? x.e]
    yield* this.clock.going()
  }
  /** @internal Makes something; if that fails half-way, nothing of it stays behind. */
  _make<T>(fn: () => T): T { const n = this.entities.length; try { return fn() } catch (e) { for (const x of this.entities.slice(n)) try { this._remove(x, true) } catch { /* half made, so parts of it may be missing: what matters is why it was not made */ } throw e } }
  /** @internal */ _retag(e: Entity) {
    for (const [t, s] of this.byTag) if (!e.tags.has(t)) s.delete(e)
    for (const t of e.tags) { let s = this.byTag.get(t); if (!s) this.byTag.set(t, s = new Set()); s.add(e) }
  }
  /** @internal */ _remove(e: Entity, quiet = false) {
    const i = this.entities.indexOf(e); if (i < 0) return
    this.entities.splice(i, 1); e.alive = false
    if (!quiet) e.emit('remove')
    for (const c of [...e.children]) this._remove(c, quiet)
    if (e.parent) { const k = e.parent.children.indexOf(e); if (k >= 0) e.parent.children.splice(k, 1) }
    e.body?.remove(); this.physics?._forget(e)
    for (const s of this.byTag.values()) s.delete(e)
    e._ob.parent?.remove(e._ob); e._ob.parent = null; (e as any)._dispose?.()
  }
  /** @internal replaced by the materials plugin, as are the next two */ _tint(_e: Entity, _c: Tint | null, _amount: number) {}
  /** @internal */ _flash(_e: Entity, _c: Tint | null, _amount: number, _seconds: number) {}
  /** @internal */ _wear(_e: Entity, _amount: number) {}
  /** @internal set while a terrain exists */ terrainHeight?: (x: number, z: number) => number; /** @internal The same to within a metre or two, and at no cost wherever that is: a land of kilometres works out what lies under each exact answer, and forgets it again. For what is only seen from afar. */ _aboutHeight?: (x: number, z: number) => number
  /** @internal metres that grass and flowers reach over it at a place, set while any grow there */ grassHeight?: (x: number, z: number) => number
  /** @internal */ get _inTick() { return this.inTick }
  /** @internal What a machine reads from its own devices, its mouse and where that points, it asks in the middle of a step, but no other machine does: it leaves no trace in the physics and takes none of the dice of the rules. */
  _apart<T>(ask: () => T): T { const was = this.inTick; this.inTick = false; try { return ask() } finally { this.inTick = was } }
  /** Problems found so far, newest last. */
  get problems() { return reports }
}

/** What the command-line tools set before the page loads. */
export interface ToolOptions { hold?: boolean; seed?: number | string; scene?: string; params?: any; quality?: string; mute?: boolean; device?: string; [k: string]: any }

const realRandom = Math.random, STANDING = new Set(['net', 'challenge', 'input'])
/** Under which name it is kept how long a scene took to build. */
const buildKey = (name: string, params: any) => params?.level === undefined ? name : `${name} ${params.level}`
const defaults: Plugin[] = []
/** @internal the engine's own parts register themselves here, in order */
export function builtinPlugins(...p: Plugin[]) { defaults.push(...p) }

export let current: Game | undefined

/** Starts your game. Call it once. */
export function game(config: GameConfig) {
  const root = document.getElementById('geco') ?? document.body.appendChild(Object.assign(document.createElement('div'), { id: 'geco' }))
  const fatal = (e: any) => { report(e); (window as any).__geco = { ...(window as any).__geco, failed: true, reports }; root.dispatchEvent(new CustomEvent('geco-fatal', { cancelable: true, detail: String(e?.message ?? e) })) }
  Object.assign(loading.words, config?.loading?.words)
  if (current) { fatal(new Error('game() was called twice.\n  Fix: call it once, and put your levels and menus in scenes.')); return current }
  try {
    if (!config || typeof config !== 'object') fail('game() needs a description of your game.', "Example: game({ title: 'My game', play(g) { … } }).")
    check(config, 'GameConfig', 'game()')
    if (!config.play && !config.scenes?.play && !(config as any).town) fail('game() has no play scene.', "Add play(g) { … }, the scene that starts when the player presses Play.")
  } catch (e) { fatal(e); return undefined as any as Game }
  const g = current = new Game(config, root)
  document.title = shown(config.title)
  // Random numbers in game rules come from the seed; in drawing code from a separate source.
  Math.random = () => g._inTick ? g.rng.next() : fxRng.next()
  start(g).catch(fatal)
  return g
}

async function start(g: Game) {
  const over = new Map((g.config.plugins ?? []).map((p) => [p.name, p]))
  for (const p of defaults) { g.plugins.push(over.get(p.name) ?? p); over.delete(p.name) }
  g.plugins.push(...over.values())
  if (g.tool.hold) await g.assets.all() // scripts begin with everything there; players need not wait for the sounds
  if (!g.tool.hold) visits.begin(g.assets.manifest['data:build']?.inline as any, loading.lean); void openThreads(g); for (const p of g.plugins) p.early?.(g); const card = await openCard((name) => g.assets.bytes('data', name)); if (card.kind === 'webgpu') void g.assets.skip('data:wgsl'); mark('card')
  if (loading.lean && !g.tool.quality) { card.name = 'low'; if (g.save.$quality !== 'low') delete g.save.$quality } // better a plain picture than the same end again
  await g.assets.load(); mark('unpacked'); if (!g.tool.hold) await loading.open(g.save.$build?.['+'])
  g.installing = true; for (const p of g.plugins) await p.install?.(g); g.installing = false; mark('installed')
  if (!g.tool.hold) loading.tell(g)
  await g.assets.painted(g.render?.gpu); g.assets.begin()
  if (!g.tool.hold && g.assets.manifest['data:uses']?.inline?.portraits) await g.herd.sitting() // g.portrait() hands over a picture at once: without its shaders everything would stand still meanwhile
  /** Seconds that were played and not shown yet. */ let owed = 0
  const api = (window as any).__geco = {
    g, reports, ready: false, rested: 0, /** Seconds played so far, in all scenes together. */ played: 0, /** Set by the tools to stop a script that does not end. */ halt: '', /** Steps from one frame to the next while time runs fast. The tools take more where nobody looks: rules never ask a frame. */ stride: 2,
    /** Runs some seconds of game time as fast as possible, then draws once. */
    async run(seconds: number, draw = true) {
      const n = Math.round(seconds * HZ)
      for (let i = 1; i <= n; i++) {
        if (performance.now() - api.rested > 200) { await new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0) }); api.rested = performance.now() } // let the tools get a word in, also between many short runs
        if (api.halt) throw new Error(api.halt); if (g._leaving) g.paused = false; if (g.paused) { const live = (g as Partial<Game>).ui?.nav.top?.frame; for (let k = live ? Math.ceil((n - i) / 2) : Math.min(6, Math.ceil((n - i) / 12)); k > 0; k--) g._frame(STEP * 2, 1, false); break } // time stands still, but menus come and go, and one that moves by itself, such as a map, does so for all of it
        await g._tick(); api.played += STEP; owed += STEP; if (owed > STEP * (api.stride - 0.5)) { g._frame(owed, 1, false); owed = 0 }
      }
      if (draw) { await g.assets.settled(); g._frame(owed || 1e-3, 1); owed = 0; await (g as Partial<Game>).ui?.studio.stills.done() } // the display's time is the time that was played, however short the runs are
    },
    async tick(n = 1) { for (let i = 0; i < n; i++) { await g._tick(); api.played += STEP } },
    draw(dt = 1 / 60) { g._frame(dt, 1) },
    /** How far along a line the first thing is that is drawn there, solid or not, people and effects aside. For the tools; the game's rules ask g.ray. */
    drawn(from: [number, number, number], dir: [number, number, number], far: number, except?: Object3D) { const ray = new Raycaster(new Vector3(...from), new Vector3(...dir), 0, far), list: Object3D[] = []; const add = (o: Object3D) => { if (!o.visible || o === except) return; if ((o as any).isMesh && !(o as any).isSkinnedMesh && !/^(creatures|fur|hidden|shade|bits|shots|marks|flame)$/.test(o.name)) list.push(o); o.children.forEach(add) }; add(g.scene); return ray.intersectObjects(list, false)[0]?.distance },
  }
  const first = g.tool.scene ?? (g.sceneTable().title /* the engine's, or one of the game's own */ ? 'title' : 'play'), params = g.tool.params ?? {}
  await g._enter(first, g.tool.scene ? (g as any).ui?.shell?.chosen?.(first, params) ?? params : params)
  if (g._leaving && !g.tool.hold) { const n = g._next!; loading.again(g.save.$build?.[buildKey(n.name, n.params)]); await g._follow() } // somebody has pressed Play before the picture of the title was there
  else { g._frame(1 / 60, 1); if (!g.tool.hold) await g._calm(); mark('calm'); loading.shaded(1); void loading.done() }
  api.ready = true; visits.tend()
  g.root.dispatchEvent(new CustomEvent('geco-ready'))
  if (g.tool.hold) return
  /** So many milliseconds the steps of one picture may take. A device that is too slow for all of them had better play a little more slowly for a moment than stand still between two pictures; where a film is wound on, its end counts for more. */
  const LONG = 34, WOUND = 60
  let last = performance.now(), acc = 0, busy = false
  const loop = async (now: number) => {
    requestAnimationFrame(loop)
    if (busy) return
    busy = true
    const t0 = performance.now(); try { await turn(Math.min(0.1, Math.max(0, (now - last) / 1000))) } catch (e) { report(e) } finally { last = now; busy = false; g.work = performance.now() - t0 }
  }
  const turn = async (real: number) => {
    if (g.render?.gone) return // the card is away for a moment: time stands still
    if (g.pace) { const at = await g.pace(real); if (at >= 0) g._frame(real, at); return }
    if (g._due) { await g._follow(); acc = 0 }
    else if (!g.paused && !g._frozen) {
      const fast = g.hurry * g.haste; acc += real * g.speed * fast
      let n = 0; const most = 6 * Math.max(1, fast), end = performance.now() + (fast > 1 ? WOUND : LONG)
      while (acc >= STEP && n < most) { acc -= STEP; n++; await g._tick(); if (performance.now() > end) n = most }
      if (n === most) acc = 0
    }
    g._frame(real, g.paused ? 1 : acc / STEP)
  }
  requestAnimationFrame((t) => { last = t; loop(t) })
}
