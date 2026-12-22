// Runs inside the page before a game whose pictures nobody looks at, on machines without a graphics card: a WebGL that takes every
// call and draws nothing. three.js goes on sorting, culling, writing programs and counting, so every hook runs and the numbers of
// draw calls and triangles stay true. Only the pixels are missing: what is read back is black, and shaders are not checked.
(() => {
  const GL = WebGL2RenderingContext, nothing = () => {}, thing = () => ({}), yes = () => true, words = () => ''
  // What an ordinary device offers.
  const LIMITS = {
    MAX_TEXTURE_IMAGE_UNITS: 16, MAX_VERTEX_TEXTURE_IMAGE_UNITS: 16, MAX_COMBINED_TEXTURE_IMAGE_UNITS: 32, MAX_TEXTURE_SIZE: 8192, MAX_CUBE_MAP_TEXTURE_SIZE: 8192, MAX_3D_TEXTURE_SIZE: 2048, MAX_ARRAY_TEXTURE_LAYERS: 2048, MAX_RENDERBUFFER_SIZE: 8192,
    MAX_VERTEX_ATTRIBS: 16, MAX_VERTEX_UNIFORM_VECTORS: 1024, MAX_FRAGMENT_UNIFORM_VECTORS: 1024, MAX_VARYING_VECTORS: 30, MAX_SAMPLES: 4, SAMPLES: 0, MAX_DRAW_BUFFERS: 8, MAX_COLOR_ATTACHMENTS: 8, MAX_UNIFORM_BUFFER_BINDINGS: 24,
    UNPACK_ROW_LENGTH: 0, UNPACK_IMAGE_HEIGHT: 0, UNPACK_SKIP_PIXELS: 0, UNPACK_SKIP_ROWS: 0, UNPACK_SKIP_IMAGES: 0, VERSION: 'WebGL 2.0', SHADING_LANGUAGE_VERSION: 'WebGL GLSL ES 3.00', VENDOR: 'Geco', RENDERER: 'nobody looks',
  }
  const EXTENSIONS = {
    EXT_color_buffer_float: {}, EXT_color_buffer_half_float: {}, OES_texture_float_linear: {}, EXT_texture_filter_anisotropic: { TEXTURE_MAX_ANISOTROPY_EXT: 0x84fe, MAX_TEXTURE_MAX_ANISOTROPY_EXT: 0x84ff }, KHR_parallel_shader_compile: { COMPLETION_STATUS_KHR: 0x91b1 },
    WEBGL_debug_renderer_info: { UNMASKED_VENDOR_WEBGL: 0x9245, UNMASKED_RENDERER_WEBGL: 0x9246 }, WEBGL_lose_context: { loseContext: nothing, restoreContext: nothing }, WEBGL_multi_draw: { multiDrawArraysWEBGL: nothing, multiDrawElementsWEBGL: nothing, multiDrawArraysInstancedWEBGL: nothing, multiDrawElementsInstancedWEBGL: nothing },
  }
  const limits = new Map([...Object.entries(LIMITS).map(([k, v]) => [GL[k], v]), [0x9245, LIMITS.VENDOR], [0x9246, LIMITS.RENDERER], [0x84ff, 16]])
  /** The calls that somebody waits for an answer from. All others do nothing. */
  const ANSWERS = {
    getParameter(k) { return k === GL.VIEWPORT || k === GL.SCISSOR_BOX ? new Int32Array([0, 0, this.canvas.width, this.canvas.height]) : limits.get(k) ?? null }, getContextAttributes() { return this.asked }, getExtension: (n) => EXTENSIONS[n] ?? null, getSupportedExtensions: () => Object.keys(EXTENSIONS),
    getProgramParameter: (_p, k) => k === GL.ACTIVE_UNIFORMS || k === GL.ACTIVE_ATTRIBUTES || k === GL.ACTIVE_UNIFORM_BLOCKS ? 0 : true, getShaderParameter: yes, getShaderInfoLog: words, getProgramInfoLog: words, getShaderSource: words, getShaderPrecisionFormat: () => ({ precision: 23, rangeMin: 127, rangeMax: 127 }),
    getUniformLocation: () => null, getAttribLocation: () => -1, getUniformBlockIndex: () => 0, getError: () => 0, isContextLost: () => false, checkFramebufferStatus: () => GL.FRAMEBUFFER_COMPLETE, fenceSync: thing, clientWaitSync: () => GL.ALREADY_SIGNALED, getSyncParameter: () => GL.SIGNALED,
  }
  const proto = { get drawingBufferWidth() { return this.canvas.width }, get drawingBufferHeight() { return this.canvas.height } }
  for (const [k, d] of Object.entries(Object.getOwnPropertyDescriptors(GL.prototype))) if (typeof d.value === 'number') proto[k] = d.value; else if (typeof d.value === 'function' && k !== 'constructor') proto[k] = ANSWERS[k] ?? (k.startsWith('create') ? thing : nothing)
  const real = HTMLCanvasElement.prototype.getContext, made = new WeakMap()
  HTMLCanvasElement.prototype.getContext = function (kind, asked) {
    if (kind !== 'webgl2') return real.call(this, kind, asked)
    if (!made.has(this)) made.set(this, Object.assign(Object.create(proto), { canvas: this, asked: { alpha: true, antialias: true, depth: true, stencil: false, premultipliedAlpha: true, preserveDrawingBuffer: false, ...asked } })); return made.get(this)
  }
})()
