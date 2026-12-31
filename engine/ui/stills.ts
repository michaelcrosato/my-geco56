// Pictures of a game's own things, for cards, bags, tickets and texts: g.picture(soup). Each is taken once in the studio of the menus, with nothing behind it, cut to what is seen, and kept.
// The card draws it at once, if its shaders are there, and sends it a moment later, so that nothing waits for it. Until then the game has the address of an empty picture with a number in it,
// and wherever that address stands on the page the real one takes its place.
import { AnimationMixer, Box3, Vector3, type Object3D, type PerspectiveCamera, type SkinnedMesh } from 'three'
import { Sway } from '../char/flesh/sway'
import { Entity } from '../core/entity'
import { check, fail, report, warn } from '../core/errors'
import { toColor, type Tint } from '../core/math'
import { packed } from '../gpu/pane'
import { Sculpture } from '../render/sculpt'
import type { Model, Studio } from './studio'

export interface PictureOptions {
  /** Its width and height in pixels, or [width, height]. Default 256: sharp on a card of 128 on a phone. */
  size?: number | [number, number]
  /** Turned this far away from you, in radians. 0 is seen from the front. Default 0.5. */
  turn?: number
  /** Seen from above, in radians: 0 level, 1.57 straight from above. Default 0.25, and more for what lies flat. */
  tilt?: number
  /** Leaned to one side, in radians. Swords and other slender things lean by themselves; 0 keeps them upright. */
  lean?: number
  /** 'face' comes close to somebody's head. Default 'all'. */
  view?: 'all' | 'face'
  /** A move to catch somebody in, half way through: 'wave', 'attack'. */
  move?: string
  /** The face somebody makes, by the words of hero.feel(): 'joy', 'sad', 'talk'; creatures know those of cat.expression(). Default his usual one. */
  feel?: string
  /** A line around it, as around a sticker: true for white, or a colour. */
  outline?: boolean | Tint
  /** Colour behind it. Default none: what lies under the picture shows. */
  background?: Tint
  /** The shadow on the ground it stands on. Default false. */
  shadow?: boolean
  /** Share of the picture that stays free around it. Default 0.05. */
  margin?: number
  /** Texts, buttons and counters show it by this name, like an icon: { name: 'soup' }, and then g.hud.toast('One more :soup:'). It is also kept under this name, for things that a function makes anew every time. */
  name?: string
  /** Takes it once more: somebody has put on a hat. Default false: the same picture is taken once. */
  again?: boolean
}
interface Still {
  id: number; url: string; /** The address of nothing, for as long as it is not taken. */ hold: string; o: PictureOptions; key: string; /** It is of somebody who lives in a scene. */ lives: boolean
  /** Has the card draw it. */ take?: () => Promise<ImageData>; /** Its shaders are there. */ ready: boolean; tries: number
}
type Spot = [x: number, y: number, width: number, height: number]

