// The graphics card of this machine, asked for once, before anything is unpacked. The engine draws with WebGPU; where a browser has none, a stand-in does the same with WebGL2 (webgl.ts).
import { fail, report, warn } from '../core/errors'
import { standIn } from './webgl'

export interface Card {
  /** 'webgpu', or 'webgl2' for the stand-in, which has no compute and no storage buffers. */ kind: 'webgpu' | 'webgl2'
  device: GPUDevice; canvas: HTMLCanvasElement; context: GPUCanvasContext
  /** What the canvas is made of. */ format: GPUTextureFormat
  /** The canvas takes light that is brighter than white, for displays that can show it (HDR). */ glow: boolean
  /** The picture quality this machine can keep up at first; what it really does is measured later. */ name: 'low' | 'medium' | 'high'
  /** There is no graphics card and the processor draws. */ software: boolean
  phone: boolean
  /** Pictures can be packed to a quarter of their size on it, while the game loads: see pack.ts. Where the processor draws, that would take too long. */ packs: boolean
  /** Maker and family, as far as the browser tells: 'nvidia lovelace'. */ about: string
}
/** A promise of the card broke because the card itself is gone. Nobody has made a mistake then: whatever takes its place is given everything anew. */
export const cardGone = (e: any) => !e?.message || e.name === 'AbortError' || /Instance (dropped|reference)|(device|context|instance)(?: "[^"]*"\])? (is|was|has been) (lost|destroyed|dropped)/i.test(e.message)
/** What the engine uses where it is there. */
const WANTED = ['timestamp-query', 'float32-filterable', 'float32-blendable', 'rg11b10ufloat-renderable', 'indirect-first-instance', 'texture-compression-bc', 'texture-compression-etc2', 'texture-compression-astc', 'shader-f16', 'subgroups', 'depth32float-stencil8', 'depth-clip-control', 'bgra8unorm-storage', 'clip-distances', 'dual-source-blending'] as GPUFeatureName[]
const LIMITS = ['maxTextureDimension2D', 'maxTextureDimension3D', 'maxTextureArrayLayers', 'maxSampledTexturesPerShaderStage', 'maxSamplersPerShaderStage', 'maxStorageBuffersPerShaderStage', 'maxStorageTexturesPerShaderStage', 'maxStorageBufferBindingSize', 'maxUniformBufferBindingSize', 'maxBufferSize', 'maxVertexBuffers', 'maxVertexAttributes', 'maxInterStageShaderVariables', 'maxColorAttachments', 'maxColorAttachmentBytesPerSample', 'maxComputeWorkgroupStorageSize', 'maxComputeInvocationsPerWorkgroup', 'maxComputeWorkgroupSizeX', 'maxComputeWorkgroupSizeY', 'maxComputeWorkgroupSizeZ'] as const

let found: Card | undefined, asked: Promise<Card> | undefined
/** The card, once openCard() has found it. */
export function card(): Card { return found ?? fail('The graphics card has not been asked for yet.', 'Wait for openCard() first; game() does so before anything else.') }
/** bytes: gives a file that is packed in the page. */
export const openCard = (bytes: Bytes) => asked ??= open(bytes)

