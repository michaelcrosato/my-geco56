// A game on one page, for a helper who has not seen it: files and where things are in them, scenes, levels, controls, state, what the tools said last, notes.
import fs from 'node:fs'
import path from 'node:path'
const cut = (s, n) => { s = s.replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s }
/** The names a file offers to others, functions with their parameters. */
function offers(code) {
  const out = []
  for (const m of code.matchAll(/^export\s+(?:default\s+)?(?:async\s+)?(function\*?|const|let|class|interface|type|enum)\s+([\w$]+)([^\n]*)/gm)) {
    const args = m[1].startsWith('function') ? /^\s*(?:<[^>]*>)?\s*(\([^)]*\)?)/.exec(m[3])?.[1] : /^[^=]*=\s*(?:async\s*)?(\([^)]*\))\s*(?::[^=]+)?=>/.exec(m[3])?.[1]
    out.push(m[2] + (args ? args.replace(/:\s*[^,)=]+/g, '').replace(/\s+/g, ' ') : ''))
  }
  return out
}
/** Where things are in a long file: its own headings, else its larger functions, with line numbers. */
function outline(code) {
  const lines = code.split('\n'), heads = [], fns = []
  lines.forEach((l, i) => {
    const h = /^\s*\/\/\s*[-=*─]{2,}\s*(.+?)\s*[-=*─]*\s*$/.exec(l); if (h && /\w/.test(h[1])) heads.push([i + 1, h[1]])
    const f = /^( {0,4})(?:export\s+)?(?:async\s+)?(?:function\*?\s+([\w$]+)|(?:const|let)\s+([\w$]+)\s*(?::[^=]+)?=\s*(?:async\s*)?(?:\([^)]*\)|[\w$]+)\s*(?::[^=]+)?=>|class\s+([\w$]+))/.exec(l); if (f) fns.push([i + 1, f[2] ?? f[3] ?? f[4]])
  })
  const wide = fns.map(([n, name], i) => [n, name, (fns[i + 1]?.[0] ?? lines.length + 1) - n]), most = [...wide].sort((a, b) => b[2] - a[2]).slice(0, 24).map((x) => x[0])
  return (heads.length > 3 ? heads.slice(0, 26) : wide.filter((x) => most.includes(x[0]))).map(([n, t]) => `${n} ${cut(t, 44)}`).join(' · ')
}
const ago = (t) => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 90 ? `${m} min ago` : m < 2880 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago` }
/** What a command said is kept beside the game's pictures, so that the next one who works on it does not have to ask again. */
const store = (game) => path.join(game.dir, 'dist', 'said.json'), read = (game) => { try { return JSON.parse(fs.readFileSync(store(game), 'utf8')) } catch { return {} } }
export function keep(game, cmd, lines) { try { fs.mkdirSync(path.join(game.dir, 'dist'), { recursive: true }); fs.writeFileSync(store(game), JSON.stringify({ ...read(game), [cmd]: { at: Date.now(), lines: lines.flatMap((l) => l.split('\n')).slice(0, 400) } })) } catch { /* a folder that cannot be written to */ } }
/** The part that asks for something to be done. */
function said(cmd, { at, lines }, changed, told) {
  const todo = []; let on = false; for (const l of lines) { if (/^(ERROR|warning|note|FAIL|stopped|\d+ type error)/.test(l)) on = true; else if (!/^\s/.test(l)) on = false; if (on) todo.push('  ' + cut(l, 230)) }
  // What the command before this one has said already is not said twice.
  const fresh = []; let keep = true; for (const l of todo) { if (/^ {2}\S/.test(l) && !/^ {2}(Fix|At|In its line):/.test(l)) { const id = l.replace(/ \(\d+ times\)/, ''); keep = !told.has(id); told.add(id) } if (keep) fresh.push(l) }
  const tests = lines.find((l) => /^\d+ of \d+ tests passed/.test(l)), end = lines.findLast((l) => /^(NOT READY|No errors|All good)/.test(l))?.replace(/\s*\(.*/, ''), sheets = lines.filter((l) => /^\S+\.jpg/.test(l)).map((l) => l.split(' ')[0])
  return [`Last ${cmd}, ${ago(at)}${changed > at ? ', and the code has changed since' : ''}: ${[end, tests?.replace(/, .*/, '.'), cmd !== 'tour' || fresh.length ? '' : todo.length ? 'the same complaints.' : 'nothing to complain about.'].filter(Boolean).join(' ')}${sheets.length ? ` Pictures: ${sheets.join(' ')}` : ''}`, ...fresh.slice(0, 14)]
}
export function brief(game, built, page) {
  const files = fs.readdirSync(game.dir, { recursive: true }).map((f) => f.split(path.sep).join('/')).filter((f) => /\.(ts|js|json)$/.test(f) && !/(^|\/)(dist|node_modules|assets)\//.test(f)), src = files.filter((f) => !f.startsWith('tests')), tests = files.filter((f) => f.startsWith('tests')), out = [], text = (f) => fs.readFileSync(path.join(game.dir, f), 'utf8'), changed = Math.max(...files.map((f) => fs.statSync(path.join(game.dir, f)).mtimeMs)), each = Math.max(160, Math.min(420, 3000 / src.length))
  out.push(`${page.title} (games/${game.name}). ${page.tagline ?? ''}`.trim(), `${page.setup}.`, '', 'Files, and what is where in them (line numbers):')
  for (const f of src) {
    const code = text(f), long = code.split('\n').length, first = /^\s*(?:\/\/|\/\*\*?)\s*(.+)/.exec(code)?.[1].replace(/\s*\*\/$/, ''), o = f.endsWith('.json') ? [] : offers(code), big = code.length > 14000 || !o.length ? outline(code) : ''
    out.push(`  ${f}  ${long} lines, ${Math.ceil(code.length / 1024)} KB.${first && !/^import /.test(first) ? ` ${cut(first, 130)}` : ''}`); if (o.length) out.push(`      exports ${cut(o.join(', '), big ? each * 0.7 : each)}`); if (big) out.push(`      ${cut(big, each * (o.length ? 1.1 : 2.2))}`)
  }
  out.push('', `Scenes: ${page.scenes.join(', ')}.${page.modes.length ? ` Modes: ${page.modes.join(', ')}.` : ''}${page.levels.length ? ` Levels: ${cut(page.levels.join(', '), 360)}.` : ''}${page.options ? ` Options: ${page.options}.` : ''}${page.dares?.length ? ` Challenges: ${cut(page.dares.join(', '), 360)}.` : ''}`)
  out.push(`Controls: ${cut(page.controls.join(', '), 340) || 'none'}.`, `Tags in the scene play: ${cut(page.tags.join(', '), 260) || 'none'}.`, `g.state there: ${cut(page.state, 420) || 'empty'}.${page.save ? ` g.save: ${cut(page.save, 160)}.` : ''}`); if (page.numbers) out.push(`Numbers of tune(), to try others with --tune run=7 or --each tune.run=4,5,6: ${cut(page.numbers, 700)}.`)
  const names = tests.flatMap((f) => [...text(f).matchAll(/\btest\(\s*(['"`])(.*?)\1/g)].map((m) => m[2])); out.push(names.length ? `Tests (${tests.join(', ')}): ${cut(names.join('; '), 560)}. One of them: ./geco test ${game.name} '${names[0].split(' ').slice(0, 3).join(' ')}'` : 'Tests: none.')
  const last = read(game), order = ['check', 'test', 'tour'].filter((c) => last[c] && !(c === 'test' && last.check?.at > last.test.at)); out.push(''); const told = new Set(); if (order.length) for (const c of order) out.push(...said(c, last[c], changed, told)); else out.push(`No check or tour has been run here yet: ./geco check ${game.name}`)
  const notes = path.join(game.dir, 'NOTES.md'); out.push('', fs.existsSync(notes) ? fs.readFileSync(notes, 'utf8').trim() : `There is no games/${game.name}/NOTES.md yet: ten lines on the idea, what is finished and what is weak.`)
  return out.join('\n')
}
/** What the running game knows about itself; runs inside the page. */
export const ask = () => {
  const g = window.__geco.g, c = g.config, m = g.ui?.shell?.o ?? {}, n = {}; for (const e of g.entities) for (const t of e.tags) n[t] = (n[t] ?? 0) + 1
  const short = (v, deep = 0) => v === null || v === undefined ? String(v) : typeof v === 'function' ? 'function' : typeof v === 'string' ? `'${v.slice(0, 18)}'` : typeof v !== 'object' ? String(typeof v === 'number' ? +v.toFixed(2) : v) : Array.isArray(v) ? `[${v.length}]` : v.label !== undefined || v.isObject3D || v instanceof Map || v instanceof Set || Object.getPrototypeOf(v) !== Object.prototype ? `<${v.label ?? v.constructor?.name ?? 'object'}>` : deep > 0 ? '{…}' : `{ ${Object.keys(v).slice(0, 9).map((k) => `${k} ${short(v[k], deep + 1)}`).join(', ')}${Object.keys(v).length > 9 ? ', …' : ''} }`
  const list = (o) => Object.keys(o ?? {}).filter((k) => k[0] !== '$').map((k) => `${k} ${short(o[k])}`).join(', '), cam = g.camera, seats = c.players, keys = (a) => { try { return [a.keys ?? a.key].flat().filter(Boolean).slice(0, 2).map((k) => String(k).replace(/^(Key|Digit)/, '')).join('/') } catch { return '' } }
  return {
    title: c.title, tagline: c.tagline, scenes: Object.keys(g.sceneTable()).filter((k) => k !== 'title' || c.scenes?.title).filter((k) => k !== 'podium' || c.scenes?.podium), modes: (m.modes ?? []).map((x) => x.label ?? x.id), levels: (m.levels ?? []).map((x) => `${x.id}${x.label && x.label !== x.id ? ` "${x.label}"` : ''}`), options: Object.entries(m.picks ?? {}).map(([k, p]) => `${k} (${(p.items ?? []).map((i) => i.label ?? i.id).join('/')})`).join(', '),
    setup: [`Look ${c.look ?? 'natural'}`, `interface ${g.ui?.themeName}`, `camera ${cam?.mode ?? 'its own'}`, ...(seats ? [`players ${typeof seats === 'object' ? JSON.stringify(seats).replace(/"/g, '') : seats}`] : []), g.player?.entity ? `the player is a ${g.player.entity.constructor.name} "${g.player.entity.modelName ?? g.player.entity.name}"` : 'the player has no entity of its own'].join(', '),
    dares: (g.challenges?.list ?? []).map((x) => `${x.id} ${x.seconds} s`), controls: g.inputs.actions.map((a) => { const k = keys(a); return `${a.name}${k ? ` ${k}` : ''}` }), tags: Object.entries(n).map(([t, k]) => (k > 1 ? `${t} (${k})` : t)), state: list(g.state), save: list(g.save), numbers: Object.entries(g.dev?.numbers ?? {}).map(([k, n]) => `${k} ${n.first}`).join(', '),
  }
}
