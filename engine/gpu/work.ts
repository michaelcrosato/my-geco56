// Work that the graphics card does by itself before it draws: a shader marked @compute reads values, pictures and lists and fills lists that others read.
// Only WebGPU can: ask gpu.card.kind first. What it filled a list with can be drawn without this side ever knowing how much it is: see geometry.drawnBy in draw.ts.
import { report } from '../core/errors'
import { eyeValues } from './globals'
import type { Gpu } from './gpu'
import { Block, everything, kindOf, KINDS, resolve, type Field, type Flags, type Uniforms } from './wgsl'

/** A buffer in a shader: what it is in WGSL ('array<vec4f>'), and whether the shader writes to it. */
export interface List { buffer: GPUBuffer; type: string; write?: boolean }
export interface WorkOptions {
  name: string
  /** WGSL with one function marked @compute @workgroup_size(…). Values are read as m.name, pictures as textureSampleLevel(name, nameS, uv, 0), lists by their names, and what every shader may read as g.name. */ code: string
  uniforms?: Uniforms; lists: Record<string, List>; flags?: Flags
}
const EYE = eyeValues()
export class Work {
  readonly uniforms: Uniforms; private block: Block; private buffer: GPUBuffer; private pics: { u: { value: any }; type: string; stamp: number; soft: boolean }[]; private layout: GPUBindGroupLayout; private group?: GPUBindGroup; private pipe: GPUComputePipeline | null = null; /** What it was asked for and has not done yet. */ private groups?: [number, number, number]
  constructor(readonly gpu: Gpu, readonly o: WorkOptions) {
    const u = this.uniforms = o.uniforms ?? {}, { device } = gpu, where = `The shader of "${o.name}"`, all = everything(o.code), named = (k: string) => new RegExp(`\\b${k}\\b`).test(all), visibility = GPUShaderStage.COMPUTE, values: Field[] = [], decl: string[] = [], entries: GPUBindGroupLayoutEntry[] = [{ binding: 0, visibility, buffer: {} }]; let at = 1
    const place = (what: string, e: Omit<GPUBindGroupLayoutEntry, 'binding' | 'visibility'>) => { decl.push(`@group(1) @binding(${at}) ${what};`); entries.push({ binding: at++, visibility, ...e }) }; this.pics = []
    for (const [name, x] of Object.entries(u)) {
      const kind = kindOf(x.value, name, where); if (kind) { values.push({ name, ...kind }); continue } if (!named(name)) continue
      const pic = gpu.picture(x.value, x.as && KINDS[x.as]), soft = named(name + 'S'); this.pics.push({ u: x, type: pic.type, stamp: -1, soft }); place(`var ${name}: ${pic.type}`, { texture: { sampleType: pic.sample, viewDimension: pic.dim } }); if (soft) place(`var ${name}S: sampler`, { sampler: { type: pic.sample === 'float' ? 'filtering' : 'non-filtering' } })
    }
    for (const [name, l] of Object.entries(o.lists)) place(`var<storage, ${l.write ? 'read_write' : 'read'}> ${name}: ${l.type}`, { buffer: { type: l.write ? 'storage' : 'read-only-storage' } })
    this.block = new Block('Values', values); this.buffer = device.createBuffer({ label: o.name, size: this.block.size * 4, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }); this.layout = gpu.layout(entries)
    const code = resolve(o.code, { ...o.flags }, where), d: GPUComputePipelineDescriptor = { label: o.name, layout: device.createPipelineLayout({ bindGroupLayouts: [gpu.layout0, this.layout] }), compute: { module: device.createShaderModule({ label: o.name, code: `${this.block.wgsl}\n@group(1) @binding(0) var<uniform> m: Values;\n${decl.join('\n')}\n${code}` }) } }
    if (gpu.patient) this.pipe = device.createComputePipeline(d); else { const asked = device.createComputePipelineAsync(d).then((p) => { this.pipe = p }, (e) => report(new Error(`${where} has a mistake: ${e.message}`))).finally(() => gpu.asked.delete(asked)); gpu.asked.add(asked) }
  }
  /** Does it, in x times y times z groups, before the next thing is drawn, which finds what it wrote. Once per picture, however often it is asked: the last word counts, and the values are taken as they are then. Nothing happens until its shader is translated. */
  run(x: number, y = 1, z = 1) { if (!this.pipe) return; if (!this.groups) this.gpu.todo.push((pass) => this.into(pass, ...this.groups!)); this.groups = [x, y, z] }
  private into(pass: GPUComputePassEncoder, x: number, y: number, z: number) {
    this.groups = undefined
    const { gpu, o } = this; if (this.block.fill(this.uniforms)) gpu.device.queue.writeBuffer(this.buffer, 0, this.block.data)
    let other = !this.group; for (const p of this.pics) { const s = gpu.picture(p.u.value, p.type).stamp; if (s !== p.stamp) { p.stamp = s; other = true } }
    if (other) { let at = 1; const entries: GPUBindGroupEntry[] = [{ binding: 0, resource: { buffer: this.buffer } }]; for (const p of this.pics) { const pic = gpu.picture(p.u.value, p.type); entries.push({ binding: at++, resource: pic.view }); if (p.soft) entries.push({ binding: at++, resource: pic.sampler }) } for (const l of Object.values(o.lists)) entries.push({ binding: at++, resource: { buffer: l.buffer } }); this.group = gpu.device.createBindGroup({ label: o.name, layout: this.layout, entries }) }
    pass.setPipeline(this.pipe!); pass.setBindGroup(0, gpu.group0({}, true), [gpu.eye(EYE)]); pass.setBindGroup(1, this.group!); pass.dispatchWorkgroups(x, y, z)
  }
  /** Gives back the buffer of its values. The lists belong to whoever made them. */
  dispose() { this.gpu.pictures.later(this.buffer) }
}
