// For a while only: a recorded run, every value of it, to find where two machines differ.
import fs from 'node:fs'
import { run, written } from '../tests/motion-runs.mjs'
const out = process.argv[2] ?? 'out', name = process.argv[3] ?? 'seats'; fs.mkdirSync(out, { recursive: true }); const old = written()[name], from = (a, b) => a.findIndex((x, i) => x !== b[i])
for (const k of [1, 2]) { const r = await run(name, { full: true }), i = from(r.look, old.look); console.log(`${name} ${k}: look differs from row ${i}, face ${from(r.face, old.face)}, rules ${from(r.rules, old.rules)}`); fs.writeFileSync(`${out}/${name}-${k}.json`, JSON.stringify(r.trace.slice(Math.max(0, 440)).slice(0, 60).map((t) => t.look))) }
process.exit(0)
