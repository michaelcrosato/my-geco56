// A game opened for playing by script: pilot, pictures, pointer. And the words in which its problems are told.
import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'
import { build as esbuild } from 'esbuild'
import { findPlace, openGame, readMap } from './browser.mjs'
import { UsageError } from './build.mjs'
const pilot = ['pilot.js', 'watch.js'].map((f) => fs.readFileSync(path.join(import.meta.dirname, f), 'utf8')).join(';\n')
const rel = (f) => path.relative(process.cwd(), f) || '.'

/** Makes a script (the inside of an async function with t and g) ready to run. name is what errors call it. */
export async function compile(src, name) {
  const nr = `geco-script-${++compile.count}.js`
  try {
    const out = await esbuild({ stdin: { contents: `async function body(t, g) {\n${src}\n}`, loader: 'ts', sourcefile: name }, outfile: 's.js', sourcemap: 'external', write: false, logLevel: 'silent' }), text = (end) => out.outputFiles.find((f) => f.path.endsWith(end)).text
    return { name, src: src.split('\n'), nr, js: `(() => { ${text('.js')}\nwindow.__body = body })()\n//# sourceURL=${nr}`, map: readMap(text('.map')) }
  } catch (e) { const x = e.errors?.[0], at = (x?.location?.line ?? 2) - 1; throw new UsageError(`${name} does not parse: ${x?.text ?? e.message} (line ${at}: ${(src.split('\n')[at - 1] ?? '').trim().slice(0, 140)})`, 'Correct it. It is the inside of an async function with t and g.') }
}
compile.count = 0

/** Where an error happened: { script: 'a.js:12  await t.goTo("x")', game: 'main.ts:42  hero.fly()' }. Either may be missing. */
function places(built, script, error) {
  const line = (f, n) => { try { return `${rel(f)}:${n}  ${fs.readFileSync(f, 'utf8').split('\n')[n - 1].trim().slice(0, 140)}` } catch { return `${rel(f)}:${n}` } }
  let own, game, test
  for (const stack of [error.stack, error.at]) for (const l of String(stack ?? '').split('\n')) {
    const m = /:(\d+):(\d+)\)?$/.exec(l); if (!m) continue
    if (script && l.includes(script.nr)) { const at = findPlace(script.map, +m[1] - 1, +m[2]); if (at && !own) { const n = at[1] - 1; own = `${script.name}:${n}  ${(script.src[n - 1] ?? '').trim().slice(0, 140)}` } }
    else if (/\.html[^:\s]*:\d+:\d+\)?$/.test(l) && built.map) {
      const at = findPlace(readMap(built.map, true), +m[1] - 1 - built.lineOffset, +m[2]), f = at && path.resolve(built.cwd, at[0]); if (!f?.startsWith(built.game.dir)) continue
      if (f.startsWith(path.join(built.game.dir, 'tests') + path.sep)) test ??= line(f, at[1]); else if (stack === error.stack) game ??= line(f, at[1])
    }
  }
  return { script: own ?? test, game }
}

