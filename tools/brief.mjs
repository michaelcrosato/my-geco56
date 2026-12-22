// A game on one page, for a helper who has not seen it: files with what they export, scenes, levels, controls, tests, notes.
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
export function brief(game, built, page) {
  const files = fs.readdirSync(game.dir, { recursive: true }).map(String).filter((f) => /\.(ts|js|json)$/.test(f) && !/(^|\/)(dist|node_modules|assets)\//.test(f)), src = files.filter((f) => !f.startsWith('tests')), tests = files.filter((f) => f.startsWith('tests')), out = [], read = (f) => fs.readFileSync(path.join(game.dir, f), 'utf8')
  out.push(`${page.title} (games/${game.name}). ${page.tagline ?? ''}`.trim(), '', 'Files:')
  for (const f of src) { const code = read(f), first = /^\s*\/\/\s*(.+)/.exec(code)?.[1], o = f.endsWith('.json') ? [] : offers(code); out.push(`  ${f}  ${code.split('\n').length} lines, ${Math.ceil(code.length / 1024)} KB.${first ? ` ${cut(first, 140)}` : ''}${o.length ? `\n      ${cut(o.join(', '), 420)}` : ''}`) }
  out.push('', `Scenes: ${page.scenes.join(', ')}.${page.modes.length ? ` Modes: ${page.modes.join(', ')}.` : ''}${page.levels.length ? ` Levels: ${cut(page.levels.join(', '), 300)}.` : ''}`)
  out.push(`Controls: ${cut(page.controls.join(', '), 300) || 'none'}.`, `In the first scene: ${cut(page.tags.join(', '), 300) || 'no tags'}.`)
  const names = tests.flatMap((f) => [...read(f).matchAll(/\btest\(\s*(['"`])(.*?)\1/g)].map((m) => m[2])); out.push(names.length ? `Tests: ${cut(names.join('; '), 600)}.` : 'Tests: none.')
  const notes = path.join(game.dir, 'NOTES.md'); out.push('', fs.existsSync(notes) ? fs.readFileSync(notes, 'utf8').trim() : `There is no games/${game.name}/NOTES.md yet: ten lines on the idea, what is finished and what is weak.`)
  return out.join('\n')
}
/** What the running game knows about itself; runs inside the page. */
export const ask = () => { const g = window.__geco.g, m = g.ui?.shell?.o ?? {}, n = {}; for (const e of g.entities) for (const t of e.tags) n[t] = (n[t] ?? 0) + 1; return { title: g.config.title, tagline: g.config.tagline, scenes: Object.keys(g.sceneTable()), modes: (m.modes ?? []).map((x) => x.label ?? x.id), levels: (m.levels ?? []).map((x) => `${x.id}${x.label && x.label !== x.id ? ` "${x.label}"` : ''}`), controls: g.inputs.actions.map((a) => a.name), tags: Object.entries(n).map(([t, k]) => (k > 1 ? `${t} (${k})` : t)) } }
