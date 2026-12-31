// The guide and every page of the docs: the samples type-check, whole games run, and the library names in them exist.
import test, { after } from './part.mjs'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { ROOT, buildGame } from '../tools/build.mjs'
import { closeBrowser, openGame } from '../tools/browser.mjs'
import { loadCatalog } from '../tools/catalog.mjs'

const pages = ['GUIDE.md', ...fs.readdirSync(path.join(ROOT, 'docs')).filter((f) => f.endsWith('.md')).map((f) => 'docs/' + f)], dir = path.join(ROOT, '.cache', 'tests', 'docs-' + process.pid)
/** The files that a page has its reader copy before a sample, the last of these commands: cp examples/x/{a,b}.ts games/my-game/ */
const copied = (text) => { const [, from, names] = [...text.matchAll(/^.*\bcp (examples\/\w+)\/\{([\w,]+)\}\.ts /gm)].at(-1); return names.split(',').map((n) => path.join(ROOT, from, n + '.ts')) }, lay = (files, to) => { for (const f of files) fs.copyFileSync(f, path.join(to, path.basename(f))) }
const samples = pages.flatMap((page) => { const text = fs.readFileSync(path.join(ROOT, page), 'utf8'); return [...text.matchAll(/^```ts\n([\s\S]*?)^```/gm)].map((m) => ({ page, line: text.slice(0, m.index).split('\n').length + 1, code: m[1], beside: / from '\.\//.test(m[1]) ? copied(text.slice(0, m.index)) : [] })) })
const whole = (s) => /^\s*import /m.test(s.code) && /\bgame\(/.test(s.code)
fs.mkdirSync(dir, { recursive: true }); after(async () => { await closeBrowser(); fs.rmSync(dir, { recursive: true, force: true }) })

test('the samples fit the engine', () => {
  const exported = [...new Set([...fs.readFileSync(path.join(ROOT, 'engine/index.ts'), 'utf8').matchAll(/export \{([^}]*)\}/g)].flatMap((m) => m[1].split(',').map((x) => x.trim())))]; void exported
  samples.forEach((s, i) => {
    const own = [...s.code.matchAll(/^import .*from 'geco(?:\/test)?'.*$/gm)].map((m) => m[0]), rest = s.code.replace(/^import .*$/gm, ''), tests = /from 'geco\/test'/.test(s.code)
    // A sample from the middle of a game: what it does not declare itself is taken as given.
    const code = whole(s) || tests ? s.code : `import { game, vec, deg, THREE, Entity, type Game, type Place, type Brain, type Input } from 'geco'\n${own.join('\n').includes('vehicleControls') ? "import { vehicleControls } from 'geco'\n" : ''}declare const g: Game\nexport async function sample(i: Input, p: Input['pointer']) {\n${rest.replace(/…/g, '({} as any)')}\n}\n`
    fs.writeFileSync(path.join(dir, `s${i}.ts`), code); lay(s.beside, dir)
  })
  fs.writeFileSync(path.join(dir, 'tsconfig.json'), JSON.stringify({ extends: '../../../tsconfig.json', compilerOptions: { noEmit: true, noImplicitAny: false, noUnusedLocals: false, noUnusedParameters: false, paths: { geco: ['../../../engine/index.ts'], 'geco/test': ['../../../engine/test.d.ts'] } }, include: ['./*.ts', '../../../engine/**/*.ts'] }))
  const out = spawnSync(process.execPath, [path.join(ROOT, 'node_modules/typescript/bin/tsc'), '-p', dir, '--pretty', 'false'], { cwd: dir, encoding: 'utf8' }).stdout, bad = []
  for (const m of out.matchAll(/^s(\d+)\.ts\((\d+),(\d+)\): error (TS\d+): (.*)$/gm)) {
    if (['TS2304', 'TS2552', 'TS2451', 'TS2454', 'TS18004', 'TS7027', 'TS2695', 'TS2300', 'TS1108', 'TS7022', 'TS2448'].includes(m[4])) continue // a name from outside the sample, or two variants side by side
    const s = samples[+m[1]], row = fs.readFileSync(path.join(dir, `s${m[1]}.ts`), 'utf8').split('\n')[+m[2] - 1]; bad.push(`${s.page}:${s.line}  ${m[5]}\n      ${row.trim().slice(0, 160)}`)
  }
  assert.deepEqual(bad, [], bad.join('\n'))
})
test('the library names in the samples exist', () => {
  const cat = loadCatalog(), bad = [], look = (s, re, ...kinds) => { const own = new Set([.../\bbodies: /.test(s.code) ? s.code.matchAll(/^ +(\w+): (?:\[\{|\(b\) =>)/gm) : [], ...s.code.matchAll(/\bg\.body\('(\w+)'/g)].map((m) => m[1])) /* the sample has made it */; for (const m of s.code.matchAll(re)) if (!own.has(m[1]) && !kinds.some((k) => cat.has(k, m[1]))) bad.push(`${s.page}:${s.line}  no ${kinds.join(' or ')} "${m[1]}"`) }
  for (const s of samples) { look(s, /g\.(?:prop|character)\('([\w]+)'/g, 'model'); look(s, /\b(?:hold|model): '([\w]+)'/g, 'model'); look(s, /\b(?:right|left): '(\w+)' ?[,}]/g, 'model'); look(s, /hold\('\w+', '(\w+)'/g, 'model') }
  assert.deepEqual(bad, [], bad.join('\n'))
})
test('the guide shows the starter as it is', () => { const guide = fs.readFileSync(path.join(ROOT, 'GUIDE.md'), 'utf8'), starter = fs.readFileSync(path.join(ROOT, 'examples/starter/main.ts'), 'utf8').trim(); assert.ok(guide.includes(starter), 'GUIDE.md and examples/starter/main.ts differ: copy the starter into the guide') })
for (const [i, s] of samples.entries()) if (whole(s)) test(`${s.page}:${s.line} runs`, async () => {
  const at = path.join(dir, `g${i}`); fs.mkdirSync(at); fs.writeFileSync(path.join(at, 'main.ts'), s.code); lay(s.beside, at)
  const built = await buildGame({ dir: at, entry: path.join(at, 'main.ts'), name: `g${i}` }), t = await openGame(built, { sees: false, tool: { quality: 'low', scene: 'play' } })
  try { const errors = async () => (await t.problems()).filter((p) => p.level === 'error').map((p) => p.text); assert.deepEqual(await errors(), []); assert.equal(t.state, 'ready'); await t.page.evaluate(() => window.__geco.run(4)); assert.deepEqual(await errors(), []); assert.deepEqual((await t.problems()).filter((p) => p.level === 'warn' && /fell out|no ground|unknown|not found/.test(p.text)).map((p) => p.text), []) } finally { await t.close() }
})
