// Everything the engine keeps on the graphics card, and the way it draws. One buffer holds what is known of all things, so drawing one more is a single short call;
// all passes of a picture go into one recording that is handed over at once.
import { Matrix4, Object3D, Texture, type BufferGeometry, type Material } from 'three'
import { fail, report } from '../core/errors'
import { Book } from './book'
import { cardGone, type Card } from './card'
import { Common } from './common'
import { Chooser } from './copies'
import { fillGlobals, globalsBlock, PICTURES, type EyeValues } from './globals'
import { Packer } from './pack'
import { Pictures, stamp, type Canvas, type Pic } from './pictures'
import { layoutOf, Shapes, type Layout, type Shape, type Stream } from './shapes'
import { Dress, readProgram, type Program, type Way, type Wearer } from './shader'
import type { Block } from './wgsl'
import './parts'

const NOTHING = { airMap: { value: null }, cloudMap: { value: null }, roofMap: { value: null }, envMap: { value: null } }
/** Floats per thing: seven times four, see Obj in parts.ts. */
export const OBJ = 28
/** Most lamps of a picture where there are no storage buffers: see parts.ts. */
export const LAMPS = 16
/** What a shader will take a picture for whose pixels are not there yet. */
const flatOrNot = (t: any) => `texture_${t?.isCubeTexture ? 'cube' : t?.isData3DTexture ? '3d' : t?.isDataArrayTexture ? '2d_array' : '2d'}<f32>`
const EYES = 96
export interface Pipe { made: GPURenderPipeline | null; /** @internal It writes down how far away things are: its material may say something else by now, while the next shader is on its way. */ deep?: boolean; asked?: Promise<void>; /** @internal It waits in line; this has it translated at once. */ start?: () => void; /** It has a mistake and never draws: one faulty pipeline in a recording and the card throws the whole picture away. */ dead?: boolean; /** @internal It has drawn: see fresh(). */ used?: boolean; /** @internal Somebody will have it draw as soon as it is there. */ tried?: boolean; /** @internal Its text. */ of?: Program }
/** So many shaders at once are translated beside the game, on threads of the browser's own. */ const HANDS = Math.max(4, Math.min(12, (globalThis.navigator?.hardwareConcurrency ?? 8) >> 1))
const NONE: Pipe = { made: null }, NOT_YET = undefined as unknown as GPUShaderModule /* until the browser is to read it */
/** The pictures of bind group 0 that change with what is being drawn. Left out, a blank stands in. */
export interface Shared { sunMap?: GPUTextureView; lampMap?: GPUTextureView; sceneColor?: GPUTextureView; sceneDepth?: GPUTextureView; airGrid?: GPUTextureView }

