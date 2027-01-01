import { AnimationClip, DataTexture, LinearSRGBColorSpace, Object3D, RepeatWrapping, type SkinnedMesh, SRGBColorSpace, Texture } from 'three'
import type { Gpu } from '../gpu/gpu'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js'
import { MeshoptDecoder } from 'meshoptimizer/decoder'
import { library } from '../char/motion/clips'
import type { Game } from '../game'
import { aside, helped, here, unpacked } from './aside'
import { closest, fail } from './errors'
import type { First } from './first'
import { loading } from './loading'
import { type Picture, Pictures, plainTexture } from './pictures'
import { blobOf, type Packed, unbase64 } from './unpack'

/** Kinds of library assets. Names are unique within a kind. */
export type AssetKind = 'model' | 'clip' | 'texture' | 'material' | 'hdri' | 'sfx' | 'music' | 'ambience' | 'voice' | 'font' | 'icon' | 'flipbook' | 'data'
/** What the catalogue says about an asset. Fields that do not apply are left out. */
export interface AssetMeta {
  /** File inside assets/, or inside the game's own assets folder. */ f?: string
  /** File type: glb, webp, mp3, woff2, json, svg… */ t?: string
  /** A picture: pixels across and down. */ px?: [number, number]
  /** Bytes. */ b?: number
  /** Words to search by. */ tags?: string
  /** Pack it came from, for the credits. */ src?: string
  /** Other assets it needs, as "kind:name". */ needs?: string[]
  // models
  /** Metres: width, height, depth. */ size?: [number, number, number]
  tris?: number
  /** Best collision shape. */ col?: string
  /** Convex pieces that a building is solid by, instead: Piece in physics/physics.ts. */ solid?: number[][]
  /** 'character' has the shared human skeleton and all shared moves, 'creature' has moves of its own. */ type?: 'prop' | 'character' | 'creature' | 'vehicle' | 'weapon' | 'tile'
  /** Skeleton family; decides which shared clips fit. */ rig?: string
  /** Metres a second at which somebody walks who is told no speed. */ walk?: number
  /** Metres that his belly or chest is further ahead of him than people usually have it, and how long his arms are in his heights if not as theirs, .365. */ stout?: number; arm?: number
  /** Moves the model carries itself. */ clips?: string[]
  /** Named parts that can be moved or hidden. */ parts?: string[]
  style?: string
  // clips, sound
  /** Seconds. */ dur?: number
  loop?: boolean
  bpm?: number
  mood?: string
  [k: string]: any
}
export interface ModelData { name: string; root: Object3D; clips: AnimationClip[]; meta: AssetMeta; /** Its shape may still be in the making, beside the game: finishes it now, for whoever has to read it. */ whole?(): void; /** Points on its outside until then, for whoever measures it. */ outline?: Object3D }

