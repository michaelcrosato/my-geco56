// Names in quotes that nobody knows: g.prop('toy_tent'). Found in the code before the game reaches them, all at once.
import fs from 'node:fs'
import path from 'node:path'
import { closest } from './words.mjs'
const CALL = /\bg\s*(?:as any\)?)?\.(prop|character|sfx|fx)\(\s*(['"`])([a-zA-Z]\w*)\2(?!\s*\+)/g, OPTION = /\bg\.(pickup|shoot|character|creature)\((?:[^()]|\([^()]*\))*?\b(model|hold)\s*:\s*(['"`])([a-zA-Z]\w*)\3(?!\s*\+)/g
/** Bodies that the code makes itself, perhaps long after the start: g.body('ann'), g.body('guest' + i), g.body(`guest${i}`). */ const OWN = /\.body\(\s*(['"`])([a-zA-Z]\w*)(\1(?!\s*\+)|\1\s*\+|\$\{)/g
/** [{ call, name, at }] for every literal name given to such a call. */
export function namedIn(files) {
  const out = [], own = new Set(), begin = []; for (const f of files) {
    const code = fs.readFileSync(f, 'utf8').replace(/\/\/.*$/gm, ''), add = (m, x) => out.push({ ...x, at: `${path.relative(process.cwd(), f)}:${code.slice(0, m.index).split('\n').length}` })
    for (const m of code.matchAll(CALL)) add(m, { call: m[1], name: m[3] }); for (const m of code.matchAll(OPTION)) add(m, { call: m[1], name: m[4], option: m[2] })
    for (const m of code.matchAll(OWN)) if (/^['"`]$/.test(m[3])) own.add(m[2]); else begin.push(m[2])
  } return out.filter(({ call, name }) => call === 'fx' || call === 'sfx' || !own.has(name) && !begin.some((b) => name.startsWith(b)))
}
/** Runs in the page: which of these does the running game not know? */
export const unknownOf = (list) => { const g = window.__geco.g, fx = new Set(g.fx?.names?.() ?? []); return list.filter(({ call, name }) => { try { return call === 'fx' ? fx.size && !fx.has(name) : call === 'sfx' ? !g.audio?.knows?.(name) : !g.assets.has('model', name) } catch { return false } }) }
/** One line for all of them, with the nearest names. */
export function told(list, catalog, fx = []) {
  const seen = new Set()
  return list.filter((x) => !seen.has(x.call + x.name) && seen.add(x.call + x.name)).map((x) => { const names = x.call === 'fx' ? fx : [...catalog.names(x.call === 'sfx' ? 'sfx' : 'model')], low = x.name.toLowerCase(), near = [...new Set([...names.filter((n) => n.split('_').includes(low)).slice(0, 3), ...closest(x.name, names, 3)])].slice(0, 4); return `  g.${x.call}(${x.option ? `{ ${x.option}: '${x.name}' }` : `'${x.name}'`})  ${x.at}${near.length ? `  close: ${near.join(', ')}` : ''}` })
}
