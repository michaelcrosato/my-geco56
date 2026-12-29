// The numbers of all ready plants, as a table in docs/crops.md: node tools/crops.mjs writes it there. tests/gardens.test.mjs says when it is behind.
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { esbuild as build } from './bundle.mjs'
import { ROOT } from './build.mjs'

const PAGE = path.join(ROOT, 'docs', 'crops.md'), HEAD = '| Plant | `days`, `again` | grows in `seasons` | `thirst` | `gives` | sells for `price` | `seeds` cost | a square earns in a season |\n|---|---|---|---|---|---|---|---|\n'
/** What one square brings in each of its seasons of seven days, the seeds paid: sown anew after every harvest, or bearing again and again. Half a day of them is lost. */
export function earns({ days, again, gives, price, seeds, seasons }, row) {
  const n = row(seasons), left = 7 * n - 0.5, one = (gives[0] + gives[1]) / 2 * price, times = days > left ? 0 : again ? 1 + Math.floor((left - days) / again) : Math.floor(left / days); return Math.round((again ? times * one - seeds : times * (one - seeds)) / n)
}
/** Every ready plant as the engine reads it. */
export async function plants() {
  const stub = { name: 'stub', setup(b) { b.onResolve({ filter: /errors|lines/ }, (a) => ({ path: a.path, namespace: 'stub' })); b.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({ contents: 'export const check = () => {}, pickNamed = check, fail = check, suggest = check, warn = check, texts = (t) => t, say = (t) => t', loader: 'js' })) } }
  const out = await build({ entryPoints: [path.join(ROOT, 'engine/kit/field/crops.ts')], bundle: true, write: false, format: 'esm', plugins: [stub], logLevel: 'error' }), { readCrops, inARow } = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].contents).toString('base64')); return { all: [...readCrops(undefined, '').values()], inARow }
}
/** The table as it should be. */
export async function table() {
  const { all, inARow } = await plants(); return HEAD + all.map((c) => `| \`${c.id}\` | ${c.days}${c.again ? `, ${c.again}` : ''} | ${c.seasons.length === 4 ? 'all' : c.seasons.join(' ')} | ${c.thirst} | ${c.gives[0] === c.gives[1] ? c.gives[0] : `${c.gives[0]} to ${c.gives[1]}`} | ${c.price} | ${c.seeds} | ${c.days > 7 ? 'later' : earns(c, inARow)} |`).join('\n') + '\n'
}
/** The table as it stands on the page. */
export const written = () => { const s = fs.readFileSync(PAGE, 'utf8'), a = s.indexOf(HEAD); return a < 0 ? '' : s.slice(a).split('\n\n')[0] + '\n' }
if (import.meta.url === pathToFileURL(process.argv[1]).href) { const now = await table(), was = written(); if (!was) { console.log(now); process.exit(1) } fs.writeFileSync(PAGE, fs.readFileSync(PAGE, 'utf8').replace(was, () => now)); console.log(was === now ? 'docs/crops.md is up to date.' : 'docs/crops.md: the table of plants is new.') }
