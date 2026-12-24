// Long groups of tests run in several parts side by side: PART=2/3 leaves out every test that belongs to the others.
import run from 'node:test'
export { after, afterEach, before, beforeEach, describe } from 'node:test'
const [part, parts] = (process.env.PART ?? '1/1').split('/').map(Number); let n = 0
/** A test that fails does not come to the line that closes its game: that is done for it. */
const tidy = (fn) => typeof fn !== 'function' ? fn : async (t) => { const began = performance.now(); try { return await fn(t) } catch (e) { const { closeSince } = await import('../tools/browser.mjs'); await closeSince(began); throw e } }
const share = Object.assign((name, ...rest) => n++ % parts === part - 1 ? run(name, ...rest.slice(0, -1), tidy(rest.at(-1))) : undefined, run)
export { share as default, share as test }
