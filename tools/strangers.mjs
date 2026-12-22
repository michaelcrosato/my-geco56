// Names in quotes that nobody knows: g.prop('toy_tent'). Found in the code before the game reaches them, all at once.
import fs from 'node:fs'
import path from 'node:path'
import { closest } from './words.mjs'
const CALL = /\bg\s*(?:as any\)?)?\.(prop|character|sfx|fx)\(\s*(['"`])([a-zA-Z]\w*)\2/g
/** [{ call, name, at }] for every literal name given to such a call. */
export function namedIn(files) {
  const out = []; for (const f of files) { const code = fs.readFileSync(f, 'utf8').replace(/\/\/.*$/gm, ''); for (const m of code.matchAll(CALL)) out.push({ call: m[1], name: m[3], at: `${path.relative(process.cwd(), f)}:${code.slice(0, m.index).split('\n').length}` }) } return out
}
/** Runs in the page: which of these does the running game not know? */
export const unknownOf = (list) => { const g = window.__geco.g, fx = new Set(g.fx?.names?.() ?? []); return list.filter(({ call, name }) => { try { return call === 'fx' ? fx.size && !fx.has(name) : call === 'sfx' ? !g.audio?.knows?.(name) : !g.assets.has('model', name) } catch { return false } }) }
/** One line for all of them, with the nearest names. */
export function told(list, catalog, fx = []) {
  const seen = new Set(), of = { prop: 'model', character: 'model', sfx: 'sfx' }
  return list.filter((x) => !seen.has(x.call + x.name) && seen.add(x.call + x.name)).map((x) => { const near = closest(x.name, x.call === 'fx' ? fx : [...catalog.names(of[x.call])], 3); return `  g.${x.call}('${x.name}')  ${x.at}${near.length ? `  close: ${near.join(', ')}` : ''}` })
}
