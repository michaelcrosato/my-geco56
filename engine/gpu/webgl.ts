// WebGPU's device as the engine's renderer uses it, played by WebGL2, for browsers that have none. The shaders are the same WGSL, turned into GLSL by a small translator (pipeline/translate).
// It knows no compute, one sample per pixel, and buffers that shaders read at will only as textures: parts.ts has other lines for those under #if GL.
// Commands are written down and played when they are handed over, as WebGPU does. Pictures lie in memory as WebGPU has them, first row on top; only at the very end the screen is turned over.

type GL = WebGL2RenderingContext
interface Translator { memory: WebAssembly.Memory; room(n: number): number; read(at: number, n: number): number; forget(i: number): void; write(i: number, fragment: number, at: number, n: number): number; out_at(): number; out_size(): number }
/** skip: the first copy that its pointers aim at, if it has any that belong to copies. */
type Corners = WebGLVertexArrayObject & { skip?: number }
/** rows: what shaders read at will lies in a texture, four numbers per point. */
interface Buf { id: number; size: number; label: string; target: number; gl: WebGLBuffer | null; rows?: Tex; copy?: Uint8Array<ArrayBuffer>; arrays: Set<string>; destroy(): void }
interface Tex { id: number; width: number; height: number; depthOrArrayLayers: number; mipLevelCount: number; sampleCount: number; dimension: string; format: string; label: string; target: number; gl: WebGLTexture; levels: string; frames: Set<string>; twin?: Tex; gone: boolean; createView(d?: GPUTextureViewDescriptor): View; destroy(): void }
interface View { tex: Tex; level: number; levels: number; layer: number }
interface Group { map: Map<number, any>; layout: { moves: number[] } }
interface Glsl { code: string; pics: [name: string, group: number, at: number, samplerGroup: number, samplerAt: number][]; blocks: [name: string, group: number, at: number][] }
interface Mod { id: number; error: string; line: number; text: string; made: Map<string, Glsl> }
/** blocks: place, group, binding. pics: unit, group, binding, and those of the sampler. constant: slot of a vertex buffer and the attribute that is the same for all corners. */
interface Program { d: any; program: WebGLProgram; vs: WebGLShader; fs: WebGLShader; error: string; done: boolean; asked: Glsl[]; blocks: number[]; pics: number[]; constant: number[]; first: WebGLUniformLocation | null; firstWas: number; layout: string; mode: number }

const U8 = 0x1401, S8 = 0x1400, U16 = 0x1403, S16 = 0x1402, U32 = 0x1405, S32 = 0x1404, F16 = 0x140B, F32 = 0x1406
const R = 0x1903, RG = 0x8227, RGBA = 0x1908, RI = 0x8D94, RGI = 0x8228, RGBAI = 0x8D99
/** What a picture is made of: how it is kept, and what it is filled from. */
const FORMAT: Record<string, [kept: number, from: number, type: number]> = {
  r8unorm: [0x8229, R, U8], rg8unorm: [0x822B, RG, U8], rgba8unorm: [0x8058, RGBA, U8], 'rgba8unorm-srgb': [0x8C43, RGBA, U8], r8snorm: [0x8F94, R, S8], rg8snorm: [0x8F95, RG, S8], rgba8snorm: [0x8F97, RGBA, S8],
  r16float: [0x822D, R, F16], rg16float: [0x822F, RG, F16], rgba16float: [0x881A, RGBA, F16], r32float: [0x822E, R, F32], rg32float: [0x8230, RG, F32], rgba32float: [0x8814, RGBA, F32], rg11b10ufloat: [0x8C3A, 0x1907, 0x8C3B],
  r8uint: [0x8232, RI, U8], rg8uint: [0x8238, RGI, U8], rgba8uint: [0x8D7C, RGBAI, U8], r8sint: [0x8231, RI, S8], rg8sint: [0x8237, RGI, S8], rgba8sint: [0x8D8E, RGBAI, S8], r16uint: [0x8234, RI, U16], rg16uint: [0x823A, RGI, U16], rgba16uint: [0x8D76, RGBAI, U16], r16sint: [0x8233, RI, S16], rg16sint: [0x8239, RGI, S16], rgba16sint: [0x8D88, RGBAI, S16],
  r32uint: [0x8236, RI, U32], rg32uint: [0x823C, RGI, U32], rgba32uint: [0x8D70, RGBAI, U32], r32sint: [0x8235, RI, S32], rg32sint: [0x823B, RGI, S32], rgba32sint: [0x8D82, RGBAI, S32],
  depth16unorm: [0x81A5, 0x1902, U16], depth24plus: [0x81A6, 0x1902, U32], 'depth24plus-stencil8': [0x88F0, 0x84F9, 0x84FA], depth32float: [0x8CAC, 0x1902, F32], 'depth32float-stencil8': [0x8CAD, 0x84F9, 0x8DAD],
}
const ARRAY: Record<number, any> = { [U8]: Uint8Array, [S8]: Int8Array, [U16]: Uint16Array, [S16]: Int16Array, [F16]: Uint16Array, [U32]: Uint32Array, [S32]: Int32Array, [F32]: Float32Array, 0x8C3B: Uint32Array }, EACH: Record<number, number> = { [R]: 1, [RI]: 1, [RG]: 2, [RGI]: 2, 0x1907: 1, [RGBA]: 4, [RGBAI]: 4 }
const TESTS: Record<string, number> = { never: 0x200, less: 0x201, equal: 0x202, 'less-equal': 0x203, greater: 0x204, 'not-equal': 0x205, 'greater-equal': 0x206, always: 0x207 }
const FACTORS: Record<string, number> = { zero: 0, one: 1, src: 0x300, 'one-minus-src': 0x301, 'src-alpha': 0x302, 'one-minus-src-alpha': 0x303, dst: 0x306, 'one-minus-dst': 0x307, 'dst-alpha': 0x304, 'one-minus-dst-alpha': 0x305, 'src-alpha-saturated': 0x308, constant: 0x8001, 'one-minus-constant': 0x8002 }
const MIX: Record<string, number> = { add: 0x8006, subtract: 0x800A, 'reverse-subtract': 0x800B, min: 0x8007, max: 0x8008 }, STENCIL: Record<string, number> = { zero: 0, keep: 0x1E00, replace: 0x1E01, 'increment-clamp': 0x1E02, 'decrement-clamp': 0x1E03, 'increment-wrap': 0x8507, 'decrement-wrap': 0x8508, invert: 0x150A }
const WRAP: Record<string, number> = { repeat: 0x2901, 'clamp-to-edge': 0x812F, 'mirror-repeat': 0x8370 }, MODES: Record<string, number> = { 'point-list': 0, 'line-list': 1, 'line-strip': 3, 'triangle-list': 4, 'triangle-strip': 5 }
/** What WebGPU's shaders can do with single bits, and WebGL2's cannot. */
const LACKS: Record<string, string> = {
  bitfieldReverse: 'uint bitfieldReverse(uint v) { v = v >> 1 & 0x55555555u | (v & 0x55555555u) << 1; v = v >> 2 & 0x33333333u | (v & 0x33333333u) << 2; v = v >> 4 & 0x0F0F0F0Fu | (v & 0x0F0F0F0Fu) << 4; v = v >> 8 & 0x00FF00FFu | (v & 0x00FF00FFu) << 8; return v >> 16 | v << 16; }',
  bitCount: 'int bitCount(uint v) { int n = 0; for (; v != 0u; v &= v - 1u) n++; return n; }', findMSB: 'int findMSB(uint v) { int n = -1; for (; v != 0u; v >>= 1) n++; return n; }', findLSB: 'int findLSB(uint v) { int n = v == 0u ? -1 : 0; for (; v != 0u && (v & 1u) == 0u; v >>= 1) n++; return n; }',
}
/** Points in a row of the textures that stand for buffers: parts.ts counts on it. */
const ROW = 1024
const { ceil, floor, max, min } = Math; let ids = 0

