// Runs snippets of game code in the real browser, for tests.
import fs from 'node:fs'
import path from 'node:path'
import { after, afterEach, beforeEach } from 'node:test'
import { buildGame, ROOT } from '../tools/build.mjs'
import { browser, closeBrowser, closeSince, openGame } from '../tools/browser.mjs'
let n = 0
/** MOTION=rules node --test tests/hero.test.mjs plays any test with the look from before the motion system, MOTION=look with the rules of before, MOTION=before with both of them. */
const HALVES = process.env.MOTION ? { motion: process.env.MOTION } : {}
const dirs = []
after(async () => { await closeBrowser(); for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }) })
/** What a test has opened is closed with it: whoever else has work on this machine waits for the place of every game that is left open. */
let began = 0; beforeEach(() => { began = performance.now() }); afterEach(() => closeSince(began))
/**
 * Builds a game from the body of play(g) (or a whole main.ts when it calls game() itself), runs it, and returns the session.
 *   const s = await play(`g.box({ pos: [0, 1], tag: 'crate' })`, { config: `controls: ['jump']` })
 *   await s.run(2); s.eval(() => __geco.g.count('crate')); s.problems()
 * before: lines of code ahead of game(…).
 * A test that looks at pixels (pictures, what is read back from the graphics card, what the browser says about shaders) must ask
 * for them with sees: true. Without a graphics card all other tests run without drawing anything: draw calls are still counted. blind: true does that on every machine.
 */
export async function play(body, { config = '', imports = '', before = '', device, page, query, tool, files = {}, live, sees = false, blind } = {}) {
  const dir = path.join(ROOT, '.cache', 'tests', `${process.pid}-${++n}`); fs.mkdirSync(dir, { recursive: true }); dirs.push(dir)
  fs.writeFileSync(path.join(dir, 'main.ts'), /\bgame\s*\(/.test(body) ? body : `import { game, vec, deg, THREE, Entity${imports ? ', ' + imports : ''} } from 'geco'\n${before && before + '\n'}game({ title: 'Test ${n}', ${config ? config + ',' : ''} play(g) {\n${body}\n} })\nvoid vec; void deg; void THREE; void Entity\n`)
  for (const [f, data] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), data) }
  tool = { ...HALVES, ...tool }
  const slow = sees && (await browser()).gpu === 'software' // the processor draws: in a small window, if any will do
  const built = await buildGame({ dir, entry: path.join(dir, 'main.ts'), name: 'test' }, { quick: true }), s = await openGame(built, { device, page: page ?? (slow && !device ? { width: 480, height: 270 } : undefined), query, live, sees, blind, tool: { quality: 'low', scene: 'play', ...tool } })
  // A game that did not start says why as soon as a test wants something of it. Tests about mistakes only read errors().
  const alive = async () => { if (s.state !== 'ready') throw new Error(`The test game did not start: ${s.state}\n${(await s.problems()).map((p) => p.text).join('\n')}`) }
  return {
    ...s, built,
    /** Runs some seconds of game time. */ run: async (sec) => { await alive(); return s.page.evaluate((x) => window.__geco.run(x), sec) },
    /** Evaluates a function in the page; g is the game. */ eval: async (fn, arg) => { await alive(); return s.page.evaluate(`(${String(fn)})(window.__geco.g, ${JSON.stringify(arg) ?? 'undefined'})`) },
    /** Texts of all errors (and warnings if asked). */ errors: async (warnings = false) => (await s.problems()).filter((p) => warnings || p.level === 'error').map((p) => p.text),
    /** Milliseconds of processor time that a step of the rules costs, or the part of it that one method takes: where(g) gives [object, 'name']. A clock on the wall would count what other programs do meanwhile. */
    cost: async (steps, where) => {
      const was = await s.worked(), part = await s.page.evaluate(`(${async (steps, where) => {
        const [o, k] = where?.(window.__geco.g) ?? []; let mine = 0, all = 0; if (o) { const real = o[k]; o[k] = function (...a) { const t = performance.now(); try { return real.apply(this, a) } finally { mine += performance.now() - t } } }
        for (let i = 0; i < steps; i++) { const t = performance.now(); await window.__geco.tick(1); all += performance.now() - t } if (o) delete o[k]; return o ? mine / all : 1
      }})(${steps}, ${where ?? 'undefined'})`); return (await s.worked() - was) * 1000 / steps * part
    },
    shot: (file) => s.page.screenshot({ path: file }),
    /** Ends the game, after what it still has to draw: the next test should not have to wait for that. */ close: async () => { if (slow) await s.page.evaluate(() => window.__geco.g.render.gpu.device.queue.onSubmittedWorkDone()).catch(() => {}); await s.close() },
  }
}
