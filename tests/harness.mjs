// Runs snippets of game code in the real browser, for tests.
import fs from 'node:fs'
import path from 'node:path'
import { after } from 'node:test'
import { buildGame, ROOT } from '../tools/build.mjs'
import { closeBrowser, openGame } from '../tools/browser.mjs'
let n = 0
const dirs = []
after(async () => { await closeBrowser(); for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }) })
/**
 * Builds a game from the body of play(g) (or a whole main.ts when it calls game() itself), runs it, and returns the session.
 *   const s = await play(`g.box({ pos: [0, 1], tag: 'crate' })`, { config: `controls: ['jump']` })
 *   await s.run(2); s.eval(() => __geco.g.count('crate')); s.problems()
 */
export async function play(body, { config = '', imports = '', device, page, tool, files = {}, live } = {}) {
  const dir = path.join(ROOT, '.cache', 'tests', `${process.pid}-${++n}`); fs.mkdirSync(dir, { recursive: true }); dirs.push(dir)
  fs.writeFileSync(path.join(dir, 'main.ts'), /\bgame\s*\(/.test(body) ? body : `import { game, vec, deg, THREE, Entity${imports ? ', ' + imports : ''} } from 'geco'\ngame({ title: 'Test ${n}', ${config ? config + ',' : ''} play(g) {\n${body}\n} })\nvoid vec; void deg; void THREE; void Entity\n`)
  for (const [f, data] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), data) }
  const built = await buildGame({ dir, entry: path.join(dir, 'main.ts'), name: 'test' }), s = await openGame(built, { device, page, live, tool: { quality: 'low', scene: 'play', ...tool } })
  return {
    ...s, built,
    /** Runs some seconds of game time. */ run: (sec) => s.page.evaluate((x) => window.__geco.run(x), sec),
    /** Evaluates a function in the page; g is the game. */ eval: (fn, arg) => s.page.evaluate(`(${String(fn)})(window.__geco.g, ${JSON.stringify(arg) ?? 'undefined'})`),
    /** Texts of all errors (and warnings if asked). */ errors: async (warnings = false) => (await s.problems()).filter((p) => warnings || p.level === 'error').map((p) => p.text),
    shot: (file) => s.page.screenshot({ path: file }),
  }
}
