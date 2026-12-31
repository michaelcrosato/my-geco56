// A game opened for playing by script: pilot, pictures, pointer. And the words in which its problems are told.
import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'
import { esbuild } from './bundle.mjs'
import { findPlace, line, openGame, patience, readMap } from './browser.mjs'
import { ROOT, UsageError } from './build.mjs'
import { keepUsed } from './parts.mjs'
let inside
/** What goes into the page beside the game: the engine's own hands that play (engine/play/bot.ts, also for files that were built without them), those of a person, the pilot, and those who watch. */
export const pilotCode = () => inside ??= esbuild({ entryPoints: [path.join(ROOT, 'engine/play/bot.ts')], bundle: true, write: false, format: 'iife', globalName: '__gecoBot', footer: { js: 'window.__gecoBot = __gecoBot' }, target: 'es2022', tsconfigRaw: '{}', logLevel: 'silent' }).then((r) => [r.outputFiles[0].text, ...['hands.js', 'through.js', 'pilot.js', 'watch.js', 'critic.js'].map((f) => fs.readFileSync(path.join(import.meta.dirname, f), 'utf8'))].join(';\n'))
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
      const at = findPlace(readMap(built.map, true), +m[1] - 1 - built.lineOffset, +m[2]), f = at && path.resolve(built.cwd, at[0]); if (!f || !built.mine(f)) continue
      if (f.startsWith(path.join(built.game.dir, 'tests') + path.sep)) test ??= line(f, at[1]); else if (stack === error.stack) game ??= line(f, at[1])
    }
  }
  return { script: own ?? test, game }
}