export class Gpu {
  device!: GPUDevice; readonly pictures: Pictures; readonly shapes: Shapes; /** How many lamps a picture can have at all. */ mostLamps = 0
  /** Counts recordings. */ frame = 1
  /** Draw calls (a batch counts as one; pieces: the shapes in them), triangles and passes of the last picture; waits: solid things in sight that were left out, because their shaders are not there yet. */ readonly count = { calls: 0, pieces: 0, triangles: 0, passes: 0, things: 0, waits: 0 }; readonly shown = { ...this.count }
  /** Shaders are waited for: while a tool holds the time, or a scene is made ready. In play a thing appears as soon as its shader is there, and nothing stands still. */ patient = false
  /**
   * Switches for #if that hold for all shaders at once, so that none carries what nobody needs right now: half the text means half the time to translate it, and fewer things to work out for every pixel. Pipeline.turn changes them.
   * SOFT: soft edges of sun shadows (the finer qualities). SUN: there is one. COVER: snow or water lies about. TIDE: a sea or lakes that wet what stands in them. CONES: lamps that shine one way, and their shadows. ROOF: something keeps the sky off some places.
   * AIR: light can be seen on its way through the air, and banks of fog (render/air.ts).
   * LV_CUT: a level is cut open from above; a shader that may leave pixels out keeps many cards from skipping what is hidden behind other things. LV_SUN: the sun shines in at its windows. LV_AGE: it is worn or mouldy. LV_YEARS: not all of its rooms are of the same age.
   * NEAR: things that stand close to each other darken and light each other (render/bounce.ts). SHINE: what is wet or polished mirrors what stands around it (mirrored() in parts.ts). SEASON: leaves and grass wear the colours of a season (world/season.ts).
   * VEIL: ash, frost or the like lies on some of the land (world/veil.ts). PRINTS: feet and wheels leave dents in soft ground (world/prints.ts).
   */
  readonly turns = { SOFT: false, SUN: true, COVER: false, TIDE: false, CONES: false, ROOF: false, LV_CUT: false, LV_SUN: false, LV_AGE: false, NEAR: false, AIR: false, SHINE: false, LV_YEARS: false, SEASON: false, GATES: false, VEIL: false, PRINTS: false }
  /** The same as a key. */ get turned() { const t = this.turns, r = this.common ? 1 : 0; return +t.SOFT | +t.SUN << 1 | +t.COVER << 2 | +t.CONES << 3 | +t.ROOF << 4 | (+t.LV_CUT & r) << 5 | (+t.LV_SUN & r) << 6 | (+t.LV_AGE & r) << 7 | +t.TIDE << 8 | +t.NEAR << 9 | +t.AIR << 10 | +t.SHINE << 11 | (+t.LV_YEARS & r) << 12 | +t.SEASON << 13 | +t.GATES << 14 | +t.VEIL << 15 | +t.PRINTS << 16 }
  /** Seconds since the scene began, as the renderer says, and the shaders of materials that were first asked for later than a second into it: on a player's machine such a thing shows up a moment late. */ clockNow = 0; readonly late = new Map<string, number>(); /** @internal what is asked for now is meant for later */ foreseen = false
  /** Milliseconds the card needed for the last picture it told us about; 0 where it cannot say. */ time = 0
  private recording!: GPUCommandEncoder; private bench?: GPUComputePassEncoder; private layouts = new Map<string, GPUBindGroupLayout>(); private programs = new Map<string, Program>(); private pipes = new Map<string, Pipe>(); private dresses = new Map<Material, Dress>(); private pipeLayouts = new Map<string, GPUPipelineLayout>()
  readonly eyeBlock: Block = globalsBlock(); private eyeStep = 256; private eyes!: GPUBuffer; private eyeAt = 0; /** The values of all eyes as they lie on the card, and from where to where they have still to go there. */ private eyeList = new Float32Array(0); private readonly eyeNews: [number, number] = [Infinity, 0]
  /** @internal what is known of all things, and the same on the card */ things = new Float32Array(OBJ * 256); thingsOn!: GPUBuffer; private free: number[] = []; private freeRuns = new Map<number, number[]>(); private top = 0; /** Of every 64 things: has one of them changed? */ private stale = new Uint8Array(0)
  /** @internal rows of the matrices of all bones */ bones = new Float32Array(4 * 1024); private bonesOn!: GPUBuffer; private boneTop = 0; private boneFree = new Map<number, number[]>(); private boneDirty: [number, number] = [Infinity, 0]
  /** @internal numbers of the copies that this picture shows of its batches: every draw call takes a stretch of them */ copies = new Uint32Array(4096); copiesOn!: GPUBuffer; private copied = 0
  /** What shaders may look up of places on the land, once somebody has written into it: see book.ts. */ get book() { return this.leaves ??= new Book(this) } private leaves?: Book; private unwritten?: GPUBuffer /* in its place until then */
  /** @internal What of it there is in this scene: a region somewhere, dents of feet. */ readonly wants = { veil: false, prints: false }
  /** @internal A buffer that all things read is another one. */ bound() { this.groups0.clear() }
  lampList!: GPUBuffer; lampGrid!: GPUBuffer; /** @internal Has the card find out by itself which copies of a shape are drawn. */ readonly chooser: Chooser
  /** What the whole scene tells everything lit in it: a level that lights whoever stands inside. */ common?: Common
  /**
   * What the engine gives a shader beside its own things: to effects over the whole picture and to compute shaders; and to things in a scene (thingLayouts). Solid ones and their shadows cannot read the
   * depth they are drawn into, so they do not get it: some cards allow a shader no more than 16 pictures in all, and a rich ground needs half of them for itself.
   */
  layout0!: GPUBindGroupLayout; private thingLayouts!: Record<Way, GPUBindGroupLayout>; private groups0 = new Map<string, GPUBindGroup>(); /** The last few of them, by all that they hold: every pass asks for one. */ private readonly lately: { of: unknown[]; group: GPUBindGroup }[] = []; private blanks = new Map<string, Pic>(); private viewIds = new WeakMap<object, number>()
  private queries?: { set: GPUQuerySet; out: GPUBuffer; read: GPUBuffer; busy: boolean }; private timed = false
  constructor(readonly card: Card) { this.pictures = new Pictures(card.device, card.kind === 'webgl2'); this.shapes = new Shapes(card.device, (x) => this.pictures.later(x), (b) => this.here(b), () => this.gentle && !this.hurry); this.chooser = new Chooser(this); this.start() }
  /** Begins on the card's device: at first, and again when the old one was lost and another took its place. Then whatever only the card had is gone. Geometries, pictures of materials and shaders are sent when they are next needed. */
  start() {
    const { card } = this, again = !!this.device, d = this.device = card.device, align = Math.max(256, d.limits.minUniformBufferOffsetAlignment); this.mostLamps = card.kind === 'webgl2' ? LAMPS : 4096
    if (again) { for (const x of [...this.dresses.values()]) x.leave(); for (const m of [this.layouts, this.programs, this.pipes, this.dresses, this.pipeLayouts, this.groups0, this.blanks, this.scraps]) m.clear(); this.todo.length = this.first.length = 0; this.asked.clear(); this.line = []; this.busy = this.reading = 0; this.viewIds = new WeakMap(); this.bad = new WeakSet(); this.waiting = 0; this.queries = undefined; this.shapes.start(d); this.pictures.start(d, card.kind === 'webgl2') }
    this.pictures.packer = card.packs ? new Packer(d, this.pictures) : undefined
    this.eyeBlock.anew(); this.eyeStep = Math.ceil(this.eyeBlock.size * 4 / align) * align; this.eyeList = new Float32Array(this.eyeStep * EYES / 4); this.eyeNews[0] = Infinity; this.eyeNews[1] = 0; this.eyes = d.createBuffer({ label: 'eyes', size: this.eyeStep * EYES, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST })
    const V = GPUShaderStage.VERTEX, F = GPUShaderStage.FRAGMENT, C = GPUShaderStage.COMPUTE, gl = card.kind === 'webgl2', tex = (binding: number, viewDimension: GPUTextureViewDimension, sampleType: GPUTextureSampleType = 'float') => ({ binding, visibility: V | F | C, texture: { viewDimension, sampleType } })
    const entries: GPUBindGroupLayoutEntry[] = [
      { binding: 0, visibility: V | F | C, buffer: { hasDynamicOffset: true, minBindingSize: this.eyeBlock.size * 4 } }, { binding: 1, visibility: V | F, buffer: { type: 'read-only-storage' } }, { binding: 2, visibility: V | F, buffer: { type: 'read-only-storage' } }, { binding: 3, visibility: V | F | C, buffer: { type: gl ? 'uniform' : 'read-only-storage' } }, ...(gl ? [] : [{ binding: 4, visibility: V | F | C, buffer: { type: 'read-only-storage' as const } }]),
      tex(5, '2d-array', 'depth'), { binding: 6, visibility: V | F | C, sampler: { type: 'comparison' } }, tex(7, '2d-array', 'depth'), tex(8, 'cube'), { binding: 10, visibility: V | F | C, sampler: {} }, { binding: 11, visibility: V | F | C, sampler: {} }, { binding: 17, visibility: V | F | C, sampler: { type: 'non-filtering' } }, tex(12, '2d'), tex(13, '2d'), tex(14, '2d'), tex(15, '2d'), tex(16, '2d', 'depth'),
    ], air = gl ? [] : [tex(18, '3d')], book: GPUBindGroupLayoutEntry = { binding: 9, visibility: V | F, buffer: { type: 'read-only-storage' } }, solid = d.createBindGroupLayout({ label: 'globals of solid things', entries: [...entries.filter((e) => e.binding !== 16), book, ...air] })
    this.layout0 = d.createBindGroupLayout({ label: 'globals', entries }); this.thingLayouts = { solid, shadow: solid, skin: solid, late: d.createBindGroupLayout({ label: 'globals of late things', entries: [...entries, book, ...air] }) }
    this.thingsOn = this.bonesOn = this.copiesOn = this.lampList = this.lampGrid = undefined as any; this.grow(this.things.length / OBJ); this.growBones(this.bones.length / 4); this.growCopies(this.copies.length); this.lamps(new Float32Array(24), new Uint32Array(16)); this.unwritten = undefined; if (again) { this.chooser.start(); this.leaves?.anew() } if (this.common) { const { scene, uniforms, flags } = this.common; this.common = new Common(this, scene, uniforms, flags) }
    if (d.features.has('timestamp-query')) try { this.queries = { set: d.createQuerySet({ type: 'timestamp', count: 2 }), out: d.createBuffer({ size: 16, usage: GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC }), read: d.createBuffer({ size: 16, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ }), busy: false } } catch { /* it cannot say */ }
  }
  next() { return stamp() }
  private readonly twins = new WeakMap<GPUBuffer, { on: GPUDevice; now: GPUBuffer }>()
  /** A buffer that a game or a part of the engine has made by itself, as it is on this card: another one, empty, if the card that had it was lost. Whoever asks for the same one gets the same one. */
  here(b: GPUBuffer): GPUBuffer { let x = this.twins.get(b); if (!x) this.twins.set(b, x = { on: this.device, now: b }); if (x.on !== this.device) { x.on = this.device; this.twins.set(x.now = this.device.createBuffer({ label: b.label, size: b.size, usage: b.usage }), x) } return x.now }
  /** How many different shaders there are. */ get shaders() { return this.programs.size }
  /** Their names, in the order in which they were put together. */ names() { return [...this.programs.values()].map((p) => p.name) }

