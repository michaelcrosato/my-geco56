// What kind of machine this is, found out once, before anything is unpacked.
let found: { name: string; software: boolean } | undefined
/** The picture quality this machine can keep up: 'low', 'medium' or 'high', and whether it draws without a graphics card. */
export function machine(): { name: string; software: boolean } {
  if (found) return found
  const ua = navigator.userAgent, tv = /smart-?tv|tizen|web0s|webos|bravia|aft|googletv|crkey|hbbtv/i.test(ua), phone = /android|iphone|ipad|mobile/i.test(ua) || (navigator.maxTouchPoints > 2 && /mac/i.test(ua))
  let card = ''; try { const gl = document.createElement('canvas').getContext('webgl2'), ext = gl?.getExtension('WEBGL_debug_renderer_info'); card = gl ? String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER)) : ''; gl?.getExtension('WEBGL_lose_context')?.loseContext() } catch { /* the renderer reports it */ }
  const software = /swiftshader|llvmpipe|software|basic render/i.test(card)
  const name = software || tv ? 'low' : phone ? /apple|adreno \(tm\) [78]|mali-g[67]1[05]|mali-g[79]|immortalis|xclipse/i.test(card) ? 'medium' : 'low' : /intel/i.test(card) && !/arc/i.test(card) ? 'medium' : 'high'
  return found = { name, software }
}
