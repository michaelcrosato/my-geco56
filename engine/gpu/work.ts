// Work that the graphics card does by itself: a shader marked @compute reads values, pictures and lists, and fills lists and pictures that others read. Before the next thing is drawn (run), or in the middle
// of a view's picture, where it sees that eye, its shadows and the depth of the solid scene (Pipeline.work).
// Only WebGPU can: ask gpu.card.kind first. What it filled a list with can be drawn without this side ever knowing how much it is: see geometry.drawnBy in draw.ts.
import { fail, report } from '../core/errors'
import { eyeValues } from './globals'
import { cardGone } from './card'
import type { Gpu } from './gpu'
import { stamp, type Sheet } from './pictures'
import { apart, Block, everything, finish, kindOf, KINDS, lent, type Field, type Flags, type Uniform, type Uniforms, type Values } from './wgsl'

/** A buffer in a shader: what it is in WGSL ('array<vec4f>'), and whether the shader writes to it. */
export interface List { buffer: GPUBuffer; type: string; write?: boolean }
export interface WorkSpec {
  name: string
  /** WGSL with one compute function, workgroup size and all. Values are read as m.name, pictures as textureSampleLevel(name, nameS, uv, 0), lists by their names, and what every shader may read as g.name. */ code: string
  uniforms?: Uniforms; lists?: Record<string, List>; flags?: Flags
  /** It reads what the scene has in common (gpu.common): #include level. */ common?: boolean
  /** Pictures it writes with textureStore(name, place, colour): sheets made with storage: true. Another sheet of the same kind may take a place between two runs. */ onto?: Record<string, { sheet: Sheet; /** Which of its smaller copies. */ mip?: number }>
}
/** The eye of nobody. */ const EYE = eyeValues(), numbers = new WeakMap<GPUBuffer, number>(), numberOf = (b: GPUBuffer) => { let n = numbers.get(b); if (!n) numbers.set(b, n = stamp()); return n }
/** A sheet that the card lets a shader write on: with any other it would throw the whole picture away. */
const writable = (s: Sheet, where: string) => !s.card ? fail(`${where} writes on the sheet "${s.name}", which has been disposed of.`, 'Give it another one: work.onto.to.sheet = …') : s.tex.usage & GPUTextureUsage.STORAGE_BINDING ? s : fail(`${where} writes on the sheet "${s.name}", which was not made for that.`, `gpu.pictures.sheet('${s.name}', ${s.w}, ${s.h}, '${s.made}', { storage: true })`)
export class Work {
  readonly uniforms: Uniforms; readonly onto: NonNullable<WorkSpec['onto']>; private readonly lists: Record<string, List>; private block!: Block; private buffer?: GPUBuffer; private pics: { u: Uniform; type: string; sample: GPUTextureSampleType; stamp: number; soft: boolean }[] = []; private layout!: GPUBindGroupLayout; /** The card it was made for. */ private on?: GPUDevice; /** It has been disposed of. */ private gone = false; private groups0 = new Map<string, GPUBindGroup>(); /** What it was bound with last, and by which pictures, sheets and lists. */ private bound?: GPUBindGroup; private readonly by: number[] = []; /** Its values in the order in which they lie on the card; the sheets it writes on, and its lists. */ private values: Values = []; private sheets: { sheet: Sheet; mip?: number }[] = []; private rows: List[] = []; /** What the sheets are made of that it writes on. */ private made: string[] = []; private pipe: GPUComputePipeline | null = null; /** What it was asked for and has not done yet. */ private groups?: [number, number, number]; /** Does it read anything of what all shaders may, the time, the wind, an eye? If not, nobody has to write that down for it. */ private worldly = true
  constructor(readonly gpu: Gpu, readonly o: WorkSpec) { this.uniforms = o.uniforms ?? {}; this.lists = o.lists ?? {}; this.onto = o.onto ?? {}; this.make() }
  /** Puts its shader together and has it translated: at first, when another card has taken the place of one that was lost, and when a picture is there that has to be read or written in another way. */
  private make() {
    const { gpu, o, uniforms: u, lists, onto } = this, { device } = gpu; if (this.buffer && this.on === device) gpu.pictures.later(this.buffer); this.on = device; this.groups0.clear(); this.bound = undefined; this.by.length = 0; this.sheets = Object.values(onto); this.rows = Object.values(lists); this.pipe = null; this.groups = undefined; this.used = false; for (const l of Object.values(lists)) l.buffer = gpu.here(l.buffer)
    const where = `The shader of "${o.name}"`, all = `${everything(o.code)} ${Object.values(o.flags ?? {}).filter((x) => typeof x === 'string').join(' ')}`, named = (k: string) => new RegExp(`\\b${k}\\b`).test(all), visibility = GPUShaderStage.COMPUTE, values: Field[] = [], decl: string[] = [], entries: GPUBindGroupLayoutEntry[] = [{ binding: 0, visibility, buffer: {} }]; let at = 1
    const place = (what: string, e: Omit<GPUBindGroupLayoutEntry, 'binding' | 'visibility'>) => { decl.push(`@group(1) @binding(${at}) ${what};`); entries.push({ binding: at++, visibility, ...e }) }; this.pics = []
    for (const [name, x] of Object.entries(u)) {
      const kind = kindOf(x.value, name, where); if (!named(name)) continue; if (kind) { values.push({ name, ...kind }); continue }
      const pic = gpu.picture(x.value, x.as && KINDS[x.as]), soft = named(name + 'S'); this.pics.push({ u: x, type: pic.type, sample: pic.sample, stamp: -1, soft }); place(`var ${name}: ${pic.type}`, { texture: { sampleType: pic.sample, viewDimension: pic.dim } }); if (soft) place(`var ${name}S: sampler`, { sampler: { type: pic.sample === 'float' ? 'filtering' : 'non-filtering' } })
    }
    this.worldly = /\bg\./.test(all); this.made = []; for (const [name, x] of Object.entries(onto)) { const viewDimension = writable(x.sheet, where).card.dim, format = x.sheet.made; this.made.push(format); place(`var ${name}: texture_storage_${viewDimension.replace('-', '_')}<${format}, write>`, { storageTexture: { access: 'write-only', format, viewDimension } }) }
    for (const [name, l] of Object.entries(lists)) place(`var<storage, ${l.write ? 'read_write' : 'read'}> ${name}: ${l.type}`, { buffer: { type: l.write ? 'storage' : 'read-only-storage' } })
    const block = this.block = new Block('Values', values, where); this.values = block.of(u); this.buffer = device.createBuffer({ label: o.name, size: this.block.size * 4, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }); this.layout = gpu.layout(entries)
    const text = finish(`diagnostic(off, derivative_uniformity);\n${this.block.wgsl}\n@group(1) @binding(0) var<uniform> m: Values;\n${decl.join('\n')}\n${apart({ code: o.code }, new Set(lent(o.code)), '_own').code}`, { ...o.flags }, where), module = device.createShaderModule({ label: o.name, code: text }), layout = device.createPipelineLayout({ bindGroupLayouts: [gpu.layout0, this.layout, ...(o.common ? [gpu.common!.layout] : [])] }), d: GPUComputePipelineDescriptor = { label: o.name, layout, compute: { module } }
    // One that has a mistake never runs: a faulty shader in a recording, and the card throws the whole picture away.
    gpu.proofread(module, text, where); const bad = (why: string) => { if (this.block !== block) return /* another one has taken its place */; this.pipe = null; if (!/is invalid due to a previous error|Invalid ShaderModule/i.test(why)) report(new Error(`${where} cannot run: ${why}`)) }
    if (gpu.patient) { device.pushErrorScope?.('validation'); this.pipe = device.createComputePipeline(d); void device.popErrorScope?.()?.then((e) => { if (e) bad(e.message) }, () => {}) } else { const asked: Promise<void> = this.asked = device.createComputePipelineAsync(d).then((p) => { if (this.block === block && !this.gone) this.pipe = p }, (e) => { if (!cardGone(e)) bad(e.message) }).finally(() => gpu.asked.delete(asked)); gpu.asked.add(asked) }
  }
  /** Does it, in x times y times z groups, before the next thing is drawn, which finds what it wrote. Once per picture, however often it is asked: the last word counts, and the values are taken as they are then. Nothing happens until its shader is translated. */
  run(x: number, y = 1, z = 1) { if (!this.ready) return; if (!this.groups) this.gpu.todo.push(Object.assign((pass: GPUComputePassEncoder) => { const g = this.groups!; this.groups = undefined; this.into(pass, ...g) }, { of: this })); this.groups = [x, y, z] } /** @internal see Gpu.fresh() */ used?: boolean
  /** @internal Records it for no eye in particular. */ into(pass: GPUComputePassEncoder, x: number, y = 1, z = 1) { this.now(pass, this.gpu.group0({}, true), this.worldly ? this.gpu.nobody(EYE) : 0, x, y, z) }
  /** Other buffers in the place of some of its lists, because these have grown. */ lend(l: Record<string, GPUBuffer>) { for (const k in l) this.lists[k].buffer = this.gpu.here(l[k]) }
  /** @internal While its shader is on its way: ends when it has come. */ asked?: Promise<void>
  /** @internal Is its shader translated? */ get ready() { if (!this.gone && this.on !== this.gpu.device) this.make(); return !!this.pipe }
  /** @internal Records it. Its values are those of the last run in a picture; what differs from run to run belongs into the eye. */
  now(pass: GPUComputePassEncoder, shared: GPUBindGroup, eye: number, x: number, y = 1, z = 1) {
    const { gpu, o, by } = this; try {
      for (const p of this.pics) { const pic = gpu.picture(p.u.value, p.type); if (pic.type !== p.type || pic.sample !== p.sample) { this.make(); break } p.stamp = pic.stamp } if (this.pipe) for (let i = 0; i < this.sheets.length; i++) if (this.sheets[i].sheet.made !== this.made[i]) { this.make(); break }
      if (!this.pipe) return; for (const x of this.sheets) if (!x.sheet.card || !(x.sheet.tex.usage & GPUTextureUsage.STORAGE_BINDING)) writable(x.sheet, `The shader of "${o.name}"`); if (this.block.write(this.values)) gpu.device.queue.writeBuffer(this.buffer!, 0, this.block.data)
    } catch (e) { this.pipe = null; report(e); return } // it runs no more, and the picture goes on
    // As a rule it is bound as it was the last time, and nobody has to put together what it is called.
    let group = this.bound, other = !group, k = 0; const say = (n: number) => { if (by[k] !== n) { by[k] = n; other = true } k++ }
    for (const p of this.pics) { say(p.stamp < 0 ? p.stamp = gpu.picture(p.u.value, p.type).stamp /* it was made anew just now */ : p.stamp); say(p.u.mip ?? -1) } for (const s of this.sheets) { say(s.sheet.card.stamp); say(s.mip ?? 0) } for (const l of this.rows) say(numberOf(l.buffer))
    const onto = this.sheets, key = other ? by.join(' ') : ''; if (other) group = this.groups0.get(key); if (!group) { let at = 1; const entries: GPUBindGroupEntry[] = [{ binding: 0, resource: { buffer: this.buffer! } }]; for (const p of this.pics) { const pic = gpu.picture(p.u.value, p.type); entries.push({ binding: at++, resource: p.u.mip === undefined ? pic.view : pic.tex.createView({ dimension: pic.dim, baseMipLevel: p.u.mip, mipLevelCount: 1 }) }); if (p.soft) entries.push({ binding: at++, resource: pic.sampler }) } for (const { sheet, mip = 0 } of onto) entries.push({ binding: at++, resource: sheet.tex.createView({ dimension: sheet.card.dim, baseMipLevel: mip, mipLevelCount: 1 }) }); for (const l of this.rows) entries.push({ binding: at++, resource: { buffer: l.buffer } }); if (this.groups0.size > 31) this.groups0.clear(); this.groups0.set(key, group = gpu.device.createBindGroup({ label: o.name, layout: this.layout, entries })) } this.bound = group
    pass.setPipeline(this.pipe!); pass.setBindGroup(0, shared, [eye]); pass.setBindGroup(1, group); pass.dispatchWorkgroups(x, y, z)
  }
  /** Gives back the buffer of its values, and does nothing any more, not even what it was last asked for: the sheets it writes may be gone too. The lists belong to whoever made them. */
  dispose() { const { todo } = this.gpu, i = todo.findIndex((f) => f.of === this); if (i >= 0) todo.splice(i, 1); this.groups = undefined; this.pipe = null; this.gone = true; this.gpu.pictures.later(this.buffer!) }
}
