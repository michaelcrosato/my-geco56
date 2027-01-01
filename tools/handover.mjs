// Rooms of several machines on a clock of their own, for people who work on engine/net: node tools/handover.mjs [first seed] [how many] [machines] [--moves] [--tell]
// The real room, lines and session of the engine; a network that loses and delays; machines that stand still for seconds at the worst moments, as phones and hidden tabs do; and instead of a game a sum of
// everything that the rules of one get to see. A minute of play takes half a second, and the same seed gives the same room, so what a slow machine shows once in a month is found here in a minute and can be
// looked at. Now and then it grows calm: then everybody has to be back with the others, in the same round, with the same sum after every step. --moves: some close the page in the middle of it, and others come in.
// --tell: what happened in a room that went wrong, or all about one.
import fs from 'node:fs'
import path from 'node:path'
import { ROOT } from './build.mjs'
import { esbuild } from './bundle.mjs'

const STEP = 1 / 60, FRAME = +/FRAME_BYTES = (\d+)/.exec(fs.readFileSync(path.join(ROOT, 'engine/input/input.ts'), 'utf8'))[1]
/** What the network needs of the rest of the engine. */
const LIGHT = {
  'input/input': `export const FRAME_BYTES = ${FRAME}`, 'core/time': 'export const HZ = 60, STEP = 1 / 60',
  'core/errors': 'export const report = (e, w) => console.error(e?.stack ?? e, w), warn = (...a) => console.warn(...a), fail = (...a) => { throw new Error(a.join(" ")) }',
  'ui/lines': 'export const t = Object.assign((s, ...v) => s.reduce((a, x, i) => a + (i ? v[i - 1] : "") + x, ""), { n: (_, o) => o.other }), texts = (l) => l',
}
/** What a page gives to a script, and every machine has one of its own. */
const PAGE = ['performance', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'BroadcastChannel', 'document', 'crypto', 'Math', 'console']
let made; const program = () => made ??= esbuild({
  stdin: { contents: "export { Room, newId } from './room'; export { Session } from './session'", resolveDir: path.join(ROOT, 'engine/net'), loader: 'ts' }, bundle: true, write: false, format: 'iife', globalName: 'NET', target: 'es2022', logLevel: 'error',
  plugins: [{ name: 'light', setup(b) { b.onResolve({ filter: /(input\/input|core\/errors|core\/time|ui\/lines)$/ }, (a) => ({ path: Object.keys(LIGHT).find((k) => a.path.endsWith(k)), namespace: 'light' })); b.onLoad({ filter: /.*/, namespace: 'light' }, (a) => ({ contents: LIGHT[a.path], loader: 'js' })) } }],
}).then((r) => new Function(...PAGE, `${r.outputFiles[0].text}; return NET`))
const mix = (h, v) => { h = Math.imul(h ^ v, 0x85ebca6b); h = h << 13 | h >>> 19; return h + 0x27d4eb2f | 0 }, sum = (s) => { let h = 7; for (const c of String(s)) h = mix(h, c.charCodeAt(0)); return h }
const NAMES = ['Ann', 'Bob', 'Cy', 'Dee', 'Eve', 'Fay', 'Gus', 'Hal']
/** Everything that hangs on promises has run, as between two events of a page. */ const settled = () => new Promise((r) => setImmediate(r))

