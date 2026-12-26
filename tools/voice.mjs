// Recorded dialogue: finds the lines of a game that somebody with a recorded voice speaks, has the new ones spoken, and hands them to the build.
// Each recording is kept in .cache/voice under what it is made of, so only new or changed lines cost time.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { fork } from 'node:child_process'
import { esbuild } from './bundle.mjs'

const ROOT = path.resolve(import.meta.dirname, '..'), VOICE = path.join(import.meta.dirname, 'voice')
/** The command line switches on two things: fetching the recorder when it is missing (install), and saying what is going on (tell). Tests leave them off, and may record with something of their own. */
export const voices = { install: false, tell: () => {}, cache: path.join(ROOT, '.cache', 'voice'), /** (jobs, cache) → reasons why some failed */ record: undefined, /** Why new lines had better wait, if they had: () => 'the types are right' */ later: undefined }
/** Who made the voices, for the credits. */
const CREDITS = { kokoro: { name: 'Kokoro-82M, the voices', author: 'hexgrad', licence: 'Apache-2.0', url: 'https://huggingface.co/hexgrad/Kokoro-82M' } }

let shared
/** The part of the engine that names recordings, so that build and game never disagree. */
const engineSide = () => shared ??= esbuild({ entryPoints: [path.join(ROOT, 'engine', 'audio', 'lines.ts')], bundle: true, write: false, format: 'esm', logLevel: 'silent' }).then((r) => import('data:text/javascript;base64,' + Buffer.from(r.outputFiles[0].text).toString('base64')))
/** Everything a recording depends on beside the line itself. */
const recipe = () => { const h = createHash('sha1'); for (const f of ['speech.mjs', 'sound.mjs', 'model.json']) h.update(fs.readFileSync(path.join(VOICE, f))); return h.digest('hex') }

/** Records what is missing, several lines at a time. Gives the reasons why some failed. */
async function speak(jobs) {
  const { HOME, alone } = await import('./voice/install.mjs'), CACHE = voices.cache, have = (j) => fs.existsSync(path.join(CACHE, j.key + '.json')), errors = []
  await alone(CACHE, async () => {
    const todo = jobs.filter((j) => !have(j)); if (!todo.length) return; const letters = todo.reduce((a, j) => a + j.text.length, 0), cores = os.availableParallelism?.() ?? os.cpus().length, most = Math.max(1, Math.min(4, Math.floor(cores / 4), Math.floor(os.freemem() / 6e8))), crew = Math.min(most, Math.ceil(letters / 250)), threads = Math.max(1, Math.min(4, Math.floor(cores / crew))), t0 = Date.now(), guess = 2 + letters * 0.013 / crew * (4 / threads)
    voices.tell(`Recording ${todo.length} line${todo.length > 1 ? 's' : ''}${guess > 20 ? ` (about ${Math.round(guess / 10) * 10} s; each is kept, so a second try goes on from here)` : ''} …`)
    // Long lines first, so that nobody waits for the last one.
    todo.sort((a, b) => b.text.length - a.text.length); let next = 0
    await Promise.all(Array.from({ length: crew }, () => new Promise((done) => {
      const p = fork(path.join(VOICE, 'worker.mjs'), [], { stdio: ['ignore', 'ignore', 'pipe', 'ipc'], execArgv: [] }); let now, noise = ''; try { os.setPriority(p.pid, 5) } catch { /* not allowed here */ } p.stderr.on('data', (d) => { noise = (noise + d).slice(-400) })
      const more = () => { now = todo[next++]; if (now) p.send({ job: now }); else p.disconnect() }
      p.on('message', (m) => { if (m.error) errors.push(m.done ? `"${now?.text.slice(0, 50)}": ${m.error}` : m.error); if (m.error && !m.done) { now = undefined; return p.disconnect() } now = undefined; more() })
      p.on('exit', () => { if (now) errors.push(`"${now.text.slice(0, 50)}": the recorder stopped. ${noise.trim().split('\n').at(-1) ?? ''}`.trim()); done() }); p.on('error', () => done()); p.send({ home: HOME, cache: CACHE, threads, others: crew > 1 })
    })))
    if (Date.now() - t0 > 8000) voices.tell(`${todo.length - errors.length} lines recorded in ${Math.round((Date.now() - t0) / 1000)} s.`)
  }, () => voices.tell('Another build is recording; waiting for it …')); return errors
}

