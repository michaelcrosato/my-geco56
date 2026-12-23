// Small 3D pictures for menus and conversations: turning models, and the face of whoever is speaking.
// They are drawn into a corner of the game's own canvas just before the real picture, then copied out, so nothing is loaded twice.
import { AnimationMixer, BackSide, Box3, BoxGeometry, CanvasTexture, Color, DirectionalLight, Euler, HemisphereLight, Matrix4, Mesh, MeshBasicMaterial, NeutralToneMapping, Object3D, PerspectiveCamera, PlaneGeometry, PMREMGenerator, Scene, SkinnedMesh, Vector3, Vector4, type BufferGeometry, type WebGLRenderer } from 'three'
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js'
import { Entity } from '../core/entity'
import { guard } from '../core/errors'
import { GLOBALS } from '../render/chunks'
import { Sculpture } from '../render/sculpt'
import type { Ui } from './ui'

/** A picture that is being kept up to date. */
export interface Shot { /** Moves, and is redrawn all the time. */ spin: boolean; stop(): void }
interface Model { root: Object3D; mixer?: AnimationMixer }
/** What a picture is made of: a library name, a g.model, or a function that gives an object. */
type Subject = string | Sculpture | (() => any)
interface Live extends Shot { /** A still from close by, for the album, of this size. */ near?: number; /** All of somebody, caught in this move. */ move?: string; taken?: () => void; canvas: HTMLCanvasElement; make?: () => Model | null; model?: Model; size?: Vector3; mid?: Vector3; way: number; tilt: number; rocks: boolean; t: number; drawn: number; face?: Entity; head?: Head | null; wait: number }
interface Table { img: HTMLImageElement; kind: string; views: HTMLImageElement[]; t: number; at: number; wait: number }
const VIEWS = 16
/** The bone, and in its own space the box around all that moves with it. */
interface Head { bone: Object3D; box: Box3 }
const _vp = new Vector4(), _at = new Vector3(), _way = new Vector3(), _box = new Box3(), _turn = new Euler(0, 0, 0, 'ZYX'), _m = new Matrix4()