const phoneLike = () => { const ua = navigator.userAgent; return /android|iphone|ipad|mobile/i.test(ua) || (navigator.maxTouchPoints > 2 && /mac/i.test(ua)) }
/** How good a picture to begin with. Browsers name only the maker and the family; phones are told apart by memory and cores as well. */
function grade(vendor: string, family: string, phone: boolean, software: boolean): Card['name'] {
  if (software) return 'low'; const roomy = ((navigator as any).deviceMemory ?? 8) >= 6 && (navigator.hardwareConcurrency ?? 8) >= 6
  if (!phone) return /intel/.test(vendor) && !/xe-\w*hpg/.test(family) ? 'medium' : 'high'
  if (/apple/.test(vendor)) return 'medium'
  return /adreno-[78]|immortalis|valhall|5th-gen|xclipse|rdna/.test(family + vendor) && roomy ? 'medium' : 'low'
}
const display = globalThis.matchMedia?.('(dynamic-range: high)')
/** Can light brighter than white be shown right now? That changes when the window moves to another display. */
export const glowing = () => !!found?.glow && (tool.glow || display?.matches)
type Bytes = (name: string) => Promise<Uint8Array>
let unpack: Bytes
const tool: any = (globalThis as any).__GECO_TOOL ?? {}
async function open(bytes: Bytes): Promise<Card> {
  unpack = bytes; const plain = tool.webgl || new URLSearchParams(location.search).has('webgl'), until = performance.now() + 7000
  for (;;) {
    const canvas = document.createElement('canvas'); let first: Card | null = null
    if (!plain && navigator.gpu) try { first = await webgpu(canvas) } catch (e) { warn(`WebGPU is there but did not start (${(e as Error).message}).`, 'The game is drawn with WebGL2 instead.') }
    first ??= await webgl(navigator.gpu ? document.createElement('canvas') : canvas); if (first) return found = first
    if (!navigator.gpu || performance.now() > until) break; await new Promise((r) => setTimeout(r, 500)) // the system may have taken the card away a moment ago: then the browser has none for some seconds
  }
  return fail('This browser cannot draw 3D graphics: it has neither WebGPU nor WebGL2, or they are switched off.', 'Open the game in an up-to-date Chrome, Edge, Firefox or Safari, and turn on hardware acceleration.')
}
async function webgpu(canvas: HTMLCanvasElement): Promise<Card | null> {
  const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' }).catch(() => null); if (!adapter) return null
  const requiredLimits: Record<string, number> = {}; for (const k of LIMITS) { const v = (adapter.limits as any)[k]; if (typeof v === 'number') requiredLimits[k] = v }
  if (tool.hold) delete requiredLimits.maxSampledTexturesPerShaderStage // a shader that reads more than 16 pictures would be drawn here and refused by many a phone: whoever tests a game is told
  const device = await adapter.requestDevice({ label: 'geco', requiredFeatures: WANTED.filter((f) => adapter.features.has(f)), requiredLimits }), context = canvas.getContext('webgpu'); if (!context) { device.destroy(); return null }
  const { vendor = '', architecture = '', description = '' } = adapter.info ?? {}, who = `${vendor} ${architecture} ${description}`.toLowerCase(), software = /swiftshader|llvmpipe|basic render|microsoft/.test(who) || !!(adapter as any).isFallbackAdapter || !!(adapter.info as any)?.isFallbackAdapter, phone = phoneLike(), has = (f: string) => device.features.has(f as GPUFeatureName)
  const o = { device, format: navigator.gpu.getPreferredCanvasFormat(), alphaMode: 'opaque' as const, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC }; let glow = !!(tool.glow ?? (!tool.hold && display?.matches))
  if (glow) { context.configure({ ...o, format: 'rgba16float', toneMapping: { mode: 'extended' } } as GPUCanvasConfiguration); glow = (context.getConfiguration?.() as any)?.toneMapping?.mode === 'extended' /* a browser that does not know it leaves it out */ }
  if (!glow) context.configure(o); listen(device)
  return { kind: 'webgpu', device, canvas, context, format: glow ? 'rgba16float' : o.format, glow, name: grade(vendor.toLowerCase(), architecture.toLowerCase(), phone, software), software, phone, packs: (has('texture-compression-bc') || has('texture-compression-astc') && has('texture-compression-etc2')) && !!(tool.pack ?? !software), about: `${vendor} ${architecture}`.trim() }
}
async function webgl(canvas: HTMLCanvasElement): Promise<Card | null> {
  const gl = await standIn(canvas, !!tool.hold, () => unpack('wgsl')); if (!gl) return null; const who = gl.about.toLowerCase(), software = /swiftshader|llvmpipe|software|basic render/.test(who), phone = phoneLike(); listen(gl.device)
  return { kind: 'webgl2', device: gl.device, canvas, context: gl.context, format: 'rgba8unorm', glow: false, name: software || phone ? 'low' : /intel/.test(who) && !/arc/.test(who) ? 'low' : 'medium', software, phone, packs: false, about: gl.about }
}
/** Drivers crash, and phones take the card away from pages that nobody looks at. This asks for it again, on the same canvas, for some seconds. False if it does not come back. */
export async function reopen(seconds = 15): Promise<boolean> {
  const c = card(), until = performance.now() + seconds * 1000, wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
  if (c.kind === 'webgl2' && (c.canvas.getContext('webgl2') as WebGL2RenderingContext).isContextLost()) await Promise.race([new Promise((r) => c.canvas.addEventListener('webglcontextrestored', r, { once: true })), wait(seconds * 1000)])
  for (;;) { const next = await (c.kind === 'webgpu' ? webgpu(c.canvas) : webgl(c.canvas)).catch(() => null); if (next) { Object.assign(c, next); return true } if (performance.now() > until) return false; await wait(400) }
}
/** Mistakes that only the card sees are reported like any other. The same one again and again is told once. */
function listen(device: GPUDevice) {
  const told = new Set<string>()
  device.onuncapturederror = (e) => { e.preventDefault?.(); const text = e.error.message; if (/is invalid due to a previous error|Error while parsing WGSL/.test(text) || cardGone(e.error)) return /* its cause is told already */; const key = text.replace(/\d+/g, '#').slice(0, 160); if (told.has(key) || told.size > 12) return; told.add(key); report(new Error(`The graphics card refused something: ${text.trim()}\n  Fix: it names the shader, picture or buffer it means. If that is one of yours, correct it; if not, it is a mistake of the engine.`)) }
}