  // ---- recordings ----
  /** @internal One is being made, and no other can be until it is handed over. */ open = false
  /** Starts a recording. Everything until submit() belongs to it. */
  begin() { if (this.open) fail('A picture is asked for in the middle of another one.', 'Ask for it in g.frame(() => …), which comes before the picture is drawn. In pipeline.stages and in onBeforeRender only p.work(…) and p.pass(…) go: they belong to the picture that is being made.'); this.open = true; this.eyed = 0; this.frame++; this.copied = 0; this.chooser.begin(); this.shapes.frame = this.frame; this.encoder = this.device.createCommandEncoder({ label: 'picture' }); this.timed = false; Object.assign(this.count, { calls: 0, pieces: 0, triangles: 0, passes: 0, things: 0, waits: 0 })
    this.row = -1; this.inRow = true; for (const f of this.todo.splice(0)) { const fresh = !!f.of && this.fresh(f.of); if (fresh) this.split(); f(this.worker); if (fresh) this.split() } this.inRow = false
    if (this.first.length) { for (const f of this.first.splice(0)) try { f() } catch (e) { report(e) } Object.assign(this.count, { calls: 0, triangles: 0, passes: 0, waits: 0 }) /* what a picture costs is told without them */ }
  }
  /** What the card is told to do, in its order. */
  get encoder() { this.bench?.end(); this.bench = undefined; return this.recording } set encoder(e) { this.bench = undefined; this.recording = e }
  /** Where the card works something out. It stays open for whoever comes next, until something else is recorded: to open and to close it takes longer than many a small work. */
  get worker(): GPUComputePassEncoder { return this.bench ??= this.recording.beginComputePass({ label: 'work' }) }
  /** A recording from its beginning to its end. Whatever goes wrong in between costs only this one: it is not handed over, and the next begins anew. */
  record<T>(fn: () => T): T { this.begin(); try { const got = fn(); this.submit(); return got } finally { this.open = false } }
  /** Hands over what is recorded so far and goes on with a new recording. */
  split() { this.eyed = 0; this.device.queue.submit([...this.send(), this.encoder.finish()]); this.encoder = this.device.createCommandEncoder({ label: 'picture' }) }
  /**
   * Is a shader used for the first time now? Some cards only finish it then, and work on that for up to half a second. A recording with many new ones would keep such a card so long that the system
   * takes it away from the browser. So each of them comes in a recording of its own: a pass that is one shader is split off, things draw on a scrap first (Drawer.touch()).
   */
  fresh(x: { used?: boolean }): boolean { if (x.used) return false; x.used = true; return this.card.kind === 'webgpu' }
  private readonly scraps = new Map<string, GPURenderPassDescriptor>()
  /** A scrap of canvas like a target, to try a shader on. */
  scrap(on: { formats: GPUTextureFormat[]; depthFormat?: GPUTextureFormat; samples: number }): GPURenderPassDescriptor {
    const D = on.depthFormat, key = `${on.formats.join()}|${D}|${on.samples}`; let d = this.scraps.get(key); if (d) return d
    const make = (format: GPUTextureFormat) => this.device.createTexture({ label: 'scrap', size: [4, 4], format, sampleCount: on.samples, usage: GPUTextureUsage.RENDER_ATTACHMENT }).createView()
    this.scraps.set(key, d = { label: 'first use', colorAttachments: on.formats.map((f) => ({ view: make(f), loadOp: 'clear' as const, storeOp: 'discard' as const })), ...(D ? { depthStencilAttachment: { view: make(D), depthLoadOp: 'clear' as const, depthClearValue: 0, depthStoreOp: 'discard' as const, ...(D.includes('stencil') ? { stencilLoadOp: 'clear' as const, stencilStoreOp: 'discard' as const } : {}) } } : {}) }); return d
  }
  /** Hands it over. */
  submit() {
    this.open = false; const before = this.send(), heard = this.frame % 24 ? undefined : this.chooser.listen(this.encoder), q = this.queries, ask = q && this.timed && !q.busy; if (ask) { this.encoder.resolveQuerySet(q.set, 0, 2, q.out, 0); this.encoder.copyBufferToBuffer(q.out, 0, q.read, 0, 16) }
    this.device.queue.submit([...before, this.encoder.finish()]); heard?.(); this.pictures.sweep(); Object.assign(this.shown, this.count); if (this.frame % 240 === 0 || this.frame === this.before + 120) this.tidy()
    if (ask) { q.busy = true; q.read.mapAsync(GPUMapMode.READ).then(() => { const [a, b] = new BigUint64Array(q.read.getMappedRange()); const t = Number(b - a) / 1e6; q.read.unmap(); q.busy = false; if (t > 0 && t < 1000) this.time = t }, () => { q.busy = false }) }
  }
  /** Pictures that the card has been given and has not finished. */ waiting = 0; /** Milliseconds until a picture is finished that was handed over, on the mean of some: the card works no longer than that on one. */ took = 0
  /** @internal Resolves when the last picture that was handed over is finished. */ done: Promise<void> = Promise.resolve()
  /** Counts what was handed over as one picture under way. */
  sent() { this.waiting++; const at = performance.now(); this.done = this.device.queue.onSubmittedWorkDone().then(() => { this.waiting--; const ms = Math.min(250, performance.now() - at); this.took += (ms - this.took) * (this.took ? 0.1 : 1) }, () => { this.waiting = 0 }); this.pace(); if (this.line.length) this.go(this.hurry ? this.hands : 1) }
  /** Gives the first and the last pass of a picture the task of looking at the clock. */
  clock(end: boolean): GPURenderPassTimestampWrites | undefined { const q = this.queries; if (!q || q.busy) return; if (!end) { this.timed = true; return { querySet: q.set, beginningOfPassWriteIndex: 0 } } return this.timed ? { querySet: q.set, endOfPassWriteIndex: 1 } : undefined }
  /** Writes what has changed of things and bones since the last time. Gives back work for the card that comes before what is recorded. */
  send(): GPUCommandBuffer[] {
    const S = this.stale, page = 64 * OBJ * 4; for (let p = 0; p < S.length; p++) if (S[p]) { const from = p * page; while (S[p]) S[p++] = 0; this.device.queue.writeBuffer(this.thingsOn, from, this.things.buffer, from, Math.min(p * page, this.things.byteLength) - from) }
    const [c, e] = this.boneDirty; if (e > c) { this.device.queue.writeBuffer(this.bonesOn, c * 4, this.bones.buffer, c * 4, (e - c) * 4); this.boneDirty = [Infinity, 0] }
    if (this.copied) this.device.queue.writeBuffer(this.copiesOn, 0, this.copies.buffer, 0, this.copied * 4); const before = this.chooser.flush(); this.sendEyes(); return before
  }
  private growCopies(n: number) {
    if (this.copiesOn) { this.device.queue.writeBuffer(this.copiesOn, 0, this.copies.buffer) /* what is recorded already reads the old one */; this.pictures.later(this.copiesOn) } const old = this.copies; if (n > old.length) { this.copies = new Uint32Array(n); this.copies.set(old) }
    this.copiesOn = this.device.createBuffer({ label: 'copies', size: n * 4, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST })
  }
  /** Room for the numbers of so many copies: where they begin. */
  copyRoom(n: number): number { const at = this.copied; if (at + n > this.copies.length) this.growCopies((at + n) * 2); this.copied += n; return at }
  private grow(n: number) {
    const old = this.things; this.things = new Float32Array(OBJ * n); this.things.set(old.subarray(0, Math.min(old.length, this.things.length))); if (this.thingsOn) this.pictures.later(this.thingsOn)
    this.thingsOn = this.device.createBuffer({ label: 'things', size: this.things.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST }); this.stale = new Uint8Array(Math.ceil(n / 64)).fill(1); this.groups0.clear()
  }
  private growBones(rows: number) {
    const old = this.bones; this.bones = new Float32Array(4 * rows); this.bones.set(old.subarray(0, Math.min(old.length, this.bones.length))); if (this.bonesOn) this.pictures.later(this.bonesOn)
    this.bonesOn = this.device.createBuffer({ label: 'bones', size: this.bones.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST }); this.boneDirty = [0, this.boneTop * 4]; this.groups0.clear()
  }
  private taken = 0
  /** Room for a thing, or for so many side by side. */
  slot(n = 1): number {
    this.taken += n; if (n === 1 && this.free.length) return this.free.pop()!; const run = this.freeRuns.get(n)?.pop(); if (run !== undefined) return run
    const at = this.top; this.top += n; const have = this.things.length / OBJ; if (this.top > have) this.grow(Math.max(have * 2, this.top + 64)); return at
  }
  unslot(at: number, n = 1) {
    if (!(this.taken -= n)) { this.top = this.free.length = 0; this.freeRuns.clear(); return } // the scene is over. Its levels and woods had batches as large as nobody else will ever want them: the next one begins at the beginning
    if (n === 1) this.free.push(at); else (this.freeRuns.get(n) ?? this.freeRuns.set(n, []).get(n)!).push(at)
  }
  /** Says that so many things from here on have changed. */
  touched(slot: number, n = 1) { for (let p = slot >> 6; p <= slot + n - 1 >> 6; p++) this.stale[p] = 1 }
  /** Room for the matrices of so many bones: the number of the first of three rows each. */
  boneRoom(n: number): number { const f = this.boneFree.get(n)?.pop(); if (f !== undefined) return f; const at = this.boneTop; this.boneTop += n * 3; const have = this.bones.length / 4; if (this.boneTop > have) this.growBones(Math.max(have * 2, this.boneTop + 192)); return at }
  boneDone(at: number, n: number) { (this.boneFree.get(n) ?? this.boneFree.set(n, []).get(n)!).push(at) }
  boneTouched(at: number, n: number) { const d = this.boneDirty, a = at * 4, b = a + n * 12; if (a < d[0]) d[0] = a; if (b > d[1]) d[1] = b }
  /** What was sent of them last, as long as it is short: by day there are none, and nothing of them is new. */ private readonly lampsWere: (Float32Array | Uint32Array | undefined)[] = []
  /** The lamps of this picture, and which of them reach which part of it. */
  lamps(list: Float32Array<ArrayBuffer>, grid: Uint32Array<ArrayBuffer>) {
    const gl = this.card.kind === 'webgl2', put = (old: GPUBuffer | undefined, d: Float32Array<ArrayBuffer> | Uint32Array<ArrayBuffer>, label: string, k: number) => { const was = this.lampsWere[k]; if (was?.length === d.length) { if (old && was.every((v, i) => v === d[i])) return old; was.set(d) } else this.lampsWere[k] = d.length < 64 ? d.slice() : undefined; let b = old; if (!b || b.size < d.byteLength) { if (b) this.pictures.later(b); b = this.device.createBuffer({ label, size: gl ? LAMPS * 96 : Math.max(256, d.byteLength * (old ? 2 : 1)), usage: (gl ? GPUBufferUsage.UNIFORM : GPUBufferUsage.STORAGE) | GPUBufferUsage.COPY_DST }); this.groups0.clear() } this.device.queue.writeBuffer(b, 0, d); return b }
    this.lampList = put(this.lampList, list, 'lamps', 0); if (!gl) this.lampGrid = put(this.lampGrid, grid, 'lamp cells', 1)
  }
  /** Eyes in this recording. */ private eyed = 0
  /** Is there room for the eyes of one more picture in this recording? If not, what there is of it goes to the card now: these pictures would see through the eyes of later ones. Not within a pass. */
  spare() { if (this.eyed > EYES / 2) this.split() }
  /** Puts the values of an eye on the card. The number it returns is what group0() is bound with. */
  eye(v: EyeValues): number { if (!fillGlobals(this.eyeBlock, v)) return this.eyeAt * this.eyeStep /* it sees what the one before it sees */; this.eyed++; const at = (this.eyeAt = (this.eyeAt + 1) % EYES) * this.eyeStep, n = this.eyeNews; if (!at) this.sendEyes() /* from here on it goes on at the beginning */; this.eyeList.set(this.eyeBlock.data, at / 4); if (at < n[0]) n[0] = at; n[1] = at + this.eyeStep; return at }
  /** Is something worked out just now in one row, before a picture, and the number of the eye for all of it. */ private inRow = false; private row = -1
  /** @internal The same for the eye of nobody: written down once for such a row, for nothing of the world changes meanwhile. */ nobody(v: EyeValues): number { if (!this.inRow) return this.eye(v); if (this.row < 0) this.row = this.eye(v); return this.row }
  /** All of a recording in one go: to hand over seven small pieces takes longer than one large one. */
  private sendEyes() { const n = this.eyeNews, [a, b] = n; if (b > a) this.device.queue.writeBuffer(this.eyes, a, this.eyeList.buffer, a, b - a); n[0] = Infinity; n[1] = 0 }

