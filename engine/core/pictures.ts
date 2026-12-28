// The pictures of the library: how large each is unpacked on this machine, so that all of them together fit into its memory, and what becomes of them once the graphics card has them.
import { LinearFilter, LinearMipmapLinearFilter, LinearSRGBColorSpace, ClampToEdgeWrapping, RGFormat, RepeatWrapping, Source, SRGBColorSpace, Texture } from 'three'
import type { Gpu } from '../gpu/gpu'
import type { AssetMeta } from './assets'
import { card } from '../gpu/card'
import { aside, helped, here, spent } from './aside'
import { machine } from './device'
import { blobOf, type Packed, PLAIN, smallOf, unpack, type Unwrapped, type Wrapped } from './unpack'

/** MB of graphics memory for all pictures of a game together, and the most pixels along the side of one. */
const ROOM: Record<string, [number, number]> = { low: [58, 512], medium: [185, 1024], high: [1100, Infinity], ultra: [2200, Infinity] }
/** Relief and shine show less of their pixels than colour does; and what each is never made smaller than. */
const SHARE = { colour: [1, 128], relief: [0.75, 96], shine: [0.5, 64] } as const
/** Sizes a picture is made smaller to: the browser does these well. */
const STEPS = [1, 0.75, 0.5, 0.375, 0.25, 0.1875, 0.125, 0.09375, 0.0625]
/** So many are unpacked at a time; and so many by the page itself, if threads are about to take that off it. */ const LANES = 24, FIRST = 8
const kindOf = (name: string): keyof typeof SHARE => /(_n|\/normal)$/.test(name) ? 'relief' : /(_orm|_pack|\/orm)$/.test(name) ? 'shine' : 'colour'

/**
 * A picture of the library. Its pixels are given back as soon as the graphics card has them: `image` is then a tiny copy, good enough to ask for a colour.
 * Whoever needs all of them again, such as a copy with other settings, gets them from the file a moment later.
 */
export class Picture extends Texture {
  /** Pixels as it is drawn. */ wide = 0; high = 0; /** @internal */ k = 1; /** @internal As the browser keeps it, outside of the page's memory, once somebody has asked for it. */ blob?: Promise<Blob>; /** @internal */ file!: () => Promise<Blob>; /** @internal */ tiny?: ImageBitmap; /** @internal The pixels, until they are uploaded. */ full?: ImageBitmap; /** @internal */ spent = false; /** @internal */ home?: Pictures
  override set needsUpdate(v: boolean) { if (v && this.spent && this.home) void this.home.again(this); else super.needsUpdate = v }
  override clone(): this { const c = super.clone(); if (this.home) { c.home = this.home; c.k = this.k; c.wide = this.wide; c.high = this.high; c.file = this.file; c.blob = this.file(); c.tiny = this.tiny; c.source = new Source(this.tiny ?? null); if (!this.tiny) (c as any).version = 0; c.onUpdate = this.onUpdate && (() => c.spend()); c.spent = true; this.home.copies.push(new WeakRef<Picture>(c)); void this.home.again(c) } return c }
  /** @internal */ fill(b: ImageBitmap) { this.dispose(); this.full = b; this.spent = false; this.source.data = b; super.needsUpdate = true }
  /** @internal */ spend() { const b = this.full; if (!b) return; this.full = undefined; this.spent = true; if (this.tiny) this.source.data = this.tiny; spent(b) }
}

