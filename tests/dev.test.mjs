// Numbers of tune() and the page Developer: what they do to a running game, and that nothing of it reaches records, challenges or a shared world.
import test from './part.mjs'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { spawnSync } from 'node:child_process'
import { esbuild as build } from '../tools/bundle.mjs'
import { play } from './harness.mjs'
import { buildGame, ROOT } from '../tools/build.mjs'
import { openPlay } from '../tools/session.mjs'
import { faint } from '../tools/sheet.mjs'

const near = (a, b, by = 0.02, what = '') => assert.ok(Math.abs(a - b) <= by, `${what} ${a} is not ${b}`)
const fine = async (s) => { assert.deepEqual(await s.errors(), []); await s.close() }
const key = async (s, ...ks) => { for (const k of ks) { await s.page.keyboard.press(k); await s.run(0.05) } }
/** What is lit, as text. */ const at = (s) => s.eval((g) => { const e = g.ui.nav.top?.at; return e ? e.textContent.replace(/\s+/g, ' ').trim() : null })
const light = (s, text) => s.eval((g, t) => { const e = [...g.ui.nav.top.el.querySelectorAll('[data-f]')].find((x) => x.textContent.includes(t)); if (!e) throw new Error(`nothing says ${t} in: ${g.ui.nav.top.el.textContent}`); g.ui.nav.focus(e) }, text)
const pick = async (s, text) => { await light(s, text); await key(s, 'Enter') }
const rows = (s) => s.eval((g) => [...g.ui.nav.top.el.querySelectorAll('.ui-row')].map((r) => r.querySelector('b').firstChild.textContent))
/** The part of the engine that knows no page, in node. */
const tuning = async () => { const out = path.join(ROOT, '.cache', 'tests', `${process.pid}-tune-${Math.random()}.mjs`); fs.mkdirSync(path.dirname(out), { recursive: true }); await build({ entryPoints: [path.join(ROOT, 'engine/core/tune.ts')], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' }); const m = await import(pathToFileURL(out).href); fs.rmSync(out); return m }

test('tune(): plain numbers are enough, everything is read live, and the text goes back into the source', async () => {
  const { tune, tuning: N } = await tuning(), sum = (a) => a
  const T = tune({ run: 5.2, jump: [8.4, 4, 16], gravity: [27, 10, 50, 1, 'Feel'], pull: [3, 'Feel'], share: 0.3, lives: 3, cold: -4, none: 0, fog: true, weather: ['Clear', 'Rain', 'Snow'], guard: { sight: [11, 3, 24], far: { by: 2 } }, sum })
  assert.deepEqual([T.run, T.jump, T.gravity, T.pull, T.fog, T.weather, T.guard.sight, T.guard.far.by, T.sum], [5.2, 8.4, 27, 3, true, 'Clear', 11, 2, sum])
  const d = Object.fromEntries([...N.dials].map(([k, x]) => [k, [x.kind, x.least, x.most, x.step, x.group]]))
  assert.deepEqual(d.run, ['slide', 1.5, 15, undefined, '']); assert.deepEqual(d.gravity, ['slide', 10, 50, 1, 'Feel']); assert.equal(d.pull[4], 'Feel'); assert.deepEqual(d.lives.slice(1, 3), [1, 10]); assert.ok(d.share[2] <= 1 && d.share[1] >= 0); assert.ok(d.cold[1] < -4 && d.cold[2] < 0); assert.deepEqual(d.none.slice(1, 3), [0, 1]); assert.deepEqual(d['guard.far.by'].slice(4), ['guard \u00b7 far']); assert.equal(d.weather[0], 'pick')
  N.set('run', 6.4); N.set('guard.sight', 14); N.set('guard.far.by', 3); N.set('weather', 'Rain'); N.set('fog', 'off'); assert.deepEqual([T.run, T.guard.sight, T.weather, T.fog], [6.4, 14, 'Rain', false])
  assert.equal(N.text(), ['run: 6.4,                                      // was 5.2', 'fog: false,                                    // was true', "weather: ['Rain', 'Clear', 'Snow'],            // was 'Clear'", 'guard: { sight: [14, 3, 24], far: { by: 3 } }, // was 11, 2'].map((l) => l.replace(' //', '  //')).join('\n'))
  // As the source has them, for as long as something counts; then as they were turned.
  N.lend({}); assert.deepEqual([T.run, T.weather, Object.keys(N.differs).length], [5.2, 'Clear', 0]); N.lend({ run: 9 }); assert.deepEqual([T.run, T.weather], [9, 'Clear']); N.lend(); assert.equal(T.run, 6.4)
  for (const [f, says] of [[() => { T.run = 3 }, /written to[\s\S]*g\.dev\.set\('run'/], [() => N.set('rnu', 3), /no number called "rnu"[\s\S]*run/], [() => N.set('weather', 'Fog'), /cannot be 'Fog'[\s\S]*Clear, Rain, Snow/], [() => N.set('run', 'fast'), /It is a number/], [() => tune({ a: [1, 2] }), /Write \[value, least, most\]/], [() => tune({ b: [9, 1, 5] }), /9 is not between 1 and 5/], [() => tune({ c: NaN }), /NaN/], [() => tune({ run: 7 }), /stands in two tables/], [() => tune([1]), /needs a table/], [() => tune({ 'a.b': 1 }), /dot/], [() => tune({ e: [1, 0, 3, 0] }), /its step is 0/]]) assert.throws(f, says)
  // Words come first when they are known before the file with the number was read; and what was kept counts until the source has another number.
  const M = await tuning(); M.tuning.set('late', 4, '--tune', true); assert.deepEqual(M.tuning.unknown, ['late']); assert.equal(M.tune({ late: 1.5 }).late, 4); assert.deepEqual(M.tuning.unknown, []); M.tuning.keep({ kept: [7, 5], old: [9, 5] }); const K = M.tune({ kept: 5, old: 6 }); assert.deepEqual([K.kept, K.old], [7, 6])
})

const GAME = `
import { game, tune } from 'geco'
export const T = tune({ run: 5.2, jump: [8.4, 4, 16], fog: true, weather: ['Clear', 'Rain'], guard: { sight: [11, 3, 24] }, crates: 3 }), W = window as any; Object.assign(W, { T, log: [] })
game({ title: 'Plain', controls: ['jump', 'fire'], menu: { modes: ['Story', { id: 'boss', label: 'Boss', levels: ['Cave', { id: 'tower', label: 'Tower', locked: 'Win the cave' }] }], levels: 2 }, dev: { 'Skip this fight': (g) => { W.log.push('skip') }, Rain: { toggle: false, set: (on) => { W.log.push(on) } } }, scenes: { hall(g) { g.plane({ size: 20 }) } }, play(g, params) {
  g.plane({ size: 60, mat: 'olive', tag: 'ground' }); const hero = g.box({ pos: [0, 1], size: [0.8, 1.8, 0.8], hp: 100, tag: 'hero' }); g.player.entity = hero; g.camera.follow(hero, 'third'); W.begun = [T.crates, params, g.seed]
  for (let i = 0; i < T.crates; i++) g.box({ pos: [i * 3 - 8, 1, 8], hp: 30, tag: 'crate', body: 'dynamic' }); g.box({ pos: [9, 1, 9], body: 'sensor' })
  g.update((dt) => { hero.pos.addScaledVector(g.input.dir, T.run * dt); if (T.guard.sight > 90) W.far = 1; if (g.input.pressed('jump')) W.log.push('jump') })
} })`
const open = async (o = {}) => { const s = await play(o.src ?? GAME, o); assert.equal(s.state, 'ready', s.state); await s.run(0.2); return s }

test('the page: numbers beside the scene, turned while the game stands or goes on, kept on this machine, and copied for the source', async () => {
  const s = await open(); await key(s, 'Escape'); await s.run(0.2); await pick(s, 'Developer'); await s.run(0.3); assert.deepEqual(await s.eval((g) => [g.paused, !!g.ui.shell.pausing, g.ui.nav.layers.length]), [true, false, 1])
  assert.deepEqual(await rows(s), ['Run', 'Jump', 'Fog', 'Weather', 'Crates', 'Sight', 'Begin this scene again', 'Put all of them back', 'Copy what was changed']); assert.match(await at(s), /^Run ?5\.2/)
  await key(s, 'ArrowRight', 'ArrowRight'); assert.equal(await s.eval(() => window.T.run), 5.4, 'a tenth at a time'); await light(s, 'Crates'); await key(s, 'ArrowRight'); await s.run(0.3); assert.match(await at(s), /Crates.*begin again to see it.*4/, 'it was read when the scene began'); await light(s, 'Jump'); await key(s, 'ArrowRight'); await s.run(0.3); assert.match(await at(s), /Nothing has read it yet/)
  await key(s, 'KeyX'); assert.equal(await s.eval(() => window.T.jump), 8.4, 'one press puts one back'); assert.deepEqual(await s.eval((g) => [g.save.$tune, g.dev.touched, g.dev.text]), [{ run: [5.4, 5.2], crates: [4, 3] }, true, 'run: 5.4,   // was 5.2\ncrates: 4,  // was 3'])
  // The game goes on beside the page: letters and the mouse are its own, arrows and Enter the page's.
  await s.eval((g) => g.ui.nav.top.press('next')); await pick(s, 'Let the game go on'); assert.equal(await s.eval((g) => g.paused), false); await s.eval(() => window.log.splice(0)); await s.page.keyboard.down('KeyW'); await key(s, 'Space', 'ArrowDown'); await s.run(0.5); await s.page.keyboard.up('KeyW'); assert.match(await at(s), /^Speed/); assert.ok(await s.eval((g) => g.player.entity.pos.z) > 2.5); assert.deepEqual(await s.eval(() => window.log.splice(0)), ['jump'])
  await key(s, 'ArrowRight', 'ArrowRight'); assert.equal(await s.eval((g) => g.haste), 1.1); await key(s, 'KeyX'); await light(s, 'Let the game'); await key(s, 'Enter'); assert.equal(await s.eval((g) => g.paused), true); const t = await s.eval((g) => g.time); await pick(s, 'One step'); await s.run(0.1); near(await s.eval((g) => g.time) - t, 1 / 60, 0.001)
  // Begun again, the page is there again.
  await s.eval((g) => g.ui.nav.top.press('prev')); await pick(s, 'Begin this scene again'); await s.run(1.5); assert.deepEqual(await s.eval((g) => [window.begun[0], g.count('crate'), !!g.dev.page, g.paused]), [4, 4, true, true]); await pick(s, 'Copy what'); await s.run(0.2); assert.match(await s.eval(() => document.querySelector('.ui-copy').value), /\/\/ Plain: numbers that were turned\nrun: 5\.4,   \/\/ was 5\.2/); await key(s, 'Escape'); await pick(s, 'Put all of them back'); assert.deepEqual(await s.eval((g) => [g.save.$tune, Object.keys(g.dev.numbers).length]), [undefined, 6])
  await key(s, 'Escape'); await s.run(0.2); assert.deepEqual(await s.eval((g) => [g.paused, g.ui.nav.layers.length, g.dev.offered]), [false, 0, true]); await key(s, 'F2'); assert.equal(await s.eval((g) => !!g.dev.page), true); await key(s, 'F2'); assert.equal(await s.eval((g) => !!g.dev.page), false); await fine(s)
})

test('as it is seen: beside the scene, nothing cut, covered or faint, and large enough for a finger, on a computer and on a phone both ways', async () => {
  const dir = path.join(ROOT, '.cache', 'tests', `${process.pid}-dev`); fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, 'main.ts'), GAME); const built = await buildGame({ dir, entry: path.join(dir, 'main.ts'), name: 'test' })
  for (const device of ['desktop', 'phone', 'portrait']) {
    const s = await openPlay(built, { device, sees: true, tool: { scene: 'play', quality: 'low' } }), run = (sec) => s.page.evaluate((x) => window.__geco.run(x), sec); assert.equal(s.state, 'ready'); await run(0.3)
    await s.page.evaluate((touch) => { const { g } = window.__geco; if (touch) { g.inputs.devices.heard(g.player, 'touch'); g.ui.nav.use('touch') } g.dev.meter = true; g.dev.open() }, device !== 'desktop'); await run(0.8)
    for (const name of ['numbers', 'tools']) {
      const at = `${device}, ${name}`; assert.deepEqual((await s.page.evaluate(() => window.__gecoAudit())).out, [], at); assert.deepEqual((await faint(s.page)).map((x) => x.text), [], at)
      const r = await s.page.evaluate(() => { const b = document.querySelector('.ui-dev>.ui-panel').getBoundingClientRect(), m = document.querySelector('.ui-meter').getBoundingClientRect(); return { free: Math.max(b.left / innerWidth, (b.top - m.bottom) / innerHeight), under: b.top >= m.bottom - 1, small: [...document.querySelectorAll('.ui-dev :is(.ui-row,.ui-tab,.ui-x)')].filter((e) => e.getBoundingClientRect().height < 38).map((e) => e.textContent) } })
      assert.ok(r.free > (device === 'portrait' ? 0.4 : 0.48), `${at}: ${r.free} of the screen is left for the scene`); assert.ok(r.under, `${at}: it lies under the strip`); assert.deepEqual(r.small, [], at); await s.page.evaluate(() => window.__geco.g.ui.nav.top.press('next')); await run(0.6)
    }
    await s.close()
  }
  fs.rmSync(dir, { recursive: true, force: true })
})

test('tools: no damage, one hit, the computer plays, any place, win and lose, one seed, a camera that flies, shapes and cost; and the game\u2019s own entries', async () => {
  const s = await open(), tools = async () => { await s.eval((g) => { g.dev.open(); while (!/Tools/.test(document.querySelector('.ui-tab.ui-sel').textContent)) g.ui.nav.top.press('next') }); await s.run(0.2) }; await tools()
  assert.deepEqual(await rows(s), ['Skip this fight', 'Rain', 'Let the game go on', 'Speed', 'One step', 'No damage', 'One hit wins', 'The computer plays', 'Go to', 'Win now', 'Lose now', 'Same dice every time', 'Fly with the camera', 'Hide the display', 'Shapes of physics', 'What a picture costs']); assert.equal(await s.eval((g) => g.dev.touched), false, 'looking at it changes nothing')
  await pick(s, 'Skip this'); await pick(s, 'Rain'); assert.deepEqual(await s.eval(() => window.log.splice(0)), ['skip', true])
  await pick(s, 'No damage'); await pick(s, 'One hit wins'); await key(s, 'Escape'); await s.run(0.2); await s.eval((g) => { const [hero, crate] = [g.player.entity, g.all('crate')[0]]; hero.hurt(500, { from: crate }); crate.hurt(1, { from: hero }); g.lose() }); await s.run(0.3); assert.deepEqual(await s.eval((g) => [g.player.entity.hp, g.count('crate'), g.over]), [100, 2, false]); await s.eval((g) => { g.dev.god = g.dev.onehit = false })
  await s.eval((g) => g.dev.meter = g.dev.shapes = g.dev.bare = true); await s.run(0.5); assert.deepEqual(await s.eval((g) => [/fps.*calls.*triangles/.test(document.querySelector('.ui-meter').textContent), g.scene.getObjectByName('shapes').geometry.drawRange.count > 60, g.root.classList.contains('ui-bared'), g.ui.inset > 10]), [true, true, true, true]); await s.eval((g) => g.dev.meter = g.dev.shapes = g.dev.bare = false); await s.run(0.1); assert.deepEqual(await s.eval((g) => [!!document.querySelector('.ui-meter'), !!g.scene.getObjectByName('shapes'), g.root.classList.contains('ui-bared'), g.ui.inset]), [false, false, false, 0])
  // The camera flies while the game stands, and stays where it was left until it is given back.
  await tools(); await pick(s, 'Fly with'); const eye = () => s.eval((g) => { const { x, y, z } = g.camera.three.position; return [x, y, z] }), a = await eye(); await s.page.keyboard.down('KeyE'); for (let i = 0; i < 10; i++) await s.run(0.05); await s.page.keyboard.up('KeyE'); await s.run(0.05); const b = await eye(); assert.ok(b[1] - a[1] > 2, `it rose ${b[1] - a[1]} m`); assert.equal(await s.eval((g) => g.paused), true); await key(s, 'Escape'); await s.run(0.3); assert.deepEqual((await eye()).map((v) => +v.toFixed(3)), b.map((v) => +v.toFixed(3))); await pick(s, 'Give the camera back'); await s.run(0.3); near((await eye())[1], a[1], 1)
  // Everything that can be begun, locked or not.
  await pick(s, 'Go to'); await s.run(0.2); assert.deepEqual(await rows(s), ['Story \u00b7 Level 1', 'Story \u00b7 Level 2', 'Boss \u00b7 Cave', 'Boss \u00b7 Tower', 'Hall']); await pick(s, 'Tower'); await s.run(1.5); assert.deepEqual(await s.eval((g) => [window.begun[1].mode, window.begun[1].level, !!g.dev.page, g.dev.touched]), ['boss', 'tower', false, false], 'a round begun from there is a round like others')
  await s.eval((g) => { g.dev.seed = 'k7'; g.restart() }); await s.run(1.5); assert.equal(await s.eval(() => window.begun[2]), 'k7'); await s.eval((g) => { g.dev.seed = undefined; g.restart() }); await s.run(1.5); assert.notEqual(await s.eval(() => window.begun[2]), 'k7')
  await s.eval((g) => { g.dev.auto = true }); const p0 = await s.eval((g) => g.player.entity.pos.toArray()); await s.run(4); const p1 = await s.eval((g) => g.player.entity.pos.toArray()); assert.ok(Math.hypot(p1[0] - p0[0], p1[2] - p0[2]) > 1, 'it walks about'); await s.eval((g) => { g.dev.auto = false }); await s.run(0.1); assert.equal(await s.eval((g) => g.input.isForced), false); for (const [f, says] of [[(g) => { g.dev.speed = 0 }, /Between 0\.05 and 20/], [(g) => g.dev.set('rnu', 1), /no number called "rnu"/], [(g) => g.dev.set('run'), /given no value/]]) await assert.rejects(s.eval(f), says); await fine(s)
})

test('nothing of it counts: no star, no record; in a challenge the source\u2019s numbers, and no page', async () => {
  const s = await open({ tool: { params: { level: 1 } } }), end = async (code) => { await s.eval(code); await s.run(2); const r = await s.eval((g) => [g.save.$won, g.save.$best, /no record is kept/.test(document.querySelector('.ui-end')?.textContent ?? '')]); await s.eval((g) => g.restart()); await s.run(1.5); return r }
  assert.deepEqual(await end((g) => { g.dev.set('run', 6); g.win({ stars: 3, best: { Time: 12 } }) }), [undefined, undefined, true]); await s.eval((g) => g.dev.reset()); assert.deepEqual(await end((g) => { g.dev.god = true; g.dev.god = false; g.win({ stars: 3 }) }), [undefined, undefined, true], 'also when the tool is off again')
  await s.eval((g) => { g.dev.god = true; g.restart() }); await s.run(1.5); assert.deepEqual(await end((g) => { g.dev.god = false; g.win({ stars: 3 }) }), [undefined, undefined, true], 'nor one that began with it'); assert.deepEqual(await end((g) => g.dev.end(true, { stars: 3, best: { Time: 1 } })), [undefined, undefined, true]); const real = await end((g) => g.win({ stars: 2, best: { Time: 30 } })); assert.ok(real[0] && real[1] && !real[2], 'a round without them does')
  // A number turned while a challenge goes on does nothing until it is over, and no tool works.
  await s.eval((g) => { g.dev.set('run', 9); g.dev.speed = 3; g.dev.god = true; g.dev.fair() }); assert.deepEqual(await s.eval((g) => { g.dev.open(); return [window.T.run, g.dev.speed, g.haste, g.dev.god, g.dev.offered, !!g.dev.page, g.dev.touched] }), [5.2, 1, 1, false, false, false, false]); await key(s, 'F2'); assert.equal(await s.eval((g) => !!g.dev.page), false); await assert.rejects(s.eval((g) => g.dev.set('run', 3)), /while a challenge or a session goes on/)
  await s.eval((g) => { g.dev.fair(false) }); assert.deepEqual(await s.eval((g) => [window.T.run, g.dev.speed, g.dev.god]), [9, 3, true]); await fine(s)
})

test('a game that says nothing of it has the tools behind F2 and no button; dev: false has neither; a menu of the game\u2019s own opens it', async () => {
  const PLAIN = (o) => `import { game } from 'geco'\ngame({ title: 'Mute', ${o} play(g) { g.plane({ size: 20 }); g.player.entity = g.box({ pos: [0, 1] }) } })`, s = await open({ src: PLAIN('') }); await key(s, 'Escape'); await s.run(0.2); assert.ok(!/Developer/.test(await s.eval(() => document.querySelector('.ui-pausescreen').textContent))); await key(s, 'Escape'); await s.run(0.2); await key(s, 'F2'); await s.run(0.2); assert.ok((await rows(s)).includes('No damage')); assert.ok(!(await rows(s)).includes('Go to')); await fine(s)
  const off = await open({ src: PLAIN('dev: false,') }); await key(off, 'F2'); await off.run(0.2); assert.equal(await off.eval((g) => !!g.dev.page), false); await fine(off); const own = await open({ src: PLAIN('menu: false,') }); await own.eval((g) => g.dev.open()); await own.run(0.2); assert.ok((await rows(own)).includes('Speed')); await key(own, 'Escape'); await own.run(0.1); assert.equal(await own.eval((g) => !!g.dev.page), false); await fine(own)
  const bad = await play(PLAIN(`dev: { Jump: { slied: [1, 0, 2] } },`)); assert.match((await bad.errors()).join('\n'), /dev[\s\S]*slied[\s\S]*slide/); await bad.close()
})

test('the tools set numbers: --tune in a script and a test, wrong names with what there is, and numbers that nobody can turn are named', async () => {
  const s = await open({ tool: { tune: { run: 7, 'guard.sight': '14', weather: 'Rain' } } }); assert.deepEqual(await s.eval(() => [window.T.run, window.T.guard.sight, window.T.weather]), [7, 14, 'Rain']); assert.equal(await s.eval((g) => g.dev.touched), true); await fine(s)
  const bad = await open({ tool: { tune: { rnu: 7 } } }); assert.match((await bad.errors()).join('\n'), /--tune rnu: the game has no number called "rnu"[\s\S]*run/); await bad.close()
  const early = await open({ src: `import { game, tune } from 'geco'\nconst { run } = tune({ run: 5, jump: 8 })\ngame({ title: 'Early', play(g) { g.plane({ size: 20 }); g.player.entity = g.box({ pos: [0, 1 + run / 9] }) } })` }); await early.run(6); assert.match((await early.errors(true)).join('\n'), /run is read only while the files load[\s\S]*Read T\.run where it is needed/); await early.close()
  const dir = path.join(ROOT, '.cache', 'tests', `${process.pid}-numbers`); fs.mkdirSync(path.join(dir, 'tests'), { recursive: true }); try {
    fs.writeFileSync(path.join(dir, 'main.ts'), GAME); fs.writeFileSync(path.join(dir, 'tests', 'play.ts'), `import { test } from 'geco/test'\ntest('runs faster', async (t, g) => { t.expect((window as any).T.run === 8); await t.wait(0.1) }, { tune: { run: 8 } })\n`); const cli = (...a) => { const r = spawnSync(process.execPath, [path.join(ROOT, 'tools/cli.mjs'), ...a], { encoding: 'utf8', env: { ...process.env } }); return r.stdout + r.stderr }
    const each = cli('play', dir, 't.log(window.T.run); await t.wait(0.1)', '--each', 'tune.run', '--tune', 'crates=1'); assert.match(each, /run 1\.5[\s\S]*1\.5[\s\S]*run 5\.2[\s\S]*5\.2[\s\S]*run 15[\s\S]*3 of 3 runs finished/); assert.match(cli('test', dir), /1 of 1 tests passed/)
  } finally { fs.rmSync(dir, { recursive: true, force: true }) }
})
