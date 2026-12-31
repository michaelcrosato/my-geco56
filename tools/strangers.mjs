// Names in quotes that nobody knows: g.prop('toy_tent'). Found in the code before the game reaches them, all at once.
import fs from 'node:fs'
import path from 'node:path'
import { closest } from './words.mjs'
const CALL = /\bg\s*(?:as any\)?)?\.(prop|character|sfx|fx)\(\s*(['"`])([a-zA-Z]\w*)\2(?!\s*\+)/g, OPTION = /\bg\.(pickup|shoot|character|creature)\((?:[^()]|\([^()]*\))*?\b(model|hold)\s*:\s*(['"`])([a-zA-Z]\w*)\3(?!\s*\+)/g
/** A surface or a colour by its name, for a shape or a model, or as such: g.box({ mat: 'brick_red' }), g.mat('gold'). In a table of the game's own mat may mean anything. */ const SURFACE = /\bg\.(box|ball|cylinder|cone|capsule|ring|ramp|plane|mesh|prop|character)\((?:[^()]|\([^()]*\))*?\bmat\s*:\s*(\{\s*base\s*:\s*)?(['"`])([a-zA-Z]\w*)\3(?!\s*\+)|\bg\.mat\(\s*(\{\s*base\s*:\s*)?(['"`])([a-zA-Z]\w*)\6(?!\s*\+)/g
/** Bodies that the code makes itself, perhaps long after the start: g.body('ann'), g.body('guest' + i), g.body(`guest${i}`). */ const OWN = /\.body\(\s*(['"`])([a-zA-Z]\w*)(\1(?!\s*\+)|\1\s*\+|\$\{)/g
/** [{ call, name, at }] for every literal name given to such a call. */
export function namedIn(files) {
  const out = [], own = new Set(), begin = []; for (const f of files) {
    const code = fs.readFileSync(f, 'utf8').replace(/\/\/.*$/gm, ''), add = (m, x) => out.push({ ...x, at: `${path.relative(process.cwd(), f)}:${code.slice(0, m.index).split('\n').length}` })
    for (const m of code.matchAll(CALL)) add(m, { call: m[1], name: m[3] }); for (const m of code.matchAll(OPTION)) add(m, { call: m[1], name: m[4], option: m[2] })
    for (const m of code.matchAll(SURFACE)) add(m, { call: 'mat', name: m[4] ?? m[7], option: m[1], base: !!(m[2] ?? m[5]) })
    for (const m of code.matchAll(OWN)) if (/^['"`]$/.test(m[3])) own.add(m[2]); else begin.push(m[2])
  } return out.filter(({ call, name }) => call === 'fx' || call === 'sfx' || call === 'mat' || !own.has(name) && !begin.some((b) => name.startsWith(b)))
}
/** Runs in the page: which of these does the running game not know? Of a surface it says itself what comes near, for that may be a colour. */
export const unknownOf = (list) => {
  const g = window.__geco.g, fx = new Set(g.fx?.names?.() ?? []), near = (name) => { try { g.materials.get(name) } catch (e) { return [.../Did you mean (.*?)\?/.exec(e.message)?.[1].matchAll(/"([^"]+)"/g) ?? []].map((m) => m[1]) } }
  return list.filter(({ call, name, base }) => { try { return call === 'mat' ? !g.materials.knows(name, base) : call === 'fx' ? fx.size && !fx.has(name) : call === 'sfx' ? !g.audio?.knows?.(name) : !g.assets.has('model', name) } catch { return false } }).map((x) => x.call === 'mat' && !x.base ? { ...x, near: near(x.name) } : x)
}
/** One line for all of them, with the nearest names. */
export function told(list, catalog, fx = []) {
  const seen = new Set()
  return list.filter((x) => !seen.has(x.call + x.name) && seen.add(x.call + x.name)).map((x) => { const names = x.call === 'fx' ? fx : [...catalog.names(x.call === 'sfx' ? 'sfx' : x.call === 'mat' ? 'material' : 'model')], low = x.name.toLowerCase(), near = [...new Set([...x.near ?? [], ...names.filter((n) => n.split('_').includes(low)).slice(0, 3), ...closest(x.name, names, 3)])].slice(0, 4); const it = x.base ? `{ base: '${x.name}' }` : `'${x.name}'`; return `  ${x.call === 'mat' && x.option ? `g.${x.option}({ mat: ${it} })` : `g.${x.call}(${x.option ? `{ ${x.option}: ${it} }` : it})`}  ${x.at}${near.length ? `  close: ${near.join(', ')}` : ''}` })
}
/** Surfaces and colours that nobody knows, before the game has run: for these the list of the library is enough, and that of the colours. */
export async function surfaces(files, catalog) {
  const l = namedIn(files).filter((x) => x.call === 'mat' && !catalog.has('material', x.name)); if (!l.length) return []
  const { Color } = await import('three'), all = [...catalog.names('material'), ...Object.keys(Color.NAMES)]; return told(l.filter((x) => x.base || !(x.name.toLowerCase() in Color.NAMES)).map((x) => x.base ? x : { ...x, near: closest(x.name, all, 3) }), catalog)
}