/** Opens a built game with the pilot in it. */
export async function openPlay(built, o = {}) {
  const s = await openGame(built, o), shots = [], slow = s.gpu === 'software' ? 3 : 1; s.shots = shots
  if (s.state !== 'ready') return s
  // A page that dies, mostly because the machine has no memory left, answers nobody any more.
  const lost = () => { s.dead = true; return { lines: [], crashed: true, error: { message: 'the page died: this machine ran out of memory, or the game takes more and more of it. Close other games, or run fewer things at the same time; if it dies again, look for a loop that fills a list.' } } }, died = new Promise((res) => s.page.once('crash', () => res(lost())))
  const full = s.page.viewportSize(), rolls = []; s.films = []
  await s.page.exposeFunction('__gecoFilm', async (what, t, id) => { if (what === 'shot') { if (rolls.length < 8) rolls.push({ t, png: await s.page.screenshot() }) } else { const mid = rolls.sort((a, b) => Math.abs(a.t - t / 2) - Math.abs(b.t - t / 2))[0]; if (mid) s.films.push({ id, png: mid.png, label: `cutscene, ${mid.t.toFixed(0)} of ${t.toFixed(0)} s` }); rolls.length = 0 } })
  await s.page.exposeFunction('__gecoShot', async (label) => { shots.push({ png: await s.page.screenshot(), label }) })
  // A film is cut out round somebody, always as large as they are: what leaves the screen on one side is grey there.
  const roll = []; s.rolls = []; await s.page.exposeFunction('__gecoRoll', async (at, label) => {
    if (!at) { s.rolls.push({ frames: roll.splice(0), label }); return } const { width: W, height: H } = s.page.viewportSize(), [x, y, h] = at, w = h * 0.62, x0 = Math.max(0, x - w / 2), y0 = Math.max(0, y - h / 2), x1 = Math.min(W, x + w / 2), y1 = Math.min(H, y + h / 2)
    roll.push({ label, box: [w, h, x0 - x + w / 2, y0 - y + h / 2], png: x1 - x0 < 2 || y1 - y0 < 2 ? null : await s.page.screenshot({ clip: { x: x0, y: y0, width: x1 - x0, height: y1 - y0 } }), size: [x1 - x0, y1 - y0] })
  })
  let finger; await s.page.exposeFunction('__gecoHand', async (kind, what, ...a) => {
    const { keyboard, mouse } = s.page; if (kind === 'key') return keyboard[what](a[0])
    if (kind === 'touch') return void await (finger ??= await line(s.page)).send('Input.dispatchTouchEvent', { type: what, touchPoints: a[0] })
    if (what === 'move') await mouse.move(a[0], a[1], { steps: 3 }); else if (what === 'wheel') await mouse.wheel(0, a[0]); else await mouse[what]({ button: a[0] })
  })
  await s.page.exposeFunction('__gecoPicture', async (what, x) => {
    if (what === 'size') { await s.page.setViewportSize(x ? { width: x[0], height: x[1] } : full); return }
    const file = path.join(built.game.dir, 'assets', `${x}.jpg`), { width, height } = s.page.viewportSize(); fs.mkdirSync(path.dirname(file), { recursive: true }); await sharp(await s.page.screenshot()).resize(width, height).jpeg({ quality: 84 }).toFile(file)
    return `Saved ${rel(file)}, ${width} × ${height}. Use it as image: '${x}'.`
  })
  await s.page.evaluate((x) => { window.__gecoByClock = x }, !!built.files?.some((f) => /\.[tj]sx?$/.test(f) && /\bset(Timeout|Interval)\b|\brequestAnimationFrame\b|\bfetch\(|\bnew (Worker|FileReader)\b|createImageBitmap/.test(fs.readFileSync(f, 'utf8'))))
  await s.page.evaluate(await pilotCode())
  /** Runs a script (from compile) or an expression that gives a function of t and g. Seconds of real time are limited; a game caught in an endless loop is given up. */
  let script; s.pilot = async (code, { limit = 90, arg } = {}) => {
    limit = await patience(limit * 1000) / 1000; let stop, kill, on = true; if (typeof code !== 'string') script = code; const own = typeof code !== 'string', here = (url, at) => script && url.includes(script.nr) ? places(built, script, { stack: `${script.nr}:${at.lineNumber + 1}:${at.columnNumber + 1}` }).script : ''
    const halted = new Promise((res) => {
      const looped = async (at) => { if (s.dead) return; s.dead = true /* before it is torn out of what it does */; const where = o.live ? null : await s.whereStuck(here); at = where || at; const open = s.wasOpen(); res({ lines: [], error: { message: at || where === null /* nobody can say where it was */ ? 'an endless loop: one step of the game never ended. Look for a while or for that cannot finish.' : `one step took too long, and it was the engine that worked, not your code${open && `: ${open}`}. If the machine is busy try again, or give it more time: --limit 300.`, script: at || undefined } }) }; void s.loops(() => on && !s.dead, here).then((at) => at && looped(at))
      stop = setTimeout(() => s.page.evaluate((n) => { window.__geco.halt = `it was still running after ${n} seconds of real time. Something it waits for never happens, or it asks for hours of play. Give waits an end (t.until(test, 30)), or more time: --limit 300` }, Math.round(limit)).catch(() => {}), limit * 1000)
      kill = setTimeout(looped, (limit + 8 * slow) * 1000)
    })
    const go = async () => { try { if (own) await s.page.evaluate(script.js); return await s.page.evaluate(`window.__gecoPilot(${own ? 'window.__body' : code}, ${arg === undefined ? 'undefined' : JSON.stringify(arg)})`) } catch (e) { if (s.dead) return new Promise(() => {}); if (/has been closed|target crashed/i.test(e.message)) return lost() /* the system has taken the whole browser */; if (/context was destroyed|navigat/i.test(e.message)) return { lines: [], anew: true, error: { message: 'the page was loaded anew, and the script went with the old one. Does the game call location.reload()? A new round is g.restart().' } }; throw e } }
    try { const r = await Promise.race([go(), halted, died]); if (r.error && !s.dead) Object.assign(r.error, places(built, script, r.error)); if (r.error) return r
      // A call without await fails on its own, after the script went on.
      const i = own ? s.log.findIndex((l) => l.startsWith('PAGE ERROR') && l.includes(script.nr)) : -1; if (i < 0) return r
      const stack = s.log.splice(i, 1)[0]; return { ...r, error: { message: `${stack.split('\n')[0].replace(/^PAGE ERROR (Error: )?/, '')}\nIs an await missing before it?`, ...places(built, script, { stack }) } } } finally { on = false; clearTimeout(stop); clearTimeout(kill) }
  }
  /** Problems whose place is in the script itself say so. */
  const problems = s.problems; s.problems = async () => [...await problems(), ...drawing(s.complaints)].map((p) => { const at = script && p.stack?.includes(script.nr) ? places(built, script, p) : {}; return at.script ? { ...p, text: `${p.text.split('\n  At:')[0].replace(/^PAGE ERROR /, '')}\n  At: ${at.game ? `${at.game}\n  Called at: ` : ''}${at.script}` } : p })
  /** Is there anything to see in its pictures? */ s.sees = !o.blind && (o.sees !== false || s.gpu !== 'software')
  s.shoot = async (label) => { if (!s.dead) shots.push({ png: await s.page.screenshot(), label }) }
  /** What the game has used of what is packed is written down, for ./geco build. */
  const close = s.close; s.close = async () => { if (!s.dead) keepUsed(built, await s.page.evaluate(() => [...window.__geco.g.assets.used]).catch(() => [])); return close() }
  /** Seconds of play so far, in all scenes. */
  s.played = async () => s.dead ? 0 : s.page.evaluate(() => window.__geco.played)
  return s
}
/** What the browser itself says about the drawing, in short. The rest of its console is the game's own, or the engine's, and told elsewhere. */
export function drawing(complaints) {
  const out = new Map(); for (const c of complaints) {
    const card = /^(?:WebGPU|Dawn|\[(?:Invalid )?(?:Device|Texture|TextureView|Buffer|BindGroup|RenderPipeline|ComputePipeline|ShaderModule|CommandEncoder|RenderPassEncoder|Queue))[^\n]*/.exec(c)?.[0], three = /^THREE\.\S+ [^\n]*/.exec(c)?.[0]
    const text = card ? `The graphics card refuses something: ${card.slice(0, 260)}\n  Fix: look at what you draw or paint through g.render.gpu yourself.` : three ? `three.js says: ${three.slice(0, 260)}` : ''
    if (text) out.set(text, { level: card ? 'error' : 'warn', text, count: (out.get(text)?.count ?? 0) + 1 })
  } return [...out.values()]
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
  const once = new Map(); for (const p of given) { const key = p.level + p.text.replace(/^scene "[^"]*": /, '').split('\n  At:')[0], was = once.get(key) ?? { ...p, runs: new Set() }; was.count = Math.max(was.count ?? 1, p.count ?? 1); if (p.run) was.runs.add(p.run); else was.always = true; once.set(key, was) }
  const list = [...once.values()], errors = list.filter((p) => p.level === 'error'), warns = list.filter((p) => p.level !== 'error')
  for (const p of [...errors, ...warns].slice(0, max)) console.log(`${p.level === 'error' ? 'ERROR' : 'warning'}${p.count > 1 ? ` (${p.count} times)` : ''}${p.runs.size && !p.always && p.runs.size < runs ? ` in ${[...p.runs].slice(0, 3).join('; ')}${p.runs.size > 3 ? ` and ${p.runs.size - 3} more` : ''}` : ''}: ${p.text}`)
  if (list.length > max) console.log(`… and ${list.length - max} more; the first ones usually cause the rest`)
  return errors.length
}