/** The numbers behind WebGPU's names: browsers without it do not have the names either. */
function names() {
  const G = globalThis as any; G.GPUBufferUsage ??= { MAP_READ: 1, MAP_WRITE: 2, COPY_SRC: 4, COPY_DST: 8, INDEX: 16, VERTEX: 32, UNIFORM: 64, STORAGE: 128, INDIRECT: 256, QUERY_RESOLVE: 512 }; G.GPUTextureUsage ??= { COPY_SRC: 1, COPY_DST: 2, TEXTURE_BINDING: 4, STORAGE_BINDING: 8, RENDER_ATTACHMENT: 16 }
  G.GPUShaderStage ??= { VERTEX: 1, FRAGMENT: 2, COMPUTE: 4 }; G.GPUMapMode ??= { READ: 1, WRITE: 2 }; G.GPUColorWrite ??= { RED: 1, GREEN: 2, BLUE: 4, ALPHA: 8, ALL: 15 }
}

/** Opens a canvas with WebGL2 and returns what looks like a WebGPU device. hold: the picture stays readable. bytes: the translator. Nothing if the browser has no WebGL2 either. */
export async function standIn(canvas: HTMLCanvasElement, hold: boolean, bytes: () => Promise<Uint8Array>): Promise<{ device: GPUDevice; context: GPUCanvasContext; about: string } | null> {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: hold }) as GL | null; if (!gl || !(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'))) return null
  let over = false; canvas.addEventListener('webglcontextlost', () => { over = true }, { once: true }); names(); const naga = (await WebAssembly.instantiate(await bytes() as BufferSource, {})).instance.exports as unknown as Translator; if (over) return null; const te = new TextEncoder(), td = new TextDecoder()
  const give = (s: string): [number, number] => { const b = te.encode(s), at = naga.room(b.length); new Uint8Array(naga.memory.buffer, at, b.length).set(b); return [at, b.length] }, said = () => td.decode(new Uint8Array(naga.memory.buffer, naga.out_at(), naga.out_size()))
  const has = (n: string) => gl.getExtension(n), P = (n: number) => gl.getParameter(n), aniso = has('EXT_texture_filter_anisotropic'), side = has('KHR_parallel_shader_compile'), clip = has('EXT_clip_control'), away = has('WEBGL_lose_context'), info = has('WEBGL_debug_renderer_info'), about = String(P(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)), UNITS = min(48, P(gl.MAX_COMBINED_TEXTURE_IMAGE_UNITS)), SPARE = UNITS - 1
  if (clip) clip.clipControlEXT(clip.LOWER_LEFT_EXT, clip.ZERO_TO_ONE_EXT)
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.pixelStorei(gl.PACK_ALIGNMENT, 1); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE)
  const device: any = {}, fault = (message: string) => { if (gl.isContextLost()) return; if (device.onuncapturederror) device.onuncapturederror({ error: { message } }); else console.error(message) }

  // ---- the state of the card, changed only where it differs ----
  const now: Record<string, unknown> = {}, set = (k: string, v: unknown, f: () => void) => { if (now[k] !== v) { now[k] = v; f() } }, able = (cap: number, on: boolean) => set('e' + cap, on, () => on ? gl.enable(cap) : gl.disable(cap)), cut = (on: boolean) => able(gl.SCISSOR_TEST, on)
  const masks = (color: number, depth: boolean) => { set('color', color, () => gl.colorMask(!!(color & 1), !!(color & 2), !!(color & 4), !!(color & 8))); set('depth', depth, () => gl.depthMask(depth)) }
  const unitOn: (Tex | null)[] = Array(UNITS).fill(null), samplerOn: (WebGLSampler | null)[] = Array(UNITS).fill(null), blockOn: (Buf | null)[] = [], blockAt: number[] = [], arrays = new Map<string, Corners>(), frames = new Map<string, WebGLFramebuffer>()
  let unit = -1, program: Program | null = null, worn: Program | null = null, array: WebGLVertexArrayObject | null = null, arrayKey = '', frame: WebGLFramebuffer | null = null
  const wearArray = (a: WebGLVertexArrayObject | null, key: string) => { arrayKey = key; if (array !== a) gl.bindVertexArray(array = a) }
  const show = (at: number, t: Tex) => { if (unit !== at) gl.activeTexture(gl.TEXTURE0 + (unit = at)); if (unitOn[at] !== t) { gl.bindTexture(t.target, t.gl); unitOn[at] = t } }, spare = (t: Tex) => show(SPARE, t)

  // ---- buffers ----
  const createBuffer = (d: GPUBufferDescriptor) => {
    const { size, usage } = d, reads = !!(usage & 1), storage = !!(usage & 128), target = usage & 16 ? gl.ELEMENT_ARRAY_BUFFER : usage & 32 ? gl.ARRAY_BUFFER : gl.UNIFORM_BUFFER, lines = ceil(size / 16 / ROW)
    const b = { id: ++ids, size, label: d.label ?? '', target, gl: null as WebGLBuffer | null, arrays: new Set<string>(), rows: undefined as Tex | undefined, copy: undefined as Uint8Array<ArrayBuffer> | undefined, mapAsync: () => gl.isContextLost() ? Promise.reject(new Error('The graphics card was lost.')) /* or whoever asks would take nothing for a black picture */ : Promise.resolve(), getMappedRange: () => b.copy!.buffer.slice(0, size), unmap() {}, destroy: () => {
      if (b.gl) gl.deleteBuffer(b.gl); b.gl = null; b.rows?.destroy(); if (b.arrays.size) { wearArray(null, ''); for (const k of b.arrays) { gl.deleteVertexArray(arrays.get(k) ?? null); arrays.delete(k) } b.arrays.clear() } for (let i = 0; i < blockOn.length; i++) if (blockOn[i] === b) blockOn[i] = null
    } }
    if (reads || storage) { b.copy = new Uint8Array(lines * ROW * 16); if (storage) b.rows = createTexture({ label: b.label, size: [ROW, lines], format: 'rgba32float', usage: 0 }) } else { b.gl = gl.createBuffer(); hand(b); gl.bufferData(target, size, usage & 64 ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW) } return b
  }
  const hand = (b: Buf) => { if (b.target === gl.ELEMENT_ARRAY_BUFFER) wearArray(null, ''); gl.bindBuffer(b.target, b.gl) }
  const writeBuffer = (b: Buf, at: number, data: ArrayBuffer | ArrayBufferView<ArrayBuffer>, from = 0, n?: number) => {
    const view = ArrayBuffer.isView(data), each = view ? (data as any).BYTES_PER_ELEMENT ?? 1 : 1, size = n !== undefined ? n * each : data.byteLength - from * each, src = view ? new Uint8Array(data.buffer, data.byteOffset + from * each, size) : new Uint8Array(data, from, size)
    if (!b.rows) { hand(b); gl.bufferSubData(b.target, at, src); return } b.copy!.set(src, at); const y = floor(at / 16 / ROW), h = ceil((at + size) / 16 / ROW) - y; if (h > 0) { spare(b.rows); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y, ROW, h, RGBA, F32, new Float32Array(b.copy!.buffer, y * ROW * 16, h * ROW * 4)) }
  }

  // ---- pictures ----
  const createTexture = (d: { size: any; format: string; label?: string; usage: number; dimension?: string; mipLevelCount?: number; textureBindingViewDimension?: string }): Tex => {
    const [width, height = 1, n = 1] = d.size as number[], dimension = d.dimension ?? '2d', seen = d.textureBindingViewDimension ?? (dimension === '3d' ? '3d' : n > 1 ? '2d-array' : '2d'), target = seen === '3d' ? gl.TEXTURE_3D : seen === 'cube' ? gl.TEXTURE_CUBE_MAP : seen === '2d-array' ? gl.TEXTURE_2D_ARRAY : gl.TEXTURE_2D, mips = d.mipLevelCount ?? 1, f = FORMAT[d.format]
    if (!f) { fault(`The picture "${d.label}" is made of ${d.format}, which WebGL2 does not know.`); return createTexture({ ...d, format: 'rgba8unorm' }) }
    const t: Tex = { id: ++ids, width, height, depthOrArrayLayers: n, mipLevelCount: mips, sampleCount: 1, dimension, format: d.format, label: d.label ?? '', target, gl: gl.createTexture()!, levels: `0 ${mips}`, frames: new Set(), gone: false,
      createView: (v = {}) => ({ tex: t, level: v.baseMipLevel ?? 0, levels: v.mipLevelCount ?? mips - (v.baseMipLevel ?? 0), layer: v.baseArrayLayer ?? 0 }),
      destroy: () => { if (t.gone) return; t.gone = true; t.twin?.destroy(); for (const k of t.frames) { const f = frames.get(k) ?? null; if (f && f === frame) onto(null); gl.deleteFramebuffer(f); frames.delete(k) } for (let i = 0; i < UNITS; i++) if (unitOn[i] === t) unitOn[i] = null; gl.deleteTexture(t.gl) } }
    spare(t); if (target === gl.TEXTURE_2D || target === gl.TEXTURE_CUBE_MAP) gl.texStorage2D(target, mips, f[0], width, height); else gl.texStorage3D(target, mips, f[0], width, height, n)
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(target, k, v); return t
  }
  const pour = (to: any, w: number, h: number, n: number, from: any) => {
    const t: Tex = to.texture, mip = to.mipLevel ?? 0, [x = 0, y = 0, z = 0] = to.origin ?? [], [, f, type] = FORMAT[t.format]; spare(t); if (t.target === gl.TEXTURE_3D || t.target === gl.TEXTURE_2D_ARRAY) return gl.texSubImage3D(t.target, mip, x, y, z, w, h, n, f, type, from)
    for (let i = 0; i < n; i++) gl.texSubImage2D(t.target === gl.TEXTURE_2D ? t.target : gl.TEXTURE_CUBE_MAP_POSITIVE_X + z + i, mip, x, y, w, h, f, type, n > 1 ? from.subarray(from.length / n * i) : from)
  }
  const writeTexture = (to: any, data: ArrayBuffer | ArrayBufferView, l: GPUTexelCopyBufferLayout, [w, h = 1, n = 1]: number[]) => {
    const [, f, type] = FORMAT[to.texture.format], A = ARRAY[type], B = A.BYTES_PER_ELEMENT, view = ArrayBuffer.isView(data), room = (view ? data.buffer : data) as ArrayBuffer, at = (view ? data.byteOffset : 0) + (l.offset ?? 0), row = (l.bytesPerRow ?? w * EACH[f] * B) / B, count = min(row * h * n, floor((data.byteLength - (l.offset ?? 0)) / B)), long = row / EACH[f] === w ? 0 : row / EACH[f]
    gl.pixelStorei(gl.UNPACK_ROW_LENGTH, long); pour(to, w, h, n, at % B ? new A(room.slice(at, at + count * B)) : new A(room, at, count)); if (long) gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0)
  }
  const copyExternalImageToTexture = (from: any, to: any, [w, h]: number[]) => {
    let s = from.source, flip = !!from.flipY; if (flip && s instanceof ImageBitmap) { const c = document.createElement('canvas'), x = c.getContext('2d')!; c.width = w; c.height = h; x.translate(0, h); x.scale(1, -1); x.drawImage(s, 0, 0); s = c; flip = false /* WebGL turns everything but these */ }
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, flip); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, !!to.premultipliedAlpha); try { pour(to, w, h, 1, s) } finally { gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false) }
  }
  const createSampler = (d: GPUSamplerDescriptor = {}) => {
    const s = gl.createSampler()!, mips = d.mipmapFilter === 'linear', p = (k: number, v: number) => gl.samplerParameteri(s, k, v), wrap = (m?: string) => WRAP[m ?? 'clamp-to-edge']; p(gl.TEXTURE_WRAP_S, wrap(d.addressModeU)); p(gl.TEXTURE_WRAP_T, wrap(d.addressModeV)); p(gl.TEXTURE_WRAP_R, wrap(d.addressModeW))
    p(gl.TEXTURE_MAG_FILTER, d.magFilter === 'linear' ? gl.LINEAR : gl.NEAREST); p(gl.TEXTURE_MIN_FILTER, d.minFilter === 'linear' ? mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR_MIPMAP_NEAREST : mips ? gl.NEAREST_MIPMAP_LINEAR : gl.NEAREST_MIPMAP_NEAREST)
    if (d.compare) { p(gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); p(gl.TEXTURE_COMPARE_FUNC, TESTS[d.compare]) } if (aniso && (d.maxAnisotropy ?? 1) > 1) gl.samplerParameterf(s, aniso.TEXTURE_MAX_ANISOTROPY_EXT, min(d.maxAnisotropy!, P(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT))); return s
  }

  // ---- shaders ----
  const study = (m: Mod) => { m.id = naga.read(...give(m.text)); if (m.id < 0) { const t = said(), at = t.indexOf('\n'); m.line = +t.slice(0, at); m.error = t.slice(at + 1) } }
  const createShaderModule = (d: GPUShaderModuleDescriptor) => { const m = { id: -1, error: '', line: 0, text: d.code as string, made: new Map<string, Glsl>(), getCompilationInfo: () => Promise.resolve({ messages: m.error ? [{ type: 'error', message: m.error, lineNum: m.line, linePos: 0 }] : [] }) }; study(m); return m }
  const translate = (m: Mod, entry: string, fragment: boolean): Glsl => {
    const key = (fragment ? 'f ' : 'v ') + entry; let x = m.made.get(key); if (x) return x; if (m.id < 0 && !m.error) study(m); if (m.error) throw new Error(m.error); const bad = naga.write(m.id, fragment ? 1 : 0, ...give(entry)), out = said(); if (bad) throw new Error(`it cannot be said in GLSL: ${out}`)
    const at = out[0] === '\n' ? -1 : out.indexOf('\n\n'), head = (at < 0 ? '' : out.slice(0, at)).split('\n').map((l) => l.split(' ')), take = (k: string): any => head.filter((l) => l[0] === k).map((l) => [l[1], ...l.slice(2).map(Number)]); let code = out.slice(at < 0 ? 1 : at + 2)
    for (const k in LACKS) if (code.includes(k + '(')) code = code.replace('precision highp int;', (x) => `${x}\n${LACKS[k]}`)
    if (clip) code = code.replaceAll('gl_Position.yz = vec2(-gl_Position.y, gl_Position.z * 2.0 - gl_Position.w);', 'gl_Position.y = -gl_Position.y;') // the card can keep depth as WebGPU does
    m.made.set(key, x = { code, pics: take('t'), blocks: take('u') }); return x
  }
  const make = (d: any): Program => {
    const V = d.vertex, F = d.fragment, p: Program = { d, program: gl.createProgram()!, vs: gl.createShader(gl.VERTEX_SHADER)!, fs: gl.createShader(gl.FRAGMENT_SHADER)!, error: '', done: false, asked: [], blocks: [], pics: [], constant: [], first: null, firstWas: 0, layout: JSON.stringify(V.buffers ?? []), mode: MODES[d.primitive?.topology ?? 'triangle-list'] }
    try {
      p.asked = [translate(V.module, V.entryPoint, false), F ? translate(F.module, F.entryPoint, true) : { code: '#version 300 es\nvoid main() {}\n', pics: [], blocks: [] }]; if (V.module.id >= 0) { naga.forget(V.module.id); V.module.id = -1 }
      for (const [i, s] of [p.vs, p.fs].entries()) { gl.shaderSource(s, p.asked[i].code); gl.compileShader(s); gl.attachShader(p.program, s) } gl.linkProgram(p.program)
    } catch (e) { p.error = (e as Error).message }
    (V.buffers ?? []).forEach((b: any, i: number) => { if (b?.arrayStride === 0) p.constant.push(i, b.attributes[0].shaderLocation) }); return p
  }
  const place: Record<string, number> = {}; let places = 0
  /** Waits until a program is there and finds out where it wants what. */
  const finish = (p: Program): Program => {
    if (p.done) return p; p.done = true; if (!p.error && !gl.getProgramParameter(p.program, gl.LINK_STATUS) && !gl.isContextLost()) p.error = [p.vs, p.fs].map((s) => gl.getShaderInfoLog(s) ?? '').join('\n').trim() || gl.getProgramInfoLog(p.program) || 'it does not link'
    gl.deleteShader(p.vs); gl.deleteShader(p.fs); if (p.error) return p; use(p)
    for (const s of p.asked) {
      for (const [name, g, b] of s.blocks) { const i = gl.getUniformBlockIndex(p.program, name); if (i === gl.INVALID_INDEX) continue; const at = place[`${g} ${b}`] ??= places++; gl.uniformBlockBinding(p.program, i, at); if (!p.blocks.some((x, k) => k % 3 === 0 && x === at)) p.blocks.push(at, g, b) }
      // the engine's own pictures have the same place in all shaders; those of a material come after them
      for (const [name, g, b, sg, sb] of s.pics) {
        const l = gl.getUniformLocation(p.program, name); if (!l) continue; let k = 0; while (k < p.pics.length && !(p.pics[k + 1] === g && p.pics[k + 2] === b)) k += 5
        if (k === p.pics.length) { let at = g ? 17 : b; while (g && p.pics.some((x, j) => j % 5 === 0 && x === at)) at++; if (at >= SPARE) { p.error = 'it reads more pictures than WebGL2 allows'; return p } p.pics.push(at, g, b, sg, sb) } else if (sb >= 0) { p.pics[k + 3] = sg; p.pics[k + 4] = sb } gl.uniform1i(l, p.pics[k])
      }
    }
    p.asked = []; p.first = gl.getUniformLocation(p.program, 'naga_vs_first_instance'); return p
  }
  const createRenderPipeline = (d: any) => { const p = finish(make(d)); if (p.error) fault(`The shader "${d.label}" does not work with WebGL2: ${p.error}`); return p }
  const createRenderPipelineAsync = (d: any) => new Promise((done, bad) => { const p = make(d), look = () => { if (over) return void done(p) /* nobody will draw with it */; if (side && !p.error && !gl.getProgramParameter(p.program, side.COMPLETION_STATUS_KHR)) return void setTimeout(look, 12); finish(p); if (p.error) bad(new Error(`with WebGL2, ${p.error}`)); else done(p) }; setTimeout(look, 0) })
  const use = (p: Program) => { if (program !== p) { gl.useProgram(p.program); program = p } }
  /** How a program mixes, tests and writes. */
  const wear = (p: Program, ref: number) => {
    const d = p.d, s = d.depthStencil, t = d.fragment?.targets?.[0], b = t?.blend, prim = d.primitive ?? {}, cull = prim.cullMode ?? 'none', off = !!(s?.depthBias || s?.depthBiasSlopeScale), f = s?.stencilFront; masks(t ? t.writeMask ?? 15 : 0, !!s?.depthWriteEnabled); worn = p
    able(gl.BLEND, !!b); if (b) { const c = b.color, a = b.alpha; set('mix', c.operation + a.operation, () => gl.blendEquationSeparate(MIX[c.operation ?? 'add'], MIX[a.operation ?? 'add'])); set('blend', `${c.srcFactor} ${c.dstFactor} ${a.srcFactor} ${a.dstFactor}`, () => gl.blendFuncSeparate(FACTORS[c.srcFactor], FACTORS[c.dstFactor], FACTORS[a.srcFactor], FACTORS[a.dstFactor])) }
    able(gl.DEPTH_TEST, !!s && (s.depthCompare !== 'always' || !!s.depthWriteEnabled)); if (s) set('test', s.depthCompare, () => gl.depthFunc(TESTS[s.depthCompare ?? 'always'])); able(gl.POLYGON_OFFSET_FILL, off); if (off) set('offset', `${s.depthBias} ${s.depthBiasSlopeScale}`, () => gl.polygonOffset(s.depthBiasSlopeScale ?? 0, s.depthBias ?? 0))
    able(gl.STENCIL_TEST, !!f); if (f) { gl.stencilFunc(TESTS[f.compare ?? 'always'], ref, s.stencilReadMask ?? 255); gl.stencilOp(STENCIL[f.failOp ?? 'keep'], STENCIL[f.depthFailOp ?? 'keep'], STENCIL[f.passOp ?? 'keep']); gl.stencilMask(s.stencilWriteMask ?? 255) }
    able(gl.CULL_FACE, cull !== 'none'); if (cull !== 'none') set('cull', cull, () => gl.cullFace(cull === 'front' ? gl.FRONT : gl.BACK)); const cw = prim.frontFace === 'cw'; set('front', cw, () => gl.frontFace(cw ? gl.CCW : gl.CW)) // the picture is upside down, and so are its triangles
  }
  /** Says where in a buffer the attributes of a program lie. */
  const point = (l: any, b: Buf, from: number) => {
    gl.bindBuffer(gl.ARRAY_BUFFER, b.gl); for (const { format, offset, shaderLocation: to } of l.attributes) {
      const [, kind, bits, n = 1] = /^([a-z]+)(8|16|32)(?:x(\d))?$/.exec(format)!, type = kind === 'float' ? bits === '16' ? F16 : F32 : kind[0] === 'u' ? bits === '8' ? U8 : bits === '16' ? U16 : U32 : bits === '8' ? S8 : bits === '16' ? S16 : S32; gl.enableVertexAttribArray(to)
      if (kind.endsWith('int')) gl.vertexAttribIPointer(to, +n, type, l.arrayStride, from + offset); else gl.vertexAttribPointer(to, +n, type, kind.endsWith('norm'), l.arrayStride, from + offset); if (l.stepMode === 'instance') gl.vertexAttribDivisor(to, 1)
    }
  }
  /** Where a program finds its corners. skip: the first copy that is drawn; WebGL2 always begins with the first in the buffer, so the pointers move on. */
  const corners = (p: Program, vb: Buf[], vo: number[], ix: Buf | null, skip: number) => {
    const list: any[] = p.d.vertex.buffers ?? []; let key = `${p.layout}|${ix ? ix.id : 0}`; for (let i = 0; i < list.length; i++) if (list[i].arrayStride) key += `,${vb[i].id} ${vo[i]}`
    let a = arrays.get(key); if (a) { if (key !== arrayKey) wearArray(a, key); if (a.skip === undefined || a.skip === skip) return }
    else { a = gl.createVertexArray()! as Corners; arrays.set(key, a); wearArray(a, key); if (ix) { gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ix.gl); ix.arrays.add(key) } list.forEach((l, i) => { if (l.arrayStride) { vb[i].arrays.add(key); if (l.stepMode !== 'instance') point(l, vb[i], vo[i]) } }) }
    list.forEach((l, i) => { if (l.arrayStride && l.stepMode === 'instance') { point(l, vb[i], vo[i] + skip * l.arrayStride); a.skip = skip } })
  }

  // ---- targets ----
  const target = (colors: View[], depth?: View, slice = 0) => {
    const id = (v: View) => `${v.tex.id} ${v.level} ${v.layer}`, key = `${colors.map(id).join()} ${slice}|${depth ? id(depth) : ''}`; let f = frames.get(key); if (f) return f; f = gl.createFramebuffer()!; frames.set(key, f); gl.bindFramebuffer(gl.FRAMEBUFFER, f)
    const on = (point: number, v: View, slice: number) => { const t = v.tex; t.frames.add(key); if (t.target === gl.TEXTURE_2D || t.target === gl.TEXTURE_CUBE_MAP) gl.framebufferTexture2D(gl.FRAMEBUFFER, point, t.target === gl.TEXTURE_2D ? t.target : gl.TEXTURE_CUBE_MAP_POSITIVE_X + v.layer, t.gl, v.level); else gl.framebufferTextureLayer(gl.FRAMEBUFFER, point, t.gl, v.level, t.target === gl.TEXTURE_3D ? slice : v.layer) }
    colors.forEach((v, i) => on(gl.COLOR_ATTACHMENT0 + i, v, slice)); if (depth) on(depth.tex.format.includes('stencil') ? gl.DEPTH_STENCIL_ATTACHMENT : gl.DEPTH_ATTACHMENT, depth, 0); gl.drawBuffers(colors.length ? colors.map((_, i) => gl.COLOR_ATTACHMENT0 + i) : [gl.NONE])
    const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER), t = (colors[0] ?? depth).tex; if (ok !== gl.FRAMEBUFFER_COMPLETE) fault(`WebGL2 cannot draw on "${t.label}" (${t.format}, ${ok}).`); gl.bindFramebuffer(gl.FRAMEBUFFER, frame); return f
  }
  const onto = (f: WebGLFramebuffer | null) => { gl.bindFramebuffer(gl.FRAMEBUFFER, frame = f) }
  /** Copies one picture onto another of the same kind, or turned over onto the screen. */
  const blit = (a: WebGLFramebuffer, b: WebGLFramebuffer | null, w: number, h: number, what: number) => { const was = frame; cut(false); masks(15, true); worn = null; gl.bindFramebuffer(gl.READ_FRAMEBUFFER, a); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, b); gl.blitFramebuffer(0, 0, w, h, 0, b ? 0 : h, w, b ? h : 0, what, gl.NEAREST); onto(was) }

  // ---- playing what was written down ----
  const play = (ops: any[]) => {
    let p: Program | null = null, ref = 0, ix: Buf | null = null, wide = false, held: Tex | null = null, twin = false, trimmed = false, i = 0; const groups: Group[] = [], moves: (number[] | undefined)[] = [], vb: Buf[] = [], vo: number[] = []
    /** The depth that is tested may not be read as well: a copy is. */
    const other = (t: Tex): Tex => { t.twin ??= createTexture({ label: 'depth to read', size: [t.width, t.height], format: t.format, usage: 0 }); if (!twin) { twin = true; blit(target([], t.createView()), target([], t.twin.createView()), t.width, t.height, gl.DEPTH_BUFFER_BIT); cut(trimmed) } return t.twin }
    const ready = (first: number): boolean => {
      const q = p; if (!q || q.error) return false; use(q); const { blocks: B, pics: T, constant: K } = q
      for (let k = 0; k < B.length; k += 3) { const at = B[k], g = groups[B[k + 1]], r = g?.map.get(B[k + 2]); if (!r) return false; const b: Buf = r.buffer, move = g.layout.moves.indexOf(B[k + 2]), o = (r.offset ?? 0) + (move < 0 ? 0 : moves[B[k + 1]]![move]); if (blockOn[at] !== b || blockAt[at] !== o) { gl.bindBufferRange(gl.UNIFORM_BUFFER, at, b.gl, o, r.size ?? b.size - o); blockOn[at] = b; blockAt[at] = o } }
      for (let k = 0; k < T.length; k += 5) {
        const at = T[k], r = groups[T[k + 1]]?.map.get(T[k + 2]); if (!r) return false; let t: Tex = r.buffer ? r.buffer.rows : r.tex, l = r.buffer || r.levels === t.mipLevelCount ? `0 ${t.mipLevelCount}` : `${r.level} ${r.levels}`; if (t === held) { t = other(t); l = t.levels }
        show(at, t); if (t.levels !== l) { t.levels = l; const [a, n] = l.split(' '); gl.texParameteri(t.target, gl.TEXTURE_BASE_LEVEL, +a); gl.texParameteri(t.target, gl.TEXTURE_MAX_LEVEL, +a + +n - 1) }
        const s = T[k + 4] < 0 ? null : groups[T[k + 3]]?.map.get(T[k + 4]) ?? null; if (samplerOn[at] !== s) { gl.bindSampler(at, s); samplerOn[at] = s }
      }
      if (worn !== q || q.d.depthStencil?.stencilFront) wear(q, ref); corners(q, vb, vo, ix, first)
      for (let k = 0; k < K.length; k += 2) { const n = vo[K[k]] / 4 /* number i lies at place i */; set('c' + K[k + 1], n, () => gl.vertexAttribI4ui(K[k + 1], n, 0, 0, 0)) } if (q.first && q.firstWas !== first) gl.uniform1ui(q.first, q.firstWas = first); return true
    }
    while (i < ops.length) switch (ops[i++]) {
      case 'pass': {
        const d = ops[i++], C = d.colorAttachments.filter(Boolean), D = d.depthStencilAttachment, v: View = C[0]?.view ?? D.view, num = (x: any) => Array.isArray(x) ? x : x ? [x.r, x.g, x.b, x.a] : [0, 0, 0, 0]; onto(target(C.map((c: any) => c.view), D?.view, C[0]?.depthSlice)); gl.viewport(0, 0, max(1, v.tex.width >> v.level), max(1, v.tex.height >> v.level)); cut(trimmed = false)
        held = D?.depthReadOnly ? D.view.tex : null; twin = false; p = worn = ix = null; groups.length = 0; masks(15, true); C.forEach((c: any, k: number) => { if (c.loadOp === 'clear') gl.clearBufferfv(gl.COLOR, k, num(c.clearValue)) }); if (D?.depthLoadOp === 'clear') gl.clearBufferfv(gl.DEPTH, 0, [D.depthClearValue ?? 0]); if (D?.stencilLoadOp === 'clear') { gl.stencilMask(255); gl.clearBufferiv(gl.STENCIL, 0, [D.stencilClearValue ?? 0]) } break
      }
      case 'end': held = null; break
      case 'program': p = ops[i++]; break
      case 'group': { const n = ops[i++]; groups[n] = ops[i++]; moves[n] = ops[i++]; break }
      case 'corners': { const n = ops[i++]; vb[n] = ops[i++]; vo[n] = ops[i++]; break }
      case 'index': ix = ops[i++]; wide = ops[i++] === 'uint32'; break
      case 'view': gl.viewport(ops[i], ops[i + 1], ops[i + 2], ops[i + 3]); i += 4; break
      case 'trim': cut(trimmed = true); gl.scissor(ops[i], ops[i + 1], ops[i + 2], ops[i + 3]); i += 4; break
      case 'ref': ref = ops[i++]; break
      case 'draw': { const n = ops[i++], many = ops[i++], from = ops[i++], first = ops[i++], was = ix; ix = null; if (ready(first)) if (many === 1) gl.drawArrays(p!.mode, from, n); else gl.drawArraysInstanced(p!.mode, from, n, many); ix = was; break }
      case 'indexed': { const n = ops[i++], many = ops[i++], from = ops[i++] * (wide ? 4 : 2), first = ops[i++]; if (ready(first)) if (many === 1) gl.drawElements(p!.mode, n, wide ? U32 : U16, from); else gl.drawElementsInstanced(p!.mode, n, wide ? U32 : U16, from, many); break }
      case 'halve': { const t: Tex = ops[i++], l = `0 ${t.mipLevelCount}`; spare(t); if (t.levels !== l) { t.levels = l; gl.texParameteri(t.target, gl.TEXTURE_BASE_LEVEL, 0); gl.texParameteri(t.target, gl.TEXTURE_MAX_LEVEL, t.mipLevelCount - 1) } gl.generateMipmap(t.target); break }
      case 'read': read(ops[i++], ops[i++], ops[i++]); break
      case 'copy': { const a: Buf = ops[i++], from = ops[i++], b: Buf = ops[i++], to = ops[i++], n = ops[i++]; if (!a.gl || !b.gl) break; gl.bindBuffer(gl.COPY_READ_BUFFER, a.gl); gl.bindBuffer(gl.COPY_WRITE_BUFFER, b.gl); gl.copyBufferSubData(gl.COPY_READ_BUFFER, gl.COPY_WRITE_BUFFER, from, to, n); break }
    }
  }
  const read = (a: any, to: any, [w, h = 1]: number[]) => {
    const t: Tex = a.texture, [x = 0, y = 0, z = 0] = a.origin ?? [], [, f, type] = FORMAT[t.format], A = ARRAY[type], n = EACH[f], small = type === U8, out = new A(to.buffer.copy.buffer), row = (to.bytesPerRow ?? w * n * A.BYTES_PER_ELEMENT) / A.BYTES_PER_ELEMENT, got: Uint8Array | Float32Array = small ? new Uint8Array(w * h * 4) : new Float32Array(w * h * 4)
    onto(target([t.createView({ baseMipLevel: a.mipLevel ?? 0, baseArrayLayer: z })])); gl.readPixels(x, y, w, h, RGBA, small ? U8 : F32, got); for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) for (let k = 0; k < n; k++) { const v = got[(r * w + c) * 4 + k]; out[r * row + c * n + k] = type === F16 ? half(v) : v }
  }
  const createCommandEncoder = () => {
    const ops: any[] = [], pass = {
      setPipeline: (p: Program) => { ops.push('program', p) }, setBindGroup: (n: number, g: Group, moves?: number[]) => { ops.push('group', n, g, moves) }, setVertexBuffer: (n: number, b: Buf, at = 0) => { ops.push('corners', n, b, at) }, setIndexBuffer: (b: Buf, f: string) => { ops.push('index', b, f) },
      setViewport: (x: number, y: number, w: number, h: number) => { ops.push('view', x, y, w, h) }, setScissorRect: (x: number, y: number, w: number, h: number) => { ops.push('trim', x, y, w, h) }, setStencilReference: (n: number) => { ops.push('ref', n) },
      draw: (n: number, many = 1, from = 0, first = 0) => { ops.push('draw', n, many, from, first) }, drawIndexed: (n: number, many = 1, from = 0, _base = 0, first = 0) => { ops.push('indexed', n, many, from, first) }, end: () => { ops.push('end') },
    }
    return { beginRenderPass: (d: any) => { ops.push('pass', d); return pass }, halve: (t: Tex) => { ops.push('halve', t) }, copyTextureToBuffer: (a: any, b: any, size: any) => { ops.push('read', a, b, size) }, copyBufferToBuffer: (a: Buf, from: number, b: Buf, to: number, n: number) => { ops.push('copy', a, from, b, to, n) }, beginComputePass: compute, finish: () => ops }
  }
  const compute = () => { throw new Error('This browser draws with WebGL2, which cannot compute. Ask g.render.gpu.card.kind first, and do without.') }

  // ---- the screen ----
  let screen: Tex | undefined, drawn = false
  const context = { configure() {}, unconfigure() {}, canvas, getCurrentTexture: () => { const { width: w, height: h } = canvas; if (screen?.width !== w || screen.height !== h) { screen?.destroy(); screen = createTexture({ label: 'screen', size: [w, h], format: 'rgba8unorm', usage: 0 }) } drawn = true; return screen } }
  const submit = (list: any[][]) => { for (const ops of list) play(ops); if (drawn && screen) { drawn = false; blit(target([screen.createView()]), null, screen.width, screen.height, gl.COLOR_BUFFER_BIT) } }
  const onSubmittedWorkDone = () => new Promise<void>((done) => { const s = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); const look = () => { if (s && !gl.isContextLost() && gl.clientWaitSync(s, 0, 0) === gl.TIMEOUT_EXPIRED) return void setTimeout(look, 2); gl.deleteSync(s); done() }; look() })
  Object.assign(device, {
    label: 'geco', onuncapturederror: null, lost: new Promise((r) => canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); r({ reason: 'unknown', message: 'The browser took the graphics card away.' }) })), destroy: () => { away?.loseContext(); setTimeout(() => away?.restoreContext(), 100) /* after a real loss the browser does that by itself */ },
    features: new Set(['depth32float-stencil8', 'rg11b10ufloat-renderable', ...(has('OES_texture_float_linear') ? ['float32-filterable'] : []), ...(has('EXT_float_blend') ? ['float32-blendable'] : [])]),
    limits: { maxTextureDimension2D: P(gl.MAX_TEXTURE_SIZE), maxTextureDimension3D: P(gl.MAX_3D_TEXTURE_SIZE), maxTextureArrayLayers: P(gl.MAX_ARRAY_TEXTURE_LAYERS), maxSampledTexturesPerShaderStage: P(gl.MAX_TEXTURE_IMAGE_UNITS), minUniformBufferOffsetAlignment: P(gl.UNIFORM_BUFFER_OFFSET_ALIGNMENT), maxUniformBufferBindingSize: P(gl.MAX_UNIFORM_BLOCK_SIZE), maxVertexAttributes: P(gl.MAX_VERTEX_ATTRIBS), maxStorageBuffersPerShaderStage: 0, maxStorageTexturesPerShaderStage: 0 },
    queue: { writeBuffer, writeTexture, copyExternalImageToTexture, submit, onSubmittedWorkDone }, createBuffer, createTexture, createSampler, createShaderModule, createRenderPipeline, createRenderPipelineAsync, createCommandEncoder, createComputePipeline: compute, createComputePipelineAsync: compute, createQuerySet: compute, createPipelineLayout: (d: any) => d,
    createBindGroupLayout: (d: any) => ({ moves: d.entries.filter((e: any) => e.buffer?.hasDynamicOffset).map((e: any) => e.binding).sort((a: number, b: number) => a - b) }), createBindGroup: (d: any): Group => ({ layout: d.layout, map: new Map(d.entries.map((e: any) => [e.binding, e.resource])) }),
  })
  return { device, context: context as unknown as GPUCanvasContext, about }
}
const f32 = new Float32Array(1), u32 = new Uint32Array(f32.buffer)
/** A number in sixteen bits. */
function half(v: number) { f32[0] = v; const x = u32[0], s = x >>> 16 & 0x8000, e = (x >>> 23 & 255) - 112; return e <= 0 ? s : e >= 31 ? s | 0x7BFF : s | e << 10 | x >>> 13 & 1023 }
