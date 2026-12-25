// Runs inside the page before a game whose pictures nobody looks at, on machines without a graphics card: a WebGPU that takes every call and draws nothing.
// The engine goes on sorting, culling, putting shaders together and counting, so every hook runs and the numbers of draw calls and triangles stay true.
// Only the pixels are missing: what is read back is black. The shaders are kept for the tools, which check them without a card (wgsl.mjs).
// It complains like a real card when something is drawn with that has been thrown away.
(() => {
  const nothing = () => {}, soon = async () => {}, thing = (x) => ({ label: '', destroy: nothing, ...x }), shaders = new Set()
  // What can be thrown away, and who holds it: a view its picture, a group of bindings all that is in it. A recording knows what it needs, and that is looked at when it is handed over.
  const mortal = (kind, x) => { const o = thing({ ...x, kind, gone: false }); o.destroy = () => { o.gone = true }; return o }, group = (d) => { const holds = []; for (const { resource: r } of d.entries) { const x = r.buffer ?? r.of; if (x?.kind) holds.push(x) } return { label: d.label ?? '', layout: d.layout, holds } }
  const told = (message) => device.onuncapturederror?.({ error: { message }, preventDefault: nothing }), complain = (what, x) => told(`Destroyed ${x.kind} [${x.kind} "${x.label}"] used in a ${what}.`)
  addEventListener('geco-ready', () => { window.__blind.first = window.__geco?.g?.render?.info }, true) // what the picture had in it when the curtain opened
  window.__blind = { /** Names of all pipelines that something was drawn with; a test may empty it. */ drawn: new Set(), /** Every pipeline that was asked for: its name, when, whether it was forced through or made beside the main thread, and when it was there. */ asked: [], /** Shaders since the last time. */ shaders: () => { const all = [...shaders]; shaders.clear(); return all } }
  // What an ordinary device offers.
  const limits = {
    maxTextureDimension1D: 8192, maxTextureDimension2D: 8192, maxTextureDimension3D: 2048, maxTextureArrayLayers: 256, maxBindGroups: 4, maxBindingsPerBindGroup: 1000, maxDynamicUniformBuffersPerPipelineLayout: 8, maxDynamicStorageBuffersPerPipelineLayout: 4, maxSampledTexturesPerShaderStage: 16, maxSamplersPerShaderStage: 16, maxStorageBuffersPerShaderStage: 8, maxStorageTexturesPerShaderStage: 4, maxUniformBuffersPerShaderStage: 12,
    maxUniformBufferBindingSize: 65536, maxStorageBufferBindingSize: 134217728, minUniformBufferOffsetAlignment: 256, minStorageBufferOffsetAlignment: 256, maxVertexBuffers: 8, maxBufferSize: 268435456, maxVertexAttributes: 16, maxVertexBufferArrayStride: 2048, maxInterStageShaderVariables: 16, maxColorAttachments: 8, maxColorAttachmentBytesPerSample: 32, maxComputeWorkgroupStorageSize: 16384, maxComputeInvocationsPerWorkgroup: 256, maxComputeWorkgroupSizeX: 256, maxComputeWorkgroupSizeY: 256, maxComputeWorkgroupSizeZ: 64, maxComputeWorkgroupsPerDimension: 65535,
  }
  const features = new Set(['core-features-and-limits', 'depth32float-stencil8', 'float32-filterable', 'float32-blendable', 'rg11b10ufloat-renderable', 'indirect-first-instance'])
  const texture = (d) => { const [w, h = 1, n = 1] = Array.isArray(d.size) ? d.size : [d.size.width, d.size.height, d.size.depthOrArrayLayers]; const t = mortal('texture', { label: d.label ?? '', width: w, height: h, depthOrArrayLayers: n, mipLevelCount: d.mipLevelCount ?? 1, sampleCount: d.sampleCount ?? 1, dimension: d.dimension ?? '2d', format: d.format, usage: d.usage }); t.createView = (v) => ({ label: v?.label ?? '', of: t }); return t }
  const buffer = (d) => mortal('buffer', { label: d.label ?? '', size: d.size, usage: d.usage, mapState: 'unmapped', mapAsync: soon, unmap: nothing, getMappedRange: (at = 0, n = d.size - at) => new ArrayBuffer(n) })
  // What a card refuses although each part by itself is right is told here as well: whatever is bound must fit the pipeline that draws with it.
  const pass = (uses, d) => {
    let p; const set = [], has = (x) => { if (x) uses.add(x) }; for (const c of d?.colorAttachments ?? []) { has(c?.view?.of ?? c?.view); has(c?.resolveTarget?.of) } has(d?.depthStencilAttachment?.view?.of)
    const look = () => { window.__blind.drawn.add(p?.label); p?.groups?.forEach((l, i) => { const g = set[i]; if (!g) told(`Nothing is bound at ${i} for the pipeline "${p.label}".`); else if (g.layout !== l && g.layout?.key !== l?.key) told(`The bind group "${g.label}" at ${i} does not have the layout that the pipeline "${p.label}" was made with.`) }) }, from = (list) => { has(list); look() }
    const own = { setPipeline: (x) => { p = x }, setVertexBuffer: (_, b) => has(b), setIndexBuffer: has, setBindGroup: (i, g) => { has(g); set[i] = g }, draw: look, drawIndexed: look, dispatchWorkgroups: look, drawIndirect: from, drawIndexedIndirect: from, dispatchWorkgroupsIndirect: from }; return new Proxy(own, { get: (o, k) => o[k] ?? nothing })
  }
  const pipeline = (d) => thing({ label: d.label ?? '', groups: d.layout?.groups, getBindGroupLayout: thing }), shader = (d) => { shaders.add(d.code); return thing({ label: d.label ?? '', getCompilationInfo: async () => ({ messages: [] }) }) }
  // With { slow: 225 } it is a card that has never seen a shader before and needs so many milliseconds for each: it has three hands for those that may come later. One that is forced through is made on its main thread, and nobody hears of anything meanwhile.
  const hands = [0, 0, 0]; let main = 0; const slow = (d, forced) => {
    const ms = window.__GECO_TOOL?.slow ?? 0, at = performance.now(), i = hands.indexOf(Math.min(...hands)), x = { name: d.label ?? '', at, forced, done: at }; window.__blind.asked.push(x); if (!ms) return x
    if (forced) x.done = main = Math.max(at, main) + ms; else x.done = hands[i] = Math.max(at, hands[i]) + ms; return x
  }
  // With blocks as well it translates in the way of everything else, as Firefox does: the page stands still for that long.
  const forced = (d) => { slow(d, true); return pipeline(d) }, later = (d) => { if (window.__GECO_TOOL?.blocks) return new Promise((done) => setTimeout(() => { const x = slow(d, false), from = performance.now(); while (performance.now() - from < window.__GECO_TOOL.slow); x.at = from; x.done = performance.now(); done(pipeline(d)) })); const x = slow(d, false), look = (done) => { const left = (x.done = Math.max(x.done, main)) - performance.now(); if (left > 0) setTimeout(look, left, done); else done(pipeline(d)) }; return x.done > x.at ? new Promise(look) : Promise.resolve(pipeline(d)) }
  const encoder = () => { const uses = new Set(), all = (...l) => { for (const x of l) { const y = x?.buffer?.kind ? x.buffer : x?.texture ?? x; if (y?.kind) uses.add(y) } }; return { label: '', beginRenderPass: (d) => pass(uses, d), beginComputePass: () => pass(uses), finish: () => ({ uses }), copyBufferToBuffer: all, copyBufferToTexture: all, copyTextureToBuffer: all, copyTextureToTexture: all, clearBuffer: all, resolveQuerySet: nothing, pushDebugGroup: nothing, popDebugGroup: nothing, insertDebugMarker: nothing } }
  const submit = (list) => { for (const { uses } of list) for (const x of uses ?? []) for (const y of x.holds ?? [x]) if (y.gone) complain('submit', y) }, write = (to) => { const x = to?.texture ?? to; if (x?.gone) complain('write', x) }
  const device = Object.assign(new EventTarget(), {
    label: '', features, limits, lost: new Promise(nothing), destroy: nothing, onuncapturederror: null, pushErrorScope: nothing, popErrorScope: async () => null, queue: { label: '', submit, writeBuffer: write, writeTexture: write, copyExternalImageToTexture: (_, to) => write(to), onSubmittedWorkDone: soon },
    createBuffer: buffer, createTexture: texture, createSampler: thing, createBindGroupLayout: thing, createPipelineLayout: thing, createBindGroup: group, createQuerySet: thing, createShaderModule: shader, createRenderPipeline: forced, createComputePipeline: forced, createRenderPipelineAsync: later, createComputePipelineAsync: later, createCommandEncoder: encoder, createRenderBundleEncoder: () => new Proxy({}, { get: (_, k) => k === 'finish' ? thing : nothing }),
  })
  Object.assign(device, { createBindGroupLayout: (d) => thing({ label: d.label ?? '', entries: d.entries, key: JSON.stringify(d.entries) }), createPipelineLayout: (d) => {
    const groups = d.bindGroupLayouts, most = limits.maxSampledTexturesPerShaderStage; for (const stage of [1, 2, 4]) { const n = groups.flatMap((l) => l?.entries ?? []).filter((e) => e.texture && e.visibility & stage).length; if (n > most) told(`The number of sampled textures (${n}) in a stage exceeds the limit of many cards (${most}): ${groups.map((l) => l?.label || (l?.entries ?? []).length).join(', ')}.`) }
    return thing({ label: d.label ?? '', groups })
  } })
  const adapter = { features, limits, info: { vendor: 'geco', architecture: 'nobody looks', device: '', description: '', isFallbackAdapter: false }, requestDevice: async () => device }
  Object.defineProperty(navigator, 'gpu', { configurable: true, value: { requestAdapter: async () => adapter, getPreferredCanvasFormat: () => 'bgra8unorm', wgslLanguageFeatures: new Set() } })
  const real = HTMLCanvasElement.prototype.getContext, made = new WeakMap(); HTMLCanvasElement.prototype.getContext = function (kind, ...a) {
    if (kind !== 'webgpu') return real.call(this, kind, ...a); let c = made.get(this); if (!c) made.set(this, c = { canvas: this, configure: nothing, unconfigure: nothing, getConfiguration: () => null, getCurrentTexture: () => texture({ size: [this.width, this.height], format: 'bgra8unorm' }) }); return c
  }
})()
