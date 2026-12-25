// Type-checks one game against the engine and prints only what the game's author can fix: mistakes in its own files, also those outside its folder.
import { execFile } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { ROOT } from './build.mjs'
export function typecheck(game) {
  const dir = path.join(ROOT, '.cache', 'tsc'); fs.mkdirSync(dir, { recursive: true }); const cfg = path.join(dir, `${game.name}-${process.pid}.json`)
  fs.writeFileSync(cfg, JSON.stringify({ extends: path.join(ROOT, 'tsconfig.json'), compilerOptions: { strictNullChecks: false, noImplicitAny: false, checkJs: false, paths: { geco: [path.join(ROOT, 'engine/index.ts')], 'geco/test': [path.join(ROOT, 'engine/test.d.ts')], 'geco/*': [path.join(ROOT, 'engine/*')], three: [path.join(ROOT, 'node_modules/@types/three')], 'three/addons/*': [path.join(ROOT, 'node_modules/@types/three/examples/jsm/*')], 'three/*': [path.join(ROOT, 'node_modules/@types/three/*')] }, typeRoots: [] }, include: [path.join(game.dir, '**/*.ts')], exclude: [path.join(game.dir, 'dist')] }))
  const bin = path.join(ROOT, 'node_modules', 'typescript', 'bin', 'tsc'), engine = path.join(ROOT, 'engine') + path.sep
  return new Promise((res) => execFile(process.execPath, [bin, '-p', cfg, '--pretty', 'false'], { cwd: ROOT, maxBuffer: 1 << 24 }, (_e, out) => {
    fs.rmSync(cfg, { force: true }); const errors = []
    for (const line of String(out).split('\n')) { const m = /^(.+?)\((\d+),(\d+)\): error (TS\d+): (.*)$/.exec(line); if (m) { const f = path.resolve(ROOT, m[1]); if (!f.startsWith(engine) && !f.includes('node_modules')) errors.push({ file: f, line: +m[2], col: +m[3], code: m[4], text: m[5] }); else errors.push(null) } else if (line.startsWith('  ') && errors.at(-1)) errors.at(-1).text += '\n   ' + line }
    res(errors.filter(Boolean).map((e) => { const src = fs.readFileSync(e.file, 'utf8').split('\n')[e.line - 1]?.trim() ?? ''; return `${path.relative(process.cwd(), e.file)}:${e.line}:${e.col}  ${e.text.length > 420 ? e.text.slice(0, 420) + ' …' : e.text}\n    ${src.slice(0, 160)}` }))
  }))
}
