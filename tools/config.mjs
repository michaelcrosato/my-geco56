// What a game says about itself in game({ … }), known while it is built. Its files run here for a moment, with everything that comes from the engine,
// from three.js or from a browser replaced by something that does nothing and never complains. No scene is played, and nothing of this machine can be reached.
import path from 'node:path'
import vm from 'node:vm'
import { esbuild } from './bundle.mjs'

/** Stands for whatever is not known before the game runs: it can be called, made, read, written, gone through and awaited, and is worth nothing. */
export const NOTHING = (() => {
  const f = function () {}, of = (k) => k === Symbol.toPrimitive ? (hint) => hint === 'number' ? 0 : '' : k === Symbol.iterator ? function* () { for (let i = 0; i < 4; i++) yield it } : k === 'then' ? undefined : it
  const it = new Proxy(f, { get: (t, k) => k === 'prototype' ? t.prototype : of(k), set: () => true, defineProperty: () => true, deleteProperty: () => true, has: () => true, apply: () => it, construct: (_t, _a, made) => made === it ? it : Object.create(made.prototype) })
  f.prototype = new Proxy({}, { get: (_t, k) => of(k) }); return it
})()
/** A module that has every name somebody imports. */
const module = (own) => { const m = new Proxy({ __esModule: true, ...own }, { get: (t, k) => k in t ? t[k] : NOTHING, getPrototypeOf: () => m }); return m }
const NAMES = { name: 'nothing', setup(b) { b.onResolve({ filter: /^[^./]/ }, (a) => a.kind === 'entry-point' || path.isAbsolute(a.path) ? undefined : { path: a.path, namespace: 'nothing' }); b.onLoad({ filter: /.*/, namespace: 'nothing' }, (a) => ({ contents: `module.exports = __take(${JSON.stringify(a.path)})`, loader: 'js' })) } }

let sets
/** The sets of controls that the engine has ready: they are the same whether a game runs or not. */
const controls = () => sets ??= esbuild({ entryPoints: [path.join(import.meta.dirname, '..', 'engine', 'input', 'sets.ts')], bundle: true, write: false, format: 'esm', target: 'node20', logLevel: 'silent' }).then((r) => import('data:text/javascript;base64,' + Buffer.from(r.outputFiles[0].contents).toString('base64')))
/**
 * The object a game gives to game(), as it is after its files have run, or why it cannot be known. Whatever the engine or a browser would have had to tell is NOTHING in it.
 * files: all that the game is written in, also outside its folder, the entry first.
 */
export async function readConfig(entry) {
  let config; const out = await esbuild({ entryPoints: [entry], bundle: true, write: false, metafile: true, format: 'iife', platform: 'neutral', target: 'node20', outfile: 'config.js', sourcemap: 'external', logLevel: 'silent', plugins: [NAMES], loader: { '.glsl': 'text', '.wgsl': 'text', '.html': 'text', '.css': 'text', '.md': 'text' } })
  const code = out.outputFiles.find((f) => f.path.endsWith('.js')).text, map = out.outputFiles.find((f) => f.path.endsWith('.map')).text, engine = path.join(import.meta.dirname, '..', 'engine') + path.sep
  const files = [entry, ...Object.keys(out.metafile.inputs).filter((f) => !f.startsWith('nothing:')).map((f) => path.resolve(f)).filter((f) => f !== entry && !f.startsWith(engine) && !f.includes('node_modules'))]
  // Numbers to turn are what the source says; tables in them are groups.
  const tuned = (o) => Object.fromEntries(Object.entries(o ?? {}).map(([k, v]) => [k, Array.isArray(v) && /number|string/.test(typeof v[0]) ? v[0] : v && typeof v === 'object' && !Array.isArray(v) && v !== NOTHING ? tuned(v) : v]))
  const text = (s, ...v) => Array.isArray(s) ? s.reduce((a, x, i) => a + String(v[i - 1] ?? '') + x) : s, own = { ...await controls(), game: (c) => { config ??= c; return NOTHING }, tune: tuned, t: Object.assign(text, { n: (_n, o) => o?.other ?? '' }) }
  const context = vm.createContext({}), built = new Set(vm.runInContext('Object.getOwnPropertyNames(globalThis)', context)), json = vm.runInContext('JSON', context)
  const given = { __take: (name) => module(name === 'geco' ? own : {}), JSON: { ...json, stringify: json.stringify, parse: (s, f) => { try { return json.parse(s, f) } catch { return NOTHING } } } }
  context.__around = new Proxy({}, { has: (_t, k) => typeof k === 'string' && (k in given || !built.has(k)), get: (_t, k) => k === Symbol.unscopables ? undefined : k in given ? given[k] : NOTHING, set: () => true })
  let why = ''
  try { vm.runInContext(`with (__around) {${code}\n}`, context, { filename: 'config.js', timeout: 3000 }); for (let i = 0; i < 4 && !config; i++) await new Promise(setImmediate) } catch (e) {
    const { findPlace, readMap } = await import('./browser.mjs'), at = /config\.js:(\d+):(\d+)/.exec(String(e?.stack)), p = at && findPlace(readMap(map), +at[1] - 1, +at[2] - (at[1] === '1' ? 17 : 0)); why = `${p ? `${path.relative(process.cwd(), path.resolve(p[0]))}:${p[1]} ` : ''}${e?.message ?? e}`
  }
  return { files, config, why: config ? '' : why || 'game() is not called as soon as its files are read' }
}
/** The parts of it that are plain: texts, numbers, lists and tables. A place that only the running game knows is given to `gap` and left out. */
export function plain(v, gap = () => {}, at = '', done = new Map()) {
  if (v === NOTHING) { gap(at); return } if (!v || typeof v !== 'object') return typeof v === 'function' || typeof v === 'symbol' ? undefined : v
  if (done.has(v)) return done.get(v); done.set(v, undefined) // levels may know the next one and the one before: each is gone through once, and never in a circle
  const out = Array.isArray(v) ? v.map((x, i) => plain(x, gap, `${at}[${i}]`, done)).filter((x) => x !== undefined) : Object.fromEntries(Object.entries(v).flatMap(([k, x]) => { const p = plain(x, gap, at ? `${at}.${k}` : k, done); return p === undefined ? [] : [[k, p]] })); done.set(v, out); return out
}
