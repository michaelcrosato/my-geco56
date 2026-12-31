// Puts shaders together. A shader is plain WGSL with a few conveniences: #include names parts of the engine's library, #if … #elif … #else … #endif
// keep or drop lines, $NAME stands for a number, and whatever a material brings along (numbers, vectors, pictures) gets its bindings by itself.
import { Color, Matrix3, Matrix4, Quaternion, Texture, Vector2, Vector3, Vector4 } from 'three'
import { fail, suggest, warn } from '../core/errors'

/** Switches for #if, and what stands for $NAME. */
export type Flags = Record<string, boolean | number | string>
/** A value of a shader. as: what kind of picture is to come, where there is none yet and it will not be a flat one. mip: only this one of its smaller copies, for a Work that makes the others from it. */
export type Uniform = { value: any; as?: 'cube' | 'block' | 'layers' | 'depth'; mip?: number }
/** Those kinds in WGSL. */
export const KINDS = { cube: 'texture_cube<f32>', block: 'texture_3d<f32>', layers: 'texture_2d_array<f32>', depth: 'texture_depth_2d' }
export type Uniforms = Record<string, Uniform>
/** Those that stand in a block, in its order: see Block.of(). */
export type Values = (Uniform | undefined)[]

/** The library: each part, and the switches it asks for. */
const PARTS = new Map<string, { code: string; asks: string[] }>()
/** What everything() has said, until another part comes. */ const whole = new Map<string, string>()
/** Adds a part to the library that shaders can #include. A part may include others; each is taken once. */
export function part(name: string, code: string) {
  whole.clear(); PARTS.set(name, { code, asks: [...new Set([...code.matchAll(/^\s*#(?:if|elif)\s+(.*)$/gm)].flatMap((m) => m[1].match(/[A-Za-z_]\w*/g) ?? []).concat([...code.matchAll(/\$([A-Z]\w*)/g)].map((m) => m[1])))] })
  made.clear(); known.clear(); finished.clear()
}

/** The value of a condition: names of flags, numbers, ! && || ( ) and comparisons. */
function truth(text: string, flags: Flags, where: string): number {
  const t = text.match(/&&|\|\||[<>=!]=|[<>!()]|[\w.]+/g) ?? []; let i = 0
  const atom = (): number => { const x = t[i++]; if (x === '!') return +!atom(); if (x === '(') { const v = or(); i++; return v } if (x === undefined) return fail(`${where}: "#if ${text}" ends too soon.`, 'Example: #if WIND && !SKIN'); if (x === 'defined') { const [k] = t.slice(i).filter((y) => /\w/.test(y)); i += t[i] === '(' ? 3 : 1; return +(k in flags) } return /^[\d.]/.test(x) ? +x : +(flags[x] ?? 0) }
  const cmp = (): number => { let a = atom(); while (/^([<>=!]=|[<>])$/.test(t[i] ?? '')) { const op = t[i++], b = atom(); a = +(op === '<' ? a < b : op === '>' ? a > b : op === '<=' ? a <= b : op === '>=' ? a >= b : op === '==' ? a === b : a !== b) } return a }
  const and = (): number => { let a = cmp(); while (t[i] === '&&') { i++; const b = cmp(); a = a && b } return a }, or = (): number => { let a = and(); while (t[i] === '||') { i++; const b = and(); a = a || b } return a }
  const v = or(); if (i < t.length) fail(`${where}: "#if ${text}" is not understood from "${t.slice(i).join(' ')}" on.`, 'Such a line stands alone. Example: #if WIND && !SKIN'); return v
}
/** Resolves #if and $NAME. Which parts it wants to have included goes into wants. */
function settle(code: string, flags: Flags, where: string, wants: string[]): string {
  const out: string[] = [], on: { now: boolean; done: boolean }[] = []; let now = true
  for (const line of code.split('\n')) {
    const m = line.includes('#') ? /^\s*#(\w+)\s*(.*?)\s*(?:\/\/.*)?$/.exec(line) : null
    if (!m) { if (now) out.push(line.includes('$') ? line.replace(/\$([A-Z]\w*)/g, (_, k) => k in flags ? String(flags[k]) : fail(`${where}: $${k} has no value.`, `Give it in flags: { ${k}: 1 }.`)) : line); continue }
    const [, k, rest] = m, top = on[on.length - 1], live = on.slice(0, -1).every((x) => x.now)
    if (k === 'if') { const v = now && !!truth(rest, flags, where); on.push({ now: v, done: v }) }
    else if (k === 'elif' && top) { top.now = live && !top.done && !!truth(rest, flags, where); top.done ||= top.now }
    else if (k === 'else' && top) { top.now = live && !top.done; top.done = true }
    else if (k === 'endif' && top) on.pop()
    else if (k === 'include') { if (now) wants.push(...rest.split(/[\s,]+/).filter(Boolean)) }
    else fail(`${where}: "#${k}" is not understood.`, 'Use #include, #if, #elif, #else and #endif, each on a line of its own.')
    now = on.every((x) => x.now)
  }
  if (on.length) fail(`${where}: an #if has no #endif.`, 'Close every #if.')
  return out.join('\n')
}

/** What stands for itself in a shader: a function, a struct, a value, a binding; and the words in it that may mean another one. */
interface Piece { name: string; text: string; words: string[]; /** The card begins here. */ start: boolean }
interface Made { text: string; wants: string[]; pieces: Piece[] }
/** Parts with their switches set, taken apart. Most shaders set them alike, so nearly all of this is done once. */ const made = new Map<string, Made>()
const COMMENTS = /\/\/.*|\/\*[\s\S]*?\*\//g
/** Words that nobody can give to something of their own. */ const PLAIN = /^(let|var|const|return|if|else|for|while|loop|break|continue|discard|switch|case|default|fn|struct|true|false)$/
function takeApart(text: string): Piece[] {
  const l: Piece[] = [], t = text.replace(COMMENTS, '').replace(/\s*\n\s*/g, '\n'), end = /[{};]/g, words = (x: string) => [...new Set(x.match(/[A-Za-z_]\w*/g))].filter((w) => !PLAIN.test(w)); let deep = 0, from = 0
  for (let m; (m = end.exec(t));) {
    if (m[0] === '{') { deep++; continue } if (m[0] === '}') deep--; if (deep) continue; const one = t.slice(from, m.index + 1).trim(); from = m.index + 1; if (one === ';') continue
    l.push({ name: /^(?:@\w+(?:\([^)]*\))?\s*)*(?:fn|struct|alias|const|override|var(?:<[^>]*>)?)\s+(\w+)/.exec(one)?.[1] ?? '', text: one, words: words(one), start: /^(@\w+(\([^)]*\))?\s*)*@(vertex|fragment|compute)\b/.test(one) })
  }
  const rest = t.slice(from).trim(); if (rest) l.push({ name: '', text: rest, words: words(rest), start: false }); return l
}
function partOf(name: string, flags: Flags, where: string): Made {
  const p = PARTS.get(name) ?? fail(`${where}: there is no shader part "${name}".`, suggest(name, [...PARTS.keys()])); let key = name; for (const k of p.asks) key += `|${flags[k] ?? ''}`
  let r = made.get(key); if (!r) { const wants: string[] = [], text = settle(p.code, flags, `shader part ${name}`, wants); made.set(key, r = { text, wants, pieces: takeApart(text) }) } return r
}
/** Goes through all parts that these want, each once, before whoever needs it. */
const visit = (wants: string[], flags: Flags, where: string, take: (r: Made) => void, seen = new Set<string>()) => { for (const n of wants) if (!seen.has(n)) { seen.add(n); const r = partOf(n, flags, where); visit(r.wants, flags, `shader part ${n}`, take, seen); take(r) } }
/** Resolves #include, #if and $NAME in some lines. */
export function resolve(code: string, flags: Flags, where: string): string { const wants: string[] = [], own = settle(code, flags, where, wants), all: string[] = []; visit(wants, flags, where, (r) => all.push(r.text)); return [...all, own].join('\n') }
/**
 * A power of less than nothing is no number, and by the last digit of a rounding one gets there all the time: 1.0 - n.z of a normal that is a hair too long. On some cards such a point stays, on others it spreads over the whole
 * picture. So the base of every power is taken without its sign, for cards do that for nothing. The innermost comes first: they may stand in each other.
 */
export function powers(text: string): string {
  for (const m of [...text.matchAll(/\bpow\(/g)].reverse()) if (text[m.index - 1] !== '.') {
    const from = m.index + 4; let deep = 0; for (let i = from; i < text.length; i++) { const c = text[i]; if (c === '(' || c === '[') deep++; else if (c === ')' || c === ']') { if (!deep--) break } else if (c === ',' && !deep) { text = `${text.slice(0, from)}abs(${text.slice(from, i)})${text.slice(i)}`; break } }
  } return text
}
/**
 * Far from the middle of the world a place and the matrix that takes it to the screen are both large numbers, and of what is left when they cancel out some millimetres are wrong, others in every picture: hands and feet
 * would tremble. So wherever a shader writes g.viewProj * vec4f(at, 1), or asks the last picture or a map of shadows in the same way, the place is counted from the eye (g.origin) first; what the processor hands over for that begins there.
 */
export function placed(text: string): string {
  for (const m of [...text.matchAll(/\bg\.(viewProj|before|sunMat|lampMat)\b/g)].reverse()) {
    let i = m.index + m[0].length, deep = 0; if (text[i] === '[') do { deep += +(text[i] === '[') - +(text[i] === ']'); i++ } while (deep && i < text.length); const from = /^\s*\*\s*vec4f\(/.exec(text.slice(i, i + 24)); if (!from) continue
    const a = i + from[0].length; let last = -1, end = a; for (deep = 0; end < text.length; end++) { const c = text[end]; if (c === '(' || c === '[') deep++; else if (c === ')' || c === ']') { if (!deep--) break } else if (c === ',' && !deep) last = end }
    if (last < 0 || !/^\s*1(\.0*)?\s*$/.test(text.slice(last + 1, end))) continue // a direction stays one
    text = `${text.slice(0, m.index)}g.${m[1] === 'viewProj' ? 'viewFrom' : m[1]}${text.slice(m.index + m[0].length, a)}vec3f(${text.slice(a, last)}) - g.origin, 1${text.slice(end)}`
  } return text
}
/** What finish() has given, by lines and switches: many materials ask for the same, and most of a scene's have been in the one before it. */ const finished = new Map<string, Map<string, string>>()
/**
 * The finished text of a shader, with nothing in it that is never reached from where the card begins. The browser reads every shader anew at every start of a game, one after the other and longer
 * than one would think; and shaders that differ only in what they do not use become the same.
 */
export function finish(code: string, flags: Flags, where: string): string {
  let key = '', of = finished.get(code); for (const k in flags) key += `${k}=${flags[k]};`; let t = of?.get(key); if (t !== undefined) return t
  if (!of) { if (finished.size > 200) finished.clear(); finished.set(code, of = new Map()) } of.set(key, t = put(code, flags, where)); return t
}
function put(code: string, flags: Flags, where: string): string {
  const wants: string[] = [], own = takeApart(settle(code, flags, where, wants)), all: Piece[] = [], by = new Map<string, Piece[]>(); visit(wants, flags, where, (r) => { all.push(...r.pieces) }); all.push(...own)
  for (const p of all) if (p.name) { const l = by.get(p.name); if (l) l.push(p); else by.set(p.name, [p]) }
  const reached = new Set<Piece>(), next = all.filter((p) => p.start || !p.name); for (let p; (p = next.pop());) { if (reached.has(p)) continue; reached.add(p); for (const w of p.words) { const l = by.get(w); if (l) for (const q of l) if (!reached.has(q)) next.push(q) } }
  const first = all.filter((p) => !p.name && reached.has(p)) /* directives come before all else */; return placed(powers([...first, ...all.filter((p) => p.name && reached.has(p))].map((p) => p.text).join('\n')))
}

/** A shader's text together with every part it includes, whatever the switches say: for finding out which names it uses. */
export function everything(code: string, seen?: Set<string>): string {
  if (!seen) { let x = whole.get(code); if (!x) { if (whole.size > 400) whole.clear(); whole.set(code, x = everything(code, new Set())) } return x }
  let all = code; if (code.includes('#include')) for (const m of code.matchAll(/^\s*#include\s+(.*?)\s*(?:\/\/.*)?$/gm)) for (const n of m[1].split(/[\s,]+/)) if (n && !seen.has(n)) { seen.add(n); all += '\n' + everything(PARTS.get(n)?.code ?? '', seen) } return all
}

/** What a text declares outside of its functions: them, its structs and its values. */
const declared = (text: string) => [...functions(text.replace(COMMENTS, '')), ...takeApart(text.replace(/^\s*#.*$/gm, '')).map((p) => p.name).filter(Boolean)], functions = (text: string) => [...text.matchAll(/\bfn\s+(\w+)\s*\(/g)].map((m) => m[1])
/** The same of the library, where these stand at the beginning of a line; there a brace may open once in each branch of an #if. */
const known = new Map<string, string[]>(), LIBRARY = /\bfn\s+(\w+)\s*\(|(?:\bstruct|\balias|\boverride|\bvar<[^>]*>|@binding\(\d+\)\s*var)\s+(\w+)|^const\s+(\w+)/gm
const ours = (text: string) => { let l = known.get(text); if (!l) known.set(text, l = [...text.replace(/\/\/.*/g, '').matchAll(LIBRARY)].map((m) => m[1] ?? m[2] ?? m[3])); return l }
/** Names of all that a text gets from the library; and of all in a text of the engine's own. */
export const lent = (code: string) => ours(everything(code).slice(code.length)), names = (code: string) => ours(everything(code))
/** Names in struct Vary. */
const handed = (text = '') => [...text.replace(/\/\/.*/g, '').matchAll(/(\w+)\s*:/g)].map((m) => m[1])
/** What stands before a word that means itself: no letter, and no point, behind which it would be what a struct holds. (?<!…) says the same, but Safari before 16.4 does not even start a program in which that stands. */
const FREE = '(^|[^\\w.])'
/**
 * Gives words of a text other names. What a struct holds keeps its own, whatever else is called like that: v.turn stands for it everywhere; and #include shade means the part.
 * holds: the text is the inside of a struct, as what a hook writes for vary and attrs.
 */
export function rename(t: string, words: string, to: (word: string) => string, holds = false): string {
  const all = (s: string, more = '') => s.replace(new RegExp(`${FREE}(${words})\\b${more}`, 'g'), (_, before, w) => before + to(w)); if (holds) return all(t, '(?!\\s*:)')
  return t.split(/(\bstruct\s+\w+\s*\{[^}]*\}|^[ \t]*#.*$)/m).map((s, i) => !(i % 2) ? all(s) : /^\s*#/.test(s) ? s : rename(s, words, to, true)).join('')
}
export const HOLDS = /^(vary|attrs)$/
/**
 * Whoever writes shaders has a turn, a lum, a PI and a Lamp of their own. Where one of these names is taken, theirs gets a tail, and in their pieces theirs is meant. The same goes for what a hook hands from
 * the corners to the pixels: v.color is taken.
 */
export function apart<T extends { code?: string; defs?: string; vary?: string }>(pieces: T, taken: Set<string>, tail: string): T {
  const mine = declared(pieces.code ?? pieces.defs ?? ''), handing = handed(pieces.vary), twice = [...new Set(mine.filter((n) => taken.has(n)))], again = handing.filter((n) => taken.has(`v.${n}`)); for (const n of mine) taken.add(n); for (const n of handing) taken.add(`v.${n}`); if (!twice.length && !again.length) return pieces
  const out: any = { ...pieces }, v = again.join('|')
  for (const [k, t] of Object.entries(pieces)) if (typeof t === 'string') { let x: string = t; if (twice.length) x = rename(x, twice.join('|'), (w) => w + tail, HOLDS.test(k)); if (v) x = k === 'vary' ? x.replace(new RegExp(`\\b(${v})(?=\\s*:)`, 'g'), `$1${tail}`) : x.replace(new RegExp(`${FREE}v\\.(${v})\\b`, 'g'), `$1v.$2${tail}`); out[k] = x } return out
}

// ---- values ----
export type Kind = 'f32' | 'i32' | 'u32' | 'vec2f' | 'vec3f' | 'vec4f' | 'mat3x3f' | 'mat4x4f'
export interface Field { name: string; type: Kind; count?: number }
interface Slot extends Field { at: number; step: number; write: Write }
/** How WGSL lines up each kind of value in a block, in floats: where it may start, how long it is. */
const SHAPE: Record<Kind, [align: number, floats: number]> = { f32: [1, 1], i32: [1, 1], u32: [1, 1], vec2f: [2, 2], vec3f: [4, 3], vec4f: [4, 4], mat3x3f: [4, 12], mat4x4f: [4, 16] }
/** What a value is in WGSL, or undefined for a picture. */
export function kindOf(v: any, name: string, where: string): Omit<Field, 'name'> | undefined {
  if (typeof v === 'number') return { type: 'f32' }; if (typeof v === 'boolean') return { type: 'u32' }
  if (v === null || v === undefined || v instanceof Texture) return undefined
  if (v instanceof Vector2) return { type: 'vec2f' }; if (v instanceof Vector3 || v instanceof Color) return { type: 'vec3f' }; if (v instanceof Vector4 || v instanceof Quaternion) return { type: 'vec4f' }; if (v instanceof Matrix4) return { type: 'mat4x4f' }; if (v instanceof Matrix3) return { type: 'mat3x3f' }
  if (v instanceof Float32Array && v.length && v.length % 4 === 0) return { type: 'vec4f', count: v.length / 4 }
  if (Array.isArray(v) && v.length) { const k = kindOf(v[0], name, where); if (k?.type === 'vec4f' || k?.type === 'mat4x4f' || k?.type === 'vec3f' || k?.type === 'vec2f' || k?.type === 'f32') return { type: k.type === 'mat4x4f' ? 'mat4x4f' : 'vec4f', count: v.length } }
  if (Array.isArray(v)) return fail(`${where}: the list "${name}" is empty${v.length ? ' of anything a shader can take' : ''}.`, 'Give it its full length from the start, of numbers, Vector2, Vector3, Vector4, Color or Matrix4, and say in a number of its own how many count.')
  return fail(`${where}: the value "${name}" is of a kind that a shader cannot take.`, 'Use a number, Vector2, Vector3, Vector4, Color, Matrix3, Matrix4, a list of these, or a texture.')
}
type Write = (d: Float32Array, whole: Int32Array, a: number, v: any) => boolean
const count: Write = (_, whole, a, v) => { if (typeof v !== 'number' && typeof v !== 'boolean') return false; whole[a] = +v; return true }
/** Writes a value of one kind to its place, and says no if it is something else by now. This is done hundreds of times for every picture: each of them meets only one or two kinds of objects, and that is what makes it quick. */
const WRITE: Record<Kind, Write> = {
  f32: (d, _, a, v) => { if (typeof v !== 'number' && typeof v !== 'boolean') return false; d[a] = +v; return true }, i32: count, u32: count,
  vec2f: (d, _, a, v) => { if (!v.isVector2) return false; d[a] = v.x; d[a + 1] = v.y; return true },
  vec3f: (d, _, a, v) => { if (v.isVector3) { d[a] = v.x; d[a + 1] = v.y; d[a + 2] = v.z } else if (v.isColor) { d[a] = v.r; d[a + 1] = v.g; d[a + 2] = v.b } else return false; return true },
  vec4f: (d, _, a, v) => { if (!v.isVector4 && !v.isQuaternion) return false; d[a] = v.x; d[a + 1] = v.y; d[a + 2] = v.z; d[a + 3] = v.w; return true },
  mat3x3f: (d, _, a, v) => { if (!v.isMatrix3) return false; const e = v.elements; for (let i = 0; i < 3; i++) { d[a + i * 4] = e[i * 3]; d[a + i * 4 + 1] = e[i * 3 + 1]; d[a + i * 4 + 2] = e[i * 3 + 2] } return true },
  mat4x4f: (d, _, a, v) => { if (!v.isMatrix4) return false; const e = v.elements; for (let i = 0; i < 16; i++) d[a + i] = e[i]; return true },
}
/** As many bytes as every graphics card takes in one block. */
const MOST = 65536
/** Values side by side in memory as WGSL wants them. Lists always hold four numbers per entry: a list of numbers is read with list[i].x. */
export class Block {
  readonly slots: Slot[] = []; /** Its length in floats. */ readonly size: number; readonly data: Float32Array<ArrayBuffer>; private ints: Int32Array; private last: Float32Array; private fresh = true
  constructor(readonly name: string, fields: Field[], /** Whose they are, for messages. */ readonly where = name) {
    let at = 0; for (const f of fields) { const [al, n] = SHAPE[f.type], step = f.count ? Math.ceil(n / 4) * 4 : n, a = f.count ? 4 : al; at = Math.ceil(at / a) * a; this.slots.push({ name: f.name, type: f.type, count: f.count, at, step, write: WRITE[f.type] }); at += f.count ? step * f.count : n }
    this.size = Math.max(4, Math.ceil(at / 4) * 4); if (this.size * 4 > MOST) fail(`${where}: its values take ${this.size * 4} bytes, and a graphics card takes ${MOST}.`, 'Long lists go into a picture: a THREE.DataTexture of FloatType, read with textureLoad(name, vec2i(i, 0), 0).'); this.data = new Float32Array(this.size); this.ints = new Int32Array(this.data.buffer); this.last = new Float32Array(this.size)
  }
  /** Its struct in WGSL. */
  get wgsl() { return `struct ${this.name} {\n${this.slots.map((s) => `  ${s.name}: ${s.count ? `array<${s.type}, ${s.count}>` : s.type},`).join('\n') || '  none: vec4f,'}\n}` }
  /** Writes one value. */
  put(s: Slot, v: any) {
    const d = this.data, a = s.at; if (s.count ? v.length === undefined : !s.write(d, this.ints, a, v)) fail(`${this.where}: the value "${s.name}" has become something else, ${typeof v === 'object' ? `a ${v.constructor?.name}` : JSON.stringify(v)}.`, `Give it only what it was when the shader was made (${s.count ? 'a list' : s.type}), or change it where it is: value.set(…).`)
    if (s.count && v.length > s.count * (v instanceof Float32Array ? 4 : 1)) warn(`${this.where}: the list "${s.name}" has grown since the shader was made, and what is beyond its first ${s.count} is not seen.`, 'Give it its full length from the start, and say in a number of its own how many count.')
    if (s.count) { if (v instanceof Float32Array) d.set(v.length > s.count * 4 ? v.subarray(0, s.count * 4) : v, a); else for (let i = 0, n = Math.min(s.count, v.length); i < n; i++) { const x = v[i]; if (typeof x === 'number') d[a + i * s.step] = x; else this.one(x, a + i * s.step) } }
  }
  private one(v: any, a: number) {
    const d = this.data, e = v.elements
    if (e) { if (e.length === 9) for (let i = 0; i < 3; i++) { d[a + i * 4] = e[i * 3]; d[a + i * 4 + 1] = e[i * 3 + 1]; d[a + i * 4 + 2] = e[i * 3 + 2] } else for (let i = 0; i < 16; i++) d[a + i] = e[i] }
    else if (v.isColor) { d[a] = v.r; d[a + 1] = v.g; d[a + 2] = v.b } else { d[a] = v.x; d[a + 1] = v.y; if (v.z !== undefined) d[a + 2] = v.z; if (v.w !== undefined) d[a + 3] = v.w }
  }
  /** Writes all of them and says whether anything is different from the last time. */
  fill(from: Uniforms) { for (const s of this.slots) { const v = from[s.name]?.value; if (v !== null && v !== undefined) this.put(s, v) } return this.changed() }
  /** Where its values are, in its own order. Who writes them for every picture, and knows that nobody exchanges them, looks for them only once. */
  of(from: Uniforms): Values { return this.slots.map((s) => from[s.name]) }
  /** Like fill(), with what of() gave. first: those before it are as they were. */
  write(from: Values, first = 0) { const { slots } = this; if (first >= slots.length && !this.fresh) return false; for (let i = first; i < slots.length; i++) { const v = from[i]?.value; if (v !== null && v !== undefined) this.put(slots[i], v) } return this.changed() }
  /** The buffer they were written to is gone: the next ones are different, whatever they are. */ anew() { this.fresh = true }
  changed() { const a = this.data, b = this.last; let same = !this.fresh; for (let i = 0; same && i < a.length; i++) if (a[i] !== b[i]) same = false; if (!same) { b.set(a); this.fresh = false } return !same }
}

// ---- what a shader takes in and hands on ----
export interface Attr { name: string; type: string }
const fieldsOf = (body: string, where: string) => body.replace(/\/\/.*$/gm, '').replace(/\([^)]*\)/g, (x) => x.replace(/,\s*/g, ' ')).split(/[,\n]/).map((x) => x.trim()).filter(Boolean).map((x) => { const m = /^((?:@\w+(?:\([^)]*\))?\s*)*)(\w+)\s*:\s*([\w<>]+)$/.exec(x); return m ? { tags: m[1], name: m[2], type: m[3] } : fail(`${where}: this line of a struct is not understood: "${x.slice(0, 60)}".`, 'Write name: type, one on each line.') })
/** Numbers the fields of struct In (what every vertex brings: the attributes of the geometry, by name) and of struct Vary (what a vertex hands to the pixels; clip, the place on the screen, is always in it). */
export function number(code: string, where: string): { code: string; attrs: Attr[] } {
  let attrs: Attr[] = []
  code = code.replace(/struct\s+In\s*\{([^}]*)\}/, (_, body: string) => { attrs = fieldsOf(body, where).filter((x, i, all) => all.findIndex((y) => y.name === x.name) === i /* a hook may ask for what is there already */).map(({ name, type }) => ({ name, type })); return `struct In {\n${attrs.map((x, i) => `  @location(${i}) ${x.name}: ${x.type},`).join('\n')}\n}` })
  code = code.replace(/struct\s+Vary\s*\{([^}]*)\}/, (_, body: string) => { const all = fieldsOf(body, where), at = all.find((x) => /position/.test(x.tags) || x.name === 'clip') /* some write it down themselves */; return `struct Vary {\n  @builtin(position) ${at?.name ?? 'clip'}: vec4f,\n${all.filter((x) => x !== at).map((x, i) => `  @location(${i}) ${/flat/.test(x.tags) || /^([iu]32|vec\d<?[iu])/.test(x.type) ? '@interpolate(flat, either) ' : ''}${x.name}: ${x.type},`).join('\n')}\n}` })
  return { code, attrs }
}
