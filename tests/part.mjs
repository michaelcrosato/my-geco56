// Long groups of tests run in several parts side by side: PART=2/3 leaves out every test that belongs to the others.
import run from 'node:test'
import { guard } from '../tools/guard.mjs'
import { everywhere } from './assert.mjs'
export { after, afterEach, before, beforeEach, describe } from 'node:test'
guard(); everywhere()
const [part, parts] = (process.env.PART ?? '1/1').split('/').map(Number); let n = 0
/**
 * GitHub's Mac is a machine within a machine. With shaders that macOS has kept from an earlier start its driver takes the graphics card away again and again, until a canvas stays empty: with them
 * all of four tries failed, without them none of three (30 December 2026). So a test that lost the card there is repeated as on a machine that has never seen the engine: with a new browser, and without that store.
 */
const anew = async (closeBrowser) => {
  if (process.platform !== 'darwin' || !process.env.CI) return
  await closeBrowser(); const { execFileSync } = await import('node:child_process'), fs = await import('node:fs'), path = await import('node:path'), at = execFileSync('getconf', ['DARWIN_USER_CACHE_DIR'], { encoding: 'utf8' }).trim(); let n = 0
  const look = (dir, deep) => { let l = []; try { l = fs.readdirSync(dir, { withFileTypes: true }) } catch { /* not ours to read */ } for (const e of l) if (e.isDirectory()) { const d = path.join(dir, e.name); if (/^com\.apple\.metal/.test(e.name)) { try { fs.rmSync(d, { recursive: true, force: true }); n++ } catch { /* somebody uses it */ } } else if (deep) look(d, deep - 1) } }
  if (at.startsWith('/var/folders/')) look(at, 2); process.stderr.write(`# Without the shaders that the system had kept in ${n} places\n`)
}
/** A test that fails does not come to the line that closes its game: that is done for it. One whose card the driver itself took away meanwhile, as those of virtual machines do now and then, says so and is run once more. */
const tidy = (fn) => typeof fn !== 'function' ? fn : async (t) => {
  for (let again = false; ; again = true) {
    const began = performance.now(), { crashes = 0 } = globalThis; try { return await fn(t) } catch (e) {
      const { closeSince, closeBrowser } = await import('../tools/browser.mjs'); await closeSince(began); if (again || (globalThis.crashes ?? 0) === crashes) throw e
      process.stderr.write(`# Once more, because the driver took the graphics card away: ${t.name}\n`)
      await anew(closeBrowser)
    }
  }
}
const share = Object.assign((name, ...rest) => n++ % parts === part - 1 ? run(name, ...rest.slice(0, -1), tidy(rest.at(-1))) : undefined, run)
export { share as default, share as test }