const _v = new Vector3(), _box = new Box3(), _part = new Box3(), css = (c: Tint) => '#' + toColor(c).getHexString(), HELD = '[src*="geco-still-"],[style*="geco-still-"]', PLACE = /data:image\/svg\+xml,[^"')]*?geco-still-(\d+)%22\/%3E/g
const sheet = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')!] as const }
const sizeOf = (o: PictureOptions): [number, number] => {
  const s = o.size ?? 256, l = (Array.isArray(s) ? s : [s, s]).map((n) => Math.round(n)) as [number, number]
  return l.length === 2 && l.every((n) => n >= 8 && n <= 2048) ? l : fail(`g.picture({ size: ${JSON.stringify(o.size)} }) is no size for a picture.`, 'Give pixels between 8 and 2048: { size: 256 } or { size: [320, 180] }.')
}
/** So many are kept; then those that nobody has asked for or shown for longest go. A game may make its things anew in every round, and their pictures with them. */ const MOST = 400
/** Where something is to be seen on it, that covers more than so much. */
function seen({ width: w, height: h, data: d }: ImageData, most: number): Spot | null { let l = w, r = -1, t = h, b = -1; for (let y = 0, i = 3; y < h; y++) for (let x = 0; x < w; x++, i += 4) if (d[i] > most) { if (x < l) l = x; if (x > r) r = x; if (y < t) t = y; b = y } return r < 0 ? null : [l, t, r - l + 1, b - t + 1] }
/** Lays it into a picture of the wanted size, as large as it goes, with what the game wants around and behind it. */
function lay(im: ImageData, o: PictureOptions): Promise<string> {
  const [W, H] = sizeOf(o), [out, x] = sheet(W, H), whole = o.view === 'face', own = !whole && o.shadow && seen(im, 205) /* a shadow is never as thick: the picture is as large as the thing, whatever that throws */, box: Spot | null = whole ? [0, 0, im.width, im.height] : own || seen(im, 12); if (o.background !== undefined) { x.fillStyle = css(o.background); x.fillRect(0, 0, W, H) }
  if (box) {
    const [from, f] = sheet(im.width, im.height); f.putImageData(im, 0, 0); const low = Math.min(W, H), line = o.outline ? Math.max(1.5, low * 0.022) : 0, free = low * (o.margin ?? (whole ? 0 : 0.05)) + line, k = Math.min((W - 2 * free) / box[2], (H - 2 * free) / box[3]), all: Spot = own ? [0, 0, im.width, im.height] : box, w = all[2] * k, h = all[3] * k, at = [(W - box[2] * k) / 2 - (box[0] - all[0]) * k, (H - box[3] * k) / 2 - (box[1] - all[1]) * k] as const
    if (line) { const [s, y] = sheet(W, H); y.imageSmoothingQuality = 'high'; y.drawImage(from, ...all, ...at, w, h); y.globalCompositeOperation = 'source-in'; y.fillStyle = o.outline === true ? '#fff' : css(o.outline as Tint); y.fillRect(0, 0, W, H); for (let i = 0; i < 28; i++) x.drawImage(s, Math.cos(i / 28 * Math.PI * 2) * line, Math.sin(i / 28 * Math.PI * 2) * line) }
    x.imageSmoothingQuality = 'high'; x.drawImage(from, ...all, ...at, w, h)
  }
  return packed(out, 0.92)
}

export class Stills {
  private all = new Map<string, Still>(); private byId = new Map<string, Still>(); private things = new WeakMap<object, number>(); private n = 0; /** Those that wait for their shaders. */ private line: Still[] = []; /** Those that the card is about to send. */ private due = new Set<Promise<void>>(); private watch?: MutationObserver; private made = new Map<string, number>()
  /** Pictures that texts show by a name. */ readonly named = new Map<string, Still>()
  constructor(private readonly studio: Studio) {}
  /** The address of a picture of something, for img src and for url() in a style. */
  of(of: any, o: PictureOptions = {}): string {
    check(o, 'PictureOptions', 'g.picture'); const { name, again, ...look } = o; sizeOf(o)
    if (of === undefined || of === null || of === '') fail('g.picture() needs something to take a picture of.', "Example: g.picture(soup), where soup is a g.model, or g.picture('potion_red'), g.picture(hero, { view: 'face' }), g.picture('panda').")
    if (name !== undefined && !/^\w+$/.test(name)) fail(`g.picture({ name: '${name}' }): texts cannot show it by that name.`, `Use letters, digits and _ only: '${name.replace(/\W+/g, '_')}', and write it as :${name.replace(/\W+/g, '_')}:.`)
    const key = `${this.who(of, name)}|${JSON.stringify(look)}`; let s = again ? undefined : this.all.get(key)
    if (!s) {
      const [w, h] = sizeOf(o), id = ++this.n, before = this.all.get(key)?.url; s = { id, url: '', hold: before || `data:image/svg+xml,%3Csvg%20xmlns=%22http://www.w3.org/2000/svg%22%20width=%22${w}%22%20height=%22${h}%22%20id=%22geco-still-${id}%22/%3E`, o: look, key, lives: of instanceof Entity, ready: false, tries: 0 }
      this.prepare(s, of); this.all.set(key, s); this.look(); if (this.patient) this.take(s); else this.line.push(s)
    }
    if (name) this.named.set(name, s); this.keep(s); return s.url || s.hold
  }
  /** Those that were used last stand at the end. */
  private keep(s: Still) {
    const { byId: L } = this, id = String(s.id); L.delete(id); L.set(id, s); if (L.size <= MOST) return
    const named = new Set(this.named.values()); for (const x of L.values()) if (x.url && x !== s && !named.has(x)) { this.drop(x); return }
  }
  private drop(s: Still) { this.byId.delete(String(s.id)); if (this.all.get(s.key) === s) this.all.delete(s.key) }
  private get patient() { return this.studio.ui.g.render.gpu.patient }
  /** The same thing has the same picture. What a function makes is new every time, and only a name tells that it is the same. */
  private who(of: any, name?: string): string {
    if (typeof of === 'string') return of; if (this.studio.grown(of) && !(of instanceof Entity)) return JSON.stringify(of)
    if (typeof of === 'function') { if (name) return `:${name}`; const text = String(of), n = (this.made.get(text) ?? 0) + (this.things.has(of) ? 0 : 1); this.made.set(text, n); if (n === 40) warn('g.picture() has been given 40 new functions that all read the same, and takes a new picture for each.', `Keep the function, or give the picture a name: g.picture(${text.length < 40 ? text : '() => …'}, { name: 'card_3' }). It is taken once for each name.`) }
    const it = of instanceof Sculpture ? of.shape : of as object; let id = this.things.get(it); if (!id) this.things.set(it, id = ++this.n); return `#${id}`
  }
  /** How texts and buttons show a picture that has a name. */
  html(name: string, size = '1em') { const s = this.named.get(name)!; return `<img class="ui-still" src="${s.url || s.hold}" alt=""${size === '1em' ? '' : ` style="width:${size};height:${size}"`}>` }
  /** @internal a few in every picture of the game: those whose shaders are there */
  frame() { if (!this.line.length || this.studio.ui.g.render.gone) return; let left = 2; for (const s of [...this.line]) if (s.ready && left-- > 0) { this.line.splice(this.line.indexOf(s), 1); this.take(s) } }
  /** @internal For tools: waits until everything that was asked for is on the page. */
  async done() { if (!this.all.size) return; while (this.due.size) await Promise.all([...this.due]); await Promise.all([...document.querySelectorAll<HTMLImageElement>('img[src^="data:image/webp"]')].map((im) => im.decode().catch(() => {}))) }
  /** Forgets the pictures of who lived in the last scene. */
  forget() { const named = new Set(this.named.values()); this.line = this.line.filter((s) => !s.lives); for (const s of [...this.byId.values()]) if (s.lives && !named.has(s)) this.drop(s) }

  private take(s: Still) {
    let p: Promise<ImageData>; try { p = s.take!() } catch (e) { s.take = undefined; report(e, 'g.picture'); return }
    // Where the card is taken away in the middle of it, the next one draws it once more.
    const done: Promise<void> = p.then((im) => { s.take = undefined; return lay(im, s.o).then((url) => { s.url = url; this.show(s) }) }, (e) => { if (s.tries++ < 3) this.line.push(s); else report(e, 'g.picture') }).finally(() => { this.due.delete(done) }); this.due.add(done)
  }
  /** Puts it wherever its place is held. One that is taken again takes the place of the one before. */
  private show(s: Still) { if (s.hold.startsWith('data:image/svg')) for (const e of document.querySelectorAll(HELD)) this.put(e); else for (const im of document.images) if (im.src === s.hold) im.src = s.url }
  private put(e: Element) { for (const k of ['src', 'style']) { const v = e.getAttribute(k), now = v?.replace(PLACE, (all, id) => { const s = this.byId.get(id); if (s) this.keep(s); return s?.url || all }); if (now !== undefined && now !== v) e.setAttribute(k, now!) } }
  /** A game keeps the address, and writes it into its cards much later. */
  private look() {
    if (this.watch) return; const mend = (e: Element) => { if (e.nodeType !== 1) return; if (e.matches(HELD)) this.put(e); if (e.firstElementChild) for (const x of e.querySelectorAll(HELD)) this.put(x) }
    this.watch = new MutationObserver((l) => { for (const m of l) if (m.type === 'childList') m.addedNodes.forEach((n) => mend(n as Element)); else if (m.attributeName === 'src' || (m.target as HTMLElement).style.backgroundImage.includes('geco-still-')) this.put(m.target as Element) }); this.watch.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['src', 'style'] })
  }

  /** Works out who is to be seen from where, and has the shaders for that made. */
  private prepare(s: Still, of: any) {
    const { studio } = this, { g } = studio.ui, { o } = s, side = Math.min(1024, Math.ceil(Math.max(...sizeOf(o)) * 1.5)), ready = () => { s.ready = true }
    if (studio.grown(of)) { // A creature is grown on a stage of its own, and knows best how it stands.
      if (typeof of === 'object' && !(of instanceof Entity)) check(of, 'CreatureLookOptions', 'g.picture'); const { body, fur } = g.herd.booth
      s.take = () => studio.lit('#000000', (cam) => g.herd.photo(of, { view: o.view === 'face' ? 'face' : 'body', expression: o.feel ?? 'happy', turn: o.turn, move: o.move }, (stage, aim) => { aim(cam); studio.lights(-(o.turn ?? 0.42)); return studio.snap(stage, side, true) })); if (!this.patient) void Promise.all([studio.ahead([body, fur]), g.herd.grow(of)]).finally(ready); return
    }
    const copy = of instanceof Entity ? of._alone() /* drawn together with others like it: nothing of it stands in the scene by itself */ : undefined, who = of instanceof Entity && !copy ? of as any : null, made = who ? null : copy ? { root: copy } as Model : studio.build(of, 'g.picture', o.feel), root: Object3D = who ? who._ob : made?.root ?? fail('g.picture() got something that is no model.', 'Give it a g.model(…), an entity, the name of a library model or a creature in quotes, or a function that gives a three.js object: g.picture(() => mesh).')
    if (made && o.move) { const rig = typeof of === 'string' ? g.assets.meta('model', of)?.rig : undefined, clip = rig && g.assets.clip(`${rig}/${o.move}`); if (!clip) fail(`g.picture(${typeof of === 'string' ? `'${of}'` : '…'}): there is no move '${o.move}' for it.`, `Look for one with: ./geco find move ${o.move}`); made.mixer?.stopAllAction(); const mixer = made.mixer = new AnimationMixer(root); mixer.clipAction(clip).play(); mixer.update(clip.duration * 0.4); Sway.of(root)?.settle(); studio.faced(root, g.assets.meta('model', of) ?? {}, o.feel) }
    s.take = () => { const back = who && o.move ? studio.catch(who, o.move) : undefined; try { return studio.lit('#000000', (cam) => { this.aim(cam, root, o, !!who, !!who || !!made!.mixer); return studio.snap([root], side, !!who, o.shadow ? _box : undefined) }) } finally { back?.() } }
    if (!this.patient) void studio.ahead([root]).finally(ready)
  }
  /** Puts the camera where all of it is in the picture, and as large as it goes. */
  private aim(cam: PerspectiveCamera, root: Object3D, o: PictureOptions, placed: boolean, lives: boolean) {
    if (!placed) { root.rotation.set(0, 0, 0); root.updateMatrixWorld(true) } if (o.view === 'face' && this.studio.near(root)) return
    const b = _box.makeEmpty(); root.updateWorldMatrix(true, true)
    root.traverse((x) => { const m = x as SkinnedMesh; if (!(m as any).isMesh || !m.visible || /_lod\d$/.test(m.name) || !m.geometry) return; if (m.isSkinnedMesh) m.computeBoundingBox(); else if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); const c = _part.copy(m.isSkinnedMesh ? m.boundingBox! : m.geometry.boundingBox!); if (!c.isEmpty()) b.union(c.applyMatrix4(m.matrixWorld)) }); if (b.isEmpty()) b.setFromCenterAndSize(_v.set(0, 0, 0), new Vector3(1, 1, 1))
    const z = b.getSize(new Vector3()), mid = b.getCenter(new Vector3()), across = Math.max(z.x, z.z), f = _v.setFromMatrixColumn(root.matrixWorld, 2), yaw = (placed ? Math.atan2(f.x, f.z) : 0) + (o.turn ?? 0.5), tilt = o.tilt ?? (z.y < across * 0.3 ? 0.7 : 0.25), lean = o.lean ?? (!lives && z.y > across * 3 ? 0.7 : 0), far = z.length() * 2, c = Math.cos(tilt)
    cam.position.set(mid.x + Math.sin(yaw) * c * far, mid.y + Math.sin(tilt) * far, mid.z + Math.cos(yaw) * c * far); cam.up.set(0, 1, 0); if (Math.abs(tilt) > 1.5) cam.up.set(-Math.sin(yaw), 0, -Math.cos(yaw)); cam.lookAt(mid); cam.rotateZ(lean); cam.near = far * 0.05; cam.far = far * 3; cam.updateMatrixWorld(true)
    let wide = 0; const inv = cam.matrixWorld.clone().invert(); for (let i = 0; i < 8; i++) { const p = _v.set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).applyMatrix4(inv); wide = Math.max(wide, Math.abs(p.x / p.z), Math.abs(p.y / p.z)) }
    cam.fov = Math.min(120, Math.atan(wide * 1.03) * 360 / Math.PI); cam.aspect = 1; cam.updateProjectionMatrix(); this.studio.lights(yaw)
  }
}