  // ---- what shaders are given ----
  private id(o: object) { let n = this.viewIds.get(o); if (!n) this.viewIds.set(o, n = this.next()); return n }
  /** Bind group 0. way: for things that are drawn that way; for effects and compute shaders without. */
  group0(s: Shared = {}, /** None of the pictures of the world: while one of them may be what is painted. */ blind = false, way?: Way): GPUBindGroup {
    const P = blind ? NOTHING : PICTURES, env = this.picture(P.envMap.value, 'texture_cube<f32>').view, air = this.picture(P.airMap.value).view, cloud = this.picture(P.cloudMap.value).view, roof = this.picture(P.roofMap.value).view, layout = way ? this.thingLayouts[way] : this.layout0
    const sun = s.sunMap ?? this.blank('texture_depth_2d_array').view, lamp = s.lampMap ?? this.blank('texture_depth_2d_array').view, color = s.sceneColor ?? this.blank('texture_2d<f32>').view, depth = !way || way === 'late' ? s.sceneDepth ?? this.blank('texture_depth_2d').view : undefined, grid = way && this.card.kind === 'webgpu' ? s.airGrid ?? this.blank('texture_3d<f32>').view : undefined
    const { lately } = this; if (!this.groups0.size) lately.length = 0 /* what they held is another one now */; for (let i = 0; i < lately.length; i++) { const { of: o, group } = lately[i]; if (o[0] === layout && o[1] === sun && o[2] === lamp && o[3] === env && o[4] === air && o[5] === cloud && o[6] === roof && o[7] === color && o[8] === depth && o[9] === grid) return group }
    const views: Record<number, GPUTextureView> = { 5: sun, 7: lamp, 8: env, 12: air, 13: cloud, 14: roof, 15: color }; if (depth) views[16] = depth; if (grid) views[18] = grid
    const key = this.id(layout) + ' ' + Object.values(views).map((v) => this.id(v)).join(), group = this.groups0.get(key) ?? this.bindAll(layout, views, !!way); if (this.groups0.size > 48) this.groups0.clear(); this.groups0.set(key, group)
    if (lately.length > 11) lately.shift(); lately.push({ of: [layout, sun, lamp, env, air, cloud, roof, color, depth, grid], group }); return group
  }
  private bindAll(layout: GPUBindGroupLayout, views: Record<number, GPUTextureView>, /** Only things read what is written of places on the land. */ book: boolean): GPUBindGroup {
    const gl = this.card.kind === 'webgl2', smp = (wrap: number) => this.pictures.sampler({ wrapS: wrap, wrapT: wrap, wrapR: wrap, magFilter: 1006, minFilter: 1008 }), buffers: GPUBindGroupEntry[] = [this.thingsOn, this.bonesOn, this.lampList, ...(gl ? [] : [this.lampGrid])].map((buffer, i) => ({ binding: 1 + i, resource: { buffer } })); if (book) buffers.push({ binding: 9, resource: { buffer: this.leaves?.buffer ?? (this.unwritten ??= this.device.createBuffer({ label: 'no book', size: 16, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST })) } })
    return this.device.createBindGroup({ label: 'globals', layout, entries: [{ binding: 0, resource: { buffer: this.eyes, size: this.eyeBlock.size * 4 } }, ...buffers, { binding: 6, resource: this.pictures.sampler({ wrapS: 1001, wrapT: 1001, magFilter: 1006, minFilter: 1006, compareFunction: 515 }) }, { binding: 10, resource: smp(1001) }, { binding: 11, resource: smp(1000) }, { binding: 17, resource: this.pictures.sampler({ wrapS: 1001, wrapT: 1001, magFilter: 1003, minFilter: 1003 }) }, ...Object.entries(views).map(([k, resource]) => ({ binding: +k, resource }))] })
  }
  /** @internal What is painted just now: whoever wears it is seen without, as a screen is that stands in its own picture. */ painted?: Texture[]
  /** A picture on the card, or a blank of the kind the shader expects while it is not there. */
  picture(t: Texture | null | undefined, type?: string): Pic { return (t && !this.painted?.includes(t) && this.pictures.use(t)) || this.blank(type ?? flatOrNot(t)) }
  private blank(type: string): Pic {
    let p = this.blanks.get(type); if (p) return p; const { device } = this, depth = type.includes('depth'), many = type.includes('multisampled'), cube = type.includes('cube'), deep = type.includes('3d'), array = type.includes('array'), whole = type.includes('u32') ? 'rgba8uint' : type.includes('i32') ? 'rgba8sint' : '', format = (depth ? 'depth32float' : whole || 'rgba8unorm') as GPUTextureFormat, dim: GPUTextureViewDimension = cube ? 'cube' : deep ? '3d' : array ? '2d-array' : '2d', layers = cube ? 6 : 1
    const tex = this.pictures.make({ label: 'blank', size: [1, 1, layers], format, dimension: deep ? '3d' : '2d', sampleCount: many ? 4 : 1, usage: GPUTextureUsage.TEXTURE_BINDING | (deep || whole ? GPUTextureUsage.COPY_DST : GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT) }, dim)
    if (depth) { const e = device.createCommandEncoder(); for (let i = 0; i < layers; i++) e.beginRenderPass({ colorAttachments: [], depthStencilAttachment: { view: tex.createView({ dimension: '2d', baseArrayLayer: i, arrayLayerCount: 1 }), depthClearValue: array ? 1 : 0, depthLoadOp: 'clear', depthStoreOp: 'store' } }).end(); device.queue.submit([e.finish()]) }
    else if (!many) device.queue.writeTexture({ texture: tex }, new Uint8Array(4 * layers).fill(cube ? 0 : 255), { bytesPerRow: 4, rowsPerImage: 1 }, [1, 1, layers])
    p = { tex, view: tex.createView({ dimension: dim }), sampler: this.pictures.sampler({ wrapS: 1000, wrapT: 1000, magFilter: depth ? 1003 : 1006, minFilter: depth ? 1003 : 1006 }), type, sample: depth ? 'depth' : whole ? type.includes('u32') ? 'uint' : 'sint' : 'float', dim, compare: false, stamp: this.next() }; this.blanks.set(type, p); return p
  }
  layout(entries: GPUBindGroupLayoutEntry[]): GPUBindGroupLayout { const key = JSON.stringify(entries); let l = this.layouts.get(key); if (!l) this.layouts.set(key, l = this.device.createBindGroupLayout({ entries })); return l }
  dress(m: Material): Dress { let d = this.dresses.get(m); if (!d) this.dresses.set(m, d = new Dress(m, this)); try { return d.use() } catch (e) { d.leave(); this.dresses.delete(m); throw e } }
  private bad = new WeakSet<Material>()
  /** The same for things in a scene: a material that cannot be drawn is reported once, and whoever wears it stays unseen. The game goes on. */
  wear(m: Material): Dress | undefined { if (this.bad.has(m)) return; try { return this.dress(m) } catch (e) { this.bad.add(m); report(e) } }
  /** @internal */ forget(d: Dress) { this.dresses.delete(d.m) }
  /** @internal The materials that have got another shader since this was last asked, as when a game puts a hook into all that grows, or somebody is wet for the first time; nothing if there are none. One that changes all the time does not count for ever. */
  changed(): Set<Material> | undefined { let some: Set<Material> | undefined; for (const [m, d] of this.dresses) if (d.known !== m.version) { d.known = m.version; if (d.changes++ < 3) (some ??= new Set()).add(m) } return some }

