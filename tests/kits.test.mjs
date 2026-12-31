// Kits that no file of a game names stay out of its page (tools/kits.mjs). Nothing else may miss them, and none may be missing that is named.
import test from './part.mjs'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { buildGame, ROOT } from '../tools/build.mjs'
import { esbuild } from '../tools/bundle.mjs'
import { KITS, unnamed } from '../tools/kits.mjs'
import { openGame, closeBrowser } from '../tools/browser.mjs'
import { after } from './part.mjs'
after(() => closeBrowser())

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'geco-kits-')); after(() => fs.rmSync(dir, { recursive: true, force: true }))
const file = (code) => { const f = path.join(dir, 'main.ts'); fs.writeFileSync(f, code); return f }, left = (code) => unnamed(ROOT, [file(code)])
const G = (body, more = '') => `import { game } from 'geco'\ngame({ title: 'Kits', ${more} play(g) { ${body} } })`

test('a kit is left out only where nothing names it', () => {
  const all = Object.keys(KITS); assert.deepEqual(left(G(`g.box({ pos: [0, 1], body: 'none' }); const b = g.box({}); if (b.body?.kind) b.remove()`)), all)
  const has = (code, kit) => assert.ok(!left(code).includes(kit), `${kit} is left out of: ${code}`)
  has(G('g.runner(g.player.entity!)'), 'runner'); has(G('const { battle } = g; battle()'), 'battle'); has(G('', 'town: true,'), 'town'); has(G('', 'rhythm: true,'), 'rhythm'); has(G('if (g.beat % 1 < 0.1) return'), 'rhythm'); has(G('g.days()'), 'field'); has(`import { Field } from 'geco'`, 'field'); has(G("g.bot(g.player, 'gardener')"), 'field')
  has(G("g.body('oda')"), 'flesh'); has(G('const { body } = g; body("oda")'), 'flesh'); has(G('', "bodies: { oda: () => {} },"), 'flesh'); has(G('// here g.town may come from a script'), 'town')
  for (const c of ['g.level(["##"])', '(g as any).dungeon()', 'const { city } = g; city()', 'const make = g.village', 'g.building?.()', 'g.arena()']) has(G(c), 'level'); for (const c of ['g.door({ at: [0, 0] })', 'g.platform()', 'g.hazard("spikes", { at: [0, 0] })', 'race.hazard({ t: 0.3 })']) has(G(c), 'course')
  const other = left(G(`const s = g.state; s.level = 2; s.door = true; g.box({ name: 'platform' }); g.hud.text('level ' + s.level)`)); assert.ok(other.includes('level') && other.includes('course'), 'words of its own bring them'); assert.ok(!left(G('g.level(["##"])')).includes('level') && left(G('g.level(["##"])')).includes('course'), 'rooms need no course pieces on g')
  for (const code of [G("g['to' + 'wn']()"), G('(g as any)[name]()'), G('g?.[name]()')]) assert.deepEqual(left(code), [], code)
})
test('what a kit puts on g and its plugins are listed, and nothing else in the engine reaches into it', async () => {
  const src = (f) => fs.readFileSync(path.join(ROOT, 'engine', f), 'utf8'), index = src('index.ts')
  for (const [k, x] of Object.entries(KITS)) {
    const files = x.from ?? [`kit/${k}`], code = files.map((f) => src(f + '.ts')).filter((c) => /export const \w+Plugin: Plugin/.test(c)).join('\n'), from = code.search(/export const \w+Plugin: Plugin/), on = new Set([...code.slice(from).matchAll(/\bg\.(\w+)\s*=[^=]/g)].map((m) => m[1]).concat([...code.slice(from).matchAll(/defineProperty\(g, '(\w+)'/g)].map((m) => m[1])))
    const known = new Set([...x.puts, ...x.lists ?? [], ...x.also ?? [], 'surfaceAt' /* wraps what is there */, '_plots', '_gardens', '_warm' /* asked for with ?. */]); assert.deepEqual([...on].filter((n) => !known.has(n)), [], `${k} puts more on g than tools/kits.mjs says`)
    for (const [name, order] of Object.entries(x.plugins)) { assert.match(code, new RegExp(`export const ${name}Plugin: Plugin = \\{\\s*name: '${name}', order: ${order}\\b`), `${name}Plugin`); assert.match(index, new RegExp(`import \\{[^}]*\\b${name}Plugin\\b[^}]*\\} from './(${files.join('|')})'`)) }
  }
  // Built without them, nothing of their own folders is left but what others share with them.
  const { without } = await import('../tools/kits.mjs'), r = await esbuild({ entryPoints: [path.join(ROOT, 'engine/index.ts')], bundle: true, write: false, metafile: true, format: 'esm', outfile: 'x.js', logLevel: 'silent', loader: { '.wgsl': 'text', '.glsl': 'text', '.css': 'text', '.html': 'text' }, plugins: [without(ROOT, Object.keys(KITS))] })
  const there = Object.keys(r.metafile.inputs).map((f) => f.replace(/^.*engine\//, '')); for (const k of Object.keys(KITS)) if (!KITS[k].from) assert.deepEqual(there.filter((f) => f === `kit/${k}.ts`), [], `${k} is still reached from elsewhere`)
})
test('a page without them plays through its scenes, and says what to do when a script asks for one', async () => {
  const f = file(G(`g.plane({ size: 20 }); g.character('toy_mage', { control: true }); g.box({ pos: [2, 1] }); g.supply('flare', { label: 'Flare', icon: 'fire', count: 2, run() {} } as any)`, "controls: ['jump', 'flare'],")), built = await buildGame({ dir, entry: f, name: 'kits' }), s = await openGame(built, { sees: false, tool: { scene: 'play', quality: 'low' } })
  try {
    assert.equal(s.state, 'ready', s.state); await s.page.evaluate(async () => { await __geco.run(1); __geco.g.restart(0); await __geco.run(1) }); assert.deepEqual((await s.problems()).filter((p) => p.level === 'error').map((p) => p.text), [])
    const said = await s.page.evaluate(() => ['runner', 'town', 'battle', 'rhythm', 'field', 'body', 'level', 'arena', 'door', 'hazard'].map((k) => { try { __geco.g[k](); return 'nothing' } catch (e) { return e.message } })); for (const x of said) assert.match(x, /is not in this page: no file of the game names it[^]*Fix: Call g\.\w+\(…\) in the game's own code/)
    assert.deepEqual(await s.page.evaluate(() => ['towns', 'battles', 'campaigns', 'encounters'].map((k) => __geco.g[k].length)), [0, 0, 0, 0])
  } finally { await s.close() }
})
