#!/usr/bin/env node
// Lets fresh agents judge pairs of games blind. A judge's sandbox holds the brief, the games as A.html and B.html, and a tool to play them; the key stays outside.
//   node eval/judge.mjs --brief racer --one .eval/base1/baseline-racer --two .eval/e1/engine-racer [--judges 2] [--label j1]
// Every second judge gets the games the other way round. Verdicts land in .eval/<label>/<brief>-<n>/ and as one table in .eval/<label>/<brief>.json.
import { build } from 'esbuild'
import fs from 'node:fs'
import path from 'node:path'
import { runAgent } from './sandbox.mjs'
const root = path.resolve(import.meta.dirname, '..'), arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1] }
const brief = arg('brief'), one = arg('one'), two = arg('two'), judges = +arg('judges', 2), label = arg('label', 'j1'), briefDir = path.resolve(arg('briefs', path.join(import.meta.dirname, 'briefs')))
const LINES = ['looks', 'motion', 'play', 'content', 'sound', 'interface', 'devices', 'soundness'], game = (d) => path.join(path.resolve(d), 'work', 'game.html')
for (const [k, v] of Object.entries({ brief, one, two })) if (!v) { console.error(`--${k} is missing. usage: node eval/judge.mjs --brief racer --one <run folder> --two <run folder> [--judges 2] [--label j1]`); process.exit(2) }
for (const d of [one, two]) if (!fs.existsSync(game(d))) { console.error(`${game(d)} does not exist.`); process.exit(2) }

const verdicts = await Promise.all(Array.from({ length: judges }, async (_, i) => {
  const swap = i % 2 === 1, runDir = path.join(root, '.eval', label, `${brief}-${i + 1}`), work = path.join(runDir, 'work'), A = swap ? two : one, B = swap ? one : two
  if (fs.existsSync(runDir)) throw new Error(`${runDir} exists already: pick another --label.`)
  fs.mkdirSync(path.join(work, 'tool', 'bin'), { recursive: true }); fs.writeFileSync(path.join(runDir, 'key.json'), JSON.stringify({ A, B }, null, 2))
  fs.copyFileSync(game(A), path.join(work, 'A.html')); fs.copyFileSync(game(B), path.join(work, 'B.html'))
  await build({ entryPoints: [path.join(import.meta.dirname, 'arcade.mjs')], outfile: path.join(work, 'tool', 'bin', 'arcade.mjs'), bundle: true, minify: true, platform: 'node', format: 'esm', external: ['playwright-core', 'sharp', 'esbuild', 'typescript5', 'onnxruntime-node'], logLevel: 'error' })
  const prompt = `${fs.readFileSync(path.join(import.meta.dirname, 'JUDGE.md'), 'utf8').replaceAll('eval/arcade.mjs', 'tool/bin/arcade.mjs')}
The games are A.html and B.html in this folder. When you are done, write verdict.json in this folder:
{"A": {${LINES.map((l) => `"${l}": 0`).join(', ')}}, "B": {…the same…}, "evidence": {"looks": "A … B …", …one entry for every line…}, "worst": {"A": ["the three worst things"], "B": ["…"]}, "prefer": "A" or "B", "clear": "same" | "slight" | "clear" | "huge", "why": "three sentences"}

# The brief both games were made from

${fs.readFileSync(path.join(briefDir, `${brief}.md`), 'utf8')}${fs.readFileSync(path.join(briefDir, '_common.md'), 'utf8')}`
  const used = await runAgent({ runDir, work, prompt, at: path.join(process.env.HOME, 'dev', 'judging'), model: arg('model', 'claude-opus-5-6'), effort: arg('effort', 'high'), hours: 3, binds: [[path.join(root, 'node_modules'), 'tool/node_modules']] })
  const f = path.join(work, 'verdict.json'); if (!fs.existsSync(f)) { console.log(`judge ${i + 1} of ${brief} wrote no verdict: ${runDir}/reply.md`); return null }
  const v = JSON.parse(fs.readFileSync(f, 'utf8')), first = swap ? 'B' : 'A', second = swap ? 'A' : 'B'
  return { one: v[first], two: v[second], prefer: v.prefer === first ? 'one' : 'two', clear: v.clear, why: v.why.replace(/\b([AB])\b/g, (m) => (m === first ? '[one]' : '[two]')), worst: { one: v.worst?.[first], two: v.worst?.[second] }, evidence: Object.fromEntries(Object.entries(v.evidence ?? {}).map(([k, t]) => [k, String(t).replace(/\b([AB])\b/g, (m) => (m === first ? '[one]' : '[two]'))])), minutes: used.minutes, tokens: used.totalTokens }
}))
const good = verdicts.filter(Boolean), mean = (k, l) => +(good.reduce((a, v) => a + (v[k][l] ?? 0), 0) / good.length).toFixed(2), table = { brief, one, two, judges: good.length, prefer: { one: good.filter((v) => v.prefer === 'one').length, two: good.filter((v) => v.prefer === 'two').length }, clear: good.map((v) => v.clear), scores: Object.fromEntries(LINES.map((l) => [l, { one: mean('one', l), two: mean('two', l) }])), verdicts: good }
table.total = { one: +(LINES.reduce((a, l) => a + table.scores[l].one, 0) / LINES.length).toFixed(2), two: +(LINES.reduce((a, l) => a + table.scores[l].two, 0) / LINES.length).toFixed(2) }
fs.writeFileSync(path.join(root, '.eval', label, `${brief}.json`), JSON.stringify(table, null, 2)); console.log(JSON.stringify({ brief, prefer: table.prefer, clear: table.clear, total: table.total, scores: table.scores }))
