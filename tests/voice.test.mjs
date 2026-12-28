// Recorded voices: which lines the build finds, how they are read aloud, and what the game does with a recording and without one.
// Nothing here needs the recorder, and nothing fetches it. If it is installed, one short line is spoken for real.
import test, { after } from './part.mjs'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { esbuild as build } from '../tools/bundle.mjs'
import { play } from './harness.mjs'
import { ROOT } from '../tools/build.mjs'
import { recordGame, voices } from '../tools/voice.mjs'
import { findLines, spread } from '../tools/voice/lines.mjs'
import { EFFECTS, level, loudness, mouth } from '../tools/voice/sound.mjs'
import { script } from '../tools/voice/speech.mjs'
import { MODEL, state } from '../tools/voice/install.mjs'

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'geco-voice-')); after(() => fs.rmSync(tmp, { recursive: true, force: true })); voices.cache = path.join(tmp, 'cache')
const out = await build({ entryPoints: [path.join(ROOT, 'engine/audio/lines.ts')], bundle: true, write: false, format: 'esm', logLevel: 'error' }), S = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'))
const BABBLE = ['man', 'woman', 'child', 'elder', 'giant', 'robot', 'ghost', 'critter', 'alien', 'blip']
const scan = (code, more = {}) => findLines([{ path: '/g/main.ts', code }, ...Object.entries(more).map(([f, c]) => ({ path: '/g/' + f, code: c }))], S.VOICE_NAMES, BABBLE)
const said = (r) => r.lines.map((l) => `${l.voice}${l.as ? '/' + l.as : ''}${l.pace ? '*' + l.pace : ''}: ${l.text}`).sort()

