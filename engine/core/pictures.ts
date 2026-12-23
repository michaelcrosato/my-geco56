// The pictures of the library: how large each is unpacked on this machine, so that all of them together fit into its memory, and what becomes of them once the graphics card has them.
import { LinearFilter, LinearMipmapLinearFilter, LinearSRGBColorSpace, ClampToEdgeWrapping, RGFormat, RepeatWrapping, Source, SRGBColorSpace, Texture, type WebGLRenderer } from 'three'
import type { AssetMeta } from './assets'
import { machine } from './device'

/** MB of graphics memory for all pictures of a game together, and the most pixels along the side of one. */
const ROOM: Record<string, [number, number]> = { low: [58, 512], medium: [165, 1024], high: [1100, Infinity], ultra: [2200, Infinity] }
/** Relief and shine show less of their pixels than colour does; and what each is never made smaller than. */
const SHARE = { colour: [1, 128], relief: [0.75, 96], shine: [0.5, 64] } as const
/** Sizes a picture is made smaller to: the browser does these well. */
const STEPS = [1, 0.75, 0.5, 0.375, 0.25, 0.1875, 0.125, 0.09375, 0.0625], PLAIN = { imageOrientation: 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none' } as ImageBitmapOptions
const kindOf = (name: string): keyof typeof SHARE => /(_n|\/normal)$/.test(name) ? 'relief' : /(_orm|_pack|\/orm)$/.test(name) ? 'shine' : 'colour'

/** Width and height of a picture, from its first bytes. 0 where they are not so easy to find. */
function sizeOf(b: Uint8Array): [number, number] {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength), kind = b.length > 30 ? v.getUint32(12) : 0
  if (kind === 0x49484452) return [v.getUint32(16), v.getUint32(20)] // png
  if (kind === 0x56503820) return [v.getUint16(26, true) & 0x3fff, v.getUint16(28, true) & 0x3fff] // webp, three ways
  if (kind === 0x5650384c) { const n = v.getUint32(21, true); return [(n & 0x3fff) + 1, (n >> 14 & 0x3fff) + 1] }
  if (kind === 0x56503858) return [(v.getUint32(24, true) & 0xffffff) + 1, (v.getUint32(26, true) >> 8) + 1]
  return [0, 0]
}
/** Unpacks a picture, k times as large as it is in the file. The browser makes it smaller beside the game when it is told so at once. */
async function unpack(blob: Blob, w: number, h: number, k: number): Promise<ImageBitmap> {
  const less = (w: number, h: number) => ({ ...PLAIN, resizeWidth: Math.max(1, Math.round(w * k)), resizeHeight: Math.max(1, Math.round(h * k)), resizeQuality: 'medium' }) as ImageBitmapOptions, wide = Math.round(w * k)
  let bmp: ImageBitmap; try { bmp = await createImageBitmap(blob, k < 1 && w ? less(w, h) : PLAIN) } catch { bmp = await createImageBitmap(blob, PLAIN) /* this browser cannot: keep the big one */ }
  if (k < 1 && bmp.width > wide) try { const small = await createImageBitmap(bmp, less(bmp.width, bmp.height)); bmp.close(); bmp = small } catch { /* the same */ }
  return bmp
}

/**
 * A picture of the library. Its pixels are given back as soon as the graphics card has them: `image` is then a tiny copy, good enough to ask for a colour.
 * Whoever needs all of them again, a copy with other settings or a graphics card that has lost its memory, gets them from the file a moment later.
 */
