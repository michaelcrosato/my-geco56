// The comparison as a table: node eval/table.mjs adventure=e1/j1 racer=e3/j3 …  (which build and which verdict count for each brief)
import fs from 'node:fs'
import path from 'node:path'
const at = path.join(import.meta.dirname, 'results'), read = (f) => JSON.parse(fs.readFileSync(path.join(at, f), 'utf8'))
const k = (n) => `${Math.round(n / 1000)}k`, m = (n) => `${(n / 1e6).toFixed(1)}M`, two = (f, a, b) => `**${f(a)}** / ${f(b)}`
console.log('| Brief | Output tokens | All tokens | Cost | Minutes | Blind judges for ours | How clear | Score |\n|---|---|---|---|---|---|---|---|')
for (const w of process.argv.slice(2)) {
  const [brief, rounds] = w.split('='), [build, verdict] = rounds.split('/'), ours = read(`${build}/${brief}.usage.json`), base = read(`base1/baseline-${brief}.json`), v = read(`${verdict}/${brief}.json`), our = /engine/.test(v.one) ? 'one' : 'two', other = our === 'one' ? 'two' : 'one'
  console.log(`| ${brief} | ${two(k, ours.outputTokens, base.outputTokens)} | ${two(m, ours.totalTokens, base.totalTokens)} | ${two((n) => `$${n.toFixed(2)}`, ours.costUsd, base.costUsd)} | ${two((n) => Math.round(n), ours.minutes, base.minutes)} | ${v.prefer[our]} of ${v.judges} | ${v.clear.join(', ')} | **${v.total[our].toFixed(1)}** / ${v.total[other].toFixed(1)} |`)
}
