// Long groups of tests run in several parts side by side: PART=2/3 leaves out every test that belongs to the others.
import run from 'node:test'
export { after, afterEach, before, beforeEach, describe } from 'node:test'
const [part, parts] = (process.env.PART ?? '1/1').split('/').map(Number); let n = 0
/** A test that fails does not come to the line that closes its game: that is done for it. One whose card the driver itself took away meanwhile, as those of virtual machines do now and then, says so and is run once more. */
const tidy = (fn) => typeof fn !== 'function' ? fn : async (t) => {
  for (let again = false; ; again = true) {
    const began = performance.now(), { crashes = 0 } = globalThis; try { return await fn(t) } catch (e) {
      const { closeSince } = await import('../tools/browser.mjs'); await closeSince(began); if (again || (globalThis.crashes ?? 0) === crashes) throw e
      process.stderr.write(`# Once more, because the driver took the graphics card away: ${t.name}\n`)
    }
  }
}
const share = Object.assign((name, ...rest) => n++ % parts === part - 1 ? run(name, ...rest.slice(0, -1), tidy(rest.at(-1))) : undefined, run)
export { share as default, share as test }
