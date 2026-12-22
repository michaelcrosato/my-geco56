#!/usr/bin/env node
// Prints what an agent did, step by step, short: node eval/digest.mjs .eval/t1/engine-farm [--from 0] [--to 999] [--full]
import fs from 'node:fs'
import path from 'node:path'
const dir = process.argv[2], arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : +process.argv[i + 1] }, full = process.argv.includes('--full')
const ev = fs.readFileSync(path.join(dir, 'stream.jsonl'), 'utf8').split('\n').filter(Boolean).flatMap((l) => { try { return [JSON.parse(l)] } catch { return [] } })
let n = 0, out = 0; const cut = (s, k) => { s = String(s).replace(/\s+/g, ' ').trim(); return s.length > k ? s.slice(0, k) + '…' : s }, seen = new Set()
for (const e of ev) {
  if (e.type === 'assistant') {
    const u = e.message.usage; if (u && !seen.has(e.message.id)) { seen.add(e.message.id); out += u.output_tokens ?? 0 }
    for (const c of e.message.content ?? []) { n++; if (n < arg('from', 0) || n > arg('to', 1e9)) continue
      if (c.type === 'text' && c.text.trim()) console.log(`${n} SAYS ${cut(c.text, full ? 2000 : 220)}`)
      if (c.type === 'tool_use') console.log(`${n} ${c.name} ${cut(c.input.command ?? c.input.file_path ?? JSON.stringify(c.input), full ? 1500 : 230)}${c.input.content ? ` [${c.input.content.length} chars]` : c.input.new_string ? ` [${c.input.old_string?.length}→${c.input.new_string.length}]` : ''}`) } }
  else if (e.type === 'user') for (const c of e.message.content ?? []) if (c.type === 'tool_result') { if (n < arg('from', 0) || n > arg('to', 1e9)) continue; const t = Array.isArray(c.content) ? c.content.map((x) => x.type === 'text' ? x.text : `<${x.type}>`).join(' ') : String(c.content); const bad = t.split('\n').filter((l) => /error|fail|warn|Fix:|NOT READY|cannot|Cannot/i.test(l)).slice(0, full ? 20 : 4); console.log(`      → ${t.length} chars${c.is_error ? ' ERROR' : ''}${bad.length ? ' | ' + bad.map((l) => cut(l, 200)).join(' | ') : ''}`) }
}
console.log(`${n} steps, ${out} output tokens (streamed so far)`)
