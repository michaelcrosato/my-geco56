// One recorder: a process that holds the model and speaks one line after the other. The build starts as many as the machine has room for (tools/voice.mjs).
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { Speaker, RATE, script } from './speech.mjs'
import { EFFECTS, level, mouth, mp3, resample } from './sound.mjs'

const dice = (text) => { let s = 7; for (const c of text) s = Math.imul(s ^ c.charCodeAt(0), 16777619); return () => { s = s + 0x6d2b79f5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } }
/** Speaks a line: { text, id, hz, speed, as, pace, pitch } → { x, starts, dur, all, mouth }. */
export async function record(speaker, job) {
  const fx = EFFECTS[job.as], pitch = (job.pitch ?? 1) * (fx ? fx.rate(job.hz ?? 150) : 1), pace = (job.pace ?? 1) * (fx?.pace ?? 1)
  // Most voices hurry, so they are slowed down to three words a second; but a shout of a word or two is clearest as the model says it.
  const own = 1 + (job.speed - 1) * Math.min(1, Math.max(0, (job.text.length - 14) / 26)), said = await speaker.speak(script(job.text), job.id, Math.min(2, Math.max(0.45, own * pace / pitch)))
  // Played slower it is deeper, and the model speaks that much faster to make up for it.
  const x = resample(said.x, pitch), made = fx ? fx.make(x, RATE, dice(job.text)) : x, [y, late] = Array.isArray(made) ? made : [made, 0], out = level(y, RATE)
  return { x: out, kbps: fx?.kbps ?? 48, starts: said.starts.map((t) => Math.max(0, t / pitch + late - 0.07)), /* a word is read a moment before it is heard */ dur: Math.min(late + x.length / RATE - 0.03, out.length / RATE), all: out.length / RATE, mouth: '0'.repeat(Math.round(late * 20)) + mouth(x, RATE, x.length / RATE) }
}
export const encoder = (home) => import(pathToFileURL(path.join(home, 'node_modules/@breezystack/lamejs/dist/lamejs.js')).href)
const write = (file, data) => { const own = `${file}.${process.pid}`; fs.writeFileSync(own, data); fs.renameSync(own, file) }

if (process.argv[2] === '--test') { const s = await Speaker.load(process.argv[3], 2), r = await record(s, { text: 'Ready.', id: 'af_heart', speed: 1 }); process.exit(r.x.length > RATE * 0.2 ? 0 : 1) }
if (process.send) {
  let speaker, lame, cache; process.on('disconnect', () => process.exit(0))
  process.on('message', async (m) => {
    try {
      if (m.home) { cache = m.cache; lame = await encoder(m.home); speaker = await Speaker.load(m.home, m.threads, m.others); return process.send({ ready: true }) }
      const r = await record(speaker, m.job); write(path.join(cache, m.job.key + '.mp3'), mp3(r.x, RATE, r.kbps, lame)); write(path.join(cache, m.job.key + '.json'), JSON.stringify({ text: m.job.text, dur: +r.dur.toFixed(2), all: +r.all.toFixed(2), starts: r.starts.map((t) => +t.toFixed(2)), mouth: r.mouth })); process.send({ done: m.job.key, seconds: r.all })
    } catch (e) { process.send({ done: m.job?.key, error: String(e?.message ?? e).split('\n')[0] }) }
  })
}
