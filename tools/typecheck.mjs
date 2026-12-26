// Type-checks one game against the engine and prints only what the game's author can fix: mistakes in its own files, also those outside its folder.
import { execFile } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { ROOT } from './build.mjs'
import { esbuild } from './bundle.mjs'
import { goes } from './docs.mjs'
import { answer } from './instead.mjs'
let lists, rules
/** The lists of words among the types of the engine, as CreatureKind is 'cat' | 'dog' | … */
const words = () => lists ??= new Map(Object.entries(JSON.parse(fs.readFileSync(path.join(ROOT, 'engine', 'generated', 'api.json'), 'utf8')).types).filter(([, v]) => /^\s*'/.test(v.is)).map(([k, v]) => [k, [...v.is.matchAll(/'([^']*)'/g)].map((m) => m[1])]))
const isWords = (t) => words().has(t) || /^["']/.test(t)
/** What a running game says about a wrong option (engine/core/errors.ts), for the same mistake seen before it runs. */
const running = () => rules ??= esbuild({ entryPoints: [path.join(ROOT, 'engine/core/errors.ts')], bundle: true, write: false, format: 'esm', target: 'node20', logLevel: 'silent' }).then((r) => import('data:text/javascript;base64,' + Buffer.from(r.outputFiles[0].contents).toString('base64')))
/**
 * TypeScript's words for a wrong option or a wrong word, in ours: { text, fix }. A call with several forms tells of the last one only what matters.
 * "Object literal may only specify known properties, and 'solid' does not exist in type 'PropOptions'." → "solid" is no option here (PropOptions). Use "body": …
 */
async function plainly(text) {
  const said = /^No overload matches this call\./.test(text) ? text.trim().split('\n').at(-1).trim() : text
  const o = /^(?:Type .*\n\s*)?Object literal may only specify known properties, (?:and|but) '(\w+)' does not exist in type '([^']+)'/.exec(said)
  if (o) { const { inPlaceOf } = await running(), types = o[2].match(/\b[A-Z]\w+\b/g) ?? [], fix = types.map((x) => inPlaceOf(x, o[1])).filter(Boolean); if (fix.length) return { text: `"${o[1]}" is no option here (${o[2]}).`, fix: fix.find((f) => !f.startsWith('Options are')) ?? fix[0] } }
  const w = /^Type '"([^"]*)"' is not assignable to type '(\w+)'\.$/.exec(said), list = w && words().get(w[2]); if (list) return { text: `"${w[1]}" is no ${w[2]}.`, fix: (await running()).suggest(w[1], list) || `All of them: ./geco docs ${w[2]}` }
  // value: g.state.coins for value: () => g.state.coins, and g.after(1, g.win()) for g.after(1, () => g.win()).
  if (/^(?:Type|Argument of type) '[^]*' is not assignable to (?:type|parameter of type) '\(\) => [^']*'\.$/.test(said)) return { text: said, fix: 'Give a function, not what it returns: () => …' }
  return { text: said, fix: answer(text) }
}
/**
 * A call with too much or too little in it, or with something in the wrong place: how it goes. text: the file; at: where TypeScript points to, which is the first wrong thing in the call, or its name
 * where something is missing.
 */
