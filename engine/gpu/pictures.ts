// Pictures on the graphics card: three.js textures are sent when they are first needed and again whenever they change; render targets are made here as well.
import { ByteType, ClampToEdgeWrapping, FloatType, HalfFloatType, IntType, LinearFilter, LinearMipmapLinearFilter, LinearMipmapNearestFilter, MirroredRepeatWrapping, NearestFilter, NearestMipmapLinearFilter, NearestMipmapNearestFilter, RGBAFormat, RGBAIntegerFormat, RGFormat, RGIntegerFormat, RedFormat, RedIntegerFormat, RepeatWrapping, SRGBColorSpace, ShortType, UnsignedByteType, UnsignedIntType, UnsignedShortType, Texture, type RenderTarget } from 'three'
import { fail, warn } from '../core/errors'
import type { Kind, Packer } from './pack'

/** A picture as a shader gets it. stamp is another number whenever any of it is replaced. */
export interface Pic { tex: GPUTexture; view: GPUTextureView; sampler: GPUSampler; /** Its type in WGSL. */ type: string; sample: GPUTextureSampleType; dim: GPUTextureViewDimension; compare: boolean; /** Several samples per pixel. */ multi?: boolean; stamp: number }
interface Held extends Pic { version: number; look: number }
/** Pictures on a card that go together. */
interface Owned { own: GPUTexture[]; on: GPUDevice }
/** Something to draw on. */
export interface Canvas { w: number; h: number; colors: GPUTextureView[]; /** Several samples per pixel, resolved into colors at the end of a pass. */ fine: GPUTextureView[]; depth?: GPUTextureView; formats: GPUTextureFormat[]; depthFormat?: GPUTextureFormat; samples: number; /** Which layer of a block, where colors[0] is one. */ slice?: number; /** Only this part of it: from the left, from the top, width, height. */ rect?: [number, number, number, number] }

const HALVE_BLOCK = /* wgsl */`
@group(0) @binding(0) var big: texture_3d<f32>; @group(0) @binding(1) var soft: sampler;
struct Out { @builtin(position) at: vec4f, @location(0) uv: vec2f, @location(1) @interpolate(flat, either) z: u32 }
@vertex fn corner(@builtin(vertex_index) i: u32, @builtin(instance_index) z: u32) -> Out { let p = vec2f(f32(i32(i & 1u) * 4 - 1), f32(i32(i >> 1u) * 4 - 1)); return Out(vec4f(p, 0, 1), vec2f(p.x * 0.5 + 0.5, 0.5 - p.y * 0.5), z); }
@fragment fn paint(v: Out) -> @location(0) vec4f { return textureSampleLevel(big, soft, vec3f(v.uv, (f32(v.z) * 2.0 + 1.0) / f32(textureDimensions(big).z)), 0); }`
let stamps = 0
/** A number that nobody had before. */
export const stamp = () => ++stamps
const USAGE = () => GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.COPY_SRC | GPUTextureUsage.RENDER_ATTACHMENT
const CHANNELS: Record<number, number> = { [RedFormat]: 1, [RedIntegerFormat]: 1, [RGFormat]: 2, [RGIntegerFormat]: 2, [RGBAFormat]: 4, [RGBAIntegerFormat]: 4 }
const BYTES: Record<number, number> = { [UnsignedByteType]: 1, [ByteType]: 1, [HalfFloatType]: 2, [ShortType]: 2, [UnsignedShortType]: 2, [FloatType]: 4, [IntType]: 4, [UnsignedIntType]: 4 }
/** What a three.js texture is made of, on the card. */
export function formatOf(t: Texture): GPUTextureFormat {
  const n = CHANNELS[t.format] ?? fail(`The picture "${t.name || 'without a name'}" has a format that graphics cards do not take (three.js format ${t.format}).`, 'Use RGBAFormat, RGFormat or RedFormat, with one, two or four numbers per pixel.'), c = ['r', 'rg', '', 'rgba'][n - 1], whole = t.format === RedIntegerFormat || t.format === RGIntegerFormat || t.format === RGBAIntegerFormat
  switch (t.type) {
    case UnsignedByteType: return (whole ? `${c}8uint` : n === 4 && t.colorSpace === SRGBColorSpace ? 'rgba8unorm-srgb' : `${c}8unorm`) as GPUTextureFormat
    case ByteType: return (whole ? `${c}8sint` : `${c}8snorm`) as GPUTextureFormat
    case HalfFloatType: return `${c}16float` as GPUTextureFormat; case FloatType: return `${c}32float` as GPUTextureFormat
    case UnsignedShortType: return `${c}16uint` as GPUTextureFormat; case ShortType: return `${c}16sint` as GPUTextureFormat
    case UnsignedIntType: return `${c}32uint` as GPUTextureFormat; case IntType: return `${c}32sint` as GPUTextureFormat
  }
  return fail(`The picture "${t.name}" has a type that is not known (${t.type}).`, 'Use UnsignedByteType, HalfFloatType or FloatType.')
}
const sampleOf = (f: string, filterable: boolean): GPUTextureSampleType => /uint$/.test(f) ? 'uint' : /sint$/.test(f) ? 'sint' : /^depth/.test(f) ? 'depth' : /32float$/.test(f) && !filterable ? 'unfilterable-float' : 'float'
const typeOf = (dim: GPUTextureViewDimension, sample: GPUTextureSampleType) => { const d = { '1d': '1d', '2d': '2d', '2d-array': '2d_array', cube: 'cube', 'cube-array': 'cube_array', '3d': '3d' }[dim]; return sample === 'depth' ? `texture_depth_${d}` : `texture_${d}<${sample === 'uint' ? 'u32' : sample === 'sint' ? 'i32' : 'f32'}>` }
const WRAP: Record<number, GPUAddressMode> = { [ClampToEdgeWrapping]: 'clamp-to-edge', [MirroredRepeatWrapping]: 'mirror-repeat' }

