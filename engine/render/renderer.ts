import { Box3, type BufferGeometry, Color, HemisphereLight, Matrix4, type Mesh, PerspectiveCamera, Quaternion, type Scene, type Texture, Vector3 } from 'three'
import { card, reopen } from '../gpu/card'
import { Gpu } from '../gpu/gpu'
import { plain } from '../gpu/pane'
import { Sight } from '../gpu/draw'
import type { Canvas, Sheet } from '../gpu/pictures'
import type { Shader } from '../gpu/shader'
import type { Uniforms } from '../gpu/wgsl'
import { loading, mark } from '../core/loading'
import type { Game, Plugin } from '../game'
import { Entity } from '../core/entity'
import { guard, check, fail, pickNamed, warn } from '../core/errors'
import { clamp, damp, fxRng, toColor, toVec, type Place, type Tint } from '../core/math'
import { GLOBALS, setColor } from '../gpu/globals'
import { LOOKS, type LookDef } from './looks'
import { effect } from './passes'
import { lent, turned } from './spent'
import { face, Pipeline, POST_DEFAULTS, QUALITIES, type PostSettings, type Quality, type View } from './pipeline'
import type { Shine } from './lights'
import { CameraRig } from './camera'
import { Eye, Eyes } from './eyes'
import { fourthOf, type FourthPart } from '../ui/fourth'
import { Panes } from './panes'
import { Halos, HALOS } from './halos'
import type { Outlet } from './images'
import { cone, CONES, placeCone, Sun, type ConeShadow } from './sun'
import { Surroundings } from './surroundings'
import { t } from '../ui/lines'

export type LookName = 'natural' | 'storybook' | 'cinematic' | 'toon' | 'candy' | 'diorama' | 'neon' | 'horror' | 'noir' | 'dusty' | 'frost' | 'scifi' | 'dream' | 'clay' | 'retro' | 'blueprint'
export interface LightOptions {
  /** Where it shines from. */
  pos?: Place
  /** Follow this entity (pos is then relative to it). */
  on?: Entity
  /** Default a warm white. */
  color?: Tint
  /** 1 is a room lamp, 0.3 a candle, 5 a floodlight. */
  power?: number
  /** How far it reaches, in metres. Default 9. */
  range?: number
  /** 0..1, how much it flickers, like a flame. */
  flicker?: number
  /** A cone instead of a ball of light: where it points. */
  toward?: Place | Vector3
  /** Width of the cone in radians. Default 0.9. */
  cone?: number
  /** Casts shadows. Only cones can, and only four at a time. */
  shadow?: boolean
  /** Shows a soft glow at the source. */
  glow?: boolean
  /** The room its light stays in, as two opposite corners [x, y, z]: nothing shines through the walls. */
  room?: [[number, number, number], [number, number, number]]
}
/** A light you can change while it shines. */
export class Lamp {
  pos = new Vector3(); dir = new Vector3(0, -1, 0); color = new Color('#ffd9a8'); power = 1; range = 9; flicker = 0; cone = 0; shadow = false; glow = false; /** The light of a hand torch: hot middle, clear edge, soft spill as far as the cone goes. */ beam = false; /** The box its light stays in. */ room?: Box3; /** @internal The window that its light comes out of, so many metres before it. */ pane?: { min: Vector3; max: Vector3; deep: number }; /** @internal The hole that it shines through, and which way: it is the image of a lamp before the other end of a portal. */ hole?: Shine['hole']; /** @internal The opening that all of its light comes out of: it is the image of a lamp in a mirror, or of one before the other end of a portal. */ out?: Outlet; on?: Entity; alive = true; enabled = true
  /** @internal It stands for something large that glows: its light falls off slowly, and is no glare close by. */ _wide = false
  /** @internal The place where it hangs has burnt: no light, for eyes and for rules, until that has healed (world/veil.ts). */ _out = false
  /** @internal */ _w = new Vector3(); /** @internal */ _d = new Vector3(); /** @internal */ _f = 1; /** @internal Right before an opening into which all of its light goes. */ _in = false; /** @internal how far it has come in, so that none pops up */ _level = 0; /** @internal */ _shine: Shine = { at: this._w, color: this.color, power: 0, range: 9, decay: 2 }; /** @internal */ _cone?: ConeShadow
  remove() { this.alive = false }
}

