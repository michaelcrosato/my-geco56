// Checks shaders without a graphics card, with the translator that games carry for browsers without WebGPU (pipeline/translate).
import fs from 'node:fs'
import path from 'node:path'

let naga; const seen = new Map(), te = new TextEncoder(), td = new TextDecoder()
const load = async () => naga ??= (await WebAssembly.instantiate(fs.readFileSync(path.join(import.meta.dirname, '..', 'engine', 'gpu', 'wgsl.wasm')), {})).instance.exports
const give = (s) => { const b = te.encode(s), at = naga.room(b.length); new Uint8Array(naga.memory.buffer, at, b.length).set(b); return [at, b.length] }, said = () => td.decode(new Uint8Array(naga.memory.buffer, naga.out_at(), naga.out_size()))
/** What is wrong with a shader in WGSL: { line, text, why }. Nothing if it is fine. */
export async function mistake(code) {
  await load(); if (seen.has(code)) return seen.get(code); const i = naga.read(...give(code)); let bad
  if (i < 0) { const s = said(), cut = s.indexOf('\n'), line = +s.slice(0, cut); bad = { line, why: s.slice(cut + 1), text: (code.split('\n')[line - 1] ?? '').trim() } } else naga.forget(i); seen.set(code, bad); return bad
}
/** The same shader as WebGL2 gets it, one function (its entry) at a time. Throws if it cannot be said there. */
export async function glsl(code, entry, fragment) { await load(); const i = naga.read(...give(code)); if (i < 0) throw new Error(said()); const bad = naga.write(i, fragment ? 1 : 0, ...give(entry)), out = said(); naga.forget(i); if (bad) throw new Error(out); return out }