  // ---- shaders ----
  /** Takes a finished WGSL text, once however often it is asked for. The browser reads it when somebody asks for its module: that takes milliseconds on the thread that hands pictures to the card. common: the shader reads what the scene has in common. */
  compile(name: string, text: string, where: string, common?: Common): Program {
    let p = this.programs.get(text); if (p) return p; const r = readProgram(name, text, where), { device } = this, read = () => { const at = performance.now(), m = device.createShaderModule({ label: name, code: r.text }), done = () => { if (this.device !== device) return; const now = performance.now(); this.reading--; this.quiet = now + Math.min(250, 2 * (now - at)); if (this.hurry) this.go() }, p = this.proofread(m, r.text, where); if (!this.patient) { this.reading++; void p.then(done, done) } /* else everything waits for it anyway */ return m }; let module: GPUShaderModule | undefined
    p = { ...r, id: this.next(), get module() { return module ??= read() }, get unread() { return !module }, common }; this.programs.set(text, p); return p
  }
  /** Reports what the browser finds wrong in a shader, with its lines. */
  async proofread(module: GPUShaderModule, text: string, where: string) {
    await module.getCompilationInfo?.().then((i) => { const bad = i.messages.filter((x) => x.type === 'error'); if (!bad.length) return; const lines = text.split('\n'); report(new Error(`${where} has a mistake.\n${bad.slice(0, 4).map((x) => `  ${x.message.split('\n').slice(0, 2).join(' ').slice(0, 300)}\n    line ${x.lineNum}: ${(lines[x.lineNum - 1] ?? '').trim().slice(0, 200)}`).join('\n')}\n  Fix: correct the WGSL of that line. ./geco docs shaders shows how it differs from GLSL.`)) }, () => {} /* the card is gone */)
  }
  private pipeLayout(...groups: (GPUBindGroupLayout | undefined)[]) { const bindGroupLayouts = groups.filter((x) => x) as GPUBindGroupLayout[], key = bindGroupLayouts.map((x) => this.id(x)).join(' '); let l = this.pipeLayouts.get(key); if (!l) this.pipeLayouts.set(key, l = this.device.createPipelineLayout({ bindGroupLayouts })); return l }
  /** What draws a program on a kind of target: made once. way 'over': an effect over the whole picture. */
  pipe(p: Program, own: GPUBindGroupLayout, layout: Layout, state: ReturnType<Dress['state']>, topology: GPUPrimitiveTopology, mirrored: boolean, on: { formats: GPUTextureFormat[]; depthFormat?: GPUTextureFormat; samples: number }, way: Way | 'over'): Pipe {
    if (!p.fragment) mirrored = false // both of its sides are the same
    const first = way === 'over' ? this.layout0 : this.thingLayouts[way], key = `${p.id}|${this.id(first)}|${p.free ? '' : this.id(own) /* the same text may belong to materials that wear more than it reads */}|${layout.key}|${state.key}|${topology}${mirrored ? '-' : ''}|${on.formats.join()}|${on.depthFormat}|${on.samples}`; let x = this.pipes.get(key); if (x?.start && !this.idle) x.start(); if (x && (x.made || x.dead || !this.patient)) return x; if (this.dry) { this.told.add(key); return NONE }
    const depth = on.depthFormat, st = depth?.includes('stencil') ? state.stencil : undefined, flat = !topology.startsWith('triangle'), d: GPURenderPipelineDescriptor = {
      label: `${p.name} (${way})`, layout: this.pipeLayout(first, p.free ? undefined : own, p.common?.layout), vertex: { module: NOT_YET, entryPoint: p.vertex, buffers: layout.buffers }, primitive: { topology, frontFace: mirrored ? 'cw' : 'ccw', cullMode: flat ? 'none' : state.cull }, multisample: { count: on.samples },
      ...(depth ? { depthStencil: { format: depth, depthWriteEnabled: state.depthWrite, depthCompare: state.depth, depthBias: flat ? 0 : Math.round(state.bias[0]), depthBiasSlopeScale: flat ? 0 : state.bias[1], ...(st ? { stencilFront: st.face, stencilBack: st.face, stencilReadMask: st.read, stencilWriteMask: st.write } : {}) } } : {}),
      ...(p.fragment ? { fragment: { module: NOT_YET, entryPoint: p.fragment, targets: on.formats.map((format) => ({ format, blend: state.blend, writeMask: state.write })) } } : {}),
    }
    const bad = (it: Pipe, message: string) => { it.made = null; it.dead = true; if (!/is invalid due to a previous error|Invalid ShaderModule/i.test(message)) report(new Error(`The shader of "${p.name}" does not fit what it is drawn with: ${message}`)) } // what is wrong in its text is told by compile()
    const whole = () => { d.vertex.module = p.module; if (d.fragment) d.fragment.module = p.module; return d }, now = (it: Pipe) => { this.device.pushErrorScope?.('validation'); it.made = this.device.createRenderPipeline(whole()); void this.device.popErrorScope?.()?.then((e) => { if (e) bad(it, e.message) }, () => {}); return it }
    if (x) return now(x) // it was asked for in the background, and now somebody waits for it
    if (this.clockNow > 1 && way !== 'shadow' && !this.foreseen && !this.told.has(key)) { const what = `${p.name}${way === 'late' ? ', see-through' : ''}${mirrored ? ', mirrored' : ''}${on.samples > 1 ? '' : ', one sample'}`; if (!this.late.has(what)) this.late.set(what, this.clockNow) } x = { made: null, deep: state.depthWrite, of: p }; this.pipes.set(key, x); const it = x
    if (this.patient) return now(it); const { device } = this
    it.asked = new Promise((done) => { it.start = () => { it.start = undefined; this.busy++; void device.createRenderPipelineAsync(whole()).then((r) => { it.made = r }, (e) => { if (!cardGone(e)) bad(it, e.message) }).then(() => { this.busy = Math.max(0, this.busy - 1); this.came = true; done(); if (this.hurry && this.hands > 1 || performance.now() - this.last > 1000) this.go() /* else the next picture says how long this one kept it waiting, and when to go on */ }) } })
    if (this.idle) { this.line.push(it); if (this.hurry) this.go() } else it.start!(); return it
  }
  /** @internal What is asked for now may be needed at some moment. Such shaders are translated a few at a time, so that one that a picture needs now does not stand behind all of them. */ idle = false; private line: Pipe[] = []; private busy = 0
  /** @internal Nobody plays: they come as fast as they can. Else one is begun behind each picture, or many would hold up the same one. */ hurry = true
  /** @internal Somebody plays, and sees every picture that comes late: see go(). In a menu it matters more that all is there when they press Play. */ gentle = false
  /** Texts that the browser has not read yet. */ private reading = 0
  /** How many of them at once, and when the next one may begin; how far apart pictures usually are, and when the last one began. */ private hands = HANDS; private rest = 0; private usual = 16; private last = -Infinity; /** Did one come since then? */ private came = false
  /** Two texts at a time: a picture waits behind them. In play it is one, and then twice the time it took belongs to the pictures alone; shaders whose text has been read come meanwhile. */
  private go(most = this.hands) {
    const now = performance.now(); if (this.held || now < this.rest) return
    while (most > 0 && this.busy < this.hands && this.reading < 2 && this.line.length) {
      const i = this.gentle && !this.hurry && (this.reading || now < this.quiet) ? this.line.findIndex((x) => !x.of!.unread) : 0; if (i < 0) return
      const s = this.line.splice(i, 1)[0].start; if (s) { s(); most-- }
    }
  }
  /** No other text is read until then. */ private quiet = 0
  /** @internal Until now it was not shaders that kept pictures waiting: a scene was built, or its first picture drawn. again: another scene, and nothing in the line gets in the way of what its first picture needs: see serve(). */ anew(again = false) { this.last = -Infinity; if (again) { this.hands = HANDS; this.rest = 0; this.held = true } }
  private held = false; /** @internal The first picture of a scene is on its way to the card: the line goes on. */ serve() { if (this.held) { this.held = false; this.go() } }
  /** Some browsers translate shaders in the way of the picture, as Firefox does, and the game would stand still for as long as there are any left. Where that is felt they come one by one, with pauses in which it runs evenly. */
  private pace() {
    const now = performance.now(), gap = now - this.last, worked = this.came || this.busy > 0; this.last = now; this.came = false; if (this.patient || gap > 4000) return
    if (!worked) this.usual += (Math.min(gap, 150) - this.usual) * 0.1; else if (gap > this.usual * 2 + (this.hurry ? 250 : 40)) { this.hands = this.hurry ? 1 : Math.max(1, this.hands >> 1); this.rest = now + Math.min(1500, gap * (this.hurry ? 1 : 6)) }
  }
  /** @internal Nothing is translated, only written down: a player's loading screen would have made it ready. */ dry = false; private readonly told = new Set<string>()
  /** @internal What is painted at the beginning of the next recording, whatever that is for: see Pipeline.before(). */ readonly first: (() => void)[] = []
  /** @internal Work that comes before the next thing drawn: see work.ts. */ readonly todo: (((pass: GPUComputePassEncoder) => void) & { of?: { used?: boolean } })[] = []; /** @internal Its shaders on their way. */ readonly asked = new Set<Promise<void>>()
  private wait(list: Promise<void>[]) { for (const p of list) { const q: Promise<void> = p.finally(() => this.asked.delete(q)); this.asked.add(q) } }
  /** Asks for the shaders that make smaller copies of pictures of these makes. Whoever waits for shaders waits for these as well. */
  halvers(...makes: string[]) { if (!this.patient) this.wait(this.pictures.ahead(...makes)) }
  /** Asks for the shaders that make the smaller copies of every game's pictures. From now on nobody waits for those that pack them, either. */
  early() { this.halvers('rgba16float', 'rgba16float stack', 'rgba8unorm block', 'rgba8unorm', 'rgba8unorm-srgb'); this.pictures.calm = this.patient ? 0 : this.card.phone ? 1e8 : 5e8 }
  /** Is the browser still reading shaders that nobody needs yet? */ get reads() { return this.line.length > 0 || this.busy > 0 }
  /** Shaders that are still being translated. idle: also those that nobody needs yet. */
  pending(idle = false) { const all: Promise<void>[] = [...this.asked]; for (const p of this.pipes.values()) if (!p.made && !p.dead && p.asked && (idle || !p.start)) all.push(p.asked); return all }

