// Turns a game folder into one self-contained HTML file.
import { build as esbuild } from 'esbuild'
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { createHash } from 'node:crypto'
import { addByCalls, callsIn } from './calls.mjs'
import { ASSETS, loadCatalog } from './catalog.mjs'
import { heard, may, namesIn } from './names.mjs'
import { recordGame } from './voice.mjs'

export const ROOT = path.resolve(import.meta.dirname, '..')
const TARGET = ['chrome87', 'safari15', 'firefox100']
const ENTRIES = ['main.ts', 'main.js', 'game.ts', 'game.js', 'index.ts', 'index.js']

/** Finds a game folder from a name or a path. */
export function findGame(name) {
  if (!name) throw new UsageError('Say which game.', `Example: ./geco check my-game. Games here: ${listGames().join(', ') || 'none yet, make one with ./geco new my-game'}`)
  for (const p of [name, path.join(ROOT, 'games', name), path.join(ROOT, 'examples', name)]) {
    const abs = path.resolve(p); if (!fs.existsSync(abs)) continue
    const dir = fs.statSync(abs).isDirectory() ? abs : path.dirname(abs), entry = fs.statSync(abs).isFile() ? path.basename(abs) : ENTRIES.find((f) => fs.existsSync(path.join(dir, f)))
    if (entry) return { dir, entry: path.join(dir, entry), name: path.basename(dir) }
  }
  throw new UsageError(`There is no game called "${name}".`, `Games here: ${listGames().join(', ') || 'none yet, make one with ./geco new my-game'}. Or pass the path of a folder with a main.ts.`)
}
export const listGames = () => { const d = path.join(ROOT, 'games'); return fs.existsSync(d) ? fs.readdirSync(d).filter((f) => ENTRIES.some((e) => fs.existsSync(path.join(d, f, e)))) : [] }
export class UsageError extends Error { constructor(what, fix) { super(fix ? `${what}\n  Fix: ${fix}` : what); this.name = 'UsageError' } }