/** Has every copy of a model with a skeleton get bones of its own: three.js would leave it on those of the first one, and it would be drawn where that stands. */
function limber(root: Object3D): Object3D {
  let bones = false; root.traverse((o) => { if ((o as SkinnedMesh).isSkinnedMesh) bones = true }); if (!bones) return root
  const plain = root.clone; root.clone = function (this: Object3D, deep?: boolean) { return deep === true ? cloneSkinned(this) /* which asks for a plain one itself, and says nothing */ : plain.call(this, deep) } as Object3D['clone']; return root
}
const te = new TextDecoder()
/** Is all of an element here? Then the next part of the file stands behind it. What else may be there by then, a game has hung into the page. */
const ended = (el: Element) => { for (let e = el.nextElementSibling as HTMLScriptElement | null; e; e = e.nextElementSibling as HTMLScriptElement | null) if (e.tagName === 'TEMPLATE' ? 'asset' in e.dataset || 'piece' in e.dataset : e.tagName === 'SCRIPT' && e.text.startsWith('__gecoLoad.got(')) return true; return false }
/** The elements that carry a part: a long one is cut into pieces, with small scripts between them. Nothing if some are still to come. */
function pieces(el: HTMLTemplateElement, whole: boolean): HTMLTemplateElement[] | undefined {
  const all = [el]; let n = Number(el.dataset.more ?? 0), e: Element | null = el; while (n > 0 && (e = e.nextElementSibling)) if (e.tagName === 'TEMPLATE' && 'piece' in (e as HTMLElement).dataset) { all.push(e as HTMLTemplateElement); n-- }
  return n || !whole && !ended(all[all.length - 1]) ? undefined : all
}
async function inflate(b: Uint8Array): Promise<Uint8Array> {
  // Hundreds of small files: opening a stream for each costs more than unpacking it here.
  if (b.length > 48e3 && typeof DecompressionStream === 'function') return new Uint8Array(await new Response(new Blob([b as any]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
  const { gunzipSync } = await import('fflate'); return gunzipSync(b)
}

const PICTURE: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg' }
/** What only the engine reads: the build does not list it. */
const INNER = ['data:rapier', 'data:wgsl', 'data:thread']
/** The program of the first page knows how much of the file is here. */
const page = (): First | undefined => (globalThis as any).__gecoLoad

/**
 * Everything packed inside the HTML file. All models and textures are decoded before the first scene, so using them never waits.
 * The file itself may still be on its way: whatever is here already is unpacked, and sounds, which come last, may arrive while the game is running.
 */
export class Assets {
  readonly manifest: Record<string, AssetMeta>
  private models = new Map<string, ModelData>()
  private textures = new Map<string, Picture>(); /** @internal */ pictures!: Pictures; private painting: Promise<unknown> = Promise.resolve()
  private clips = new Map<string, AnimationClip>()
  private raw = new Map<string, Promise<Uint8Array>>(); private here = new Map<string, HTMLTemplateElement[]>(); private awaited = new Map<string, ((all?: HTMLTemplateElement[]) => void)[]>(); private open = 0
  /** What the game has asked for so far, as 'kind:name': the tools tell from it what is packed for nothing. */ readonly used = new Set<string>()
  /** Called with 0..1 while loading. */
  onProgress: (p: number) => void = (p) => loading.unpacked(p)
  constructor(readonly g: Game) {
    const el = document.getElementById('geco-manifest')
    this.manifest = el ? JSON.parse(el.textContent || '{}') : {}; this.arrive(); const p = page(); if (p) p.told = () => this.arrive()
  }
  /** Looks for what has come since the last time. */
  private arrive() {
    const whole = this.whole; for (const el of document.querySelectorAll<HTMLTemplateElement>('template[data-asset]')) if (!this.here.has(el.dataset.asset!)) { const all = pieces(el, whole); if (all) this.here.set(el.dataset.asset!, all) }
    for (const [key, list] of [...this.awaited]) { const all = this.here.get(key); if (all || whole) { this.awaited.delete(key); for (const f of list) f(all) } }
  }
  /** Is all of the file here? */ get whole() { return page()?.whole ?? true }
  /** @internal */ async all() { while (!this.whole) await new Promise((r) => setTimeout(r, 4)) }
  /** Is something being unpacked just now? */ get busy() { return this.open > 0 || !!this.pictures?.working }
  has(kind: AssetKind, name: string) { return `${kind}:${name}` in this.manifest }
  meta(kind: AssetKind, name: string): AssetMeta | undefined { return this.manifest[`${kind}:${name}`] }
  /** Names of every asset of a kind in this file. */
  names(kind: AssetKind): string[] { const p = kind + ':'; return Object.keys(this.manifest).filter((k) => k.startsWith(p)).map((k) => k.slice(p.length)) }
  /** The elements that carry an asset, as soon as they are here, or nothing if the file has come to its end without them. */
  private tags(key: string): Promise<HTMLTemplateElement[] | undefined> { const all = this.here.get(key); return all || this.whole ? Promise.resolve(all) : new Promise((r) => { const l = this.awaited.get(key); if (l) l.push(r); else this.awaited.set(key, [r]) }) }
  /** The bytes of an asset, unpacked. */
  bytes(kind: AssetKind, name: string): Promise<Uint8Array> {
    const key = `${kind}:${name}`, t = kind === 'texture' && this.textures.get(name); if (t) return t.file().then(async (b) => new Uint8Array(await b.arrayBuffer()))
    if (kind !== 'sfx') this.used.add(key) // sounds are made ready ahead: the mixer says which it plays
    let p = this.raw.get(key); if (!p) { p = this.take(kind, name, kind !== 'model' && kind !== 'clip'); if (kind !== 'model' && kind !== 'clip') this.raw.set(key, p) } return p
  }
  /** @internal Nobody needs this one on this machine: its text goes as soon as it is here. */
  async skip(key: string) { for (const el of await this.tags(key) ?? []) el.remove(); this.here.delete(key) }
  /** The text of an asset in the page, and whether it is packed once more. once: it need not stay there. */
  private async text(kind: AssetKind, name: string, once: boolean): Promise<[text: string, z: boolean]> {
    const key = `${kind}:${name}`, all = key in this.manifest || INNER.includes(key) ? await this.tags(key) : undefined; if (!all) throw this.missing(kind, name)
    const text = all.length > 1 ? all.map((el) => el.content.textContent).join('') : all[0].content.textContent!; if (once) { for (const el of all) el.remove(); this.here.delete(key) } return [text, all[0].hasAttribute('data-z')]
  }
  /** Reads an asset out of the page. */
  private async take(kind: AssetKind, name: string, once: boolean): Promise<Uint8Array> {
    const [text, z] = await this.text(kind, name, once); this.open++
    try {
      if (z && text.length > 2e5 && name !== 'thread' && helped('bytes') === 'soon') await Promise.race([here, new Promise((r) => setTimeout(r, 150))]) // the threads are about to come, and the page has the rest of the file to read meanwhile
      const got = z && text.length > 6000 /* less is done sooner than sent */ && await new Promise<Uint8Array | undefined>((r) => { if (!aside('bytes', text, r)) r(undefined) }); if (got) return got; const b = unbase64(text); return z ? await inflate(b) : b } finally { this.open-- }
  }
  async json(kind: AssetKind, name: string) { return JSON.parse(te.decode(await this.bytes(kind, name))) }
  /** Stops with a message that says which names exist. */
  need(kind: AssetKind, name: string, where: string): AssetMeta { const m = this.meta(kind, name); if (!m) throw this.missing(kind, name, where); return m }
  /** @internal Names of what grows instead of lying in the library: plants and rocks of g.scatter. */ grown?: object
  missing(kind: AssetKind, name: string, where = ''): Error {
    const at = where ? `${where}: ` : '', all: Record<string, string[]> | undefined = this.g.tool.catalog
    try {
      if (typeof name !== 'string') fail(`${at}a ${kind} is meant by its name here, not ${name ? `this ${(name as object).constructor?.name ?? typeof name}` : name}.`, kind === 'model' ? "Such as 'barrel'. What g.model made is placed with put({ pos }), and copy() gives it as a three.js object." : `Search with: ./geco find ${kind}`)
      if (all?.[kind]?.includes(name)) fail(`${at}${kind} "${name}" is in the library but not in this build: the build did not see that your code uses it. Names put together while running are not seen.`, `Add it to your game: game({ assets: ['${name}'], … }).`)
      if (kind === 'model' && this.grown && Object.hasOwn(this.grown, name)) fail(`${at}there is no model called "${name}": that one grows.`, `Let it grow: g.scatter('${name}', { count: 1, from: [x, z], r: 1 }).`)
      const near = closest(name, all?.[kind] ?? this.names(kind), 5)
      fail(`${at}there is no ${kind} called "${name}".`, `${near.length ? `Did you mean ${near.map((n) => `"${n}"`).join(', ')}? ` : ''}Search with: ./geco find ${name.replace(/[_\d]+/g, ' ').trim() || kind}`)
    } catch (e) { return e as Error }
    return new Error()
  }

  /** @internal decodes everything that must be ready before play */
  async load() {
    await MeshoptDecoder.ready
    const keys = Object.keys(this.manifest)
    const tex = keys.filter((k) => k.startsWith('texture:')), glb = keys.filter((k) => k.startsWith('model:') || k.startsWith('clip:')), fonts = keys.filter((k) => k.startsWith('font:'))
    const total = tex.length + glb.length + fonts.length || 1; let n = 0
    const step = () => this.onProgress(++n / total)
    const face = async (k: string) => {
      const name = k.slice(5), m = this.manifest[k]
      try { const face = new FontFace(m.family ?? name, await this.bytes('font', name) as any, { weight: m.weight ?? '400', style: m.italic ? 'italic' : 'normal' }); await face.load(); (document as any).fonts.add(face); if (name === lead) loading.font(m.family ?? name) } catch { /* the fallback font is used */ }
      step()
    }, lead = document.getElementById('geco-load')?.dataset.font, first = fonts.filter((k) => k.slice(5) === lead)
    await Promise.all(first.map(face)) // the loading screen wears it
    // The browser keeps the packed pictures for us, outside of the page's memory.
    this.pictures = new Pictures(this.manifest, this.g.tool.quality ?? this.g.save?.$quality)
    this.textures = this.pictures.plan(tex.map((k) => k.slice(8)), (name) => this.packed('texture', name))
    this.painting = this.pictures.openAll(step); this.painting.catch(() => {}) // painted() says it
    const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder as any)
    this.clips = library; for (const k of keys) if (k.startsWith('data:clips/')) Object.assign(this.manifest, library.open(await this.bytes('data', k.slice(5)))) // those of people come in one piece
    const model = async (k: string) => {
      const [kind, name] = [k.slice(0, k.indexOf(':')) as AssetKind, k.slice(k.indexOf(':') + 1)], bytes = await this.take(kind, name, false)
      const gltf = await loader.parseAsync((bytes.byteLength === bytes.buffer.byteLength ? bytes.buffer : bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)) as ArrayBuffer, '')
      if (kind === 'clip') { const c = gltf.animations[0]; if (c) { c.name = name; this.clips.set(name, c) } }
      else this.models.set(name, { name, root: limber(gltf.scene), clips: gltf.animations, meta: this.manifest[k] })
      step()
    }
    // One after the other until the threads beside the page are there, which unpack the rest while the page reads what is unpacked.
    const lane = async () => { for (let k; k = glb.shift();) await model(k) }, lanes = (n: number) => Promise.all(Array.from({ length: n }, lane)); let more: Promise<unknown> | undefined
    if (helped('bytes') === 'soon') { void here.then(() => { more = lanes(8); more.catch(() => {}) }); await Promise.all([...fonts.filter((k) => !first.includes(k)).map(face), lanes(2)]); await more } else await Promise.all([...fonts.filter((k) => !first.includes(k)).map(face), lanes(8)])
  }
  /** @internal The parts of the engine are there, and the game begins: the pictures of all models have been laid out for them, which is no use yet. */
  begin() { for (const m of this.models.values()) for (const k of m.meta.needs ?? []) this.used.delete(k) }
  /** @internal another graphics card: it gets all pictures once more */
  resend() { return this.pictures?.resend() }
  /** @internal waits for the pictures and hands them to the graphics card */
  async painted(gpu?: Gpu) { await this.painting; unpacked(); if (gpu) this.pictures.use(gpu, !!this.g.tool.hold); this.onProgress(1) }
  private async packed(kind: AssetKind, name: string): Promise<Packed> { return { text: (await this.text(kind, name, kind === 'texture'))[0], type: PICTURE[this.manifest[`${kind}:${name}`].t!] ?? 'image/webp' } }
  /** Decodes a picture that is not a texture of the library, such as a flip book. */
  async decodeTexture(kind: AssetKind, name: string): Promise<Texture> { const m = this.need(kind, name, 'texture'); this.used.add(`${kind}:${name}`); return plainTexture(blobOf(await this.packed(kind, name)), name, m) }
  /** Draws a library picture on a canvas of the interface, at most so many pixels wide: blurred at once, sharp when the promise resolves. */
  paint(name: string, to: HTMLCanvasElement, most = 512, where = 'image'): Promise<void> { return this.pictures.paint(this.texture(name, where), to, most) }
  private coming = new Set<Promise<unknown>>()
  /** @internal Something that the graphics card hands over a moment later, such as a map. A player sees it then; tools wait for it before they take a picture. */ expect(p: Promise<unknown>) { const w = p.catch(() => {}).finally(() => { this.coming.delete(w) }); this.coming.add(w) }
  /** @internal What looks good enough while one goes on, and is finished before a tool takes a picture of it: by whom, and how. */ readonly rough = new Map<object, () => unknown>()
  /** @internal resolves when no picture is being unpacked or handed over */ async settled() { await this.pictures.settled(); while (this.coming.size || this.rough.size) { for (const [who, finish] of this.rough) { this.rough.delete(who); await finish() } await Promise.all(this.coming) } }
  /** A picture of the library. Its pixels live on the graphics card; `image` is a tiny copy. */
  texture(name: string, where = 'texture'): Picture { const t = this.textures.get(name); if (!t) throw this.missing('texture', name, where); this.used.add(`texture:${name}`); this.pictures.want(t); return t }
  model(name: string, where = 'model'): ModelData { const m = this.models.get(name); if (!m) throw this.missing('model', name, where); const key = `model:${name}`; if (!this.used.has(key)) { this.used.add(key); for (const k of m.meta.needs ?? []) { const t = this.textures.get(k.slice(8)); if (t) this.pictures.want(t) } } return m }
  /** A shared move for a skeleton family, stored as "rig/name". */
  clip(name: string): AnimationClip | undefined { this.used.add(`clip:${name}`); return this.clips.get(name) }
  /** @internal takes in a model that a game has made while it runs, under a name of its own: whoever asks for that gets it, like one of the library. m.name is for ever its own: when another one comes under the same name, what was worked out for this one is not true of that */
  adopt(name: string, m: ModelData) { limber(m.root); for (const n of new Set([name, m.name])) { this.models.set(n, m); this.manifest[`model:${n}`] = m.meta } }
  /** @internal lets plugins replace a model while loading, e.g. to share materials */
  eachModel(fn: (m: ModelData) => void) { for (const m of this.models.values()) fn(m) }
}
/** A 1×1 texture of one colour. */
export function solidTexture(r: number, g: number, b: number, a = 255, srgb = false) { const t = new DataTexture(new Uint8Array([r, g, b, a]), 1, 1); t.wrapS = t.wrapT = RepeatWrapping; t.colorSpace = srgb ? SRGBColorSpace : LinearSRGBColorSpace; t.needsUpdate = true; return t }
