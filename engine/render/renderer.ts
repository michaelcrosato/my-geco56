import { Box3, type BufferGeometry, Color, FogExp2, HemisphereLight, type Mesh, NoToneMapping, PCFShadowMap, PMREMGenerator, PerspectiveCamera, PointLight, Scene, SpotLight, SRGBColorSpace, Texture, Vector3, WebGLRenderer, WebGLRenderTarget } from 'three'
import { machine } from '../core/device'
import { loading } from '../core/loading'
import type { Game, Plugin } from '../game'
import { Entity } from '../core/entity'
import { guard, check, fail, pickNamed, warn } from '../core/errors'
import { clamp, damp, fxRng, toColor, toVec, type Place, type Tint } from '../core/math'
import { GLOBALS, patchShaders, setColor } from './chunks'
import { LOOKS, type LookDef } from './looks'
import { Pipeline, POST_DEFAULTS, QUALITIES, type PostSettings, type Quality, type View } from './pipeline'
import { CameraRig } from './camera'
import { Halos } from './halos'
import { TORCH } from './beam'
import { Sun } from './sun'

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
  /** Casts shadows. Only cones can, and only two at a time. */
  shadow?: boolean
  /** Shows a soft glow at the source. */
  glow?: boolean
}
/** A light you can change while it shines. */
/** While the shadows are drawn, some meshes have a simpler shape: nobody can tell, and each is drawn once for every part of the sun's shadow. */
function simpleShadows(gl: WebGLRenderer, shades: Map<Mesh, BufferGeometry>, sun: Sun) {
  const sm = gl.shadowMap as any, draw = sm.render as (lights: unknown[], scene: unknown, camera: unknown) => void
  sm.render = (lights: unknown[], scene: unknown, camera: unknown) => {
    if (!lights.length) return draw.call(sm, lights, scene, camera); const was: BufferGeometry[] = []; for (const [m, low] of shades) { was.push(m.geometry); m.geometry = low } sun.shadow.drawing(true)
    try { draw.call(sm, lights, scene, camera) } finally { sun.shadow.drawing(false); let i = 0; for (const m of shades.keys()) m.geometry = was[i++] }
  }
}
export class Lamp {
  pos = new Vector3(); dir = new Vector3(0, -1, 0); color = new Color('#ffd9a8'); power = 1; range = 9; flicker = 0; cone = 0; shadow = false; glow = false; /** The light of a hand torch: hot middle, clear edge, soft spill as far as the cone goes. */ beam = false; on?: Entity; alive = true; enabled = true
  /** @internal */ _w = new Vector3(); _level = 0; _f = 1; /** @internal The shaders for it are still being translated: it does not shine yet. */ waits = false
  remove() { this.alive = false }
}

