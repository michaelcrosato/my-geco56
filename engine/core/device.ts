// What kind of machine this is, found out once, before anything is unpacked.
let found: { name: string; software: boolean; canvas: HTMLCanvasElement; gl: WebGL2RenderingContext | null } | undefined
/** The picture quality this machine can keep up: 'low', 'medium' or 'high', whether it draws without a graphics card, and the canvas the game is drawn on: a second one, only to ask, would take a phone 0.1 s. */
export function machine() {
  if (found) return found
  const ua = navigator.userAgent, tv = /smart-?tv|tizen|web0s|webos|bravia|aft|googletv|crkey|hbbtv/i.test(ua), phone = /android|iphone|ipad|mobile/i.test(ua) || (navigator.maxTouchPoints > 2 && /mac/i.test(ua))
  const canvas = document.createElement('canvas'); let card = '', gl: WebGL2RenderingContext | null = null
  try { gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: true, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: !!(globalThis as any).__GECO_TOOL?.hold }); const ext = gl?.getExtension('WEBGL_debug_renderer_info'); card = gl ? String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER)) : '' } catch { /* the renderer reports it */ }
  const software = /swiftshader|llvmpipe|software|basic render/i.test(card)
  const name = software || tv ? 'low' : phone ? /apple|adreno \(tm\) [78]|mali-g[67]1[05]|mali-g[79]|immortalis|xclipse/i.test(card) ? 'medium' : 'low' : /intel/i.test(card) && !/arc/i.test(card) ? 'medium' : 'high'
  return found = { name, software, canvas, gl }
}