type Part = [x: number, y: number, w: number, h: number]
const _at = new Vector3(), _was = new Vector3(), _turn = new Quaternion()
/** Up to so many page pixels a screen counts as small: phones and small windows. */
const SMALL = 1.05e6
export interface PaintOptions {
  /** Light instead of colours: numbers may be larger than 1. */
  hdr?: boolean
  /** Plain numbers instead of colours: a normal map, a mask. */
  data?: boolean
  /** Goes on where it ends. Default true. */
  repeat?: boolean
}
export class Render {
  /** The graphics card: its device, buffers and pictures. */
  readonly gpu: Gpu
  /** @internal */ get gl(): never { return fail('There is no g.render.gl: this engine draws with WebGPU.', 'The device is g.render.gpu.device, costs are in g.render.info. Shaders of your own: ./geco docs shaders; work for the card: ./geco docs compute.') }
  readonly pipeline: Pipeline
  readonly canvas: HTMLCanvasElement
  /** The sun or moon. */
  readonly sun = new Sun(0xffffff, 3)
  /** Light from the sky and ground when there is no environment picture. */
  readonly hemi = new HemisphereLight(0xffffff, 0x887766, 0)
  /** The camera of each player who has a part of the display. */ readonly rigs: CameraRig[] = []
  /** Everything that looks at the scene in this picture: those cameras, mirrors, monitors, portals. Whatever decides what is drawn asks here. */ readonly eyes = new Eyes()
  /** @internal Mirrors, monitors and portals: g.mirror, g.view and g.portal make them. */ readonly panes: Panes
  readonly lamps: Lamp[] = []
  /** Simpler shapes that some meshes have while shadows are drawn: g.render.shades.set(mesh, geometry). */ readonly shades = new Map<Mesh, BufferGeometry>()
  look: LookDef = LOOKS.natural; lookName: LookName = 'natural'
  width = 1; height = 1
  /** What the quarter of the display shows that nobody has when three share it: 'all' everybody in one view, 'map', 'score' how they stand, 'title' the name of the game, or a camera of your own: new CameraRig(g). Default 'all', on weak devices the map. */
  fourth?: FourthPart
  /** @internal Everybody who has a part of the display in this picture, and which: those who play, then that quarter. */ lookers: Eye[] = []; private parts: Part[] = []; /** The size of the display they are parts of. */ private wide = 0; private tall = 0; private crowd?: { eye: Eye; who: Entity[]; turn: number }
  /** The eye in that quarter, if it shows a view. */
  private spare(): Eye | undefined {
    const { g } = this; if (this.rigs.length !== 3 || this.whole || g.demo) return; const kind = fourthOf(g); if (kind !== 'all' && kind !== 'camera') return; const rig = kind === 'camera' ? this.fourth as CameraRig : this.crowd?.eye.led ?? new CameraRig(g), C = this.crowd?.eye.led === rig ? this.crowd : this.crowd = { eye: Object.assign(new Eye(rig.three), { led: rig }), who: [], turn: -1 }
    if (kind === 'camera') return C.eye; const who = g.players.flatMap((p) => p.local && !p.bot && p.entity?.alive ? [p.entity] : []), far = Math.max(0, ...who.map((e) => e.pos.distanceTo(who[0].pos))), turn = far > 45 ? Math.floor(g.time / 8) % who.length : -1 // too far apart for one picture: one after the other
    if (who.length && (turn !== C.turn || who.length !== C.who.length || who.some((e, i) => e !== C.who[i]))) { C.who = who; C.turn = turn; if (turn < 0) rig.follow(who, { mode: 'group' }); else rig.follow(who[turn], { mode: 'orbit', distance: 7 }); rig.cut() } return C.eye
  }
  /** The parts of the display in page pixels from its top left corner, one for each player who has one. */
  get views() { return (this.whole ? [[0, 0, this.width, this.height]] : this.rects()).map(([x, y, w, h]) => ({ x, y: this.height - y - h, w, h })) }
  /** True when there is no graphics card and the processor draws. */
  software = false
  /** What the last picture cost: draw calls (a batch of many pieces counts as one), triangles, things and passes, and how many solid things in sight still wait for their shaders; shaders, pictures and shapes that are on the graphics card, late: names of shaders first needed in the middle of play, the megabytes of the pictures, and the milliseconds the card worked on it (0 where it does not say). */
  get info() { const { gpu, cost } = this; return { ...cost, views: this.panes.load, triangles: Math.round(cost.triangles), shaders: gpu.shaders, pictures: gpu.pictures.count, shapes: gpu.shapes.kept, late: [...gpu.late.keys()], mb: Math.round(gpu.pictures.bytes / 1e5) / 10, ms: gpu.time } }
  /** @internal */ spent(s: { calls: number; triangles: number; things: number; passes: number; waits: number }) { const { cost } = this; cost.calls += s.calls; cost.triangles += s.triangles; cost.things += s.things; cost.passes += s.passes; cost.waits += s.waits }
  private cost = { calls: 0, triangles: 0, things: 0, passes: 0, waits: 0 }; private asked: ((x: Promise<Uint8Array>) => void)[] = []
  /** The picture as numbers: red, green, blue and alpha of every pixel, row by row from the top. It is drawn anew for that, and the numbers arrive a moment later. */
  async pixels(): Promise<{ w: number; h: number; data: Uint8Array }> {
    const p = new Promise<Uint8Array>((done) => this.asked.push(done)); if (this.g.tool.hold) this.draw(0); const { width: w, height: h } = this.canvas, data = await p
    const d = plain(this.gpu.card, data); return { w, h, data: new Uint8Array(d.buffer, d.byteOffset, d.length) }
  }
  /** Average frames per second. */
  fps = 60
  /** Sun strength and sky light as the sky set them, before the look changes them. */
  sunPower = 3; ambient = 1
  private halos!: Halos; /** @internal */ around: Surroundings
  private slow = 0; private scale = 1; private lean = 0; /** So long it has to run well before something comes back, and how many seconds ago that was. */ private trust = 4; private back = Infinity; /** The picture is as coarse as it may get. */ private tight = false; private least = 1; private _v = new Vector3()
  constructor(readonly g: Game) {
    this.panes = new Panes(g)
    const c = card(); this.canvas = c.canvas; this.canvas.className = 'geco-canvas'; g.root.prepend(this.canvas)
    this.gpu = new Gpu(c); this.gpu.patient = !!g.tool.hold; this.pipeline = new Pipeline(this.gpu); this.pipeline.sun = this.sun; this.pipeline.shades = this.shades; this.halos = new Halos(); this.around = new Surroundings(this.gpu, this.pipeline)
    this.software = c.software; this.pipeline.look = () => this.switches(); this.setQuality(g.tool.quality ?? g.save.$quality ?? c.name)
    addEventListener('resize', () => this.resize()); new ResizeObserver(() => { this.stale = true }).observe(g.root); this.resize()
    this.watch(); this.gpu.early()
  }
  /** The card is lost, and no other shows the game yet: time stands still. */ gone = false; /** @internal There is none to draw on. */ off = false; private taken = false; private losses = 0
  private watch() { void this.gpu.device.lost.then((i) => { if (i.reason !== 'destroyed' || this.taken) void this.repair(i.message) }) }
  /** Drivers crash, laptops change to their other card, and phones take the memory of pages that nobody looks at. The game stands still, asks for a card again, sends it what it needs and goes on. */
  private async repair(why: string) {
    const { g } = this, turn = ++this.losses, late = () => { if (turn === this.losses) return false; sign.remove(); return true } /* the next one is lost as well: whoever asks for another goes on */; this.gone = this.off = true; this.taken = false; warn(`The graphics card was lost (${why || 'no reason given'}). The game asks for it again.`, 'If that happens often, it is usually too much memory: fewer or smaller textures.')
    const sign = document.createElement('div'); sign.className = 'geco-lost'; sign.style.cssText = 'position:absolute;inset:0;display:grid;place-items:center;background:#0008;color:#fff;font:500 18px system-ui,sans-serif;opacity:0;transition:opacity .3s 1s;z-index:9'; sign.textContent = t`The picture stopped. It comes back in a moment.`; g.root.append(sign); void sign.offsetWidth; sign.style.opacity = '1'
    this.pipeline.rest(); if (!await reopen()) { sign.innerHTML = `<div style="text-align:center"><p>${t`The graphics card did not come back.`}</p><button style="font:inherit;padding:10px 24px;border:0;border-radius:99px">${t`Load the game again`}</button></div>`; sign.querySelector('button')!.onclick = () => location.reload()
      while (!await reopen(5)) await new Promise((r) => setTimeout(r, 5000)) } // a browser that has seen two crashes gives a page no card for some minutes: then the game goes on all the same
    this.gpu.start(); this.pipeline.rest() /* somebody may have painted a portrait meanwhile, on sheets of the old one */; this.watch(); this.software = this.gpu.card.software; this.setQuality(g.tool.quality ?? g.save.$quality ?? this.gpu.card.name); await g.assets.resend(); if (late()) return; this.gpu.pictures.repaint(); g._plugins('card'); this.off = false
    if (!g.tool.hold && !this.pipeline.unseen) { await this.warm() /* or a player would go on among foes whose shaders are not there yet */; this.gpu.hurry = false } if (late()) return; this.gone = false; sign.remove(); if (g.tool.hold && !this.pipeline.unseen) g._frame(1e-3, 1) /* a game that plays draws the next picture by itself; where the tools hold time nobody would, and the new card's canvas is still empty */; g.emit('card')
  }
  /** @internal Takes the card away, as a crash would, and resolves when the game has another one: for tests. */
  async lose() { this.taken = true; const was = this.gpu.device; was.destroy(); await this.another(was) }
  /** @internal Resolves when the game has another card than this one. */
  async another(was: GPUDevice) { while (this.gone || this.gpu.device === was) await new Promise((r) => setTimeout(r, 20)) }
  get quality() { return this.pipeline.quality }
  /** 'low', 'medium', 'high' or 'ultra'. Chosen for the device unless the player sets it. */
  setQuality(name: string) {
    const q = pickNamed(QUALITIES, name, 'quality', 'setQuality'); this.full = this.pipeline.quality = this.gpu.card.kind === 'webgl2' ? { ...q, msaa: 0 } : this.software ? { ...q, air: [Math.min(q.air[0], 7000), Math.min(q.air[1], 56)] } : q; this.lean = 0; this.scale = 1; this.trust = 4; this.back = Infinity; this.pipeline.turn('SOFT', q.taps > 6); this.resize()
    this.fine(); this.afford()
  }
  /** Where there are so few pixels that any device can take several samples of each, it does. All shaders hang on that: so it is only looked at before a scene is shown, and a page that has no size yet says nothing. */
  private fine() { const n = this.canvas.width * this.canvas.height / this.scale ** 2, msaa = n > 1e4 && n < 4.5e5 ? 4 : 0; if (!QUALITIES[this.full.name].msaa && !this.software && this.gpu.card.kind === 'webgpu' && msaa !== this.full.msaa) this.full = { ...this.full, msaa } }
  private full!: Quality; /** The focus as the camera has set it last. */ private sharp = POST_DEFAULTS.focus
  /** Quality, less what a device that cannot keep up gives up for a sharp picture: finer shadows and light in the air first, then their reach, contact shadows and blur. */
  private afford() {
    const f = this.full, n = this.lean, q = this.pipeline.quality = n ? { ...f, taps: Math.min(f.taps, n > 1 ? 4 : 6), shadow: Math.max(512, f.shadow >> n), shadowFar: f.shadowFar * (n > 1 ? 0.7 : 1), rays: f.rays && n < 1, bounce: f.bounce && n < 1, mirrors: f.mirrors && n < 1, air: n > 1 ? [0, 0] : n ? [Math.min(f.air[0], 5184), Math.min(f.air[1], 48)] : f.air, swell: n > 1 ? [0, 0] : n ? [Math.min(f.swell[0], 128), Math.min(f.swell[1], 2)] : f.swell, ao: f.ao && n < 2, dof: f.dof && n < 2, swarm: f.swarm >> n } : f
    this.fitSun(); this.sun.count = q.parts; this.sun.far = this.reach || q.shadowFar; this.resize()
  }
  /** Puts every number of the picture back to what the look says, with changes on top. */
  private repaint(post: Partial<PostSettings> = {}) {
    const P = this.pipeline, l = this.look; this.sharp = POST_DEFAULTS.focus; Object.assign(P.post, structuredClone(POST_DEFAULTS), structuredClone(l.post), structuredClone(post))
    P.lamplight = l.lamplight && { to: Object.fromEntries(Object.entries(l.lamplight).filter(([k]) => !(k in post))), from: structuredClone(P.post) }
  }
  /** The art direction. Pass a name, and changes on top if you like. */
  setLook(name: LookName, post: Partial<PostSettings> = {}) {
    const l = this.look = pickNamed(LOOKS, name, 'look', 'look'); this.lookName = name
    this.repaint(post)
    GLOBALS.gStyle.value.set(l.style?.[0] ?? 0, l.style?.[1] ?? 0, l.style?.[2] ?? 3, 1); setColor(GLOBALS.gRim, new Color(l.rim ?? '#ffffff'))
    this.g.emit('look', name)
  }
  resize() {
    const r = this.g.root.getBoundingClientRect(), w = this.width = Math.max(1, Math.round(r.width || innerWidth)), h = this.height = Math.max(1, Math.round(r.height || innerHeight)), q = this.pipeline.quality
    const own = this.own = devicePixelRatio || 1; this.stale = false; let pr = Math.min(own, 2) * q.scale * this.scale; pr = Math.min(pr, Math.sqrt((this.software ? Math.min(q.maxPixels, 3.7e5) : q.maxPixels) / (w * h))) // where the processor draws, half a million take it a second
    // Less than a pixel for each pixel of the page shows as stairs next to the sharp text: small screens never get less, whatever has to be saved elsewhere.
    this.least = Math.min(1, own); this.tight = !this.software && w * h <= SMALL && pr <= this.least + 1e-3; if (this.tight || this.software && w * h <= 3.7e5) pr = Math.max(pr, this.least)
    // A device that cannot keep up must not get a second set of pictures to draw on beside the first.
    const now = [pr, w, h, q.msaa, q.rays].join(); if (now !== this.sized) { this.sized = now; this.pipeline.drop(); this.canvas.width = Math.max(1, Math.floor(w * pr)); this.canvas.height = Math.max(1, Math.floor(h * pr)) }
    this.pipeline.across = w; this.canvas.style.width = '100%'; this.canvas.style.height = '100%'
    this.g.emit('resize', w, h)
  }
  private sized = ''; private missed = 0; /** The page has laid it out anew, and pixels of the page for each of its own: a window that goes to another display says nothing of that. */ private stale = false; private own = 1
  /** Picture pixels per page pixel. */ get density() { return this.canvas.width / Math.max(1, this.width) }
  /** One map for the sun on a weak device, where the eye is far from what throws the shadows. Without the second one there is room for more pixels in it. */
  private fitSun() { const q = this.pipeline.quality; this.sun.size = q.shadow * (this.sun.single ? 1.5 : 1) }
  /** Work that draws something once and can wait until its shaders are there: pictures painted while a scene is built, or what a room reflects. In the order in which it was asked for. */ private due: { there: () => boolean; run: () => void; /** It draws the scene itself. */ scene: boolean }[] = []
  /**
   * @internal Paints something once. If its shaders are not there nobody waits for them: it is done as soon as they are, after everything that was asked for before it, and before a new scene is shown.
   * With null instead of shaders it draws the scene itself, and waits until that is ready. Tools wait for every shader, so there it is done at once.
   */
  soon(shaders: [Shader, Canvas][] | null, run: () => void) {
    const { pipeline } = this, there = () => shaders ? pipeline.there(...shaders) : !this.warming
    if (shaders && (this.g.tool.hold || this.off || there() && !this.due.length)) run(); else this.due.push({ there, run, scene: !shaders })
  }
  /** @internal A scene is made ready and nothing of it has been shown. */ warming = false
  /** all: also what still has to wait for its shaders. */
  settle(all = false) { while (this.due.length && (all || this.due[0].there())) guard('render', this.due.shift()!.run) }
  private rehearsed = Promise.resolve()
  /** @internal Gets the shaders of a scene ready before it is shown. For players only: tools wait for each shader where it is needed. One after the other: a scene may be left while it is made ready for a new card. */
  warm(first = false): Promise<void> { return this.rehearsed = this.rehearsed.then(() => this.rehearse(first)) }
  private async rehearse(first: boolean) {
    if (this.software) { this.pipeline.release(); return } this.warming = true; const most = first ? 15000 : 6000
    try { for (let on: GPUDevice | undefined; this.off || on !== this.gpu.device;) { // once more for another card, if this one is lost meanwhile
      while (this.off) await new Promise((r) => setTimeout(r, 50)); on = this.gpu.device
      this.fine(); this.afford(); await Promise.race([Promise.all(this.gpu.pending()), new Promise((r) => setTimeout(r, most))]) /* what paints the sky was asked for long ago */; mark('painters')
      this.g._frame(1 / 60, 1, false) /* the sky, the plants, the lamps and the cameras take their places */; this.g._frame(1 / 60, 1, false) /* and only now rooms and people know who can see them */; this.settle(); this.last = {}; const cam = this.rigs[0].three; cam.updateMatrixWorld()
      await this.pipeline.warm(() => { this.draw(0, true); for (const d of this.due) if (d.scene) guard('render', d.run) /* it is done once more when all is there */ }, this.g.scene, { camera: cam, x: 0, y: 0, w: this.width, h: this.height } as View, loading.shaded, most)
    } } catch { /* then they are translated when first drawn */ } finally { this.warming = false; this.settle() }
  }
  /** @internal puts the engine's own lights into a fresh scene */
  prepare() {
    const s = this.g.scene; s.background = null; s.fog = null; s.environment = null; s.environmentIntensity = 1; this.around.from(null)
    this.better = undefined; this.gpu.clockNow = 0 /* what is painted while the scene is built does not come late */; this.lamps.length = 0; this.last = {}; this.pipeline.unseen = true; this.shades.clear(); this.pipeline.late.clear(); this.pipeline.late.add(this.halos.mesh); this.pipeline.needsCopy = 0; turned(); this.pipeline.coming.clear(); this.pipeline.cut(); this.pipeline.leave(); this.gpu.turnOver()
    this.sun.position.set(0.5, 1, 0.35); this.sun.intensity = 0; this.sun.castShadow = true; this.hemi.intensity = 0; this.size = 1; this.reach = 0; this.sunPower = 0; this.ambient = 1; this.pipeline.dim = 1; this.pipeline.room = 0
    s.add(this.sun)
    this.repaint(this.g.config.post) // what a scene did to the picture ends with it
    this.rigs.length = 0; this.rigs.push(new CameraRig(this.g)); this.split(1); this.gather()
  }
  /** Divides the display between players: 1, 2, 3 or 4 cameras. */
  split(n: number) {
    if (!(n >= 1 && n <= 4)) fail(`split(${n}) is not possible.`, 'Use 1, 2, 3 or 4.')
    while (this.rigs.length < n) this.rigs.push(new CameraRig(this.g))
    this.rigs.length = n; this.g.emit('split', n)
  }
  /** @internal Says who looks at the scene in this picture: as a frame begins, for whoever decides then what is drawn, and once more when the cameras have moved. */
  gather(fresh = false) {
    const { eyes } = this, rigs = this.whole ? this.rigs.slice(0, 1) : this.rigs, R = this.whole ? [[0, 0, this.width, this.height]] : this.rects(), all = rigs.map((r) => eyes.of(r)), four = this.spare(); if (four) { R.push([this.width / 2, 0, this.width / 2, this.height / 2]); all.push(four) }
    all.forEach((e, i) => { const { three } = e, [, , w, h] = R[i]; three.aspect = w / h; three.updateProjectionMatrix(); e.high = h; if (this.panes.all.length) e.look() }); this.lookers = all; this.parts = R as Part[]; this.wide = this.width; this.tall = this.height; const more = this.panes.look(all, R, fresh); return eyes.set(rigs, four ? [four, ...more] : more)
  }
  private one = false
  /** @internal For a while all of the display shows what the first camera sees, without lines between views: a replay for everybody. */
  get whole() { return this.one } set whole(v: boolean) { this.one = v; this.g.root.classList.toggle('geco-whole', v) }
  /** Rectangles for each screen, in page pixels from the bottom left. */
  rects(): [number, number, number, number][] {
    const w = this.width, h = this.height, n = this.rigs.length
    if (n === 1) return [[0, 0, w, h]]
    if (n === 2) return w >= h ? [[0, 0, w / 2, h], [w / 2, 0, w / 2, h]] : [[0, h / 2, w, h / 2], [0, 0, w, h / 2]]
    return [[0, h / 2, w / 2, h / 2], [w / 2, h / 2, w / 2, h / 2], [0, 0, w / 2, h / 2], [w / 2, 0, w / 2, h / 2]].slice(0, n) as any
  }
  /**
   * Lets the graphics card paint a picture from a few lines of WGSL, for any material to wear: map: g.render.paint('tiles', 256, 'fn paint(uv: vec2f, px: vec2f) -> vec4f { … }').
   * uv runs from 0 to 1 from the top left. Values come along as { heat: { value: 1 } } and are read as m.heat; after a change picture.again() paints it anew. It ends with the scene, unless the next one shows it too.
   */
  paint(name: string, size: number | [number, number], code: string, uniforms: Uniforms = {}, o: PaintOptions = {}): Sheet & { again(): void } {
    check(o, 'PaintOptions', 'g.render.paint'); const [w, h] = typeof size === 'number' ? [size, size] : size, x = effect(name, code, uniforms), s = this.gpu.pictures.sheet(name, w, h, o.hdr ? 'rgba16float' : o.data ? 'rgba8unorm' : 'rgba8unorm-srgb', { mips: Math.floor(Math.log2(Math.max(w, h))) + 1, repeat: o.repeat ?? true, aniso: this.quality.anisotropy })
    s.again = () => { if (!s.card) return; this.pipeline.paint(x, s); this.gpu.pictures.halve(s.tex) }; s.missed = () => { s.anew(); lent(s); this.due.push({ there: () => this.pipeline.there([x, face(s)]), run: s.again!, scene: false }) } /* a picture is being recorded just now */
    lent(s); this.soon([[x, face(s)]], s.again); return s as Sheet & { again(): void }
  }
  /** An effect of your own over the finished picture, in WGSL: g.render.over('heat', 'fn paint(uv: vec2f, px: vec2f) -> vec4f { … textureSampleLevel(tMap, tMapS, uv, 0) … }', { k }). tMap is the picture so far. visible = false switches it off; it ends with the scene. */
  over(name: string, code: string, uniforms: Uniforms = {}): Shader { const x = effect(name, code, { tMap: { value: null }, ...uniforms }); this.pipeline.after.push(x); return x }
  /** Lights and reflects the world with a picture of its surroundings: a scene to photograph, or a panorama. */
  setEnvironment(source: Texture | Scene | null, intensity = 1, at?: Vector3) { this.around.from(source, at); if (source) this.ambient = intensity }
  /**
   * @internal Lets everything mirror what is seen from a place in the scene just now, or in another scene. The picture belongs to whoever asks.
   * again: takes the picture once more. It is called when all shaders are there, if some were not: no player waits for what only a mirror shows.
   */
  mirrorFrom(at: Vector3, scene = this.g.scene, again?: () => void) {
    const own = scene === this.g.scene, loose = !!again && !this.g.tool.hold, s = this.around.take(scene, at, own ? this.pipeline.shines.map((s) => ({ ...s, shade: -1 } /* whose shadow maps are not drawn yet */)) : [], loose)
    if (loose && !this.around.whole && !this.warming) this.better = again; return s
  }
  private better?: () => void
  addLamp(o: LightOptions): Lamp {
    const l = new Lamp(); if (o.on) l.on = o.on
    if (o.pos) toVec(o.pos, l.pos, o.on ? undefined : (x, z) => this.g.groundAt(x, z) + 2, 'light pos'); else if (o.on) l.pos.set(0, 1.5, 0)
    if (o.color !== undefined) toColor(o.color, l.color)
    l.power = o.power ?? 1; l.range = o.range ?? 9; l.flicker = o.flicker ?? 0; l.glow = o.glow ?? false; if (o.room) l.room = new Box3().setFromPoints(o.room.map((p) => new Vector3(...p)))
    if (o.toward) { l.cone = o.cone ?? 0.9; toVec(o.toward as Place, l.dir).sub(o.on ? this._v.set(0, 0, 0) : l.pos).normalize(); l.shadow = o.shadow ?? false }
    this.lamps.push(l); return l
  }
  private updateLamps(dt: number) {
    const list = this.lamps, P = this.pipeline, S = P.shines, C = P.cones, nearest = (a: Lamp, b: Lamp) => this.eyes.near(a._w) - this.eyes.near(b._w) /* to whoever stands nearest: everybody's view counts */; S.length = C.length = 0
    for (let i = list.length - 1; i >= 0; i--) if (!list[i].alive || (list[i].on && !list[i].on!.alive)) list.splice(i, 1)
    const dark: Lamp[] = [], glow: Lamp[] = []
    for (const l of list) {
      if (l.on) { const { _ob: o, parent } = l.on; if (parent) { o.getWorldPosition(_at); o.getWorldQuaternion(_turn) } else { _at.copy(o.position); _turn.copy(o.quaternion) } l._w.copy(l.pos).applyQuaternion(_turn).add(_at) } else l._w.copy(l.pos)
      l._d.copy(l.dir).normalize(); if (Number.isNaN(l._w.x + l._w.y + l._w.z + l._d.x + l._d.y + l._d.z + l.range + l.color.r + l.color.g + l.color.b)) { warn('A lamp is nowhere: one of its numbers (pos, dir, range, color) is NaN, so it does not shine.', 'Look for 0 / 0 or a missing number in what moves it.'); continue }
      if (l.flicker || l._f < 1) l._f += ((l.flicker ? 1 - l.flicker * 0.5 * fxRng.next() : 1) - l._f) * Math.min(1, dt * 14); const lit = l.enabled && !l._out && l.power > 0; l._level = clamp(l._level + (lit ? dt * 12 : -1)); if (!lit || l._in) continue
      if (l.glow) glow.push(l)
      const s = l._shine; s.power = l.power * (l.cone ? 60 : 14) * l._f * l._level; s.range = l.range; s.box = l.room; s.pane = l.pane; s.shade = -1; s.dir = undefined; s.decay = l._wide ? 1 : 2
      if (l.cone) { if (l.on) l._d.applyQuaternion(_turn); s.dir = l._d; s.outer = Math.min(1.5, l.cone / 2); s.inner = s.outer * 0.4; s.torch = l.beam; s.decay = 1.6; if (l.shadow) dark.push(l) } if ((s.hole = l.hole)) s.dir = l._d; s.out = l.out
      S.push(s)
    }
    if (glow.length > HALOS) glow.sort(nearest); this.halos.begin(); for (const l of glow.slice(0, HALOS)) this.halos.add(l._w, l.color, Math.min(4, 1.3 * l.power * l._f), 0.35 + l.range * 0.11); this.halos.end()
    if (dark.length > CONES) dark.sort(nearest) // a street full of headlamps: the nearest ones cast shadows
    dark.slice(0, CONES).forEach((l, i) => { const c = l._cone ??= cone(); placeCone(l._w, l._d, l._shine.outer!, l.range, c, l.out); l._shine.shade = i; C.push(c) })
    if (this.panes.all.length) for (let i = S.length - 1; i >= 0; i--) if (S[i].out && (S[i].shade! < 0 || !P.outlets)) S.splice(i, 1) // without a map such a light would come through every wall
  }
  /** @internal From the air one sees woods whose trees would throw no shadow: so many times farther they reach while every eye is high above the ground (World.frame). */ loft = 1
  /** Metres up to which the sun throws shadows. 0: as far as the device affords. The sky sets it: g.sky({ shadows: 600 }). */ reach = 0
  /** How big the scene is: 1 for people, 0.2 for things on a table. Shadows and contact darkening follow it. The sky sets it indoors. */
  size = 1
  /** @internal */ frame(dt: number) {
    GLOBALS.gTime.value += dt; this.pipeline.now = this.g.time; const q = this.pipeline.quality; this.sun.far = this.reach || (this.size < 1 ? Math.max(3, q.shadowFar * this.size ** 1.6) : q.shadowFar * this.loft); this.sun.ebb = 0.1 * this.loft /* from high up one would see where they end: the shade of a mountain on the sea was cut off as with a ruler */; GLOBALS.gSoft.value.x = q.taps; GLOBALS.gSoft.value.w = this.pipeline.size = Math.max(0.05, this.size)
    const l = this.look; this.sun.intensity = this.sunPower * (l.sun ?? 1); GLOBALS.gEnv.value.x = this.ambient * (l.ambient ?? 1); setColor(GLOBALS.gHemiSky, this.hemi.color, this.hemi.intensity); setColor(GLOBALS.gHemiGround, this.hemi.groundColor, this.hemi.intensity)
    GLOBALS.gSunDir.value.copy(this.sun.position).normalize(); setColor(GLOBALS.gSunColor, this.sun.color, this.sun.intensity); const rim = GLOBALS.gRim.value; GLOBALS.gWhite.value = clamp(Math.max(rim.x, rim.y, rim.z), 0.03, 1) ** 0.42 // the sky dims the rim light with the day
    this.updateLamps(dt)
    const R = this.rects(), P = this.pipeline; this.jumped = false; this.rigs.forEach((r, i) => { const cam = r.three; cam.aspect = R[i][2] / R[i][3]; r.unbend(); _was.copy(cam.position); r.update(dt); this.bend?.(r, dt); if (_was.distanceToSquared(cam.position) > 64) this.jumped = true }); this.spare()?.led!.update(dt); if (this.cuts !== P.cuts) { this.cuts = P.cuts; this.jumped = true } if (this.gather()) this.jumped = true
    const small = this.rigs.some((r) => r.play > 0) // seen from above or from the side
    GLOBALS.gStyle.value.w = damp(GLOBALS.gStyle.value.w, small ? this.g.boards?.length ? 2.8 : 1.7 : 1, 5, dt)
  }
  /** @internal Openings between a camera and its hero: see kit/portal.ts. */ bend?: (rig: CameraRig, dt: number) => void
  /** @internal In this picture a camera stands elsewhere than in the last one, as after a cut in a film. In frame() it still stood there: whoever leaves out what it does not see looks again in draw(), or the first picture of the new place would lack its people, or a wall. */ jumped = false; private cuts = 0
  private last: Partial<Record<keyof Gpu['turns'], number>> = {}
  /** Tells all shaders what there is in the scene: what it lacks they leave out. What goes away may come back in a moment, as the light does between sunset and moonrise. */
  private switches() {
    const G = GLOBALS, now = G.gTime.value, need = (k: keyof Gpu['turns'], on: boolean) => { if (on) this.last[k] = now; this.pipeline.turn(k, on || now - (this.last[k] ?? -9) < 3) }, sun = G.gSunColor.value, asks = this.gpu.common?.asks
    need('SUN', sun.x + sun.y + sun.z > 0); need('COVER', G.gCover.value.x + G.gCover.value.y > 0); need('TIDE', G.gTide.value.y > 0); need('ROOF', G.gShade.value.y > 0); need('GATES', !!this.g.physics?.gates?.all.length); need('VEIL', this.gpu.wants.veil); need('PRINTS', this.gpu.wants.prints); need('SEASON', G.gSeasonA.value.w + G.gSeasonLow.value.w > 0); this.pipeline.turn('AIR', this.pipeline.air.wanted); need('CONES', this.pipeline.aimed || this.lamps.some((l) => l.cone > 0 || l.hole) || !!this.g.inputs?.index.has('light') /* somebody will have a torch: all shaders would be made anew when it is found */); { const P = this.pipeline, Q = P.quality, native = this.gpu.card.kind === 'webgpu'; this.pipeline.turn('NEAR', Q.ao && native && (P.post.ao > 0 || Q.bounce && P.post.bounce > 0)); this.pipeline.turn('SHINE', this.full.mirrors && native && P.post.mirrors > 0) } if (asks) { need('LV_SUN', !!asks.LV_SUN); need('LV_AGE', !!asks.LV_AGE); need('LV_YEARS', !!asks.LV_YEARS); this.pipeline.turn('LV_CUT', !!asks.LV_CUT) }
  }
  /** @internal A little light from the eye itself, or round whoever a camera follows: so nobody stands before a black wall. */
  eyeLight(e: Eye) {
    const { rig } = e, { players, player } = this.g, first = rig?.mode === 'first', on = first || rig?.mode === 'third' ? 3.4 * this.pipeline.post.eyes : 0, hero = (players[this.eyes.own.indexOf(e)] as any)?.entity ?? player
    GLOBALS.gEyeLight.value.set(on * 0.78, on * 0.87, on * 0.95, on ? first ? 6.5 : 7.5 : 0); if (first || !hero?._ob) GLOBALS.gEyeLightAt.value.copy(e.three.position); else { const at = GLOBALS.gEyeLightAt.value; at.copy(hero.drawnAt).y += (hero.height ?? 1.7) * 0.8; at.applyMatrix4(rig!.image) }
  }
  /** @internal */ draw(dt: number, now = !!this.g.tool.hold) {
    // The card is behind: one more picture would only make all of them later, and the hands of the player with them.
    if (this.off || !now && this.gpu.waiting > 2) { this.missed += dt; return } dt += this.missed; this.missed = 0
    this.gpu.clockNow = this.g.time; if (this.due.length && !this.warming) this.settle(); if (this.better && !this.gpu.pending(true).length) { const f = this.better; this.better = undefined; guard('render', f) }
    this.measure(dt); if (this.stale || this.own !== (devicePixelRatio || 1)) this.resize() // before drawing: changing the size empties the canvas
    this.switches()
    const { fog: mist, environment, overrideMaterial } = this.g.scene; if (mist) warn('scene.fog is not drawn.', 'Haze over all of the land: g.sky({ haze: 2 }). A bank of fog: g.mist({ at, size }).'); if (environment) warn('scene.environment is not looked at.', 'Give that picture to g.render.setEnvironment(texture), after g.sky().'); if (overrideMaterial) warn('scene.overrideMaterial is not drawn.', 'Give the things themselves another material, or e.tint(colour).')
    const { pipeline } = this, given = pipeline.post as any; for (const k in given) { const v = given[k]; if (!(Array.isArray(v) ? v.some(Number.isNaN) : Number.isNaN(v ?? NaN))) continue; warn(`post.${k} is ${v}, which would leave nothing of the picture.`, 'Look for 0 / 0 or a missing number in what sets it. It was put back to what is usual.'); given[k] = structuredClone((POST_DEFAULTS as any)[k]) }
    pipeline.bright = clamp(+(this.g.save.$bright ?? 0) || 0, -1, 1); pipeline.glow = this.g.save.$hdr ?? true
    const post = pipeline.post, fog = GLOBALS.gFog.value, start = fog.w
    if (this.gpu.turns.NEAR || this.gpu.turns.SHINE) pipeline.moved.look(this.g.entities)
    const seen = this.whole ? this.rigs.slice(0, 1) : this.rigs, single = this.quality.name === 'low' && seen.every((r) => /top|iso|side|chase|group/.test(r.mode)); if (single !== this.sun.single) { this.sun.single = single; this.fitSun() } // all views draw their shadows into the same maps
    pipeline.lazy = !this.g.tool.hold && seen.length === 1; this.cost = { calls: 0, triangles: 0, things: 0, passes: 0, waits: 0 }; { const { own } = this.eyes; if (own.length !== seen.length || this.wide !== this.width || this.tall !== this.height || own.some((e, i) => e.rig !== seen[i])) this.gather() /* the display was divided, or has another size, since the frame began */ } this.panes.paint(dt, now); this.parts.forEach(([x, y, w, h], i) => {
      const eye = this.lookers[i], rig = eye.rig ?? eye.led!, cam = rig.three; fog.w = start; this.g.emit('view', eye.rig ?? eye, eye); this.panes.viewed(eye) // show or hide what only one player may see, and give each the light and air of where they are
      if (cam instanceof PerspectiveCamera && Math.abs(cam.aspect - w / h) > 1e-4) cam.aspect = w / h
      cam.updateProjectionMatrix(); cam.updateMatrixWorld(); if (Number.isNaN(cam.matrixWorld.determinant() + cam.position.x + cam.position.y + cam.position.z)) warn('The camera is nowhere: one of its numbers is NaN, so there is no picture.', 'Look for 0 / 0 or a missing number in what it was given last, or in the place of what it follows (g.camera.target.pos).'); GLOBALS.gGap.value.copy(rig.gap); GLOBALS.gHole.value.copy(rig.hole)
      this.eyeLight(eye)
      { const T = [rig.target].flat()[0], who: any = T instanceof Entity ? T : (this.g.players[i] as any)?.entity; if (who?._ob) { if (who.grounded !== false) pipeline.ground = this._v.copy(who.drawnAt).y } else pipeline.ground = T instanceof Vector3 ? T.y : this.g.terrainHeight?.(cam.position.x, cam.position.z) ?? 0 }
      const back = pipeline.backdrop = post.backdrop >= 0 ? post.backdrop : Math.max(rig.mode === 'side' ? 0.5 : 0, pipeline.quality.dof ? 0 : Math.min(0.9, post.dof * 1.2))
      if ((post.dof > 0 || back > 0) && post.focus === this.sharp) post.focus = this.sharp = rig.focus; this.sun.focus = rig.focus // a game that says how far away it is to be sharp has its way
      // A long lens far away, as in views from above, shows things as large as a near one: the air before them counts as little.
      fog.w = Math.max(rig.play, fog.w + Math.min(rig.focus, 200) * 0.9 * Math.max(0, 1 - Math.tan(cam.fov * Math.PI / 360) / 0.57735)) // and there is none before the last of those who play
      pipeline.render(this.g.scene, { camera: cam, x, y, w, h }, dt, this.sun.intensity > 0.2 ? Math.min(1, this.sun.intensity / 2) : 0, null, i === 0); this.spent(this.gpu.shown)
    }); fog.w = start; this.panes.reveal(); this.g.emit('viewed'); for (const r of this.rigs) r.unbend()
    this.gpu.shapes.think(now ? Infinity : 1.5, now ? 6e4 : Infinity, now ? 8000 : 0); if (!now) { this.gpu.shapes.settle(1.5); this.gpu.sent(); this.pipeline.shown(); if (!this.gpu.reads) this.g.assets.pictures.more(this.gpu.hurry ? 2 ** 23 /* the curtain is still down: whatever goes now holds up nobody later */ : undefined) }
    if (this.asked.length) { const p = this.gpu.pictures.read(this.gpu.card.context.getCurrentTexture()); for (const f of this.asked.splice(0)) f(p) }
  }
  /** @internal The picture as it is now, small enough to be taken in a moment: what stays on the screen while the next scene is built. whole: with all its pixels, if it takes the place of the game at once. */
  still(whole = false): HTMLCanvasElement | undefined {
    try { const k = whole ? 1 : Math.min(1, 1600 / Math.max(this.canvas.width, this.canvas.height)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(this.canvas.width * k)); c.height = Math.max(1, Math.round(this.canvas.height * k)); this.draw(0, true); c.getContext('2d', { alpha: false })!.drawImage(this.canvas, 0, 0, c.width, c.height); return c } catch { /* then the next scene comes without it */ }
  }
  private measure(dt: number) {
    if (dt <= 0 || this.g.tool.hold) return
    this.fps += (1 / dt - this.fps) * 0.05
    // What cannot be kept up is saved on light and shadow first, then on pixels; both come back when there is time for them. Where the card says how long it works, its word counts, else how long a picture is under way:
    // if it is idle half of the time, the game is slow for another reason, or the browser shows no more pictures than that to save power, and a poorer picture would not help. It gets more to do only if that will fit.
    const { time, took } = this.gpu, work = time * this.lookers.length, ms = work || (took > 1 ? took : 0), idle = ms > 0 && ms < 500 / this.fps, room = work * 1.25 < 13; this.back += dt
    this.slow = clamp(this.slow + (idle || this.fps > 57 && room ? -dt * 0.4 : this.fps < 48 ? dt : 0), -this.trust, 2); const last = this.scale <= 0.55 || this.tight, up = this.slow <= -this.trust
    if (this.slow >= 2) {
      if (this.back < 20) this.trust = Math.min(128, this.trust * 3) /* it had only just come back: a picture that changes to and fro is worse than a plain one */; this.back = Infinity
      if (!this.lean || last && this.lean < 2) { this.slow = 0; this.lean++; this.afford() } else if (!last) { this.slow = 0; this.scale *= 0.85; this.resize() }
    } else if (up && (this.scale < 1 || this.lean)) { this.slow = this.back = 0; if (this.scale < 1) { this.scale = Math.min(1, this.scale / 0.92); this.resize() } else { this.lean--; this.afford() } }
  }
  /** Is a place on the screen? Gives page pixels, and whether it is in front of the camera. */
  toScreen(p: Vector3, view = 0) {
    const [x, y, w, h] = this.rects()[view] ?? this.rects()[0], cam = this.rigs[view]?.three ?? this.rigs[0].three, v = this._v.copy(p).project(cam)
    return { x: x + (v.x * 0.5 + 0.5) * w, y: this.height - y - h + (0.5 - v.y * 0.5) * h, front: v.z < 1 && v.z > -1, inside: v.z < 1 && Math.abs(v.x) <= 1 && Math.abs(v.y) <= 1 }
  }
  /** Size of a three.js object in metres. */
  measureObject(o: any) { return new Box3().setFromObject(o).getSize(new Vector3()) }
}