/** Plays one room: rounds of play with machines that stand still, each ended by a calm. Gives what was wrong, in a line, or undefined; and how often the lead changed, how many steps there were and how many were compared. */
export async function room(seed, size = 3, { rounds = 3, moves = false } = {}) {
  let r = seed * 2654435761 | 0; const dice = () => { r = r + 0x6d2b79f5 | 0; let t = Math.imul(r ^ r >>> 15, 1 | r); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }, make = await program()
  let now = 1000, count = 0, calm = true; const all = [], told = [], boards = new Map(), named = (id) => all.find((m) => m.room.me.id === id)?.name ?? '?'
  const say = (m, ...a) => { const s = m.session, at = s?.scene?.at ?? 0; told.push(`${(now / 1000).toFixed(2).padStart(7)} ${m.name} ${m.room?.leads ? 'leads' : 'with ' + named(m.room?.host)}, term ${m.room?.term}, step ${(s?.step ?? 0) - at + 1} of ${(s?.log?.last ?? 0) - at + 1}: ${a.join(' ')}`) }

  const arrives = (i) => {
    // ---- a machine: its clock, and what it has still to do. Whoever stands still does it all later, in the same order ----
    const m = { name: NAMES[i % 8] + (i < 8 ? '' : ` ${1 + (i >> 3)}`), until: now, todo: [] }, clock = () => Math.max(now, m.until), rate = [60, 30, 47, 60, 24, 60][i % 6]; all.push(m)
    const later = (ms, fn, waits = true) => { const e = { t: clock() + Math.max(0, ms || 0), nr: count++, fn, waits, off: false }, q = m.todo; let k = q.length; q.push(e); while (k > 0 && (q[k - 1].t < e.t || q[k - 1].t === e.t && q[k - 1].nr < e.nr)) q[k] = q[--k]; q[k] = e; return e }
    const every = (ms, fn) => { const h = { off: false }, go = () => { if (h.off) return; h.e = later(ms, go); fn() }; h.e = later(ms, go); return h }, stop = (h) => { if (h) { h.off = true; if (h.e) h.e.off = true } }, block = (ms) => { m.until = clock() + ms }; m.later = later; m.block = block
    class Board { constructor(name) { this.all = boards.get(name) ?? boards.set(name, new Set()).get(name); this.all.add(this); this.later = later } postMessage(d) { const data = d.slice(), t = clock(); for (const b of this.all) if (b !== this) b.later(t - now + 1 + dice() * 2, () => b.onmessage?.({ data }), false) } close() { this.all.delete(this) } }
    const NET = make({ now: clock }, (f, ms, ...a) => later(ms, () => f(...a)), stop, (f, ms) => every(ms, f), stop, Board, { hidden: false }, { getRandomValues: (a) => { for (let k = 0; k < a.length; k++) a[k] = Math.floor(dice() * 4294967296); return a } }, Object.create(Math, { random: { value: dice } }), { log() {}, warn: (x) => say(m, 'warning:', x), error: (x) => { m.failed ??= String(x?.stack ?? x); say(m, 'error:', x?.stack ?? x) } })

    // ---- the game: a sum of whom the computer plays, what everybody presses, who is called what, and all that is told ----
    const player = (index) => ({ index, input: { yaw: 0, pitch: 0, free() {} }, unseen: { yaw: 0 }, bot: false, local: true, name: '', data: {}, device: 'keyboard', view: 0, score: 0, camera: {} }), people = () => { m.sum = mix(m.sum, sum(g.players.map((p) => `${p.name} ${p.bot} ${JSON.stringify(p.data)}`).join())) }, own = {}
    const g = { players: [player(0)], render: { rigs: [{ follow() {}, cut() {}, o: {}, mode: 'third' }] }, entities: [], rng: { save: () => [m.sum >>> 0] }, ui: {}, speed: 1, hurry: 1, clock: { time: 0, woke: false }, sceneName: 'title', sceneParams: {}, session: {}, save: own, seed: 0, paused: false, listeners: new Map([['join', [{}]]]), over: false, tool: {}, autopilot: () => ({ free() {} }), emit: (k, p, d) => { m.sum = mix(mix(mix(m.sum, sum(k)), p?.index ?? 0), sum(JSON.stringify(d))) } }
    g.inputs = { setPlayers: (n) => { while (g.players.length > n) g.players.pop(); while (g.players.length < n) g.players.push(player(g.players.length)) } }; m.sum = 0; m.steps = new Map(); m.scene = -1; let next = null, hands = new Uint8Array(FRAME)
    /** Somebody who pushes things about, and after the first steps says how they see the world: what is said once and holds on is what gets lost most easily. */
    const person = () => { const f = new Uint8Array(FRAME); if (dice() < 0.1) hands = hands.map((_, k) => k < 4 ? Math.floor(dice() * 256) & Math.floor(dice() * 256) : k === 8 || k === 9 ? Math.floor(dice() * 256) : 0); f.set(hands); f[11] = 128; f[14] = i % 3 + 1 << 5; f[37] = g.clock.time > 0.02 ? 4 : 0; return f }
    const computer = (p) => { const f = new Uint8Array(FRAME); let h = mix(m.sum, p.index); for (let k = 0; k < 10; k++) f[k] = (h = mix(h, k)) & 255; return f }
    g._tick = async () => {
      session.tick(); const frames = session.frames(g.players.map((p) => p.bot ? computer(p) : p.local ? person() : new Uint8Array(FRAME))); for (const [k, f] of frames.entries()) { m.sum = mix(m.sum, g.players[k].bot ? 1 : 0); for (const v of f) m.sum = mix(m.sum, v); g.players[k].input.yaw = f[11] } people()
      g.clock.time += STEP; m.steps.set(session.step, m.sum); block(0.1); if (next && g.clock.time >= next.at) await follow()
    }
    const follow = () => { const n = next; next = null; g.paused = false; return g._enter(n.name, n.params) }, go = (name, params, how) => { next = { name, params, at: g.clock.time + (typeof how === 'number' ? how : how?.fade ?? 0.35) } }, wait = (ms) => new Promise((k) => later(ms, k))
    g._enter = async (name, params) => {
      Object.assign(g, { sceneName: name, sceneParams: params, over: false, speed: 1, seed: params?.seed ?? (session.on ? session.seed() : 1), listeners: new Map([['join', [{}]]]) }); g.clock.time = 0; next = null; m.sum = sum(`${g.seed}/${name}`); session.sceneStart()
      for (const p of g.players) for (const k in p.data) if (k[0] === '$') delete p.data[k]; people(); m.scene = session.scene?.at ?? 0; m.steps = new Map([[m.scene - 1, m.sum]])
      block(20 + dice() * (calm ? 150 : 600)); session.sceneReady(); await wait(30 + dice() * 200); if (!calm && dice() < 0.35) stands(500 + dice() * 9000); await wait(10 + dice() * 200)
    }
    const stands = (ms) => { say(m, `stands still for ${(ms / 1000).toFixed(1)} s`); block(ms) }; let busy = false, last = clock()
    const picture = async () => { later(1000 / rate * (0.8 + dice() * 0.4), picture); if (busy) return; busy = true; const t = clock(), real = Math.min(0.1, (t - last) / 1000); last = t; try { if (g.pace) { await g.pace(real); block(1 + dice() * 3) } else if (next) await follow() } catch (e) { m.failed ??= e.stack; say(m, 'error:', e.stack) } finally { busy = false } }
    every(400, () => { if (!calm && dice() < 0.045) stands(dice() < 0.5 ? 300 + dice() * 2500 : 2000 + dice() * 9000) })

    // ---- who is there, as engine/net/net.ts puts it together ----
    const R = m.room = new NET.Room('handover', { id: NET.newId(), name: m.name, seats: 1, data: [] }, { where: ['tabs'], ice: [], sim: { ping: 80, jitter: 20, loss: 2 }, max: size + 1, version: '1' }, {
      change() {}, hello: () => session.greeting(), lost: () => session.lost || !!R.facts.playing && !session.on, data: (from, d) => session.data(from, d), closed: () => false, joined: (x, h) => { say(m, `${x.name} came in`); session.joined(x, h) }, left: (x) => { say(m, `${x.name} is gone`); session.left(x) },
      led: (old) => { say(m, `no longer with ${named(old)}`); session.led(old) }, over: (why) => { m.over = why || 'left'; say(m, 'out:', m.over); session.stop() },
    }), session = m.session = new NET.Session({ g, room: R, rules: { max: size + 1, bots: true, leave: 'bot', shared: new Map(), keep: true, outfit() {} }, own, go, event: (kind) => { if (kind === 'start' || kind === 'stop') { g.pace = kind === 'start' ? () => session.advance() : undefined; R.facts = { ...R.facts, playing: kind === 'start' }; if (R.leads) R.share() } if (kind !== 'wait') say(m, kind) } })
    later(5, picture); return m
  }; for (let i = 0; i < size; i++) arrives(i)

  // ---- time ----
  /** Lets so many milliseconds go by, or fewer if what is waited for has come. */
  const pass = async (ms, until) => {
    for (const end = now + ms; ;) {
      let who, t = Infinity; for (const m of all) if (!m.gone) { while (m.todo.length && m.todo.at(-1).off) m.todo.pop(); const e = m.todo.at(-1); if (e && Math.max(e.t, m.until) < t) { who = m; t = Math.max(e.t, m.until) } } if (t > end) { now = end; return !until }
      now = Math.max(now, t); const e = who.todo.pop(); try { e.fn() } catch (x) { who.failed ??= x.stack; say(who, 'error:', x.stack) } if (e.waits) await settled(); if (until?.()) return true
    }
  }
  const there = () => all.filter((m) => !m.gone && !(m.over && (m.late || /full/.test(m.over))) /* whoever comes while the host sleeps, or finds no place, or no longer, is told so */), host = () => { const l = there().filter((m) => m.room.leads && !m.over); return l.length === 1 ? l[0] : undefined }
  /** Everybody is there, follows the one host, and has nothing to catch up on. */
  const together = () => { const H = host(); return !!H && !H.session.gather && there().every((m) => { const s = m.session; return s.on && !s.stale && !s.starting && !s.entering && !s.catching && m.room.status === 'open' && m.room.term === H.room.term && m.until <= now && (m === H || !H.room.member(m.room.me.id)?.away && H.session.guests.has(m.room.me.id) && s.reign === H.session.reign && H.session.log.last - s.step < 40) }) }
  const views = () => there().map((m) => `${m.name} ${m.over ? 'is out: ' + m.over : `${m.room.leads ? 'leads' : `with ${named(m.room.host)}`} (${m.room.status}, term ${m.room.term}${m.session.stale ? ', waits for everything' : ''})`}`).join('; ')
  /** How each sees the room, for whoever wants to find out what went wrong. */
  const inside = () => { for (const m of there()) { const R = m.room, ago = (t) => t ? ((now - t) / 1000).toFixed(1) : '-'; say(m, `${m.session.on ? '' : 'plays nothing, '}${m.session.catching ? 'catches up, ' : ''}${m.session.starting ? 'is about to begin, ' : ''}looks for a host since ${ago(R.seeking)}, has lost one since ${ago(R.lostAt)}; there: ${R.members.map((x) => named(x.id) + (x.away ? ' (away)' : '')).join(', ')}; knocked: ${[...R.adrift ?? []].map(([id, t]) => `${named(id)} ${ago(t)}`).join(', ')}; agreed: ${[...R.agreed].map(named).join(', ')}; lines: ${[...R.lines].map(([id, l]) => `${named(id)} ${l.kind} heard ${ago(l.heard)} busy ${l.busy}`).join(', ')}`) } }
  let compared = 0; const result = (wrong) => ({ seed, wrong: wrong ?? (all.find((m) => m.failed) && `${all.find((m) => m.failed).name}: ${all.find((m) => m.failed).failed}`), told, terms: Math.max(...all.map((m) => m.room.term)), steps: Math.max(...all.map((m) => m.session.step)), compared })

  const [A, ...others] = all; void A.room.create('BCDF'); await pass(1200); for (const m of others) void m.room.join('BCDF'); if (!await pass(15000, () => A.room.here.length === size && others.every((m) => m.room.status === 'open'))) return result(`not everybody came in: ${views()}`)
  A.session.start('play', {}); await pass(8000, () => all.every((m) => m.session.scene && m.session.step - m.session.scene.at > 60))
  for (let n = 1; n <= rounds; n++) {
    calm = false; const H = host(); if (H) { say(H, 'asks for another round'); H.session.order({ o: 'go', name: 'play', params: {}, how: 0.1 }) } 
    await pass(3000 + dice() * 10000); if (moves && there().length > 2 && dice() < 0.5) { const l = there(), m = l[Math.floor(dice() * l.length)]; if (dice() < 0.5) { say(m, 'leaves'); m.room.leave(); await pass(900) } else say(m, 'closes the page without a word'); m.gone = true; m.todo.length = 0 }
    await pass(1000 + dice() * 6000); if (moves && there().length < size + 1 && dice() < 0.5) { const m = arrives(all.length); m.late = true; say(m, 'opens the page'); void m.room.join('BCDF') } await pass(2000 + dice() * 6000); calm = true
    for (let k = 0; ; k++) { if (!await pass(90000, together) || k > 20) { inside(); return result(`round ${n}: not together again after a minute and a half of calm: ${views()}`) } await pass(1500); if (together()) break }
    const L = host(); for (const m of there()) if (m !== L) {
      if (m.scene !== L.scene) return result(`round ${n}: ${m.name} plays another round than ${L.name}`)
      for (const [k, v] of L.steps) if (m.steps.has(k)) { compared++; if (m.steps.get(k) !== v) return result(`round ${n}: ${m.name} and ${L.name} differ from step ${k - L.scene + 1} on, although both believe that they are together`) }
    }
  }
  return result()
}

if (import.meta.filename === process.argv[1]) {
  const [from = '1', many = '20', size = '3'] = process.argv.slice(2).filter((a) => !a.startsWith('--')), tell = process.argv.includes('--tell'), moves = process.argv.includes('--moves'), t = Date.now(); let wrong = 0, terms = 0, steps = 0
  for (let seed = +from; seed < +from + +many; seed++) { const r = await room(seed, +size, { moves }); terms += r.terms; steps += r.steps; if (r.wrong) { wrong++; console.log(`seed ${seed}: ${r.wrong}`) } if (tell && (r.wrong || +many === 1)) console.log(r.told.join('\n')) }
  console.log(`${many} rooms of ${size}: ${wrong} went wrong; the lead changed ${terms} times in ${steps} steps (${((Date.now() - t) / 1000).toFixed(0)} s)`); process.exit(wrong ? 1 : 0)
}