// Rapier ships its WebAssembly as a base64 string inside its code. Take it out, so it can be compressed with the other assets.
const rapier = {
  name: 'rapier-wasm', setup(b) {
    b.onLoad({ filter: /rapier3d-compat[\\/]dist[\\/]rapier\.mjs$/ }, async (a) => {
      const src = fs.readFileSync(a.path, 'utf8'), m = /[\w$]+\.toByteArray\((["'`])([A-Za-z0-9+/=]{100000,})\1\)/.exec(src)
      if (!m) throw new Error('The physics library changed: its WebAssembly was not found.')
      const file = path.join(ROOT, '.cache', 'rapier.wasm'), wasm = Buffer.from(m[2], 'base64'); fs.mkdirSync(path.dirname(file), { recursive: true })
      // several builds may run at once: never let one read a half-written file
      if (!fs.existsSync(file) || fs.statSync(file).size !== wasm.length) { const own = `${file}.${process.pid}`; fs.writeFileSync(own, wasm); fs.renameSync(own, file) }
      return { contents: src.slice(0, m.index) + 'globalThis.__gecoWasm' + src.slice(m.index + m[0].length), loader: 'js' }
    })
  },
}
const names = {
  name: 'three-names', setup(b) {
    b.onLoad({ filter: /three[\\/]build[\\/]three\.core\.js$/ }, (a) => {
      const src = fs.readFileSync(a.path, 'utf8'), out = src.replace(/function generateUUID\(\) \{[\s\S]*?\n\}/, "let _made = 0;\nfunction generateUUID() { return 'o' + ( ++ _made ).toString( 36 ); }")
      if (out === src) throw new Error('three.js changed: generateUUID was not found.')
      return { contents: out, loader: 'js' }
    })
  },
}
const engine = {
  name: 'geco', setup(b) {
    // a ** b becomes Math.pow, and Math.pow goes through a detour that online play can send to its exact version.
    Object.assign(b.initialOptions, { supported: { 'exponent-operator': false }, banner: { js: 'var __gecoPow=Math.pow;Math.pow=function(a,b){return __gecoPow(a,b)};' } })
    b.onResolve({ filter: /^geco\/test$/ }, () => ({ path: 'geco/test', namespace: 'test' })); b.onLoad({ filter: /.*/, namespace: 'test' }, () => ({ contents: 'export const test = (name, fn, o = {}) => { (window.__gecoTests ??= []).push({ name, fn, o }) }' }))
    b.onResolve({ filter: /^geco(\/.*)?$/ }, (a) => ({ path: path.join(ROOT, 'engine', a.path === 'geco' ? 'index.ts' : a.path.slice(5) + '.ts') }))
    b.onResolve({ filter: /^(three|three\/.*|@dimforge\/.*|meshoptimizer.*|fflate)$/ }, async (a) => a.pluginData === 'x' ? undefined : b.resolve(a.path, { resolveDir: ROOT, kind: a.kind, pluginData: 'x' }))
  },
}
/** Works out which library assets a game needs. */
export function chooseAssets(words, catalog, extra = []) {
  const chosen = new Map(), missing = [], whys = new Map()
  const icons = new Set(), add = (key, why) => { if (chosen.has(key)) return; if (key.startsWith('icon:')) { icons.add(key.slice(5)); return } const m = catalog.get(key); if (!m) { missing.push([key, why]); return } chosen.set(key, m); whys.set(key, why); for (const n of m.needs ?? []) add(n, key) }
  const needs = catalog.needs
  for (const k of needs.always) add(k, 'the engine')
  const list = [...words, ...extra]
  for (const w of list) {
    for (const kind of catalog.kinds) if (catalog.has(kind, w) && (kind === 'ambience' ? heard(words, w) : may(words, w, kind))) add(`${kind}:${w}`, `"${w}"`)
    if (needs.words[w]) for (const k of needs.words[w]) if (k.startsWith('ambience:') ? heard(words, w) || words.weather.has(w) : may(words, w, k.startsWith('font:') ? 'fonts' : 'needs') || (k.startsWith('font:') && may(words, w, 'needs'))) add(k, `"${w}"`)
  }
  addByCalls(needs.words, words.calls ?? new Set(), (w) => list.includes(w) && may(words, w, 'needs'), add)
  for (const w of list) if (w.includes('*') && /^[\w:/*-]+$/.test(w) && w.length > 2) { const re = new RegExp('^' + w.replace(/[/]/g, '\\/').replace(/\*/g, '.*') + '$'); for (const kind of catalog.kinds) for (const n of catalog.names(kind)) if (re.test(n) || re.test(`${kind}:${n}`)) add(`${kind}:${n}`, w) }
  // Characters bring the shared moves of their skeleton: the basic set, and any move the code names.
  const moves = new Set(words); for (const w of [...words, ...words.calls ?? []]) for (const m of needs.moves[w] ?? []) moves.add(m)
  for (const m of [...chosen.values()]) {
    const rig = m.rig && catalog.rigs[m.rig]; if (!rig) continue
    const want = new Set(moves); for (const w of moves) if (rig.also && Object.hasOwn(rig.also, w)) for (const x of rig.also[w]) want.add(x)
    for (const [move, clip] of Object.entries(rig.moves)) if (rig.base.includes(move) || want.has(move)) add(`clip:${m.rig}/${clip}`, move)
    for (const w of moves) if (catalog.has('clip', `${m.rig}/${w}`)) add(`clip:${m.rig}/${w}`, w)
    // a zombie walks its own way
    for (const [move, clip] of Object.entries(m.instead ?? {})) if (rig.base.includes(move) || want.has(move)) add(`clip:${m.rig}/${rig.moves[clip] ?? clip}`, move)
  }
  return { chosen, missing, whys, icons }
}
const TYPES = { glb: 'glb', gltf: 'glb', png: 'png', jpg: 'jpg', jpeg: 'jpg', webp: 'webp', mp3: 'mp3', ogg: 'ogg', wav: 'wav', m4a: 'm4a', woff2: 'woff2', ttf: 'ttf', json: 'json', svg: 'svg', hdr: 'hdr' }
const KIND = { glb: 'model', gltf: 'model', png: 'texture', jpg: 'texture', jpeg: 'texture', webp: 'texture', mp3: 'sfx', ogg: 'sfx', wav: 'sfx', m4a: 'sfx', woff2: 'font', ttf: 'font', json: 'data', svg: 'data', hdr: 'hdri' }
/** Files a game keeps in its own assets folder become assets named after the file. music/ and ambience/ inside it set the kind. */
export function ownAssets(dir) {
  const root = path.join(dir, 'assets'), out = new Map(); if (!fs.existsSync(root)) return out
  for (const f of fs.readdirSync(root, { recursive: true })) { const ext = path.extname(f).slice(1).toLowerCase(), abs = path.join(root, f); if (!TYPES[ext] || !fs.statSync(abs).isFile()) continue; const folder = f.split(path.sep)[0], kind = ['music', 'ambience', 'sfx', 'texture', 'model', 'font', 'data', 'hdri'].includes(folder) ? folder : KIND[ext]; out.set(`${kind}:${path.basename(f, path.extname(f))}`, { t: TYPES[ext], abs, b: fs.statSync(abs).size, src: 'this game', type: kind === 'model' ? 'prop' : undefined }) }
  return out
}

/** Above this a page takes long on a phone, and some places refuse it. */
const HEAVY = 25 * 1048576
/** What makes a file big and what helps, or nothing while it is not. Sizes as they are in the file, a third more than the asset's own. */
export function weight(b, most = HEAVY) {
  if (b.html.length <= most) return []
  const mb = (n) => `${(n / 1048576).toFixed(1)} MB`, kinds = new Map(), roots = new Map(), sum = b.sizes.reduce((n, x) => n + x[1] * 4 / 3, 0), add = (m, k, n) => { const x = m.get(k) ?? { n: 0, size: 0 }; x.n++; x.size += n * 4 / 3; m.set(k, x) }, by = (m) => [...m].sort((x, y) => y[1].size - x[1].size)
  for (const [key, n] of b.sizes) { add(kinds, key.split(/[: ]/)[0], n); let why = b.whys.get(key); while (b.whys.has(why)) why = b.whys.get(why); add(roots, why ?? (/^data:/.test(key) ? 'the engine' : `your own file ${key}`), n) }
  const cure = {
    music: 'a recorded track is about 1 MB. Keep two or three; music: { style: … } is played by the engine itself and costs nothing.', texture: 'fewer different surfaces and models; pictures of your own as webp or jpg, 1024 pixels at most.', model: 'leave out what nobody sees. A pattern such as tree_* brings everything that fits: name the ones you use.', clip: 'moves come with every kind of skeleton: use people of one family.', voice: 'record only the lines that matter: voice: false on the others.', ambience: 'one or two are enough for a place.', sfx: 'name sounds instead of patterns.',
  }
  return [`${mb(b.html.length)} is heavy: over ${mb(most)} a phone waits long, and some places refuse the file.`, `  Inside: ${by(kinds).slice(0, 6).map(([k, x]) => `${k} ${mb(x.size)} (${x.n})`).join(', ')}, code ${mb(b.html.length - sum)}.`,
    `  Brought in by: ${by(roots).filter(([k, x]) => k !== 'the engine' && x.size > b.html.length * 0.01).slice(0, 8).map(([k, x]) => { const in_ = /^"\.([\w]+).*\+(\w+)"$/.exec(k), at = whereIs(b.files, in_?.[2] ?? k.replace(/^"|"$/g, '')); return `${in_ ? `"${in_[2]}" in g.${in_[1]}` : k}${at ? ` (${at})` : ''} ${mb(x.size)}` }).join(', ')}.`,
    ...by(kinds).filter(([k, x]) => cure[k] && x.size > b.html.length * 0.12).slice(0, 3).map(([k]) => `  Fix, ${k}: ${cure[k]}`), "  A word that only happens to be a name of the library stays out with assets: ['!word']. All of it, largest first: ./geco build " + b.game.name + ' --assets']
}
/** file:line of a word that stands in quotes in the game's code. */
export function whereIs(files, word) { for (const f of files) { const i = fs.readFileSync(f, 'utf8').split('\n').findIndex((l) => ["'", '"', '`'].some((q) => l.includes(q + word + q))); if (i >= 0) return `${path.relative(process.cwd(), f)}:${i + 1}` } return '' }
/** Writes a file in one go, so that another run that is reading it never sees half of it. */
/** Keeps the maps of the last builds and throws the others away: at 7 MB each they would fill the disk. */
function tidy(dir, keep = 60) {
  const names = fs.readdirSync(dir); if (names.length <= keep * 1.5) return; const old = Date.now() - 3600e3
  const all = names.flatMap((f) => { try { return [[path.join(dir, f), fs.statSync(path.join(dir, f)).mtimeMs]] } catch { return [] } }).sort((a, b) => b[1] - a[1]); for (const [f, t] of all.slice(keep)) if (t < old) fs.rmSync(f, { force: true })
}
const whole = (file, data) => { const own = `${file}.${process.pid}`; fs.writeFileSync(own, data); fs.renameSync(own, file) }
let painted
/** Colours and title font of the loading screen: those of the game's theme, as far as its main file says them in plain words. Until the game itself runs nobody else knows. */
async function loadingLook(code) {
  painted ??= esbuild({ stdin: { contents: "export { THEMES } from './ui/themes'; export { LOOKS } from './render/looks'", resolveDir: path.join(ROOT, 'engine'), loader: 'ts' }, bundle: true, write: false, format: 'esm', target: 'node20', logLevel: 'silent' }).then((r) => import('data:text/javascript;base64,' + Buffer.from(r.outputFiles[0].contents).toString('base64')))
  const { THEMES, LOOKS } = await painted, word = (k, text) => new RegExp(`\\b${k}:\\s*(['"\`])([^'"\`]*)\\1`).exec(text)?.[2], own = /\btheme:\s*(\{[^}]*|'[^']*'|"[^"]*")/.exec(code)?.[1] ?? '', T = THEMES[own[0] === '{' ? word('base', own) : own.slice(1, -1)] ?? THEMES[LOOKS[word('look', code)]?.ui] ?? THEMES.clean
  const is = (c) => /^#[0-9a-f]{6}$/i.test(c ?? '') && c, rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)), mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t)), accent = rgb(is(word('accent', own)) || T.accent), shade = T.shade.split(',').map(Number)
  let bar = accent; while (bar[0] * 0.3 + bar[1] * 0.59 + bar[2] * 0.11 < 130) bar = mix(bar, [255, 244, 220], 0.18)
  return { font: word('title', own) ?? T.title, ink: is(word('hud', own)) || T.hud, bar: `rgb(${bar})`, back: `radial-gradient(120% 90% at 50% 38%,rgb(${mix(mix(shade, accent, 0.07), [255, 255, 255], 0.12)}),rgb(${mix(shade, [0, 0, 0], 0.35)}) 78%)`, edge: `rgb(${mix(shade, [0, 0, 0], 0.35)})`, weight: T.weight }
}
let unpacker
/** The last script of the page: unpacks the code, which is a quarter as large that way, and starts it. Browsers that cannot unpack by themselves (Safari before 16.4) get a few lines more. */
const starter = () => unpacker ??= esbuild({ stdin: { contents: `import { gunzipSync, strFromU8 } from 'fflate'
const el = document.getElementById('geco-code'), text = atob(el.textContent), b = new Uint8Array(text.length); for (let i = 0; i < b.length; i++) b[i] = text.charCodeAt(i); el.remove()
const run = (code) => { const s = document.createElement('script'); s.textContent = code + '\\n//# sourceURL=game.html'; document.body.append(s) }, bad = (e) => document.getElementById('geco').dispatchEvent(new CustomEvent('geco-fatal', { detail: String(e?.message ?? e) }))
if (typeof DecompressionStream === 'function') new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).text().then(run).catch(bad); else setTimeout(() => { try { run(strFromU8(gunzipSync(b))) } catch (e) { bad(e) } })`, resolveDir: ROOT }, bundle: true, write: false, minify: true, format: 'iife', target: TARGET, logLevel: 'silent' }).then((r) => r.outputFiles[0].text.trim().replace(/<\/script/gi, '<\\/script'))
/** tests: the game's test files, bundled into the same program, so that they can import the game's own files and see the very values the running game uses. */
export async function buildGame(game, { minify = true, write = true, tests } = {}) {
  const t0 = performance.now(), catalog = loadCatalog(), warnings = []
  let out
  try {
    out = await esbuild({
      ...(tests ? { stdin: { contents: [game.entry, ...tests].map((f) => `import ${JSON.stringify('./' + path.relative(game.dir, f).split(path.sep).join('/'))}`).join('\n'), resolveDir: game.dir } } : { entryPoints: [game.entry] }), bundle: true, write: false, format: 'iife', target: TARGET, minify, keepNames: true, sourcemap: 'external', sourcesContent: false, outfile: 'game.js', metafile: true, legalComments: 'none', logLevel: 'silent',
      plugins: [engine, rapier, names], loader: { '.glsl': 'text', '.html': 'text', '.css': 'text', '.md': 'text' }, define: { 'process.env.NODE_ENV': '"production"' }, tsconfigRaw: { compilerOptions: { useDefineForClassFields: true } },
    })
  } catch (e) {
    const lines = (e.errors ?? []).slice(0, 8).map((x) => `${x.location ? `${path.relative(process.cwd(), path.resolve(x.location.file))}:${x.location.line}:${x.location.column + 1}  ` : ''}${x.text}${x.location ? `\n    ${x.location.lineText.trim()}` : ''}`)
    throw new UsageError(`The ${tests ? 'tests do' : 'code does'} not build.\n${lines.join('\n') || e.message}`, 'Correct the lines above.')
  }
  // Only the names of classes are ever read (Entity.label). esbuild names every little function again each time it is made, thousands of times a second.
  const NAMER = /(=\s*\((\w+|\$),\s*\w+\)\s*=>\s*)([\w$]+\(\2,\s*"name",\s*\{)/, bundle = out.outputFiles.find((f) => f.path.endsWith('.js')).text; if (!NAMER.test(bundle)) throw new Error('esbuild changed: its helper for names was not found.')
  const js = bundle.replace(NAMER, (_, head, it, call) => `${head}${it}.prototype===void 0?${it}:${call}`), map = out.outputFiles.find((f) => f.path.endsWith('.map')).text
  const code = new Promise((done, bad) => zlib.gzip(js, { level: 9 }, (e, b) => e ? bad(e) : done(b))); code.catch(() => {})
  const files = Object.keys(out.metafile.inputs).map((f) => path.resolve(f)).filter((f) => f.startsWith(game.dir) && !f.includes('node_modules') && !(tests && f.startsWith(path.join(game.dir, 'tests') + path.sep)) && fs.existsSync(f))
  const words = Object.assign(namesIn(files, (w) => catalog.kinds.some((k) => catalog.has(k, w))), { calls: callsIn(files) }), { chosen, missing, whys, icons } = chooseAssets(words, catalog), own = ownAssets(game.dir)
  for (const [k, why] of missing) { const at = whereIs(files, why.replace(/^"|"$/g, '')); warnings.push(`The library has no ${k}, needed by ${why}${at ? ` (${at})` : ''}.`) }
  const voice = await recordGame(files); if (voice) warnings.push(...voice.warnings)
  // Recordings that are songs of a rhythm game: their beats are looked for once.
  if (['.song', '.rhythm', ':rhythm'].some((c) => words.calls.has(c))) {
    const list = [...chosen, ...own].filter(([k, m]) => k.startsWith('music:') && (m.abs || m.f)).map(([key, meta]) => ({ key, abs: meta.abs ?? path.join(ASSETS, meta.f), meta })), found = list.length ? await (await import('./beats.mjs')).beatsOf(list) : new Map()
    for (const [k, r] of found) { const to = own.has(k) ? own : chosen, m = to.get(k); to.set(k, { ...m, rhythm: r, bpm: m.bpm ?? r.bpm, beat: r.beat, meter: m.meter ?? r.meter, dur: m.dur ?? r.dur }) }
  }
  const parts = [], manifest = {}, sizes = []
  const put = (key, buf, meta, label = key) => { const { abs, ...pub } = meta, z = /^(glb|json|svg|hdr|wasm|ttf|wav)$/.test(meta.t ?? ''), data = z ? zlib.gzipSync(buf, { level: 9 }) : buf; manifest[key] = pub; parts.push(`<script type="geco/asset" data-asset="${key}"${z ? ' data-z' : ''}>${data.toString('base64')}</script>`); sizes.push([label, data.length]) }
  for (const [k, m] of chosen) if (!own.has(k)) { if (!m.f) { manifest[k] = m; continue } put(k, fs.readFileSync(path.join(ASSETS, m.f)), { ...m, t: m.t ?? path.extname(m.f).slice(1) }) }
  for (const [k, m] of own) put(k, fs.readFileSync(m.abs), m)
  if (voice) { for (const a of voice.assets) put(...a); manifest['data:voices'] = { inline: voice.about } }
  for (const r of new Set([...chosen.values()].map((m) => m.rig).filter((r) => r && catalog.rigs[r]))) manifest[`data:rig/${r}`] = catalog.rigs[r]
  const icon = catalog.iconsFor([...words, ...icons, ...(voice?.lines ? ['chat'] : [])], words.calls); if (icon) manifest['data:icons'] = { inline: icon }
  // A torch or another cone light, found or lit later in the game: its shaders are made ready at the start.
  if (words.calls.has('.torch') || files.some((f) => /\btoward\s*:/.test(fs.readFileSync(f, 'utf8')))) manifest['data:uses'] = { inline: { cones: 1 } }
  // Who made what is in the file, for the credits screen.
  manifest['data:credits'] = { inline: { ...Object.fromEntries([...new Set([...chosen.values()].flatMap((m) => m.src ?? []))].filter((s) => catalog.sources[s]).map((s) => [s, catalog.sources[s]])), ...voice?.credits } }
  put('data:rapier', fs.readFileSync(path.join(ROOT, '.cache', 'rapier.wasm')), { t: 'wasm' }); delete manifest['data:rapier']
  const text = fs.readFileSync(game.entry, 'utf8'), main = text.slice(Math.max(0, text.search(/\bgame\s*(<[^>]*>)?\(\s*\{/))), L = await loadingLook(main), title = /title:\s*(["'`])((?:\\.|(?!\1).)*)\1/.exec(main)?.[2] ?? game.name
  const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
  // While the file comes in over a slow line, the bar follows it: a third of the way for all of it.
  const told = [], bytes = parts.reduce((n, p) => n + p.length, 0); let sum = 0, step = 0; for (const p of parts) { told.push(p); sum += p.length; if (sum / bytes > step + 0.04) { step = sum / bytes; told.push(`<script>document.querySelector('#geco-load b').style.transform='scaleX(${(0.02 + step * 0.32).toFixed(3)})'</script>`) } }
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>${esc(title)}</title>
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover,user-scalable=no">
<meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-status-bar-style" content="black-translucent"><meta name="theme-color" content="${L.edge}">
<style>html,body{margin:0;height:100%;background:${L.edge};color:${L.ink};overflow:hidden;overscroll-behavior:none;-webkit-text-size-adjust:100%}#geco{position:fixed;inset:0;overflow:hidden;font-family:system-ui,sans-serif;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent}.geco-canvas{position:absolute;inset:0;display:block;outline:none}#geco-load{position:absolute;inset:0;display:grid;place-content:center;justify-items:center;gap:clamp(16px,4vmin,34px);background:${L.back};transition:opacity .5s;z-index:99;text-align:center;padding:24px}#geco-load h1{margin:0;max-width:min(90vw,16em);font-size:clamp(30px,13vmin,120px);font-weight:${L.weight};line-height:1.05;text-wrap:balance}#geco-load i{position:relative;display:block;width:min(340px,56vw);height:clamp(5px,1vmin,9px);border-radius:9px;background:rgba(255,255,255,.16);overflow:hidden}#geco-load b,#geco-load i::after{position:absolute;inset:0;border-radius:9px;background:${L.bar};transform:scaleX(.02);transform-origin:0 0;will-change:transform}#geco-load i::after{content:'';background:linear-gradient(90deg,transparent,rgba(255,255,255,.5),transparent);width:40%;animation:geco-load 1.6s linear infinite}@keyframes geco-load{from{transform:translateX(-100%)}to{transform:translateX(250%)}}#geco-load p{max-width:60ch;white-space:pre-wrap;text-align:left;font:14px/1.5 ui-monospace,monospace;color:#ffd0c8}</style></head>
<body><div id="geco"><div id="geco-load" data-font="${esc(L.font)}"><h1>${esc(title)}</h1><i><b></b></i></div></div>
<script type="application/json" id="geco-manifest">${JSON.stringify(manifest).replace(/</g, '\\u003c')}</script>
${told.join('\n')}
<script>(function(){var r=document.getElementById('geco'),l=document.getElementById('geco-load'),done=0;r.addEventListener('geco-ready',function(){done=1;if(window.__GECO_TOOL)return l.remove();l.style.pointerEvents='none';l.style.opacity=0;setTimeout(function(){l.remove()},600)});function bad(m){if(done)return;done=1;l.innerHTML='<h1>This game could not start</h1><p></p>';l.lastChild.textContent=m}r.addEventListener('geco-fatal',function(e){bad(e.detail)});addEventListener('error',function(e){if(!window.__geco)bad(String(e.message||e))})})()</script>
<script type="geco/code" id="geco-code">${(await code).toString('base64')}</script>
<script>${await starter()}</script></body></html>
`
  const res = { game, html, warnings, cwd: process.cwd(), sizes: sizes.sort((a, b) => b[1] - a[1]), chosen, whys, files, lineOffset: 0, ms: Math.round(performance.now() - t0), words, voice }
  if (write) {
    const id = `${game.name}-${createHash('sha1').update(game.dir).digest('hex').slice(0, 8)}${tests ? '.test' : ''}`, dir = tests ? path.join(ROOT, '.cache', 'test-builds') : path.join(game.dir, 'dist'); fs.mkdirSync(dir, { recursive: true }); res.file = path.join(dir, `${tests ? id : game.name}.html`); whole(res.file, html)
    const cache = path.join(ROOT, '.cache', 'maps'); fs.mkdirSync(cache, { recursive: true }); res.map = path.join(cache, `${id}.map`); whole(res.map, map); tidy(cache)
  }
  return res
}