/** Opens a built game with the pilot in it. */
export async function openPlay(built, o = {}) {
  const s = await openGame(built, o), shots = [], slow = s.gpu === 'software' ? 3 : 1; s.shots = shots
  if (s.state !== 'ready') return s
  const full = s.page.viewportSize(), rolls = []; s.films = []
  await s.page.exposeFunction('__gecoFilm', async (what, t, id) => { if (what === 'shot') { if (rolls.length < 8) rolls.push({ t, png: await s.page.screenshot() }) } else { const mid = rolls.sort((a, b) => Math.abs(a.t - t / 2) - Math.abs(b.t - t / 2))[0]; if (mid) s.films.push({ id, png: mid.png, label: `cutscene, ${mid.t.toFixed(0)} of ${t.toFixed(0)} s` }); rolls.length = 0 } })
  await s.page.exposeFunction('__gecoShot', async (label) => { shots.push({ png: await s.page.screenshot(), label }) })
  await s.page.exposeFunction('__gecoPointer', async (kind, x0, y0, x1, y1) => {
    const v = s.page.viewportSize(), m = s.page.mouse
    if (kind === 'tap') { if (o.device && o.device !== 'desktop' && o.device !== 'tv') await s.page.touchscreen.tap(x0 * v.width, y0 * v.height); else await m.click(x0 * v.width, y0 * v.height) }
    else { await m.move(x0 * v.width, y0 * v.height); await m.down(); for (let i = 1; i <= 8; i++) { await m.move((x0 + (x1 - x0) * i / 8) * v.width, (y0 + (y1 - y0) * i / 8) * v.height); await s.page.evaluate(() => window.__geco.tick(2)) } await m.up() }
  })
  await s.page.exposeFunction('__gecoPicture', async (what, x) => {
    if (what === 'size') { await s.page.setViewportSize(x ? { width: x[0], height: x[1] } : full); return }
    const file = path.join(built.game.dir, 'assets', `${x}.jpg`), { width, height } = s.page.viewportSize(); fs.mkdirSync(path.dirname(file), { recursive: true }); await sharp(await s.page.screenshot()).resize(width, height).jpeg({ quality: 84 }).toFile(file)
    return `Saved ${rel(file)}, ${width} × ${height}. Use it as image: '${x}'.`
  })
  await s.page.evaluate(pilot)
  /** Runs a script (from compile) or an expression that gives a function of t and g. Seconds of real time are limited; a game caught in an endless loop is given up. */
  let script; s.pilot = async (code, { limit = 90, arg } = {}) => {
    limit *= slow; let stop, kill; if (typeof code !== 'string') script = code; const own = typeof code !== 'string'
    const halted = new Promise((res) => {
      stop = setTimeout(() => s.page.evaluate((n) => { window.__geco.halt = `it was still running after ${n} seconds of real time. Something it waits for never happens, or it asks for hours of play. Give waits an end (t.until(test, 30)), or more time: --limit 300` }, limit).catch(() => {}), limit * 1000)
      kill = setTimeout(async () => { s.dead = true; const at = await s.whereStuck((url, at) => script && url.includes(script.nr) ? places(built, script, { stack: `${script.nr}:${at.lineNumber + 1}:${at.columnNumber + 1}` }).script : ''); res({ lines: [], error: { message: 'an endless loop: one step of the game never ended. Look for a while or for that cannot finish.', script: at || undefined } }) }, (limit + 8 * slow) * 1000)
    })
    const go = async () => { if (own) await s.page.evaluate(script.js); return s.page.evaluate(`window.__gecoPilot(${own ? 'window.__body' : code}, ${arg === undefined ? 'undefined' : JSON.stringify(arg)})`) }
    try { const r = await Promise.race([go(), halted]); if (r.error && !s.dead) Object.assign(r.error, places(built, script, r.error)); if (r.error) return r
      // A call without await fails on its own, after the script went on.
      const i = own ? s.log.findIndex((l) => l.startsWith('PAGE ERROR') && l.includes(script.nr)) : -1; if (i < 0) return r
      const stack = s.log.splice(i, 1)[0]; return { ...r, error: { message: `${stack.split('\n')[0].replace(/^PAGE ERROR (Error: )?/, '')}\nIs an await missing before it?`, ...places(built, script, { stack }) } } } finally { clearTimeout(stop); clearTimeout(kill) }
  }
  /** Problems whose place is in the script itself say so. */
  const problems = s.problems; s.problems = async () => [...await problems(), ...drawing(s.complaints)].map((p) => { const at = script && p.stack?.includes(script.nr) ? places(built, script, p) : {}; return at.script ? { ...p, text: `${p.text.split('\n  At:')[0].replace(/^PAGE ERROR /, '')}\n  At: ${at.game ? `${at.game}\n  Called at: ` : ''}${at.script}` } : p })
  s.shoot = async (label) => { if (!s.dead) shots.push({ png: await s.page.screenshot(), label }) }
  /** Seconds of play so far, in all scenes. */
  s.played = async () => s.dead ? 0 : s.page.evaluate(() => window.__geco.played)
  return s
}
/** What the browser itself says about the drawing, in short: shaders that do not translate, draws that are not allowed. The rest of its console is the game's own and told elsewhere. */
export function drawing(complaints) {
  const out = new Map(); for (const c of complaints) {
    const shader = /Shader Error/.test(c), name = /Material Name: *(\S.*)/.exec(c)?.[1], type = /Material Type: *(\S.*)/.exec(c)?.[1], what = /^ERROR: \d+:\d+: *(.*)$/m.exec(c)?.[1], line = /^> *\d+: *(.*)$/m.exec(c)?.[1], gl = /GL_INVALID_\w+:?[^\n]*|WebGL: INVALID_\w+:?[^\n]*/.exec(c)?.[0], three = /^THREE\.\S+ [^\n]*/.exec(c)?.[0]
    const text = shader ? `A shader does not translate, so what wears it is not drawn: ${name ? `material "${name}"` : 'a material without a name'}${type ? ` (${type})` : ''}. ${what ?? ''}${line ? `\n  In its line: ${line.slice(0, 160)}` : ''}\n  Fix: if the shader is yours, correct that line. If not, draw this thing with g.mat(…) or a library material.` : gl ? `The graphics card refuses a draw: ${gl.replace(/\[\.WebGL[^\]]*\]\s*/g, '').slice(0, 200)}\n  Fix: look at what you draw with three.js yourself: attributes of different lengths, a texture that is drawn into and read at the same time.` : three ? `three.js says: ${three.slice(0, 260)}` : ''
    if (text) out.set(text, { level: shader || gl ? 'error' : 'warn', text, count: (out.get(text)?.count ?? 0) + 1 })
  }
  // A shader that is missing makes every draw with it fail as well: that says nothing new.
  const l = [...out.values()]; return l.some((x) => x.text.startsWith('A shader')) ? l.filter((x) => !/program not valid|no valid shader program/i.test(x.text)) : l
}
/** The lines that tell why a script stopped. */
export const stopped = (e) => [`stopped at ${e.script ?? 'an unknown line'}`, ...e.message.split('\n').map((l) => '  ' + l), ...(e.game ? [`  In the game: ${e.game}`] : [])]

