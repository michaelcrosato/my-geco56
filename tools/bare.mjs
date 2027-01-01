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
import { guard } from './guard.mjs'

const nothing = () => {}, STEP = 1 / 60, WIDE = 1280, HIGH = 720
/** Something that has whatever one asks of it. */
const anything = (own = {}, other = () => nothing) => new Proxy(own, { get: (t, k) => k in t ? t[k] : other(String(k), t), set: (t, k, v) => { t[k] = v; return true } })

// ---- a page ----
const style = () => anything({ setProperty: nothing, removeProperty: nothing, getPropertyValue: () => '' }, () => '')
class El extends EventTarget {
  parentNode = null; children = []; childNodes = this.children; #style = style(); dataset = {}; attributes = {}; id = ''; value = ''; className = ''; nodeType = 1; isConnected = true; text = ''; html = ''; made = new Map()
  constructor(tag = 'div') { super(); this.tagName = this.nodeName = tag.toUpperCase(); const has = new Set(); this.classList = { add: (...c) => c.forEach((x) => has.add(x)), remove: (...c) => c.forEach((x) => has.delete(x)), toggle: (c, on = !has.has(c)) => { if (on) has.add(c); else has.delete(c); return on }, contains: (c) => has.has(c), replace: nothing } }
  get style() { return this.#style } set style(_v) { /* as text it says nothing here */ } get ownerDocument() { return globalThis.document } get parentElement() { return this.parentNode } get firstChild() { return this.children[0] ?? null } get lastChild() { return this.children.at(-1) ?? null } get firstElementChild() { return this.firstChild } get lastElementChild() { return this.lastChild } get nextSibling() { return null } get previousSibling() { return null } get nodeValue() { return this.text } get nextElementSibling() { return null } get previousElementSibling() { return null }
  get textContent() { return this.text + this.children.map((c) => c.textContent).join('') } set textContent(v) { this.text = String(v ?? ''); this.children.length = 0 } get innerText() { return this.textContent } set innerText(v) { this.textContent = v } get innerHTML() { return this.html } set innerHTML(v) { this.html = String(v); this.children.length = 0; this.text = ''; this.made.clear(); pieces(this, this.html) } get outerHTML() { return this.html } set outerHTML(_v) {}
  append(...l) { for (const x of l) if (x && typeof x === 'object') { x.remove?.(); x.parentNode = this; this.children.push(x) } } prepend(...l) { this.append(...l) } appendChild(x) { this.append(x); return x } insertBefore(x) { return this.appendChild(x) } insertAdjacentElement(_at, x) { return this.appendChild(x) } insertAdjacentHTML(_at, v) { pieces(this, String(v)) } replaceChildren(...l) { this.children.length = 0; this.append(...l) } removeChild(x) { x.remove(); return x } before() {} after() {} replaceWith() {}
  remove() { const l = this.parentNode?.children, i = l ? l.indexOf(this) : -1; if (i >= 0) l.splice(i, 1); this.parentNode = null }
  setAttribute(k, v) { this.attributes[k] = String(v); if (k.startsWith('data-')) this.dataset[k.slice(5)] = String(v) } getAttribute(k) { return this.attributes[k] ?? null } hasAttribute(k) { return k in this.attributes } removeAttribute(k) { delete this.attributes[k] } toggleAttribute() {}
  // Markup is read only as far as numbers need it. Whoever looks for a piece that is not there is given one.
  querySelector(s) { const e = found(this, s)[0]; if (e) return e; if (!this.made.has(s)) this.made.set(s, new El()); return this.made.get(s) } querySelectorAll(s) { return found(this, s) } closest() { return null } matches() { return false } contains(x) { for (; x; x = x.parentNode) if (x === this) return true; return false }
  get clientWidth() { return WIDE } get clientHeight() { return HIGH } get offsetWidth() { return WIDE } get offsetHeight() { return HIGH } get scrollWidth() { return 0 } get scrollHeight() { return 0 } getClientRects() { return [this.getBoundingClientRect()] } getBoundingClientRect() { return { x: 0, y: 0, left: 0, top: 0, right: WIDE, bottom: HIGH, width: WIDE, height: HIGH } }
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

// ---- a canvas ----
const pixels = (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }), paint = () => ({ addColorStop: nothing, setTransform: nothing })
const drawing = (canvas) => anything({ canvas, measureText: (s) => ({ width: String(s).length * 8, actualBoundingBoxAscent: 8, actualBoundingBoxDescent: 2 }), getImageData: (_x, _y, w, h) => pixels(w, h), createImageData: pixels, createLinearGradient: paint, createRadialGradient: paint, createConicGradient: paint, createPattern: paint, getTransform: () => ({}), isPointInPath: () => false })
class Canvas extends El { width = 300; height = 150; constructor() { super('canvas') } getContext(kind) { return kind === '2d' ? this.context ??= drawing(this) : null } toDataURL() { return 'data:,' } toBlob(f) { f(new Blob([])) } }

// ---- a graphics card ----
/** The numbers a browser has for what a buffer or a texture is good for. The card itself is that of blind.js, as for tests in a browser that look at no picture. */
const bits = (names) => Object.fromEntries(names.split(' ').map((k, i) => [k, 1 << i])), FLAGS = {
  GPUBufferUsage: bits('MAP_READ MAP_WRITE COPY_SRC COPY_DST INDEX VERTEX UNIFORM STORAGE INDIRECT QUERY_RESOLVE'), GPUTextureUsage: bits('COPY_SRC COPY_DST TEXTURE_BINDING STORAGE_BINDING RENDER_ATTACHMENT'), GPUShaderStage: bits('VERTEX FRAGMENT COMPUTE'), GPUMapMode: bits('READ WRITE'), GPUColorWrite: { ...bits('RED GREEN BLUE ALPHA'), ALL: 15 },
}, BLIND = new vm.Script(fs.readFileSync(path.join(import.meta.dirname, 'blind.js'), 'utf8'), { filename: 'blind.js' }), getContext = Canvas.prototype.getContext

// ---- sound ----
const knob = () => anything({ value: 0 }), KNOBS = /^(gain|frequency|Q|detune|pan|delayTime|playbackRate|threshold|knee|ratio|attack|release|offset|position[XYZ]|orientation[XYZ]|forward[XYZ]|up[XYZ])$/, node = () => anything({ connect: (x) => x }, (k, t) => KNOBS.test(k) ? t[k] = knob() : nothing), tape = (n, long, rate) => ({ duration: long / rate, length: long, numberOfChannels: n, sampleRate: rate, getChannelData: () => new Float32Array(long), copyToChannel: nothing, copyFromChannel: nothing })
class Sound { constructor() { return anything({ currentTime: 0, sampleRate: 48000, state: 'running', destination: node(), listener: node(), createBuffer: tape, decodeAudioData: async () => tape(1, 48000, 48000), resume: async () => {}, suspend: async () => {}, close: async () => {} }, (k) => k.startsWith('create') ? node : nothing) } }

// ---- all of it, in place of what a browser has ----
const FIRST = { math: Object.fromEntries(Object.getOwnPropertyNames(Math).map((k) => [k, Math[k]])), every: globalThis.setInterval, mark: performance.mark }
function page(tool, manifest, assets) {
  const G = globalThis, put = (o) => { for (const [k, value] of Object.entries(o)) Object.defineProperty(G, k, { value, writable: true, configurable: true }) }, store = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), clear: () => m.clear(), key: (i) => [...m.keys()][i] ?? null, get length() { return m.size } } }, media = () => anything({ matches: false }), ears = new EventTarget(), with_ = (e, o) => Object.assign(e, o); let hash = ''
  const doc = new El('#document'), html = new El('html'), head = new El('head'), body = new El('body'); doc.append(html); html.append(head, body); with_(doc, { documentElement: html, head, body, activeElement: body, hidden: false, visibilityState: 'visible', fonts: { add: nothing, ready: Promise.resolve(), load: async () => [], check: () => true }, createElement: (t) => /^canvas$/i.test(t) ? new Canvas() : new El(t), createElementNS: (_n, t) => doc.createElement(t), createTextNode: (t) => with_(new El('#text'), { nodeType: 3, text: t }), createDocumentFragment: () => new El('#fragment'), getElementById: (id) => { for (const e of under(doc)) if (e.id === id) return e; return null }, hasFocus: () => true, exitPointerLock: nothing, elementFromPoint: () => null, createRange: () => anything({ getBoundingClientRect: () => ({ width: 0, height: 0 }), getClientRects: () => [] }), createTreeWalker: (e) => ({ list: [...under(e)], currentNode: e, nextNode() { return this.list.length ? this.currentNode = this.list.shift() : null } }) })
  body.append(with_(new El(), { id: 'geco' }), with_(new El('script'), { id: 'geco-manifest', text: JSON.stringify(manifest) }), ...assets.map(([name, text, packed]) => with_(new El('template'), { content: { textContent: text }, dataset: { asset: name }, attributes: packed ? { 'data-z': '' } : {} })))
  performance.mark = FIRST.mark; delete G.attract // whatever one game has put round them would keep all of it, and the games before it
  for (const k of Object.keys(FIRST.math)) if (typeof Math[k] === 'function') Math[k] = FIRST.math[k] // a game puts exact ones in their place
  put({ window: G, self: G, document: doc, innerWidth: WIDE, innerHeight: HIGH, devicePixelRatio: 1, screen: anything({ width: WIDE, height: HIGH, orientation: anything({ type: 'landscape-primary', lock: async () => {} }) }), location: anything({ href: 'file:///bare', search: '', get hash() { return hash }, set hash(v) { hash = v && v[0] !== '#' ? `#${v}` : v; queueMicrotask(() => ears.dispatchEvent(new Event('hashchange'))) }, protocol: 'file:', host: '', pathname: '/bare', origin: 'null' }), localStorage: store(), sessionStorage: store(), matchMedia: media, getComputedStyle: style, CSS: { supports: () => true, escape: (s) => s }, visualViewport: with_(new EventTarget(), { width: WIDE, height: HIGH, scale: 1, offsetLeft: 0, offsetTop: 0 }),
    navigator: anything({ userAgent: 'Node', platform: 'Linux', language: 'en', languages: ['en'], maxTouchPoints: 0, hardwareConcurrency: 4, onLine: true, getGamepads: () => [], hid: undefined, usb: undefined, bluetooth: undefined, mediaDevices: undefined, userActivation: { hasBeenActive: true, isActive: true } }), requestAnimationFrame: () => 0, cancelAnimationFrame: nothing, requestIdleCallback: nothing, addEventListener: ears.addEventListener.bind(ears), removeEventListener: ears.removeEventListener.bind(ears), dispatchEvent: ears.dispatchEvent.bind(ears),
    HTMLElement: El, Element: El, Node: El, NodeFilter: { SHOW_ALL: 4294967295, SHOW_ELEMENT: 1, SHOW_TEXT: 4, FILTER_ACCEPT: 1, FILTER_REJECT: 2, FILTER_SKIP: 3 }, HTMLCanvasElement: Canvas, HTMLImageElement: class extends El {}, HTMLVideoElement: class extends El {}, HTMLInputElement: class extends El {}, ImageBitmap: class {}, FileReader: class { result = 'data:,'; readAsDataURL() { queueMicrotask(() => this.onload?.()) } }, ImageData: class { constructor(d, w, h) { Object.assign(this, typeof d === 'number' ? pixels(d, w) : { data: d, width: w, height: h ?? d.length / 4 / w }) } }, OffscreenCanvas: class extends Canvas { constructor(w, h) { super(); this.width = w; this.height = h } convertToBlob() { return Promise.resolve(new Blob([])) } }, createImageBitmap: async (_b, o) => ({ width: o?.resizeWidth ?? 4, height: o?.resizeHeight ?? 4, close: nothing }), Image: class extends El { constructor() { super('img') } set src(_v) { queueMicrotask(() => this.onload?.()) } decode() { return Promise.resolve() } }, FontFace: class { constructor(family) { this.family = family } load() { return Promise.resolve(this) } },
    ...FLAGS, Path2D: class { constructor() { return anything() } }, AudioContext: Sound, OfflineAudioContext: Sound, ...Object.fromEntries(['ResizeObserver', 'MutationObserver', 'IntersectionObserver'].map((k) => [k, class { observe() {} unobserve() {} disconnect() {} takeRecords() { return [] } }])), ...Object.fromEntries(['PointerEvent', 'KeyboardEvent', 'MouseEvent', 'TouchEvent', 'WheelEvent', 'UIEvent'].map((k) => [k, class extends Event {}])), __GECO_TOOL: tool, __geco: undefined,
    // What a game leaves running must not keep this process alive.
    setInterval: (...a) => FIRST.every(...a).unref(), MessageChannel: class { port1 = { onmessage: null, close: nothing }; port2 = { postMessage: (data) => { setImmediate(() => this.port1.onmessage?.({ data })) }, close: nothing } } })
  Canvas.prototype.getContext = getContext; BLIND.runInThisContext()
}