// ---- finding the lines ----
const FOUND = {
  'a voice in the call': [`g.say(mira, 'Red Two, break left!', { voice: 'nova' }); g.say('Tom', "Hold the *line*!", { voice: 'george', as: 'radio', pace: 0.9 }); g.audio.voice('Final lap!', { kind: 'fenrir', as: 'hall' }); g.say(x, 'only babble', { voice: 'robot' }); g.say(x, 'nobody asked for a voice')`,
    'nova: Red Two, break left!', 'george/radio*0.9: Hold the *line*!', 'fenrir/hall: Final lap!'],
  'the voice of an entity, constants in a text': [`const NEED = 5, h = g.character('monk', { pos: [0, 1], voice: 'george' }); g.use(h, { label: 'Talk', run: () => g.say(h, \`Bring me *\${NEED} embers*.\`) })`, 'george: Bring me *5 embers*.'],
  'numbers of tune() in a text': [`import { game, tune } from 'geco'\nconst T = tune({ need: [5, 1, 9], pack: { size: 3 } }), h = g.character('monk', { voice: 'george' }); g.say(h, \`Bring me *\${T.need} embers* in \${T.pack.size} bags.\`)`, 'george: Bring me *5 embers* in 3 bags.'],
  'texts behind a t: with blanks, in the forms of a number, by their id, under another name': [`import { game, t as say } from 'geco'\nconst NEED = 1500, m = g.character('monk', { voice: 'george' }); game({ lines: { 'guard.greet': 'Halt, {who}!', 'guard.coins': { text: { one: '{count} coin', other: '{count} coins' }, note: 'gruff' } } }); g.say(m, say\`Bring me *\${NEED} embers*.\`); g.say(m, say('guard.greet', { who: 'stranger' })); g.say(m, say('guard.coins', { count: 3 })); g.say(m, say.n(n, { zero: 'None.', other: 'Some.' }))`,
    'george: Bring me *1,500 embers*.', 'george: Halt, stranger!', 'george: 3 coins', 'george: None.', 'george: Some.'],
  'the cast, by name, kind and tag': [`game({ title: 'x', cast: { Mira: 'nova', fox: { voice: 'puck', as: 'small' }, guard: 'onyx' }, play(g) { g.say('Mira', 'Hello.'); const f = g.creature('fox', {}); f.say('Yip!'); const e = g.character('soldier_m', { tag: ['guard', 'foe'] }); g.speak(e, late ? 'Halt!' : 'Who goes there?') } })`,
    'nova: Hello.', 'puck/small: Yip!', 'onyx: Halt!', 'onyx: Who goes there?'],
  'people made from a table: every line in the voice of its row': [`const FOLK = [{ name: 'Ann', voice: 'emma', hello: 'Good day.', bye: ['Farewell.', 'See you.'] }, { name: 'Bob', voice: 'michael', hello: 'Hey.', bye: ['Later.'] }]\nfor (const f of FOLK) { const e = g.character('m', { name: f.name, voice: f.voice }); g.use(e, { run: async () => { await g.say(e, f.hello); await g.say(e, g.pick(f.bye)) } }) }`,
    'emma: Good day.', 'emma: Farewell.', 'emma: See you.', 'michael: Hey.', 'michael: Later.'],
  'a script of rows, read by a class with a queue': [`const LINES: Record<string, [string, string, number]> = { a: ['Sol', 'All ships.', 3], b: ['Juno', 'On your left.', 1] }; const WHO = { Sol: { name: 'Sol' }, Juno: { name: 'Juno' } }\nclass Radio { queue = []; say(key) { this.queue.push({ key }) } tick() { const q = this.queue.shift(); if (!q) return; const [who, text] = LINES[q.key]; g.speak(WHO[who].name, text) } }\ngame({ cast: { Sol: { voice: 'emma', as: 'radio' }, Juno: 'heart' } }); g.say(...LINES.b)`,
    'emma/radio: All ships.', 'heart: On your left.'],
  'functions of the game, and what they return': [`const tell = (who, text) => g.say(who, text, { seconds: 3 }), mk = (name, voice) => g.character('x', { name, voice }), a = mk('A', 'nova'), b = mk('B', 'puck'); tell(a, 'I am A.'); tell(b, 'I am B.'); const T = [{ id: 'p', t: 'Pip went in.' }, { id: 'q', t: 'The bell.' }], tale = (r) => T.find((t) => t.id === r.tale) ?? T[0]; g.say(a, tale(run).t)`,
    'nova: I am A.', 'puck: I am B.', 'nova: Pip went in.', 'nova: The bell.'],
  'a list read one by one, counted loops, changing variables': [`const L = ['One.', 'Two.']; let i = 0, w = 'First.'; if (won) w = 'Won.'; const e = g.creature('panda', { voice: 'santa' }); g.say(e, L[i++ % 2]); g.say(e, w); for (let n = 3; n > 0; n--) g.speak(e, String(n))`,
    'santa: One.', 'santa: Two.', 'santa: First.', 'santa: Won.', 'santa: 3', 'santa: 2', 'santa: 1'],
  'a row picked by something unknown': [`const C = [{ t: 'Nine.' }, { t: 'Ten.' }], c = C[g.config.x ?? p.level - 1], e = g.character('m', { voice: 'nova' }); g.say(e, c.t)`, 'nova: Nine.', 'nova: Ten.'],
  'whoever has a tag': [`for (const p of [{ n: 'onyx', t: 'Halt!' }, { n: 'bella', t: 'Soup!' }]) g.character('m', { tag: 'folk', voice: p.n, data: { text: p.t } }); g.on('interact', 'folk', (e) => g.say(e, e.data.text))`, 'onyx: Halt!', 'bella: Soup!'],
  'tables with a voice or a name from the cast': [`const X = [{ voice: 'kore', lines: ['A b.', 'C d.'] }, { voice: 'liar', text: 1 }], Y = [{ who: 'Tom', say: 'Step one.' }, ['Tom', 'Step two.'], { who: 'Nobody', say: 'Not me.' }]; game({ cast: { Tom: { voice: 'lewis', lines: ['Wave {1-3}', '{Red|Blue} wins!'] } } })`,
    'kore: A b.', 'kore: C d.', 'lewis: Step one.', 'lewis: Step two.', 'lewis: Wave 1', 'lewis: Wave 2', 'lewis: Wave 3', 'lewis: Red wins!', 'lewis: Blue wins!'],
  'what the fighters of a campaign call out': [`game({ cast: { Skye: 'emma', Russet: 'puck' }, play(g) { g.campaign({ heroes: [{ like: 'archer', name: 'Skye', barks: { go: ['I see him.', 'Mine.'], hurt: ['Ow!'] } }, { like: 'rogue', name: 'Russet', barks: { win: ['Too slow!'] } }, { like: 'monk', name: 'Nobody', barks: { go: ['Not me.'] } }] }) } })`, 'emma: I see him.', 'emma: Mine.', 'emma: Ow!', 'puck: Too slow!'],
  'something fixed in place of a changing text, a question': [`const m = g.character('a', { voice: 'nova' }); g.say(m, \`Bring \${n} more.\`, { spoken: 'Bring me more!' }); await g.ask('Will you?', ['Yes', 'No'], { who: m })`, 'nova: Bring me more!', 'nova: Will you?'],
}
for (const [what, [code, ...want]] of Object.entries(FOUND)) test(`finds ${what}`, () => assert.deepEqual(said(scan(code)), want.sort()))
test('finds lines in other files and in JSON', () => {
  const r = scan(`import { STORY, say } from './story'\nimport J from './j.json'\nimport * as S from './story'\ngame({ cast: S.CAST }); say('Mira', STORY.intro.text); g.say('Tom', J.end); g.say('Tom', S.STORY.intro.text + ' Really.')`, { 'story.ts': `export const CAST = { Mira: 'nova', Tom: 'george' }; export const STORY = { intro: { text: 'It begins.' } } as const; export function say(who: string, t: string) { return g.say(who, t) }`, 'j.json': '{ "end": "It ends." }' })
  assert.deepEqual(said(r), ['george: It begins. Really.', 'george: It ends.', 'nova: It begins.']); assert.deepEqual(r.notes, [])
})
test('says what it cannot record, and only that', () => {
  const kinds = (code) => scan(code).notes.map((n) => [n.kind, n.at?.line, n.name ?? n.code])
  assert.deepEqual(kinds(`game({ cast: { A: 'nova' } })\ng.say('A', 'Fine.')\ng.say('A', \`Wave \${n}\`)`), [['made', 3, '`Wave ${n}`']])
  assert.deepEqual(kinds(`g.say(m, 'Hi there', { voice: 'novva' })`), [['voice', 1, 'novva']]); assert.deepEqual(kinds(`game({ cast: { Tom: 'nova' } }); g.say('Tim', 'It is me.')`), [['silent', undefined, 'Tom']])
  // twenty names in five texts are a hundred recordings: too many to be meant
  const names = JSON.stringify(Array.from({ length: 30 }, (_, i) => 'Name' + i)), r = scan(`const m = g.character('a', { voice: 'nova' }); g.say(m, 'Hello.'); g.say(m, \`Take it, \${g.pick(${names})}.\`)`); assert.deepEqual(said(r), ['nova: Hello.']); assert.equal(r.notes[0].many, 30)
  // with few voices about, a speaker nobody can name is spoken by each of them; with many, the author is asked
  const who = (n) => scan(`${S.VOICE_NAMES.slice(0, n).map((v) => `g.character('a', { voice: '${v}' })`).join(';')}; function f(e) { g.say(e, 'Who am I?') } f(list[3])`); assert.equal(who(2).lines.length, 2); assert.deepEqual([who(6).lines.length, who(6).notes[0].kind], [0, 'who'])
})
test('a game that names no voice costs nothing, and texts that contain themselves do not hang it', async () => {
  const f = path.join(tmp, 'plain.ts'); fs.writeFileSync(f, `g.say(a, 'Hello there'); const v = 3`); assert.equal(await recordGame([f]), null)
  assert.ok(scan(`s.wall = [{ text: 'a' }, ...(s.wall ?? [])]; const f = (x) => f(x); g.say(g.character('a', { voice: 'nova' }), s.wall[2].text ?? f(1))`).lines.length >= 1)
})
test('patterns stand for all they can become', () => { assert.deepEqual(spread('Lap {2-4}'), ['Lap 2', 'Lap 3', 'Lap 4']); assert.deepEqual(spread('{A|B} {1-2}').length, 4); assert.deepEqual(spread('{x}'), ['{x}']) })

