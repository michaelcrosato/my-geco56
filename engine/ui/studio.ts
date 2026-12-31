// Small 3D pictures for menus and conversations: turning models, and the face of whoever is speaking.
// The same renderer and the same models as in the game draw them straight onto small canvases of the page, so nothing is loaded twice.
import { AnimationMixer, BackSide, Box3, BoxGeometry, CanvasTexture, Color, DirectionalLight, Euler, HemisphereLight, Matrix4, Mesh, MeshBasicMaterial, Object3D, PerspectiveCamera, PlaneGeometry, Scene, SkinnedMesh, Vector2, Vector3, type BufferGeometry } from 'three'
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js'
import { canvas } from '../core/canvas'
import { Entity } from '../core/entity'
import { fail, guard, report, suggest } from '../core/errors'
import { cardGone } from '../gpu/card'
import { GLOBALS, lend, PICTURES } from '../gpu/globals'
import { Pane, still, waits } from '../gpu/pane'
import type { Canvas, Sheet } from '../gpu/pictures'
import type { Shader } from '../gpu/shader'
import { effect } from '../render/passes'
import { face } from '../render/pipeline'
import { Sculpture } from '../render/sculpt'
import type { Sitter } from '../char/creature'
import { Face } from '../char/face'
import { FEELINGS } from '../char/flesh/mien'
import { Sway } from '../char/flesh/sway'
import { KINDS, type CreatureKind, type CreatureLookOptions } from '../char/creature-kinds'
import type { Ui } from './ui'
import { Stills } from './stills'

/** A picture that is being kept up to date. */
export interface Shot { /** Moves, and is redrawn all the time. */ spin: boolean; stop(): void }
/** @internal */ export interface Model { root: Object3D; mixer?: AnimationMixer }
/** A picture of a face, and who waits for it. */ interface Leaf { url?: string; wait: HTMLElement[] }
/** What a picture is made of: a library name, a creature, a g.model, or a function that gives an object. */
export type Subject = string | Sculpture | CreatureLookOptions | (() => any)
interface Live extends Shot { /** A still from close by, for the album, of this size. */ near?: number; /** All of somebody, caught in this move. */ move?: string; /** What becomes of it. */ taken?: (url: string) => void; pane: Pane; make?: () => Model | null; model?: Model; /** A creature on a stage. */ sitter?: Sitter; /** Its shaders are there. */ ready?: boolean; size?: Vector3; mid?: Vector3; way: number; tilt: number; rocks: boolean; t: number; drawn: number; face?: Entity; head?: Head | null; wait: number }
/** The bone, and in its own space the box around all that moves with it. */
interface Head { bone: Object3D; box: Box3 }
const _at = new Vector3(), _way = new Vector3(), _box = new Box3(), _turn = new Euler(0, 0, 0, 'ZYX'), _m = new Matrix4()

