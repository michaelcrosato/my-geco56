// What a whole scene tells its materials: values and pictures in a bind group of their own, written once however many materials read them.
// A level lights everything that stands in it this way. Shaders find them through a part that begins with bindings().
import type { Object3D } from 'three'
import type { Gpu } from './gpu'
import { Block, kindOf, KINDS, type Field, type Flags, type Uniforms } from './wgsl'

const pictures = (u: Uniforms) => Object.entries(u).filter(([k, x]) => x.as || !kindOf(x.value, k, 'common')).map(([name, u]) => ({ name, u, type: u.as ? KINDS[u.as] : 'texture_2d<f32>', stamp: -1 }))
const block = (u: Uniforms) => new Block('Common', Object.entries(u).flatMap(([name, x]): Field[] => { const k = x.as ? undefined : kindOf(x.value, name, 'common'); return k ? [{ name, ...k }] : [] }))
/** Declares them in WGSL: the numbers as name.this and name.that, every picture under its own name with its sampler. */
export const bindings = (name: string, u: Uniforms) => `${block(u).wgsl}\n@group(2) @binding(0) var<uniform> ${name}: Common;\n${pictures(u).map((p, i) => `@group(2) @binding(${i * 2 + 1}) var ${p.name}: ${p.type}; @group(2) @binding(${i * 2 + 2}) var ${p.name}S: sampler;`).join('\n')}`

/** Corners, pixels and compute shaders. */
const ALL = 7
export class Common {
  /** Which of the switches of all shaders this needs in the picture that comes next. */ asks: Partial<Record<keyof Gpu['turns'], boolean>> = {}
  readonly layout: GPUBindGroupLayout; private readonly block: Block; private readonly buffer: GPUBuffer; private readonly pics: ReturnType<typeof pictures>; private group?: GPUBindGroup; private frame = -1
  /** here: a value that is 1 while the scene itself is drawn, 0 for a portrait or whatever else is painted meanwhile. */
  constructor(readonly gpu: Gpu, readonly scene: Object3D, readonly uniforms: Uniforms & { here: { value: number } }, /** Switches for the shaders of everything that takes light. */ readonly flags: Flags) {
    this.block = block(uniforms); this.pics = pictures(uniforms); this.buffer = gpu.device.createBuffer({ label: 'common', size: this.block.size * 4, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST })
    this.layout = gpu.layout([{ binding: 0, visibility: ALL, buffer: {} }, ...this.pics.flatMap((p, i): GPUBindGroupLayoutEntry[] => { const { sample, dim } = gpu.picture(null, p.type); return [{ binding: i * 2 + 1, visibility: ALL, texture: { sampleType: sample, viewDimension: dim } }, { binding: i * 2 + 2, visibility: ALL, sampler: {} }] })])
  }
  /** Its bind group, up to date. */
  use(scene?: Object3D): GPUBindGroup {
    const { gpu, pics } = this; if (this.frame === gpu.frame) return this.group!; this.frame = gpu.frame; this.uniforms.here.value = scene === this.scene ? 1 : 0
    if (this.block.fill(this.uniforms)) gpu.device.queue.writeBuffer(this.buffer, 0, this.block.data)
    let other = !this.group; for (const p of pics) { const s = gpu.picture(p.u.value, p.type).stamp; if (s !== p.stamp) { p.stamp = s; other = true } }
    if (other) this.group = gpu.device.createBindGroup({ label: 'common', layout: this.layout, entries: [{ binding: 0, resource: { buffer: this.buffer } }, ...pics.flatMap((p, i) => { const { view, sampler } = gpu.picture(p.u.value, p.type); return [{ binding: i * 2 + 1, resource: view }, { binding: i * 2 + 2, resource: sampler }] })] })
    return this.group!
  }
  /** The scene is over. */ dispose() { this.gpu.pictures.later(this.buffer) }
}