// ---- reading aloud ----
test('texts are read as people read them', () => {
  for (const [text, want] of [
    ['Press *[attack]* and try, :sword: friend.', 'Press|attack|and|try,||friend.'], ['LET US GO! IT IS TIME...', 'let|us|go!|it|is|time…'], ['Nooooo! Heeelp! Goooal! Booom!', 'no!|help!|goal!|boom!'], ['It costs $5, or 3/5 of 1,000.', 'It|costs|5 dollars,|or|3 of 5|of|1000.'],
    ['In 1984 Mr. Smith ran 5 km.', 'In|19 84|mister|Smith|ran|5|kilometers.'], ['(sighs) Wave 12: x2 bonus!', '|Wave|12:|times 2|bonus!'], ['“Wait,” she said — and left.', 'Wait,|she|said|—|and|left.'], ['HP is low at 10:05, #1 & +3', 'HP|is|low|at|10 oh 5,|number 1|and|plus 3'], ['[look_back] 🙂 ok', 'look back||ok'],
  ]) assert.equal(script(text).join('|'), want)
  assert.match(script('Hahaha! Shhh... Mwahaha!').join(' '), /^\/hɑːhɑːhˈɑː\/! \/ʃˈʃ\/… \/mwɑːhɑːhˈɑː\/!$/); for (const t of ['One   two\nthree', 'a :coin: b [jump] c', '  x ']) assert.equal(script(t).length, t.trim().split(/\s/).length)
})
test('build and engine know the same voices, effects and names of recordings', () => {
  assert.deepEqual(Object.keys(MODEL.voices).sort(), [...S.VOICE_NAMES].sort()); assert.deepEqual(Object.keys(EFFECTS).sort(), [...S.VOICE_EFFECTS].sort())
  const n = (v, t) => S.lineName(v, t); assert.equal(n({ voice: 'nova' }, ' Hello  there.\n'), n({ voice: 'nova', pace: 1, pitch: 1 }, 'Hello there.')); assert.match(n({ voice: 'nova' }, 'x'), /^nova\/[a-z0-9]{6,12}$/)
  assert.equal(new Set([{}, { as: 'radio' }, { pace: 0.9 }, { pitch: 0.9 }, { voice: 'sky' }].map((v) => n({ voice: 'nova', ...v }, 'Hello'))).size, 5)
  const t = [0.05, 0.31, 0.31, 1.2, 15]; assert.deepEqual(S.wordTimes(S.packTimes(t)).map((x) => +x.toFixed(2)), [0.05, 0.31, 0.31, 1.2, 14.15])
})
test('every effect gives a clean line, as loud as all others', () => {
  // something like speech: a buzz that opens and shuts, with hisses between
  const sr = 24000, x = new Float32Array(sr * 1.6); let s = 5; const rnd = () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff; for (let i = 0; i < x.length; i++) { const t = i / sr, open = Math.max(0, Math.sin(t * 13)), f = 130 + 25 * Math.sin(t * 4); let v = 0; for (let h = 1; h < 24; h++) v += Math.sin(6.2832 * f * h * t) / h * (h * f < 2600 ? 1 : 0.2); x[i] = 0.2 * v * open + (open < 0.1 ? 0.03 * (rnd() - 0.5) : 0) }
  for (const [name, fx] of [['plain', null], ...Object.entries(EFFECTS)]) {
    const made = fx ? fx.make(x, sr, rnd) : x, [y, late] = Array.isArray(made) ? made : [made, 0], z = level(y, sr); let top = 0; for (const v of z) { assert.ok(Number.isFinite(v), name); top = Math.max(top, Math.abs(v)) }
    assert.ok(top <= 0.845 && Math.abs(loudness(z, sr) + 17) < 2.2, `${name}: peak ${top.toFixed(2)}, ${loudness(z, sr).toFixed(1)} dB`); assert.ok(late < 0.6 && z.length / sr < 4, name)
  }
  assert.match(mouth(x, sr, 1.6), /^\d{32}$/)
})