/** Smaller and smaller copies: each pixel is the mean of four. */
const HALVE = /* wgsl */`
@group(0) @binding(0) var big: texture_2d<f32>; @group(0) @binding(1) var soft: sampler;
struct Out { @builtin(position) at: vec4f, @location(0) uv: vec2f }
@vertex fn corner(@builtin(vertex_index) i: u32) -> Out { let p = vec2f(f32(i32(i & 1u) * 4 - 1), f32(i32(i >> 1u) * 4 - 1)); return Out(vec4f(p, 0, 1), vec2f(p.x * 0.5 + 0.5, 0.5 - p.y * 0.5)); }
@fragment fn paint(v: Out) -> @location(0) vec4f { return textureSampleLevel(big, soft, v.uv, 0); }`

/** The same for all layers of a stack at once, where the card may write to it by itself: a handful of commands instead of a pass for each layer and size. */
const HALVE_STACK = (f: string) => /* wgsl */`
@group(0) @binding(0) var big: texture_2d_array<f32>; @group(0) @binding(1) var soft: sampler; @group(0) @binding(2) var small: texture_storage_2d_array<${f}, write>;
@compute @workgroup_size(8, 8) fn halve(@builtin(global_invocation_id) i: vec3u) { let s = textureDimensions(small); if (i.x < s.x && i.y < s.y) { textureStore(small, i.xy, i.z, textureSampleLevel(big, soft, (vec2f(i.xy) + 0.5) / vec2f(s), i.z, 0)); } }`

/** A picture that only the card has: something to draw on and to wear, with no pixels here. Any material can use it as a texture. */
export class Sheet extends Texture {
  /** Gone once it is disposed of: whoever still wears it then sees an empty picture. */ declare card: Pic; readonly isSheet = true; tex!: GPUTexture; /** To draw on. */ readonly faces: GPUTextureView[] = []
  /** Paints it anew: when what it shows has changed, and when the card was lost and another one took its place. */ again?: () => void; /** @internal makes the empty picture on the card */ anew!: () => void; /** @internal Somebody wants to wear it although it is gone. */ missed?: () => void
  constructor(label: string, readonly w: number, readonly h: number, /** What it is made of. */ readonly made: GPUTextureFormat, readonly samples: number, private gone: () => void) { super(); this.name = label; this.generateMipmaps = false }
  override dispose() { super.dispose(); this.gone(); this.card = undefined! }
}

