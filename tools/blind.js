// Runs inside the page before a game whose pictures nobody looks at, on machines without a graphics card: a WebGPU that takes every call and draws nothing.
// The engine goes on sorting, culling, putting shaders together and counting, so every hook runs and the numbers of draw calls and triangles stay true.
// Only the pixels are missing: what is read back is black. The shaders are kept for the tools, which check them without a card (wgsl.mjs).
(() => {
  const nothing = () => {}, soon = async () => {}, thing = (x) => ({ label: '', destroy: nothing, ...x }), shaders = new Set()
  window.__blind = { /** Shaders since the last time. */ shaders: () => { const all = [...shaders]; shaders.clear(); return all } }
  // What an ordinary device offers.
  const limits = {
    maxTextureDimension1D: 8192, maxTextureDimension2D: 8192, maxTextureDimension3D: 2048, maxTextureArrayLayers: 256, maxBindGroups: 4, maxBindingsPerBindGroup: 1000, maxDynamicUniformBuffersPerPipelineLayout: 8, maxDynamicStorageBuffersPerPipelineLayout: 4, maxSampledTexturesPerShaderStage: 16, maxSamplersPerShaderStage: 16, maxStorageBuffersPerShaderStage: 8, maxStorageTexturesPerShaderStage: 4, maxUniformBuffersPerShaderStage: 12,
    maxUniformBufferBindingSize: 65536, maxStorageBufferBindingSize: 134217728, minUniformBufferOffsetAlignment: 256, minStorageBufferOffsetAlignment: 256, maxVertexBuffers: 8, maxBufferSize: 268435456, maxVertexAttributes: 16, maxVertexBufferArrayStride: 2048, maxInterStageShaderVariables: 16, maxColorAttachments: 8, maxColorAttachmentBytesPerSample: 32, maxComputeWorkgroupStorageSize: 16384, maxComputeInvocationsPerWorkgroup: 256, maxComputeWorkgroupSizeX: 256, maxComputeWorkgroupSizeY: 256, maxComputeWorkgroupSizeZ: 64, maxComputeWorkgroupsPerDimension: 65535,
  }
  const features = new Set(['core-features-and-limits', 'depth32float-stencil8', 'float32-filterable', 'float32-blendable', 'rg11b10ufloat-renderable', 'indirect-first-instance'])
  const texture = (d) => { const [w, h = 1, n = 1] = Array.isArray(d.size) ? d.size : [d.size.width, d.size.height, d.size.depthOrArrayLayers]; return thing({ label: d.label ?? '', width: w, height: h, depthOrArrayLayers: n, mipLevelCount: d.mipLevelCount ?? 1, sampleCount: d.sampleCount ?? 1, dimension: d.dimension ?? '2d', format: d.format, usage: d.usage, createView: thing }) }
  const buffer = (d) => thing({ label: d.label ?? '', size: d.size, usage: d.usage, mapState: 'unmapped', mapAsync: soon, unmap: nothing, getMappedRange: (at = 0, n = d.size - at) => new ArrayBuffer(n) })
  const pass = () => new Proxy({}, { get: () => nothing }), pipeline = (d) => thing({ label: d.label ?? '', getBindGroupLayout: thing }), shader = (d) => { shaders.add(d.code); return thing({ label: d.label ?? '', getCompilationInfo: async () => ({ messages: [] }) }) }
  const encoder = () => ({ label: '', beginRenderPass: pass, beginComputePass: pass, finish: thing, copyBufferToBuffer: nothing, copyBufferToTexture: nothing, copyTextureToBuffer: nothing, copyTextureToTexture: nothing, clearBuffer: nothing, resolveQuerySet: nothing, pushDebugGroup: nothing, popDebugGroup: nothing, insertDebugMarker: nothing })
  const device = Object.assign(new EventTarget(), {
    label: '', features, limits, lost: new Promise(nothing), destroy: nothing, onuncapturederror: null, pushErrorScope: nothing, popErrorScope: async () => null, queue: { label: '', submit: nothing, writeBuffer: nothing, writeTexture: nothing, copyExternalImageToTexture: nothing, onSubmittedWorkDone: soon },
    createBuffer: buffer, createTexture: texture, createSampler: thing, createBindGroupLayout: thing, createPipelineLayout: thing, createBindGroup: thing, createQuerySet: thing, createShaderModule: shader, createRenderPipeline: pipeline, createComputePipeline: pipeline, createRenderPipelineAsync: async (d) => pipeline(d), createComputePipelineAsync: async (d) => pipeline(d), createCommandEncoder: encoder, createRenderBundleEncoder: () => new Proxy({}, { get: (_, k) => k === 'finish' ? thing : nothing }),
  })
  const adapter = { features, limits, info: { vendor: 'geco', architecture: 'nobody looks', device: '', description: '', isFallbackAdapter: false }, requestDevice: async () => device }
  Object.defineProperty(navigator, 'gpu', { configurable: true, value: { requestAdapter: async () => adapter, getPreferredCanvasFormat: () => 'bgra8unorm', wgslLanguageFeatures: new Set() } })
  const real = HTMLCanvasElement.prototype.getContext, made = new WeakMap(); HTMLCanvasElement.prototype.getContext = function (kind, ...a) {
    if (kind !== 'webgpu') return real.call(this, kind, ...a); let c = made.get(this); if (!c) made.set(this, c = { canvas: this, configure: nothing, unconfigure: nothing, getConfiguration: () => null, getCurrentTexture: () => texture({ size: [this.width, this.height], format: 'bgra8unorm' }) }); return c
  }
})()