/** Up to so many page pixels a screen counts as small: phones and small windows. */
const SMALL = 1.05e6
export class Render {
  readonly gl: WebGLRenderer
  readonly pipeline: Pipeline
  readonly canvas: HTMLCanvasElement
  /** The sun or moon. */
  readonly sun = new Sun(0xffffff, 3)
  /** Light from the sky and ground when there is no environment picture. */
  readonly hemi = new HemisphereLight(0xffffff, 0x887766, 0)
  readonly rigs: CameraRig[] = []
  readonly lamps: Lamp[] = []
  /** Simpler shapes that some meshes have while shadows are drawn: g.render.shades.set(mesh, geometry). */ readonly shades = new Map<Mesh, BufferGeometry>()
  look: LookDef = LOOKS.natural; lookName: LookName = 'natural'
  width = 1; height = 1
  /** How many screens share the display. */
  views: View[] = []
  /** True when there is no graphics card and the processor draws. */
  software = false
  /** Average frames per second. */
  fps = 60
  /** Sun strength and sky light as the sky set them, before the look changes them. */
  sunPower = 3; ambient = 1
  private halos!: Halos; private points: PointLight[] = []; private spots: SpotLight[] = []; private pmrem: PMREMGenerator; private env?: WebGLRenderTarget
  private slow = 0; private scale = 1; private lean = 0; /** The picture is as coarse as it may get. */ private tight = false; private least = 1; private _v = new Vector3()
  constructor(readonly g: Game) {
    patchShaders()
    const best = machine(); this.canvas = best.canvas; this.canvas.className = 'geco-canvas'; g.root.prepend(this.canvas)
    let gl: WebGLRenderer
    try { gl = new WebGLRenderer({ canvas: this.canvas, context: best.gl! }) }
    catch { fail('This browser cannot draw 3D graphics (WebGL2 is missing or switched off).', 'Open the game in an up-to-date Chrome, Edge, Firefox or Safari, and turn on hardware acceleration.') }
    this.gl = gl!; gl!.outputColorSpace = SRGBColorSpace; gl!.toneMapping = NoToneMapping; gl!.shadowMap.enabled = true; gl!.shadowMap.type = PCFShadowMap; gl!.info.autoReset = false; simpleShadows(gl!, this.shades, this.sun)
    // Asking every shader for its errors makes a browser finish translating it at once. Whoever writes shaders sees them in check and play.
    this.gl.debug.checkShaderErrors = Object.keys(g.tool).length > 0
    this.pipeline = new Pipeline(gl!); this.pipeline.sun = this.sun; this.halos = new Halos(this.pipeline); this.pmrem = new PMREMGenerator(gl!)
    this.software = best.software; this.setQuality(g.tool.quality ?? g.save.$quality ?? best.name)
    addEventListener('resize', () => this.resize()); this.resize()
    this.canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); warn('The graphics context was lost.', 'Usually too much memory: use fewer or smaller textures.') })
  }
  get quality() { return this.pipeline.quality }
  /** 'low', 'medium', 'high' or 'ultra'. Chosen for the device unless the player sets it. */
  setQuality(name: string) {
    const q = pickNamed(QUALITIES, name, 'quality', 'setQuality'); this.full = this.pipeline.quality = q; this.lean = 0; this.scale = 1; this.resize()
    if (!q.msaa && !this.software && this.canvas.width * this.canvas.height < 4.5e5) this.full = { ...q, msaa: 4 } // so few pixels that any device can take several samples of each
    this.afford(); this.setLamps(this.full.lights)
  }
  private full!: Quality
  /** Quality, less what a device that cannot keep up gives up for a sharp picture: finer shadows first, then their reach, contact shadows and blur. */
  private afford() {
    const f = this.full, n = this.lean, q = this.pipeline.quality = n ? { ...f, taps: Math.min(f.taps, n > 1 ? 4 : 6), shadow: Math.max(512, f.shadow >> n), shadowFar: f.shadowFar * (n > 1 ? 0.7 : 1), rays: f.rays && n < 1, ao: f.ao && n < 2, dof: f.dof && n < 2, msaa: n > 1 ? Math.min(f.msaa, 2) : f.msaa } : f
    this.fitSun(); this.sun.shadow.camera.far = q.shadowFar; (this.sun.shadow as any).map?.dispose(); (this.sun.shadow as any).map = null; GLOBALS.gSoft.value.x = q.taps; this.resize()
  }
  /** Puts every number of the picture back to what the look says, with changes on top. */
  private repaint(post: Partial<PostSettings> = {}) {
    const P = this.pipeline, l = this.look; Object.assign(P.post, structuredClone(POST_DEFAULTS), structuredClone(l.post), structuredClone(post))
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
    const own = devicePixelRatio || 1; let pr = Math.min(own, 2) * q.scale * this.scale; pr = Math.min(pr, Math.sqrt((this.software ? Math.min(q.maxPixels, 3.7e5) : q.maxPixels) / (w * h))) // where the processor draws, half a million take it a second
    // Less than a pixel for each pixel of the page shows as stairs next to the sharp text: small screens never get less, whatever has to be saved elsewhere.
    this.least = Math.min(1, own); this.tight = !this.software && w * h <= SMALL && pr <= this.least + 1e-3; if (this.tight || this.software && w * h <= 3.7e5) pr = Math.max(pr, this.least)
    // A device that cannot keep up must not get a second set of pictures to draw on beside the first.
    const now = [pr, w, h, q.msaa].join(); if (now !== this.sized) { this.sized = now; this.pipeline.drop() }
    this.gl.setPixelRatio(pr); this.gl.setSize(w, h, false); this.canvas.style.width = '100%'; this.canvas.style.height = '100%'
    this.g.emit('resize', w, h)
  }
  private sized = ''
  /** One map for the sun on a weak device, where the eye is far from what throws the shadows. Without the second one there is room for more pixels in it. */
  private fitSun() { const s = this.sun.shadow, q = this.pipeline.quality, n = q.shadow * (s.single ? 1.5 : 1); s.mapSize.set(n, n) }
  private setLamps(n: number) {
    while (this.points.length < n) { const p = new PointLight(0xffffff, 0, 10, 2); p.name = 'lamp'; this.points.push(p) }
    while (this.points.length > n) this.points.pop()!.removeFromParent()
    for (const p of this.points) this.g.scene.add(p)
  }
  /** @internal gets the shaders of the scene ready before it is shown */
  /** @internal Work that draws the scene once and can wait until its shaders are there, such as what a room reflects: done sooner, every material would be translated twice. */ readonly due: (() => void)[] = []
  private warming = false
  private settle() { for (const f of this.due.splice(0)) guard('render', f) }
  /** @internal */ async warm(first = false) { if (this.software) return; this.warming = true; try { await this.translate(first) } finally { this.warming = false; this.settle() } }
  private async translate(first: boolean) { try { this.resize(); this.g._frame(1 / 60, 1, false) /* the sky, the plants and the lamps take their places */; const cam = this.rigs[0].three; cam.updateMatrixWorld(); const s = loading.built(); if (s) this.g.save.$build = s; await this.pipeline.warm(this.g.scene, { camera: cam, x: 0, y: 0, w: this.width, h: this.height } as any, loading.shaded, first ? 15000 : 6000) } catch { /* then they are translated when first drawn */ } }
  /** @internal puts the engine's own lights into a fresh scene */
  prepare() {
    const s = this.g.scene; s.background = null; s.fog = new FogExp2(0xffffff, 0.01); s.environment = null; s.environmentIntensity = 1
    this.lamps.length = 0; this.shades.clear(); this.pipeline.late.clear(); this.pipeline.late.add(this.halos.mesh, this.halos.shade); this.pipeline.needsCopy = 0; this.pipeline.cut()
    this.sun.position.set(0.5, 1, 0.35); this.sun.intensity = 0; this.sun.castShadow = true; this.sun.shadow.normalBias = 0.05; this.sun.shadow.bias = -0.0006; this.sun.shadow.radius = 1.6; this.sun.shadow.camera.layers.enable(1) /* bodies that only cast shadows live there */; this.hemi.intensity = 0; this.size = 1; this.sunPower = 0; this.ambient = 1
    s.add(this.sun, this.hemi, ...this.points)
    for (const sp of this.spots) { sp.intensity = 0; s.add(sp, sp.target) }
    this.cones((this.g.assets.manifest['data:uses'] as any)?.inline.cones ?? 0) // a torch that is found later
    this.repaint(this.g.config.post) // what a scene did to the picture ends with it
    this.rigs.length = 0; this.rigs.push(new CameraRig(this.g)); this.split(1)
  }
  /** Divides the display between players: 1, 2, 3 or 4 cameras. */
  split(n: number) {
    if (!(n >= 1 && n <= 4)) fail(`split(${n}) is not possible.`, 'Use 1, 2, 3 or 4.')
    while (this.rigs.length < n) this.rigs.push(new CameraRig(this.g))
    this.rigs.length = n; this.g.emit('split', n)
  }
  /** @internal For a while all of the display shows what the first camera sees: a replay for everybody. */ whole = false
  /** Rectangles for each screen, in page pixels from the bottom left. */
  rects(): [number, number, number, number][] {
    const w = this.width, h = this.height, n = this.rigs.length
    if (n === 1) return [[0, 0, w, h]]
    if (n === 2) return w >= h ? [[0, 0, w / 2, h], [w / 2, 0, w / 2, h]] : [[0, h / 2, w, h / 2], [0, 0, w, h / 2]]
    return [[0, h / 2, w / 2, h / 2], [w / 2, h / 2, w / 2, h / 2], [0, 0, w / 2, h / 2], [w / 2, 0, w / 2, h / 2]].slice(0, n) as any
  }
  /** Lights and reflects the world with a picture of its surroundings. */
  setEnvironment(source: Texture | Scene | null, intensity = 1) {
    this.env?.dispose(); this.env = undefined
    if (source) { this.env = (source as Scene).isScene ? this.pmrem.fromScene(source as Scene, 0, 0.1, 2000) : this.pmrem.fromEquirectangular(source as Texture); this.g.scene.environment = this.env.texture; this.g.scene.environmentIntensity = intensity }
    else this.g.scene.environment = null
  }
  addLamp(o: LightOptions): Lamp {
    const l = new Lamp(); if (o.on) l.on = o.on
    if (o.pos) toVec(o.pos, l.pos, o.on ? undefined : (x, z) => this.g.groundAt(x, z) + 2, 'light pos'); else if (o.on) l.pos.set(0, 1.5, 0)
    if (o.color !== undefined) toColor(o.color, l.color)
    l.power = o.power ?? 1; l.range = o.range ?? 9; l.flicker = o.flicker ?? 0; l.glow = o.glow ?? false
    if (o.toward) { l.cone = o.cone ?? 0.9; toVec(o.toward as Place, l.dir).sub(o.on ? this._v.set(0, 0, 0) : l.pos).normalize(); l.shadow = o.shadow ?? false }
    this.lamps.push(l); return l
  }
  /** Makes room for so many cone lights. Every one more changes the shaders of all there is, so those that are to be expected are there from the start (prepare). */
  private cones(n: number) {
    while (this.spots.length < Math.min(4, n)) { const s = new SpotLight(0xffffff, 0, 20, 0.5, 0.6, 1.6); s.shadow.normalBias = 0.03; s.shadow.bias = -0.0006; s.shadow.camera.near = 0.08; s.castShadow = this.spots.length < 2; s.shadow.camera.layers.enable(1); this.spots.push(s); this.g.scene.add(s, s.target) }
  }
  private growing = false
  /** A cone light that nobody foresaw comes while the game is on: its shaders are translated beside the game, which goes on without that light until they are there. Done at once, all would stand still for seconds. */
  private async grow(n: number) {
    if (this.growing) return
    const { scene } = this.g, old = this.spots.length; this.cones(n); if (this.warming || this.software || this.gl.debug.checkShaderErrors) return
    this.growing = true; const fresh = this.spots.slice(old), out = () => { for (const s of fresh) { s.removeFromParent(); s.target.removeFromParent() } }
    try { const [, , w, h] = this.rects()[0]; await this.pipeline.ahead(scene, { camera: this.rigs[0].three, x: 0, y: 0, w, h } as any, out) } catch { /* then they are translated when first drawn */ }
    this.growing = false; for (const s of fresh) this.g.scene.add(s, s.target)
  }
  private updateLamps(dt: number) {
    const eye = this.rigs[0].three.position, list = this.lamps
    for (let i = list.length - 1; i >= 0; i--) if (!list[i].alive || (list[i].on && !list[i].on!.alive)) list.splice(i, 1)
    const scored: [number, Lamp][] = [], cones: Lamp[] = []; this.halos.begin()
    for (const l of list) {
      if (l.on) l._w.copy(l.pos).applyQuaternion(l.on._ob.quaternion).add(l.on._ob.position); else l._w.copy(l.pos)
      if (l.flicker) l._f += (1 - l.flicker * 0.5 * fxRng.next() - l._f) * Math.min(1, dt * 14)
      if (!l.enabled || l.power <= 0) continue
      if (l.glow) this.halos.add(l._w, l.color, Math.min(4, 1.3 * l.power * l._f), 0.35 + l.range * 0.11)
      if (l.cone) cones.push(l); else scored.push([l._w.distanceTo(eye) - l.range * 1.5 - (l._level > 0 ? 3 : 0), l])
    }
    this.halos.end(); scored.sort((a, b) => a[0] - b[0]); const on = scored.slice(0, this.points.length).map((x) => x[1])
    for (const l of list) l._level = clamp(l._level + (on.includes(l) ? dt * 5 : -1))
    this.points.forEach((p, i) => { const l = on[i]; if (!l) { p.intensity = 0; p.position.set(0, -500, 0); return } p.position.copy(l._w); p.color.copy(l.color); p.distance = l.range; p.intensity = l.power * 14 * l._f * l._level })
    if (cones.length > 4) cones.sort((a, b) => a._w.distanceToSquared(eye) - b._w.distanceToSquared(eye)) // a street full of headlamps: the nearest ones light it
    if (cones.length > 1) cones.sort((a, b) => +b.shadow - +a.shadow) // the first two can cast shadows
    // While a scene is made ready every cone counts, also one that is switched off or waits for the night.
    const all = this.warming ? list.filter((l) => l.cone).length : cones.length; if (all > this.spots.length) void this.grow(all)
    const fine = { low: 1024, medium: 1024, high: 2048, ultra: 2048 }[this.quality.name] ?? 1024
    this.spots.forEach((s, i) => {
      if (s.shadow.mapSize.x !== fine) { s.shadow.mapSize.set(fine, fine); s.shadow.map?.dispose(); s.shadow.map = null }
      const l = cones[i]; s.shadow.autoUpdate = !!l || !s.shadow.map; if (!l) { s.intensity = 0; return } l.waits = !s.parent
      s.position.copy(l._w); this._v.copy(l.dir); if (l.on) this._v.applyQuaternion(l.on._ob.quaternion); s.target.position.copy(l._w).add(this._v); s.target.updateMatrixWorld(); s.decay = l.beam ? TORCH + 1.6 : 1.6
      s.color.copy(l.color); s.distance = l.range; s.angle = Math.min(1.5, l.cone / 2); s.intensity = l.power * 60 * l._f
    })
  }
  /** How big the scene is: 1 for people, 0.2 for things on a table. Shadows and contact darkening follow it. The sky sets it indoors. */
  size = 1
  /** @internal */ frame(dt: number) {
    GLOBALS.gTime.value += dt; const q = this.pipeline.quality; this.sun.shadow.camera.far = this.size < 1 ? Math.max(3, q.shadowFar * this.size ** 1.6) : q.shadowFar; GLOBALS.gSoft.value.w = this.pipeline.size = Math.max(0.05, this.size)
    const l = this.look; this.sun.intensity = this.sunPower * (l.sun ?? 1); this.g.scene.environmentIntensity = this.ambient * (l.ambient ?? 1)
    GLOBALS.gSunDir.value.copy(this.sun.position).normalize(); setColor(GLOBALS.gSunColor, this.sun.color, this.sun.intensity); const rim = GLOBALS.gRim.value; GLOBALS.gWhite.value = clamp(Math.max(rim.x, rim.y, rim.z), 0.03, 1) ** 0.42 // the sky dims the rim light with the day
    this.updateLamps(dt)
    const R = this.rects(); this.rigs.forEach((r, i) => { r.three.aspect = R[i][2] / R[i][3]; r.update(dt) })
    const small = this.rigs.some((r) => r.play > 0) // seen from above or from the side
    if (small) for (const p of this.g.players) { const e = p.entity as any; if (e?.alive && e.visible && !e.parent) this.halos.back(e._ob.position, e.height ?? 1.4, 0.34) } if (this.rigs[0].mode === 'group' && Array.isArray(this.rigs[0].target)) for (const e of this.rigs[0].target as any[]) if (e.alive && e.visible && !e.player) this.halos.back(e._ob.position, e.height ?? 1.4, 0.34)
    this.halos.backed(); GLOBALS.gStyle.value.w = damp(GLOBALS.gStyle.value.w, small ? this.g.boards?.length ? 2.8 : 1.7 : 1, 5, dt)
  }
  /** @internal */ draw(dt: number) {
    if (this.due.length && !this.warming) this.settle()
    this.measure(dt) // before drawing: changing the size empties the canvas
    const { gl, pipeline } = this; pipeline.bright = clamp(+(this.g.save.$bright ?? 0) || 0, -1, 1)
    gl.info.reset(); const post = pipeline.post, fog = GLOBALS.gFog.value, start = fog.w
    const views = this.whole ? [[0, 0, this.width, this.height]] : this.rects(); views.forEach(([x, y, w, h], i) => {
      const rig = this.rigs[i], cam = rig.three; this.g.emit('view', rig) // show or hide what only one player may see
      if (cam instanceof PerspectiveCamera && Math.abs(cam.aspect - w / h) > 1e-4) cam.aspect = w / h
      const single = this.quality.name === 'low' && /top|iso|side|chase|group/.test(rig.mode); if (single !== this.sun.shadow.single) { this.sun.shadow.single = single; this.fitSun() }
      cam.updateProjectionMatrix(); cam.updateMatrixWorld(); GLOBALS.gGap.value.copy(rig.gap)
      { const first = rig.mode === 'first', on = first || rig.mode === 'third' ? 3.4 * post.eyes : 0, hero = (this.g.players[i] as any)?.entity ?? this.g.player; GLOBALS.gEye.value.set(on * 0.78, on * 0.87, on * 0.95, on ? first ? 6.5 : 7.5 : 0); if (first || !hero?._ob) GLOBALS.gEyeAt.value.copy(cam.position); else GLOBALS.gEyeAt.value.copy(hero._ob.position).y += (hero.height ?? 1.7) * 0.8 }
      const back = pipeline.backdrop = post.backdrop >= 0 ? post.backdrop : Math.max(rig.mode === 'side' ? 0.5 : 0, pipeline.quality.dof ? 0 : Math.min(0.9, post.dof * 1.2))
      if (post.dof > 0 || back > 0) post.focus = rig.focus
      // A long lens far away, as in views from above, shows things as large as a near one: the air before them counts as little.
      fog.w = Math.max(rig.play, start + Math.min(rig.focus, 200) * 0.9 * Math.max(0, 1 - Math.tan(cam.fov * Math.PI / 360) / 0.57735)) // and there is none before the last of those who play
      pipeline.render(this.g.scene, { camera: cam, x, y, w, h }, dt, this.sun.intensity > 0.2 ? Math.min(1, this.sun.intensity / 2) : 0)
    }); fog.w = start
  }
  /** @internal The picture as it is now, small enough to be taken in a moment: what stays on the screen while the next scene is built. */
  still(): HTMLCanvasElement | undefined {
    try { const k = Math.min(1, 1600 / Math.max(this.canvas.width, this.canvas.height)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(this.canvas.width * k)); c.height = Math.max(1, Math.round(this.canvas.height * k)); this.draw(0); c.getContext('2d', { alpha: false })!.drawImage(this.canvas, 0, 0, c.width, c.height); return c } catch { /* then the next scene comes without it */ }
  }
  private measure(dt: number) {
    if (dt <= 0 || this.g.tool.hold) return
    this.fps += (1 / dt - this.fps) * 0.05
    // What cannot be kept up is saved on light and shadow first, then on pixels; both come back when there is time for them.
    this.slow = clamp(this.slow + (this.fps < 48 ? dt : this.fps > 57 ? -dt * 0.4 : 0), -4, 2); const last = this.scale <= 0.55 || this.tight
    if (this.slow >= 2) { if (!this.lean || last && this.lean < 2) { this.slow = 0; this.lean++; this.afford() } else if (!last) { this.slow = 0; this.scale *= 0.85; this.resize() } }
    else if (this.slow <= -4 && this.scale < 1) { this.scale = Math.min(1, this.scale / 0.92); this.slow = 0; this.resize() }
    else if (this.slow <= -4 && this.lean) { this.slow = 0; this.lean--; this.afford() }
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
    /** Art direction. Sets the picture, the light and the interface style together. See: ./geco docs looks */
    look?: LookName
    /** Fine changes to the look's picture, e.g. { bloom: 0.8 }. */
    post?: Partial<PostSettings>
  }
  interface Game {
    /** The renderer: g.render.gl is three's WebGLRenderer, g.render.pipeline the effects. */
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
    r.setLook(g.config.look ?? 'natural', g.config.post)
  },
  sceneStart(g) { g.render.prepare(); if (g.render.lookName !== (g.config.look ?? 'natural')) g.look(g.config.look ?? 'natural', g.config.post) },
  sceneReady(g) { for (const r of g.render.rigs) r.opening() },
  frame(g, dt) { g.render.frame(dt) },
  draw(g, dt) { g.render.draw(dt) },
}