/** What a script and the game wrote, without endless repetition. */
export function lines(r, s, max = 60) {
  const out = []; for (const l of [...r.lines, ...s.log.filter((x) => !x.startsWith('PAGE ERROR'))]) { const was = out.at(-1); if (was?.l === l) was.n++; else out.push({ l, n: 1 }) }
  return [...out.slice(0, max).map(({ l, n }) => n > 1 ? `${l}   (${n} times)` : l), ...(out.length > max ? [`… and ${out.length - max} more lines; log less, or only what changed`] : [])]
}
/** Prints problems, errors first, each with its place in the game's code. runs: how many there were; a problem names the runs that had it (p.run) if not all did. */
export function printProblems(given, max = 8, runs = 1) {
  // The same mistake turns up on every device and in every scene: say it once.
  const once = new Map(); for (const p of given) { const key = p.level + p.text.replace(/^scene "[^"]*": /, '').split('\n  At:')[0], was = once.get(key) ?? { ...p, runs: new Set() }; was.count = Math.max(was.count ?? 1, p.count ?? 1); if (p.run) was.runs.add(p.run); once.set(key, was) }
  const list = [...once.values()], errors = list.filter((p) => p.level === 'error'), warns = list.filter((p) => p.level !== 'error')
  for (const p of [...errors, ...warns].slice(0, max)) console.log(`${p.level === 'error' ? 'ERROR' : 'warning'}${p.count > 1 ? ` (${p.count} times)` : ''}${p.runs.size && p.runs.size < runs ? ` in ${[...p.runs].slice(0, 3).join('; ')}${p.runs.size > 3 ? ` and ${p.runs.size - 3} more` : ''}` : ''}: ${p.text}`)
  if (list.length > max) console.log(`… and ${list.length - max} more; the first ones usually cause the rest`)
  return errors.length
}