declare module '../game' {
  interface GameConfig {
    /** Art direction: the picture, the light and the style of the interface together (docs: looks). */
    look?: LookName
    /** Fine changes to the look's picture, e.g. { bloom: 0.8 }. */
    post?: Partial<PostSettings>
  }
  interface Game {
    /** The renderer: g.render.gpu is the graphics card (WebGPU), g.render.pipeline the effects. */
    render: Render
    /** The camera. With split screen, each player has their own: player.camera. */
    readonly camera: CameraRig
    /** Changes the art direction while playing. */
    look(name: LookName, post?: Partial<PostSettings>): void
    /** Adds a lamp. Keep the result to move, dim or remove it. */
    light(o: LightOptions): Lamp
  }
}
export const renderPlugin: Plugin = {
  name: 'render', order: 50,
  install(g) {
    const r = g.render = new Render(g)
    Object.defineProperty(g, 'camera', { get: () => r.rigs[0], configurable: true })
    g.look = (name, post) => r.setLook(name, post)
    g.light = (o) => r.addLamp(check(o, 'LightOptions', 'g.light') ?? {})
    r.setLook(g.config.look ?? 'natural', g.config.post); r.pipeline.early()
    // Before all other parts begin a scene: whatever they add then, a lamp or an effect, belongs to it.
    g.plugins.push({ name: 'stage', order: -1e3, sceneStart(g) { r.prepare(); if (r.lookName !== (g.config.look ?? 'natural')) g.look(g.config.look ?? 'natural', g.config.post) }, tick() { for (const rig of r.rigs) rig.unbend() /* the rules know a camera where its hero is */ }, frame() { r.gather(true) }, draw() { if ((r.jumped || r.panes.all.length) && r.gather()) r.jumped = true /* the title, a film or the game itself may have moved a camera since */ }, sceneEnd() { r.panes.clear() } })
  },
  sceneReady(g) { for (const r of g.render.rigs) r.opening() },
  frame(g, dt) { g.render.frame(dt) },
  draw(g, dt) { g.render.draw(dt) },
}
