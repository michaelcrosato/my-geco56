// The comparison as tables, from eval/results:
//   node eval/table.mjs f2         what each game cost in that round, with the engine and without it
//   node eval/table.mjs verdicts   every blind verdict, round by round
import fs from 'node:fs'
import path from 'node:path'
const at = path.join(import.meta.dirname, 'results'), read = (f) => JSON.parse(fs.readFileSync(path.join(at, f), 'utf8')), has = (f) => fs.existsSync(path.join(at, f)), what = process.argv[2] ?? ''
const BRIEFS = { station: 'Survival horror', defense: 'Tower defence', racer: 'Kart racer', brawl: 'Party brawler', adventure: 'Action adventure' }, ROUNDS = { j1: 'e1', j2: 'e2', j3: 'e3', j4: 'e4', j5: 'e5', jf1: 'f1' }
const k = (n) => `${Math.round(n / 1000)}k`, m = (n) => `${(n / 1e6).toFixed(1)}M`, usd = (n) => `$${n.toFixed(2)}`, min = (n) => `${Math.round(n)}`
const row = (cells) => console.log(`| ${cells.join(' | ')} |`), line = (n) => console.log(`|${'---|'.repeat(n)}`)

/** Votes for the engine : votes for the game made without it, and the mean score of each (1 to 10, eight lines). */
function verdict(judges, brief) {
  if (!has(`${judges}/${brief}.json`)) return ''
  const v = read(`${judges}/${brief}.json`), votes = `${v.prefer.two} : ${v.prefer.one}`
  return `${v.prefer.two === v.judges ? `**${votes}**` : votes} (${v.total.two.toFixed(1)} / ${v.total.one.toFixed(1)})`
}

if (what === 'verdicts') {
  row(['Round', ...Object.values(BRIEFS)]); line(6)
  for (const [judges, build] of Object.entries(ROUNDS)) row([build, ...Object.keys(BRIEFS).map((b) => verdict(judges, b))])
} else if (/^[ef]\d$/.test(what) && has(what)) {
  const rows = Object.keys(BRIEFS).filter((b) => has(`${what}/${b}.usage.json`)).map((b) => ({ b, ours: read(`${what}/${b}.usage.json`), base: read(`base1/baseline-${b}.json`) }))
  const COLS = { 'Output tokens': ['outputTokens', k], 'All tokens': ['totalTokens', m], Cost: ['costUsd', usd], Minutes: ['minutes', min] }, cols = Object.values(COLS), mean = (side, key) => rows.reduce((a, r) => a + r[side][key], 0) / rows.length
  row(['Game', ...Object.keys(COLS)]); line(5)
  for (const { b, ours, base } of rows) row([BRIEFS[b], ...cols.map(([key, f]) => `**${f(ours[key])}** / ${f(base[key])}`)])
  row(['**Mean**', ...cols.map(([key, f]) => `**${f(mean('ours', key))}** / ${f(mean('base', key))} (−${Math.round(100 * (1 - mean('ours', key) / mean('base', key)))} %)`)])
} else { console.error(`usage: node eval/table.mjs verdicts | ${fs.readdirSync(at).filter((d) => /^[ef]\d$/.test(d)).join(' | ')}`); process.exit(2) }