export class Pictures {
  private held = new WeakMap<Texture, Held>(); private targets = new WeakMap<RenderTarget, Canvas & Owned & { key: string }>(); private samplers = new Map<string, GPUSampler>(); private halvers = new Map<string, GPURenderPipeline>(); private stackers = new Map<string, GPUComputePipeline>(); private module?: GPUShaderModule; private block?: GPUShaderModule
  private trash: { destroy(): void }[] = []; private filterable!: boolean; device!: GPUDevice; private standIn = false
  /** All sheets, in the order in which they were made. Hardly any game disposes of the sheets and targets that it makes anew in every scene: so they are held loosely, and what nobody else knows any more goes when the browser tidies up. */
  private readonly sheets = new Set<Owned & { ref: WeakRef<Sheet> }>(); private readonly orphans = new FinalizationRegistry<Owned>((x) => this.forget(x))
  /** How many pictures are on the card now, and their bytes. */ count = 0; bytes = 0; /** Makes pictures from files a quarter of their size, where the card can read them so. */ packer?: Packer
  constructor(device: GPUDevice, standIn = false) { this.start(device, standIn) }
  /** Begins on a device; again when the last one was lost. Sheets are made anew, empty; pictures of materials are sent when they are next needed. standIn: WebGL2 plays the device. */
  start(device: GPUDevice, standIn = false) {
    this.turn++; this.device = device; this.standIn = standIn; this.filterable = device.features.has('float32-filterable'); this.held = new WeakMap(); this.targets = new WeakMap(); this.samplers.clear(); this.halvers.clear(); this.stackers.clear(); this.coming.clear(); this.loose = []; this.spare = 0; this.module = this.block = undefined; this.trash = []; this.count = this.bytes = 0; for (const x of [...this.sheets]) { const s = x.ref.deref(); if (s) s.anew(); else this.sheets.delete(x) }
  }
  /** Paints all sheets once more, in the order in which they were made. */
  repaint() { for (const x of [...this.sheets]) x.ref.deref()?.again?.() }
  /** A new picture. seen: how shaders look at it; WebGL2 has to know that from the start. */
  make(d: GPUTextureDescriptor, seen: GPUTextureViewDimension): GPUTexture { return this.device.createTexture(this.standIn ? { ...d, textureBindingViewDimension: seen } as GPUTextureDescriptor : d) }
  private tally(t: GPUTexture, k = 1) { this.count += k; this.bytes += k * sizeOf(t) }
  /** What has been thrown away: whoever still knows it from before must not draw with it. */ readonly gone = new WeakSet<object>()
  /** Things are thrown away only after what was drawn with them is on its way. */
  later(x: { destroy(): void }) { this.gone.add(x); this.trash.push(x); for (const l of this.coming.values()) for (let i = l.length; i--;) if (l[i].tex === x) l.splice(i, 1) }
  sweep() { for (const x of this.trash.splice(0)) x.destroy(); if (this.loose.length) this.pack1() }
  /** A player waits for the first picture of a game, not for the shader that packs its textures: until that is there they lie on the card as they came, up to so many bytes. */ calm = 0
  private loose: { t: Texture; raw: GPUTexture; kind: Kind; srgb: boolean; dim: GPUTextureViewDimension }[] = []; private spare = 0
  /** Packs one of them, once in every picture. */
  private pack1() {
    const x = this.loose[0]; if (this.coming.size || !this.packer?.there(x.kind)) return; this.loose.shift(); this.spare -= sizeOf(x.raw); const h = this.held.get(x.t); if (h?.tex !== x.raw) return
    const tex = this.packer.pack(x.raw, x.kind, x.srgb, x.dim)!; this.drop(h); this.tally(tex); this.held.set(x.t, this.pic(tex, x.t, x.dim, h.version))
  }