  /** Opens a pass on a target. clear: colour to start from, or nothing to go on where the last one ended. */
  pass(on: Canvas, o: { label?: string; clear?: [number, number, number, number] | null; depth?: 'clear' | 'load' | 'read' | 'none'; keepDepth?: boolean; keepFine?: boolean; noResolve?: boolean; first?: boolean; last?: boolean } = {}): GPURenderPassEncoder {
    const fine = on.fine.length > 0, loadOp = o.clear ? 'clear' as const : 'load' as const, depth = on.depth && o.depth !== 'none' ? on.depth : undefined, stencil = on.depthFormat?.includes('stencil'); this.count.passes++
    const pass = this.encoder.beginRenderPass({
      label: o.label, colorAttachments: on.colors.map((c, i) => ({ view: fine ? on.fine[i] : c, resolveTarget: fine && !o.noResolve ? c : undefined, ...(on.slice !== undefined ? { depthSlice: on.slice } : {}), loadOp, clearValue: o.clear ?? undefined, storeOp: fine && !o.keepFine ? 'discard' as const : 'store' as const })),
      ...(depth ? { depthStencilAttachment: { view: depth, ...(o.depth === 'read' ? { depthReadOnly: true } : { depthLoadOp: o.depth === 'load' ? 'load' as const : 'clear' as const, depthClearValue: 0, depthStoreOp: o.keepDepth === false ? 'discard' as const : 'store' as const }), ...(stencil ? { stencilLoadOp: 'clear' as const, stencilClearValue: 0, stencilStoreOp: 'discard' as const } : {}) } } : {}),
      timestampWrites: o.first ? this.clock(false) : o.last ? this.clock(true) : undefined,
    }); return pass
  }
  private before = -1e9
  /** A new scene begins: materials that only the one before wore are let go as soon as this one has shown what it wears; those that nobody has worn since that one began, now. */
  turnOver() { this.tidy(); this.shapes.tidy(0); this.before = this.frame }
  /** Lets go of materials that nobody has worn for a while. */
  private tidy() { this.shapes.tidy(600); for (const [m, d] of this.dresses) if (this.frame - (d as any).frame > 2400 || (d as any).frame <= this.before) { m.dispatchEvent({ type: 'dispose' } as any) } }
}
export type { Canvas, Layout, Shape, Stream, Wearer, BufferGeometry, Object3D }
export { fail, Matrix4 }