export class Picture extends Texture {
  /** Pixels as it is drawn. */ wide = 0; high = 0; /** @internal */ k = 1; /** @internal */ file!: () => Promise<Blob>; /** @internal */ tiny?: ImageBitmap; /** @internal The pixels, until they are uploaded. */ full?: ImageBitmap; /** @internal */ spent = false; /** @internal */ home?: Pictures
  override set needsUpdate(v: boolean) { if (v && this.spent && this.home) void this.home.again(this); else super.needsUpdate = v }
  override clone(): this { const c = super.clone(); if (this.home) { c.home = this.home; c.k = this.k; c.wide = this.wide; c.high = this.high; c.file = this.file; c.tiny = this.tiny; c.source = new Source(this.tiny ?? null); if (!this.tiny) (c as any).version = 0; c.onUpdate = this.onUpdate; c.spent = true; void this.home.again(c) } return c }
  /** @internal */ fill(b: ImageBitmap) { this.dispose(); this.full = b; this.spent = false; this.source.data = b; super.needsUpdate = true }
  /** @internal */ spend() { const b = this.full; if (!b) return; this.full = undefined; this.spent = true; if (this.tiny) this.source.data = this.tiny; b.close() }
}

export class Pictures {
  private all: Picture[] = []; private gl?: WebGLRenderer; private open = 0; private line: (() => void)[] = []; private busy = new Set<Promise<void>>(); private ready: Picture[] = []; private readonly quality: string
  /** Those that a model or a material brings go to the graphics card ahead; the others may never get there. */ private ahead = new Set<Picture>()
  constructor(readonly manifest: Record<string, AssetMeta>, quality?: string) { this.quality = quality && quality in ROOM ? quality : machine().name }
  /** Decides how large each picture will be. first gives the first bytes of its file. */
  plan(names: string[], first: (name: string) => Uint8Array, file: (name: string) => Promise<Blob>): Map<string, Picture> {
    const [most, side] = ROOM[this.quality], room = Math.min(most, ROOM[machine().name][0] * 2) * 2 ** 20, metres = new Map<string, number>() // a phone set to 'high' is still a phone
    // One picture covers so many metres of the things that wear it. People look closest at faces and at what they hold in their hands.
    for (const [key, m] of Object.entries(this.manifest)) {
      if (!m.needs) continue; const [w, h, d] = m.size ?? [0, 0, 0], at = key.startsWith('material:') ? m.tile ?? 2 : Math.sqrt(2 * (w * h + w * d + h * d)) * (m.type === 'character' || m.type === 'creature' ? 2.5 : /hands/.test(key) ? 4 : 1)
      if (at) for (const n of m.needs) if (n.startsWith('texture:')) metres.set(n.slice(8), Math.hypot(at, metres.get(n.slice(8)) ?? 0)) // the parts of a kit share a sheet: each wears a piece of it
    }
    const list = names.map((name) => {
      const p = new Picture(null as any), m = this.manifest[`texture:${name}`], [w, h] = sizeOf(first(name)), kind = kindOf(name), at = metres.get(name), full = Math.sqrt(w * h), sky = w === h * 2 && w >= 2048 /* it fills the whole view */
      let blob: Promise<Blob> | undefined; p.name = name; p.home = this; p.file = () => blob ??= file(name); p.flipY = false; p.colorSpace = m.linear ? LinearSRGBColorSpace : SRGBColorSpace; p.wrapS = p.wrapT = m.clamp ? ClampToEdgeWrapping : RepeatWrapping
      p.magFilter = LinearFilter; p.minFilter = LinearMipmapLinearFilter; p.generateMipmaps = true; p.anisotropy = m.aniso ?? 4; p.onUpdate = () => p.spend()
      if (kind === 'relief' && at && m.linear) p.format = RGFormat // the third number of a normal follows from the other two
      if (at) this.ahead.add(p)
      return { p, w, h, full, cap: Math.min(1, side * (sky ? 4 : 1) / (full || 1)), at: at ? Math.sqrt(at) * SHARE[kind][0] : 0, least: SHARE[kind][1], bytes: w * h * (p.format === RGFormat ? 2 : 4) * 4 / 3 }
    })
    const fit = (fine: number) => { let n = 0; for (const x of list) { const k = x.at ? Math.min(x.cap, Math.max(x.least, fine * x.at) / x.full) : x.cap; x.p.k = k >= 1 || !x.full ? 1 : STEPS.find((s) => s <= k * 1.01) ?? k; n += x.bytes * x.p.k ** 2 } return n }
    // As many pixels to the metre as there is room for.
    let lo = 0, hi = 2 ** 14; if (fit(hi) > room) { for (let i = 0; i < 24; i++) { const mid = (lo + hi) / 2; if (fit(mid) > room) hi = mid; else lo = mid } fit(lo) }
    for (const { p, w, h } of list) { p.wide = Math.round(w * p.k) || 1024; p.high = Math.round(h * p.k) || 1024 }
    this.all = list.map((x) => x.p); return new Map(this.all.map((p) => [p.name, p]))
  }
  /** Unpacks a picture; a few at a time, for each takes its full size in memory while it is made smaller. */
  async load(p: Picture) {
    if (this.open > 7) await new Promise<void>((r) => this.line.push(r)); this.open++
    try {
      const b = await unpack(await p.file(), p.wide / p.k, p.high / p.k, p.k)
      if (!p.tiny) { const k = Math.min(1, 64 / Math.max(b.width, b.height)); try { p.tiny = await createImageBitmap(b, { ...PLAIN, resizeWidth: Math.max(1, Math.round(b.width * k)), resizeHeight: Math.max(1, Math.round(b.height * k)), resizeQuality: 'medium' }) } catch { p.home = undefined; p.onUpdate = null /* this browser cannot: it keeps the big one */ } }
      p.wide = b.width; p.high = b.height; p.fill(b); this.ready.push(p)
    } finally { this.open--; if (this.line.length) this.line.shift()!(); else if (!this.open) this.send() }
  }
  /** Once more from the file. What is drawn meanwhile shows the tiny copy, or what the graphics card still has. */
  again(p: Picture) { return this.track(this.load(p)) }
  private track(p: Promise<void>): Promise<void> { const w = p.catch(() => {}).finally(() => { this.busy.delete(w) }); this.busy.add(w); return w }
  /** Resolves when nothing is being unpacked. */ async settled() { while (this.busy.size) await Promise.all(this.busy) }
  /** All together, when none is being unpacked: a graphics driver (NVIDIA, Linux) crashed now and then when the two went on side by side. */
  private send() { if (this.gl) for (const p of this.ready.splice(0)) if (p.full && this.ahead.has(p)) this.gl.initTexture(p) }
  /** Hands over all that are unpacked, and from now on the others as they come. */
  use(gl: WebGLRenderer) {
    this.gl = gl; this.send()
    gl.domElement.addEventListener('webglcontextrestored', () => { for (const p of this.all) if (p.spent) void this.again(p) })
  }
  /** Draws a picture on a canvas, at most so many pixels wide: blurred at once, sharp a moment later. */
  paint(p: Picture, to: HTMLCanvasElement, most: number): Promise<void> {
    const w = Math.round(p.wide / p.k), h = Math.round(p.high / p.k), k = Math.min(1, most / w), draw = (b: ImageBitmap) => { const x = to.getContext('2d')!; x.clearRect(0, 0, to.width, to.height); x.drawImage(b, 0, 0, to.width, to.height) }
    to.width = Math.round(w * k); to.height = Math.round(h * k); if (p.tiny) draw(p.tiny)
    return this.track(p.file().then((f) => unpack(f, w, h, k)).then((b) => { draw(b); b.close() }))
  }
}
/** Unpacks a picture that the game's code reads itself, such as a flip book. */
export async function plainTexture(blob: Blob, name: string, m: AssetMeta): Promise<Texture> {
  const t = new Texture(await createImageBitmap(blob, PLAIN) as any); t.name = name; t.flipY = false; t.colorSpace = m.linear ? LinearSRGBColorSpace : SRGBColorSpace
  t.wrapS = t.wrapT = m.clamp ? ClampToEdgeWrapping : RepeatWrapping; t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = m.aniso ?? 4; t.needsUpdate = true; return t
}
