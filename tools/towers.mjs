// The numbers of all ready towers and their paths, as a table in docs/strategy.md: node tools/towers.mjs writes it there. tests/siege.test.mjs says when it is behind.
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { esbuild as build } from './bundle.mjs'
import { ROOT } from './build.mjs'

const PAGE = path.join(ROOT, 'docs', 'strategy.md'), HEAD = '| Tower, prices I to IV | I/II | III/IV on one path | III/IV on the other |\n|---|---|---|---|\n'
/** The table as it should be. */
export async function table() {
  // Only the lists are wanted: whatever else the files import stands in as an empty module.
  const stub = { name: 'stub', setup(b) { b.onResolve({ filter: /hamlet|lines|sculpt/ }, (a) => ({ path: a.path, namespace: 'stub' })); b.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({ contents: 'export const shade = (c) => c, t = (s) => s[0]', loader: 'js' })) } }
  const out = await build({ entryPoints: [path.join(ROOT, 'engine/kit/towers.ts')], bundle: true, write: false, format: 'esm', plugins: [stub], logLevel: 'error' }), { TOWERS, PATHS, PATH_STEPS, STEPS, pathsOf } = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].contents).toString('base64'))
  const n = (x) => String(x >= 10 ? Math.round(x) : +x.toFixed(1)), five = (x) => Math.round(x / 5) * 5, more = (k) => Math.round(Math.abs(k - 1) * 100)
  /** Two steps of one thing: '14/26', or '3' if both are alike; '' if neither has it. */
  const two = (l, f, say = (x) => x) => { const v = l.map(f); return v[0] === undefined && v[1] === undefined ? '' : say([...new Set(v.map((x) => x === undefined ? '–' : typeof x === 'number' ? n(x) : x))].join('/')) }, ills = { slow: (x) => `slows ${x} s`, freeze: (x) => `freezes ${x} s`, stun: (x) => `stuns ${x} s`, burn: (x) => `burns ${x} a second` }, ill = (l, f) => { const a = f(l[0]); return a ? two(l, (s) => f(s)?.[1][a[0] === 'burn' ? 'damage' : 'seconds'], ills[a[0]]) : '' }
  const steps = (T, was = {}) => {
    const l = T.turret?.map((t, i) => ({ ...was, ...(i ? T.turret[0] : {}), ...t })), h = T.helps, e = T.earns, c = T.tolls, shot = (k) => l && (T.turret[0][k] !== undefined || T.turret[1][k] !== undefined) ? two(l, (t) => t[k]) : ''
    return [l && `${two(l, (t) => t.shots) && `${two(l, (t) => t.shots)} × `}${two(l, (t) => t.salvo) && `${two(l, (t) => t.salvo)} × `}${two(l, (t) => t.damage * t.rate)}, ${two(l, (t) => t.range)} m`, shot('splash') && `blast ${shot('splash')} m`, shot('bursts') && `breaks into ${shot('bursts')}`, shot('jumps') && T.turret[0].jumps && `leaps to ${shot('jumps')} more`, T.turret && ill(T.turret.slice(0, 2), (t) => t.leaves), shot('marks') && `prey hurt ${two(l, (t) => more(t.marks))}% more`, shot('pushes') && `throws back ${shot('pushes')} m`, shot('grounds') && `drags down for ${shot('grounds')} s`, l && T.turret[0].spills && `${T.turret[0].spills[0]} for ${two(l, (t) => t.spills[1])} s`, shot('grows') && `up to × ${shot('grows')}`, l && T.turret[0].against && `fliers × ${two(l, (t) => t.against.flying)}`,
      ...(h ? [`within ${two(h, (x) => x.r)} m:`, two(h, (x) => x.rate && more(x.rate), (x) => `${x}% faster`), two(h, (x) => x.range && more(x.range), (x) => `${x}% farther`), two(h, (x) => x.damage && more(x.damage), (x) => `${x}% harder`), h[0].leaves && ill(h, (x) => x.leaves), two(h, (x) => x.price && more(x.price), (x) => `raised ${x}% cheaper`)] : []), e && `${two(e, (x) => x[0] * 60 / x[1])} coins a minute`, c && `${two(c, (x) => x[0])} from each foe`].filter(Boolean).join(', ').replace(/:,/g, '')
  }
  return HEAD + Object.entries(TOWERS).map(([k, T]) => { const low = { turret: T.turret?.slice(0, 2), helps: T.helps?.slice(0, 2), earns: T.earns?.slice(0, 2) }; return `| \`${k}\` ${[1, STEPS[1], ...PATH_STEPS].map((s) => five(T.cost * s)).join(' ')} | ${steps(low)} | ${pathsOf(k).map((p) => `\`${p}\` ${steps(PATHS[p], { ...T.turret?.[0], ...T.turret?.[1] })}`).join(' | ')} |` }).join('\n') + '\n'
}
/** The table as it stands on the page. */
export const written = () => { const s = fs.readFileSync(PAGE, 'utf8'), a = s.indexOf(HEAD); return a < 0 ? '' : s.slice(a).split('\n\n')[0] + '\n' }
if (import.meta.url === pathToFileURL(process.argv[1]).href) { const now = await table(), was = written(); if (!was) { console.log(now); process.exit(1) } fs.writeFileSync(PAGE, fs.readFileSync(PAGE, 'utf8').replace(was, () => now)); console.log(was === now ? 'docs/strategy.md is up to date.' : 'docs/strategy.md: the table of towers is new.') }