const at = (n) => `${path.relative(process.cwd(), n.at.file)}:${n.at.line}`, short = (t, n = 60) => t.length > n ? t.slice(0, n - 2) + ' …' : t
const few = (l) => `${l.slice(0, 4).join(', ')}${l.length > 4 ? ` and ${l.length - 4} more` : ''}`
/** What the author should know, each kind once. */
function advice(notes, S, suggest) {
  const out = [], of = (k) => notes.filter((n) => n.kind === k), made = of('made'), who = of('who'), odd = of('odd'), deep = of('deep')
  for (const n of of('voice')) out.push([`${at(n)} names a voice "${n.name}", which does not exist.`, `${suggest(n.name)}Recorded voices: ${S.VOICE_NAMES.join(', ')}.`])
  if (made.length) {
    const { who: name, spec, code } = made[0], can = /^`[^`]*`$/.test(code) && (code.match(/\$\{/g) ?? []).length < 3 ? code.slice(1, -1).replace(/\$\{[^}]*\}/g, '{1-9}').replace(/'/g, "\\'") : 'Wave {1-9}'
    out.push([`${made.length > 1 ? `${made.length} texts are` : 'A text is'} put together while running, so ${made.length > 1 ? 'they babble' : 'it babbles'} instead of being recorded: ${few(made.map((n) => `${at(n)}${n.code ? ' ' + short(n.code) : ''}${n.many ? ` (${n.many} different texts)` : ''}`))}.`, `If it can only become a few texts, list them in the cast: ${JSON.stringify(name || 'Name')}: { voice: '${spec.voice}'${spec.as ? `, as: '${spec.as}'` : ''}, lines: ['${can}'] }. Or show the text and let something fixed be heard: g.say(who, text, { spoken: 'The next wave!' }).`])
  }
  if (who.length) out.push([`It cannot be seen in the code who speaks here, so nothing is recorded: ${few(who.map((n) => `${at(n)} "${short(n.text, 40)}"`))}.`, `Name the voice there: g.say(who, '…', { voice: 'nova' }), or give the speaker by name and list the name in the cast.`])
  if (odd.length) out.push([`${few(odd.map((n) => `${at(n)} (${n.name})`))}: the voice changes while running, so the line is not recorded.`, 'Give fixed values: as, pace and pitch are part of the recording.'])
  if (deep.length) out.push([`It is too tangled to see what is said here, so some lines may not be recorded: ${few(deep.map(at))}.`, "Put the texts in a table of [who, text] rows, or list them in the cast: lines: ['…']."])
  for (const n of of('silent')) out.push([`The cast has "${n.name}", but nobody by that name, model or tag says anything.`, 'Write the name exactly as the speaker has it, or take the entry out.'])
  return out.map((x) => x.join('\n  Fix: '))
}
/**
 * The recordings a game needs. files: its source files.
 * Nothing when no recorded voice is named. Else { assets: [[key, buffer, meta, label]], warnings, about, credits, lines, seconds }.
 */
export async function recordGame(files) {
  const code = files.filter((f) => /\.(m?[jt]sx?|json)$/.test(f)).map((f) => ({ path: f, code: fs.readFileSync(f, 'utf8') }))
  if (!code.some((f) => !f.path.endsWith('.json') && /\bcast\s*[:=]|\bvoice\s*:|\.audio\??\.voice\(|\.speak\(/.test(f.code))) return null
  const S = await engineSide(), { findLines } = await import('./voice/lines.mjs'), { closest } = await import('./words.mjs'), kinds = ['man', 'woman', 'child', 'elder', 'giant', 'robot', 'ghost', 'critter', 'alien', 'blip']; let found
  try { found = findLines(code, S.VOICE_NAMES, kinds) } catch (e) { return { assets: [], warnings: [`The spoken lines could not be read from the code (${String(e?.message ?? e).split('\n')[0]}), so nobody speaks with a recorded voice.\n  Fix: keep who says what in a plain table of [who, text] rows. This is a mistake of the engine: tools/voice/lines.mjs should cope with any code.`], about: { on: true, open: true }, credits: {}, lines: 0, seconds: 0, by: {} } }
  const warnings = advice(found.notes, S, (w) => { const c = closest(w, S.VOICE_NAMES); return c.length ? `Did you mean ${c.map((x) => `"${x}"`).join(' or ')}? ` : '' }), out = { assets: [], warnings, about: { on: false, open: found.notes.length > 0 }, credits: {}, lines: 0, seconds: 0, by: {} }; if (!found.lines.length) return { ...out, about: { on: true, open: out.about.open } }
  const { state, install, MODEL } = await import('./voice/install.mjs'), sure = recipe(), jobs = new Map()
  for (const l of found.lines) {
    if (l.as !== undefined && !S.VOICE_EFFECTS.includes(l.as)) { warnings.push(`${at(l)}: "as" cannot be "${l.as}".\n  Fix: Use one of: ${S.VOICE_EFFECTS.join(', ')}.`); continue }
    if ([l.pace, l.pitch].some((n) => n !== undefined && !(typeof n === 'number' && n >= 0.4 && n <= 2.5))) continue // the game says so when it runs
    const name = S.lineName(l, l.text), v = MODEL.voices[l.voice], job = { text: l.text.trim().replace(/\s+/g, ' ').slice(0, 1500), id: v.id, hz: v.hz, speed: v.speed, as: l.as, pace: l.pace ?? 1, pitch: l.pitch ?? 1 }; jobs.set(name, { ...job, name, voice: l.voice, key: createHash('sha1').update(sure + JSON.stringify(job)).digest('hex').slice(0, 24) })
  }
  const odd = [...jobs.values()].filter((j) => (j.text.match(/[^\p{Script=Latin}\P{L}]|[ßñøåäöüœęłşžčř]/giu) ?? []).length > j.text.length * 0.04); if (odd.length) warnings.push(`The recorded voices speak English, but ${odd.length > 1 ? `${odd.length} lines are` : 'a line is'} in another language: "${short(odd[0].text)}".\n  Fix: use a babbling voice there: { voice: 'woman' }.`)
  const CACHE = voices.cache, missing = [...jobs.values()].filter((j) => !fs.existsSync(path.join(CACHE, j.key + '.json')))
  const first = missing.length ? await voices.later?.() : undefined; if (first) voices.tell(`${missing.length} new line${missing.length > 1 ? 's are' : ' is'} recorded as soon as ${first}; until then ${missing.length > 1 ? 'they babble' : 'it babbles'}.`)
  else if (missing.length) {
    let how = voices.record ? 'ready' : state(); if (how === 'missing' && voices.install) how = await install(voices.tell)
    if (how === 'ready') { const errors = await (voices.record ?? speak)(missing, CACHE), left = missing.filter((j) => !fs.existsSync(path.join(CACHE, j.key + '.json'))).length; if (left) warnings.push(`${left} line${left > 1 ? 's' : ''} could not be recorded, and only babble${left > 1 ? '' : 's'}: ${errors[0] ?? 'the recorder stopped'}.\n  Fix: build again. If it stays, change the wording, or run ./setup after deleting .tools/voice.`) }
    else if (how !== 'switched off with GECO_VOICE=off') warnings.push(`${missing.length} line${missing.length > 1 ? 's' : ''} with a recorded voice only babble${missing.length > 1 ? '' : 's'}, because the voices are not installed${how === 'missing' ? '' : `: ${how}`}.\n  Fix: run ./setup. It needs registry.npmjs.org and huggingface.co, once.`)
  }
  for (const j of jobs.values()) {
    let info, sound; try { info = JSON.parse(fs.readFileSync(path.join(CACHE, j.key + '.json'), 'utf8')); sound = fs.readFileSync(path.join(CACHE, j.key + '.mp3')) } catch { continue }
    out.assets.push([`voice:${j.name}`, sound, { t: 'mp3', b: sound.length, src: 'kokoro', dur: info.dur, all: info.all, w: S.packTimes(info.starts), m: info.mouth }, `voice ${j.voice}: "${short(j.text, 34)}"`]); out.lines++; out.seconds += info.all; out.by[j.voice] = (out.by[j.voice] ?? 0) + 1
  }
  if (out.lines) Object.assign(out, { credits: CREDITS, about: { on: out.lines === jobs.size, open: out.about.open } }); return out
}
/** One line about the voices of a game. */
export const voiceSummary = (v) => `Voices: ${v.lines} line${v.lines > 1 ? 's' : ''}, ${v.seconds < 90 ? `${Math.round(v.seconds)} s` : `${Math.floor(v.seconds / 60)}:${String(Math.round(v.seconds % 60)).padStart(2, '0')} minutes`} (${Object.entries(v.by).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, n]) => `${k} ${n}`).join(', ')}).`