export class Pictures {
  private all: Picture[] = []; private gpu?: Gpu; private open = 0; private busy = new Set<Promise<void>>(); private ready: Picture[] = []; private readonly quality: string
  /** @internal Copies with other settings, for as long as somebody has them. */ copies: WeakRef<Picture>[] = []; /** Those that a model or a material brings go to the graphics card ahead; the others may never get there. */ private ahead = new Set<Picture>()
  private packed!: (name: string) => Promise<Packed>
  constructor(readonly manifest: Record<string, AssetMeta>, quality?: string) { this.quality = quality && quality in ROOM ? quality : machine().name }
  /** Decides how large each picture will be. Its size in the file is in the list of assets: the file itself may not be here yet. */
  plan(names: string[], packed: (name: string) => Promise<Packed>): Map<string, Picture> {
    this.packed = packed
    const { packs } = card(), [most, wide] = ROOM[this.quality], side = wide * (packs ? 2 : 1) /* four pixels in the room of one */, room = Math.min(most, ROOM[machine().name][0] * 2) * 2 ** 20, metres = new Map<string, number>() // a phone set to 'high' is still a phone
    // One picture covers so many metres of the things that wear it. People look closest at faces and at what they hold in their hands.
    for (const [key, m] of Object.entries(this.manifest)) {
      if (!m.needs) continue; const [w, h, d] = m.size ?? [0, 0, 0], at = key.startsWith('material:') ? m.tile ?? 2 : Math.sqrt(2 * (w * h + w * d + h * d)) * (m.type === 'character' || m.type === 'creature' ? 2.5 : /hands/.test(key) ? 4 : 1)
      if (at) for (const n of m.needs) if (n.startsWith('texture:')) metres.set(n.slice(8), Math.hypot(at, metres.get(n.slice(8)) ?? 0)) // the parts of a kit share a sheet: each wears a piece of it
    }
    const list = names.map((name) => {
      const p = new Picture(null as any), m = this.manifest[`texture:${name}`], [w, h] = m.px ?? [0, 0], kind = kindOf(name), at = metres.get(name), full = Math.sqrt(w * h), sky = w === h * 2 && w >= 2048 /* it fills the whole view */
      p.name = name; p.home = this; p.file = () => p.blob ??= packed(name).then(blobOf); p.flipY = false; p.colorSpace = m.linear ? LinearSRGBColorSpace : SRGBColorSpace; p.wrapS = p.wrapT = m.clamp ? ClampToEdgeWrapping : RepeatWrapping
      p.magFilter = LinearFilter; p.minFilter = LinearMipmapLinearFilter; p.generateMipmaps = true; p.anisotropy = m.aniso ?? 4; p.onUpdate = () => p.spend()
      if (kind === 'relief' && at && m.linear) p.format = RGFormat // the third number of a normal follows from the other two
      if (at) this.ahead.add(p)
      return { p, w, h, full, cap: Math.min(1, side * (sky ? 4 : 1) / (full || 1)), at: at ? Math.sqrt(at) * SHARE[kind][0] : 0, least: SHARE[kind][1], bytes: w * h * (packs ? 1 : p.format === RGFormat ? 2 : 4) * 4 / 3 }
    })
    const fit = (fine: number) => { let n = 0; for (const x of list) { const k = x.at ? Math.min(x.cap, Math.max(x.least, fine * x.at) / x.full) : x.cap; x.p.k = k >= 1 || !x.full ? 1 : STEPS.find((s) => s <= k * 1.01) ?? k; n += x.bytes * x.p.k ** 2 } return n }
    // As many pixels to the metre as there is room for.
    let lo = 0, hi = 2 ** 14; if (fit(hi) > room) { for (let i = 0; i < 24; i++) { const mid = (lo + hi) / 2; if (fit(mid) > room) hi = mid; else lo = mid } fit(lo) }
    for (const { p, w, h } of list) { p.wide = Math.round(w * p.k) || 1024; p.high = Math.round(h * p.k) || 1024 }
    this.all = list.map((x) => x.p); return new Map(this.all.map((p) => [p.name, p]))
  }
  /** Unpacks all of them: the first here, and as soon as the threads are there the others beside the page, which has models to unpack meanwhile. */
  async openAll(each: () => void) {
    const list = [...this.all], lane = async () => { for (let p: Picture | undefined; p = list.shift();) { await this.load(p); each() } }, lanes = (n: number) => Promise.all(Array.from({ length: n }, lane)), soon = helped('picture') === 'soon'
    let more: Promise<unknown> | undefined; if (soon) void here.then(() => { more = lanes(LANES); more.catch(() => {}) }); await lanes(soon ? FIRST : LANES); await more
  }
  /** Has a thread unpack it, if one is there. A level wears hundreds of pictures, and each would hold up the page for a millisecond or two. Nothing: it has to be done here. */
  private async apart(p: Picture): Promise<Unwrapped | undefined> {
    if (helped('picture') !== true) return
    const ask = (from: Packed) => new Promise<Unwrapped | undefined>((r) => { if (!aside('picture', { ...from, w: p.wide / p.k, h: p.high / p.k, k: p.k, small: !p.tiny } satisfies Wrapped, r)) r(undefined) }); if (p.blob) return ask({ blob: await p.blob })
    const all = this.packed(p.name).then(async (from) => { const got = await ask(from); return { got, blob: got?.blob ?? blobOf(from) } }); p.blob = all.then((x) => x.blob); p.blob.catch(() => {}); return (await all).got
  }
  /** Unpacks a picture. */
  async load(p: Picture) {
    this.open++
    try {
      const got = await this.apart(p), b = got?.full ?? await unpack(await p.file(), p.wide / p.k, p.high / p.k, p.k)
      if (!p.tiny) try { p.tiny = got?.small ?? await smallOf(b) } catch { p.home = undefined; p.onUpdate = null /* this browser cannot: it keeps the big one */ }
      p.wide = b.width; p.high = b.height; p.fill(b); this.ready.push(p)
    } finally { if (!--this.open && this.eager) this.more(Infinity) }
  }
  /** Once more from the file. What is drawn meanwhile shows the tiny copy, or what the graphics card still has. */
  again(p: Picture) { return this.track(this.load(p)) }
  /** All that the graphics card had, for another one. */
  resend(): Promise<unknown> { this.copies = this.copies.filter((x) => x.deref()); return Promise.all([...this.all, ...this.copies.flatMap((x) => x.deref() ?? [])].filter((p) => p.spent).map((p) => this.again(p))) }
  private track(p: Promise<void>): Promise<void> { const w = p.catch(() => {}).finally(() => { this.busy.delete(w) }); this.busy.add(w); return w }
  /** Is one being unpacked? */ get working() { return this.open > 0 || this.busy.size > 0 }
  /** Resolves when nothing is being unpacked. */ async settled() { while (this.busy.size) await Promise.all(this.busy) }
  /** Somebody will draw this one: it goes to the graphics card at once, which takes it while the page builds the scene. Never while one is being unpacked: a graphics driver (NVIDIA, Linux) crashed now and then when the two went on side by side. */
  want(p: Picture) { if (!this.gpu || this.open || !p.full || !this.ahead.has(p)) return 0; this.gpu.pictures.use(p); return p.wide * p.high }
  /** Hands over those that nobody has asked for yet, a little with every picture: the first would wait behind them, and a game with many levels shows a tenth of what it has. */
  more(most = 2 ** 20) { if (this.gpu && !this.open) for (let n = 0, p: Picture | undefined; n < most && (p = this.ready.shift());) n += this.want(p) }
  /** From now on they can be handed over. all: at once, as in tools, which take one picture and are gone. If there are few of them they go at once as well: the card is through with them before the first scene is built. */
  use(gpu: Gpu, all: boolean) { this.gpu = gpu; this.eager = all; let n = 0; for (const p of this.ahead) n += p.wide * p.high; if (all || n < 2 ** (card().phone ? 24 : 26)) this.more(Infinity) }
  private eager = false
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