/** A finished picture: many samples become one, light becomes colour. Where nothing was drawn, and to the share it shows through, stands the colour of the stage just as it is; alpha says how much that is: 100 and more. */
const NEUTRAL = /* wgsl */`
#include maths
fn neutral(x: vec3f) -> vec3f { let low = min(x.r, min(x.g, x.b)); let c = x - select(0.04, low - 6.25 * low * low, low < 0.08); let p = max3(c); if (p < 0.76) { return c; } let n = 1.0 - 0.0576 / (p + 0.24 - 0.76); return mix(c * (n / p), vec3f(n), 1.0 - 1.0 / (0.15 * (p - n) + 1.0)); }
`, develop = () => effect('portrait', /* wgsl */`${NEUTRAL}
fn paint(uv: vec2f, px: vec2f) -> vec4f { let c = textureSampleLevel(tMap, tMapS, uv * m.part, 0); let k = saturate((c.a - 1.0) / 99.0); return vec4f(fromLight(saturate(neutral(max(c.rgb - m.stage * k, vec3f(0)) / max(1.0 - k, 0.004)) * (1.0 - k) + m.stage * k)), 1); }`, { tMap: { value: null }, part: { value: new Vector2(1, 1) }, stage: { value: new Color() } })
/** The same with nothing behind it: alpha says how much of it there is. What shines is seen, although it covers nothing. */
const cutOut = () => effect('still', /* wgsl */`${NEUTRAL}
fn paint(uv: vec2f, px: vec2f) -> vec4f { let c = textureSampleLevel(tMap, tMapS, uv * m.part, 0); let l = max(c.rgb, vec3f(0)); let a = max(1.0 - saturate((c.a - 1.0) / 99.0), min(1.0, max3(l))); return vec4f(fromLight(saturate(neutral(l / max(a, 0.004)))), a); }`, { tMap: { value: null }, part: { value: new Vector2(1, 1) } })
export class Studio {
  private developer = develop(); private cutter = cutOut(); /** What stills are cut out onto. */ private cut?: Sheet; private stage = new Color(); /** What shiny things mirror, and the last step of its blur. */ private mirror?: Sheet; private steps = 5; /** What it draws on: as large as the largest picture so far. */ private plate?: { w: number; h: number; color: Sheet; fine?: Sheet; depth: Sheet }; /** Where stills are taken that go into the album. */ private tray?: Pane
  private scene = new Scene(); private cam = new PerspectiveCamera(28, 1, 0.05, 200); private holder = new Object3D(); private shots = new Set<Live>(); private shadow: Mesh; private key = new DirectionalLight('#fff1dc', 1.7); private rim = new DirectionalLight('#cfe2ff', 1.3); private turn = 0
  /** Pictures that a game asks for. */ readonly stills = new Stills(this)
  constructor(readonly ui: Ui) {
    const s = this.scene; s.add(new HemisphereLight('#f4f7ff', '#9a8c84', 0.6), this.key, this.rim, this.holder); this.holder.rotation.order = 'ZYX'
    const n = 64, [c, x] = canvas(n, n), gr = x.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2); for (let i = 0; i < 5; i++) gr.addColorStop(i / 4, `rgba(0,0,0,${1 - (0.5 + i / 8) ** 2.2})`) /* as dark as it looks: it is laid over light, not over colours */; x.fillStyle = gr; x.fillRect(0, 0, n, n)
    const t = new CanvasTexture(c); this.shadow = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ map: t, transparent: true, depthWrite: false })); this.shadow.rotation.x = -Math.PI / 2; s.add(this.shadow)
  }
  /** What shiny things mirror: a grey room with a soft lamp in front, a cool one behind and a skylight. */
  private walls() {
    const box = new Scene(), wall = (color: Color, shape: PlaneGeometry | BoxGeometry, x = 0, y = 0, z = 0) => { const m = new Mesh(shape, new MeshBasicMaterial({ color, side: BackSide, fog: false })); m.position.set(x, y, z); if (x || y || z) m.lookAt(2 * x, 2 * y, 2 * z); box.add(m) }
    wall(new Color(0.34, 0.36, 0.4), new BoxGeometry(12, 12, 12)); wall(new Color(5.4, 5, 4.5), new PlaneGeometry(3.4, 4.4), 3.4, 2.6, 4); wall(new Color(3, 3.6, 4.6), new PlaneGeometry(1.6, 6), -4.4, 1.6, -3.4); wall(new Color(1.9, 1.9, 2), new PlaneGeometry(7, 7), 0, 5.6, 0.1); wall(new Color(0.22, 0.19, 0.17), new PlaneGeometry(12, 12), 0, -5.6, 0.1); return box
  }
  private room() {
    const box = this.box ?? this.walls(); this.box = undefined; this.mirror?.dispose(); const m = this.mirror = this.ui.g.render.mirrorFrom(new Vector3(), box); this.steps = GLOBALS.gEnv.value.y; m.again = () => { this.mirror = this.asked = undefined; this.set = false; m.dispose(); for (const s of this.shots) s.drawn = 0 } /* on another graphics card */; for (const m of box.children as Mesh[]) { m.geometry.dispose(); (m.material as MeshBasicMaterial).dispose() }
  }
  /** The room, until its picture is taken. */ private box?: Scene; /** The shaders of the studio itself are there. */ private set = false; private asked?: Promise<void>
  /** Has them made. Whoever plays does not wait for them: the first pictures come a moment later. */
  private furnish() {
    const { gpu, pipeline: P, around } = this.ui.g.render; return this.asked ??= Promise.all([P.foresee((this.box ??= this.walls()).children, this.cam, true), around.ahead(), P.ahead([this.developer], { w: 1, h: 1, colors: [], fine: [], formats: [gpu.card.format], samples: 1 })]).then(() => {}, report).finally(() => { this.set = true })
  }
  private get ready() { if (this.set || this.ui.g.render.gpu.patient) return true; void this.furnish(); return false }
  private open(el: HTMLElement, o: Partial<Live>): Shot {
    const canvas = document.createElement('canvas'); el.innerHTML = ''; el.appendChild(canvas)
    const live: Live = { pane: new Pane(this.ui.g.render.gpu, canvas), spin: false, way: 0, tilt: 0, rocks: true, t: 0, drawn: 0, wait: 0, stop: () => { if (this.shots.delete(live)) live.sitter?.leave(); live.model?.mixer?.stopAllAction() }, ...o }; this.shots.add(live); return live
  }
  /** Keeps a turning model in an element. Creatures make their own pictures: on a stage they are alive, otherwise it is a still. */
  show(el: HTMLElement, model: Subject, stage = false): Shot {
    if (!this.grown(model)) return this.open(el, { make: () => this.build(model), rocks: this.living(model) })
    const { g } = this.ui; if (!stage || g.render.quality.name === 'low' || g.tool.hold) { el.innerHTML = `<img src="${this.stills.of(model, { size: 320, turn: 0.42, margin: 0.1 })}" alt="">`; return { spin: false, stop: () => {} } }
    return this.open(el, { sitter: g.herd.sit(model as CreatureKind, { view: 'body', background: this.ui.current.stage }), spin: true })
  }
  /** Keeps the face of someone in the world in an element. */
  face(el: HTMLElement, who: Entity): Shot { let on = true; if (this.creature(who, 'face', (src) => { if (on) el.innerHTML = `<img src="${src}" alt="">` })) return { spin: false, stop: () => { on = false } }; return this.open(el, { face: who, spin: true }) }
  /** Pictures of faces that were taken once, and who is waiting for one. */ private album = new Map<string, Leaf>(); /** Those of things and functions go when they go. */ private faces = new WeakMap<object, Leaf>()
  private leaf(key: unknown) { return (typeof key === 'string' ? this.album : this.faces) as Map<unknown, Leaf> }
  /** Puts a still of a face into an element: for lists, strips and signs. It is taken once and kept under its key, also when whoever it shows is gone. fresh takes it again. */
  portrait(el: HTMLElement | null, what: Subject | Entity | undefined, key: unknown = what, fresh = false) {
    if (typeof key === 'string' && key === what && this.plush) key = `plush:${key}`; else if (key === what && !(what instanceof Entity) && typeof what === 'object' && this.grown(what)) key = JSON.stringify(what); const album = this.leaf(key); let had = album.get(key); if (had && !fresh) { if (el) if (had.url) this.hang(el, had.url); else had.wait.push(el); return true }
    if (what === undefined || what === '') return false; const url = typeof what === 'string' && /^(data|blob):/.test(what) ? what : undefined; had = { url, wait: had?.wait ?? [] }; album.set(key, had); if (el) had.wait.push(el)
    const mine = had, hang = () => { for (const e of mine.wait.splice(0)) this.hang(e, mine.url!) }; if (url) { hang(); return true } if (this.creature(what, 'face', (src) => { mine.url = src; hang() })) return true
    const pane = this.tray ??= new Pane(this.ui.g.render.gpu), from = what instanceof Entity ? { face: what } : { make: () => this.build(what) }, live: Live = { pane, near: 176, spin: false, way: 0, tilt: 0, rocks: true, t: 0, drawn: 0, wait: 0, stop: () => { this.shots.delete(live); if (!mine.url) album.delete(key) }, taken: (url) => { mine.url = url; live.stop(); hang() }, ...from }; this.shots.add(live); return true
  }
  private hang(el: HTMLElement, url: string) { el.innerHTML = `<img src="${url}" alt="">`; el.classList.add('ui-seen') }
  /** Is this the name of a library model or a kind of creature? */
  known(name: string) { return !!this.ui.g.assets.meta('model', name) || this.grown(name) }
  /** Forgets the pictures of who played in the last scene, or all of them. */
  forget(all = false) { this.stills.forget(); for (const k of [...this.album.keys()]) if (all || k.startsWith('p:')) this.album.delete(k); if (all) this.faces = new WeakMap() }
  /** A picture of somebody in the world in the middle of a move. Nothing of it is seen in the game. */
  act(el: HTMLElement, who: Entity, move: string) {
    const w = who as any, g = this.ui.g as any, key = `act:${who.name}|${move}`, had = this.album.get(key); if (had?.url) { this.hang(el, had.url); return }
    if (!w.anim) { guard('How to play', () => g.herd.likeness(who, { view: 'body', move, background: this.ui.current.stage }, (src: string) => this.hang(el, src))); return }
    const mine = had ?? { wait: [] as HTMLElement[] } as { url?: string; wait: HTMLElement[] }; mine.wait.push(el); if (had) return; this.album.set(key, mine); const pane = this.tray ??= new Pane(this.ui.g.render.gpu), live: Live = { pane, near: 240, move, face: who, spin: false, way: 0, tilt: 0, rocks: true, t: 0, drawn: 0, wait: 0, stop: () => { this.shots.delete(live); if (!mine.url) this.album.delete(key) }, taken: (url) => { mine.url = url; live.stop(); for (const e of mine.wait.splice(0)) this.hang(e, url) } }; this.shots.add(live)
  }
  /** Is it someone rather than something? Models made by a function count as someone. */
  living(model: Subject) { const m = typeof model === 'string' ? this.ui.g.assets.meta('model', model) : null; return m ? /character|creature/.test(m.type ?? '') : typeof model !== 'string' || this.grown(model) }
  /** Some names are both a library model and a kind of creature. Where the players of this game are creatures, the menu shows those. */
  private get plush() { return this.ui.g.players.some((p: any) => p.entity?.restyle) }
  /** Creatures are grown rather than loaded, and make their own pictures. put gets this one, now or a moment later. False if it is no creature. */
  private creature(of: Entity | Subject, view: 'face' | 'body', put: (src: string) => void): boolean {
    const g = this.ui.g as any, e = of as any; if (!g.portrait || !this.grown(of)) return false
    try { const mood = e._pose?.faceName; g.herd.likeness(of, { view, background: this.ui.current.stage, ...(mood && mood !== 'neutral' ? { expression: mood } : {}) }, put); return true } catch { return false /* no such creature: the message about models is the better one */ }
  }
  /** Shows a library texture, or an address of an image. */
  picture(el: HTMLElement, name: string) {
    if (/^(data|blob):/.test(name)) { el.innerHTML = `<img src="${name.replace(/"/g, '')}" alt="">`; return }
    const c = document.createElement('canvas'); void this.ui.g.assets.paint(name, c); el.innerHTML = ''; el.appendChild(c)
  }
  /** @internal Is it a creature? Those are grown, and take their own pictures. */
  grown(of: any) { return of instanceof Entity ? !!(of as any).restyle : typeof of === 'string' ? Object.hasOwn(KINDS, of) && (!this.ui.g.assets.meta('model', of) || this.plush) : !!of && typeof of === 'object' && !of.isObject3D && !(of instanceof Sculpture) }
  /** @internal feel: the face he makes, if not his usual one. */ build(model: Subject, where = 'menu item model', feel?: string): Model | null {
    const { g } = this.ui; if (typeof model === 'function') { const o = guard(where, model), root = o instanceof Sculpture ? o.copy() : o?.object ?? o; return root?.isObject3D ? { root } : null }
    if (model instanceof Sculpture) return { root: model.copy() }; if ((model as any).isObject3D) return { root: cloneSkinned(model as any) as Object3D }
    const md = g.assets.model(model as string, where); md.whole?.(); const root = cloneSkinned(md.root) as Object3D; for (const k of [...root.children]) if (/_lod\d$/.test(k.name)) root.remove(k)
    const idle = md.clips.find((c) => /idle/i.test(c.name)) ?? (md.meta.rig ? this.standing(md.meta) ?? g.assets.clip(`${md.meta.rig}/idle`) ?? g.assets.names('clip').filter((n) => n.startsWith(md.meta.rig + '/') && /idle/.test(n)).map((n) => g.assets.clip(n))[0] : undefined)
    let mixer: AnimationMixer | undefined; if (idle) { mixer = new AnimationMixer(root); mixer.clipAction(idle).play(); mixer.update(0.01); Sway.of(root)?.settle() } this.faced(root, md.meta, feel); return { root, mixer }
  }
  /** @internal Puts on the face somebody makes: that which was asked for, or the one he keeps. */
  faced(root: Object3D, meta: { rig?: string; face?: string }, feel = meta.face) { if (feel && !FEELINGS.includes(feel)) fail(`g.picture(): nobody makes a face called "${feel}".`, suggest(feel, FEELINGS)); if (feel) new Face(this.ui.g, root, meta.rig ?? '').settle(feel) }
  /** How a body of the game's own stands about, if not as all do. */ private standing({ rig, instead }: any) { const { assets } = this.ui.g, n = instead?.idle; return n && assets.clip(`${rig}/${(assets.manifest[`data:rig/${rig}`] as any)?.moves?.[n] ?? n}`) }
  /** Measures a model once, and decides how it is best seen: people upright, long things slanting across the picture. */
  private pose(s: Live) {
    const { root } = s.model!; root.rotation.y = 0; root.updateMatrixWorld(true); const box = new Box3().setFromObject(root), z = s.size = box.getSize(new Vector3()); s.mid = box.getCenter(new Vector3()); if (s.rocks) return
    const across = Math.max(z.x, z.z), thin = Math.min(z.x, z.z); if (z.y > across * 2.4) s.tilt = -0.72; else if (across > z.y * 2.4 && across > thin * 2.4) { s.tilt = 0.42; s.rocks = true; if (z.z > z.x) s.way = Math.PI / 2 }
  }
  /** @internal one or two pictures are drawn per frame; those that do not move only once */
  frame(dt: number) {
    this.stills.frame(); if (!this.shots.size) return
    const list = [...this.shots].filter((s) => s.near || s.pane.canvas.isConnected && s.pane.canvas.clientWidth > 0), still = list.filter((s) => !s.spin && !s.drawn), moving = list.filter((s) => s.spin); for (const s of list) { s.wait += dt; if (s.spin) s.t += dt }
    const max = this.ui.g.render.quality.name === 'low' ? 1 : 3, row = moving.map((_, i) => moving[(this.turn + i) % moving.length]).slice(0, max), now = [...still.slice(0, 3), ...row]
    for (const s of now) if (s.sitter && !guard('stage', () => this.sit(s))) s.stop(); const rest = now.filter((s) => !s.sitter), done = rest.length && this.ready ? this.draw(rest) : 0, left = row.findIndex((s) => rest.indexOf(s) >= done) /* the next one to have its turn */; if (row.length) this.turn = (this.turn + (left < 0 ? row.length : left)) % moving.length
  }
  /** Pixels of a picture on the page. */
  private pixels({ canvas }: Pane) { const k = Math.min(2, devicePixelRatio || 1); return [canvas.clientWidth, canvas.clientHeight].map((x) => Math.max(16, Math.round(x * k))) }
  /** A creature on a stage breathes and blinks, and is seen from one side and from the other. */
  private sit(s: Live) {
    if (!s.ready) { const wait = this.ui.g.herd.sitting(); if (wait) return true /* its shaders are on their way */; s.ready = true } const turn = 0.42 - 0.475 * (1 - Math.cos(s.t * 1.15)), [w, h] = this.pixels(s.pane); s.sitter!.live(Math.min(0.1, s.wait), turn); s.wait = 0; s.sitter!.draw(s.pane, w, h, turn); s.drawn++; return true
  }
  /** How many of them had time. */
  private draw(list: Live[]) { const end = this.ui.g.render.gpu.patient ? Infinity : performance.now() + 3 /* a player's game does not stand still for all of them at once */; let n = 0; this.lit(this.ui.current.stage, () => { for (const s of list) { n++; if (!guard('3D preview', () => this.shoot(s))) s.stop(); if (performance.now() > end) break } }); return n }
  /** @internal The light and the air of the studio, for whatever is drawn in it before a stage of this colour. */
  lit<T>(stage: string, draw: (cam: PerspectiveCamera) => T): T {
    const env = PICTURES.envMap.value, blur = GLOBALS.gEnv.value.y, { cam } = this; this.stage.set(stage)
    // Nothing of the world falls into the studio: no sun, no haze, no snow.
    const back = lend({ gSunColor: [0, 0, 0], gHemiSky: [0, 0, 0], gHemiGround: [0, 0, 0], gFog: [0, 0.02, 0, 15], gCover: [0, 0, 0, 0.004], gEyeLight: [0, 0, 0, 0], gGap: [0, 0, 0, 0], gHole: [0, 0, 0, 0], gShade: [0, 0] /* no roof in here, or all shaders of the game would be made for one */, gRain: 0, gWhite: 1, gEnv: [1, blur, 0, 0], gStyle: [...GLOBALS.gStyle.value.toArray().slice(0, 3), 1] })
    try { if (!this.mirror) this.room(); PICTURES.envMap.value = this.mirror!; return draw(cam) }
    finally { this.holder.children.length = 0; back(); PICTURES.envMap.value = env; cam.fov = 28; cam.near = 0.05; cam.far = 200; cam.up.set(0, 1, 0) }
  }
  /** @internal Takes one picture of something, from where the camera stands now, with nothing behind it. The card sends it a moment later. placed: it stands in the world, and stays there. ground: it throws a shadow on the ground under this box. */
  snap(what: Object3D[], side: number, placed: boolean, ground?: Box3): Promise<ImageData> {
    const { holder, shadow, cutter: x } = this, { gpu, pipeline: P } = this.ui.g.render, hidden = placed ? what.flatMap((o) => this.bare(o)) : []; holder.position.set(0, 0, 0); holder.rotation.set(0, 0, 0); if (!placed) for (const o of what) o.parent = holder; holder.children = what; shadow.visible = !!ground
    if (ground) { const z = ground.getSize(_at), x = ground.getCenter(_way).x; shadow.position.set(x, ground.min.y, _way.z); shadow.scale.set(z.x * 1.5 + z.z * 0.3, z.z * 1.5 + z.x * 0.3, 1) } GLOBALS.gEnv.value.y = this.steps
    this.expose(x, side, side); for (const o of hidden) o.visible = false; const to = this.sheet(side); gpu.record(() => P.pass(x, face(to))); return gpu.pictures.read(to.tex).then((d) => new ImageData(new Uint8ClampedArray(d.buffer), side, side))
  }
  private sheet(side: number) { if (this.cut?.w !== side) { this.cut?.dispose(); this.cut = this.ui.g.render.gpu.pictures.sheet('still', side, side, 'rgba8unorm') } return this.cut! }
  /** @internal Has the shaders made that a still of this needs. */
  ahead(what: Object3D[]) { const { pipeline: P } = this.ui.g.render; return Promise.all([this.furnish(), P.foresee(what, this.cam, true), P.ahead([this.cutter], face(this.sheet(this.cut?.w ?? 384)))]) }
  /** The camera of the game may have hidden a body that is in its way. */
  private bare(root: Object3D): Object3D[] { const hidden: Object3D[] = []; root.traverse((o) => { if (!o.visible && !/_lod\d$/.test(o.name) && o.layers.mask & 1) { hidden.push(o); o.visible = true } }); return hidden }
  /** @internal Comes close to a face, if there is one. */
  near(root: Object3D) { root.updateMatrixWorld(true); const head = findHead(root), { cam } = this; _box.setFromObject(root); if (!head && _box.max.y - _box.min.y < Math.max(_box.max.x - _box.min.x, _box.max.z - _box.min.z) * 1.25) return false; cam.fov = 28; cam.aspect = 1; this.aimFace({ head } as Live, Math.tan(cam.fov * Math.PI / 360), root); cam.updateProjectionMatrix(); return true }
  /** Draws one picture. False when there is nothing left to draw. */
  private shoot(s: Live): boolean {
    const [W, H] = s.near ? [s.near, s.near] : this.pixels(s.pane), { cam, holder } = this, slope = Math.tan(cam.fov * Math.PI / 360)
    cam.aspect = W / H; holder.children.length = 0; this.shadow.visible = false; const hidden: Object3D[] = []
    if (s.face) {
      if (!s.face.alive) return false
      // The camera of the game may have hidden a body that is in its way.
      const e = s.face as any, show = (o: Object3D | null) => { for (; o && o !== e._ob.parent; o = o.parent) if (!o.visible) { hidden.push(o); o.visible = true } }; show(e._ob); if (e.model) { show(e.model); e.model.traverse((o: Object3D) => { if ((o as SkinnedMesh).isSkinnedMesh && o.layers.mask & 1 && !/_lod\d$/.test(o.name)) show(o) }) } if (s.move) { this.strike(s, e, slope); holder.position.set(0, 0, 0); holder.rotation.set(0, 0, 0); holder.children = [e._ob] } else {
      this.aimFace(s, slope, e._ob, e.tall ?? e.height); holder.position.set(0, 0, 0); holder.rotation.set(0, 0, 0); holder.children = [e._ob] }
    } else {
      const { gpu, pipeline } = this.ui.g.render; if (!s.model) { const made = s.make!(); if (!made) return false; s.model = made; this.pose(s); if (!gpu.patient) void pipeline.foresee([made.root], cam, true).finally(() => { s.ready = true }) }
      if (!s.ready && !gpu.patient) return true // its shaders are on their way, and the game goes on meanwhile
      if (s.near && this.closer(s)) { const { root } = s.model; root.rotation.y = 0; root.parent = holder; holder.position.set(0, 0, 0); holder.rotation.set(0, 0, 0); holder.children = [root]; holder.updateMatrixWorld(true); this.aimFace(s, slope, root) } else {
      const { size, mid, tilt, model } = s, wide = Math.hypot(size!.x, size!.z) * (tilt > 0 ? 1 : 0.86), c = Math.cos(tilt), n = Math.abs(Math.sin(tilt)), high = size!.y; model.mixer?.update(s.wait)
      // Things turn all the way round; those with a face, and long ones, only look about.
      const need = Math.max(c * high + n * wide, (n * high + c * wide) / cam.aspect) * 0.7, d = need / slope + wide * 0.4; _turn.set(0, s.way + 0.45 + (s.rocks ? Math.sin(s.t * 1.1) * 0.65 : s.t * 0.8), tilt)
      model.root.rotation.y = 0; holder.children = [model.root]; model.root.parent = holder; holder.rotation.copy(_turn); holder.position.copy(mid!).applyEuler(_turn).negate(); this.lights(0)
      cam.position.set(0, d * 0.2, d); cam.lookAt(0, 0, 0); if (!tilt) { this.shadow.visible = true; this.shadow.position.set(0, -high / 2 + 0.004 * d, 0); this.shadow.scale.set(size!.x * 1.5 + size!.z * 0.3, size!.z * 1.5 + size!.x * 0.3, 1) }
      }
    }
    s.wait = 0; cam.updateProjectionMatrix(); GLOBALS.gEnv.value.y = this.steps; const done = this.print(s, W, H); for (const o of hidden) o.visible = false; if (s.move) this.calm?.(); if (done) s.drawn++; return true
  }
  /** Not yet, if shaders are still on their way: then what the page shows stays as it is. */
  private print(s: Live, W: number, H: number): boolean {
    const { pane, taken, stop } = s
    const { gpu, pipeline: P } = this.ui.g.render, x = this.developer, paint = (on: Canvas) => gpu.record(() => P.pass(x, on)); if (!this.expose(x, W, H, true)) return false; x.uniforms.stage.value.copy(this.stage)
    if (taken && waits(gpu)) void still(gpu, W, H, paint, 0.9).then(taken, (e) => { if (cardGone(e)) s.drawn = 0 /* the next card draws it once more */; else { stop(); report(e, '3D preview') } }); else { pane.draw(W, H, paint); taken?.(pane.canvas.toDataURL('image/webp', 0.9)) } return true
  }
  /** Draws the scene as it stands onto a plate like the canvas of the game's own picture: then its shaders are there already. Hands the plate to whatever develops it. */
  private expose(x: Shader, W: number, H: number, later = false): boolean {
    const { render } = this.ui.g, { pipeline: P, gpu } = render, { formats, depthFormat, samples } = P.canvas, many = samples > 1, k = many ? 1 : 2 /* drawn twice as large and shrunk, which smooths the edges */, w = W * k, h = H * k
    let p = this.plate; if (!p || p.w < w || p.h < h || !!p.fine !== many) { const a = Math.max(w, p?.w ?? 0), b = Math.max(h, p?.h ?? 0), sheet = (name: string, f: GPUTextureFormat, n: 1 | 4 = 1) => gpu.pictures.sheet(name, a, b, f, { samples: n }); for (const x of [p?.color, p?.fine, p?.depth]) x?.dispose(); this.plate = p = { w: a, h: b, color: sheet('portrait', formats[0]), fine: many ? sheet('portrait, four samples', formats[0], 4) : undefined, depth: sheet('portrait depth', depthFormat!, samples as 1 | 4) } }
    const done = P.picture(this.scene, this.cam, { ...face(p.color), fine: p.fine ? [p.fine.faces[0]] : [], depth: p.depth.faces[0], depthFormat, samples, rect: [0, 0, w, h] }, { clear: [this.stage.r, this.stage.g, this.stage.b, 100], later })
    x.uniforms.tMap.value = p.color; x.uniforms.part.value.set(w / p.w, h / p.h); return done || !later
  }
  private calm?: () => void
  /** @internal Puts a body into the middle of a move. What it gives back puts it into its own again. */
  catch(e: any, move: string) {
    const A = e.anim, c = e._clip?.(move), o = e._ob as Object3D; if (!A || !c) return; const was = [...A.actions]; A.actions.length = 0; A.actions.push({ clip: c, t: c.dur * (c.hit > 0 && c.hit < 1 ? c.hit : 0.4), w: 1, speed: 1, loop: false, upper: 0, fadeIn: 0, fadeOut: 0, ending: false, hold: true, marks: [] }); A.pose(); o.updateMatrixWorld(true)
    return () => { A.actions.length = 0; A.actions.push(...was); A.pose(); o.updateMatrixWorld(true) }
  }
  /** Puts a body into the middle of a move, and the camera before all of it. */
  private strike(s: Live, e: any, slope: number) {
    const tall = e.height ?? 1.7, o = e._ob as Object3D, back = this.catch(e, s.move!); this.calm = () => { back?.(); this.calm = undefined }; o.updateMatrixWorld(true)
    const f = _way.setFromMatrixColumn(o.matrixWorld, 2).normalize(), d = tall * 0.66 / slope, a = 0.62, { cam } = this; _at.setFromMatrixPosition(o.matrixWorld).y += tall * 0.5; cam.position.set(_at.x + (f.x * Math.cos(a) + f.z * Math.sin(a)) * d, _at.y + d * 0.1, _at.z + (f.z * Math.cos(a) - f.x * Math.sin(a)) * d); cam.lookAt(_at); this.lights(Math.atan2(cam.position.x - _at.x, cam.position.z - _at.z))
  }
  /** Is there a face to come closer to? Of things that are not taller than wide, all is shown. */
  private closer(s: Live) { if (s.head === undefined) s.head = findHead(s.model!.root); return !!s.head || s.size!.y > Math.max(s.size!.x, s.size!.z) * 1.25 }
  /** Puts the camera before a face, a little to one side: as they stand now, not as the game drew them last. */
  private aimFace(s: Live, slope: number, o: Object3D, own?: number) {
    o.updateMatrixWorld(true); const { cam } = this, f = _way.setFromMatrixColumn(o.matrixWorld, 2).normalize(), head = s.head === undefined ? s.head = findHead(o) : s.head; let size: number
    if (head) {
      // A tall hat may be cut off, a chin may not.
      const z = head.box.getSize(_at).toArray().sort((a, b) => a - b), scale = Math.cbrt(Math.abs(head.bone.matrixWorld.determinant())); size = Math.min(z[2], z[1] * 1.35) * scale; _box.copy(head.box).applyMatrix4(head.bone.matrixWorld).getCenter(_at).y = _box.min.y + size * 0.44
    } else {
      // Without a head of its own: the upper part of somebody tall, all of anything else.
      _box.setFromObject(o); const w = Math.max(_box.max.x - _box.min.x, _box.max.z - _box.min.z), y = _box.max.y - _box.min.y, tall = typeof own === 'number' ? own : Math.max(0.3, y); _box.getCenter(_at); if (y > w * 1.25 || own) { size = tall * 0.34; _at.y = (own ? o.matrixWorld.elements[13] + tall : _box.max.y) - size * 0.62; if (own) { _at.x = o.matrixWorld.elements[12]; _at.z = o.matrixWorld.elements[14] } } else size = Math.max(w * 0.8, y) * 0.78
    }
    const d = size * 0.72 / slope, a = 0.42; cam.position.set(_at.x + (f.x * Math.cos(a) + f.z * Math.sin(a)) * d, _at.y + d * 0.03, _at.z + (f.z * Math.cos(a) - f.x * Math.sin(a)) * d); cam.lookAt(_at); this.lights(Math.atan2(cam.position.x - _at.x, cam.position.z - _at.z))
  }
  /** The lamps stand around the camera, wherever that is: one beside it, one behind the subject. */
  /** @internal */ lights(yaw: number) { const s = Math.sin(yaw), c = Math.cos(yaw); GLOBALS.gEnv.value.z = s; GLOBALS.gEnv.value.w = c - 1; for (const [l, x, y, z] of [[this.key, 2.4, 3.2, 4], [this.rim, -3, 2.5, -3.5]] as const) { l.position.set(x * c + z * s, y, z * c - x * s); l.updateMatrixWorld() } }
  clear() { for (const s of [...this.shots]) s.stop() }
}
const boxes = new WeakMap<BufferGeometry, Box3>()
/** The skin that moves with the head bone, hair and hat included: his own, and not that of the parrot on his shoulder. */
function findHead(body: Object3D): Head | null {
  let out: Head | null = null; const each = (o: Object3D) => {
    if (o.userData.carried) return; for (const c of o.children) each(c); const m = o as SkinnedMesh; if (!m.isSkinnedMesh) return
    const n = m.skeleton.bones.findIndex((b) => /head/i.test(b.name) && !/top|end|nub/i.test(b.name)); if (n < 0) return
    let box = boxes.get(m.geometry); if (!box) { const { position: p, skinIndex: b, skinWeight: w } = m.geometry.attributes; box = new Box3(); _m.multiplyMatrices(m.skeleton.boneInverses[n], m.bindMatrix); for (let i = 0; i < p.count; i++) for (let j = 0; j < 4; j++) if (b.getComponent(i, j) === n && w.getComponent(i, j) > 0.5) { box.expandByPoint(_at.fromBufferAttribute(p as any, i).applyMatrix4(_m)); break } boxes.set(m.geometry, box) }
    if (box.isEmpty()) return
    if (out) out.box.union(box); else out = { bone: m.skeleton.bones[n], box: box.clone() }
  }; each(body); return out
}