// ---- games ----
/** What a built game holds, kept until the engine, the library or the game's own code changes: building takes longest. */
async function built(main, files) {
  const stamp = createHash('sha1').update(main).update(JSON.stringify(files)), walk = (d) => { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const at = path.join(d, f.name); if (f.isDirectory()) walk(at); else { const s = fs.statSync(at); stamp.update(`${at}|${s.mtimeMs}|${s.size}`) } } }; for (const d of ['engine', 'assets/catalog']) walk(path.join(ROOT, d)); for (const f of ['build.mjs', 'bare.mjs']) stamp.update(fs.readFileSync(path.join(ROOT, 'tools', f)))
  const keep = path.join(ROOT, '.cache', 'bare'), file = path.join(keep, stamp.digest('hex').slice(0, 20) + '.html'); let html
  try { html = fs.readFileSync(file, 'utf8') } catch {
    const dir = path.join(ROOT, '.cache', 'tests', `bare-${process.pid}-${count}`), entry = path.join(dir, 'main.ts'); for (const [f, text] of Object.entries({ ...files, 'main.ts': main })) { const at = path.join(dir, f); fs.mkdirSync(path.dirname(at), { recursive: true }); fs.writeFileSync(at, text) } const awake = setInterval(nothing, 1000) /* the bundler does not keep a process that waits for it */; try { html = (await buildGame({ dir, entry, name: 'bare' }, { minify: false, write: false, quick: true })).html } finally { clearInterval(awake); fs.rmSync(dir, { recursive: true, force: true }) }
    fs.mkdirSync(keep, { recursive: true }); fs.writeFileSync(`${file}.${process.pid}`, html); fs.renameSync(`${file}.${process.pid}`, file); const age = (f) => { try { return fs.statSync(f).mtimeMs } catch { return 0 } }; for (const f of fs.readdirSync(keep).map((f) => path.join(keep, f)).sort((a, b) => age(b) - age(a)).slice(16)) fs.rmSync(f, { force: true })
  }
  // What is long lies in the file in pieces, one behind the other. The engine, which all games of a test share, is packed; the game's own lines stand behind it as they are.
  const parts = []; for (const [, about, text] of html.matchAll(/<template ([^>]*)>([^<]*)<\/template>/g)) if (about === 'data-piece') parts.at(-1).text += text; else parts.push({ name: /data-asset="([^"]+)"/.exec(about)?.[1], packed: / data-z/.test(about), code: about.includes('id="geco-code"'), text })
  return { manifest: JSON.parse(/ id="geco-manifest">([^]*?)<\/script>/.exec(html)[1]), assets: parts.filter((p) => p.name).map((p) => [p.name, p.text, p.packed]), code: parts.find((p) => p.code).text, own: /<script type="geco\/own"[^>]*>([^]*?)<\/script>/.exec(html)?.[1] }
}
/** The engine, read and translated once for all games of a test: that takes longer than most scenes. */
let engine = { text: '' }; const program = (text) => { if (engine.text !== text) engine = { text, script: new vm.Script(zlib.gunzipSync(Buffer.from(text, 'base64')).toString(), { filename: 'game.js' }) }; return engine.script }
let count = 0
/**
 * Runs a game from the body of play(g), or from a whole main.ts when it calls game() itself. Options as those of play() in tests/harness.mjs: config, imports, before, tool, and files, the others of the game beside it.
 * It gives back the game as g, and what a session of the harness has too: run eval errors close, all in this very process. One game at a time.
 */