function form(said, text, at) {
  const n = /^Expected (?:at least )?(\d+)(?:-(\d+))? arguments?, but got (\d+)/.exec(said), type = /(?:^Argument of type [^]*? is not assignable to parameter|has no properties in common with) (?:of )?type '(\w+)/.exec(said)?.[1]; if (!n && !type) return
  const few = n && +n[3] < +n[1], bare = text.slice(0, at).replace(/(['"`])(?:\\.|(?!\1)[^\\\n])*\1/g, (s) => '_'.repeat(s.length)); let i = at, depth = 0
  if (few) i += /^[\w$]*/.exec(text.slice(at))[0].length; else { for (i--; i >= 0; i--) if (')]}'.includes(bare[i])) depth++; else if ('([{'.includes(bare[i]) && !depth--) break; if (bare[i] !== '(') return }
  const path = /(?:[\w$]+\.)*[\w$]+$/.exec(text.slice(0, i).trimEnd())?.[0], how = path && goes(path, (least, most, sig) => n ? least === +n[1] && (/at least/.test(n[0]) || most === +(n[2] ?? n[1])) : new RegExp(`\\b${type}\\b`).test(sig)); return how && `It goes like this: ${how}`
}
/**
 * What TypeScript refuses and the engine takes. A table says { kind: 'cat', at: [3, 4] }; TypeScript remembers of it that there was some text and some numbers, not which words and how many.
 * The engine looks at both when the game runs and names what is wrong. Whoever had to cast here would hide the real mistakes as well.
 */
export function toldLater(text) {
  const end = text.trim().split('\n').at(-1).trim(); if (/^Target requires \d+ element\(s\) but source may have fewer\.$/.test(end)) return true
  const m = /^(?:Type|Argument of type) 'string' is not assignable to (?:type|parameter of type) '(.+)'\.$/.exec(end); return !!m && m[1].split('|').some((t) => isWords(t.trim().replace(/\[\]$/, '')))
}
export async function typecheck(game) {
  const dir = path.join(ROOT, '.cache', 'tsc'); fs.mkdirSync(dir, { recursive: true }); const cfg = path.join(dir, `${game.name}-${process.pid}.json`), seen = path.join(dir, `${game.name}.known`), mine = `${cfg}.known`
  try { fs.copyFileSync(seen, mine) } catch {} // what it found out the last time about files that have not changed since: a quarter of the time. Two checks at once each write their own.
  fs.writeFileSync(cfg, JSON.stringify({ extends: path.join(ROOT, 'tsconfig.json'), compilerOptions: { incremental: true, tsBuildInfoFile: mine, strictNullChecks: false, noImplicitAny: false, checkJs: false, paths: { geco: [path.join(ROOT, 'engine/index.ts')], 'geco/test': [path.join(ROOT, 'engine/test.d.ts')], 'geco/*': [path.join(ROOT, 'engine/*')], three: [path.join(ROOT, 'node_modules/@types/three')], 'three/addons/*': [path.join(ROOT, 'node_modules/@types/three/examples/jsm/*')], 'three/*': [path.join(ROOT, 'node_modules/@types/three/*')] }, typeRoots: [] }, include: [path.join(game.dir, '**/*.ts')], exclude: [path.join(game.dir, 'dist')] }))
  const bin = path.join(ROOT, 'node_modules', 'typescript', 'bin', 'tsc'), engine = path.join(ROOT, 'engine') + path.sep
  const out = await new Promise((res) => execFile(process.execPath, [bin, '-p', cfg, '--pretty', 'false'], { cwd: ROOT, maxBuffer: 1 << 24 }, (_e, said) => res(String(said))))
  fs.rmSync(cfg, { force: true }); try { fs.renameSync(mine, seen) } catch {} const errors = []
  for (const line of out.split('\n')) { const m = /^(.+?)\((\d+),(\d+)\): error (TS\d+): (.*)$/.exec(line); if (m) { const f = path.resolve(ROOT, m[1]); if (!f.startsWith(engine) && !f.includes('node_modules')) errors.push({ file: f, line: +m[2], col: +m[3], code: m[4], text: m[5] }); else errors.push(null) } else if (line.startsWith('  ') && errors.at(-1)) errors.at(-1).text += '\n   ' + line }
  // The same mistake in ten places is told once, with the places.
  const told = new Map(); for (const e of errors) if (e && !toldLater(e.text)) { const x = await plainly(e.text); if (!x.fix) { const src = fs.readFileSync(e.file, 'utf8'), at = src.split('\n').slice(0, e.line - 1).join('\n').length + (e.line > 1 ? 1 : 0) + e.col - 1; x.fix = form(x.text, src, at) } const id = `${x.text}\n${x.fix}`; told.has(id) ? told.get(id).also.push(e) : told.set(id, { ...e, ...x, also: [] }) }
  const at = (e) => `${path.relative(process.cwd(), e.file)}:${e.line}:${e.col}`
  return [...told.values()].map((e) => { const src = fs.readFileSync(e.file, 'utf8').split('\n')[e.line - 1]?.trim() ?? ''; return `${at(e)}  ${e.text.length > 420 ? e.text.slice(0, 420) + ' …' : e.text}${e.fix ? `\n  Fix: ${e.fix}` : ''}\n    ${src.slice(0, 160)}${e.also.length ? `\n  The same: ${e.also.slice(0, 12).map(at).join(', ')}${e.also.length > 12 ? ` and ${e.also.length - 12} more` : ''}` : ''}` })
}
