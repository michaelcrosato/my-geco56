// The whole engine in Node, without a browser: rules, physics, poses, plugins and hooks run as they do in a game, on a page that is none and
// with a graphics card that takes every call and draws nothing. For tools and tests that look at numbers: a game stands in a second, and a
// machine that is short of memory does not mind. Pictures, layout, sound and the browser's own ways are not to be had here.
//   const s = await bare(`g.box({ pos: [0, 0.5, 6] })`, { config: `controls: ['jump']`, tool: { motion: 'look' } })
//   await s.run(2); s.g.count('crate'); s.eval((g) => g.time); s.errors(); s.close()
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import zlib from 'node:zlib'
import { buildGame, ROOT } from './build.mjs'

const nothing = () => {}, STEP = 1 / 60, WIDE = 1280, HIGH = 720
/** Something that has whatever one asks of it. */
const anything = (own = {}, other = () => nothing) => new Proxy(own, { get: (t, k) => k in t ? t[k] : other(String(k), t), set: (t, k, v) => { t[k] = v; return true } })

// ---- a page ----
const style = () => anything({ setProperty: nothing, removeProperty: nothing, getPropertyValue: () => '' }, () => '')
class El extends EventTarget {
  parentNode = null; children = []; childNodes = this.children; style = style(); dataset = {}; attributes = {}; id = ''; value = ''; className = ''; nodeType = 1; isConnected = true; text = ''; html = ''; made = new Map()
  constructor(tag = 'div') { super(); this.tagName = this.nodeName = tag.toUpperCase(); const has = new Set(); this.classList = { add: (...c) => c.forEach((x) => has.add(x)), remove: (...c) => c.forEach((x) => has.delete(x)), toggle: (c, on = !has.has(c)) => { if (on) has.add(c); else has.delete(c); return on }, contains: (c) => has.has(c), replace: nothing } }
  get ownerDocument() { return globalThis.document } get parentElement() { return this.parentNode } get firstChild() { return this.children[0] ?? null } get lastChild() { return this.children.at(-1) ?? null } get firstElementChild() { return this.firstChild } get lastElementChild() { return this.lastChild } get nextSibling() { return null } get previousSibling() { return null } get nodeValue() { return this.text } get nextElementSibling() { return null } get previousElementSibling() { return null }
  get textContent() { return this.text + this.children.map((c) => c.textContent).join('') } set textContent(v) { this.text = String(v ?? ''); this.children.length = 0 } get innerText() { return this.textContent } set innerText(v) { this.textContent = v } get innerHTML() { return this.html } set innerHTML(v) { this.html = String(v); this.children.length = 0; this.text = ''; this.made.clear(); pieces(this, this.html) } get outerHTML() { return this.html } set outerHTML(_v) {}
  append(...l) { for (const x of l) if (x && typeof x === 'object') { x.remove?.(); x.parentNode = this; this.children.push(x) } } prepend(...l) { this.append(...l) } appendChild(x) { this.append(x); return x } insertBefore(x) { return this.appendChild(x) } insertAdjacentElement(_at, x) { return this.appendChild(x) } insertAdjacentHTML(_at, v) { pieces(this, String(v)) } replaceChildren(...l) { this.children.length = 0; this.append(...l) } removeChild(x) { x.remove(); return x } before() {} after() {} replaceWith() {}
  remove() { const l = this.parentNode?.children, i = l ? l.indexOf(this) : -1; if (i >= 0) l.splice(i, 1); this.parentNode = null }
  setAttribute(k, v) { this.attributes[k] = String(v); if (k.startsWith('data-')) this.dataset[k.slice(5)] = String(v) } getAttribute(k) { return this.attributes[k] ?? null } hasAttribute(k) { return k in this.attributes } removeAttribute(k) { delete this.attributes[k] } toggleAttribute() {}
  // Markup is read only as far as numbers need it. Whoever looks for a piece that is not there is given one.
  querySelector(s) { const e = found(this, s)[0]; if (e) return e; if (!this.made.has(s)) this.made.set(s, new El()); return this.made.get(s) } querySelectorAll(s) { return found(this, s) } closest() { return null } matches() { return false } contains(x) { for (; x; x = x.parentNode) if (x === this) return true; return false }
  get clientWidth() { return WIDE } get clientHeight() { return HIGH } get offsetWidth() { return WIDE } get offsetHeight() { return HIGH } get scrollWidth() { return 0 } get scrollHeight() { return 0 } getBoundingClientRect() { return { x: 0, y: 0, left: 0, top: 0, right: WIDE, bottom: HIGH, width: WIDE, height: HIGH } }
  animate() { return anything({ finished: Promise.resolve(), onfinish: null }) } getAnimations() { return [] } hasPointerCapture() { return false } requestPointerLock() { return Promise.resolve() } requestFullscreen() { return Promise.resolve() } cloneNode() { return new El(this.tagName) } attachShadow() { return new El() }
}
for (const k of ['focus', 'blur', 'click', 'select', 'scrollTo', 'scrollIntoView', 'setPointerCapture', 'releasePointerCapture', 'showPopover']) El.prototype[k] = nothing
const SINGLE = /^(br|img|input|hr|col|source|meta|link|path|circle|ellipse|rect|line|polyline|polygon|use|stop)$/i
/** The pieces of some markup: which stands in which, with names, classes and words. */
function pieces(to, markup) {
  let at = to; for (const [, end, tag, rest, words] of markup.matchAll(/<(\/?)([a-z][\w-]*)((?:"[^"]*"|'[^']*'|[^>"'])*)>|([^<]+)/gi)) {
    if (words !== undefined) { at.text += words; continue } if (end) { for (let x = at; x && x !== to; x = x.parentNode) if (x.tagName === tag.toUpperCase()) { at = x.parentNode; break } continue }
    const e = /^canvas$/i.test(tag) ? new Canvas() : new El(tag); for (const [, k, a, b, c] of rest.matchAll(/([\w:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)) { const v = a ?? b ?? c ?? ''; e.setAttribute(k, v); if (k === 'id') e.id = v; else if (k === 'value') e.value = v; else if (k === 'class') { e.className = v; for (const x of v.split(/\s+/)) if (x) e.classList.add(x) } }
    at.append(e); if (!/\/\s*$/.test(rest) && !SINGLE.test(tag)) at = e
  }
}
function* under(e) { for (const c of e.children) if (c instanceof El) { yield c; yield* under(c) } }
const fits = (e, s) => { const m = /^([\w-]*)((?:[#.][\w-]+)*)(?:\[([\w-]+)(?:="?([^"\]]*)"?)?\])?$/.exec(s.trim()); if (!m || !(m[1] || m[2] || m[3]) || m[1] && e.tagName !== m[1].toUpperCase()) return false; for (const p of m[2].match(/[#.][\w-]+/g) ?? []) if (p[0] === '#' ? e.id !== p.slice(1) : !e.classList.contains(p.slice(1)) && !` ${e.className} `.includes(` ${p.slice(1)} `)) return false; const v = m[3] && (m[3].startsWith('data-') ? e.dataset[m[3].slice(5)] : e.attributes[m[3]]); return !m[3] || v !== undefined && (m[4] === undefined || v === m[4]) }
const found = (e, s) => { const parts = s.split(','), out = []; for (const c of under(e)) if (parts.some((p) => fits(c, p))) out.push(c); return out }

// ---- a graphics card ----
const NAMES = {}; let last = 0x10000; /** Constants get their numbers when somebody first asks for them. */ const num = (k) => NAMES[k] ??= last++
const LIMITS = { MAX_TEXTURE_IMAGE_UNITS: 16, MAX_VERTEX_TEXTURE_IMAGE_UNITS: 16, MAX_COMBINED_TEXTURE_IMAGE_UNITS: 32, MAX_TEXTURE_SIZE: 8192, MAX_CUBE_MAP_TEXTURE_SIZE: 8192, MAX_3D_TEXTURE_SIZE: 2048, MAX_ARRAY_TEXTURE_LAYERS: 2048, MAX_RENDERBUFFER_SIZE: 8192, MAX_VERTEX_ATTRIBS: 16, MAX_VERTEX_UNIFORM_VECTORS: 1024, MAX_FRAGMENT_UNIFORM_VECTORS: 1024, MAX_VARYING_VECTORS: 30, MAX_SAMPLES: 4, SAMPLES: 0, MAX_DRAW_BUFFERS: 8, MAX_COLOR_ATTACHMENTS: 8, MAX_UNIFORM_BUFFER_BINDINGS: 24, UNPACK_ROW_LENGTH: 0, UNPACK_IMAGE_HEIGHT: 0, UNPACK_SKIP_PIXELS: 0, UNPACK_SKIP_ROWS: 0, UNPACK_SKIP_IMAGES: 0, VERSION: 'WebGL 2.0', SHADING_LANGUAGE_VERSION: 'WebGL GLSL ES 3.00', VENDOR: 'Geco', RENDERER: 'nobody looks' }
class GL {}
const card = (canvas, asked) => {
  const is = (k, ...names) => names.some((n) => NAMES[n] === k), own = { canvas, drawingBufferWidth: WIDE, drawingBufferHeight: HIGH, drawingBufferColorSpace: 'srgb', getContextAttributes: () => ({ alpha: true, antialias: true, depth: true, stencil: false, premultipliedAlpha: true, preserveDrawingBuffer: false, ...asked }), getSupportedExtensions: () => [], isContextLost: () => false, getError: () => 0, fenceSync: () => ({}), clientWaitSync: () => num('ALREADY_SIGNALED'), getSyncParameter: () => num('SIGNALED'), checkFramebufferStatus: () => num('FRAMEBUFFER_COMPLETE'),
    getExtension: (n) => /float|anisotropic|parallel|debug_renderer|lose_context|multi_draw/.test(n) ? anything({}, (k) => /^[A-Z0-9_]+$/.test(k) ? num(k) : nothing) : null, getParameter: (k) => is(k, 'VIEWPORT', 'SCISSOR_BOX') ? new Int32Array([0, 0, WIDE, HIGH]) : LIMITS[Object.keys(LIMITS).find((n) => NAMES[n] === k)] ?? null,
    getProgramParameter: (_p, k) => is(k, 'ACTIVE_UNIFORMS', 'ACTIVE_ATTRIBUTES', 'ACTIVE_UNIFORM_BLOCKS') ? 0 : true, getShaderParameter: () => true, getShaderInfoLog: () => '', getProgramInfoLog: () => '', getShaderSource: () => '', getShaderPrecisionFormat: () => ({ precision: 23, rangeMin: 127, rangeMax: 127 }), getUniformLocation: () => null, getAttribLocation: () => -1, getUniformBlockIndex: () => 0 }
  return new Proxy(Object.assign(Object.create(GL.prototype), own), { get: (t, k) => k in t || typeof k !== 'string' ? t[k] : /^[A-Z][A-Z0-9_]*$/.test(k) ? num(k) : k.startsWith('create') ? () => ({}) : nothing, has: () => true })
}
const pixels = (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }), paint = () => ({ addColorStop: nothing, setTransform: nothing })
const drawing = (canvas) => anything({ canvas, measureText: (s) => ({ width: String(s).length * 8, actualBoundingBoxAscent: 8, actualBoundingBoxDescent: 2 }), getImageData: (_x, _y, w, h) => pixels(w, h), createImageData: pixels, createLinearGradient: paint, createRadialGradient: paint, createConicGradient: paint, createPattern: paint, getTransform: () => ({}), isPointInPath: () => false })
class Canvas extends El { width = 300; height = 150; constructor() { super('canvas') } getContext(kind, asked) { return this.context ??= kind === '2d' ? drawing(this) : /^webgl2$/.test(kind) ? card(this, asked) : null } toDataURL() { return 'data:,' } toBlob(f) { f(new Blob([])) } }

// ---- sound ----
const knob = () => anything({ value: 0 }), KNOBS = /^(gain|frequency|Q|detune|pan|delayTime|playbackRate|threshold|knee|ratio|attack|release|offset|position[XYZ]|orientation[XYZ]|forward[XYZ]|up[XYZ])$/, node = () => anything({ connect: (x) => x }, (k, t) => KNOBS.test(k) ? t[k] = knob() : nothing), tape = (n, long, rate) => ({ duration: long / rate, length: long, numberOfChannels: n, sampleRate: rate, getChannelData: () => new Float32Array(long), copyToChannel: nothing, copyFromChannel: nothing })
class Sound { constructor() { return anything({ currentTime: 0, sampleRate: 48000, state: 'running', destination: node(), listener: node(), createBuffer: tape, decodeAudioData: async () => tape(1, 48000, 48000), resume: async () => {}, suspend: async () => {}, close: async () => {} }, (k) => k.startsWith('create') ? node : nothing) } }

// ---- all of it, in place of what a browser has ----
const FIRST = { math: Object.fromEntries(Object.getOwnPropertyNames(Math).map((k) => [k, Math[k]])), every: globalThis.setInterval }
function page(tool, manifest, assets) {
  const G = globalThis, put = (o) => { for (const [k, value] of Object.entries(o)) Object.defineProperty(G, k, { value, writable: true, configurable: true }) }, store = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), clear: () => m.clear(), key: (i) => [...m.keys()][i] ?? null, get length() { return m.size } } }, media = () => anything({ matches: false }), ears = new EventTarget(), with_ = (e, o) => Object.assign(e, o)
  const doc = new El('#document'), html = new El('html'), head = new El('head'), body = new El('body'); doc.append(html); html.append(head, body); with_(doc, { documentElement: html, head, body, activeElement: body, hidden: false, visibilityState: 'visible', fonts: { add: nothing, ready: Promise.resolve(), load: async () => [], check: () => true }, createElement: (t) => /^canvas$/i.test(t) ? new Canvas() : new El(t), createElementNS: (_n, t) => doc.createElement(t), createTextNode: (t) => with_(new El('#text'), { nodeType: 3, text: t }), createDocumentFragment: () => new El('#fragment'), getElementById: (id) => { for (const e of under(doc)) if (e.id === id) return e; return null }, hasFocus: () => true, exitPointerLock: nothing, elementFromPoint: () => null, createRange: () => anything({ getBoundingClientRect: () => ({ width: 0, height: 0 }), getClientRects: () => [] }), createTreeWalker: (e) => ({ list: [...under(e)], currentNode: e, nextNode() { return this.list.length ? this.currentNode = this.list.shift() : null } }) })
  body.append(with_(new El(), { id: 'geco' }), with_(new El('script'), { id: 'geco-manifest', text: JSON.stringify(manifest) }), ...assets.map(([name, text, packed]) => with_(new El('script'), { text, dataset: { asset: name }, attributes: packed ? { 'data-z': '' } : {} })))
  for (const k of Object.keys(FIRST.math)) if (typeof Math[k] === 'function') Math[k] = FIRST.math[k] // a game puts exact ones in their place
  put({ window: G, self: G, document: doc, innerWidth: WIDE, innerHeight: HIGH, devicePixelRatio: 1, screen: anything({ width: WIDE, height: HIGH, orientation: anything({ type: 'landscape-primary', lock: async () => {} }) }), location: anything({ href: 'file:///bare', search: '', hash: '', protocol: 'file:', host: '', pathname: '/bare', origin: 'null' }), localStorage: store(), sessionStorage: store(), matchMedia: media, getComputedStyle: style, CSS: { supports: () => true, escape: (s) => s }, visualViewport: with_(new EventTarget(), { width: WIDE, height: HIGH, scale: 1, offsetLeft: 0, offsetTop: 0 }),
    navigator: anything({ userAgent: 'Node', platform: 'Linux', language: 'en', languages: ['en'], maxTouchPoints: 0, hardwareConcurrency: 4, onLine: true, getGamepads: () => [], gpu: undefined, mediaDevices: undefined, userActivation: { hasBeenActive: true, isActive: true } }), requestAnimationFrame: () => 0, cancelAnimationFrame: nothing, requestIdleCallback: nothing, addEventListener: ears.addEventListener.bind(ears), removeEventListener: ears.removeEventListener.bind(ears), dispatchEvent: ears.dispatchEvent.bind(ears),
    HTMLElement: El, Element: El, Node: El, NodeFilter: { SHOW_ALL: 4294967295, SHOW_ELEMENT: 1, SHOW_TEXT: 4, FILTER_ACCEPT: 1, FILTER_REJECT: 2, FILTER_SKIP: 3 }, HTMLCanvasElement: Canvas, HTMLImageElement: class extends El {}, HTMLVideoElement: class extends El {}, HTMLInputElement: class extends El {}, ImageBitmap: class {}, ImageData: class { constructor(d, w, h) { Object.assign(this, typeof d === 'number' ? pixels(d, w) : { data: d, width: w, height: h ?? d.length / 4 / w }) } }, OffscreenCanvas: class extends Canvas { constructor(w, h) { super(); this.width = w; this.height = h } convertToBlob() { return Promise.resolve(new Blob([])) } }, createImageBitmap: async (_b, o) => ({ width: o?.resizeWidth ?? 4, height: o?.resizeHeight ?? 4, close: nothing }), Image: class extends El { constructor() { super('img') } set src(_v) { queueMicrotask(() => this.onload?.()) } decode() { return Promise.resolve() } }, FontFace: class { constructor(family) { this.family = family } load() { return Promise.resolve(this) } },
    WebGL2RenderingContext: GL, WebGLRenderingContext: class {}, AudioContext: Sound, OfflineAudioContext: Sound, ...Object.fromEntries(['ResizeObserver', 'MutationObserver', 'IntersectionObserver'].map((k) => [k, class { observe() {} unobserve() {} disconnect() {} takeRecords() { return [] } }])), ...Object.fromEntries(['PointerEvent', 'KeyboardEvent', 'MouseEvent', 'TouchEvent', 'WheelEvent', 'UIEvent'].map((k) => [k, class extends Event {}])), __GECO_TOOL: tool, __geco: undefined,
    // What a game leaves running must not keep this process alive.
    setInterval: (...a) => FIRST.every(...a).unref(), MessageChannel: class { port1 = { onmessage: null, close: nothing }; port2 = { postMessage: (data) => { setImmediate(() => this.port1.onmessage?.({ data })) }, close: nothing } } })
}

// ---- games ----
/** What a built game holds, kept until the engine, the library or the game's own code changes: building takes longest. */
async function built(main) {
  const stamp = createHash('sha1').update(main), walk = (d) => { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const at = path.join(d, f.name); if (f.isDirectory()) walk(at); else { const s = fs.statSync(at); stamp.update(`${at}|${s.mtimeMs}|${s.size}`) } } }; for (const d of ['engine', 'assets/catalog']) walk(path.join(ROOT, d)); stamp.update(fs.readFileSync(path.join(ROOT, 'tools', 'build.mjs')))
  const keep = path.join(ROOT, '.cache', 'bare'), file = path.join(keep, stamp.digest('hex').slice(0, 20) + '.html'); let html
  try { html = fs.readFileSync(file, 'utf8') } catch {
    const dir = path.join(ROOT, '.cache', 'tests', `bare-${process.pid}-${count}`), entry = path.join(dir, 'main.ts'); fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(entry, main); try { html = (await buildGame({ dir, entry, name: 'bare' }, { minify: false, write: false })).html } finally { fs.rmSync(dir, { recursive: true, force: true }) }
    fs.mkdirSync(keep, { recursive: true }); fs.writeFileSync(`${file}.${process.pid}`, html); fs.renameSync(`${file}.${process.pid}`, file); const age = (f) => { try { return fs.statSync(f).mtimeMs } catch { return 0 } }; for (const f of fs.readdirSync(keep).map((f) => path.join(keep, f)).sort((a, b) => age(b) - age(a)).slice(16)) fs.rmSync(f, { force: true })
  }
  return { manifest: JSON.parse(/ id="geco-manifest">([^]*?)<\/script>/.exec(html)[1]), assets: [...html.matchAll(/<script type="geco\/asset" data-asset="([^"]+)"( data-z)?>([^<]*)<\/script>/g)].map((m) => [m[1], m[3], !!m[2]]), code: zlib.gunzipSync(Buffer.from(/ id="geco-code">([^<]*)</.exec(html)[1], 'base64')).toString() }
}
let count = 0
/**
 * Runs a game from the body of play(g), or from a whole main.ts when it calls game() itself. Options as those of play() in tests/harness.mjs: config, imports, before, tool.
 * It gives back the game as g, and what a session of the harness has too: run eval errors close, all in this very process. One game at a time.
 */
export async function bare(body, { config = '', imports = '', before = '', tool } = {}) {
  count++; const main = /\bgame\s*\(/.test(body) ? body : `import { game, vec, deg, THREE, Entity${imports ? ', ' + imports : ''} } from 'geco'\n${before && before + '\n'}game({ title: 'Bare', ${config ? config + ',' : ''} play(g) {\n${body}\n} })\nvoid vec; void deg; void THREE; void Entity\n`, { manifest, assets, code } = await built(main)
  page({ hold: true, seed: 7, mute: true, device: 'desktop', quality: 'low', scene: 'play', catalog: {}, ...(process.env.MOTION && { motion: process.env.MOTION }), ...tool }, manifest, assets); vm.runInThisContext(code, { filename: 'game.js' })
  while (!(globalThis.__geco?.ready || globalThis.__geco?.failed)) await new Promise((r) => setTimeout(r, 1)); const api = globalThis.__geco, errors = (warnings = false) => api.reports.filter((r) => warnings || r.level === 'error').map((r) => `${r.text}${r.stack ? '\n' + r.stack.split('\n').slice(1, 5).join('\n') : ''}`)
  if (api.failed) throw new Error(`The game did not start.\n${errors(true).join('\n')}`)
  return { g: api.g, api, errors, run: (seconds) => api.run(seconds, false), tick: (n) => api.tick(n), /** Everything that a picture asks for, without the picture. */ frame: (dt = STEP, alpha = 1) => api.g._frame(dt, alpha, false), eval: async (fn, arg) => fn(api.g, arg), close: async () => { globalThis.__geco = undefined } }
}
