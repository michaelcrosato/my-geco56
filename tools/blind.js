// Runs inside the page before a game whose pictures nobody looks at, on machines without a graphics card: a WebGPU that takes every call and draws nothing.
// The engine goes on sorting, culling, putting shaders together and counting, so every hook runs and the numbers of draw calls and triangles stay true.
// Only the pixels are missing: what is read back is black. The shaders are kept for the tools, which check them without a card (wgsl.mjs).
(() => {
  const nothing = () => {}, soon = async () => {}, thing = (x) => ({ label: '', destroy: nothing, ...x }), shaders = new Set()
  addEventListener('geco-ready', () => { window.__blind.first = window.__geco?.g?.render?.info }, true) // what the picture had in it when the curtain opened
  window.__blind = { /** Every pipeline that was asked for: its name, when, whether it was forced through or made beside the main thread, and when it was there. */ asked: [], /** Shaders since the last time. */ shaders: () => { const all = [...shaders]; shaders.clear(); return all } }
  // What an ordinary device offers.
  const limits = {
    maxTextureDimension1D: 8192, maxTextureDimension2D: 8192, maxTextureDimension3D: 2048, maxTextureArrayLayers: 256, maxBindGroups: 4, maxBindingsPerBindGroup: 1000, maxDynamicUniformBuffersPerPipelineLayout: 8, maxDynamicStorageBuffersPerPipelineLayout: 4, maxSampledTexturesPerShaderStage: 16, maxSamplersPerShaderStage: 16, maxStorageBuffersPerShaderStage: 8, maxStorageTexturesPerShaderStage: 4, maxUniformBuffersPerShaderStage: 12,
    maxUniformBufferBindingSize: 65536, maxStorageBufferBindingSize: 134217728, minUniformBufferOffsetAlignment: 256, minStorageBufferOffsetAlignment: 256, maxVertexBuffers: 8, maxBufferSize: 268435456, maxVertexAttributes: 16, maxVertexBufferArrayStride: 2048, maxInterStageShaderVariables: 16, maxColorAttachments: 8, maxColorAttachmentBytesPerSample: 32, maxComputeWorkgroupStorageSize: 16384, maxComputeInvocationsPerWorkgroup: 256, maxComputeWorkgroupSizeX: 256, maxComputeWorkgroupSizeY: 256, maxComputeWorkgroupSizeZ: 64, maxComputeWorkgroupsPerDimension: 65535,
  }
  const features = new Set(['core-features-and-limits', 'depth32float-stencil8', 'float32-filterable', 'float32-blendable', 'rg11b10ufloat-renderable', 'indirect-first-instance'])
  const texture = (d) => { const [w, h = 1, n = 1] = Array.isArray(d.size) ? d.size : [d.size.width, d.size.height, d.size.depthOrArrayLayers]; return thing({ label: d.label ?? '', width: w, height: h, depthOrArrayLayers: n, mipLevelCount: d.mipLevelCount ?? 1, sampleCount: d.sampleCount ?? 1, dimension: d.dimension ?? '2d', format: d.format, usage: d.usage, createView: thing }) }
  const buffer = (d) => thing({ label: d.label ?? '', size: d.size, usage: d.usage, mapState: 'unmapped', mapAsync: soon, unmap: nothing, getMappedRange: (at = 0, n = d.size - at) => new ArrayBuffer(n) })
  const pass = () => new Proxy({}, { get: () => nothing }), pipeline = (d) => thing({ label: d.label ?? '', getBindGroupLayout: thing }), shader = (d) => { shaders.add(d.code); return thing({ label: d.label ?? '', getCompilationInfo: async () => ({ messages: [] }) }) }
  // With { slow: 225 } it is a card that has never seen a shader before and needs so many milliseconds for each: it has three hands for those that may come later. One that is forced through is made on its main thread, and nobody hears of anything meanwhile.
  const hands = [0, 0, 0]; let main = 0; const slow = (d, forced) => {
    const ms = window.__GECO_TOOL?.slow ?? 0, at = performance.now(), i = hands.indexOf(Math.min(...hands)), x = { name: d.label ?? '', at, forced, done: at }; window.__blind.asked.push(x); if (!ms) return x
    if (forced) x.done = main = Math.max(at, main) + ms; else x.done = hands[i] = Math.max(at, hands[i]) + ms; return x
  }
  const forced = (d) => { slow(d, true); return pipeline(d) }, later = (d) => { const x = slow(d, false), look = (done) => { const left = (x.done = Math.max(x.done, main)) - performance.now(); if (left > 0) setTimeout(look, left, done); else done(pipeline(d)) }; return x.done > x.at ? new Promise(look) : Promise.resolve(pipeline(d)) }
  const encoder = () => ({ label: '', beginRenderPass: pass, beginComputePass: pass, finish: thing, copyBufferToBuffer: nothing, copyBufferToTexture: nothing, copyTextureToBuffer: nothing, copyTextureToTexture: nothing, clearBuffer: nothing, resolveQuerySet: nothing, pushDebugGroup: nothing, popDebugGroup: nothing, insertDebugMarker: nothing })
  const device = Object.assign(new EventTarget(), {
    label: '', features, limits, lost: new Promise(nothing), destroy: nothing, onuncapturederror: null, pushErrorScope: nothing, popErrorScope: async () => null, queue: { label: '', submit: nothing, writeBuffer: nothing, writeTexture: nothing, copyExternalImageToTexture: nothing, onSubmittedWorkDone: soon },
    createBuffer: buffer, createTexture: texture, createSampler: thing, createBindGroupLayout: thing, createPipelineLayout: thing, createBindGroup: thing, createQuerySet: thing, createShaderModule: shader, createRenderPipeline: forced, createComputePipeline: forced, createRenderPipelineAsync: later, createComputePipelineAsync: later, createCommandEncoder: encoder, createRenderBundleEncoder: () => new Proxy({}, { get: (_, k) => k === 'finish' ? thing : nothing }),
  })
  const adapter = { features, limits, info: { vendor: 'geco', architecture: 'nobody looks', device: '', description: '', isFallbackAdapter: false }, requestDevice: async () => device }
  Object.defineProperty(navigator, 'gpu', { configurable: true, value: { requestAdapter: async () => adapter, getPreferredCanvasFormat: () => 'bgra8unorm', wgslLanguageFeatures: new Set() } })
  const real = HTMLCanvasElement.prototype.getContext, made = new WeakMap(); HTMLCanvasElement.prototype.getContext = function (kind, ...a) {
    if (kind !== 'webgpu') return real.call(this, kind, ...a); let c = made.get(this); if (!c) made.set(this, c = { canvas: this, configure: nothing, unconfigure: nothing, getConfiguration: () => null, getCurrentTexture: () => texture({ size: [this.width, this.height], format: 'bgra8unorm' }) }); return c
  }
})()
