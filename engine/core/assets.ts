import { AnimationClip, DataTexture, LinearSRGBColorSpace, Object3D, RepeatWrapping, SRGBColorSpace, Texture, type WebGLRenderer } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'meshoptimizer/decoder'
import { library } from '../char/motion/clips'
import type { Game } from '../game'
import { closest, fail } from './errors'
import { loading } from './loading'
import { type Picture, Pictures, plainTexture } from './pictures'

/** Kinds of library assets. Names are unique within a kind. */
export type AssetKind = 'model' | 'clip' | 'texture' | 'material' | 'hdri' | 'sfx' | 'music' | 'ambience' | 'voice' | 'font' | 'icon' | 'flipbook' | 'data'
/** What the catalogue says about an asset. Fields that do not apply are left out. */
export interface AssetMeta {
  /** File inside assets/, or inside the game's own assets folder. */ f?: string
  /** File type: glb, webp, mp3, woff2, json, svg… */ t?: string
  /** Bytes. */ b?: number
  /** Words to search by. */ tags?: string
  /** Pack it came from, for the credits. */ src?: string
  /** Other assets it needs, as "kind:name". */ needs?: string[]
  // models
  /** Metres: width, height, depth. */ size?: [number, number, number]
  tris?: number
  /** Best collision shape. */ col?: string
  /** 'character' has the shared human skeleton and all shared moves, 'creature' has moves of its own. */ type?: 'prop' | 'character' | 'creature' | 'vehicle' | 'weapon' | 'tile'
  /** Skeleton family; decides which shared clips fit. */ rig?: string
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
export interface ModelData { name: string; root: Object3D; clips: AnimationClip[]; meta: AssetMeta }

const te = new TextDecoder()
function unbase64(s: string): Uint8Array {
  const f = (Uint8Array as any).fromBase64; if (f) return f.call(Uint8Array, s)
  const bin = atob(s), out = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i); return out
}
async function inflate(b: Uint8Array): Promise<Uint8Array> {
  // Hundreds of small files: opening a stream for each costs more than unpacking it here.
  if (b.length > 48e3 && typeof DecompressionStream === 'function') return new Uint8Array(await new Response(new Blob([b as any]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
  const { gunzipSync } = await import('fflate'); return gunzipSync(b)
}

const PICTURE: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg' }

/** Everything packed inside the HTML file. All models and textures are decoded before the first scene, so using them never waits. */
export class Assets {
  readonly manifest: Record<string, AssetMeta>
  private models = new Map<string, ModelData>()
  private textures = new Map<string, Picture>(); private pictures!: Pictures; private painting: Promise<unknown> = Promise.resolve()
  private clips = new Map<string, AnimationClip>()
  private raw = new Map<string, Promise<Uint8Array>>(); private packed?: Map<string, HTMLElement>
  /** Called with 0..1 while loading. */
  onProgress: (p: number) => void = (p) => loading.unpacked(p)
  constructor(readonly g: Game) {
    const el = document.getElementById('geco-manifest')
    this.manifest = el ? JSON.parse(el.textContent || '{}') : {}
  }
  has(kind: AssetKind, name: string) { return `${kind}:${name}` in this.manifest }
  meta(kind: AssetKind, name: string): AssetMeta | undefined { return this.manifest[`${kind}:${name}`] }
  /** Names of every asset of a kind in this file. */
  names(kind: AssetKind): string[] { const p = kind + ':'; return Object.keys(this.manifest).filter((k) => k.startsWith(p)).map((k) => k.slice(p.length)) }
  private tag(key: string) { return (this.packed ??= new Map([...document.querySelectorAll<HTMLElement>('script[data-asset]')].map((x) => [x.dataset.asset!, x]))).get(key) }
  /** The bytes of an asset, unpacked. */
  bytes(kind: AssetKind, name: string): Promise<Uint8Array> {
    const key = `${kind}:${name}`, t = kind === 'texture' && this.textures.get(name); if (t) return t.file().then(async (b) => new Uint8Array(await b.arrayBuffer()))
    let p = this.raw.get(key)
    if (!p) {
      p = this.take(key) ?? Promise.reject(this.missing(kind, name))
      if (kind !== 'model' && kind !== 'clip') { this.raw.set(key, p); this.drop(key) }
    }
    return p
  }
  private take(key: string) { const el = this.tag(key); if (!el) return; const b = unbase64(el.textContent!.trim()); return el.hasAttribute('data-z') ? inflate(b) : Promise.resolve(b) }
  /** The bytes are out: the page need not carry them as text as well. */
  private drop(key: string) { this.tag(key)?.remove(); this.packed!.delete(key) }
  async json(kind: AssetKind, name: string) { return JSON.parse(te.decode(await this.bytes(kind, name))) }
  /** Stops with a message that says which names exist. */
  need(kind: AssetKind, name: string, where: string): AssetMeta { const m = this.meta(kind, name); if (!m) throw this.missing(kind, name, where); return m }
  missing(kind: AssetKind, name: string, where = ''): Error {
    const at = where ? `${where}: ` : '', all: Record<string, string[]> | undefined = this.g.tool.catalog
    try {
      if (all?.[kind]?.includes(name)) fail(`${at}${kind} "${name}" is in the library but not in this build: the build did not see that your code uses it. Names put together while running are not seen.`, `Add it to your game: game({ assets: ['${name}'], … }).`)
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
    this.textures = this.pictures.plan(tex.map((k) => k.slice(8)), (name) => unbase64(this.tag(`texture:${name}`)?.textContent!.slice(0, 64) ?? ''), (name) => this.blob('texture', name))
    this.painting = Promise.all([...this.textures.values()].map((p) => this.pictures.load(p).then(step))); this.painting.catch(() => {}) // painted() says it
    const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder as any)
    this.clips = library; for (const k of keys) if (k.startsWith('data:clips/')) Object.assign(this.manifest, library.open(await this.bytes('data', k.slice(5)))) // those of people come in one piece
    await Promise.all([...fonts.filter((k) => !first.includes(k)).map(face), ...glb.map(async (k) => {
      const [kind, name] = [k.slice(0, k.indexOf(':')) as AssetKind, k.slice(k.indexOf(':') + 1)], bytes = await this.bytes(kind, name)
      const gltf = await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer, '')
      if (kind === 'clip') { const c = gltf.animations[0]; if (c) { c.name = name; this.clips.set(name, c) } }
      else this.models.set(name, { name, root: gltf.scene, clips: gltf.animations, meta: this.manifest[k] })
      step()
    })])
  }
  /** @internal waits for the pictures and hands them to the graphics card */
  async painted(gl?: WebGLRenderer) { await this.painting; if (gl) this.pictures.use(gl); this.onProgress(1) }
  private async blob(kind: AssetKind, name: string) { const key = `${kind}:${name}`, b = new Blob([await (this.take(key) ?? Promise.reject(this.missing(kind, name))) as any], { type: PICTURE[this.manifest[key].t!] ?? 'image/webp' }); if (kind === 'texture') this.drop(key); return b }
  /** Decodes a picture that is not a texture of the library, such as a flip book. */
  async decodeTexture(kind: AssetKind, name: string): Promise<Texture> { const m = this.need(kind, name, 'texture'); return plainTexture(await this.blob(kind, name), name, m) }
  /** Draws a library picture on a canvas of the interface, at most so many pixels wide: blurred at once, sharp when the promise resolves. */
  paint(name: string, to: HTMLCanvasElement, most = 512, where = 'image'): Promise<void> { return this.pictures.paint(this.texture(name, where), to, most) }
  /** @internal resolves when no picture is being unpacked */ settled() { return this.pictures.settled() }
  /** A picture of the library. Its pixels live on the graphics card; `image` is a tiny copy. */
  texture(name: string, where = 'texture'): Picture { const t = this.textures.get(name); if (!t) throw this.missing('texture', name, where); return t }
  model(name: string, where = 'model'): ModelData { const m = this.models.get(name); if (!m) throw this.missing('model', name, where); return m }
  /** A shared move for a skeleton family, stored as "rig/name". */
  clip(name: string): AnimationClip | undefined { return this.clips.get(name) }
  /** @internal lets plugins replace a model while loading, e.g. to share materials */
  eachModel(fn: (m: ModelData) => void) { for (const m of this.models.values()) fn(m) }
}
/** A 1×1 texture of one colour. */
export function solidTexture(r: number, g: number, b: number, a = 255, srgb = false) { const t = new DataTexture(new Uint8Array([r, g, b, a]), 1, 1); t.wrapS = t.wrapT = RepeatWrapping; t.colorSpace = srgb ? SRGBColorSpace : LinearSRGBColorSpace; t.needsUpdate = true; return t }
