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
  if (!what) return `Topics (./geco docs <topic>):\n${all.map((t) => `  ${t.name.padEnd(12)} ${t.line}`).join('\n')}\n\nAlso: ./geco docs g.character   one method and all its options\n      ./geco docs Character     everything on a class\n      ./geco docs <any words>   search`
  const t = all.find((x) => x.name === what.toLowerCase()); if (t) return fs.readFileSync(path.join(dir, t.name + '.md'), 'utf8').trim()
  const a = api(), q = what.replace(/^(g|hero|e|self|player)\./, '').replace(/\(.*$/, '')
  if (a.options[what]) return `${what}: ${a.options[what].doc}\n${optionLines(a.options[what]).join('\n')}`
  const cls = a.methods.filter((m) => m.on.toLowerCase() === what.toLowerCase()); if (cls.length) return `${cls[0].on}\n${cls.map((m) => `  ${m.sig}   ${m.doc}`).join('\n')}`
  const ms = a.methods.filter((m) => m.name === q || `${m.on}.${m.name}`.toLowerCase() === what.toLowerCase())
  if (ms.length) return ms.map((m) => { const on = m.on === 'Game' ? 'g.' : m.on + '.', refs = [...m.sig.matchAll(/\b(\w+Options)\b/g)].map((x) => x[1]).filter((n, i, l) => l.indexOf(n) === i && a.options[n]); return `${on}${m.sig}\n  ${m.doc}${refs.map((r) => `\n${r}:\n${optionLines(a.options[r]).join('\n')}`).join('')}` }).join('\n\n')
  const w = what.toLowerCase().split(/\s+/), hit = (s) => w.every((x) => s.toLowerCase().includes(x)), found = [...a.methods.filter((m) => hit(`${m.on} ${m.name} ${m.doc}`)).slice(0, 14).map((m) => `  ${m.on === 'Game' ? 'g' : m.on}.${m.sig}   ${m.doc}`), ...Object.entries(a.options).flatMap(([n, o]) => Object.entries(o.props).filter(([k, p]) => hit(`${k} ${p.doc}`)).map(([k, p]) => `  ${n}.${k}   ${p.doc}`)).slice(0, 14)]
  for (const x of all) { const lines = fs.readFileSync(path.join(dir, x.name + '.md'), 'utf8').split('\n'); const i = lines.findIndex((l) => hit(l)); if (i >= 0) found.push(`  docs ${x.name}: ${lines[i].trim().slice(0, 160)}`) }
  if (!found.length) throw new UsageError(`Nothing about "${what}".`, `Topics: ${all.map((x) => x.name).join(', ')}.`)
  return found.slice(0, 30).join('\n')
}
