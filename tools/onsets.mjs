// Recordings often begin with room noise or a soft swing before the blow: g.sfx('bell') would be silent for two seconds. This measures where each one-shot
// sound really begins and writes it into the catalogue as "on" (seconds), where the engine starts it. Needs ffmpeg. node tools/onsets.mjs [--dry] [names]
import { execFile } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { promisify } from 'node:util'
import { ROOT } from './build.mjs'
const file = path.join(ROOT, 'assets/catalog/audio.json'), text = fs.readFileSync(file, 'utf8'), C = JSON.parse(text), run = promisify(execFile), RATE = 16000, STEP = 80 /* 5 ms */, dry = process.argv.includes('--dry')
/** These are meant to grow towards something at their end. */
const GROWS = /^(riser|swell|reverse|charge|build)|_(riser|swell|reverse)/
/** Seconds to leave out at the start, 0 if it begins at once. a: loudness every 5 ms. */
export function onset(a) {
  const top = Math.max(...a); if (!(top > 0)) return 0; const loud = a.findIndex((v) => v >= top * 0.1); let on = Math.max(0, loud - 3)
  // A blow: twice as loud within 80 ms, and all before it soft, on the whole hardly there. (In the hum of a railway the horn is an event, not the beginning.)
  let before = 0, sum = 0; for (let i = 0; i < a.length; i++) {
    if (i >= 16) { before = Math.max(before, a[i - 16]); sum += a[i - 16] } if (a[i] < top * 0.25) continue
    const hit = Math.max(...a.slice(i, i + 13)); if (i > 16 && a[i - 16] * 2 <= hit && before <= hit * 0.5 && sum / (i - 15) < top * 0.09) { let k = i; while (k > i - 16 && a[k - 1] > a[i] * 0.4) k--; on = Math.max(on, k - 1) } break
  }
  return on * STEP / RATE
}
async function measure(meta) {
  const { stdout } = await run('ffmpeg', ['-v', 'error', '-f', 'mp3', '-i', path.join(ROOT, 'assets', meta.f), '-ac', '1', '-ar', String(RATE), '-f', 's16le', '-'], { encoding: 'buffer', maxBuffer: 1e8 }), s = new Int16Array(stdout.buffer, stdout.byteOffset, stdout.length >> 1), a = []
  for (let i = 0; i < s.length; i += STEP) { let m = 0; for (let k = i; k < Math.min(s.length, i + STEP); k++) m = Math.max(m, Math.abs(s[k])); a.push(m) } return onset(a)
}
const only = process.argv.slice(2).filter((x) => x[0] !== '-'), list = Object.entries(C.assets).filter(([k, m]) => k.startsWith('sfx:') && !m.loop && !GROWS.test(k.slice(4)) && (!only.length || only.includes(k.slice(4)))), found = [], bad = []; let next = 0
await Promise.all(Array.from({ length: 3 }, async () => { while (next < list.length) { const [k, m] = list[next++]; let on = 0; delete m.on; try { on = +(await measure(m)).toFixed(2) } catch (e) { bad.push(`${k.slice(4)}: ${String(e.stderr ?? e).split('\n')[0].slice(0, 120)}`); continue } if (on >= 0.05 && on < m.dur * 0.9) { m.on = on; found.push([on, k.slice(4), m.dur]) } } }))
found.sort((a, b) => b[0] - a[0]); console.log(`${found.length} of ${list.length} sounds begin later than their file.`); for (const [on, n, dur] of found.slice(0, dry ? 80 : 12)) console.log(`${on.toFixed(2)} of ${dur.toFixed(2)}  ${n}`)
if (bad.length) console.log(`ffmpeg cannot read ${bad.length}: ${bad.join('; ')}`)
if (!dry) fs.writeFileSync(file, JSON.stringify(C, null, 1) + (text.endsWith('\n') ? '\n' : ''))