export async function bare(body, { config = '', imports = '', before = '', files = {}, tool } = {}) {
  guard() /* a game that never ends would take all the memory there is */
  count++; const main = /\bgame\s*\(/.test(body) ? body : `import { game, vec, deg, THREE, Entity${imports ? ', ' + imports : ''} } from 'geco'\n${before && before + '\n'}game({ title: 'Bare', ${config ? config + ',' : ''} play(g) {\n${body}\n} })\nvoid vec; void deg; void THREE; void Entity\n`, { manifest, assets, code, own } = await built(main, files)
  page({ hold: true, seed: 7, mute: true, device: 'desktop', quality: 'low', scene: 'play', catalog: {}, ...(process.env.MOTION && { motion: process.env.MOTION }), ...tool }, manifest, assets); program(code).runInThisContext(); if (own) vm.runInThisContext(own, { filename: 'own.js' })
  while (!(globalThis.__geco?.ready || globalThis.__geco?.failed)) await new Promise((r) => setTimeout(r, 1)); const api = globalThis.__geco, errors = (warnings = false) => api.reports.filter((r) => warnings || r.level === 'error').map((r) => `${r.text}${r.stack ? '\n' + r.stack.split('\n').slice(1, 5).join('\n') : ''}`)
  if (api.failed) throw new Error(`The game did not start.\n${errors(true).join('\n')}`)
  return { g: api.g, api, errors, run: (seconds) => api.run(seconds, false), tick: (n) => api.tick(n), /** Everything that a picture asks for, without the picture. */ frame: (dt = STEP, alpha = 1) => api.g._frame(dt, alpha, false), eval: async (fn, arg) => fn(api.g, arg), close: async () => { globalThis.__geco = undefined } }
}
