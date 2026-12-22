// Small 3D pictures for menus and conversations: turning models, and the face of whoever is speaking.
// They are drawn into a corner of the game's own canvas just before the real picture, then copied out, so nothing is loaded twice.
import { AnimationMixer, Box3, Color, DirectionalLight, HemisphereLight, Mesh, MeshBasicMaterial, Object3D, PerspectiveCamera, PlaneGeometry, Scene, Vector3, Vector4 } from 'three'
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js'
import type { Entity } from '../core/entity'
import { guard } from '../core/errors'
import { GLOBALS } from '../render/chunks'
import { solidTexture } from '../core/assets'
import type { Ui } from './ui'

/** A picture that is being kept up to date. */
export interface Shot { /** Moves, and is redrawn all the time. */ spin: boolean; stop(): void }
interface Live extends Shot { canvas: HTMLCanvasElement; make: () => { root: Object3D; mixer?: AnimationMixer } | null; root?: Object3D; mixer?: AnimationMixer; box?: Box3; yaw: number; t: number; round: boolean; drawn: number; face?: Entity; wait: number }
const _size = new Vector3(), _mid = new Vector3(), _vp = new Vector4(), _head = new Vector3()

export class Studio {
  private scene = new Scene(); private cam = new PerspectiveCamera(28, 1, 0.05, 200); private holder = new Object3D(); private shots = new Set<Live>(); private shadow: Mesh; private key = new DirectionalLight('#fff4e2', 3); private rim = new DirectionalLight('#cfe2ff', 1.8); private turn = 0
  constructor(readonly ui: Ui) {
    const s = this.scene; this.key.position.set(2.2, 3.4, 4); this.rim.position.set(-3, 2.5, -3.5); s.add(new HemisphereLight('#f4f7ff', '#9a8c84', 2.3), this.key, this.rim, this.holder)
    const n = 64, c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d')!, gr = x.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2); gr.addColorStop(0, 'rgba(0,0,0,.5)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = gr; x.fillRect(0, 0, n, n)
    const t = solidTexture(0, 0, 0); t.image = c as any; t.needsUpdate = true; this.shadow = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ map: t, transparent: true, depthWrite: false })); this.shadow.rotation.x = -Math.PI / 2; s.add(this.shadow)
  }
  /** Keeps a turning model in an element. */
  show(el: HTMLElement, model: string | (() => any)): Shot {
    const canvas = document.createElement('canvas'); el.innerHTML = ''; el.appendChild(canvas)
    // Things turn all the way round; those with a face look about, so you always see it.
    const live: Live = { canvas, spin: false, yaw: 0.45, t: 0, round: !this.living(model), drawn: 0, wait: 0, make: () => this.build(model), stop: () => { this.shots.delete(live); live.mixer?.stopAllAction() } }; this.shots.add(live); return live
  }
  /** Is it someone rather than something? Models made by a function count as someone. */
  living(model: string | (() => any)) { return typeof model !== 'string' || /character|creature/.test(this.ui.g.assets.meta('model', model)?.type ?? '') }
  /** Keeps the face of someone in the world in an element. */
  face(el: HTMLElement, who: Entity): Shot {
    const canvas = document.createElement('canvas'); el.innerHTML = ''; el.appendChild(canvas)
    const live: Live = { canvas, spin: true, yaw: 0, t: 0, round: false, drawn: 0, wait: 0, face: who, make: () => null, stop: () => { this.shots.delete(live) } }; this.shots.add(live); return live
  }
  /** Draws a library texture into a canvas. */
  picture(c: HTMLCanvasElement, name: string) { const img: any = this.ui.g.assets.texture(name, 'image').image; c.width = Math.min(512, img.width); c.height = Math.round(c.width * img.height / img.width); c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height) }
  private build(model: string | (() => any)): { root: Object3D; mixer?: AnimationMixer } | null {
    const { g } = this.ui; if (typeof model === 'function') { const o = guard('menu item model', model), root = o?.object ?? o; return root?.isObject3D ? { root } : null }
    const md = g.assets.model(model, 'menu item model'), root = cloneSkinned(md.root) as Object3D; for (const k of [...root.children]) if (/_lod\d$/.test(k.name)) root.remove(k)
    const idle = md.clips.find((c) => /idle/i.test(c.name)) ?? (md.meta.rig ? g.assets.clip(`${md.meta.rig}/idle`) ?? g.assets.names('clip').filter((n) => n.startsWith(md.meta.rig + '/') && /idle/.test(n)).map((n) => g.assets.clip(n))[0] : undefined)
    let mixer: AnimationMixer | undefined; if (idle) { mixer = new AnimationMixer(root); mixer.clipAction(idle).play(); mixer.update(0.01) } return { root, mixer }
  }
  /** @internal one or two pictures are drawn per frame; those that do not move only once */
  frame(dt: number) {
    if (!this.shots.size) return
    const list = [...this.shots].filter((s) => s.canvas.isConnected && s.canvas.clientWidth > 0), still = list.filter((s) => !s.spin && !s.drawn), moving = list.filter((s) => s.spin); for (const s of list) { s.wait += dt; if (s.spin && !s.face) { s.t += dt; s.yaw = 0.45 + (s.round ? s.t * 0.8 : Math.sin(s.t * 1.1) * 0.65) } }
    const now = [...still.slice(0, 3)]; if (moving.length) { const max = this.ui.g.render.quality.name === 'low' ? 1 : 3; for (let i = 0; i < Math.min(max, moving.length); i++) now.push(moving[(this.turn + i) % moving.length]); this.turn = (this.turn + max) % moving.length }
    if (now.length) this.draw(now)
  }
  private draw(list: Live[]) {
    const { g } = this.ui, gl = g.render.gl, pr = gl.getPixelRatio(), auto = gl.shadowMap.autoUpdate, fog = GLOBALS.gFog.value.clone(), stage = new Color(this.ui.current.stage); gl.getViewport(_vp); gl.shadowMap.autoUpdate = false; GLOBALS.gFog.value.set(0, 0.02, 0, 15); gl.setRenderTarget(null)
    for (const s of list) guard('3D preview', () => {
      const dpr = Math.min(2, devicePixelRatio || 1), W = Math.max(16, Math.round(s.canvas.clientWidth * dpr)), H = Math.max(16, Math.round(s.canvas.clientHeight * dpr)), cam = this.cam
      // Drawn twice as large and shrunk while copying, which smooths the edges.
      const k = Math.min(2, gl.domElement.width / W, gl.domElement.height / H), w = Math.floor(W * k), h = Math.floor(H * k); if (s.canvas.width !== W || s.canvas.height !== H) { s.canvas.width = W; s.canvas.height = H }
      cam.aspect = W / H; this.holder.children.length = 0; this.shadow.visible = false; this.lights(0)
      if (s.face) { if (!s.face.alive || !this.aimFace(s.face)) return; this.holder.children = [s.face._ob]; this.scene.matrixWorldAutoUpdate = false }
      else {
        if (!s.root) { const made = s.make(); if (!made) { s.stop(); return } s.root = made.root; s.mixer = made.mixer; s.root.rotation.y = 0; s.root.updateMatrixWorld(true); s.box = new Box3().setFromObject(s.root) }
        s.mixer?.update(s.wait); const size = s.box!.getSize(_size), mid = s.box!.getCenter(_mid), wide = Math.hypot(size.x, size.z) * 0.86, need = Math.max(size.y, wide / cam.aspect) * 0.57, d = need / Math.tan(cam.fov * Math.PI / 360) + wide * 0.4
        s.root.rotation.y = 0; this.holder.children = [s.root]; s.root.parent = this.holder; this.holder.position.set(-mid.x * Math.cos(s.yaw) - mid.z * Math.sin(s.yaw), 0, mid.x * Math.sin(s.yaw) - mid.z * Math.cos(s.yaw)); this.holder.rotation.y = s.yaw; this.scene.matrixWorldAutoUpdate = true
        cam.position.set(0, mid.y + d * 0.2, d); cam.lookAt(0, mid.y, 0); this.shadow.visible = true; this.shadow.position.set(0, s.box!.min.y + 0.004 * d, 0); this.shadow.scale.set(size.x * 1.5 + size.z * 0.3, size.z * 1.5 + size.x * 0.3, 1)
      }
      s.wait = 0; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); this.scene.background = stage
      gl.setViewport(0, 0, w / pr, h / pr); gl.setScissor(0, 0, w / pr, h / pr); gl.setScissorTest(true); gl.render(this.scene, cam); gl.setScissorTest(false)
      const x = s.canvas.getContext('2d')!; x.imageSmoothingQuality = 'high'; x.drawImage(gl.domElement, 0, gl.domElement.height - h, w, h, 0, 0, W, H); s.drawn++
    })
    this.holder.children.length = 0; this.holder.position.set(0, 0, 0); this.holder.rotation.y = 0; gl.setViewport(_vp); gl.shadowMap.autoUpdate = auto; GLOBALS.gFog.value.copy(fog)
  }
  /** Puts the camera before a face. From the head bone to the top of the body is the head, big on toys and small on people. */
  private aimFace(e: Entity): boolean {
    let head: Object3D | undefined; e._ob.traverse((o) => { if (!head && (o as any).isBone && /head/i.test(o.name) && !/top|end|nub/i.test(o.name)) head = o })
    const own = (e as any).tall, box = (e as any)._faceBox ??= new Box3().setFromObject(e._ob), tall = typeof own === 'number' ? own : Math.max(0.3, box.max.y - box.min.y), f = e.forward, top = e._ob.position.y + tall; let size = tall * 0.3
    if (head) { head.getWorldPosition(_head); size = Math.min(tall * 0.62, Math.max(tall * 0.12, top - _head.y)); _head.y += size * 0.42 } else { _head.copy(e._ob.position); _head.y = top - size * 0.62 }
    const d = size * 0.78 / Math.tan(this.cam.fov * Math.PI / 360), a = 0.42; this.cam.position.set(_head.x + (f.x * Math.cos(a) + f.z * Math.sin(a)) * d, _head.y + d * 0.03, _head.z + (f.z * Math.cos(a) - f.x * Math.sin(a)) * d); this.cam.lookAt(_head); this.lights(Math.atan2(this.cam.position.x - _head.x, this.cam.position.z - _head.z)); return true
  }
  /** The lamps stand around the camera, wherever that is: one beside it, one behind the subject. */
  private lights(yaw: number) { const s = Math.sin(yaw), c = Math.cos(yaw); for (const [l, x, y, z] of [[this.key, 2.4, 3.2, 4], [this.rim, -3, 2.5, -3.5]] as const) { l.position.set(x * c + z * s, y, z * c - x * s); l.updateMatrixWorld() } }
  clear() { for (const s of [...this.shots]) s.stop() }
}