  sampler(t: { wrapS: number; wrapT: number; wrapR?: number; magFilter: number; minFilter: number; anisotropy?: number; compareFunction?: number | null }): GPUSampler {
    const soft = t.magFilter === LinearFilter, min = t.minFilter, softMin = min === LinearFilter || min === LinearMipmapLinearFilter || min === LinearMipmapNearestFilter, mips = min === LinearMipmapLinearFilter || min === NearestMipmapLinearFilter, a = soft && softMin && mips ? Math.min(16, Math.max(1, t.anisotropy ?? 1)) : 1
    const key = [t.wrapS, t.wrapT, t.wrapR ?? 0, soft, softMin, mips, a, min === NearestFilter || min === LinearFilter, t.compareFunction ?? 0].join(); let s = this.samplers.get(key)
    if (!s) this.samplers.set(key, s = this.device.createSampler({ addressModeU: WRAP[t.wrapS] ?? 'repeat', addressModeV: WRAP[t.wrapT] ?? 'repeat', addressModeW: t.wrapR === undefined ? 'clamp-to-edge' : WRAP[t.wrapR] ?? 'repeat', magFilter: soft ? 'linear' : 'nearest', minFilter: softMin ? 'linear' : 'nearest', mipmapFilter: mips ? 'linear' : 'nearest', maxAnisotropy: a, ...(t.compareFunction ? { compare: 'less-equal' as const } : {}) }))
    return s
  }
  private pic(tex: GPUTexture, t: Texture, dim: GPUTextureViewDimension, version: number, as?: GPUTextureFormat): Held {
    this.turn++; const sample = sampleOf(tex.format, this.filterable), soft = sample === 'float' || !!(t as any).compareFunction
    return { tex, view: tex.createView({ dimension: dim, ...(as ? { format: as } : {}), ...(tex.format.startsWith('depth') ? { aspect: 'depth-only' as const } : {}) }), sampler: this.sampler(soft ? t as any : { ...HARD, wrapS: t.wrapS, wrapT: t.wrapT }), type: typeOf(dim, sample), sample, dim, compare: !!(t as any).compareFunction, stamp: stamp(), version, look: lookOf(t) }
  }
  /** Another number whenever one of them has come, gone or become another one. */ turn = 0
  /** Is it on the card just as it is now? */ there(t: Texture): boolean { return (t as Sheet).isSheet ? !!(t as Sheet).card : this.held.get(t)?.version === t.version }
  /** The picture on the card, sent or sent again if it has changed. Nothing while its pixels are not there yet. */
  use(t: Texture): Pic | undefined {
    const own = (t as Sheet).card; if (own) return own; if ((t as Sheet).isSheet) { (t as Sheet).missed?.(); return (t as Sheet).card } const h = this.held.get(t); if (h && h.version === t.version) return this.look(h, t)
    const rt = (t as any).renderTarget as RenderTarget | undefined; if (rt) { this.target(rt); return this.held.get(t) }
    return this.send(t, h)
  }
  /** Smooth or not, going on beyond its edge or not: as the texture says now. */
  private look(h: Held, t: Texture): Held { if (h.look !== (h.look = lookOf(t))) { h.sampler = this.sampler(h.sample === 'float' || h.compare ? t as any : { ...HARD, wrapS: t.wrapS, wrapT: t.wrapT }); h.stamp = stamp(); this.turn++ } return h }
  private send(t: Texture, old?: Held): Held | undefined {
    const x = t as any, data = t.source.data as any, sides = x.isCubeTexture ? (Array.isArray(data) && data.length === 6 && data.every(Boolean) ? data : undefined) : undefined; if (!data || x.isCubeTexture && !sides) return old
    const first = sides ? sides[0]?.isTexture ? sides[0].image : sides[0] : data, w = Math.max(1, first.videoWidth ?? first.displayWidth ?? first.naturalWidth ?? first.width ?? 0), h = Math.max(1, first.videoHeight ?? first.displayHeight ?? first.naturalHeight ?? first.height ?? 0); if (!(first.width || first.videoWidth || first.displayWidth)) return old
    if (first.videoWidth === 0 || first.complete === false || first.readyState < 2 /* a film of which only the size is known */) return old
    const deep = x.isData3DTexture, layers = sides ? 6 : x.isDataArrayTexture || deep ? data.depth : 1, format = formatOf(t), dim: GPUTextureViewDimension = sides ? 'cube' : deep ? '3d' : x.isDataArrayTexture ? '2d-array' : '2d', many = wantsMips(t) && !deep && !/32float|snorm|int$/.test(format) && Math.max(w, h) > 1, levels = many ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1, most = this.device.limits.maxTextureDimension2D
    if (w > most || h > most) { warn(`The picture "${t.name}" is ${w} by ${h} pixels, more than this graphics card takes (${most}).`, 'Make it smaller.'); return old }
    if (layers > this.device.limits[deep ? 'maxTextureDimension3D' : 'maxTextureArrayLayers']) { warn(`The picture "${t.name}" has ${layers} layers, more than this graphics card takes.`, 'No more than 256 go everywhere.'); return old }
    const gone = () => { t.removeEventListener('dispose', gone); const q = this.held.get(t); if (q) { this.drop(q); this.held.delete(t); this.turn++ } }, kind = many && !x.isDataTexture ? this.worth(t, first, w, h) : undefined
    if (kind) {
      const srgb = format.endsWith('srgb'), raw = this.make({ label: t.name || 'picture', size: [w, h], format: 'rgba8unorm', mipLevelCount: levels, viewFormats: srgb ? ['rgba8unorm-srgb'] : [], usage: USAGE() }, dim); this.pour(raw, t, first, 0); const as = srgb ? 'rgba8unorm-srgb' : 'rgba8unorm', size = sizeOf(raw), calm = this.spare + size < this.calm && !this.packer!.there(kind)
      if (calm) { this.loose.push({ t, raw, kind, srgb, dim }); this.spare += size } this.halve(raw, undefined, as, calm); const tex = calm ? raw : this.packer!.pack(raw, kind, srgb, dim)!; if (!calm) this.later(raw)
      if (old) this.drop(old); else t.addEventListener('dispose', gone); this.tally(tex); const p = this.pic(tex, t, dim, t.version, calm ? as : undefined); this.held.set(t, p); t.onUpdate?.(t); return p
    }
    let p = old; if (!p || p.tex.width !== w || p.tex.height !== h || p.tex.format !== format || p.tex.mipLevelCount !== levels || p.tex.depthOrArrayLayers !== layers) {
      if (p) this.drop(p); x.clearUpdateRanges?.() /* all of it is new, whichever parts were written since */
      const tex = this.make({ label: t.name || 'picture', size: [w, h, layers], format, dimension: deep ? '3d' : '2d', mipLevelCount: levels, usage: deep || /snorm$|int$/.test(format) && !/8uint|16uint/.test(format) ? GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.COPY_SRC : USAGE() }, dim); this.tally(tex)
      if (!old) t.addEventListener('dispose', gone)
      p = this.pic(tex, t, dim, t.version); this.held.set(t, p)
    }
    p.version = t.version; this.look(p, t)
    if (sides) sides.forEach((s: any, i: number) => this.pour(p!.tex, t, s?.isTexture ? s.image : s, i)); else this.pour(p.tex, t, data, 0)
    if (levels > 1) this.halve(p.tex, undefined, p.tex.format, true); t.onUpdate?.(t); return p
  }
  /** What a picture is packed as, if that is worth it: those from files that are seen smoothly. Small ones, pixel art and whatever says userData.exact stay as they are. */
  private worth(t: Texture, from: unknown, w: number, h: number): Kind | undefined {
    if (!this.packer || !(from instanceof ImageBitmap) || w * h < 16384 || w % 4 || h % 4 || t.magFilter !== LinearFilter || t.type !== UnsignedByteType || t.userData.exact) return
    const kind: Kind | undefined = t.format === RGFormat ? 'normal' : t.format === RGBAFormat ? t.colorSpace === SRGBColorSpace ? 'colour' : 'numbers' : undefined; return kind && this.packer.format(kind, false) ? kind : undefined
  }
  /** Copies pixels to the card. */
  private pour(tex: GPUTexture, t: Texture, from: any, layer: number) {
    if (from.data !== undefined && !(from instanceof HTMLElement)) {
      const n = CHANNELS[t.format], each = n * BYTES[t.type], w = from.width, h = from.height, d = from.depth ?? 1; let src: ArrayBufferView = from.data; if (!src) return
      if (t.flipY && d === 1) { const row = w * each, a = new Uint8Array(src.buffer, src.byteOffset, src.byteLength), b = new Uint8Array(a.length); for (let y = 0; y < h; y++) b.set(a.subarray(y * row, (y + 1) * row), (h - 1 - y) * row); src = b }
      const ranges = (t as any).updateRanges as { start: number; count: number }[] | undefined
      if (ranges?.length && d === 1 && !t.flipY && src === from.data) for (const r of ranges) { const y0 = Math.floor(r.start / n / w), y1 = Math.min(h, Math.ceil((r.start + r.count) / n / w)); this.device.queue.writeTexture({ texture: tex, origin: [0, y0, layer] }, src as any, { offset: y0 * w * each, bytesPerRow: w * each }, [w, y1 - y0]) }
      else this.device.queue.writeTexture({ texture: tex, origin: [0, 0, layer] }, src as any, { bytesPerRow: w * each, rowsPerImage: h }, [w, h, d])
      ;(t as any).clearUpdateRanges?.(); return
    }
    if ('getContext' in from) (from as HTMLCanvasElement).getContext('2d') // one that nobody has drawn on yet has no pixels to give
    this.device.queue.copyExternalImageToTexture({ source: from, flipY: t.flipY }, { texture: tex, origin: [0, 0, layer], premultipliedAlpha: t.premultiplyAlpha }, [tex.width, tex.height])
  }
  private halver(key: string): GPURenderPipelineDescriptor {
    const block = key.endsWith(' block'), format = key.replace(' block', '') as GPUTextureFormat, module = block ? this.block ??= this.device.createShaderModule({ label: 'halve block', code: HALVE_BLOCK }) : this.module ??= this.device.createShaderModule({ label: 'halve', code: HALVE })
    return { label: `halve ${key}`, layout: 'auto', vertex: { module, entryPoint: 'corner' }, fragment: { module, entryPoint: 'paint', targets: [{ format }] } }
  }
  private stacker(f: string): GPUComputePipelineDescriptor { return { label: `halve ${f} stack`, layout: 'auto', compute: { module: this.device.createShaderModule({ label: 'halve stack', code: HALVE_STACK(f) }), entryPoint: 'halve' } } }
  /** Shaders for smaller copies that are on their way, and the pictures that wait for them. */ private readonly coming = new Map<string, { tex: GPUTexture; f: GPUTextureFormat; only?: number }[]>()
  /** Has the shaders translated that make smaller copies of pictures of these makes ('… block' for one with depth, '… stack' for sheets with layers and storage), while nobody waits for them. */
  ahead(...makes: string[]): Promise<void>[] {
    const { device } = this; return this.standIn ? [] : makes.filter((k) => !this.halvers.has(k) && !this.stackers.has(k) && !this.coming.has(k)).map((k) => {
      const list: { tex: GPUTexture; f: GPUTextureFormat; only?: number }[] = []; this.coming.set(k, list)
      return (k.endsWith(' stack') ? device.createComputePipelineAsync(this.stacker(k.slice(0, -6))).then((p) => { if (this.device === device && !this.stackers.has(k)) this.stackers.set(k, p) }) : device.createRenderPipelineAsync(this.halver(k)).then((p) => { if (this.device === device && !this.halvers.has(k)) this.halvers.set(k, p) })).catch(() => { /* then it is made when it is needed, and says what is wrong */ }).then(() => { if (this.coming.get(k) !== list) return; this.coming.delete(k); for (const x of list) this.halve(x.tex, undefined, x.f, false, x.only) })
    })
  }
  /** Makes the smaller copies of a picture. */
  halve(tex: GPUTexture, into?: GPUCommandEncoder, /** How its colours are meant, if not as it is made. */ f: GPUTextureFormat = tex.format, /** Nobody reads them before the next picture: it may wait for its shader. */ calm = false, /** Of a stack only this layer. */ only?: number) {
    if (this.standIn) { const e: any = into ?? this.device.createCommandEncoder(); e.halve(tex); if (!into) this.device.queue.submit([e.finish()]); return }
    const stack = tex.depthOrArrayLayers > 1 && tex.dimension !== '3d' && only === undefined && f === tex.format && (tex.usage & GPUTextureUsage.STORAGE_BINDING) !== 0, wait = calm && this.coming.get(tex.dimension === '3d' ? `${tex.format} block` : stack ? `${f} stack` : f); if (wait) { wait.push({ tex, f, only }); return }
    if (tex.dimension === '3d') return this.halveBlock(tex, into); if (stack) return this.halveStack(tex, into); const { device } = this; let pipe = this.halvers.get(f)
    if (!pipe) this.halvers.set(f, pipe = device.createRenderPipeline(this.halver(f)))
    const e = into ?? device.createCommandEncoder(), soft = this.sampler(SOFT), layout = pipe.getBindGroupLayout(0)
    for (let layer = only ?? 0, end = only === undefined ? tex.depthOrArrayLayers : only + 1; layer < end; layer++) for (let i = 1; i < tex.mipLevelCount; i++) {
      const one = (level: number) => tex.createView({ dimension: '2d', format: f, baseMipLevel: level, mipLevelCount: 1, baseArrayLayer: layer, arrayLayerCount: 1 })
      const p = e.beginRenderPass({ colorAttachments: [{ view: one(i), loadOp: 'clear', storeOp: 'store' }] }); p.setPipeline(pipe); p.setBindGroup(0, device.createBindGroup({ layout, entries: [{ binding: 0, resource: one(i - 1) }, { binding: 1, resource: soft }] })); p.draw(3); p.end()
    }
    if (!into) device.queue.submit([e.finish()])
  }
  private halveStack(tex: GPUTexture, into?: GPUCommandEncoder) {
    const { device } = this, key = `${tex.format} stack`; let pipe = this.stackers.get(key); if (!pipe) this.stackers.set(key, pipe = device.createComputePipeline(this.stacker(tex.format)))
    const e = into ?? device.createCommandEncoder(), soft = this.sampler(SOFT), layout = pipe.getBindGroupLayout(0), all = (level: number) => tex.createView({ dimension: '2d-array', baseMipLevel: level, mipLevelCount: 1 }), p = e.beginComputePass(); p.setPipeline(pipe)
    for (let i = 1; i < tex.mipLevelCount; i++) { p.setBindGroup(0, device.createBindGroup({ layout, entries: [{ binding: 0, resource: all(i - 1) }, { binding: 1, resource: soft }, { binding: 2, resource: all(i) }] })); p.dispatchWorkgroups(Math.ceil(Math.max(1, tex.width >> i) / 8), Math.ceil(Math.max(1, tex.height >> i) / 8), tex.depthOrArrayLayers) }
    p.end(); if (!into) device.queue.submit([e.finish()])
  }
  /** The same for a block: each point is the mean of eight. */
  private halveBlock(tex: GPUTexture, into?: GPUCommandEncoder) {
    const { device } = this, f = tex.format, key = f + ' block'; let pipe = this.halvers.get(key)
    if (!pipe) this.halvers.set(key, pipe = device.createRenderPipeline(this.halver(key)))
    const e = into ?? device.createCommandEncoder(), soft = this.sampler(SOFT)
    for (let i = 1; i < tex.mipLevelCount; i++) {
      const one = (level: number) => tex.createView({ dimension: '3d', baseMipLevel: level, mipLevelCount: 1 }), g = device.createBindGroup({ layout: pipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: one(i - 1) }, { binding: 1, resource: soft }] }), to = one(i)
      for (let z = 0; z < Math.max(1, tex.depthOrArrayLayers >> i); z++) { const p = e.beginRenderPass({ colorAttachments: [{ view: to, depthSlice: z, loadOp: 'clear', storeOp: 'store' }] }); p.setPipeline(pipe); p.setBindGroup(0, g); p.draw(3, 1, 0, z); p.end() }
    }
    if (!into) device.queue.submit([e.finish()])
  }
  private drop(p: Held) { this.tally(p.tex, -1); this.later(p.tex) }

  /** The pictures behind a render target. three.js RenderTarget, WebGLRenderTarget and their relatives all work, and their textures can be worn by any material. */
  target(rt: RenderTarget, layer = 0, level = 0): Canvas {
    const list = (rt as any).textures as Texture[], key = [rt.width, rt.height, (rt as any).depth ?? 1, rt.samples, rt.depthBuffer, rt.stencilBuffer, ...list.map((t) => `${t.format} ${t.type} ${t.colorSpace} ${wantsMips(t)}`)].join(); let c = this.targets.get(rt)
    if (!c || c.key !== key) {
      if (c) this.forget(c); else { const gone = () => { rt.removeEventListener('dispose', gone); const o = this.targets.get(rt); if (o) { this.forget(o); this.targets.delete(rt); for (const t of [...list, rt.depthTexture]) if (t) this.held.delete(t); this.turn++ } }; rt.addEventListener('dispose', gone) }
      const { device } = this, w = Math.max(1, rt.width), h = Math.max(1, rt.height), samples = rt.samples > 1 && !this.standIn && !rt.depthTexture /* shaders read a depth of one sample */ ? 4 : 1, own: GPUTexture[] = [], cube = (list[0] as any).isCubeTexture, layers = cube ? 6 : Math.max(1, (rt as any).depth ?? 1)
      const make = (format: GPUTextureFormat, sampleCount: number, n: number, mips: number) => { const x = this.make({ label: 'target', size: [w, h, n], format, sampleCount, mipLevelCount: mips, usage: sampleCount > 1 ? GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING : USAGE() }, cube && n > 1 ? 'cube' : n > 1 ? '2d-array' : '2d'); own.push(x); this.tally(x); return x }
      const formats = list.map(formatOf), colors = list.map((t, i) => { const x = make(formats[i], 1, layers, wantsMips(t) ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1); this.held.set(t, this.pic(x, t, cube ? 'cube' : layers > 1 ? '2d-array' : '2d', t.version)); return x })
      const df: GPUTextureFormat | undefined = rt.depthTexture || rt.depthBuffer ? rt.stencilBuffer ? device.features.has('depth32float-stencil8') ? 'depth32float-stencil8' : 'depth24plus-stencil8' : 'depth32float' : undefined, depth = df && make(df, samples, 1, 1), fine = samples > 1 ? formats.map((f) => make(f, samples, 1, 1).createView()) : []
      if (rt.depthTexture && depth) this.held.set(rt.depthTexture, this.pic(depth, rt.depthTexture, '2d', rt.depthTexture.version))
      c = { w, h, colors: colors.map((x) => x.createView({ dimension: '2d', baseMipLevel: 0, mipLevelCount: 1, baseArrayLayer: 0, arrayLayerCount: 1 })), fine, depth: depth?.createView(), formats, depthFormat: df, samples, key, own, on: device }; this.targets.set(rt, c); this.orphans.register(rt, c)
    }
    if (!layer && !level) return c
    return { ...c, w: Math.max(1, c.w >> level), h: Math.max(1, c.h >> level), depth: level ? undefined : c.depth, depthFormat: level ? undefined : c.depthFormat, colors: list.map((t) => this.held.get(t)!.tex.createView({ dimension: '2d', baseMipLevel: level, mipLevelCount: 1, baseArrayLayer: layer, arrayLayerCount: 1 })) }
  }
  private forget(c: Owned) { this.sheets.delete(c as any); if (c.on === this.device) for (const t of c.own.splice(0)) { this.tally(t, -1); this.later(t) } }
  /** A new sheet. dim says how shaders see it. */
  sheet(label: string, w: number, h: number, format: GPUTextureFormat, o: { samples?: 1 | 4; mips?: number; layers?: number; dim?: GPUTextureViewDimension; compare?: boolean; hard?: boolean; storage?: boolean; repeat?: boolean; aniso?: number } = {}): Sheet {
    const { samples = 1, mips = 1, layers = 1, dim = layers > 1 ? '2d-array' : '2d' } = o, deep = dim === '3d', wrap = o.repeat ? RepeatWrapping : ClampToEdgeWrapping, depth = format.startsWith('depth'), multi = samples > 1
    const s: Sheet = new Sheet(label, w, h, format, samples, () => this.forget(x)), x = { ref: new WeakRef(s), on: this.device, own: [] as GPUTexture[] }
    s.anew = () => { this.sheets.add(x)
      const tex = s.tex = this.make({ label, size: [w, h, layers], format, dimension: deep ? '3d' : '2d', sampleCount: samples, mipLevelCount: mips, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING | (samples > 1 ? 0 : GPUTextureUsage.COPY_SRC | (depth ? 0 : GPUTextureUsage.COPY_DST)) | (o.storage ? GPUTextureUsage.STORAGE_BINDING : 0) }, dim), sample = multi && !depth || depth && !o.compare && this.standIn /* GLSL reads depth like any other number, or it compares: not both */ ? 'unfilterable-float' : sampleOf(format, this.filterable), soft = sample === 'float' && !o.hard || !!o.compare; x.own = [tex]; x.on = this.device; this.tally(tex)
      s.card = { tex, view: tex.createView({ dimension: dim, ...(depth ? { aspect: 'depth-only' as const } : {}) }), sampler: this.sampler({ wrapS: wrap, wrapT: wrap, wrapR: wrap, magFilter: soft ? LinearFilter : NearestFilter, minFilter: soft ? mips > 1 ? LinearMipmapLinearFilter : LinearFilter : NearestFilter, anisotropy: o.aniso, compareFunction: o.compare ? 515 : null }), type: multi ? depth ? 'texture_depth_multisampled_2d' : 'texture_multisampled_2d<f32>' : typeOf(dim, sample), sample, dim, compare: !!o.compare, multi, stamp: stamp() }
      s.faces.length = 0; for (let i = 0; i < mips; i++) if (deep) s.faces.push(tex.createView({ dimension: '3d', baseMipLevel: i, mipLevelCount: 1 })); else for (let l = 0; l < layers; l++) s.faces.push(tex.createView({ dimension: '2d', baseMipLevel: i, mipLevelCount: 1, baseArrayLayer: l, arrayLayerCount: 1 }))
    }
    s.anew(); this.orphans.register(s, x); return s
  }
  /** Reads pixels back. They arrive a moment later. Rows run from the top. */
  async read(tex: GPUTexture, x = 0, y = 0, w = tex.width, h = tex.height, layer = 0): Promise<Uint8Array<ArrayBuffer>> {
    const { device } = this, each = bytesOf(tex.format), row = Math.ceil(w * each / 256) * 256, b = device.createBuffer({ label: 'read', size: row * h, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ }), e = device.createCommandEncoder()
    e.copyTextureToBuffer({ texture: tex, origin: [x, y, layer] }, { buffer: b, bytesPerRow: row }, [w, h]); device.queue.submit([e.finish()]); await b.mapAsync(GPUMapMode.READ).catch(() => fail('The graphics card was lost while a picture was being read back from it.', "Another one takes its place by itself. Ask again then: g.on('card', () => …)."))
    const all = new Uint8Array(b.getMappedRange()), out = new Uint8Array(w * each * h); for (let i = 0; i < h; i++) out.set(all.subarray(i * row, i * row + w * each), i * w * each); b.unmap(); b.destroy(); return out
  }
}
/** All of that as one number: it is asked for every picture that somebody wears. */
const lookOf = (t: Texture) => ((((t.wrapS & 7) * 8 + (t.wrapT & 7)) * 16 + (t.magFilter & 15)) * 16 + (t.minFilter & 15)) * 256 + (t.anisotropy & 255)
const wantsMips = (t: Texture) => t.generateMipmaps && t.minFilter !== LinearFilter && t.minFilter !== NearestFilter && t.minFilter !== undefined || t.minFilter === LinearMipmapLinearFilter && (t as any).isRenderTargetTexture === true && t.generateMipmaps || t.minFilter === NearestMipmapNearestFilter && t.generateMipmaps
const HARD = { magFilter: NearestFilter, minFilter: NearestFilter }, SOFT = { wrapS: ClampToEdgeWrapping, wrapT: ClampToEdgeWrapping, magFilter: LinearFilter, minFilter: LinearFilter }
export const bytesOf = (f: string) => { if (/^(bc[57]|astc-4x4|eac-rg)/.test(f)) return 1; const n = f.startsWith('rgba') || f.startsWith('bgra') ? 4 : f.startsWith('rg11') || f.startsWith('rgb10') ? 1 : f.startsWith('rg') ? 2 : 1; return f.startsWith('rg11') || f.startsWith('rgb10') || f === 'depth24plus-stencil8' ? 4 : f === 'depth32float-stencil8' ? 8 : f.startsWith('depth') ? 4 : n * (/32/.test(f) ? 4 : /16/.test(f) ? 2 : 1) }
const sizeOf = (t: GPUTexture) => { let n = 0; for (let i = 0; i < t.mipLevelCount; i++) n += Math.max(1, t.width >> i) * Math.max(1, t.height >> i); return n * t.depthOrArrayLayers * bytesOf(t.format) * t.sampleCount }
