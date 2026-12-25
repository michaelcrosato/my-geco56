// Puts shaders together. A shader is plain WGSL with a few conveniences: #include names parts of the engine's library, #if … #elif … #else … #endif
// keep or drop lines, $NAME stands for a number, and whatever a material brings along (numbers, vectors, pictures) gets its bindings by itself.
import { Color, Matrix3, Matrix4, Quaternion, Texture, Vector2, Vector3, Vector4 } from 'three'
import { fail, suggest } from '../core/errors'

/** Switches for #if, and what stands for $NAME. */
export type Flags = Record<string, boolean | number | string>
/** A value of a shader. as: what kind of picture is to come, where there is none yet and it will not be a flat one. mip: only this one of its smaller copies, for a Work that makes the others from it. */
export type Uniform = { value: any; as?: 'cube' | 'block' | 'layers' | 'depth'; mip?: number }
/** Those kinds in WGSL. */
export const KINDS = { cube: 'texture_cube<f32>', block: 'texture_3d<f32>', layers: 'texture_2d_array<f32>', depth: 'texture_depth_2d' }
export type Uniforms = Record<string, Uniform>

const PARTS = new Map<string, string>()
/** Adds a part to the library that shaders can #include. A part may include others; each is taken once, before whoever needs it. */
export function part(name: string, code: string) { PARTS.set(name, code) }

/** The value of a condition: names of flags, numbers, ! && || ( ) and comparisons. */
function truth(text: string, flags: Flags, where: string): number {
  const t = text.match(/&&|\|\||[<>=!]=|[<>!()]|[\w.]+/g) ?? []; let i = 0
  const atom = (): number => { const x = t[i++]; if (x === '!') return +!atom(); if (x === '(') { const v = or(); i++; return v } if (x === undefined) return fail(`${where}: "#if ${text}" ends too soon.`, 'Example: #if WIND && !SKIN'); return /^[\d.]/.test(x) ? +x : +(flags[x] ?? 0) }
  const cmp = (): number => { let a = atom(); while (/^([<>=!]=|[<>])$/.test(t[i] ?? '')) { const op = t[i++], b = atom(); a = +(op === '<' ? a < b : op === '>' ? a > b : op === '<=' ? a <= b : op === '>=' ? a >= b : op === '==' ? a === b : a !== b) } return a }
  const and = (): number => { let a = cmp(); while (t[i] === '&&') { i++; const b = cmp(); a = a && b } return a }, or = (): number => { let a = and(); while (t[i] === '||') { i++; const b = and(); a = a || b } return a }
  return or()
}
/** Resolves #include, #if and $NAME. */
export function resolve(code: string, flags: Flags, where: string, seen = new Set<string>()): string {
  const out: string[] = [], on: { now: boolean; done: boolean }[] = []
  for (const line of code.split('\n')) {
    const m = /^\s*#(\w+)\s*(.*?)\s*$/.exec(line)
    if (!m) { if (on.every((x) => x.now)) out.push(line.includes('$') ? line.replace(/\$([A-Z]\w*)/g, (_, k) => k in flags ? String(flags[k]) : fail(`${where}: $${k} has no value.`, `Give it in flags: { ${k}: 1 }.`)) : line); continue }
    const [, k, rest] = m, top = on[on.length - 1], live = on.slice(0, -1).every((x) => x.now)
    if (k === 'if') { const v = on.every((x) => x.now) && !!truth(rest, flags, where); on.push({ now: v, done: v }) }
    else if (k === 'elif' && top) { top.now = live && !top.done && !!truth(rest, flags, where); top.done ||= top.now }
    else if (k === 'else' && top) { top.now = live && !top.done; top.done = true }
    else if (k === 'endif' && top) on.pop()
    else if (k === 'include') { if (on.every((x) => x.now)) for (const n of rest.split(/[\s,]+/).filter(Boolean)) { if (seen.has(n)) continue; seen.add(n); out.push(resolve(PARTS.get(n) ?? fail(`${where}: there is no shader part "${n}".`, suggest(n, [...PARTS.keys()])), flags, `shader part ${n}`, seen)) } }
    else fail(`${where}: "#${k}" is not understood.`, 'Use #include, #if, #elif, #else and #endif, each on a line of its own.')
  }
  if (on.length) fail(`${where}: an #if has no #endif.`, 'Close every #if.')
  return out.join('\n')
}