export class Studio {
  private scene = new Scene(); private cam = new PerspectiveCamera(28, 1, 0.05, 200); private holder = new Object3D(); private shots = new Set<Live>(); private shadow: Mesh; private key = new DirectionalLight('#fff1dc', 1.7); private rim = new DirectionalLight('#cfe2ff', 1.3); private turn = 0
  constructor(readonly ui: Ui) {
    const s = this.scene; s.add(new HemisphereLight('#f4f7ff', '#9a8c84', 0.6), this.key, this.rim, this.holder); this.holder.rotation.order = 'ZYX'
    const n = 64, c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d')!, gr = x.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2); gr.addColorStop(0, 'rgba(0,0,0,.5)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = gr; x.fillRect(0, 0, n, n)
    const t = new CanvasTexture(c); this.shadow = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ map: t, transparent: true, depthWrite: false })); this.shadow.rotation.x = -Math.PI / 2; s.add(this.shadow)
  }
  /** What shiny things mirror: a grey room with a soft lamp in front, a cool one behind and a skylight. */
  private room(gl: WebGLRenderer) {
    const box = new Scene(), wall = (color: Color, shape: PlaneGeometry | BoxGeometry, x = 0, y = 0, z = 0) => { const m = new Mesh(shape, new MeshBasicMaterial({ color, side: BackSide, fog: false })); m.position.set(x, y, z); if (x || y || z) m.lookAt(2 * x, 2 * y, 2 * z); box.add(m) }
    wall(new Color(0.34, 0.36, 0.4), new BoxGeometry(12, 12, 12)); wall(new Color(5.4, 5, 4.5), new PlaneGeometry(3.4, 4.4), 3.4, 2.6, 4); wall(new Color(3, 3.6, 4.6), new PlaneGeometry(1.6, 6), -4.4, 1.6, -3.4); wall(new Color(1.9, 1.9, 2), new PlaneGeometry(7, 7), 0, 5.6, 0.1); wall(new Color(0.22, 0.19, 0.17), new PlaneGeometry(12, 12), 0, -5.6, 0.1)
    const p = (this.ui.g.render as any).pmrem as PMREMGenerator ?? new PMREMGenerator(gl); this.scene.environment = p.fromScene(box, 0.03, 0.1, 30).texture; for (const m of box.children as Mesh[]) { m.geometry.dispose(); (m.material as MeshBasicMaterial).dispose() }
  }
  private open(el: HTMLElement, o: Partial<Live>): Shot {
    const canvas = document.createElement('canvas'); el.innerHTML = ''; el.appendChild(canvas)
    const live: Live = { canvas, spin: false, way: 0, tilt: 0, rocks: true, t: 0, drawn: 0, wait: 0, stop: () => { this.shots.delete(live); live.model?.mixer?.stopAllAction() }, ...o }; this.shots.add(live); return live
  }
  /** Keeps a turning model in an element. Creatures make their own pictures: on a stage they turn as well, otherwise they stand still. */
  show(el: HTMLElement, model: Subject, stage = false): Shot {
    const src = this.creature(model, 'body'); if (!src) return this.open(el, { make: () => this.build(model), rocks: this.living(model) })
    el.innerHTML = `<img src="${src}" alt="">`; if (!stage || this.ui.g.render.quality.name === 'low' || this.ui.g.tool.hold) return { spin: false, stop: () => {} }
    const t: Table = { img: el.firstElementChild as HTMLImageElement, kind: model as string, views: [], t: 0, at: -1, wait: 0.3 }; this.tables.add(t); return { spin: true, stop: () => { this.tables.delete(t) } }
  }
  private tables = new Set<Table>()
  /** Creatures on a stage look about: their pictures from many sides are taken one by one, and then shown to and fro. */
  private sway(dt: number) {
    let busy = false; const g = this.ui.g as any
    for (const t of this.tables) {
      if (!t.img.isConnected) continue; if (t.views.length < VIEWS) { if (!busy && (t.wait -= dt) < 0) { busy = true; t.wait = 0.03; const i = t.views.length, a = 0.42 - 0.95 * i / (VIEWS - 1), img = new Image(); img.src = guard('stage', () => g.portrait(t.kind, { view: 'body', turn: a, background: this.ui.current.stage })) ?? t.img.src; t.views.push(img) } continue }
      t.t += dt; const at = Math.round((0.5 - 0.5 * Math.cos(t.t * 1.15)) * (VIEWS - 1)); if (at !== t.at && t.views[at].complete) { t.at = at; t.img.src = t.views[at].src }
    }
  }
  /** Keeps the face of someone in the world in an element. */
  face(el: HTMLElement, who: Entity): Shot { const src = this.creature(who, 'face'); if (src) { el.innerHTML = `<img src="${src}" alt="">`; return { spin: false, stop: () => {} } } return this.open(el, { face: who, spin: true }) }
  /** Pictures of faces that were taken once, and who is waiting for one. */ private album = new Map<unknown, { url?: string; wait: HTMLElement[] }>()
  /** Puts a still of a face into an element: for lists, strips and signs. It is taken once and kept under its key, also when whoever it shows is gone. fresh takes it again. */
  portrait(el: HTMLElement | null, what: Subject | Entity | undefined, key: unknown = what, fresh = false) {
    if (typeof key === 'string' && key === what && this.plush) key = `plush:${key}`; let had = this.album.get(key); if (had && !fresh) { if (el) if (had.url) this.hang(el, had.url); else had.wait.push(el); return true }
    if (what === undefined || what === '') return false; const url = typeof what === 'string' && /^(data|blob):/.test(what) ? what : this.creature(what, 'face'); had = { url, wait: had?.wait ?? [] }; this.album.set(key, had); if (el) had.wait.push(el)
    const mine = had, hang = () => { for (const e of mine.wait.splice(0)) this.hang(e, mine.url!) }; if (url) { hang(); return true }
    const canvas = document.createElement('canvas'), from = what instanceof Entity ? { face: what } : { make: () => this.build(what) }, live: Live = { canvas, near: 176, spin: false, way: 0, tilt: 0, rocks: true, t: 0, drawn: 0, wait: 0, stop: () => { this.shots.delete(live); if (!mine.url) this.album.delete(key) }, taken: () => { mine.url = canvas.toDataURL('image/webp', 0.9); live.stop(); hang() }, ...from }; this.shots.add(live); return true
  }
  private hang(el: HTMLElement, url: string) { el.innerHTML = `<img src="${url}" alt="">`; el.classList.add('seen') }
  /** Is this the name of a library model or a kind of creature? */
  known(name: string) { return !!this.ui.g.assets.meta('model', name) || !!this.creature(name, 'face') }
  /** Forgets the pictures of who played in the last scene. */
  forget(test: (key: unknown) => boolean) { for (const k of [...this.album.keys()]) if (test(k)) this.album.delete(k) }
  /** A picture of somebody in the world in the middle of a move. Nothing of it is seen in the game. */
  act(el: HTMLElement, who: Entity, move: string) {
    const w = who as any, g = this.ui.g as any, key = `act:${who.name}|${move}`, had = this.album.get(key); if (had?.url) { this.hang(el, had.url); return }
    if (!w.anim) { const url = guard('How to play', () => g.portrait(who, { view: 'body', move, background: this.ui.current.stage })); if (url) this.hang(el, url); return }
    const mine = had ?? { wait: [] as HTMLElement[] } as { url?: string; wait: HTMLElement[] }; mine.wait.push(el); if (had) return; this.album.set(key, mine); const canvas = document.createElement('canvas'), live: Live = { canvas, near: 240, move, face: who, spin: false, way: 0, tilt: 0, rocks: true, t: 0, drawn: 0, wait: 0, stop: () => { this.shots.delete(live); if (!mine.url) this.album.delete(key) }, taken: () => { mine.url = canvas.toDataURL('image/webp', 0.9); live.stop(); for (const e of mine.wait.splice(0)) this.hang(e, mine.url) } }; this.shots.add(live)
  }
  /** Is it someone rather than something? Models made by a function count as someone. */
  living(model: Subject) { const m = typeof model === 'string' ? this.ui.g.assets.meta('model', model) : null; return m ? /character|creature/.test(m.type ?? '') : typeof model !== 'string' || !!this.creature(model, 'body') }
  /** Some names are both a library model and a kind of creature. Where the players of this game are creatures, the menu shows those. */
  private get plush() { return this.ui.g.players.some((p: any) => p.entity?.restyle) }
  /** Creatures are grown rather than loaded, and make their own pictures. */
  private creature(of: Entity | Subject, view: 'face' | 'body'): string | undefined {
    const g = this.ui.g as any, e = of as any; if (!g.portrait || typeof of === 'function' || (typeof of === 'string' ? !!g.assets.meta('model', of) && !this.plush : !e.restyle)) return
    try { const mood = e._pose?.faceName; return g.portrait(of, { view, background: this.ui.current.stage, ...(mood && mood !== 'neutral' ? { expression: mood } : {}) }) } catch { /* no such creature: the message about models is the better one */ }
  }
  /** Shows a library texture, or an address of an image. */
  picture(el: HTMLElement, name: string) {
    if (/^(data|blob):/.test(name)) { el.innerHTML = `<img src="${name.replace(/"/g, '')}" alt="">`; return }
    const c = document.createElement('canvas'), img: any = this.ui.g.assets.texture(name, 'image').image; el.innerHTML = ''; el.appendChild(c); c.width = Math.min(512, img.width); c.height = Math.round(c.width * img.height / img.width); c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
  }
  private build(model: Subject): Model | null {
    const { g } = this.ui; if (typeof model === 'function') { const o = guard('menu item model', model), root = o instanceof Sculpture ? o.copy() : o?.object ?? o; return root?.isObject3D ? { root } : null }
    if (model instanceof Sculpture) return { root: model.copy() }
    const md = g.assets.model(model, 'menu item model'), root = cloneSkinned(md.root) as Object3D; for (const k of [...root.children]) if (/_lod\d$/.test(k.name)) root.remove(k)
    const idle = md.clips.find((c) => /idle/i.test(c.name)) ?? (md.meta.rig ? g.assets.clip(`${md.meta.rig}/idle`) ?? g.assets.names('clip').filter((n) => n.startsWith(md.meta.rig + '/') && /idle/.test(n)).map((n) => g.assets.clip(n))[0] : undefined)
    let mixer: AnimationMixer | undefined; if (idle) { mixer = new AnimationMixer(root); mixer.clipAction(idle).play(); mixer.update(0.01) } return { root, mixer }
  }
  /** Measures a model once, and decides how it is best seen: people upright, long things slanting across the picture. */
  private pose(s: Live) {
    const { root } = s.model!; root.rotation.y = 0; root.updateMatrixWorld(true); const box = new Box3().setFromObject(root), z = s.size = box.getSize(new Vector3()); s.mid = box.getCenter(new Vector3()); if (s.rocks) return
    const across = Math.max(z.x, z.z), thin = Math.min(z.x, z.z); if (z.y > across * 2.4) s.tilt = -0.72; else if (across > z.y * 2.4 && across > thin * 2.4) { s.tilt = 0.42; s.rocks = true; if (z.z > z.x) s.way = Math.PI / 2 }
  }
  /** @internal one or two pictures are drawn per frame; those that do not move only once */
  frame(dt: number) {
    if (this.tables.size) this.sway(dt)
    if (!this.shots.size) return
    const list = [...this.shots].filter((s) => s.near || s.canvas.isConnected && s.canvas.clientWidth > 0), still = list.filter((s) => !s.spin && !s.drawn), moving = list.filter((s) => s.spin); for (const s of list) { s.wait += dt; if (s.spin) s.t += dt }
    const now = [...still.slice(0, 3)]; if (moving.length) { const max = this.ui.g.render.quality.name === 'low' ? 1 : 3; for (let i = 0; i < Math.min(max, moving.length); i++) now.push(moving[(this.turn + i) % moving.length]); this.turn = (this.turn + max) % moving.length }
    if (now.length) this.draw(now)
  }
  private draw(list: Live[]) {
    const { g } = this.ui, gl = g.render.gl, pr = gl.getPixelRatio(), auto = gl.shadowMap.autoUpdate, tone = gl.toneMapping, bright = gl.toneMappingExposure, fog = GLOBALS.gFog.value.clone(); gl.getViewport(_vp); gl.shadowMap.autoUpdate = false; GLOBALS.gFog.value.set(0, 0.02, 0, 15); if (!this.scene.environment) this.room(gl)
    this.scene.background = new Color(this.ui.current.stage); gl.setRenderTarget(null); gl.toneMapping = NeutralToneMapping; gl.toneMappingExposure = 1
    for (const s of list) if (!guard('3D preview', () => this.shoot(s, gl, pr))) s.stop(); else s.taken?.()
    this.holder.children.length = 0; gl.setViewport(_vp); gl.shadowMap.autoUpdate = auto; gl.toneMapping = tone; gl.toneMappingExposure = bright; GLOBALS.gFog.value.copy(fog)
  }
  /** Draws one picture. False when there is nothing left to draw. */
  private shoot(s: Live, gl: WebGLRenderer, pr: number): boolean {
    const dpr = Math.min(2, devicePixelRatio || 1), W = s.near ?? Math.max(16, Math.round(s.canvas.clientWidth * dpr)), H = s.near ?? Math.max(16, Math.round(s.canvas.clientHeight * dpr)), { cam, holder } = this, slope = Math.tan(cam.fov * Math.PI / 360)
    // Drawn twice as large and shrunk while copying, which smooths the edges.
    const k = Math.min(2, gl.domElement.width / W, gl.domElement.height / H), w = Math.floor(W * k), h = Math.floor(H * k); if (s.canvas.width !== W || s.canvas.height !== H) { s.canvas.width = W; s.canvas.height = H }
    cam.aspect = W / H; holder.children.length = 0; this.shadow.visible = false; const hidden: Object3D[] = []
    if (s.face) {
      if (!s.face.alive) return false
      // The camera of the game may have hidden a body that is in its way.
      const e = s.face as any, show = (o: Object3D | null) => { for (; o && o !== e._ob.parent; o = o.parent) if (!o.visible) { hidden.push(o); o.visible = true } }; show(e._ob); if (e.model) { show(e.model); e.model.traverse((o: Object3D) => { if ((o as SkinnedMesh).isSkinnedMesh && o.layers.mask & 1 && !/_lod\d$/.test(o.name)) show(o) }) } if (s.move) { this.strike(s, e, slope); holder.position.set(0, 0, 0); holder.rotation.set(0, 0, 0); holder.children = [e._ob]; this.scene.matrixWorldAutoUpdate = false } else {
      this.aimFace(s, slope, e._ob, e.tall ?? e.height); holder.position.set(0, 0, 0); holder.rotation.set(0, 0, 0); holder.children = [e._ob]; this.scene.matrixWorldAutoUpdate = false }
    } else {
      if (!s.model) { const made = s.make!(); if (!made) return false; s.model = made; this.pose(s) }
      if (s.near && this.closer(s)) { const { root } = s.model; root.rotation.y = 0; root.parent = holder; holder.position.set(0, 0, 0); holder.rotation.set(0, 0, 0); holder.children = [root]; holder.updateMatrixWorld(true); this.aimFace(s, slope, root); this.scene.matrixWorldAutoUpdate = true } else {
      const { size, mid, tilt, model } = s, wide = Math.hypot(size!.x, size!.z) * (tilt > 0 ? 1 : 0.86), c = Math.cos(tilt), n = Math.abs(Math.sin(tilt)), high = size!.y; model.mixer?.update(s.wait)
      // Things turn all the way round; those with a face, and long ones, only look about.
      const need = Math.max(c * high + n * wide, (n * high + c * wide) / cam.aspect) * 0.7, d = need / slope + wide * 0.4; _turn.set(0, s.way + 0.45 + (s.rocks ? Math.sin(s.t * 1.1) * 0.65 : s.t * 0.8), tilt)
      model.root.rotation.y = 0; holder.children = [model.root]; model.root.parent = holder; holder.rotation.copy(_turn); holder.position.copy(mid!).applyEuler(_turn).negate(); this.scene.matrixWorldAutoUpdate = true; this.lights(0)
      cam.position.set(0, d * 0.2, d); cam.lookAt(0, 0, 0); if (!tilt) { this.shadow.visible = true; this.shadow.position.set(0, -high / 2 + 0.004 * d, 0); this.shadow.scale.set(size!.x * 1.5 + size!.z * 0.3, size!.z * 1.5 + size!.x * 0.3, 1) }
      }
    }
    s.wait = 0; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); gl.setViewport(0, 0, w / pr, h / pr); gl.setScissor(0, 0, w / pr, h / pr); gl.setScissorTest(true); gl.render(this.scene, cam); gl.setScissorTest(false); for (const o of hidden) o.visible = false; if (s.move) this.calm?.()
    const x = s.canvas.getContext('2d')!; x.imageSmoothingQuality = 'high'; x.drawImage(gl.domElement, 0, gl.domElement.height - h, w, h, 0, 0, W, H); s.drawn++; return true
  }
  private calm?: () => void
  /** Puts a body into the middle of a move, and the camera before all of it. */
  private strike(s: Live, e: any, slope: number) {
    const A = e.anim, c = e._clip(s.move), was = [...A.actions], tall = e.height ?? 1.7, o = e._ob as Object3D; A.actions.length = 0; if (c) A.actions.push({ clip: c, t: c.dur * (c.hit > 0 && c.hit < 1 ? c.hit : 0.4), w: 1, speed: 1, loop: false, upper: 0, fadeIn: 0, fadeOut: 0, ending: false, hold: true, marks: [] }); A.pose()
    this.calm = () => { A.actions.length = 0; A.actions.push(...was); A.pose(); o.updateMatrixWorld(true); this.calm = undefined }; o.updateMatrixWorld(true)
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
  private lights(yaw: number) { const s = Math.sin(yaw), c = Math.cos(yaw); this.scene.environmentRotation.y = yaw; for (const [l, x, y, z] of [[this.key, 2.4, 3.2, 4], [this.rim, -3, 2.5, -3.5]] as const) { l.position.set(x * c + z * s, y, z * c - x * s); l.updateMatrixWorld() } }
  clear() { for (const s of [...this.shots]) s.stop(); this.tables.clear() }
}
const boxes = new WeakMap<BufferGeometry, Box3>()
/** The skin that moves with the head bone, hair and hat included. */
function findHead(body: Object3D): Head | null {
  let out: Head | null = null
  body.traverse((o) => {
    const m = o as SkinnedMesh; if (!m.isSkinnedMesh) return
    const n = m.skeleton.bones.findIndex((b) => /head/i.test(b.name) && !/top|end|nub/i.test(b.name)); if (n < 0) return
    let box = boxes.get(m.geometry); if (!box) { const { position: p, skinIndex: b, skinWeight: w } = m.geometry.attributes; box = new Box3(); _m.multiplyMatrices(m.skeleton.boneInverses[n], m.bindMatrix); for (let i = 0; i < p.count; i++) for (let j = 0; j < 4; j++) if (b.getComponent(i, j) === n && w.getComponent(i, j) > 0.5) { box.expandByPoint(_at.fromBufferAttribute(p as any, i).applyMatrix4(_m)); break } boxes.set(m.geometry, box) }
    if (box.isEmpty()) return
    if (out) out.box.union(box); else out = { bone: m.skeleton.bones[n], box: box.clone() }
  })
  return out
}
