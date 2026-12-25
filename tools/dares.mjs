// What ./geco check says about the challenges of a game: each is played by nobody, by the computer, and by the game's own tests. Which can be made in time, which has nobody made yet, and which does somebody make who does nothing?
import { need } from './run.mjs'
import { stopped } from './session.mjs'

/** In the page: plays one to its end and gives how it went. hand: the computer plays, else nobody does. */
const TRY = `async (t) => {
  const [id, hand] = t.arg; window.__dare = null; await t.start('challenge', id); const g = t.g, c = g.challenge; if (hand) try { if (t.drive && g.race?.now?.of(g.player)) await t.drive({ seconds: c.seconds + 3 }); else await t.explore({ seconds: c.seconds + 3 }) } catch { /* there is nothing here that it could steer */ }
  for (let i = 0; c.state !== 'over' && i < c.seconds * 10 + 300 /* a film stops the clock */; i++) await t.wait(0.1)
  window.__dare = { over: c.state === 'over', cleared: c.cleared, score: c.score, target: c.target, time: c.time } }`
/**
 * Plays every challenge twice, the shortest first, for as long as there is time (real seconds). Gives { list, tries, problems }: list is what the table says of each, tries what came of those there was time for:
 * { id: { idle: { cleared, score, target, time, over }, hand: … } }.
 */
export async function tryAll(built, tool = {}, seconds = 45) {
  const s = await need(built, { sees: false, tool: { lenient: true, quality: 'low', ...tool } }), end = Date.now() + seconds * 1000, tries = {}, broken = []
  const list = await s.page.evaluate(() => window.__geco.g.challenges.list.map((c) => ({ id: c.id, verb: c.verb, kind: c.kind, size: c.size, seconds: c.seconds, label: c.label, to: c.to !== undefined, hub: !!window.__geco.g.config.hub })))
  for (const c of [...list].sort((a, b) => a.seconds - b.seconds)) {
    const got = {}; for (const [k, hand] of [['idle', false], ['hand', true]]) { const left = (end - Date.now()) / 1000; if (left < 2) break; const r = await s.pilot(TRY, { limit: left, arg: [c.id, hand] }), x = s.dead ? null : await s.page.evaluate(() => window.__dare).catch(() => null); if (r.error && Date.now() < end) broken.push({ level: 'error', text: `The challenge '${c.id}' cannot be played: ${stopped(r.error).join('\n')}` }); if (r.error || !x) break; got[k] = x }
    if (got.idle) tries[c.id] = got; if (Date.now() > end - 2000 || s.dead) break
  }
  const problems = [...broken, ...await s.problems()]; await s.close(); return { list, tries, problems }
}

const r1 = (n) => Math.round(n * 10) / 10, all = (l) => l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : l[0]
/** The words for it. made: ids that a test of the game has cleared. Gives { line, notes }. */
export function verdict({ list, tries }, made = new Set()) {
  const notes = [], note = (what, fix) => notes.push(`${what}\n  Fix: ${fix}`), of = (f) => list.filter((c) => tries[c.id] && f(c, tries[c.id])), names = (l) => all(l.map((c) => c.id)), far = (c, x) => c.to ? `${Math.floor(x.score)}% of the way` : c.kind === 'most' || x.target > 1 ? `${r1(x.score)} of ${r1(x.target)}${c.kind === 'hold' ? ' seconds' : c.label ? ` ${c.label}` : ''}` : 'nothing'
  const hangs = of((_, t) => !t.idle.over || t.hand && !t.hand.over); if (hangs.length) note(`The clock of ${names(hangs)} stood still, and nobody could end ${hangs.length > 1 ? 'them' : 'it'}.`, 'Something holds the game there, such as a menu, a question or a report. Leave it out in a challenge: if (!g.challenge) await …')
  const idle = of((_, t) => t.idle.cleared); if (idle.length) note(`Whoever does nothing clears ${names(idle)}.`, idle.some((c) => c.kind === 'hold') ? 'To hold out needs something that threatens from the first second on, or a rule that ends it: lost: (g) => …' : idle.some((c) => c.kind === 'most') ? 'Raise target, or count only what the player does.' : 'The goal must not be met where it begins, nor come by itself.')
  const hand = of((_, t) => t.hand?.cleared && !t.idle.cleared), test = list.filter((c) => made.has(c.id) && !hand.includes(c)), can = new Set([...hand, ...test.filter((c) => !idle.includes(c))])
  const soft = hand.filter((c) => c.kind === 'most' && tries[c.id].hand.score > tries[c.id].hand.target * 2.5); if (soft.length) note(`The target asks for little: ${soft.map((c) => `${c.id} ${tries[c.id].hand.target}, and the computer makes ${r1(tries[c.id].hand.score)}`).join('; ')}.`, `A good first try should just make it: ${soft.map((c) => `target: ${Math.round(tries[c.id].hand.score * 0.7)}`).join(', ')}.`)
  const open = list.filter((c) => !can.has(c) && !idle.includes(c) && !hangs.includes(c)), first = open[0]
  if (first) note(`Nobody has made ${open.length > 1 ? 'these challenges' : 'this challenge'} in time yet: ${open.map((c) => `${c.id} (${tries[c.id]?.hand ? `the computer: ${far(c, tries[c.id].hand)}` : 'the computer had no time to try'})`).join(', ')}.`, `Play ${open.length > 1 ? 'each' : 'it'} in a test until it is cleared, from where it begins and with the player's buttons, or ask for less: test('${first.id}', async (t, g) => { await t.start('challenge', '${first.id}'); …; await t.until(() => g.over, ${first.seconds + 2}); t.expect(g.challenge.cleared) })`)
  const moments = list.filter((c) => c.size === 'moment').length; if (list[0]?.hub && moments < 5) note(`52in1 wants at least five moments of a new game, and this one has ${moments || 'none'}.`, 'Add challenges of 3 to 15 seconds: one thing to do each, and each a different one.')
  const by = [hand.length && `the computer made ${all(hand.map((c) => `${c.id}${c.kind === 'reach' ? ` (${r1(tries[c.id].hand.time)} of ${c.seconds} s)` : ''}`))}`, test.length && `a test made ${names(test)}`].filter(Boolean)
  return { line: `Challenges: ${list.length}, ${can.size === list.length ? 'and all of them' : can.size} can be made in time${by.length ? `: ${by.join('; ')}` : ''}.`, notes }
}
