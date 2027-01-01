// ./geco net <game>: plays a game online with itself. Several copies in real browser pages, with a slow and lossy network between
// them, other screen sizes, picture qualities and frame rates, someone who leaves, someone who comes late, and a host who goes.
// All copies must stay exactly the same; if not, it says what differed first and why.
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { buildGame, findGame, UsageError, ROOT } from './build.mjs'
import { browser, closeBrowser, mapStack, newWindow, patience, roomy, unseen } from './browser.mjs'

const PAGES = [ // Machines that differ in everything the rules must not depend on.
  { name: 'Ann', size: [960, 540], quality: 'high', fps: 60 }, { name: 'Bob', size: [390, 844], quality: 'low', fps: 30, hand: 'touch' }, { name: 'Cy', size: [1280, 720], quality: 'medium', fps: 47, hand: 'gamepad' }, { name: 'Dee', size: [640, 360], quality: 'low', fps: 60 },
  { name: 'Eve', size: [800, 600], quality: 'medium', fps: 24 }, { name: 'Fay', size: [844, 390], quality: 'low', fps: 60, hand: 'touch' }, { name: 'Gus', size: [500, 500], quality: 'low', fps: 40 }, { name: 'Hal', size: [1024, 576], quality: 'high', fps: 60 },
]
/** What to do about each thing the page script notices. */
const FIXES = [
  [/^(Date|new Date|performance)/, 'Use g.time, the seconds since the scene began.'], [/^(setTimeout|setInterval)/, 'Use g.after, g.every or g.wait: they run in game time.'], [/^(requestAnimationFrame|fetch)/, 'Rules can only wait for g.wait, g.until and g.tween.'],
  [/^g\.(player|input) /, 'That is a different person on every machine. Go through g.players and use each p.input and p.entity.'], [/^camera\./, 'Every machine has its own camera. Use p.input.dir, or p.input.yaw and p.input.pitch.'], [/^(inner|devicePixel|g\.render\.(width|height))/, 'Screens differ. Use it for the picture only.'],
  [/^g\.render\.quality/, 'Devices differ. Use it for the picture only: nothing solid, and nothing that is counted, may depend on it.'], [/^player\.device/, 'The others play with something else. Use it for hints and the interface only.'],
  [/dice/, 'In drawing code use Math.random(), which has its own source.'], [/outside a step/, 'Change the game only in g.update, an entity\'s update, timers and events. A click in your own HTML goes through g.net.send(…).'],
]
/** The game's variables outside its scenes that change while it is played: they still have their value in the next round, but not on the machine of someone who joins later. */
async function leftovers(dir) {
  const { translate } = await import('./bundle.mjs'), list = { let: [], const: [] }
  for (const f of fs.readdirSync(dir, { recursive: true }).map((f) => f.split(path.sep).join('/'))) {
    if (!/(?<!\.d)\.ts$/.test(f) || /(^|\/)(dist|tests|node_modules)\//.test(f)) continue
    const src = fs.readFileSync(path.join(dir, f), 'utf8').split('\n'), js = (await translate(src.join('\n'), { loader: 'ts', format: 'esm', target: 'esnext' })).code // now everything outside of functions begins at the edge
    for (const m of js.matchAll(/^(?:export )?(let|var|const) /gm)) {
      const names = []; let depth = 0, from = m.index + m[0].length, quote = ''
      for (let i = from; i < js.length; i++) { const c = js[i]; if (quote) { if (c === '\\') i++; else if (c === quote) quote = ''; continue } if (/["'`]/.test(c)) quote = c; else if (/[([{]/.test(c)) depth++; else if (/[)\]}]/.test(c)) depth--; else if (!depth && (c === ',' || c === ';')) { names.push(js.slice(from, i)); from = i + 1; if (c === ';') break } }
      for (const n of names) {
        const [, id, value = ''] = /^\s*([\w$]+)\s*(?:=\s*([^]*))?$/.exec(n) ?? []; if (!id) continue; const me = `(?<![\\w$.])${id.replace(/\$/g, '\\$')}`, box = m[1] === 'const'
        if (box && !/^(\[|\{|new (Map|Set|Array)\b)/.test(value)) continue
        const change = new RegExp(box ? `${me}(\\.(push|pop|shift|unshift|splice|set|add|delete|clear)\\(|(\\[[^\\]]*\\]|\\.\\w+)\\s*(\\+\\+|--|[-+*/]?=(?!=)))` : `${me}\\s*(\\+\\+|--|(\\*\\*|\\?\\?|\\|\\||&&|[-+*/%&|^])?=(?![=>]))|(\\+\\+|--)${id.replace(/\$/g, '\\$')}\\b`, 'g')
        if (![...js.matchAll(change)].some((c) => js[c.index - 1] !== '\n' && !(c.index >= m.index && c.index < m.index + m[0].length + names.join().length))) continue
        const line = src.findIndex((l) => new RegExp(`(^|[;}]\\s*|export\\s+)(let|var|const)\\b.*${me}\\b`).test(l)); list[box ? 'const' : 'let'].push(`${m[1]} ${id}, at ${path.relative(process.cwd(), path.join(dir, f))}:${line + 1}`)
      }
    }
  }
  return list.let.length ? list.let : list.const
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), sec = (ms) => `${(ms / 1000).toFixed(1)} s`, short = (v) => typeof v === 'number' ? String(+v.toPrecision(12)) : v === undefined ? 'missing' : JSON.stringify(v)

export async function net(name, flags = {}) {
  const game = typeof name === 'string' || !name ? findGame(name) : name, number = (k, d, lo, hi) => { const v = flags[k] === undefined ? d : Number(flags[k]); if (!(v >= lo && v <= hi)) throw new UsageError(`--${k} ${flags[k]} is not possible.`, `Use a number from ${lo} to ${hi}.`); return v }
  const wanted = number('players', 3, 1, 8), seconds = number('seconds', 40, 5, 3600), sim = { ping: number('ping', 80, 0, 5000), jitter: number('jitter', 20, 0, 2000), loss: number('loss', 2, 0, 90) }
  const built = await buildGame(game); for (const w of built.warnings) console.log('warning:', w)
  const b = await browser(), ctx = await roomy(b, wanted, built.file), pages = [], script = fs.readFileSync(path.join(ROOT, 'tools', 'net-page.js'), 'utf8'), where = flags.public ? ['public'] : flags.relay ? [String(flags.relay)] : ['tabs']
  let made = 0; const open = async () => {
    const nr = made++, o = PAGES[nr % PAGES.length], p = await newWindow(ctx), log = []; await p.setViewportSize({ width: o.size[0], height: o.size[1] }); p.on('pageerror', (e) => log.push({ level: 'error', text: e.message, stack: e.stack })); await unseen(p)
    await p.addInitScript(([t, fps]) => {
      window.__GECO_TOOL = t; const raf = requestAnimationFrame.bind(window); if (fps >= 60) return
      let left = 0, last = 0; const due = []; window.requestAnimationFrame = (f) => due.push(f) // draws less often, and not evenly
      const beat = (now) => { left += now - last; last = now; if (left >= 1000 / fps) { left = Math.min(left - 1000 / fps, 30); for (const f of due.splice(0)) f(now) } raf(beat) }; raf(beat)
    }, [{ quality: o.quality, mute: true, net: { where, sim, keep: true } }, o.fps])
    await p.addInitScript({ content: script }); await p.goto(pathToFileURL(built.file).href, { waitUntil: 'commit' })
    const ok = await p.waitForFunction(() => window.__geco && (window.__geco.ready || window.__geco.failed) ? (window.__geco.failed ? 'failed' : 'ready') : 0, null, { timeout: await patience(60000) }).then((h) => h.jsonValue(), () => 'no start')
    const x = pages[nr] = { ...o, p, log, open: true, status: () => p.evaluate(() => window.__geco_net.status()) }
    if (ok !== 'ready') { const r = await problems([x]); throw new UsageError(`The game does not start.\n${r.join('\n') || log.map((l) => l.text).join('\n')}`, `See ./geco check ${game.name}`) }
    await p.evaluate(([n, seed, hand]) => { window.__geco_net.install(); window.__geco.g.net.name = n; window.__geco_net.drive(seed, hand) }, [o.name, nr * 7919 + 7932, o.hand]); return x
  }
  const problems = async (list) => { const out = new Set(); for (const x of list) { const r = x.open ? await x.p.evaluate(() => (window.__geco?.reports ?? []).map((k) => ({ ...k }))).catch(() => []) : []; for (const e of [...r, ...x.log]) out.add(`${e.level}: ${mapStack(built, e)}`) } return [...out] }
  const alive = () => pages.filter((x) => x.open), until = async (x, test, ms, arg) => { const t = Date.now(); while (Date.now() - t < ms) { const s = await x.status(); if (test(s, arg)) return s; await wait(60) } return null }
  const cell = (s) => s.padEnd(15), line = (k, v) => console.log('  ' + cell(k) + v)
  let failed = false
  try {
    // ---- everyone in ----
    const ann = await open(), info = await ann.p.evaluate(() => { const p = window.__geco.g.config.players; return { enabled: window.__geco.g.net.enabled, max: typeof p === 'object' ? p.max ?? 1 : p ?? 1, bots: typeof p === 'object' && !!p.bots, title: !!window.__geco.g.builtin.title } })
    if (!info.enabled) throw new UsageError(`${game.name} is not set up for online play.`, 'Add it: game({ players: { max: 4, online: true }, … }), and give every one of g.players something to control.')
    const n = Math.min(wanted, info.max), code = await ann.p.evaluate(() => window.__geco.g.net.create()); if (!code) throw new UsageError('No room could be opened.', where[0] === 'public' ? 'Check that this computer is online.' : 'Tell the engine\'s authors.')
    await Promise.all(Array.from({ length: n - 1 }, () => open())); const t0 = Date.now(), joined = await Promise.all(pages.slice(1).map((x) => x.p.evaluate((c) => window.__geco.g.net.join(c), code))); if (joined.some((j) => !j)) throw new Error(`Not everyone could join: ${(await pages[joined.indexOf(false) + 1].status()).why}`)
    console.log(`${game.name}: ${n} of ${info.max} players, ${sim.ping} ms there and back, ${sim.jitter} ms jitter, ${sim.loss}% lost, ${seconds} s${n > 1 ? `; joined in ${sec(Date.now() - t0)}` : ''}`)
    await ann.p.evaluate((scene) => window.__geco.g.net.start(scene, {}), flags.scene ?? 'play'); const start = Date.now(), at = (f) => start + seconds * 1000 * f
    let steps = 0, checks = 0, machines = n, feel = [], sent = []
    const watch = async (to) => {
      const from = await Promise.all(alive().map((x) => x.status())), t = Date.now(); to = Math.max(to, t + 1500)
      while (Date.now() < to) {
        await wait(Math.min(500, Math.max(20, to - Date.now()))); const now = await Promise.all(alive().map((x) => x.status()))
        if (now.some((s) => s.differ)) return false; if (now.some((s) => s.status === 'off')) throw new Error(`${alive()[now.findIndex((s) => s.status === 'off')].name} was thrown out: ${now.find((s) => s.status === 'off').why}`)
        steps = Math.max(steps, ...now.map((s) => s.step)); checks = Math.max(checks, Math.floor(steps / 60))
      }
      const end = await Promise.all(alive().map((x) => x.status())), s = (Date.now() - t) / 1000; if (s < 2) return true
      end.forEach((e, i) => { const f = from[i]; if (!f || f.name !== e.name) return; if (e.delay) feel.push(e.delay); if (e.sent > f.sent) sent.push([e.host, (e.sent - f.sent) / s / Math.max(1, e.lines) / 1024]) }); return true
    }
    /** Compares what all machines wrote down about every step, which is more than the game itself compares: the first that differs, and where. */
    const compare = async () => {
      const s = await Promise.all(alive().map((x) => x.status())), host = alive()[Math.max(0, s.findIndex((x) => x.host))], hd = await host.p.evaluate(() => window.__geco_net.digest()), sums = new Map(hd.sums); let first
      for (const x of alive()) { if (x === host) continue; const d = await x.p.evaluate(() => window.__geco_net.digest()); if (d.scene !== hd.scene || d.term !== hd.term) continue; for (const [k, v] of d.sums) if (sums.has(k) && sums.get(k) !== v) { if (!first || k < first.step) first = { step: k, x }; break } }
      return { host, hd, first }
    }
    /** A host that is silent for seconds is replaced, and plays the scene again to get back in: before that there is nothing to compare. */
    let led = 'Ann'; const together = async () => {
      const t = Date.now(), most = await patience(40000); for (;;) {
        const l = await Promise.all(alive().map((x) => x.status())), i = l.findIndex((s) => s.host), out = alive().filter((_, k) => l[k].term !== l[i]?.term || l[k].back || l[k].status === 'lost')
        if (i >= 0 && !out.length && l.filter((s) => s.host).length === 1) { const now = alive()[i].name; if (now !== led && alive().some((x) => x.name === led) /* and has not simply left */) line('new host', `${led}'s machine stood still for seconds, so ${now}'s led on, and ${led}'s has played the scene again to get back in`); led = now; return true }
        if (Date.now() - t > most) { line('apart', `${out.map((x) => x.name).join(' and ') || 'somebody'} did not find back to the others in ${sec(most)}`); return false } await wait(100)
      }
    }
    const same = async (f) => { if (await watch(at(f)) && await together() && !(await compare()).first) return true; failed = true; return false }
    let late, rest = []
    /** The first difference, found by comparing what two machines wrote down. */
    const explain = async () => {
      let found = await compare(); for (let i = 0; i < 16 && !found.first; i++) { await wait(250); found = await compare() } /* a slow machine may still be in the scene before */ const { host, hd, first } = found; console.log('')
      if (!first && !(await Promise.all(alive().map((x) => x.status()))).some((s) => s.differ)) { console.log('No machine differed from another: what failed is said above. A computer that is busy with other things is one reason: try again when it is not.'); rest.push('slow'); return }
      if (!first) { const l = await Promise.all(alive().map((x) => x.status())), i = l.findIndex((s) => s.differ); console.log(`OUT OF STEP${i < 0 ? '' : ` on step ${l[i].differ.step}, as ${alive()[i].name}'s machine noticed`}, but whoever differed has played the scene again since, and all that can be compared now is the same. Try again with fewer --seconds.`); return }
      const [a, c] = await Promise.all([host, first.x].map((x) => x.p.evaluate((k) => window.__geco_net.step(k), first.step))), fields = await host.p.evaluate(() => window.__geco_net.fields), began = first.step < hd.scene
      console.log(`OUT OF STEP: ${host.name}'s machine and ${first.x.name}'s differ ${began ? 'as soon as the scene is built' : `from step ${first.step - hd.scene + 1}, ${((first.step - hd.scene + 1) / 60).toFixed(2)} s into the scene`}.`)
      const rows = [], bm = new Map((c?.ents ?? []).map((e) => [e[0], e])), am = new Map((a?.ents ?? []).map((e) => [e[0], e]))
      for (const [id, label, now] of a?.ents ?? []) { const o = bm.get(id); if (!o) rows.push([label, 'changed only here', '', 'unchanged']); else if (!now !== !o[2]) rows.push([label, 'exists', now ? 'yes' : 'no', o[2] ? 'yes' : 'no']); else if (now) { if (label !== o[1]) rows.push([`#${id}`, 'is', label, o[1]]); now.forEach((v, i) => { if (!Object.is(v, o[2][i]) && !(v === 0 && o[2][i] === 0)) rows.push([label, fields[i], short(v), short(o[2][i])]) }) } }
      for (const [id, label] of c?.ents ?? []) if (!am.has(id)) rows.push([label, 'changed only there', 'unchanged', ''])
      const as = new Map(a?.state), cs = new Map(c?.state); for (const k of new Set([...as.keys(), ...cs.keys()])) if (!Object.is(as.get(k), cs.get(k))) rows.push([k, '', as.has(k) ? short(as.get(k)) : 'unchanged', cs.has(k) ? short(cs.get(k)) : 'unchanged'])
      const p = a?.solids ?? [], q = c?.solids ?? []; if (p.length !== q.length) rows.push(['number of solid shapes', '', p.length, q.length]); else p.forEach((x, i) => { if (x[2] !== q[i][2]) rows.push([`${x[0]} ${x[1]}`, 'solid shape', 'differs']) })
      if (a?.rng !== c?.rng) rows.push(['the dice (g.rng)', 'position', 'differs'])
      const dice = rows.length === 1 && a?.rng !== c?.rng, looks = (await Promise.all([host, first.x].map((x) => x.p.evaluate(() => [...window.__geco_net.suspects.values()]).catch(() => [])))).flat().find((s) => /quality|innerWidth|devicePixelRatio|width|height/.test(JSON.stringify(s)))
      for (const r of rows.slice(0, 7)) console.log(`  ${r[0]}  ${r[1]}  ${r[2]}${r.length > 3 ? ` | ${r[3]}` : ''}`); if (rows.length > 7) console.log(`  and ${rows.length - 7} more`)
      if (dice) console.log(`\nOne machine asked for more random numbers than the other: a loop or a condition around g.rng, g.range, g.pick or Math.random depends on ${looks ? 'the picture quality or the screen (the place is named below)' : 'something only that machine has: its picture quality, its screen, its save'}.\n    Fix: draw the same numbers on every machine and leave things out only when you place them.`)
      if (rows.some((r) => /solid shape/.test(r[0] + r[1]))) console.log('\nWhat is solid must be the same on every machine. It cannot depend on the picture quality, the size of the screen, or on what has been loaded so far.')
      // Machines have different pasts: somebody joins later, and behind the title the game may have played by itself for a while.
      rest = await leftovers(game.dir); if (rest.length) console.log(`\n${late && (host === late || first.x === late) ? `${late.name}'s machine built the scene for the first time, the others had played a round before. So first of all` : 'The machines had not run for equally long before this scene, so also'} look at what outlives a round:\n${rest.slice(0, 5).map((l) => `  ${l}`).join('\n')}\n    Fix: set it at the top of play(), or keep it in g.state, which starts empty with every scene.`)
      return began
    }
    const why = async (always, began = false) => {
      const found = new Map(); for (const x of pages) for (const s of x.found ?? (x.open ? await x.p.evaluate(() => [...window.__geco_net.suspects.values()]).catch(() => []) : [])) { 
        // Changing the game outside a step is the fault of the game even if it goes through the engine; what the engine looks at by itself is not.
        const where = (stack) => /\n {2}At: (.*)/.exec(mapStack(built, { text: '', stack }))?.[1] ?? '', mine = (at) => !!at && !/^(engine|node_modules)\//.test(at), first = where(s.stack.split('\n')[0]), own = mine(where(s.stack)) && (/outside a step/.test(s.kind) || mine(first)), at = own || !first ? where(s.stack) : first, k = s.kind + at
        if (!found.has(k)) found.set(k, { ...s, at, own }) }
      const all = [...found.values()].filter((s) => !/^engine\/(net|audio)\/|^engine\/core\/save/.test(s.at) && (!s.soft || began || !/^(g|camera)\./.test(s.kind))), mine = !!rest.length || all.some((o) => o.own), list = all.filter((s) => (s.own || always && !mine || flags.engine) && (always || !s.soft) && !(!s.at && all.some((o) => o.own && s.kind.split(' of ')[1] === o.kind.split(' of ')[1]))).sort((p, q) => p.soft - q.soft || q.own - p.own || p.step - q.step); if (!list.length) return false
      console.log(always ? mine ? '\nSeen while it ran, most likely first:' : '\nNothing suspicious in the code of the game. In the engine:' : '\nThe game stayed the same here, but this may differ between real devices:')
      for (const s of list.slice(0, flags.engine ? 40 : 6)) { const fix = FIXES.find(([r]) => r.test(s.kind)); console.log(`  ${s.kind}${s.at ? `, at ${s.at}` : ''}${fix ? `\n    Fix: ${fix[1]}` : ''}`) } return list.some((s) => (s.own || always) && (!s.soft || began))
    }
    const close = async (x) => { x.found = await x.p.evaluate(() => [...window.__geco_net.suspects.values()]).catch(() => []); x.open = false; await x.p.close({ runBeforeUnload: false }) }
    let good = await same(n > 1 ? 0.22 : 0.3)
    // ---- starting again keeps nothing but g.session and player.data; whoever joins after this shows whether that is true ----
    if (good) { const s0 = await ann.status(); await ann.p.evaluate(() => window.__geco.g.restart(0.1)); const s = await until(ann, (s) => s.scene > s0.scene, await patience(20000)); line('restart', s ? 'everyone started again together' : 'the scene did not start again'); good = await same(0.34) }
    if (good && n > 2) { const x = pages[n - 1], i = (await ann.status()).players.findIndex((p) => p.name === x.name); await until(x, (s) => s.step - s.scene > 150, await patience(20000)) /* whoever goes while a scene is new is waited for much longer */; await close(x); const s = await until(ann, (s) => i < 0 || s.players[i]?.bot, await patience(30000)); line('leaver', s ? s.players[i]?.still ? `${x.name}'s character just stands there from now on: nobody plays it\n    Fix: give everyone a p.think for when they leave, or write g.on('leave', (p) => g.bot(p, 'fighter')).` : `the computer took over ${x.name}'s place` : `${x.name}'s place was not taken over`); if (!s) failed = true; good = await same(0.5) }
    if (good) {
      late = await open(); const t = Date.now(), ok = await late.p.evaluate((c) => window.__geco.g.net.join(c), code), had = (await ann.status()).time
      if (!ok) { line('late joiner', `not let in: ${(await late.status()).why}`); await close(late) } else { machines++; const s = await until(late, (s) => s.status === 'playing' && s.scene > 0 && s.last - s.step < 30 && s.name === (flags.scene ?? 'play') || s.differ, await patience(90000)), took = sec(Date.now() - t); if (s && !s.players.some((p) => p.local)) await wait(1200); if (s) s.players = (await late.status()).players; line('late joiner', s ? `ran through ${had.toFixed(1)} s of play and was in after ${took}${s.players.some((p) => p.local) ? '' : '; watches until the next scene, because no computer player had a place to give and the game has no g.on(\'join\')'}` : `did not catch up in ${took}: the rules may be too slow to run (./geco check says what a step costs)`); if (!s) failed = true }
      good = await same(0.75)
    }
    if (good && alive().length > 1) { const t = Date.now(), most = await patience(30000); await close(alive().find((x) => x.name === led)); let s = null; while (Date.now() - t < most && !s) { for (const x of alive()) if ((await x.status()).host) { s = x; led = x.name } await wait(40) } line('host left', s ? `someone else led on after ${sec(Date.now() - t)}` : 'nobody took over'); if (!s) failed = true; good = !failed && await same(1) } else if (good) good = await same('end', 1)
    // ---- verdict ----
    const med = (l) => l.sort((p, q) => p - q)[l.length >> 1], up = sent.filter((x) => x[0]).map((x) => x[1]), down = sent.filter((x) => !x[0]).map((x) => x[1])
    if (feel.length) line('feels like', `${med(feel)} ms from a button to its effect for a guest`)
    if (up.length || down.length) line('traffic', `${up.length ? `the host sends ${med(up).toFixed(1)} KB/s to each guest` : ''}${down.length ? `, a guest sends ${med(down).toFixed(1)} KB/s` : ''}`)
    if (!good) { const began = await explain(); if (!await why(true, began) && !rest.length) console.log('\nIf no line above explains it, look for a variable outside play() that still has its value from an earlier round:\n  Fix: set it at the top of play(), or keep it in g.state, which starts empty with every scene.\nOther reasons: a value that depends on the device (picture quality, touch, language), or awaiting something other than g.wait, g.until and g.tween.') }
    else line('in step', `${steps.toLocaleString('en')} steps on ${machines} machines, compared ${checks} times: no difference`)
    const p = await problems(alive()); if (p.length) { console.log(`\nProblems the game reported:`); for (const t of p.slice(0, 10)) console.log('  ' + t.replace(/\n/g, '\n    ')) }
    if (good && !failed) console.log(await why(false) ? `\nOK here, but correct the lines above: with other players' devices ${game.name} may not stay the same.` : `\nOK: ${game.name} plays the same on every machine${p.some((t) => t.startsWith('error')) ? ', but correct the errors above: they may have kept part of it from being tried' : ''}.`)
    else console.log(`\nNOT OK: ${game.name} cannot be played online yet.`)
    return good && !failed
  } finally { await ctx.close() }
}
if (import.meta.filename === process.argv[1]) {
  const flags = {}, args = []; const rest = process.argv.slice(2); for (let i = 0; i < rest.length; i++) if (rest[i].startsWith('--')) { const [k, v] = rest[i].slice(2).split('='); flags[k] = v ?? (rest[i + 1] && !rest[i + 1].startsWith('--') ? rest[++i] : true) } else args.push(rest[i])
  try { process.exitCode = await net(args[0], flags) ? 0 : 1 } catch (e) { console.error(e.name === 'UsageError' ? e.message : e.stack); process.exitCode = 1 } finally { await closeBrowser() }
}
