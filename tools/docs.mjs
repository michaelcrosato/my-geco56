// Prints the guide's topics and the exact options of everything, from the engine's own types.
import fs from 'node:fs'
import path from 'node:path'
import { ROOT, UsageError } from './build.mjs'
const dir = path.join(ROOT, 'docs')
const api = () => JSON.parse(fs.readFileSync(path.join(ROOT, 'engine/generated/api.json'), 'utf8'))
export const topics = () => fs.readdirSync(dir).filter((f) => f.endsWith('.md')).map((f) => ({ name: f.slice(0, -3), line: fs.readFileSync(path.join(dir, f), 'utf8').split('\n').find((l) => l.startsWith('> '))?.slice(2) ?? '' }))
const optionLines = (o) => Object.entries(o.props).map(([k, p]) => `  ${k}${p.optional ? '?' : ''}: ${p.type.length > 110 ? p.type.slice(0, 107) + '…' : p.type}${p.doc ? `   ${p.doc}` : ''}`)
export function docs(what) {
  const all = topics()
  // Several at once: ./geco docs camera sky g.character
  const parts = (what ?? '').trim().split(/[\s,]+/).filter(Boolean); if (parts.length > 1) { const a = api(), known = (x) => all.some((t) => t.name === x.toLowerCase()) || a.options[x] || /^[a-z]+\.\w+/i.test(x) || a.methods.some((m) => m.on === x); if (parts.every(known)) return parts.map((x) => docs(x)).join('\n\n--------\n\n') }
  if (what === 'g' || what === 'Game') { const list = api().methods.filter((m) => m.on === "Game"), short = (t) => t.split(/(?<=[.])\s/)[0].slice(0, 100); return `Everything on g. One in full: ./geco docs g.character\n${list.map((m) => `  g.${m.sig.replace(/: void$/, '').slice(0, 120)}   ${short(m.doc)}`).join('\n')}` }
  if (!what) return `Topics (./geco docs <topic>):\n${all.map((t) => `  ${t.name.padEnd(12)} ${t.line}`).join('\n')}\n\nAlso: ./geco docs g.character   one method and all its options\n      ./geco docs Character     everything on a class\n      ./geco docs <any words>   search`
  const t = all.find((x) => x.name === what.toLowerCase()); if (t) return fs.readFileSync(path.join(dir, t.name + '.md'), 'utf8').trim()
  if (/^(game|game\(\)|GameOptions|options|config)$/i.test(what)) what = 'GameConfig'
  const a = api(), q = what.replace(/^(g|hero|e|self|player)\./, '').replace(/\(.*$/, '')
  if (a.options[what]) return `${what}: ${a.options[what].doc}\n${optionLines(a.options[what]).join('\n')}`
  const cls = a.methods.filter((m) => m.on.toLowerCase() === what.toLowerCase()); if (cls.length) return `${cls[0].on}\n${cls.map((m) => `  ${m.sig}   ${m.doc}`).join('\n')}`
  const exact = /^g\.\w+/.test(what) && a.methods.some((m) => m.on === 'Game' && m.name === q)
  const ms = exact ? a.methods.filter((m) => m.on === 'Game' && m.name === q) : a.methods.filter((m) => m.name === q || `${m.on}.${m.name}`.toLowerCase() === what.toLowerCase())
  // What a call gives back, so that nobody has to look for it in the source.
  const back = (m) => { const name = /\)\s*:\s*(?:Promise<)?(\w+)/.exec(m.sig)?.[1] ?? (/^\w+: \(*\(.*=>\s*(\w+)/.exec(m.sig)?.[1]), list = name && !['Game', 'Entity', 'Vector3', 'Object3D', 'Prop', 'void', 'string', 'number', 'boolean'].includes(name) ? a.methods.filter((x) => x.on === name) : []; const up = a.up?.[name]; return list.length ? `\nReturns ${name}${up ? ` (with everything of ${up}: ./geco docs ${up})` : ''}:\n${list.slice(0, 34).map((x) => `  ${x.sig}   ${x.doc}`).join('\n')}` : '' }
  if (ms.length) return ms.map((m) => { const on = m.on === 'Game' ? 'g.' : m.on + '.', refs = [...m.sig.matchAll(/\b(\w+Options)\b/g)].map((x) => x[1]).filter((n, i, l) => l.indexOf(n) === i && a.options[n]); return `${on}${m.sig}\n  ${m.doc}${refs.map((r) => `\n${r}:\n${optionLines(a.options[r]).join('\n')}`).join('')}${back(m)}` }).join('\n\n')
  const w = what.toLowerCase().split(/\s+/), hit = (s) => w.every((x) => s.toLowerCase().includes(x)), found = [...a.methods.filter((m) => hit(`${m.on} ${m.name} ${m.doc}`)).slice(0, 14).map((m) => `  ${m.on === 'Game' ? 'g' : m.on}.${m.sig}   ${m.doc}`), ...Object.entries(a.options).flatMap(([n, o]) => Object.entries(o.props).filter(([k, p]) => hit(`${k} ${p.doc}`)).map(([k, p]) => `  ${n}.${k}   ${p.doc}`)).slice(0, 14)]
  for (const x of all) { const lines = fs.readFileSync(path.join(dir, x.name + '.md'), 'utf8').split('\n'); const i = lines.findIndex((l) => hit(l)); if (i >= 0) found.push(`  docs ${x.name}: ${lines[i].trim().slice(0, 160)}`) }
  if (!found.length) throw new UsageError(`Nothing about "${what}".`, `Topics: ${all.map((x) => x.name).join(', ')}.`)
  return found.slice(0, 30).join('\n')
}