// ---- in the game ----
const files = (dir) => fs.readdirSync(path.join(ROOT, 'assets', dir)).map((f) => path.join(ROOT, 'assets', dir, f)), sound = files('sfxs').find((f) => f.endsWith('.mp3') && fs.statSync(f).size > 20000 && fs.statSync(f).size < 40000)
/** Stands in for the recorder: any sound will do, a word every 0.3 s. */
const fake = async (jobs, cache) => { fs.mkdirSync(cache, { recursive: true }); for (const j of jobs) { const n = j.text.split(' ').length; fs.copyFileSync(sound, path.join(cache, j.key + '.mp3')); fs.writeFileSync(path.join(cache, j.key + '.json'), JSON.stringify({ text: j.text, dur: n * 0.3, all: n * 0.3 + 0.1, starts: Array.from({ length: n }, (_, i) => i * 0.3), mouth: '05'.repeat(n * 3) })) } return [] }
const STAGE = `g.plane({ size: 40, mat: 'olive' }); g.camera.look([0, 2, -6], [0, 1, 2]); const log: any[] = (g.state.log = [])\n`, shown = (s) => s.eval(() => [...document.querySelectorAll('.ui-talk .ui-words s.ui-y')].map((e) => e.textContent).join(''))

test('text, mouth and voice go together; a press shows all, the next cuts the voice off', async () => {
  voices.record = fake
  const s = await play(STAGE + `const e = g.creature('fox', { pos: [0, 2], tag: 'fox', voice: { voice: 'nova' } }); void g.say(e, 'One *two* three [jump] five six.').then(() => log.push('read'))`, { config: `controls: ['jump']` }); voices.record = undefined
  await s.run(0.2); assert.match(await shown(s), /^One/); await s.run(0.3); assert.equal(await shown(s), 'One two'.slice(0, (await shown(s)).length)); await s.run(0.4); assert.match(await shown(s), /^One two t/); await s.run(0.45); assert.match(await shown(s), /^One two three {2}f/)
  const now = () => s.eval((g) => ({ talk: [...g.audio.mixer.talk].map((t) => [t.constructor.name, +t.seconds.toFixed(2)]), mouth: g.find('fox')._pose.talking > 0, log: g.state.log, voice: g.audio.log.filter((l) => l.bus === 'voice').map((l) => [l.from, l.text]) }))
  let r = await now(); assert.deepEqual(r.talk, [['Recording', 1.8]]); assert.ok(r.mouth); assert.deepEqual(r.voice, [['library', 'One two three  five six.']])
  // the pause menu holds both
  const held = await shown(s); await s.eval((g) => { g.paused = true; for (let i = 0; i < 30; i++) g._frame(1 / 60, 1); g.paused = false }); assert.equal(await shown(s), held)
  await s.eval((g) => g.ui.talk.now.read()); assert.match(await shown(s), /six\.$/); assert.equal((await now()).talk.length, 1); await s.eval((g) => g.ui.talk.now.read()); await s.run(0.1); r = await now(); assert.deepEqual([r.talk.length, r.log], [0, ['read']]); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('voices from nowhere take turns, take as long as the build says, and a film goes on by itself', async () => {
  voices.record = fake
  const s = await play(`import { game } from 'geco'\ngame({ title: 'Turns', cast: { Radio: { voice: 'fenrir', as: 'radio' }, Announcer: 'michael' }, play(g) { ${STAGE} const at = (w: string) => log.push([w, +g.time.toFixed(2)])
    void g.speak('Announcer', 'a b c d').then(() => at('one')); void g.speak('Radio', 'e f').then(() => at('two')); g.say('Radio', 'g h i j k', { seconds: 0.5 }).then(() => at('three'))
    g.after(6, async () => { await g.cutscene(async () => { await g.say('Radio', 'l m n'); at('film') }) }) } })`); voices.record = undefined
  await s.run(5)
  const log = await s.eval((g) => g.state.log); assert.deepEqual(log.map((l) => l[0]), ['one', 'two', 'three']); assert.ok(Math.abs(log[0][1] - 1.2) < 0.06 && Math.abs(log[1][1] - 2.07) < 0.08 && log[2][1] > 3.8 && log[2][1] < 4.6, JSON.stringify(log))
  await s.run(4); assert.equal((await s.eval((g) => g.state.log)).at(-1)[0], 'film'); assert.equal(await s.eval((g) => g.filming), false); assert.deepEqual(await s.errors(true), [])
  // the credits name the makers of the voices, and the settings have a volume for them
  const [credits, settings] = await s.eval((g) => { g.ui.shell.credits(); const c = g.ui.el.textContent; g.ui.shell.settings(); return [c, g.ui.el.textContent] }); assert.match(credits, /Kokoro/); assert.match(settings, /Voices/); await s.close()
})
test('skipping a film cuts its voices off', async () => {
  voices.record = fake
  const s = await play(STAGE + `const e = g.creature('fox', { pos: [0, 2], voice: 'kore' }); g.after(0.2, async () => { await g.cutscene(async () => { await g.say(e, 'a b c d e f g h i j k l m n o p q r s t'); await g.speak(e, 'u v w x y z u v w x y z') }); log.push(+g.time.toFixed(1)) })`, { config: `controls: ['jump']` }); voices.record = undefined
  await s.run(1); assert.equal(await s.eval((g) => g.audio.mixer.talk.size), 1); await s.eval((g) => g.input.set({ hold: ['jump'] })); await s.run(1); assert.equal(await s.eval((g) => g.hurry), 14); assert.equal(await s.eval((g) => g.audio.mixer.talk.size), 0)
  await s.run(5); assert.equal((await s.eval((g) => g.state.log)).length, 1); assert.equal(await s.eval((g) => g.filming), false); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('in a crowd only three are heard, and somebody far away not at all', async () => {
  voices.record = fake
  const s = await play(STAGE + `for (let i = 0; i < 5; i++) g.speak(g.box({ pos: [0, 1, 8 - i], voice: 'puck' }), 'Over here!'); g.speak(g.box({ pos: [0, 1, 300], voice: 'puck' }), 'Over here!')`); voices.record = undefined
  await s.run(0.2); assert.equal(await s.eval((g) => g.audio.mixer.talk.size), 3); assert.deepEqual((await s.eval((g) => g.audio.log.filter((l) => l.bus === 'voice').map((l) => l.lost ?? 'heard'))).at(-1), 'far'); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('without recordings people babble in a voice that fits, for a time that is the same everywhere', async () => {
  process.env.GECO_VOICE = 'off'
  const code = STAGE + `g.say('Radio', 'Storm from the west.', { seconds: 2, voice: 'onyx', as: 'ghost' }); const v = g.audio.voice('Final lap!', { kind: 'fenrir' }); log.push(v.seconds); g.speak('X', 'Hello you.', { voice: 'santa' })`, secs = []
  for (let i = 0; i < 2; i++) { const s = await play(code); await s.run(0.3); secs.push(await s.eval((g) => g.state.log[0])); assert.deepEqual(await s.eval((g) => g.audio.log.filter((l) => l.bus === 'voice').map((l) => l.from)), ['synth', 'synth', 'synth']); assert.ok(!s.built.warnings.some((w) => /voice/.test(w))); assert.deepEqual(await s.errors(true), []); await s.close() }
  delete process.env.GECO_VOICE; assert.equal(secs[0], secs[1]); assert.ok(secs[0] > 0.2)
})
test('mistakes explain themselves', async () => {
  const wrong = async (body, config) => { process.env.GECO_VOICE = 'off'; const s = await play(body, { config }); await s.page.waitForTimeout(50); const e = await s.errors(true); await s.close(); delete process.env.GECO_VOICE; return e.join('\n') }
  assert.match(await wrong(`g.say('Mira', 'Hello', { voice: 'novva' })`), /no voice "novva"[\s\S]*Did you mean "nova"/); assert.match(await wrong(`g.speak('Mira', 'Hello', { voice: 'nova', as: 'radoi' })`), /"as" cannot be "radoi"[\s\S]*"radio"/)
  assert.match(await wrong(`g.speak('Mira', 'Hello', { voice: 'nova', pace: 9 })`), /pace is 9/); assert.match(await wrong('', `cast: { Tom: { voice: 'goerge' } }`), /cast[\s\S]*Tom[\s\S]*Did you mean "george"/); assert.match(await wrong(`g.audio.voice('x', { voice: 'nova' } as any)`), /Use "kind"/)
})
test('a machine without the recorder is told once how to get it, and fetches nothing', () => {
  const f = path.join(tmp, 'needs.ts'); fs.writeFileSync(f, `g.say('A', 'Hello.', { voice: 'nova' }); g.say('A', 'Good bye.', { voice: 'nova' })`)
  const r = spawnSync(process.execPath, ['-e', `import('${path.join(ROOT, 'tools/voice.mjs')}').then(async (m) => { m.voices.cache = '${path.join(tmp, 'none')}'; const v = await m.recordGame(['${f}']); console.log(JSON.stringify([v.assets.length, v.warnings, v.about.on])) })`], { encoding: 'utf8', env: { ...process.env, GECO_VOICE_HOME: path.join(tmp, 'home'), GECO_VOICE: '' } })
  const [n, warnings, on] = JSON.parse(r.stdout); assert.equal(n, 0); assert.equal(on, false); assert.equal(warnings.length, 1); assert.match(warnings[0], /2 lines with a recorded voice only babble[\s\S]*Fix: run \.\/setup/); assert.ok(!fs.existsSync(path.join(tmp, 'home')))
})
test('the recorder speaks lines, small and as loud in the browser as they should be', { skip: state() !== 'ready' && 'the recorder is not installed' }, async () => {
  const f = path.join(tmp, 'real.ts'); fs.writeFileSync(f, `g.say('A', 'Red Two, break left!', { voice: 'nova' }); g.say('A', 'Red Two, break left!', { voice: 'nova', as: 'radio' })`); const t0 = Date.now(), r = await recordGame([f]); assert.deepEqual(r.warnings, []); assert.equal(r.assets.length, 2)
  const s = await play(''); for (const [i, [key, mp3, meta, label]] of r.assets.entries()) {
    assert.equal(key, 'voice:' + S.lineName({ voice: 'nova', as: i ? 'radio' : undefined }, 'Red Two, break left!')); assert.match(label, /nova.*Red Two/); assert.ok(meta.dur > 0.8 && meta.dur < 3 && meta.all >= meta.dur, JSON.stringify(meta)); assert.ok(mp3.length / meta.all < 8200, `${(mp3.length / meta.all / 1000).toFixed(1)} KB a second`)
    const times = S.wordTimes(meta.w); assert.equal(times.length, 4); assert.ok(times.every((t, i) => t < meta.dur && (!i || t > times[i - 1])), times.join(' ')); assert.ok(meta.m.length >= Math.floor(meta.dur * 20) - 1)
    const [x, sr] = await s.page.evaluate(async (b) => { const a = await new OfflineAudioContext(1, 1, 24000).decodeAudioData(Uint8Array.from(atob(b), (c) => c.charCodeAt(0)).buffer); return [Array.from(a.getChannelData(0)), a.sampleRate] }, mp3.toString('base64'))
    assert.ok(Math.abs(loudness(Float32Array.from(x), sr) + 17) < 2, `${loudness(Float32Array.from(x), sr).toFixed(1)} dB`); assert.ok(Math.abs(x.length / sr - meta.all) < 0.25)
  }
  await s.close(); const t1 = Date.now(); await recordGame([f]); assert.ok(Date.now() - t1 < Math.min(1500, t1 - t0), 'the second time they are taken from the cache')
})
test('code that passes its options on to itself does not catch the finder in a circle', () => {
  const r = scan(`import { game } from 'geco'
class App { constructor(g) { this.g = g }
  open(o = {}) { this.g.after(5, () => this.open({ ...o, quick: true })); this.g.audio.voice(o.name ?? 'Hello', { kind: 'george' }) } }
game({ title: 'R', play(g) { new App(g).open({ name: 'Hi' }) } })`)
  assert.ok(r.lines.some((l) => l.text === 'Hi' && l.voice === 'george'))
  assert.doesNotThrow(() => scan(`const a = { ...a, x: a.x }, b = { get: () => b, ...a }; game({ cast: { ann: 'nova' }, play(g) { g.say('ann', a.x); g.say('ann', b.y) } })`))
})
test('the cast is found with a type behind it, and when the game is described before it starts', () => {
  for (const code of [`game({ title: 'T', cast: { Ann: 'nova' }, play(g) { g.say('Ann', 'Good evening.') } } as any)`, `const config = { title: 'T', cast: { Ann: 'nova' }, play(g) { g.say('Ann', 'Good evening.') } } satisfies GameConfig\ngame(config)`]) assert.deepEqual(scan(code).lines.map((l) => [l.text, l.voice]), [['Good evening.', 'nova']])
})
