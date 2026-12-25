// Type-checks one game against the engine and prints only what the game's author can fix: mistakes in its own files, also those outside its folder.
import { execFile } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { ROOT } from './build.mjs'
import { answer } from './instead.mjs'
let lists
/** Is this type of the engine a list of words, as CreatureKind is 'cat' | 'dog' | …? */
const isWords = (t) => (lists ??= new Set(Object.entries(JSON.parse(fs.readFileSync(path.join(ROOT, 'engine', 'generated', 'api.json'), 'utf8')).types).filter(([, v]) => /^\s*'/.test(v.is)).map(([k]) => k))).has(t) || /^["']/.test(t)
/**
 * What TypeScript refuses and the engine takes. A table says { kind: 'cat', at: [3, 4] }; TypeScript remembers of it that there was some text and some numbers, not which words and how many.
 * The engine looks at both when the game runs and names what is wrong. Whoever had to cast here would hide the real mistakes as well.
 */
export function toldLater(text) {
  const end = text.trim().split('\n').at(-1).trim(); if (/^Target requires \d+ element\(s\) but source may have fewer\.$/.test(end)) return true
  const m = /^(?:Type|Argument of type) 'string' is not assignable to (?:type|parameter of type) '(.+)'\.$/.exec(end); return !!m && m[1].split('|').some((t) => isWords(t.trim().replace(/\[\]$/, '')))
}
export function typecheck(game) {
  const dir = path.join(ROOT, '.cache', 'tsc'); fs.mkdirSync(dir, { recursive: true }); const cfg = path.join(dir, `${game.name}-${process.pid}.json`), seen = path.join(dir, `${game.name}.known`), mine = `${cfg}.known`
  try { fs.copyFileSync(seen, mine) } catch {} // what it found out the last time about files that have not changed since: a quarter of the time. Two checks at once each write their own.
  fs.writeFileSync(cfg, JSON.stringify({ extends: path.join(ROOT, 'tsconfig.json'), compilerOptions: { incremental: true, tsBuildInfoFile: mine, strictNullChecks: false, noImplicitAny: false, checkJs: false, paths: { geco: [path.join(ROOT, 'engine/index.ts')], 'geco/test': [path.join(ROOT, 'engine/test.d.ts')], 'geco/*': [path.join(ROOT, 'engine/*')], three: [path.join(ROOT, 'node_modules/@types/three')], 'three/addons/*': [path.join(ROOT, 'node_modules/@types/three/examples/jsm/*')], 'three/*': [path.join(ROOT, 'node_modules/@types/three/*')] }, typeRoots: [] }, include: [path.join(game.dir, '**/*.ts')], exclude: [path.join(game.dir, 'dist')] }))
  const bin = path.join(ROOT, 'node_modules', 'typescript', 'bin', 'tsc'), engine = path.join(ROOT, 'engine') + path.sep
  return new Promise((res) => execFile(process.execPath, [bin, '-p', cfg, '--pretty', 'false'], { cwd: ROOT, maxBuffer: 1 << 24 }, (_e, out) => {
    fs.rmSync(cfg, { force: true }); try { fs.renameSync(mine, seen) } catch {} const errors = []
    for (const line of String(out).split('\n')) { const m = /^(.+?)\((\d+),(\d+)\): error (TS\d+): (.*)$/.exec(line); if (m) { const f = path.resolve(ROOT, m[1]); if (!f.startsWith(engine) && !f.includes('node_modules')) errors.push({ file: f, line: +m[2], col: +m[3], code: m[4], text: m[5] }); else errors.push(null) } else if (line.startsWith('  ') && errors.at(-1)) errors.at(-1).text += '\n   ' + line }
    res(errors.filter((e) => e && !toldLater(e.text)).map((e) => { const src = fs.readFileSync(e.file, 'utf8').split('\n')[e.line - 1]?.trim() ?? ''; const ours = answer(e.text, src); if (ours) e.text = e.text.replace(/ Did you mean( to write)? '\w+'\?$/, '') /* it knows neither the other list nor other people's words */; return `${path.relative(process.cwd(), e.file)}:${e.line}:${e.col}  ${e.text.length > 420 ? e.text.slice(0, 420) + ' …' : e.text}${ours ? `\n  Fix: ${ours}` : ''}\n    ${src.slice(0, 160)}` }))
  }))
}
