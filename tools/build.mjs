// Turns a game folder into one self-contained HTML file.
import { esbuild } from './bundle.mjs'
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { createHash } from 'node:crypto'
import { addByCalls, addByOptions, callsIn, solidIn } from './calls.mjs'
import { ASSETS, loadCatalog } from './catalog.mjs'
import { plain, readConfig } from './config.mjs'
import { heard, may, namesIn, place, played } from './names.mjs'
import { gzip } from './gzip.mjs'
import { unnamed, without } from './kits.mjs'
import { plainLetters } from './letters.mjs'
import { block, pageOf } from './page.mjs'
import { like, reason } from './parts.mjs'
import { readPack, writePack } from '../pipeline/characters/pack.mjs'
import { speaks, textsOf } from './lines.mjs'
import { recordGame } from './voice.mjs'
import { closest } from './words.mjs'

export const ROOT = path.resolve(import.meta.dirname, '..'), TARGET = ['chrome87', 'safari15', 'firefox100']
const ENTRIES = ['main.ts', 'main.js', 'game.ts', 'game.js', 'index.ts', 'index.js']

/** Finds a game folder from a name or a path. A finished file is one as well: { html }. Nothing of its code is known, but it can be played. */
export function findGame(name) {
  if (!name) throw new UsageError('Say which game.', `Example: ./geco check my-game. Games here: ${listGames().join(', ') || 'none yet, make one with ./geco new my-game'}`)
  for (const p of [name, path.join(ROOT, 'games', name), path.join(ROOT, 'examples', name)]) {
    const abs = path.resolve(p); if (!fs.existsSync(abs)) continue
    if (/\.html?$/i.test(abs) && fs.statSync(abs).isFile()) return { dir: path.dirname(abs), entry: abs, name: path.basename(abs).replace(/\.html?$/i, ''), html: abs }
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
      const { size } = fs.statSync(a.path), file = path.join(ROOT, '.cache', 'rapier.wasm'), rest = path.join(ROOT, '.cache', `rapier-${size}.mjs`)
      if (!fs.existsSync(rest) || !fs.existsSync(file)) { // once: its three megabytes take half a second
        const src = fs.readFileSync(a.path, 'utf8'), m = /[\w$]+\.toByteArray\((["'`])([A-Za-z0-9+/=]{100000,})\1\)/.exec(src); if (!m) throw new Error('The physics library changed: its WebAssembly was not found.')
        fs.mkdirSync(path.dirname(file), { recursive: true }); whole(file, Buffer.from(m[2], 'base64')); whole(rest, src.slice(0, m.index) + 'globalThis.__gecoWasm' + src.slice(m.index + m[0].length))
      } return { contents: fs.readFileSync(rest, 'utf8'), loader: 'js' }
    })
  },
}
/** Where nothing in a game is solid, a world that is always empty takes the library's place. */
const air = { name: 'no-physics', setup(b) { b.onResolve({ filter: /^@dimforge\/rapier3d-compat$/ }, () => ({ path: path.join(ROOT, 'engine/physics/none.ts') })) } }
const ids = {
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
    // a ** b becomes Math.pow, and Math.pow goes through a detour that online play can send to its exact version. A square is one multiplication, the same in both: most powers are squares, and many of them stand in loops.
    Object.assign(b.initialOptions, { supported: { 'exponent-operator': false }, banner: { js: 'var __gecoPow=Math.pow;Math.pow=function(a,b){return b===2?a*a:__gecoPow(a,b)};' } })
    b.onResolve({ filter: /^geco\/test$/ }, () => ({ path: 'geco/test', namespace: 'test' })); b.onLoad({ filter: /.*/, namespace: 'test' }, () => ({ contents: 'export const test = (name, fn, o = {}) => { (window.__gecoTests ??= []).push({ name, fn, o }) }' }))
    b.onResolve({ filter: /^(https?:)?\/\// }, (a) => a.kind === 'import-statement' ? { errors: [{ text: `A finished game is one file and takes no code from the network. Install the library in the game's folder (npm install --prefix ${path.relative(process.cwd(), a.resolveDir) || '.'} …) and import it by its name, or do without: physics, sound and all of three.js are there` }] } : undefined)
    b.onResolve({ filter: /^geco(\/.*)?$/ }, (a) => ({ path: path.join(ROOT, 'engine', a.path === 'geco' ? 'index.ts' : a.path.slice(5) + '.ts') }))
    const found = new Map() // hundreds of files ask for the same few
    b.onResolve({ filter: /^(three|three\/.*|@dimforge\/.*|meshoptimizer.*|fflate)$/ }, (a) => { if (a.pluginData === 'x') return; const key = `${a.kind} ${a.path}`; let p = found.get(key); if (!p) found.set(key, p = b.resolve(a.path, { resolveDir: ROOT, kind: a.kind, pluginData: 'x' })); return p })
  },
}
/**
 * Works out which library assets a game needs: those its words and calls stand for and what these need in turn. only: nothing but these names and patterns. What words.off names stays out.
 * why tells for each what brought it: { word }, a word or a key of engine/needs, { for }, another asset, { move, of }, a move of a character, or a text.
 */
export function chooseAssets(words, catalog, { only } = {}) {
  const chosen = new Map(), missing = [], icons = new Set(), why = new Map(), off = (words.off ?? []).map(like), needs = catalog.needs
  const add = (key, w) => { if (chosen.has(key)) return; if (key.startsWith('icon:')) { icons.add(key.slice(5)); return } if (!w.for && off.some((no) => no(key))) return; const m = catalog.get(key); if (!m) { missing.push([key, w]); return } chosen.set(key, m); why.set(key, w); for (const n of m.needs ?? []) add(n, { for: key }) }
  for (const k of needs.always) add(k, 'the engine, always')
  const every = (pattern, w) => { const is = like(pattern); let n = 0; for (const kind of catalog.kinds) for (const x of catalog.names(kind)) if (is(`${kind}:${x}`)) { n++; add(`${kind}:${x}`, w) } return n }
  if (only) { for (const x of only) if (!every(x, `assets: { only: '${x}' }`)) missing.push([x, 'only']) } else {
    for (const w of words) {
      for (const kind of catalog.kinds) if (catalog.has(kind, w) && (kind === 'ambience' ? heard(words, w) : may(words, w, kind))) add(`${kind}:${w}`, { word: w })
      if (needs.words[w]) for (const k of needs.words[w]) if (words.spare?.has(w) && k.startsWith('font:')) continue; else if (k.startsWith('ambience:') ? heard(words, w) || words.weather.has(w) : k.startsWith('data:band_') && !played(words, w) ? false : may(words, w, k.startsWith('font:') ? 'fonts' : 'needs') || (k.startsWith('font:') && may(words, w, 'needs'))) add(k, { word: w })
    }
    addByCalls(needs.words, words.calls ?? new Set(), (w) => words.has(w) && may(words, w, 'needs'), (k, key) => add(k, { word: key.slice(1, -1) }))
    for (const w of words) if (w.includes('*') && /^[\w:/*-]+$/.test(w) && w.length > 2) every(w, { word: w }); else if (/^\w+:[\w/-]+$/.test(w) && catalog.get(w)) add(w, { word: w }) // 'data:body_f', written out
  }
  // Characters bring the shared moves of their skeleton: the basic set, and any move the code names.
  const moves = new Set(words); for (const w of words) for (const m of needs.moves[w] ?? []) moves.add(m); addByCalls(needs.moves, words.calls ?? new Set(), (w) => words.has(w), (m) => moves.add(m))
  const voices = Object.entries(needs.voices).filter(([c]) => words.calls?.has(c)).map(([, by]) => by)
  for (const [key, m] of [...chosen]) {
    const rig = m.rig && catalog.rigs[m.rig]; if (!rig) continue
    // Whoever may be played is heard when he leaps.
    if (m.type === 'character') for (const by of voices) for (const k of by[m.sex] ?? by.f) add(k, { for: key })
    const want = new Set(moves), move = (name, clip) => add(`clip:${m.rig}/${clip}`, { move: name, of: key }); for (const w of moves) if (rig.also && Object.hasOwn(rig.also, w)) for (const x of rig.also[w]) want.add(x)
    for (const [name, clip] of Object.entries(rig.moves)) if (rig.base.includes(name) || want.has(name)) move(name, clip)
    for (const w of moves) if (catalog.has('clip', `${m.rig}/${w}`)) move(w, w)
    // a zombie walks its own way
    for (const [name, clip] of Object.entries(m.instead ?? {})) if (rig.base.includes(name) || want.has(name)) move(name, rig.moves[clip] ?? clip)
  }
  return { chosen, missing, icons, why }
}
/** The clips of people lie packed in the library, all of a family in one file. A game gets those it needs, cut out of it and in one piece again, with what the catalogue says of them. Tells which are in there. */
export function packClips(chosen, put) {
  const by = new Map(), done = new Set(); for (const [k, m] of chosen) if (k.startsWith('clip:')) { const [rig, name] = k.slice(5).split('/'); if (!by.has(rig)) by.set(rig, []); by.get(rig).push([name, m]) }
  for (const [rig, list] of by) {
    const file = path.join(ASSETS, 'clips', rig + '.pack'); if (!fs.existsSync(file)) continue; const { head, bytes } = readPack(file), lost = list.find(([n]) => !head.clips[n]); if (lost) throw new Error(`clips/${rig}.pack has no ${lost[0]}.\n  Fix: node pipeline/characters/pack.mjs ${rig}`)
    put(`data:clips/${rig}`, writePack(rig, head.bones, list.map(([n, { f, t, b, tags, src, ...about }]) => [n, bytes(n), { ...head.clips[n], ...about }])), { t: 'pack' }); for (const [n] of list) done.add(`clip:${rig}/${n}`)
  } return done
}
const TYPES = { glb: 'glb', gltf: 'glb', png: 'png', jpg: 'jpg', jpeg: 'jpg', webp: 'webp', mp3: 'mp3', ogg: 'ogg', wav: 'wav', m4a: 'm4a', woff2: 'woff2', ttf: 'ttf', json: 'json', svg: 'svg', hdr: 'hdr' }
const KIND = { glb: 'model', gltf: 'model', png: 'texture', jpg: 'texture', jpeg: 'texture', webp: 'texture', mp3: 'sfx', ogg: 'sfx', wav: 'sfx', m4a: 'sfx', woff2: 'font', ttf: 'font', json: 'data', svg: 'data', hdr: 'hdri' }
/** Pixels across and down of a picture, from the head of its file: the page plans with them before the picture itself has arrived. */
function pixels(b, type) {
  if (type === 'png') return [b.readUInt32BE(16), b.readUInt32BE(20)]
  if (type === 'webp') { const kind = b.toString('latin1', 12, 16); if (kind === 'VP8 ') return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff]; if (kind === 'VP8L') { const n = b.readUInt32LE(21); return [(n & 0x3fff) + 1, (n >>> 14 & 0x3fff) + 1] } if (kind === 'VP8X') return [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1] }
  if (type === 'jpg') for (let i = 2; i + 9 < b.length && b[i] === 0xff;) { if (b[i + 1] >= 0xc0 && b[i + 1] <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(b[i + 1])) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)]; i += 2 + b.readUInt16BE(i + 2) }
}
/** Files a game keeps in its own assets folder become assets named after the file. music/ and ambience/ inside it set the kind. told hears of those that do not go into the page. */
export function ownAssets(dir, told = () => {}) {
  const root = path.join(dir, 'assets'), out = new Map(); if (!fs.existsSync(root)) return out
  for (const f of fs.readdirSync(root, { recursive: true }).sort()) {
    const ext = path.extname(f).slice(1).toLowerCase(), abs = path.join(root, f), name = path.basename(f, path.extname(f)); if (!fs.statSync(abs).isFile()) continue
    if (!TYPES[ext]) { if (ext && !/^(url|html?|db|ini)$/.test(ext) && !/^\.|licen[cs]e|readme|credits|copying|attribution/i.test(name)) told(`${path.join('assets', f)} is not packed: nothing in the engine reads .${ext}.\n  Fix: ${INTO[ext] ?? `Kinds that are: ${Object.keys(TYPES).join(' ')}. Anything else goes into a .json, or lies in the folder page`}.`); continue }
    const folder = f.split(path.sep)[0], kind = ['music', 'ambience', 'sfx', 'texture', 'model', 'font', 'data', 'hdri'].includes(folder) ? folder : KIND[ext], key = `${kind}:${name}`, was = out.get(key); if (was) told(`${path.relative(dir, was.abs)} and ${path.join('assets', f)} have one name, so only the second is packed.\n  Fix: call one of them something else: folders do not count.`)
    out.set(key, { t: TYPES[ext], abs, b: fs.statSync(abs).size, src: 'this game', type: kind === 'model' ? 'prop' : undefined })
  }
  return out
}
/** What people have instead of a kind that is packed. */
const INTO = Object.fromEntries([['fbx obj dae blend stl 3ds usdz', 'Save it as .glb (Blender: File, Export, glTF 2.0)'], ['gif bmp tif tiff avif tga psd ktx2 heic', 'Save it as .webp, .png or .jpg'], ['flac aac opus aif aiff wma mid midi webm', 'Save it as .mp3 or .ogg'], ['otf woff', 'Save it as .woff2 or .ttf'], ['bin', 'What belongs to a .gltf is saved with it as one .glb'], ['txt md', 'Read it in your code instead: import text from \'./assets/name.md\''], ['csv tsv yaml yml xml toml tmx', 'Save it as .json: await g.assets.json(\'data\', name)']].flatMap(([l, fix]) => l.split(' ').map((e) => [e, fix])))

const TESTS = path.join(ROOT, '.cache', 'tests'); let swept = false
/** Games of test runs that were stopped lie about, some megabytes each: after two hours nobody needs them. */
function sweep() { if (swept) return; swept = true; for (const f of fs.readdirSync(TESTS)) try { const at = path.join(TESTS, f); if (Date.now() - fs.statSync(at).mtimeMs > 7.2e6) fs.rmSync(at, { recursive: true, force: true }) } catch { /* somebody else was quicker */ } }
/** Keeps the maps of the last builds and throws the others away: at 7 MB each they would fill the disk. */
function tidy(dir, keep = 24) {
  const names = fs.readdirSync(dir); if (names.length <= keep * 1.5) return; const old = Date.now() - 900e3
  const all = names.flatMap((f) => { try { return [[path.join(dir, f), fs.statSync(path.join(dir, f)).mtimeMs]] } catch { return [] } }).sort((a, b) => b[1] - a[1]); for (const [f, t] of all.slice(keep)) if (t < old) fs.rmSync(f, { force: true })
}
/** Writes a file in one go, so that another run that is reading it never sees half of it. */
export const whole = (file, data) => { const own = `${file}.${process.pid}`; try { fs.writeFileSync(own, data); fs.renameSync(own, file) } catch (e) { fs.rmSync(own, { force: true }) /* on a full disk half a file is what keeps it full */; throw e } }
/** What every game has in it, and what never changes, is packed once. */
const packedOnce = (buf) => { const f = path.join(ROOT, '.cache', `${createHash('sha1').update(buf).digest('hex').slice(0, 16)}.gz`); try { return fs.readFileSync(f) } catch { const z = zlib.gzipSync(buf, { level: 9 }); fs.mkdirSync(path.dirname(f), { recursive: true }); whole(f, z); return z } }
/** How code is bundled, the engine's and a game's alike. */
const bundled = (minify) => ({ bundle: true, write: false, format: 'iife', target: TARGET, minify, keepNames: true, sourcemap: 'external', sourcesContent: false, outfile: 'game.js', legalComments: 'none', logLevel: 'silent', loader: { '.glsl': 'text', '.wgsl': 'text', '.html': 'text', '.css': 'text', '.md': 'text' }, define: { 'process.env.NODE_ENV': '"production"' }, tsconfigRaw: { compilerOptions: { useDefineForClassFields: true } } })
/** Only the names of classes are ever read (Entity.label). esbuild names every little function again each time it is made, thousands of times a second. */
const NAMER = /(=\s*\((\w+|\$),\s*\w+\)\s*=>\s*)([\w$]+\(\2,\s*"name",\s*\{)/, named = (out) => plainLetters({ js: out.outputFiles.find((f) => f.path.endsWith('.js')).text.replace(NAMER, (_, head, it, call) => `${head}${it}.prototype===void 0?${it}:${call}`), map: out.outputFiles.find((f) => f.path.endsWith('.map')).text })
/** For tests: the engine by itself, bundled once for all of them until one of its files changes. A game's own few lines then take a tenth of a second in place of four. */
const alones = {}, alone = (solid) => alones[!!solid] ??= (async () => {
  const dir = path.join(ROOT, '.cache', 'engine'), all = createHash('sha1'), add = (f) => { const s = fs.statSync(f); all.update(`${f} ${s.size} ${s.mtimeMs}\n`) }, walk = (d) => { for (const f of fs.readdirSync(d, { withFileTypes: true })) if (f.isDirectory()) walk(path.join(d, f.name)); else add(path.join(d, f.name)) }
  walk(path.join(ROOT, 'engine')); for (const f of ['tools/build.mjs', 'tools/letters.mjs', 'node_modules/three/package.json', 'node_modules/@dimforge/rapier3d-compat/package.json']) add(path.join(ROOT, f)); const base = path.join(dir, all.digest('hex').slice(0, 16) + (solid ? '' : '-air')), code = base + '.b64', map = base + '.map', about = base + '.json'
  if (!fs.existsSync(about)) {
    const x = named(await esbuild({ stdin: { contents: "export * from './engine/index.ts'", resolveDir: ROOT, loader: 'ts' }, ...bundled(true), absWorkingDir: ROOT, globalName: '__gecoEngine', plugins: [solid ? rapier : air, engine, ids] })), m = JSON.parse(x.map); m.sources = m.sources.map((f) => path.resolve(ROOT, f))
    fs.mkdirSync(dir, { recursive: true }); for (const f of fs.readdirSync(dir)) { const old = path.join(dir, f); try { if (Date.now() - fs.statSync(old).mtimeMs > 36e5) fs.rmSync(old) } catch { /* somebody else was quicker */ } }
    whole(code, zlib.gzipSync(x.js, { level: 6 }).toString('base64')); whole(map, JSON.stringify(m)); whole(about, JSON.stringify({ lines: x.js.split('\n').length }))
  } return { code: fs.readFileSync(code, 'utf8'), map, ...JSON.parse(fs.readFileSync(about, 'utf8')) }
})()
const more = () => ({ errors: [{ text: 'more than the engine itself' }] }), given = { name: 'given', setup(b) { b.onResolve({ filter: /^geco$/ }, () => ({ path: 'geco', namespace: 'given' })); b.onLoad({ filter: /.*/, namespace: 'given' }, () => ({ contents: 'module.exports = __gecoEngine', loader: 'js' })); b.onResolve({ filter: /^(geco\/|three|@dimforge|meshoptimizer|fflate)/ }, more); b.onLoad({ filter: /[\\/]engine[\\/]/ }, (a) => a.path.startsWith(path.join(ROOT, 'engine') + path.sep) ? more() : undefined) } }
/** What a main file says of itself in plain words: for the page, when the file itself cannot be run while it is built. */
function guess(text) {
  const main = text.slice(Math.max(0, text.search(/\bgame\s*(<[^>]*>)?\(\s*\{/))), word = (k, t = main) => new RegExp(`\\b${k}:\\s*(['"\`])((?:\\\\.|(?!\\1).)*)\\1`).exec(t)?.[2], own = /\btheme:\s*(\{[^}]*|'[^']*'|"[^"]*")/.exec(main)?.[1] ?? ''
  return { title: word('title'), look: word('look'), theme: own[0] === '{' ? Object.fromEntries(['base', 'accent', 'title', 'hud'].map((k) => [k, word(k, own)])) : own.slice(1, -1) || undefined }
}
let unpacker, aside
/** The thread beside the game: a small program of its own. */
const thread = () => aside ??= esbuild({ entryPoints: [path.join(ROOT, 'engine', 'core', 'thread.ts')], bundle: true, write: false, minify: true, format: 'iife', target: TARGET, legalComments: 'none', logLevel: 'silent' }).then((r) => Buffer.from(r.outputFiles[0].contents))
/** Unpacks the code, which is a quarter as large that way, and starts it, while what comes behind it in the file is still on its way. Browsers that cannot unpack by themselves (Safari before 16.4) get a few lines more. */
const starter = () => unpacker ??= esbuild({ stdin: { contents: `import { gunzipSync, strFromU8 } from 'fflate'
const run = (code) => { const s = document.createElement('script'), on = (e) => { if (!window.__gecoLoad.told /* game() has not been reached */) bad(e.message) }; s.textContent = code + '\\n//# sourceURL=game.html'; addEventListener('error', on); document.head.append(s) /* in the body a part of the file may just be arriving */; removeEventListener('error', on) }, bad = (e) => document.getElementById('geco').dispatchEvent(new CustomEvent('geco-fatal', { cancelable: true, detail: String(e?.message ?? e) }))
if (!window.__gecoLoad.still /* only the screen */) try {
  const all = [document.getElementById('geco-code'), ...document.querySelectorAll('template[data-piece]')], text = all.map((x) => x.content.textContent).join(''), b = Uint8Array.fromBase64 ? Uint8Array.fromBase64(text) : Uint8Array.from(atob(text), (c) => c.charCodeAt(0)); for (const x of all) x.remove()
  const own = document.getElementById('geco-own') /* in tests, where the engine is packed by itself */, go = (code) => run(own ? code + '\\n' + own.textContent : code)
  // A thread does it while the page reads on in the file: on a phone that is a tenth of a second. Where the page around the game allows none, or it does not say a word, the page does it.
  const here = () => new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).text(), beside = () => new Promise((done, no) => {
    const url = URL.createObjectURL(new Blob(['postMessage(0);onmessage=(e)=>new Response(new Blob([e.data]).stream().pipeThrough(new DecompressionStream("gzip"))).text().then(postMessage,(x)=>setTimeout(()=>{throw x}))'], { type: 'text/javascript' })), w = new Worker(url), end = (f, x) => { clearTimeout(late); URL.revokeObjectURL(url); w.terminate(); f(x) }, late = setTimeout(() => end(no), 400)
    w.onerror = (e) => { e.preventDefault(); end(no) }; w.onmessage = (e) => { if (e.data) end(done, e.data); else clearTimeout(late) }; w.postMessage(b)
  })
  if (typeof DecompressionStream === 'function') (b.length < 2e5 ? here() : beside().catch(here)).then(go).catch(bad); else setTimeout(() => { try { go(strFromU8(gunzipSync(b))) } catch (e) { bad(e) } })
} catch (e) { bad(e) }`, resolveDir: ROOT }, bundle: true, write: false, minify: true, format: 'iife', target: TARGET, logLevel: 'silent' }).then((r) => r.outputFiles[0].text.trim().replace(/<\/script/gi, '<\\/script'))
/** Sounds are heard after the first picture is seen. They come last in the file: on a slow line the game begins while they are still on their way. A song that somebody plays to has to be there. */
const LATER = (key, m) => /^(sfx|voice|ambience|music):|^data:band_/.test(key) && !m.rhythm
/** Something packed, in templates: nothing in them is run or shown, and browsers read their text a quarter faster than that of a script. What is long is cut into pieces, so that a slow line has something to tell while it comes. */
const PIECE = 2 ** 19, packs = (kind, text) => Array.from({ length: Math.max(1, Math.ceil(text.length / PIECE)) }, (_, i, n = Math.ceil(text.length / PIECE) - 1) => `<template ${i ? 'data-piece' : n > 0 ? `data-more="${n}" ${kind}` : kind}>${text.slice(i * PIECE, (i + 1) * PIECE)}</template>`), long = (list) => list.reduce((n, t) => n + t.length, 0)
/** Small scripts between them tell the page how much of the file has come. */
const told = (tags, from, every) => { const out = []; let n = from, last = from; for (const t of tags) { out.push(t); n += t.length; if (n - last > every) { last = n; out.push(`<script>__gecoLoad.got(${n})</script>`) } } return out.join('\n') }
/** A file that is done already, as buildGame would give it. What it says about itself has to be asked of the page. */
const finished = (game) => ({ game, file: game.html, finished: true, get html() { return fs.readFileSync(game.html, 'utf8') }, files: [], warnings: [], config: {}, cwd: process.cwd(), lineOffset: 0, mine: () => false })
/**
 * tests: the game's test files, bundled into the same program, so that they can import the game's own files and see the very values the running game uses.
 * quick: for the engine's own tests, whose games are a few lines: the engine is taken as it was bundled last. What goes to players is always built as one.
 */
export async function buildGame(game, { minify = true, write = true, tests, quick = false } = {}) {
  if (game.html) return finished(game); const t0 = performance.now(), catalog = loadCatalog(), warnings = [], own = ownAssets(game.dir, (w) => warnings.push(w))
  // What the game says about itself, and the files it is made of. If they do not fit together, the build below tells it better.
  const about = await readConfig(game.entry).catch(() => ({ files: [game.entry], why: 'its files do not build' })), files = about.files, unknown = [], config = about.config ? plain(about.config, (at) => unknown.push(at)) : guess(fs.readFileSync(game.entry, 'utf8')), names = (k) => k.map((x) => `game({ ${x.split('.').slice(0, 2).join(': { ')}${x.includes('.') ? ' }' : ''} })`).join(' and ')
  { const lost = about.config ? unknown.filter((x) => /^(page|loading|assets|physics|title|look|theme|hub)\b/.test(x)) : ['page', 'loading', 'hub', 'assets: { only'].filter((k) => new RegExp(`^\\s*${k.replace('{', '\\{')}\\b`, 'm').test(fs.readFileSync(game.entry, 'utf8'))); if (lost.length && about.why !== 'its files do not build') warnings.push(`The build cannot tell what ${names(lost)} will be: ${about.why || 'it is worked out while the game runs'}.\n  Fix: write it down as plain texts, numbers and lists, and leave to play(g) what needs the engine or the browser.`) }
  const words = Object.assign(namesIn(files, (w) => catalog.kinds.some((k) => catalog.has(k, w)), (w) => Object.hasOwn(catalog.needs.words, w)), { calls: addByOptions(callsIn(files), about.config, game.entry) }), solid = config.physics === true ? ['physics: true in game()'] : config.physics === false ? undefined : solidIn(files, words.calls, catalog.needs)
  // A theme of its own takes the place of the look's, and fonts of its own that of the theme's: whoever says such a word only there never sees the letters it stands for.
  { const T = config.theme, own = T?.font && T.title, base = typeof T === 'string' ? T : T?.base, text = files.map((f) => fs.readFileSync(f, 'utf8')).join('\n'), once = (w) => text.split(new RegExp(`['"\`]${w}['"\`]`)).length === 2; words.spare = new Set([T && (base || own) && config.look, own && base].filter((w) => typeof w === 'string' && once(w))) }
  let out; const shared = quick && !tests ? await alone(solid).catch(() => undefined) : undefined; if (shared) try { out = await esbuild({ entryPoints: [game.entry], ...bundled(minify), supported: { 'exponent-operator': false }, plugins: [given] }) } catch { /* it takes more than the engine itself, or does not build: that is told below */ }
  const apart = shared && out; if (!apart) try {
    out = await esbuild({
      ...(tests ? { stdin: { contents: [game.entry, ...tests].map((f) => `import ${JSON.stringify('./' + path.relative(game.dir, f).split(path.sep).join('/'))}`).join('\n'), resolveDir: game.dir } } : { entryPoints: [game.entry] }), ...bundled(minify), plugins: [solid ? rapier : air, without(ROOT, about.why === 'its files do not build' ? [] : unnamed(ROOT, [...files, ...tests ?? []])), engine, ids],
    })
  } catch (e) {
    if (!e.errors) throw new UsageError(`esbuild, which puts games together, does not run here: ${String(e?.message ?? e).trim().split('\n')[0]}`, 'Run ./setup, which installs it for this system. If it has run before, this machine may be out of memory: close other programs.')
    const { answer } = await import('./instead.mjs'), lines = (e.errors ?? []).slice(0, 8).map((x) => { const ours = answer(x.text); return `${x.location ? `${path.relative(process.cwd(), path.resolve(x.location.file))}:${x.location.line}:${x.location.column + 1}  ` : ''}${x.text}${x.location ? `\n    ${x.location.lineText.trim()}` : ''}${ours ? `\n    ${ours}` : ''}` })
    throw new UsageError(`The ${tests ? 'tests do' : 'code does'} not build.\n${lines.join('\n') || e.message}`, 'Correct the lines above.')
  }
  if (!apart) { const { text } = out.outputFiles.find((f) => f.path.endsWith('.js'))
    if (!text.includes('geco-fatal')) throw new UsageError(`${path.relative(process.cwd(), game.entry)} begins no game: it never calls game() of 'geco'.`, "import { game } from 'geco', and then call it: game({ title: 'My game', play(g) { … } }).")
    if (!NAMER.test(text)) throw new Error('esbuild changed: its helper for names was not found.') }
  const { js, map } = named(out)
  const code = apart ? shared.code : gzip(js).then((b) => b.toString('base64')); if (!apart) code.catch(() => {})
  const only = Array.isArray(config.assets) ? undefined : config.assets?.only, { chosen, missing, icons, why } = chooseAssets(words, catalog, { only: only?.filter((x) => x[0] !== '!' && ![...own.keys()].some(like(x))) }), res = { game, why, words, chosen, own }
  for (const [k, w] of missing) if (w === 'only') { const near = closest(k.replace(/^\w+:/, ''), catalog.kinds.flatMap((kind) => catalog.names(kind))); warnings.push(`assets: { only } names "${k}", which the library does not have.${near.length ? ` Did you mean ${near.map((n) => `"${n}"`).join(' or ')}?` : ''}`) } else { why.set(k, w); warnings.push(`The library has no ${k}, needed by ${reason(res, k)}.`) }
  // A game that lets itself be translated lists what it says, and may offer languages.
  const texts = speaks(game.dir, files, config) ? await textsOf(game, { files, config, words, sounds: [...[...chosen.keys(), ...own.keys()].filter((k) => k.startsWith('sfx:')).map((k) => k.slice(4)), ...Object.keys(config.sounds ?? {})], catalog }) : undefined; if (texts) { icons.add('globe'); warnings.push(...texts.warnings) }
  const uses = ['light bar', ...Object.entries({ 'adaptive triggers': /\.trigger\s*\(/, motion: /\.(tilt|lean)\b/, touchpad: /\.touch\b|['"](touchpad|swipe_\w+)['"]/, speaker: /\.speaker\s*\(/, microphone: /\.mic\b/ }).filter(([, is]) => files.some((f) => is.test(fs.readFileSync(f, 'utf8')))).map(([k]) => k)]
  const page = await pageOf(game, config, catalog, { texts: texts?.html, raw: about.config, uses }); warnings.push(...page.warnings)
  const voice = await recordGame(files); if (voice) warnings.push(...voice.warnings)
  // Recordings that are songs of a rhythm game: their beats are looked for once.
  if (['.song', '.rhythm', ':rhythm'].some((c) => words.calls.has(c))) {
    const list = [...chosen, ...own].filter(([k, m]) => k.startsWith('music:') && (m.abs || m.f)).map(([key, meta]) => ({ key, abs: meta.abs ?? path.join(ASSETS, meta.f), meta })), found = list.length ? await (await import('./beats.mjs')).beatsOf(list) : new Map()
    for (const [k, r] of found) { const to = own.has(k) ? own : chosen, m = to.get(k); to.set(k, { ...m, rhythm: r, bpm: m.bpm ?? r.bpm, beat: r.beat, meter: m.meter ?? r.meter, dur: m.dur ?? r.dur }) }
  }
  const parts = [], manifest = {}
  const put = (key, buf, meta, label = key, packed) => { const { abs, ...pub } = meta, z = /^(glb|json|svg|hdr|wasm|ttf|wav|pack)$/.test(meta.t ?? ''), data = packed ?? (z ? gzip(buf) : buf), px = /^(texture|flipbook):/.test(key) && buf.length > 30 && pixels(buf, meta.t); manifest[key] = px ? { ...pub, px } : pub; parts.push({ key, label, data, kind: `data-asset="${key}"${z ? ' data-z' : ''}`, later: LATER(key, meta) }) }
  // What only the engine asks for is not told to the game. The first turns shaders into those of WebGL where a browser has no WebGPU.
  const inner = (key, buf, w) => { put(key, buf, { t: 'wasm' }, key, packedOnce(buf)); delete manifest[key]; why.set(key, w) }
  inner('data:thread', await thread(), 'the engine, to work out sounds and shapes beside the game'); inner('data:wgsl', fs.readFileSync(path.join(ROOT, 'engine', 'gpu', 'wgsl.wasm')), 'the engine, for browsers without WebGPU'); if (solid) inner('data:rapier', fs.readFileSync(path.join(ROOT, '.cache', 'rapier.wasm')), `physics, for ${solid[0]}${solid[1] ? ` in ${place(solid[1])}` : ''}`)
  const inPacks = packClips(chosen, put); for (const k of inPacks) { const pack = `data:clips/${k.slice(5, k.indexOf('/'))}`, w = why.get(k); if (w && !why.has(pack)) why.set(pack, w.for || w.of ? { for: w.for ?? w.of } : w) } // whoever brought the first of its moves
  for (const [k, m] of chosen) if (!own.has(k) && !inPacks.has(k)) { if (!m.f) { manifest[k] = m; continue } put(k, fs.readFileSync(path.join(ASSETS, m.f)), { ...m, t: m.t ?? path.extname(m.f).slice(1) }) }
  for (const [k, m] of own) { put(k, fs.readFileSync(m.abs), m); why.set(k, `${path.relative(game.dir, m.abs)}, a file of the game`) }
  if (voice) { for (const a of voice.assets) { put(...a); why.set(a[0], 'said in the game') } manifest['data:voices'] = { inline: voice.about } }
  for (const r of new Set([...chosen.values()].map((m) => m.rig).filter((r) => r && catalog.rigs[r]))) manifest[`data:rig/${r}`] = catalog.rigs[r]
  const icon = catalog.iconsFor([...words, ...icons, ...(voice?.lines ? ['chat'] : [])], words.calls); if (icon) manifest['data:icons'] = { inline: icon }
  // A game that takes portraits of its creatures: their shaders are made ready before its first scene.
  if (words.calls.has('.portrait') && files.some((f) => /(?<!\bcamera)\.portrait\s*\(/.test(fs.readFileSync(f, 'utf8')))) manifest['data:uses'] = { inline: { portraits: 1 } }
  // Who made what is in the file, for the credits screen.
  manifest['data:credits'] = { inline: { ...Object.fromEntries([...new Set([...chosen.values()].flatMap((m) => m.src ?? []))].filter((s) => catalog.sources[s]).map((s) => [s, catalog.sources[s]])), ...voice?.credits } }
  // The program goes first and unpacks the rest as it comes; the letters of the title next, so that the loading screen can wear them.
  for (const p of parts) { const data = await p.data; p.data = undefined; p.bytes = data.length; p.sum = zlib.crc32?.(data) ?? createHash('md5').update(data).digest('hex'); p.tags = packs(p.kind, data.toString('base64')) }
  // What the browser keeps between visits (engine/core/visits.ts) is good for exactly this file.
  const packed = await code, title = `font:${page.L.font}`, mark = createHash('sha1').update(packed).update(apart ? js : '').update(JSON.stringify(manifest)); for (const p of parts) mark.update(`${p.key} ${p.sum}\n`); manifest['data:build'] = { inline: mark.digest('hex').slice(0, 16) }
  const lead = [`<script type="application/json" id="geco-manifest">${block(manifest)}</script>`, ...packs('id="geco-code"', packed), ...(apart ? [`<script type="geco/own" id="geco-own">${js.replace(/<\/script/gi, '<\\/script')}</script>`] : []), `<script>${await starter()}</script>`]
  const soon = [...lead, ...parts.filter((p) => !p.later).sort((a, b) => (b.key === title) - (a.key === title)).flatMap((p) => p.tags)], later = parts.filter((p) => p.later).flatMap((p) => p.tags), bytes = long(soon)
  const html = `<!doctype html>
<html lang="${page.lang}"><head>${page.head}</head>
<body><div id="geco">${page.load(bytes)}
${told(soon, 0, Math.max(65536, bytes / 50))}
<script>__gecoLoad.got(${bytes})</script>
${told(later, bytes, PIECE)}
${page.end}
<script>__gecoLoad.got(${bytes},true)</script></body></html>
`
  Object.assign(res, { html, warnings, config, page, cwd: process.cwd(), code: Buffer.byteLength(packed, 'base64'), parts, sizes: parts.map((p) => [p.label, p.bytes]).sort((a, b) => b[1] - a[1]), files, lineOffset: 0, ms: Math.round(performance.now() - t0), voice, texts, /** Is a file one of the game's own? */ mine: (f) => files.includes(f) || f.startsWith(game.dir + path.sep) })
  if (write) {
    const id = `${game.name}-${createHash('sha1').update(game.dir).digest('hex').slice(0, 8)}${tests ? '.test' : ''}`, dir = tests ? path.join(ROOT, '.cache', 'test-builds') : path.join(game.dir, 'dist'); fs.mkdirSync(dir, { recursive: true }); res.file = path.join(dir, `${tests ? id : game.name}.html`); whole(res.file, html)
    // Maps for the lines in error messages: eight megabytes each. Those of a test's game go when it goes.
    const own = game.dir.startsWith(TESTS + path.sep), cache = own ? dir : path.join(ROOT, '.cache', 'maps'); fs.mkdirSync(cache, { recursive: true }); res.map = path.join(cache, `${id}.map`); if (apart) { whole(`${res.map}.own`, map); whole(res.map, JSON.stringify({ parts: [[0, shared.map], [shared.lines, `${res.map}.own`]] })) } else whole(res.map, map); if (own) sweep(); else tidy(cache)
  }
  return res
}