/** A shader's text together with every part it includes, whatever the switches say: for finding out which names it uses. */
export function everything(code: string, seen = new Set<string>()): string {
  let all = code; for (const m of code.matchAll(/^\s*#include\s+(.*?)\s*$/gm)) for (const n of m[1].split(/[\s,]+/)) if (n && !seen.has(n)) { seen.add(n); all += '\n' + everything(PARTS.get(n) ?? '', seen) } return all
}

const functions = (text: string) => [...text.matchAll(/\bfn\s+(\w+)\s*\(/g)].map((m) => m[1])
/** Names of the functions that a text gets from the library. */
export const lent = (code: string) => functions(everything(code).slice(code.length))
/** Whoever writes shaders has a turn, a lum and a hash21 of their own. Where one of these names is taken, theirs gets a tail, and in their pieces theirs is meant. */
export function apart<T extends object>(pieces: T, taken: Set<string>, tail: string): T {
  const all = Object.entries(pieces).filter(([, t]) => typeof t === 'string') as [string, string][], mine = all.flatMap(([, t]) => functions(t)), twice = mine.filter((n) => taken.has(n)); for (const n of mine) taken.add(n); if (!twice.length) return pieces
  const own = new RegExp(`(?<![\\w.])(${twice.join('|')})(?=\\s*\\()`, 'g'); return { ...pieces, ...Object.fromEntries(all.map(([k, t]) => [k, t.replace(own, `$1${tail}`)])) }
}

// ---- values ----
export type Kind = 'f32' | 'i32' | 'u32' | 'vec2f' | 'vec3f' | 'vec4f' | 'mat3x3f' | 'mat4x4f'
export interface Field { name: string; type: Kind; count?: number }
interface Slot extends Field { at: number; step: number }
/** How WGSL lines up each kind of value in a block, in floats: where it may start, how long it is. */
const SHAPE: Record<Kind, [align: number, floats: number]> = { f32: [1, 1], i32: [1, 1], u32: [1, 1], vec2f: [2, 2], vec3f: [4, 3], vec4f: [4, 4], mat3x3f: [4, 12], mat4x4f: [4, 16] }
/** What a value is in WGSL, or undefined for a picture. */
export function kindOf(v: any, name: string, where: string): Omit<Field, 'name'> | undefined {
  if (typeof v === 'number') return { type: 'f32' }; if (typeof v === 'boolean') return { type: 'u32' }
  if (v === null || v === undefined || v instanceof Texture) return undefined
  if (v instanceof Vector2) return { type: 'vec2f' }; if (v instanceof Vector3 || v instanceof Color) return { type: 'vec3f' }; if (v instanceof Vector4 || v instanceof Quaternion) return { type: 'vec4f' }; if (v instanceof Matrix4) return { type: 'mat4x4f' }; if (v instanceof Matrix3) return { type: 'mat3x3f' }
  if (v instanceof Float32Array && v.length && v.length % 4 === 0) return { type: 'vec4f', count: v.length / 4 }
  if (Array.isArray(v) && v.length) { const k = kindOf(v[0], name, where); if (k?.type === 'vec4f' || k?.type === 'mat4x4f' || k?.type === 'vec3f' || k?.type === 'vec2f' || k?.type === 'f32') return { type: k.type === 'mat4x4f' ? 'mat4x4f' : 'vec4f', count: v.length } }
  return fail(`${where}: the value "${name}" is of a kind that a shader cannot take.`, 'Use a number, Vector2, Vector3, Vector4, Color, Matrix3, Matrix4, a list of these, or a texture.')
}
/** Values side by side in memory as WGSL wants them. Lists always hold four numbers per entry: a list of numbers is read with list[i].x. */
export class Block {
  readonly slots: Slot[] = []; /** Its length in floats. */ readonly size: number; readonly data: Float32Array<ArrayBuffer>; private ints: Int32Array; private last: Float32Array; private fresh = true
  constructor(readonly name: string, fields: Field[]) {
    let at = 0; for (const f of fields) { const [al, n] = SHAPE[f.type], step = f.count ? Math.ceil(n / 4) * 4 : n, a = f.count ? 4 : al; at = Math.ceil(at / a) * a; this.slots.push({ ...f, at, step }); at += f.count ? step * f.count : n }
    this.size = Math.max(4, Math.ceil(at / 4) * 4); this.data = new Float32Array(this.size); this.ints = new Int32Array(this.data.buffer); this.last = new Float32Array(this.size)
  }
  /** Its struct in WGSL. */
  get wgsl() { return `struct ${this.name} {\n${this.slots.map((s) => `  ${s.name}: ${s.count ? `array<${s.type}, ${s.count}>` : s.type},`).join('\n') || '  none: vec4f,'}\n}` }
  /** Writes one value. */
  put(s: Slot, v: any) {
    const d = this.data, a = s.at
    if (s.count) { if (v instanceof Float32Array) d.set(v.length > s.count * 4 ? v.subarray(0, s.count * 4) : v, a); else for (let i = 0, n = Math.min(s.count, v.length); i < n; i++) { const x = v[i]; if (typeof x === 'number') d[a + i * s.step] = x; else this.one(x, a + i * s.step) } }
    else if (s.type === 'i32' || s.type === 'u32') this.ints[a] = +v; else if (typeof v === 'number') d[a] = v; else this.one(v, a)
  }
  private one(v: any, a: number) {
    const d = this.data, e = v.elements
    if (e) { if (e.length === 9) for (let i = 0; i < 3; i++) { d[a + i * 4] = e[i * 3]; d[a + i * 4 + 1] = e[i * 3 + 1]; d[a + i * 4 + 2] = e[i * 3 + 2] } else for (let i = 0; i < 16; i++) d[a + i] = e[i] }
    else if (v.isColor) { d[a] = v.r; d[a + 1] = v.g; d[a + 2] = v.b } else { d[a] = v.x; d[a + 1] = v.y; if (v.z !== undefined) d[a + 2] = v.z; if (v.w !== undefined) d[a + 3] = v.w }
  }
  /** Writes all of them and says whether anything is different from the last time. */
  fill(from: Uniforms) { for (const s of this.slots) { const v = from[s.name]?.value; if (v !== null && v !== undefined) this.put(s, v) } return this.changed() }
  changed() { const a = this.data, b = this.last; let same = !this.fresh; for (let i = 0; same && i < a.length; i++) if (a[i] !== b[i]) same = false; if (!same) { b.set(a); this.fresh = false } return !same }
}

// ---- what a shader takes in and hands on ----
export interface Attr { name: string; type: string }
const fieldsOf = (body: string, where: string) => body.replace(/\/\/.*$/gm, '').split(/[,\n]/).map((x) => x.trim()).filter(Boolean).map((x) => { const m = /^((?:@\w+(?:\([^)]*\))?\s*)*)(\w+)\s*:\s*([\w<>]+)$/.exec(x); return m ? { tags: m[1], name: m[2], type: m[3] } : fail(`${where}: this line of a struct is not understood: "${x.slice(0, 60)}".`, 'Write name: type, one on each line.') })
/** Numbers the fields of struct In (what every vertex brings: the attributes of the geometry, by name) and of struct Vary (what a vertex hands to the pixels; clip, the place on the screen, is always in it). */
export function number(code: string, where: string): { code: string; attrs: Attr[] } {
  let attrs: Attr[] = []
  code = code.replace(/struct\s+In\s*\{([^}]*)\}/, (_, body: string) => { attrs = fieldsOf(body, where).map(({ name, type }) => ({ name, type })); return `struct In {\n${attrs.map((x, i) => `  @location(${i}) ${x.name}: ${x.type},`).join('\n')}\n}` })
  code = code.replace(/struct\s+Vary\s*\{([^}]*)\}/, (_, body: string) => `struct Vary {\n  @builtin(position) clip: vec4f,\n${fieldsOf(body, where).map((x, i) => `  @location(${i}) ${/@flat/.test(x.tags) || /^([iu]32|vec\d<?[iu])/.test(x.type) ? '@interpolate(flat, either) ' : ''}${x.name}: ${x.type},`).join('\n')}\n}`)
  return { code, attrs }
}
