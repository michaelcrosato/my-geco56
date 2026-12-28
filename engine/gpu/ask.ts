// Asking for the graphics card. The page's first script does it (core/first.ts), long before the engine is there: a browser takes a tenth of a second for that, and meanwhile the program is unpacked and read.
/** What the engine uses where it is there. */
const WANTED = ['timestamp-query', 'float32-filterable', 'float32-blendable', 'rg11b10ufloat-renderable', 'indirect-first-instance', 'texture-compression-bc', 'texture-compression-etc2', 'texture-compression-astc', 'shader-f16', 'subgroups', 'depth32float-stencil8', 'depth-clip-control', 'bgra8unorm-storage', 'clip-distances', 'dual-source-blending'] as GPUFeatureName[]
const LIMITS = ['maxTextureDimension2D', 'maxTextureDimension3D', 'maxTextureArrayLayers', 'maxSampledTexturesPerShaderStage', 'maxSamplersPerShaderStage', 'maxStorageBuffersPerShaderStage', 'maxStorageTexturesPerShaderStage', 'maxStorageBufferBindingSize', 'maxUniformBufferBindingSize', 'maxBufferSize', 'maxVertexBuffers', 'maxVertexAttributes', 'maxInterStageShaderVariables', 'maxColorAttachments', 'maxColorAttachmentBytesPerSample', 'maxComputeWorkgroupStorageSize', 'maxComputeInvocationsPerWorkgroup', 'maxComputeWorkgroupSizeX', 'maxComputeWorkgroupSizeY', 'maxComputeWorkgroupSizeZ'] as const

export type Asked = Promise<{ adapter: GPUAdapter; device: GPUDevice } | null>
/** Null where there is none. hold: for the tools. */
export async function askFor(hold: boolean): Asked {
  const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' }).catch(() => null); if (!adapter) return null
  const requiredLimits: Record<string, number> = {}; for (const k of LIMITS) { const v = (adapter.limits as any)[k]; if (typeof v === 'number') requiredLimits[k] = v }
  if (hold) delete requiredLimits.maxSampledTexturesPerShaderStage // a shader that reads more than 16 pictures would be drawn here and refused by many a phone: whoever tests a game is told
  return { adapter, device: await adapter.requestDevice({ label: 'geco', requiredFeatures: WANTED.filter((f) => adapter.features.has(f)), requiredLimits }) }
}
